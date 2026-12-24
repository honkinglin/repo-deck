import type { CardData, Rarity } from '../../data/types';
import { formatDate, formatNumber } from '../../text/format';
import { graphemes } from '../../text/graphemes';
import { wrapText } from '../../text/wrap';
import { box, fitSize, mask, measure, polygon, random, SANS, text } from '../shared';
import { failureText, fullName } from '../status-text';
import type { Theme } from '../types';

// 水墨手卷：绫边装裱，远山向一侧淡进留白，头像外是一笔飞白圆圈，文字直接写在纸上。
const SERIF = 'Georgia, "Times New Roman", "Songti SC", "Noto Serif CJK SC", serif';
const PAPER = '#f4efe2';
const INK = '#1b1a18';
const DIM = '#655f53';
const CINNABAR = '#a83424';
const GOLD = '#c29a45';

interface Layout {
  w: number;
  h: number;
  /** 头像圆心、半径，以及飞白圆圈的半径 */
  moon: { x: number; y: number; r: number; ring: number };
  /** 山脚线、最高山峰，以及山势到哪里完全淡掉 */
  hills: { base: number; peak: number; fade: number };
  seal: { x: number; y: number; max: number };
  head: { x: number; name: number; w: number; max: number; min: number; owner: number; gems: number };
  desc: { x: number; y: number; w: number; h: number };
  stats: { x: number; rule: number; value: number; label: number; step: number };
  footer: { x: number; right: number; y: number };
  failure: { mark: number; title: number; detail: number; name: number };
  back: { y: number; ring: number; peak: number };
}

const TALL: Layout = {
  w: 320,
  h: 448,
  moon: { x: 128, y: 98, r: 47, ring: 63 },
  hills: { base: 240, peak: 104, fade: 310 },
  seal: { x: 234, y: 200, max: 120 },
  head: { x: 26, name: 264, w: 268, max: 23, min: 15, owner: 281, gems: 277 },
  desc: { x: 26, y: 290, w: 268, h: 76 },
  stats: { x: 26, rule: 372, value: 397, label: 412, step: 92 },
  footer: { x: 26, right: 294, y: 430 },
  failure: { mark: 164, title: 252, detail: 278, name: 412 },
  back: { y: 190, ring: 92, peak: 150 },
};

const WIDE: Layout = {
  w: 480,
  h: 270,
  moon: { x: 106, y: 104, r: 43, ring: 58 },
  hills: { base: 259, peak: 118, fade: 250 },
  seal: { x: 106, y: 214, max: 120 },
  head: { x: 204, name: 48, w: 250, max: 24, min: 15, owner: 66, gems: 62 },
  desc: { x: 204, y: 78, w: 250, h: 82 },
  stats: { x: 204, rule: 170, value: 199, label: 215, step: 86 },
  footer: { x: 204, right: 454, y: 243 },
  failure: { mark: 84, title: 158, detail: 182, name: 243 },
  back: { y: 118, ring: 72, peak: 104 },
};

/** 绫边和宝石用同一个颜色。 */
const RARITY: Record<Rarity, { gems: number; color: string }> = {
  common: { gems: 1, color: '#7d776b' },
  rare: { gems: 2, color: '#2f6485' },
  epic: { gems: 3, color: '#7a4a86' },
  legendary: { gems: 4, color: '#ad7f22' },
};

/** 装裱：绫边、内侧细线、宣纸和纸纤维。 */
function paper(ctx: CanvasRenderingContext2D, L: Layout, d: CardData, next: () => number) {
  const { w: W, h: H } = L;
  box(ctx, 0, 0, W, H, 6, RARITY[d.rarity].color);
  ctx.strokeStyle = 'rgb(255 255 255 / 0.45)';
  ctx.lineWidth = 1;
  ctx.strokeRect(5.5, 5.5, W - 11, H - 11);
  box(ctx, 10, 10, W - 20, H - 20, 1, PAPER);
  for (let i = 0; i < 90; i++) {
    const x = 14 + next() * (W - 54);
    const y = 14 + next() * (H - 28);
    ctx.strokeStyle = `rgb(120 100 60 / ${0.04 + next() * 0.07})`;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 6 + next() * 20, y + next() * 5 - 2.5);
    ctx.stroke();
  }
}

