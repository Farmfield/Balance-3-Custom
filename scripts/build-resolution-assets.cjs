// Generates native-resolution asset folders for the 466x466 and 454x454 round targets
// from the 480x480 reference artwork in assets/r480. Image dimensions use the same
// Math.round(value * target / 480) rule as the runtime coordinate scaling.
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const project = path.resolve(__dirname, '..');
const SRC = 'r480';
const TARGETS = [['r466', 466], ['r454', 454]];

async function walk(srcDir, destDir, width) {
  fs.mkdirSync(destDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const src = path.join(srcDir, entry.name), dest = path.join(destDir, entry.name);
    if (entry.isDirectory()) { await walk(src, dest, width); continue; }
    if (!entry.name.toLowerCase().endsWith('.png')) { fs.copyFileSync(src, dest); continue; }
    const meta = await sharp(src).metadata();
    const w = Math.max(1, Math.round(meta.width * width / 480));
    const h = Math.max(1, Math.round(meta.height * width / 480));
    if (w === meta.width && h === meta.height) { fs.copyFileSync(src, dest); continue; }
    // 256-colour palette output mirrors the watch's TGA resource format and keeps the
    // repository and package small for the 466/454 copies.
    await sharp(src).resize(w, h, { fit: 'fill', kernel: 'lanczos3' })
      .png({ palette: true, colours: 256, quality: 95, dither: 0.6, compressionLevel: 9, effort: 10 }).toFile(dest);
  }
}

async function main() {
  const source = path.join(project, 'assets', SRC);
  if (!fs.existsSync(source)) throw new Error('Missing reference assets: ' + source);
  for (const [name, width] of TARGETS) {
    const dest = path.join(project, 'assets', name);
    fs.rmSync(dest, { recursive: true, force: true });
    await walk(source, dest, width);
    console.log(`${name}: ${width}x${width} assets generated`);
  }
}
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = { TARGETS };
