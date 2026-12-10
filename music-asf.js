'use strict';
// WMA (ASF) tag completion: adds only missing descriptors to the Header Object and keeps every other header object
// and all data bytes. Protected, signed, broadcast or ambiguous layouts are refused.
const guid=hex=>Buffer.from(hex,'hex');
const HEADER=guid('3026b2758e66cf11a6d900aa0062ce6c');
const FILE_PROPERTIES=guid('a1dcab8c47a9cf118ee400c00c205365');
const CONTENT=guid('3326b2758e66cf11a6d900aa0062ce6c');
const EXTENDED=guid('40a4d0d207e3d21197f000a0c95ea850');
// Content Encryption, Extended Content Encryption and Digital Signature objects (ASF specification).
const REFUSED=['fbb3112223bdd211b4b700a0c955fc6e','14e68a292226174cb935dae07ee9289c','fcb3112223bdd211b4b700a0c955fc6e'].map(guid);
const NAMES={album:'WM/AlbumTitle',genre:'WM/Genre',year:'WM/Year',composer:'WM/Composer',lyricist:'WM/Writer',albumartist:'WM/AlbumArtist'};
const MAX_OBJECTS=256;
const wide=s=>Buffer.from(s+'\0','utf16le');
const u16=n=>{if(n>0xffff)throw Error('ASF value too long');const b=Buffer.alloc(2);b.writeUInt16LE(n);return b;};
const object=(id,body)=>{const size=Buffer.alloc(8);size.writeBigUInt64LE(BigInt(24+body.length));return Buffer.concat([id,size,body]);};

function parseObjects(header){
 if(header.length<30||!header.subarray(0,16).equals(HEADER)||header.readBigUInt64LE(16)!==BigInt(header.length)||header[28]!==1||header[29]!==2)throw Error('unsupported ASF header');
 const count=header.readUInt32LE(24),objects=[];
 if(count>MAX_OBJECTS)throw Error('too many ASF objects');
 let at=30;
 for(let i=0;i<count;i++){
  if(at+24>header.length)throw Error('truncated ASF object');
  const size=header.readBigUInt64LE(at+16);
  if(size<24n||size>BigInt(header.length-at))throw Error('invalid ASF object size');
  const bytes=header.subarray(at,at+Number(size));
  const id=bytes.subarray(0,16);
  if(REFUSED.some(r=>r.equals(id)))throw Error('protected or signed WMA is not changed');
  objects.push(bytes);at+=Number(size);
 }
 if(at!==header.length)throw Error('unexpected ASF header suffix');
 return objects;
}
// Content Description: title, author, copyright, description, rating.
function readContent(bytes){
 const body=bytes.subarray(24);if(body.length<10)throw Error('invalid ASF content description');
 let at=10;const parts=[];
 for(let i=0;i<5;i++){const n=body.readUInt16LE(i*2);if(n>body.length-at)throw Error('invalid ASF content description');parts.push(body.subarray(at,at+n));at+=n;}
 if(at!==body.length)throw Error('invalid ASF content description');
 return parts;
}
function readExtended(bytes){
 const body=bytes.subarray(24);if(body.length<2)throw Error('invalid ASF extended description');
 const count=body.readUInt16LE(0),entries=[],names=new Set();let at=2;
 const take=n=>{if(n>body.length-at)throw Error('invalid ASF extended description');const x=body.subarray(at,at+n);at+=n;return x;};
 for(let i=0;i<count;i++){
  const start=at,name=take(take(2).readUInt16LE(0));take(2);take(take(2).readUInt16LE(0));
  names.add(name.toString('utf16le').replace(/\0+$/,'').toLowerCase());entries.push(body.subarray(start,at));
 }
 if(at!==body.length)throw Error('invalid ASF extended description');
 return {entries,names};
}
// values must already be cleaned by music-tags.clean.
function patchAsf(header,values,common={},fileSize){
 const objects=parseObjects(header);
 const find=id=>{const hits=objects.map((o,i)=>o.subarray(0,16).equals(id)?i:-1).filter(i=>i>=0);if(hits.length>1)throw Error('duplicate ASF object');return hits[0]??-1;};
 const props=find(FILE_PROPERTIES),content=find(CONTENT),extended=find(EXTENDED);
 if(props<0||objects[props].length<104||objects[props].readBigUInt64LE(40)!==BigInt(fileSize)||objects[props].readUInt32LE(88)&1)throw Error('unsupported ASF file properties');
 const applied={},next=objects.slice();
 const parts=content<0?Array.from({length:5},()=>Buffer.alloc(0)):readContent(objects[content]);
 let contentChanged=false;
 for(const [key,index] of [['title',0],['artist',1]]){
  const empty=!parts[index].toString('utf16le').replace(/\0+$/,'').length;
  if(values[key]&&!common[key]&&empty){parts[index]=wide(values[key]);applied[key]=values[key];contentChanged=true;}
 }
 if(contentChanged){
  const bytes=object(CONTENT,Buffer.concat([...parts.map(p=>u16(p.length)),...parts]));
  if(content<0)next.push(bytes);else next[content]=bytes;
 }
 const old=extended<0?{entries:[],names:new Set()}:readExtended(objects[extended]);
 const added=[];
 for(const [key,name] of Object.entries(NAMES)){
  const value=values[key];
  const present=Array.isArray(common[key])?common[key].length:common[key];
  if(!value||present||old.names.has(name.toLowerCase()))continue;
  const n=wide(name),v=wide(value);added.push(Buffer.concat([u16(n.length),n,u16(0),u16(v.length),v]));applied[key]=value;
 }
 if(added.length){
  const bytes=object(EXTENDED,Buffer.concat([u16(old.entries.length+added.length),...old.entries,...added]));
  if(extended<0)next.push(bytes);else next[extended]=bytes;
 }
 if(!Object.keys(applied).length)return null;
 const body=Buffer.concat(next),size=30+body.length;
 const fileProps=Buffer.from(next[props]);fileProps.writeBigUInt64LE(BigInt(fileSize-header.length+size),40);next[props]=fileProps;
 const head=Buffer.alloc(30);HEADER.copy(head);head.writeBigUInt64LE(BigInt(size),16);head.writeUInt32LE(next.length,24);head[28]=1;head[29]=2;
 return {bytes:Buffer.concat([head,...next]),applied,coverApplied:false};
}
async function readAsf(h,stat,values,common,maxHeader){
 const start=Buffer.alloc(30);
 if((await h.read(start,0,30,0)).bytesRead!==30||!start.subarray(0,16).equals(HEADER))throw Error('invalid ASF signature');
 const size=start.readBigUInt64LE(16);
 if(size<30n||size>BigInt(maxHeader)||size>=BigInt(stat.size))throw Error('unsupported ASF header size');
 const header=Buffer.alloc(Number(size));
 if((await h.read(header,0,header.length,0)).bytesRead!==header.length)throw Error('truncated ASF header');
 const patch=patchAsf(header,values,common,stat.size);
 if(patch)patch.expectedSize=stat.size-header.length+patch.bytes.length;
 return {skip:header.length,patch};
}
module.exports={patchAsf,readAsf};
