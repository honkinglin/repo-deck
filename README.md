<img src="site/public/logo.svg" alt="" width="72" height="72">

# RepoDeck

English | [简体中文](README.zh-CN.md)

Turn any public GitHub repository into a collectible card for your website. Cards tilt, shine and flip in 3D with WebGPU, and fall back to a flat Canvas version where WebGPU is not available.

![The same repository as holo and relic cards](docs/images/wide.png)

**[Make a card](https://honkinglin.github.io/repo-deck/)**: enter a repository, pick a theme, and copy the code.

## Quick start

Paste this where you want the card to appear:

```html
<script type="module" src="https://honkinglin.github.io/repo-deck/v1/repo-card.js"></script>
<repo-card repo="vitejs/vite" theme="holo"></repo-card>
```

There is nothing to install and no token to create. The script has no runtime dependencies, and the 3D code and each extra theme are only downloaded when a card uses them.

The `/v1/` address only changes when a new version is released, and it stays compatible with the code above. The same file without `/v1/` follows the `main` branch and can change at any time.

To show a wall of someone's repositories, use `<repo-deck>`:

```html
<script type="module" src="https://honkinglin.github.io/repo-deck/v1/repo-card.js"></script>
<repo-deck user="vitejs" theme="relic" limit="6"></repo-deck>
```

> [!NOTE]
> GitHub removes scripts from READMEs, so live cards do not work there. Export a PNG from the [generator](https://honkinglin.github.io/repo-deck/) and use it as an image instead.

## Options

### `<repo-card>`

| Attribute | Values | Default |
| --- | --- | --- |
| `repo` | `owner/name` | |
| `theme` | `holo`, `relic`, `pixel`, `ink`, `dither`, `toon`, `dream`, `gilded`, `myth`, `collage`, `craft`, `mech`, `rally` | `holo` |
| `layout` | `wide` (480×270), `tall` (320×448) | `wide` |
| `mode` | `2d` to turn off 3D | 3D when available |
| `data-src` | URL of a snapshot file, see [Rate limits](#rate-limits) | |

A wide card switches to the tall one when it has less than 400px of space, so the text stays readable on phones.

![Tall holo, relic, pixel, ink, dither, toon, dream, gilded, myth, collage, craft, mech and rally cards](docs/images/themes.png)

### `<repo-deck>`

| Attribute | Values | Default |
| --- | --- | --- |
| `user` | A user or organization | |
| `sort` | `stars`, `pushed`, `name` | `stars` |
| `limit` | 1 to 100 | `12` |
| `theme`, `layout`, `mode`, `data-src` | Same as `<repo-card>` | |

The wall leaves out forks. It picks from the 100 most recently pushed repositories, so older ones may be missing for accounts with more than 100.

### Rarity

The frame color and the number of gems depend on the star count: one gem below 100 stars, two from 100, three from 1,000 and four from 10,000.

## Rate limits

Cards read public data from the GitHub API directly in the visitor's browser. GitHub allows 60 requests per hour for each IP address. One card or one wall uses one request, and the result is cached in the browser for 6 hours. When the limit is reached, a card shows its cached data, or explains when to try again if it has none.

If your page has many cards or many visitors, use a snapshot file so that no API requests are made:

1. In the [generator](https://honkinglin.github.io/repo-deck/), select **Use a snapshot file** and click **Download snapshot**.
2. Put `card.json` next to your page.
3. Point the card to it:

```html
<repo-card repo="vitejs/vite" data-src="./card.json"></repo-card>
```

Walls work the same way with `deck.json`. Snapshots do not update by themselves, so download a new one when you want fresh numbers. Avatars are still loaded from GitHub.

## Install from npm

If your site has a build step, you can install the package instead of loading the script from our address:

```bash
npm install repo-deck
```

```js
import 'repo-deck';
```

Then use `<repo-card>` and `<repo-deck>` as above. TypeScript types are included. The import is safe during server-side rendering, and the cards appear once the page runs in a browser.

## Host it yourself

Run `pnpm install` and `pnpm build`, then copy every `repo-card*.js` file from `dist/` to your server. Keep them in the same folder: `repo-card.js` loads the 3D code, the themes and the emoji names from there.

## Development

You need Node.js 22.12 or later and pnpm.

| Command | What it does |
| --- | --- |
| `pnpm dev` | Preview every card state with sample data at `localhost:5173` |
| `pnpm dev:site` | Run the generator at `localhost:5174` |
| `pnpm typecheck` | Check types |
| `pnpm test` | Run unit tests |
| `pnpm test:e2e` | Run browser tests. The reference screenshots are for macOS |
| `pnpm release` | Build the library into `site/public/v1`, the files that websites load. Run it when a change is ready for everyone, then commit the result |
| `pnpm size` | Build the library and check its size |

## Contributing

New themes are welcome. The [theme guide](CONTRIBUTING.md) has a complete example to start from.

## License

[MIT](LICENSE). The website uses the [Chakra Petch](https://fontsource.org/fonts/chakra-petch) typeface, which has its own license, the [SIL Open Font License 1.1](site/public/OFL.txt).
