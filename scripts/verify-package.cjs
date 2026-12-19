// Verifies a built .zab: every resolution target, chip package, device source list and
// expected artwork set. Run with a .zab path, or without arguments to check source assets.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const zip = require('jszip');
const manifest = require('../app.json');
const catalogue = require('./device-catalogue.cjs');

const COLOURS = 21;
const expected = ['heart-dot.png', 'aod-ticks.png', 'weather-tap.png', 'timer-tap.png', 'health-tap.png', 'icon.png', 'preview.png',
  'edit/background.png', 'edit/tip.png', 'edit/row-0-11.png', 'edit/row-8-1.png', 'edit/select-8.png', 'edit/unselect-8.png',
  'layers/back.png', 'layers/glow-0.png', `layers/glow-${COLOURS - 1}.png`, 'layers/front-0.png', `layers/front-${COLOURS - 1}.png`];
const EDIT_ROWS = [12, 12, 12, 12, 12, 12, COLOURS, COLOURS, 2];
for (let r = 0; r < EDIT_ROWS.length; r++) {
  for (let i = 0; i < EDIT_ROWS[r]; i++) expected.push(`edit/row-${r}-${i}.png`);
  expected.push(`edit/select-${r}.png`, `edit/unselect-${r}.png`);
}
for (let i = 0; i < COLOURS; i++) {
  expected.push(`layers/glow-${i}.png`, `layers/front-${i}.png`, `rim/text/${i}/40.png`, `rim/text/${i}/0.png`, `weather/icons/${i}/28.png`, `weather/icons/${i}/0.png`);
  for (let b = 0; b < 6; b++) expected.push(`battery/${i}/${b}.png`);
}
for (let i = 0; i < 41; i++) expected.push(`rim/aod/${i}.png`);
for (let i = 0; i <= 100; i++) expected.push(`weather-frames/${String(i).padStart(3, '0')}.png`);
for (let i = 0; i < 29; i++) expected.push(`weather/icons/0/${i}.png`);
for (const folder of ['time/balance3/hour', 'time/balance3/minute', 'time/balance3/aod', 'number']) {
  for (let i = 0; i < 10; i++) expected.push(`${folder}/${i}.png`);
}

async function verify(bytes, label = 'package') {
  const pkg = await zip.loadAsync(bytes, { checkCRC32: true });
  if (!pkg.file('device.zip') && !pkg.file('app.json')) {
    const entries = pkg.file(/\.zpk$/);
    assert.ok(entries.length, 'no packages found');
    const report = [];
    for (const entry of entries) report.push(await verify(await entry.async('nodebuffer'), label + '/' + entry.name));
    const widths = report.sort((a, b) => a.designWidth - b.designWidth);
    assert.deepEqual(widths.map(r => r.designWidth), [454, 466, 480, 480]);
    const allSources = new Set(widths.flatMap(r => r.sources));
    for (const source of catalogue.allSources()) assert.ok(allSources.has(source), `missing deviceSource ${source}`);
    return report;
  }
  const device = pkg.file('app.json') ? pkg : await zip.loadAsync(await pkg.file('device.zip').async('nodebuffer'), { checkCRC32: true });
  const config = JSON.parse(await device.file('app.json').async('string'));
  assert.equal(config.app.appId, 1141726);
  assert.deepEqual(config.app.version, manifest.app.version);
  const files = Object.keys(device.files);
  assert.ok(files.some(n => n.includes('watchface/index')));
  for (const asset of expected) assert.ok(files.some(f => f.endsWith('/' + asset) || f === asset), asset + ' missing ' + label);
  const sample = await device.file(files.find(f => f.endsWith('layers/back.png'))).async('nodebuffer');
  assert.equal(sample.readUInt32LE(22), config.designWidth, 'native artwork width must match designWidth');
  const sources = config.platforms.map(p => Number(p.deviceSource));
  const targetKey = Object.keys(catalogue.TARGETS).find(k => catalogue.TARGETS[k].designWidth === config.designWidth);
  assert.ok(targetKey, 'package designWidth does not match a target');
  const allowed = new Set(catalogue.platformsFor(targetKey).map(p => p.deviceSource));
  assert.ok(sources.every(s => allowed.has(s)), 'package device sources do not belong to ' + targetKey);
  console.log(`${label.split('/').pop().slice(0, 8)}: ${config.app.appName} v${config.app.version.name} ${config.designWidth}px, ${sources.length} devices, ${files.length} files`);
  return { designWidth: config.designWidth, sources };
}

if (require.main === module) {
  (async () => {
    for (const [name, target] of Object.entries(catalogue.TARGETS)) {
      assert.equal(manifest.targets[name].designWidth, target.designWidth);
      assert.deepEqual(manifest.targets[name].platforms.map(p => p.deviceSource), catalogue.platformsFor(name).map(p => p.deviceSource));
      for (const f of expected) assert.ok(fs.statSync(`assets/${name}/${f}`).size > 0, `${name}/${f}`);
    }
    if (process.argv[2]) await verify(fs.readFileSync(process.argv[2]));
    else console.log('Verified source assets and device lists for r480, r466 and r454');
  })().catch(e => { console.error(e); process.exitCode = 1; });
}
module.exports = verify;
