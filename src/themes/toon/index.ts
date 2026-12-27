import type { CardData, Rarity } from '../../data/types';
import { formatDate, formatNumber } from '../../text/format';
import { graphemes } from '../../text/graphemes';
import { wrapText } from '../../text/wrap';
import { box, fitSize, mask, measure, polygon, random, SANS, text } from '../shared';
import { failureText, fullName } from '../status-text';
import type { Theme } from '../types';

// 老动画片头：放射光、粗黑描边、胶片划痕。头像长出软管手脚，站在写着语言的木牌上。
const ROUND = `ui-rounded, "Arial Rounded MT Bold", "Hiragino Maru Gothic ProN", ${SANS}`;
const INK = '#211e1c';
const CREAM = '#fbefc9';
const MUSTARD = '#f0b429';
const DIM = '#5d5342';

interface Layout {
  w: number;
  h: number;
  /** 角色：圆心、半径，脚底高度 */
  hero: { x: number; y: number; r: number; floor: number };
  sign: { x: number; y: number; w: number; h: number };
  panel: { x: number; y: number; w: number; h: number };
  head: { x: number; name: number; w: number; max: number; min: number; owner: number; gems: number };
  desc: { x: number; y: number; w: number; h: number };
  stats: { x: number; y: number; h: number; widths: [number, number, number] };
  footer: { x: number; right: number; y: number };
  failure: { mark: number; title: number; detail: number; name: number };
}

const TALL: Layout = {
  w: 320,
  h: 448,
  hero: { x: 160, y: 78, r: 43, floor: 188 },
  sign: { x: 82, y: 189, w: 156, h: 26 },
  panel: { x: 22, y: 224, w: 272, h: 204 },
  head: { x: 34, name: 252, w: 248, max: 23, min: 15, owner: 269, gems: 265 },
  desc: { x: 34, y: 276, w: 248, h: 74 },
  stats: { x: 34, y: 355, h: 42, widths: [72, 72, 88] },
  footer: { x: 34, right: 282, y: 416 },
  failure: { mark: 150, title: 246, detail: 271, name: 414 },
};

const WIDE: Layout = {
  w: 480,
  h: 270,
  hero: { x: 106, y: 98, r: 45, floor: 216 },
  sign: { x: 28, y: 217, w: 156, h: 28 },
  panel: { x: 206, y: 20, w: 250, h: 228 },
  head: { x: 218, name: 50, w: 226, max: 24, min: 15, owner: 68, gems: 64 },
  desc: { x: 218, y: 78, w: 226, h: 78 },
  stats: { x: 218, y: 163, h: 46, widths: [62, 62, 86] },
  footer: { x: 218, right: 444, y: 234 },
  failure: { mark: 78, title: 162, detail: 186, name: 234 },
};

const RARITY: Record<Rarity, { gems: number; color: string }> = {
  common: { gems: 1, color: '#8c8371' },
  rare: { gems: 2, color: '#2b7f96' },
  epic: { gems: 3, color: '#87488f' },
  legendary: { gems: 4, color: '#c5402c' },
};

type Ctx = CanvasRenderingContext2D;

/** 填色再描粗黑边。 */
function inked(ctx: Ctx, fill: string, width = 3) {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = width;
  ctx.stroke();
}

function circle(ctx: Ctx, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
}

/** 从一点向外的放射光。 */
function rays(ctx: Ctx, x: number, y: number, reach: number, turn: number) {
  const n = 18;
  ctx.fillStyle = '#f8cf63';
  for (let i = 0; i < n; i++) {
    const a = turn + (i / n) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * reach, y + Math.sin(a) * reach);
    ctx.lineTo(x + Math.cos(a + Math.PI / n) * reach, y + Math.sin(a + Math.PI / n) * reach);
    ctx.fill();
  }
}

/** 旧胶片：竖向划痕和灰点，只落在画面上，不压文字。 */
function film(ctx: Ctx, w: number, h: number, next: () => number) {
  for (let i = 0; i < 5; i++) {
    const x = 12 + next() * (w - 24);
    ctx.strokeStyle = i % 2 ? 'rgb(255 255 255 / 0.4)' : 'rgb(33 30 28 / 0.22)';
    ctx.lineWidth = 0.6 + next() * 0.6;
    ctx.beginPath();
    ctx.moveTo(x, 8 + next() * h * 0.4);
    ctx.lineTo(x + next() * 3 - 1.5, h * (0.6 + next() * 0.4));
    ctx.stroke();
  }
  for (let i = 0; i < 26; i++) {
    circle(ctx, 10 + next() * (w - 20), 10 + next() * (h - 20), 0.4 + next() * 1.1);
    ctx.fillStyle = `rgb(33 30 28 / ${0.15 + next() * 0.35})`;
    ctx.fill();
  }
}

