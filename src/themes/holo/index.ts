import type { CardData, Rarity } from '../../data/types';
import { formatDate, formatNumber } from '../../text/format';
import { graphemes } from '../../text/graphemes';
import { truncate, wrapText } from '../../text/wrap';
import { failureText, fullName } from '../status-text';
import type { Theme } from '../types';

const W = 320;
const H = 448;
const SANS = 'system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';

const RARITY: Record<Rarity, { gems: number; colors: [string, string] }> = {
  common: { gems: 1, colors: ['#8b93a7', '#d4d9e6'] },
  rare: { gems: 2, colors: ['#2f7de1', '#7fe3ff'] },
  epic: { gems: 3, colors: ['#8a3ffc', '#ff8ad8'] },
  legendary: { gems: 4, colors: ['#e8890c', '#ffe680'] },
};

/** mulberry32：同一个 seed 画出同一张插画。 */
function random(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const measure = (ctx: CanvasRenderingContext2D) => (text: string) => ctx.measureText(text).width;

function box(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

function text(
  ctx: CanvasRenderingContext2D,
  value: string,
  x: number,
  y: number,
  size: number,
  color: string,
  options: { weight?: number; align?: CanvasTextAlign; maxWidth?: number } = {},
) {
  ctx.font = `${options.weight ?? 400} ${size}px ${SANS}`;
  ctx.fillStyle = color;
  ctx.textAlign = options.align ?? 'left';
  ctx.fillText(options.maxWidth ? truncate(measure(ctx), value, options.maxWidth) : value, x, y);
}

function frame(ctx: CanvasRenderingContext2D, d: CardData) {
  const [dark, light] = RARITY[d.rarity].colors;
  const edge = ctx.createLinearGradient(0, 0, W, H);
  edge.addColorStop(0, light);
  edge.addColorStop(0.5, dark);
  edge.addColorStop(1, light);
  box(ctx, 0, 0, W, H, 18, edge);
  box(ctx, 8, 8, W - 16, H - 16, 12, '#151830');
}

function gemPaths(ctx: CanvasRenderingContext2D, rarity: Rarity, fill: string) {
  for (let i = 0; i < RARITY[rarity].gems; i++) {
    const x = W - 26 - i * 13;
    ctx.beginPath();
    ctx.moveTo(x, 22);
    ctx.lineTo(x + 5, 29);
    ctx.lineTo(x, 36);
    ctx.lineTo(x - 5, 29);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }
}

function art(ctx: CanvasRenderingContext2D, d: CardData) {
  const x = 20;
  const y = 66;
  const w = W - 40;
  const h = 180;
  const next = random(d.seed);
  const hue = Math.floor(next() * 360);

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 8);
  ctx.clip();

  const sky = ctx.createLinearGradient(x, y, x + w, y + h);
  sky.addColorStop(0, `hsl(${hue} 55% 22%)`);
  sky.addColorStop(1, `hsl(${(hue + 70) % 360} 60% 40%)`);
  ctx.fillStyle = sky;
  ctx.fillRect(x, y, w, h);

  // 由 seed 生成的"星图"。
  const points = Array.from({ length: 14 }, () => [x + next() * w, y + next() * h] as const);
  ctx.strokeStyle = 'rgb(255 255 255 / 0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  points.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
  ctx.stroke();
  ctx.fillStyle = '#fff';
  for (const [px, py] of points) {
    ctx.beginPath();
    ctx.arc(px, py, 1 + next() * 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  const cx = x + w / 2;
  const cy = y + h / 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 56, 0, Math.PI * 2);
  ctx.fillStyle = 'rgb(255 255 255 / 0.85)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, 52, 0, Math.PI * 2);
  ctx.clip();
  if (d.avatar) {
    ctx.drawImage(d.avatar, cx - 52, cy - 52, 104, 104);
  } else {
    ctx.fillStyle = `hsl(${hue} 45% 35%)`;
    ctx.fillRect(cx - 52, cy - 52, 104, 104);
    ctx.textBaseline = 'middle';
    text(ctx, (graphemes(d.owner)[0] ?? '?').toUpperCase(), cx, cy + 2, 52, '#fff', { weight: 700, align: 'center' });
    ctx.textBaseline = 'alphabetic';
  }
  ctx.restore();

  if (d.language) {
    ctx.font = `600 11px ${SANS}`;
    const label = truncate(measure(ctx), d.language, 120);
    const width = ctx.measureText(label).width + 16;
    box(ctx, x + 8, y + h - 28, width, 20, 10, 'rgb(0 0 0 / 0.6)');
    text(ctx, label, x + 16, y + h - 14, 11, '#fff', { weight: 600 });
  }
}

function stats(ctx: CanvasRenderingContext2D, d: CardData) {
  const columns = [
    ['★ Stars', d.stars],
    ['⑂ Forks', d.forks],
    ['Issues + PRs', d.openIssues],
  ] as const;
  columns.forEach(([label, value], i) => {
    const x = 20 + i * 95;
    const center = x + 45;
    box(ctx, x, 340, 90, 62, 8, 'rgb(255 255 255 / 0.08)');
    text(ctx, label, center, 360, 11, '#aab1d6', { align: 'center' });
    text(ctx, formatNumber(value), center, 388, 22, '#fff', { weight: 700, align: 'center' });
  });
}

function failure(ctx: CanvasRenderingContext2D, d: CardData, reason: { title: string; detail: string }) {
  box(ctx, 8, 8, W - 16, H - 16, 12, '#151830');
  text(ctx, '?', W / 2, 180, 96, '#4b5285', { weight: 800, align: 'center' });
  text(ctx, reason.title, W / 2, 232, 18, '#fff', { weight: 700, align: 'center', maxWidth: W - 48 });
  ctx.font = `400 13px ${SANS}`;
  wrapText(measure(ctx), reason.detail, W - 64, 3).forEach((line, i) =>
    text(ctx, line, W / 2, 262 + i * 20, 13, '#aab1d6', { align: 'center' }),
  );
  text(ctx, fullName(d), W / 2, H - 36, 12, '#aab1d6', { align: 'center', maxWidth: W - 48 });
}

/** 卡背：由 seed 生成的星盘。 */
function back(ctx: CanvasRenderingContext2D, d: CardData) {
  ctx.textBaseline = 'alphabetic';
  frame(ctx, d);
  const next = random(d.seed);
  const [dark, light] = RARITY[d.rarity].colors;
  const cx = W / 2;
  const cy = H / 2 - 12;

  const glow = ctx.createRadialGradient(cx, cy, 10, cx, cy, 190);
  glow.addColorStop(0, `${dark}aa`);
  glow.addColorStop(1, `${dark}00`);
  box(ctx, 8, 8, W - 16, H - 16, 12, glow);

  ctx.lineWidth = 1.2;
  ctx.strokeStyle = `${light}88`;
  for (let ring = 0; ring < 5; ring++) {
    const radius = 36 + ring * 24;
    const sides = 3 + Math.floor(next() * 6);
    const turn = next() * Math.PI * 2;
    ctx.beginPath();
    for (let i = 0; i <= sides; i++) {
      const a = turn + (i / sides) * Math.PI * 2;
      ctx.lineTo(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius);
    }
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(turn) * radius, cy + Math.sin(turn) * radius, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  box(ctx, cx - 26, cy - 26, 52, 52, 26, '#151830');
  text(ctx, (graphemes(d.name || d.owner)[0] ?? '?').toUpperCase(), cx, cy + 10, 28, light, { weight: 800, align: 'center' });
  text(ctx, fullName(d), cx, H - 36, 12, '#aab1d6', { align: 'center', maxWidth: W - 48 });
}

/** 遮罩颜色：R 镭射，G 自发光，B 粗糙度。 */
const mask = (holo: number, glow: number, rough: number) => `rgb(${holo} ${glow} ${rough})`;

function faceMask(ctx: CanvasRenderingContext2D, d: CardData) {
  ctx.fillStyle = mask(255, 0, 50);
  ctx.fillRect(0, 0, W, H);
  box(ctx, 8, 8, W - 16, H - 16, 12, mask(70, 0, 170));
  if (failureText(d)) return;
  box(ctx, 20, 66, W - 40, 180, 8, mask(230, 0, 80));
  box(ctx, W / 2 - 56, 100, 112, 112, 56, mask(60, 0, 120));
  box(ctx, 20, 254, W - 40, 78, 8, mask(14, 0, 240));
  for (let i = 0; i < 3; i++) box(ctx, 20 + i * 95, 340, 90, 62, 8, mask(30, 0, 220));
  gemPaths(ctx, d.rarity, mask(200, 200, 60));
}

export const holo: Theme = {
  id: 'holo',
  size: { width: W, height: H },
  radius: 18,
  material: { holo: 0.8, roughness: 0.7, emissive: 0.5, pixelate: 0, scanline: 0 },
  drawBack: back,
  drawMask: faceMask,
  drawFace(ctx, d) {
    ctx.textBaseline = 'alphabetic';
    frame(ctx, d);
    const reason = failureText(d);
    if (reason) return failure(ctx, d, reason);

    text(ctx, d.name, 20, 36, 20, '#fff', { weight: 700, maxWidth: 200 });
    text(ctx, d.owner, 20, 54, 12, '#aab1d6', { maxWidth: 200 });
    gemPaths(ctx, d.rarity, RARITY[d.rarity].colors[1]);
    art(ctx, d);

    box(ctx, 20, 254, W - 40, 78, 8, '#f2f0fa');
    ctx.font = `400 13px ${SANS}`;
    wrapText(measure(ctx), d.description ?? 'No description yet.', W - 60, 4).forEach((line, i) =>
      text(ctx, line, 30, 272 + i * 17, 13, d.description ? '#1c1f38' : '#6b6f8a'),
    );

    stats(ctx, d);

    text(ctx, `${d.license ?? 'No license info'} · Updated ${formatDate(d.pushedAt)}`, 20, 424, 10, '#aab1d6', { maxWidth: 210 });
    if (d.status === 'stale') text(ctx, 'Cached', W - 20, 424, 10, '#ffd27f', { align: 'right' });
  },
};
