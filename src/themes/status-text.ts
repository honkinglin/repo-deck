import type { CardData } from '../data/types';

/** 提示卡可能只有用户名，没有仓库名。 */
export const fullName = (d: CardData): string => (d.name ? `${d.owner}/${d.name}` : d.owner);

/** 没有仓库数据时显示的原因；有数据则返回 null。 */
export function failureText(d: CardData): { title: string; detail: string } | null {
  switch (d.status) {
    case 'not-found':
      return { title: 'Repository not found', detail: 'It may not exist, have been renamed, or be private.' };
    case 'user-not-found':
      return { title: 'User not found', detail: 'Check the spelling of the user or organization name.' };
    case 'empty':
      return { title: 'No repositories to show', detail: 'Only public repositories that are not forks appear here.' };
    case 'rate-limited': {
      const time = d.retryAt
        ? new Date(d.retryAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
        : null;
      return {
        title: 'GitHub rate limit reached',
        detail: time ? `Resets around ${time}. Reload the page then.` : 'Please reload the page later.',
      };
    }
    case 'error':
      return { title: 'Failed to load', detail: 'Check your connection and reload the page.' };
    default:
      return null;
  }
}
