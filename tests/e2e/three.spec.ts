import { expect, test, type Page } from '@playwright/test';

// 默认的 headless shell 没有 WebGPU 适配器；完整版 Chromium 有。
test.use({ channel: 'chromium', viewport: { width: 1400, height: 1000 } });

// 3D 出错时会安静地退回平面版，所以测试失败时把浏览器的警告打出来。
const logs: string[] = [];
test.beforeEach(({ page }) => {
  logs.length = 0;
  page.on('console', (m) => ['warning', 'error'].includes(m.type()) && logs.push(m.text()));
});
test.afterEach(({}, info) => {
  if (info.status !== info.expectedStatus) console.log(`浏览器警告：\n${logs.join('\n') || '（无）'}`);
});

/** 记下适配器交出的设备和提交次数。 */
async function instrument(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { submits: number; device?: GPUDevice };
    w.submits = 0;
    if (!navigator.gpu) return;
    const original = navigator.gpu.requestAdapter.bind(navigator.gpu);
    navigator.gpu.requestAdapter = async (options) => {
      const adapter = await original(options);
      if (!adapter) return adapter;
      const requestDevice = adapter.requestDevice.bind(adapter);
      adapter.requestDevice = async (descriptor) => {
        const device = await requestDevice(descriptor);
        const submit = device.queue.submit.bind(device.queue);
        device.queue.submit = (buffers) => (w.submits++, submit(buffers));
        w.device = device;
        return device;
      };
      return adapter;
    };
  });
}

const submits = (page: Page) => page.evaluate(() => (window as unknown as { submits: number }).submits);
const card = '[data-fixture="normal"] repo-card';

test.describe('WebGPU 可用', () => {
  test.beforeEach(async ({ page }) => {
    await instrument(page);
    await page.goto('/');
    const hasGpu = await page.evaluate(async () => Boolean(await navigator.gpu?.requestAdapter()));
    test.skip(!hasGpu, '这台机器没有 WebGPU 适配器');
    await expect(page.locator(card)).toHaveAttribute('data-render', '3d');
  });

  test('只画可见的卡，静止后不再提交', async ({ page }) => {
    await page.waitForTimeout(1000);
    const idle = await submits(page);
    await page.waitForTimeout(1000);
    expect(await submits(page)).toBe(idle);
    await expect(page.locator('[data-fixture="rate-limited"] repo-card')).not.toHaveAttribute('data-render', '3d');

    await page.locator(card).hover({ position: { x: 280, y: 60 } });
    await page.waitForTimeout(300);
    expect(await submits(page)).toBeGreaterThan(idle);
  });

  test('翻面按钮可用键盘操作', async ({ page }) => {
    const flip = page.locator(`${card} button`);
    await flip.focus();
    await page.keyboard.press('Enter');
    await expect(flip).toHaveAttribute('aria-pressed', 'true');
    expect(page.url()).toMatch(/localhost:5173\/$/);
  });

  test('减少动态效果时：指针不触发倾斜，翻面一步到位', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForTimeout(500);
    const idle = await submits(page);
    await page.locator(card).hover({ position: { x: 280, y: 60 } });
    await page.waitForTimeout(300);
    expect(await submits(page)).toBe(idle);
    await page.locator(`${card} button`).click();
    await page.waitForTimeout(300);
    expect(await submits(page)).toBe(idle + 1);
  });

  test('切换 mode 可以来回', async ({ page }) => {
    const target = page.locator(card);
    await target.evaluate((el) => el.setAttribute('mode', '2d'));
    await expect(target).toHaveAttribute('data-render', '2d');
    await expect(target.locator('canvas')).toHaveCount(1);
    await target.evaluate((el) => el.setAttribute('mode', '3d'));
    await expect(target).toHaveAttribute('data-render', '3d');
  });

  test('设备丢失后退回平面版', async ({ page }) => {
    await page.evaluate(() => (window as unknown as { device: GPUDevice }).device.destroy());
    const target = page.locator(card);
    await expect(target).toHaveAttribute('data-render', '2d');
    await expect(target.locator('canvas')).toHaveCount(1);
    await expect(target.locator('canvas')).toBeVisible();
  });
});

