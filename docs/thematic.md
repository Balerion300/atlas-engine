# Thematic layers and saved views

Use the same coastline, places and routes for a chart of reefs, a commercial map or a history of local boundaries. Readers can compare dates, combine layers and share the view. Each overlay has its own switch and can have a key and opacity slider.

## Try the Glass Coast

Run `node examples/glass-coast/build.cjs` and open `examples/glass-coast/dist/index.html`. The first view keeps all extra overlays off. Open **Layers** and choose a combination from the first menu.

| Combination | What to look for |
| --- | --- |
| Market wards | At **First charter**, Spire Hill belongs to the blue Highmere ward. Change to **Harbour survey** and find it west of the new boundary along Lantern Brook. |
| Field survey | Compare the low tidal reed beds with purple heath in the hills. Turn off Local resources to see only habitats. |
| Freight network | The pack trains follow Ridge road. Coastal shipping follows the same passage the journey planner measures. |
| Pilot’s chart | At **Harbour survey**, follow the pilot’s track around the uncharted patch in the [eastern soundings](../examples/glass-coast/survey.geojson). The first charter contains no reef survey, so these layers and the preset are absent at that date. |

Move an opacity slider and close the drawer. **Map key** explains the visible overlays. A layer at 0% leaves no clickable paths. Search for **Outer Bank** at the survey date and choose **Show on map** to reveal a hidden shoal.

Under **Save or share layers**, enter a name and choose **Save**. Choose the combination again to recall it, enter the same name to update it, or remove it while selected. This keeps layer switches, opacity and lettering or symbol settings in the browser for that map version. The current date, camera and journey stay independent. A fresh visit still starts at the creator’s defaults.

**Copy view link** includes the current map, date, centre, zoom, selected entry and effective layer changes. The name of a saved combination stays local. The link still works if browser storage is blocked. A local file link requires the same files at the same path. Share a journey separately.

For geometry in a separate file, follow the [GeoJSON walkthrough](geojson.md). It uses the same survey as the Pilot’s chart.

## Add a layer

Put this object in `world.layers` at the desired drawing position. These sample coordinates use the Glass Coast sheet. Insert filled polygons below roads and landmarks so that the important lines remain clear.

```json
{
  "id": "reed-beds",
  "name": "Reed beds",
  "category": "Habitats",
  "visible": false,
  "adjustable": true,
  "opacity": 0.65,
  "style": { "fill": "#439769", "stroke": "#235e48", "width": 1.6 },
  "legend": [{ "type": "area", "label": "Tidal marsh" }],
  "features": [
    { "id": "low-marsh", "name": "Low marsh", "kind": "Wetland",
      "closed": true, "points": [[377,427],[397,398],[389,379],[416,363],[432,398],[413,436]] }
  ]
}
```

Give each layer a stable ID. A named feature with its own ID is searchable even while the layer is switched off. Reuse an existing symbol or register your own drawing in the art pack. If you have an explicit `art.layerOrder`, include each new ID once.

| Field | Meaning |
| --- | --- |
| `category` | Layers with the same heading appear together in the drawer. The default heading is Geography. Grouping leaves the paint order intact. |
| `visible` | Starts on unless set to `false`. Use `control: false` to keep a base layer fixed. |
| `adjustable` | Set to `true` to offer a 0–100% slider while the layer is on. |
| `opacity` | The initial layer opacity is a number from 0 to 1. The default is 1. A feature’s own style opacity still applies. |
| `available` | Optional list of era IDs. Supply it on the layer, individual features, legend entries or presets. A feature must be available on the same date as its parent. |
| `legend` | A list of swatches. Each has a text label so the reader can identify the feature. Use different line patterns or symbols as well as colours. |

The same options work on `art.layers`. To give several places or labels a common control, add an object such as `{"id":"stations","name":"Landing places","category":"Commerce","adjustable":true}` to `world.groups` and set `"layer":"stations"` on each place or label. Use distinct IDs for groups and vector layers.

Use one of these swatches per meaning. Line, area and point swatches inherit the layer style, including art pack overrides. Supply `style` on a swatch to match a specific feature. Symbol swatches refer to a key in `art.symbols`. The print edition can use an alternate drawing for that key.

