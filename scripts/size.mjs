import { readdirSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const budgets = { 'repo-card.js': 20 * 1024, 'repo-card-3d.js': 25 * 1024, 'repo-card-emoji.js': 16 * 1024 };
/** 其余文件都是按需加载的主题 */
const themeBudget = 5 * 1024;

for (const file of readdirSync('dist').filter((name) => name.endsWith('.js'))) {
  const limit = budgets[file] ?? themeBudget;
  const code = readFileSync(`dist/${file}`);
  const size = gzipSync(code).length;
  console.log(`dist/${file}：${code.length} B，gzip ${size} B（预算 ${limit} B）`);
  if (size > limit) process.exitCode = 1;
}
