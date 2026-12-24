export type Lang = 'en' | 'zh';

/** 页面固定文案的中文。英文就写在 index.html 里，不重复一份；键对应 data-i18n 和 data-i18n-label。 */
export const zh: Record<string, string> = {
  title: 'RepoDeck：把 GitHub 仓库做成收藏卡',
  headline: '把仓库\n做成收藏卡',
  lead: '填一个 GitHub 仓库，挑一种卡面，把两行代码贴进你的网站。',
  target: '仓库或用户名',
  create: '生成',
  error: '看不懂这个输入。请填 owner/repo，或者只填用户名。',
  hint: '只填用户名，会得到一面展示墙。',
  theme: '卡面',
  layout: '版式',
  tall: '竖版',
  wide: '横版',
  layoutHint: '放在不到 400 像素宽的位置时，会自动显示竖版。',
  sort: '排序',
  sortStars: 'Star 数',
  sortPushed: '最近推送',
  sortName: '名称',
  limit: '最多显示',
  cardPreview: '卡片预览',
  wallPreview: '展示墙预览',
  embedCode: '嵌入代码',
  embedTitle: '放进你的网站',
  embedText: '复制到页面里想显示卡片的位置就行，不用安装，也不用申请令牌。',
  mode: '显示方式',
  modeAuto: '自动',
  modeFlat: '平面',
  modeHint: '当前浏览器不支持 WebGPU，这里显示的是平面版。',
  snapshot: '使用快照文件，不访问 GitHub API',
  copy: '复制代码',
  png: '导出 PNG',
  json: '下载快照',
  rarityTitle: 'Star 越多，边框越亮',
  rarityText: '右上角的宝石和边框颜色分四档，由仓库的 Star 数决定。',
  gems1: '1 颗',
  stars1: '不到 100 Star',
  gems2: '2 颗',
  stars2: '100 Star 起',
  gems3: '3 颗',
  stars3: '1,000 Star 起',
  gems4: '4 颗',
  stars4: '10,000 Star 起',
  factsTitle: '放心嵌入',
  fact1Title: '没有服务器',
  fact1Text: '卡片在访客的浏览器里直接读取 GitHub 公开数据，不经过我们，也不做统计。',
  fact2Title: '省着用 GitHub 额度',
  fact2Text: 'GitHub 每小时给每个 IP 60 次匿名请求。卡片会缓存 6 小时，额度用完时继续显示旧数据；访问量大的网站可以改用快照文件。',
  fact3Title: '没有 WebGPU 也能看',
  fact3Text: '浏览器不支持 3D 时，自动换成同一张卡面的平面版。',
  again: '做一张自己的卡',
};

/** 由脚本填入的文案，两种语言都写在这里。 */
export const messages = {
  en: {
    snapshotHint: (file: string) =>
      `Click “Download snapshot” and put ${file} in the same folder as your page. It does not update by itself, so download it again when you want new numbers.`,
    copied: 'Code copied.',
    copyBlocked: 'Your browser blocked copying. The code is selected, so you can copy it yourself.',
    exported: 'PNG exported (flat version).',
    exportFailed: 'The image could not be exported. Reload the page and try again.',
    downloaded: (file: string) => `Downloaded ${file}.`,
  },
  zh: {
    snapshotHint: (file: string) => `点“下载快照”，把 ${file} 放到网页同一目录。数据不会自动更新，需要时重新下载。`,
    copied: '已复制代码。',
    copyBlocked: '浏览器不允许自动复制，已选中代码，请手动复制。',
    exported: '已导出 PNG（平面版卡面）。',
    exportFailed: '导出失败，请刷新后重试。',
    downloaded: (file: string) => `已下载 ${file}。`,
  },
};

const english = new Map<string, string>();

/** 把页面上的固定文案换成指定语言。英文在第一次替换前从页面里记下来。 */
export function translate(lang: Lang): void {
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  const pick = (key: string, current: string) => {
    if (!english.has(key)) english.set(key, current);
    return (lang === 'zh' ? zh[key] : undefined) ?? english.get(key)!;
  };
  for (const element of document.querySelectorAll<HTMLElement>('[data-i18n]')) {
    element.textContent = pick(element.dataset.i18n!, element.textContent!);
  }
  for (const element of document.querySelectorAll<HTMLElement>('[data-i18n-label]')) {
    element.ariaLabel = pick(element.dataset.i18nLabel!, element.ariaLabel!);
  }
}
