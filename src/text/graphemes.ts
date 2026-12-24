const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/** 按用户看到的"一个字"切分，不会切坏 emoji。 */
export function graphemes(text: string): string[] {
  return Array.from(segmenter.segment(text), (s) => s.segment);
}
