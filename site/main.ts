import type { RepoCardElement, RepoDeckElement } from '../src';
import '../src';
import { toCardData } from '../src/data/card-data';
import { parseSnapshot } from '../src/data/sanitize';
import { parseLimit, parseSort } from '../src/data/select';
import { paint } from '../src/render2d';
import { getTheme, themeIds } from '../src/themes';
import { messages, translate } from './i18n';
import { attributes, embedCode, parseTarget, readState, snapshotFile, writeState, type Mode } from './state';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** 访客还没输入时展示的例子。数据是打包好的快照，不消耗访客的 GitHub 额度。 */
const EXAMPLE = 'vitejs/vite';

const form = $<HTMLFormElement>('form');
const target = $<HTMLInputElement>('target');
const fan = $('fan');
const wall = $('wall');
const status = $('status');
const pngButton = $<HTMLButtonElement>('png');
const jsonButton = $<HTMLButtonElement>('json');
const snapshotBox = $<HTMLInputElement>('snapshot');

// 固定指向 GitHub Pages：官网还部署在 Vercel（含临时预览网址），
// 从那里复制的代码也不能依赖一个可能消失的地址。换主站时改这里。
const scriptUrl = 'https://honkinglin.github.io/repo-deck/v1/repo-card.js';

let state = readState(location.search);

/** 主题按钮上的小卡背，用主题自己的画法。 */
const sample = toCardData(parseSnapshot({ stars: 10_000 }, { owner: 'repo', name: 'deck' }), 'ok', null, null);

/** 每种主题一个位置。牌桌只摆当前主题和它前后各一张，其余的收起来，不占显存。 */
const slots = themeIds.map((id) => {
  const slot = document.createElement('div');
  slot.className = 'slot';
  slot.dataset.card = id;
  // 只是单选框的鼠标捷径，键盘和读屏用户用单选框。
  const pick = document.createElement('button');
  pick.type = 'button';
  pick.className = 'pick';
  pick.tabIndex = -1;
  pick.setAttribute('aria-hidden', 'true');
  pick.addEventListener('click', () => update({ theme: id }));
  slot.append(pick);
  fan.append(slot);

  const label = document.createElement('label');
  const input = document.createElement('input');
  const name = document.createElement('span');
  input.type = 'radio';
  input.name = 'theme';
  input.value = id;
  name.textContent = id;
  // 主题下载完之前先占好位置，免得页面跳动。
  const empty = document.createElement('canvas');
  empty.width = 320;
  empty.height = 448;
  empty.setAttribute('aria-hidden', 'true');
  void Promise.resolve(getTheme(id)).then((theme) => {
    const thumb = paint(theme, (56 * Math.max(devicePixelRatio, 2)) / theme.size.width, (ctx) => theme.drawBack(ctx, sample));
    thumb.setAttribute('aria-hidden', 'true');
    empty.replaceWith(thumb);
  });
  label.append(input, empty, name);
  $('themes').append(label);
  return { id, slot };
});

/** 当前选中的卡，或整面展示墙。复制、导出都针对它。 */
let current: RepoCardElement | RepoDeckElement | null = null;
const watcher = new MutationObserver(updateButtons);

const say = () => messages[state.lang];
const shown = () => (state.target ? state : { ...state, target: EXAMPLE });

function setAttributes(element: HTMLElement, wanted: Map<string, string>): void {
  for (const name of ['repo', 'user', 'theme', 'layout', 'mode', 'sort', 'limit', 'data-src']) {
    const value = wanted.get(name);
    if (value === undefined) element.removeAttribute(name);
    else if (element.getAttribute(name) !== value) element.setAttribute(name, value);
  }
}

function renderFan(rebuild: boolean): void {
  const front = themeIds.indexOf(state.theme);
  const turned = fan.classList.contains('wide') !== state.wide;
  fan.classList.toggle('wide', state.wide);
  slots.forEach(({ id, slot }, i) => {
    const offset = (i - front + themeIds.length) % themeIds.length;
    const pos = offset === 0 ? 'front' : offset === 1 ? 'right' : offset === themeIds.length - 1 ? 'left' : null;
    slot.hidden = !pos;
    if (!pos) {
      delete slot.dataset.pos;
      slot.querySelector('repo-card')?.remove();
      return;
    }
    slot.dataset.pos = pos;

    let card = slot.querySelector('repo-card') as RepoCardElement | null;
    if (rebuild || !card) {
      card?.remove();
      card = document.createElement('repo-card') as RepoCardElement;
    }
    const wanted = new Map(attributes({ ...shown(), theme: id }));
    if (!state.target) wanted.set('data-src', './demo/legendary.json');
    setAttributes(card, wanted);
    if (!card.isConnected) slot.prepend(card);
    // 后面两张只是陪衬，不进入 Tab 顺序，也不重复朗读。
    card.inert = offset !== 0;
    if (offset === 0) current = card;
  });
  if (rebuild || turned) deal();
}

