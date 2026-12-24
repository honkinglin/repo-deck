import type { CardData, Rarity } from '../../data/types';
import { formatDate, formatNumber } from '../../text/format';
import { graphemes } from '../../text/graphemes';
import { wrapText } from '../../text/wrap';
import { box, fitSize, mask, measure, random, SANS, text } from '../shared';
import { failureText, fullName } from '../status-text';
import type { Theme } from '../types';

// 鎏金装饰艺术：炭灰底上的扇形金线，头像在拱龛里，一侧散成颜料碎片。
const DECO = `Optima, Candara, "Gill Sans", ${SANS}`;
const COAL = '#2c2d2b';
const SOOT = '#1f201f';
const IVORY = '#f3eee2';
const DIM = '#bdb39c';
const GOLD = '#d8b365';
const CRIMSON = '#9e2f3c';

interface Layout {
  w: number;
  h: number;
  /** 扇面区域的右下角；另外两边贴着边线 */
  field: { w: number; h: number };
  /** 拱龛：正中横坐标、底边高度、半宽 */
  niche: { x: number; floor: number; r: number };
  sign: { x: number; y: number; w: number; h: number };
  head: { x: number; name: number; w: number; max: number; min: number; owner: number; gems: number };
  desc: { x: number; y: number; w: number; h: number };
  stats: { x: number; y: number; widths: [number, number, number] };
  footer: { x: number; right: number; y: number };
  failure: { floor: number; title: number; detail: number; name: number };
}

const TALL: Layout = {
  w: 320,
  h: 448,
  field: { w: 320, h: 220 },
  niche: { x: 160, floor: 146, r: 45 },
  sign: { x: 85, y: 178, w: 150, h: 26 },
  head: { x: 30, name: 251, w: 260, max: 26, min: 15, owner: 269, gems: 264 },
  desc: { x: 30, y: 277, w: 260, h: 76 },
  stats: { x: 30, y: 361, widths: [80, 80, 100] },
  footer: { x: 30, right: 290, y: 425 },
  failure: { floor: 190, title: 256, detail: 281, name: 414 },
};

const WIDE: Layout = {
  w: 480,
  h: 270,
  field: { w: 202, h: 270 },
  niche: { x: 108, floor: 166, r: 46 },
  sign: { x: 33, y: 206, w: 150, h: 26 },
  head: { x: 220, name: 52, w: 236, max: 26, min: 15, owner: 71, gems: 66 },
  desc: { x: 220, y: 81, w: 236, h: 76 },
  stats: { x: 220, y: 167, widths: [70, 70, 96] },
  footer: { x: 220, right: 456, y: 240 },
  failure: { floor: 118, title: 168, detail: 191, name: 240 },
};

const RARITY: Record<Rarity, { gems: number; light: string; dark: string }> = {
  common: { gems: 1, light: '#c9c8c0', dark: '#7c7c76' },
  rare: { gems: 2, light: '#86cdb9', dark: '#3b7d6e' },
  epic: { gems: 3, light: '#d9a3dc', dark: '#83508c' },
  legendary: { gems: 4, light: '#f6dc98', dark: '#a8792c' },
};

type Ctx = CanvasRenderingContext2D;

function line(ctx: Ctx, color: string, width: number, ...points: number[]) {
  ctx.beginPath();
  for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i]!, points[i + 1]!);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

/** 四角各退两级的台阶形边线。 */
function stepped(ctx: Ctx, x: number, y: number, w: number, h: number, s: number) {
  const corner = [[0, 2], [1, 2], [1, 1], [2, 1], [2, 0]] as const;
  ctx.beginPath();
  for (const [fx, fy] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) {
    for (const [a, b] of fx === fy ? corner : [...corner].reverse()) ctx.lineTo(fx ? x + w - a * s : x + a * s, fy ? y + h - b * s : y + b * s);
  }
  ctx.closePath();
}

/** 只画在扇面区域里。WebKit 单用矩形裁剪时会漏出弧线，所以先按台阶边线裁一次。 */
function clipField(ctx: Ctx, L: Layout) {
  stepped(ctx, 10, 10, L.w - 20, L.h - 20, 6);
  ctx.clip();
  ctx.beginPath();
  ctx.rect(0, 0, L.field.w, L.field.h);
  ctx.clip();
}

