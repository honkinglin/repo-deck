import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const LIMIT = 20 * 1024;
const code = readFileSync('dist/repo-card.js');
const size = gzipSync(code).length;
console.log(`dist/repo-card.js：${code.length} B，gzip ${size} B（预算 ${LIMIT} B）`);
if (size > LIMIT) process.exit(1);
