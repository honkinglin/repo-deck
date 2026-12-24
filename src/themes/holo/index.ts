import type { CardData, Rarity } from '../../data/types';
import { formatDate, formatNumber } from '../../text/format';
import { graphemes } from '../../text/graphemes';
import { truncate, wrapText } from '../../text/wrap';
import { box, fitSize, mask, measure, random, SANS, text } from '../shared';
import { failureText, fullName } from '../status-text';
import type { Theme } from '../types';

/** 竖版和横版只是摆放位置不同，画法共用。坐标都是逻辑像素。 */
interface Layout {
  w: number;
  h: number;
  /** 画面区，头像在正中，avatar 是头像半径 */
  art: { x: number; y: number; w: number; h: number; avatar: number };
  /** 最右一颗宝石的中心 */
  gem: { x: number; y: number };
  /** 仓库名放不下时，字号从 max 逐级缩到 min，还不行才截断 */
  name: { x: number; y: number; w: number; max: number; min: number };
  owner: { y: number; w: number };
  /** 描述框，middle 表示文字少时垂直居中 */
  desc: { x: number; y: number; w: number; h: number; middle: boolean };
  /** 三个数据格：step 是间隔，label、value 是文字基线离格顶的距离 */
  stats: { x: number; y: number; w: number; h: number; step: number; label: number; value: number; size: number };
  footer: { x: number; y: number; w: number };
  /** 提示卡各行文字的基线 */
  failure: { mark: number; size: number; title: number; detail: number; name: number };
  /** 卡背星盘的最小半径和间隔 */
  rings: { first: number; step: number };
}

const TALL: Layout = {
  w: 320,
  h: 448,
  art: { x: 20, y: 66, w: 280, h: 180, avatar: 52 },
  gem: { x: 294, y: 29 },
  name: { x: 20, y: 36, w: 200, max: 20, min: 20 },
  owner: { y: 54, w: 200 },
  desc: { x: 20, y: 254, w: 280, h: 78, middle: false },
  stats: { x: 20, y: 340, w: 90, h: 62, step: 95, label: 20, value: 48, size: 22 },
  footer: { x: 20, y: 424, w: 210 },
  failure: { mark: 180, size: 96, title: 232, detail: 262, name: 412 },
  rings: { first: 36, step: 24 },
};

const WIDE: Layout = {
  w: 480,
  h: 270,
  art: { x: 20, y: 20, w: 150, h: 230, avatar: 50 },
  gem: { x: 455, y: 56 },
  name: { x: 186, y: 42, w: 274, max: 22, min: 15 },
  owner: { y: 61, w: 200 },
  desc: { x: 186, y: 74, w: 274, h: 78, middle: true },
  stats: { x: 186, y: 160, w: 88, h: 56, step: 93, label: 19, value: 44, size: 20 },
  footer: { x: 186, y: 242, w: 220 },
  failure: { mark: 102, size: 72, title: 142, detail: 168, name: 244 },
  rings: { first: 28, step: 16 },
};

const RARITY: Record<Rarity, { gems: number; colors: [string, string] }> = {
  common: { gems: 1, colors: ['#8b93a7', '#d4d9e6'] },
  rare: { gems: 2, colors: ['#2f7de1', '#7fe3ff'] },
  epic: { gems: 3, colors: ['#8a3ffc', '#ff8ad8'] },
  legendary: { gems: 4, colors: ['#e8890c', '#ffe680'] },
};

function frame(ctx: CanvasRenderingContext2D, L: Layout, d: CardData) {
  const { w: W, h: H } = L;
  const [dark, light] = RARITY[d.rarity].colors;
  const edge = ctx.createLinearGradient(0, 0, W, H);
  edge.addColorStop(0, light);
  edge.addColorStop(0.5, dark);
  edge.addColorStop(1, light);
  box(ctx, 0, 0, W, H, 18, edge);
  box(ctx, 8, 8, W - 16, H - 16, 12, '#151830');
}

function gemPaths(ctx: CanvasRenderingContext2D, L: Layout, rarity: Rarity, fill: string) {
  for (let i = 0; i < RARITY[rarity].gems; i++) {
    const x = L.gem.x - i * 13;
    const y = L.gem.y;
    ctx.beginPath();
    ctx.moveTo(x, y - 7);
    ctx.lineTo(x + 5, y);
    ctx.lineTo(x, y + 7);
    ctx.lineTo(x - 5, y);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }
}