/** 洒金：碎金箔避开文字和头像。卡面和 3D 遮罩用同一个 seed，位置才对得上。 */
function flecks(ctx: CanvasRenderingContext2D, L: Layout, d: CardData, fill: string) {
  const next = random(d.seed ^ 0x601d);
  const { moon, head } = L;
  ctx.fillStyle = fill;
  for (let i = 0; i < 110; i++) {
    const x = 16 + next() * (L.w - 32);
    const y = 16 + next() * (L.h - 32);
    const r = 0.8 + next() ** 3 * 3;
    const turn = next() * 6;
    const sides = 3 + Math.floor(next() * 3);
    if (Math.hypot(x - moon.x, y - moon.y) < moon.ring + 12) continue;
    // 横版的文字在右侧，竖版在下方。
    if ((L.w < L.h || x > head.x - 8) && y > head.name - 26) continue;
    polygon(ctx, x, y, r, sides, turn);
    ctx.fill();
  }
}

/** 一重山：山脊墨浓，往下化进雾里；山势到 fade 处降到底。 */
function hill(ctx: CanvasRenderingContext2D, base: number, fade: number, next: () => number, height: number, ink: number) {
  const phase = [next() * 6, next() * 6, next() * 6];
  const peak = 0.15 + next() * 0.4;
  ctx.beginPath();
  ctx.moveTo(10, base + 1);
  for (let x = 10; x <= fade; x += 2) {
    const t = (x - 10) / (fade - 10);
    const envelope = Math.min(1, (1 - t) * 1.6) * (0.62 + 0.38 * Math.exp(-(((t - peak) / 0.16) ** 2)));
    const wave = 0.8 + 0.13 * Math.sin(t * 11 + phase[0]!) + 0.06 * Math.sin(t * 27 + phase[1]!) + 0.025 * Math.sin(t * 71 + phase[2]!);
    ctx.lineTo(x, base - height * envelope * wave);
  }
  ctx.lineTo(fade, base + 1);
  ctx.closePath();
  const wash = ctx.createLinearGradient(0, base - height, 0, base);
  wash.addColorStop(0, `rgb(27 26 24 / ${ink})`);
  wash.addColorStop(0.55, `rgb(27 26 24 / ${ink * 0.45})`);
  wash.addColorStop(1, 'rgb(27 26 24 / 0)');
  ctx.fillStyle = wash;
  ctx.fill();
}

/** 飞白圆圈：几十根笔毛各画一段弧，越往后墨越干，断得越多。 */
function brushRing(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, next: () => number) {
  const start = next() * Math.PI * 2;
  const sweep = Math.PI * (1.8 + next() * 0.12);
  const steps = 150;
  ctx.lineCap = 'round';
  for (let hair = 0; hair < 44; hair++) {
    const offset = (hair / 43) * 2 - 1;
    const dry = 0.3 + next() * 0.6;
    let down = false;
    ctx.beginPath();
    for (let i = Math.floor(next() * 5), end = steps - next() * 22; i <= end; i++) {
      const t = i / steps;
      // 起笔重，收笔轻。
      const half = radius * 0.13 * (1 - t * 0.55) * Math.min(1, 0.45 + t * 9);
      const a = start + t * sweep;
      const r = radius + offset * half + Math.sin(t * 5) * 1.6;
      // 墨断了会空一段再接上，断口长短不一。
      if (t > dry && next() < (t - dry) * 0.7) {
        down = false;
        i += Math.floor(next() * 9);
      } else if (down) ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      else {
        ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
        down = true;
      }
    }
    ctx.strokeStyle = `rgb(27 26 24 / ${0.55 + next() * 0.4})`;
    ctx.lineWidth = 0.35 + next() * 0.6;
    ctx.stroke();
  }
  ctx.lineCap = 'butt';
}

