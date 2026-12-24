/** GitHub 的仓库描述里可以写 :rice: 这样的短代码，接口原样返回，要自己换成 emoji。 */
const SHORTCODE = /:([\w+-]+):/;

let names: Map<string, string> | null = null;
let pending: Promise<void> | null = null;

/** 对照表约 14 KB，描述里真有短代码时才下载。 */
function load(): Promise<void> {
  pending ??= import('./emoji-table')
    .then(({ table }) => {
      names = new Map(
        table.split(',').flatMap((item) => {
          const [emoji, ...aliases] = item.split(' ');
          return aliases.map((name): [string, string] => [name, emoji!]);
        }),
      );
    })
    .catch((error: unknown) => {
      // 保留原文就好，下次用到再试。
      console.warn('[repo-deck] emoji 对照表加载失败', error);
      pending = null;
    });
  return pending;
}

/** 认识的短代码换成 emoji，其余（包括 GitHub 自制的图片表情）保留原文。没有短代码时直接返回，不下载。 */
export function emojify(text: string): string | Promise<string> {
  if (!SHORTCODE.test(text)) return text;
  return names ? replaceKnown(text) : load().then(() => replaceKnown(text));
}

function replaceKnown(text: string): string {
  if (!names) return text;
  let result = '';
  let rest = text;
  for (let match; (match = SHORTCODE.exec(rest)); ) {
    const emoji = names.get(match[1]!);
    // 认不出时，结尾的冒号可能是下一个短代码的开头（"a:zz:rice:"），留给下一轮。
    const end = match.index + (emoji ? match[0].length : match[0].length - 1);
    result += emoji ? rest.slice(0, match.index) + emoji : rest.slice(0, end);
    rest = rest.slice(end);
  }
  return result + rest;
}
