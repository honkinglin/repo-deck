import type { CardData, Rarity } from '../../data/types';
import { formatDate, formatNumber } from '../../text/format';
import { graphemes } from '../../text/graphemes';
import { wrapText } from '../../text/wrap';
import { box, fitSize, mask, measure, polygon, random, SANS, text } from '../shared';
import { failureText, fullName } from '../status-text';
import type { Theme } from '../types';

// 暗色金属装备风格：铁质边框、铆钉、余烬，数据写成词条。
const SERIF = 'Georgia, "Times New Roman", "Songti SC", "Noto Serif CJK SC", serif';
const BONE = '#e8dcc3';
const DIM = '#9c907c';

/** 竖版和横版只是摆放位置不同，画法共用。 */
interface Layout {
  w: number;
  h: number;
  /** 尖拱窗：shoulder 是拱肩离窗顶的距离，bend 是拱肩弯进来多少 */
  art: { x: number; y: number; w: number; h: number; shoulder: number; bend: number; cy: number; avatar: number; label: number };
  /** 名字、作者、宝石都以 cx 居中 */
  head: { cx: number; name: number; w: number; max: number; min: number; owner: number; ownerWidth: number; gems: number };
  desc: { x: number; y: number; w: number; h: number; middle: boolean };
  affix: { x: number; y: number; step: number };
  footer: { x: number; y: number };
  failure: { mark: number; size: number; title: number; detail: number; name: number };
  rings: { first: number; step: number };
}

const TALL: Layout = {
  w: 320,
  h: 448,
  art: { x: 24, y: 76, w: 272, h: 174, shoulder: 62, bend: 12, cy: 164, avatar: 52, label: 200 },
  head: { cx: 160, name: 38, w: 264, max: 21, min: 21, owner: 55, ownerWidth: 240, gems: 66 },
  desc: { x: 24, y: 256, w: 272, h: 78, middle: false },
  affix: { x: 24, y: 357, step: 21 },
  footer: { x: 26, y: 426 },
  failure: { mark: 180, size: 72, title: 232, detail: 262, name: 412 },
  rings: { first: 44, step: 30 },
};

const WIDE: Layout = {
  w: 480,
  h: 270,
  art: { x: 24, y: 24, w: 150, h: 222, shoulder: 58, bend: 6, cy: 138, avatar: 46, label: 130 },
  head: { cx: 323, name: 43, w: 262, max: 22, min: 15, owner: 59, ownerWidth: 240, gems: 71 },
  desc: { x: 190, y: 83, w: 266, h: 78, middle: true },
  affix: { x: 190, y: 182, step: 20 },
  footer: { x: 192, y: 243 },
  failure: { mark: 104, size: 60, title: 142, detail: 168, name: 238 },
  rings: { first: 34, step: 18 },
};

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

