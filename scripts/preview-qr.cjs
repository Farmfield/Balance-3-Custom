// Preload with node -r to save the CLI's installation QR as an image.
const terminal = require('qrcode-terminal');
const original = terminal.generate;
terminal.generate = function(input, opts, callback) {
  require('fs').writeFileSync(require('path').resolve('preview-url.txt'),input);
  const QRCode = require('qrcode-terminal/vendor/QRCode');
  const code = new QRCode(-1, require('qrcode-terminal/vendor/QRCode/QRErrorCorrectLevel').L);
  code.addData(input); code.make();
  const n = code.getModuleCount(), scale = 10;
  let rects = '';
  for (let y=0;y<n;y++) for(let x=0;x<n;x++) if(code.isDark(y,x)) rects += `<rect x="${x+4}" y="${y+4}" width="1" height="1"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${(n+8)*scale}" height="${(n+8)*scale}" viewBox="0 0 ${n+8} ${n+8}"><rect width="100%" height="100%" fill="white"/><g fill="black">${rects}</g></svg>`;
  require('sharp')(Buffer.from(svg)).png().toFile(require('path').resolve('install-qr.png')).catch(console.error);
  return original.call(this,input,opts,callback);
};
