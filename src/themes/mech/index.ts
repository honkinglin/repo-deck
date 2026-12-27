import type { CardData, Rarity } from '../../data/types';
import { formatDate, formatNumber } from '../../text/format';
import { graphemes } from '../../text/graphemes';
import { wrapText } from '../../text/wrap';
import { box, fitSize, mask, measure, polygon, random, SANS, text } from '../shared';
import { failureText, fullName } from '../status-text';
import type { Theme } from '../types';

// 机甲工业：左右对称的装甲板围着六边形反应堆，板上有铆钉、散热口和掉漆。数值是带刻度灯的仪表。

const DIN = `"DIN Alternate", Bahnschrift, "Roboto Condensed", ${SANS}`;

interface Layout {
  w: number;
  h: number;
  /** 装甲区的右边和下边 */
  art: [number, number];
  core: { x: number; y: number; r: number };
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
  art: [311, 220],
  core: { x: 160, y: 112, r: 52 },
  tag: { x: 20, y: 190, max: 170 },
  head: { x: 24, name: 261, w: 272, max: 27, min: 16, owner: 279, gems: 275 },
  desc: { x: 24, y: 286, w: 272, h: 74 },
  stats: { x: 24, y: 367, w: 272, h: 47 },
  footer: { x: 24, right: 296, y: 429 },
  failure: { y: 130, title: 252, detail: 278 },
};

const WIDE: Layout = {
  w: 480,
  h: 270,
  art: [205, 261],
  core: { x: 107, y: 120, r: 48 },
  tag: { x: 20, y: 228, max: 120 },
  head: { x: 230, name: 49, w: 228, max: 27, min: 16, owner: 68, gems: 64 },
  desc: { x: 230, y: 77, w: 228, h: 80 },
  stats: { x: 228, y: 170, w: 232, h: 50 },
  footer: { x: 230, right: 458, y: 243 },
  failure: { y: 84, title: 170, detail: 194 },
};

const IRON = '#2c2829';
const BONE = '#ebe7e1';
const STEEL = '#8f8a88';
const SOFT = '#625a59';
const SIGNAL = '#ff7d33';

/** 涂装：主色和辅色 */
const PAINT = [
  ['#e5703c', BONE],
  ['#c7a5a3', '#46707f'],
  ['#6f95b0', BONE],
  ['#8f9c68', '#e3b13c'],
  ['#dcd7d0', '#e5703c'],
] as const;

const RARITY: Record<Rarity, { gems: number; color: string }> = {
  common: { gems: 1, color: '#8d9093' },
  rare: { gems: 2, color: '#3b82c9' },
  epic: { gems: 3, color: '#9150c4' },
  legendary: { gems: 4, color: '#e39a1c' },
};

type Point = readonly [number, number];

const shape = (points: readonly Point[]) => new Path2D(`M${points.join('L')}z`);

/** 切角的矩形 */
const chamfer = (x: number, y: number, w: number, h: number, c: number) =>
  shape([[x + c, y], [x + w - c, y], [x + w, y + c], [x + w, y + h - c], [x + w - c, y + h], [x + c, y + h], [x, y + h - c], [x, y + c]]);

/** 尖角朝上的六边形 */
const hex = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number) => polygon(ctx, x, y, r, 6, Math.PI / 6);

function bolt(ctx: CanvasRenderingContext2D, x: number, y: number, r = 2.6) {
  box(ctx, x - r, y - r + 0.8, r * 2, r * 2, r, 'rgb(0 0 0 / .4)');
  box(ctx, x - r, y - r, r * 2, r * 2, r, STEEL);
  box(ctx, x - r * 0.7, y - 0.5, r * 1.4, 1, 0, IRON);
}

/** 警示斜纹 */
function hazard(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
  ctx.beginPath();
  for (let i = -w - h; i < w; i += 14) {
    ctx.moveTo(x + i, y + w + h);
    ctx.lineTo(x + i + w + h, y);
  }
  ctx.lineWidth = 5;
  ctx.strokeStyle = IRON;
  ctx.stroke();
  ctx.restore();
}

