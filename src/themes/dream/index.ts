import type { CardData, Rarity } from '../../data/types';
import { formatDate, formatNumber } from '../../text/format';
import { graphemes } from '../../text/graphemes';
import { wrapText } from '../../text/wrap';
import { box, fitSize, mask, measure, polygon, random, SANS, text } from '../shared';
import { failureText, fullName } from '../status-text';
import type { Theme } from '../types';

// 梦幻几何：晚霞里的等距台阶和塔楼，头像是挂在塔楼之间的月亮，数值写在亮灯的拱窗里。
const GEO = `"Avenir Next", Futura, "Century Gothic", ${SANS}`;
const NIGHT = '#2c2750';
const DIM = '#5b4478';
const LAMP = '#ffd98a';
const BLUSH = '#fde6e0';

interface Layout {
  w: number;
  h: number;
  moon: { x: number; y: number; r: number };
  /** 台阶：正中横坐标、最前一角的高度、半格宽 */
  town: { x: number; front: number; cell: number };
  sign: { x: number; y: number; w: number; h: number };
  head: { x: number; name: number; w: number; max: number; min: number; owner: number; gems: number };
  desc: { x: number; y: number; w: number; h: number };
  stats: { x: number; y: number; h: number; widths: [number, number, number] };
  footer: { x: number; right: number; y: number };
  /** 晚霞渐变的终点 */
  sky: { x: number; y: number };
  /** 台阶脚下的雾，竖版用它接到文字区 */
  mist?: { y: number; h: number };
  failure: { door: number; title: number; detail: number; name: number };
  back: Pick<Layout, 'moon' | 'town'>;
}

const TALL: Layout = {
  w: 320,
  h: 448,
  moon: { x: 160, y: 62, r: 39 },
  town: { x: 160, front: 240, cell: 16 },
  sign: { x: 90, y: 202, w: 140, h: 24 },
  head: { x: 28, name: 255, w: 264, max: 25, min: 15, owner: 272, gems: 268 },
  desc: { x: 28, y: 277, w: 264, h: 74 },
  stats: { x: 28, y: 355, h: 38, widths: [82, 82, 84] },
  footer: { x: 28, right: 292, y: 430 },
  sky: { x: 60, y: 290 },
  mist: { y: 172, h: 58 },
  failure: { door: 110, title: 256, detail: 280, name: 420 },
  back: { moon: { x: 160, y: 142, r: 62 }, town: { x: 160, front: 438, cell: 22 } },
};

const WIDE: Layout = {
  w: 480,
  h: 270,
  moon: { x: 108, y: 76, r: 43 },
  town: { x: 108, front: 268, cell: 15 },
  sign: { x: 38, y: 227, w: 140, h: 24 },
  head: { x: 222, name: 50, w: 232, max: 25, min: 15, owner: 69, gems: 65 },
  desc: { x: 222, y: 80, w: 232, h: 76 },
  stats: { x: 222, y: 164, h: 40, widths: [70, 70, 76] },
  footer: { x: 222, right: 454, y: 246 },
  sky: { x: 480, y: 135 },
  failure: { door: 34, title: 170, detail: 193, name: 246 },
  back: { moon: { x: 240, y: 84, r: 46 }, town: { x: 240, front: 268, cell: 15 } },
};

const RARITY: Record<Rarity, { gems: number; light: string; dark: string }> = {
  common: { gems: 1, light: '#b3a6c4', dark: '#81749a' },
  rare: { gems: 2, light: '#6cb6d9', dark: '#3a78a8' },
  epic: { gems: 3, light: '#b283e0', dark: '#7446a8' },
  legendary: { gems: 4, light: '#ffc861', dark: '#d07f2a' },
};

type Ctx = CanvasRenderingContext2D;
type Point = [number, number];
/** 同一座城画两遍：卡面用原色，遮罩里只有灯发光。 */
type Tint = (color: string | CanvasGradient, lit?: boolean) => string | CanvasGradient;
const plain: Tint = (color) => color;

function shape(ctx: Ctx, fill: string | CanvasGradient, points: Point[]) {
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function vertical(ctx: Ctx, y0: number, y1: number, ...colors: string[]) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  colors.forEach((c, i) => g.addColorStop(i / (colors.length - 1), c));
  return g;
}

