'use strict';
// Private, derived cache. Neither stored records nor hits grant media access.
// Use the existing stable source policy on every lookup, including disk hits.
const fs=require('node:fs'),crypto=require('node:crypto');
const {atomicWrite}=require('./atomic-write'),{headerSize}=require('./renderer/photolib');
const VERSION=1,MAX_BYTES=16*1024*1024,MAX_ENTRIES=2000,TTL=30*24*60*60*1000;
const fields=Object.freeze(['title','artist','album','genre','year','albumartist','composer','lyricist']);
const digest=value=>crypto.createHash('sha256').update(value).digest('hex');
const hash=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
function validPayload(value){
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==9||!Object.hasOwn(value,'picture'))return false;
 if(!fields.every((field,i)=>Object.hasOwn(value,field)&&(value[field]===null||typeof value[field]==='string'&&value[field].length<=(i<3?4096:512))))return false;
 const pic=value.picture;if(pic===null)return true;
 const prefix='data:image/jpeg;base64,';
 if(typeof pic!=='string'||!pic.startsWith(prefix)||pic.length>prefix.length+Math.ceil(256*1024/3)*4)return false;
 const b64=pic.slice(prefix.length),bytes=Buffer.from(b64,'base64');
 if(bytes.length<10||bytes.length>256*1024||bytes.toString('base64')!==b64||bytes[0]!==255||bytes[1]!==216||bytes.at(-2)!==255||bytes.at(-1)!==217)return false;
 const size=headerSize(bytes);
 return !!size&&Number.isInteger(size.width)&&Number.isInteger(size.height)&&size.width>0&&size.height>0&&size.width<=384&&size.height<=384;
}
// Bounded read of a regular single-link state file; no followed link or large read.
function loadState(file,maxBytes){
 let fd;
 try{
  const first=fs.lstatSync(file);
  if(!first.isFile()||first.isSymbolicLink()||first.nlink!==1||first.size<1||first.size>maxBytes)return null;
  fd=fs.openSync(file,'r');
  const st=fs.fstatSync(fd);
  if(!st.isFile()||st.nlink!==1||st.dev!==first.dev||st.ino!==first.ino||st.size!==first.size)return null;
  const bytes=Buffer.alloc(st.size);let pos=0;
  while(pos<bytes.length){const n=fs.readSync(fd,bytes,pos,bytes.length-pos,pos);if(!n)return null;pos+=n;}
  const end=fs.fstatSync(fd);
  if(end.size!==st.size||end.mtimeMs!==st.mtimeMs||end.ctimeMs!==st.ctimeMs)return null;
  return JSON.parse(bytes.toString('utf8'));
 }catch{return null;}finally{if(fd!==undefined)try{fs.closeSync(fd);}catch{}}
}
function createMusicMetadataCache({file,source,now=Date.now,maxBytes=MAX_BYTES,maxEntries=MAX_ENTRIES,flushMs=10000}){
 if(typeof file!=='string'||typeof source!=='function')throw Error('cache configuration');
 maxBytes=Number.isSafeInteger(maxBytes)?Math.max(1024,Math.min(MAX_BYTES,maxBytes)):MAX_BYTES;maxEntries=Number.isSafeInteger(maxEntries)?Math.max(1,Math.min(MAX_ENTRIES,maxEntries)):MAX_ENTRIES;
 const entries=new Map();let loaded=false,dirty=false,timer=null,bytes=0,hits=0,misses=0,evictions=0,generation=0;
 const envelope=()=>({version:VERSION,rows:[...entries.values()].map(v=>v.row)});
 const cost=row=>Buffer.byteLength(JSON.stringify(row),'utf8')+1;
 function drop(key){const old=entries.get(key);if(!old)return;bytes-=old.bytes;entries.delete(key);dirty=true;}
 function trim(){while(entries.size>maxEntries||bytes+64>maxBytes){drop(entries.keys().next().value);evictions++;}}
 function fresh(row){const t=now();return Number.isSafeInteger(row.checked)&&row.checked>=0&&row.checked<=t&&t-row.checked<=TTL;}
 function validRow(row){return !!row&&Object.keys(row).length===4&&hash(row.key)&&hash(row.stamp)&&fresh(row)&&validPayload(row.data);}
 function insert(row){drop(row.key);const size=cost(row);if(size+64>maxBytes)return;entries.set(row.key,{row,bytes:size});bytes+=size;dirty=true;trim();}
 function load(){
  if(loaded)return;loaded=true;
  const raw=loadState(file,maxBytes);
  if(raw?.version!==VERSION||!Array.isArray(raw.rows)||raw.rows.length>MAX_ENTRIES)return;
  for(const row of raw.rows)if(validRow(row))insert(row);
  dirty=entries.size!==raw.rows.length;
  schedule();
 }
 function flush(){
  if(timer!==null){clearTimeout(timer);timer=null;}
  if(!loaded||!dirty)return true;
  try{const raw=JSON.stringify(envelope());if(Buffer.byteLength(raw)>maxBytes)return false;atomicWrite(file,raw);dirty=false;return true;}catch{return false;}
 }
 function schedule(){if(dirty&&timer===null){timer=setTimeout(()=>{timer=null;flush();},flushMs);timer.unref?.();}}
 function current(filePath,allowed,prior){
  if(!allowed())return false;
  const next=source(filePath,{allowed});
  return next?.file===prior.file&&next.identity===prior.identity&&allowed();
 }
 async function read(filePath,{allowed=()=>true,readUncached}={}){
  if(typeof readUncached!=='function'||!allowed())return null;
  const prior=source(filePath,{allowed});if(!prior)return null;
  load();const g=generation,key=digest(prior.file),stamp=digest(prior.identity),old=entries.get(key);
  if(old&&old.row.stamp===stamp&&fresh(old.row)){
   if(!current(filePath,allowed,prior))return null;
   entries.delete(key);entries.set(key,old);hits++;return {...old.row.data};
  }
  if(old)drop(key);misses++;
  let value;
  try{value=await readUncached(prior.file);}catch{value=null;}
  if(!current(filePath,allowed,prior)){schedule();return null;}
  if(g===generation&&validPayload(value)){
   insert({key,stamp,checked:now(),data:{...value}});
  }
  schedule();return value;
 }
 function clear(){load();generation++;entries.clear();bytes=0;dirty=true;return flush();}
 return {read,flush,clear,diagnostics:()=>({entries:entries.size,bytes,hits,misses,evictions,dirty})};
}
module.exports={createMusicMetadataCache,validPayload};
