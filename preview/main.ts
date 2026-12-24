import './stub';
import '../src';
import { fixtures } from '../fixtures';

const list = document.querySelector('#cards')!;

for (const fixture of fixtures) {
  const item = document.createElement('li');
  item.dataset.fixture = fixture.id;

  const title = document.createElement('h2');
  title.textContent = `${fixture.label} · ${fixture.response.status}`;

  const card = document.createElement('repo-card');
  card.setAttribute('repo', fixture.repo);

  item.append(title, card);
  list.append(item);
}
