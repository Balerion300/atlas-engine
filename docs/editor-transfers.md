# Bring places from a detail sheet to an overview

Use this workflow when a creator has two drawings of the same region and one chart has a fuller register. Start with [paired charts](editor-linked.md) and [test the independent landmarks](editor-registration.md). The batch tools use the same local estimates as **Place on the other chart**. A mapmaker chooses which sites to carry and where their pins belong.

## Try Glass Coast

Run these commands from the engine root with Node.js 20 or later. Give the second command a new folder under an existing parent.

```sh
node examples/glass-coast/transfer.cjs
node examples/glass-coast/transfer.cjs ../coast-survey
node scripts/linked.cjs build ../coast-survey ../coast-reader
```

The first command prints estimates without writing files. The [example](../examples/glass-coast/transfer.cjs) gives the Glass Coast an extra castle, village and later landing. Four independent towns remain common to the two surveys.

1. Open `../coast-survey/linked.html`. Choose **Review → Check placements**. Search for “bank” and select Shinglewatch. The estimate at roughly (463.8, 327.6) touches the brook. The field record says east bank, so the example places the tower at (470, 330) and asks for a closer check of the bend.
2. Both maps now show the survey date. The pilot’s chart is active. Moving the site or editing its details affects that chart alone by default. Change the X value, click **Apply**, check the original tower, then undo. Searching for Orchard End shows a village whose original estimate was retained.
3. **Review → Placement accuracy** still tests four independent controls. All six shared IDs can take part in linked edits. On the charter date, New Landing remains on the detail sheet. The two arrivals are survey snapshots.
4. Open `../coast-reader/index.html?map=glass-passage&era=survey&place=shinglewatch`. Read the placement warning and follow **Open in The Glass Coast**. The registration inputs, review interface and edit ledger stay outside the reader. A visible warning and its text are part of the reader data.

## Use your own registered packs

The reader marks a placement to check with a small diamond beside its name. **Layers → ◆ Placements to check** hides or restores those diamonds without changing the sites or their notes. View links remember the switch. Set `art.theme.showReviews` to `false` for a clean opening view or use `art.theme.reviewColor` to choose another colour. The switch appears only in volumes with a review note.

```js
const Project = require('./editor/project.js');
const { scan, carry } = require('./src/transfers.cjs');
const { inputs } = require('./src/linked.cjs');
const { fieldSheet } = require('./examples/glass-coast/transfer.cjs');
const source = fieldSheet();
const project = new Project(source);
const plan = scan(project, 0, 'survey', {
  kinds: ['castle', 'village'], tolerance: 15, spacing: 8
});
console.table(plan.rows.map(r => ({
  id: r.id, point: r.point, blocked: !!r.blocked,
  notes: r.notes.map(n => n.text).join(' ')
})));
const decisions = [{
  id: 'shinglewatch', point: [470, 330],
  reason: 'The field sheet places the tower east of the brook.',
  review: 'Confirm the bend against the field sketch.'
}];
const { maps, links } = carry(project, 0, 'survey', decisions);
const updated = { ...source, maps, links };
updated.revision = inputs(updated);
new Project(updated).check();
```

`0` reads the first chart. Use `1` for the reverse. Both must accept the requested date. Supply native chart coordinates, with the origin and axis directions defined by each pack. Each call computes the full set of estimates from one unchanged survey. It never uses an earlier row to train a later one.

- `scan` returns `{ era, from, controls, unit, rows }`. Filter by `kinds` or by explicit `ids`. Missing, linked or unavailable explicit IDs raise an error. An exact identity conflict, duplicate name or alias needs a source decision. Resolve the match, select only the intended sites or link an existing counterpart before proceeding. No automatic fuzzy merges are attempted.
- Each unblocked row has `from`, `point`, `prediction` and `notes`. A missing prediction requires manual placement. With registered land and channels, the checks flag dry-land, river and bank problems. Look for outlying pins, sparse controls, poor nearby tests and crowded neighbours too. `tolerance` compares local median misses. `spacing` checks separation at the initial estimates. Both use destination miles if calibrated, otherwise destination chart units. These checks guide review and never snap a site.
- Compare saved estimates with independent evidence, especially where the charts simplify small islands, bends or river mouths differently. Check the chosen point again on the destination. A shift to a better landmark is an adjustment, never a measurement of true error. Omit a site or keep an unplaced note when the evidence cannot justify a point.
- `carry` requires an explicit in-bounds point and a nonempty `reason` for every ID. It returns cloned `maps`, shared `links`, the `plan` and `installed` records with `site`, `original` and `row`. Keep your decisions in a maintained source file. Review source changes before reusing them. Compile a fresh pair, protect the previous generation and [rebase](editor-rebase.md) any existing accepted edits deliberately.
- The snapshot preserves dated artwork, supplementary detail symbols, shields, aliases, holders, reference links and valid place relations. An existing art key with a different drawing blocks the batch. Give it a distinct key first. The packs must share a reader media root. Verify asset rights and links, chart-specific label sizes, offsets and geographic constraints. Transport networks stay as drawn. A nearby route does not create a stop.
- `controlPoint: false` on either counterpart excludes that pair from estimates and accuracy tests in both directions. Keep it until there is an independent survey. `review` becomes `placementReview` on the destination. This text is shown in the reader, in the editor and as an attribute in the layered SVG. Use reader-safe wording. Keep confidential notes outside the packs. A correction does not silently clear the warning. Update the source when you finish reviewing it.
- To link directly to a placement, use `linked.html#review=shinglewatch&map=glass-passage&era=survey`. A flagged or derived pin can be opened this way. The link changes the view without writing an edit. Selecting **Review → Check placements** lists flagged pins only.

## Fit a crowded print sheet

By default the SVG exporter keeps unplaced labels or symbols on the hidden **Further detail** layer. For a dense group try `svg(world, art, { leaderReach: 120 })` with `svg` from `src/svg.cjs`. This gives visible sites an extra search radius in output pixels after ordinary layout attempts. The exporter looks for free space and favours shorter leaders that avoid existing artwork. The recorded points and browser layout stay fixed. Check leaders and `omittedFromPrintedView` in the exported metadata. A very dense plate may still need a separate regional sheet or hand adjustments.
