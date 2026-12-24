import { loadAvatar } from './data/avatar';
import { toCardData } from './data/card-data';
import { loader, type LoadResult } from './data/loader';
import { parseRepoId, type RepoId } from './data/repo-id';
import { parseSnapshot } from './data/sanitize';
import type { CardData } from './data/types';
import { renderCard } from './render2d';
import { holo } from './themes/holo';
import { failureText, fullName } from './themes/status-text';
import type { Theme } from './themes/types';

const themes = new Map<string, Theme>([[holo.id, holo]]);

const CSS = `
:host { display: inline-block; width: 320px; max-width: 100%; vertical-align: top; }
a { display: block; position: relative; border-radius: 5.6% / 4%; perspective: 800px; }
a:focus-visible { outline: 3px solid #4c9aff; outline-offset: 3px; }
.card { position: relative; aspect-ratio: var(--ratio); transition: transform .2s ease-out;
  transform: rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg)); }
canvas { display: block; width: 100%; height: 100%; border-radius: inherit; }
.card, .shine { border-radius: inherit; }
.shine { position: absolute; inset: 0; pointer-events: none; opacity: 0; transition: opacity .2s;
  background: radial-gradient(circle at var(--mx, 50%) var(--my, 50%), rgb(255 255 255 / .25), transparent 55%); }
a:hover .shine { opacity: 1; }
.text { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
@media (prefers-reduced-motion: reduce) { .card { transform: none; transition: none; } }
`;

/** 画布内容读屏软件读不到，这里给一份等价文字。 */
function describe(d: CardData): string {
  const name = fullName(d);
  const reason = failureText(d);
  if (reason) return `${name}：${reason.title}。${reason.detail}`;
  const number = (n: number | null) => n ?? '未知';
  return [
    name,
    d.description ?? '没有描述',
    d.language && `语言 ${d.language}`,
    `稀有度 ${d.rarity}`,
    `Stars ${number(d.stars)}`,
    `Forks ${number(d.forks)}`,
    `Issues 和 PR ${number(d.openIssues)}`,
    d.license && `许可证 ${d.license}`,
    d.pushedAt && `最近推送 ${d.pushedAt.slice(0, 10)}`,
    d.homepage && `主页 ${d.homepage}`,
    d.status === 'stale' && '当前显示的是缓存数据',
  ]
    .filter(Boolean)
    .join('，');
}

export class RepoCardElement extends HTMLElement {
  static observedAttributes = ['repo', 'data-src', 'theme'];

  #link = document.createElement('a');
  #canvas = document.createElement('canvas');
  #text = document.createElement('span');
  #data: CardData | null = null;
  #version = 0;
  #scheduled = false;
  #resolution: MediaQueryList | null = null;
  /** 数据由外部（展示墙）给定时，自己不再请求。 */
  #preset = false;
  #latest = 0;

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
    this.attachShadow({ mode: 'open' }).append(style, this.#link);

    this.#link.addEventListener('pointermove', (event) => {
      const box = this.#link.getBoundingClientRect();
      const x = (event.clientX - box.left) / box.width;
      const y = (event.clientY - box.top) / box.height;
      card.style.setProperty('--rx', `${(0.5 - y) * 10}deg`);
      card.style.setProperty('--ry', `${(x - 0.5) * 10}deg`);
      card.style.setProperty('--mx', `${x * 100}%`);
      card.style.setProperty('--my', `${y * 100}%`);
    });
    this.#link.addEventListener('pointerleave', () => {
      card.style.removeProperty('--rx');
      card.style.removeProperty('--ry');
    });
  }

  connectedCallback(): void {
    this.#watchResolution();
    this.#schedule();
  }

  disconnectedCallback(): void {
    this.#resolution?.removeEventListener('change', this.#onResolution);
  }

  attributeChangedCallback(name: string, before: string | null, after: string | null): void {
    if (before === after || !this.isConnected) return;
    if (name === 'theme') this.#draw();
    else this.#schedule();
  }

  /** 直接显示一份已经拿到的数据。画完（含头像）后 resolve。 */
  async present(result: LoadResult): Promise<void> {
    this.#preset = true;
    this.#prepare();
    const version = ++this.#version;
    await this.#show(result, version, true);
    if (version === this.#version) this.dataset.state = 'ready';
  }

  /** 导出卡面 PNG（不含 CSS 倾斜和高光）。数据还没到时拒绝。 */
  async exportPNG(scale = 2): Promise<Blob> {
    if (!this.#data) throw new Error('卡片还没有加载完成');
    const canvas = document.createElement('canvas');
    renderCard(canvas, this.#theme, this.#data, scale);
    return new Promise((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('导出失败'))), 'image/png'),
    );
  }

  get #theme(): Theme {
    return themes.get(this.getAttribute('theme') ?? '') ?? holo;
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
    const { width, height } = this.#theme.size;
    this.#link.style.setProperty('--ratio', `${width} / ${height}`);
    if (this.#data) return;
    this.dataset.state = 'loading';
    this.#canvas.width = width;
    this.#canvas.height = height;
    this.#text.textContent = '加载中';
  }

  async #load(): Promise<void> {
    if (this.#preset) return;
    const version = ++this.#version;
    this.#data = null;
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
    if (version === this.#version) this.dataset.state = 'ready';
  }

  async #show(result: LoadResult, version: number, linked: boolean): Promise<void> {
    if (version !== this.#version) return;
    const order = ++this.#latest;
    const { snapshot, status, retryAt } = result;
    if (linked) this.#link.href = snapshot.url;
    this.#apply(toCardData(snapshot, status, this.#data?.avatar ?? null, retryAt));
    const avatar = await loadAvatar(snapshot.avatarUrl);
    // 旧数据的头像晚到时，不能盖掉新数据。
    if (version !== this.#version || order !== this.#latest) return;
    this.#apply(toCardData(snapshot, status, avatar, retryAt));
  }

  #apply(data: CardData): void {
    this.#data = data;
    this.#text.textContent = describe(data);
    this.#draw();
  }

  #draw(): void {
    if (this.#data) renderCard(this.#canvas, this.#theme, this.#data, devicePixelRatio || 1);
  }
}
