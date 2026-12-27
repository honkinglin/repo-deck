import type { CardData, Rarity } from '../../data/types';
import { formatDate, formatNumber } from '../../text/format';

import { wrapText } from '../../text/wrap';
import { graphemes } from '../../text/graphemes';
import { box, fitSize, mask, measure, polygon, random, SANS, text } from '../shared';
import { failureText, fullName } from '../status-text';
import type { Theme } from '../types';

// 双色抖动：整张卡只有一深一浅两种颜色，明暗全靠网点疏密。头像不进框，直接当画面。

/** 网点边长（逻辑像素） */
const DOT = 2;

interface Layout {
  w: number;
  h: number;
  /** 画面区域；横版向右、竖版向下，从 fade 起网点逐渐散掉 */
  art: { x: number; y: number; w: number; h: number; fade: number };
  tag: { x: number; bottom: number; max: number };
  head: { x: number; name: number; w: number; max: number; min: number; owner: number; gems: number };
  desc: { x: number; y: number; w: number; h: number };
  stats: { x: number; y: number; w: number; h: number; first: number; step: number; value: number; label: number };
  footer: { x: number; right: number; y: number };
  failure: { mark: number; title: number; detail: number };
}

const TALL: Layout = {
  w: 320,
  h: 448,
  art: { x: 6, y: 6, w: 308, h: 248, fade: 0.8 },
  tag: { x: 20, bottom: 232, max: 180 },
  head: { x: 20, name: 274, w: 280, max: 23, min: 15, owner: 291, gems: 287 },
  desc: { x: 20, y: 299, w: 280, h: 74 },
  stats: { x: 6, y: 377, w: 308, h: 42, first: 20, step: 98, value: 21, label: 35 },
  footer: { x: 20, right: 300, y: 435 },
  failure: { mark: 150, title: 246, detail: 271 },
};

const WIDE: Layout = {
  w: 480,
  h: 270,
  art: { x: 6, y: 6, w: 214, h: 258, fade: 0.78 },
  tag: { x: 16, bottom: 254, max: 130 },
  head: { x: 226, name: 46, w: 232, max: 24, min: 15, owner: 65, gems: 61 },
  desc: { x: 226, y: 78, w: 232, h: 80 },
  stats: { x: 226, y: 170, w: 248, h: 50, first: 238, step: 78, value: 25, label: 41 },
  footer: { x: 226, right: 458, y: 246 },
  failure: { mark: 76, title: 168, detail: 191 },
};

/** 两种颜色都随稀有度变。 */
const RARITY: Record<Rarity, { gems: number; dark: string; light: string }> = {
  common: { gems: 1, dark: '#23261c', light: '#e3efe6' },
  rare: { gems: 2, dark: '#12243c', light: '#a9dcff' },
  epic: { gems: 3, dark: '#2c1540', light: '#ecc0ff' },
  legendary: { gems: 4, dark: '#38190c', light: '#ffd169' },
};

/** 8×8 有序抖动的阈值，0..1。 */
const BAYER = Array.from({ length: 64 }, (_, i) => {
  let value = 0;
  for (let bit = 0, x = i % 8, y = i >> 3; bit < 3; bit++) value = value * 4 + ((((x >> bit) & 1) ^ ((y >> bit) & 1)) * 2 + ((y >> bit) & 1));
  return (value + 0.5) / 64;
});

type Shade = (x: number, y: number) => number;

function canvas(w: number, h: number): CanvasRenderingContext2D {
  const element = document.createElement('canvas');
  element.width = w;
  element.height = h;
  return element.getContext('2d', { willReadFrequently: true })!;
}

interface Area {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 网点按屏幕像素取整：每个点大小一致，卡片缩放后不会出现格子纹。w、h 是点数。 */
function grid(ctx: CanvasRenderingContext2D, at: Area) {
  const scale = ctx.getTransform().a;
  const dot = Math.max(1, Math.round(DOT * scale)) / scale;
  const snap = (v: number) => Math.round(v * scale) / scale;
  return { x: snap(at.x), y: snap(at.y), dot, w: Math.floor(at.w / dot + 0.01), h: Math.floor(at.h / dot + 0.01) };
}

/** 把 0..1 的明暗（按第几个点取）画成浅色网点。 */
function dots(ctx: CanvasRenderingContext2D, { x: left, y: top, dot, w, h }: ReturnType<typeof grid>, light: string, shade: Shade) {
  const small = canvas(w, h);
  small.fillStyle = light;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) if (shade(x, y) > BAYER[(y % 8) * 8 + (x % 8)]!) small.fillRect(x, y, 1, 1);
  }
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(small.canvas, left, top, w * dot, h * dot);
  ctx.imageSmoothingEnabled = true;
}

