/** 只放行 http 和 https；没写协议的补 https。其余返回 null。 */
export function safeUrl(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  let text = input.trim();
  if (!text || text.length > 2000) return null;

  if (text.startsWith('//')) text = `https:${text}`;
  // "example.com:8080" 里的冒号是端口，不是协议。
  else if (!/^[a-z][a-z0-9+.-]*:/i.test(text) || /^[^/:]+\.[^/:]+:\d+(\/|$)/.test(text)) {
    text = `https://${text}`;
  }

  try {
    const url = new URL(text);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}
