import { defineConfig } from 'vite';

// 生成器网页。base 用相对路径，放在 GitHub Pages 的子目录里也能用。
export default defineConfig({
  root: 'site',
  base: './',
  build: { outDir: '../dist-site', emptyOutDir: true },
  server: { port: 5174, strictPort: true },
  preview: { port: 5174, strictPort: true },
});
