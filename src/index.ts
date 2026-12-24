import { RepoCardElement } from './element';

if (!customElements.get('repo-card')) customElements.define('repo-card', RepoCardElement);

export { RepoCardElement };
