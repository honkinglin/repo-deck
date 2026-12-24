// 预览页不访问真实 API，避免耗尽匿名额度。必须在组件之前导入。
import { fixtures } from '../fixtures';

const realFetch = window.fetch.bind(window);

window.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input, location.href);
  if (url.hostname === 'avatar.invalid') throw new TypeError('模拟头像加载失败');
  if (url.hostname !== 'api.github.com') return realFetch(input, init);
  const fixture = fixtures.find((f) => url.pathname === `/repos/${f.repo}`);
  const { status, headers, body } = fixture?.response ?? { status: 404, headers: undefined, body: {} };
  return new Response(JSON.stringify(body), { status, headers });
};

// 每次打开都从 fixture 重新读。
for (const key of Object.keys(localStorage)) {
  if (key.startsWith('repo-deck:')) localStorage.removeItem(key);
}
