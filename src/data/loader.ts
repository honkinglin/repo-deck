import type { RepoId } from './repo-id';
import { parseApiRepo, parseSnapshot } from './sanitize';
import type { CardStatus, RepoSnapshot } from './types';

export const CACHE_TTL = 6 * 60 * 60 * 1000;
const PREFIX = 'repo-deck:1:';

export interface LoadResult {
  status: CardStatus;
  snapshot: RepoSnapshot;
  retryAt: number | null;
}

export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export interface LoaderOptions {
  fetch?: typeof fetch;
  /** 取不到（隐私模式、沙箱 iframe）时返回 null。 */
  storage?: () => StorageLike | null;
  now?: () => number;
}

interface CacheEntry {
  time: number;
  missing: boolean;
  snapshot: RepoSnapshot;
}

function browserStorage(): StorageLike | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function createLoader(options: LoaderOptions = {}) {
  const request: typeof fetch = options.fetch ?? ((input, init) => fetch(input, init));
  const storage = options.storage ?? browserStorage;
  const now = options.now ?? Date.now;
  const pending = new Map<string, Promise<LoadResult>>();

  const keyOf = (id: RepoId) => `${id.owner}/${id.name}`.toLowerCase();
  const empty = (id: RepoId) => parseSnapshot(null, id);

  function read(id: RepoId): CacheEntry | null {
    try {
      const data = JSON.parse(storage()?.getItem(PREFIX + keyOf(id)) ?? 'null');
      if (!data || typeof data.time !== 'number') return null;
      return { time: data.time, missing: data.missing === true, snapshot: parseSnapshot(data.snapshot, id) };
    } catch {
      return null;
    }
  }

  function write(id: RepoId, entry: CacheEntry): void {
    try {
      storage()?.setItem(PREFIX + keyOf(id), JSON.stringify(entry));
    } catch {
      // 写满或被禁用：没有缓存也能正常显示。
    }
  }

  async function fetchRepo(id: RepoId, cached: CacheEntry | null): Promise<LoadResult> {
    const fallback = (status: CardStatus, retryAt: number | null = null): LoadResult =>
      cached && !cached.missing
        ? { status: 'stale', snapshot: cached.snapshot, retryAt }
        : { status, snapshot: empty(id), retryAt };
    try {
      const response = await request(`https://api.github.com/repos/${id.owner}/${id.name}`, {
        headers: { Accept: 'application/vnd.github+json' },
      });
      if (response.status === 404) {
        const snapshot = empty(id);
        write(id, { time: now(), missing: true, snapshot });
        return { status: 'not-found', snapshot, retryAt: null };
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

      const snapshot = parseApiRepo(await response.json(), id);
      write(id, { time: now(), missing: false, snapshot });
      return { status: 'ok', snapshot, retryAt: null };
    } catch {
      return fallback('error');
    }
  }

  return {
    /** 缓存过期时 onResult 会调用两次：先给旧数据，再给更新结果。 */
    async load(id: RepoId, onResult: (result: LoadResult) => void): Promise<void> {
      const cached = read(id);
      if (cached) {
        const fresh = now() - cached.time < CACHE_TTL;
        const status = cached.missing ? 'not-found' : fresh ? 'ok' : 'stale';
        onResult({ status, snapshot: cached.snapshot, retryAt: null });
        if (fresh) return;
      }
      const key = keyOf(id);
      let task = pending.get(key);
      if (!task) {
        task = fetchRepo(id, cached).finally(() => pending.delete(key));
        pending.set(key, task);
      }
      onResult(await task);
    },

    /** 读站长预先生成的快照，完全不访问 API。 */
    async loadFile(src: string, id: RepoId): Promise<LoadResult> {
      try {
        const response = await request(src);
        if (!response.ok) throw new Error(String(response.status));
        return { status: 'ok', snapshot: parseSnapshot(await response.json(), id), retryAt: null };
      } catch {
        return { status: 'error', snapshot: empty(id), retryAt: null };
      }
    },
  };
}