/** 一块装甲板：上沿受光、下沿背光，边角掉漆露出铁色。 */
function plate(ctx: CanvasRenderingContext2D, points: readonly Point[], color: string, next: () => number, wear = 7) {
  const path = shape(points);
  ctx.save();
  ctx.translate(0, 3);
  ctx.fillStyle = 'rgb(0 0 0 / .35)';
  ctx.fill(path);
  ctx.translate(0, -3);
  ctx.fillStyle = color;
  ctx.fill(path);
  ctx.clip(path);
  const ys = points.map((p) => p[1]);
  const light = ctx.createLinearGradient(0, Math.min(...ys), 0, Math.max(...ys));
  light.addColorStop(0, 'rgb(255 255 255 / .2)');
  light.addColorStop(1, 'rgb(0 0 0 / .14)');
  ctx.fillStyle = light;
  ctx.fill(path);
  ctx.lineWidth = 3;
  for (const [dy, tone] of [[-1.2, 'rgb(0 0 0 / .32)'], [1.2, 'rgb(255 255 255 / .5)']] as const) {
    ctx.translate(0, dy);
    ctx.strokeStyle = tone;
    ctx.stroke(path);
    ctx.translate(0, -dy);
  }
  for (let i = 0; i < wear; i++) {
    const at = Math.floor(next() * points.length);
    const [a, b] = [points[at]!, points[(at + 1) % points.length]!];
    const t = next();
    const [x, y, size] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 1 + next() * 2.4];
    const chip = shape(Array.from({ length: 7 }, (_, k) => {
      const reach = size * (0.5 + next() * 0.8);
      return [x + Math.cos(k * 0.9) * reach * 1.4, y + Math.sin(k * 0.9) * reach] as const;
    }));
    ctx.fillStyle = 'rgb(255 255 255 / .55)';
    ctx.translate(0, 1);
    ctx.fill(chip);
    ctx.translate(0, -1);
    ctx.fillStyle = '#5a5352';
    ctx.fill(chip);
  }
  ctx.restore();
}

const initial = (d: CardData) => (graphemes(d.name || d.owner)[0] ?? '?').toUpperCase();

/** 六边形反应堆：外圈六道灯，里面是头像。没有头像时亮着首字母。 */
function reactor(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, value: string, avatar: ImageBitmap | null) {
  for (const [grow, color] of [[15, '#171415'], [12, '#575152'], [10, IRON]] as const) {
    hex(ctx, x, y, r + grow);
    ctx.fillStyle = color;
    ctx.fill();
  }
  lamps(ctx, x, y, r, SIGNAL);
  ctx.save();
  hex(ctx, x, y, r);
  ctx.clip();
  box(ctx, x - r, y - r, r * 2, r * 2, 0, '#171415');
  if (avatar) ctx.drawImage(avatar, x - r, y - r, r * 2, r * 2);
  else text(ctx, value, x, y + r * 0.4, r * 1.15, SIGNAL, { weight: 700, align: 'center', font: DIN });
  ctx.restore();
}

/** 反应堆每条边上的一道灯 */
function lamps(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  hex(ctx, x, y, r + 5);
  ctx.save();
  ctx.setLineDash([(r + 5) * 0.5]);
  ctx.lineDashOffset = -(r + 5) * 0.25;
  ctx.lineWidth = 3;
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.restore();
}

/** 围着反应堆的六块装甲板，左右对称。范围从 9 到 right、bottom。 */
function armour(ctx: CanvasRenderingContext2D, d: CardData, at: Layout['core'], right: number, bottom: number) {
  const next = random(d.seed);
  const { x, y, r } = at;
  const [main, second] = PAINT[Math.floor(next() * PAINT.length)]!;
  box(ctx, 9, 9, right - 9, bottom - 9, 0, '#171415');
  // 板缝里透出的光
  const glow = ctx.createRadialGradient(x, y, r, x, y, r * 2.6);
  glow.addColorStop(0, SIGNAL);
  glow.addColorStop(1, 'rgb(255 125 51 / 0)');
  box(ctx, 9, 9, right - 9, bottom - 9, 0, glow);

  const half = right - x;
  const open = r + 19;
  const side = open * 0.866;
  const split = (next() - 0.4) * r * 0.5;
  const flip = next() < 0.5;
  for (const v of [-1, 1]) {
    const reach = v < 0 ? y - 9 : bottom - y;
    const k = 13 + next() * 15;
    const slope = open - k * 0.577;
    const inner = split + v * 1.5;
    const style = next();
    const seed = next() * 1e6;
    for (const s of [-1, 1]) {
      const put = (points: readonly Point[]) => points.map(([px, py]) => [x + s * px, y + v * py] as const);
      const wear = random(seed + s);
      plate(ctx, put([[k + 1.5, reach], [half, reach], [half, v * inner], [side, v * inner], [side, open / 2], [k + 1.5, slope]]), main, wear, 9);
      // 叠在上面的小板，再加散热口或斜纹
      const [from, to] = [side + 7, half - 7];
      const [low, high] = [open / 2 + 6, reach - 8];
      const cut = Math.min(14, (high - low) / 2);
      if ((v < 0) === flip) plate(ctx, put([[from - 12, high], [to, high], [to, low + cut], [to - cut, low], [from, low]]), second, wear, 4);
      ctx.save();
      ctx.clip(shape(put([[k + 6, reach], [half, reach], [half, v * inner], [side, v * inner], [side, open / 2], [k + 6, slope + 6]])));
      // 竖版下面两块板太矮，还要放语言牌，就不加了。
      const plain = v > 0 && reach < 110;
      if (!plain && style < 0.5) {
        for (let i = 0; i < 4; i++) {
          const top = y + v * (low + 10 + i * 8) - 2;
          const left = s > 0 ? x + from + 5 : x - to + 5;
          box(ctx, left, top, to - from - 10, 4, 2, '#171415');
          box(ctx, left, top + 4, to - from - 10, 1, 0, 'rgb(255 255 255 / .4)');
        }
      } else if (!plain) hazard(ctx, s > 0 ? x + from + 4 : x - to + 4, y + v * (low + high) / 2 - 6, to - from - 8, 12, (v < 0) === flip ? main : second);
      ctx.restore();
      for (const [px, py] of put([[half - 13, reach - 14], [half - 9, v * inner + 9], [k + 9, reach - 9]])) bolt(ctx, px, py);
    }
    const put = (points: readonly Point[]) => points.map(([px, py]) => [x + px, y + v * py] as const);
    plate(ctx, put([[-k + 1.5, reach], [k - 1.5, reach], [k - 1.5, slope + 1], [0, open], [1.5 - k, slope + 1]]), second, next, 4);
  }
  reactor(ctx, x, y, r, initial(d), d.avatar);
}

