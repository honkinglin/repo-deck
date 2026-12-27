# RepoDeck 项目规格

## 1. 目标

开源作者用一行代码，就能在官网或博客里放一张有游戏感的仓库卡片，并能导出图片分享；再用一行代码，把自己的多个项目排成一面展示墙。

```html
<script type="module" src="…/repo-card.js"></script>
<repo-card repo="owner/repo" theme="holo" mode="auto"></repo-card>
<repo-deck user="owner" theme="holo" limit="12"></repo-deck>
```

第一版不做：账号、后端、公共 API、用户统计卡、GitHub README 动态图、GitHub 以外的平台。

## 2. 核心架构

```
GitHub API / 快照 → CardData → 主题.drawFace() → 卡面 Canvas
                                                   ├─ 平面版：直接显示
                                                   ├─ 3D 版：上传为 WebGPU 纹理
                                                   └─ 导出 PNG
```

建议目录：

```
src/data/       请求、缓存、清洗、稀有度
src/text/       换行、截断、中英混排、emoji
src/themes/     每个主题一个文件夹
src/render2d/   平面版
src/render3d/   WebGPU 版（按需加载）
src/element.ts  <repo-card> 组件
src/deck.ts     <repo-deck> 展示墙
site/           生成器网页
fixtures/       假数据
```

### 主题接口（草案，可在 M1 调整）

```ts
interface Theme {
  id: string;
  size: { width: number; height: number };           // 逻辑像素
  drawFace(ctx: CanvasRenderingContext2D, d: CardData): void;
  drawBack(ctx: CanvasRenderingContext2D, d: CardData): void;
  drawMask(ctx: CanvasRenderingContext2D, d: CardData): void;
  radius: number;                                    // 圆角，3D 网格用
  material: Material;                                // 3D 版的材质参数
}

interface CardData {
  owner: string; name: string; url: string;
  description: string | null; homepage: string | null; language: string | null;
  stars: number; forks: number; openIssues: number;
  license: string | null; pushedAt: string | null;
  avatar: ImageBitmap | null;
  rarity: 'common' | 'rare' | 'epic' | 'legendary';
  seed: number;                                      // 由 owner/name 哈希得到
}
```

`drawMask` 输出特效遮罩：R 为镭射强度，G 为自发光，B 为粗糙度。文字区域的镭射要弱，保证可读。

## 3. 数据

- 单张卡只请求一次 `GET /repos/{owner}/{repo}`；头像单独加载。展示墙的请求见下面“展示墙”。
- GitHub 匿名限额是每个 IP 每小时 60 次。同一仓库的并发请求要合并，localStorage 缓存 6 小时。
- 用过期缓存先显示，再后台更新。遇到限流时继续用旧数据，没有旧数据就显示提示卡。
- 支持 `data-src="./card.json"`，读取站长预先生成的快照，完全不访问 API。
- 头像以 `crossOrigin="anonymous"` 加载，否则画布被污染后不能导出，也不能传给 WebGPU。M1 先验证头像域名是否允许跨域；失败时画首字母占位图。
- 稀有度初始阈值：小于 100 为 common，100 起 rare，1000 起 epic，10000 起 legendary。阈值集中放在一处。

### 展示墙 `<repo-deck>`

- 整面墙只请求一次 `GET /users/{user}/repos?per_page=100&sort=pushed`，不为单张卡再发请求。用户和组织都适用。
- 属性：`user`（必填）、`theme`、`mode`、`layout`（默认横版，`tall` 为竖版）、`limit`（默认 12，最大 100）、`sort`（`stars` 默认，或 `pushed`、`name`）。
- 默认不显示 fork。
- 排序在浏览器里做。仓库超过 100 个时，只在最近推送的 100 个里挑选，不翻页。README 要写明这一点。
- 复用单卡的 `CardData`、主题和缓存规则；同一头像只加载一次。
- 支持 `data-src="./deck.json"` 快照。
- 用户不存在、限流、没有可显示的仓库时，画一张提示卡并写明原因。
- 布局为自适应网格；每张卡仍是可聚焦的链接，整体按列表语义提供给读屏软件。

## 4. 平面版

- 按 `devicePixelRatio` 绘制，保证高分屏清晰。
- 可以用 CSS 做轻微倾斜和高光，不引入 GPU 代码。
- Canvas 里的文字无法被读屏软件读取，所以组件要提供等价的隐藏文本，外层是真实可聚焦的 `<a>`。

## 5. 3D WebGPU 版

- 直接写 WebGPU 和 WGSL，不用 three.js：场景只有一张带厚度的圆角卡片。
- 效果：随指针倾斜、惯性回正、随视角变化的镭射、边缘高光、翻面。点卡面打开仓库，翻面用右下角单独的按钮（键盘可达）。卡背由 `seed` 程序化生成。
- 整页共用一个 `GPUDevice`；只渲染可见的卡；静止时停止渲染循环。
- 处理 `device.lost`，失败后退回平面版。
- 遵守 `prefers-reduced-motion`：关闭自动动画。
- `mode="auto"`：支持 WebGPU 就用 3D，否则平面；`2d` 和 `3d` 为手动指定，`3d` 不可用时同样降级。

## 6. 主题

只取类型的通用视觉语言，全部原创。

