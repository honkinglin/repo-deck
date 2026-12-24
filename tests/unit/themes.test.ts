import { describe, expect, it } from 'vitest';
import { themes } from '../../src/themes';
import { supportsBitmap } from '../../src/themes/pixel/font';

describe('主题', () => {
  it('登记了三个首发主题，id 和键一致', () => {
    expect([...themes.keys()]).toEqual(['holo', 'relic', 'pixel']);
    for (const [id, theme] of themes) {
      expect(theme.id).toBe(id);
      expect(theme.radius).toBeGreaterThan(0);
    }
  });

  it('点阵字覆盖仓库名会用到的字符，中文不支持', () => {
    expect(supportsBitmap('My_repo-2.0')).toBe(true);
    expect(supportsBitmap('仓库')).toBe(false);
  });
});
