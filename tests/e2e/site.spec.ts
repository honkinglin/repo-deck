import { expect, test, type Page } from '@playwright/test';
import { fixtures } from '../../fixtures';
import { deckFixtures } from '../../fixtures/decks';

const SITE = 'http://localhost:5174/';
/** 一手牌里最前面的那张。 */
const FRONT = '.slot[data-pos="front"] repo-card';
// 只有 Chromium 认得剪贴板权限。
test.use({ permissions: async ({ browserName }, use) => use(browserName === 'chromium' ? ['clipboard-read', 'clipboard-write'] : []) });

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
  await page.getByLabel('Repository or username').fill('https://github.com/demo-user/normal');
  await page.getByRole('button', { name: 'Create' }).click();
  await expect(page.locator(FRONT)).toHaveAttribute('data-state', 'ready');

  await page.getByRole('radio', { name: 'pixel' }).check();
  await page.getByRole('radio', { name: 'Flat' }).check();
  expect(page.url()).toBe(`${SITE}?q=demo-user/normal&theme=pixel&mode=2d`);

  await page.reload();
  await expect(page.locator(FRONT)).toHaveAttribute('data-state', 'ready');
  await expect(page.locator(FRONT)).toHaveAttribute('theme', 'pixel');
  await expect(page.getByRole('radio', { name: 'pixel' })).toBeChecked();
  await expect(page.getByLabel('Repository or username')).toHaveValue('demo-user/normal');
  expect(calls).toEqual(['/repos/demo-user/normal']);
});

