import { describe, expect, it } from 'vitest';
import { formatNumber } from '../../src/text/format';
import { truncate, wrapText } from '../../src/text/wrap';

// 每个字素宽 1，方便推算。
const measure = (s: string) => [...new Intl.Segmenter().segment(s)].length;

describe('换行和截断', () => {
  it('西文按单词换行', () => {
    expect(wrapText(measure, 'hello big world', 9, 5)).toEqual(['hello big', 'world']);
  });

  it('中文按字换行，标点不出现在行首', () => {
    expect(wrapText(measure, '一二三四，五六', 4, 5)).toEqual(['一二三', '四，五六']);
  });

  it('超长单词拆开，超出行数加省略号', () => {
    expect(wrapText(measure, 'abcdefghij', 4, 2)).toEqual(['abcd', 'efg…']);
  });

  it('每一行都不超宽', () => {
    const text = '混排 mixed 内容🚀 with_a_very_long_identifier（括号）结束。';
    for (let width = 3; width < 20; width++) {
      for (const line of wrapText(measure, text, width, 3)) expect(measure(line)).toBeLessThanOrEqual(width);
    }
  });

  it('不切坏 emoji', () => {
    expect(truncate(measure, '👨‍👩‍👧‍👦👨‍👩‍👧‍👦👨‍👩‍👧‍👦', 2)).toBe('👨‍👩‍👧‍👦…');
  });
});

describe('formatNumber', () => {
  it('缩写且不进位夸大', () => {
    expect([null, 0, 999, 1000, 1250, 999999, 12345678].map(formatNumber)).toEqual(
      ['—', '0', '999', '1k', '1.2k', '999k', '12M'],
    );
  });
});