/** 等距方柱：顶面中心在 (x, y)，半宽 a，高 h。左面迎光，右面背光。 */
function pillar(ctx: Ctx, tint: Tint, x: number, y: number, a: number, h: number) {
  const b = a / 2;
  shape(ctx, tint(vertical(ctx, y, y + 90, '#f4a3c4', '#a878bd')), [[x - a, y], [x, y + b], [x, y + b + h], [x - a, y + h]]);
  shape(ctx, tint(vertical(ctx, y, y + 90, '#a273bd', '#5b4b8c')), [[x + a, y], [x, y + b], [x, y + b + h], [x + a, y + h]]);
  shape(ctx, tint('#ffd9d2'), [[x - a, y], [x, y - b], [x + a, y], [x, y + b]]);
}

/** 贴在方柱侧面上的拱窗，随侧面倾斜。side：-1 左面，1 右面。 */
function opening(ctx: Ctx, tint: Tint, x: number, y: number, side: number, h: number, lit: boolean) {
  ctx.save();
  ctx.transform(1, -side / 2, 0, 1, x, y);
  arch(ctx, -2.5, -h, 5, h);
  ctx.fillStyle = tint(lit ? LAMP : '#7a4f93', lit);
  ctx.fill();
  ctx.restore();
}

function arch(ctx: Ctx, x: number, y: number, w: number, h: number, r = w / 2) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, [r, r, 0, 0]);
}

/** 塔楼：细方柱加尖顶或灯笼。base 是塔脚的中心高度。 */
function tower(ctx: Ctx, tint: Tint, x: number, base: number, h: number, next: () => number) {
  const a = 11;
  const y = base - h;
  pillar(ctx, tint, x, y, a, h);
  const lit = Math.floor(next() * 2);
  for (let i = 0; i < 3; i++) {
    const wy = y + 24 + i * 22;
    if (wy > base - 6) break;
    opening(ctx, tint, x - a / 2, wy, -1, 10, i % 2 === lit);
    opening(ctx, tint, x + a / 2, wy + 6, 1, 10, i % 2 !== lit);
  }
  pillar(ctx, tint, x, y - 3, a + 3, 4);
  if (next() < 0.5) {
    shape(ctx, tint('#5a8fae'), [[x - a, y - 3], [x, y - 32], [x, y + 2.5]]);
    shape(ctx, tint('#34425a'), [[x + a, y - 3], [x, y - 32], [x, y + 2.5]]);
  } else {
    // 平顶上一盏方灯笼
    const [t, u] = [y - 16, y - 4];
    shape(ctx, tint('#ffe9b5', true), [[x - 6, t], [x, t + 3], [x, u + 3], [x - 6, u]]);
    shape(ctx, tint('#f6b765', true), [[x + 6, t], [x, t + 3], [x, u + 3], [x + 6, u]]);
    shape(ctx, tint('#5a8fae'), [[x - 9, t], [x, t - 9], [x, t + 4.5]]);
    shape(ctx, tint('#34425a'), [[x + 9, t], [x, t - 9], [x, t + 4.5]]);
  }
}

/** 台阶：越往后越高，每一格由 seed 决定抬高几级；左右两角立塔楼。 */
function town(ctx: Ctx, at: Layout['town'], seed: number, tint = plain) {
  const { x: cx, front, cell: a } = at;
  const next = random(seed + 1);
  const n = 6;
  const level: number[][] = [];
  for (let i = n - 1; i >= 0; i--) {
    level[i] = [];
    for (let j = n - 1; j >= 0; j--) {
      // 前排不高于后排，塔脚和台阶才不会被挡住；最多四级，不遮头像
      const near = Math.max(level[i + 1]?.[j] ?? 0, level[i]![j + 1] ?? 0);
      level[i]![j] = Math.min(near + (next() < 0.27 ? 1 : 0), 4);
    }
  }
  const towers = [[n - 1, 0], [0, n - 1], next() < 0.5 ? [n - 2, 2] : [2, n - 2]];
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const x = cx + (i - j) * a;
      const h = level[i]![j]! * 10;
      const y = front - (2 * (n - 1) - i - j) * (a / 2) - a / 2 - h;
      pillar(ctx, tint, x, y, a, h + 40);
      const t = towers.findIndex(([p, q]) => p === i && q === j);
      if (t >= 0) tower(ctx, tint, x, y, t < 2 ? 58 + next() * 34 : 26 + next() * 14, next);
      else {
        // 台阶够高的侧面开一扇小门
        const drop = h - (level[i]![j + 1] ?? 0) * 10;
        if (drop >= 10 && next() < 0.4) opening(ctx, tint, x - a / 2, y + a / 4 + 10, -1, 7.5, true);
      }
    }
  }
}

