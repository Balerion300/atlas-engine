# Contributing to Atlas Engine

Start with Node.js 20 or newer. A clean checkout can run the standard tests and build the example without installing dependencies.

```sh
node --test
node examples/glass-coast/build.cjs
```

Open `examples/glass-coast/dist/index.html`. Use the [authoring guide](docs/authoring.md) to create a small, independent fixture. For a bug report, include the engine revision, operating system, browser, steps to reproduce, expected result and observed result. Remove personal paths and private material from diagnostics. See [SECURITY.md](SECURITY.md) for private reports.

## What to change

- Keep world information out of the reader. A new pack should supply its own place names, dates, scale, sources and artwork.
- Use small, invented inputs in tests. Add a regression test when you fix a bug. Exercise zero and negative coordinates, both directions of travel or a second era where relevant.
- For reader changes, test keyboard, pointer and narrow-screen use. For exporter changes, inspect a named layer, edit one object and check that other layers retain their positions.
- Regenerate the Glass Coast proof with `node scripts/proof.cjs` after changing its appearance. For the terrain plate use `python -B examples/ink-terrain/build.py` with Python 3.9 or newer. Commit the corresponding source and checked sheet together.
- Run `node scripts/editor.cjs` when the shared reader, compiler or example changes. Review the [offline editor](docs/editor.md) with Glass Coast and check the generated kit alongside the source. Keep private libraries and edited projects outside the repository.
- Explain the change and any compatibility impact in the pull request. Include the checks you ran and anything you could not verify.

## Optional checks

For the full local suite, install the test tools in a disposable checkout. These commands do not change the package manifest.

```sh
npm install --no-save --package-lock=false sharp@0.35.6 playwright@1.62.1
npx playwright install chromium
```

Set `ATLAS_TEST_BROWSER` to `bundled` for the installed Chromium, or `msedge` or `chrome` for a local browser. Then run `node --test`. To set it in PowerShell, use `$env:ATLAS_TEST_BROWSER='bundled'`. In a POSIX shell, run `ATLAS_TEST_BROWSER=bundled node --test`. Missing Sharp skips pixel tests. Leaving the variable unset skips browser tests. Use Node 22 or 24 for the optional suite.

## Check the distribution

Reproduce a reusable fix on the Glass Coast and link its instructions from the [authoring guide](docs/authoring.md). Keep [the source list](scripts/source-files.txt) sorted and up to date when files change. Stage only the intended files and review `git diff --cached`. Run `python -B scripts/package.py --check` to rebuild and test the staged source and offline example without saving release archives.

## Rights

Contribute only material you can share under the [project terms](CREDITS.md). Contributions to the software and documentation are MIT. Contributions to the sample worlds and example art are CC BY 4.0. Identify the source of each asset and prior modifications. Never attach a private source pack, a published map scan, account credentials or a third party's unapproved artwork.
