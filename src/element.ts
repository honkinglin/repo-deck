import { loadAvatar } from './data/avatar';
import { toCardData } from './data/card-data';
import { loader, type LoadResult } from './data/loader';
import { parseRepoId, type RepoId } from './data/repo-id';
import { parseSnapshot } from './data/sanitize';
import type { CardData, RepoSnapshot } from './data/types';
import { paint, renderCard } from './render2d';
import type { Card3D, View } from './render3d';
import { defaultTheme, getTheme } from './themes';
import { failureText, fullName } from './themes/status-text';
import type { Theme } from './themes/types';
import { BaseElement } from './base-element';
import { emojify } from './text/emoji';

const CSS = `
:host { display: inline-block; width: 320px; max-width: 100%; vertical-align: top; }
:host([data-shape]) { width: 480px; }
:host([data-shape='compact']) .wrap { max-width: 320px; margin-inline: auto; }
.probe { display: block; height: 0; }
a { display: block; position: relative; border-radius: var(--radius, 5.6% / 4%); perspective: 800px; }
a:focus-visible { outline: 3px solid #4c9aff; outline-offset: 3px; }
.card { position: relative; aspect-ratio: var(--ratio); transition: transform .2s ease-out;
  transform: rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg)); }
canvas { display: block; width: 100%; height: 100%; border-radius: inherit; }
.card, .shine { border-radius: inherit; }
:host([data-state='loading']) .card canvas { background: rgb(128 128 128 / .2); }
.shine { position: absolute; inset: 0; pointer-events: none; opacity: 0; transition: opacity .2s;
  background: radial-gradient(circle at var(--mx, 50%) var(--my, 50%), rgb(255 255 255 / .25), transparent 55%); }
a:hover .shine { opacity: 1; }
.wrap { display: block; position: relative; }
.gl { position: absolute; left: -4%; top: -6%; width: 108%; height: 112%; border-radius: 0; pointer-events: none; opacity: 0; }
.flip { position: absolute; right: 8px; bottom: 8px; width: 30px; height: 30px; padding: 0; border-radius: 50%;
  border: 1px solid rgb(255 255 255 / .5); background: rgb(0 0 0 / .65); color: #fff; font: 16px/1 system-ui, sans-serif;
  cursor: pointer; opacity: 0; }
.wrap:hover .flip, .flip:focus-visible { opacity: 1; }
@media (hover: none) { .flip { opacity: 1; } }
.wrap.three .card { transform: none; }
.wrap.three canvas:not(.gl), .wrap.three .shine { visibility: hidden; }
.wrap.three .gl { opacity: 1; }
.text { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
@media (prefers-reduced-motion: reduce) { .card { transform: none; transition: none; } }
`;

/** 横版可用宽度小于这个值时，字会缩到看不清，改用竖版。 */
const WIDE_MIN = 400;

/** 画布内容读屏软件读不到，这里给一份等价文字。 */
function describe(d: CardData): string {
  const name = fullName(d);
  const reason = failureText(d);
  if (reason) return `${name}: ${reason.title}. ${reason.detail}`;
  const number = (n: number | null) => n ?? 'unknown';
  return [
    name,
    d.description ?? 'No description',
    d.language && `Language ${d.language}`,
    `Rarity ${d.rarity}`,
    `Stars ${number(d.stars)}`,
    `Forks ${number(d.forks)}`,
    `Issues and PRs ${number(d.openIssues)}`,
    d.license && `License ${d.license}`,
    d.pushedAt && `Last push ${d.pushedAt.slice(0, 10)}`,
    d.status === 'stale' && 'Showing cached data',
  ]
    .filter(Boolean)
    .join(', ');
}

export class RepoCardElement extends BaseElement {
  static observedAttributes = ['repo', 'data-src', 'theme', 'mode', 'layout'];

