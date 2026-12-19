const fs=require('fs')
const {Resvg}=require('@resvg/resvg-js')
const font=require('opentype.js').loadSync('C:/Windows/Fonts/arialbd.ttf')
const sharp=require('sharp')
const root='assets/active-max/'
const rimSize=21.5*1.15
const rimFont=require('opentype.js').loadSync(process.env.RIM_FONT)
const green='#52875e'
let svg='<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="480" height="480" viewBox="0 0 480 480">'
const add=s=>svg+=s
const polar=(r,a)=>[240+r*Math.sin(a*Math.PI/180),240-r*Math.cos(a*Math.PI/180)]
function arc(r,a,b,w,c){
 add('<path fill="none" stroke="'+c+'" stroke-width="'+w+'" d="M'+polar(r,a)+' A'+r+' '+r+' 0 0 1 '+polar(r,b)+'"/>')
}
function dot(x,y,r,c='white'){add('<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>')}
function label(str,x,y,size){
 const path=font.getPath(str,0,0,size)
 const box=path.getBoundingBox()
 add('<path fill="white" transform="translate('+(x-(box.x1+box.x2)/2)+' '+(y-(box.y1+box.y2)/2)+')" d="'+path.toPathData(3)+'"/>')
}
function rim(str,angle,dir){
 const font=rimFont
 const size=rimSize, radius=217
 const chars=[...str].map(ch=>font.charToGlyph(ch))
 const step=chars.map(g=>g.advanceWidth*size/font.unitsPerEm+2.55)
 let offset=0
 const paths=chars.map((g,i)=>{
  const path=g.getPath(offset,8.763,size)
  offset+=step[i]
  return path
 })
 const mid=(paths[0].getBoundingBox().x1+paths.at(-1).getBoundingBox().x2)/2
 for(const path of paths){
  for(const cmd of path.commands){
   for(const suffix of ['','1','2']){
    if(cmd['x'+suffix]===undefined)continue
    const a=angle+dir*(cmd['x'+suffix]-mid)*1.09*180/Math.PI/radius
    const xy=polar(radius-dir*cmd['y'+suffix],a)
    cmd['x'+suffix]=xy[0]
    cmd['y'+suffix]=xy[1]
   }
  }
  add('<path fill="white" d="'+path.toPathData(3)+'"/>')
 }
}
add('<defs><radialGradient id="shade"><stop offset="0.22" stop-color="#000"/><stop offset="0.65" stop-color="#09100b"/><stop offset="1" stop-color="#26402c"/></radialGradient>')
add('<g id="arm"><path fill="black" d="M136 306 V273 L230 179 H262 V212 L168 306 Z"/><path fill="#4c4c4c" fill-rule="evenodd" d="M71 371 V315 L252 134 H286 L458 -38 H502 L309 155 V189 L127 371 Z M138 304 V275 L232 181 H260 V210 L166 304 Z"/></g></defs>')
add('<circle cx="240" cy="240" r="240" fill="black"/>')
add('<circle cx="240" cy="240" r="158" fill="url(#shade)"/>')
for(const flip of [0,180]){
 add('<g transform="rotate('+flip+' 240 240)"><path fill="black" d="M240 240 L99 87 H50 V393 H99 Z"/></g>')
}
add('<defs><radialGradient id="centerFade"><stop offset="0.28" stop-color="black"/><stop offset="0.52" stop-color="black" stop-opacity=".87"/><stop offset=".8" stop-color="black" stop-opacity=".28"/><stop offset="1" stop-color="black" stop-opacity="0"/></radialGradient><mask id="onlyX" maskUnits="userSpaceOnUse" x="0" y="0" width="480" height="480"><circle cx="240" cy="240" r="340" fill="white"/><circle cx="240" cy="240" r="78" fill="url(#centerFade)"/></mask></defs><g mask="url(#onlyX)">')
for(const x of [-1,1])for(const y of [-1,1]){
 add('<use xlink:href="#arm" transform="translate(240 240) scale('+x*.308+' '+y*.308+') translate(-480 38)"/>')
}
add('</g>'); const ticks = fs.readFileSync('assets/active-max/aod-ticks.png')
add('<defs><mask id="tickShape" mask-type="alpha" maskUnits="userSpaceOnUse" x="0" y="0" width="480" height="480"><image x="-13" y="-13" width="506" height="506"  xlink:href="data:image/png;base64,'+ticks.toString('base64')+'"/></mask></defs><circle cx="240" cy="240" r="198" fill="#989898" mask="url(#tickShape)"/>')
for (const y of [56.575,423.425]) {
  dot(240,y,8.35,'black')
  add('<circle cx="240" cy="'+y+'" r="6.25" fill="none" stroke="#989898" stroke-width="2.6"/>')
}
const base=svg
function render(source, width=480){
 return new Resvg(source+'</svg>',{font:{loadSystemFonts:false},fitTo:{mode:'width',value:width}}).render().asPng()
}
function dial(active,preview){
 svg=base
 const labels=['FRI 27 NOV','EST 04:09','DIST 6.4 KM','BATT 78%','STEPS 8496','SET 15:42']
labels.forEach((s,i)=>{
 const a=i*60
 if (s.startsWith('BATT')) {
   const segments = 5
   const gap = 1.15
   const span = (52 - gap * (segments - 1)) / segments

   for (let segment = 0; segment < segments; segment++) {
     const end = a + 26 - segment * (span + gap)
     arc(198,end-span,end,6.5,segment < active ? green : '#233b2a')
   }
 } else {
   arc(199,a-26,a+26,4,green)
 }
 add('<path transform="rotate('+(a+30)+' 240 240)" d="M240 15 V33" stroke="'+green+'" stroke-width="7.5"/>')
 if(preview)rim(s,a,i>=2&&i<=4?-1:1)
})
arc(158,-30,30,2,'white')
arc(158,150,210,2,'white')
add('<path fill="white" transform="translate(3 8)" d="M216 346 L204 334 C196 325 208 315 216 324 C224 315 236 325 228 334 Z"/>')
 if(!preview)return svg
 dot(...polar(158,-12.86),6.2)
dot(...polar(158,197.08),6.2)
label('19°',161,119,17)
label('26°',319,119,17)
label('50',161,361,17)
label('180',319,361,17)
add('<g transform="translate(8 2) translate(215 134) scale(1.15) translate(-217 -134)">')
dot(209,132,9,green)
for(let a=-90;a<=45;a+=45)add('<path transform="rotate('+a+' 209 132)" stroke="#fff" stroke-width="2" d="M209 119 V114"/>')
add('<path fill="white" d="M204 153 A8 8 0 0 1 205 137 A12 12 0 0 1 228 137 A8 8 0 0 1 229 153Z"/>')


add('</g>')
label('21°',273,142,35)
label('78',263,341,35)
for(const [x,name] of [[56,'1'],[144,'0'],[232,'colon'],[252,'0'],[340,'9']]){
 const data=fs.readFileSync('assets/active-max/time/balance3/hour/'+name+'.png')
 add('<image x="'+x+'" y="201" width="'+(name==='colon'?16:84)+'" height="84" xlink:href="data:image/png;base64,'+data.toString('base64')+'"/>')
}
 return svg
}
async function main(){
 const {colonSprite}=require('./balance3-numerals.cjs')
 for(const layer of ['hour','minute','aod']){
   fs.writeFileSync(root+'time/balance3/'+layer+'/colon.png',await colonSprite(layer))
 }
 const bg=dial(0,false)
 fs.writeFileSync(root+'background.png',render(bg))
 const cover=render(dial(4,true))
 fs.writeFileSync(root+'preview.png',cover)
 await sharp(cover).resize(96).png().toFile(root+'icon.png')
 fs.mkdirSync(root+'battery',{recursive:true})
 for(let n=0;n<=5;n++){
   await sharp(render(dial(n,false))).extract({left:150,top:414,width:180,height:30}).png().toFile(root+'battery/'+n+'.png')
 }
 const metrics=require('../metrics.json')
 metrics.weatherCrop={x:154,y:74,w:172,h:37}
 for(let i=0;i<=100;i++){
   svg=bg
   dot(...polar(158,-30+i*.6),6.2)
   await sharp(render(svg)).extract({left:154,top:74,width:172,height:37}).png().toFile(root+'weather-frames/'+String(i).padStart(3,'0')+'.png')
 }
 svg='<svg xmlns="http://www.w3.org/2000/svg" width="17" height="17">'
 dot(8.5,8.5,6.2)
 fs.writeFileSync(root+'heart-dot.png',render(svg,17))
 metrics.rimWidths=[...metrics.chars].map((c,i)=>{
   const glyph=rimFont.charToGlyph(c)
   const path=glyph.getPath(0,0,rimSize)
   const box=path.getBoundingBox()
   for(const [layer,color] of [['white','white'],['aod','#858b8c']]){
     const transform='translate(16 24.763) scale(1.09 1) translate('+(-(box.x1+box.x2)/2)+' 0)'
     const src='<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><path fill="'+color+'" transform="'+transform+'" d="'+path.toPathData(3)+'"/>'
     fs.writeFileSync(root+'rim/'+layer+'/'+i+'.png',render(src,32))
   }
   return +(glyph.advanceWidth*rimSize/rimFont.unitsPerEm*1.09).toFixed(3)
 })
 fs.writeFileSync('metrics.json',JSON.stringify(metrics,null,2))
}
main().catch(error=>{console.error(error);process.exitCode=1})
