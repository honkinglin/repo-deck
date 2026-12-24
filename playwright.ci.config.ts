import base from './playwright.config';

/** CI 用的配置：Linux 上字体不同，截图只画不比对；没有显卡，用软件模拟的 WebGPU 跑 3D。 */
export default {
  ...base,
  forbidOnly: true,
  ignoreSnapshots: true,
  retries: 1,
  use: {
    ...base.use,
    launchOptions: {
      args: [
        '--enable-unsafe-webgpu',
        '--use-webgpu-adapter=swiftshader',
        // Linux 上 WebGPU 画布要靠 Vulkan 显示到页面，默认没有打开。
        '--enable-features=Vulkan',
        '--use-vulkan=swiftshader',
        '--disable-vulkan-surface',
      ],
    },
  },
};
