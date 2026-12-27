import type { CardData, Rarity } from '../../data/types';
import { formatDate, formatNumber } from '../../text/format';
import { graphemes } from '../../text/graphemes';
import { wrapText } from '../../text/wrap';
import { box, fitSize, mask, measure, random, SANS, text } from '../shared';
import { failureText, fullName } from '../status-text';
import type { Theme } from '../types';

// 拼贴漫画：斜切画格、网点、错版套色。三种油墨叠印（正片叠底），头像是一张剪下来的贴纸。

interface Layout {
  w: number;
  h: number;
  /** 画格区的深度：横版向右、竖版向下。起点和终点不同，边就是斜的。 */
  depth: [number, number];
  sticker: { x: number; y: number; r: number };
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
  depth: [226, 204],
  sticker: { x: 160, y: 109, r: 51 },
  tag: { x: 20, y: 190, max: 170 },
  head: { x: 22, name: 260, w: 276, max: 27, min: 15, owner: 279, gems: 275 },
  desc: { x: 22, y: 286, w: 276, h: 77 },
  stats: { x: 20, y: 370, w: 280, h: 42 },
  footer: { x: 22, right: 298, y: 431 },
  failure: { y: 146, title: 258, detail: 284 },
};

const WIDE: Layout = {
  w: 480,
  h: 270,
  depth: [214, 184],
  sticker: { x: 102, y: 130, r: 50 },
  tag: { x: 18, y: 226, max: 120 },
  head: { x: 224, name: 47, w: 234, max: 27, min: 15, owner: 66, gems: 62 },
  desc: { x: 224, y: 78, w: 234, h: 80 },
  stats: { x: 212, y: 174, w: 248, h: 46 },
  footer: { x: 212, right: 458, y: 247 },
  failure: { y: 84, title: 168, detail: 192 },
};

const INK = '#1d1b3a';
const PAPER = '#fdfaf1';
const CYAN = '#35c3cf';
const PINK = '#f4669f';
const YELLOW = '#ffd23f';

const RARITY: Record<Rarity, { gems: number; color: string }> = {
  common: { gems: 1, color: '#8a88a0' },
  rare: { gems: 2, color: '#2b86dc' },
  epic: { gems: 3, color: '#9a45dc' },
  legendary: { gems: 4, color: '#eb9a10' },
};

type Point = readonly [number, number];

function trace(ctx: CanvasRenderingContext2D, points: readonly Point[]) {
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(x, y);
  ctx.closePath();
}

function fill(ctx: CanvasRenderingContext2D, color: string, points: readonly Point[]) {
  trace(ctx, points);
  ctx.fillStyle = color;
  ctx.fill();
}

/** 斜边的小色块。 */
const slant = (x: number, y: number, w: number, h: number, lean: number): Point[] => [[x + lean, y], [x + w, y], [x + w - lean, y + h], [x, y + h]];

interface Area {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 45 度排列的网点，沿 angle 方向由大到小。 */
function halftone(ctx: CanvasRenderingContext2D, at: Area, color: string, angle: number, gap = 7) {
  const [dx, dy] = [Math.cos(angle), Math.sin(angle)];
  const [cx, cy] = [at.x + at.w / 2, at.y + at.h / 2];
  const reach = (Math.abs(dx) * at.w + Math.abs(dy) * at.h) / 2;
  ctx.beginPath();
  for (let row = 0; row * gap * 0.5 <= at.h; row++) {
    for (let x = at.x + (row % 2) * gap * 0.5; x <= at.x + at.w; x += gap) {
      const y = at.y + row * gap * 0.5;
      const t = 0.5 - ((x - cx) * dx + (y - cy) * dy) / reach / 2;
      const r = gap * 0.42 * Math.min(1, t * 1.15);
      if (r < 0.4) continue;
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, Math.PI * 2);
    }
  }
  ctx.fillStyle = color;
  ctx.fill();
}

