<img src="site/public/logo.svg" alt="" width="72" height="72">

# RepoDeck

[English](README.md) | 简体中文

把任意公开的 GitHub 仓库变成收藏卡，放进你的网站。浏览器支持 WebGPU 时，卡片能以 3D 倾斜、反光和翻面；不支持时，自动显示 Canvas 平面版。

![同一个仓库的 holo 和 relic 卡面](docs/images/wide.png)

**[做一张卡](https://honkinglin.github.io/repo-deck/?lang=zh)**：填仓库名，挑卡面，复制代码。

## 快速开始

把这两行贴到想显示卡片的位置：

```html
<script type="module" src="https://honkinglin.github.io/repo-deck/v1/repo-card.js"></script>
<repo-card repo="vitejs/vite" theme="holo"></repo-card>
```

不用安装，也不用申请令牌。脚本没有运行时依赖，3D 部分和 `holo` 以外的主题只在用到时才下载。

带 `/v1/` 的地址只在发布新版本时才变，并且一直兼容上面的写法。不带 `/v1/` 的同名文件跟着 `main` 分支走，随时可能变。

想展示某个用户的一面卡片墙，用 `<repo-deck>`：

```html
<script type="module" src="https://honkinglin.github.io/repo-deck/v1/repo-card.js"></script>
<repo-deck user="vitejs" theme="relic" limit="6"></repo-deck>
```

> [!NOTE]
> GitHub 会去掉 README 里的脚本，所以动态卡片在那里用不了。可以在[生成器](https://honkinglin.github.io/repo-deck/?lang=zh)里导出 PNG，当图片放进去。

## 选项

### `<repo-card>`

| 属性 | 可选值 | 默认 |
| --- | --- | --- |
| `repo` | `owner/name` | |
| `theme` | `holo`、`relic`、`pixel`、`ink`、`dither`、`toon`、`dream`、`gilded`、`myth`、`collage`、`craft`、`mech`、`rally` | `holo` |
| `layout` | `wide`（横版，480×270）、`tall`（竖版，320×448） | `wide` |
| `mode` | `2d`，关闭 3D | 能用 3D 就用 3D |
| `data-src` | 快照文件的网址，见[请求额度](#请求额度) | |

横版卡片的可用宽度不到 400 像素时会换成竖版，手机上也能看清文字。

![竖版的 holo、relic、pixel、ink、dither、toon、dream、gilded、myth、collage、craft、mech、rally 卡面](docs/images/themes.png)

### `<repo-deck>`

| 属性 | 可选值 | 默认 |
| --- | --- | --- |
| `user` | 用户名或组织名 | |
| `sort` | `stars`、`pushed`、`name` | `stars` |
| `limit` | 1 到 100 | `12` |
| `theme`、`layout`、`mode`、`data-src` | 同 `<repo-card>` | |

展示墙不包含 fork。它只从最近推送的 100 个仓库里挑选，仓库超过 100 个时，较早的可能不会出现。

### 稀有度

边框颜色和宝石数由 Star 数决定：不到 100 是 1 颗，100 起 2 颗，1,000 起 3 颗，10,000 起 4 颗。

## 请求额度

卡片在访客的浏览器里直接读取 GitHub 的公开数据。GitHub 每小时给每个 IP 60 次请求。一张卡或一面墙用 1 次，结果会在浏览器里缓存 6 小时。额度用完时，卡片显示缓存的数据；没有缓存，就说明什么时候再试。

如果页面上卡片很多，或者访问量大，可以改用快照文件，这样完全不请求 API：

1. 在[生成器](https://honkinglin.github.io/repo-deck/?lang=zh)里勾选“使用快照文件”，再点“下载快照”。
2. 把 `card.json` 放到网页的同一目录。
3. 让卡片读取它：

```html
<repo-card repo="vitejs/vite" data-src="./card.json"></repo-card>
```

展示墙用法相同，文件名是 `deck.json`。快照不会自动更新，想要新数据时重新下载。头像仍从 GitHub 加载。

## 用 npm 安装

如果你的网站有构建步骤，可以安装 npm 包，不必从我们的地址加载脚本：

```bash
npm install repo-deck
```

```js
import 'repo-deck';
```

之后照上面的写法使用 `<repo-card>` 和 `<repo-deck>`。包里带有 TypeScript 类型。服务端渲染时导入不会报错，卡片在浏览器里运行后出现。

## 自己托管

运行 `pnpm install` 和 `pnpm build`，把 `dist/` 里所有 `repo-card*.js` 文件复制到你的服务器，放在同一个目录：`repo-card.js` 会从那里加载 3D 部分、其他主题和 emoji 对照表。

## 开发

需要 Node.js 22.12 以上和 pnpm。

| 命令 | 作用 |
| --- | --- |
| `pnpm dev` | 用假数据预览各种卡片状态，地址是 `localhost:5173` |
| `pnpm dev:site` | 运行生成器，地址是 `localhost:5174` |
| `pnpm typecheck` | 检查类型 |
| `pnpm test` | 运行单元测试 |
| `pnpm test:e2e` | 运行浏览器测试，基准截图是 macOS 的 |
| `pnpm release` | 把卡片库打包到 `site/public/v1`，也就是各网站实际加载的文件。改动准备好给所有人用时运行，再提交结果 |
| `pnpm size` | 构建卡片库并检查体积 |

## 参与贡献

欢迎贡献新主题。[主题指南](CONTRIBUTING.zh-CN.md)里有一个可以直接改的完整示例。

## 许可证

[MIT](LICENSE)。官网使用的字体 [Chakra Petch](https://fontsource.org/fonts/chakra-petch) 单独采用 [SIL Open Font License 1.1](site/public/OFL.txt)。
