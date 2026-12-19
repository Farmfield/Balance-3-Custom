// Balance 3 Custom artwork generator (480 reference resolution).
// Splits the original background into fixed neutral layers/base.png (X arms, ticks, lens arcs,
// heart) and recolourable layers/main-<main>.png (glow, field arcs, dividers, battery track),
// builds transparent weather frames and battery overlays, and recolours rim glyphs and icons.
// Requires: @resvg/resvg-js and sharp. Committed outputs live in assets/r480;
// run scripts/build-resolution-assets.cjs afterwards for r466/r454.
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const { Resvg } = require('@resvg/resvg-js');

const project = path.resolve(__dirname, '..');
const out = path.join(project, 'assets/r480');
const options = require('../source/artwork-options.json');
const MAIN_COLOURS = options.main;
const ACCENT_COLOURS = options.accent;
const chars = options.chars;

const hexRgb = hex => hex.replace('#', '').match(/../g).map(v => parseInt(v, 16));
const rgbHex = rgb => rgb.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
function shadeColours(mainHex, index) {
  if (index === 0) return { mid: '09100b', outer: '26402c', track: '233b2a' };
  const base = hexRgb(mainHex);
  const scale = k => rgbHex(base.map(v => v * k));
  return { mid: scale(0.115), outer: scale(0.47), track: scale(0.435) };
}
const polar = (r, a) => [240 + r * Math.sin(a * Math.PI / 180), 240 - r * Math.cos(a * Math.PI / 180)];
function arc(r, a, b, w, c) {
  return `<path fill="none" stroke="${c}" stroke-width="${w}" d="M${polar(r,a)} A${r} ${r} 0 0 1 ${polar(r,b)}"/>`;
}
const SVG_OPEN = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="480" height="480" viewBox="0 0 480 480">';
function render(svg) {
  return new Resvg(svg, { font: { loadSystemFonts: false }, fitTo: { mode: 'width', value: 480 } }).render().asPng();
}
const ticksB64 = () => fs.readFileSync(path.join(out, 'aod-ticks.png')).toString('base64');