test('复制的代码在别的页面能直接用', async ({ page, browserName }) => {
  await stub(page);
  await page.goto(`${SITE}?q=demo-user/normal&theme=relic&mode=2d`);
  await page.getByRole('button', { name: 'Copy code' }).click();
  await expect(page.getByRole('status')).toHaveText('Code copied.');
  // WebKit 不让测试读剪贴板，改读页面上显示的代码。
  const code = browserName === 'webkit' ? await page.locator('#code').innerText() : await page.evaluate(() => navigator.clipboard.readText());
  // 不管从哪个网址复制，都指向固定的主站。这里用本地构建顶替线上文件。
  expect(code).toContain('src="https://honkinglin.github.io/repo-deck/v1/repo-card.js"');
  await page.route('https://honkinglin.github.io/repo-deck/**', async (route) => {
    const file = new URL(route.request().url()).pathname.replace('/repo-deck/', '');
    // 不用 route.fetch：Firefox 会带上原来的 Host，本地预览服务器会拒绝。
    const response = await page.request.get(`${SITE}${file}`);
    await route.fulfill({ body: await response.body(), contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } });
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
  await page.getByRole('button', { name: 'Export PNG' }).click();
  expect((await png).suggestedFilename()).toBe('demo-user-normal-holo.png');
  const json = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download snapshot' }).click();
  expect((await json).suggestedFilename()).toBe('card.json');
});

test('展示墙：选项生效，没有 PNG 导出', async ({ page }) => {
  const calls = await stub(page);
  await page.goto(`${SITE}?q=deck-many&limit=3&mode=2d`);
  await expect(page.locator('repo-deck repo-card')).toHaveCount(3);
  await page.getByLabel('Sort by').selectOption('name');
  await expect(page.locator('repo-deck repo-card a').first()).toHaveAttribute('href', /repo-000$/);
  await expect(page.getByRole('button', { name: 'Export PNG' })).toBeHidden();
  expect(calls).toHaveLength(1);
});

test('输入错误有提示；仓库不存在时不能下载快照', async ({ page }) => {
  await stub(page);
  await page.goto(SITE);
  await page.getByLabel('Repository or username').fill('a b c');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert')).toContainText('Enter owner/repo');
  await page.getByLabel('Repository or username').fill('demo-user/not-found');
  await page.keyboard.press('Enter');
  await expect(page.locator(FRONT)).toHaveAttribute('data-state', 'ready');
  await expect(page.getByRole('button', { name: 'Download snapshot' })).toBeDisabled();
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
  // 横版叠放时，后面那张只露出下半截。
  await page.mouse.click(back.x + back.width / 2, back.y + back.height - 40);
  await expect(page.locator(FRONT)).toHaveAttribute('theme', 'relic');
  await expect(page.getByRole('radio', { name: 'relic' })).toBeChecked();
  expect(page.url()).toBe(`${SITE}?theme=relic`);
  expect(calls).toEqual([]);
});

test('横竖切换：预览、代码、网址和导出同步，展示墙也一样', async ({ page }) => {
  const calls = await stub(page);
  await page.goto(`${SITE}?q=demo-user/normal&mode=2d`);
  const front = page.locator(FRONT);
  await expect(front).toHaveAttribute('data-state', 'ready');
  // 默认横版，不用选，代码和网址里也不写。
  await expect(page.getByRole('radio', { name: 'Wide' })).toBeChecked();
  await expect(front).toHaveAttribute('data-shape', 'wide');
  await expect(page.locator('#code')).not.toContainText('layout');
  expect(page.url()).not.toContain('layout');
  const png = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export PNG' }).click();
  expect((await png).suggestedFilename()).toBe('demo-user-normal-holo.png');

  for (const width of [320, 600, 768, 961]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(front).toHaveAttribute('data-shape', width < 600 ? 'compact' : 'wide');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }

  await page.getByRole('radio', { name: 'Tall' }).check();
  await expect(front).not.toHaveAttribute('data-shape');
  await expect(page.locator('#code')).toContainText('layout="tall"');
  const tallPng = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export PNG' }).click();
  expect((await tallPng).suggestedFilename()).toBe('demo-user-normal-holo-tall.png');
  expect(page.url()).toContain('layout=tall');
  await page.reload();
  await expect(page.getByRole('radio', { name: 'Tall' })).toBeChecked();
  await expect(front).toHaveAttribute('data-state', 'ready');
  await expect(front).not.toHaveAttribute('data-shape');
  expect(calls).toEqual(['/repos/demo-user/normal']);

  await page.getByLabel('Repository or username').fill('deck-many');
  await page.getByRole('button', { name: 'Create' }).click();
  const wall = page.locator('repo-deck repo-card');
  await expect(wall).toHaveCount(12);
  await expect(page.getByRole('radio', { name: 'Tall' })).toBeChecked();
  await expect(page.locator('repo-deck repo-card[data-shape]')).toHaveCount(0);
  await page.getByRole('radio', { name: 'Wide' }).check();
  await expect(page.locator('repo-deck repo-card[data-shape="wide"]')).toHaveCount(12);
  await expect(page.locator('#code')).not.toContainText('layout');
  expect(calls).toHaveLength(2);
});

test('默认英文；切到中文后网址、文案同步，不重新加载卡片', async ({ page }) => {
  const calls = await stub(page);
  await page.goto(`${SITE}?q=demo-user/normal&mode=2d`);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator(FRONT)).toHaveAttribute('data-state', 'ready');
  // 语言链接是图标，“中文”只写在它的名称里。
  expect((await page.locator('body').innerText()).match(/[\u4e00-\u9fff]+/g)).toBeNull();

  await page.getByRole('link', { name: '中文' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
  await expect(page).toHaveTitle(/收藏卡/);
  await expect(page.getByRole('button', { name: '生成' })).toBeVisible();
  await expect(page.getByRole('region', { name: '卡片预览' })).toBeVisible();
  expect(page.url()).toContain('lang=zh');
  await page.getByLabel('使用快照文件').check();
  await expect(page.locator('#snapshot-hint')).toContainText('下载快照');

  await page.reload();
  await expect(page.getByLabel('仓库或用户名')).toHaveValue('demo-user/normal');
  for (const width of [320, 1000]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
  await page.getByRole('link', { name: 'English' }).click();
  await expect(page.getByRole('button', { name: 'Create' })).toBeVisible();
  await expect(page.locator('#snapshot-hint')).toContainText('Download snapshot');
  expect(page.url()).not.toContain('lang');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  expect(calls).toEqual(['/repos/demo-user/normal']);
});

test('牌桌只摆当前主题和前后各一张，换主题时跟着轮换', async ({ page }) => {
  await stub(page);
  await page.goto(`${SITE}?mode=2d`);
  const shown = () => page.locator('.slot[data-pos]').evaluateAll((all) => all.map((s) => `${(s as HTMLElement).dataset.pos} ${(s as HTMLElement).dataset.card}`).sort());
  await expect(page.locator(FRONT)).toHaveAttribute('data-state', 'ready');
  expect(await shown()).toEqual(['front holo', 'left collage', 'right relic']);
  await expect(page.locator('#fan repo-card')).toHaveCount(3);

  await page.getByRole('radio', { name: 'pixel' }).check();
  expect(await shown()).toEqual(['front pixel', 'left relic', 'right ink']);
  await expect(page.locator('#fan repo-card')).toHaveCount(3);
  await page.getByRole('radio', { name: 'ink' }).check();
  await expect(page.locator(FRONT)).toHaveAttribute('data-state', 'ready');
  await expect(page.locator('#code')).toContainText('theme="ink"');
});