/** 先收拢成一叠，再摊开。 */
function deal(): void {
  fan.classList.add('gathered');
  void fan.offsetWidth;
  requestAnimationFrame(() => fan.classList.remove('gathered'));
}

function renderWall(rebuild: boolean): void {
  let deck = wall.querySelector('repo-deck') as RepoDeckElement | null;
  if (rebuild || !deck) {
    deck?.remove();
    deck = document.createElement('repo-deck') as RepoDeckElement;
  }
  setAttributes(deck, new Map(attributes(state)));
  if (!deck.isConnected) wall.append(deck);
  current = deck;
}

/** 目标变了才重建元素；其他选项只改属性，不会重新请求。 */
function render(rebuild: boolean): void {
  history.replaceState(null, '', `${location.pathname}${writeState(state)}`);
  const isDeck = state.kind === 'deck';
  translate(state.lang);
  const language = $<HTMLAnchorElement>('language');
  const other = state.lang === 'en' ? 'zh' : 'en';
  language.ariaLabel = language.title = other === 'zh' ? '中文' : 'English';
  language.lang = other === 'zh' ? 'zh-CN' : 'en';
  language.href = writeState({ ...state, lang: other }) || location.pathname;
  document.documentElement.dataset.theme = state.theme;
  $('stage').classList.toggle('is-deck', isDeck);

  target.value = state.target;
  (form.elements.namedItem('theme') as RadioNodeList).value = state.theme;
  (form.elements.namedItem('layout') as RadioNodeList).value = state.wide ? 'wide' : 'tall';
  (form.elements.namedItem('mode') as RadioNodeList).value = state.mode;
  $<HTMLSelectElement>('sort').value = state.sort;
  $<HTMLInputElement>('limit').value = String(state.limit);
  snapshotBox.checked = state.snapshot;
  $('deck-options').hidden = !isDeck;
  $('layout-hint').hidden = !state.wide;
  $('mode-hint').hidden = state.mode !== '3d' || 'gpu' in navigator;
  pngButton.hidden = isDeck;
  fan.hidden = isDeck;
  wall.hidden = !isDeck;

  // 看不见的那一边拆掉，不占显存。
  if (isDeck) {
    for (const { slot } of slots) slot.querySelector('repo-card')?.remove();
    renderWall(rebuild);
  } else {
    wall.replaceChildren();
    renderFan(rebuild);
  }
  watcher.disconnect();
  watcher.observe(current!, { attributeFilter: ['data-state'] });

  $('code').textContent = embedCode(shown(), scriptUrl);
  const hint = $('snapshot-hint');
  hint.hidden = !state.snapshot;
  hint.textContent = say().snapshotHint(snapshotFile(state));
  status.textContent = '';
  updateButtons();
}

function update(change: Partial<typeof state>): void {
  state = { ...state, ...change };
  render(false);
}

function snapshotData(): unknown {
  if (!current) return null;
  if ('snapshots' in current) return current.snapshots.length ? current.snapshots : null;
  return current.snapshot;
}

function updateButtons(): void {
  const ready = current?.dataset.state === 'ready';
  pngButton.disabled = !ready;
  jsonButton.disabled = !ready || !snapshotData();
}

function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const parsed = parseTarget(target.value);
  target.setAttribute('aria-invalid', String(!parsed));
  $('error').hidden = Boolean(parsed);
  if (!parsed) return target.focus();
  state = { ...state, ...parsed };
  render(true);
});

form.addEventListener('change', (event) => {
  const field = event.target as HTMLInputElement;
  if (field === snapshotBox) return update({ snapshot: snapshotBox.checked });
  if (field === target) return;
  const data = new FormData(form);
  update({
    theme: String(data.get('theme')),
    wide: data.get('layout') === 'wide',
    mode: String(data.get('mode')) as Mode,
    sort: parseSort(String(data.get('sort'))),
    limit: parseLimit(String(data.get('limit'))),
  });
});

// 链接本身带着完整网址，可以在新标签页打开；普通点击就地切换，不重新加载卡片。
$('language').addEventListener('click', (event) => {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  update({ lang: state.lang === 'en' ? 'zh' : 'en' });
});

$('again').addEventListener('click', () => {
  target.focus({ preventScroll: true });
  target.select();
  const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' });
});

$('copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('code').textContent!);
    status.textContent = say().copied;
  } catch {
    getSelection()?.selectAllChildren($('code'));
    status.textContent = say().copyBlocked;
  }
});

pngButton.addEventListener('click', async () => {
  if (!current || !('exportPNG' in current)) return;
  try {
    // 窄屏上横版会显示成竖版，文件名以实际导出的为准。
    const suffix = current.dataset.shape === 'wide' ? '' : '-tall';
    download(await current.exportPNG(3), `${shown().target.replace('/', '-')}-${state.theme}${suffix}.png`);
    status.textContent = say().exported;
  } catch {
    status.textContent = say().exportFailed;
  }
});

jsonButton.addEventListener('click', () => {
  const data = snapshotData();
  if (!data) return;
  download(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), snapshotFile(state));
  status.textContent = say().downloaded(snapshotFile(state));
});

render(true);
