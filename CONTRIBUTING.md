# Contributing a theme

English | [简体中文](CONTRIBUTING.zh-CN.md)

A theme is one TypeScript file that draws a card with Canvas 2D. The 3D version uses the same drawing as its texture, so you never write 3D code.

## Before you start

Open an issue that describes the look, ideally with a rough sketch. [docs/THEMES.md](docs/THEMES.md) (in Chinese) lists the themes that already exist or are planned.

A theme is accepted when it is:

- **Original.** Take inspiration from a genre, not from a specific game. Do not use or imitate any game's name, logo, font, artwork, characters, symbols or interface.
- **Different at a glance.** Change the medium and the composition, not only the colors.
- **Drawn in code.** No image files, no web fonts and no new dependencies.

You need Node.js 22.12 or later and pnpm. Run `pnpm install` once.

## 1. Write the theme

Pick an id made of lowercase letters `a` to `z` only. The build does not find ids with digits or hyphens. Create `src/themes/<id>/index.ts`. This complete example, with the id `plain`, is a good starting point:

<!-- example -->
```ts
import type { CardData, Rarity } from '../../data/types';
import { formatDate, formatNumber } from '../../text/format';
import { graphemes } from '../../text/graphemes';
import { wrapText } from '../../text/wrap';
import { box, fitSize, mask, measure, polygon, random, SANS, text } from '../shared';
import { failureText, fullName } from '../status-text';
import type { Theme } from '../types';

const PAPER = '#f6f1e4';
const INK = '#26231e';

/** Rarity is shown by the frame color and the number of gems, never by words. */
const RARITY: Record<Rarity, { gems: number; frame: string }> = {
  common: { gems: 1, frame: '#6d6a62' },
  rare: { gems: 2, frame: '#2d6ea3' },
  epic: { gems: 3, frame: '#7b479f' },
  legendary: { gems: 4, frame: '#a8741a' },
};

/** Everything that differs between the tall and the wide card. */
interface Layout {
  w: number;
  h: number;
  art: { x: number; y: number; w: number; h: number };
  /** Left edge, width and top of the text column. */
  body: { x: number; w: number; y: number };
}

const TALL: Layout = { w: 320, h: 448, art: { x: 16, y: 16, w: 288, h: 190 }, body: { x: 24, w: 272, y: 216 } };
const WIDE: Layout = { w: 480, h: 270, art: { x: 16, y: 16, w: 170, h: 238 }, body: { x: 204, w: 252, y: 22 } };

function frame(ctx: CanvasRenderingContext2D, L: Layout, d: CardData) {
  ctx.textBaseline = 'alphabetic';
  box(ctx, 0, 0, L.w, L.h, 14, RARITY[d.rarity].frame);
  box(ctx, 6, 6, L.w - 12, L.h - 12, 9, PAPER);
}

/** The same repository always gets the same pattern, because it only depends on the seed. */
function pattern(ctx: CanvasRenderingContext2D, d: CardData, at: Layout['art']) {
  const next = random(d.seed);
  ctx.save();
  ctx.beginPath();
  ctx.rect(at.x, at.y, at.w, at.h);
  ctx.clip();
  box(ctx, at.x, at.y, at.w, at.h, 0, '#e2d8bf');
  for (let i = 0; i < 14; i++) {
    polygon(ctx, at.x + next() * at.w, at.y + next() * at.h, 12 + next() * 34, 3 + Math.floor(next() * 4), next() * 6);
    ctx.fillStyle = `hsl(${30 + next() * 25} 45% ${60 + next() * 20}%)`;
    ctx.fill();
  }
  ctx.restore();
}

function face(ctx: CanvasRenderingContext2D, L: Layout, d: CardData) {
  frame(ctx, L, d);

  // Without repository data, say why on a card of the normal size.
  const reason = failureText(d);
  if (reason) {
    const y = L.h / 2;
    text(ctx, reason.title, L.w / 2, y - 12, 19, INK, { weight: 700, align: 'center', maxWidth: L.w - 48 });
    ctx.font = `400 13px ${SANS}`;
    wrapText(measure(ctx), reason.detail, L.w - 64, 3).forEach((line, i) => text(ctx, line, L.w / 2, y + 14 + i * 19, 13, INK, { align: 'center' }));
    text(ctx, fullName(d), L.w / 2, L.h - 24, 12, INK, { align: 'center', maxWidth: L.w - 48 });
    return;
  }

  pattern(ctx, d, L.art);
  if (d.avatar) ctx.drawImage(d.avatar, L.art.x + L.art.w / 2 - 44, L.art.y + L.art.h / 2 - 44, 88, 88);
  if (d.language) {
    box(ctx, L.art.x, L.art.y + L.art.h - 24, L.art.w, 24, 0, INK);
    text(ctx, d.language, L.art.x + 10, L.art.y + L.art.h - 8, 12, PAPER, { weight: 700, maxWidth: L.art.w - 20 });
  }

  const { x, w, y } = L.body;
  text(ctx, d.name, x, y + 24, fitSize(ctx, d.name, { w, max: 24, min: 15 }), INK, { weight: 700, maxWidth: w });
  text(ctx, d.owner, x, y + 43, 12, INK, { maxWidth: w - 70 });
  ctx.fillStyle = RARITY[d.rarity].frame;
  for (let i = 0; i < RARITY[d.rarity].gems; i++) {
    polygon(ctx, x + w - 6 - i * 15, y + 39, 6, 4);
    ctx.fill();
  }

  ctx.font = `400 13px ${SANS}`;
  wrapText(measure(ctx), d.description ?? 'No description yet.', w, 4).forEach((line, i) => text(ctx, line, x, y + 68 + i * 18, 13, INK));

  ([[d.stars, 'Stars'], [d.forks, 'Forks'], [d.openIssues, 'Issues + PRs']] as const).forEach(([value, label], i) => {
    text(ctx, formatNumber(value), x + (i * w) / 3, L.h - 66, 20, INK, { weight: 700 });
    text(ctx, label, x + (i * w) / 3, L.h - 50, 11, INK);
  });
  text(ctx, `${d.license ?? 'No license info'} · Updated ${formatDate(d.pushedAt)}`, x, L.h - 22, 10, INK, { maxWidth: w - 50 });
  if (d.status === 'stale') text(ctx, 'Cached', x + w, L.h - 22, 10, INK, { weight: 700, align: 'right' });
}

function back(ctx: CanvasRenderingContext2D, L: Layout, d: CardData) {
  frame(ctx, L, d);
  pattern(ctx, d, { x: 16, y: 16, w: L.w - 32, h: L.h - 32 });
  box(ctx, L.w / 2 - 36, L.h / 2 - 36, 72, 72, 12, INK);
  text(ctx, (graphemes(d.name || d.owner)[0] ?? '?').toUpperCase(), L.w / 2, L.h / 2 + 15, 42, PAPER, { weight: 700, align: 'center' });
}

/** A shiny frame around matte paper. */
function faceMask(ctx: CanvasRenderingContext2D, L: Layout) {
  box(ctx, 0, 0, L.w, L.h, 0, mask(200, 0, 90));
  box(ctx, 6, 6, L.w - 12, L.h - 12, 9, mask(0, 0, 255));
}

const build = (L: Layout): Theme => ({
  id: 'plain',
  size: { width: L.w, height: L.h },
  radius: 14,
  material: { holo: 0.5, roughness: 0.8, emissive: 0, pixelate: 0, scanline: 0 },
  drawFace: (ctx, d) => face(ctx, L, d),
  drawBack: (ctx, d) => back(ctx, L, d),
  drawMask: (ctx) => faceMask(ctx, L),
});

export const plain: Theme = { ...build(TALL), wide: build(WIDE) };
```