function glowSvg(mainHex, index) {
  const { mid, outer } = shadeColours(mainHex, index);
  return `${SVG_OPEN}<defs><radialGradient id="shade"><stop offset="0.22" stop-color="#000000"/><stop offset="0.65" stop-color="#${mid}"/><stop offset="1" stop-color="#${outer}"/></radialGradient></defs><circle cx="240" cy="240" r="158" fill="url(#shade)"/></svg>`;
}
function backSvg() {
  let art = '';
  art += `<defs><g id="arm"><path fill="black" d="M136 306 V273 L230 179 H262 V212 L168 306 Z"/><path fill="#4c4c4c" fill-rule="evenodd" d="M71 371 V315 L252 134 H286 L458 -38 H502 L309 155 V189 L127 371 Z M138 304 V275 L232 181 H260 V210 L166 304 Z"/></g>`;
  art += `<radialGradient id="centerFade"><stop offset="0.28" stop-color="black"/><stop offset="0.52" stop-color="black" stop-opacity=".87"/><stop offset=".8" stop-color="black" stop-opacity=".28"/><stop offset="1" stop-color="black" stop-opacity="0"/></radialGradient>`;
  art += `<mask id="onlyX" maskUnits="userSpaceOnUse" x="0" y="0" width="480" height="480"><circle cx="240" cy="240" r="340" fill="white"/><circle cx="240" cy="240" r="78" fill="url(#centerFade)"/></mask></defs>`;
  for (const flip of [0, 180]) art += `<g transform="rotate(${flip} 240 240)"><path fill="black" d="M240 240 L99 87 H50 V393 H99 Z"/></g>`;
  art += '<g mask="url(#onlyX)">';
  for (const x of [-1, 1]) for (const y of [-1, 1]) art += `<use xlink:href="#arm" transform="translate(240 240) scale(${x * .308} ${y * .308}) translate(-480 38)"/>`;
  art += '</g>';
  art += `<defs><mask id="tickShape" mask-type="alpha" maskUnits="userSpaceOnUse" x="0" y="0" width="480" height="480"><image x="-13" y="-13" width="506" height="506" xlink:href="data:image/png;base64,${ticksB64()}"/></mask></defs><circle cx="240" cy="240" r="198" fill="#989898" mask="url(#tickShape)"/>`;
  for (const y of [56.575, 423.425]) {
    art += `<circle cx="240" cy="${y}" r="8.35" fill="black"/><circle cx="240" cy="${y}" r="6.25" fill="none" stroke="#989898" stroke-width="2.6"/>`;
  }
  return `${SVG_OPEN}${art}</svg>`;
}
function frontSvg(mainHex, index) {
  const track = '#' + shadeColours(mainHex, index).track;
  const main = '#' + mainHex;
  let art = '';
  for (let i = 0; i < 6; i++) {
    const a = i * 60;
    if (i === 3) {
      const segments = 5, gap = 1.15, span = (52 - gap * (segments - 1)) / segments;
      for (let segment = 0; segment < segments; segment++) {
        const end = a + 26 - segment * (span + gap);
        art += arc(198, end - span, end, 6.5, track);
      }
    } else art += arc(199, a - 26, a + 26, 4, main);
    art += `<path transform="rotate(${a + 30} 240 240)" d="M240 15 V33" stroke="${main}" stroke-width="7.5"/>`;
  }
  art += arc(158, -30, 30, 2, 'white') + arc(158, 150, 210, 2, 'white');
  art += `<path fill="white" transform="translate(3 8)" d="M216 346 L204 334 C196 325 208 315 216 324 C224 315 236 325 228 334 Z"/>`;
  return `${SVG_OPEN}${art}</svg>`;
}

async function writeLayers() {
  fs.mkdirSync(path.join(out, 'layers'), { recursive: true });
  fs.writeFileSync(path.join(out, 'layers/back.png'), render(backSvg()));
  for (let m = 0; m < MAIN_COLOURS.length; m++) {
    fs.writeFileSync(path.join(out, `layers/glow-${m}.png`), render(glowSvg(MAIN_COLOURS[m][1], m)));
    fs.writeFileSync(path.join(out, `layers/front-${m}.png`), render(frontSvg(MAIN_COLOURS[m][1], m)));
  }
}

async function recolourPng(srcFile, hex, destFile) {
  const { data, info } = await sharp(srcFile).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const rgb = hexRgb(hex);
  for (let i = 0; i < data.length; i += 4) { data[i] = rgb[0]; data[i + 1] = rgb[1]; data[i + 2] = rgb[2]; }
  fs.mkdirSync(path.dirname(destFile), { recursive: true });
  await sharp(data, { raw: info }).png().toFile(destFile);
}
async function writeRim() {
  // rim/text/0 holds the original white glyph masks; every accent colour is recoloured from it.
  const white = path.join(out, 'rim/base');
  fs.mkdirSync(white, { recursive: true });
  for (let i = 0; i < chars.length; i++) {
    fs.copyFileSync(path.join(out, 'rim/text/0', i + '.png'), path.join(white, i + '.png'));
    for (let c = 0; c < ACCENT_COLOURS.length; c++) {
      await recolourPng(path.join(white, i + '.png'), ACCENT_COLOURS[c][1], path.join(out, 'rim/text', String(c), i + '.png'));
    }
  }
  fs.rmSync(white, { recursive: true, force: true });
}

