/** 每个顶点：位置 3、法线 3、uv 2、面类型 1（0 正面，1 背面，2 侧边）。 */
export const STRIDE = 9;

/**
 * 带厚度的圆角卡片。高为 1，宽为 aspect。卡片是凸的，靠背面剔除即可，不需要深度缓冲。
 */
export function cardMesh(aspect: number, radius: number, thickness: number, segments = 8): Float32Array<ArrayBuffer> {
  const w = aspect / 2;
  const h = 0.5;
  const z = thickness / 2;

  // 轮廓点，逆时针，附带向外的法线。
  const outline: [number, number, number, number][] = [];
  const corners: [number, number][] = [[w - radius, h - radius], [radius - w, h - radius], [radius - w, radius - h], [w - radius, radius - h]];
  corners.forEach(([cx, cy], corner) => {
    for (let i = 0; i <= segments; i++) {
      const a = (corner + i / segments) * (Math.PI / 2);
      outline.push([cx + Math.cos(a) * radius, cy + Math.sin(a) * radius, Math.cos(a), Math.sin(a)]);
    }
  });

  const data: number[] = [];
  const vertex = (x: number, y: number, depth: number, nx: number, ny: number, nz: number, face: number) => {
    // 背面的 u 镜像，从后面看文字才是正的。
    const u = face === 1 ? 0.5 - x / aspect : 0.5 + x / aspect;
    data.push(x, y, depth, nx, ny, nz, u, 0.5 - y, face);
  };

  outline.forEach(([x, y, nx, ny], i) => {
    const [x2, y2, nx2, ny2] = outline[(i + 1) % outline.length]!;
    vertex(0, 0, z, 0, 0, 1, 0);
    vertex(x, y, z, 0, 0, 1, 0);
    vertex(x2, y2, z, 0, 0, 1, 0);

    vertex(0, 0, -z, 0, 0, -1, 1);
    vertex(x2, y2, -z, 0, 0, -1, 1);
    vertex(x, y, -z, 0, 0, -1, 1);

    vertex(x, y, z, nx, ny, 0, 2);
    vertex(x, y, -z, nx, ny, 0, 2);
    vertex(x2, y2, -z, nx2, ny2, 0, 2);
    vertex(x, y, z, nx, ny, 0, 2);
    vertex(x2, y2, -z, nx2, ny2, 0, 2);
    vertex(x2, y2, z, nx2, ny2, 0, 2);
  });
  return new Float32Array(data);
}
