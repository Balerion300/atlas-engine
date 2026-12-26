# Edit connected roads and rivers

Open [Linked maps](../editor/linked.html) and try the Glass Coast with its companion pilot’s chart. Pick *Ridge road*, move a bend between Spire Hill and Highmere and compare both charts. The pilot omitted one bend further west. An edit can consequently change vertex 9 on one map and vertex 8 on the other. Inspect the result in **Review** and use **Preview** to check a road journey from Reedhaven to Saltbell.

Choose a single chart for a local detail. For a change to both, check the following before saving.

- **Moving a town** updates the roads that actually meet its pin. A road passing a short distance away keeps its surveyed course. A picture offset changes only the drawing.
- **Moving a junction** moves the coincident handles on its connected routes. Drag a free bend to reshape a line. Keep named stops, fixed landings and shared ends. To change where a route meets a settlement, move the settlement pin.
- **Adding a road** requires snapping to the place or line where a traveller can change routes. A visual crossing alone preserves separate routes. A branch snapped partway along a road inserts a vertex on that road. User additions appear under *Drawn roads*.
- **Adding a tributary** starts upstream. End it on a navigable river to create a confluence. Test the return journey as well, since upriver and downriver travel use separate speeds.
- **Adding a stop** registers an existing pin with a route. In **Name and stops**, choose a nearby village and use **Connect stop**. A pin on a navigable river becomes a landing. A nearby bank village gets an approximate landing at the nearest point of the reach. Boat travel excludes the shore approach. Moving the village updates the approach and leaves the landing where it was. Connecting it again preserves the original landing.

The two maps must share route identities. A detailed chart might have a boat route while a smaller chart only shows a decorative stream. Keep that edit on the detailed chart until the other survey has a corresponding navigable reach. The same applies if the other chart fixes a bend at a named stop.

## Try a shorter route

Run this example with Node from the engine directory. It uses a fresh exercise copy of Glass Coast in memory. The sample’s original survey and the files on disk stay intact.

```js
const Draft = require('./editor/model.js')
const network = require('./editor/network.js')
const chart = Draft.sample().pack()
const journey = () => {
  const pilot = Draft.tools.travel.create(chart.world, {mode: 'road'})
  pilot.add('reedhaven')
  pilot.add('saltbell')
  return pilot.trip.distance
}

const before = journey()
const hit = network.snap(chart, 'road', [408, 263], 4, {places: false})
network.apply(chart, {
  kind: 'road', action: 'add', key: 'Bay path', name: 'Bay path',
  points: [[793, 405], [528, 278], hit.point],
  links: [{index: 0, place: 'saltbell'}, {index: 2, key: hit.key}]
})
console.log(before, journey())
```

The new path starts at Saltbell and rejoins Ridge road on a segment. The shorter trip uses both routes, reducing the distance from about 172.68 to 144.41 miles. Recreate the planner after changing geography so its distances and approaches reflect the edited survey.

## Integrating a chart

[network.js](../editor/network.js) exposes `AtlasNetwork` as a classic browser script after `model.js`, or through CommonJS. Its input is a map pack containing `world` and `art`. Work on a copy or let [the linked project](../editor/project.js) handle undo, validation and replay. The linked project owns the route geometry. Keep the single-sheet editor’s line controls separate so a later drawing refresh cannot overwrite the registered routes.

| Call | Behaviour |
| --- | --- |
| `list(pack)` | Returns copies with `kind`, `key`, `name`, `points`, `available`, `locked` and `junctions`. Indices start at zero. Read the list again after editing. |
| `snap(pack, kind, point, tolerance, options)` | Returns a point, label, distance and either a place ID or a route key. Returns `null` outside tolerance. All coordinates and tolerances use map units. Options include `era`, `places: false` and `omit`. |
| `stopLimit(pack, kind, key, placeId)` | Returns the maximum approach for a new stop in map units. |
| `apply(pack, op)` | Stages graph and ink changes, checks journey rules for all dates and validates existing survey constraints. On success it commits the result and returns the route key. |
| `movePlace(pack, id, from, to)` | Call immediately after changing the pin in your working copy. Give both positions as `[x,y]`. Returns the affected road keys. Discard the pin edit as well if a constraint fails. |
| `transfer(source, target, op)` | Call before applying the source edit. Returns a proposed target operation or `null` when no safe match is available. Review both results before accepting either. |

Each operation supplies `kind` (`road` or `river`), `key` and `action`. Road keys are the names in `world.roads`. River keys identify reaches in `world.rivers.reaches`. Several reaches can share a displayed name. Use the same typed key across maps.

| Action | Additional fields |
| --- | --- |
| `move` | `index`, `point` |
| `insert` | `index`, `point`. The point goes before the existing index. |
| `remove` | `index` of a free, interior bend |
| `rename` | `name`. Road references take the new key. River reach keys stay stable. |
| `stop` | `place` with an existing place ID |
| `add` | `name`, `points` and optional `links` as above. Use the snapped point at each linked index. Only the final vertex of a tributary can link to its parent. Roads can specify an `available` array of era keys. |

The network matches route ink by geometry in the registered layers. Provide point arrays for all centre strokes and outlines, including reversed casings. Use a feature’s `roadKey` or `reach` to identify its route explicitly. Keep independent thematic copies in separate layers. If the base image contains painted routes, prepare a route-free base and live vector strokes first. Moving an editable stroke cannot remove pixels from a scan.

An existing road stop explicitly listed in `roadRules.sites` may differ from its pin by up to 0.01 map units due to survey rounding. More distant approaches stay on the original course and retain the map’s access limits. Shared handoffs preserve their registered gaps. Fixed road crossings and landings can require an extra point when a neighbouring segment moves. Sea approaches use map units. River approaches use miles on a calibrated chart. Offshore sailing nodes and shared anchorages stay independent of the settlement drawing.

The default limit for a new stop is 14 map units, or 2.8 miles on Glass Coast. Set `world.rivers.maxApproach` or `world.roadRules.maxApproach` to change it. An entry such as `world.rivers.approachLimits.brook.mill` takes precedence for that reach and village. A shorter river limit does not reposition earlier landings. Projected landings carry a confidence field and a journey note for review.

Some surveyed branches run a little way past the through road. At a declared junction where the lines actually intersect within the first 5% of both segments measured from the nearest handles, moving the branch end also translates the other handle. The small difference between those two points remains. A gap between unconnected roads stays open.

## How transfer works

Common stops and junctions divide the two surveys into corresponding stretches. The editor measures distance along each stretch and transfers the change at the same fraction of its length. It scales the displacement by the ratio of the charts’ miles per unit. Both charts need a scale for a paired move, insertion or addition. The counterpart can need an insertion if the pilot drew fewer bends. Branches use their snapped anchors on the destination chart. A freehand line without any anchors stays local. Review the proposed alignment against the destination’s terrain, especially near coasts and crossings.

Run `node --test tests/editor-network.test.cjs` to check the Glass Coast examples and the route safeguards.
