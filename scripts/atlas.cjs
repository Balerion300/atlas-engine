'use strict';
// A single local project. Never execute a project's JavaScript or copy its folder.
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {compile} = require('../src/build.cjs');
const exportSVG = require('../src/svg.cjs');
const travel = require('../src/travel.js');
const {fromGeoJSON,toGeoJSON} = require('../src/geojson.cjs');
const usage = 'node scripts/atlas.cjs init <project-folder> [--json]\n' +
  'node scripts/atlas.cjs <check|build> <project-folder> [--reader-only] [--json]\n' +
  'node scripts/atlas.cjs export <project-folder> <layer-id> <new-name.geojson> (--local|--bbox=W,S,E,N) [--json]';
const stat = file => fs.lstatSync(file, {throwIfNoEntry:false});
const need = (condition, message) => { if (!condition) throw Error(message); };
const digest = value => createHash('sha256').update(value).digest('hex');
const read = file => JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));

function init(root) {
  const prior = stat(root);
  need(!prior || (prior.isDirectory() && !fs.readdirSync(root).length),
    'Choose a new or empty project folder. Use check for an existing project.');
  fs.mkdirSync(path.join(root, 'media'), {recursive:true});
  fs.copyFileSync(path.join(__dirname, '../examples/bell-island/map.json'),
    path.join(root, 'map.json'), fs.constants.COPYFILE_EXCL);
  return {project:root, next:'Edit map.json and place reader-ready images in media/.'};
}

function media(root, name) {
  need(typeof name === 'string' && /^media\/(?:[a-z0-9_-]+\/)*[a-z0-9_-][a-z0-9_.-]*\.(png|jpe?g|webp|svg)$/i.test(name),
    'Use a local image such as media/boat.svg with portable filenames. Received ' + name);
  let file = root;
  for (const part of name.split('/')) {
    need(fs.readdirSync(file).includes(part), 'Missing image or letter case mismatch in ' + name);
    file = path.join(file, part);
    need(!fs.lstatSync(file).isSymbolicLink(), 'Use a real file inside media/ for ' + name);
  }
  need(stat(file).isFile() && stat(file).size, 'Expected a nonempty image at ' + name);
  return fs.readFileSync(file);
}

function readMap(root) {
  const file = path.join(root, 'map.json');
  need(stat(file)?.isFile(), 'Expected map.json. Run init on a new folder to get a starter.');
  const {world, art} = read(file);
  need(world && art, 'map.json needs both world and art objects.');
  for (const layer of [...(world.layers || []), ...(art.layers || [])]) {
    if (layer.geojson === undefined) continue;
    const spec = layer.geojson;
    need(layer.features === undefined, 'Choose features or geojson in layer ' + layer.id);
    need(typeof spec?.file === 'string' && /^layers\/[a-z0-9_-][a-z0-9_.-]*\.geojson$/i.test(spec.file),
      'Use a local source such as layers/survey.geojson in layer ' + layer.id);
    const folder = path.join(root, 'layers'), source = path.join(root, spec.file);
    need(stat(folder)?.isDirectory() && stat(source)?.isFile() &&
      fs.readdirSync(root).includes('layers') && fs.readdirSync(folder).includes(path.basename(source)),
      'Missing local GeoJSON file, link or letter case mismatch in ' + spec.file);
    try {
      layer.features = fromGeoJSON(read(source), {...spec, bounds:world.bounds});
    } catch (e) { throw Error(spec.file + ' in layer ' + layer.id + ': ' + e.message); }
    delete layer.geojson;
  }
  return {world, art};
}

function exportLayer(root, args) {
  const [id, name, frame] = args;
  need(args.length === 3 && (frame === '--local' || frame.startsWith('--bbox=')), usage);
  need(/^[a-z0-9_-][a-z0-9_.-]*\.geojson$/i.test(name),
    'Choose a new .geojson filename in the project root.');
  const {world, art} = readMap(root);
  const layers = [...(world.layers || []), ...(art.layers || [])].filter(l => l.id === id);
  need(layers.length === 1, 'Expected one layer with ID ' + id);
  const coords = frame === '--local' ? {coordinates:'local'} :
    {bbox:frame.slice(7).split(',').map(s => s.trim() ? Number(s) : NaN), bounds:world.bounds};
  const collection = toGeoJSON(layers[0].features, coords);
  const output = path.join(root,name);
  need(!stat(output), 'Choose a new filename. This export already exists.');
  fs.writeFileSync(output, JSON.stringify(collection, null, 2) + '\n', {flag:'wx'});
  return {layer:id, output, features:collection.features.length};
}

