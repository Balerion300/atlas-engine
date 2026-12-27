# Edit two maps of the same places

Open [editor/linked.html](../editor/linked.html) in the extracted engine folder. You can also choose **Linked maps** from the [single Map Editor](editor.md). The left sheet shows the Glass Coast survey and the right sheet shows the same four places on the Pilot’s Chart. Both run locally. Use a recent browser and keep the editor folder together.

## Add a castle to both charts

Try [placing Shinglewatch](editor-registration.md). Choose **Place** on the Glass Coast and click the new site. Check the suggested pin on the Pilot’s Chart, drag to correct its position, then choose **Place here** or **Skip**. Use **Review → Placement accuracy** to try the same estimator on known places.

## Try a correction

1. **Move site** is selected at Spire Hill. Enter X 357 and Y 244, then choose **Apply**. The first pin goes from (340, 252) to (357, 244). On the Pilot’s Chart it moves from (343, 246) to (360, 238). Look at the bends in Ridge road. Each chart retains its own survey.
2. Choose **Journey** to compare Reedhaven to Highmere. Each result uses the current chart’s roads and scale. The change from the starting distance appears under the result. **Fit journeys** frames the route.
3. Return to **Select** and choose **Move drawing**. Drag the tower a little to clear the road. Only the illustration moves. The journey is unchanged. Choose **Return drawing to its pin** to clear the pixel offset.
4. Set one chart to **First charter** and the other to **Harbour survey**. Change the **Shield** on the first chart. The survey keeps its own shield. The **Update both maps** control is available when the site and date match.
5. Choose **River → Map ink** on the Glass Coast. Pick **East fork** and move a bend. It remains a stream. Choose **Navigable** for the boat route on Lantern Brook.
6. Paint a strip of woodland, then undo it. Try **Preview** to check the edited sheet with the actual reader. Switch to the other preview using the button below the map.
7. Open **Review**, enter a short reason beside the change and choose **Check both maps**. **Save edits** downloads a proposal. **Open edits** lets you inspect a compatible proposal before replacing the current draft. To start over, use **Review → Discard draft**.

**F** finds a place by name, alias or ID. Click a map title to choose the drawing surface. Scroll or pinch to zoom. Hold Space and drag to pan. Enter finishes a path and Escape cancels. Ctrl or Command with Z undoes, Shift+Z redoes and S saves the proposal. On a small screen the charts stack. The inspector button opens or hides the controls.

## What travels between charts?

| Edit | Scope |
| --- | --- |
| Move a site | All dates on the active chart. **Move site on both maps** also transfers the displacement to a registered counterpart when both maps have a scale. |
| Move, anchor or resize a drawing | The active chart alone. Travel still uses the pin. You can set an anchor for one date or all dates. |
| Change details, drawing or shield | The displayed date. A paired edit requires the same stable place ID and era on both charts. Only the fields you change are copied. |
| Add a site | Choose the first point. If there is a supported match, check the suggestion on the other chart. **Place here** confirms a link on the shared date. **Skip** retains just the first point. **Place on** lets you try again or choose a point manually. |
| Edit a road or navigable reach | Use **Edit on both maps** where offered. Each network retains its stop order and own sampling. New paths start on one chart. |
| Edit a non-navigable channel, lettering, relief, area or layer | The active chart. Terrain brush marks span dates. A grid or background-preview toggle only affects your workspace. |

A shared move multiplies the X and Y displacement by the ratio of the two `milesPerUnit` values. This suits two aligned, north-up surveys with local differences. Check the result on each sheet, especially near shores and mountain passes. For rotated charts, distorted projections or independent new surveys, turn off the shared move and position each pin separately. [New links](editor-registration.md) use nearby landmark pairs for the initial estimate. Once confirmed, each pin retains its own position.

