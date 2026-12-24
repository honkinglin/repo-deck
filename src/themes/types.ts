import type { CardData } from '../data/types';

/** 3D 版的材质参数。渲染器只认这些数字，不认主题。 */
export interface Material {
  /** 镭射强度 0..1，再乘以遮罩的 R 通道 */
  holo: number;
  /** 整体粗糙度 0..1，再乘以遮罩的 B 通道 */
  roughness: number;
  /** 自发光强度，乘以遮罩的 G 通道 */
  emissive: number;
  /** 像素块边长（逻辑像素），0 表示不像素化 */
  pixelate: number;
  /** 扫描线强度 0..1 */
  scanline: number;
  /** 碎金闪光强度 0..1，乘以遮罩的 R 通道。不写就是没有 */
  glitter?: number;
}

/** M3 定稿前接口不稳定。 */
export interface Theme {
  id: string;
  /** 逻辑像素 */
  size: { width: number; height: number };
  /** 圆角半径（逻辑像素），3D 版按它生成网格 */
  radius: number;
  material: Material;
  drawFace(ctx: CanvasRenderingContext2D, d: CardData): void;
  /** 卡背，同样按 size 画 */
  drawBack(ctx: CanvasRenderingContext2D, d: CardData): void;
  /** 特效遮罩：R 镭射或碎金，G 自发光，B 粗糙度。文字区域的镭射要弱。 */
  drawMask(ctx: CanvasRenderingContext2D, d: CardData): void;
  /** 横版。没有横版的主题仍显示竖版。 */
  wide?: Theme;
}
