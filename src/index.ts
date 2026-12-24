import { RepoDeckElement } from './deck';
import { RepoCardElement } from './element';

// 在 Node 里导入时没有 customElements，跳过注册。
if (globalThis.customElements) {
  // repo-card 要先注册：展示墙会创建它。
  if (!customElements.get('repo-card')) customElements.define('repo-card', RepoCardElement);
  if (!customElements.get('repo-deck')) customElements.define('repo-deck', RepoDeckElement);
}

export { RepoCardElement, RepoDeckElement };
