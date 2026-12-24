import base from './playwright.config';

/** CI 用的配置：系统版本和字体与本机不同，截图只画不比对；没有显卡，用软件模拟的 WebGPU 跑 3D。 */
export default {
  ...base,
  forbidOnly: true,
  ignoreSnapshots: true,
  retries: 1,
  use: { ...base.use, launchOptions: { args: ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] } },
};
