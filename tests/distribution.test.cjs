'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const build = require('..');
const demo = require('../examples/glass-coast/build.cjs');
const exportSVG = require('../src/svg.cjs');
const root = path.join(__dirname, '..');

function workspace(t) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-release-'));
  t.after(() => {
    assert.equal(path.dirname(folder), os.tmpdir());
    assert.match(path.basename(folder), /^atlas-release-\w+$/);
    assert(!fs.lstatSync(folder).isSymbolicLink());
    fs.rmSync(folder, {recursive:true, maxRetries:3});
  });
  return folder;
}

test('published reader carries the software notice and only the selected world', t => {
  const outDir = workspace(t);
  const {world, art} = demo();
  build({outDir, maps:[{world, art}]});
  assert.deepEqual(fs.readFileSync(path.join(outDir,'engine/LICENSE')), fs.readFileSync(path.join(root,'LICENSE')));
  assert.deepEqual(fs.readdirSync(path.join(outDir,'data')).sort(), ['glass-coast.art.js','glass-coast.world.js']);
  const xml = exportSVG(world, art);
  assert.match(xml, /CC BY 4\.0/);
  assert.match(xml, /"omittedFromPrintedView"|&quot;omittedFromPrintedView&quot;:0/);
  assert.equal(xml, fs.readFileSync(path.join(root,'docs/glass-coast.svg'),'utf8'));
});

test('reject ambiguous feature keys and unknown dates before writing', t => {
  const outDir = workspace(t);
  for (const [edit, error] of [
    [({world}) => world.layers[0].features.push({id:'reedhaven', name:'New Bay'}), /duplicate entry/],
    [({art}) => art.layers=[{id:'art',features:[{id:'hills',name:'Ridge'}]}], /duplicate entry/],
    [({world}) => world.labels[0].available=['past'], /Unknown era/],
    [({world}) => world.places[0].dates={past:{name:'First town'}}, /Unknown date/],
    [({world}) => world.layers[0].features[0].available=['late'], /Unknown era/]
  ]) {
    const volume=demo();
    edit(volume);
    assert.throws(()=>build({outDir,maps:[volume]}), error);
    assert.deepEqual(fs.readdirSync(outDir),[]);
  }
});
