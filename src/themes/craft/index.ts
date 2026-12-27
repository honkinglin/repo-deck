import type { CardData, Rarity } from '../../data/types';
import { formatDate, formatNumber } from '../../text/format';
import { graphemes } from '../../text/graphemes';
import { wrapText } from '../../text/wrap';
import { box, fitSize, mask, measure, random, SANS, text } from '../shared';
import { failureText, fullName } from '../status-text';
import type { Theme } from '../types';

// 手工布艺：花布、毛毡、卡纸一层层叠起来，用线缝住。头像绷在绣绷里，数值是挂在绳上的小布旗。

const SLAB = `"American Typewriter", Rockwell, "Roboto Slab", Georgia, ${SANS}`;

interface Layout {
  w: number;
  h: number;
  /** 卡纸花边的位置：竖版是上边，横版是左边 */
  edge: number;
  hoop: { x: number; y: number; r: number };
  /** 两层山丘的高度 */
  hills: [number, number];
  /** 纸花：x、y、花瓣大小 */
  flowers: readonly (readonly [number, number, number])[];
  clouds: readonly (readonly [number, number])[];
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
  edge: 218,
  hoop: { x: 160, y: 108, r: 54 },
  hills: [158, 186],
  flowers: [[266, 158, 8], [289, 184, 6], [46, 156, 7]],
  clouds: [[54, 56], [264, 78]],
  tag: { x: 26, y: 184, max: 150 },
  head: { x: 28, name: 259, w: 264, max: 25, min: 15, owner: 277, gems: 273 },
  desc: { x: 28, y: 283, w: 264, h: 74 },
  stats: { x: 28, y: 364, w: 264, h: 47 },
  footer: { x: 28, right: 292, y: 429 },
  failure: { y: 130, title: 262, detail: 288 },
};

const WIDE: Layout = {
  w: 480,
  h: 270,
  edge: 206,
  hoop: { x: 108, y: 106, r: 52 },
  hills: [178, 212],
  flowers: [[176, 178, 8], [186, 214, 6], [34, 182, 7]],
  clouds: [[44, 44], [174, 62]],
  tag: { x: 26, y: 220, max: 110 },
  head: { x: 230, name: 50, w: 222, max: 25, min: 15, owner: 69, gems: 65 },
  desc: { x: 230, y: 78, w: 222, h: 78 },
  stats: { x: 227, y: 171, w: 230, h: 50 },
  footer: { x: 230, right: 452, y: 244 },
  failure: { y: 88, title: 176, detail: 200 },
};

const BROWN = '#3f2b1d';
const SOFT = '#75593f';
const CREAM = '#fbf0d3';
const TOMATO = '#c44a2e';
const LEAF = '#6e9a52';
const DENIM = '#41628a';
const MUSTARD = '#e6ae42';
const FABRICS = [TOMATO, LEAF, DENIM, MUSTARD];

const RARITY: Record<Rarity, { gems: number; color: string }> = {
  common: { gems: 1, color: '#918a7c' },
  rare: { gems: 2, color: '#3a7fc4' },
  epic: { gems: 3, color: '#8c55b8' },
  legendary: { gems: 4, color: '#e2952a' },
};

/** 投影的颜色 */
const shade = (alpha: number) => `rgb(45 25 10 / ${alpha})`;

/** 铺一层材料：先画柔和的投影，再填色。 */
function lay(ctx: CanvasRenderingContext2D, shape: Path2D, color: string, lift = 1) {
  ctx.save();
  ctx.fillStyle = shade(0.1);
  for (const step of [1, 2, 3, 4]) {
    ctx.translate(lift * 0.5, lift * 0.9);
    ctx.lineWidth = step * lift * 0.8;
    ctx.strokeStyle = shade(0.05);
    ctx.stroke(shape);
    ctx.fill(shape);
  }
  ctx.restore();
  ctx.fillStyle = color;
  ctx.fill(shape);
}

