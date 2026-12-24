const pending = new Map<string, Promise<ImageBitmap | null>>();

/** 用 CORS 模式取头像，保证画布不被污染。失败返回 null，由主题画占位图。 */
export function loadAvatar(url: string | null): Promise<ImageBitmap | null> {
  if (!url) return Promise.resolve(null);
  let task = pending.get(url);
  if (!task) {
    task = (async () => {
      try {
        const target = new URL(url);
        if (target.hostname === 'avatars.githubusercontent.com') target.searchParams.set('s', '192');
        const response = await fetch(target, { mode: 'cors', credentials: 'omit' });
        if (!response.ok) return null;
        return await createImageBitmap(await response.blob());
      } catch {
        return null;
      }
    })();
    pending.set(url, task);
    // 失败的不留着，下次可以重试。
    void task.then((bitmap) => bitmap ?? pending.delete(url));
  }
  return task;
}
