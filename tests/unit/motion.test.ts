import { describe, expect, it } from 'vitest';
import { cardMesh, STRIDE } from '../../src/render3d/mesh';
import { spring, step } from '../../src/render3d/motion';

describe('弹簧', () => {
  it('会停下来并精确落在目标上', () => {
    const s = spring();
    s.target = 1;
    let frames = 0;
    while (step(s, 1 / 60)) expect(++frames).toBeLessThan(300);
    expect(s).toEqual({ value: 1, velocity: 0, target: 1 });
  });

  it('长时间掉帧也不发散', () => {
    const s = spring();
    s.target = 1;
    step(s, 5);
    expect(Math.abs(s.value)).toBeLessThan(2);
  });
});

describe('网格', () => {
  it('每个三角形都朝外', () => {
    const mesh = cardMesh(320 / 448, 18 / 448, 0.012);
    const at = (i: number) => Array.from(mesh.subarray(i * STRIDE, i * STRIDE + 6));
    for (let i = 0; i < mesh.length / STRIDE; i += 3) {
      const [a, b, c] = [at(i), at(i + 1), at(i + 2)];
      const u = [0, 1, 2].map((k) => b[k]! - a[k]!);
      const v = [0, 1, 2].map((k) => c[k]! - a[k]!);
      const cross = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
      expect(cross.reduce((sum, x, k) => sum + x * b[k + 3]!, 0)).toBeGreaterThan(0);
    }
  });
});
