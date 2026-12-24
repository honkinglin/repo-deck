import { expect, test } from 'vitest';

test('没有 DOM 的环境里可以导入', async () => {
  expect(globalThis.HTMLElement).toBeUndefined();
  expect(globalThis.customElements).toBeUndefined();
  const library = await import('../../src');
  expect(Object.keys(library).sort()).toEqual(['RepoCardElement', 'RepoDeckElement']);
});
