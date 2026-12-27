import { expect, test, type Page } from '@playwright/test';

// 测的是构建好的嵌入脚本，和线上一致。
const SITE = 'http://localhost:5174/';

async function embed(page: Page, cards: string) {
  const files: string[] = [];
  page.on('request', (r) => files.push(new URL(r.url()).pathname.slice(1)));
  await page.route(`${SITE}embed.html`, (route) =>
    route.fulfill({ contentType: 'text/html', body: `<!doctype html><script type="module" src="./repo-card.js"></script>${cards}` }),
  );
  // 有的测试会故意卡住主题文件；Firefox 和 WebKit 要等它下载完才算加载完成，所以不等 load。
  await page.goto(`${SITE}embed.html`, { waitUntil: 'commit' });
  return () => files.filter((f) => f.startsWith('repo-card')).sort();
}

const card = (theme: string) => `<repo-card data-src="./demo/rare.json" mode="2d" theme="${theme}"></repo-card>`;
const face = (page: Page, nth = 0) =>
  page.locator('repo-card').nth(nth).locator('canvas').evaluate((c) => (c as HTMLCanvasElement).toDataURL());

test('只下载用到的主题，同一个主题只下载一次', async ({ page }) => {
  const scripts = await embed(page, card('holo') + card('nope'));
  await expect(page.locator('repo-card[data-state="ready"]')).toHaveCount(2);
  expect(scripts()).toEqual(['repo-card.js']);

  await page.locator('body').evaluate((body, html) => body.insertAdjacentHTML('beforeend', html), card('relic') + card('relic'));
  await expect(page.locator('repo-card[data-state="ready"]')).toHaveCount(4);
  expect(scripts()).toEqual(['repo-card-relic.js', 'repo-card.js']);
  expect(await face(page, 2)).not.toBe(await face(page, 0));
});

test('主题还没到：先占位，不闪默认卡面；换主题时先留着旧卡面', async ({ page }) => {
  let release = () => {};
  const gate = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/repo-card-relic.js', async (route) => (await gate, route.continue()));
  await embed(page, card('relic') + card('holo'));
  const [slow, normal] = [page.locator('repo-card').nth(0), page.locator('repo-card').nth(1)];
  await expect(normal).toHaveAttribute('data-state', 'ready');
  await page.waitForTimeout(300);

  await expect(slow).toHaveAttribute('data-state', 'loading');
  expect(await slow.boundingBox()).toMatchObject({ width: 480, height: 270 });
  const blank = await slow.locator('canvas').evaluate((c) => {
    const { width, height } = c as HTMLCanvasElement;
    return (c as HTMLCanvasElement).getContext('2d')!.getImageData(0, 0, width, height).data.every((v) => v === 0);
  });
  expect(blank).toBe(true);

  const before = await face(page, 1);
  await normal.evaluate((el) => el.setAttribute('theme', 'relic'));
  await expect(normal).toHaveAttribute('data-state', 'loading');
  expect(await face(page, 1)).toBe(before);

  release();
  await expect(page.locator('repo-card[data-state="ready"]')).toHaveCount(2);
  expect(await face(page, 1)).toBe(await face(page, 0));
  expect(await face(page, 1)).not.toBe(before);
});

test('快速切换以最后一次为准', async ({ page }) => {
  let release = () => {};
  const gate = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/repo-card-relic.js', async (route) => (await gate, route.continue()));
  await embed(page, card('holo') + card('pixel'));
  await expect(page.locator('repo-card[data-state="ready"]')).toHaveCount(2);
  await page.locator('repo-card').nth(0).evaluate((el) => {
    el.setAttribute('theme', 'relic');
    el.setAttribute('theme', 'pixel');
  });
  release();
  await page.waitForTimeout(300);
  await expect(page.locator('repo-card').nth(0)).toHaveAttribute('data-state', 'ready');
  expect(await face(page, 0)).toBe(await face(page, 1));
});

test('主题下载失败时退回默认主题', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/repo-card-relic.js', (route) => route.abort());
  await embed(page, card('relic') + card('holo') + '<repo-deck data-src="./deck.json" theme="relic" mode="2d"></repo-deck>');
  await expect(page.locator('body > repo-card[data-state="ready"]')).toHaveCount(2);
  await expect(page.locator('repo-deck')).toHaveAttribute('data-state', 'ready');
  expect(await face(page, 0)).toBe(await face(page, 1));
  expect(errors).toEqual([]);
});

const withDescription = (page: Page, description: string) =>
  page.route('**/emoji.json', (route) => route.fulfill({ json: { owner: 'demo', name: 'emoji', stars: 40, description } }));
const emojiCard = '<repo-card data-src="./emoji.json" mode="2d"></repo-card>';

test('描述里的 emoji 短代码会换成 emoji，对照表用到才下载', async ({ page }) => {
  await withDescription(page, ':rice: react <b>高仿</b>饿了么 :octocat:');
  const scripts = await embed(page, card('holo'));
  await expect(page.locator('repo-card[data-state="ready"]')).toHaveCount(1);
  expect(scripts()).toEqual(['repo-card.js']);

  await page.locator('body').evaluate((body, html) => body.insertAdjacentHTML('beforeend', html), emojiCard);
  const target = page.locator('repo-card').nth(1);
  await expect(target).toHaveAttribute('data-state', 'ready');
  await expect(target.locator('a')).toContainText('🍚 react <b>高仿</b>饿了么 :octocat:');
  expect(scripts()).toEqual(['repo-card-emoji.js', 'repo-card.js']);
  // 导出的快照保留原文。
  expect(await target.evaluate((el) => (el as HTMLElement & { snapshot: { description: string } }).snapshot.description)).toContain(':rice:');
});

test('对照表下载失败时保留原文', async ({ page }) => {
  await withDescription(page, ':rice: demo');
  await page.route('**/repo-card-emoji.js', (route) => route.abort());
  await embed(page, emojiCard);
  await expect(page.locator('repo-card')).toHaveAttribute('data-state', 'ready');
  await expect(page.locator('repo-card a')).toContainText(':rice: demo');
});
