import './stub';
import '../src';
import { fixtures } from '../fixtures';

const list = document.querySelector('#cards')!;
const mode = new URLSearchParams(location.search).get('mode');

for (const fixture of fixtures) {
  const item = document.createElement('li');
  item.dataset.fixture = fixture.id;

  const title = document.createElement('h2');
  title.textContent = `${fixture.label} · ${fixture.response.status}`;

  const card = document.createElement('repo-card');
  card.setAttribute('repo', fixture.repo);
  if (mode) card.setAttribute('mode', mode);

  item.append(title, card);
  list.append(item);
}
