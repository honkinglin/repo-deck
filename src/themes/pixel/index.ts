import type { CardData, Rarity } from '../../data/types';
import { formatDate, formatNumber } from '../../text/format';
import { graphemes } from '../../text/graphemes';
import { truncate, wrapText } from '../../text/wrap';
import { mask, measure, random, text } from '../shared';
import { failureText, fullName } from '../status-text';
import type { Theme } from '../types';
import { bitmapText, bitmapWidth, supportsBitmap } from './font';

// 复古像素 RPG：阶梯边框、状态栏、对话框。所有色块对齐 4 像素网格。
const MONO = 'ui-monospace, Menlo, Consolas, "PingFang SC", "Noto Sans CJK SC", monospace';
const INK = '#14152b';
const PAPER = '#f4f1de';
const DIM = '#9aa0c8';

/** 竖版和横版只是摆放位置不同，画法共用。 */
interface Layout {
  w: number;
  h: number;
  /** 风景：starRows 是星空占几行，hills 是两层山的基线，avatar 是头像离风景顶部的距离 */
  scene: { x: number; y: number; w: number; h: number; starRows: number; hills: [number, number]; avatar: number };
  /** 最右一颗宝石的左上角 */
  gem: { x: number; y: number };
  name: { x: number; y: number; w: number };
  owner: number;
  desc: { x: number; y: number; w: number; h: number; middle: boolean };
  stats: { x: number; y: number; w: number };
  footer: { x: number; y: number };
  failure: { mark: number; scale: number; title: number; detail: number; name: number };
  /** 卡背纹章：half 是半边的列数 */
  emblem: { title: number; top: number; rows: number; half: number; cell: number };
}

const TALL: Layout = {
  w: 320,
  h: 448,
  scene: { x: 20, y: 64, w: 280, h: 180, starRows: 24, hills: [104, 144], avatar: 36 },
  gem: { x: 288, y: 22 },
  name: { x: 20, y: 22, w: 200 },
  owner: 54,
  desc: { x: 20, y: 252, w: 280, h: 84, middle: false },
  stats: { x: 20, y: 346, w: 280 },
  footer: { x: 20, y: 428 },
  failure: { mark: 120, scale: 12, title: 232, detail: 262, name: 412 },
  emblem: { title: 44, top: 88, rows: 11, half: 5, cell: 20 },
};

const WIDE: Layout = {
  w: 480,
  h: 270,
  scene: { x: 24, y: 24, w: 152, h: 220, starRows: 30, hills: [140, 184], avatar: 56 },
  gem: { x: 444, y: 48 },
  name: { x: 192, y: 24, w: 264 },
  owner: 57,
  desc: { x: 192, y: 68, w: 264, h: 84, middle: true },
  stats: { x: 192, y: 160, w: 264 },
  footer: { x: 192, y: 241 },
  failure: { mark: 48, scale: 8, title: 142, detail: 168, name: 240 },
  emblem: { title: 28, top: 58, rows: 10, half: 9, cell: 16 },
};

const RARITY: Record<Rarity, { gems: number; color: string }> = {
  common: { gems: 1, color: '#b8bfd6' },
  rare: { gems: 2, color: '#4fb8ff' },
  epic: { gems: 3, color: '#d27bff' },
  legendary: { gems: 4, color: '#ffc23d' },
};

function rect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
}

/** 缺角的矩形，像素游戏的窗口形状。 */
function panel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: string) {
  rect(ctx, x + 4, y, w - 8, h, fill);
  rect(ctx, x, y + 4, w, h - 8, fill);
}

/** 能用点阵字就用点阵字，中文等退回等宽字体。 */
function title(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, scale: number, color: string, maxWidth: number) {
  if (!supportsBitmap(value)) {
    return text(ctx, value, x, y + 7 * scale, 8 * scale, color, { weight: 700, maxWidth, font: MONO });
  }
  let shown = value;
  // 长名字先缩小，还放不下再截断。
  if (bitmapWidth(shown, scale) > maxWidth) scale = Math.min(scale, 1.8);
  if (bitmapWidth(shown, scale) > maxWidth) {
    while (bitmapWidth(`${shown}..`, scale) > maxWidth) shown = shown.slice(0, -1);
    shown += '..';
  }
  bitmapText(ctx, shown, x, y, scale, color);
}

