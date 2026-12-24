import type { CardData } from '../data/types';
import type { Theme } from '../themes/types';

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
    ctx.fillText('卡片绘制失败', width / 2, height / 2);
  }
  ctx.restore();
}
