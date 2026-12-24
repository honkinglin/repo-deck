import type { RepoSnapshot } from './types';

export type DeckSort = 'stars' | 'pushed' | 'name';

export const DEFAULT_LIMIT = 12;

export function parseSort(input: string | null): DeckSort {
  return input === 'pushed' || input === 'name' ? input : 'stars';
}

export function parseLimit(input: string | null): number {
  const n = Math.floor(Number(input ?? DEFAULT_LIMIT));
  return n >= 1 ? Math.min(n, 100) : DEFAULT_LIMIT;
}

export function selectRepos(repos: RepoSnapshot[], sort: DeckSort, limit: number): RepoSnapshot[] {
  const byName = (a: RepoSnapshot, b: RepoSnapshot) => a.name.localeCompare(b.name, 'en');
  const compare = {
    name: byName,
    stars: (a: RepoSnapshot, b: RepoSnapshot) => (b.stars ?? 0) - (a.stars ?? 0) || byName(a, b),
    pushed: (a: RepoSnapshot, b: RepoSnapshot) =>
      Date.parse(b.pushedAt ?? '1970') - Date.parse(a.pushedAt ?? '1970') || byName(a, b),
  }[sort];
  return [...repos].sort(compare).slice(0, limit);
}
