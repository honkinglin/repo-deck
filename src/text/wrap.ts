import { graphemes } from './graphemes';

export type Measure = (text: string) => number;

const ELLIPSIS = '…';
// 这些字符之间可以随意换行。
const BREAKABLE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Extended_Pictographic}\p{Regional_Indicator}\u3000-\u303f\uff00-\uffef]/u;
// 避头：不能出现在行首。避尾：不能出现在行尾。
const NO_START = /^[，。、；：？！）》」』】〕〉,.;:?!)\]}%…]/u;
const NO_END = /[（《「『【〔〈([{]$/u;

/** 切成不可再分的单位：西文按单词，中文和 emoji 按字。 */
function tokenize(text: string): string[] {
  const tokens: string[] = [];
  let word = '';
  const flush = () => {
    if (word) tokens.push(word);
    word = '';
  };
  for (const char of graphemes(text.replace(/\s+/g, ' ').trim())) {
    if (char === ' ' || BREAKABLE.test(char)) {
      flush();
      tokens.push(char);
    } else word += char;
  }
  flush();

  const merged: string[] = [];
  for (const token of tokens) {
    const last = merged.at(-1);
    if (last !== undefined && last !== ' ' && token !== ' ' && (NO_START.test(token) || NO_END.test(last))) {
      merged[merged.length - 1] = last + token;
    } else merged.push(token);
  }
  return merged;
}

/** 截成一行，放不下时以省略号结尾。 */
export function truncate(measure: Measure, text: string, maxWidth: number): string {
  if (measure(text) <= maxWidth) return text;
  const chars = graphemes(text);
  while (chars.length && measure(chars.join('').trimEnd() + ELLIPSIS) > maxWidth) chars.pop();
  return chars.join('').trimEnd() + ELLIPSIS;
}

export function wrapText(measure: Measure, text: string, maxWidth: number, maxLines: number): string[] {
  const lines: string[] = [];
  let line = '';
  const push = () => {
    lines.push(line.trimEnd());
    line = '';
  };

  const queue = tokenize(text);
  for (let i = 0; i < queue.length && lines.length <= maxLines; i++) {
    const token = queue[i]!;
    if (!line && token === ' ') continue;
    if (measure(line + token) <= maxWidth) {
      line += token;
    } else if (line) {
      push();
      i--;
    } else {
      // 单个词比一行还长：按字拆开。
      for (const char of graphemes(token)) {
        if (line && measure(line + char) > maxWidth) push();
        line += char;
        if (lines.length > maxLines) break;
      }
    }
  }
  if (line) push();

  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  const last = kept[maxLines - 1]!;
  // 补一个字再截断，保证末尾一定有省略号。
  kept[maxLines - 1] = truncate(measure, `${last}${ELLIPSIS}`, maxWidth).replace(/…+$/, ELLIPSIS);
  return kept;
}
