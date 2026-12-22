'use strict';
// Shared bounded local folder enumeration. The caller owns consent and watch
// lifetime; this scanner never writes or follows symbolic links.
const fs=require('node:fs/promises'),path=require('node:path');
const {localDirectory,localPath}=require('./local-media-policy');
const MUSIC_EXTENSIONS=Object.freeze(['.mp3','.wav','.flac','.ogg','.m4a','.opus','.wma']);
const EXTS=new Set(MUSIC_EXTENSIONS);
async function scanFolder(root,{maxFiles=2000,maxEntries=20000,maxDepth=8,cancelled=()=>false,classify=null}={}){
 const safe=localDirectory(root);if(!safe)throw Error('unsafe music folder');
 const files=[],rows=[],queue=[{dir:safe,depth:0}];let examined=0,truncated=false,skipped=0,failures=0,cursor=0,limitReached=false;
 while(cursor<queue.length&&!cancelled()&&!limitReached){
  const {dir,depth}=queue[cursor++];
  if(!localDirectory(dir)){skipped++;failures++;continue;}
  let handle;
  try{
   handle=await fs.opendir(dir);
   for await(const entry of handle){
    if(cancelled())break;
    if(examined>=maxEntries){truncated=true;limitReached=true;break;}
    examined++;
    if(entry.isSymbolicLink()){skipped++;continue;}
    const p=path.join(dir,entry.name);
    if(entry.isDirectory()){if(depth<maxDepth)queue.push({dir:p,depth:depth+1});else truncated=true;}
    else if(entry.isFile()){
     const ext=path.extname(entry.name).toLowerCase(),kind=classify?classify(ext):EXTS.has(ext)?'audio':null;
     if(!kind)continue;
     const file=localPath(p);if(!file){skipped++;failures++;continue;}
     if(files.length>=maxFiles){truncated=true;limitReached=true;break;}
     if(classify){
      const relative=path.relative(safe,file).split(path.sep).join('/');
      if(!relative||relative.length>1024||relative.startsWith('../')||path.isAbsolute(relative)||/[\x00-\x1f\x7f\\]/.test(relative)){skipped++;failures++;continue;}
      try{const st=await fs.stat(file);if(!st.isFile()||!Number.isSafeInteger(st.size)||!Number.isFinite(st.mtimeMs)){skipped++;failures++;continue;}
       rows.push({path:file,relative,name:path.basename(file),kind,size:st.size,modified:st.mtimeMs});
      }catch{skipped++;failures++;continue;}
     }
     files.push(file);
    }
   }
  }catch{skipped++;failures++;}finally{if(handle)await handle.close().catch(()=>{});}
 }
 files.sort((a,b)=>a.localeCompare(b,undefined,{numeric:true,sensitivity:'base'}));
 if(classify)rows.sort((a,b)=>a.relative.localeCompare(b.relative,undefined,{numeric:true,sensitivity:'base'})||a.relative.localeCompare(b.relative));
 return {files,examined:Math.min(examined,maxEntries),truncated,skipped,cancelled:cancelled(),...(classify?{root:safe,rows,failures}: {})};
}
function classifyMedia(ext){
 const VP=require('./renderer/vplib'),P=require('./renderer/photolib'),value=ext.slice(1);
 if(VP.VIDEO.includes(value))return 'video';
 if(VP.AUDIO.includes(value))return 'audio';
 if(P.EXTS.includes(value)||['tif','tiff'].includes(value))return 'photo';
 return null;
}
async function scanMediaFolder(root,options={}){return scanFolder(root,{...options,classify:classifyMedia});}
function catalogDelta(previous,next,complete){
 const before=new Map(previous.map(r=>[r.relative,r])),after=new Map(next.map(r=>[r.relative,r]));
 let added=0,changed=0,removed=0;
 for(const [key,row] of after){const old=before.get(key);if(!old)added++;else if(old.size!==row.size||old.modified!==row.modified||old.kind!==row.kind)changed++;}
 if(complete)for(const key of before.keys())if(!after.has(key))removed++;
 return {added,changed,removed:complete?removed:null};
}
module.exports={scanFolder,MUSIC_EXTENSIONS,scanMediaFolder,classifyMedia,catalogDelta};
