# Atlas Engine

This is a private development snapshot of a cartography toolkit. Its first two modules handle routes and the relationship between places and illustrations. The included world, **The Glass Coast**, is fictional and self-contained.

Open [the example](examples/glass-coast/index.html) directly in a modern browser. Choose Saltbell, change the town symbols, try a different relief style, then export and import the style. The route stays at 172.7 miles because the geometry belongs to the world.

Run `node --test tests/engine.test.cjs` with Node 20 or newer. No packages or network access are required.

## Modules

* [src/packs.js](src/packs.js) joins a world and an art pack by stable place IDs and date. It checks version compatibility, unique IDs, availability and scale. The result exposes `ids`, `resolve(placeId, era)` and `miles(mapUnits)`.
* [src/roads.js](src/roads.js) projects stops onto polylines, connects reviewed junctions, finds shortest paths and retains every bend for drawing. A crossing only allows a transfer when listed in the road rules.

## Building another atlas

1. Give [the world](examples/glass-coast/world.js) a unique ID and version. Supply a scale, dates, places and roads in one coordinate system. Named road stops currently use distinct display names. Keep stable place IDs across revisions. An optional `available` array limits a place to specific eras.
2. Give [the artwork](examples/glass-coast/style.js) its own ID and version. Declare the supported world ID and exact version. Use `defaults` for each kind and `byPlace` for exceptions, e.g. `{"saltbell":{"survey":"village","late":"city"}}`. The resolver checks the requested date, then the wildcard, then the kind, and finally uses a dot. The example's separate downloadable palette and path file changes only appearance.
3. Keep each world's source notes, geography and art in its own project. Resolve the world and art together when preparing each edition. Include a credit and distribution record before sharing a pack.

The demo illustrates the API. Full reader controls, historical comparisons, tile baking and sea and river routing are still application-specific. Future work can move these behind interfaces as a second geography needs them.

## Distribution

Private development only. No public licence has been selected. Keep all other worlds, original drawing generators, proprietary source libraries and generated releases out of this history.
