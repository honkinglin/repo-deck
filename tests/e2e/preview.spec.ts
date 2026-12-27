import { expect, test } from '@playwright/test';
import { fixtures } from '../../fixtures';

test.use({ viewport: { width: 1200, height: 900 }, timezoneId: 'UTC', locale: 'zh-CN' });

test.beforeEach(async ({ page }) => {
  await page.goto('/?mode=2d');
  await expect(page.locator('repo-card[data-state="ready"]')).toHaveCount(fixtures.length);
});

for (const fixture of fixtures) {
  test(`截图：${fixture.id}`, async ({ page }) => {
    const card = page.locator(`[data-fixture="${fixture.id}"] repo-card`);
    await expect(card).toHaveScreenshot(`${fixture.id}.png`);
  });
}

for (const theme of ['relic', 'pixel', 'ink', 'dither', 'toon', 'dream', 'gilded', 'myth', 'collage', 'craft', 'mech', 'rally']) {
  test(`主题截图：${theme}`, async ({ page }) => {
    await page.goto(`/?mode=2d&theme=${theme}`);
    await expect(page.locator('repo-card[data-state="ready"]')).toHaveCount(fixtures.length);
    for (const fixture of fixtures) {
      const card = page.locator(`[data-fixture="${fixture.id}"] repo-card`);
      await expect.soft(card).toHaveScreenshot(`${theme}-${fixture.id}.png`);
    }
  });
}

for (const theme of ['holo', 'relic', 'pixel', 'ink', 'dither', 'toon', 'dream', 'gilded', 'myth', 'collage', 'craft', 'mech', 'rally']) {
  test(`横版截图：${theme}`, async ({ page }) => {
    await page.goto(`/?mode=2d&layout=wide&theme=${theme}`);
    await expect(page.locator('repo-card[data-state="ready"]')).toHaveCount(fixtures.length);
    const prefix = theme === 'holo' ? 'wide' : `wide-${theme}`;
    for (const fixture of fixtures) {
      const card = page.locator(`[data-fixture="${fixture.id}"] repo-card`);
      await expect.soft(card).toHaveScreenshot(`${prefix}-${fixture.id}.png`);
    }
  });
}

test('横版：放不下时换回竖版，变宽后恢复', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?mode=2d&layout=wide');
  const card = page.locator('[data-fixture="normal"] repo-card');
  const canvas = card.locator('canvas');
  await expect(card).toHaveAttribute('data-shape', 'wide');
  await expect(canvas).toHaveJSProperty('width', 480);

  await page.setViewportSize({ width: 375, height: 800 });
  await expect(card).toHaveAttribute('data-shape', 'compact');
  await expect(canvas).toHaveJSProperty('height', 448);
  expect((await canvas.boundingBox())!.width).toBe(320);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);

  await page.setViewportSize({ width: 1200, height: 900 });
  await expect(card).toHaveAttribute('data-shape', 'wide');
  await expect(canvas).toHaveJSProperty('height', 270);

  // 不写 layout 就是横版。
  await card.evaluate((el) => el.removeAttribute('layout'));
  await expect(card).toHaveAttribute('data-shape', 'wide');
  await card.evaluate((el) => el.setAttribute('layout', 'tall'));
  await expect(card).not.toHaveAttribute('data-shape');
  await expect(canvas).toHaveJSProperty('height', 448);
  expect(errors).toEqual([]);
});

test('切换 theme 属性会重画', async ({ page }) => {
  const card = page.locator('[data-fixture="normal"] repo-card');
  await card.evaluate((el) => el.setAttribute('theme', 'pixel'));
  await expect(card).toHaveScreenshot('pixel-normal.png');
  await card.evaluate((el) => el.removeAttribute('theme'));
  await expect(card).toHaveScreenshot('normal.png');
});

test('链接安全、有等价文字、尺寸一致、可导出', async ({ page }) => {
  const info = await page.locator('repo-card').evaluateAll((cards) =>
    cards.map((card) => {
      const link = card.shadowRoot!.querySelector('a')!;
      const box = card.getBoundingClientRect();
      return { href: link.href, text: link.textContent, size: `${box.width}x${box.height}` };
    }),
  );
  for (const { href, text } of info) {
    expect(href).toMatch(/^https:\/\/github\.com\//);
    expect(text).toContain('demo-user/');
  }
  expect(new Set(info.map((i) => i.size))).toEqual(new Set(['320x448']));

  // 头像没有污染画布时才能导出。
  const size = await page
    .locator('[data-fixture="normal"] repo-card')
    .evaluate(async (card) => (await (card as HTMLElement & { exportPNG(): Promise<Blob> }).exportPNG()).size);
  expect(size).toBeGreaterThan(1000);
});

test('没有页面错误，窄屏不横向溢出', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 320, height: 700 });
  await page.reload();
  await expect(page.locator('repo-card[data-state="ready"]')).toHaveCount(fixtures.length);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  expect(errors).toEqual([]);
});

test('data-src 快照不访问 API', async ({ page }) => {
  await page.route('**/card.json', (route) =>
    route.fulfill({ json: { owner: 'snap', name: 'shot', stars: 1234, homepage: 'javascript:alert(1)' } }),
  );
  const result = await page.evaluate(async () => {
    let apiCalls = 0;
    const original = window.fetch;
    window.fetch = (input, init) => {
      if (String(input).includes('api.github.com')) apiCalls++;
      return original(input, init);
    };
    const card = document.createElement('repo-card');
    card.setAttribute('data-src', './card.json');
    document.body.append(card);
    await new Promise<void>((resolve) => {
      const check = () => (card.dataset.state === 'ready' ? resolve() : setTimeout(check, 10));
      check();
    });
    const link = card.shadowRoot!.querySelector('a')!;
    return { apiCalls, href: link.href, text: link.textContent };
  });
  expect(result.apiCalls).toBe(0);
  expect(result.href).toBe('https://github.com/snap/shot');
  expect(result.text).toContain('Stars 1234');
  expect(result.text).not.toContain('javascript:');
});
