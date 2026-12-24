import type { RepoId } from './repo-id';
import { parseApiRepo, parseApiRepoList, parseSnapshot, parseSnapshotList } from './sanitize';
import type { CardStatus, RepoSnapshot } from './types';

export const CACHE_TTL = 6 * 60 * 60 * 1000;
const PREFIX = 'repo-deck:2:';

interface Loaded<T> {
  status: CardStatus;
  value: T;
  retryAt: number | null;
}

export interface LoadResult {
  status: CardStatus;
  snapshot: RepoSnapshot;
  retryAt: number | null;
}

export interface ListResult {
  status: CardStatus;
  repos: RepoSnapshot[];
  retryAt: number | null;
}

export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export interface LoaderOptions {
  fetch?: typeof fetch;
  /** 取不到（隐私模式、沙箱 iframe）时返回 null。 */
  storage?: () => StorageLike | null;
  now?: () => number;
}

/** 一种资源：单个仓库，或某个用户的仓库列表。 */
interface Resource<T> {
  key: string;
  url: string;
  empty: T;
  /** 响应格式不对时抛错，避免把垃圾写进缓存。 */
  parse(body: unknown): T;
  revive(cached: unknown): T;
}

interface CacheEntry<T> {
  time: number;
  missing: boolean;
  value: T;
}

function browserStorage(): StorageLike | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

const repoResource = (id: RepoId): Resource<RepoSnapshot> => ({
  key: `${id.owner}/${id.name}`.toLowerCase(),
  url: `https://api.github.com/repos/${id.owner}/${id.name}`,
  empty: parseSnapshot(null, id),
  parse: (body) => parseApiRepo(body, id),
  revive: (cached) => parseSnapshot(cached, id),
});

const userResource = (user: string): Resource<RepoSnapshot[]> => ({
  key: `user:${user}`.toLowerCase(),
  url: `https://api.github.com/users/${user}/repos?per_page=100&sort=pushed`,
  empty: [],
  parse: (body) => parseApiRepoList(body, user),
  revive: (cached) => parseSnapshotList(cached, user),
});

export function createLoader(options: LoaderOptions = {}) {
  const request: typeof fetch = options.fetch ?? ((input, init) => fetch(input, init));
  const storage = options.storage ?? browserStorage;
  const now = options.now ?? Date.now;
  const pending = new Map<string, Promise<Loaded<unknown>>>();

  function read<T>(resource: Resource<T>): CacheEntry<T> | null {
    try {
      const data = JSON.parse(storage()?.getItem(PREFIX + resource.key) ?? 'null');
      if (!data || typeof data.time !== 'number') return null;
      return { time: data.time, missing: data.missing === true, value: resource.revive(data.value) };
    } catch {
      return null;
    }
  }

  function write<T>(resource: Resource<T>, entry: CacheEntry<T>): void {
    try {
      storage()?.setItem(PREFIX + resource.key, JSON.stringify(entry));
    } catch {
      // 写满或被禁用：没有缓存也能正常显示。
    }
  }

  async function update<T>(resource: Resource<T>, cached: CacheEntry<T> | null): Promise<Loaded<T>> {
    const fallback = (status: CardStatus, retryAt: number | null = null): Loaded<T> =>
      cached && !cached.missing
        ? { status: 'stale', value: cached.value, retryAt }
        : { status, value: resource.empty, retryAt };
    try {
      const response = await request(resource.url, {
        headers: { Accept: 'application/vnd.github+json' },
      });
      if (response.status === 404) {
        write(resource, { time: now(), missing: true, value: resource.empty });
        return { status: 'not-found', value: resource.empty, retryAt: null };
      }
      const retryAfter = response.headers.get('retry-after');
      const limited =
        response.status === 429 ||
        (response.status === 403 &&
          (response.headers.get('x-ratelimit-remaining') === '0' || retryAfter !== null));
      if (limited) {
        const reset = Number(response.headers.get('x-ratelimit-reset')) * 1000;
        const retryAt = retryAfter ? now() + Number(retryAfter) * 1000 : reset;
        return fallback('rate-limited', retryAt || null);
      }
      if (!response.ok) return fallback('error');

      const value = resource.parse(await response.json());
      write(resource, { time: now(), missing: false, value });
      return { status: 'ok', value, retryAt: null };
    } catch {
      return fallback('error');
    }
  }

  /** 缓存过期时 onResult 会调用两次：先给旧数据，再给更新结果。 */
  async function run<T>(resource: Resource<T>, onResult: (result: Loaded<T>) => void): Promise<void> {
    const cached = read(resource);
    if (cached) {
      const fresh = now() - cached.time < CACHE_TTL;
      const status = cached.missing ? 'not-found' : fresh ? 'ok' : 'stale';
      onResult({ status, value: cached.value, retryAt: null });
      if (fresh) return;
    }
    let task = pending.get(resource.key) as Promise<Loaded<T>> | undefined;
    if (!task) {
      task = update(resource, cached).finally(() => pending.delete(resource.key));
      pending.set(resource.key, task);
    }
    onResult(await task);
  }

  /** 读站长预先生成的快照，完全不访问 API。 */
  async function file<T>(src: string, resource: Resource<T>): Promise<Loaded<T>> {
    try {
      const response = await request(src);
      if (!response.ok) throw new Error(String(response.status));
      return { status: 'ok', value: resource.revive(await response.json()), retryAt: null };
    } catch {
      return { status: 'error', value: resource.empty, retryAt: null };
    }
  }

  const single = ({ status, value, retryAt }: Loaded<RepoSnapshot>): LoadResult => ({ status, snapshot: value, retryAt });
  const list = ({ status, value, retryAt }: Loaded<RepoSnapshot[]>): ListResult => ({ status, repos: value, retryAt });

  return {
    load: (id: RepoId, onResult: (result: LoadResult) => void) =>
      run(repoResource(id), (r) => onResult(single(r))),
    loadFile: (src: string, id: RepoId) => file(src, repoResource(id)).then(single),
    loadUser: (user: string, onResult: (result: ListResult) => void) =>
      run(userResource(user), (r) => onResult(list(r))),
    loadUserFile: (src: string, user: string) => file(src, userResource(user)).then(list),
  };
}

export const loader = createLoader();
