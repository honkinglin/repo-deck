import { expect, test } from '@playwright/test';
import { deckFixtures } from '../../fixtures/decks';

test.use({ viewport: { width: 1200, height: 900 }, timezoneId: 'UTC', locale: 'zh-CN' });

test.beforeEach(async ({ page }) => {
  await page.goto('/deck.html?mode=2d');
  await expect(page.locator('repo-deck[data-state="ready"]')).toHaveCount(deckFixtures.length);
});

const cards = (id: string) => `[data-fixture="${id}"] repo-card`;

test('每面墙只请求一次', async ({ page }) => {
  const calls = await page.evaluate(() => (window as unknown as { apiCalls: string[] }).apiCalls);
  expect(calls.sort()).toEqual(deckFixtures.map((f) => `/users/${f.user}/repos`).sort());
});

test('排序、数量、列表语义', async ({ page }) => {
  await expect(page.locator(cards('deck-normal'))).toHaveCount(3);
  await expect(page.locator(cards('deck-many'))).toHaveCount(12);
  await expect(page.locator(`${cards('deck-normal')} a`).first()).toHaveAttribute('href', /\/popular$/);
  await expect(page.locator(`${cards('deck-many')} a`).first()).toHaveAttribute('href', /\/repo-099$/);
  await expect(page.locator('[data-fixture="deck-normal"]').getByRole('listitem')).toHaveCount(3);

  const deck = page.locator('[data-fixture="deck-normal"] repo-deck');
  await deck.evaluate((el) => el.setAttribute('sort', 'name'));
  await expect(page.locator(`${cards('deck-normal')} a`).first()).toHaveAttribute('href', /\/medium$/);
});

test('默认横版，可切竖版；放不下时自动换竖版', async ({ page }) => {
  const deck = page.locator('[data-fixture="deck-normal"] repo-deck');
  const shapes = () => page.locator(cards('deck-normal')).evaluateAll((all) => all.map((c) => `${(c as HTMLElement).dataset.shape} ${(c as HTMLElement).offsetWidth}`));
  expect(await shapes()).toEqual(Array(3).fill('wide 480'));
  await deck.evaluate((el) => el.setAttribute('layout', 'tall'));
  expect(await shapes()).toEqual(Array(3).fill('undefined 320'));
  await deck.evaluate((el) => el.removeAttribute('layout'));
  expect(await shapes()).toEqual(Array(3).fill('wide 480'));
  await page.setViewportSize({ width: 375, height: 800 });
  await expect(page.locator(`${cards('deck-normal')}[data-shape="compact"]`)).toHaveCount(3);
});

for (const id of ['deck-empty', 'deck-missing', 'deck-limited']) {
  test(`提示卡截图：${id}`, async ({ page }) => {
    await expect(page.locator(cards(id))).toHaveScreenshot(`${id}.png`);
  });
}

test('窄屏不横向溢出', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('deck.json 快照不访问 API', async ({ page }) => {
  await page.route('**/deck.json', (route) => route.fulfill({ json: [{ owner: 's', name: 'one' }, { owner: 's' }] }));
  const before = await page.evaluate(() => (window as unknown as { apiCalls: string[] }).apiCalls.length);
  await page.evaluate(() => {
    const deck = document.createElement('repo-deck');
    deck.id = 'snap';
    deck.setAttribute('data-src', './deck.json');
    document.body.append(deck);
  });
  await expect(page.locator('#snap[data-state="ready"] repo-card a')).toHaveAttribute('href', 'https://github.com/s/one');
  expect(await page.evaluate(() => (window as unknown as { apiCalls: string[] }).apiCalls.length)).toBe(before);
});
