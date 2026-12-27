import type { CardData, Rarity } from '../../data/types';
import { formatDate, formatNumber } from '../../text/format';
import { graphemes } from '../../text/graphemes';
import { wrapText } from '../../text/wrap';
import { box, fitSize, mask, measure, polygon, random, SANS, text } from '../shared';
import { failureText, fullName } from '../status-text';
import type { Theme } from '../types';

// 拉力竞速：整张卡是赛车的侧面。头像是车门上的号码牌，拉花从车门扫下来，拐弯后沿着卡边跑，文字排在弯里的白色车身上。

const WIDE_FONT = `"Arial Black", "Archivo Black", ${SANS}`;

interface Layout {
  w: number;
  h: number;
  /** 拉花的中线，也是车门和白色车身的分界 */
  sweep: string;
  /** 沿车门一侧把中线闭合起来 */
  door: string;
  glass: string;
  /** 防滚架 */
  cage: string;
  seam: string;
  handle: [number, number];
  wheels: readonly (readonly [number, number])[];
  /** 泥点的下沿和横向范围 */
  mud: [number, number];
  plate: { x: number; y: number; r: number };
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
  sweep: 'M-20 214H240Q301 214 301 275V470',
  door: 'V470H340V-20H-20z',
  glass: 'M34 58L74 17H238Q252 17 259 28L278 58z',
  cage: 'M90 14L150 62M150 14L90 62M176 10V62M196 62L262 24',
  seam: 'M58 62L66 176Q67 186 78 186H236Q247 186 249 176L258 62',
  handle: [226, 78],
  wheels: [[22, 206], [298, 206]],
  mud: [206, 320],
  plate: { x: 158, y: 122, r: 45 },
  tag: { x: 158, y: 183, max: 130 },
  head: { x: 22, name: 255, w: 258, max: 23, min: 13, owner: 273, gems: 269 },
  desc: { x: 22, y: 280, w: 258, h: 74 },
  stats: { x: 22, y: 361, w: 258, h: 48 },
  footer: { x: 22, right: 280, y: 428 },
  failure: { y: 130, title: 246, detail: 272 },
};

const WIDE: Layout = {
  w: 480,
  h: 270,
  sweep: 'M214 -20L203 186Q200 249 262 249H500',
  door: 'V290H-20V-20z',
  glass: 'M20 66L54 18H186Q195 18 194 28L191 66z',
  cage: 'M66 14L112 70M112 14L66 70M134 10V70M150 70L194 26',
  seam: 'M34 70L38 204Q39 214 50 214H172Q182 214 183 204L188 70',
  handle: [158, 82],
  wheels: [[20, 248]],
  mud: [262, 220],
  plate: { x: 110, y: 142, r: 46 },
  tag: { x: 136, y: 218, max: 88 },
  head: { x: 234, name: 44, w: 224, max: 23, min: 13, owner: 62, gems: 58 },
  desc: { x: 234, y: 69, w: 224, h: 76 },
  stats: { x: 234, y: 154, w: 224, h: 48 },
  footer: { x: 234, right: 458, y: 224 },
  failure: { y: 86, title: 170, detail: 194 },
};

const INK = '#161d1d';
const WHITE = '#f4f8f5';
const SOFT = '#4c5a57';

/** 涂装：车漆，再加拉花从外到里的三种颜色 */
const LIVERY = [
  ['#cf2e2a', INK, '#f7f1df', '#f0b323'],
  ['#1d8096', '#f7f1df', '#e8623f', INK],
  ['#24785a', INK, '#f2c230', '#f7f1df'],
  ['#f0b520', INK, '#f7f1df', '#cf2e2a'],
  ['#5d4497', '#f7f1df', '#5fc9ab', INK],
] as const;

const RARITY: Record<Rarity, { gems: number; color: string }> = {
  common: { gems: 1, color: '#8b9492' },
  rare: { gems: 2, color: '#2f84d6' },
  epic: { gems: 3, color: '#9450d0' },
  legendary: { gems: 4, color: '#ec9f14' },
};

const initial = (d: CardData) => (graphemes(d.name || d.owner)[0] ?? '?').toUpperCase();

const disc = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) => box(ctx, x - r, y - r, r * 2, r * 2, r, color);