/** 头像按画面区域裁满，再拉开对比：很灰或很暗的头像也看得清。 */
function avatarShade(avatar: ImageBitmap, w: number, h: number): Shade {
  const small = canvas(w, h);
  const scale = Math.max(w / avatar.width, h / avatar.height);
  small.imageSmoothingQuality = 'high';
  small.drawImage(avatar, (w - avatar.width * scale) / 2, (h - avatar.height * scale) / 2, avatar.width * scale, avatar.height * scale);
  const { data } = small.getImageData(0, 0, w, h);
  const luma = new Float32Array(w * h);
  for (let i = 0; i < luma.length; i++) {
    luma[i] = ((data[i * 4]! * 0.299 + data[i * 4 + 1]! * 0.587 + data[i * 4 + 2]! * 0.114) / 255) * (data[i * 4 + 3]! / 255);
  }
  const sorted = luma.slice().sort();
  const low = sorted[Math.floor(luma.length * 0.02)]!;
  const high = sorted[Math.floor(luma.length * 0.98)]!;
  // 几乎是纯色时不硬拉，免得把噪点放大。
  const span = Math.max(high - low, 0.25);
  return (x, y) => 0.04 + Math.min(1, Math.max(0, (luma[y * w + x]! - low) / span)) * 0.94;
}

/** 没有头像时的画面：海面上一颗受光的星球，位置和大小由 seed 决定。 */
function planetShade(seed: number, w: number, h: number): Shade {
  const next = random(seed);
  const r = Math.min(w, h * 0.85) * (0.3 + next() * 0.06);
  const cx = w * (0.4 + next() * 0.08);
  const cy = h * (0.36 + next() * 0.06);
  const sea = h * (0.72 + next() * 0.06);
  const angle = -2.6 + next() * 1.2;
  const [lx, ly] = [Math.cos(angle) * 0.7, Math.sin(angle) * 0.7];
  return (x, y) => {
    const dx = (x - cx) / r;
    const dy = (y - cy) / r;
    const d = dx * dx + dy * dy;
    if (y > sea) {
      const depth = (y - sea) / (h - sea);
      const glitter = Math.exp(-(((x - cx) / (r * (0.35 + depth))) ** 2));
      return (0.5 + 0.5 * Math.sin(y * 1.9 + Math.sin(x * 0.16 + y) * 1.4)) * (0.12 + glitter * 0.7) * (1 - depth * 0.3);
    }
    if (d < 1) return Math.max(0.03, (dx * lx + dy * ly + Math.sqrt(1 - d) * 0.7) * 1.02);
    return Math.max(0, 0.34 - (Math.sqrt(d) - 1) * 0.3) * 0.7 + (y / sea) * 0.12;
  };
}

function art(ctx: CanvasRenderingContext2D, L: Layout, d: CardData, light: string) {
  const { art: a } = L;
  const g = grid(ctx, a);
  const { w, h } = g;
  const shade = d.avatar ? avatarShade(d.avatar, w, h) : planetShade(d.seed, w, h);
  dots(ctx, g, light, (x, y) => shade(x, y) * Math.min(1, (1 - (L.w > L.h ? x / w : y / h)) / (1 - a.fade)));
}

/** 语言标签：反色块，外面留一圈深色，压在什么画面上都清楚。 */
function tag(ctx: CanvasRenderingContext2D, L: Layout, label: string, dark: string, light: string) {
  ctx.font = `700 12px ${SANS}`;
  const w = Math.min(ctx.measureText(label).width, L.tag.max) + 16;
  const y = L.tag.bottom - 22;
  box(ctx, L.tag.x - 2, y - 2, w + 4, 26, 0, dark);
  box(ctx, L.tag.x, y, w, 22, 0, light);
  text(ctx, label, L.tag.x + 8, y + 15.5, 12, dark, { weight: 700, maxWidth: L.tag.max });
}

function gems(ctx: CanvasRenderingContext2D, right: number, y: number, rarity: Rarity, fill: string) {
  ctx.fillStyle = fill;
  for (let i = 0; i < RARITY[rarity].gems; i++) {
    polygon(ctx, right - 6 - i * 14, y, 6, 4);
    ctx.fill();
  }
}

function frame(ctx: CanvasRenderingContext2D, L: Layout, d: CardData) {
  const colors = RARITY[d.rarity];
  ctx.textBaseline = 'alphabetic';
  box(ctx, 0, 0, L.w, L.h, 4, colors.light);
  box(ctx, 4, 4, L.w - 8, L.h - 8, 0, colors.dark);
  return colors;
}

