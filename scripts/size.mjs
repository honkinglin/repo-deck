import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const budgets = { 'repo-card.js': 20 * 1024, 'repo-card-3d.js': 25 * 1024 };

for (const [file, limit] of Object.entries(budgets)) {
  const code = readFileSync(`dist/${file}`);
  const size = gzipSync(code).length;
  console.log(`dist/${file}：${code.length} B，gzip ${size} B（预算 ${limit} B）`);
  if (size > limit) process.exitCode = 1;
}