The **Drawing** picker offers the current art pack, the Glass Coast kit and validated [Symbol Editor](https://github.com/Balerion300/atlas-symbol-editor) JSON. An adapter may provide an additional local shelf. A new picture in a proposal carries its editable drawing. Treat proposals and generated editor pages as private working files.

### Draw on one side of a pin

On the Glass Coast, select **Spire Hill** and open **Move drawing → Drawing anchor**. Choose **Bottom right**, then **Set anchor**. The bottom-right corner now sits at the pin, leaving the tower above and to its left as you zoom. That keeps the picture west of Lantern Brook. Switch to **Bottom left** to compare the opposite bank. Check the journey from Reedhaven on both charts. Its distance stays the same.

For a custom point, enter percentages from the left and top of the picture. A value of 50 in each field places its centre on the pin. Any pixel offset still applies to that point. **Return drawing to its pin** clears the offset. **Reset anchor** restores the inherited placement from the site or symbol.

The default changes only the displayed date on this chart. **All dates on this chart** replaces any dated anchors here. The other chart, the underlying symbol and the travel network stay unchanged. Proposals record an `anchor` edit with fractions between 0 and 1, an era key (or `*` for all dates) and a single chart. A null anchor clears the override. Older editors cannot replay this operation. Use the same or a newer engine to review and apply the proposal.

Learn how [connected routes and stops](editor-network.md), [physical channels](editor-channels.md) and [tiled backgrounds](editor-tiles.md) work. A boat landing can be separate from a town pin. The journey check identifies excluded approaches. Use **Preview** to try custom travel speeds and multi-leg journeys.

## Save a lasting correction

From the engine folder, with Node.js 20 or newer, create a working pair in a new or empty directory. The supplied example accepts proposals downloaded from the built-in Glass Coast pair.

```sh
node scripts/linked.cjs init ../my-pair
```

Open `../my-pair/linked.html`. The project keeps `detail.json` and `overview.json` as the original chart packs and `project.json` as their registration. Each pack contains `world`, `art` and optionally the original `editor` controls. Keep the two map IDs distinct. The launcher depends on this checkout. After moving the folder or updating your sources, regenerate the launcher with `node scripts/linked.cjs open ../my-pair`.

Save your edits and substitute the actual path to the downloaded proposal. First read the review, then repeat with the exact code it printed.

```sh
node scripts/linked.cjs review ../my-pair ../glass-coast-pair.edits.json
node scripts/linked.cjs review ../my-pair ../glass-coast-pair.edits.json REVIEW-CODE
```

Approval records the changes in `overrides.json`. Reopen `linked.html` to start at the approved revision. The two original files stay intact. The browser attempts local draft recovery for this project and generation. Download a copy before moving machines, changing sources or clearing site data. A proposal is tied to its base revision. Downloaded proposals contain the pending edits on both sheets, with a limit of 5,000 operations and 25 MB per file.

Build a paired reader into a separate empty directory. Open its `index.html` and try search, map switching and journeys.

```sh
node scripts/linked.cjs build ../my-pair ../my-reader
```

The builder includes the reader, both maps and registered media. It leaves out the edit ledger, project files and launcher. Pictures, hidden layers and all shipped data remain inspectable. Use a separate art preparation step if you need raster-only delivery. Check credits and redistribution rights before sharing.

One previous approved generation is available. Preview a rollback and then confirm with the displayed code.

```sh
node scripts/linked.cjs rollback ../my-pair
node scripts/linked.cjs rollback ../my-pair REVIEW-CODE
```

Build a new reader after accepting or restoring a proposal. Already exported readers stay unchanged. When new source material arrives, [review a rebase](editor-rebase.md) to carry approved work forward and catch changes to the records it used.

## Register your own pair

Start in a new project folder. Replace the two example packs and set the following fields in `project.json`. Open the project before making edits. Keep stable IDs in the source files even if names change.

| Field | Purpose |
| --- | --- |
| `id` and `title` | A unique project key and its display name. Changing the ID breaks proposal compatibility. |
| `links` | An explicit list of IDs representing the same site in both `world.places` arrays. Use an empty list for two independent sheets. |
| `focus` | Optional opening site `id`, two zoom factors in `zoom` and optional chart-specific `centres` in map units. |
| `trips` | Optional pair of start and end IDs per chart. Omit for a blank journey check. |
| `channels` | Two arrays of layer IDs holding editable open water lines. Use `[]` for a chart without these lines. |
| `terrain` | A per-chart configuration for land masks, brush scale, layer order and advisory checks. |

Use relative media paths under `media/` with simple filenames and PNG, JPEG or WebP extensions. Include every grid cell in a tile pyramid, even the originals beneath replacement cells. The folder builder checks media paths against the project folder. Use a JavaScript adapter for other storage or custom baking. The two chart packs must be trusted source data. Review borrowed packs and external links before opening them.

For the first Glass Coast sheet, try the following entry at `terrain[0]`. It places new land, areas, relief and lakes below the streams and uses closed polygon features from the coast layer as the mask.

```json
{
  "insertBefore": "streams",
  "landLayer": "coast",
  "brushUnit": 1,
  "distances": [
    {"from": "spire-hill", "to": "reedhaven", "miles": 42, "tolerance": 3}
  ]
}
```

An adapter can also give `land` and `lakes` as lists of polygon rings in map units. For a due-north shoreline measurement, supply `north` entries with a site `id`, target `miles`, `tolerance` and either a `land` ring `index` or a closed coast `feature` ID. Watch for small islands and harbours when reading the warnings. These are review prompts. Use [placement checks](placement.md) for requirements the compiler must enforce.

The eraser affects editable brushwork. Old artwork baked into an image must be regenerated at its source. For local adapters with that ability, `terrain[i].groups` can advertise background groups using `id`, `label` and optional `parent`. **Layers → Rebuild background** queues the hidden IDs in `editor.background`. Have your adapter regenerate the affected cells and refresh the launcher when it accepts the proposal. The generic folder builder has no access to the original painting.

### Adapter sequence

1. Produce the two source packs in a fixed order. Resolve all image addresses against a common media root. Construct the project registration with a `maps` array in that order.
2. Use [`linked.open(source, ledgerPath)`](../src/linked.cjs) to replay approved changes. Supply the returned `session.config` to `linked.launcher` with your local `base`, editor script path `assets` and optional `shelf`. Serve the result privately or open it locally.
3. Review a proposed JSON string using `session.review(text)`. Check its `log` and compile the `staged` pair. Regenerate the review from fresh inputs and accept the supplied code only if it matches. Use `session.review(null)` for rollback.
4. Reopen the session, apply your media policy and build both maps from `session.applied.packs()`. Verify both exported volumes. Keep the regenerated launcher, ledger, source images and review notes outside the reader. Include the [Glass Coast attribution](../CREDITS.md) if you use the sample work.
