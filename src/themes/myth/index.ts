import type { CardData, Rarity } from '../../data/types';
import { formatDate, formatNumber } from '../../text/format';
import { graphemes } from '../../text/graphemes';
import { wrapText } from '../../text/wrap';
import { box, fitSize, mask, measure, polygon, random, SANS, text } from '../shared';
import { failureText, fullName } from '../status-text';
import type { Theme } from '../types';

// 神话漫画：大块黑影、硬边高光、火焰剪影。只用平涂，不用渐变和模糊。

interface Layout {
  w: number;
  h: number;
  /** 画面区域。黑影从下方（横版还有右侧）伸进来，和文字区连成一片。 */
  art: { x: number; y: number; w: number; h: number };
  sun: { x: number; y: number; r: number };
  tag: { x: number; y: number; max: number };
  head: { x: number; name: number; w: number; max: number; min: number; owner: number; gems: number };
  desc: { x: number; y: number; w: number; h: number };
  stats: { x: number; y: number; w: number; h: number };
  footer: { x: number; right: number; y: number };
  failure: { y: number; title: number; detail: number };
}

const TALL: Layout = {
  w: 320,
  h: 448,
  art: { x: 7, y: 7, w: 306, h: 226 },
  sun: { x: 160, y: 103, r: 45 },
  tag: { x: 22, y: 203, max: 180 },
  head: { x: 22, name: 260, w: 276, max: 27, min: 16, owner: 278, gems: 274 },
  desc: { x: 22, y: 287, w: 276, h: 77 },
  stats: { x: 22, y: 370, w: 276, h: 44 },
  footer: { x: 22, right: 298, y: 431 },
  failure: { y: 150, title: 256, detail: 282 },
};

const WIDE: Layout = {
  w: 480,
  h: 270,
  art: { x: 7, y: 7, w: 200, h: 256 },
  sun: { x: 100, y: 108, r: 43 },
  tag: { x: 20, y: 229, max: 110 },
  head: { x: 222, name: 46, w: 236, max: 28, min: 16, owner: 65, gems: 61 },
  desc: { x: 222, y: 78, w: 236, h: 80 },
  stats: { x: 222, y: 176, w: 236, h: 46 },
  footer: { x: 222, right: 458, y: 247 },
  failure: { y: 84, title: 166, detail: 190 },
};

const BLACK = '#120b0a';
const BONE = '#f8e9d6';
const JADE = '#5cc7a5';
/** 窄而重的系统字体，没有就退回普通无衬线。 */
const HEAVY = `"Avenir Next Condensed", "Roboto Condensed", "Arial Narrow", ${SANS}`;

/** 边框分亮暗两面，像被一侧的火光照着。 */
const RARITY: Record<Rarity, { gems: number; lit: string; dim: string }> = {
  common: { gems: 1, lit: '#c9beb0', dim: '#7d7268' },
  rare: { gems: 2, lit: '#6fc0f2', dim: '#2b6da6' },
  epic: { gems: 3, lit: '#d294f7', dim: '#7f40b3' },
  legendary: { gems: 4, lit: '#ffd257', dim: '#c47a16' },
};

/** 画面里每种形状的颜色。遮罩用同一套形状换颜色，两边不会错位。 */
interface Paints {
  sky: string;
  far: string;
  flame: string;
  core: string;
  shadow: string;
  rim: string;
}

const COLORS: Paints = { sky: '#8f2f20', far: '#c23f22', flame: '#ec6430', core: '#ffc04d', shadow: BLACK, rim: '#ff8a4a' };
const GLOW: Paints = {
  sky: mask(0, 20, 220),
  far: mask(0, 50, 210),
  flame: mask(0, 70, 200),
  core: mask(0, 60, 200),
  shadow: mask(0, 0, 255),
  rim: mask(0, 110, 150),
};

type Random = () => number;

