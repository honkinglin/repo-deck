import { expect, it } from 'vitest';
import { themeIds } from '../../src/themes';

const files = import.meta.glob<string>('../../site/public/v1/*.js', { query: '?raw', import: 'default', eager: true });
const released = new Map(Object.entries(files).map(([path, code]) => [path.split('/').pop()!, code]));

// 生成器给出的代码指向 /v1/，所以官网能选的主题必须已经发布。失败时运行 pnpm release。
it('v1 里有官网提供的全部主题', () => {
  const main = released.get('repo-card.js') ?? '';
  for (const id of themeIds.slice(1)) {
    expect([...released.keys()]).toContain(`repo-card-${id}.js`);
    expect(main).toContain(`./repo-card-${id}.js`);
  }
  for (const name of ['3d', 'emoji']) expect([...released.keys()]).toContain(`repo-card-${name}.js`);
});