/** 沿路径走线。每一针下面有一点影子，看起来是凸起来的。 */
function stitch(ctx: CanvasRenderingContext2D, shape: Path2D, color = CREAM, size = 1.8) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineWidth = size;
  ctx.setLineDash([size * 3, size * 2.6]);
  ctx.translate(0.6, 1);
  ctx.strokeStyle = shade(0.35);
  ctx.stroke(shape);
  ctx.translate(-0.6, -1);
  ctx.strokeStyle = color;
  ctx.stroke(shape);
  ctx.restore();
}

const round = (x: number, y: number, w: number, h: number, r: number) => {
  const p = new Path2D();
  p.roundRect(x, y, w, h, r);
  return p;
};

const disc = (x: number, y: number, r: number) => round(x - r, y - r, r * 2, r * 2, r);

/** 几个点连成的形状；只走线时不用闭合。 */
const poly = (points: readonly number[], end = 'z') => new Path2D(`M${points}${end}`);

/** 毛毡：表面有细碎的绒毛。 */
function fuzz(ctx: CanvasRenderingContext2D, shape: Path2D, next: () => number, x: number, y: number, w: number, h: number) {
  ctx.save();
  ctx.clip(shape);
  ctx.lineWidth = 0.7;
  for (const color of ['rgb(255 255 255 / .16)', shade(0.13)]) {
    ctx.beginPath();
    for (let i = (w * h) / 90; i > 0; i--) {
      const [px, py, a] = [x + next() * w, y + next() * h, next() * 6.3];
      ctx.moveTo(px, py);
      ctx.lineTo(px + Math.cos(a) * 4, py + Math.sin(a) * 4);
    }
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  ctx.restore();
}

/** 花布：0 格子，1 圆点，2 条纹。 */
function cloth(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string, kind: number) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = 'rgb(255 248 225 / .27)';
  if (kind === 1) {
    ctx.beginPath();
    for (let row = 0; row * 9 < h + 9; row++) {
      for (let px = x + (row % 2 ? 4 : 13); px < x + w + 9; px += 18) {
        ctx.moveTo(px + 2.6, y + row * 9 + 4);
        ctx.arc(px, y + row * 9 + 4, 2.6, 0, 7);
      }
    }
    ctx.fill();
  } else {
    for (let i = 5; i < w; i += 20) ctx.fillRect(x + i, y, 10, h);
    if (!kind) for (let i = 5; i < h; i += 20) ctx.fillRect(x, y + i, w, 10);
  }
  // 布纹
  ctx.fillStyle = shade(0.05);
  for (let i = 0; i < w; i += 3) ctx.fillRect(x + i, y, 1, h);
  for (let i = 0; i < h; i += 3) ctx.fillRect(x, y + i, w, 1);
  ctx.restore();
}

/** 毛毡边框，稀有度的颜色，缝一圈线。 */
function frame(ctx: CanvasRenderingContext2D, L: Layout, d: CardData) {
  ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round';
  const all = round(0, 0, L.w, L.h, 18);
  ctx.fillStyle = RARITY[d.rarity].color;
  ctx.fill(all);
  fuzz(ctx, all, random(5), 0, 0, L.w, L.h);
  stitch(ctx, round(6, 6, L.w - 12, L.h - 12, 12), CREAM, 2);
}

/** 边框里面的部分，画的时候裁掉外面。 */
function inside(ctx: CanvasRenderingContext2D, L: Layout, draw: () => void) {
  const hole = round(12, 12, L.w - 24, L.h - 24, 8);
  ctx.save();
  ctx.clip(hole);
  draw();
  // 边框比里面高，在内侧落下影子。
  for (const width of [2, 5, 9]) {
    ctx.lineWidth = width;
    ctx.strokeStyle = shade(0.13);
    ctx.stroke(hole);
  }
  ctx.restore();
}

/** 用花边剪剪出来的卡纸，铺满 edge 之后的部分。 */
function paper(L: Layout) {
  const down = L.h > L.w;
  const p = new Path2D();
  const [across, deep] = down ? [L.w, L.h] : [L.h, L.w];
  const at = (along: number, depth: number): [number, number] => (down ? [along, depth] : [depth, along]);
  p.moveTo(...at(0, L.edge));
  const step = across / Math.round(across / 17);
  for (let i = 0; i < across - 1; i += step) p.quadraticCurveTo(...at(i + step / 2, L.edge - 13), ...at(i + step, L.edge));
  p.lineTo(...at(across, deep));
  p.lineTo(...at(0, deep));
  p.closePath();
  return p;
}