/** 稀有度颜色的金属框，四角切掉并上螺栓。inside 画框里的内容。 */
function frame(ctx: CanvasRenderingContext2D, L: Layout, d: CardData, inside: () => void) {
  const { w, h } = L;
  ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round';
  const hole = chamfer(9, 9, w - 18, h - 18, 13);
  const metal = ctx.createLinearGradient(0, 0, w, h);
  for (let i = 0; i <= 6; i++) metal.addColorStop(i / 6, i % 2 ? 'rgb(255 255 255 / .3)' : 'rgb(0 0 0 / .12)');
  box(ctx, 0, 0, w, h, 8, RARITY[d.rarity].color);
  box(ctx, 0, 0, w, h, 8, metal);
  ctx.save();
  ctx.clip(hole);
  inside();
  ctx.restore();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = IRON;
  ctx.stroke(hole);
  for (const x of [9, w - 9]) for (const y of [9, h - 9]) bolt(ctx, x, y, 3.2);
}

/** 骨白色的底板，带细密的拉丝。 */
function bone(ctx: CanvasRenderingContext2D, L: Layout) {
  box(ctx, 0, 0, L.w, L.h, 0, BONE);
  const next = random(11);
  for (let y = 0; y < L.h; y += 1.5) box(ctx, 0, y, L.w, 0.8, 0, `rgb(70 50 40 / ${next() * 0.05})`);
}

/** 稀有度：一排六角宝石 */
function gems(ctx: CanvasRenderingContext2D, right: number, y: number, rarity: Rarity) {
  for (let i = 0; i < RARITY[rarity].gems; i++) {
    for (const [r, color] of [[8, IRON], [5.8, RARITY[rarity].color]] as const) {
      hex(ctx, right - 7 - i * 17, y, r);
      ctx.fillStyle = color;
      ctx.fill();
    }
  }
}

/** 三个仪表的位置，以及亮几格灯（按数量级，最多 8 格）。 */
const meters = ({ stats: { x, y, w, h } }: Layout, d: CardData) => {
  const width = (w - 8) / 3;
  return ([[d.stars, 'Stars'], [d.forks, 'Forks'], [d.openIssues, 'Issues + PRs']] as const).map(([value, name], i) => ({
    value, name, x: x + i * (width + 4), y, w: width, h, lit: Math.min(8, Math.ceil(Math.log10((value ?? 0) + 1) * 1.4)),
  }));
};

function lights(ctx: CanvasRenderingContext2D, m: ReturnType<typeof meters>[number], on: string, off: string) {
  const step = (m.w - 12) / 8;
  for (let i = 0; i < 8; i++) box(ctx, m.x + 6 + i * step, m.y + m.h - 9, step - 2, 4, 0, i < m.lit ? on : off);
}

