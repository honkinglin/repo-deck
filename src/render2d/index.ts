import type { CardData } from '../data/types';
import type { Theme } from '../themes/types';

/** 按主题尺寸准备画布，再交给 draw。3D 版用它画卡背和遮罩。 */
export function paint(theme: Theme, scale: number, draw: (ctx: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(theme.size.width * scale);
  canvas.height = Math.round(theme.size.height * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(canvas.width / theme.size.width, 0, 0, canvas.height / theme.size.height, 0, 0);
  try {
    draw(ctx);
  } catch (error) {
    console.warn('[repo-deck] 主题绘制失败', error);
  }
  return canvas;
}

/** 把卡面画到 canvas 上。3D 版和导出图片用的是同一张卡面。 */
export function renderCard(canvas: HTMLCanvasElement, theme: Theme, data: CardData, scale: number): void {
  const { width, height } = theme.size;
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  ctx.save();
  try {
    theme.drawFace(ctx, data);
  } catch (error) {
    console.warn('[repo-deck] 主题绘制失败', error);
    ctx.restore();
    ctx.save();
    ctx.fillStyle = '#151830';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#fff';
    ctx.font = '16px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Could not draw this card', width / 2, height / 2);
  }
  ctx.restore();
}
