# 贡献一套主题

[English](CONTRIBUTING.md) | 简体中文

一套主题就是一个 TypeScript 文件，用 Canvas 2D 画出卡片。3D 版直接把这张画当纹理，所以不用写任何 3D 代码。

## 动手之前

先开一个 issue 说说想做的风格，最好附一张草图。[docs/THEMES.md](docs/THEMES.md) 列出了已有的和计划中的主题。

能被接受的主题要做到：

- **原创。** 可以参考某一类游戏的通用风格，不能参照某一款游戏。不使用、也不模仿任何游戏的名称、Logo、字体、素材、角色、符号和界面。
- **一眼能认出不同。** 换掉的是媒介和构图，不只是颜色。
- **全部用代码画。** 不用图片文件和网络字体，不加新依赖。

需要 Node.js 22.12 以上和 pnpm。先运行一次 `pnpm install`。

## 1. 写主题

取一个只含小写字母 `a` 到 `z` 的 id，带数字或连字符的 id 构建时识别不到。新建 `src/themes/<id>/index.ts`，把[英文版里的完整示例](CONTRIBUTING.md#1-write-the-theme)复制进去再改，示例的 id 是 `plain`。

要遵守的规则：

- 两种尺寸是固定的：竖版 320×448，横版 480×270。
- 任何字段都可能是 `null`，包括 `avatar`、`description`、`language` 和所有数字。
- 名称和描述是别人写的，可能非常长。用 `maxWidth`、`fitSize` 和 `wrapText`，保证文字不超出自己的区域。
- 随机图案用 `random(d.seed)`，不要用 `Math.random()`。正面、背面和遮罩是分开画的，图案必须对得上。
- 卡面文字用英文，三个数值的名称是 Stars、Forks 和 Issues + PRs。
- 文字和背景的对比度不低于 4.5:1。

### 遮罩和材质

`drawMask` 告诉 3D 版每块区域怎么反光。每个颜色通道的范围是 0 到 255：

| 通道 | 效果 | 会乘以哪个材质参数 |
| --- | --- | --- |
| 红 | 镭射或碎金闪光，文字下面要弱 | `holo`、`glitter` |
| 绿 | 自发光 | `emissive` |
| 蓝 | 粗糙度，255 是哑光 | `roughness` |

`pixelate` 是像素块的大小，`scanline` 是扫描线的强度，填 0 就是关闭。

## 2. 登记主题

1. 在 `src/themes/index.ts` 的 `loaders` 里加一行：

   ```ts
   ['plain', () => import('./plain').then((m) => m.plain)],
   ```

2. 在 `site/style.css` 里其他 `[data-theme='…']` 旁边，给官网加一段配色。复制一段再改颜色就行。它决定卡片周围的桌面和控件，所以 `--mat` 要选一个其他主题没用过的深色。

## 3. 看效果

| 命令 | 地址 | 看什么 |
| --- | --- | --- |
| `pnpm dev` | `localhost:5173/?theme=plain` | 所有示例卡：缺字段、长文字、各种错误 |
| | `localhost:5173/?theme=plain&layout=wide` | 同样的内容，横版 |
| | 在上面任一地址后加 `&mode=2d` | 平面版 |
| `pnpm dev:site` | `localhost:5174` | 官网上的效果，中英文都看 |

在 3D 版里翻几张卡，再让指针划过卡面。示例数据不会请求 GitHub API。

## 4. 更新测试和文档

- `tests/unit/themes.test.ts`：把 id 加进列表。
- `tests/e2e/preview.spec.ts`：两个列表都加上 id。
- `tests/e2e/site.spec.ts`：官网把最后一套主题摆在 `holo` 左边，把那里的名字换成你的。
- `README.md` 和 `README.zh-CN.md`：在 `theme` 那一行加上 id。

然后运行：

```bash
pnpm release
pnpm typecheck
pnpm test
pnpm size
```

`pnpm release` 会更新 `site/public/v1` 里的文件，官网的嵌入代码用的就是它们，要和改动一起提交。主题压缩（gzip）后超过 5 KB 时，`pnpm size` 会失败。

如果用的是 Mac，再生成基准截图并一起提交：

```bash
pnpm exec playwright install chromium
pnpm test:e2e --update-snapshots=missing
```

提交前逐张看一遍新截图，再运行一次 `pnpm test:e2e`，确认全部通过。没有 Mac 就跳过这一步，在 PR 里说明一下。

## 5. 开 PR

附上横版和竖版的截图，用一句话说明创意从哪来。提交贡献即表示你同意以 [MIT 许可证](LICENSE)发布它。
