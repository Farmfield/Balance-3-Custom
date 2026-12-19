const fs=require('node:fs'),compact=require('./tga-palette.cjs');
let count=0;
const convert=data=>{const output=compact(data);if(output!==data)count++;return output;};
const sync=fs.writeFileSync,async=fs.writeFile,promise=fs.promises.writeFile;
fs.writeFileSync=function(file,data,...rest){return sync.call(this,file,convert(data),...rest)};
fs.writeFile=function(file,data,...rest){return async.call(this,file,convert(data),...rest)};
fs.promises.writeFile=function(file,data,...rest){return promise.call(this,file,convert(data),...rest)};
// Some converter paths write through their embedded filesystem. Compact at the
// packaging read boundary as well, before archive CRCs and manifests are made.
const readSync=fs.readFileSync,readAsync=fs.readFile,readPromise=fs.promises.readFile,stream=fs.createReadStream;
fs.readFileSync=function(...args){return convert(readSync.apply(this,args))};
fs.readFile=function(...args){const cb=args[args.length-1];if(typeof cb==='function')args[args.length-1]=(err,data)=>cb(err,err?data:convert(data));return readAsync.apply(this,args)};
fs.promises.readFile=async function(...args){return convert(await readPromise.apply(this,args))};
fs.createReadStream=function(file,options){
 const input=stream.call(this,file,options);
 if(!String(file).endsWith('.png')||(options&&(options.start!==undefined||options.end!==undefined||options.encoding)))return input;
 const {Transform}=require('node:stream'),chunks=[];
 const output=new Transform({transform(chunk,encoding,done){chunks.push(chunk);done()},flush(done){try{this.push(convert(Buffer.concat(chunks)));done()}catch(e){done(e)}}});
 output.path=file;input.on('error',e=>output.destroy(e));output.on('close',()=>input.destroy());return input.pipe(output);
};
process.on('exit',()=>process.stdout.write(`[COMPACT] Cleared unreferenced palette slots in ${count} image buffers.\n`));
