import './stub';
import '../src';
import { deckFixtures } from '../fixtures/decks';

const main = document.querySelector('#decks')!;
const params = new URLSearchParams(location.search);
const mode = params.get('mode');
const theme = params.get('theme');
const layout = params.get('layout');

for (const fixture of deckFixtures) {
  const section = document.createElement('section');
  section.dataset.fixture = fixture.id;

  const title = document.createElement('h2');
  title.textContent = `${fixture.label} · ${fixture.response.status}`;

  const deck = document.createElement('repo-deck');
  deck.setAttribute('user', fixture.user);
  if (mode) deck.setAttribute('mode', mode);
  if (theme) deck.setAttribute('theme', theme);
  if (layout) deck.setAttribute('layout', layout);

  section.append(title, deck);
  main.append(section);
}