function face(ctx: CanvasRenderingContext2D, L: Layout, d: CardData) {
  const { w: W, h: H, head, desc, stats, footer, failure: at } = L;
  const { dark, light } = frame(ctx, L, d);

  const reason = failureText(d);
  if (reason) {
    // 日食：只剩一圈光。
    const g = grid(ctx, { x: 6, y: 6, w: W - 12, h: H - 12 });
    dots(ctx, g, light, (x, y) => {
      const r = Math.hypot(6 + x * g.dot - W / 2, 6 + y * g.dot - at.mark) / 40;
      return r < 1 ? 0 : Math.max(0, 1.15 - (r - 1) * 2.2);
    });
    text(ctx, '?', W / 2, at.mark + 14, 38, light, { weight: 800, align: 'center' });
    text(ctx, reason.title, W / 2, at.title, 19, light, { weight: 800, align: 'center', maxWidth: W - 60 });
    ctx.font = `400 13px ${SANS}`;
    wrapText(measure(ctx), reason.detail, W - 64, 3).forEach((line, i) => text(ctx, line, W / 2, at.detail + i * 19, 13, light, { align: 'center' }));
    text(ctx, fullName(d), W / 2, footer.y, 12, light, { align: 'center', maxWidth: W - 60 });
    return;
  }

  art(ctx, L, d, light);
  if (d.language) tag(ctx, L, d.language, dark, light);

  text(ctx, d.name, head.x, head.name, fitSize(ctx, d.name, head, undefined, 800), light, { weight: 800, maxWidth: head.w });
  text(ctx, d.owner, head.x, head.owner, 12, light, { maxWidth: head.w - 70 });
  gems(ctx, head.x + head.w, head.gems, d.rarity, light);

  ctx.font = `400 13px ${SANS}`;
  const lines = wrapText(measure(ctx), d.description ?? 'No description yet.', desc.w, 4);
  const top = desc.y + (desc.h - lines.length * 18) / 2 + 13;
  lines.forEach((line, i) => text(ctx, line, desc.x, top + i * 18, 13, light));

  // 数值整条反色，一直通到右边框。
  box(ctx, stats.x, stats.y, stats.w, stats.h, 0, light);
  ([[d.stars, 'Stars'], [d.forks, 'Forks'], [d.openIssues, 'Issues + PRs']] as const).forEach(([value, label], i) => {
    const x = stats.first + i * stats.step;
    text(ctx, formatNumber(value), x, stats.y + stats.value, 20, dark, { weight: 800 });
    text(ctx, label, x, stats.y + stats.label, 11, dark, { weight: 500 });
  });

  text(ctx, `${d.license ?? 'No license info'} · Updated ${formatDate(d.pushedAt)}`, footer.x, footer.y, 10, light, { maxWidth: 190 });
  if (d.status === 'stale') text(ctx, 'Cached', footer.right, footer.y, 10, light, { weight: 700, align: 'right' });
}

/** 卡背：两组由 seed 决定的波纹叠在一起，正中一块反色方印。 */
function back(ctx: CanvasRenderingContext2D, L: Layout, d: CardData) {
  const { w: W, h: H } = L;
  const { dark, light } = frame(ctx, L, d);
  const next = random(d.seed);
  const [cx, cy] = [W / 2, H / 2];
  const turn = next() * Math.PI * 2;
  const gap = 44 + next() * 28;
  const pitch = 6.8 + next() * 2.8;
  const [ox, oy] = [Math.cos(turn) * gap, Math.sin(turn) * gap];
  const reach = Math.hypot(cx - 6, cy - 6);
  const g = grid(ctx, { x: 6, y: 6, w: W - 12, h: H - 12 });
  dots(ctx, g, light, (i, j) => {
    const [x, y] = [6 + i * g.dot - cx, 6 + j * g.dot - cy];
    const a = Math.sin(Math.hypot(x - ox, y - oy) / pitch);
    const b = Math.sin(Math.hypot(x + ox, y + oy) / pitch);
    return (0.5 + (a + b) * 0.3) * (1 - Math.hypot(x, y) / reach) * 1.15;
  });
  box(ctx, cx - 36, cy - 36, 72, 72, 0, dark);
  box(ctx, cx - 32, cy - 32, 64, 64, 0, light);
  text(ctx, (graphemes(d.name || d.owner)[0] ?? '?').toUpperCase(), cx, cy + 15, 42, dark, { weight: 800, align: 'center' });
  const label = fullName(d);
  ctx.font = `700 12px ${SANS}`;
  const w = Math.min(ctx.measureText(label).width, W - 72) + 20;
  box(ctx, cx - w / 2, H - 42, w, 24, 0, dark);
  text(ctx, label, cx, H - 26, 12, light, { weight: 700, align: 'center', maxWidth: W - 72 });
}

// 整面哑光，只有边框和反色块略有光泽；不用镭射和自发光，免得多出第三种颜色。
function faceMask(ctx: CanvasRenderingContext2D, L: Layout, d: CardData) {
  const { stats } = L;
  box(ctx, 0, 0, L.w, L.h, 0, mask(0, 0, 140));
  box(ctx, 4, 4, L.w - 8, L.h - 8, 0, mask(0, 0, 255));
  if (!failureText(d)) box(ctx, stats.x, stats.y, stats.w, stats.h, 0, mask(0, 0, 170));
}

const build = (L: Layout): Theme => ({
  id: 'dither',
  size: { width: L.w, height: L.h },
  radius: 4,
  material: { holo: 0, roughness: 0.75, emissive: 0, pixelate: 0, scanline: 0.06 },
  drawFace: (ctx, d) => face(ctx, L, d),
  drawBack: (ctx, d) => back(ctx, L, d),
  drawMask: (ctx, d) => faceMask(ctx, L, d),
});

export const dither: Theme = { ...build(TALL), wide: build(WIDE) };
