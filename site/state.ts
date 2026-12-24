import { parseRepoId, parseUser } from '../src/data/repo-id';
import { DEFAULT_LIMIT, parseLimit, parseSort, type DeckSort } from '../src/data/select';
import { defaultTheme, themeIds } from '../src/themes';
import type { Lang } from './i18n';

export type Mode = 'auto' | '2d' | '3d';

/** 页面上的全部选择，和 URL 查询参数一一对应。 */
export interface State {
  /** 页面语言，默认英文 */
  lang: Lang;
  kind: 'card' | 'deck';
  /** 单卡为 "owner/repo"，展示墙为用户名；空字符串表示还没输入。 */
  target: string;
  theme: string;
  /** 横版，只对单卡有效。默认横版，和组件一致，所以只有竖版才写出来。 */
  wide: boolean;
  mode: Mode;
  sort: DeckSort;
  limit: number;
  /** 嵌入代码是否使用快照文件，不访问 API。 */
  snapshot: boolean;
}

/** 接受 owner/repo、用户名、@用户名，或粘贴来的 GitHub 网址。 */
export function parseTarget(input: string): Pick<State, 'kind' | 'target'> | null {
  const path = input
    .trim()
    .replace(/^(https?:\/\/)?(www\.)?github\.com\//i, '')
    .replace(/[?#].*$/, '')
    .replace(/^@/, '')
    .replace(/\/+$/, '');
  const [owner = '', name] = path.split('/');
  if (name === undefined) return parseUser(owner) ? { kind: 'deck', target: owner } : null;
  const target = `${owner}/${name.replace(/\.git$/, '')}`;
  return parseRepoId(target) ? { kind: 'card', target } : null;
}

export function readState(search: string): State {
  const params = new URLSearchParams(search);
  const parsed = parseTarget(params.get('q') ?? '');
  const theme = params.get('theme') ?? '';
  const mode = params.get('mode');
  return {
    lang: params.get('lang') === 'zh' ? 'zh' : 'en',
    kind: parsed?.kind ?? 'card',
    target: parsed?.target ?? '',
    theme: themeIds.includes(theme) ? theme : defaultTheme.id,
    wide: params.get('layout') !== 'tall',
    mode: mode === '2d' || mode === '3d' ? mode : 'auto',
    sort: parseSort(params.get('sort')),
    limit: parseLimit(params.get('limit')),
    snapshot: params.get('snapshot') === '1',
  };
}

/** 只写和默认值不同的项，链接短一些。 */
export function writeState(state: State): string {
  const params = new URLSearchParams();
  if (state.target) params.set('q', state.target);
  if (state.theme !== defaultTheme.id) params.set('theme', state.theme);
  if (state.kind === 'card' && !state.wide) params.set('layout', 'tall');
  if (state.mode !== 'auto') params.set('mode', state.mode);
  if (state.kind === 'deck') {
    if (state.sort !== 'stars') params.set('sort', state.sort);
    if (state.limit !== DEFAULT_LIMIT) params.set('limit', String(state.limit));
  }
  if (state.snapshot) params.set('snapshot', '1');
  if (state.lang !== 'en') params.set('lang', state.lang);
  // "/" 在查询参数里合法，保留原样更好读。
  const text = params.toString().replaceAll('%2F', '/');
  return text ? `?${text}` : '';
}

/** 组件需要的属性。预览和嵌入代码用同一份，保证所见即所得。 */
export function attributes(state: State): [string, string][] {
  const list: [string, string][] = [[state.kind === 'card' ? 'repo' : 'user', state.target]];
  list.push(['theme', state.theme]);
  if (state.kind === 'card' && !state.wide) list.push(['layout', 'tall']);
  if (state.mode !== 'auto') list.push(['mode', state.mode]);
  if (state.kind === 'deck') {
    if (state.sort !== 'stars') list.push(['sort', state.sort]);
    if (state.limit !== DEFAULT_LIMIT) list.push(['limit', String(state.limit)]);
  }
  return list;
}

export const snapshotFile = (state: State): string => (state.kind === 'card' ? 'card.json' : 'deck.json');

export function embedCode(state: State, scriptUrl: string): string {
  const list = attributes(state);
  if (state.snapshot) list.push(['data-src', `./${snapshotFile(state)}`]);
  const tag = state.kind === 'card' ? 'repo-card' : 'repo-deck';
  // 所有值都来自白名单或校验过的字符集，转义是双保险。
  const escape = (value: string) => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const text = list.map(([name, value]) => ` ${name}="${escape(value)}"`).join('');
  return `<script type="module" src="${escape(scriptUrl)}"></script>\n<${tag}${text}></${tag}>`;
}
