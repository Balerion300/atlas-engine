# Draw a map in the Atlas Map Editor

For two views of the same region, choose **Linked maps** or open [the Glass Coast pair](../editor/linked.html). Follow the [linked map walkthrough](editor-linked.md) for connected edits, tiled backgrounds, review and rollback. The instructions below cover the single-sheet editor.

Download [the main branch ZIP](https://github.com/Balerion300/atlas-engine/archive/refs/heads/main.zip), extract the whole folder and open [editor/index.html](../editor/index.html) in a recent browser. Keep its neighbouring files together. No server, account, build command or internet connection is needed. The original 0.1.0 downloads predate the editor.

## A first trip on the Glass Coast

The opening sheet is a working copy of the Glass Coast with artwork from the [Symbol Editor](https://github.com/Balerion300/atlas-symbol-editor). Try this short exercise.

1. Choose **Road**. Click the port of Reedhaven, a bend just north of the existing road, then Spire Hill. A ring and a name confirm a snap. Hold Alt at the bend to leave the underlying road alone.
2. Select **Finish**. Name the line *Beacon road*. Drag one of the round handles. Gold handles are attached to a place or another line. A new bend should affect the displayed distance.
3. Choose **Preview → Journey**, choose **Road** and visit Reedhaven and Spire Hill. The planner uses the shortest connected route. The original Ridge road covers about 47.4 miles between those two stops.
4. Return to the editor. Move Spire Hill with **Select**. Both connected roads follow it. Change the name or picture and the road lengths stay the same.
5. Choose **Save project** and keep `map.json`. Open it again with **Open**. **New → Open a fresh Glass Coast** restores the starting example.

The exercise keeps the geography and dates from the [example pack](../examples/glass-coast/build.cjs). Its coastline is split into editable rings. The forests, mountains and settlements are redrawn. The exercise omits the original survey’s fixed-distance assertions so you can move the places. Opening your own project retains its existing assertions.

## Make your own sheet

**New** starts with a sea or parchment and a compass. Enter a width and height in drawing units. X increases to the right and Y increases down the page. A map can contain just terrain. Choose the title beside the pencil to update the name, credits, palette, starting date and scale.

**Reference** opens a PNG, JPEG or WebP as a tracing guide. Drag, turn, scale and fade it to align landmarks. Use two known points and check a third. The guide only lives in this tab. The guide and its alignment are omitted from all downloads and local recovery. To distribute a scan as the actual base sheet, see [the file builder](authoring.md).

**Measure** a known straight line or draw a winding route. Choose **Finish → Set scale** and enter its distance in miles. The editor uses miles divided by drawing length for all journeys. Check another known distance before relying on travel estimates. Leave the scale blank for map units without travel times.

| Tool | How to use it |
| --- | --- |
| Land, Lake, Overlay | Click at least three corners and finish, or drag an outline. Adjust the smoothing, outline and fill. Overlay creates a translucent area. |
| Woodland, Mountains, Hills, Farmland, Marsh | Click or paint a swath. Adjust radius, size and density. Choose one motif for a single mark. Select a stroke to change its tint or seed. |
| Terrain eraser | Choose the eraser beside Terrain or press E. Drag to clear motifs. It respects locks and hidden layers. Undo restores a whole operation. A surviving stroke can also restore its cleared marks. |
| Places | Pick a drawing and click the map. Edit its name, size, priority, kind, description and anchor. The drawing anchor moves the picture relative to the pin. The X and Y fields move the actual place. |
| Label | Click to centre lettering at a location. Change its angle, tracking, size, halo, weight or italic style. Place names use automatic lettering. |
| Select | Drag a place, a control point or an unconnected selection. Double-click a segment to add a handle. Use the point controls to remove or detach it. Use Find to pick overlapping objects. |
| Road, River, Sea lane | Click bends and finish or drag freehand. The editor samples curves through your handles and sends those same samples to the planner. |

## Connections

- **Roads** exchange traffic only at deliberate joins. Click a road segment to attach a new branch. A crossing drawn without snapping stays separate. Disable **Use for road journeys** to keep a line as evidence only.
- **Rivers** run downstream. Draw the main channel first. Finish each tributary on the downstream channel. Waterways can meet partway along another river. Use **Reverse flow** when needed. A navigable river accepts taps along its length. Snap places onto it for named stops. Disable **Navigable by boat** for an uncharted or impassable reach.
- **Sea lanes** start and finish at different places. Those places become ports. Plot the actual sailing course around obstacles. The planner follows the ordered legs in reverse for a return voyage. The sample’s original landings keep their separate approaches.
- A linked handle moves every attached position. Choose **Detach** before moving just one branch. Remove a sea lane before deleting one of its ports. Hiding a layer changes the drawing only. Use routing controls or supported date restrictions to change travel.

## Layers and drawings

Use **Layers → +** to create a named destination. Pick the kind of artwork and the next stroke of that kind will use it. A selected item has its own layer menu. Use the eye to set initial visibility, the lock to protect edits and a layer’s name to adjust opacity and order. The reader draws places and labels above vector terrain. A place or lettering group controls visibility separately. Undo also covers layer changes.

With **Import GeoJSON**, choose drawing coordinates or supply the geographic extent of the sheet. The original point, track and polygon geometry stays together on a survey overlay. This preserves holes and avoids creating travel connections from an observation track. Use **Save GeoJSON** on compatible point and line layers to exchange geometry. Imported survey layers retain their original coordinate frame. Other layers export drawing coordinates. SVG paths and decorative brushwork stay in the SVG. See [coordinate requirements](geojson.md).

Use **Places → Import symbols** to load one or more JSON files from the companion Symbol Editor. A file can contain several drawings. **Change symbol** can replace the selected picture. **Save symbol JSON** sends the selected drawing and its registration point back to the companion. This exchange preserves the rendered tree. Keep the original Symbol Editor file for generation settings, components and wider collections.

## Keep the right file

| Output | Contents |
| --- | --- |
| **Save project** | One editable `map.json` with world, art and drawing controls. Keep versions outside the engine folder. |
| **Interactive reader** | A self-contained HTML file with search, journeys, all included dates, hidden layers and artwork. Anyone holding it can extract data and images. The PNG option rasterizes only Symbol Editor drawings. Other vector paths and geographic data remain accessible. |
| **Layered drawing** | Inkscape SVG of the selected date, including named drawing layers, reusable artwork and grouped paint strokes. Save independent print edits separately. |
| **Flat image** | PNG of the print sheet at the current date, 3,000 pixels on its long side. Supply the corresponding attribution when sharing it. |

No button publishes a map. Local recovery keeps one draft in the browser when storage permits. A different browser or path may have different storage. Large maps can exceed the quota. Save important work as files. Undo history and unused drawings on the session shelf stay outside the downloads. Review existing art libraries and credits before distribution.

The single-sheet editor opens a self-contained vector map up to 50 MB. It preserves available dates in the project and lets you restrict places, labels, areas and roads. Use [linked maps](editor-linked.md) for a pair of existing surveys with [external images or tiles](editor-tiles.md). The [authoring guide](authoring.md) covers additional eras, advanced routing rules and adapters. Existing raw SVG paths and imported surveys are reference geometry. Only routes with matching editable controls should be reshaped. Previously compiled readers and print SVGs are distribution formats. Start from the source project.

## Shortcuts

V selects. H pans. T opens terrain. E erases. P places drawings. R draws a road, W a river and B a sea lane. L adds lettering, M measures and I opens Reference. K opens Layers and / finds objects. G switches the grid and S switches snapping. Use the wheel or pinch to zoom, hold Space to pan and press Home to fit. Enter finishes, Backspace removes a pending bend and Escape cancels. Use Ctrl or Command with S to save, Z to undo, Shift+Z to redo and D to duplicate a selection.

## For people maintaining the engine

The project’s top-level `editor` block stores brush seeds, editable knots, group sizes, links and layer destinations. The ordinary `world` and `art` blocks already hold the resulting vector drawing and travel network. The file builder consumes those blocks directly. Preserve the controls when editing a saved project. A hand edit to a generated path can be replaced the next time its controls change.

To update the browser kit after changes to the shared compiler, reader or Glass Coast, run `node scripts/editor.cjs`. Commit the reviewed generated [engine.js](../editor/engine.js) with its source. `node --test` checks that the kit is current. The [browser checks](../tests/editor-browser.test.cjs) exercise real file downloads, local recovery, offline preview, pointer and touch editing and a CLI rebuild. See [the contribution checks](../CONTRIBUTING.md) to enable those tests.