/** 扇面：一条实、一条空的楔形，外加长短交替的金线和同心弧。color 由遮罩复用。 */
function fan(ctx: Ctx, L: Layout, d: CardData, color: string) {
  const { x, floor } = L.niche;
  const next = random(d.seed + 1);
  const n = 9 + Math.floor(next() * 4) * 2;
  const long = 2 + Math.floor(next() * 2);
  const step = Math.PI / n;
  for (let i = 0; i < n; i++) {
    const a = Math.PI + i * step;
    if (i % 2 === 0) {
      const g = ctx.createRadialGradient(x, floor, 50, x, floor, 190);
      g.addColorStop(0, color);
      g.addColorStop(1, 'rgb(0 0 0 / 0)');
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.moveTo(x, floor);
      ctx.arc(x, floor, 260, a, a + step);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    for (let k = 0; k < 3; k++) {
      const b = a + (k / 3) * step;
      const reach = k ? 84 + ((i % long) + k) * 11 : 260;
      line(ctx, color, k ? 0.8 : 1.4, x, floor, x + Math.cos(b) * reach, floor + Math.sin(b) * reach);
    }
  }
  for (const r of [66, 70, 122]) {
    ctx.beginPath();
    ctx.arc(x, floor, r, Math.PI, 0);
    ctx.lineWidth = r === 70 ? 0.8 : 1.6;
    ctx.stroke();
  }
}

/** 拱龛的外形：半圆顶、直边、平底。 */
function arch(ctx: Ctx, x: number, floor: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x - r, floor - r * 2, r * 2, r * 2, [r, r, 0, 0]);
}

/** 拱龛的金边和三级台座。 */
function niche(ctx: Ctx, x: number, floor: number, r: number, color: string) {
  for (const [grow, width] of [[7, 1.2], [1, 3]] as const) {
    arch(ctx, x, floor, r + grow);
    ctx.save();
    ctx.translate(0, grow);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
    ctx.restore();
  }
  for (let i = 0; i < 3; i++) box(ctx, x - r - 10 - i * 9, floor + 1 + i * 7, (r + 10 + i * 9) * 2, 5, 0, color);
}

/** 颜料碎片：从头像一侧剥落，越远越小、越稀。 */
function shards(ctx: Ctx, L: Layout, next: () => number) {
  const { x, floor, r } = L.niche;
  const side = next() < 0.5 ? -1 : 1;
  const colors = [CRIMSON, '#c9505a', IVORY, GOLD];
  for (let i = 0; i < 46; i++) {
    const t = next() ** 1.4;
    const px = x + side * (r * 0.82 + t * 62 + next() * 8);
    const py = floor - r * 1.05 - t * 58 + (next() - 0.5) * 66;
    const size = (1 - t) * 6.5 + 1.6;
    const turn = next() * 6;
    ctx.beginPath();
    for (let k = 0; k < 4; k++) {
      const a = turn + k * 1.57 + next() * 0.8;
      const s = size * (0.45 + next() * 0.75);
      ctx.lineTo(px + Math.cos(a) * s, py + Math.sin(a) * s * 0.7);
    }
    ctx.fillStyle = colors[Math.floor(next() * colors.length)]!;
    ctx.fill();
  }
}

/** 绯红名牌：两端内凹，里面一圈细金线。 */
function plate(ctx: Ctx, at: Layout['sign'], label: string) {
  const { x, y, w, h } = at;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w - 8, y + h / 2);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x + 8, y + h / 2);
  ctx.closePath();
  ctx.fillStyle = CRIMSON;
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + h / 2 + 5, 14, IVORY, { weight: 700, align: 'center', maxWidth: w - 32, font: DECO });
}

/** 拱龛里没有头像时，放仓库名首字母。 */
function initial(ctx: Ctx, d: CardData, x: number, y: number, size: number, color: string) {
  text(ctx, (graphemes(d.name || d.owner)[0] ?? '?').toUpperCase(), x, y, size, color, { weight: 700, align: 'center', font: DECO });
}

function gems(ctx: Ctx, right: number, y: number, rarity: Rarity) {
  const { gems: n, light, dark } = RARITY[rarity];
  for (let i = 0; i < n; i++) {
    const x = right - 5 - i * 14;
    for (const [side, color] of [[-1, light], [1, dark]] as const) {
      ctx.beginPath();
      ctx.moveTo(x, y - 8);
      ctx.lineTo(x + side * 5, y);
      ctx.lineTo(x, y + 8);
      ctx.fillStyle = color;
      ctx.fill();
    }
  }
}

