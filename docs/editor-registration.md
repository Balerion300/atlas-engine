# Estimate a matching position on a second chart

For a group of existing settlements, use the [batch comparison and review guide](editor-transfers.md). A linked pair marked `controlPoint: false` on either chart is excluded from fitting and accuracy tests in both directions.

Use [the linked editor](../editor/linked.html) from a local checkout. The Glass Coast and the Pilot’s Chart are two drawings with four named places in common. Spire Hill is slightly displaced on the second survey. A simple copy of the coordinates would miss that difference.

## Try a new castle

1. On the Glass Coast, choose **Place**, name a castle **Shinglewatch** and choose **Harbour survey**. Click open ground southeast of Spire Hill.
2. The Pilot’s Chart centres on a translucent suggestion. The circle below the drawing is the proposed geographical pin. On a phone, use **Details** to see the closest landmark, its distance and any warnings.
3. Zoom in and inspect the coast, islands and riverbanks. Drag the suggestion or click a different point. **Adjust** takes exact X and Y coordinates. A dashed line leads back to the original estimate. **Reset estimate** restores it.
4. **Place here** adds the counterpart on the displayed shared date. The two charts now have a single linked ID. Undo once to remove the counterpart and again to remove the first place. **Skip** keeps the first site. To return to it later, use **Select → Move site → Place on The Pilot’s Chart**.
5. Choose **Review** to check the two operations. **Save edits** records the confirmed coordinates and a short note. You can add your own source. The [project builder](editor-linked.md) replays those coordinates exactly, even after the estimator changes.

The editor also works from the overview back to the detail chart. It offers the current source date when both charts share it, then the destination date, then the first other common date on which the source place exists. **Every date** applies to the first chart. A matched counterpart is created for the single shared date shown in the inspector. A place exclusive to one timeline stays there. Pairing never happens solely because two names match.

## What counts as evidence?

The editor uses explicit links with a visible pin on each chart for the chosen date. It includes links you have confirmed in the current draft. Unconfirmed suggestions, drawing offsets, shields, label positions and camera zoom have no influence. Check the original survey before treating a confirmed suggestion as a new independent measurement.

The [registration code](../editor/registration.js) fits translation, rotation and uniform scale to the other pins. Each landmark’s weight is proportional to the inverse 2.5 power of its distance from the new place. This lets a small local shift fade with distance. Coincident source pins with a common destination count once. Conflicting positions drop out. A direct hit on a conflicting control requires manual placement.

Use at least three distinct, non-collinear matches spread over both surveys. A pin beyond their outline carries a warning. A point more than the entire survey span from its nearest match, an unstable alignment or a prediction outside the destination bounds gets no automatic placement. Choose **Place on** from the selected site to set the second pin manually when the charts have a common date. Check mirrored, heavily stretched or separately drawn charts with particular care.

The inspector’s **Median miss** describes up to eight nearby tests. Each test hides a neighbour and other landmarks closer to it than the new site’s nearest match. At least three successful tests are needed for a figure. Individual errors can be much larger. This is a local check, never a guaranteed radius.

The [ground check](../editor/banks.js) uses registered terrain masks, straight closed lake polygons, traced water lines and navigable reaches. On comparable river sections it checks which side each point occupies, including lines drawn in opposite directions. It can only suggest a possible bank change when the two channels are identified differently. A manual adjustment across a channel gets a warning too. It leaves the coordinates alone. Small islands, bridges, changing shorelines and features painted into background tiles require visual inspection.

## Measure the fit

Choose **Review → Placement accuracy** and select a shared date if offered. The report hides the destination pin for each shared place in turn. It compares the result with a single, equally weighted fit trained on the same remaining positions. The optional **Hide neighbours** test also removes every other landmark less than 25 miles away on the source chart. For unscaled charts this uses 25 source units. Misses always use the destination scale. Try either direction, sort the results, or search for a place to compare both pins. **Export CSV** saves all rows for the current direction and test.

The unedited Glass Coast survey gives four predictions. The median forward miss is about 1.03 miles. With only three landmarks left per test, the global fit does slightly better at about 0.91 miles. Check both results on your own survey. Closely paired sites and common source material can make either method appear more accurate. Look at the largest misses and how many sites could be estimated.

From the engine folder you can also run the built-in example, then a local pair with an optional new output file, date key and gap.

```sh
node scripts/linked.cjs accuracy
node scripts/linked.cjs init ../my-pair
node scripts/linked.cjs accuracy ../my-pair
node scripts/linked.cjs accuracy ../my-pair ../survey-report.html survey 30
```

The command checks the approved project. The editor checks the current draft. The optional standalone report contains private names, coordinates and simplified survey shapes. Keep it and any CSV outside the reader. Choose a new HTML filename for each export you need to keep.

## Use the estimator from a project adapter

```js
const Project = require('./editor/project.js');
const pair = require('./editor/coast-pair.js')();
const project = new Project(pair);
const registration = require('./editor/registration.js');
const accuracy = require('./editor/accuracy.js');

const anchors = registration.survey(project, 0, 'survey');
const guess = registration.predict(anchors, [395, 329], {
  bounds: project.maps[1].world.bounds
});
console.log(guess.point || guess.reason); // About [397.00, 324.32]
console.log(accuracy.text(accuracy.measure(project, { era: 'survey' })));
```

The lower-level `predict` and `audit` methods take `{id, name, from: [x,y], to: [x,y]}` records in chart units. `audit` accepts `exclude` in source units. `accuracy.measure` accepts `gap` in miles when scaled. Regenerate an installed launcher with `node scripts/linked.cjs open ../my-pair` after updating the engine.
