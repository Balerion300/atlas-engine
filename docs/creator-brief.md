# Give a coding agent your map

You can start with a sketch, a scan or an existing map. Put the files you want the agent to consult in one folder. A place list, a scale bar and a few examples of the look you like are especially useful. If you have several versions, say which one to follow. Say whether your original image should appear under the new labels and drawings or serve only as a reference.

## A short request you can copy

> Read the Atlas Engine AGENTS.md. Use the material in [folder] to make a local illustrated atlas for [audience]. I want people to [two or three things they should be able to do]. Keep my originals intact. Tell me what you found and ask about choices that will affect the result. Show me a small working area first, then carry the design through the map. Give me the editable sources, a browser copy, a layered SVG, credits and a list of anything still uncertain. Keep it local.

## Details to add if you know them

Copy any useful lines. Leave the rest open.

```text
Use this map for positions and this list for spellings ...
One distance I know is ... from ... to ... measured [straight / along a route].
The places I most want to see in the first preview are ...
When the map opens, show this area and date ...
Readers should be able to switch these layers or dates ...
For travel, include ... and use these speeds if known ...
Use these colours, lettering and drawings ... Show more detail when ...
These locations or dates are uncertain ...
These files may go in the reader ... Credit them as ...
These files are for reference only ...
I want to use the result on [phone / desktop / printed page / website] ...
```

For example, “Let players find the harbour by either name and measure the winding road up to the beacon. Open on the whole island with the names visible. Reveal the ink drawings as we zoom in. The old survey is for reference only.”

## Reviewing the first area

Find a familiar place and check its position against your source. Try switching a layer or date and following a route you know. Look at the whole map and zoom in. Specific feedback like “keep the harbour name visible on my phone, even if the ship has to appear later” helps the agent carry your preferences across the rest of the map.

## What to keep

For a single map, keep `map.json` and any `media/` together. The agent can rebuild the reader at `dist/index.html` and the layered proof at `dist/map.svg`. Keep the whole `dist/` folder together for local viewing. Save any hand-edited proof separately so the next build preserves your work.

Before sharing, check the file list and credits. Readers can inspect hidden layers, other dates and linked images. Ask for a separate distribution copy if any of that should stay private.

See the [agent workflow](../AGENTS.md) for commands and the [authoring guide](authoring.md) for a worked island example.
