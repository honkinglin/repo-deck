// 构建嵌入用的脚本：node scripts/build-lib.mjs [输出目录]
import { readFileSync } from 'node:fs';
import { build } from 'vite';

const outDir = process.argv[2] ?? 'dist';

// 主题清单只在 src/themes/index.ts 里登记一次。
const registry = readFileSync('src/themes/index.ts', 'utf8');
const themes = [...registry.matchAll(/import\('\.\/([a-z]+)'\)/g)].map((match) => match[1]);
if (!themes.length) throw new Error('src/themes/index.ts 里没有找到按需加载的主题');

/**
 * 主题不和主脚本共用代码块：文件名不带哈希，浏览器可能同时拿到旧的主脚本和新的主题。
 * 各自打包后，两边只靠 Theme 接口对接，新旧混用也不会对不上压缩后的名字。
 */
const separateThemes = {
  name: 'separate-themes',
  enforce: 'pre',
  resolveId(source, importer) {
    if (!importer?.endsWith('/src/themes/index.ts')) return null;
    const id = source.slice(2);
    return themes.includes(id) ? { id: `./repo-card-${id}.js`, external: 'absolute' } : null;
  },
};

const bundle = (entry, fileName, plugins = []) =>
  build({
    configFile: false,
    publicDir: false,
    plugins,
    build: {
      outDir,
      emptyOutDir: false,
      lib: { entry, formats: ['es'], fileName: () => fileName },
      // 3D 版和 emoji 对照表单独成块，和主文件放在一起，用相对路径加载。
      // build.minify 对 ES 库会保留空白和注释，要在 output 里再开一次才是完整压缩。
      // legal 保留第三方代码的许可声明（emoji 表）。
      rollupOptions: { output: { minify: true, comments: { legal: true }, chunkFileNames: (chunk) => (chunk.name === 'emoji-table' ? 'repo-card-emoji.js' : 'repo-card-3d.js') } },
      minify: true,
    },
  });

await Promise.all([
  bundle('src/index.ts', 'repo-card.js', [separateThemes]),
  ...themes.map((id) => bundle(`src/themes/${id}/index.ts`, `repo-card-${id}.js`)),
]);
