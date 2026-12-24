import { fixtures } from '../fixtures';

const list = document.querySelector('#cards')!;

for (const fixture of fixtures) {
  const item = document.createElement('li');
  item.dataset.fixture = fixture.id;

  const title = document.createElement('h2');
  title.textContent = `${fixture.label} · ${fixture.response.status}`;

  const raw = document.createElement('pre');
  raw.textContent = JSON.stringify(fixture.response.body, null, 2);

  item.append(title, raw);
  list.append(item);
}