```json
[
  { "type": "area", "label": "Tidal marsh", "style": { "fill": "#439769" } },
  { "type": "line", "label": "Pack trains", "style": { "stroke": "#a03523", "width": 4, "dash": [11,4] } },
  { "type": "point", "label": "Clay pits", "style": { "fill": "#a24927", "stroke": "$paper", "width": 2 } },
  { "type": "symbol", "label": "Home port", "symbol": "port", "available": ["survey"] }
]
```

## Publish a combination

Add a list to `world.layerPresets`. This one works with the reed beds above and the Glass Coast roads and passage. The same geometry can serve several combinations.

```json
[
  { "id": "marshes", "name": "Marsh survey", "show": ["reed-beds"],
    "hide": ["roads", "passages"], "opacity": { "reed-beds": 0.8 },
    "available": ["survey"] }
]
```

A preset starts from the pack defaults. List a layer in at most one of `show` and `hide`. Only adjustable layers accept opacity overrides. Changing dates temporarily removes unavailable layers while keeping their chosen settings. Changing visibility never changes travel permissions. Use the [journey rules](authoring.md) for a route that closes in a particular period.

Try these address endings on the built example.

| Address | Result |
| --- | --- |
| `?preset=markets&era=charter` | The older market district boundary |
| `?preset=pilot&era=survey` | Shipping and the reef survey |
| `?show=habitat,goods&hide=roads&opacity=habitat:0.6,goods:0.9` | A custom comparison with two opacity levels |

An explicit switch or opacity in the address overrides the preset. The reader ignores unknown or unavailable presets. Validation rejects unknown IDs, repeated layer references, invalid opacity, unknown dates and missing legend symbols in a pack.

## Try a cultural or historical edition

The [Lantern vigil study](../examples/glass-coast/custom-themes.cjs) builds a separate edition of the same four settlements. Run the following command at the root of the engine checkout and open `examples/glass-coast/studies/index.html`.

```sh
node examples/glass-coast/custom-themes.cjs --reader
```

- **Local speech** plots reports of two languages. Paired dots show where travellers heard both. This avoids inferring a hard border from scattered observations.
- **The westward march** shows a relief column and three camps during the blockade. The later pilgrimage and the procession fires are absent. The march and its camps are illustrative historical observations. They leave the journey planner unchanged.
- During **Harbour survey**, choose **Rainfall stations** to compare wet hills with drier coastal sites. The map uses observations at individual stations. It leaves the climate between stations open.
- **Pilgrim path** follows the first stretch of Ridge road to a hill shrine. The purple line reuses the actual route points. The key uses the drawing of the watchtower.
- **The first vigil** shows a chain of bonfires and a dated label. Change to **Harbour survey** and both disappear. The shrine and road remain. For an expedition or campaign, give each phase its own dated features and keep the permanent infrastructure on its original layers.

To print the dedication directly, `node examples/glass-coast/custom-themes.cjs` writes the editable SVG to standard output. The main Glass Coast reader stays unchanged.

## Print or edit

**More → Print map / PDF** prints the current view with its active key. For an editable sheet, run this code in a Node script from the engine directory.

```js
const fs = require('node:fs')
const {world, art} = require('./examples/glass-coast/build.cjs')()
const exportSVG = require('./src/svg.cjs')
const options = {
  era: 'charter',
  layerPreset: 'markets',
  visibility: {goods: false},
  opacity: {wards: 0.48}
}
fs.writeFileSync('charter.svg', exportSVG(world, art, options))
```

To match a combination you made in the browser, copy the result of `JSON.stringify(atlas.layerState())` from its console and use that object as the export options. It includes the date, layer switches, opacity and presentation flags. The sheet uses the full map or a named `region`. The reader handles the exact camera view through Print.

Available layers remain independently editable in Inkscape. Switched-off layers start hidden. Features outside the requested date are omitted. An active **Map key** occupies its own layer in a new margin, preserving the original drawing scale and coordinates. Set `legend: false` to keep the original page size. Hidden data is still in the distributed packs. Exclude private information before building.

See the [complete overlays](../examples/glass-coast/thematic.cjs), the [editable survey](glass-coast.svg) and [regression checks](../tests/thematic.test.cjs). For the single-date base chart, call `require('./examples/glass-coast/build.cjs')({themes:false})`.
