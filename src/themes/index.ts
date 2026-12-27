import { holo } from './holo';
import type { Theme } from './types';

/** 默认主题随主脚本一起下载，其他主题加载失败时也退回它。 */
export const defaultTheme: Theme = holo;

/** 其他主题用到才下载。新增主题在这里登记；构建时每个主题单独成一个文件，见 scripts/build-lib.mjs。 */
const loaders = new Map<string, () => Promise<Theme>>([
  ['relic', () => import('./relic').then((m) => m.relic)],
  ['pixel', () => import('./pixel').then((m) => m.pixel)],
  ['ink', () => import('./ink').then((m) => m.ink)],
  ['dither', () => import('./dither').then((m) => m.dither)],
  ['toon', () => import('./toon').then((m) => m.toon)],
  ['dream', () => import('./dream').then((m) => m.dream)],
  ['gilded', () => import('./gilded').then((m) => m.gilded)],
  ['myth', () => import('./myth').then((m) => m.myth)],
  ['collage', () => import('./collage').then((m) => m.collage)],
  ['craft', () => import('./craft').then((m) => m.craft)],
  ['mech', () => import('./mech').then((m) => m.mech)],
  ['rally', () => import('./rally').then((m) => m.rally)],
]);

export const themeIds: readonly string[] = [defaultTheme.id, ...loaders.keys()];

const ready = new Map<string, Theme>([[defaultTheme.id, defaultTheme]]);
const pending = new Map<string, Promise<Theme>>();

/** 已经有的主题直接返回，否则返回 Promise。不认识的 id 和下载失败都得到默认主题，不会拒绝。 */
export function getTheme(id: string): Theme | Promise<Theme> {
  const load = loaders.get(id);
  const theme = ready.get(id) ?? (load ? undefined : defaultTheme);
  if (theme) return theme;

  let task = pending.get(id);
  if (!task) {
    task = load!()
      .then((loaded) => {
        ready.set(id, loaded);
        return loaded;
      })
      .catch((error: unknown) => {
        console.warn(`[repo-deck] 主题 ${id} 加载失败，改用 ${defaultTheme.id}`, error);
        return defaultTheme;
      })
      // 失败的不留着，下次用到再试。
      .finally(() => pending.delete(id));
    pending.set(id, task);
  }
  return task;
}
