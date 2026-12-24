import type { Fixture } from './types';

export type DeckFixture = Omit<Fixture, 'repo'> & { user: string };

const repo = (owner: string, name: string, stars: number, extra: Record<string, unknown> = {}) => ({
  name,
  full_name: `${owner}/${name}`,
  html_url: `https://github.com/${owner}/${name}`,
  owner: { login: owner, avatar_url: 'http://localhost:5173/avatar.png' },
  description: `${name} 的示例描述`,
  language: 'TypeScript',
  stargazers_count: stars,
  forks_count: 1,
  open_issues_count: 0,
  license: { spdx_id: 'MIT' },
  pushed_at: '2026-12-01T08:00:00Z',
  fork: false,
  ...extra,
});

function deck(user: string, label: string, status: number, body: unknown, headers?: Record<string, string>): DeckFixture {
  return { id: user, user, label, response: { status, body, headers } };
}

export const deckFixtures: DeckFixture[] = [
  deck('deck-normal', '正常（含 fork）', 200, [
    repo('deck-normal', 'small', 3),
    repo('deck-normal', 'popular', 2400),
    repo('deck-normal', 'forked', 99999, { fork: true }),
    repo('deck-normal', 'medium', 150),
  ]),
  deck(
    'deck-many',
    '超过 100 个仓库（接口只返回前 100 个）',
    200,
    Array.from({ length: 100 }, (_, i) => repo('deck-many', `repo-${String(i).padStart(3, '0')}`, i)),
    { link: '<https://api.github.com/user/1/repos?page=2>; rel="next"' },
  ),
  deck('deck-empty', '没有仓库', 200, []),
  deck('deck-missing', '用户不存在', 404, { message: 'Not Found' }),
  deck('deck-limited', '限流', 403, { message: 'API rate limit exceeded' }, {
    'x-ratelimit-remaining': '0',
    'x-ratelimit-reset': '1798000000',
  }),
];