/** 画格里的花纹，用另一种油墨叠印上去。 */
function pattern(ctx: CanvasRenderingContext2D, next: () => number, at: Area, color: string, kind: number) {
  const angle = next() * Math.PI * 2;
  if (kind === 0) return halftone(ctx, at, color, angle);
  ctx.strokeStyle = color;
  ctx.lineWidth = 5;
  ctx.beginPath();
  if (kind === 1) {
    // 斜条
    const lean = next() < 0.5 ? 1 : -1;
    for (let i = -at.h; i < at.w + at.h; i += 13) {
      ctx.moveTo(at.x + i, at.y);
      ctx.lineTo(at.x + i + lean * at.h, at.y + at.h);
    }
  } else {
    // 锯齿波
    const shift = next() * 16;
    for (let y = at.y - 12; y < at.y + at.h + 12; y += 17) {
      for (let i = -1; i * 11 < at.w + 22; i++) {
        const point = [at.x + i * 11 - shift, y + (i % 2 ? 8 : 0)] as const;
        if (i < 0) ctx.moveTo(...point);
        else ctx.lineTo(...point);
      }
    }
  }
  ctx.stroke();
}

/** 一排斜切的画格，从 7 排到 end；down 表示从上往下排。cuts 是分界线在两侧边上的位置，depth 是这一排的深度。 */
function panels(ctx: CanvasRenderingContext2D, next: () => number, down: boolean, end: number, depth: readonly [number, number], cuts: readonly Point[]) {
  const start = 7;
  const across = (along: number) => depth[0] + ((depth[1] - depth[0]) * (along - start)) / (end - start);
  const at = (cross: number, along: number): Point => (down ? [cross, along] : [along, cross]);
  fill(ctx, INK, [at(start, start), at(across(start) + 5, start), at(across(end) + 5, end), at(start, end)]);

  const first = Math.floor(next() * 3);
  const turn = next() < 0.5 ? 1 : 2;
  const kind = Math.floor(next() * 3);
  const inks = [CYAN, PINK, YELLOW];
  const lines: Point[] = [[start - 2.5, start - 2.5], ...cuts, [end + 2.5, end + 2.5]];
  for (let i = 0; i + 1 < lines.length; i++) {
    const [a0, a1] = lines[i]!;
    const [b0, b1] = lines[i + 1]!;
    const base = inks[(first + i * turn) % 3]!;
    const over = inks[(first + i * turn + 1) % 3]!;
    const shape = [at(start, a0 + 2.5), at(across(a1 + 2.5), a1 + 2.5), at(across(b1 - 2.5), b1 - 2.5), at(start, b0 - 2.5)];
    ctx.save();
    trace(ctx, shape);
    ctx.clip();
    const xs = shape.map((p) => p[0]);
    const ys = shape.map((p) => p[1]);
    const area = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
    box(ctx, area.x, area.y, area.w, area.h, 0, base);
    ctx.globalCompositeOperation = 'multiply';
    pattern(ctx, next, area, over, (kind + i) % 3);
    ctx.restore();
  }
}

/** 爆炸形。 */
function burst(x: number, y: number, inner: number, outer: number, count: number, next: () => number): Point[] {
  const turn = next() * Math.PI;
  return Array.from({ length: count * 2 }, (_, i) => {
    const r = i % 2 ? inner : outer * (0.88 + next() * 0.12);
    const a = turn + (i / count) * Math.PI;
    return [x + Math.cos(a) * r, y + Math.sin(a) * r] as const;
  });
}

const shift = (points: readonly Point[], dx: number, dy: number) => points.map(([x, y]) => [x + dx, y + dy] as const);

/** 错版：青和品红各偏一点，墨色压在上面。 */
function print(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, size: number, color: string, off: number, options: Parameters<typeof text>[6] = {}) {
  const style = { weight: 900, ...options };
  text(ctx, value, x - off, y + off * 0.3, size, CYAN, style);
  text(ctx, value, x + off, y - off * 0.3, size, PINK, style);
  text(ctx, value, x, y, size, color, style);
}

