import { holo } from './holo';
import { pixel } from './pixel';
import { relic } from './relic';
import type { Theme } from './types';

/** 新增主题只需要在这里登记，组件和渲染器都不用改。 */
export const themes: ReadonlyMap<string, Theme> = new Map([holo, relic, pixel].map((theme) => [theme.id, theme]));

export const defaultTheme: Theme = holo;