test('3D 初始化期间到达的头像不会丢', async ({ page }) => {
  // 拖慢适配器，让数据和头像先到。
  await page.addInitScript(() => {
    if (!navigator.gpu) return;
    const original = navigator.gpu.requestAdapter.bind(navigator.gpu);
    navigator.gpu.requestAdapter = async (options) => {
      await new Promise((resolve) => setTimeout(resolve, 600));
      return original(options);
    };
  });
  await page.goto('/');
  test.skip(!(await page.evaluate(async () => Boolean(await navigator.gpu?.requestAdapter()))), '这台机器没有 WebGPU 适配器');
  const target = page.locator(card);
  await expect(target).toHaveAttribute('data-render', '3d');
  await page.waitForTimeout(300);
  const shot = (await target.screenshot()).toString('base64');
  // 假头像中心是黄色菱形；占位图中心是深色底白字。
  const [r, g, b] = await page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(image, 0, 0);
    return [...ctx.getImageData(Math.round(image.width / 2), Math.round((image.height * 156) / 448), 1, 1).data];
  }, shot);
  expect(r).toBeGreaterThan(200);
  expect(g).toBeGreaterThan(150);
  expect(b).toBeLessThan(120);
});

for (const [name, script] of [
  ['没有 navigator.gpu', () => Object.defineProperty(Navigator.prototype, 'gpu', { get: () => undefined })],
  ['拿不到适配器', () => void (navigator.gpu.requestAdapter = async () => null)],
  ['初始化抛错', () => void (navigator.gpu.requestAdapter = async () => Promise.reject(new Error('boom')))],
] as const) {
  test(`降级：${name}`, async ({ page }) => {
    await page.addInitScript(script);
    await page.goto('/');
    const target = page.locator(card);
    await expect(target).toHaveAttribute('data-state', 'ready');
    await page.waitForTimeout(500);
    await expect(target).not.toHaveAttribute('data-render', '3d');
    await expect(target.locator('canvas')).toHaveCount(1);
    await expect(target.locator('canvas')).toBeVisible();
    await expect(target.locator('button')).toBeHidden();
  });
}

test('mode="2d" 的页面不下载 3D 模块', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));
  await page.goto('/?mode=2d');
  await expect(page.locator(card)).toHaveAttribute('data-state', 'ready');
  await page.waitForTimeout(500);
  expect(requests.filter((url) => url.includes('render3d'))).toEqual([]);
});

test('离屏的卡释放显存，滚回来恢复原样', async ({ page }) => {
  // 统计还没销毁的纹理数。
  await page.addInitScript(() => {
    const w = window as unknown as { textures: number };
    w.textures = 0;
    if (!('GPUDevice' in window)) return;
    const create = GPUDevice.prototype.createTexture;
    GPUDevice.prototype.createTexture = function (descriptor) {
      const texture = create.call(this, descriptor);
      const destroy = texture.destroy.bind(texture);
      let alive = true;
      w.textures++;
      texture.destroy = () => {
        if (alive) w.textures--;
        alive = false;
        return destroy();
      };
      return texture;
    };
  });
  const warnings: string[] = [];
  page.on('console', (m) => m.type() === 'warning' && warnings.push(m.text()));
  await page.goto('/');
  test.skip(!(await page.evaluate(async () => Boolean(await navigator.gpu?.requestAdapter()))), '这台机器没有 WebGPU 适配器');
  const target = page.locator(card);
  await expect(target).toHaveAttribute('data-render', '3d');

  await target.locator('button').click();
  await page.mouse.move(0, 0);
  await page.waitForTimeout(1500);
  const before = await target.screenshot();
  const size = () => target.locator('canvas.gl').evaluate((c) => (c as HTMLCanvasElement).width);
  expect(await size()).toBeGreaterThan(300);

  // 来回滚两趟，纹理数不能越积越多。
  const counts: number[] = [];
  for (let i = 0; i < 2; i++) {
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    await expect.poll(size).toBe(1);
    await page.evaluate(() => scrollTo(0, 0));
    await expect.poll(size).toBeGreaterThan(300);
    await page.waitForTimeout(800);
    counts.push(await page.evaluate(() => (window as unknown as { textures: number }).textures));
  }
  expect(counts[1]).toBe(counts[0]);
  await expect(target).toHaveAttribute('data-render', '3d');
  // 翻到背面的状态也要保留。
  expect((await target.screenshot()).equals(before)).toBe(true);
  expect(warnings).toEqual([]);
});
