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