/** 剪刀剪出来的八边形，每条边都不太齐。 */
function cutout(L: Layout, d: CardData): Point[] {
  const { x, y, r } = L.sticker;
  const next = random(d.seed + 7);
  const tilt = (next() - 0.5) * 0.24;
  return Array.from({ length: 8 }, (_, i) => {
    const a = tilt + ((i + 0.5) / 8) * Math.PI * 2;
    const reach = r * (1 + next() * 0.12);
    return [x + Math.cos(a) * reach, y + Math.sin(a) * reach] as const;
  });
}

/** 贴纸：硬阴影、白边，里面是头像。没有头像时放仓库名的首字母。 */
function sticker(ctx: CanvasRenderingContext2D, L: Layout, d: CardData) {
  const { x, y, r } = L.sticker;
  const shape = cutout(L, d);
  ctx.lineJoin = 'round';
  ctx.lineWidth = 11;
  for (const [color, points] of [[INK, shift(shape, 4, 5)], [PAPER, shape]] as const) {
    trace(ctx, points);
    ctx.fillStyle = ctx.strokeStyle = color;
    ctx.fill();
    ctx.stroke();
  }
  ctx.save();
  trace(ctx, shape);
  ctx.clip();
  const size = r * 2.26;
  if (d.avatar) ctx.drawImage(d.avatar, x - size / 2, y - size / 2, size, size);
  else {
    box(ctx, x - size / 2, y - size / 2, size, size, 0, YELLOW);
    ctx.globalCompositeOperation = 'multiply';
    halftone(ctx, { x: x - size / 2, y: y - size / 2, w: size, h: size }, PINK, 0.8);
    ctx.globalCompositeOperation = 'source-over';
    print(ctx, initial(d), x, y + r * 0.42, r * 1.2, INK, 3, { align: 'center' });
  }
  ctx.restore();
}

const initial = (d: CardData) => (graphemes(d.name || d.owner)[0] ?? '?').toUpperCase();

/** 画格的分界线，随 seed 略微移动。 */
function cuts(L: Layout, next: () => number): Point[] {
  const long = L.w > L.h ? L.h : L.w;
  const jitter = () => (next() - 0.5) * 16;
  return [
    [long * 0.36 + jitter(), long * 0.2 + jitter()],
    [long * 0.7 + jitter(), long * 0.86 + jitter()],
  ];
}

function frame(ctx: CanvasRenderingContext2D, L: Layout, d: CardData, inside: string) {
  ctx.textBaseline = 'alphabetic';
  box(ctx, 0, 0, L.w, L.h, 6, RARITY[d.rarity].color);
  box(ctx, 5, 5, L.w - 10, L.h - 10, 2, INK);
  box(ctx, 7, 7, L.w - 14, L.h - 14, 0, inside);
}

function tagWidth(ctx: CanvasRenderingContext2D, L: Layout, label: string): number {
  ctx.font = `800 12px ${SANS}`;
  return Math.min(ctx.measureText(label).width, L.tag.max) + 24;
}

function gems(ctx: CanvasRenderingContext2D, right: number, y: number, rarity: Rarity) {
  for (let i = 0; i < RARITY[rarity].gems; i++) {
    const x = right - 7 - i * 16;
    const shape: Point[] = [[x, y - 7], [x + 6, y], [x, y + 7], [x - 6, y]];
    fill(ctx, INK, shift(shape, 1.5, 1.5));
    fill(ctx, RARITY[rarity].color, shape);
  }
}

/** 三块数值色块的位置。 */
const chips = ({ stats: { x, y, w, h } }: Layout) => {
  const width = (w - 4) / 3 + 4;
  return [CYAN, YELLOW, PINK].map((color, i) => ({ color, x: x + i * (width - 2), y, w: width, h }));
};

