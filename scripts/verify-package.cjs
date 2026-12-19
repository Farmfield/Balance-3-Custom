const fs=require('node:fs')
const assert=require('node:assert/strict')
const zip=require('jszip')
const manifest=require('../app.json')
const sources=manifest.targets['active-max'].platforms.map(p=>p.deviceSource)
const expected=['background.png','timer-tap.png','heart-dot.png','preview.png']
for(const [folder,count] of [['battery',6],['weather',29],['weather-frames',101],['rim/white',41],['rim/aod',41],['time/balance3/hour',10],['time/balance3/aod',10]]){
 for(let i=0;i<count;i++)expected.push(folder+'/'+String(i).padStart(folder==='weather-frames'?3:1,'0')+'.png')
}
async function verify(bytes){
 const pkg=await zip.loadAsync(bytes,{checkCRC32:true})
 if(!pkg.file('device.zip')&&!pkg.file('app.json')){
   const entries=pkg.file(/\.zpk$/)
   assert.ok(entries.length,Object.keys(pkg.files).slice(0,8).join(','))
   for(const entry of entries)await verify(await entry.async('nodebuffer'))
   return
 }
 const device=pkg.file('app.json')?pkg:await zip.loadAsync(await pkg.file('device.zip').async('nodebuffer'),{checkCRC32:true})
 const config=JSON.parse(await device.file('app.json').async('string'))
 assert.equal(config.app.appId,1141726)
 assert.deepEqual(config.app.version,manifest.app.version)
 const files=Object.keys(device.files)
 assert.ok(files.some(n=>n.includes('watchface/index')))
 for(const asset of expected)assert.ok(files.some(f=>f.endsWith('/'+asset)||f===asset),asset+' missing '+files.slice(0,4))
 console.log(config.app.appName,config.app.version.name,bytes.length,'bytes',files.length,'files')
}
if(require.main===module){
 assert.deepEqual(sources,[9568512,9568513,9568515,9572608,9572609,9572611])
 for(const f of expected)assert.ok(fs.statSync('assets/active-max/'+f).size>0)
 if(process.argv[2])verify(fs.readFileSync(process.argv[2]))
 else console.log('Verified source assets and device list')
}
module.exports=verify

