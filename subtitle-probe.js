'use strict';
const path=require('node:path');
const {execFile}=require('node:child_process');
const {localPath}=require('./local-media-policy');
const GREEK=new Set(['el','ell','gre','gr','greek']);
const SUBTITLE_CONTAINERS=Object.freeze(['mkv','webm','mp4','m4v','mov']);
function subtitleInput(file){
 const ext=path.extname(file).toLowerCase().slice(1);
 if(!SUBTITLE_CONTAINERS.includes(ext))return null;
 return ['-protocol_whitelist','file,pipe','-f',['mkv','webm'].includes(ext)?'matroska':'mov',...(['mp4','m4v','mov'].includes(ext)?['-enable_drefs','0','-use_absolute_path','0']:[])];
}
function run(exe,args,timeout=3000){
 return new Promise(resolve=>execFile(exe,args,{cwd:path.dirname(exe),windowsHide:true,timeout,maxBuffer:256*1024},(err,stdout)=>resolve(err?null:stdout)));
}
async function resolveProbe(ffmpeg){
 if(!ffmpeg||!path.isAbsolute(ffmpeg))return null;
 const exe=localPath(path.join(path.dirname(ffmpeg),process.platform==='win32'?'ffprobe.exe':'ffprobe'));
 if(!exe)return null;
 const version=await run(exe,['-version']);
 return version&&/^ffprobe version /i.test(version)?exe:null;
}
function parseTracks(text){
 try{
  const data=JSON.parse(text);
  if(!Array.isArray(data.streams)||data.streams.length>128)return null;
  const tracks=[];
  for(const row of data.streams){
   if(!Number.isSafeInteger(row?.index)||row.index<0||row.index>65535)return null;
   const language=typeof row.tags?.language==='string'?row.tags.language.toLowerCase().split(/[-_]/)[0].slice(0,20):'';
   if(tracks.some(t=>t.index===row.index))return null;
   const title=typeof row.tags?.title==='string'?row.tags.title.replace(/[\x00-\x1f\x7f]/g,' ').slice(0,120):'';
   const flags={default:row.disposition?.default===1,forced:row.disposition?.forced===1,hearingImpaired:row.disposition?.hearing_impaired===1};
   tracks.push({index:row.index,codec:typeof row.codec_name==='string'?row.codec_name.slice(0,50):'',language:GREEK.has(language)?'el':language,title,...flags});
  }
  return tracks;
 }catch{return null;}
}
async function probeEmbedded(exe,file){
 if(!exe||typeof file!=='string'||localPath(file)!==file)return null;
 const input=subtitleInput(file);if(!input)return null;
 // Fixed allowlisted demuxers, no arbitrary protocol/format or external URL.
 // MOV external data references explicitly disabled. Not a native sandbox.
 const output=await run(exe,['-v','error',...input,'-probesize','1048576','-analyzeduration','1000000','-select_streams','s','-show_entries','stream=index,codec_name:stream_tags=language,title:stream_disposition=default,forced,hearing_impaired','-of','json','-i',file]);
 return output===null?null:parseTracks(output);
}
const TEXT_CODECS=new Set(['subrip','ass','ssa','webvtt','text','mov_text']);
function canExtract(track){return !!track&&TEXT_CODECS.has(track.codec)&&Number.isSafeInteger(track.index)&&track.index>=0&&track.index<=65535;}
async function extractEmbedded(ffmpeg,file,track){
 if(!ffmpeg||!canExtract(track)||typeof file!=='string'||localPath(file)!==file)return null;
 const input=subtitleInput(file);if(!input)return null;
 // One explicitly chosen text stream, output only to stdout, bounded by size/time.
 const text=await new Promise(resolve=>execFile(ffmpeg,['-hide_banner','-nostdin','-v','error',...input,'-i',file,'-map','0:'+track.index,'-vn','-an','-dn','-c:s','srt','-f','srt','pipe:1'],{cwd:path.dirname(ffmpeg),windowsHide:true,timeout:30000,maxBuffer:5*1024*1024},(err,stdout)=>resolve(err?null:stdout)));
 if(!text)return null;
 const body=require('./subtitle-sidecar').canonicalSrt({ext:'srt',text});
 return body?{name:path.basename(file,path.extname(file))+'.embedded-'+track.index+'.srt',ext:'srt',text:body}:null;
}
function parseChapters(text){
 try{
   const data=JSON.parse(text);if(!Array.isArray(data.chapters)||data.chapters.length>500)return null;
   const chapters=[];
   for(const c of data.chapters){
     const start=Number(c.start_time),end=Number(c.end_time);
     if(c.start_time==null||c.end_time==null||!Number.isFinite(start)||!Number.isFinite(end)||start<0||end<=start||end>360000)return null;
     chapters.push({start,end,title:typeof c.tags?.title==='string'?c.tags.title.replace(/[\x00-\x1f\x7f]/g,' ').slice(0,160):''});
   }
   return chapters.sort((a,b)=>a.start-b.start);
 }catch{return null;}
}
async function probeChapters(exe,file){
 if(!exe||!file||path.extname(file).toLowerCase()!=='.mkv'||localPath(file)!==file)return null;
 const output=await run(exe,['-v','error','-protocol_whitelist','file,pipe','-f','matroska','-probesize','1048576','-analyzeduration','1000000','-show_entries','chapter=start_time,end_time:chapter_tags=title','-of','json','-i',file]);
 return output===null?null:parseChapters(output);
}
module.exports={SUBTITLE_CONTAINERS,subtitleInput,resolveProbe,parseTracks,probeEmbedded,canExtract,extractEmbedded,parseChapters,probeChapters};