function cloud(ctx: Ctx, x: number, y: number, w: number, color: string) {
  box(ctx, x, y, w, 5, 2.5, color);
  box(ctx, x + w * 0.2, y - 5, w * 0.5, 6, 3, color);
  box(ctx, x + w * 0.35, y + 4, w * 0.8, 5, 2.5, color);
}

function moon(ctx: Ctx, at: Layout['moon'], avatar: CardData['avatar'], next: () => number) {
  const { x, y, r } = at;
  for (const [grow, alpha] of [[24, 0.16], [12, 0.26]] as const) {
    ctx.beginPath();
    ctx.arc(x, y, r + grow, 0, Math.PI * 2);
    ctx.fillStyle = `rgb(255 233 200 / ${alpha})`;
    ctx.fill();
  }
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.clip();
  if (avatar) ctx.drawImage(avatar, x - r, y - r, r * 2, r * 2);
  else {
    // 没有头像：一轮带环形坑的月亮
    box(ctx, x - r, y - r, r * 2, r * 2, 0, vertical(ctx, y - r, y + r, '#fff3d4', '#ffc9a8'));
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.arc(x + (next() - 0.5) * r * 1.5, y + (next() - 0.5) * r * 1.5, 3 + next() * 7, 0, Math.PI * 2);
      ctx.fillStyle = 'rgb(224 140 130 / 0.32)';
      ctx.fill();
    }
  }
  ctx.restore();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.strokeStyle = '#fff1d6';
  ctx.lineWidth = 3;
  ctx.stroke();
}

/** 稀有度宝石：左右两面明暗不同的菱形。 */
function gems(ctx: Ctx, right: number, y: number, rarity: Rarity) {
  const { gems: n, light, dark } = RARITY[rarity];
  for (let i = 0; i < n; i++) {
    const x = right - 6 - i * 15;
    polygon(ctx, x, y, 7, 4);
    ctx.fillStyle = light;
    ctx.fill();
    shape(ctx, dark, [[x, y - 7], [x + 7, y], [x, y + 7]]);
  }
}

function frame(ctx: Ctx, L: Layout, d: CardData) {
  const { light, dark } = RARITY[d.rarity];
  const g = ctx.createLinearGradient(0, 0, L.w, L.h);
  g.addColorStop(0, light);
  g.addColorStop(0.5, dark);
  g.addColorStop(1, light);
  box(ctx, 0, 0, L.w, L.h, 20, g);
  box(ctx, 7, 7, L.w - 14, L.h - 14, 14, '#fff1e2');
  ctx.beginPath();
  ctx.roundRect(9, 9, L.w - 18, L.h - 18, 12);
  ctx.clip();
}

/** 语言和卡背名字用的夜蓝圆牌。 */
function plate(ctx: Ctx, at: Layout['sign'], label: string) {
  box(ctx, at.x, at.y, at.w, at.h, at.h / 2, NIGHT);
  text(ctx, label, at.x + at.w / 2, at.y + at.h / 2 + 4.5, 13, '#fff1e2', { weight: 600, align: 'center', maxWidth: at.w - 24, font: GEO });
}

function stars(ctx: Ctx, w: number, h: number, next: () => number) {
  for (let i = 0; i < 40; i++) box(ctx, next() * w, next() * h, 1.5, 1.5, 0.75, `rgb(255 241 214 / ${0.25 + next() * 0.6})`);
}