/** 三色拉花：同一条线由粗到细描三遍。 */
function stripes(ctx: CanvasRenderingContext2D, line: Path2D, colors: readonly string[], width = 22) {
  colors.forEach((color, i) => {
    ctx.lineWidth = width * [1, 0.68, 0.26][i]!;
    ctx.strokeStyle = color;
    ctx.stroke(line);
  });
}

/** 方格旗 */
function flag(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, size: number) {
  box(ctx, x, y, w, h, 0, WHITE);
  ctx.fillStyle = INK;
  for (let r = 0; r * size < h; r++) for (let c = r % 2; c * size < w; c += 2) ctx.fillRect(x + c * size, y + r * size, size, size);
}

/** 从车轮甩上来的泥点：越靠下越密、越大。 */
function mud(ctx: CanvasRenderingContext2D, d: CardData, [bottom, across]: Layout['mud'], colors: readonly string[]) {
  const next = random(d.seed + 3);
  for (let i = 0; i < 150; i++) {
    const rise = next() ** 2.4;
    const size = 0.7 + next() * 4.2 * (1 - rise);
    ctx.beginPath();
    ctx.ellipse(next() * across, bottom + 6 - rise * 96, size * (1 + next()), size * 0.8, -0.35, 0, 7);
    ctx.fillStyle = colors[i % colors.length]!;
    ctx.fill();
  }
}

function wheel(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  disc(ctx, x, y, r + 7, 'rgb(0 0 0 / .55)');
  disc(ctx, x, y, r, '#23292a');
  disc(ctx, x, y, r * 0.7, WHITE);
  for (let i = 0; i < 8; i++) {
    // 轮辐之间的空隙
    const a = (i * Math.PI) / 4;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.6, a + 0.14, a + 0.64);
    ctx.arc(x, y, r * 0.24, a + 0.5, a + 0.28, true);
    ctx.fillStyle = INK;
    ctx.fill();
  }
  disc(ctx, x, y, r * 0.1, INK);
}

/** 圆形号码牌：里面是头像，没有头像就写首字母。 */
function plate(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, value: string, avatar: ImageBitmap | null) {
  disc(ctx, x, y + 2, r + 10, 'rgb(0 0 0 / .3)');
  disc(ctx, x, y, r + 9, INK);
  disc(ctx, x, y, r + 6.5, WHITE);
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 7);
  ctx.clip();
  if (avatar) ctx.drawImage(avatar, x - r, y - r, r * 2, r * 2);
  else text(ctx, value, x, y + r * 0.46, r * 1.3, INK, { weight: 900, align: 'center', font: WIDE_FONT });
  ctx.restore();
}

/** 车门：车漆、车窗、门缝、车轮，最后甩上泥。 */
function car(ctx: CanvasRenderingContext2D, L: Layout, d: CardData, next: () => number, [paint, ...inks]: (typeof LIVERY)[number]) {
  ctx.save();
  ctx.clip(new Path2D(L.sweep + L.door));
  box(ctx, 0, 0, L.w, L.h, 0, paint);
  // 清漆的反光：腰线以上亮，往下变暗。
  const shine = ctx.createLinearGradient(0, 0, 0, L.mud[0]);
  shine.addColorStop(0, 'rgb(255 255 255 / .28)');
  shine.addColorStop(0.42, 'rgb(255 255 255 / .06)');
  shine.addColorStop(0.44, 'rgb(0 0 0 / .02)');
  shine.addColorStop(1, 'rgb(0 0 0 / .26)');
  box(ctx, 0, 0, L.w, L.h, 0, shine);

  // 横穿车门的赛道条纹，从左下往右上翘
  const { x, y, r } = L.plate;
  const lift = 10 + next() * 34;
  stripes(ctx, new Path2D(`M-10 ${y + lift}Q${x} ${y + lift * 0.7} ${L.w} ${y - lift - 20}`), inks, 26 + next() * 16);
  // 速度线
  for (let i = 0; i < 9; i++) box(ctx, next() * L.w * 0.7 - 30, y - r + next() * r * 2.2, 24 + next() * 60, 1.6, 1, 'rgb(255 255 255 / .5)');

  const glass = new Path2D(L.glass);
  ctx.lineWidth = 6;
  ctx.strokeStyle = INK;
  ctx.stroke(glass);
  ctx.save();
  ctx.clip(glass);
  box(ctx, 0, 0, L.w, 80, 0, '#2a3c40');
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#8fa09f';
  ctx.stroke(new Path2D(L.cage));
  ctx.lineWidth = 15;
  ctx.strokeStyle = 'rgb(220 245 250 / .2)';
  const glint = L.w * 0.2 + next() * L.w * 0.12;
  ctx.stroke(new Path2D(`M${glint} 80l50 -70m-26 70l50 -70`));
  ctx.restore();

  const seam = new Path2D(L.seam);
  ctx.lineWidth = 1.4;
  for (const [dx, tone] of [[1, 'rgb(255 255 255 / .35)'], [0, 'rgb(0 0 0 / .5)']] as const) {
    ctx.translate(dx, dx);
    ctx.strokeStyle = tone;
    ctx.stroke(seam);
    ctx.translate(-dx, -dx);
  }
  box(ctx, L.handle[0], L.handle[1], 22, 6, 3, INK);
  for (const [wx, wy] of L.wheels) wheel(ctx, wx, wy, 38);
  mud(ctx, d, L.mud, ['#8d7250', '#735a3c', '#a58a64']);
  ctx.restore();
}

