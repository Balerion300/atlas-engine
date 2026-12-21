'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {world, art} = require('../examples/glass-coast/build.cjs')();
const exportSVG = require('../src/svg.cjs');
const target = path.resolve(__dirname, '../docs/glass-coast.svg');
fs.writeFileSync(target, exportSVG(world, art));
console.log('Wrote docs/glass-coast.svg');
