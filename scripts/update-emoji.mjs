// 更新 emoji 短代码表：node scripts/update-emoji.mjs
import { writeFileSync } from 'node:fs';

const source = 'https://raw.githubusercontent.com/github/gemoji/master/db/emoji.json';
const response = await fetch(source);
if (!response.ok) throw new Error(`${source} 返回 ${response.status}`);

const table = (await response.json()).map(({ emoji, aliases }) => {
  // 表里用空格和逗号分隔，混进别的字符就停下来检查。
  if (/[\s,\w]/.test(emoji.replace(/[0-9#*]\uFE0F?\u20E3/, '')) || !aliases.every((name) => /^[\w+-]+$/.test(name))) {
    throw new Error(`格式不对：${emoji} ${aliases}`);
  }
  return [emoji, ...aliases].join(' ');
});

writeFileSync(
  'src/text/emoji-table.ts',
  `/*! Emoji names from github/gemoji. MIT License, Copyright (c) 2019 GitHub, Inc. */
// 由 scripts/update-emoji.mjs 生成，不要手改。每项是“emoji 名称 别名…”。
export const table =
  '${table.join(',')}';
`,
);
console.log(`写入 ${table.length} 个 emoji`);