/** 稀有度颜色的保险杠边框 */
function frame(ctx: CanvasRenderingContext2D, L: Layout, d: CardData, inside: () => void) {
  const { w, h } = L;
  ctx.textBaseline = 'alphabetic';
  box(ctx, 0, 0, w, h, 16, RARITY[d.rarity].color);
  const shine = ctx.createLinearGradient(0, 0, w * 0.6, h);
  shine.addColorStop(0, 'rgb(255 255 255 / .45)');
  shine.addColorStop(0.4, 'rgb(255 255 255 / 0)');
  shine.addColorStop(1, 'rgb(0 0 0 / .2)');
  box(ctx, 0, 0, w, h, 16, shine);
  box(ctx, 6, 6, w - 12, h - 12, 11, INK);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(8, 8, w - 16, h - 16, 9);
  ctx.clip();
  box(ctx, 0, 0, w, h, 0, WHITE);
  inside();
  ctx.restore();
}

function gems(ctx: CanvasRenderingContext2D, right: number, y: number, rarity: Rarity) {
  for (let i = 0; i < RARITY[rarity].gems; i++) {
    for (const [r, color] of [[7.6, INK], [5.2, RARITY[rarity].color]] as const) {
      polygon(ctx, right - 7 - i * 16, y, r, 4);
      ctx.fillStyle = color;
      ctx.fill();
    }
  }
}

/** 贴在车上的白色贴纸，x 是中点。 */
function decal(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, max: number) {
  ctx.font = `800 12px ${SANS}`;
  const w = Math.min(ctx.measureText(value).width, max) + 22;
  box(ctx, x - w / 2 - 2, y - 2, w + 4, 27, 6, INK);
  box(ctx, x - w / 2, y, w, 23, 4, WHITE);
  text(ctx, value, x, y + 16, 12, INK, { weight: 800, align: 'center', maxWidth: max });
}

const livery = (next: () => number) => LIVERY[Math.floor(next() * LIVERY.length)]!;

/** 三块号码牌的位置 */
const boards = ({ stats: { x, y, w, h } }: Layout) => [0, 1, 2].map((i) => ({ x: x + (i * (w + 5)) / 3, y, w: (w - 10) / 3, h }));

