# Keep approved edits when a source map changes

A linked project has two separate records of work. A downloaded `.edits.json` contains a proposal for a particular revision. The local `overrides.json` ledger holds the accepted operations and one previous generation. A **rebase** checks those accepted operations against a newer pair of source maps. It leaves the source files untouched.

For example, you may have moved Spire Hill on both Glass Coast charts. A corrected description of Saltbell can usually be carried forward alongside that move. If the new survey moves Spire Hill itself, the two corrections need a decision. A change to the original Ridge road handles can also matter because moving the tower adjusts the road.

## Review a source update

1. Save pending work from the editor and keep the original source revision available in version control. Replace the source maps with the new survey in your local project. The ordinary open and build commands stop if the registered source has changed.
2. Run the review command from the engine directory. Replace `glass-coast` with the project folder.

   ```sh
   node scripts/linked.cjs rebase glass-coast
   ```

3. Read the old and new revisions and the list of changes on each chart. Check the rollback message. If the previous generation conflicts but the current one is safe, the review explicitly says the previous generation will be dropped on acceptance. Keep the existing ledger with the original source revision if you need that earlier state.
4. To approve the displayed result, run the command again with its exact review code.

   ```sh
   node scripts/linked.cjs rebase glass-coast REVIEW-CODE
   ```

5. Open `linked.html` again. Check the revised location, its illustration and any affected route on both charts. Build the reader in an empty output folder when ready.

A conflict in the current generation leaves the ledger in place. Compare the named record on the two surveys, then reconcile the edit against the new source in a separate project. Keep the old source and its ledger together until you have checked the replacement. Rewriting the revision or checksum by hand would skip the comparison.

## What the comparison covers

The ledger stores fingerprints of the original records needed by each change. The records themselves stay in the source files. Checks cover both chart IDs, bounds, distance scales and dates. They also cover edited place records and their art assignments, relevant drawing keys, route geometry and original handles, linked waterway layers, and affected terrain or label records. The engine replays and validates the complete edit list, including any route affected by a moved place.

These checks are deliberately conservative. A second edit to the same place record or registered channel layer can require review even when the visible changes appear independent. A reference to an external picture identifies its registration. Keep the actual media under version control and use a new filename or an adapter revision when changing the bytes at the same path.

A ledger saved under `atlas-ledger/1` has no record fingerprints. It can still open on its original registered source. An accepted ordinary review there upgrades it to version 2. A source change before that upgrade requires the original registration to establish the comparison.

## For adapter authors

Use `inputs(source)` from [the linked project module](../src/linked.cjs) for a deterministic revision based on the project ID, maps, terrain, channel registrations and place links. Top-level titles, tour presets and opening cameras stay independent. The module also accepts an explicit `source.revision`. Give different source data a different revision.

```js
const linked = require('./src/linked.cjs')
const review = linked.rebase(source, ledgerPath)
console.log(review.log)
console.log(review.token)
```

The proposed `review.staged` is an in-memory project. `review.revision` is the proposed active revision. For approval, load the current source again, call `rebase` again, and pass the code the reviewer supplied to `review.accept(code)`. A stale code, competing writer or changed ledger prevents the write. Reopen with `linked.open(source, ledgerPath)` after acceptance.

Key browser recovery by the project ID and `session.config.draftKey`. Before the first acceptance the draft key equals the original revision. Each acceptance, restore and rebase gets a fresh key, even when the map returns to its starting positions. Keep using `config.revision` for proposal compatibility.
