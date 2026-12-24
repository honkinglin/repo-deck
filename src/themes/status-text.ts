import type { CardData } from '../data/types';

/** 提示卡可能只有用户名，没有仓库名。 */
export const fullName = (d: CardData): string => (d.name ? `${d.owner}/${d.name}` : d.owner);

/** 没有仓库数据时显示的原因；有数据则返回 null。 */
export function failureText(d: CardData): { title: string; detail: string } | null {
  switch (d.status) {
    case 'not-found':
      return { title: '找不到这个仓库', detail: '它可能不存在、已改名，或是私有仓库。' };
    case 'user-not-found':
      return { title: '找不到这个用户', detail: '请检查用户名或组织名有没有写错。' };
    case 'empty':
      return { title: '没有可显示的仓库', detail: '这里只显示公开且不是 fork 的仓库。' };
    case 'rate-limited': {
      const time = d.retryAt
        ? new Date(d.retryAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        : null;
      return {
        title: 'GitHub 访问额度用完了',
        detail: time ? `大约 ${time} 后恢复，届时刷新页面。` : '请稍后刷新页面。',
      };
    }
    case 'error':
      return { title: '加载失败', detail: '请检查网络后刷新页面。' };
    default:
      return null;
  }
}
