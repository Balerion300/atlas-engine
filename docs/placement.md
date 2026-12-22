# Check a place against the survey

A port should still touch its inlet after a coastline edit. A tower might stand a known distance inland. If you have evidence for a relationship like this, add a check to the **world** pack. Compilation measures the existing pins and reports discrepancies. It leaves all coordinates untouched.

## Try the Glass Coast

The [sample pack](../examples/glass-coast/build.cjs) contains three checks. In a JSON project the same field goes inside `world` in `map.json`.

```json
{
  "placementChecks": [
    {"from":"reedhaven", "to":"spire-hill", "distance":41.65, "unit":"miles", "tolerance":0.01},
    {"from":"spire-hill", "feature":"brook", "distance":81, "unit":"units", "tolerance":1},
    {"from":"highmere", "feature":"ridge-road", "distance":0, "unit":"units"}
  ]
}
```

* The straight line from Reedhaven to Spire Hill measures about 41.651 miles at 0.2 miles per map unit. The road winds between them and has a different length.
* Spire Hill sits about 80.72 map units from Lantern Brook. The check allows any separation from 80 through 82 units.
* Highmere sits directly on the Ridge road. Its illustration appears above the road, but its pin stays on the line.

Run this experiment from the engine root to move the fort in memory.

```sh
node -e "const v=require('./examples/glass-coast/build.cjs')(); v.world.places.find(p=>p.id==='highmere').x+=12; require('./src/build.cjs').compile({maps:[v]})"
```

The error for `world.placementChecks[2]` reports a gap of about **2.54 map units** between Highmere and the Ridge road. Shifting the pin 12 units east changes its distance to the sloping road by much less than 12. Check the source pin, trace and scale before adjusting a tolerance. Run `node --test tests/placement.test.cjs` to see the original pack pass and the displaced fort fail as expected.

## Write a check

| Field | Meaning |
|---|---|
| `from` | Place ID in `world.places`. Measurements start at its base `x` and `y`. Artwork offsets, dated appearances and journey measurement points have no effect. |
| `to` or `feature` | Choose exactly one. Use `to` for another place ID, or `feature` for the unique ID of a line in `world.layers[].features`. |
| `distance` | Expected straight-line separation, zero or greater. Use zero with a tolerance to set a maximum gap. |
| `unit` | Use `"units"` for map units or `"miles"` for a calibrated sheet with positive `world.milesPerUnit`. |
| `tolerance` | Optional nonnegative margin in the same unit, inclusive on both sides. Defaults to zero. Allow for survey accuracy and rounded coordinates. |

A line needs a `points` array with at least two distinct vertices, each an `[x,y]` pair or an object with `x` and `y`. The check finds the nearest point along any segment, including the endpoints. Repeated vertices are harmless. Closed outlines include the final edge back to the first point. Outlines with holes include every boundary. Use an explicit trace for the intended bank if there are several nearby shores. SVG path strings and decorative art layers cannot serve as reference lines.

Distance alone cannot establish which side of a river a place occupies. Use the best available source to identify the bank. For a known crossing, check the same pin against both the road and the river. Leave unsupported relationships out.

The [project commands](authoring.md) `check` and `build` run these checks, as does the static reader compiler. The checks stay in the authoring pack and are omitted from the compiled reader. Existing worlds can omit the field entirely.
