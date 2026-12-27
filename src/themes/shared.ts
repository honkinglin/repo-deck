/** 主题共用的绘制小工具。 */
import { truncate } from '../text/wrap';

/** mulberry32：同一个 seed 画出同一张图案。 */
export function random(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const SANS = 'system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';

export const measure = (ctx: CanvasRenderingContext2D) => (text: string) => ctx.measureText(text).width;

export function box(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

export function text(
  ctx: CanvasRenderingContext2D,
  value: string,
  x: number,
  y: number,
  size: number,
  color: string,
  options: { weight?: number; align?: CanvasTextAlign; maxWidth?: number; font?: string } = {},
) {
  ctx.font = `${options.weight ?? 400} ${size}px ${options.font ?? SANS}`;
  ctx.fillStyle = color;
  ctx.textAlign = options.align ?? 'left';
  ctx.fillText(options.maxWidth ? truncate(measure(ctx), value, options.maxWidth) : value, x, y);
}

/** 从 max 逐级缩小字号，直到放得下或到 min 为止。weight 要和实际画的一致，否则量不准。 */
export function fitSize(ctx: CanvasRenderingContext2D, value: string, at: { w: number; max: number; min: number }, font = SANS, weight = 700): number {
  let size = at.max;
  for (; size > at.min; size--) {
    ctx.font = `${weight} ${size}px ${font}`;
    if (ctx.measureText(value).width <= at.w) break;
  }
  return size;
}

/** 正多边形路径。 */
export function polygon(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number, sides: number, turn = 0) {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = turn + (i / sides) * Math.PI * 2;
    ctx.lineTo(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius);
  }
  ctx.closePath();
}

/** 遮罩颜色：R 镭射或碎金，G 自发光，B 粗糙度。 */
export const mask = (holo: number, glow: number, rough: number) => `rgb(${holo} ${glow} ${rough})`;