function face(ctx: Ctx, L: Layout, d: CardData) {
  const { w: W, h: H, head, desc, stats, footer, failure: at } = L;
  const next = random(d.seed);
  ctx.textBaseline = 'alphabetic';
  ctx.save();
  frame(ctx, L, d);

  const reason = failureText(d);
  if (reason) {
    // 入夜：只剩一扇亮着的门。
    box(ctx, 0, 0, W, H, 0, vertical(ctx, 0, H, '#211d42', '#4b3a78'));
    stars(ctx, W, H * 0.6, next);
    const x = W / 2;
    const y = at.door;
    arch(ctx, x - 34, y, 68, 90);
    ctx.fillStyle = '#7a5ba6';
    ctx.fill();
    arch(ctx, x - 26, y + 8, 52, 82);
    ctx.fillStyle = LAMP;
    ctx.fill();
    shape(ctx, 'rgb(255 217 138 / 0.22)', [[x - 26, y + 90], [x + 26, y + 90], [x + 52, y + 106], [x - 52, y + 106]]);
    text(ctx, '?', x, y + 68, 42, NIGHT, { weight: 700, align: 'center', font: GEO });
    text(ctx, reason.title, x, at.title, 20, '#fff1e2', { weight: 700, align: 'center', maxWidth: W - 60, font: GEO });
    ctx.font = `400 13px ${SANS}`;
    wrapText(measure(ctx), reason.detail, W - 64, 3).forEach((line, i) => text(ctx, line, x, at.detail + i * 19, 13, '#e8d9f0', { align: 'center' }));
    text(ctx, fullName(d), x, at.name, 12, LAMP, { align: 'center', maxWidth: W - 60 });
    ctx.restore();
    return;
  }

  // 晚霞：左边偏紫，往文字一侧渐渐变亮
  const sky = ctx.createLinearGradient(0, 0, L.sky.x, L.sky.y);
  sky.addColorStop(0, '#6f5aa8');
  sky.addColorStop(0.25, '#c07dbb');
  sky.addColorStop(0.42, '#f5aec6');
  sky.addColorStop(0.62, '#fcd7d6');
  sky.addColorStop(1, BLUSH);
  box(ctx, 0, 0, W, H, 0, sky);
  stars(ctx, L.moon.x * 2, 110, next);
  cloud(ctx, L.moon.x - 94 + next() * 14, 112 + next() * 14, 40, 'rgb(255 225 224 / 0.5)');
  cloud(ctx, L.moon.x + 38 + next() * 12, 34 + next() * 24, 34, 'rgb(255 235 230 / 0.6)');
  moon(ctx, L.moon, d.avatar, next);
  town(ctx, L.town, d.seed);
  if (L.mist) {
    const { y, h } = L.mist;
    box(ctx, 0, y, W, h, 0, vertical(ctx, y, y + h, 'rgb(253 230 224 / 0)', BLUSH));
    box(ctx, 0, y + h - 0.5, W, H, 0, BLUSH);
  }

  plate(ctx, L.sign, d.language ?? '—');

  text(ctx, d.name, head.x, head.name, fitSize(ctx, d.name, head, GEO), NIGHT, { weight: 700, maxWidth: head.w, font: GEO });
  text(ctx, d.owner, head.x, head.owner, 12.5, DIM, { maxWidth: head.w - 74, font: GEO });
  gems(ctx, head.x + head.w, head.gems, d.rarity);

  ctx.font = `400 13px ${SANS}`;
  const lines = wrapText(measure(ctx), d.description ?? 'No description yet.', desc.w, 4);
  const top = desc.y + (desc.h - lines.length * 18) / 2 + 13;
  lines.forEach((line, i) => text(ctx, line, desc.x, top + i * 18, 13, d.description ? NIGHT : DIM));

  let x = stats.x;
  ([[d.stars, 'Stars'], [d.forks, 'Forks'], [d.openIssues, 'Issues + PRs']] as const).forEach(([value, label], i) => {
    const w = stats.widths[i]!;
    arch(ctx, x, stats.y, w, stats.h, 20);
    ctx.fillStyle = '#8c6bb8';
    ctx.fill();
    arch(ctx, x + 4, stats.y + 4, w - 8, stats.h - 4, 16);
    ctx.fillStyle = vertical(ctx, stats.y, stats.y + stats.h, '#ffe9b5', '#ffc978');
    ctx.fill();
    box(ctx, x - 3, stats.y + stats.h, w + 6, 4, 1, '#6f5aa8');
    text(ctx, formatNumber(value), x + w / 2, stats.y + stats.h / 2 + 9, 19, NIGHT, { weight: 700, align: 'center', font: GEO });
    text(ctx, label, x + w / 2, stats.y + stats.h + 17, 11, NIGHT, { weight: 500, align: 'center' });
    x += w + 8;
  });

  text(ctx, `${d.license ?? 'No license info'} · Updated ${formatDate(d.pushedAt)}`, footer.x, footer.y, 10, DIM, { maxWidth: 180 });
  if (d.status === 'stale') text(ctx, 'Cached', footer.right, footer.y, 10, '#a3204f', { weight: 700, align: 'right' });
  ctx.restore();
}

