// 本项目自己画的 5×7 点阵字，只含大写字母、数字和少量符号。每行 5 位，用 32 进制存。
const GLYPHS: Record<string, string> = {
  A: 'ehhvhhh', B: 'uhhuhhu', C: 'ehggghe', D: 'uhhhhhu', E: 'vgguggv', F: 'vgguggg', G: 'ehgnhhf',
  H: 'hhhvhhh', I: 'e44444e', J: '72222ic', K: 'hikokih', L: 'ggggggv', M: 'hrllhhh', N: 'hhpljhh',
  O: 'ehhhhhe', P: 'uhhuggg', Q: 'ehhhlid', R: 'uhhukih', S: 'fgge11u', T: 'v444444', U: 'hhhhhhe',
  V: 'hhhhha4', W: 'hhhllla', X: 'hha4ahh', Y: 'hha4444', Z: 'v1248gv',
  0: 'ehjlphe', 1: '4c4444e', 2: 'eh1248v', 3: 'v2421he', 4: '26aiv22', 5: 'vgu11he', 6: '68guhhe',
  7: 'v124888', 8: 'ehhehhe', 9: 'ehhf12c',
  '-': '000v000', _: '000000v', '.': '00000cc', '+': '044v440', ':': '0cc0cc0', '/': '122488g',
  '?': 'eh12404', '★': '04evea0', ' ': '0000000', '—': '000v000',
};

export const supportsBitmap = (value: string): boolean => [...value.toUpperCase()].every((c) => c in GLYPHS);

export const bitmapWidth = (value: string, scale: number): number => Math.max(0, [...value].length * 6 - 1) * scale;

export function bitmapText(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, scale: number, color: string) {
  ctx.fillStyle = color;
  [...value.toUpperCase()].forEach((char, i) => {
    const glyph = GLYPHS[char] ?? GLYPHS['?']!;
    for (let row = 0; row < 7; row++) {
      const bits = parseInt(glyph[row]!, 32);
      for (let col = 0; col < 5; col++) {
        if (bits & (16 >> col)) ctx.fillRect(x + (i * 6 + col) * scale, y + row * scale, scale, scale);
      }
    }
  });
}