function center(ctx: CanvasRenderingContext2D, value: string, cx: number, y: number, scale: number, color: string, maxWidth: number) {
  if (supportsBitmap(value) && bitmapWidth(value, scale) <= maxWidth) {
    bitmapText(ctx, value, Math.round(cx - bitmapWidth(value, scale) / 2), y, scale, color);
  } else {
    text(ctx, value, cx, y + 7 * scale, 8 * scale, color, { align: 'center', maxWidth, font: MONO });
  }
}

function frame(ctx: CanvasRenderingContext2D, L: Layout, d: CardData) {
  const { w: W, h: H } = L;
  panel(ctx, 0, 0, W, H, RARITY[d.rarity].color);
  panel(ctx, 8, 8, W - 16, H - 16, INK);
}

/** 宝石：5×5 的像素菱形。 */
function gems(ctx: CanvasRenderingContext2D, L: Layout, rarity: Rarity, fill: string) {
  ctx.fillStyle = fill;
  for (let i = 0; i < RARITY[rarity].gems; i++) {
    const x = L.gem.x - i * 16;
    [1, 3, 5, 3, 1].forEach((width, row) => ctx.fillRect(x + ((5 - width) / 2) * 2.4, L.gem.y + row * 2.4, width * 2.4, 2.4));
  }
}

function avatar(ctx: CanvasRenderingContext2D, d: CardData, x: number, y: number) {
  panel(ctx, x - 4, y - 4, 104, 104, PAPER);
  if (!d.avatar) {
    rect(ctx, x, y, 96, 96, '#3d3f73');
    center(ctx, graphemes(d.owner)[0] ?? '?', x + 48, y + 27, 6, PAPER, 90);
    return;
  }
  // 先缩到 32×32 再放大，得到像素头像。
  const small = document.createElement('canvas');
  small.width = small.height = 32;
  small.getContext('2d')!.drawImage(d.avatar, 0, 0, 32, 32);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(small, x, y, 96, 96);
  ctx.imageSmoothingEnabled = true;
}

/** 由 seed 生成的像素风景：星空和两层山。 */
function scene(ctx: CanvasRenderingContext2D, L: Layout, d: CardData) {
  const next = random(d.seed);
  const hue = Math.floor(next() * 360);
  const { x, y, w, h, starRows, hills } = L.scene;
  const band = h / 5;
  for (let i = 0; i < 5; i++) rect(ctx, x, y + i * band, w, band, `hsl(${hue} 45% ${14 + i * 6}%)`);
  for (let i = 0; i < 28; i++) rect(ctx, x + Math.floor(next() * (w / 4)) * 4, y + Math.floor(next() * starRows) * 4, 4, 4, PAPER);
  for (const [base, color] of [[hills[0], `hsl(${(hue + 40) % 360} 35% 30%)`], [hills[1], `hsl(${(hue + 80) % 360} 40% 22%)`]] as const) {
    let height: number = base;
    for (let col = 0; col < w / 8; col++) {
      height = Math.min(h - 8, Math.max(base - 32, height + (Math.floor(next() * 5) - 2) * 4));
      rect(ctx, x + col * 8, y + height, 8, h - height, color);
    }
  }
  avatar(ctx, d, x + w / 2 - 48, y + L.scene.avatar);
}

function failure(ctx: CanvasRenderingContext2D, L: Layout, d: CardData, reason: { title: string; detail: string }) {
  const { w: W, failure: at } = L;
  center(ctx, '?', W / 2, at.mark, at.scale, '#4b4f8a', 100);
  text(ctx, reason.title, W / 2, at.title, 16, PAPER, { weight: 700, align: 'center', maxWidth: W - 48, font: MONO });
  ctx.font = `400 12px ${MONO}`;
  wrapText(measure(ctx), reason.detail, W - 64, 4).forEach((line, i) => text(ctx, line, W / 2, at.detail + i * 19, 12, DIM, { align: 'center', font: MONO }));
  text(ctx, fullName(d), W / 2, L.failure.name, 12, DIM, { align: 'center', maxWidth: W - 48, font: MONO });
}

