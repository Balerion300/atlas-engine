# Bring a layer in from a drawing or GIS

The Glass Coast [pilot’s soundings](../examples/glass-coast/survey.geojson) demonstrate a survey track, seven stations and an area with an uncharted hole. Run `node examples/glass-coast/build.cjs`, open the reader and choose **Layers → Pilot’s chart** during **Harbour survey**. Zoom in east of the outer bank. The track is a historical record. The separate sailing passage still controls journeys.

## Choose a coordinate frame

| Material | Option | How it lands on the page |
| --- | --- | --- |
| A sketch, image trace or fictional grid in the same units as the drawing | `"coordinates": "local"` | X goes right and Y goes down. Positions are copied directly. |
| Geographic data in longitude and latitude | `"bbox": [west, south, east, north]` | West aligns with the left of `world.bounds` and north with the top. Longitude and latitude each vary linearly. |

Choose one frame explicitly. A local file uses the geometry structure of GeoJSON and includes the foreign member `"atlasCoordinates":"local"` on export. Its numbers are drawing units. Keep that file out of geographic tools that assume Earth coordinates. For geographic exchange, follow [RFC 7946 on coordinates](https://www.rfc-editor.org/rfc/rfc7946.html#section-4). Use an unrotated longitude/latitude sheet. Reproject other sources before import. Split antimeridian crossings first. Align the map extent, including margins, and check two or more known points before using the result. A file's own bounding box describes its data and may cover only one small corner of the map.

## Add a file to a JSON project

Put the approved source in `layers/survey.geojson` next to the project's `map.json`. Add this layer to `world.layers`. The example assumes a Glass Coast drawing with bounds `[0,0,930,680]`. If the art pack specifies a layer order, add its ID once.

```json
{
  "id": "soundings", "name": "Pilot’s soundings", "category": "Exploration",
  "visible": false, "adjustable": true, "opacity": 0.94,
  "geojson": {"file":"layers/survey.geojson","coordinates":"local","prefix":"chart-"},
  "legend": [
    {"type":"area","label":"Charted waters","style":{"fill":"#489caa"}},
    {"type":"line","label":"Survey track","style":{"stroke":"#773b6b","dash":[9,4]}},
    {"type":"point","label":"Depth reading","style":{"fill":"#fff9e0","stroke":"#773b6b"}}
  ]
}
```

For geographic data use a source object such as `{"file":"layers/river.geojson","bbox":[-6,50,2,55]}`. Choose exact bounds for your map. Source files are read during check and build. The reader receives the converted features. Private drawing names, notes and coordinates should be removed before a public build. Switching off a layer only changes its visibility.

```sh
node scripts/atlas.cjs check ../my-map --json
node scripts/atlas.cjs build ../my-map
node scripts/atlas.cjs export ../my-map soundings soundings-copy.geojson --local
```

For a geographic project, pass the same extent on export, for example `--bbox=-6,50,2,55`. Use a new filename in the project root. Export includes the complete layer across dates. It reads the source project and leaves existing files alone. Keep dates, legends, presets, attribution and display defaults in the project. Point radii are drawing units.

## Use the conversion functions

The [working adapter](../examples/glass-coast/survey.cjs) loads the survey into Glass Coast. In a script run from the engine root you can also do this.

```js
const fs = require('node:fs')
const {fromGeoJSON, toGeoJSON} = require('./src/geojson.cjs')
const data = JSON.parse(fs.readFileSync('examples/glass-coast/survey.geojson', 'utf8'))
const options = {coordinates: 'local'}
const features = fromGeoJSON(data, options)
const output = toGeoJSON(features, options)
console.log(output.features.length) // 9
```

Use a FeatureCollection with two finite numbers per position. Points, LineStrings and Polygons are supported, including holes. Close every input ring. MultiPoint, MultiLineString, MultiPolygon and GeometryCollection expand to individual editable features, exported separately. Geographic export normalises the winding of the exterior and holes. The converter checks shape and nonzero area. Review self-intersections and the alignment of adjoining borders in the source drawing.

The converter reads a feature ID, falling back to `properties.id`, and the properties `name`, `kind`, `description`, `aliases`, `available`, `radius` and `style`. Supported style keys are `fill`, `stroke`, `width`, `dash` and `opacity`. Give the containing layer a default style when importing unstyled GIS data. A named feature without an ID receives a sequence number. Provide durable IDs for shared links. Multipart IDs gain a numeric suffix. Optional `prefix` prevents collisions with names on the same map. Other fields and arbitrary source data are omitted. Source files stay outside the reader.

Hand-drawn SVG curves require explicit point data for exchange. The exporter reports the first unsupported feature instead of silently omitting it. Keep a separate geographic trace under ornamental artwork. See [thematic layers](thematic.md) for eras, symbols, legends and saved combinations.