function art(ctx: CanvasRenderingContext2D, L: Layout, d: CardData) {
  const { x, y, w, h, avatar: r } = L.art;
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
  ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
  ctx.fillStyle = 'rgb(255 255 255 / 0.85)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  if (d.avatar) {
    ctx.drawImage(d.avatar, cx - r, cy - r, r * 2, r * 2);
  } else {
    ctx.fillStyle = `hsl(${hue} 45% 35%)`;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.textBaseline = 'middle';
    text(ctx, (graphemes(d.owner)[0] ?? '?').toUpperCase(), cx, cy + 2, r, '#fff', { weight: 700, align: 'center' });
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

function stats(ctx: CanvasRenderingContext2D, L: Layout, d: CardData) {
  const s = L.stats;
  const columns = [
    ['★ Stars', d.stars],
    ['⑂ Forks', d.forks],
    ['Issues + PRs', d.openIssues],
  ] as const;
  columns.forEach(([label, value], i) => {
    const x = s.x + i * s.step;
    const center = x + s.w / 2;
    box(ctx, x, s.y, s.w, s.h, 8, 'rgb(255 255 255 / 0.08)');
    text(ctx, label, center, s.y + s.label, 11, '#aab1d6', { align: 'center' });
    text(ctx, formatNumber(value), center, s.y + s.value, s.size, '#fff', { weight: 700, align: 'center' });
  });
}

function failure(ctx: CanvasRenderingContext2D, L: Layout, d: CardData, reason: { title: string; detail: string }) {
  const { w: W, h: H, failure: at } = L;
  box(ctx, 8, 8, W - 16, H - 16, 12, '#151830');
  text(ctx, '?', W / 2, at.mark, at.size, '#4b5285', { weight: 800, align: 'center' });
  text(ctx, reason.title, W / 2, at.title, 18, '#fff', { weight: 700, align: 'center', maxWidth: W - 48 });
  ctx.font = `400 13px ${SANS}`;
  wrapText(measure(ctx), reason.detail, W - 64, 3).forEach((line, i) =>
    text(ctx, line, W / 2, at.detail + i * 20, 13, '#aab1d6', { align: 'center' }),
  );
  text(ctx, fullName(d), W / 2, at.name, 12, '#aab1d6', { align: 'center', maxWidth: W - 48 });
}

/** 卡背：由 seed 生成的星盘。 */
function back(ctx: CanvasRenderingContext2D, L: Layout, d: CardData) {
  const { w: W, h: H } = L;
  ctx.textBaseline = 'alphabetic';
  frame(ctx, L, d);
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
    const radius = L.rings.first + ring * L.rings.step;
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
  text(ctx, fullName(d), cx, L.failure.name, 12, '#aab1d6', { align: 'center', maxWidth: W - 48 });
}

function faceMask(ctx: CanvasRenderingContext2D, L: Layout, d: CardData) {
  const { w: W, h: H, art: a, desc, stats: s } = L;
  ctx.fillStyle = mask(255, 0, 50);
  ctx.fillRect(0, 0, W, H);
  box(ctx, 8, 8, W - 16, H - 16, 12, mask(70, 0, 170));
  if (failureText(d)) return;
  box(ctx, a.x, a.y, a.w, a.h, 8, mask(230, 0, 80));
  const ring = a.avatar + 4;
  box(ctx, a.x + a.w / 2 - ring, a.y + a.h / 2 - ring, ring * 2, ring * 2, ring, mask(60, 0, 120));
  box(ctx, desc.x, desc.y, desc.w, desc.h, 8, mask(14, 0, 240));
  for (let i = 0; i < 3; i++) box(ctx, s.x + i * s.step, s.y, s.w, s.h, 8, mask(30, 0, 220));
  gemPaths(ctx, L, d.rarity, mask(200, 200, 60));
}

function face(ctx: CanvasRenderingContext2D, L: Layout, d: CardData) {
  ctx.textBaseline = 'alphabetic';
  frame(ctx, L, d);
  const reason = failureText(d);
  if (reason) return failure(ctx, L, d, reason);

  const { name, owner, desc, footer } = L;
  text(ctx, d.name, name.x, name.y, fitSize(ctx, d.name, name), '#fff', { weight: 700, maxWidth: name.w });
  text(ctx, d.owner, name.x, owner.y, 12, '#aab1d6', { maxWidth: owner.w });
  gemPaths(ctx, L, d.rarity, RARITY[d.rarity].colors[1]);
  art(ctx, L, d);

  box(ctx, desc.x, desc.y, desc.w, desc.h, 8, '#f2f0fa');
  ctx.font = `400 13px ${SANS}`;
  const lines = wrapText(measure(ctx), d.description ?? 'No description yet.', desc.w - 20, 4);
  const top = desc.y + (desc.middle ? (desc.h - lines.length * 17) / 2 + 13 : 18);
  lines.forEach((line, i) => text(ctx, line, desc.x + 10, top + i * 17, 13, d.description ? '#1c1f38' : '#6b6f8a'));

  stats(ctx, L, d);

  text(ctx, `${d.license ?? 'No license info'} · Updated ${formatDate(d.pushedAt)}`, footer.x, footer.y, 10, '#aab1d6', {
    maxWidth: footer.w,
  });
  if (d.status === 'stale') text(ctx, 'Cached', L.w - 20, footer.y, 10, '#ffd27f', { align: 'right' });
}

const build = (L: Layout): Theme => ({
  id: 'holo',
  size: { width: L.w, height: L.h },
  radius: 18,
  material: { holo: 0.8, roughness: 0.7, emissive: 0.5, pixelate: 0, scanline: 0 },
  drawFace: (ctx, d) => face(ctx, L, d),
  drawBack: (ctx, d) => back(ctx, L, d),
  drawMask: (ctx, d) => faceMask(ctx, L, d),
});

export const holo: Theme = { ...build(TALL), wide: build(WIDE) };