function face(ctx: CanvasRenderingContext2D, L: Layout, d: CardData) {
  const { name, scene: s, desc, stats, footer } = L;
  ctx.textBaseline = 'alphabetic';
  frame(ctx, L, d);
  const reason = failureText(d);
  if (reason) return failure(ctx, L, d, reason);

  title(ctx, d.name, name.x, name.y, 2.4, PAPER, name.w);
  text(ctx, d.owner, name.x, L.owner, 11, DIM, { maxWidth: 200, font: MONO });
  gems(ctx, L, d.rarity, RARITY[d.rarity].color);
  scene(ctx, L, d);

  if (d.language) {
    ctx.font = `700 11px ${MONO}`;
    const label = truncate(measure(ctx), d.language, 120);
    panel(ctx, s.x + 4, s.y + s.h - 24, Math.ceil(ctx.measureText(label).width / 4) * 4 + 16, 20, INK);
    text(ctx, label, s.x + 12, s.y + s.h - 10, 11, PAPER, { weight: 700, font: MONO });
  }

  // 对话框。
  panel(ctx, desc.x, desc.y, desc.w, desc.h, PAPER);
  panel(ctx, desc.x + 4, desc.y + 4, desc.w - 8, desc.h - 8, '#05060f');
  ctx.font = `400 12px ${MONO}`;
  const lines = wrapText(measure(ctx), d.description ?? 'No description yet.', desc.w - 32, 4);
  const top = desc.y + (desc.middle ? (desc.h - lines.length * 17) / 2 + 13 : 21);
  lines.forEach((line, i) =>
    text(ctx, line, desc.x + 14, top + i * 17, 12, d.description ? PAPER : DIM, { font: MONO }),
  );

  // 状态栏。
  [
    ['★ STARS', d.stars],
    ['FORKS', d.forks],
    ['ISSUES + PRS', d.openIssues],
  ].forEach(([label, value], i) => {
    const y = stats.y + i * 22;
    rect(ctx, stats.x, y, stats.w, 18, '#262850');
    bitmapText(ctx, String(label), stats.x + 8, y + 4, 1.6, DIM);
    const shown = formatNumber(value as number | null);
    bitmapText(ctx, shown, stats.x + stats.w - 8 - bitmapWidth(shown, 2), y + 2, 2, PAPER);
  });

  text(ctx, `${d.license ?? 'No license info'} · Updated ${formatDate(d.pushedAt)}`, footer.x, footer.y, 10, DIM, { maxWidth: 220, font: MONO });
  if (d.status === 'stale') text(ctx, 'Cached', stats.x + stats.w, footer.y, 10, '#ffd27f', { align: 'right', font: MONO });
}

function back(ctx: CanvasRenderingContext2D, L: Layout, d: CardData) {
  const { w: W } = L;
  const { title: titleY, top, rows, half, cell } = L.emblem;
  const left = W / 2 - half * cell;
  ctx.textBaseline = 'alphabetic';
  frame(ctx, L, d);
  const next = random(d.seed);
  // 左右对称的像素纹章。
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < half; col++) {
      if (next() < 0.5) continue;
      const color = next() < 0.3 ? RARITY[d.rarity].color : '#34376b';
      rect(ctx, left + col * cell, top + row * cell, cell - 4, cell - 4, color);
      rect(ctx, left + (half * 2 - 1 - col) * cell, top + row * cell, cell - 4, cell - 4, color);
    }
  }
  center(ctx, d.name || d.owner, W / 2, titleY, 2.4, PAPER, W - 48);
  text(ctx, fullName(d), W / 2, L.failure.name, 12, DIM, { align: 'center', maxWidth: W - 48, font: MONO });
}

// 像素化高光和扫描线：文字区域几乎没有镭射。
function faceMask(ctx: CanvasRenderingContext2D, L: Layout, d: CardData) {
  const { w: W, h: H, scene: s } = L;
  rect(ctx, 0, 0, W, H, mask(220, 0, 80));
  rect(ctx, 8, 8, W - 16, H - 16, mask(30, 0, 200));
  if (failureText(d)) return;
  rect(ctx, s.x, s.y, s.w, s.h, mask(150, 0, 120));
  rect(ctx, s.x + s.w / 2 - 52, s.y + s.avatar - 4, 104, 104, mask(30, 0, 160));
  gems(ctx, L, d.rarity, mask(220, 220, 40));
}

const build = (L: Layout): Theme => ({
  id: 'pixel',
  size: { width: L.w, height: L.h },
  radius: 4,
  material: { holo: 0.7, roughness: 0.5, emissive: 0.45, pixelate: 8, scanline: 0.14 },
  drawFace: (ctx, d) => face(ctx, L, d),
  drawBack: (ctx, d) => back(ctx, L, d),
  drawMask: (ctx, d) => faceMask(ctx, L, d),
});

export const pixel: Theme = { ...build(TALL), wide: build(WIDE) };
