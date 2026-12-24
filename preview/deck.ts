import './stub';
import '../src';
import { deckFixtures } from '../fixtures/decks';

const main = document.querySelector('#decks')!;
const mode = new URLSearchParams(location.search).get('mode');

for (const fixture of deckFixtures) {
  const section = document.createElement('section');
  section.dataset.fixture = fixture.id;

  const title = document.createElement('h2');
  title.textContent = `${fixture.label} · ${fixture.response.status}`;

  const deck = document.createElement('repo-deck');
  deck.setAttribute('user', fixture.user);
  if (mode) deck.setAttribute('mode', mode);

  section.append(title, deck);
  main.append(section);
}
