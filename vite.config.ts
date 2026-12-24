import { defineConfig } from 'vite';

// M0 只有预览页；组件库和生成器网页的构建配置在后续里程碑加。
export default defineConfig({
  root: 'preview',
  // fixtures 里的头像地址写死了这个端口。
  server: { port: 5173, strictPort: true },
});
