# Atlas Engine

Build a local, zoomable atlas from independent geography and illustration packs. The engine includes a static reader, a journey planner, an editor export and an optional tile baker. Glass Coast is an invented example. Its four places are enough to test every travel mode.

## Run the example

Use Node 20 or newer. From this directory run

```sh
node examples/glass-coast/build.cjs
node --test tests/*.test.cjs
```

Open `examples/glass-coast/dist/index.html` in a browser. Try a road journey between Reedhaven and Saltbell, then return by sea. Try the river in both directions. Open the separate [style study](examples/glass-coast/index.html) to swap the illustrations or import a palette. The same road measures 172.7 miles with each style.

No server or browser dependency installation is required. The optional [tile baker](src/baking.md) uses Sharp. Its pixel tests skip when that package is unavailable.

## Build a catalog

The [ink terrain example](examples/ink-terrain/README.md) contains a standalone Python generator and an editable specimen sheet. It draws individual terrain marks independently of any atlas. It includes no settlement, heraldry, reference map or geographical mask.

```js
const build = require('./src/build.cjs');
const glass = require('./examples/glass-coast/build.cjs')();
build({ outDir: './reader', title: 'Field Atlas', maps: [glass] });
```

Give each map a separate ID. A volume supplies a **world** and **art**. The [example adapter](examples/glass-coast/build.cjs) creates both. The compiler writes a shared engine directory and one script per pack. Only the chosen volume loads in full. Set `catalogSearch: false` on a volume or entry to leave its names out of the other volumes’ search results. The output folder is for builds. The compiler replaces known files there and leaves unrelated media alone. Always prepare a fresh folder for distribution and inspect its contents.

Use the query string to open a particular view, such as `?map=glass-coast&place=reedhaven`. The reader also supports `region`, `era`, `v=x,y,zoom` and `present=1`. Copy view includes selected entries and layer settings. A local file link requires the same files at the same path. Journeys have their own import and export.

### Coordinates and evidence

The catalog compiler accepts an optional `welcome` with `title`, `series`, `intro`, `warning` and one card per volume in `maps`. Each card has an `id`, `title`, optional `note`, `image` and a single-era `reference`. Deep links skip this panel. It can be reopened from More. Supply `compactEraNames` on a world to shorten the date shown in a narrow toolbar. Full labels remain in the native chooser.

The More panel retains the place and includes its ID and date in view links and correction reports. A correction can be copied or downloaded. Set `world.correction` to `false` to disable reports, or provide a `url` and `title` for the editors' contact page. The reader sends no report on its own.

* The [pack resolver](src/packs.js) checks schema 1, stable keys, exact versions, valid dates, finite planar coordinates, a positive miles-per-unit scale and layer order. An explicit `null` scale enables map units without travel times.
* A world has `name`, `bounds: [left,top,width,height]`, `eras`, `defaultEra`, `places` and optional `views`, `labels`, `notes` and `layers`. East is right and south is down. Every location uses a stable ID. A place can restrict its `available` eras and supply partial fields in `dates[era]`.
* Entries can carry descriptions, confidence, aliases, evidence links as pairs of text and URL, relationships, and historical views. Give unlocated notes `unplaced: true` without coordinates. Use `historyWarning` for sensitive comparisons. Include only content intended for the reader. A hidden layer remains downloadable.
* One volume can have many rectangular views. Use `highlights` with four pairs of view ID and place ID to put illustrated shortcuts in the empty margins of a whole-map view.

### Drawing and editing

An art pack declares the exact `world` and `worldVersion`. Assign symbols by kind in `defaults`, override by ID in `byPlace` and optionally by era. Each entry resolves its current date, then the wildcard, kind and plain pin. Place shields in `shields[id][era]`. Icons may supply a higher-detail `{symbol,zoom,size}` in `detail`.

The [renderer](src/renderer.js) handles tiles with adjacent-level lookahead, ordered paths, symbols, text collisions and pointer picking. The reader supports keyboard travel around the map and touch gestures. A graphic layer consists of a stable ID and features made from point arrays, SVG path data or circles. Per-layer styles can be overridden in `art.layerStyles`. Use `art.layers` for ornament and `art.layerOrder` to interleave it with geography. Reordering cannot silently discard a registered layer.

The [editor exporter](src/svg.md) creates named Inkscape layers and live text. Pass vector originals to embed self-contained artwork. Use `region: viewId` to frame a regional page, keeping the original coordinate system and filtering objects outside it. Crossing paths retain their full geometry beyond the page.

### Journeys

[Roads](src/roads.js) allow transfers only at registered junctions. The [planner](src/travel.js) accepts stable site IDs in the road rules, a sea graph of ports, ordered paths and nodes, and rivers made of downstream reaches joined at known confluences. Use the example for the exact data shapes. Modes appear only when their data is present.

A new leg retains its own travel method and daily rate. The default rates are illustrative and can be overridden in `travelRates`. Missing approaches are identified separately. Saved journeys and JSON imports are tied to the world version. Import recalculates geometry and rejects unavailable stops. Text, SVG and print exports use the same measured legs.

Use `measurePoint: [x,y]` on a place when symbol spacing would distort straight-line distances. The drawn line still meets the symbol. Register true local handoffs in the road rules. If the estimated gap equals or exceeds a leg's measured length, the reader omits total travel time. A dated entry can set `relationOrigin` to a ruling seat ID when a house's network covers several holdings. Repeated comparison dates accept a distinct `phase` and otherwise display the illustration title.

Explicit volume switches use session storage for the current view and valid journey draft. They ask before discarding a journey if storage is unavailable. Copied links omit drafts. A new era keeps the place's display name for that period and other dated names remain searchable.

## Distribution boundary

This repository is private. No public license has been selected. Keep independent worlds, third-party reference files, commissioned media and deployment outputs in their own projects. Pack JavaScript and vector sources are trusted build inputs. Load only material reviewed by the publisher. For an untrusted exchange format use a validated data importer, such as the restricted palette importer in the style study.
