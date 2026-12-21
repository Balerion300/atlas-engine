# Build your first illustrated map

Start with two known places and one route between them. Once the positions, route length and printed labels agree, you have a useful baseline for adding more detail. You can change the drawings at any point without moving a single stop.

## A working island in one file

Use Node.js 20 or newer. Save this as `starter.cjs` at the root of your engine checkout. Reserve `starter-reader/` and `starter-proof.svg` for generated output. Running the script again replaces the generated files.

```js
const fs = require('node:fs');
const path = require('node:path');
const build = require('./src/build.cjs');
const exportSVG = require('./src/svg.cjs');

const ridge = [[100, 220], [250, 140], [400, 220]];
const world = {
  schema: 1, id: 'bell-island', version: '1.0.0', name: 'Bell Island',
  bounds: [0, 0, 500, 340], milesPerUnit: 0.1,
  eras: ['survey', 'watch'], defaultEra: 'watch',
  eraNames: {survey: 'First survey', watch: 'The new watch'},
  places: [
    {id: 'bell', name: 'Bell Quay', kind: 'port', x: 100, y: 220,
     description: 'Fishing boats shelter in a small cove along the western shore.'},
    {id: 'hill', name: 'Watch Hill', kind: 'tower', x: 400, y: 220,
     dates: {
       survey: {name: 'Bare Hill', kind: 'hill', description: 'A cairn marks the summit.'},
       watch: {description: 'A beacon warns ships of the reef.'}
     }}
  ],
  roads: {'Ridge road': ridge},
  roadRules: {sites: {'Ridge road': ['bell', 'hill']}},
  layers: [
    {id: 'island', name: 'Shore', features: [
      {d: 'M100 220 Q25 155 116 96 T300 75 Q462 86 451 222 Q332 319 163 275 Z',
       style: {fill: '$land', stroke: '$ink', width: 2}}
    ]},
    {id: 'roads', name: 'Roads', features: [
      {points: ridge, style: {stroke: '$accent', width: 2, dash: [6, 4]}}
    ]}
  ],
  credits: ['Bell Island © 2026 Atlas Engine contributors · CC BY 4.0'],
  links: [['CC BY 4.0', 'https://creativecommons.org/licenses/by/4.0/'],
          ['Source', 'https://github.com/Balerion300/atlas-engine']]
};

const art = {
  schema: 1, id: 'bell-ink', version: '1.0.0',
  world: world.id, worldVersion: world.version,
  theme: {ocean: '#94bdc8', land: '#efe0b3', ink: '#293d41', accent: '#a94726'},
  defaults: {port: 'boat', tower: 'beacon'},
  byPlace: {hill: {survey: 'cairn'}},
  symbols: {
    boat: ['M-23 -13 H23 L13 -5 H-13 Z M0 -13 V-37 L-19 -16 H0', 'M4 -34 L18 -16 H4 Z'],
    cairn: ['M-18 -5 L-12 -14 H12 L18 -5 Z M-9 -14 L-5 -21 H5 L9 -14 Z'],
    beacon: ['M-12 -5 L-8 -28 H8 L12 -5 Z', 'M-14 -28 L0 -40 L14 -28 Z']
  }
};

build({outDir: path.join(__dirname, 'starter-reader'), title: world.name, maps: [{world, art}]});
fs.writeFileSync(path.join(__dirname, 'starter-proof.svg'), exportSVG(world, art, {era: 'watch'}));
```

Run `node starter.cjs` from the repository root. Open `starter-reader/index.html` in a browser. The example runs from disk and uses only the engine and Node's built-in modules.

1. Search for **Watch Hill**. Change **Date** to **First survey** and look for **Bare Hill** and its cairn. The location keeps the ID `hill` in both eras.
2. Select **Journey → Road** and add Bell Quay and Bare Hill. The road measures **34 miles**. Clear the journey and repeat in **Straight** mode for **30 miles**. Each road segment spans 150 units east and 80 vertically, giving 170 units along each diagonal.
3. Open `starter-proof.svg` in Inkscape. Inspect **Layers and Objects** for the shore, roads, place names and symbols. Save manual edits under another filename. The next build reads the source packs.