function face(ctx: CanvasRenderingContext2D, L: Layout, d: CardData) {
  const { w: W, h: H, head, desc, footer, failure: at } = L;
  const [right, bottom] = L.art;
  const reason = failureText(d);
  frame(ctx, L, d, () => {
    bone(ctx, L);
    if (reason) {
      for (const y of [9, H - 19]) hazard(ctx, 0, y, W, 10, SIGNAL);
      return;
    }
    armour(ctx, d, L.core, right, bottom);
    if (W > H) hazard(ctx, right, 0, 9, H, SIGNAL);
    else hazard(ctx, 0, bottom, W, 9, SIGNAL);
  });

  if (reason) {
    reactor(ctx, W / 2, at.y, 38, '?', null);
    text(ctx, reason.title, W / 2, at.title, 21, IRON, { weight: 700, align: 'center', maxWidth: W - 48, font: DIN });
    ctx.font = `400 13px ${SANS}`;
    wrapText(measure(ctx), reason.detail, W - 64, 3).forEach((line, i) => text(ctx, line, W / 2, at.detail + i * 19, 13, IRON, { align: 'center' }));
    text(ctx, fullName(d), W / 2, H - 28, 12, SOFT, { weight: 600, align: 'center', maxWidth: W - 48 });
    return;
  }

  if (d.language) label(ctx, d.language, L.tag.x, L.tag.y, L.tag.max);
  text(ctx, d.name, head.x, head.name, fitSize(ctx, d.name, head, DIN), IRON, { weight: 700, maxWidth: head.w, font: DIN });
  text(ctx, d.owner, head.x, head.owner, 12, SOFT, { weight: 500, maxWidth: head.w - 76 });
  gems(ctx, head.x + head.w, head.gems, d.rarity);

  ctx.font = `400 13px ${SANS}`;
  const lines = wrapText(measure(ctx), d.description ?? 'No description yet.', desc.w, 4);
  const top = desc.y + (desc.h - lines.length * 18) / 2 + 13;
  lines.forEach((line, i) => text(ctx, line, desc.x, top + i * 18, 13, IRON));

  for (const m of meters(L, d)) {
    ctx.fillStyle = IRON;
    ctx.fill(chamfer(m.x, m.y, m.w, m.h, 5));
    text(ctx, formatNumber(m.value), m.x + 6, m.y + 19, 18, '#fff', { weight: 700, font: DIN });
    text(ctx, m.name, m.x + 6, m.y + 32, 10.5, '#d8d1cc', { weight: 500, maxWidth: m.w - 7 });
    lights(ctx, m, SIGNAL, '#565050');
  }

  text(ctx, `${d.license ?? 'No license info'} · Updated ${formatDate(d.pushedAt)}`, footer.x, footer.y, 10, SOFT, { maxWidth: 200 });
  if (d.status === 'stale') text(ctx, 'Cached', footer.right, footer.y, 10, IRON, { weight: 700, align: 'right' });
}

/** 铆在装甲上的铁牌。center 为真时 x 是中点。 */
function label(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, max: number, center = false) {
  ctx.font = `700 13px ${DIN}`;
  const w = Math.min(ctx.measureText(value).width, max) + 34;
  if (center) x -= w / 2;
  ctx.fillStyle = IRON;
  ctx.fill(chamfer(x, y, w, 24, 5));
  bolt(ctx, x + 9, y + 12);
  bolt(ctx, x + w - 9, y + 12);
  text(ctx, value, x + w / 2, y + 16.7, 13, BONE, { weight: 700, align: 'center', maxWidth: max, font: DIN });
}

/** 卡背：整面装甲，正中的反应堆亮着首字母。 */
function back(ctx: CanvasRenderingContext2D, L: Layout, d: CardData) {
  const { w: W, h: H } = L;
  frame(ctx, L, d, () => armour(ctx, { ...d, avatar: null }, { x: W / 2, y: H / 2, r: 54 }, W - 9, H - 9));
  label(ctx, fullName(d), W / 2, H - 46, W - 90, true);
}

/** 金属反光，灯自发光，骨白底板偏哑光。 */
function faceMask(ctx: CanvasRenderingContext2D, L: Layout, d: CardData) {
  box(ctx, 0, 0, L.w, L.h, 0, mask(0, 0, 90));
  if (failureText(d)) return;
  const [right, bottom] = L.art;
  const matte = mask(0, 0, 190);
  if (L.w > L.h) box(ctx, right, 9, L.w - right - 9, L.h - 18, 0, matte);
  else box(ctx, 9, bottom, L.w - 18, L.h - bottom - 9, 0, matte);
  const { x, y, r } = L.core;
  lamps(ctx, x, y, r, mask(0, 255, 90));
  for (const m of meters(L, d)) lights(ctx, m, mask(0, 255, 90), matte);
}

const build = (L: Layout): Theme => ({
  id: 'mech',
  size: { width: L.w, height: L.h },
  radius: 8,
  material: { holo: 0, roughness: 0.8, emissive: 0.6, pixelate: 0, scanline: 0 },
  drawFace: (ctx, d) => face(ctx, L, d),
  drawBack: (ctx, d) => back(ctx, L, d),
  drawMask: (ctx, d) => faceMask(ctx, L, d),
});

export const mech: Theme = { ...build(TALL), wide: build(WIDE) };
