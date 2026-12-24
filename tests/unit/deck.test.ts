import { describe, expect, it, vi } from 'vitest';
import { createLoader, type ListResult } from '../../src/data/loader';
import { parseUser } from '../../src/data/repo-id';
import { parseLimit, parseSort, selectRepos } from '../../src/data/select';
import { deckFixtures } from '../../fixtures/decks';

async function load(id: string) {
  const fixture = deckFixtures.find((f) => f.id === id)!;
  const { status, body, headers } = fixture.response;
  const fetch = vi.fn(async (_input: unknown) => new Response(JSON.stringify(body), { status, headers }));
  const results: ListResult[] = [];
  await createLoader({ fetch, storage: () => null }).loadUser(id, (r) => results.push(r));
  return { result: results.at(-1)!, fetch };
}

describe('仓库列表', () => {
  it('一次请求，去掉 fork', async () => {
    const { result, fetch } = await load('deck-normal');
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(String(fetch.mock.calls[0]![0])).toContain('/users/deck-normal/repos?per_page=100&sort=pushed');
    expect(selectRepos(result.repos, 'stars', 12).map((r) => r.name)).toEqual(['popular', 'medium', 'small']);
  });

  it('超过 100 个时不翻页', async () => {
    const { result, fetch } = await load('deck-many');
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(result.repos).toHaveLength(100);
  });

  it('区分空列表、用户不存在、限流', async () => {
    expect((await load('deck-empty')).result).toMatchObject({ status: 'ok', repos: [] });
    expect((await load('deck-missing')).result.status).toBe('not-found');
    expect((await load('deck-limited')).result.status).toBe('rate-limited');
  });

  it('返回的不是数组时算出错', async () => {
    const results: ListResult[] = [];
    const fetch = async () => new Response('{"message":"?"}');
    await createLoader({ fetch, storage: () => null }).loadUser('x', (r) => results.push(r));
    expect(results[0]!.status).toBe('error');
  });

  it('属性解析', () => {
    expect([null, '0', '-1', 'abc', '5', '500'].map(parseLimit)).toEqual([12, 12, 12, 12, 5, 100]);
    expect([null, 'x', 'pushed', 'name'].map(parseSort)).toEqual(['stars', 'stars', 'pushed', 'name']);
    expect(parseUser('vitejs')).toBe('vitejs');
    for (const bad of ['a/b', '..', 'a?x', '', null]) expect(parseUser(bad)).toBeNull();
  });
});
