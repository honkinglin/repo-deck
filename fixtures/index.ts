import type { Fixture } from './types';

const AVATAR = 'http://localhost:5173/avatar.png';

function ok(id: string, label: string, overrides: Record<string, unknown> = {}): Fixture {
  const name = id;
  return {
    id,
    label,
    repo: `demo-user/${name}`,
    response: {
      status: 200,
      body: {
        name,
        full_name: `demo-user/${name}`,
        html_url: `https://github.com/demo-user/${name}`,
        owner: { login: 'demo-user', avatar_url: AVATAR },
        description: 'A tiny library for turning repositories into collectible cards.',
        homepage: 'https://example.com',
        language: 'TypeScript',
        stargazers_count: 42,
        forks_count: 7,
        open_issues_count: 3,
        license: { spdx_id: 'MIT' },
        pushed_at: '2026-12-01T08:00:00Z',
        fork: false,
        ...overrides,
      },
    },
  };
}

export const fixtures: Fixture[] = [
  ok('normal', '正常'),
  ok('no-description', '无描述', { description: null }),
  ok('long-mixed', '超长中英混排', {
    description:
      '一个把 GitHub 仓库变成游戏风格收藏卡的纯前端项目，supports Canvas 2D and WebGPU rendering，' +
      '包含换行、截断、标点避头尾等排版处理。'.repeat(4) +
      ' Supercalifragilisticexpialidocious_unbreakable_identifier_without_any_spaces',
  }),
  ok('emoji', 'emoji', {
    description: '🚀✨ 带 emoji 的描述 👨‍👩‍👧‍👦 🇨🇳 👍🏽 :rocket: 不能从中间切坏 🎉🎉🎉🎉🎉🎉🎉🎉',
  }),
  ok('all-null', '可空字段全为 null', {
    owner: null,
    description: null,
    homepage: null,
    language: null,
    stargazers_count: null,
    forks_count: null,
    open_issues_count: null,
    license: null,
    pushed_at: null,
  }),
  ok('huge-numbers', '超大数字', {
    stargazers_count: 12_345_678,
    forks_count: 1_000_000,
    open_issues_count: 999_999,
  }),
  ok('rarity-common', '稀有度 common 上限', { stargazers_count: 99 }),
  ok('rarity-rare', '稀有度 rare 下限', { stargazers_count: 100 }),
  ok('rarity-epic', '稀有度 epic 下限', { stargazers_count: 1000 }),
  ok('rarity-legendary', '稀有度 legendary 下限', { stargazers_count: 10000 }),
  ok('unsafe-links', '不安全的链接和 HTML', {
    homepage: 'javascript:alert(1)',
    description: '<img src=x onerror=alert(1)> 应当原样显示为文字',
  }),
  ok('avatar-failed', '头像加载失败', {
    owner: { login: 'demo-user', avatar_url: 'https://avatar.invalid/missing.png' },
  }),
  {
    id: 'not-found',
    label: '仓库不存在',
    repo: 'demo-user/not-found',
    response: { status: 404, body: { message: 'Not Found' } },
  },
  {
    id: 'rate-limited',
    label: '限流',
    repo: 'demo-user/rate-limited',
    response: {
      status: 403,
      headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '1798000000' },
      body: { message: 'API rate limit exceeded' },
    },
  },
];