/** 卡背：入夜的同一座城，月亮上是仓库名首字母。 */
function back(ctx: Ctx, L: Layout, d: CardData) {
  const { w: W, h: H } = L;
  const { moon: m, town: t } = L.back;
  const next = random(d.seed);
  ctx.textBaseline = 'alphabetic';
  ctx.save();
  frame(ctx, L, d);
  box(ctx, 0, 0, W, H, 0, vertical(ctx, 0, H, '#2c2750', '#6f5aa8', '#f5aec6'));
  stars(ctx, W, H * 0.6, next);
  moon(ctx, m, null, next);
  text(ctx, (graphemes(d.name || d.owner)[0] ?? '?').toUpperCase(), m.x, m.y + m.r * 0.38, m.r * 1.05, NIGHT, { weight: 700, align: 'center', font: GEO });
  town(ctx, t, d.seed);
  const label = fullName(d);
  ctx.font = `600 13px ${GEO}`;
  const w = Math.min(ctx.measureText(label).width + 32, W - 60);
  plate(ctx, { x: (W - w) / 2, y: H - 46, w, h: 24 }, label);
  ctx.restore();
}

// 珠光：天空有淡淡的虹彩，窗户、灯笼和数值拱窗自发光。文字区虹彩更弱，保证好读。
function faceMask(ctx: Ctx, L: Layout, d: CardData) {
  const { w: W, h: H, stats } = L;
  box(ctx, 0, 0, W, H, 0, mask(110, 0, 90));
  if (failureText(d)) {
    box(ctx, 9, 9, W - 18, H - 18, 12, mask(30, 0, 200));
    arch(ctx, W / 2 - 26, L.failure.door + 8, 52, 82);
    ctx.fillStyle = mask(0, 110, 200);
    ctx.fill();
    return;
  }
  box(ctx, 9, 9, W - 18, H - 18, 12, mask(28, 0, 235));
  town(ctx, L.town, d.seed, (_, lit) => (lit ? mask(0, 230, 200) : mask(12, 0, 235)));
  if (L.mist) box(ctx, 0, L.mist.y + 30, W, H - L.mist.y - 39, 0, mask(12, 0, 235));
  box(ctx, L.sign.x, L.sign.y, L.sign.w, L.sign.h, 12, mask(0, 0, 160));
  let x = stats.x;
  for (const w of stats.widths) {
    arch(ctx, x + 4, stats.y + 4, w - 8, stats.h - 4, 16);
    ctx.fillStyle = mask(0, 40, 235);
    ctx.fill();
    x += w + 8;
  }
}

const build = (L: Layout): Theme => ({
  id: 'dream',
  size: { width: L.w, height: L.h },
  radius: 20,
  material: { holo: 0.6, roughness: 0.65, emissive: 0.6, pixelate: 0, scanline: 0 },
  drawFace: (ctx, d) => face(ctx, L, d),
  drawBack: (ctx, d) => back(ctx, L, d),
  drawMask: (ctx, d) => faceMask(ctx, L, d),
});

export const dream: Theme = { ...build(TALL), wide: build(WIDE) };