/** 贴布字：布料剪的字母，边上缝一圈。 */
function letter(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, size: number) {
  text(ctx, value, x + 1.5, y + 2.5, size, shade(0.3), { weight: 700, align: 'center', font: SLAB });
  text(ctx, value, x, y, size, TOMATO, { weight: 700, align: 'center', font: SLAB });
  ctx.save();
  ctx.lineWidth = 1.3;
  ctx.setLineDash([3.5, 3]);
  ctx.strokeStyle = CREAM;
  ctx.strokeText(value, x, y);
  ctx.restore();
}

/** 缝着一个字的圆毛毡。 */
function badge(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, r: number, next: () => number) {
  const felt = disc(x, y, r);
  lay(ctx, felt, CREAM, 1.6);
  fuzz(ctx, felt, next, x - r, y - r, r * 2, r * 2);
  stitch(ctx, disc(x, y, r - 8), DENIM, 2);
  letter(ctx, value, x, y + r * 0.4, r * 1.15);
}

const initial = (d: CardData) => (graphemes(d.name || d.owner)[0] ?? '?').toUpperCase();

/** 绣绷：木圈绷着头像，没有头像就绣首字母。 */
function hoop(ctx: CanvasRenderingContext2D, L: Layout, d: CardData, next: () => number) {
  const { x, y, r } = L.hoop;
  // 顶上的铜螺丝
  lay(ctx, round(x - 9, y - r - 17, 18, 10, 2), '#c9973c');
  lay(ctx, disc(x, y, r + 10), '#d8a566', 1.6);
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgb(110 65 20 / .4)';
  for (let i = 0; i < 9; i++) {
    // 木纹
    const a = next() * 6.3;
    ctx.beginPath();
    ctx.arc(x, y, r + 3 + next() * 6, a, a + 0.5 + next());
    ctx.stroke();
  }
  ctx.fillStyle = '#8a5a2b';
  ctx.fill(disc(x, y, r + 1.5));
  ctx.save();
  ctx.clip(disc(x, y, r));
  cloth(ctx, x - r, y - r, r * 2, r * 2, CREAM, 2);
  if (d.avatar) ctx.drawImage(d.avatar, x - r, y - r, r * 2, r * 2);
  else letter(ctx, initial(d), x, y + r * 0.44, r * 1.25);
  ctx.restore();
}

/** 山丘的轮廓线。 */
function ridge(y: number, right: number, next: () => number) {
  const lift = () => y + (next() - 0.5) * 26;
  const p = new Path2D();
  p.moveTo(0, lift());
  p.bezierCurveTo(right * 0.3, lift() - 14, right * 0.6, lift() + 12, right, lift());
  return p;
}

/** 四孔纽扣 */
function button(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  lay(ctx, disc(x, y, r), color, 0.5);
  ctx.fillStyle = shade(0.55);
  for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) ctx.fill(disc(x + dx * r * 0.32, y + dy * r * 0.32, r * 0.15));
}

function scene(ctx: CanvasRenderingContext2D, L: Layout, d: CardData, next: () => number) {
  const down = L.h > L.w;
  const right = down ? L.w : L.edge + 6;
  const bottom = down ? L.edge + 6 : L.h;
  const turn = Math.floor(next() * 4);
  const color = (i: number) => FABRICS[(turn + i) % 4]!;
  cloth(ctx, 0, 0, right, bottom, color(0), Math.floor(next() * 3));

  for (const [x, y] of L.clouds) {
    const p = round(x - 21, y - 7, 42, 14, 7);
    p.addPath(disc(x - 7, y - 7, 9));
    p.addPath(disc(x + 6, y - 9, 11));
    lay(ctx, p, CREAM, 0.7);
  }
  L.hills.forEach((y, i) => {
    const line = ridge(y, right, next);
    const hill = new Path2D(line);
    hill.lineTo(right, bottom);
    hill.lineTo(0, bottom);
    hill.closePath();
    lay(ctx, hill, color(i + 1), -1);
    fuzz(ctx, hill, next, 0, y - 24, right, bottom - y + 24);
    ctx.translate(0, 6);
    stitch(ctx, line);
    ctx.translate(0, -6);
  });
  hoop(ctx, L, d, next);
  for (const [x, y, r] of L.flowers) {
    const spin = next() * 2;
    stitch(ctx, poly([x, y, x + 2, y + r * 4], ''), '#3f6330', 2.2);
    for (let i = 0; i < 6; i++) {
      const a = spin + (i * Math.PI) / 3;
      lay(ctx, disc(x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.62), i % 2 ? CREAM : '#f4dfae', 0.4);
    }
    button(ctx, x, y, r * 0.72, color(3));
  }
}

