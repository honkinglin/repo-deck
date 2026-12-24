import type { CardData, Rarity } from '../../data/types';
import { formatDate, formatNumber } from '../../text/format';
import { graphemes } from '../../text/graphemes';
import { wrapText } from '../../text/wrap';
import { box, mask, measure, polygon, random, SANS, text } from '../shared';
import { failureText, fullName } from '../status-text';
import type { Theme } from '../types';

// 暗色金属装备风格：铁质边框、铆钉、余烬，数据写成词条。
const W = 320;
const H = 448;
const SERIF = 'Georgia, "Times New Roman", "Songti SC", "Noto Serif CJK SC", serif';
const BONE = '#e8dcc3';
const DIM = '#9c907c';

const RARITY: Record<Rarity, { gems: number; color: string }> = {
  common: { gems: 1, color: '#a9a39a' },
  rare: { gems: 2, color: '#5c8fd6' },
  epic: { gems: 3, color: '#a86be0' },
  legendary: { gems: 4, color: '#e0902f' },
};

function diamond(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string) {
  polygon(ctx, x, y, r, 4);
  ctx.fillStyle = fill;
  ctx.fill();
}

function frame(ctx: CanvasRenderingContext2D, d: CardData) {
  const iron = ctx.createLinearGradient(0, 0, W, H);
  iron.addColorStop(0, '#6d655a');
  iron.addColorStop(0.45, '#2c2823');
  iron.addColorStop(0.55, '#4c453c');
  iron.addColorStop(1, '#1d1a16');
  box(ctx, 0, 0, W, H, 10, iron);
  box(ctx, 9, 9, W - 18, H - 18, 5, '#17130f');
  ctx.strokeStyle = RARITY[d.rarity].color;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(13, 13, W - 26, H - 26);
  for (const [x, y] of [[13, 13], [W - 13, 13], [13, H - 13], [W - 13, H - 13]] as const) {
    diamond(ctx, x, y, 8, '#3a342c');
    diamond(ctx, x, y, 4, RARITY[d.rarity].color);
  }
}

function gems(ctx: CanvasRenderingContext2D, rarity: Rarity, fill: string) {
  const n = RARITY[rarity].gems;
  for (let i = 0; i < n; i++) diamond(ctx, W / 2 + (i - (n - 1) / 2) * 16, 66, 5.5, fill);
}

function art(ctx: CanvasRenderingContext2D, d: CardData) {
  const next = random(d.seed);
  const cx = W / 2;
  const cy = 164;

  ctx.save();
  // 尖拱窗。
  ctx.beginPath();
  ctx.moveTo(24, 250);
  ctx.lineTo(24, 138);
  ctx.quadraticCurveTo(36, 84, cx, 76);
  ctx.quadraticCurveTo(W - 36, 84, W - 24, 138);
  ctx.lineTo(W - 24, 250);
  ctx.closePath();
  ctx.clip();
  const glow = ctx.createRadialGradient(cx, 260, 10, cx, 200, 200);
  glow.addColorStop(0, `hsl(${12 + next() * 28} 75% 28%)`);
  glow.addColorStop(1, '#0d0a08');
  ctx.fillStyle = glow;
  ctx.fillRect(24, 76, W - 48, 174);
  // 余烬。
  for (let i = 0; i < 46; i++) {
    const x = 24 + next() * (W - 48);
    const y = 80 + next() * 170;
    ctx.fillStyle = `hsl(${20 + next() * 25} 100% ${55 + next() * 25}% / ${0.25 + next() * 0.7})`;
    ctx.beginPath();
    ctx.arc(x, y, 0.6 + next() * 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  // 由 seed 决定的环形刻痕。
  ctx.strokeStyle = 'rgb(232 220 195 / 0.3)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const inner = 64 + next() * 6;
    const outer = inner + 4 + next() * 14;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    ctx.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer);
    ctx.stroke();
  }
  ctx.restore();

  polygon(ctx, cx, cy, 58, 8, Math.PI / 8);
  ctx.fillStyle = '#4c453c';
  ctx.fill();
  ctx.save();
  polygon(ctx, cx, cy, 52, 8, Math.PI / 8);
  ctx.clip();
  if (d.avatar) ctx.drawImage(d.avatar, cx - 52, cy - 52, 104, 104);
  else {
    ctx.fillStyle = '#2c2823';
    ctx.fillRect(cx - 52, cy - 52, 104, 104);
    text(ctx, (graphemes(d.owner)[0] ?? '?').toUpperCase(), cx, cy + 18, 52, BONE, { align: 'center', font: SERIF });
  }
  ctx.restore();

  if (d.language) text(ctx, d.language, cx, 243, 12, BONE, { align: 'center', maxWidth: 200, font: SERIF });
}

