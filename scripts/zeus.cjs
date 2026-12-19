// Both Zeus and its ZPM packager read the shared device catalogue. Supply an
// expanded view only inside this process; never edit node_modules or that file.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const {extendCatalogue} = require('./device-catalogue.cjs');
const cataloguePath = path.resolve(os.homedir(), '.zepp/.zeus_devices');
for (const reader of new Set([fs, require('graceful-fs')])) {
  const original = reader.readFileSync;
  reader.readFileSync = function(file, ...args) {
    const data = original.call(this, file, ...args);
    if (typeof file !== 'string' || path.resolve(file) !== cataloguePath) return data;
    const expanded = JSON.stringify(extendCatalogue(JSON.parse(data.toString())));
    return Buffer.isBuffer(data) ? Buffer.from(expanded) : expanded;
  };
}
if (process.argv[2] === 'preview') require('./preview-qr.cjs');
const cliRoot = path.dirname(require.resolve('@zeppos/zeus-cli/package.json'));
require(path.join(cliRoot, 'bin/main.js'));