/** 三面小布旗。 */
const flags = ({ stats: { x, y, w, h } }: Layout) =>
  [TOMATO, MUSTARD, DENIM].map((color, i) => {
    const width = (w - 8) / 3;
    const [left, top] = [x + i * (width + 4), y + (i === 1 ? 3 : 0)];
    return { color, x: left, y: top, w: width, shape: poly([left, top, left + width, top, left + width, top + h - 9, left + width / 2, top + h - 2, left, top + h - 9]) };
  });

/** 稀有度：一排缝上去的小菱形。 */
function gems(ctx: CanvasRenderingContext2D, right: number, y: number, rarity: Rarity) {
  for (let i = 0; i < RARITY[rarity].gems; i++) {
    const x = right - 7 - i * 17;
    lay(ctx, poly([x, y - 7.5, x + 7, y, x, y + 7.5, x - 7, y]), RARITY[rarity].color, 0.4);
    ctx.lineWidth = 1.3;
    ctx.strokeStyle = CREAM;
    ctx.stroke(new Path2D(`M${x - 2} ${y - 2}l4 4m0-4l-4 4`));
  }
}

/** 缝在上面的织标，两头各有一道线。center 为真时 x 是中点，否则是左边。 */
function label(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, max: number, center = false) {
  ctx.font = `700 12px ${SLAB}`;
  const w = Math.min(ctx.measureText(value).width, max) + 28;
  if (center) x -= w / 2;
  lay(ctx, round(x, y, w, 24, 2), CREAM, 0.7);
  for (const px of [x + 5, x + w - 5]) stitch(ctx, poly([px, y + 4, px, y + 21], ''), TOMATO, 1.6);
  text(ctx, value, x + w / 2, y + 16.5, 12, BROWN, { weight: 700, align: 'center', maxWidth: max, font: SLAB });
}

