import { BaseElement } from './base-element';
import { loader, type ListResult, type LoadResult } from './data/loader';
import { parseUser } from './data/repo-id';
import { parseSnapshot } from './data/sanitize';
import { parseLimit, parseSort, selectRepos } from './data/select';
import type { CardStatus, RepoSnapshot } from './data/types';
import { RepoCardElement } from './element';

const CSS = `
:host { display: block; }
/* 每列不能窄于 400px，否则横版卡会自动换成竖版。 */
ul { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(400px, 100%), 1fr));
  gap: 16px; margin: 0; padding: 0; list-style: none; }
li { display: flex; justify-content: center; min-width: 0; }
repo-card { width: 100%; max-width: 480px; }
:host([layout='tall']) ul { grid-template-columns: repeat(auto-fill, minmax(min(280px, 100%), 1fr)); gap: 20px; }
:host([layout='tall']) repo-card { max-width: 320px; }
`;

export class RepoDeckElement extends BaseElement {
  static observedAttributes = ['user', 'data-src', 'theme', 'mode', 'layout', 'limit', 'sort'];
  /** 原样传给每张卡的属性 */
  static #look = ['theme', 'mode', 'layout'];

  #list = document.createElement('ul');
  #cards = new Map<string, RepoCardElement>();
  #repos: RepoSnapshot[] = [];
  #version = 0;
  #scheduled = false;

  constructor() {
    super();
    const style = document.createElement('style');
    style.textContent = CSS;
    // Safari 会去掉 list-style: none 列表的语义，显式写上。
    this.#list.setAttribute('role', 'list');
    this.attachShadow({ mode: 'open' }).append(style, this.#list);
  }

  connectedCallback(): void {
    this.#schedule();
  }

  /** 已取到的全部仓库（不受 limit 影响），可存成 deck.json 供 data-src 使用。 */
  get snapshots(): readonly RepoSnapshot[] {
    return this.#repos;
  }

  attributeChangedCallback(name: string, before: string | null, after: string | null): void {
    if (before === after || !this.isConnected) return;
    if (RepoDeckElement.#look.includes(name)) for (const card of this.#cards.values()) this.#passLook(card);
    else this.#schedule();
  }

  #passLook(card: RepoCardElement): void {
    for (const name of RepoDeckElement.#look) {
      const value = this.getAttribute(name);
      if (value === null) card.removeAttribute(name);
      else card.setAttribute(name, value);
    }
  }

  #schedule(): void {
    if (this.#scheduled) return;
    this.#scheduled = true;
    queueMicrotask(() => {
      this.#scheduled = false;
      void this.#load();
    });
  }

  async #load(): Promise<void> {
    const version = ++this.#version;
    this.dataset.state = 'loading';
    this.#cards.clear();
    this.#repos = [];
    this.#list.replaceChildren();

    const src = this.getAttribute('data-src');
    const user = parseUser(this.getAttribute('user'));
    const name = user ?? (this.getAttribute('user')?.slice(0, 40) || '?');

    let rendering: Promise<unknown> = Promise.resolve();
    const show = (result: ListResult) => {
      if (version === this.#version) rendering = this.#render(result, name);
    };
    if (src) show(await loader.loadUserFile(src, name));
    else if (user) await loader.loadUser(user, show);
    else show({ status: 'not-found', repos: [], retryAt: null });
    await rendering;
    if (version === this.#version) this.dataset.state = 'ready';
  }

  #render({ status, repos, retryAt }: ListResult, user: string): Promise<unknown> {
    this.#repos = repos;
    const selected = selectRepos(repos, parseSort(this.getAttribute('sort')), parseLimit(this.getAttribute('limit')));
    const results: LoadResult[] = selected.map((snapshot) => ({ status, snapshot, retryAt }));

    if (!results.length) {
      // 没有任何仓库可画时，用一张提示卡说明原因。
      const reason: CardStatus =
        status === 'not-found' ? 'user-not-found' : status === 'ok' || status === 'stale' ? 'empty' : status;
      const snapshot = parseSnapshot({ url: `https://github.com/${encodeURIComponent(user)}` }, { owner: user, name: '' });
      results.push({ status: reason, snapshot, retryAt });
    }

    const tasks: Promise<void>[] = [];
    const next = new Map<string, RepoCardElement>();
    const items = results.map((result) => {
      const key = `${result.snapshot.owner}/${result.snapshot.name}`;
      // 后台更新时复用已有的卡，避免闪烁。
      const card = this.#cards.get(key) ?? (document.createElement('repo-card') as RepoCardElement);
      next.set(key, card);
      const item = document.createElement('li');
      item.append(card);
      this.#passLook(card);
      tasks.push(card.present(result));
      return item;
    });
    this.#cards = next;
    this.#list.replaceChildren(...items);
    return Promise.all(tasks);
  }
}
