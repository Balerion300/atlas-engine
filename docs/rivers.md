# Draw an open river junction

When each tributary gets its own outline followed by water, the last bank can cut across the river it joins. Put the connecting streams in **one layer** and set `style.casings` on that layer. The engine draws a pale margin along every channel, then all the banks, then all the water. Each river keeps its own width and path.

## Try it on the Glass Coast

Build the [example](../examples/glass-coast/build.cjs) with `node examples/glass-coast/build.cjs`. Open `examples/glass-coast/dist/index.html` and zoom into Lantern Brook where the narrow stream joins from the east, north of the road. Compare the same bend in the [editable sheet](glass-coast.svg). There should be a continuous blue channel through the fork.

The sample uses the following layer. The variable `brook` holds the surveyed points of the main channel. One of them is `[453.75, 256]`, exactly where the tributary ends.

```js
{
  id: 'streams',
  name: 'Streams',
  style: {
    stroke: '$ocean', width: 4.7,
    casings: [
      {stroke: '$paper', padding: 1.55},
      {stroke: '$ink', padding: 0.65}
    ]
  },
  features: [
    {id: 'brook', kind: 'river', name: 'Lantern Brook', points: brook,
      bounds: [362, 104, 197, 357]},
    {d: 'M546 218 Q526 242 492 235 T453.75 256', style: {width: 3}}
  ]
}
```

- **Trace the join.** Bring the tributary to the middle of the receiving channel. A shared point and the default round caps give a smooth mouth. The engine leaves the original positions intact. A gap in the survey can still show through.
- **Set the bank widths.** Give each band a stroke and positive padding per side, widest first. A channel of width 3 with padding 0.65 gets a bank stroke 4.3 units wide. Width and padding use map units together, or screen pixels together with `screen: true` in the reader.
- **Use opaque water of the same colour.** Translucent lines darken where they overlap. Keep channels that should pass over one another on separate layers. A casing adds no extra selection target.
- **Try another palette.** Override `art.layerStyles.streams.casings`. Use an empty array to see just the water. A single band works well for a fine ink edge.
- **Edit the sheet.** In Inkscape, use the node tool on the water path. The banks reference it with SVG `use` elements and follow its new shape. Keep the references intact. Save lasting changes in the pack before regenerating the sheet.

The Glass Coast feeder is decorative. For a navigable branch, define a separate reach and downstream connection in [the journey network](authoring.md#bring-your-own-geography). Drawing a junction leaves travel choices unchanged.