async function writeWeatherIcons() {
  for (let n = 0; n < 29; n++) {
    // weather/icons/0 holds the original weather icon set; other main colours recolour its accent ink.
    const src = path.join(out, 'weather/icons/0', n + '.png');
    const { data, info } = await sharp(src).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    for (let m = 1; m < MAIN_COLOURS.length; m++) {
      const rgb = hexRgb(MAIN_COLOURS[m][1]), copy = Buffer.from(data);
      for (let i = 0; i < copy.length; i += 4) {
        if (!copy[i + 3]) continue;
        const r = data[i], g = data[i + 1], b = data[i + 2];
        if (Math.abs(r - g) <= 3 && Math.abs(g - b) <= 3) continue; // neutral white stays
        const k = Math.max(r / 82, g / 135, b / 94);
        if (k > 1.15) continue; // near-white anti-alias highlight
        copy[i] = Math.min(255, Math.round(rgb[0] * k)); copy[i + 1] = Math.min(255, Math.round(rgb[1] * k)); copy[i + 2] = Math.min(255, Math.round(rgb[2] * k));
      }
      fs.mkdirSync(path.join(out, 'weather/icons', String(m)), { recursive: true });
      await sharp(copy, { raw: info }).png().toFile(path.join(out, 'weather/icons', String(m), n + '.png'));
    }
  }
}

async function writeFrames() {
  const crop = options.weatherCrop; // {x:154,y:74,w:172,h:37}
  fs.mkdirSync(path.join(out, 'weather-frames'), { recursive: true });
  for (let i = 0; i <= 100; i++) {
    const [x, y] = polar(158, -30 + i * 0.6);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${crop.w}" height="${crop.h}" viewBox="0 0 ${crop.w} ${crop.h}"><circle cx="${(x - crop.x).toFixed(2)}" cy="${(y - crop.y).toFixed(2)}" r="6.2" fill="#ffffff"/></svg>`;
    const png = new Resvg(svg, { fitTo: { mode: 'width', value: crop.w } }).render().asPng();
    fs.writeFileSync(path.join(out, 'weather-frames', String(i).padStart(3, '0') + '.png'), png);
  }
}