| id | 风格 | 平面效果 | 3D 材质 | 阶段 |
|---|---|---|---|---|
| `holo` | 集换式卡牌 | 大插画区、稀有度标记、数值栏 | 彩虹镭射 | 首发 |
| `relic` | 暗黑奇幻装备 | 深色金属边框，数据写成“词条” | 做旧金属、余烬微光 | 首发 |
| `pixel` | 复古像素 RPG | 像素边框、状态栏、对话框 | 像素化高光、扫描线 | 首发 |
| `ink` | 水墨武侠 | 宣纸、远山、飞白圆圈、朱砂印 | 哑光纸面，碎金随角度闪 | 已加 |
| `dither` | 双色抖动 | 头像直接当画面，明暗全用网点，整卡两种颜色 | 哑光，轻微扫描线 | 已加 |
| `toon` | 老动画片头 | 头像长出手脚变成角色，放射光、粗黑描边、胶片划痕 | 哑光印刷，漆面边框 | 已加 |
| `dream` | 梦幻几何 | 晚霞里的等距台阶和塔楼由仓库生成，头像是月亮，数值写在拱窗里 | 淡珠光，窗户和灯笼发光 | 已加 |
| `gilded` | 鎏金装饰艺术 | 炭灰底、扇形金线、台阶形边线，头像在拱龛里散成颜料碎片 | 金线反光闪金，底面哑光 | 已加 |
| `myth` | 神话漫画 | 橙红天幕、硬边火舌组成的日轮、大块黑色山崖，头像在日轮正中 | 火焰自发光，黑影哑光 | 已加 |
| `collage` | 拼贴漫画 | 斜切画格、青品红黄叠印花纹、错版标题，头像是剪下来的贴纸 | 油墨和贴纸亮面，纸面哑光 | 已加 |
| `craft` | 手工布艺 | 花布、毛毡和卡纸层层叠缝，头像绷在绣绷里，数值是挂在绳上的布旗 | 布和纸哑光，绣绷和纽扣反光 | 已加 |
| `mech` | 机甲工业 | 对称装甲板围着六边形反应堆，铆钉、警示斜纹和掉漆，数值是带刻度灯的仪表 | 装甲金属反光，灯自发光 | 已加 |
| `rally` | 拉力竞速 | 赛车侧面近景，头像是车门号码牌，三色拉花绕着文字走，车身溅了泥点 | 车漆清漆高光，泥点哑光 | 已加 |
| `neon` | 赛博科幻 HUD | 切角面板、霓虹描边 | 半透明玻璃、自发光 | 后续 |
| `quest` | 冒险任务告示 | 羊皮纸、火漆、手绘感 | 纸张纤维、烫金 | 后续 |

卡片上的固定文字一律用英文（仓库描述等来自 GitHub 的内容按原文显示）。数值直接用原始名称（Stars、Forks、Issues + PRs），不另起游戏化叫法；游戏感靠版式、稀有度和材质来表现。

## 7. 里程碑

**M1 平面版跑通**：数据层、文字排版、`holo` 主题、组件。
验收：无描述、超长中英混排、emoji、仓库不存在、限流五种情况都显示正常。

**M1.5 展示墙**：`<repo-deck>`，平面版。
验收：一面墙只发一次仓库请求；用户不存在、限流、没有仓库、超过 100 个仓库四种情况显示正常；窄屏不横向溢出。

**M2 3D 版跑通**：`holo` 的 WebGPU 渲染、降级逻辑。
验收：同页 12 张卡滚动流畅；静止时不持续占用 GPU；关闭 WebGPU 后自动显示平面版。

**M3 三个主题**：加入 `relic` 和 `pixel`，稳定主题接口。
验收：新增主题不需要改动渲染器代码。

**M4 生成器网页**：输入仓库或用户名、切换单卡和展示墙、切换主题和模式、复制代码、导出 PNG（单张卡）。
验收：可部署到 GitHub Pages；刷新后保留 URL 里的选择。

**M5 发布**：README、CI、npm 包、主题贡献指南、许可证。
验收：在空白 HTML 页里按 README 操作，一次成功。

## 8. 预算与测试

- 平面版核心（含一个主题）gzip 后不超过 20 KB，3D 模块不超过 25 KB；其他主题各自单独成文件，用到才下载，每个不超过 5 KB。M2 实测：平面版（含 `holo` 和展示墙）约 10 KB，3D 模块约 4.7 KB，预算维持不变。
- 单元测试：换行、截断、数字格式、稀有度、缓存、URL 过滤。
- 发布：嵌入代码指向 `/v1/`，里面是 `pnpm release` 生成并提交的文件，平时推送不会改动；不兼容的改动另开 `/v2/`，`/v1/` 保留。
- npm 包 `repo-deck` 和 `/v1/` 是同一份构建，主版本号对应 `/v1/`。发布前先运行 `pnpm release` 并提交，再改 `package.json` 的版本号，用 `pnpm publish` 发布。类型声明手写在 `types/index.d.ts`，由 `pnpm typecheck` 核对。
- 部署前在 CI 里跑全部浏览器测试；CI 字体不同，截图只画不比对，比对在 macOS 本机做。
- 截图测试：每个主题配每种 fixture，用平面版比对。3D 版只测能否启动和降级，不做逐像素比对。

## 9. 待定

- 项目名 RepoDeck、npm 包名 `repo-deck` 已定；发布前再查重（含 GitHub 同名项目和商标）
- 许可证（建议 MIT）
- 首发主题的字体，必须可再分发，并支持中文回退
