// The firmware variants share the classic Balance 2 hardware. Preserve vendor
// metadata and replace only the source, platform code and product version.
exports.extendCatalogue = function(catalogue) {
  const devices = catalogue.devices.slice();
  for (const [classic, latest] of [[9568512,9572608],[9568513,9572609],[9568515,9572611]]) {
    if (devices.some(device => device.deviceSource === latest)) continue;
    const base = devices.find(device => device.deviceSource === classic);
    if (!base) throw new Error('Zeus catalogue is missing Balance 2 source ' + classic);
    const code = base.code + 'Latest';
    devices.push({...base, code, deviceSource:latest,
      value:{...base.value, code, productVersion:latest & 0xffff}});
  }
  return {...catalogue, devices};
};

// Round-screen Amazfit targets grouped by native resolution. Each target ships its own
// native-resolution assets folder and designWidth; no zpm bitmap rescaling is used.
exports.TARGETS = {
  r480: {
    designWidth: 480,
    platforms: [
      ['Balance 2', [9568512, 9568513, 9568515, 9572608, 9572609, 9572611]],
      ['Balance 2 XT', [10486016, 10486017, 10486019]],
      ['Balance 3', [11141376, 11141377, 11141379]],
      ['Balance 3 Ti', [11145472, 11145473, 11145475]],
      ['Balance Ultra', [11075840, 11075841, 11092224, 11092225]],
      ['Balance', [8519936, 8519937, 8519939]],
      ['Active Max', [10813697, 10813699]],
      ['Cheetah Pro', [8126720, 8126721, 8126727]],
      ['Cheetah 2 Ultra', [9978112, 9978113]],
      ['T-Rex 3', [8716544, 8716545, 8716547]],
      ['T-Rex 3 Pro (48mm)', [10551552, 10551553, 10551555]],
      ['T-Rex Ultra 2', [10879232, 10879233, 10879235]]
    ]
  },
  r466: {
    designWidth: 466,
    platforms: [
      ['Active 3 Premium', [10944768, 10944769, 10944771, 10948867]],
      ['Cheetah 2 Pro', [11010304, 11010305, 11010307]],
      ['T-Rex 3 Pro (44mm)', [10682624, 10682625, 10682627]],
      ['T-Rex Dual Solar', [11403520, 11403521]]
    ]
  },
  r454: {
    designWidth: 454,
    platforms: [
      ['T-Rex 2', [418, 419]],
      ['Cheetah (Round)', [8192256, 8192257]],
      ['T-Rex Ultra', [6553856, 6553857]]
    ]
  }
};

exports.platformsFor = function(target) {
  return exports.TARGETS[target].platforms.flatMap(([name, sources]) => sources.map(deviceSource => ({name, deviceSource})));
};
exports.allSources = function() {
  return Object.values(exports.TARGETS).flatMap(t => t.platforms.flatMap(p => p[1]));
};
// Device names accepted by `zeus build --select --target`. `Amazfit` prefixes resolve to
// each device group; the plain names here work for groups whose product name differs.
exports.SELECT_NAMES = [
  'Amazfit Balance 2', 'Amazfit Balance 2 XT', 'Amazfit Balance 3', 'Amazfit Balance 3 Ti', 'Amazfit Balance Ultra', 'Amazfit Balance',
  'Amazfit Active Max', 'Amazfit Cheetah Pro', 'Cheetah Pro Kelvin Kiptum', 'Amazfit Cheetah 2 Ultra', 'Amazfit T-Rex 3', 'Amazfit T-Rex 3 Pro (48mm)', 'Amazfit T-Rex Ultra 2',
  'Amazfit Active 3 Premium', 'Amazfit Cheetah 2 Pro', 'Amazfit T-Rex 3 Pro (44mm)', 'Amazfit T-Rex Dual Solar',
  'Amazfit T-Rex 2', 'Amazfit Cheetah (Round)', 'Amazfit T-Rex Ultra'
];