function face(ctx: CanvasRenderingContext2D, L: Layout, d: CardData) {
  const { w: W, h: H, head, desc, stats, footer, failure: at } = L;
  const next = random(d.seed);
  frame(ctx, L, d);

  const reason = failureText(d);
  if (reason) {
    // 素布上缝一块补丁。
    inside(ctx, L, () => cloth(ctx, 0, 0, W, H, '#efe0bd', 0));
    badge(ctx, '?', W / 2, at.y, 48, next);
    text(ctx, reason.title, W / 2, at.title, 19, BROWN, { weight: 700, align: 'center', maxWidth: W - 56, font: SLAB });
    ctx.font = `400 13px ${SANS}`;
    wrapText(measure(ctx), reason.detail, W - 72, 3).forEach((line, i) => text(ctx, line, W / 2, at.detail + i * 19, 13, BROWN, { align: 'center' }));
    text(ctx, fullName(d), W / 2, footer.y - 2, 12, SOFT, { weight: 600, align: 'center', maxWidth: W - 60 });
    return;
  }

  inside(ctx, L, () => {
    scene(ctx, L, d, next);
    const sheet = paper(L);
    lay(ctx, sheet, CREAM, -1);
    fuzz(ctx, sheet, next, 0, 0, W, H);
  });

  if (d.language) label(ctx, d.language, L.tag.x, L.tag.y, L.tag.max);

  text(ctx, d.name, head.x, head.name, fitSize(ctx, d.name, head, SLAB), BROWN, { weight: 700, maxWidth: head.w, font: SLAB });
  text(ctx, d.owner, head.x, head.owner, 12, SOFT, { weight: 500, maxWidth: head.w - 76 });
  gems(ctx, head.x + head.w, head.gems, d.rarity);

  ctx.font = `400 13px ${SANS}`;
  const lines = wrapText(measure(ctx), d.description ?? 'No description yet.', desc.w, 4);
  const top = desc.y + (desc.h - lines.length * 18) / 2 + 13;
  lines.forEach((line, i) => text(ctx, line, desc.x, top + i * 18, 13, BROWN));

  const values = [[d.stars, 'Stars'], [d.forks, 'Forks'], [d.openIssues, 'Issues + PRs']] as const;
  flags(L).forEach(({ color, x, y, w, shape }, i) => {
    const [value, name] = values[i]!;
    const ink = color === MUSTARD ? BROWN : '#fff8e6';
    lay(ctx, shape, color, 0.7);
    text(ctx, formatNumber(value), x + w / 2, y + 22, 17, ink, { weight: 700, align: 'center', font: SLAB });
    text(ctx, name, x + w / 2, y + 35, 10.5, ink, { weight: 600, align: 'center', maxWidth: w - 4 });
  });
  // 挂旗子的麻绳
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = '#a9793f';
  const [from, to, y] = [stats.x - 4, stats.x + stats.w + 4, stats.y];
  ctx.stroke(new Path2D(`M${from} ${y - 2}Q${(from + to) / 2} ${y + 8} ${to} ${y - 2}`));

  text(ctx, `${d.license ?? 'No license info'} · Updated ${formatDate(d.pushedAt)}`, footer.x, footer.y, 10, SOFT, { maxWidth: 200 });
  if (d.status === 'stale') text(ctx, 'Cached', footer.right, footer.y, 10, BROWN, { weight: 700, align: 'right' });
}

/** 卡背：一床拼布，正中一块圆毛毡缝着首字母。 */
function back(ctx: CanvasRenderingContext2D, L: Layout, d: CardData) {
  const { w: W, h: H } = L;
  const next = random(d.seed);
  frame(ctx, L, d);
  const [cols, rows] = W > H ? [6, 3] : [4, 6];
  const [cw, ch] = [(W - 24) / cols, (H - 24) / rows];
  const turn = Math.floor(next() * 4);
  inside(ctx, L, () => {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const [x, y] = [12 + c * cw, 12 + r * ch];
        cloth(ctx, x, y, cw, ch, (r + c) % 2 ? '#f1dfb4' : FABRICS[(turn + (c >> 1) + r) % 4]!, Math.floor(next() * 3));
        stitch(ctx, round(x + 4, y + 4, cw - 8, ch - 8, 2), (r + c) % 2 ? TOMATO : CREAM, 1.4);
      }
    }
  });
  badge(ctx, initial(d), W / 2, H / 2, 68, next);
  label(ctx, fullName(d), W / 2, H - 50, W - 100, true);
}

/** 布和纸都是哑光的，只有绣绷和纽扣反光。 */
function faceMask(ctx: CanvasRenderingContext2D, L: Layout, d: CardData) {
  box(ctx, 0, 0, L.w, L.h, 0, mask(0, 0, 255));
  if (failureText(d)) return;
  const { x, y, r } = L.hoop;
  ctx.fillStyle = mask(0, 0, 70);
  ctx.fill(disc(x, y, r + 10));
  for (const [fx, fy, size] of L.flowers) ctx.fill(disc(fx, fy, size * 0.72));
  ctx.fillStyle = mask(0, 0, 190);
  ctx.fill(disc(x, y, r));
}

const build = (L: Layout): Theme => ({
  id: 'craft',
  size: { width: L.w, height: L.h },
  radius: 18,
  material: { holo: 0, roughness: 0.72, emissive: 0, pixelate: 0, scanline: 0 },
  drawFace: (ctx, d) => face(ctx, L, d),
  drawBack: (ctx, d) => back(ctx, L, d),
  drawMask: (ctx, d) => faceMask(ctx, L, d),
});

export const craft: Theme = { ...build(TALL), wide: build(WIDE) };