/** 软管手脚：一根没有关节的粗线。 */
function hose(ctx: Ctx, x0: number, y0: number, cx: number, cy: number, x1: number, y1: number) {
  ctx.strokeStyle = INK;
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.quadraticCurveTo(cx, cy, x1, y1);
  ctx.stroke();
  ctx.lineCap = 'butt';
}

/** 连指手套：一团手掌、一根拇指和奶油色袖口。angle 是手的朝向。 */
function mitten(ctx: Ctx, x: number, y: number, angle: number, side: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle + Math.PI / 2);
  ctx.scale(side, 1);
  const shape = () => {
    ctx.beginPath();
    ctx.ellipse(1, -3, 9, 11.5, 0, 0, Math.PI * 2);
    ctx.moveTo(-6, 2);
    ctx.ellipse(-9, -1, 3.8, 7, -0.7, 0, Math.PI * 2);
  };
  // 先画粗黑底再填色，手掌和拇指自然连成一块。
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5.5;
  shape();
  ctx.stroke();
  ctx.fillStyle = color;
  shape();
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(-8, 6, 17, 6.5, 3);
  inked(ctx, CREAM, 2.5);
  ctx.restore();
}

function shoe(ctx: Ctx, x: number, floor: number, side: number, color: string) {
  ctx.beginPath();
  ctx.moveTo(x - side * 9, floor);
  ctx.bezierCurveTo(x - side * 13, floor - 17, x + side * 4, floor - 18, x + side * 9, floor - 11);
  ctx.bezierCurveTo(x + side * 21, floor - 11, x + side * 23, floor, x + side * 18, floor);
  ctx.closePath();
  inked(ctx, color);
}

