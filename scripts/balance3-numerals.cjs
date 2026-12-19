const fs = require('node:fs/promises');
const path = require('node:path');
const sharp = require('sharp');

const assets = path.resolve(__dirname, '../assets/active-max');
const sheet = path.resolve(__dirname, '../source/balance3-numeral-sheet.png');
const columns = [60,390,735,1080,1410];
const rows = [50,385,730,1065];

function extractGlyph(data, stride, index) {
  const column = index % 4;
  const row = Math.floor(index / 4);
  let left = columns[column+1], right = -1, top = rows[row+1], bottom = -1;
  for (let y=rows[row]; y<rows[row+1]; y++) {
    for (let x=columns[column]; x<columns[column+1]; x++) {
      if (data[y*stride+x] >= 128) continue;
      left=Math.min(left,x); right=Math.max(right,x);
      top=Math.min(top,y); bottom=Math.max(bottom,y);
    }
  }
  if (right < left) throw new Error('Empty glyph '+index);
  const width=right-left+1, height=bottom-top+1, alpha=Buffer.alloc(width*height);
  for (let y=0;y<height;y++) {
    for (let x=0;x<width;x++) {
      const gray=data[(top+y)*stride+left+x];
      alpha[y*width+x]=Math.round(255*Math.max(0,Math.min(1,(245-gray)/230)));
    }
  }
  return {alpha,width,height};
}

// Two 8 x 16 strokes centered on the 80 px numeral height.
async function colonSprite(layer) {
  const fill = layer === 'aod' ? '#858b8c' : '#cccccc';
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="84">' +
    '<path fill="' + fill + '" d="M4 17h8v16H4z M4 51h8v16H4z"/></svg>';
  return sharp(Buffer.from(svg)).png().toBuffer();
}

async function sprite(glyph, scale, color, canvasWidth) {
  const {alpha,width,height}=glyph;
  const pixels=Buffer.alloc(alpha.length*4);
  for(let i=0;i<alpha.length;i++) pixels.set([...color,alpha[i]],i*4);
  const w=Math.round(width*scale), h=Math.round(height*scale);
  const ink=await sharp(pixels,{raw:{width,height,channels:4}}).resize(w,h).png().toBuffer();
  return sharp({create:{width:canvasWidth,height:84,channels:4,background:'#00000000'}})
    .composite([{input:ink,left:Math.floor((canvasWidth-w)/2),top:Math.floor((84-h)/2)}]).png().toBuffer();
}

async function main() {
  const {data,info}=await sharp(sheet).flatten({background:'white'}).toColourspace('b-w').raw().toBuffer({resolveWithObject:true});
  if(info.width!==1447||info.height!==1087||info.channels!==1)throw new Error('Unexpected numeral sheet size or channels');
  const glyphs=Array.from({length:11},(_,n)=>extractGlyph(data,info.width,n));
  const scale=80/Math.max(...glyphs.slice(0,10).map(g=>g.height));
  for (const [layer,color] of Object.entries({hour:[255,255,255],minute:[212,212,212],aod:[133,139,140]})) {
    const dir=path.join(assets,'time/balance3',layer);
    await fs.mkdir(dir,{recursive:true});
    await Promise.all(glyphs.map(async(g,n)=>fs.writeFile(path.join(dir,n===10?'colon.png':n+'.png'),n===10 ? await colonSprite(layer) : await sprite(g,scale,color,84))));
  }
  for (const [index,folder] of ['time','time/balance3'].entries()) {
    const samples=await Promise.all([1,0,0,9].map((digit,i)=>sharp(path.join(assets,folder,i<2?'hour':'minute',digit+'.png')).resize(34,34,{fit:'contain',background:'#00000000'}).png().toBuffer()));
    const layers=samples.map((input,i)=>({input,left:104+i*38+(index&&i>=2?10:0),top:18}));
    if(index)layers.push({input:await sharp(path.join(assets,'time/balance3/minute/colon.png')).resize(6,34,{fit:'contain',background:'#00000000'}).png().toBuffer(),left:180,top:18});
    await sharp({create:{width:360,height:70,channels:4,background:'#16282e'}})
      .composite(layers).png().toFile(path.join(assets,'edit','font-'+index+'.png'));
  }
}
if (require.main === module) main().catch(error=>{console.error(error);process.exitCode=1});
module.exports = {colonSprite};