function range(ctx: CanvasRenderingContext2D, base: number, fade: number, next: () => number, peak: number) {
  hill(ctx, base, fade, next, peak, 0.3);
  hill(ctx, base, fade, next, peak * 0.72, 0.55);
  hill(ctx, base, fade, next, peak * 0.42, 0.95);
}

function painting(ctx: CanvasRenderingContext2D, L: Layout, d: CardData, next: () => number) {
  const { moon, hills } = L;
  flecks(ctx, L, d, GOLD);
  range(ctx, hills.base, hills.fade, next, hills.peak);

  brushRing(ctx, moon.x, moon.y, moon.ring, next);
  ctx.save();
  ctx.beginPath();
  ctx.arc(moon.x, moon.y, moon.r, 0, Math.PI * 2);
  ctx.clip();
  if (d.avatar) ctx.drawImage(d.avatar, moon.x - moon.r, moon.y - moon.r, moon.r * 2, moon.r * 2);
  else {
    ctx.fillStyle = '#ddd5c2';
    ctx.fillRect(moon.x - moon.r, moon.y - moon.r, moon.r * 2, moon.r * 2);
    text(ctx, (graphemes(d.owner)[0] ?? '?').toUpperCase(), moon.x, moon.y + 16, 46, INK, { align: 'center', font: SERIF });
  }
  ctx.restore();

  if (d.language) seal(ctx, L, d.language);
}

/** 朱砂印：写语言名。 */
function seal(ctx: CanvasRenderingContext2D, L: Layout, label: string) {
  ctx.font = `700 12px ${SERIF}`;
  const w = Math.min(ctx.measureText(label).width, L.seal.max) + 16;
  box(ctx, L.seal.x - w / 2, L.seal.y, w, 22, 2, CINNABAR);
  ctx.strokeStyle = 'rgb(244 239 226 / 0.7)';
  ctx.lineWidth = 1;
  ctx.strokeRect(L.seal.x - w / 2 + 2.5, L.seal.y + 2.5, w - 5, 17);
  text(ctx, label, L.seal.x, L.seal.y + 15, 12, PAPER, { weight: 700, align: 'center', maxWidth: L.seal.max, font: SERIF });
}

function gems(ctx: CanvasRenderingContext2D, right: number, y: number, rarity: Rarity, fill: string) {
  ctx.fillStyle = fill;
  for (let i = 0; i < RARITY[rarity].gems; i++) {
    polygon(ctx, right - 6 - i * 14, y, 6, 4);
    ctx.fill();
  }
}

/** 一笔横线，两头尖。 */
function stroke(ctx: CanvasRenderingContext2D, x: number, y: number, w: number) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + w * 0.2, y - 1.8, x + w, y + 0.4);
  ctx.quadraticCurveTo(x + w * 0.3, y + 1.8, x, y);
  ctx.fillStyle = INK;
  ctx.fill();
}

