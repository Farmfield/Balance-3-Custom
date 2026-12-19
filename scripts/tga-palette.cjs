// The converter emits a 256-entry palette even for tiny images. Unreferenced
// slots may contain arbitrary bytes; zeroing them preserves every decoded pixel
// and makes the package much more compressible. Do not alter image headers,
// referenced colours, index bytes, or any unsupported image layout.
function compactPalette(input){
 if(!ArrayBuffer.isView(input))return input;
 const b=Buffer.from(input.buffer,input.byteOffset,input.byteLength);
 if(b.length<18||b[1]!==1||b[2]!==1||b[16]!==8||b[7]!==32)return input;
 if(!b.subarray(18,18+b[0]).includes(Buffer.from('SOMH')))return input;
 const first=b.readUInt16LE(3),count=b.readUInt16LE(5),start=18+b[0],pixels=start+count*4,n=b.readUInt16LE(12)*b.readUInt16LE(14);
 if(first+count>256||pixels+n!==b.length)return input;
 const used=new Uint8Array(256);for(let i=pixels;i<b.length;i++)used[b[i]]=1;
 const output=Buffer.from(b);let changed=false;
 for(let c=0;c<count;c++)if(!used[first+c]){for(let k=0;k<4;k++)if(output[start+c*4+k])changed=true;output.fill(0,start+c*4,start+(c+1)*4);}
 return changed?output:input;
}
module.exports=compactPalette;
