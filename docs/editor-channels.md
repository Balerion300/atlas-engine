# Reshape the river ink

Open [Linked maps](../editor/linked.html) with the Glass Coast. On the first chart, choose **Rivers → Map ink** and select **East fork**. Drag a bend, then click the selected line to insert a point. Use **Remove point** to simplify an interior bend. In **Review**, check that only this chart changed.

The fork ends on Lantern Brook. Its mouth is fixed because the brook carries boat traffic. Use **Navigable** for the brook itself. Try the boat journey between Lantern spring and Brook mouth before and after reshaping East fork. The distance stays the same.

## What stays connected

- A point shared by several editable lines moves all those lines together. If a branch ends inside a segment, moving its tip can add a point on the receiving line.
- A junction with a navigable reach or a surveyed landing stays fixed. Moving a neighbouring bend keeps the contact in place. A gap between nearby channels stays open.
- Colours, widths, date filters and layer clipping masks remain in force. A lake rim can cover the end of a line even while its control points show the underlying course.
- These edits apply to one chart at a time. They never add a journey stop or turn a tributary into a boat route. See [editing connected routes](editor-network.md) for travel changes.

## Registering editable channels

Give the linked project a `channels` array with one list of layer IDs per chart. For example, `channels: [['streams'], ['streams']]` registers the Glass Coast water layers. Use an empty list for a chart with no editable channels. Keep other kinds of open lines on separate layers.

Only open polylines with coordinate pairs are eligible. Filled lake outlines, SVG path strings and decorative curves outside the registered layers stay untouched. Features tagged with `reach` and matching copies of a navigable course are excluded, including reversed drawings. The pilot’s Glass Coast chart uses a decorative SVG path for East fork, so only the larger chart offers those controls.

[channels.js](../editor/channels.js) loads after `model.js` in a browser and is also a CommonJS module. `AtlasChannels.list(pack, layers)` returns map coordinates with zero-based fixed and junction indices. A feature ID gives a key such as `streams/id/east-fork`. If a source has no IDs, the fallback uses its zero-based position among anonymous channel strokes in that layer. Inserting a named feature, navigable overlay or lake mask leaves those keys alone. Give the source a new revision whenever its original anonymous strokes change order. Use permanent feature IDs when available.

`AtlasChannels.apply(pack, operation, layers)` accepts `kind: 'channel'`, the returned key, a vertex index, and one of three actions. Supply a point for `move` or `insert`. An insertion goes before the existing index. Use `remove` for a free interior point. Read the updated list again after editing because a junction can add a point on a neighbouring line.

Run `node --test tests/editor-channels.test.cjs` to check the Glass Coast exercise and the junction safeguards.
