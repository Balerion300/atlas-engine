# Preparing a candidate

The release script writes a source ZIP, a ready-to-open Glass Coast ZIP and SHA-256 checksums. Everything stays on the local machine. The package is private in npm and CI has read-only repository access. Neither the workflow nor the packager publishes a release.

## Review

1. Review the [changes](../CHANGELOG.md), [credits](../CREDITS.md) and [contribution guidance](../CONTRIBUTING.md). Check the version in `package.json`. Release candidates use a suffix such as `-rc.1`.
2. Run `node scripts/proof.cjs` and `python -B examples/ink-terrain/build.py` from the repository root. Inspect both SVGs. Check that the generated files match the sources.
3. Review the staged diff and [explicit source file list](../scripts/source-files.txt). Include only generic code, tests, documentation and the cleared example assets. Add a path to the list only after reviewing its contents. Unknown tracked files cause packaging to stop.
4. Use Git, Node.js 20+ and Python 3.9+ to run `python -B scripts/package.py --check`. This checks the staged Git tree and discards the temporary archives. In a checkout without optional tooling, the pixel and browser tests skip. Also run the [full suite](../CONTRIBUTING.md) before approving a release.
5. Commit reviewed files, then run `python -B scripts/package.py`. The output is under `releases/<version>/`. Existing files with different bytes are never overwritten. The script runs the tests and the tutorial from an extracted source ZIP, rebuilds both illustrations and checks an independently extracted demo.

## Inspect the downloads

Extract the demo into an empty folder away from the checkout. Open `index.html` without a server and try road, sea and river journeys. Test a narrow viewport and a keyboard. Open `style/index.html`, save and load a style, then open both SVG sheets in a layer-aware editor. Verify credits and checksums. For example, on a system with GNU coreutils, run `sha256sum -c SHA256SUMS` inside the version directory. In PowerShell, compare `Get-FileHash *.zip -Algorithm SHA256` with `Get-Content SHA256SUMS`.

## Publication is separate

A source ZIP contains the selected snapshot. A public Git repository also exposes its history and may reveal other branches, tags, issues, workflow logs and contributor metadata. Review those separately before changing visibility, or use a clean repository populated from the verified source ZIP. Never attach a working directory or a private world as a release asset. Review access and private reporting settings on the target repository before linking to it publicly.