function prepare(root, readerOnly) {
  const {world, art} = readMap(root);
  const {data} = compile({title:world.name, maps:[{world, art}]});
  const warnings = [], images = new Set(), symbols = art.symbols || {};
  const [left, top, width, height] = world.bounds;
  const point = p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);
  const line = ps => Array.isArray(ps) && ps.length >= 2 && ps.every(point);
  need(!art.tiles, 'Use art.sheet for one image or the JavaScript adapter for tile sets.');
  if (art.sheet) images.add(art.sheet);
  for (const [key, spec] of Object.entries(symbols)) {
    if (typeof spec === 'string') images.add(spec);
    else if (spec?.url) images.add(spec.url);
    else need((Array.isArray(spec) && spec.length && spec.every(d => typeof d === 'string' && d.trim())) ||
      spec?.paths?.length || spec?.d || spec?.drawing, 'Expected paths, a Symbol Editor drawing or a local image for art.symbols.' + key);
    // The alternate print drawing may live only on the editor's machine.
    // If a reader URL also names that file it remains in the image set.
    if (!readerOnly && typeof spec?.svg === 'string' && !spec.svg.trim().startsWith('<')) images.add(spec.svg);
  }
  for (const p of [...world.places, ...(world.labels || [])]) {
    need(point([p.x, p.y]), 'Missing coordinates for ' + p.id);
    if (p.x < left || p.x > left+width || p.y < top || p.y > top+height)
      warnings.push(p.id + ' falls outside world.bounds. Check the coordinate system.');
  }
  const layers = [...(world.layers || []), ...(art.layers || [])];
  for (const layer of layers) for (const [i, f] of (layer.features || []).entries()) {
    const d = f.d ?? f.path;
    need((typeof d === 'string' && /^\s*[Mm]/.test(d)) ||
      (Array.isArray(f.points) && f.points.length >= 2 &&
       f.points.every(p => point(p) || point([p?.x,p?.y]))) ||
      (point([f.x,f.y]) && Number.isFinite(f.r) && f.r > 0),
      'Invalid geometry in layer ' + layer.id + ' at feature ' + i);
  }
  for (const [name, ps] of Object.entries(world.roads || {})) {
    need(line(ps), 'Invalid coordinates in road ' + name);
    if (!layers.some(l => l.features?.some(f => JSON.stringify(f.points) === JSON.stringify(ps))))
      warnings.push('Check the drawn path for ' + name + '. No layer has the same points.');
  }
  const planner = travel.create(world);
  if (!world.credits?.length) warnings.push('Add credits and source links before sharing.');
  if (world.milesPerUnit === null) warnings.push('Uncalibrated map. Distances use map units.');
  need(new Set([...images].map(n => String(n).toLowerCase())).size === images.size,
    'Image filenames must be distinct even without letter case.');
  for (const name of images) data.set(name, media(root, name));
  if (!readerOnly) data.set('map.svg', exportSVG(world, art, {era:world.defaultEra}));
  return {data, report:{world:world.id, readerOnly, placementChecks:world.placementChecks?.length ?? 0,
    places:world.places.length, layers:layers.map(l => l.id),
    eras:world.eras, defaultEra:world.defaultEra, modes:planner.modes, images:[...images], warnings}};
}

// Rebuilding may replace only unchanged generated files. The receipts stay
// beside the source, outside the reader. Never follow links or delete a tree.
function write(root, data) {
  const dist = path.join(root, 'dist'), receipt = path.join(root, '.atlas-output.json');
  const previous = stat(receipt);
  need(!previous || (previous.isFile() && previous.nlink === 1), 'Invalid build receipt.');
  const hashes = previous ? read(receipt) : {};
  const old = new Set();
  function inspect(dir, prefix) {
    need(stat(dir).isDirectory(), 'Expected a real directory at ' + dir);
    for (const leaf of fs.readdirSync(dir)) {
      const file = path.join(dir, leaf), name = prefix + leaf, info = stat(file);
      if (info.isDirectory()) inspect(file, name + '/');
      else {
        need(info.isFile() && info.nlink === 1 && hashes[name] === digest(fs.readFileSync(file)),
          'Preserve your changes outside dist/ before rebuilding. Unrecognised or changed file ' + name);
        old.add(name);
      }
    }
  }
  if (stat(dist)) inspect(dist, '');
  const next = {};
  for (const [name, bytes] of data) {
    const file = path.join(dist, name);
    fs.mkdirSync(path.dirname(file), {recursive:true});
    next[name] = digest(bytes);
    if (!old.has(name) || hashes[name] !== next[name])
      fs.writeFileSync(file, bytes, {flag:old.has(name) ? 'w' : 'wx'});
  }
  for (const name of old) if (!data.has(name)) fs.unlinkSync(path.join(dist, name));
  fs.writeFileSync(receipt, JSON.stringify(next, null, 2) + '\n');
  return {reader:path.join(dist,'index.html'), ...(data.has('map.svg') ? {proof:path.join(dist,'map.svg')} : {})};
}

function main(args) {
  const json = args.includes('--json');
  if (args.length === 1 && ['--help','-h'].includes(args[0])) return console.log(usage);
  const [command, folder, ...flags] = args;
  const readerOnly = flags.includes('--reader-only');
  try {
    need(folder && !folder.startsWith('--') && ['init','check','build','export'].includes(command) &&
      new Set(flags).size === flags.length && (command === 'export' ||
      flags.every(flag => flag === '--json' || (flag === '--reader-only' && command !== 'init'))), usage);
    const root = path.resolve(folder);
    let result;
    if (command === 'init') result = init(root);
    else if (command === 'export') result = exportLayer(root, flags.filter(a => a !== '--json'));
    else {
      const {data, report} = prepare(root, readerOnly);
      result = command === 'build' ? {...report, ...write(root, data)} : report;
    }
    console.log(JSON.stringify({ok:true, ...result}, null, json ? 0 : 2));
  } catch (error) {
    if (json) console.log(JSON.stringify({ok:false, errors:[error.message]}));
    else console.error(error.message);
    process.exitCode = 1;
  }
}
main(process.argv.slice(2));
