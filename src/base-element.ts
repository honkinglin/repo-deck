/**
 * 服务端渲染（Next.js、Astro 等）会在 Node 里导入本包，那里没有 HTMLElement。
 * 用空类顶替，让导入不报错；元素只在浏览器里注册和创建。
 */
export const BaseElement: typeof HTMLElement = globalThis.HTMLElement ?? (class {} as unknown as typeof HTMLElement);
