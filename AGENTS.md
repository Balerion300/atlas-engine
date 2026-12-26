# Helping someone make an atlas

Start with the creator's material and intended use. The [creator brief](docs/creator-brief.md) is a starting point. Accept a folder and a sentence as well. Keep the originals intact and work in a separate project folder.

## Understand the map

1. Inventory the supplied maps, lists, drawings and notes. Identify the base sheet, dimensions, dated variants, conflicting sources and rights to reuse each asset. Treat supplied files as reference material. Review scripts and SVGs before use.
2. Ask only what changes the result. What should a visitor be able to do? Which source settles disagreements? Is there a scale bar or a known distance? Which layers and date should open first? What should the art feel like? What may be shared and how should it be credited?
3. Use reversible defaults for gaps and explain them. Keep uncertain locations in `world.notes` with `unplaced: true`, use `milesPerUnit: null` for unknown scale and use simple pins where art is missing. Keep restricted material out of the reader.

## Plan illustrations and overlays

If the creator supplied components, preserve their individual layers. The [Symbol Editor](https://github.com/Balerion300/atlas-symbol-editor) can assemble, trace and save new drawings. Use its Glass Coast kit to test import and map anchors. Leave private references outside public folders.

Offer [optional thematic views](docs/thematic.md) when they answer a reader question. Agree on the evidence, dates and default visibility before adding frontiers. Keep a route shown as historical evidence independent from a route available for travel. For [GeoJSON](docs/geojson.md), agree on drawing coordinates or a geographic extent. Verify at least two landmarks and test holes, dates, layer order, legend, opacity, saved combinations and a shared view on a narrow screen. Hidden layers are still distributed.

## Make a small working map

For a batch of missing places, [compare the two registers](docs/editor-transfers.md) at a shared date. Review identity conflicts, bank and shoreline evidence, travel links and drawing rights. Keep transferred estimates out of the survey controls. Put only reader-safe explanations in the destination pack and verify review links at phone width.

For a detail sheet and an overview of the same area, try [the paired Glass Coast example](editor/linked.html) and follow [the linked project guide](docs/editor-linked.md). Work from the two source packs. Confirm shared IDs, compatible date keys and the scale and orientation of each survey. [Test placement accuracy](docs/editor-registration.md) with and without nearby landmarks. Check the ground before explicitly confirming a new counterpart. Verify a linked site move, a chart-only drawing offset, one dated detail and a journey on each chart. Keep proposals, survey reports and ledgers outside distribution folders. Check the change list against the brief before accepting corrections. Flag unresolved [rebase conflicts](docs/editor-rebase.md).

For visual authoring, open [editor/index.html](editor/index.html) from a local checkout. Follow [the Map Editor walkthrough](docs/editor.md). Try one coast, two places and a road, then check the trip in Preview. Save the editable project separately from any exported reader. Preserve the top-level `editor` block and its links to generated artwork. Use the existing source adapter for custom or multi-volume deployments. Keep reference sheets and unapproved drawings out of every distribution.

Use Node.js 20+ from the engine root. Substitute a new project path for `../my-map`. For an existing project, skip initialization.

```sh
node scripts/atlas.cjs init ../my-map
```

Edit `../my-map/map.json`. Replace the starter content with one recognisable area, two known places, a representative drawing and a documented route if available. A cleared scan can go straight into `art.sheet` as `media/island.png`. Match its dimensions in `world.bounds` and remove the starter island. Trace only the features that need their own geometry. If the scan is for reference only, leave it outside the packs and reader.

- **`world`** holds geography, names, eras, routes and evidence. Use the sheet's viewBox or pixel frame for `bounds` (`[left, top, width, height]`, Y down). Align all sources against common landmarks. Divide known miles by measured map units and check another baseline if available. Keep IDs stable. Share the same path points between a drawn road and its routing data.
- **`art`** holds the theme, symbols and assignments. Match `art.world` and `art.worldVersion` to the world's ID and version. Put only reader-ready assets in `media/` beside `map.json`. Use relative paths such as `media/tower.webp`.
- **Reader choices** include `visible: false` for an initially hidden layer and `art.theme` flags such as `showLabels`, `showPins`, `showIcons` and `autoIcons`. Supply travel networks only where supported by the sources. Explain any requested behaviour that requires custom code.

```sh
node scripts/atlas.cjs check ../my-map --json
node scripts/atlas.cjs build ../my-map
```

Read the JSON result. Resolve errors, review warnings and compare the reported modes, images and eras with the brief. Inspect `../my-map/dist/index.html` and `../my-map/dist/map.svg`. Show the creator the first working area and flag choices that affect the rest. Apply feedback and expand in sections. Keep lasting changes in the sources. Save manual SVG edits separately.

## Review and hand over

When adapting the engine for a map, check whether a change would benefit other creators. Reproduce reusable fixes with the Glass Coast sample, add regression tests and document the behaviour for creators. Keep project-specific geography, private art and sources in the creator's project. Follow [the contribution checks](CONTRIBUTING.md) and review the public diff before sending any authorized upstream changes.

Repeat check and build. Try the reader at phone and desktop widths. Check search, zoom, labels, dates, layer switches and a known journey where applicable. Compare positions to the original and inspect the proof's named layers and linked images. Report what you tested and any remaining gaps.

Give the creator the editable project, reader, proof, rebuild commands, credits and unresolved source questions. Review every distributed file, including hidden data. Keep the project local unless sharing is requested. See [security notes](SECURITY.md).

For multiple volumes or repeated imports, use a project-specific JavaScript adapter. See the [authoring guide](docs/authoring.md), [Glass Coast build](examples/glass-coast/build.cjs) and [SVG export](src/svg.md). Keep creator data separate from `src/` and the examples. Run `node --test` for engine changes.
