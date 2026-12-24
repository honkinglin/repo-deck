import { expect, test, type Page } from '@playwright/test';
import { fixtures } from '../../fixtures';
import { deckFixtures } from '../../fixtures/decks';

const SITE = 'http://localhost:5174/';
/** 一手牌里最前面的那张。 */
const FRONT = '.slot[data-pos="front"] repo-card';
test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

/** 用假数据代替 GitHub，返回实际请求过的路径。 */
async function stub(page: Page): Promise<string[]> {
  const calls: string[] = [];
  await page.route('https://api.github.com/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    calls.push(path);
    const hit = fixtures.find((f) => path === `/repos/${f.repo}`) ?? deckFixtures.find((f) => path === `/users/${f.user}/repos`);
    const { status, body } = hit?.response ?? { status: 404, body: {} };
    return route.fulfill({ status, json: body, headers: { 'access-control-allow-origin': '*' } });
  });
  return calls;
}

test('输入仓库、换主题、刷新后保留，且不重复请求', async ({ page }) => {
  const calls = await stub(page);
  await page.goto(SITE);
  await page.getByLabel('仓库或用户名').fill('https://github.com/demo-user/normal');
  await page.getByRole('button', { name: '生成' }).click();
  await expect(page.locator(FRONT)).toHaveAttribute('data-state', 'ready');

  await page.getByRole('radio', { name: 'pixel' }).check();
  await page.getByRole('radio', { name: '平面' }).check();
  expect(page.url()).toBe(`${SITE}?q=demo-user/normal&theme=pixel&mode=2d`);

  await page.reload();
  await expect(page.locator(FRONT)).toHaveAttribute('data-state', 'ready');
  await expect(page.locator(FRONT)).toHaveAttribute('theme', 'pixel');
  await expect(page.getByRole('radio', { name: 'pixel' })).toBeChecked();
  await expect(page.getByLabel('仓库或用户名')).toHaveValue('demo-user/normal');
  expect(calls).toEqual(['/repos/demo-user/normal']);
});

test('复制的代码在别的页面能直接用', async ({ page }) => {
  await stub(page);
  await page.goto(`${SITE}?q=demo-user/normal&theme=relic&mode=2d`);
  await page.getByRole('button', { name: '复制代码' }).click();
  await expect(page.getByRole('status')).toHaveText('已复制代码。');
  const code = await page.evaluate(() => navigator.clipboard.readText());
  // 不管从哪个网址复制，都指向固定的主站。这里用本地构建顶替线上文件。
  expect(code).toContain('src="https://honkinglin.github.io/repo-deck/repo-card.js"');
  await page.route('https://honkinglin.github.io/repo-deck/*', async (route) => {
    const file = new URL(route.request().url()).pathname.split('/').pop();
    const response = await route.fetch({ url: `${SITE}${file}` });
    await route.fulfill({ response, headers: { ...response.headers(), 'access-control-allow-origin': '*' } });
  });

  await page.route('http://localhost:5174/blank.html', (route) =>
    route.fulfill({ contentType: 'text/html', body: `<!doctype html>${code}` }),
  );
  await page.goto(`${SITE}blank.html`);
  await expect(page.locator('repo-card')).toHaveAttribute('data-state', 'ready');
  await expect(page.locator('repo-card a')).toHaveAttribute('href', 'https://github.com/demo-user/normal');
});

test('导出 PNG 和快照', async ({ page }) => {
  await stub(page);
  await page.goto(`${SITE}?q=demo-user/normal`);
  const png = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出 PNG' }).click();
  expect((await png).suggestedFilename()).toBe('demo-user-normal-holo.png');
  const json = page.waitForEvent('download');
  await page.getByRole('button', { name: '下载快照' }).click();
  expect((await json).suggestedFilename()).toBe('card.json');
});

test('展示墙：选项生效，没有 PNG 导出', async ({ page }) => {
  const calls = await stub(page);
  await page.goto(`${SITE}?q=deck-many&limit=3&mode=2d`);
  await expect(page.locator('repo-deck repo-card')).toHaveCount(3);
  await page.getByLabel('排序').selectOption('name');
  await expect(page.locator('repo-deck repo-card a').first()).toHaveAttribute('href', /repo-000$/);
  await expect(page.getByRole('button', { name: '导出 PNG' })).toBeHidden();
  expect(calls).toHaveLength(1);
});

test('输入错误有提示；仓库不存在时不能下载快照', async ({ page }) => {
  await stub(page);
  await page.goto(SITE);
  await page.getByLabel('仓库或用户名').fill('a b c');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert')).toContainText('看不懂');
  await page.getByLabel('仓库或用户名').fill('demo-user/not-found');
  await page.keyboard.press('Enter');
  await expect(page.locator(FRONT)).toHaveAttribute('data-state', 'ready');
  await expect(page.getByRole('button', { name: '下载快照' })).toBeDisabled();
});

test('窄屏不横向溢出', async ({ page }) => {
  await stub(page);
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto(`${SITE}?q=demo-user/normal&mode=2d`);
  await expect(page.locator(FRONT)).toHaveAttribute('data-state', 'ready');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('首页示例不消耗 API 额度；点后面的牌会换到最前', async ({ page }) => {
  const calls = await stub(page);
  await page.goto(SITE);
  await expect(page.locator(FRONT)).toHaveAttribute('data-state', 'ready');
  await expect(page.locator(FRONT)).toHaveAttribute('theme', 'holo');
  await page.waitForTimeout(700);
  const back = (await page.locator('[data-card="relic"]').boundingBox())!;
  await page.mouse.click(back.x + back.width - 40, back.y + back.height / 2);
  await expect(page.locator(FRONT)).toHaveAttribute('theme', 'relic');
  await expect(page.getByRole('radio', { name: 'relic' })).toBeChecked();
  expect(page.url()).toBe(`${SITE}?theme=relic`);
  expect(calls).toEqual([]);
});

test('横竖切换：预览、代码、网址和导出同步，展示墙没有这个选项', async ({ page }) => {
  const calls = await stub(page);
  await page.goto(`${SITE}?q=demo-user/normal&mode=2d`);
  const front = page.locator(FRONT);
  await expect(front).toHaveAttribute('data-state', 'ready');
  await page.getByRole('radio', { name: '横版' }).check();
  await expect(front).toHaveAttribute('data-shape', 'wide');
  await expect(page.locator('#code')).toContainText('layout="wide"');
  expect(page.url()).toContain('layout=wide');
  const png = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出 PNG' }).click();
  expect((await png).suggestedFilename()).toBe('demo-user-normal-holo-wide.png');

  await page.reload();
  await expect(page.getByRole('radio', { name: '横版' })).toBeChecked();
  await expect(front).toHaveAttribute('data-shape', 'wide');
  for (const width of [320, 600, 768, 961]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(front).toHaveAttribute('data-shape', width < 600 ? 'compact' : 'wide');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }

  await page.getByRole('radio', { name: '竖版' }).check();
  await expect(front).not.toHaveAttribute('data-shape');
  await expect(page.locator('#code')).not.toContainText('layout');
  expect(calls).toEqual(['/repos/demo-user/normal']);

  await page.getByLabel('仓库或用户名').fill('deck-many');
  await page.getByRole('button', { name: '生成' }).click();
  await expect(page.getByRole('radio', { name: '横版' })).toBeHidden();
});
