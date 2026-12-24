import { expect, it } from 'vitest';
import { emojify } from '../../src/text/emoji';

it('没有短代码时原样返回，不加载对照表', () => {
  for (const text of ['', 'plain ⚡ text', 'a: b', 'https://x.dev:80/', '10:30']) expect(emojify(text)).toBe(text);
});

it('把 GitHub 短代码换成 emoji', async () => {
  const cases = {
    ':rice: react 高仿饿了么': '🍚 react 高仿饿了么',
    ':+1::-1: :100:': '👍👎 💯',
    'I :heart: :cn: :family_man_woman_girl:': 'I ❤️ 🇨🇳 👨‍👩‍👧',
    'a:zz:rice:': 'a:zz🍚',
    '10:30:45 :rocket:': '10:30:45 🚀',
    ':octocat: :constructor: :nope:': ':octocat: :constructor: :nope:',
  };
  for (const [text, wanted] of Object.entries(cases)) expect(await emojify(text)).toBe(wanted);
  // 加载过之后同步返回。
  expect(emojify(':rice:')).toBe('🍚');
});
