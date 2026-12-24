/** Repository data, as stored in `card.json` and `deck.json`. */
export interface RepoSnapshot {
  owner: string;
  name: string;
  url: string;
  description: string | null;
  homepage: string | null;
  language: string | null;
  stars: number | null;
  forks: number | null;
  /** Open issues and pull requests, as counted by GitHub. */
  openIssues: number | null;
  license: string | null;
  pushedAt: string | null;
  avatarUrl: string | null;
}

/** `<repo-card repo="owner/name">` */
export class RepoCardElement extends HTMLElement {
  /** The data on the card, or null while loading and when loading failed. */
  get snapshot(): RepoSnapshot | null;
  /** Draws the flat card face as a PNG. `scale` is the size relative to the card, 2 by default. */
  exportPNG(scale?: number): Promise<Blob>;
}

/** `<repo-deck user="owner">` */
export class RepoDeckElement extends HTMLElement {
  /** The repositories on the wall, in display order. */
  get snapshots(): readonly RepoSnapshot[];
}

declare global {
  interface HTMLElementTagNameMap {
    'repo-card': RepoCardElement;
    'repo-deck': RepoDeckElement;
  }
}