/** 没有头像时的笑脸。 */
function smile(ctx: Ctx, x: number, y: number, r: number, look: number) {
  ctx.fillStyle = CREAM;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  const dx = Math.cos(look) * r * 0.06;
  const dy = Math.sin(look) * r * 0.06;
  for (const side of [-1, 1]) {
    const ex = x + side * r * 0.32 + dx;
    const ey = y - r * 0.16 + dy;
    circle(ctx, ex, ey, r * 0.16);
    ctx.fillStyle = INK;
    ctx.fill();
    circle(ctx, ex + r * 0.05, ey - r * 0.06, r * 0.05);
    ctx.fillStyle = CREAM;
    ctx.fill();
    circle(ctx, x + side * r * 0.58, y + r * 0.18, r * 0.11);
    ctx.fillStyle = 'rgb(197 64 44 / 0.45)';
    ctx.fill();
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(x, y + r * 0.08, r * 0.36, 0.3, Math.PI - 0.3);
  ctx.stroke();
  ctx.lineCap = 'butt';
}

function hero(ctx: Ctx, L: Layout, d: CardData, next: () => number) {
  const { x, y, r, floor } = L.hero;
  const { color } = RARITY[d.rarity];
  // 影子
  ctx.beginPath();
  ctx.ellipse(x, floor, 46, 5, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgb(33 30 28 / 0.3)';
  ctx.fill();

  for (const side of [-1, 1]) {
    const foot = x + side * (17 + next() * 13);
    hose(ctx, x + side * 14, y + r - 6, x + side * (6 + next() * 40), (y + r + floor) / 2, foot, floor - 12);
    shoe(ctx, foot, floor, side, color);
  }
  // 手：一只一定举着，另一只随机举起或垂下。
  const waving = next() < 0.5 ? -1 : 1;
  for (const side of [-1, 1]) {
    const up = side === waving || next() < 0.35;
    const reach = up ? 24 + next() * 7 : 21 + next() * 6;
    const hx = x + side * (r + reach);
    const hy = up ? y - 20 - next() * 22 : y + 42 + next() * 12;
    hose(ctx, x + side * (r - 5), y + 12, x + side * (r + 24), up ? y + 34 : y - 4, hx, hy);
    mitten(ctx, hx, hy, up ? -Math.PI / 2 + side * (0.15 + next() * 0.4) : Math.PI / 2 - side * (0.1 + next() * 0.4), up ? side : -side, color);
  }

  ctx.save();
  circle(ctx, x, y, r);
  ctx.clip();
  if (d.avatar) ctx.drawImage(d.avatar, x - r, y - r, r * 2, r * 2);
  else smile(ctx, x, y, r, next() * 6);
  ctx.restore();
  circle(ctx, x, y, r);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.stroke();
}

function gems(ctx: Ctx, right: number, y: number, rarity: Rarity) {
  for (let i = 0; i < RARITY[rarity].gems; i++) {
    polygon(ctx, right - 7 - i * 15, y, 6.5, 4);
    inked(ctx, RARITY[rarity].color, 2);
  }
}

function frame(ctx: Ctx, L: Layout, d: CardData) {
  const { w: W, h: H } = L;
  box(ctx, 0, 0, W, H, 16, INK);
  box(ctx, 3, 3, W - 6, H - 6, 13, RARITY[d.rarity].color);
  box(ctx, 9, 9, W - 18, H - 18, 8, INK);
}

function face(ctx: Ctx, L: Layout, d: CardData) {
  const { w: W, h: H, panel, head, desc, stats, footer, failure: at } = L;
  const next = random(d.seed);
  ctx.textBaseline = 'alphabetic';
  frame(ctx, L, d);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(12, 12, W - 24, H - 24, 6);
  ctx.clip();

  const reason = failureText(d);
  if (reason) {
    // 圆形收光：整个画面黑下去，只剩一个圆。
    ctx.save();
    circle(ctx, W / 2, at.mark, 46);
    ctx.clip();
    box(ctx, 0, 0, W, H, 0, MUSTARD);
    rays(ctx, W / 2, at.mark, 60, next());
    ctx.restore();
    text(ctx, '?', W / 2, at.mark + 20, 58, INK, { weight: 900, align: 'center', font: ROUND });
    text(ctx, reason.title, W / 2, at.title, 20, CREAM, { weight: 900, align: 'center', maxWidth: W - 60, font: ROUND });
    ctx.font = `400 13px ${SANS}`;
    wrapText(measure(ctx), reason.detail, W - 64, 3).forEach((line, i) => text(ctx, line, W / 2, at.detail + i * 19, 13, CREAM, { align: 'center' }));
    text(ctx, fullName(d), W / 2, at.name, 12, MUSTARD, { align: 'center', maxWidth: W - 60 });
    ctx.restore();
    return;
  }

  box(ctx, 0, 0, W, H, 0, MUSTARD);
  rays(ctx, L.hero.x, L.hero.y, W, next());
  const shade = ctx.createRadialGradient(L.hero.x, L.hero.y, 70, L.hero.x, L.hero.y, 210);
  shade.addColorStop(0, 'rgb(150 70 10 / 0)');
  shade.addColorStop(1, 'rgb(150 70 10 / 0.38)');
  box(ctx, 0, 0, W, H, 0, shade);
  film(ctx, W, H, next);

  // 木牌
  const { sign } = L;
  ctx.beginPath();
  ctx.roundRect(sign.x, sign.y, sign.w, sign.h, 5);
  inked(ctx, CREAM);
  hero(ctx, L, d, next);
  text(ctx, d.language ?? '—', sign.x + sign.w / 2, sign.y + sign.h / 2 + 5, 14, INK, { weight: 800, align: 'center', maxWidth: sign.w - 20, font: ROUND });

  box(ctx, panel.x + 4, panel.y + 4, panel.w, panel.h, 12, INK);
  ctx.beginPath();
  ctx.roundRect(panel.x, panel.y, panel.w, panel.h, 12);
  inked(ctx, CREAM);
  ctx.restore();

  const size = fitSize(ctx, d.name, head, ROUND, 900);
  const title = { weight: 900, maxWidth: head.w, font: ROUND };
  text(ctx, d.name, head.x + 1.5, head.name + 1.5, size, MUSTARD, title);
  text(ctx, d.name, head.x, head.name, size, INK, title);
  text(ctx, d.owner, head.x, head.owner, 12, DIM, { maxWidth: head.w - 74 });
  gems(ctx, head.x + head.w, head.gems, d.rarity);

  ctx.font = `400 13px ${SANS}`;
  const lines = wrapText(measure(ctx), d.description ?? 'No description yet.', desc.w, 4);
  const top = desc.y + (desc.h - lines.length * 18) / 2 + 13;
  lines.forEach((line, i) => text(ctx, line, desc.x, top + i * 18, 13, d.description ? INK : DIM));

  let x = stats.x;
  ([[d.stars, 'Stars'], [d.forks, 'Forks'], [d.openIssues, 'Issues + PRs']] as const).forEach(([value, label], i) => {
    const w = stats.widths[i]!;
    ctx.beginPath();
    ctx.roundRect(x, stats.y, w, stats.h, 9);
    inked(ctx, MUSTARD, 2.5);
    text(ctx, formatNumber(value), x + w / 2, stats.y + stats.h / 2 + 1, 19, INK, { weight: 900, align: 'center', font: ROUND });
    text(ctx, label, x + w / 2, stats.y + stats.h - 7.5, 10.5, INK, { weight: 600, align: 'center' });
    x += w + 8;
  });

  text(ctx, `${d.license ?? 'No license info'} · Updated ${formatDate(d.pushedAt)}`, footer.x, footer.y, 10, DIM, { maxWidth: 180 });
  if (d.status === 'stale') text(ctx, 'Cached', footer.right, footer.y, 10, '#a83424', { weight: 700, align: 'right' });
}

/** 卡背：片头圆标，放射光中间一圈灯泡，灯泡数由 seed 决定。 */
function back(ctx: Ctx, L: Layout, d: CardData) {
  const { w: W, h: H } = L;
  const next = random(d.seed);
  const [cx, cy] = [W / 2, H / 2 - 16];
  const r = Math.min(W, H) * 0.31;
  ctx.textBaseline = 'alphabetic';
  frame(ctx, L, d);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(12, 12, W - 24, H - 24, 6);
  ctx.clip();
  box(ctx, 0, 0, W, H, 0, MUSTARD);
  rays(ctx, cx, cy, W, next());
  film(ctx, W, H, next);
  ctx.restore();

  circle(ctx, cx, cy, r);
  inked(ctx, RARITY[d.rarity].color, 4);
  const bulbs = 12 + Math.floor(next() * 7);
  for (let i = 0; i < bulbs; i++) {
    const a = (i / bulbs) * Math.PI * 2;
    circle(ctx, cx + Math.cos(a) * r * 0.86, cy + Math.sin(a) * r * 0.86, r * 0.055);
    inked(ctx, CREAM, 1.5);
  }
  circle(ctx, cx, cy, r * 0.7);
  inked(ctx, CREAM, 4);
  const letter = (graphemes(d.name || d.owner)[0] ?? '?').toUpperCase();
  const style = { weight: 900, align: 'center', font: ROUND } as const;
  text(ctx, letter, cx + 3, cy + r * 0.32 + 3, r * 0.9, MUSTARD, style);
  text(ctx, letter, cx, cy + r * 0.32, r * 0.9, INK, style);

  const label = fullName(d);
  ctx.font = `800 13px ${ROUND}`;
  const w = Math.min(ctx.measureText(label).width, W - 80) + 24;
  ctx.beginPath();
  ctx.roundRect(cx - w / 2, H - 48, w, 25, 6);
  inked(ctx, CREAM);
  text(ctx, label, cx, H - 31, 13, INK, { weight: 800, align: 'center', maxWidth: W - 80, font: ROUND });
}

// 印刷品：画面哑光，漆面边框反光强，宝石和数值牌略亮。
function faceMask(ctx: Ctx, L: Layout, d: CardData) {
  const { w: W, h: H, stats } = L;
  box(ctx, 0, 0, W, H, 0, mask(0, 0, 120));
  box(ctx, 9, 9, W - 18, H - 18, 8, mask(0, 0, 255));
  if (!failureText(d)) box(ctx, stats.x, stats.y, L.head.w, stats.h, 9, mask(0, 0, 150));
}

const build = (L: Layout): Theme => ({
  id: 'toon',
  size: { width: L.w, height: L.h },
  radius: 16,
  material: { holo: 0, roughness: 0.75, emissive: 0, pixelate: 0, scanline: 0 },
  drawFace: (ctx, d) => face(ctx, L, d),
  drawBack: (ctx, d) => back(ctx, L, d),
  drawMask: (ctx, d) => faceMask(ctx, L, d),
});

export const toon: Theme = { ...build(TALL), wide: build(WIDE) };
