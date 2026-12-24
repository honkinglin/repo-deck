export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';

export type CardStatus =
  | 'ok'
  | 'stale'
  | 'not-found'
  | 'rate-limited'
  | 'error'
  /** 以下两个只用于展示墙的提示卡。 */
  | 'user-not-found'
  | 'empty';

/** 可序列化：localStorage 缓存和 card.json 快照存的就是它。 */
export interface RepoSnapshot {
  owner: string;
  name: string;
  url: string;
  description: string | null;
  homepage: string | null;
  language: string | null;
  stars: number | null;
  forks: number | null;
  /** GitHub 的 open_issues_count，包含 PR。 */
  openIssues: number | null;
  license: string | null;
  pushedAt: string | null;
  avatarUrl: string | null;
}

/** 主题绘制时拿到的数据。 */
export interface CardData extends Omit<RepoSnapshot, 'avatarUrl'> {
  status: CardStatus;
  avatar: ImageBitmap | null;
  rarity: Rarity;
  seed: number;
  /** 限流时，额度恢复的时间（毫秒时间戳）。 */
  retryAt: number | null;
}
