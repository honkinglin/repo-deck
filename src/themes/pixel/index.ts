import type { CardData, Rarity } from '../../data/types';
import { formatDate, formatNumber } from '../../text/format';
import { graphemes } from '../../text/graphemes';
import { truncate, wrapText } from '../../text/wrap';
import { mask, measure, random, text } from '../shared';
import { failureText, fullName } from '../status-text';
import type { Theme } from '../types';
import { bitmapText, bitmapWidth, supportsBitmap } from './font';

// 复古像素 RPG：阶梯边框、状态栏、对话框。所有色块对齐 4 像素网格。
const W = 320;
const H = 448;
const MONO = 'ui-monospace, Menlo, Consolas, "PingFang SC", "Noto Sans CJK SC", monospace';
const INK = '#14152b';
const PAPER = '#f4f1de';
const DIM = '#9aa0c8';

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

function frame(ctx: CanvasRenderingContext2D, d: CardData) {
  panel(ctx, 0, 0, W, H, RARITY[d.rarity].color);
  panel(ctx, 8, 8, W - 16, H - 16, INK);
}

/** 宝石：5×5 的像素菱形。 */
function gems(ctx: CanvasRenderingContext2D, rarity: Rarity, fill: string) {
  ctx.fillStyle = fill;
  for (let i = 0; i < RARITY[rarity].gems; i++) {
    const x = W - 32 - i * 16;
    [1, 3, 5, 3, 1].forEach((width, row) => ctx.fillRect(x + ((5 - width) / 2) * 2.4, 22 + row * 2.4, width * 2.4, 2.4));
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
function scene(ctx: CanvasRenderingContext2D, d: CardData) {
  const next = random(d.seed);
  const hue = Math.floor(next() * 360);
  const x = 20;
  const y = 64;
  const w = W - 40;
  const h = 180;
  for (let band = 0; band < 5; band++) rect(ctx, x, y + band * 36, w, 36, `hsl(${hue} 45% ${14 + band * 6}%)`);
  for (let i = 0; i < 28; i++) rect(ctx, x + Math.floor(next() * (w / 4)) * 4, y + Math.floor(next() * 24) * 4, 4, 4, PAPER);
  for (const [base, color] of [[104, `hsl(${(hue + 40) % 360} 35% 30%)`], [144, `hsl(${(hue + 80) % 360} 40% 22%)`]] as const) {
    let height: number = base;
    for (let col = 0; col < w / 8; col++) {
      height = Math.min(h - 8, Math.max(base - 32, height + (Math.floor(next() * 5) - 2) * 4));
      rect(ctx, x + col * 8, y + height, 8, h - height, color);
    }
  }
  avatar(ctx, d, W / 2 - 48, y + 36);
}

function failure(ctx: CanvasRenderingContext2D, d: CardData, reason: { title: string; detail: string }) {
  center(ctx, '?', W / 2, 120, 12, '#4b4f8a', 100);
  text(ctx, reason.title, W / 2, 232, 16, PAPER, { weight: 700, align: 'center', maxWidth: W - 48, font: MONO });
  ctx.font = `400 12px ${MONO}`;
  wrapText(measure(ctx), reason.detail, W - 64, 4).forEach((line, i) => text(ctx, line, W / 2, 262 + i * 19, 12, DIM, { align: 'center', font: MONO }));
  text(ctx, fullName(d), W / 2, H - 36, 12, DIM, { align: 'center', maxWidth: W - 48, font: MONO });
}

function face(ctx: CanvasRenderingContext2D, d: CardData) {
  ctx.textBaseline = 'alphabetic';
  frame(ctx, d);
  const reason = failureText(d);
  if (reason) return failure(ctx, d, reason);

  title(ctx, d.name, 20, 22, 2.4, PAPER, 200);
  text(ctx, d.owner, 20, 54, 11, DIM, { maxWidth: 200, font: MONO });
  gems(ctx, d.rarity, RARITY[d.rarity].color);
  scene(ctx, d);

  if (d.language) {
    ctx.font = `700 11px ${MONO}`;
    const label = truncate(measure(ctx), d.language, 120);
    panel(ctx, 24, 220, Math.ceil(ctx.measureText(label).width / 4) * 4 + 16, 20, INK);
    text(ctx, label, 32, 234, 11, PAPER, { weight: 700, font: MONO });
  }

  // 对话框。
  panel(ctx, 20, 252, W - 40, 84, PAPER);
  panel(ctx, 24, 256, W - 48, 76, '#05060f');
  ctx.font = `400 12px ${MONO}`;
  wrapText(measure(ctx), d.description ?? 'No description yet.', W - 72, 4).forEach((line, i) =>
    text(ctx, line, 34, 273 + i * 17, 12, d.description ? PAPER : DIM, { font: MONO }),
  );

  // 状态栏。
  [
    ['★ STARS', d.stars],
    ['FORKS', d.forks],
    ['ISSUES + PRS', d.openIssues],
  ].forEach(([label, value], i) => {
    const y = 346 + i * 22;
    rect(ctx, 20, y, W - 40, 18, '#262850');
    bitmapText(ctx, String(label), 28, y + 4, 1.6, DIM);
    const shown = formatNumber(value as number | null);
    bitmapText(ctx, shown, W - 28 - bitmapWidth(shown, 2), y + 2, 2, PAPER);
  });

  text(ctx, `${d.license ?? 'No license info'} · Updated ${formatDate(d.pushedAt)}`, 20, 428, 10, DIM, { maxWidth: 220, font: MONO });
  if (d.status === 'stale') text(ctx, 'Cached', W - 20, 428, 10, '#ffd27f', { align: 'right', font: MONO });
}

function back(ctx: CanvasRenderingContext2D, d: CardData) {
  ctx.textBaseline = 'alphabetic';
  frame(ctx, d);
  const next = random(d.seed);
  // 左右对称的像素纹章。
  const cell = 20;
  const top = 88;
  for (let row = 0; row < 11; row++) {
    for (let col = 0; col < 5; col++) {
      if (next() < 0.5) continue;
      const color = next() < 0.3 ? RARITY[d.rarity].color : '#34376b';
      rect(ctx, 60 + col * cell, top + row * cell, cell - 4, cell - 4, color);
      rect(ctx, 60 + (9 - col) * cell, top + row * cell, cell - 4, cell - 4, color);
    }
  }
  center(ctx, d.name || d.owner, W / 2, 44, 2.4, PAPER, W - 48);
  text(ctx, fullName(d), W / 2, H - 36, 12, DIM, { align: 'center', maxWidth: W - 48, font: MONO });
}

// 像素化高光和扫描线：文字区域几乎没有镭射。
function faceMask(ctx: CanvasRenderingContext2D, d: CardData) {
  rect(ctx, 0, 0, W, H, mask(220, 0, 80));
  rect(ctx, 8, 8, W - 16, H - 16, mask(30, 0, 200));
  if (failureText(d)) return;
  rect(ctx, 20, 64, W - 40, 180, mask(150, 0, 120));
  rect(ctx, W / 2 - 52, 96, 104, 104, mask(30, 0, 160));
  gems(ctx, d.rarity, mask(220, 220, 40));
}

export const pixel: Theme = {
  id: 'pixel',
  size: { width: W, height: H },
  radius: 4,
  material: { holo: 0.7, roughness: 0.5, emissive: 0.45, pixelate: 8, scanline: 0.14 },
  drawFace: face,
  drawBack: back,
  drawMask: faceMask,
};