## Bring your own geography

**Choose one coordinate system.** The reader uses a flat sheet. `bounds` gives the left edge, top edge, width and height in map units. X increases to the right and Y increases downward. An SVG's `viewBox` makes a convenient frame. Project geographic coordinates before importing them. Place every layer, landmark and route in the same frame.

**Check the scale.** Divide a known distance in miles by its length in map units. For a winding reference, sum the lengths of its segments first. Check a second baseline in another part of the map. Use `milesPerUnit: null` for an uncalibrated drawing. The planner will report map units and omit travel times.

**Keep IDs stable.** Use unique slugs such as `north-quay` for places, labels, notes and searchable features. Use `dates[era]` for alternate names and descriptions and `available: ['watch']` for a site that appears in only one era. A new era can change the artwork without changing the route network. For a different coastline or road network, supply a separate volume. A place without a defensible position can go in `world.notes` with an ID, name, description and `unplaced: true`.

**Trace each route once.** The example shares `ridge` between the drawn feature and the road network. A visible stroke alone supplies no routing data. Reference place IDs in `roadRules.sites`. When two roads meet at a single verified crossing, add their names as a pair in `roadRules.junctions`. Leave a bridge over a separate road disconnected. Review reported approach gaps before publishing a journey estimate.

For sea and river travel, study the [Glass Coast pack](../examples/glass-coast/build.cjs) and its [journey checks](../tests/travel-example.test.cjs). Sea routes connect port IDs through ordered indices into `sea.nodes`. River reaches run downstream. A tributary's last point should coincide with the start of its downstream `parent` reach. Try the same trip in reverse to check upstream timing.

## Replace the art

| Goal | Where to edit |
| --- | --- |
| Change the palette | Set `art.theme.land`, `ocean`, `ink` and `accent`. A fill such as `'$land'` follows the theme. |
| Draw a new marker | Use an array of SVG path strings in `art.symbols`. The shortcut uses a viewBox of `-32 -42 64 44`. The first path uses the paper colour and later paths use the accent. |
| Use an image | Use a symbol such as `{url: 'media/tower.webp', width: 160, height: 200}`. Copy the image to the matching location beneath the reader folder. |
| Change a single site | Choose a symbol in `art.byPlace[placeId][era]`. Resolution checks the era, then `'*'`, then the default for the base place kind, then a point marker. |
| Add decorative terrain | Supply `art.layers`. To interleave these with geography, list each layer ID exactly once in `art.layerOrder`. See [Terrain in ink](../examples/ink-terrain/README.md). |

The [editable SVG guide](../src/svg.md) covers embedding original vector symbols for print. For dense scenery, the [tile guide](../src/baking.md) explains how to prepare a browser background with the optional Sharp dependency.

## Assemble a distribution

- Keep editable source packs and generated readers in separate directories. Pass multiple `{world, art}` objects in `maps` for a catalogue. Give every world its own ID.
- Use three-part versions such as `1.1.0`. Set the art pack's `world` and `worldVersion` to the exact world it targets. Increment the world version when changing geography. Saved journey imports depend on that version.
- Build from trusted local inputs into an empty output folder. The compiler writes `index.html`, `catalog.js`, `engine/` and `data/`. Copy any referenced media with relative paths intact. Reusing an output folder can leave old files behind.
- Share only the reviewed reader folder and required notices. Readers can inspect every file you include, even hidden layers, earlier dates and embedded path strings. Keep private material outside the distributed packs. Check the browser copy after moving it away from your source tree.

## Brief a coding agent

Give the agent the map, the asset directory, what you may distribute, your reference distances and any disputed locations. An example brief follows.

> Turn my sheet into a separate world and art pack. Preserve its viewBox, give each place a stable ID and use the scale bar to calibrate the planner. Keep disputed positions in the gazetteer. Trace documented roads once and use the same points for drawing and travel. Show me a local reader, an editable proof and the result of checking two known distances. List missing references and the files intended for distribution. Keep the work local.
