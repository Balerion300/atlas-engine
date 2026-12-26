# Edit over a tiled sheet

Use a linked project when a map is too large for one image. Keep the terrain pyramid in the project’s media folder and the editable places, labels and routes in map units. The [Map Editor](editor.md) and reader use the same tile loader. Only the visible part of the sheet has to decode before you can inspect it in detail.

For example, move Reedhaven in the Glass Coast project and zoom back out. Its anchor remains the survey point. Any road attached to that point follows the edit. The pixels depicting the coast stay where they were. To redraw a road or river baked into a background, supply a clean background in that area and keep the new line in a vector layer.

## Prepare a base

Use `art.sheet` for one image covering `world.bounds`, or supply `art.tiles` for multiple resolutions. A trusted JavaScript adapter can resolve the files against its project folder before constructing an `AtlasDraft`. The ordinary portable JSON importer keeps its local-file restrictions.

```js
// In a trusted Glass Coast adapter. mediaBase is the project's media directory URL.
const {world, art} = AtlasKit.sample()
const media = relative => new URL(relative, mediaBase).href
art.tiles = {
  url: media('coast/{z}/{x}-{y}.webp'),
  baseCols: 2, baseRows: 1,
  tileSize: 512, bleed: 1,
  maxGrid: 2, maxLevel: 3
}
const map = new AtlasDraft({world, art})
```

The example shows the addressing convention. Supply the images yourself or generate them with [the raster baker](../src/bake.cjs). Hide any opaque vector fills already present in the base if you want to see through to the tiles. You can also use resolved URLs for `art.symbols` entries. Give each image its intrinsic `width`, `height` and an `anchor` in fractions of the image. Date-specific drawings, shields and detail variants continue to come from the art pack.

* Coordinates start in the upper left of `world.bounds`, even when the map origin is negative. Tile indices start at zero. The first file in this example is `coast/0/0-0.webp`.
* The example starts with two columns and one row. Each level doubles both counts through `maxGrid`. At level 2 the grid is 8 × 4. Level 3 retains the grid and doubles each tile’s edge to 1,024 pixels. The loader crops one extra pixel of bleed from every side at both sizes.
* The template accepts literal braces and the escaped braces produced by `new URL()`. Keep the same URL base for the template, individual replacements and symbols.
* To patch a few cells, add `art.tiles.overrides = { '2/4-1': media('patches/estuary.webp') }`. A key contains a level, a column and a row, without an extension. Update each affected level, including the overview. Other cells still use the template. An unreadable replacement reports an error and falls back to the original cell.

## Send a road under a painted obstacle

The Glass Coast’s Ridge road can disappear into a tunnel east of Spire Hill. Keep the connected route intact and clip its drawing in world units. This example keeps the full 930 × 680 sheet except for a rectangular opening around the bend at (389, 253).

```js
const roads = world.layers.find(layer => layer.id === 'roads')
roads.clipPath = 'M0 0H930V680H0Z M360 220H400V290H360Z'
roads.clipRule = 'evenodd'
```

Use SVG path data, beginning with a move command. The first closed outline sets the visible area. With `evenodd`, each additional nested outline alternates between hidden and visible. For overlapping holes, combine them first to avoid making the overlap visible again. The default `nonzero` rule uses the winding direction instead.

The clip applies to the whole vector layer, including line casings. The editor and reader ignore clipped portions when picking features. Route distances, waypoints, labels and other layers stay independent. The SVG export keeps the complete editable paths inside a clipped group, including when page trimming is enabled.

## Embed a second view

The two canvases share one sized parent. Position them on top of each other and use CSS to make each fill the parent. The board watches that container for changes. A comparison view needs no input handlers.

```js
const state = {map, era: 'survey', selected: 'reedhaven', tool: 'select'}
const board = new AtlasBoard(sheetCanvas, handleCanvas, state)
board.onError = error => console.warn(error.message)
board.setView({x: 159, y: 355, zoom: 4})
```

Use `board.getView()` for the center, zoom, CSS width and height, and `pixelsPerUnit`. Zoom is relative to each sheet’s fitted size. For maps in different coordinate systems, transform the center before calling `setView` and account for each sheet’s scale. `board.screen([x,y])` and `board.world([u,v])` convert in both directions. Set `state.minZoom` and `state.maxZoom` to constrain an editor view.

Call `board.draw()` after changing the data, date or selection. Set `state.showTerrain = false` before mounting to skip base image requests. This leaves vector layers and places visible. `board.onOverlay = ctx => { /* draw a guide in CSS pixels */ }` paints above the handles. Use `board.draw(true)` to refresh only the handles and guide.

`board.ready` indicates a painted view with no pending visible images. Check `onError` for missing files. Adjacent levels prefetch after the view settles, unless the browser requests data saving. Speculative images do not hold up readiness. `board.stats()` includes the current tile level, estimated decoded bytes, byte budget, queued and running requests, marks and labels. Set `state.cacheMB` before mounting to give each board its own budget.

When switching projects, clear the old queue with `board.images.clear()`, replace `state.map`, update the date and selection, then call `board.reset()`. Call `board.destroy()` when removing a view. It disconnects the resize observer and cancels pending frames, handlers and lookahead.