function face(ctx: CanvasRenderingContext2D, L: Layout, d: CardData) {
  const { w: W, h: H, head, desc, footer, failure: at } = L;
  const next = random(d.seed);
  const colors = livery(next);
  const reason = failureText(d);
  frame(ctx, L, d, () => {
    if (reason) for (const y of [8, H - 24]) flag(ctx, 8, y, W, 16, 8);
    else {
      car(ctx, L, d, next, colors);
      stripes(ctx, new Path2D(L.sweep), colors.slice(1));
    }
  });

  if (reason) {
    plate(ctx, W / 2, at.y, 38, '?', null);
    text(ctx, reason.title, W / 2, at.title, 17, INK, { weight: 900, align: 'center', maxWidth: W - 40, font: WIDE_FONT });
    ctx.font = `400 13px ${SANS}`;
    wrapText(measure(ctx), reason.detail, W - 64, 3).forEach((line, i) => text(ctx, line, W / 2, at.detail + i * 19, 13, INK, { align: 'center' }));
    text(ctx, fullName(d), W / 2, H - 34, 12, SOFT, { weight: 600, align: 'center', maxWidth: W - 48 });
    return;
  }

  plate(ctx, L.plate.x, L.plate.y, L.plate.r, initial(d), d.avatar);
  if (d.language) decal(ctx, d.language, L.tag.x, L.tag.y, L.tag.max);

  text(ctx, d.name, head.x, head.name, fitSize(ctx, d.name, head, WIDE_FONT, 900), INK, { weight: 900, maxWidth: head.w, font: WIDE_FONT });
  text(ctx, d.owner, head.x, head.owner, 12, SOFT, { weight: 500, maxWidth: head.w - 76 });
  gems(ctx, head.x + head.w, head.gems, d.rarity);

  ctx.font = `400 13px ${SANS}`;
  const lines = wrapText(measure(ctx), d.description ?? 'No description yet.', desc.w, 4);
  const top = desc.y + (desc.h - lines.length * 18) / 2 + 13;
  lines.forEach((line, i) => text(ctx, line, desc.x, top + i * 18, 13, INK));

  const values = [[d.stars, 'Stars'], [d.forks, 'Forks'], [d.openIssues, 'Issues + PRs']] as const;
  boards(L).forEach(({ x, y, w, h }, i) => {
    const [value, name] = values[i]!;
    box(ctx, x, y, w, h, 6, INK);
    box(ctx, x + 2, y + 2, w - 4, h - 20, 4, '#ffd84a');
    text(ctx, formatNumber(value), x + w / 2, y + 22, 17, INK, { weight: 900, align: 'center', font: WIDE_FONT });
    text(ctx, name, x + w / 2, y + h - 5.5, 10.5, '#fff', { weight: 600, align: 'center', maxWidth: w - 4 });
  });

  text(ctx, `${d.license ?? 'No license info'} · Updated ${formatDate(d.pushedAt)}`, footer.x, footer.y, 10, SOFT, { maxWidth: 200 });
  if (d.status === 'stale') text(ctx, 'Cached', footer.right, footer.y, 10, INK, { weight: 700, align: 'right' });
}

/** 卡背：引擎盖。两道拉花纵贯，下面一条方格旗，正中是号码牌。 */
function back(ctx: CanvasRenderingContext2D, L: Layout, d: CardData) {
  const { w: W, h: H } = L;
  const next = random(d.seed);
  const [paint, ...inks] = livery(next);
  const [x, y] = [W / 2, H / 2];
  frame(ctx, L, d, () => {
    box(ctx, 0, 0, W, H, 0, paint);
    const shine = ctx.createRadialGradient(x, H * 0.2, 10, x, H * 0.4, W * 0.8);
    shine.addColorStop(0, 'rgb(255 255 255 / .3)');
    shine.addColorStop(1, 'rgb(0 0 0 / .25)');
    box(ctx, 0, 0, W, H, 0, shine);
    for (const s of [-1, 1]) stripes(ctx, new Path2D(`M${x + s * 30} -20V${y}Q${x + s * 30} ${H - 46} ${x + s * (W / 2 + 20)} ${H - 46}`), inks, 40);
    flag(ctx, 8, H - 36, W, 28, 14);
  });
  plate(ctx, x, y - 14, 56, initial(d), null);
  decal(ctx, fullName(d), x, H - 48, W - 80);
}

/** 车漆和车窗是亮面，泥和白色车身哑光。 */
function faceMask(ctx: CanvasRenderingContext2D, L: Layout, d: CardData) {
  box(ctx, 0, 0, L.w, L.h, 0, mask(0, 0, 60));
  box(ctx, 8, 8, L.w - 16, L.h - 16, 9, mask(0, 0, 190));
  if (failureText(d)) return;
  const gloss = mask(90, 0, 25);
  ctx.save();
  ctx.clip(new Path2D(L.sweep + L.door));
  box(ctx, 8, 8, L.w - 16, L.h - 16, 9, gloss);
  mud(ctx, d, L.mud, [mask(0, 0, 255)]);
  ctx.restore();
  disc(ctx, L.plate.x, L.plate.y, L.plate.r + 9, mask(0, 0, 110));
}

const build = (L: Layout): Theme => ({
  id: 'rally',
  size: { width: L.w, height: L.h },
  radius: 16,
  material: { holo: 0.35, roughness: 0.75, emissive: 0, pixelate: 0, scanline: 0 },
  drawFace: (ctx, d) => face(ctx, L, d),
  drawBack: (ctx, d) => back(ctx, L, d),
  drawMask: (ctx, d) => faceMask(ctx, L, d),
});

export const rally: Theme = { ...build(TALL), wide: build(WIDE) };