function frame(ctx: CanvasRenderingContext2D, L: Layout, d: CardData) {
  const { w: W, h: H } = L;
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

function gems(ctx: CanvasRenderingContext2D, L: Layout, rarity: Rarity, fill: string) {
  const n = RARITY[rarity].gems;
  for (let i = 0; i < n; i++) diamond(ctx, L.head.cx + (i - (n - 1) / 2) * 16, L.head.gems, 5.5, fill);
}

function art(ctx: CanvasRenderingContext2D, L: Layout, d: CardData) {
  const { x: left, y: top, w, h, shoulder, bend, cy, avatar: r } = L.art;
  const right = left + w;
  const bottom = top + h;
  const next = random(d.seed);
  const cx = left + w / 2;

  ctx.save();
  // 尖拱窗。
  ctx.beginPath();
  ctx.moveTo(left, bottom);
  ctx.lineTo(left, top + shoulder);
  ctx.quadraticCurveTo(left + bend, top + 8, cx, top);
  ctx.quadraticCurveTo(right - bend, top + 8, right, top + shoulder);
  ctx.lineTo(right, bottom);
  ctx.closePath();
  ctx.clip();
  const glow = ctx.createRadialGradient(cx, bottom + 10, 10, cx, bottom - 50, 200);
  glow.addColorStop(0, `hsl(${12 + next() * 28} 75% 28%)`);
  glow.addColorStop(1, '#0d0a08');
  ctx.fillStyle = glow;
  ctx.fillRect(left, top, w, h);
  // 余烬。
  for (let i = 0; i < 46; i++) {
    const x = left + next() * w;
    const y = top + 4 + next() * (h - 4);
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
    const inner = r + 12 + next() * 6;
    const outer = inner + 4 + next() * 14;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    ctx.lineTo(cx + Math.cos(a) * outer, cy + Math.sin(a) * outer);
    ctx.stroke();
  }
  ctx.restore();

  polygon(ctx, cx, cy, r + 6, 8, Math.PI / 8);
  ctx.fillStyle = '#4c453c';
  ctx.fill();
  ctx.save();
  polygon(ctx, cx, cy, r, 8, Math.PI / 8);
  ctx.clip();
  if (d.avatar) ctx.drawImage(d.avatar, cx - r, cy - r, r * 2, r * 2);
  else {
    ctx.fillStyle = '#2c2823';
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    text(ctx, (graphemes(d.owner)[0] ?? '?').toUpperCase(), cx, cy + 18, r, BONE, { align: 'center', font: SERIF });
  }
  ctx.restore();

  if (d.language) text(ctx, d.language, cx, bottom - 7, 12, BONE, { align: 'center', maxWidth: L.art.label, font: SERIF });
}

function affixes(ctx: CanvasRenderingContext2D, L: Layout, d: CardData) {
  const rows = [
    [d.stars, 'Stars'],
    [d.forks, 'Forks'],
    [d.openIssues, 'Issues + PRs'],
  ] as const;
  rows.forEach(([value, label], i) => {
    const x = L.affix.x;
    const y = L.affix.y + i * L.affix.step;
    diamond(ctx, x + 12, y - 5, 4, RARITY[d.rarity].color);
    text(ctx, formatNumber(value), x + 68, y, 16, BONE, { weight: 700, align: 'right', font: SERIF });
    text(ctx, label, x + 78, y, 13, '#c4a86a', { font: SERIF });
  });
}

function face(ctx: CanvasRenderingContext2D, L: Layout, d: CardData) {
  const { w: W, head, desc, footer, failure: at } = L;
  ctx.textBaseline = 'alphabetic';
  frame(ctx, L, d);
  const reason = failureText(d);
  if (reason) {
    text(ctx, '✕', W / 2, at.mark, at.size, '#5a5248', { align: 'center', font: SERIF });
    text(ctx, reason.title, W / 2, at.title, 18, BONE, { align: 'center', maxWidth: W - 48, font: SERIF });
    ctx.font = `400 13px ${SANS}`;
    wrapText(measure(ctx), reason.detail, W - 64, 3).forEach((line, i) => text(ctx, line, W / 2, at.detail + i * 20, 13, DIM, { align: 'center' }));
    text(ctx, fullName(d), W / 2, at.name, 12, DIM, { align: 'center', maxWidth: W - 48 });
    return;
  }

  text(ctx, d.name, head.cx, head.name, fitSize(ctx, d.name, head, SERIF), BONE, { weight: 700, align: 'center', maxWidth: head.w, font: SERIF });
  text(ctx, d.owner, head.cx, head.owner, 11, DIM, { align: 'center', maxWidth: head.ownerWidth, font: SERIF });
  gems(ctx, L, d.rarity, RARITY[d.rarity].color);
  art(ctx, L, d);

  box(ctx, desc.x, desc.y, desc.w, desc.h, 2, '#241f19');
  ctx.strokeStyle = '#4c453c';
  ctx.lineWidth = 1;
  ctx.strokeRect(desc.x + 0.5, desc.y + 0.5, desc.w - 1, desc.h - 1);
  ctx.font = `400 13px ${SERIF}`;
  const lines = wrapText(measure(ctx), d.description ?? 'No description yet.', desc.w - 20, 4);
  const top = desc.y + (desc.middle ? (desc.h - lines.length * 17) / 2 + 13 : 18);
  lines.forEach((line, i) =>
    text(ctx, line, desc.x + 10, top + i * 17, 13, d.description ? '#d8cdb6' : DIM, { font: SERIF }),
  );

  affixes(ctx, L, d);
  text(ctx, `${d.license ?? 'No license info'} · Updated ${formatDate(d.pushedAt)}`, footer.x, footer.y, 10, DIM, { maxWidth: 200 });
  if (d.status === 'stale') text(ctx, 'Cached', W - 26, footer.y, 10, '#e0b46a', { align: 'right' });
}

function back(ctx: CanvasRenderingContext2D, L: Layout, d: CardData) {
  const { w: W, h: H, rings } = L;
  ctx.textBaseline = 'alphabetic';
  frame(ctx, L, d);
  const next = random(d.seed);
  const cx = W / 2;
  const cy = H / 2 - 12;
  ctx.lineWidth = 2;
  for (let ring = 0; ring < 4; ring++) {
    const radius = rings.first + ring * rings.step;
    ctx.strokeStyle = ring % 2 ? '#4c453c' : '#6d655a';
    polygon(ctx, cx, cy, radius, 8, Math.PI / 8);
    ctx.stroke();
    const marks = 3 + Math.floor(next() * 5);
    const turn = next() * Math.PI * 2;
    for (let i = 0; i < marks; i++) {
      const a = turn + (i / marks) * Math.PI * 2;
      diamond(ctx, cx + Math.cos(a) * radius, cy + Math.sin(a) * radius, 4, RARITY[d.rarity].color);
    }
  }
  text(ctx, (graphemes(d.name || d.owner)[0] ?? '?').toUpperCase(), cx, cy + 14, 40, BONE, { align: 'center', font: SERIF });
  text(ctx, fullName(d), cx, L.failure.name, 12, DIM, { align: 'center', maxWidth: W - 48 });
}

// 做旧金属：不要彩虹镭射，整体粗糙；G 通道让拱窗里的余烬和宝石微微发光。
function faceMask(ctx: CanvasRenderingContext2D, L: Layout, d: CardData) {
  const { w: W, h: H, art: a } = L;
  const bottom = a.y + a.h;
  ctx.fillStyle = mask(0, 0, 90);
  ctx.fillRect(0, 0, W, H);
  box(ctx, 9, 9, W - 18, H - 18, 5, mask(0, 0, 210));
  if (failureText(d)) return;
  // 自下而上渐弱，避免出现硬边。
  const heat = ctx.createLinearGradient(0, bottom, 0, bottom - 100);
  heat.addColorStop(0, mask(0, 170, 210));
  heat.addColorStop(1, mask(0, 0, 210));
  box(ctx, a.x, bottom - 100, a.w, 100, 0, heat);
  gems(ctx, L, d.rarity, mask(0, 255, 40));
}

const build = (L: Layout): Theme => ({
  id: 'relic',
  size: { width: L.w, height: L.h },
  radius: 10,
  material: { holo: 0, roughness: 0.55, emissive: 0.7, pixelate: 0, scanline: 0 },
  drawFace: (ctx, d) => face(ctx, L, d),
  drawBack: (ctx, d) => back(ctx, L, d),
  drawMask: (ctx, d) => faceMask(ctx, L, d),
});

export const relic: Theme = { ...build(TALL), wide: build(WIDE) };