function face(ctx: CanvasRenderingContext2D, L: Layout, d: CardData) {
  const { w: W, h: H, head, desc, footer, failure: at } = L;
  frame(ctx, L, d, PAPER);
  const next = random(d.seed);

  const reason = failureText(d);
  if (reason) {
    // 只剩一张撕下来的空白贴纸。
    ctx.save();
    ctx.beginPath();
    ctx.rect(7, 7, W - 14, H - 14);
    ctx.clip();
    halftone(ctx, { x: 7, y: 7, w: W - 14, h: at.y + 30 }, '#cfe9e8', Math.PI / 2, 9);
    const shape = burst(W / 2, at.y, 40, 66, 13, next);
    fill(ctx, INK, shift(shape, 4, 5));
    fill(ctx, YELLOW, shape);
    print(ctx, '?', W / 2, at.y + 19, 54, INK, 3, { align: 'center' });
    ctx.restore();
    text(ctx, reason.title, W / 2, at.title, 20, INK, { weight: 900, align: 'center', maxWidth: W - 48 });
    ctx.font = `400 13px ${SANS}`;
    wrapText(measure(ctx), reason.detail, W - 64, 3).forEach((line, i) => text(ctx, line, W / 2, at.detail + i * 19, 13, INK, { align: 'center' }));
    text(ctx, fullName(d), W / 2, footer.y, 12, INK, { weight: 700, align: 'center', maxWidth: W - 48 });
    return;
  }

  panels(ctx, next, W > H, Math.min(W, H) - 7, L.depth, cuts(L, next));
  const { x, y, r } = L.sticker;
  const boom = burst(x, y, r + 11, r + 34, 14, next);
  fill(ctx, INK, shift(boom, 3, 4));
  fill(ctx, PAPER, boom);
  sticker(ctx, L, d);

  if (d.language) {
    const w = tagWidth(ctx, L, d.language);
    fill(ctx, PAPER, slant(L.tag.x - 3, L.tag.y - 3, w + 6, 30, 7));
    fill(ctx, INK, slant(L.tag.x, L.tag.y, w, 24, 6));
    text(ctx, d.language, L.tag.x + 12, L.tag.y + 16.5, 12, PAPER, { weight: 800, maxWidth: L.tag.max });
  }

  // 标题向右倾斜。900 比量字号时用的 700 宽，留一点余量。
  ctx.save();
  ctx.transform(1, 0, -0.14, 1, head.x + head.name * 0.14, 0);
  const size = fitSize(ctx, d.name, { ...head, w: head.w - 6 }, undefined, 900);
  print(ctx, d.name, 0, head.name, size, INK, 1.7, { maxWidth: head.w - 6 });
  ctx.restore();
  text(ctx, d.owner, head.x, head.owner, 12, '#4d4a70', { weight: 600, maxWidth: head.w - 76 });
  gems(ctx, head.x + head.w, head.gems, d.rarity);

  ctx.font = `400 13px ${SANS}`;
  const lines = wrapText(measure(ctx), d.description ?? 'No description yet.', desc.w, 4);
  const top = desc.y + (desc.h - lines.length * 18) / 2 + 13;
  lines.forEach((line, i) => text(ctx, line, desc.x, top + i * 18, 13, INK));

  const values = [[d.stars, 'Stars'], [d.forks, 'Forks'], [d.openIssues, 'Issues + PRs']] as const;
  chips(L).forEach(({ color, x, y, w, h }, i) => {
    const [value, label] = values[i]!;
    fill(ctx, INK, shift(slant(x, y, w, h, 9), 2.5, 3));
    fill(ctx, color, slant(x, y, w, h, 9));
    text(ctx, formatNumber(value), x + w / 2, y + 21, 19, INK, { weight: 900, align: 'center' });
    text(ctx, label, x + w / 2, y + 36, 10.5, INK, { weight: 600, align: 'center', maxWidth: w - 16 });
  });

  text(ctx, `${d.license ?? 'No license info'} · Updated ${formatDate(d.pushedAt)}`, footer.x, footer.y, 10, '#4d4a70', { maxWidth: 200 });
  if (d.status === 'stale') text(ctx, 'Cached', footer.right, footer.y, 10, INK, { weight: 800, align: 'right' });
}

