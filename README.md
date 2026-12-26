# Atlas Engine

Make an illustrated map that readers can explore in a browser and artists can edit in Inkscape. Keep places and routes in a **world pack** and supply the look of the map in an **art pack**. Change the illustrations without moving a single settlement.

**Draw in your browser.** [Download the current source](https://github.com/Balerion300/atlas-engine/archive/refs/heads/main.zip), extract it and open [editor/index.html](editor/index.html). The [Map Editor](docs/editor.md) starts on the Glass Coast. Paint terrain, place castles and towns, trace waterways and build a journey network. Save an editable project or export a self-contained reader, layered SVG or PNG. The editor works offline and needs no installation. It first appears on the main branch after 0.1.0.

**0.1.0** · [Download the offline demo](https://github.com/Balerion300/atlas-engine/releases/download/v0.1.0/glass-coast-0.1.0.zip) · [Download the engine](https://github.com/Balerion300/atlas-engine/releases/download/v0.1.0/atlas-engine-0.1.0.zip) · [Credits and licences](CREDITS.md) · [Release notes](CHANGELOG.md)

[![The Glass Coast, with four settlements, a mountain road, Lantern Brook and a sea passage](docs/glass-coast.svg)](docs/glass-coast.svg)

*The Glass Coast* © 2026 Atlas Engine contributors · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Open the SVG in Inkscape to edit the named layers.

## New on the main branch

**Compare whole registers.** [Bring missing places to a second chart](docs/editor-transfers.md) with their dated drawings, shields and sources. Try the Glass Coast batch example, open the flagged riverbank in **Review → Check placements** and correct the pilot’s chart independently.

**Edit two charts side by side.** Open [editor/linked.html](editor/linked.html) from the extracted source. Move Spire Hill on the Glass Coast and watch the Pilot’s Chart update. Shift only the drawing to clear a road, compare journeys and check the shield on each date. The [linked map walkthrough](docs/editor-linked.md) covers your own map pair, reviewed changes, rollback and rebuilding both charts.

**Place a new castle on both charts.** Add Shinglewatch to the Glass Coast. Nearby shared landmarks suggest a position on the Pilot’s Chart. Drag it, confirm it or keep the castle on just one chart. Use **Review → Placement accuracy** to [test the estimates](docs/editor-registration.md) against the towns you already know.

Try [continuous riverbanks](docs/rivers.md) on Lantern Brook, [check surveyed distances](docs/placement.md) and [frame neighbouring places together](docs/authoring.md#check-the-harbour-approach). You can also [preserve old place links](docs/redirects.md) and [build a reader without the print sheet](docs/reader-only.md). Use a checkout of `main` for these examples. The 0.1.0 downloads predate these changes.

Open **Layers → Market wards** and change the date to see Spire Hill change hands. Choose **Pilot’s chart** during the harbour survey to explore new soundings. [Design your own layers](docs/thematic.md), [bring a GeoJSON survey](docs/geojson.md) or [open the companion Symbol Editor](https://github.com/Balerion300/atlas-symbol-editor) to build a castle, draw a street plan and save reusable parts.

## Bring your own map

Give your coding agent the engine folder, a map and the [creator brief](docs/creator-brief.md). A short request works too.

> Read AGENTS.md. Use my island map and harbour drawings to make an offline atlas. Let readers search by the old names and follow the coast road. Show me the harbour and the beacon first. Keep the original files untouched.

The [agent instructions](AGENTS.md) cover questions about sources and behaviour, a small working preview and the final handoff. An existing image can form the base sheet with searchable places, journeys and new drawings above it. The creator or agent identifies the places and traces the routes.

To try it yourself, extract the engine ZIP, open a terminal in the engine folder and use Node.js 20 or newer. No installation of packages is required.

```sh
node scripts/atlas.cjs init ../my-map
node scripts/atlas.cjs check ../my-map --json
node scripts/atlas.cjs build ../my-map
```

Open `../my-map/dist/index.html`. The starter island has two dates and a road that measures 34 miles. Edit `../my-map/map.json`, put approved images in `media/`, then repeat check and build. Open `dist/map.svg` in Inkscape. The [authoring guide](docs/authoring.md) walks through an existing map, a new drawing and a full JavaScript adapter.

## Run the example

With the **demo ZIP**, extract the entire folder and open `index.html`. The reader, style study and editable SVG sheets are included. For the **source ZIP** or a checkout, use Node.js 20 or newer and run these commands from the project root.

```sh
node examples/glass-coast/build.cjs
node --test
```

Open `examples/glass-coast/dist/index.html` in a browser. Try a road journey between Reedhaven and Saltbell, then return by sea. Try the river in both directions. Open the separate [style study](examples/glass-coast/index.html) to swap the illustrations or import a palette. The same road measures 172.7 miles with each style.

The base build needs no package installation or server. Run `node scripts/proof.cjs` to regenerate the illustrated sheet above. The optional [tile baker](src/baking.md) uses Sharp. See [Contributing](CONTRIBUTING.md) to enable the pixel and browser tests.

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

Each leg keeps its travel method. [Editing a speed](docs/authoring.md#edit-journey-speeds) updates every leg using that method in the current journey. Set your map's starting rates in `travelRates`. Missing approaches are identified separately. Saved journeys and JSON imports are tied to the world version. Import recalculates geometry and rejects unavailable stops. Text, SVG and print exports use the same measured legs.

Use `measurePoint: [x,y]` on a place when symbol spacing would distort straight-line distances. The drawn line still meets the symbol. Register true local handoffs in the road rules. If the estimated gap equals or exceeds a leg's measured length, the reader omits total travel time. A dated entry can set `relationOrigin` to a ruling seat ID when a house's network covers several holdings. Repeated comparison dates accept a distinct `phase` and otherwise display the illustration title.

Explicit volume switches use session storage for the current view and valid journey draft. They ask before discarding a journey if storage is unavailable. Copied links omit drafts. A new era keeps the place's display name for that period and other dated names remain searchable.

## Distributing your map

The [MIT licence](LICENSE) covers the code and documentation. The sample worlds and illustrations use [CC BY 4.0](LICENSES/CC-BY-4.0.txt). See [Credits](CREDITS.md) for what each covers, including files that mix code and map content. The compiler includes the software notice in the reader. Include the relevant artwork credits when reusing samples.

Keep editable originals and restricted material outside the reader. Build only from trusted sources. Every file a browser receives is accessible to its reader. See the [security notes](SECURITY.md) before sharing.

The package is marked private to prevent accidental npm publication. Install from source or use the downloadable example. Maintainers can follow the [release checklist](docs/releasing.md) to verify and package the two ZIP files.
