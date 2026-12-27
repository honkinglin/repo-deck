import { describe, expect, it } from 'vitest';
import { defaultTheme, getTheme, themeIds } from '../../src/themes';
import { supportsBitmap } from '../../src/themes/pixel/font';
import { fitSize } from '../../src/themes/shared';

describe('主题', () => {
  it('只有默认主题立刻可用，其他用到才加载，之后直接返回', async () => {
    expect(themeIds).toEqual(['holo', 'relic', 'pixel', 'ink', 'dither', 'toon', 'dream', 'gilded', 'myth', 'collage', 'craft', 'mech', 'rally']);
    expect(getTheme('holo')).toBe(defaultTheme);
    for (const id of themeIds.slice(1)) {
      const first = getTheme(id);
      expect(first).toBeInstanceOf(Promise);
      expect(getTheme(id)).toBe(first);
      expect(getTheme(id)).not.toBe(await first);
      expect(getTheme(id)).toBe(await first);
    }
  });

  it('id 和登记的一致，尺寸统一，横竖都有', async () => {
    for (const id of themeIds) {
      const theme = await getTheme(id);
      expect(theme.id).toBe(id);
      expect(theme.radius).toBeGreaterThan(0);
      expect(theme.size).toEqual({ width: 320, height: 448 });
      expect(theme.wide?.size).toEqual({ width: 480, height: 270 });
    }
  });

  it('不认识的 id 用默认主题', () => {
    for (const id of ['', 'nope', 'constructor', '__proto__', '../holo']) expect(getTheme(id)).toBe(defaultTheme);
  });

  it('点阵字覆盖仓库名会用到的字符，中文不支持', () => {
    expect(supportsBitmap('My_repo-2.0')).toBe(true);
    expect(supportsBitmap('仓库')).toBe(false);
  });

  it('标题按实际画的字重量宽度，越粗字号越小', () => {
    // 假画布：字宽随字号和字重变大。
    const ctx = {
      font: '',
      measureText(this: { font: string }, value: string) {
        const [weight, size] = this.font.split(' ').map(parseFloat) as [number, number];
        return { width: value.length * size * (weight / 1500) };
      },
    } as unknown as CanvasRenderingContext2D;
    const at = { w: 200, max: 24, min: 10 };
    expect(fitSize(ctx, 'vite-plugin-react-swc', at)).toBe(20);
    expect(fitSize(ctx, 'vite-plugin-react-swc', at, undefined, 900)).toBe(15);
  });
});