/** 卡背：整面都是画格，正中一个爆炸形。 */
function back(ctx: CanvasRenderingContext2D, L: Layout, d: CardData) {
  const { w: W, h: H } = L;
  frame(ctx, L, d, INK);
  const next = random(d.seed);
  const long = Math.max(W, H);
  const lines = [0.2, 0.42, 0.62, 0.82].map((t, i) => {
    const lean = long * 0.07 * (i % 2 ? -1 : 1);
    const at = long * t + (next() - 0.5) * 14;
    return [at + lean, at - lean] as const;
  });
  const deep = Math.min(W, H) - 7;
  ctx.save();
  ctx.beginPath();
  ctx.rect(7, 7, W - 14, H - 14);
  ctx.clip();
  panels(ctx, next, H > W, long - 7, [deep, deep], lines);
  const shape = burst(W / 2, H / 2, 58, 92, 15, next);
  fill(ctx, INK, shift(shape, 5, 6));
  fill(ctx, PAPER, shape);
  ctx.restore();
  print(ctx, initial(d), W / 2, H / 2 + 26, 74, INK, 4, { align: 'center' });
  const label = fullName(d);
  ctx.font = `800 13px ${SANS}`;
  const w = Math.min(ctx.measureText(label).width, W - 84) + 32;
  fill(ctx, PAPER, slant(W / 2 - w / 2 - 3, H - 47, w + 6, 32, 8));
  fill(ctx, INK, slant(W / 2 - w / 2, H - 44, w, 26, 7));
  text(ctx, label, W / 2, H - 26.5, 13, PAPER, { weight: 800, align: 'center', maxWidth: W - 84 });
}

/** 画格是亮面油墨，头像贴纸和数值色块更亮，纸面哑光。 */
function faceMask(ctx: CanvasRenderingContext2D, L: Layout, d: CardData) {
  const { w: W, h: H, depth } = L;
  box(ctx, 0, 0, W, H, 0, mask(90, 0, 90));
  box(ctx, 7, 7, W - 14, H - 14, 0, mask(0, 0, 230));
  if (failureText(d)) return;
  const shiny = mask(110, 0, 110);
  if (W > H) fill(ctx, shiny, [[7, 7], [depth[0], 7], [depth[1], H - 7], [7, H - 7]]);
  else fill(ctx, shiny, [[7, 7], [W - 7, 7], [W - 7, depth[1]], [7, depth[0]]]);
  trace(ctx, cutout(L, d));
  ctx.lineJoin = 'round';
  ctx.lineWidth = 11;
  ctx.fillStyle = ctx.strokeStyle = mask(60, 0, 60);
  ctx.fill();
  ctx.stroke();
  if (d.language) fill(ctx, mask(0, 0, 200), slant(L.tag.x - 3, L.tag.y - 3, tagWidth(ctx, L, d.language) + 6, 30, 7));
  for (const { x, y, w, h } of chips(L)) fill(ctx, mask(0, 0, 200), slant(x, y, w, h, 9));
}

const build = (L: Layout): Theme => ({
  id: 'collage',
  size: { width: L.w, height: L.h },
  radius: 6,
  material: { holo: 0.6, roughness: 0.75, emissive: 0, pixelate: 0, scanline: 0 },
  drawFace: (ctx, d) => face(ctx, L, d),
  drawBack: (ctx, d) => back(ctx, L, d),
  drawMask: (ctx, d) => faceMask(ctx, L, d),
});

export const collage: Theme = { ...build(TALL), wide: build(WIDE) };
