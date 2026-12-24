import './stub';
import '../src';
import { fixtures } from '../fixtures';

const list = document.querySelector('#cards')!;
const params = new URLSearchParams(location.search);
const mode = params.get('mode');
const theme = params.get('theme');
// 对照页默认看竖版，横版加 ?layout=wide。
const layout = params.get('layout') ?? 'tall';
if (layout === 'wide') document.body.classList.add('wide');

for (const fixture of fixtures) {
  const item = document.createElement('li');
  item.dataset.fixture = fixture.id;

  const title = document.createElement('h2');
  title.textContent = `${fixture.label} · ${fixture.response.status}`;

  const card = document.createElement('repo-card');
  card.setAttribute('repo', fixture.repo);
  if (mode) card.setAttribute('mode', mode);
  if (theme) card.setAttribute('theme', theme);
  if (layout) card.setAttribute('layout', layout);

  item.append(title, card);
  list.append(item);
}
