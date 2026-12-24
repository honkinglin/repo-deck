import { describe, expect, it, vi } from 'vitest';
import { CACHE_TTL, createLoader, type LoadResult } from '../../src/data/loader';
import { rarityOf } from '../../src/data/rarity';
import { parseRepoId } from '../../src/data/repo-id';
import { parseApiRepo } from '../../src/data/sanitize';
import { seedOf } from '../../src/data/seed';
import { safeUrl } from '../../src/data/url';
import { fixtures } from '../../fixtures';

const id = { owner: 'a', name: 'b' };
const json = (status: number, body: unknown, headers?: Record<string, string>) =>
  new Response(JSON.stringify(body), { status, headers });

function memory() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}

async function collect(loader: ReturnType<typeof createLoader>) {
  const results: LoadResult[] = [];
  await loader.load(id, (r) => results.push(r));
  return results;
}

describe('safeUrl', () => {
  it('只放行 http/https，无协议的补 https', () => {
    expect(safeUrl('example.com')).toBe('https://example.com/');
    expect(safeUrl('example.com:8080/x')).toBe('https://example.com:8080/x');
    expect(safeUrl('//example.com')).toBe('https://example.com/');
    expect(safeUrl('http://example.com')).toBe('http://example.com/');
    for (const bad of ['javascript:alert(1)', ' JaVaScRiPt:alert(1)', 'data:text/html,x', 'mailto:a@b.c', '', null, 3]) {
      expect(safeUrl(bad)).toBeNull();
    }
  });
});

describe('parseRepoId', () => {
  it('拒绝能拼出其他路径的输入', () => {
    expect(parseRepoId('vitejs/vite')).toEqual({ owner: 'vitejs', name: 'vite' });
    for (const bad of ['a/..', '../b', 'a/b/c', 'a/b?x=1', 'a', '', null]) expect(parseRepoId(bad)).toBeNull();
  });
});

describe('清洗', () => {
  it('每个 fixture 的返回都能处理', () => {
    for (const fixture of fixtures) {
      const snapshot = parseApiRepo(fixture.response.body, parseRepoId(fixture.repo)!);
      expect(snapshot.name).toBeTruthy();
      expect(snapshot.url).toMatch(/^https:\/\//);
    }
    expect(parseApiRepo(null, id)).toMatchObject({ owner: 'a', name: 'b', stars: null });
  });

  it('稀有度阈值', () => {
    expect([null, 99, 100, 999, 1000, 9999, 10000].map(rarityOf)).toEqual(
      ['common', 'common', 'rare', 'rare', 'epic', 'epic', 'legendary'],
    );
  });

  it('seed 不区分大小写', () => {
    expect(seedOf('A', 'B')).toBe(seedOf('a', 'b'));
    expect(seedOf('a', 'b')).not.toBe(seedOf('a', 'c'));
  });
});

describe('请求和缓存', () => {
  const ok = () => json(200, { name: 'b', stargazers_count: 5 });

  it('合并同一仓库的并发请求', async () => {
    const fetch = vi.fn(async () => ok());
    const loader = createLoader({ fetch, storage: memory });
    await Promise.all([collect(loader), collect(loader)]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('缓存新鲜时不请求；过期先给旧数据，限流时继续用', async () => {
    let time = 0;
    const store = memory();
    let response = ok();
    const fetch = vi.fn(async () => response);
    const loader = createLoader({ fetch, storage: () => store, now: () => time });
    await collect(loader);
    expect((await collect(loader)).map((r) => r.status)).toEqual(['ok']);
    expect(fetch).toHaveBeenCalledTimes(1);

    time = CACHE_TTL + 1;
    response = json(403, {}, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '100' });
    const results = await collect(loader);
    expect(results.map((r) => r.status)).toEqual(['stale', 'stale']);
    expect(results[1]!.snapshot.stars).toBe(5);
  });

  it('没有旧数据时区分限流、404、网络错误', async () => {
    const status = async (fetch: () => Promise<Response>) =>
      (await collect(createLoader({ fetch, storage: () => null })))[0]!.status;
    expect(await status(async () => json(429, {}))).toBe('rate-limited');
    expect(await status(async () => json(403, {}))).toBe('error');
    expect(await status(async () => json(404, {}))).toBe('not-found');
    expect(await status(async () => Promise.reject(new TypeError()))).toBe('error');
  });

  it('localStorage 抛错时照常工作', async () => {
    const broken = () => ({
      getItem: () => { throw new Error(); },
      setItem: () => { throw new Error(); },
      removeItem: () => { throw new Error(); },
    });
    const results = await collect(createLoader({ fetch: async () => ok(), storage: broken }));
    expect(results.map((r) => r.status)).toEqual(['ok']);
  });
});
