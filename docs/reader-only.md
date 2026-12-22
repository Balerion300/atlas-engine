# Build a reader without the editable proof

Use `--reader-only` with `check` or `build` to leave the editor sheet and its separate illustrations out of the reader folder. Run these commands from the Atlas Engine checkout.

```sh
node scripts/atlas.cjs check ../my-map --reader-only --json
node scripts/atlas.cjs build ../my-map --reader-only --json
```

`check` writes nothing. It checks the media this build needs, so it can run on a computer that lacks the print originals. The report lists the files under `images`, the number of survey checks under `placementChecks` and the selected mode under `readerOnly`. A successful reader-only build reports the path to `index.html` and omits the `proof` field.

| Input | Full build | Reader-only build |
| --- | --- | --- |
| Reader files and licence | Included | Included |
| `dist/map.svg` | Editable proof | Omitted |
| `art.symbols[key].svg` | Used by the proof, linked files copied into `dist/` | Skipped |
| `art.sheet`, symbol URLs and paths | Included | Included |

Both modes write into the same `dist/`. Switching to reader-only removes the previous generated proof and files used solely by that proof. A normal build restores them from source. Save hand edits separately before rebuilding. The CLI checks the previous receipt in `.atlas-output.json` and stops on changed or unrecognised files before replacing the output. A failed build can leave an earlier full build in place.

## Try it with the Glass Coast

Start `node` in the checkout root and paste this example. It creates a new sibling folder and stops if that folder already exists. Reedhaven's boat is black on screen and rust-coloured in print. The tower has a separate inline drawing for the proof.

```js
{
  const fs = require('node:fs');
  const coast = require('./examples/glass-coast/build.cjs')();
  const dir = '../coast-demo';
  fs.mkdirSync(dir);
  fs.mkdirSync(dir + '/media');
  const view = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path d="M3 19H29L21 26H8Z"/></svg>';
  const print = view.replace('<path', '<title>Print edition</title><path fill="#863820"');
  fs.writeFileSync(dir + '/media/boat.svg', view);
  fs.writeFileSync(dir + '/media/plate.svg', print);
  coast.art.symbols.port = {url:'media/boat.svg', svg:'media/plate.svg'};
  coast.art.symbols.tower = {paths:coast.art.symbols.tower, viewBox:[-32,-42,64,44],
    svg:'<svg viewBox="0 0 32 32"><title>Tower study</title><path d="M6 28L10 9 16 2 22 9 26 28Z"/></svg>'};
  fs.writeFileSync(dir + '/map.json', JSON.stringify(coast, null, 2));
}
```

Exit Node with `.exit`. Build the full reader and inspect `../coast-demo/dist/map.svg`.

```sh
node scripts/atlas.cjs build ../coast-demo
```

Now request the smaller distribution.

```sh
node scripts/atlas.cjs build ../coast-demo --reader-only
```

Open `../coast-demo/dist/index.html` and search for Reedhaven. Its boat still appears. The output has no `map.svg` or `media/plate.svg`, and the reader data omits the inline tower study. The originals in `../coast-demo/` remain available for the next print run.

## What readers can inspect

**Every distributed file can be copied.** This example intentionally shares the artwork in `media/boat.svg`. A print image also used as a reader URL will ship. Vector paths, hidden layers, notes and alternate dates remain inspectable in the reader files. If artwork must stay private, use a cleared raster render for its browser URL, keep the master outside the distribution, and review the complete output before sharing. Reader-only mode does no image conversion or access control.
