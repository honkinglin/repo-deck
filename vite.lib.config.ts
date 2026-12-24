import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    lib: { entry: 'src/index.ts', formats: ['es'], fileName: () => 'repo-card.js' },
    // 3D 版单独成块，和主文件放在一起，用相对路径加载。
    rollupOptions: { output: { chunkFileNames: 'repo-card-3d.js' } },
    minify: true,
  },
});
