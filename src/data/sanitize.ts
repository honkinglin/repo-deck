import type { RepoId } from './repo-id';
import type { RepoSnapshot } from './types';
import { safeUrl } from './url';

type Obj = Record<string, unknown>;

const obj = (v: unknown): Obj => (typeof v === 'object' && v !== null ? (v as Obj) : {});

function str(v: unknown, max = 200): string | null {
  if (typeof v !== 'string') return null;
  const text = v.replace(/\s+/g, ' ').trim();
  return text ? text.slice(0, max) : null;
}

const count = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : null;

const date = (v: unknown): string | null =>
  typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : null;

/** 校验快照。缓存和 card.json 也是不可信数据，读出来要再过一遍。 */
export function parseSnapshot(input: unknown, fallback: RepoId): RepoSnapshot {
  const raw = obj(input);
  const owner = str(raw.owner, 100) ?? fallback.owner;
  const name = str(raw.name, 100) ?? fallback.name;
  return {
    owner,
    name,
    url: safeUrl(raw.url) ?? `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`,
    description: str(raw.description, 1000),
    homepage: safeUrl(raw.homepage),
    language: str(raw.language, 50),
    stars: count(raw.stars),
    forks: count(raw.forks),
    openIssues: count(raw.openIssues),
    license: str(raw.license, 40),
    pushedAt: date(raw.pushedAt),
    avatarUrl: safeUrl(raw.avatarUrl),
  };
}

/** 把 GitHub 接口返回的仓库对象转成快照。 */
export function parseApiRepo(input: unknown, fallback: RepoId): RepoSnapshot {
  const raw = obj(input);
  const owner = obj(raw.owner);
  const spdx = str(obj(raw.license).spdx_id, 40);
  return parseSnapshot(
    {
      owner: owner.login,
      name: raw.name,
      url: raw.html_url,
      description: raw.description,
      homepage: raw.homepage,
      language: raw.language,
      stars: raw.stargazers_count,
      forks: raw.forks_count,
      openIssues: raw.open_issues_count,
      license: spdx === 'NOASSERTION' ? '其他' : spdx,
      pushedAt: raw.pushed_at,
      avatarUrl: owner.avatar_url,
    },
    fallback,
  );
}
