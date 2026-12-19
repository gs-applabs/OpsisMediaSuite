'use strict';
const path=require('node:path');
const fs=require('node:fs'),os=require('node:os');
const VP=require('./renderer/vplib');
const {decoderMode}=require('./gpu-diagnostics');
function prepareSubtitle(text){
 if(typeof text!=='string'||Buffer.byteLength(text,'utf8')>5*1024*1024)return null;
 const parsed=VP.subtitleToVtt(text,'srt',0),body=VP.exportSubtitles(parsed.entries,'srt');
 if(!body||Buffer.byteLength(body,'utf8')>5*1024*1024)return null;
 return body;
}
function prepareNativeSubtitle(value){
 if(typeof value==='string'){const text=prepareSubtitle(value);return text?{format:'srt',text}:null;}
 if(!value||typeof value!=='object'||Array.isArray(value)||!['ass','ssa'].includes(value.format)||typeof value.text!=='string'||Buffer.byteLength(value.text,'utf8')>5*1024*1024)return null;
 const text=VP.styledSubtitle(value.text,value.format);
 return text&&Buffer.byteLength(text,'utf8')<=5*1024*1024?{format:value.format,text}:null;
}
const {spawn,execFile}=require('node:child_process');
const {allowedFile,localPath}=require('./local-media-policy');
const HOST_FRAME_LIMIT=8192;
function normalizeAudioTracks(rows){
 if(!Array.isArray(rows)||rows.length>16)return null;
 const out=[],seen=new Set();
 for(const row of rows){
   if(!row||!Number.isInteger(row.id)||row.id<0||row.id>2147483647||typeof row.name!=='string'||row.name.length>48||seen.has(row.id))return null;
   seen.add(row.id);out.push({id:row.id,name:row.name.replace(/[\x00-\x1f\x7f]/g,' ')||('Track '+row.id)});
 }
 return out;
}
function normalizePlaybackStats(value){
 if(!value||typeof value!=='object'||Array.isArray(value))return null;
 const fields=['decodedVideo','displayedPictures','lostPictures','decodedAudio','playedAudioBuffers','lostAudioBuffers'];
 const out={};
 for(const key of fields){const n=value[key];if(!Number.isInteger(n)||n<0||n>2147483647)return null;out[key]=n;}
 return out;
}
function parseHostEvent(line){
 if(typeof line!=='string'||line.length>HOST_FRAME_LIMIT)return null;
 try{const r=JSON.parse(line);if(!['ready','position','closed','error'].includes(r.event))return null;
 const n=Number(r.positionMs),duration=Number(r.durationMs),audioTracks=normalizeAudioTracks(r.audioTracks),subtitleTracks=normalizeAudioTracks(r.subtitleTracks),playbackStats=normalizePlaybackStats(r.playbackStats);
 return {event:r.event,...(typeof r.ended==='boolean'?{ended:r.ended}:{}),...(typeof r.playing==='boolean'?{playing:r.playing}:{}),...(typeof r.muted==='boolean'?{muted:r.muted}:{}),...(Number.isFinite(r.volume)?{volume:r.volume<0?null:Math.min(100,r.volume)}:{}), ...(Number.isFinite(r.audioDelayMs)&&Math.abs(r.audioDelayMs)<=10000?{audioDelayMs:r.audioDelayMs}:{}), ...(typeof r.fullscreen==='boolean'?{fullscreen:r.fullscreen}:{}), ...(audioTracks!==null?{audioTracks}:{}),...(subtitleTracks!==null?{subtitleTracks}:{}),...(typeof r.subtitleTracksTruncated==='boolean'?{subtitleTracksTruncated:r.subtitleTracksTruncated}:{}), ...(playbackStats!==null?{playbackStats}:{}), ...(Number.isInteger(r.audioTrack)&&r.audioTrack>=-1&&r.audioTrack<=2147483647?{audioTrack:r.audioTrack}:{}), ...(typeof r.audioTracksTruncated==='boolean'?{audioTracksTruncated:r.audioTracksTruncated}:{}), ...(['pending','verified','unconfirmed','no-selected-track','user-override'].includes(r.initialAudioState)?{initialAudioState:r.initialAudioState}:{}), ...(typeof r.subtitleAccepted==='boolean'?{subtitleAccepted:r.subtitleAccepted}:{}),...(Number.isInteger(r.subtitleTrack)&&r.subtitleTrack>=-1&&r.subtitleTrack<=2147483647?{subtitleTrack:r.subtitleTrack}:{}),...(Number.isInteger(r.chapterCount)&&r.chapterCount>=0&&r.chapterCount<=2147483647&&Number.isInteger(r.chapter)&&r.chapter>=-1&&r.chapter<Math.max(0,r.chapterCount)?{chapterCount:r.chapterCount,chapter:r.chapter}:{}),positionMs:Number.isFinite(n)&&n>=0?Math.min(n,360000000):0,durationMs:Number.isFinite(duration)&&duration>=0?Math.min(duration,360000000):0};
 }catch{return null;}
}
// Preserve valid frames after an oversized or fragmented line; never retain an unbounded line.
function createLineFramer(onLine,max=1024){
 let partial='',discard=false;
 return chunk=>{
  if(typeof chunk!=='string')return;
  let start=0;
  while(start<chunk.length){
   const end=chunk.indexOf('\n',start),stop=end<0?chunk.length:end;
   if(!discard){
    if(partial.length+stop-start>max){partial='';discard=true;}
    else partial+=chunk.slice(start,stop);
   }
   if(end<0)break;
   if(!discard)onLine(partial.trim());
   partial='';discard=false;start=end+1;
  }
 };
}
// A snapshot is an internal, numbered session file; never accept a renderer path.
const SNAPSHOT_MAX_BYTES=64*1024*1024;
function validSnapshotPng(b){
 if(!Buffer.isBuffer(b)||b.length<45||b.length>SNAPSHOT_MAX_BYTES||!b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||b.readUInt32BE(8)!==13||b.toString('ascii',12,16)!=='IHDR')return false;
 const w=b.readUInt32BE(16),h=b.readUInt32BE(20);
 return w>0&&h>0&&w<=16384&&h<=16384&&w*h<=16000000&&b.subarray(-12).equals(Buffer.from([0,0,0,0,73,69,78,68,174,66,96,130]));
}
function normalizeCommand(name,value){
 if(['toggle','pause','play','mute','fullscreen-toggle','frame-next'].includes(name))return {name};
 if(!['seek','volume','audio-level','audio-toggle','audio-delay','audio-track','picture-adjust','picture-view','deinterlace','chapter','rate','subtitle-delay','subtitle-track'].includes(name)||typeof value!=='number'||!Number.isFinite(value))return null;
 const bounds={seek:[0,360000000],volume:[0,100],'audio-level':[0,100],'audio-toggle':[1,100],'audio-delay':[-10000,10000],'audio-track':[0,2147483647],'picture-adjust':[0,0xffffff],'picture-view':[0,9],deinterlace:[0,3],chapter:[0,255],rate:[.5,4],'subtitle-delay':[-7200000,7200000],'subtitle-track':[-1,2147483647]}[name];
 if(value<bounds[0]||value>bounds[1])return null;
 if(['audio-level','audio-toggle','audio-delay','audio-track','picture-view','deinterlace','chapter','subtitle-track'].includes(name)&&!Number.isInteger(value))return null;
 if(name==='picture-adjust'&&!VP.unpackPictureAdjust(value))return null;
 return {name,value:name==='rate'?value:Math.round(value)};
}
function nativeAudioOutput(value){return ['auto','mmdevice','directsound','waveout'].includes(value)?value:null;}
function normalizeInitialAudio(value){
 if(value===null||value===undefined)return {volume:75,muted:false};
 if(typeof value!=='object'||Array.isArray(value)||!Number.isInteger(value.volume)||value.volume<0||value.volume>100||typeof value.muted!=='boolean')return null;
 return {volume:value.volume,muted:value.muted||value.volume===0};
}
function normalizeViewport(rect){
 if(rect===null)return 0;
 if(!rect||typeof rect!=='object')return null;
 const {x,y,w,h}=rect;
 if(![x,y,w,h].every(Number.isInteger)||x<0||y<0||w<=0||h<=0||x+w>1000||y+h>1000)return null;
 return ((x*1024+y)*1024+w)*1024+h;
}
function parseAudioEndpoints(text){
 try{
  if(typeof text!=='string'||text.length>65536)return null;
  const r=JSON.parse(text);
  if(r.ok!==true||!Array.isArray(r.rows)||r.rows.length>64||!Array.isArray(r.rolesKnown)||r.rolesKnown.length!==3||!r.rolesKnown.every(x=>typeof x==='boolean'))return null;
  const rows=[];
  for(const x of r.rows){
   if(!x||typeof x.name!=='string'||x.name.length>160||![1,2,4,8].includes(x.state)||!['console','multimedia','communications'].every(k=>typeof x[k]==='boolean'))return null;
   rows.push({name:x.name.replace(/[\x00-\x1f\x7f]/g,' '),state:x.state,console:x.console,multimedia:x.multimedia,communications:x.communications});
  }
  return {rows,partial:r.partial===true,rolesKnown:r.rolesKnown};
 }catch{return null;}
}
// A kill request is not proof of process exit. Wait for close (including
// stdio disposal), with a finite deadline; never signal a false successful stop.
function stopChildAndWait(proc,timeoutMs=4000){
 return new Promise(resolve=>{
  let settled=false,timer;
  const finish=ok=>{if(settled)return;settled=true;clearTimeout(timer);proc.removeListener('close',closed);resolve(ok);};
  const closed=()=>finish(true);
  proc.once('close',closed);
  timer=setTimeout(()=>finish(false),timeoutMs);
  try{proc.kill();}catch{} // still allow a concurrent close event to acknowledge
 });
}
function createNativeHost({app,extensions,authorize}){
 let child=null,opening=false,state={phase:'idle'},epoch=0,pending=null,commandId=0,subtitleSession=null,stopping=null;
 function finishCommand(r){if(!pending)return;const p=pending;pending=null;clearTimeout(p.timer);p.resolve(r);}
 const hostPath=()=>path.join(app.isPackaged?process.resourcesPath:path.join(__dirname,'native-player','publish'),...(app.isPackaged?['native-player']:[]),'Opsis.NativePlayer.exe');
 const available=()=>process.platform==='win32' && !!localPath(hostPath());
 const status=()=>({available:available(),...state});
 function audioEndpoints(){
  const exe=available()?localPath(hostPath()):null;if(!exe)return Promise.resolve(null);
  return new Promise(resolve=>{
    try{execFile(exe,['--audio-endpoints'],{cwd:path.dirname(exe),windowsHide:true,timeout:5000,maxBuffer:65536,encoding:'utf8'},(err,out)=>resolve(err?null:parseAudioEndpoints(out)));}
    catch{resolve(null);}
  });
 }
 async function open(value,engine='libvlc',positionMs=0,subtitleText=null,embedding=null,decode='auto',initialAudio=null,audioOutput='auto'){
  const audio=normalizeInitialAudio(initialAudio);if(!audio)return {ok:false,code:'bad-audio-state'};
  if(!['libvlc','directshow','media-foundation'].includes(engine))return {ok:false,code:'bad-engine'};
  if(!nativeAudioOutput(audioOutput)||(engine!=='libvlc'&&audioOutput!=='auto'))return {ok:false,code:'bad-audio-output'};
  if(!available())return {ok:false,code:'native-not-built'};
  if(!decoderMode(decode)||(engine!=='libvlc'&&decode!=='auto'))return {ok:false,code:'bad-decoder-mode'};
  if(embedding!==null&&(engine!=='libvlc'||typeof embedding.handle!=='string'||!/^\d{1,20}$/.test(embedding.handle)||!Number.isSafeInteger(embedding.pid)||embedding.pid<=0))return {ok:false,code:'bad-embedding'};
  if(engine==='media-foundation'&&(typeof value!=='string'||!['.mp4','.m4v','.mov','.wmv','.wav','.mp3','.m4a','.aac','.wma'].includes(path.extname(value).toLowerCase())))return {ok:false,code:'unsupported-format'};
  if(child||opening)return {ok:false,code:'native-busy'};
  const p=allowedFile(value,extensions);if(!p)return {ok:false,code:'denied'};
  opening=true;const token=++epoch;
  try{
   if(!(await authorize(p))||token!==epoch)return {ok:false,code:'denied'};
   const valid=allowedFile(p,extensions),exe=localPath(hostPath());if(!valid||!exe)return {ok:false,code:'denied'};
   const pos=Math.round(Math.max(0,Math.min(360000000,Number(positionMs)||0)));
   let scratch=null,sidecar=null;
   const cleanup=()=>{if(subtitleSession?.token===token)subtitleSession=null;if(scratch){try{fs.rmSync(scratch,{recursive:true,force:true});}catch{}scratch=null;}};
   if(engine==='libvlc'){
     const prepared=subtitleText===null?{format:'srt',text:''}:prepareNativeSubtitle(subtitleText);if(!prepared)return {ok:false,code:'bad-subtitle'};
     try{scratch=fs.mkdtempSync(path.join(os.tmpdir(),'opsis-native-sub-'));sidecar=path.join(scratch,'synced.'+prepared.format);fs.writeFileSync(sidecar,prepared.text,{encoding:'utf8',flag:'wx',mode:0o600});subtitleSession={token,dir:scratch,revision:0,bytes:Buffer.byteLength(prepared.text,'utf8'),snapshotRevision:0,snapshotBusy:false};}
     catch{cleanup();return {ok:false,code:'subtitle-temp-failed'};}
   }
   state={phase:'starting',engine,decoderRequested:decode,audioOutputRequested:audioOutput,embedded:embedding!==null,positionMs:pos,durationMs:0,session:token,subtitleTransferred:engine==='libvlc'&&subtitleText!==null};
   return await new Promise(resolve=>{
    let proc,settled=false,timer;
    const finish=r=>{if(settled)return;settled=true;clearTimeout(timer);resolve(r);};
    try{proc=spawn(exe,[engine==='directshow'?'--directshow':engine==='media-foundation'?'--mf-play':embedding?'--embed':'--open',valid,String(pos),...(sidecar?[sidecar]:[]),...(embedding?[embedding.handle,String(embedding.pid)]:[]),...(engine==='libvlc'?['--decode-mode',decode]:[]),'--initial-audio',String(audio.volume),audio.muted?'1':'0',...(engine==='libvlc'?['--audio-output',audioOutput]:[])],{cwd:path.dirname(exe),shell:false,windowsHide:true,stdio:['pipe','pipe','ignore']});child=proc;}
    catch(_){cleanup();state={...state,phase:'error'};finish({ok:false,code:'launch-failed'});return;}
    timer=setTimeout(()=>{if(child===proc){state={...state,phase:'error'};try{proc.kill();}catch{}}finish({ok:false,code:'native-timeout'});},120000);
    proc.stdin?.on('error',()=>{if(child===proc)finishCommand({ok:false,code:'pipe-error'});});
    proc.stdout.setEncoding('utf8');
    proc.stdout.on('data',createLineFramer(line=>{
      if(child!==proc||token!==epoch||['closed','error','stopping'].includes(state.phase))return;
      if(pending){try{const a=JSON.parse(line);if(a.event==='ack'&&a.id===pending.id&&typeof a.ok==='boolean'){finishCommand({ok:a.ok,code:a.ok?'accepted':'rejected'});return;}}catch{}}
      const event=parseHostEvent(line);if(!event)return;
      if(event.event==='ready'&&state.phase!=='starting')return;
      if(event.event==='position'&&state.phase!=='playing')return;
      const fields={};for(const k of ['playing','ended','muted','volume','audioDelayMs','fullscreen','audioTracks','audioTrack','audioTracksTruncated','initialAudioState','playbackStats','subtitleTrack','subtitleTracks','subtitleTracksTruncated','chapterCount','chapter'])if(Object.hasOwn(event,k))fields[k]=event[k];state={...state,...fields};
      if(event.event==='ready'){state={...state,phase:'playing',positionMs:event.positionMs,durationMs:event.durationMs,subtitleAccepted:event.subtitleAccepted??null};finish({ok:true,engine,decoderRequested:state.decoderRequested,audioOutputRequested:state.audioOutputRequested,embedded:state.embedded,status:'ready',session:token,subtitleAccepted:state.subtitleAccepted,initialStatus:{...state}});}
      else if(event.event==='position'&&state.phase==='playing'){const durationMs=event.ended===true?(event.durationMs||state.durationMs):event.durationMs;state={...state,positionMs:event.ended===true&&durationMs>0?durationMs:event.positionMs,durationMs};}
      else if(event.event==='closed'){state={...state,phase:'closed',positionMs:event.positionMs,durationMs:event.durationMs};finishCommand({ok:false,code:'native-closed'});finish({ok:false,code:'native-closed'});}
      else if(event.event==='error'){state={...state,phase:'error'};finishCommand({ok:false,code:'native-playback-failed'});finish({ok:false,code:'native-playback-failed'});try{proc.kill();}catch{}}
    },HOST_FRAME_LIMIT));
    proc.once('error',()=>{cleanup();if(child===proc){child=null;state={...state,phase:'error'};}finish({ok:false,code:'launch-failed'});});
    proc.once('close',code=>{cleanup();if(child===proc)finishCommand({ok:false,code:'native-closed'});if(child===proc){child=null;state={...state,phase:state.phase==='stopping'?'closed':state.phase==='error'||code!==0?'error':'closed'};}finish({ok:false,code:code===2?'native-cancelled':'native-exited'});});
   });
  }finally{opening=false;}
 }
 function command(session,name,value){
  const cmd=normalizeCommand(name,value);if(!cmd||state.session!==session||!['libvlc','directshow','media-foundation'].includes(state.engine)||state.phase!=='playing'||!child?.stdin?.writable)return Promise.resolve({ok:false,code:'unavailable'});
  if(name==='fullscreen-toggle'&&(state.engine!=='libvlc'||state.embedded))return Promise.resolve({ok:false,code:'unsupported-engine'});
  if(['subtitle-delay','subtitle-track','audio-delay','audio-track','picture-adjust','picture-view','deinterlace','chapter','frame-next'].includes(name)&&state.engine!=='libvlc')return Promise.resolve({ok:false,code:'unsupported-engine'});
  if(name==='chapter'&&(!Number.isInteger(state.chapterCount)||value>=state.chapterCount||state.chapterCount>256))return Promise.resolve({ok:false,code:'unknown-chapter'});
  if(name==='audio-track'&&!state.audioTracks?.some(t=>t.id===value))return Promise.resolve({ok:false,code:'unknown-audio-track'});
  if(name==='subtitle-track'&&value!==-1&&!state.subtitleTracks?.some(t=>t.id===value))return Promise.resolve({ok:false,code:'unknown-subtitle-track'});
  return sendCommand(cmd);
 }
 function sendCommand(cmd){
  if(pending)return Promise.resolve({ok:false,code:'busy'});
  return new Promise(resolve=>{const id=++commandId;const timer=setTimeout(()=>finishCommand({ok:false,code:'timeout'}),3000);pending={id,timer,resolve};try{child.stdin.write(JSON.stringify({id,...cmd})+'\n');}catch{finishCommand({ok:false,code:'pipe-error'});}});
 }
 function updateViewport(session,rect){
  const value=normalizeViewport(rect);
  if(value===null||state.session!==session||state.phase!=='playing'||!state.embedded||!child?.stdin?.writable)return Promise.resolve({ok:false,code:'unavailable'});
  if(pending)return Promise.resolve({ok:false,code:'busy'});
  return sendCommand({name:'viewport',value});
 }
 async function snapshot(session){
  const s=subtitleSession;
  const active=()=>s&&subtitleSession===s&&s.token===session&&state.session===session&&state.phase==='playing'&&state.engine==='libvlc'&&!!child?.stdin?.writable;
  if(!active()||pending||s.snapshotBusy)return {ok:false,code:'unavailable-or-busy'};
  if(s.snapshotRevision>=256)return {ok:false,code:'snapshot-session-limit'};
  const revision=++s.snapshotRevision,file=path.join(s.dir,'snapshot-'+revision+'.png');
  s.snapshotBusy=true;
  try{
   if(fs.existsSync(file))return {ok:false,code:'snapshot-collision'};
   const ack=await sendCommand({name:'snapshot',value:revision});
   if(!ack.ok||!active())return {ok:false,code:ack.code||'cancelled'};
   const deadline=Date.now()+2500;
   while(active()&&Date.now()<deadline){
    const safe=localPath(file);
    if(safe){
     let fd;
     try{
      fd=fs.openSync(safe,'r');
      const stat=fs.fstatSync(fd);
      if(!stat.isFile()||stat.size>SNAPSHOT_MAX_BYTES)return {ok:false,code:'snapshot-size'};
      if(stat.size>=45){
       const b=Buffer.alloc(stat.size);
       if(fs.readSync(fd,b,0,b.length,0)===b.length&&validSnapshotPng(b)&&active())return {ok:true,bytes:new Uint8Array(b)};
      }
     }catch{}finally{if(fd!==undefined)try{fs.closeSync(fd);}catch{}}
    }
    await new Promise(resolve=>setTimeout(resolve,80));
   }
   return {ok:false,code:active()?'snapshot-timeout':'cancelled'};
  }finally{s.snapshotBusy=false;try{fs.unlinkSync(file);}catch{}}
 }
 function replaceSubtitle(session,text){
  const s=subtitleSession;
  if(!s||s.token!==session||state.session!==session||state.phase!=='playing'||state.engine!=='libvlc'||!child?.stdin?.writable)return Promise.resolve({ok:false,code:'unavailable'});
  if(pending)return Promise.resolve({ok:false,code:'busy'});
  if(text===null)return sendCommand({name:'subtitle-off'});
  const prepared=prepareNativeSubtitle(text);if(!prepared)return Promise.resolve({ok:false,code:'bad-subtitle'});
  const bytes=Buffer.byteLength(prepared.text,'utf8');
  if(s.revision>=24||s.bytes+bytes>32*1024*1024)return Promise.resolve({ok:false,code:'subtitle-session-limit'});
  const revision=++s.revision;
  try{fs.writeFileSync(path.join(s.dir,'revision-'+revision+'.'+prepared.format),prepared.text,{encoding:'utf8',flag:'wx',mode:0o600});s.bytes+=bytes;}
  catch{return Promise.resolve({ok:false,code:'subtitle-temp-failed'});}
  // Retain every staged revision until exit: LibVLC may still read it.
  return sendCommand({name:'subtitle-replace',value:revision});
 }
 function stop(){
  epoch++;finishCommand({ok:false,code:'cancelled'});
  const proc=child;
  // No child can be spawned by an old pending authorization: epoch invalidates it.
  if(!proc)return Promise.resolve(true);
  if(stopping?.proc===proc)return stopping.promise;
  state={...state,phase:'stopping'};
  const operation={proc,promise:null};
  operation.promise=stopChildAndWait(proc).finally(()=>{if(stopping===operation)stopping=null;});
  stopping=operation;
  return operation.promise;
 }
 if(typeof app.on==='function')app.on('before-quit',stop);
 return {available,status,open,stop,command,snapshot,replaceSubtitle,updateViewport,audioEndpoints,busy:()=>!!child||opening};
}
module.exports={prepareNativeSubtitle,createNativeHost,validSnapshotPng,parseHostEvent,prepareSubtitle,normalizeCommand,normalizeInitialAudio,nativeAudioOutput,createLineFramer,normalizeViewport,parseAudioEndpoints,stopChildAndWait};
