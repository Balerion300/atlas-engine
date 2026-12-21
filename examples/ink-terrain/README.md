# Terrain in ink

Artwork © 2026 Atlas Engine contributors · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The generator uses the [MIT licence](../../LICENSE). See the [attribution guide](../../CREDITS.md).

Open [terrain.svg](terrain.svg) in Inkscape. The **Layers and Objects** panel contains a landscape study, eight specimen layers, paper and rules, and live lettering. Select any mark to move, resize or copy it. Enter its group to edit the individual paths. The landscape intentionally overlaps marks. The specimens below it are spaced for picking.

Run `python -B build.py` from this folder with Python 3.9 or later. It replaces `terrain.svg`, so save manual edits under another name first. No additional packages or external artwork are needed. The lettering uses Georgia with a generic serif fallback.

## Reuse a mark

```python
from random import Random
from terrain import mark

paths = mark("forest", 100, 160, Random(6), conifers=True)
```

Coordinates increase to the right and down. Each result contains SVG path data in `d` and a `style` dictionary. Map `width` to `stroke-width` and default unfilled strokes to `fill="none"`. The [builder](build.py) places each mark at a local origin and transforms its group.

The six kinds are `mountains`, `hills`, `forest`, `desert`, `swamp` and `snow`. Use `snowy=True` to cap even low mountains. The tallest peaks already have snow. Forests default to broadleaf trees. With `conifers=True`, a seeded sample can still include broadleaf trees. The plate uses fixed seeds for reproducible examples.
