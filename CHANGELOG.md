# Changelog

## Unreleased

- Identify placements needing a closer look with a diamond beside the name. The reader can hide these marks while retaining the source notes.

- [Compare two site registers](docs/editor-transfers.md), carry a dated set of places with their artwork, and inspect placement warnings in the linked editor. Derived pins stay out of both control surveys. Crowded print layouts can opt into a wider search for short leader lines. Clickable route insets avoid place symbols and selected labels on small screens.

- [Estimate a new site’s position](docs/editor-registration.md) from nearby places on a linked chart. Check the provisional pin, inspect shore and river warnings, and adjust or skip it. The editor and command line can test existing shared pins one at a time and export a local comparison.

- [Edit two charts side by side](docs/editor-linked.md) with the Glass Coast and the Pilot’s Chart. Link confirmed pins, adjust drawings independently, check dated details and shields, and compare journeys in both surveys. Review, approve, restore and rebase local proposals with the paired project builder.
- Share the reader’s [tile cache](docs/editor-tiles.md) with the editor, replace individual cells, clip painted relief to land, and preserve the route through a clipped tunnel. Edit [roads and navigable reaches](docs/editor-network.md) or [ordinary channels](docs/editor-channels.md) with connected control points.

- Draw an illustrated atlas offline in the [Map Editor](editor/index.html). Paint and erase relief, trace a reference, import Symbol Editor drawings, edit layers and routes, and check journeys in the real reader. Download a project, standalone HTML, layered SVG or PNG. See [the walkthrough](docs/editor.md).
- Support physical maps with an empty places array, explicit points for road transfers and confluences partway along a river. Existing road and river rules retain their meanings.
- Carry validated drawing trees in portable projects, group brushwork on the SVG sheet and opt into clipping terrain at the map edge and fitting illustrations to a small viewport.

- Group optional thematic layers by subject. Show dated boundaries, legend entries and presets, give readers opacity controls, and save or share layer combinations. Print the current key or export it as a separate editable SVG layer.
- Import geometry from a local GeoJSON file, including multipart features and holes. Export a layer in map units or geographic coordinates using an explicit extent. Glass Coast includes an illustrated pilot’s survey and a separate cultural and historical example.

- Draw connected rivers with optional layer casings in the reader, raster builds and linked SVG strokes. See Lantern Brook on the Glass Coast.
- Check distances to places and traced lines during compilation. Survey checks stay in the authoring pack.
- Redirect retired place links within a volume. Search includes historical names and current aliases. Cards, highlights, note visibility and journey choices follow the selected era.
- Build JSON projects with `--reader-only` to omit generated proofs and their separate media. Both build modes leave print-only symbol data out of reader scripts.
- Check symbol references in JavaScript adapters as well as JSON projects. Correct invalid anchors, offsets, view bounds, aliases, related links or route flags before building. All new pack fields are optional.

## 0.1.0 · first public release

- Start with a [creator brief](docs/creator-brief.md), a folder and a working Bell Island project. The command line builds from JSON, checks local artwork and reports problems to a coding agent.
- Add your own base image behind the map. The browser and the layered SVG reference the same file.
- Compile one or more illustrated worlds into a static reader with search, dated views, layered art, bookmarks and correction notes.
- Plan journeys by road, river or sea, measure direct and drawn distances, and save or print a trip. A world without a scale reports map units.
- Export editable Inkscape SVG layers or bake a detailed landscape into optional WebP tiles.
- Explore the Glass Coast without a server, change its palette in the style study and try the Bell Island tutorial. The terrain example includes a seeded generator and an editable specimen plate.
- Keep era-dependent features and shields consistent across the reader and the exported sheet. Catch duplicate searchable entries and unknown dates during compilation.

The pack schema is version 1. Use trusted artwork and adapters. The separate Glass Coast style study imports only its own palette and drawing choices.
