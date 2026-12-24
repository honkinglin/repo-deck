import { expect, test, type Page } from '@playwright/test';

// 测的是构建好的嵌入脚本，和线上一致。
const SITE = 'http://localhost:5174/';

async function embed(page: Page, cards: string) {
  const files: string[] = [];
  page.on('request', (r) => files.push(new URL(r.url()).pathname.slice(1)));
  await page.route(`${SITE}embed.html`, (route) =>
    route.fulfill({ contentType: 'text/html', body: `<!doctype html><script type="module" src="./repo-card.js"></script>${cards}` }),
  );
  await page.goto(`${SITE}embed.html`);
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