  #link = document.createElement('a');
  #canvas = document.createElement('canvas');
  #text = document.createElement('span');
  #data: CardData | null = null;
  #snapshot: RepoSnapshot | null = null;
  #version = 0;
  #scheduled = false;
  #resolution: MediaQueryList | null = null;
  /** 数据由外部（展示墙）给定时，自己不再请求。 */
  #preset = false;
  #latest = 0;
  /** 正在用的主题。换主题时，新的下载完之前仍是旧的。 */
  #look: Theme = defaultTheme;
  /** 每次换主题就加一，让还在路上的旧选择作废。 */
  #choice = 0;
  #themeDone: Promise<void> | null = null;
  #loaded = false;
  #painted = false;
  #wrap = document.createElement('span');
  #flip = document.createElement('button');
  #gl: HTMLCanvasElement | null = null;
  #view: View | null = null;
  /** 每次拆掉 3D 就加一，让还在路上的初始化作废。 */
  #epoch = 0;
  #starting = false;
  /** 量可用宽度用的零高元素。它的宽度不受横竖切换影响，所以不会来回跳。 */
  #probe = document.createElement('span');
  #narrow = false;
  #room = new ResizeObserver(([entry]) => {
    const width = entry!.contentRect.width;
    // 宽度为 0 说明还没显示出来。
    if (!width || this.#tall || width < WIDE_MIN === this.#narrow) return;
    this.#narrow = !this.#narrow;
    this.#draw();
  });

  constructor() {
    super();
    const style = document.createElement('style');
    style.textContent = CSS;
    const card = document.createElement('span');
    card.className = 'card';
    card.style.display = 'block';
    const shine = document.createElement('span');
    shine.className = 'shine';
    this.#canvas.setAttribute('aria-hidden', 'true');
    this.#text.className = 'text';
    card.append(this.#canvas, shine);
    this.#link.append(card, this.#text);
    this.#wrap.className = 'wrap';
    this.#probe.className = 'probe';
    this.#flip.className = 'flip';
    this.#flip.type = 'button';
    this.#flip.textContent = '⟲';
    this.#flip.hidden = true;
    this.#flip.setAttribute('aria-label', 'Flip card');
    this.#flip.setAttribute('aria-pressed', 'false');
    this.#flip.addEventListener('click', () => {
      const flipped = this.#flip.getAttribute('aria-pressed') !== 'true';
      this.#flip.setAttribute('aria-pressed', String(flipped));
      this.#view?.flip(flipped);
    });
    this.#wrap.append(this.#link, this.#flip);
    this.attachShadow({ mode: 'open' }).append(style, this.#probe, this.#wrap);

    this.#link.addEventListener('pointermove', (event) => {
      const box = this.#link.getBoundingClientRect();
      const x = (event.clientX - box.left) / box.width;
      const y = (event.clientY - box.top) / box.height;
      card.style.setProperty('--rx', `${(0.5 - y) * 10}deg`);
      card.style.setProperty('--ry', `${(x - 0.5) * 10}deg`);
      card.style.setProperty('--mx', `${x * 100}%`);
      card.style.setProperty('--my', `${y * 100}%`);
      this.#view?.pointer({ x, y });
    });
    this.#link.addEventListener('pointerleave', () => {
      card.style.removeProperty('--rx');
      card.style.removeProperty('--ry');
      this.#view?.pointer(null);
    });
  }

  connectedCallback(): void {
    this.#watchResolution();
    this.#room.observe(this.#probe);
    this.#schedule();
    this.#sync3d();
  }

  disconnectedCallback(): void {
    this.#resolution?.removeEventListener('change', this.#onResolution);
    this.#room.disconnect();
    this.#stop3d();
  }

  attributeChangedCallback(name: string, before: string | null, after: string | null): void {
    if (before === after) return;
    // 展示墙会先设好主题、给数据，再放进页面，所以主题不等连接。
    if (name === 'theme') return this.#chooseTheme();
    if (!this.isConnected) return;
    if (name === 'layout') {
      // 重新量一次：先当作放得下，量完再决定。
      this.#narrow = false;
      this.#room.disconnect();
      this.#room.observe(this.#probe);
    }
    if (name === 'layout') this.#draw();
    else if (name === 'mode') this.#sync3d();
    else this.#schedule();
  }

  /** 直接显示一份已经拿到的数据。画完（含头像）后 resolve。 */
  async present(result: LoadResult): Promise<void> {
    this.#preset = true;
    this.#prepare();
    const version = ++this.#version;
    await this.#show(result, version, true);
    await this.#themeDone;
    if (version === this.#version) this.#finish();
  }

  /** 当前仓库的快照，可存成 card.json 供 data-src 使用；没有数据时为 null。 */
  get snapshot(): RepoSnapshot | null {
    return this.#snapshot;
  }

  /** 导出卡面 PNG（不含 CSS 倾斜和高光）。数据还没到时拒绝。 */
  async exportPNG(scale = 2): Promise<Blob> {
    if (!this.#data || this.#themeDone) throw new Error('The card has not finished loading');
    const canvas = document.createElement('canvas');
    renderCard(canvas, this.#theme, this.#data, scale);
    return new Promise((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Export failed'))), 'image/png'),
    );
  }

  /** 默认横版，写了 layout="tall" 才固定用竖版。 */
  get #tall(): boolean {
    return this.getAttribute('layout') === 'tall';
  }

  get #theme(): Theme {
    return (!this.#tall && !this.#narrow && this.#look.wide) || this.#look;
  }

  #chooseTheme(): void {
    const choice = ++this.#choice;
    const use = (theme: Theme) => {
      if (choice !== this.#choice) return;
      this.#themeDone = null;
      this.#look = theme;
      this.#draw();
      this.#settle();
    };
    const theme = getTheme(this.getAttribute('theme') ?? '');
    if (theme instanceof Promise) {
      this.#themeDone = theme.then(use);
      this.#settle();
    } else use(theme);
  }

  /** 数据和主题都到齐才算 ready。 */
  #settle(): void {
    if (this.#loaded) this.dataset.state = this.#themeDone ? 'loading' : 'ready';
  }

  #finish(): void {
    this.#loaded = true;
    this.#settle();
  }

  #onResolution = (): void => {
    this.#watchResolution();
    this.#draw();
  };

  /** 窗口拖到另一块屏幕时按新的像素比重画。 */
  #watchResolution(): void {
    this.#resolution?.removeEventListener('change', this.#onResolution);
    this.#resolution = matchMedia(`(resolution: ${devicePixelRatio}dppx)`);
    this.#resolution.addEventListener('change', this.#onResolution);
  }

  // repo 和 data-src 常常一起设置，合并成一次加载。
  #schedule(): void {
    if (this.#scheduled || this.#preset) return;
    this.#scheduled = true;
    queueMicrotask(() => {
      this.#scheduled = false;
      void this.#load();
    });
  }

  #prepare(): void {
    this.#applyShape();
    if (this.#data) return;
    const { width, height } = this.#theme.size;
    this.#loaded = false;
    this.#painted = false;
    this.dataset.state = 'loading';
    this.#canvas.width = width;
    this.#canvas.height = height;
    this.#text.textContent = 'Loading';
  }

  async #load(): Promise<void> {
    if (this.#preset) return;
    const version = ++this.#version;
    this.#data = null;
    this.#snapshot = null;
    this.#link.removeAttribute('href');
    this.#prepare();

    const src = this.getAttribute('data-src');
    const parsed = parseRepoId(this.getAttribute('repo'));
    const id: RepoId = parsed ?? { owner: '?', name: this.getAttribute('repo')?.slice(0, 60) || '?' };
    // 快照模式下 repo 可以不写，只要快照里能读出仓库。
    const linked = Boolean(parsed || src);

    const tasks: Promise<void>[] = [];
    const show = (result: LoadResult) => void tasks.push(this.#show(result, version, linked));
    if (src) show(await loader.loadFile(src, id));
    else if (parsed) await loader.load(parsed, show);
    else show({ status: 'not-found', snapshot: parseSnapshot(null, id), retryAt: null });
    await Promise.all(tasks);
    if (version === this.#version) this.#finish();
  }

  async #show(result: LoadResult, version: number, linked: boolean): Promise<void> {
    if (version !== this.#version) return;
    const order = ++this.#latest;
    const { snapshot, status, retryAt } = result;
    if (linked) this.#link.href = snapshot.url;
    this.#snapshot = status === 'ok' || status === 'stale' ? snapshot : null;
    // 快照保留原文，只在显示时把短代码换成 emoji。
    const emoji = emojify(snapshot.description ?? '');
    const shown = (text: string): RepoSnapshot => ({ ...snapshot, description: text || null });
    this.#apply(toCardData(typeof emoji === 'string' ? shown(emoji) : snapshot, status, this.#data?.avatar ?? null, retryAt));
    const [avatar, description] = await Promise.all([loadAvatar(snapshot.avatarUrl), emoji]);
    // 旧数据的头像晚到时，不能盖掉新数据。
    if (version !== this.#version || order !== this.#latest) return;
    this.#apply(toCardData(shown(description), status, avatar, retryAt));
  }

  #apply(data: CardData): void {
    this.#data = data;
    this.#text.textContent = describe(data);
    this.#draw();
  }

  #applyShape(): void {
    const { size, radius } = this.#theme;
    if (size.width > size.height) this.dataset.shape = 'wide';
    else if (this.#narrow && !this.#tall) this.dataset.shape = 'compact';
    else delete this.dataset.shape;
    this.#link.style.setProperty('--ratio', `${size.width} / ${size.height}`);
    this.#link.style.setProperty('--radius', `${(radius / size.width) * 100}% / ${(radius / size.height) * 100}%`);
  }

  #draw(): void {
    this.#applyShape();
    // 第一次画要等主题，免得先闪一下默认卡面；之后换主题时先留着旧卡面。
    if (!this.#data || (this.#themeDone && !this.#painted)) return;
    this.#painted = true;
    renderCard(this.#canvas, this.#theme, this.#data, devicePixelRatio || 1);
    if (this.#view) this.#view.update(this.#card3d());
    else this.#sync3d();
  }

  /** 3D 版用的是同一张卡面，这里只是多给卡背和遮罩。 */
  #card3d(): Card3D {
    const theme = this.#theme;
    const data = this.#data!;
    return {
      ...theme.size,
      radius: theme.radius,
      material: theme.material,
      paint: (scale) => ({
        face: paint(theme, scale, (ctx) => theme.drawFace(ctx, data)),
        back: paint(theme, scale, (ctx) => theme.drawBack(ctx, data)),
        mask: paint(theme, scale, (ctx) => theme.drawMask(ctx, data)),
      }),
    };
  }

  /** mode 为 auto（默认）或 3d 时尝试 3D；任何一步失败都留在平面版。 */
  #sync3d(): void {
    if (this.getAttribute('mode') === '2d') return this.#stop3d();
    if (this.#view || this.#starting || !this.#painted || !this.isConnected || !('gpu' in navigator)) return;
    void this.#start3d();
  }

  async #start3d(): Promise<void> {
    const epoch = this.#epoch;
    this.#starting = true;
    const canvas = document.createElement('canvas');
    canvas.className = 'gl';
    canvas.setAttribute('aria-hidden', 'true');
    try {
      // 动态加载：只用平面版的页面不会下载这部分代码。
      const { createView } = await import('./render3d');
      if (epoch !== this.#epoch) return;
      this.#link.append(canvas);
      this.#gl = canvas;
      const view = await createView(canvas, this.#card3d(), {
        ready: () => {
          if (epoch !== this.#epoch) return;
          this.#wrap.classList.add('three');
          this.#flip.hidden = false;
          this.dataset.render = '3d';
        },
        lost: () => this.#stop3d(),
      });
      if (epoch !== this.#epoch) view?.destroy();
      else if (view) {
        this.#view = view;
        // 初始化期间头像或主题可能已经变了，换成最新的。
        view.update(this.#card3d());
      }
      else canvas.remove();
    } catch (error) {
      console.warn('[repo-deck] 3D 版加载失败', error);
      canvas.remove();
    } finally {
      // 失败后不清 #starting，避免每次重画都重试；主动拆掉时由 #stop3d 清。
      if (epoch !== this.#epoch) canvas.remove();
    }
  }

  #stop3d(): void {
    this.#epoch++;
    this.#starting = false;
    this.#view?.destroy();
    this.#view = null;
    this.#gl?.remove();
    this.#gl = null;
    this.#wrap.classList.remove('three');
    this.#flip.hidden = true;
    this.#flip.setAttribute('aria-pressed', 'false');
    this.dataset.render = '2d';
  }
}