Keep these rules in mind:

- Both sizes are fixed: 320×448 for the tall card and 480×270 for the wide one.
- Any field can be `null`, including `avatar`, `description`, `language` and every number.
- Names and descriptions come from strangers and can be very long. Use `maxWidth`, `fitSize` and `wrapText` so they never leave their area.
- Use `random(d.seed)`, never `Math.random()`. The front, back and mask are drawn separately and have to match.
- Card text is in English, with the labels Stars, Forks and Issues + PRs.
- Text needs a contrast of at least 4.5:1 against what is behind it.

### Mask and material

`drawMask` tells the 3D version how each area reacts to light. Each color channel goes from 0 to 255:

| Channel | Effect | Material value it is multiplied by |
| --- | --- | --- |
| Red | Rainbow shine or glitter. Keep it low behind text | `holo`, `glitter` |
| Green | Glow | `emissive` |
| Blue | Roughness. 255 is matte | `roughness` |

`pixelate` sets the size of pixel blocks and `scanline` the strength of scan lines. Use 0 to turn them off.

## 2. Register it

1. Add a line to `loaders` in `src/themes/index.ts`:

   ```ts
   ['plain', () => import('./plain').then((m) => m.plain)],
   ```

2. Add a block for the website to `site/style.css`, next to the other `[data-theme='…']` blocks. Copy one of them and change the colors. It sets the table and the controls that surround your card, so pick a dark `--mat` that no other theme uses.

## 3. Look at it

| Command | Address | What to check |
| --- | --- | --- |
| `pnpm dev` | `localhost:5173/?theme=plain` | Every sample card: missing fields, long text, errors |
| | `localhost:5173/?theme=plain&layout=wide` | The same in the wide layout |
| | Add `&mode=2d` to either address | The flat version |
| `pnpm dev:site` | `localhost:5174` | Your theme on the website, in English and Chinese |

Turn a few cards over and move the pointer across them in 3D. The samples do not use the GitHub API.

## 4. Update the tests and docs

- `tests/unit/themes.test.ts`: add the id to the list.
- `tests/e2e/preview.spec.ts`: add the id to both lists.
- `tests/e2e/site.spec.ts`: the website shows the last theme to the left of `holo`. Change that name to yours.
- `README.md` and `README.zh-CN.md`: add the id to the `theme` row.

Then run:

```bash
pnpm release
pnpm typecheck
pnpm test
pnpm size
```

`pnpm release` updates the files in `site/public/v1`, which the website's embed code uses. Commit them with your change. `pnpm size` fails if your theme is larger than 5 KB after gzip.

On a Mac, also create the reference screenshots and commit them:

```bash
pnpm exec playwright install chromium
pnpm test:e2e --update-snapshots=missing
```

Look through the new images before you commit them, then run `pnpm test:e2e` once more to confirm that everything passes. If you do not have a Mac, skip this step and say so in the pull request.

## 5. Open a pull request

Include a screenshot of the tall and the wide card, and a sentence on where the idea comes from. By contributing you agree to license your work under the [MIT license](LICENSE).
