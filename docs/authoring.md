# Build your first illustrated map

If one chart already has a fuller register, follow the [Glass Coast transfer example](editor-transfers.md). It covers a dated batch, placement warnings, a correction on one chart and extra room for print leaders.

To work visually, start with the [Map Editor](editor.md). Its saved `map.json` works directly with the commands below. The editor keeps a separate block of drawing controls alongside the normal world and art. The reader compiler excludes that block.

If you have both a regional sheet and an overview, [register the pair](editor-linked.md) and try the two Glass Coast surveys. You can edit shared places, compare [journeys](editor-network.md), trace [channels](editor-channels.md) over [high-resolution tiles](editor-tiles.md) and [carry reviewed corrections forward](editor-rebase.md) when a survey changes.

For a tower on a bank or a harbour facing the sea, [set the drawing anchor](editor-linked.md#draw-on-one-side-of-a-pin) to keep the picture on the intended side as it scales. The geographic pin and route distances stay fixed.

Use **Review → Placement accuracy** to [check automatic estimates](editor-registration.md) against confirmed landmarks. Spread your control points across the area and check the largest misses before adding new sites.

Start with two known places and one route between them. Once the positions, route length and printed labels agree, you have a useful baseline for adding more detail. You can change the drawings at any point without moving a single stop.

## Start with an existing image

Follow the [three commands in the README](../README.md#bring-your-own-map) to make a local project. Open the [starter JSON](../examples/bell-island/map.json) in a text editor. Your own copy lives in `../my-map/map.json`. All commands run from the engine directory.

1. Put a reader-ready copy of the image in `../my-map/media/`. For a 2400 × 1600 scan, set `"sheet": "media/coast.png"` in `art` and `"bounds": [0, 0, 2400, 1600]` in `world`. The image fills those bounds. A mismatched aspect ratio stretches it. A sheet remains one linked image on a separate Inkscape layer. Use vector features for individually editable terrain.
2. Replace the starter geography, names, dates, symbols and credits. Start with `world.layers: []` if the scan supplies all the terrain. Remove `roads` and `roadRules` until you trace a route. Use matching `world.id` and `art.world`. A physical sheet may start with `places: []`. A point 300 pixels from the left and 550 from the top has `"x": 300, "y": 550`. Set `milesPerUnit` to `null` until you have a scale.
3. Use a simple pin for now by clearing `art.defaults`, `art.byPlace` and `art.symbols` to `{}`. For a drawing, add `"beacon": {"url":"media/light.webp","width":160,"height":200}` to `art.symbols`. Add `"tower": "beacon"` to `art.defaults`. Check the image anchor at whole-map and street scales.
4. Run check and build again. Keep the whole `dist/` folder together. Rebuilding checks `.atlas-output.json` beside your project and stops if a generated file has changed or a new file appears in `dist/`. Save hand edits elsewhere. Move an old reader aside to start with a clean output folder.

The CLI accepts local PNG, JPEG, WebP and self-contained SVG images under `media/`. Use short filenames with letters, digits, hyphens or underscores and match case exactly. It copies the base sheet and images declared in the symbol library, including alternate artwork. Remove unused definitions before sharing. Leave reference-only files outside the project. For a very large sheet, use the [tile baker](../src/baking.md) and a JavaScript adapter.

### Turn a request into settings

| What the creator wants | What to set or check |
| --- | --- |
| Find the harbour by a second name | Add `"aliases": ["Old Landing"]` to the place. Test both searches. |
| Show the earlier settlement | Set `world.defaultEra` and change the name in `dates[era]`. Use `art.byPlace[id][era]` for its drawing. |
| Keep names on, reveal illustrations at closer zoom | Set `showLabels`, `showIcons` and `autoIcons` to true in `art.theme`. Try `"iconMinZoom": 3` on a place. A selected place can reveal its art sooner. |
| Let readers switch off the route lines | Give the layer an ID and name. Set `"visible": false` to start hidden. The router uses `world.roads` independently. |
| Keep positions uncertain | Put an unlocated entry in `world.notes` with `"unplaced": true`. Record evidence and confidence separately. |
| Estimate journeys at local speeds | Set a positive scale and override rates such as `"travelRates": {"foot": 16, "horse": 32}` in miles per day. Test both directions. |

`check --json` returns the world ID, place count, layer IDs, available dates, journey modes, images and warnings. An error returns `ok: false`, an `errors` array and exit status 1. Check also runs the compiler, journey setup and SVG export in memory. It cannot verify historical accuracy, licence terms, image decoding or whether labels fit a phone screen. Compare the rendered result with the sources.

## A working island in one file

For automated imports or multiple volumes you can build the same Bell Island example in JavaScript. Use Node.js 20 or newer. Save this as `starter.cjs` at the root of your engine checkout. Reserve `starter-reader/` and `starter-proof.svg` for generated output. Running the script again replaces the generated files.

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

For a selected junction among several crossings, or a straight continuation, use `roadRules.connections`. Each entry supplies the two road names in `roads` and a shared `point` in drawing units. The point must lie on both paths. For instance, a short road ending at Spire Hill can connect to the Ridge road with `{roads:['Ridge road','Beacon road'], point:[340,252]}`.

For sea and river travel, study the [Glass Coast pack](../examples/glass-coast/build.cjs) and its [journey checks](../tests/travel-example.test.cjs). Sea routes connect port IDs through ordered indices into `sea.nodes`. River reaches run downstream. A tributary ends at the beginning of its downstream `parent` by default. To enter partway along it, set `joinAt` on the tributary to the exact meeting point. This must be the tributary’s last coordinate and lie on the parent. Try the same trip in reverse to check upstream timing.

To use a Symbol Editor tree, give a symbol a `drawing` with `name`, `tree` and `anchor`. Specify the symbol’s `viewBox` relative to the anchor. The importer validates the tree and places its registration at the local origin. Adjacent features with the same `artGroup` string form one selectable group in the print SVG. Set `art.theme.clipSheet` to trim vector terrain to the page and `art.theme.fitMarks` to shrink icons and type on small sheets. Both options are off by default.

### Edit journey speeds

In the Glass Coast reader, plan a **Road** journey on foot from Reedhaven to Saltbell. Change **Miles per day** from 18 to 36. The journey still measures 172.7 miles and the time drops from 9.59 to 4.8 days. Set **Next leg** to **Sea**, return to Reedhaven and try changing the ship's speed. Only the return time and the journey total should change.

**Next leg** and **Travel by** choose how to continue. Editing a speed also updates all existing legs using that method in the open journey. Walking has one speed across roads, straight lines and drawn paths. Upriver and downriver speeds can be changed independently. Exports reflect the current times. Previously saved copies stay intact.

When opening a journey the planner uses the last recorded speed for each method. Older journeys with mixed speeds keep those differences until the reader edits the corresponding speed. Custom controls can call `planner.setPace('foot', 24)` to update walking throughout the journey or `planner.setPace('foot', 24, undefined, {nextOnly: true})` to set the speed for future legs only.

### Collect corrections

By default **Suggest a correction** lets visitors copy or save a report. To try email drafts on Glass Coast, merge this setting into `world` and rebuild. The example address is fictional.

```json
{ "correction": { "email": "atlas+feedback@example.invalid" } }
```

Select Reedhaven, open **Suggest a correction**, enter a note and choose **Open email draft**. The visitor reviews and sends the message in their email app. It includes the note, date, place and map view. The reader sends nothing itself. Webmail users can select the address and copy or save the report. Draft links over 1,800 characters fall back to those options.

Use one public mailbox in plain ASCII, without a display name. Plus tags are supported. The address appears when the panel opens and is also readable in the published world data. You can also set `world.correction.url` and an optional `title` for a separate contact link. Set `world.correction` to `false` to hide the tool.

## Replace the art

| Goal | Where to edit |
| --- | --- |
| Change the palette | Set `art.theme.land`, `ocean`, `ink` and `accent`. A fill such as `'$land'` follows the theme. |
| Draw a new marker | Use an array of SVG path strings in `art.symbols`. The shortcut uses a viewBox of `-32 -42 64 44`. The first path uses the paper colour and later paths use the accent. |
| Use an image | Use a symbol such as `{url: 'media/tower.webp', width: 160, height: 200}`. Copy the image to the matching location beneath the reader folder. |
| Change a single site | Choose a symbol in `art.byPlace[placeId][era]`. Resolution checks the era, then `'*'`, then the default for the base place kind, then a point marker. |
| Add decorative terrain | Supply `art.layers`. To interleave these with geography, list each layer ID exactly once in `art.layerOrder`. See [Terrain in ink](../examples/ink-terrain/README.md). |

The [editable SVG guide](../src/svg.md) covers embedding original vector symbols for print. For dense scenery, the [tile guide](../src/baking.md) explains how to prepare a browser background with the optional Sharp dependency.

## Check the harbour approach

Build the [Glass Coast](../examples/glass-coast/build.cjs) and search for **Old Quay**. This opens Reedhaven. Follow **Local places** to Spire Hill, then back. Both cards show the approach to the harbour, even on a narrow phone. Each stop keeps its own position for measuring a journey.

```js
const approach = [80, 154, 340, 270];
const visits = {
  reedhaven: {aliases: ['Old Quay'], related: [['Spire Hill', 'spire-hill']], bounds: approach},
  'spire-hill': {aliases: ['Lantern Watch'], related: [['Reedhaven', 'reedhaven']], bounds: approach}
};
```

Merge those fields into the corresponding place records. `bounds` gives the area to show as `[left, top, width, height]`. Each `related` pair supplies the link text and a current entry ID. Use [redirects](redirects.md) for a retired ID. Give genuinely different places separate IDs even if they share an illustration.

- Align a symbol to a quay or gate with `anchor: [0.5, 1]` for the bottom centre, or `[0, 0.5]` for the middle of its left edge. Fractions outside the image can align a landmark beside the pin. A place can override the anchor of its symbol. `offset` nudges the drawing in display units. Both keep the survey coordinates fixed.
- Add [placement checks](placement.md) to catch changes in distance to another place or a traced road, bank or shore. Check both the pin and its drawing at several zoom levels. [Layered river strokes](rivers.md) keep the banks open where channels meet.
- Use `dates[era]` for changes in name, aliases, icon or travel eligibility. Set `route: false` to exclude a place from new journey choices in that era. Use `available` on an unplaced note to limit the dates on which it appears in the reader and proof.

## Assemble a distribution

For a JSON project, use [reader-only builds](reader-only.md) to omit the editable sheet and its separate print assets. Review the files after each build.

- Keep editable source packs and generated readers in separate directories. Pass multiple `{world, art}` objects in `maps` for a catalogue. Give every world its own ID.
- Use three-part versions such as `1.1.0`. Set the art pack's `world` and `worldVersion` to the exact world it targets. Increment the world version when changing geography. Saved journey imports depend on that version.
- Build from trusted local inputs into an empty output folder. The compiler writes `index.html`, `catalog.js`, `engine/` and `data/`. Copy any referenced media with relative paths intact. Reusing an output folder can leave old files behind.
- Share only the reviewed reader folder and required notices. Readers can inspect every file you include, even hidden layers, earlier dates and embedded path strings. Keep private material outside the distributed packs. Check the browser copy after moving it away from your source tree.

## Brief a coding agent

Give the agent the map, the asset directory, what you may distribute, your reference distances and any disputed locations. An example brief follows.

> Turn my sheet into a separate world and art pack. Preserve its viewBox, give each place a stable ID and use the scale bar to calibrate the planner. Keep disputed positions in the gazetteer. Trace documented roads once and use the same points for drawing and travel. Show me a local reader, an editable proof and the result of checking two known distances. List missing references and the files intended for distribution. Keep the work local.

### Draw and edit a symbol in JavaScript

Run `node examples/glass-coast/illustration.cjs` to print an editable SVG with two watchtowers. The second roof has a different colour. The sample is separate from the map so experimenting never overwrites your art pack.

Import `shape, path, group, place, edit, render` from `src/illustration.cjs` in a Node build script. A shape takes a tag, an ordered attribute object and optional children. A path takes its SVG path data and paint attributes. A group adds an Inkscape label. Keep the SVG and Inkscape namespace declarations on the enclosing document as in the example. Child order is paint order. Wrap a node or array with `place(children, x, y, scale, angle)` to scale around the local origin, rotate in degrees and then translate. The default scale is one and rotation is zero. Treat nodes as immutable.

Use `edit(pair, [1,0,1], change)` to replace the roof inside the second placement. The callback returns a new node. Only the addressed branch is copied. Change the shared tower definition before placement to update both. Child indices belong to a particular revision, so store a stable component identifier for long-lived editor selections. Keep the tree as your editable source. Render it to SVG, then export your reader image at its existing viewBox and anchor.

Use trusted local drawing code. This helper escapes text and attributes but is not a sanitizer for uploaded SVG or untrusted URLs. It runs at build time and adds no reader dependency.

## Import a drawing from Atlas Symbol Editor

[Atlas Symbol Editor](https://github.com/Balerion300/atlas-symbol-editor) saves one drawing as JSON. In a trusted build adapter, load it as data. Supply the available dates, the affected maps and the current SVG fragments from your project. This Glass Coast example previews a change for one survey.

```js
const {planImport} = require('./src/symbol-import.cjs')
const {pair} = require('./examples/glass-coast/illustration.cjs')
const {render} = require('./src/illustration.cjs')
const file = require('node:fs').readFileSync('Beacon.json','utf8')
const slots = [{era:'survey', maps:['Glass Coast'], before:render(pair)}]
const plan = planImport(file, slots, 'survey')
console.log(plan.digest, plan.changes.map(c => [c.era,c.maps,c.changed]))
```

Use a literal '*' to select all supplied slots. Compare before and after at the same scale. The imported anchor moves to the local origin. Store the original symbol data and apply the translation only once. Recompute the digest before accepting a review and bind approval to your own target ID and source revision too. Never let a drawing choose a destination path. The helper does no file writes. Save accepted overrides separately and retain the prior generation. A newly proposed era must first be registered by the map author.

Only supported editor nodes, local paint and allowlisted attributes are accepted. The adapter supplies trusted before fragments. Review large drawings and check geometry and raster bounds in the target renderer before publishing.

## Illustrations and thematic views

The [companion editor](https://github.com/Balerion300/atlas-symbol-editor) runs offline. On Glass Coast, open Highmere, choose **Settlement** and set **Landmark** to **Current drawing**. Switch between a harbour town and a walled village. Choose **Build around drawing** to keep the original castle as editable layers. **Save JSON** produces one drawing for the import helper above. **Collections** keeps a separate working library of reusable parts and generator settings.

For a map with several interpretations, start with the [Glass Coast overlays](thematic.md). **Market wards** shows a dated boundary. **Pilot’s chart** uses an external [GeoJSON survey](geojson.md) and a separate map key. Each combination can be refined in the reader, shared by link and exported from the project into named layers.

## Roads that change by date

A road drawn from narrative evidence can use its own named vector layer, a contrasting stroke and a dash pattern. Pass the same points to the road network. Glass Coast has an earlier `charter` date and a later `survey`. To restrict Ridge road to the survey, set the following fields before building.

```js
world.roadRules.available = {'Ridge road':['survey']}
world.roadRules.notes = {'Ridge road':'Reconstructed course. Mileage is approximate.'}
```

Set the visible road feature's `available` array to the same dates. Unlisted roads remain available at all dates. The planner excludes inactive roads from stops, free taps, junctions and through routes, including when restoring a saved journey. A layer visibility switch only changes the artwork. Use `available` for historical restrictions. Add a road note to distinguish inferred mileage in journey details. Reuse identical caveats for adjacent sections to show them only once per leg.

For short local features such as a dock approach at Reedhaven, add `sketch:{minZoom:28,caption:'Jetty · sketch'}` to a polyline feature. The canvas reader shows a labelled enlargement while the line spans at most 65 screen pixels. It follows the labels and layer switches. Use a short caption. The sketch is a reading aid. It does not change snapping, coordinates, SVG geometry or mileage.
