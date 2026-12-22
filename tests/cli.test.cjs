'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawnSync} = require('node:child_process');

function project(t) {
  const parent = fs.realpathSync(os.tmpdir());
  const dir = fs.mkdtempSync(path.join(parent,'atlas-cli-'));
  t.after(() => {
    assert.equal(path.dirname(dir),parent);
    assert.match(path.basename(dir),/^atlas-cli-\w+$/);
    assert.equal(fs.realpathSync(dir),dir);
    fs.rmSync(dir,{recursive:true,maxRetries:3});
  });
  const file = s => path.join(dir,s);
  const run = (action, error, ...flags) => {
    const proc = spawnSync(process.execPath,[path.join(__dirname,'../scripts/atlas.cjs'),action,dir,...flags,'--json'],{encoding:'utf8'});
    assert.equal(proc.status,error ? 1 : 0,proc.stdout + proc.stderr);
    const result = JSON.parse(proc.stdout);
    assert.equal(result.ok,!error);
    if (error) assert.match(result.errors[0],error);
    return result;
  };
  run('init');
  const map = JSON.parse(fs.readFileSync(file('map.json'),'utf8'));
  return {file,run,map,save:(value=map)=>fs.writeFileSync(file('map.json'),JSON.stringify(value))};
}

test('the starter checks without writes and builds from either sample', t => {
  const {file,run,map,save} = project(t);
  run('init',/empty project folder/);
  assert.deepEqual(run('check').modes,['direct','draw','road']);
  assert.ok(!fs.existsSync(file('dist')));
  const out = run('build');
  assert.match(fs.readFileSync(out.proof,'utf8'),/inkscape:groupmode="layer"/);
  assert.match(fs.readFileSync(out.reader,'utf8'),/<title>Bell Island<\/title>/);
  map.world.milesPerUnit = null;
  save();
  assert.match(run('check').warnings.join(' '),/map units/);
  save(require('../examples/glass-coast/build.cjs')());
  const second = run('build');
  assert.deepEqual(second.modes,['direct','draw','road','sea','river']);
  assert.deepEqual(fs.readdirSync(file('dist/data')).sort(),['glass-coast.art.js','glass-coast.world.js']);
  assert.equal(fs.readFileSync(second.proof,'utf8'),fs.readFileSync(path.join(__dirname,'../docs/glass-coast.svg'),'utf8'));
});

test('Glass Coast reader-only builds keep browser art and exclude print masters', t => {
  const {file,run,save} = project(t);
  const coast = require('../examples/glass-coast/build.cjs')();
  const view = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path d="M3 19H29L21 26H8Z"/></svg>';
  const print = view.replace('<path', '<title>Print edition</title><path fill="#863820"');
  fs.writeFileSync(file('media/boat.svg'),view);
  fs.writeFileSync(file('media/plate.svg'),print);
  coast.art.symbols.port = {url:'media/boat.svg',svg:'media/plate.svg'};
  coast.art.symbols.tower = {paths:coast.art.symbols.tower,viewBox:[-32,-42,64,44],
    svg:'<svg viewBox="0 0 32 32"><title>Tower study</title><path d="M6 28L10 9 16 2 22 9 26 28Z"/></svg>'};
  save(coast);
  const reader = '--reader-only';
  const preview = run('check',null,reader);
  assert.equal(preview.readerOnly,true);
  assert.equal(preview.placementChecks,coast.world.placementChecks.length);
  assert.deepEqual(preview.images,['media/boat.svg']);
  assert.ok(!fs.existsSync(file('dist')));
  const full = run('build');
  assert.equal(full.readerOnly,false);
  const proof = fs.readFileSync(full.proof,'utf8');
  assert.match(proof,/Tower study/);
  assert.match(proof,/media\/plate\.svg/);
  const plate = file('dist/media/plate.svg');
  assert.equal(fs.readFileSync(plate,'utf8'),print);
  const pack = file('dist/data/glass-coast.art.js');
  assert.doesNotMatch(fs.readFileSync(pack,'utf8'),/Tower study|plate\.svg/);

  // Changing output mode must follow the same receipt checks as rebuilding.
  fs.appendFileSync(plate,'<!-- edited -->');
  run('build',/plate\.svg/,reader);
  assert.equal(fs.readFileSync(plate,'utf8'),print+'<!-- edited -->');
  assert.equal(fs.readFileSync(full.proof,'utf8'),proof);
  fs.writeFileSync(plate,print);
  const out = run('build',null,reader);
  assert.equal(out.readerOnly,true);
  assert.equal(out.proof,undefined);
  assert.ok(!fs.existsSync(full.proof) && !fs.existsSync(plate));
  assert.equal(fs.readFileSync(file('media/plate.svg'),'utf8'),print);
  assert.equal(fs.readFileSync(file('dist/media/boat.svg'),'utf8'),view);
  const receipt = JSON.parse(fs.readFileSync(file('.atlas-output.json'),'utf8'));
  assert.ok(!Object.hasOwn(receipt,'map.svg') && !Object.hasOwn(receipt,'media/plate.svg'));
  for (const name of Object.keys(receipt)) {
    assert.doesNotMatch(fs.readFileSync(file('dist/'+name),'utf8'),/Tower study|Print edition|plate\.svg/,name);
  }
  assert.equal(fs.readFileSync(run('build').proof,'utf8'),proof);
  assert.equal(fs.readFileSync(plate,'utf8'),print);
});