async function writeBattery() {
  // Active battery segments as transparent 180x30 overlays; the dark track lives in the main layer.
  for (let m = 0; m < MAIN_COLOURS.length; m++) {
    const hex = '#' + MAIN_COLOURS[m][1];
    fs.mkdirSync(path.join(out, 'battery', String(m)), { recursive: true });
    const a = 180, segments = 5, gap = 1.15, span = (52 - gap * (segments - 1)) / segments;
    const blank = await sharp({ create: { width: 180, height: 30, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer();
    fs.writeFileSync(path.join(out, 'battery', String(m), '0.png'), blank);
    for (let active = 1; active <= segments; active++) {
      let art = '';
      for (let segment = 0; segment < active; segment++) {
        const end = a + 26 - segment * (span + gap);
        art += arc(198, end - span, end, 6.5, hex);
      }
      const full = render(`${SVG_OPEN}${art}</svg>`);
      await sharp(full).extract({ left: 150, top: 414, width: 180, height: 30 }).png().toFile(path.join(out, 'battery', String(m), active + '.png'));
    }
  }
}

// Infocal Z style editor: compact 24 px rows. The six edge slots open full-screen
// complication lists; colours and AOD cycle in place (9 rows).
const FIELDS = ['Date', 'World time', 'Distance', 'Battery', 'Steps', 'Next sun event', 'Calories', 'Heart rate', 'Temperature', 'Sunrise', 'Sunset', 'Empty'];
const PREFIX = ['Top', 'Top right', 'Bottom right', 'Bottom', 'Bottom left', 'Top left'];
const EDIT = { height: 24, startY: 118, step: 24 };
const EDIT_ROWS = [
  ...PREFIX.map(p => ({ label: p, options: FIELDS.map(name => ({ name })), kind: 'field' })),
  { label: 'Main', options: MAIN_COLOURS.map(([name, hex]) => ({ name, hex })), kind: 'colour' },
  { label: 'Accent', options: ACCENT_COLOURS.map(([name, hex]) => ({ name, hex })), kind: 'colour' },
  { label: 'AOD', options: [{ name: 'Time' }, { name: 'Full' }], kind: 'text' }
];
function editRowSvg(w, option) {
  const W = w, H = EDIT.height;
  const label = `${option.label || ''}`;
  let art = `<rect width="${W}" height="${H}" rx="6" fill="#10191b"/><text x="10" y="${H - 5}" font-family="Arial" font-size="21" fill="#f4f6f5">${label}</text>`;
  if (option.hex) art += `<circle cx="${W - 19}" cy="14" r="8" fill="#${option.hex}"/>`;
  return art;
}
async function png(name, w, h, body) {
  const dest = path.join(out, name);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${body}</svg>`), { density: 288 }).resize(w, h).png().toFile(dest);
}
async function writeEditor() {
  fs.rmSync(path.join(out, 'edit'), { recursive: true, force: true });
  await png('edit/background.png', 480, 480, '<rect width="480" height="480" fill="black"/><text x="240" y="62" text-anchor="middle" font-family="Arial" font-size="26" fill="#f4f6f5">Balance 3 Custom</text><text x="240" y="424" text-anchor="middle" font-family="Arial" font-size="17" fill="#93a6aa">Tap a row to change</text>');
  await png('edit/tip.png', 360, 32, '<rect width="360" height="32" fill="#000000"/>');
  const widths = [];
  for (let r = 0; r < EDIT_ROWS.length; r++) {
    const row = EDIT_ROWS[r], y = EDIT.startY + r * EDIT.step;
    const dy = Math.max(Math.abs(y - 240), Math.abs(y + EDIT.height - 240));
    const w = Math.min(360, Math.floor(2 * Math.sqrt(240 * 240 - dy * dy)) - 12);
    widths.push(w);
    for (let n = 0; n < row.options.length; n++) await png(`edit/row-${r}-${n}.png`, w, EDIT.height, editRowSvg(w, { label: `${row.label}: ${row.options[n].name}`, hex: row.options[n].hex }));
    await png(`edit/select-${r}.png`, w, EDIT.height, `<rect x="1.5" y="1.5" width="${w - 3}" height="${EDIT.height - 3}" rx="6" fill="none" stroke="#71bfca" stroke-width="2"/>`);
    await png(`edit/unselect-${r}.png`, w, EDIT.height, `<rect x="1" y="1" width="${w - 2}" height="${EDIT.height - 2}" rx="6" fill="none" stroke="#29464b" stroke-width="1"/>`);
  }
  EDIT.widths = widths;
}

async function main() {
  fs.mkdirSync(out, { recursive: true });
  // Static reference artwork stays in assets/r480: time/balance3, number, aod-ticks.png,
  // heart-dot.png, tap targets, preview.png/icon.png, rim/text/0 (white glyphs) and weather/icons/0.
  for (const f of ['time/balance3/hour/0.png', 'time/balance3/aod/0.png', 'number/0.png', 'aod-ticks.png', 'heart-dot.png', 'preview.png', 'icon.png', 'rim/text/0/1.png', 'weather/icons/0/0.png']) {
    if (!fs.existsSync(path.join(out, f))) throw new Error('Missing reference asset ' + f);
  }
  await writeLayers();
  await writeRim();
  await writeWeatherIcons();
  await writeFrames();
  await writeBattery();
  await writeEditor();
  Object.assign(options, { fields: FIELDS, edit: { height: EDIT.height, startY: EDIT.startY, step: EDIT.step, widths: EDIT.widths } });
  fs.writeFileSync(path.join(project, 'source/artwork-options.json'), JSON.stringify(options, null, 2) + '\n');
  console.log(`Balance 3 Custom artwork generated in assets/r480 (${MAIN_COLOURS.length} main, ${ACCENT_COLOURS.length} accent).`);
}
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = { glowSvg, backSvg, frontSvg, shadeColours };