function affixes(ctx: CanvasRenderingContext2D, d: CardData) {
  const rows = [
    [d.stars, 'Stars'],
    [d.forks, 'Forks'],
    [d.openIssues, 'Issues + PRs'],
  ] as const;
  rows.forEach(([value, label], i) => {
    const y = 357 + i * 21;
    diamond(ctx, 36, y - 5, 4, RARITY[d.rarity].color);
    text(ctx, formatNumber(value), 92, y, 16, BONE, { weight: 700, align: 'right', font: SERIF });
    text(ctx, label, 102, y, 13, '#c4a86a', { font: SERIF });
  });
}

function face(ctx: CanvasRenderingContext2D, d: CardData) {
  ctx.textBaseline = 'alphabetic';
  frame(ctx, d);
  const reason = failureText(d);
  if (reason) {
    text(ctx, '✕', W / 2, 180, 72, '#5a5248', { align: 'center', font: SERIF });
    text(ctx, reason.title, W / 2, 232, 18, BONE, { align: 'center', maxWidth: W - 48, font: SERIF });
    ctx.font = `400 13px ${SANS}`;
    wrapText(measure(ctx), reason.detail, W - 64, 3).forEach((line, i) => text(ctx, line, W / 2, 262 + i * 20, 13, DIM, { align: 'center' }));
    text(ctx, fullName(d), W / 2, H - 36, 12, DIM, { align: 'center', maxWidth: W - 48 });
    return;
  }

  text(ctx, d.name, W / 2, 38, 21, BONE, { weight: 700, align: 'center', maxWidth: W - 56, font: SERIF });
  text(ctx, d.owner, W / 2, 55, 11, DIM, { align: 'center', maxWidth: W - 80, font: SERIF });
  gems(ctx, d.rarity, RARITY[d.rarity].color);
  art(ctx, d);

  box(ctx, 24, 256, W - 48, 78, 2, '#241f19');
  ctx.strokeStyle = '#4c453c';
  ctx.lineWidth = 1;
  ctx.strokeRect(24.5, 256.5, W - 49, 77);
  ctx.font = `400 13px ${SERIF}`;
  wrapText(measure(ctx), d.description ?? 'No description yet.', W - 68, 4).forEach((line, i) =>
    text(ctx, line, 34, 274 + i * 17, 13, d.description ? '#d8cdb6' : DIM, { font: SERIF }),
  );

  affixes(ctx, d);
  text(ctx, `${d.license ?? 'No license info'} · Updated ${formatDate(d.pushedAt)}`, 26, 426, 10, DIM, { maxWidth: 200 });
  if (d.status === 'stale') text(ctx, 'Cached', W - 26, 426, 10, '#e0b46a', { align: 'right' });
}

function back(ctx: CanvasRenderingContext2D, d: CardData) {
  ctx.textBaseline = 'alphabetic';
  frame(ctx, d);
  const next = random(d.seed);
  const cx = W / 2;
  const cy = H / 2 - 12;
  ctx.lineWidth = 2;
  for (let ring = 0; ring < 4; ring++) {
    ctx.strokeStyle = ring % 2 ? '#4c453c' : '#6d655a';
    polygon(ctx, cx, cy, 44 + ring * 30, 8, Math.PI / 8);
    ctx.stroke();
    const marks = 3 + Math.floor(next() * 5);
    const turn = next() * Math.PI * 2;
    for (let i = 0; i < marks; i++) {
      const a = turn + (i / marks) * Math.PI * 2;
      diamond(ctx, cx + Math.cos(a) * (44 + ring * 30), cy + Math.sin(a) * (44 + ring * 30), 4, RARITY[d.rarity].color);
    }
  }
  text(ctx, (graphemes(d.name || d.owner)[0] ?? '?').toUpperCase(), cx, cy + 14, 40, BONE, { align: 'center', font: SERIF });
  text(ctx, fullName(d), cx, H - 36, 12, DIM, { align: 'center', maxWidth: W - 48 });
}

// 做旧金属：不要彩虹镭射，整体粗糙；G 通道让拱窗里的余烬和宝石微微发光。
function faceMask(ctx: CanvasRenderingContext2D, d: CardData) {
  ctx.fillStyle = mask(0, 0, 90);
  ctx.fillRect(0, 0, W, H);
  box(ctx, 9, 9, W - 18, H - 18, 5, mask(0, 0, 210));
  if (failureText(d)) return;
  // 自下而上渐弱，避免出现硬边。
  const heat = ctx.createLinearGradient(0, 250, 0, 150);
  heat.addColorStop(0, mask(0, 170, 210));
  heat.addColorStop(1, mask(0, 0, 210));
  box(ctx, 24, 150, W - 48, 100, 0, heat);
  gems(ctx, d.rarity, mask(0, 255, 40));
}

export const relic: Theme = {
  id: 'relic',
  size: { width: W, height: H },
  radius: 10,
  material: { holo: 0, roughness: 0.55, emissive: 0.7, pixelate: 0, scanline: 0 },
  drawFace: face,
  drawBack: back,
  drawMask: faceMask,
};
