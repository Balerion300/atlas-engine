# Keep existing place links working

Keep the ID when a settlement changes its name. Use `aliases` for search terms and `dates` for historical names. A reader who bookmarked the original ID will still reach the same place.

Use `world.redirects` when an ID really must disappear. For example, an unplaced report might turn out to describe a location already on the map. Merge the evidence, remove the duplicate report and redirect its former ID to the surviving entry. Update internal references such as `related`, road stops and art assignments to use the current ID.

## Try it on the Glass Coast

In the [example world](../examples/glass-coast/build.cjs), the former report `report-quay` now leads to the port of Reedhaven. In a JSON project, add this property to the existing `world` object.

```json
{
  "redirects": { "report-quay": "reedhaven" }
}
```

Run `node examples/glass-coast/build.cjs` from the engine directory. Open `examples/glass-coast/dist/index.html` and try these endings on its address.

| Address ending | What to check |
| --- | --- |
| `?place=report-quay` | Reedhaven opens. **Copy view link** uses `place=reedhaven`. |
| `?map=glass-coast#report-quay` | The old fragment opens the same port. |
| `?place=report-quay&era=survey&hide=roads` | The harbour survey opens with the roads hidden. |

Search for **Old Quay**. This name is an alias of Reedhaven. The retired ID creates no extra result. **Local places** connects the port to Spire Hill using the current IDs.

## Link rules

- Each volume has its own table. Keys and destinations are case-sensitive IDs. Destinations can be places, notes, labels or named features in that volume. The browser never follows a redirect to an external URL.
- Remove the retired entry before assigning its ID as a key. Each key must point directly to a current entry. If the destination changes again, update all older keys to the new destination.
- An explicit `place` query takes priority over a fragment. A redirect preserves the requested date, layer settings and view. When permitted by the browser, it also replaces the old ID in the address bar without reloading the page.
- Normal date rules apply. A place that exists in another era can offer a button to switch eras. Notes, labels and features absent on the requested date stay hidden.
- The table repairs reader links and resumed place selections. Use current IDs in new links, pack data and saved journey stops. Retired IDs are included in the distributed world data, so only include IDs you can share.
