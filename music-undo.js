'use strict';
// Undo for tag writes of the current session. music-tags keeps a backup beside every file it changes; this restores
// that backup, and only while the file is still exactly what the app wrote and the backup exactly what was there.
// Backups are never deleted. The list lives in memory and ends with the app.
const fs=require('node:fs/promises'),F=require('node:fs'),path=require('node:path');
const {createHash,randomUUID}=require('node:crypto');
const {localPath}=require('./local-media-policy');
const MAX_BATCHES=20;

async function regular(file){
 if(localPath(file)!==file)throw Error('redirected path');
 const s=await fs.lstat(file);
 if(!s.isFile()||s.isSymbolicLink()||s.nlink!==1)throw Error('not a single regular file');
 return s;
}
async function digest(file){
 const hash=createHash('sha256');
 for await(const chunk of F.createReadStream(file))hash.update(chunk);
 return hash.digest('hex');
}
const same=(a,b)=>a.size===b.size&&a.mtimeMs===b.mtimeMs&&a.ino===b.ino&&a.dev===b.dev;

async function restore({file,backup,written,original}){
 let before;
 try{before=await regular(file);if(await digest(file)!==written)return {file,status:'changed'};}
 catch{return {file,status:'changed'};}
 try{await regular(backup);if(await digest(backup)!==original)return {file,status:'backup-changed'};}
 catch{return {file,status:'backup-missing'};}
 const tmp=path.join(path.dirname(file),'.opsis-undo-'+randomUUID()+'.tmp');
 try{
  await fs.copyFile(backup,tmp,F.constants.COPYFILE_EXCL);
  if(await digest(tmp)!==original)throw Error('copy verification failed');
  if(!same(before,await regular(file)))return {file,status:'changed'};
  await fs.rename(tmp,file);
  return {file,status:'restored',backup};
 }catch(err){return {file,status:'failed',error:String(err.message).slice(0,250)};}
 finally{await fs.unlink(tmp).catch(()=>{});}
}

function createTagUndo(){
 const batches=[];
 // rows: results of music-tags.complete, each with its file. Only real writes with a backup can be undone.
 async function record(rows){
  const entries=[];
  for(const row of rows){
   if(row?.status!=='updated'||typeof row.file!=='string'||typeof row.backup!=='string')continue;
   try{entries.push({file:row.file,backup:row.backup,written:await digest(row.file),original:await digest(row.backup)});}catch{}
  }
  if(entries.length){batches.push(entries);if(batches.length>MAX_BATCHES)batches.shift();}
  return entries.length;
 }
 const peek=()=>(batches.at(-1)||[]).map(e=>e.file);
 // Undoes the newest batch, last write first. The batch leaves the list whatever the outcome; backups stay.
 async function undo({cancelled=()=>false}={}){
  const entries=batches.pop()||[],rows=[];
  for(let i=entries.length-1;i>=0;i--){
   if(cancelled()){batches.push(entries.slice(0,i+1));break;}
   rows.push(await restore(entries[i]));
  }
  return rows;
 }
 return {record,peek,undo,size:()=>batches.length};
}
module.exports={createTagUndo,MAX_BATCHES};