test('reader-only checks require every browser image, including shared print files', t => {
  const {file,run,save} = project(t);
  const coast = require('../examples/glass-coast/build.cjs')();
  coast.art.symbols.port = {url:'media/boat.svg',svg:'media/plate.svg'};
  save(coast);
  run('check',/Missing image.*boat\.svg/,'--reader-only');
  fs.writeFileSync(file('media/boat.svg'),'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"/>');
  run('check',/Missing image.*plate\.svg/);
  run('check',null,'--reader-only');
  coast.art.symbols.port.svg = 'media/boat.svg';
  save(coast);
  assert.deepEqual(run('build',null,'--reader-only').images,['media/boat.svg']);
  assert.ok(fs.existsSync(file('dist/media/boat.svg')));
  run('init',/project-folder/,'--reader-only');
  run('check',/project-folder/,'--reader-only','--reader-only');
});

test('missing assets, invalid routes, incompatible versions and unknown symbols fail early', t => {
  const {file,run,map,save} = project(t);
  for (const [edit, error] of [
    [v=>v.art.sheet='media/absent.webp',/Missing image/],
    [v=>v.art.sheet='media/../other.png',/local image/],
    [v=>v.art.symbols.boat={url:'https://example.org/a.svg'},/local image/],
    [v=>v.art.byPlace.hill.watch='missing',/Unknown symbol missing/],
    [v=>v.art.worldVersion='1.0.1',/Incompatible/],
    [v=>v.world.roads['Ridge road'][0][0]=null,/Invalid coordinates/],
    [v=>v.world.places[1].y=30,/Review road reference/],
    [v=>v.world.layers[1].features[0].points.push([0]),/Invalid geometry/],
    [v=>v.art.shields={hill:{ancient:'boat'}},/Unknown shield date/]
  ]) {
    const copy = structuredClone(map);
    edit(copy);
    save(copy);
    run('build',error);
    assert.ok(!fs.existsSync(file('dist')));
  }
});

test('only declared media ships and rebuilds protect edits and extra files', t => {
  const {file,run,map,save} = project(t);
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="500" height="340"/>';
  fs.writeFileSync(file('media/sheet.svg'),svg);
  fs.writeFileSync(file('media/source.svg'),svg);
  map.art.sheet = 'media/sheet.svg';
  save();
  const out = run('build');
  assert.deepEqual(fs.readdirSync(file('dist/media')),['sheet.svg']);
  assert.match(fs.readFileSync(out.proof,'utf8'),/inkscape:label="Base sheet"/);
  delete map.art.sheet;
  save();
  run('build');
  assert.ok(!fs.existsSync(file('dist/media/sheet.svg')));
  assert.ok(fs.existsSync(file('media/sheet.svg')));
  const userFile = file('dist/drawing.svg');
  fs.writeFileSync(userFile,svg);
  run('build',/drawing.svg/);
  assert.equal(fs.readFileSync(userFile,'utf8'),svg);
  fs.renameSync(userFile,file('media/drawing.svg'));
  fs.writeFileSync(out.proof,svg);
  run('build',/map.svg/);
  assert.equal(fs.readFileSync(out.proof,'utf8'),svg);
});