function frame(ctx: Ctx, L: Layout, d: CardData) {
  const { light, dark } = RARITY[d.rarity];
  const g = ctx.createLinearGradient(0, 0, L.w, L.h);
  [light, dark, light, dark, light].forEach((c, i) => g.addColorStop(i / 4, c));
  box(ctx, 0, 0, L.w, L.h, 6, g);
  box(ctx, 6, 6, L.w - 12, L.h - 12, 2, SOOT);
  stepped(ctx, 10, 10, L.w - 20, L.h - 20, 6);
  ctx.fillStyle = COAL;
  ctx.fill();
}

function border(ctx: Ctx, L: Layout, color: string) {
  stepped(ctx, 10, 10, L.w - 20, L.h - 20, 6);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function face(ctx: Ctx, L: Layout, d: CardData) {
  const { w: W, field, head, desc, stats, footer, failure: at } = L;
  const next = random(d.seed);
  ctx.textBaseline = 'alphabetic';
  frame(ctx, L, d);

  const reason = failureText(d);
  if (reason) {
    // 空拱龛：没有扇面，只剩台座和问号。
    border(ctx, L, GOLD);
    const x = W / 2;
    arch(ctx, x, at.floor, 38);
    ctx.fillStyle = CRIMSON;
    ctx.fill();
    niche(ctx, x, at.floor, 38, GOLD);
    text(ctx, '?', x, at.floor - 20, 52, IVORY, { weight: 700, align: 'center', font: DECO });
    text(ctx, reason.title, x, at.title, 21, GOLD, { weight: 700, align: 'center', maxWidth: W - 60, font: DECO });
    ctx.font = `400 13px ${SANS}`;
    wrapText(measure(ctx), reason.detail, W - 64, 3).forEach((value, i) => text(ctx, value, x, at.detail + i * 19, 13, IVORY, { align: 'center' }));
    text(ctx, fullName(d), x, at.name, 12, DIM, { align: 'center', maxWidth: W - 60 });
    return;
  }

  ctx.save();
  clipField(ctx, L);
  box(ctx, 0, 0, W, L.h, 0, SOOT);
  fan(ctx, L, d, GOLD);
  const { x, floor, r } = L.niche;
  box(ctx, 0, floor, W, L.h, 0, SOOT);
  arch(ctx, x, floor, r + 7);
  ctx.fillStyle = SOOT;
  ctx.fill();
  ctx.save();
  arch(ctx, x, floor, r);
  ctx.clip();
  box(ctx, x - r, floor - r * 2, r * 2, r * 2, 0, CRIMSON);
  if (d.avatar) ctx.drawImage(d.avatar, x - r, floor - r * 2, r * 2, r * 2);
  else initial(ctx, d, x, floor - r * 0.5, r * 1.3, GOLD);
  ctx.restore();
  niche(ctx, x, floor, r, GOLD);
  shards(ctx, L, next);
  ctx.restore();
  border(ctx, L, GOLD);
  plate(ctx, L.sign, d.language ?? '—');

  // 扇面和文字之间的双金线
  const wide = W > L.h;
  for (const [gap, width] of [[0, 1.5], [4, 0.8]] as const) {
    const at = (wide ? field.w : field.h) + gap;
    if (wide) line(ctx, GOLD, width, at, 10, at, L.h - 10);
    else line(ctx, GOLD, width, 10, at, W - 10, at);
  }

  text(ctx, d.name, head.x, head.name, fitSize(ctx, d.name, head, DECO), IVORY, { weight: 700, maxWidth: head.w, font: DECO });
  text(ctx, d.owner, head.x, head.owner, 13, DIM, { maxWidth: head.w - 70, font: DECO });
  gems(ctx, head.x + head.w, head.gems, d.rarity);

  ctx.font = `400 13px ${SANS}`;
  const lines = wrapText(measure(ctx), d.description ?? 'No description yet.', desc.w, 4);
  const top = desc.y + (desc.h - lines.length * 18) / 2 + 13;
  lines.forEach((value, i) => text(ctx, value, desc.x, top + i * 18, 13, d.description ? IVORY : DIM));

  line(ctx, GOLD, 1, stats.x, stats.y, stats.x + head.w, stats.y);
  let sx = stats.x;
  ([[d.stars, 'Stars'], [d.forks, 'Forks'], [d.openIssues, 'Issues + PRs']] as const).forEach(([value, label], i) => {
    const w = stats.widths[i]!;
    if (i) line(ctx, GOLD, 1, sx, stats.y + 9, sx, stats.y + 47);
    text(ctx, formatNumber(value), sx + w / 2, stats.y + 28, 23, '#ecc87c', { weight: 700, align: 'center', font: DECO });
    text(ctx, label, sx + w / 2, stats.y + 45, 11, IVORY, { align: 'center' });
    sx += w;
  });

  text(ctx, `${d.license ?? 'No license info'} · Updated ${formatDate(d.pushedAt)}`, footer.x, footer.y, 10, DIM, { maxWidth: 180 });
  if (d.status === 'stale') text(ctx, 'Cached', footer.right, footer.y, 10, '#ff9d92', { weight: 700, align: 'right' });
}

/** 卡背：扇贝纹铺满，正中一枚台阶形徽章。扇贝大小和圈数由 seed 决定。 */
function back(ctx: Ctx, L: Layout, d: CardData) {
  const { w: W, h: H } = L;
  const next = random(d.seed);
  const r = 26 + Math.floor(next() * 3) * 4;
  const rings = 3 + Math.floor(next() * 2);
  ctx.textBaseline = 'alphabetic';
  frame(ctx, L, d);
  ctx.save();
  stepped(ctx, 10, 10, W - 20, H - 20, 6);
  ctx.clip();
  // 从上往下画，下一排盖住上一排的下半圆。
  for (let row = 0; row * r * 0.5 < H + r; row++) {
    for (let col = -8; col <= 8; col++) {
      const x = W / 2 + (col + (row % 2) / 2) * r * 2;
      for (let k = 0; k < rings; k++) {
        ctx.beginPath();
        ctx.arc(x, row * r * 0.5, r * (1 - k / rings), 0, Math.PI * 2);
        ctx.fillStyle = k % 2 ? COAL : SOOT;
        ctx.fill();
        ctx.strokeStyle = GOLD;
        ctx.lineWidth = k ? 0.7 : 1.5;
        ctx.stroke();
      }
    }
  }
  ctx.restore();
  border(ctx, L, GOLD);
  const [cx, cy] = [W / 2, H / 2 - 10];
  for (const [size, fill] of [[66, SOOT], [58, CRIMSON]] as const) {
    stepped(ctx, cx - size, cy - size, size * 2, size * 2, size * 0.18);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  initial(ctx, d, cx, cy + 25, 72, GOLD);
  const label = fullName(d);
  ctx.font = `700 14px ${DECO}`;
  const w = Math.min(ctx.measureText(label).width + 40, W - 50);
  plate(ctx, { x: cx - w / 2, y: H - 52, w, h: 26 }, label);
}

// 只有金线、边框和台座反光、闪金，底面和文字保持哑光。
function faceMask(ctx: Ctx, L: Layout, d: CardData) {
  const { w: W, h: H } = L;
  const matte = mask(0, 0, 235);
  const gold = mask(120, 0, 20);
  box(ctx, 0, 0, W, H, 0, mask(60, 0, 30));
  box(ctx, 6, 6, W - 12, H - 12, 2, matte);
  if (!failureText(d)) {
    const { x, floor, r } = L.niche;
    ctx.save();
    clipField(ctx, L);
    fan(ctx, L, d, gold);
    box(ctx, 0, floor, W, H, 0, matte);
    niche(ctx, x, floor, r, gold);
    arch(ctx, x, floor, r);
    ctx.fillStyle = matte;
    ctx.fill();
    ctx.restore();
    box(ctx, L.sign.x, L.sign.y, L.sign.w, L.sign.h, 0, matte);
  }
  border(ctx, L, gold);
}

const build = (L: Layout): Theme => ({
  id: 'gilded',
  size: { width: L.w, height: L.h },
  radius: 6,
  material: { holo: 0, roughness: 0.75, emissive: 0, pixelate: 0, scanline: 0, glitter: 1 },
  drawFace: (ctx, d) => face(ctx, L, d),
  drawBack: (ctx, d) => back(ctx, L, d),
  drawMask: (ctx, d) => faceMask(ctx, L, d),
});

export const gilded: Theme = { ...build(TALL), wide: build(WIDE) };