function face(ctx: CanvasRenderingContext2D, L: Layout, d: CardData) {
  const { head, desc, stats, footer, failure: at } = L;
  const next = random(d.seed);
  ctx.textBaseline = 'alphabetic';
  paper(ctx, L, d, next);

  const reason = failureText(d);
  if (reason) {
    const cx = L.w / 2;
    brushRing(ctx, cx, at.mark, 34, next);
    text(ctx, '?', cx, at.mark + 14, 40, INK, { align: 'center', font: SERIF });
    text(ctx, reason.title, cx, at.title, 19, INK, { weight: 700, align: 'center', maxWidth: L.w - 60, font: SERIF });
    ctx.font = `400 13px ${SANS}`;
    wrapText(measure(ctx), reason.detail, L.w - 64, 3).forEach((line, i) => text(ctx, line, cx, at.detail + i * 19, 13, DIM, { align: 'center' }));
    text(ctx, fullName(d), cx, at.name, 12, DIM, { align: 'center', maxWidth: L.w - 60 });
    return;
  }

  painting(ctx, L, d, next);
  text(ctx, d.name, head.x, head.name, fitSize(ctx, d.name, head, SERIF), INK, { weight: 700, maxWidth: head.w, font: SERIF });
  text(ctx, d.owner, head.x, head.owner, 12, DIM, { maxWidth: head.w - 70, font: SERIF });
  gems(ctx, head.x + head.w, head.gems, d.rarity, RARITY[d.rarity].color);

  ctx.font = `400 14px ${SERIF}`;
  const lines = wrapText(measure(ctx), d.description ?? 'No description yet.', desc.w, 4);
  const top = desc.y + (desc.h - lines.length * 19) / 2 + 14;
  lines.forEach((line, i) => text(ctx, line, desc.x, top + i * 19, 14, d.description ? INK : DIM, { font: SERIF }));

  stroke(ctx, stats.x, stats.rule, desc.w);
  ([[d.stars, 'Stars'], [d.forks, 'Forks'], [d.openIssues, 'Issues + PRs']] as const).forEach(([value, label], i) => {
    const x = stats.x + i * stats.step;
    text(ctx, formatNumber(value), x, stats.value, 21, INK, { weight: 700, font: SERIF });
    text(ctx, label, x, stats.label, 12, DIM, { font: SERIF });
  });

  text(ctx, `${d.license ?? 'No license info'} · Updated ${formatDate(d.pushedAt)}`, footer.x, footer.y, 10, DIM, { maxWidth: 200 });
  if (d.status === 'stale') text(ctx, 'Cached', footer.right, footer.y, 10, CINNABAR, { align: 'right' });
}

/** 卡背：满幅远山，一个大圆圈，正中盖首字母印。 */
function back(ctx: CanvasRenderingContext2D, L: Layout, d: CardData) {
  const next = random(d.seed);
  const cx = L.w / 2;
  const { y, ring, peak } = L.back;
  ctx.textBaseline = 'alphabetic';
  paper(ctx, L, d, next);
  range(ctx, L.h - 11, L.w - 10, next, peak);
  brushRing(ctx, cx, y, ring, next);
  const side = ring * 0.72;
  box(ctx, cx - side / 2, y - side / 2, side, side, 4, CINNABAR);
  ctx.strokeStyle = PAPER;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(cx - side / 2 + 4, y - side / 2 + 4, side - 8, side - 8);
  text(ctx, (graphemes(d.name || d.owner)[0] ?? '?').toUpperCase(), cx, y + side * 0.22, side * 0.62, PAPER, { weight: 700, align: 'center', font: SERIF });
  // 名字垫一条纸色，压在山上也看得清。
  const label = fullName(d);
  ctx.font = `400 12px ${SERIF}`;
  const w = Math.min(ctx.measureText(label).width, L.w - 72) + 20;
  box(ctx, cx - w / 2, L.h - 45, w, 21, 1, PAPER);
  text(ctx, label, cx, L.h - 30, 12, INK, { align: 'center', maxWidth: L.w - 72, font: SERIF });
}

// 纸面完全哑光，绫边略有光泽；R 通道标出金箔，转动时一片片闪。
function faceMask(ctx: CanvasRenderingContext2D, L: Layout, d: CardData) {
  ctx.fillStyle = mask(0, 0, 130);
  ctx.fillRect(0, 0, L.w, L.h);
  box(ctx, 10, 10, L.w - 20, L.h - 20, 1, mask(0, 0, 255));
  if (failureText(d)) return;
  flecks(ctx, L, d, mask(255, 0, 60));
  gems(ctx, L.head.x + L.head.w, L.head.gems, d.rarity, mask(0, 0, 60));
}

const build = (L: Layout): Theme => ({
  id: 'ink',
  size: { width: L.w, height: L.h },
  radius: 6,
  material: { holo: 0, roughness: 0.75, emissive: 0, pixelate: 0, scanline: 0, glitter: 1 },
  drawFace: (ctx, d) => face(ctx, L, d),
  drawBack: (ctx, d) => back(ctx, L, d),
  drawMask: (ctx, d) => faceMask(ctx, L, d),
});

export const ink: Theme = { ...build(TALL), wide: build(WIDE) };
