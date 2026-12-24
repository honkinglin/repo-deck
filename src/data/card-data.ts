import { rarityOf } from './rarity';
import { seedOf } from './seed';
import type { CardData, CardStatus, RepoSnapshot } from './types';

export function toCardData(
  snapshot: RepoSnapshot,
  status: CardStatus,
  avatar: ImageBitmap | null = null,
  retryAt: number | null = null,
): CardData {
  const { avatarUrl: _, ...rest } = snapshot;
  return {
    ...rest,
    status,
    avatar,
    retryAt,
    rarity: rarityOf(snapshot.stars),
    seed: seedOf(snapshot.owner, snapshot.name),
  };
}