function fill(ctx: CanvasRenderingContext2D, color: string, points: readonly (readonly [number, number])[]) {
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

/** 一圈往同一方向甩的火舌。 */
function corona(ctx: CanvasRenderingContext2D, next: Random, x: number, y: number, r: number, reach: number, count: number, color: string) {
  const at = (a: number, d: number) => [x + Math.cos(a) * d, y + Math.sin(a) * d] as const;
  const gap = (Math.PI * 2) / count;
  const turn = next() * gap;
  ctx.beginPath();
  ctx.moveTo(...at(turn, r));
  for (let i = 0; i < count; i++) {
    const a = turn + i * gap;
    const long = r + reach * (i % 2 ? 0.45 + next() * 0.2 : 0.8 + next() * 0.2);
    const tip = a + gap * (0.95 + next() * 0.3);
    ctx.quadraticCurveTo(...at(a + gap * 0.1, r + (long - r) * 0.65), ...at(tip, long));
    ctx.quadraticCurveTo(...at(a + gap * 0.75, r + (long - r) * 0.4), ...at(a + gap, r));
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

/** 一排从底边升起的火舌。 */
function flames(ctx: CanvasRenderingContext2D, next: Random, left: number, right: number, base: number, height: number, count: number, color: string) {
  const step = (right - left) / count;
  ctx.beginPath();
  ctx.moveTo(left, base + 60);
  ctx.lineTo(left, base);
  for (let i = 0; i < count; i++) {
    const x = left + i * step;
    const top = base - height * (0.45 + next() * 0.55);
    const tip = x + step * (0.6 + next() * 0.5);
    ctx.bezierCurveTo(x + step * 0.05, base - height * 0.3, x + step * 0.6, top + height * 0.35, tip, top);
    ctx.bezierCurveTo(x + step * 0.75, top + height * 0.45, x + step * 1.05, base - height * 0.2, x + step, base);
  }
  ctx.lineTo(right, base + 60);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

/** 从一侧压进来的山崖。朝火光的一面有一道硬边高光。dir 为 1 时长在左边，-1 时长在右边。 */
function cliff(ctx: CanvasRenderingContext2D, next: Random, edge: number, dir: 1 | -1, top: number, bottom: number, depth: number, p: Paints) {
  const steps = 6;
  const points: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = top + (bottom - top) * t;
    const x = depth * (0.12 + t * 0.7 + next() * 0.24);
    points.push([edge + dir * x, y], [edge + dir * x * (0.62 + next() * 0.2), y + ((bottom - top) / steps) * 0.55]);
  }
  const shape = (shift: number) => [[edge, top - 26], ...points.map(([x, y]) => [x + dir * shift, y] as const), [edge, bottom + 40]] as const;
  fill(ctx, p.rim, shape(3));
  fill(ctx, p.shadow, shape(0));
}

function embers(ctx: CanvasRenderingContext2D, next: Random, at: Layout['art'], count: number, color: string) {
  ctx.fillStyle = color;
  for (let i = 0; i < count; i++) {
    polygon(ctx, at.x + next() * at.w, at.y + next() * at.h * 0.8, 1.2 + next() * 2.4, 4, next());
    ctx.fill();
  }
}

/** 卡面的画面。顺序固定，同一个 seed 画出同一幅。 */
function scene(ctx: CanvasRenderingContext2D, L: Layout, d: CardData, p: Paints) {
  const { art: a, sun } = L;
  const wide = L.w > L.h;
  const next = random(d.seed);
  const [right, bottom] = [a.x + a.w, a.y + a.h];
  ctx.save();
  ctx.beginPath();
  ctx.rect(a.x, a.y, a.w, a.h);
  ctx.clip();
  box(ctx, a.x, a.y, a.w, a.h, 0, p.sky);
  corona(ctx, next, sun.x, sun.y, sun.r + 26, 66, 13, p.far);
  corona(ctx, next, sun.x, sun.y, sun.r + 14, 42, 15, p.flame);
  corona(ctx, next, sun.x, sun.y, sun.r + 5, 21, 17, p.core);
  cliff(ctx, next, a.x, 1, a.y + a.h * (0.2 + next() * 0.12), bottom, a.w * (wide ? 0.24 : 0.27), p);
  if (!wide) cliff(ctx, next, right, -1, a.y + a.h * (0.08 + next() * 0.12), bottom, a.w * 0.29, p);
  flames(ctx, next, a.x - 10, right + 10, bottom - 22, 58, wide ? 6 : 9, p.flame);
  flames(ctx, next, a.x - 14, right + 14, bottom - 18, 34, wide ? 7 : 11, p.core);
  // 横版右侧的山崖挡在火焰前面，火焰才不会在画面边上被切断。
  if (wide) cliff(ctx, next, right, -1, a.y - 10, bottom, a.w * 0.26, p);
  flames(ctx, next, a.x - 8, right + 8, bottom - 12, 30, wide ? 5 : 8, p.shadow);
  embers(ctx, next, a, 16, p.core);
  ctx.restore();
  // 裁切边缘的半透明像素会透出下面的颜色，沿四周再描一圈黑。
  ctx.strokeStyle = p.shadow;
  ctx.lineWidth = 2.5;
  ctx.strokeRect(a.x, a.y, a.w, a.h);
}

/** 头像外粗黑描边，一侧被火光照亮。没有头像时画一簇火。 */
function medal(ctx: CanvasRenderingContext2D, L: Layout, d: CardData) {
  const { x, y, r } = L.sun;
  const disc = (dx: number, dy: number, radius: number, color: string) => {
    ctx.beginPath();
    ctx.arc(x + dx, y + dy, radius, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  };
  disc(0, 0, r + 6, BLACK);
  disc(0, 0, r + 2.5, BONE);
  disc(2.5, 2.5, r + 1.5, BLACK);
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r - 1, 0, Math.PI * 2);
  ctx.clip();
  if (d.avatar) ctx.drawImage(d.avatar, x - r, y - r, r * 2, r * 2);
  else {
    const next = random(d.seed + 1);
    flames(ctx, next, x - r * 0.75, x + r * 0.75, y + r * 0.45, r * 1.25, 3, COLORS.flame);
    flames(ctx, next, x - r * 0.5, x + r * 0.5, y + r * 0.55, r * 0.7, 3, COLORS.core);
  }
  ctx.restore();
}

function frame(ctx: CanvasRenderingContext2D, L: Layout, d: CardData) {
  const { lit, dim } = RARITY[d.rarity];
  ctx.textBaseline = 'alphabetic';
  box(ctx, 0, 0, L.w, L.h, 12, dim);
  // 亮面在左上，和暗面之间是一道斜切的硬边。
  ctx.save();
  ctx.clip();
  fill(ctx, lit, [[0, 0], [L.w * 0.86, 0], [L.w * 0.8, 7], [7, L.h * 0.76], [0, L.h * 0.82]]);
  ctx.restore();
  box(ctx, 4.5, 4.5, L.w - 9, L.h - 9, 8, BLACK);
}

/** 切角的石片。 */
const slab = (x: number, y: number, w: number, h: number, cut: number) =>
  [[x + cut, y], [x + w, y], [x + w, y + h - cut], [x + w - cut, y + h], [x, y + h], [x, y + cut]] as const;

function tag(ctx: CanvasRenderingContext2D, L: Layout, label: string, edge: string, body: string) {
  const { x, y, max } = L.tag;
  ctx.font = `700 12px ${SANS}`;
  const w = Math.min(ctx.measureText(label).width, max) + 20;
  fill(ctx, edge, slab(x - 3, y - 3, w + 6, 28, 7));
  fill(ctx, body, slab(x, y, w, 22, 6));
}

/** 三块数值石片的位置。 */
const slabs = ({ stats: { x, y, w, h } }: Layout) => {
  const width = (w - 12) / 3;
  return [0, 1, 2].map((i) => ({ x: x + i * (width + 6), y, w: width, h }));
};

function gems(ctx: CanvasRenderingContext2D, right: number, y: number, rarity: Rarity) {
  const { gems: count, lit, dim } = RARITY[rarity];
  for (let i = 0; i < count; i++) {
    const x = right - 6 - i * 15;
    fill(ctx, lit, [[x, y - 7], [x + 5.5, y], [x, y + 7], [x - 5.5, y]]);
    fill(ctx, dim, [[x, y - 7], [x + 5.5, y], [x, y + 7]]);
  }
}

function face(ctx: CanvasRenderingContext2D, L: Layout, d: CardData) {
  const { w: W, head, desc, footer, failure: at } = L;
  frame(ctx, L, d);

  const reason = failureText(d);
  if (reason) {
    // 火灭了：只剩一轮黑日和冷灰的光边。
    const next = random(d.seed);
    corona(ctx, next, W / 2, at.y, 40, 26, 15, '#5b2a20');
    corona(ctx, next, W / 2, at.y, 36, 12, 17, '#9b4a30');
    polygon(ctx, W / 2, at.y, 37, 40);
    ctx.fillStyle = BLACK;
    ctx.fill();
    text(ctx, '?', W / 2, at.y + 15, 42, BONE, { weight: 800, align: 'center', font: HEAVY });
    text(ctx, reason.title, W / 2, at.title, 22, BONE, { weight: 800, align: 'center', maxWidth: W - 48, font: HEAVY });
    ctx.font = `400 13px ${SANS}`;
    wrapText(measure(ctx), reason.detail, W - 64, 3).forEach((line, i) => text(ctx, line, W / 2, at.detail + i * 19, 13, BONE, { align: 'center' }));
    text(ctx, fullName(d), W / 2, footer.y, 12, JADE, { align: 'center', maxWidth: W - 48 });
    return;
  }

  scene(ctx, L, d, COLORS);
  medal(ctx, L, d);
  if (d.language) {
    tag(ctx, L, d.language, BLACK, JADE);
    text(ctx, d.language, L.tag.x + 10, L.tag.y + 15.5, 12, BLACK, { weight: 700, maxWidth: L.tag.max });
  }

  text(ctx, d.name, head.x, head.name, fitSize(ctx, d.name, head, HEAVY, 800), BONE, { weight: 800, maxWidth: head.w, font: HEAVY });
  text(ctx, d.owner, head.x, head.owner, 12, COLORS.rim, { weight: 500, maxWidth: head.w - 72 });
  gems(ctx, head.x + head.w, head.gems, d.rarity);

  ctx.font = `400 13px ${SANS}`;
  const lines = wrapText(measure(ctx), d.description ?? 'No description yet.', desc.w, 4);
  const top = desc.y + (desc.h - lines.length * 18) / 2 + 13;
  lines.forEach((line, i) => text(ctx, line, desc.x, top + i * 18, 13, BONE));

  const places = slabs(L);
  ([[d.stars, 'Stars'], [d.forks, 'Forks'], [d.openIssues, 'Issues + PRs']] as const).forEach(([value, label], i) => {
    const { x, y, w, h } = places[i]!;
    fill(ctx, COLORS.flame, slab(x, y, w, h, 8));
    fill(ctx, '#4a1a13', slab(x + 1.5, y + 3, w - 1.5, h - 3, 7));
    text(ctx, formatNumber(value), x + w / 2, y + 23, 20, COLORS.core, { weight: 800, align: 'center', font: HEAVY });
    text(ctx, label, x + w / 2, y + 37, 10.5, BONE, { weight: 500, align: 'center', maxWidth: w - 6 });
  });

  text(ctx, `${d.license ?? 'No license info'} · Updated ${formatDate(d.pushedAt)}`, footer.x, footer.y, 10, '#c9b5a2', { maxWidth: 200 });
  if (d.status === 'stale') text(ctx, 'Cached', footer.right, footer.y, 10, JADE, { weight: 700, align: 'right' });
}

/** 卡背的画面：正中一轮大日，上下都是山崖。 */
function backScene(ctx: CanvasRenderingContext2D, L: Layout, d: CardData, p: Paints) {
  const { w: W, h: H } = L;
  const next = random(d.seed);
  const reach = Math.max(W, H) / 2;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(7, 7, W - 14, H - 14, 6);
  ctx.clip();
  box(ctx, 0, 0, W, H, 0, p.sky);
  corona(ctx, next, W / 2, H / 2, reach * 0.52, reach * 0.42, 17, p.far);
  corona(ctx, next, W / 2, H / 2, reach * 0.4, reach * 0.3, 19, p.flame);
  corona(ctx, next, W / 2, H / 2, 58, reach * 0.17, 21, p.core);
  for (const dir of [1, -1] as const) cliff(ctx, next, dir > 0 ? 7 : W - 7, dir, H * (0.3 + next() * 0.15), H, W * 0.22, p);
  flames(ctx, next, -6, W + 6, H - 40, 44, Math.round(W / 34), p.flame);
  flames(ctx, next, 0, W + 10, H - 34, 34, Math.round(W / 40), p.shadow);
  embers(ctx, next, { x: 7, y: 7, w: W - 14, h: H - 14 }, 26, p.core);
  polygon(ctx, W / 2, H / 2, 58, 48);
  ctx.fillStyle = p.shadow;
  ctx.fill();
  ctx.restore();
}

function back(ctx: CanvasRenderingContext2D, L: Layout, d: CardData) {
  const { w: W, h: H } = L;
  frame(ctx, L, d);
  backScene(ctx, L, d, COLORS);
  text(ctx, (graphemes(d.name || d.owner)[0] ?? '?').toUpperCase(), W / 2, H / 2 + 23, 66, BONE, { weight: 800, align: 'center', font: HEAVY });
  text(ctx, fullName(d), W / 2, H - 20, 13, BONE, { weight: 700, align: 'center', maxWidth: W - 60 });
}

/** 火焰自发光，边框和石片有光泽，黑影全哑光。 */
function faceMask(ctx: CanvasRenderingContext2D, L: Layout, d: CardData) {
  box(ctx, 0, 0, L.w, L.h, 0, mask(110, 0, 70));
  box(ctx, 4.5, 4.5, L.w - 9, L.h - 9, 8, mask(0, 0, 255));
  if (failureText(d)) return;
  scene(ctx, L, d, GLOW);
  const { sun } = L;
  polygon(ctx, sun.x, sun.y, sun.r + 6, 48);
  ctx.fillStyle = mask(0, 0, 150);
  ctx.fill();
  if (d.language) tag(ctx, L, d.language, GLOW.shadow, mask(0, 0, 170));
  for (const { x, y, w, h } of slabs(L)) fill(ctx, mask(0, 0, 150), slab(x, y, w, h, 8));
}

const build = (L: Layout): Theme => ({
  id: 'myth',
  size: { width: L.w, height: L.h },
  radius: 12,
  material: { holo: 0.35, roughness: 0.75, emissive: 0.3, pixelate: 0, scanline: 0 },
  drawFace: (ctx, d) => face(ctx, L, d),
  drawBack: (ctx, d) => back(ctx, L, d),
  drawMask: (ctx, d) => faceMask(ctx, L, d),
});

export const myth: Theme = { ...build(TALL), wide: build(WIDE) };
