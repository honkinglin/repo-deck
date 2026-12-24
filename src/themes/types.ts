import type { CardData } from '../data/types';

/** M3 定稿前接口不稳定。drawMask、drawBack、material 在 M2 加。 */
export interface Theme {
  id: string;
  /** 逻辑像素 */
  size: { width: number; height: number };
  drawFace(ctx: CanvasRenderingContext2D, d: CardData): void;
}
