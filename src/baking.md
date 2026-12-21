# Baking a landscape

Use [bake.cjs](bake.cjs) when drawing the same detailed landscape repeatedly makes navigation expensive. Supply a trusted local SVG with a positive `viewBox`, embedded images and internal fragment references. Keep interactive geography, symbols, paths used for routing and labels outside this background. Source files can stay outside the reader folder.

The build runs in Node 20 or newer with the optional `sharp` package available to Node. The browser only needs WebP support. Run this example from the engine directory as a CommonJS script.

```js
const bake = require('./src/bake.cjs');

async function run() {
  const { bounds, tiles, count, bytes } = await bake({
    source: 'art/terrain.svg',
    outDir: 'reader/tiles',
    url: 'tiles/{z}/{x}-{y}.webp',
    baseCols: 3,
    baseRows: 2,
    tileSize: 512,
    maxLevel: 4,
    maxGrid: 3,
    quality: 88,
    onProgress({ written, count }) { console.log(written, '/', count) }
  });
  console.log({ bounds, tiles, count, bytes });
}
run().catch(error => { console.error(error); process.exitCode = 1 });
```

Pass the returned `bounds` to the scene and `tiles` to its art pack. The URL is relative to the reader document. The example uses a three-by-two base grid for a landscape sheet. A portrait sheet twice as tall as it is wide would use one column and two rows. If omitted, the builder recognizes small integer aspect ratios up to six per axis and falls back to one cell. The renderer restores the exact aspect from the SVG bounds.

Each level doubles the resolution on both axes. Grid dimensions double through `maxGrid`, then stay fixed while the tile size doubles through `maxLevel`. The two limits default to the same value. A 512-pixel tile stores 514 pixels on each side including one pixel from the neighbouring tile at each edge. At the outer edge the last pixel repeats. Use `lossless: true` for exact decoded pixels. A transparent field keeps its alpha channel.

Choose a new or empty destination. The builder renders small groups of cells to bound memory and writes each file exclusively. It removes its own generated files on a build error. Check available disk space before raising the maximum level as total pixel count quadruples with each step. Test the optional codec and the edge pixels with `node --test tests/bake.test.cjs`.
