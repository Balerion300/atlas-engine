# An editable atlas sheet

**Crowded settlements.** Use a nonnegative `leaderReach` in output pixels to try additional positions for illustrated sites that would otherwise move to the hidden detail layer. The default is zero. The [Glass Coast batch example](../docs/editor-transfers.md#fit-a-crowded-print-sheet) explains the tradeoff. Inspect the result, including leader lines, source pins and any remaining omissions. A placement warning is retained as `data-placement-review` on the editable groups.

[svg.cjs](svg.cjs) writes an SVG string in Node without requiring a browser or graphics package. Supply the same world and art objects as the reader. Each world layer becomes a named Inkscape layer. Geometry stays editable even when a feature has no click target in the browser.

```js
const fs = require('node:fs');
const exportSVG = require('./src/svg.cjs');
const xml = exportSVG(world, art, {
  era: world.defaultEra,
  scale: 1,
  symbols: { port: fs.readFileSync('port.svg', 'utf8') }
});
fs.writeFileSync('sheet.svg', xml);
```

The example assumes the caller has loaded the packs. `scale` is the number of printed CSS pixels per world unit. Increasing it gives lettering and landmarks more room while preserving the original coordinates and viewBox. A terrain tile set is a reader asset. Supply the underlying editable features as `world.layers` to print the terrain.

**Editing symbols.** The exporter looks up each resolved art key in the optional `symbols` object, then uses the art pack's regular path or image definition. Inline drawings must be trusted, self-contained SVGs with a viewBox or dimensions, presentation attributes and local fragment references. The exporter scopes internal IDs and gradients per drawing. It does not rewrite CSS selectors, scripts or external resources. Ordinary image filenames stay linked relative to the output document. In Inkscape, use **Edit → Clone → Unlink Clone** to customize one instance. Positions, leaders, symbols, shields, geographic names and place names are on independent layers. Text remains text.

**Reviewing a proof.** The sheet resolves one date at a time. It lays out the full set of applicable names and illustrations, including detail that normally appears only after zooming. It estimates text widths from character classes. Check type alignment with the final fonts installed. The hidden Further detail layer preserves entries that could not be fitted at this scale or were hidden by the source groups. Registered pins retain their original coordinates. The separate hidden Gazetteer notes list has no map positions. Feature notes are available as object descriptions and the SVG metadata records counts for review. Run `node --test tests/svg.test.cjs` to check the export format.
