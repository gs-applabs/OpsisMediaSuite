'use strict';
// IPC glue for the video player (file picker, subtitle discovery, a read-only "wfmedia" protocol with range support), the photo editor (open / save)
// and M3U playlist import. Only the main window may call these channels; payloads are validated here.

const { ipcMain, dialog, protocol, app, shell, clipboard, nativeImage, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');
const M3U = require('./m3u.js');
const { localPath, localDirectory, allowedFile } = require('./local-media-policy.js');
const { isMainPage } = require('./ipc-page-policy');
const { randomBytes,createHash } = require('node:crypto');
const { serveFile,mediaIdentity,createMediaGrants } = require('./media-stream.js');
const inventory=(...args)=>require('./codec-inventory.js').inventory(...args);
const { createNativeHost } = require('./native-host.js');
const {gpuSummary}=require('./gpu-diagnostics.js');
const {summarizeMetrics}=require('./resource-diagnostics.js');
const {createDspBridge}=require('./native-dsp-bridge.js');
const {detectEncoders}=require('./conv-video.js');
const { createProvider,movieHash }=require('./subtitle-provider.js');
const {saveBesideVideo,website,auditSubtitles,sidecarStem}=require('./subtitle-sidecar.js');
const zipSubtitles=(...args)=>require('./subtitle-archive.js').zipSubtitles(...args);
const resolve7Zip=(...args)=>require('./subtitle-rar.js').resolve7Zip(...args);
const withRar=(...args)=>require('./subtitle-rar.js').withRar(...args);
const resolveProbe=(...args)=>require('./subtitle-probe.js').resolveProbe(...args);
const probeEmbedded=(...args)=>require('./subtitle-probe.js').probeEmbedded(...args);
const canExtract=(...args)=>require('./subtitle-probe.js').canExtract(...args);
const embeddedExtensions=()=>new Set(require('./subtitle-probe.js').SUBTITLE_CONTAINERS);
const extractEmbedded=(...args)=>require('./subtitle-probe.js').extractEmbedded(...args);
const {createSubdl}=require('./subtitle-subdl.js');
const {seasonPlan,runSeasonBatch,MAX_BATCH,seasonPage}=require('./subtitle-batch.js');
const searchProviders=(...args)=>require('./subtitle-multi.js').searchProviders(...args);
const VP=require('./renderer/vplib');

const VIDEO_EXTS = ['mp4', 'm4v', 'mkv', 'webm', 'mov', 'avi', 'wmv', 'flv', 'mpg', 'mpeg', 'ts', 'm2ts', 'ogv', '3gp'];
const AUDIO_EXTS = ['mp3', 'wav', 'flac', 'ogg', 'oga', 'opus', 'm4a', 'aac', 'wma', 'aiff', 'aif'];
const SUB_EXTS = ['srt', 'vtt', 'ass', 'ssa', 'sub', 'ttml', 'dfxp'];
const IMG_EXTS = ['jpg', 'jpeg', 'png', 'webp', 'bmp', 'gif', 'avif', 'tif', 'tiff'];
const SERVE_EXTS = new Set([...VIDEO_EXTS, ...AUDIO_EXTS, ...SUB_EXTS]);
const MAX_SUB_BYTES = 5 * 1024 * 1024;
const MAX_IMAGE_BYTES = 200 * 1024 * 1024;
const MAX_SAVE_BYTES = 256 * 1024 * 1024;
const SAVE_FORMATS = { jpeg: ['jpg', 'jpeg'], png: ['png'], webp: ['webp'] };

const extOf = (p) => path.extname(String(p || '')).slice(1).toLowerCase();
const isFile = (p) => !!localPath(p);
const PLAY_EXTS = new Set([...VIDEO_EXTS, ...AUDIO_EXTS]);

// Must run before the app is ready.
function registerScheme() {
  protocol.registerSchemesAsPrivileged([{ scheme: 'wfmedia', privileges: { standard: true, secure: true, stream: true, supportFetchAPI: true, corsEnabled: true, bypassCSP: false } }]);
}

// Subtitle bytes -> text: UTF-8 (with or without BOM), otherwise Windows-1253 (Greek) which is what old .srt files from Greek sites use.
const {decodeText}=require('./decode-text');

function readSubtitle(file){
  const st=fs.statSync(file);if(!st.isFile()||st.size>MAX_SUB_BYTES)return null;
  const text=decodeText(fs.readFileSync(file)),ext=extOf(file);
  if(ext==='sub'&&(!/^\s*\{\d{1,9}\}\{\d{1,9}\}/m.test(text)||text.includes('\0')))return null;
  return {name:path.basename(file),ext,text};
}
function siblingSubtitles(video,languages=['el','en']) {
  const dir = path.dirname(video), base = path.basename(video, path.extname(video)).toLowerCase(), shortBase=sidecarStem(video).toLowerCase();
  let names = [];
  try { names = fs.readdirSync(dir).sort((a,b) => a.localeCompare(b)); } catch (_) { return []; }
  // Prefer default subtitle languages before the existing eight-file cap.
  const prefs=VP.subtitleLanguages(languages);
  const aliases={el:['el','ell','gre','gr','greek'],en:['en','eng','english'],fr:['fr','fra','fre','french'],de:['de','deu','ger','german'],it:['it','ita','italian'],es:['es','spa','spanish']};
  const languageRank=n=>{const tokens=path.basename(n,path.extname(n)).toLowerCase().split(/[. _-]/);const index=prefs.findIndex(l=>tokens.some(x=>aliases[l].includes(x)));return index<0?prefs.length:index;};
  names.sort((a,b)=>languageRank(a)-languageRank(b));
  const out = [];
  for (const n of names) {
    const e = extOf(n);
    if (!SUB_EXTS.includes(e)) continue;
    const stem = path.basename(n, path.extname(n)).toLowerCase();
    if (stem !== base && !stem.startsWith(base + '.') && stem!==shortBase && !stem.startsWith(shortBase+'.')) continue; // "movie.srt", "movie.el.srt"
    const f = path.join(dir, n);
    try { const safe=allowedFile(f,new Set(SUB_EXTS));if(safe){const sub=readSubtitle(safe);if(sub)out.push(sub);} } catch (_) { /* skip */ }
    if (out.length >= 8) break;
  }
  return out;
}

// Electron 36+ removed PrinterInfo.isDefault/status. Resolve the real default
// independently from the OS, using only fixed executable paths and commands.
// If unavailable, do not invent a default or an online/offline state.
async function readSystemDefaultPrinter(){
  if(!['win32','linux','darwin'].includes(process.platform))return null;
  const windows=process.platform==='win32';
  const exe=windows?path.join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe'):'/usr/bin/lpstat';
  const args=windows?['-NoProfile','-NonInteractive','-Command','[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; Get-CimInstance -ClassName Win32_Printer -Filter "Default = TRUE" | Select-Object -First 1 -ExpandProperty Name']:['-d'];
  try{
    const raw=await new Promise((resolve,reject)=>require('node:child_process').execFile(exe,args,{encoding:'utf8',windowsHide:true,timeout:4000,maxBuffer:16384,...(!windows?{env:{...process.env,LC_ALL:'C',LANG:'C'}}:{})},(err,stdout)=>err?reject(err):resolve(stdout)));
    return require('./renderer/print-devices').parseDefaultPrinter(raw,process.platform);
  }catch{return null;}
}
function init({ getMainWin, resolveFfmpegPath, getSystemDefaultPrinter=readSystemDefaultPrinter }) {
  let closing=false;
  app.once('before-quit',()=>{closing=true;});
  const trusted = (e) => { const w = getMainWin(); return !closing && !!w && !w.isDestroyed() && e.sender === w.webContents && !!e.senderFrame && e.senderFrame === w.webContents.mainFrame && isMainPage(e.senderFrame.url,app.isPackaged); };
  ipcMain.handle('vp:codec-inventory', (e,refresh) => trusted(e) ? inventory(refresh===true) : null);
  const approved = createMediaGrants(), tickets = new Map();
  const remember = p => approved.remember(p);
  let mediaConsentBusy=false;
  async function authorize(p) {
    if(approved.has(p))return true;
    if(mediaConsentBusy)return false;
    const selectedIdentity=await mediaIdentity(p);
    if(!selectedIdentity||mediaConsentBusy||closing)return false;
    mediaConsentBusy=true;
    try{
      const r=await dialog.showMessageBox(getMainWin(),{type:'question',title:'Opsis Media Suite',buttons:['Cancel / Ακύρωση','Open / Άνοιγμα'],defaultId:0,cancelId:0,message:'Allow this local media file? / Να επιτραπεί η πρόσβαση στο αρχείο;',detail:p});
      if(closing||r.response!==1||allowedFile(p,PLAY_EXTS)!==p)return false;
      return approved.remember(p,selectedIdentity);
    }finally{mediaConsentBusy=false;}
  }
  // Player grants and converter grants are intentionally separate. Probing a
  // selected player source must not need a converter grant or grant conversion.
  let playerProbeBusy=false;
  ipcMain.handle('vp:probe',async(e,value)=>{
    const p=allowedFile(value,PLAY_EXTS);
    if(!trusted(e)||!p||!approved.has(p)||playerProbeBusy)return null;
    playerProbeBusy=true;
    try{
      const ff=await resolveFfmpegPath();
      if(!ff||!trusted(e)||!approved.has(p)||allowedFile(p,PLAY_EXTS)!==p)return null;
      const result=await require('./conv-video').probeVideo(ff,p);
      return trusted(e)&&approved.has(p)&&allowedFile(p,PLAY_EXTS)===p?result:null;
    }catch{return null;}finally{playerProbeBusy=false;}
  });
  const nativeHost=createNativeHost({app,extensions:PLAY_EXTS,authorize});
  const dspBridge=createDspBridge({app});
  ipcMain.handle('audio:dsp-available',e=>trusted(e)&&dspBridge.available());
  ipcMain.handle('audio:dsp-open',(e,rate,channels,frames,cfg)=>trusted(e)?dspBridge.open(rate,channels,frames,cfg):{ok:false,code:'denied'});
  ipcMain.handle('audio:dsp-chunk',async(e,session,pcm)=>{
    if(!trusted(e))return {ok:false,code:'denied'};
    const result=await dspBridge.chunk(session,pcm);
    if(!trusted(e)){dspBridge.cancel(session);return {ok:false,code:'denied'};}
    return result;
  });
  ipcMain.handle('audio:dsp-finish',async(e,session)=>{
    if(!trusted(e))return {ok:false,code:'denied'};
    const result=await dspBridge.finish(session);return trusted(e)?result:{ok:false,code:'denied'};
  });
  ipcMain.handle('audio:dsp-cancel',(e,session)=>trusted(e)&&typeof session==='string'&&dspBridge.cancel(session));
  app.once('before-quit',()=>dspBridge.cancel());
  ipcMain.handle('vp:native-status',e=>trusted(e)?nativeHost.status():null);
  let audioInventoryBusy=false;
  ipcMain.handle('audio:endpoints',async e=>{
    if(!trusted(e)||audioInventoryBusy)return null;
    audioInventoryBusy=true;
    try{const result=await nativeHost.audioEndpoints();return trusted(e)?result:null;}finally{audioInventoryBusy=false;}
  });
  ipcMain.handle('vp:native-open',async(e,p,engine,positionMs,subtitleText,embedded,decode='auto',initialAudio=null,audioOutput='auto')=>{
    if(!trusted(e))return {ok:false,code:'denied'};
    if(embedded!==true)return nativeHost.open(p,engine,positionMs,subtitleText,null,decode,initialAudio,audioOutput);
    if(engine!=='libvlc'||process.platform!=='win32')return {ok:false,code:'unsupported-engine'};
    try{
      const handle=getMainWin().getNativeWindowHandle();
      const value=handle.length===8?handle.readBigUInt64LE():handle.length===4?BigInt(handle.readUInt32LE()):0n;
      if(value===0n||value>0x7fffffffffffffffn)return {ok:false,code:'bad-window'};
      return nativeHost.open(p,engine,positionMs,subtitleText,{handle:value.toString(),pid:process.pid},decode,initialAudio,audioOutput);
    }catch{return {ok:false,code:'bad-window'};}
  });
  let resourceLast=0,resourceCache=null;
  ipcMain.handle('vp:resource-diagnostics',e=>{
    if(!trusted(e))return null;
    if(resourceCache&&Date.now()-resourceLast<2000)return resourceCache;
    try{const metrics=app.getAppMetrics();resourceCache={...summarizeMetrics(metrics),privateBytesKiB:require('./resource-diagnostics').privateBytesKiB(metrics)};resourceLast=Date.now();return resourceCache;}catch{return null;}
  });
  let gpuBusy=false,gpuCache=null,gpuCacheTime=0;
  ipcMain.handle('vp:gpu-diagnostics',async e=>{
    if(!trusted(e)||gpuBusy)return null;
    if(gpuCache&&Date.now()-gpuCacheTime<60000)return {...gpuCache,native:nativeHost.status()};
    gpuBusy=true;
    try{
      const info=await Promise.race([app.getGPUInfo('basic').catch(()=>null),new Promise(resolve=>{const timer=setTimeout(()=>resolve(null),3000);timer.unref?.();})]);
      const summary=gpuSummary(app.getGPUFeatureStatus(),info);
      const ff=await resolveFfmpegPath();
      const caps=ff?await detectEncoders(ff).catch(()=>null):null;
      const methods=Array.isArray(caps?.hwaccels)?caps.hwaccels.filter(x=>typeof x==='string').slice(0,32):[];
      gpuCache={...summary,ffmpegAvailable:!!ff,ffmpegMethods:methods};
      gpuCacheTime=Date.now();
      return trusted(e)?{...gpuCache,native:nativeHost.status()}:null;
    }catch{return null;}finally{gpuBusy=false;}
  });
  ipcMain.handle('vp:native-viewport',(e,session,rect)=>{
    if(!trusted(e))return {ok:false,code:'denied'};
    const w=getMainWin();
    return nativeHost.updateViewport(session,w.isVisible()&&!w.isMinimized()&&w.isFocused()?rect:null);
  });
  ipcMain.handle('vp:native-command',(e,session,name,value)=>trusted(e)?nativeHost.command(session,name,value):{ok:false,code:'denied'});
  ipcMain.handle('vp:native-snapshot',async(e,session)=>{if(!trusted(e))return {ok:false,code:'denied'};const r=await nativeHost.snapshot(session);return trusted(e)?r:{ok:false,code:'denied'};});
  ipcMain.handle('vp:native-subtitle',(e,session,text)=>trusted(e)?nativeHost.replaceSubtitle(session,text):{ok:false,code:'denied'});
  ipcMain.handle('vp:native-stop',e=>trusted(e)?nativeHost.stop():false);
  const bk = { dir: '' };
  const backupRoot = () => path.join(app.getPath('userData'), 'backups');

  protocol.handle('wfmedia', async (req) => {
    try {
      const u = new URL(req.url), key = u.pathname.slice(1);
      const ticket = u.hostname === 'f' && /^[a-f0-9]{64}$/.test(key) ? tickets.get(key) : null;
      const origin = req.headers.get('origin');
      if (!ticket || (origin && origin !== 'null') || !['GET','HEAD'].includes(req.method)) return new Response('not found', { status: 404 });
      const p = allowedFile(ticket.path, PLAY_EXTS);
      if (!p) return new Response('not found', { status: 404 });
      return await serveFile(p,extOf(p),req,ticket.identity);
    } catch (_) { return new Response('bad request', { status: 400 }); }
  });
  ipcMain.handle('vp:open-source', async (e, value) => {
    if (!trusted(e)) return null;
    const p = allowedFile(value, PLAY_EXTS); if (!p) return null;
    if(!await authorize(p)||!trusted(e))return null;
    const identity=await mediaIdentity(p);
    if(!identity||!trusted(e)||!approved.has(p)||allowedFile(p,PLAY_EXTS)!==p)return null;
    const key = randomBytes(32).toString('hex');
    if (tickets.size >= 64) tickets.delete(tickets.keys().next().value);
    tickets.set(key,{path:p,identity});
    return 'wfmedia://f/' + key;
  });

  ipcMain.handle('vp:release-source', (e, value) => {
    if (!trusted(e) || typeof value !== 'string') return false;
    const m = /^wfmedia:\/\/f\/([a-f0-9]{64})$/.exec(value);
    return !!m && tickets.delete(m[1]);
  });

  /* ---------------- video player ---------------- */
  let playerPickerBusy=false;
  ipcMain.handle('vp:pick', async (e, kind) => {
    if (!trusted(e)||playerPickerBusy||!['files','folder','audio','video'].includes(kind)) return [];
    playerPickerBusy=true;
    try{
    const r = await dialog.showOpenDialog(getMainWin(), kind === 'folder'
      ? { properties: ['openDirectory'] }
      : { properties: ['openFile', 'multiSelections'], filters: [{ name: 'Media', extensions: kind === 'audio' ? [...AUDIO_EXTS] : kind === 'video' ? [...VIDEO_EXTS] : [...VIDEO_EXTS, ...AUDIO_EXTS] }, { name: 'All files', extensions: ['*'] }] });
    if (r.canceled||!trusted(e)) return [];
    if (kind === 'folder') {
      const out = [];
      (function walk(d, depth) {
        let list = []; try { list = fs.readdirSync(d, { withFileTypes: true }); } catch (_) { return; }
        for (const it of list.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))) {
          const f = path.join(d, it.name);
          if (it.isFile() && [...VIDEO_EXTS, ...AUDIO_EXTS].includes(extOf(it.name))) out.push(f);
          else if (it.isDirectory() && depth < 3) walk(f, depth + 1);
          if (out.length >= 2000) return;
        }
      })(r.filePaths[0], 0);
      const files = out.map(p => allowedFile(p, PLAY_EXTS)).filter(Boolean); files.forEach(remember); return files;
    }
    const files = r.filePaths.slice(0,2000).map(p => allowedFile(p, PLAY_EXTS)).filter(Boolean); files.forEach(remember); return files;
    }finally{playerPickerBusy=false;}
  });
  ipcMain.handle('vp:subs-for', (e, p,languages) => (trusted(e) && approved.has(allowedFile(p, PLAY_EXTS)) ? siblingSubtitles(p,languages) : []));
  ipcMain.handle('vp:pick-sub', async (e) => {
    if (!trusted(e)) return null;
    const r = await dialog.showOpenDialog(getMainWin(), { properties: ['openFile'], filters: [{ name: 'Subtitles', extensions: SUB_EXTS }] });
    if (r.canceled || !allowedFile(r.filePaths[0], new Set(SUB_EXTS))) return null;
    const f = r.filePaths[0];
    try { return readSubtitle(f); } catch (_) { return null; }
  });
  let subtitleProvider=createProvider({decode:decodeText});
  const subdlProvider=createSubdl({decode:decodeText});
  const providerFor=id=>id==='subdl'?subdlProvider:id==='opensubtitles'||id===undefined?subtitleProvider:null;
  let hashBusy=false,batchState=null,providerBusy=false;
  let providerResults=new Map();
  function bindResults(reply,source){
    providerResults.clear();
    if(reply?.ok&&Array.isArray(reply.items)){
      reply.items=reply.items.map(row=>{
        const provider=source==='both'?row.provider:source;
        const id=randomBytes(16).toString('hex');
        providerResults.set(id,{provider,id:row.id});
        return {...row,provider,selection:id};
      });
    }
    return reply;
  }
  ipcMain.handle('vp:sub-search',async(e,req)=>{
    if(!trusted(e)||!req||typeof req!=='object')return {ok:false,code:'denied'};
    if(batchState?.running||providerBusy)return {ok:false,code:'busy'};
    const source=req.provider===undefined?'opensubtitles':req.provider;
    const provider=providerFor(source);if(!provider&&source!=='both')return {ok:false,code:'bad-provider'};
    providerBusy=true;providerResults.clear();
    try{
      let hash=null;
      if(source!=='subdl'&&req.hashPath){
        const p=allowedFile(req.hashPath,PLAY_EXTS);
        if(!p||!approved.has(p))return {ok:false,code:'denied'};
        hashBusy=true;try{hash=await movieHash(p);}catch{}finally{hashBusy=false;}
        if(!trusted(e))return {ok:false,code:'denied'};
      }
      const result=source==='both'?await searchProviders({providers:{opensubtitles:subtitleProvider,subdl:subdlProvider},query:req.query,language:req.language,moviehash:hash,credentials:{openKey:req.apiKey,subdlKey:req.subdlKey,username:req.username,password:req.password},allowed:()=>trusted(e)}):
        await provider.search({query:req.query,language:req.language,apiKey:req.apiKey,...(source==='opensubtitles'?{username:req.username,password:req.password,moviehash:hash}:{})});
      if(!trusted(e))return {ok:false,code:'denied'};
      return bindResults(result,source);
    }finally{providerBusy=false;}
  });
  let sidecarBusy=false;
  async function saveDownloaded(e,video,subtitle,language,synced=false){
    if(!trusted(e))return {ok:false,code:'denied'};
    if(sidecarBusy)return {ok:false,code:'busy'};
    sidecarBusy=true;
    try{return await saveBesideVideo({video,subtitle,language,extensions:new Set(VIDEO_EXTS),approved:p=>trusted(e)&&approved.has(p),synced});}
    finally{sidecarBusy=false;}
  }
  let subtitleAuditBusy=false;
  ipcMain.handle('vp:sub-audit',async(e,videos,embedded)=>{
    if(!trusted(e)||subtitleAuditBusy||!Array.isArray(videos)||videos.length>2000||videos.some(x=>typeof x!=='string'||x.length>32767))return {ok:false,code:'denied-or-busy'};
    subtitleAuditBusy=true;
    try{
      const exe=embedded===true?await resolveProbe(await resolveFfmpegPath()):null;
      const embeddedProbe=embedded===true?async p=>exe&&trusted(e)&&approved.has(p)?probeEmbedded(exe,p):null:null;
      return {ok:true,probeAvailable:!!exe,...await auditSubtitles({videos,extensions:new Set(VIDEO_EXTS),approved:p=>trusted(e)&&approved.has(p),decode:decodeText,embeddedProbe})};
    }
    catch{return {ok:false,code:'audit-failed'};}finally{subtitleAuditBusy=false;}
  });
  ipcMain.handle('vp:sub-save-synced',(e,video,text,language)=>trusted(e)?saveDownloaded(e,video,{ext:'srt',text},language,true):{ok:false,code:'denied'});
  ipcMain.handle('vp:sub-website',async(e,id)=>{
    const url=trusted(e)&&website(id);if(!url)return false;
    try{await shell.openExternal(url);return true;}catch{return false;}
  });
  let subtitleImportBusy=false;
  ipcMain.handle('vp:sub-import-beside',async(e,video,language)=>{
    if(!trusted(e)||sidecarBusy||subtitleImportBusy)return {ok:false,code:'denied-or-busy'};
    const p=allowedFile(video,new Set(VIDEO_EXTS));if(!p||!approved.has(p))return {ok:false,code:'video-not-approved'};
    subtitleImportBusy=true;
    try{
      const pick=await dialog.showOpenDialog(getMainWin(),{defaultPath:app.getPath('downloads'),properties:['openFile'],filters:[{name:'Subtitles / ZIP / RAR (7-Zip required)',extensions:['srt','vtt','ass','ssa','zip','rar']}]});
      if(pick.canceled||!trusted(e))return {ok:false,code:'cancelled'};
      const f=allowedFile(pick.filePaths[0],new Set(['srt','vtt','ass','ssa','zip','rar']));
      if(!f)return {ok:false,code:'invalid-subtitle'};
      let sub;
      if(['zip','rar'].includes(extOf(f))){
        const fd=await fs.promises.open(f,'r');
        let data;
        try{const st=await fd.stat();if(st.size>require('./subtitle-archive.js').MAX_ARCHIVE)return {ok:false,code:'archive-size'};data=Buffer.alloc(st.size);let offset=0;while(offset<data.length){const rr=await fd.read(data,offset,data.length-offset,offset);if(!rr.bytesRead)return {ok:false,code:'archive-read-failed'};offset+=rr.bytesRead;}}finally{await fd.close();}
        if(extOf(f)==='rar'){
          const allow=()=>trusted(e)&&approved.has(p)&&allowedFile(p,new Set(VIDEO_EXTS))===p;
          const answer=await dialog.showMessageBox(getMainWin(),{type:'question',buttons:['Cancel / Ακύρωση','Use installed 7-Zip / Χρήση 7-Zip'],defaultId:0,cancelId:0,message:'Read this RAR using installed 7-Zip?',detail:'Requires 7-Zip 25.01 or newer. Only a selected text subtitle is read to memory. This uses a native archive parser, not a sandbox.'});
          if(answer.response!==1||!allow())return {ok:false,code:'cancelled'};
          const tool=await resolve7Zip();if(!tool)return {ok:false,code:'7zip-unavailable-or-outdated'};
          const result=await withRar({archive:data,exe:tool.exe,decode:decodeText,approved:allow,choose:async candidates=>{
            const sorted=candidates.map((x,i)=>({i,name:x.name,score:VP.releaseScore(p,x.name)})).sort((a,b)=>b.score-a.score);
            const choice=await dialog.showMessageBox(getMainWin(),{type:'question',message:'Select RAR subtitle for '+path.basename(p),detail:'Verify episode and release before saving.',buttons:['Cancel / Ακύρωση',...sorted.map(x=>x.name.slice(0,100))],defaultId:0,cancelId:0,noLink:true});
            return choice.response>0?sorted[choice.response-1]?.i:-1;
          }});
          if(!result.ok)return result;sub=result.subtitle;
        }else{
        const candidates=zipSubtitles(data,decodeText).map(x=>({...x,score:VP.releaseScore(p,x.name)})).sort((a,b)=>b.score-a.score);
        if(!candidates.length)return {ok:false,code:'no-subtitles-in-zip'};
        if(candidates.length>8)return {ok:false,code:'too-many-subtitles-extract-manually'};
        // Never silently choose from an archive of multiple episodes/releases.
        if(candidates.length>1||candidates[0].score<0){
          const buttons=['Cancel / Ακύρωση',...candidates.map(x=>x.name.slice(0,100))];
          const choice=await dialog.showMessageBox(getMainWin(),{type:'question',message:'Select subtitle for '+path.basename(p),detail:'Verify episode and release before saving.',buttons,defaultId:0,cancelId:0,noLink:true});
          if(!choice.response||!trusted(e))return {ok:false,code:'cancelled'};
          sub=candidates[choice.response-1];
        }else sub=candidates[0];
        }
      }else sub=readSubtitle(f);
      if(!sub)return {ok:false,code:'invalid-subtitle'};
      const saved=await saveDownloaded(e,p,sub,language);
      if(!saved.ok)return {ok:false,code:saved.code};
      return {ok:true,subtitle:sub,saved};
    }catch{return {ok:false,code:'invalid-or-unsupported-archive-or-subtitle'};}
    finally{subtitleImportBusy=false;}
  });
  ipcMain.handle('vp:sub-download',async(e,selection,video,save,providerId)=>{
    if(!trusted(e))return {ok:false,code:'denied'};
    if(batchState?.running||providerBusy)return {ok:false,code:'busy'};
    const row=providerResults.get(selection);
    if(!row||!(providerId==='both'||providerId===row.provider))return {ok:false,code:'not-in-results'};
    const p=save===true?allowedFile(video,new Set(VIDEO_EXTS)):null;
    const provider=providerFor(row.provider);if(!provider)return {ok:false,code:'bad-provider'};
    providerBusy=true;
    try{
      const result=await provider.download(row.id);
      if(!result.ok||!trusted(e))return !trusted(e)?{ok:false,code:'denied'}:result;
      if(save===true)result.saved=await saveDownloaded(e,p,result.subtitle,result.language);
      return result;
    }finally{providerBusy=false;}
  });
  ipcMain.handle('vp:sub-disconnect',(e,id)=>{
    if(!trusted(e)||batchState?.running||providerBusy)return false;
    providerResults.clear();
    if(id==='both'){const a=subtitleProvider.clear(),b=subdlProvider.clear();return a&&b;}
    return providerFor(id)?.clear()===true;
  });
  ipcMain.handle('vp:sub-batch-status',e=>trusted(e)&&batchState?{...batchState,rows:batchState.rows.slice()}:null);
  ipcMain.handle('vp:sub-batch-cancel',e=>{if(!trusted(e)||!batchState?.running)return false;batchState.cancelled=true;return true;});
  ipcMain.handle('vp:sub-batch-start',async(e,req)=>{
    if(!trusted(e)||batchState?.running||providerBusy||!req||!Array.isArray(req.videos)||req.videos.length>2000||req.videos.some(x=>typeof x!=='string'||x.length>32767))return {ok:false,code:'denied-or-busy'};
    const provider=providerFor(req.provider);if(!provider)return {ok:false,code:'bad-provider'};
    const exts=new Set(VIDEO_EXTS),isApproved=p=>trusted(e)&&allowedFile(p,exts)===p&&approved.has(p);
    const anchor=allowedFile(req.anchor,exts);if(!anchor||!isApproved(anchor))return {ok:false,code:'video-not-approved'};
    const plan=seasonPlan([...new Set(req.videos.map(x=>allowedFile(x,exts)).filter(p=>p&&isApproved(p)))],anchor);
    const page=seasonPage(plan,req.offset??0);if(!page)return {ok:false,code:'no-episodes-at-offset'};
    const files=page.files;
    providerResults.clear();
    const autoSave=req.autoSave===true&&req.provider==='opensubtitles'&&req.hashEnabled===true;
    const state={running:true,cancelled:false,rows:[],done:0,total:files.length,offset:page.offset,seasonTotal:page.total,truncated:page.next!==null,nextOffset:page.next,stopped:null};
    batchState=state;
    try{
      const answer=await dialog.showMessageBox(getMainWin(),{type:'question',buttons:['Cancel / Ακύρωση','Start / Έναρξη'],defaultId:0,cancelId:0,message:'Search Greek subtitles for up to '+state.total+' episodes?',detail:'Sends episode titles'+(req.hashEnabled===true&&req.provider==='opensubtitles'?' and optional movie hashes':'')+' to the selected provider. '+(autoSave?'Only a single exact hash match can be downloaded and saved beside its video.':'Search only; review matches manually.')});
      if(answer.response!==1||!trusted(e)||state.cancelled){state.stopped='cancelled';return {ok:false,code:'cancelled'};}
      const audit=async p=>{
        const out=await auditSubtitles({videos:[p],extensions:exts,approved:isApproved,decode:decodeText});
        return out.rows[0]?.status||'incomplete';
      };
      const result=await runSeasonBatch({files,provider,providerId:req.provider,credentials:{apiKey:req.apiKey,username:req.username,password:req.password},autoSave,hashEnabled:req.hashEnabled===true,approved:isApproved,audit,hash:movieHash,save:(p,sub,lang)=>saveDownloaded(e,p,sub,lang),cancelled:()=>state.cancelled||!trusted(e),progress:p=>Object.assign(state,p)});
      Object.assign(state,result,{done:result.rows.length,offset:page.offset,seasonTotal:page.total,truncated:page.next!==null,nextOffset:result.stopped?(page.offset+result.rows.length<page.total?page.offset+result.rows.length:null):page.next});
      return {ok:true,...result,offset:state.offset,seasonTotal:state.seasonTotal,truncated:state.truncated,nextOffset:state.nextOffset};
    }catch{state.stopped='batch-failed';return {ok:false,code:'batch-failed'};}
    finally{state.running=false;}
  });
  let embeddedBusy=false;
  ipcMain.handle('vp:chapters',async(e,file)=>{
    const p=allowedFile(file,new Set(['mkv']));if(!trusted(e)||embeddedBusy||!p||!approved.has(p))return {ok:false};
    embeddedBusy=true;try{const exe=await resolveProbe(await resolveFfmpegPath());if(!exe||!trusted(e)||!approved.has(p))return {ok:false};
      const chapters=await require('./subtitle-probe').probeChapters(exe,p);return trusted(e)&&chapters!==null?{ok:true,chapters}:{ok:false};
    }catch{return {ok:false};}finally{embeddedBusy=false;}
  });
  ipcMain.handle('vp:clipboard-url',e=>{if(!trusted(e))return null;try{return VP.clipboardUrl(clipboard.readText());}catch{return null;}});
  ipcMain.handle('vp:copy-path',(e,p)=>{if(!trusted(e))return false;const file=allowedFile(p,PLAY_EXTS),value=file&&approved.has(file)?file:VP.clipboardUrl(p);if(!value)return false;try{clipboard.writeText(value);return true;}catch{return false;}});
  ipcMain.handle('vp:reveal',(e,p)=>{if(!trusted(e))return false;const file=allowedFile(p,PLAY_EXTS);if(!file||!approved.has(file))return false;try{shell.showItemInFolder(file);return true;}catch{return false;}});
  ipcMain.handle('vp:copy-frame',(e,bytes)=>{
    if(!trusted(e)||!(bytes instanceof ArrayBuffer||ArrayBuffer.isView(bytes))||!bytes.byteLength||bytes.byteLength>64*1024*1024)return false;
    try{const b=bytes instanceof ArrayBuffer?Buffer.from(bytes):Buffer.from(bytes.buffer,bytes.byteOffset,bytes.byteLength);
      if(b.length<33||!b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||b.toString('ascii',12,16)!=='IHDR')return false;
      const w=b.readUInt32BE(16),h=b.readUInt32BE(20);if(!w||!h||w*h>16000000)return false;
      const image=nativeImage.createFromBuffer(b);if(image.isEmpty())return false;clipboard.writeImage(image);return true;
    }catch{return false;}
  });
  ipcMain.handle('vp:sub-embedded-list',async(e,video)=>{
    const p=allowedFile(video,embeddedExtensions());
    if(!trusted(e)||embeddedBusy||!p||!approved.has(p))return {ok:false,code:'denied-or-busy'};
    embeddedBusy=true;
    try{const exe=await resolveProbe(await resolveFfmpegPath());
      if(!exe||!trusted(e)||!approved.has(p))return {ok:false,code:'ffprobe-unavailable'};
      const tracks=await probeEmbedded(exe,p);
      return tracks?{ok:true,tracks:tracks.map(t=>({...t,extractable:canExtract(t)}))}:{ok:false,code:'probe-failed'};
    }catch{return {ok:false,code:'probe-failed'};}finally{embeddedBusy=false;}
  });
  ipcMain.handle('vp:sub-embedded-extract',async(e,video,index,save)=>{
    const p=allowedFile(video,embeddedExtensions());
    if(!trusted(e)||embeddedBusy||!p||!approved.has(p)||!Number.isSafeInteger(index)||index<0||index>65535)return {ok:false,code:'denied-or-busy'};
    embeddedBusy=true;
    try{
      const ff=await resolveFfmpegPath(),exe=await resolveProbe(ff);
      if(!exe||!trusted(e)||!approved.has(p))return {ok:false,code:'ffprobe-unavailable'};
      const tracks=await probeEmbedded(exe,p),track=tracks?.find(t=>t.index===index);
      if(!canExtract(track)||!trusted(e)||!approved.has(p)||allowedFile(p,embeddedExtensions())!==p)return {ok:false,code:'unsupported-track'};
      const subtitle=await extractEmbedded(ff,p,track);
      if(!subtitle||!trusted(e))return {ok:false,code:'extract-failed'};
      const saved=save===true?await saveDownloaded(e,p,subtitle,track.language):null;
      return {ok:true,subtitle,saved};
    }catch{return {ok:false,code:'extract-failed'};}finally{embeddedBusy=false;}
  });
  let autoSyncBusy=false,autoSyncWorker=null,autoSyncCancelled=false,autoSyncFlag=null;
  const cancelAutoSync=()=>{autoSyncCancelled=true;if(autoSyncFlag)Atomics.store(autoSyncFlag,0,1);try{autoSyncWorker?.postMessage('cancel');}catch{}};
  app.once('before-quit',()=>{cancelAutoSync();if(batchState?.running)batchState.cancelled=true;});
  ipcMain.handle('vp:sub-autosync-cancel',e=>{if(!trusted(e)||!autoSyncBusy)return false;cancelAutoSync();return true;});
  ipcMain.handle('vp:sub-autosync',async(e,req)=>{
    if(!trusted(e)||autoSyncBusy||!req||!Array.isArray(req.cues)||req.cues.length>20000)return {ok:false,code:'denied-or-busy'};
    const p=allowedFile(req.path,PLAY_EXTS);
    if(!p||!approved.has(p))return {ok:false,code:'denied'};
    const audioIndex=req.audioIndex??0;if(!Number.isInteger(audioIndex)||audioIndex<0||audioIndex>63)return {ok:false,code:'bad-audio-index'};
    autoSyncBusy=true;autoSyncCancelled=false;autoSyncFlag=new Int32Array(new SharedArrayBuffer(4));
    try{
      const ff=await resolveFfmpegPath();
      if(!ff||!trusted(e))return {ok:false,code:'no-ffmpeg'};
      if(autoSyncCancelled)return {ok:false,code:'cancelled'};
      const cues=req.cues.map(c=>({start:c?.start,end:c?.end})).filter(c=>Number.isFinite(c.start)&&Number.isFinite(c.end));
      const {Worker}=require('node:worker_threads');
      return await new Promise(resolve=>{
        const workerPath=app.isPackaged?path.join(process.resourcesPath,'app.asar.unpacked','subtitle-sync-worker.js'):path.join(__dirname,'subtitle-sync-worker.js');
        const worker=new Worker(workerPath,{workerData:{ffmpeg:ff,file:p,cues,audioIndex,seconds:1800,cancelFlag:autoSyncFlag.buffer}});autoSyncWorker=worker;
        let result=null,finished=false;
        const finish=r=>{if(finished)return;finished=true;clearTimeout(timer);autoSyncWorker=null;resolve(autoSyncCancelled&&r?.code!=='audio-stop-unconfirmed'?{ok:false,code:'cancelled'}:r);};
        const timer=setTimeout(cancelAutoSync,125000);
        worker.once('message',r=>{result=r;});worker.once('error',()=>finish({ok:false,code:'worker-error'}));worker.once('exit',()=>finish(result||{ok:false,code:'worker-exited'}));
      });
    }catch{return {ok:false,code:'audio-analysis-failed'};}finally{autoSyncBusy=false;autoSyncWorker=null;autoSyncFlag=null;}
  });
  let subtitleSaveBusy=false;
  ipcMain.handle('vp:save-sub',async(e,req)=>{
    if(!trusted(e)||subtitleSaveBusy||!req||!['srt','vtt'].includes(req.format)||typeof req.text!=='string'||!req.text.trim()||Buffer.byteLength(req.text,'utf8')>MAX_SUB_BYTES)return {ok:false};
    const name=typeof req.name==='string'?req.name.replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').replace(/\.[^.]+$/,'').slice(0,100):'subtitle';
    subtitleSaveBusy=true;
    try{
      const r=await dialog.showSaveDialog(getMainWin(),{defaultPath:(name||'subtitle')+'-synced.'+req.format,filters:[{name:req.format.toUpperCase(),extensions:[req.format]}]});
      if(r.canceled||!r.filePath)return {ok:false,canceled:true};
      const parent=require('./local-media-policy').localDirectory(path.dirname(r.filePath));
      if(!parent||path.extname(r.filePath).toLowerCase()!=='.'+req.format)return {ok:false};
      const target=path.join(parent,path.basename(r.filePath));
      // Never overwrite an original subtitle, even after the OS save prompt.
      await fs.promises.writeFile(target,req.text,{encoding:'utf8',flag:'wx'});
      return {ok:true};
    }catch(_){return {ok:false};}finally{subtitleSaveBusy=false;}
  });
  ipcMain.handle('vp:exists', (e, list) => (trusted(e) && Array.isArray(list) ? list.slice(0, 500).map(p=>{const f=allowedFile(p,PLAY_EXTS);return !!f&&approved.has(f);}) : []));

  /* ---------------- photo editor ---------------- */
  const imageGrants=new Set();
  const imageTypes=new Set(IMG_EXTS);
  function approveImage(p){const f=allowedFile(p,imageTypes);if(!f)return null;if(!imageGrants.has(f)&&imageGrants.size>=128)imageGrants.delete(imageGrants.values().next().value);imageGrants.add(f);return f;}
  let imageReadBusy=false,imageSaveBusy=false,imagePickBusy=false,thumbnailBusy=false,photoBatch=null;
  const galleryGrants=new Set();
  const captureDates=new Map(); // tiny per-read grants, never source images or paths
  function issueCaptureDate(bytes){
    const metadata=require('./photo-metadata'),captureDate=metadata.captureDate(bytes),colorProfile=metadata.inspectColorProfile(bytes);
    let captureToken=null;
    if(captureDate){captureToken=randomBytes(16).toString('hex');if(captureDates.size>=8)captureDates.delete(captureDates.keys().next().value);captureDates.set(captureToken,captureDate);}
    return {captureDate,captureToken,colorProfile};
  }
  ipcMain.handle('photo:pick', async (e) => {
    if (!trusted(e)||imagePickBusy) return null;
    imagePickBusy=true;
    try{
      const r = await dialog.showOpenDialog(getMainWin(), { properties: ['openFile'], filters: [{ name: 'Images', extensions: IMG_EXTS }] });
      return r.canceled||!trusted(e)?null:approveImage(r.filePaths[0]);
    }finally{imagePickBusy=false;}
  });
  // Multi-select is an explicit OS grant; do not enumerate neighboring files.
  function approveGallery(paths,keep=false){
    const P=require('./renderer/photolib'),rows=[],seen=new Set();
    if(!Array.isArray(paths))return [];
    for(const candidate of paths.slice(0,P.GALLERY_LIMIT)){
      const f=allowedFile(candidate,imageTypes);if(!f||seen.has(f.toLowerCase()))continue;
      let ratingKey=null;
      try{
        const st=fs.statSync(f);
        if(st.isFile())ratingKey=createHash('sha256').update(JSON.stringify([f.toLowerCase(),st.dev,st.ino,st.birthtimeMs])).digest('hex');
      }catch{}
      seen.add(f.toLowerCase());rows.push({path:approveImage(f),name:path.basename(f),ratingKey});
    }
    photoBatch=null;if(!keep)galleryGrants.clear();
    // added photos join the ones already approved, within the same limit
    return rows.filter(row=>{if(!galleryGrants.has(row.path)&&galleryGrants.size>=P.GALLERY_LIMIT)return false;galleryGrants.add(row.path);return true;});
  }
  // Scan only the explicitly selected folder's direct children. A bounded
  // directory iterator avoids loading an arbitrarily large listing into RAM.
  async function scanGalleryFolder(value){
    const root=localDirectory(value);if(!root)return null;
    const P=require('./renderer/photolib'),candidates=[];let examined=0,limited=false;
    try{
      const directory=await fs.promises.opendir(root);
      for await(const entry of directory){
        if(++examined>2048){limited=true;break;}
        if(!entry.isFile()||entry.isSymbolicLink()||!imageTypes.has(extOf(entry.name)))continue;
        candidates.push(entry.name);
      }
      candidates.sort((a,b)=>a.localeCompare(b,undefined,{numeric:true,sensitivity:'base'}));
      const paths=[];
      for(const name of candidates){
        if(localDirectory(root)!==root)return null;
        const f=allowedFile(path.join(root,name),imageTypes);
        if(!f||path.dirname(f).toLowerCase()!==root.toLowerCase())continue;
        if(paths.length>=P.GALLERY_LIMIT){limited=true;break;}
        paths.push(f);
      }
      return {paths,limited};
    }catch{return null;}
  }
  ipcMain.handle('photo:gallery-pick',async(e,mode='files')=>{
    if(!trusted(e)||imagePickBusy||!['files','folder','add'].includes(mode))return null;
    imagePickBusy=true;
    try{
      const r=await dialog.showOpenDialog(getMainWin(),mode==='folder'?{properties:['openDirectory']}:{properties:['openFile','multiSelections'],filters:[{name:'Images',extensions:IMG_EXTS}]});
      if(r.canceled||!trusted(e))return null;
      if(mode==='folder'){
        const result=await scanGalleryFolder(r.filePaths[0]);if(!result||!trusted(e))return null;
        return {rows:approveGallery(result.paths),limited:result.limited,folder:true};
      }
      return {rows:approveGallery(r.filePaths,mode==='add'),limited:r.filePaths.length>require('./renderer/photolib').GALLERY_LIMIT,folder:false};
    }finally{imagePickBusy=false;}
  });
  ipcMain.handle('photo:gallery-clear',e=>{if(!trusted(e))return false;photoBatch=null;galleryGrants.clear();return true;});
  // NativeImage remains the PNG/JPEG path. Static WebP/BMP/GIF/AVIF use the existing
  // renderer Chromium bitmap decoder, with the same bounded header/file gate.
  ipcMain.handle('photo:thumbnail',async(e,p,knownVersion)=>{
    if(!trusted(e)||thumbnailBusy||imageReadBusy)return null;
    const f=allowedFile(p,imageTypes);
    if(!f||!galleryGrants.has(f)||!imageTypes.has(extOf(f)))return null;
    thumbnailBusy=true;let handle;
    try{
      handle=await fs.promises.open(f,'r');const st=await handle.stat();
      if(!st.isFile()||st.size<16||st.size>8*1024*1024)return null;
      const version=[st.dev,st.ino,st.size,st.mtimeMs,st.ctimeMs].join(':');
      const versioned=typeof knownVersion==='string'&&knownVersion.length<=160;
      if(versioned&&knownVersion===version&&trusted(e)&&galleryGrants.has(f))return {version,unchanged:true};
      const deliver=payload=>versioned?{version,payload}:payload;
      const header=Buffer.alloc(Math.min(st.size,1024*1024)),n=(await handle.read(header,0,header.length,0)).bytesRead;
      const h=header.subarray(0,n),P=require('./renderer/photolib'),ext=extOf(f),tiff=['tif','tiff'].includes(ext),d=tiff?P.tiffImportSize(h):P.thumbnailHeader(h,ext);
      if(!d||d.width*d.height>8e6||Math.max(d.width,d.height)>8192)return null;
      const bytes=Buffer.alloc(st.size);let offset=0;
      while(offset<bytes.length){const r=await handle.read(bytes,offset,bytes.length-offset,offset);if(!r.bytesRead)return null;offset+=r.bytesRead;}
      const after=await handle.stat();
      if(after.size!==st.size||after.mtimeMs!==st.mtimeMs||after.ctimeMs!==st.ctimeMs||!trusted(e)||!galleryGrants.has(f))return null;
      // Recheck the actual bytes, not just the preceding header read.
      const actual=tiff?P.tiffImportSize(bytes.subarray(0,1024*1024)):P.thumbnailHeader(bytes.subarray(0,1024*1024),ext);
      if(!actual||actual.kind!==d.kind||actual.width!==d.width||actual.height!==d.height||!bytes.subarray(0,n).equals(h))return null;
      if(!tiff&&!P.thumbnailPayloadAllowed(bytes,ext))return null;
      if(['webp','bmp','gif','avif'].includes(d.kind))return deliver({kind:d.kind,bytes:Uint8Array.from(bytes).buffer});
      const decoded=tiff?await decodeTiffImport(bytes,d):null;
      if(tiff&&(!decoded?.bytes||!trusted(e)||closing||!galleryGrants.has(f)))return null;
      const image=nativeImage.createFromBuffer(tiff?Buffer.from(decoded.bytes):bytes);if(image.isEmpty())return null;
      const size=image.getSize();if(size.width*size.height>8e6)return null;
      const ratio=Math.min(1,128/Math.max(size.width,size.height)),thumb=image.resize({width:Math.max(1,Math.round(size.width*ratio)),height:Math.max(1,Math.round(size.height*ratio)),quality:'good'}).toPNG();
      return thumb.length<=128*1024?deliver('data:image/png;base64,'+thumb.toString('base64')):null;
    }catch{return null;}finally{try{if(handle)await handle.close();}catch{}thumbnailBusy=false;}
  });
  // Browser-authorized dropped File: accept only its bounded header bytes,
  // never a path or a filesystem grant. Use the same date parser/token store.
  ipcMain.handle('photo:date-from-blob',(e,bytes)=>{
    if(!trusted(e)||!(bytes instanceof ArrayBuffer||ArrayBuffer.isView(bytes))||!bytes.byteLength||bytes.byteLength>1024*1024)return null;
    const header=bytes instanceof ArrayBuffer?Buffer.from(bytes):Buffer.from(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    return issueCaptureDate(header);
  });
  // Decode only the already-granted bytes using the suite's existing FFmpeg
  // resolver, cancellable subprocess manager and owned scratch directory.
  async function decodeTiffImport(bytes,dimensions){
    const P=require('./renderer/photolib');
    if(!dimensions||bytes.byteLength>64*1024*1024)return {error:'unsupported'};
    const ff=await resolveFfmpegPath();if(!ff)return {error:'no-ffmpeg'};
    const scratch=require('./resource-diagnostics').createScratch('opsis-tiff-import-');
    try{
      const input=path.join(scratch.dir,'source.tiff'),output=path.join(scratch.dir,'decoded.png'),max=64*1024*1024;
      await fs.promises.writeFile(input,bytes,{flag:'wx',mode:0o600});
      const r=await require('./conv-engine').runFfmpeg(ff,['-hide_banner','-v','error','-max_alloc','134217728','-protocol_whitelist','file','-threads','1','-max_pixels','16000000','-f','tiff_pipe','-i',input,'-map','0:v:0','-frames:v','1','-an','-sn','-dn','-map_metadata','-1','-c:v','png','-pix_fmt','rgb24','-threads','1','-fs',String(max),'-f','image2',output],{timeoutMs:20000}).promise;
      if(r.code!==0)return {error:'unsupported'};
      const st=fs.lstatSync(output);if(!st.isFile()||st.size<24||st.size>=max)return {error:'unsupported'};
      const png=await fs.promises.readFile(output),d=P.headerSize(png.subarray(0,1024*1024));
      if(!png.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))||!d||d.width!==dimensions.width||d.height!==dimensions.height)return {error:'unsupported'};
      return {bytes:Uint8Array.from(png).buffer};
    }catch{return {error:'unsupported'};}finally{scratch.release();}
  }
  // A dropped browser File supplies bytes, never a pathname or a new disk grant.
  ipcMain.handle('photo:decode-tiff-blob',async(e,bytes)=>{
    if(!trusted(e)||imageReadBusy||thumbnailBusy||!(bytes instanceof ArrayBuffer||ArrayBuffer.isView(bytes)))return null;
    if(!bytes.byteLength||bytes.byteLength>64*1024*1024)return {error:'too-large'};
    const view=bytes instanceof ArrayBuffer?new Uint8Array(bytes):new Uint8Array(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    const dimensions=require('./renderer/photolib').tiffImportSize(view.subarray(0,1024*1024));
    if(!dimensions)return {error:'unsupported'};
    imageReadBusy=true;
    try{
      const decoded=await decodeTiffImport(view,dimensions);
      return trusted(e)?decoded:null;
    }finally{imageReadBusy=false;}
  });
  async function readPhoto(e, p, batchToken=null) {
    if (!trusted(e) || imageReadBusy) return null;
    const f=allowedFile(p,imageTypes);
    if(!f||(!imageGrants.has(f)&&!galleryGrants.has(f)))return null;
    const tiff=['tif','tiff'].includes(extOf(f));
    if(batchToken!==null&&(!photoBatch||photoBatch.token!==batchToken||photoBatch.owner!==e.sender.id||!photoBatch.sources.has(f)||!galleryGrants.has(f)))return null;
    imageReadBusy=true;let handle;
    try{
      handle=await fs.promises.open(f,'r');
      const st=await handle.stat();
      if(!st.isFile()||st.size>MAX_IMAGE_BYTES||((batchToken!==null||tiff)&&st.size>64*1024*1024))return {error:'too-large'};
      const header=Buffer.alloc(Math.min(st.size,1024*1024));const n=(await handle.read(header,0,header.length,0)).bytesRead;
      const P=require('./renderer/photolib');const dimensions=tiff?P.tiffImportSize(header.subarray(0,n)):P.headerSize(header.subarray(0,n));
      if(tiff&&!dimensions)return {error:'unsupported'};
      if(dimensions&&!P.validImageSize(dimensions.width,dimensions.height))return {error:'too-large'};
      if(batchToken!==null&&(!dimensions||!P.batchInputAllowed(dimensions.width,dimensions.height,st.size)))return {error:'too-large'};
      if(closing)return null;
      const bytes=new ArrayBuffer(st.size),b=new Uint8Array(bytes);
      let offset=0;
      while(offset<b.length){const r=await handle.read(b,offset,b.length-offset,offset);if(!r.bytesRead)return null;offset+=r.bytesRead;}
      const after=await handle.stat();if(after.size!==st.size||after.mtimeMs!==st.mtimeMs||after.ctimeMs!==st.ctimeMs)return null;
      // The buffer is already allocated for the renderer. The Buffer view
      // does not duplicate it; WebP can have EXIF after compressed pixels.
      const stillGranted=()=>trusted(e)&&!closing&&(batchToken===null?(imageGrants.has(f)||galleryGrants.has(f)):(photoBatch?.token===batchToken&&photoBatch.owner===e.sender.id&&photoBatch.sources.has(f)&&galleryGrants.has(f)));
      const sourceKey=batchToken===null?createHash('sha256').update(JSON.stringify([process.platform==='win32'?f.toLowerCase():f,st.dev,st.ino,st.birthtimeMs])).update(Buffer.from(bytes)).digest('hex'):null;
      if(batchToken!==null||tiff){
        if(!stillGranted()||!Buffer.from(bytes,0,n).equals(header.subarray(0,n)))return null;
        const kind=extOf(f);
        if(['gif','avif'].includes(kind)&&!P.thumbnailPayloadAllowed(Buffer.from(bytes),kind))return {error:'unsupported'};
        // Numbered copies must keep original compressed TIFF bytes, not PNG.
        if(tiff&&!(batchToken!==null&&photoBatch.format==='copy')){
          const decoded=await decodeTiffImport(new Uint8Array(bytes),dimensions);
          if(!stillGranted())return null;
          return decoded.error?decoded:{name:path.basename(f),bytes:decoded.bytes,importedFormat:'TIFF',...(sourceKey?{sourceKey}:{})};
        }
        return {name:path.basename(f),bytes}; // no editor capture-date token eviction
      }
      if(!stillGranted())return null;
      return {name:path.basename(f),bytes,sourceKey,created:Math.min(st.birthtimeMs||st.mtimeMs,st.mtimeMs),...issueCaptureDate(Buffer.from(bytes))};
    }catch(_){return null;}finally{try{if(handle)await handle.close();}catch{}imageReadBusy=false;}
  }
  ipcMain.handle('photo:read',(e,p,token=null)=>trusted(e)?readPhoto(e,p,token):null);
  // A single atomic new-file-only writer for individual and batch exports.
  async function writePhotoNew(e,parent,leaf,format,bytes,stillAllowed=()=>true){
    let tmp=null;
    try{
      if(!trusted(e)||!stillAllowed()||localDirectory(parent)!==parent||!leaf||/[\\/:*?"<>|\0-\x1f]/.test(leaf))return {ok:false};
      const output=path.join(parent,leaf),ext=format==='copy'?extOf(leaf):format==='pdf'?'pdf':format==='collage'?'opsis-collage':SAVE_FORMATS[format][0];
      if(format==='copy'&&!imageTypes.has(ext))return {ok:false};
      try{await fs.promises.lstat(output);return {ok:false,code:'exists'};}catch(err){if(err.code!=='ENOENT')throw err;}
      const scratch=path.join(parent,'.opsis-photo-'+randomBytes(16).toString('hex')+'.'+ext);
      const handle=await fs.promises.open(scratch,'wx',0o600);tmp=scratch;
      try{await handle.writeFile(bytes);}finally{await handle.close();}
      if(!trusted(e)||!stillAllowed()||localDirectory(parent)!==parent)return {ok:false,canceled:true};
      try{await fs.promises.link(tmp,output);}catch(err){if(err.code==='EEXIST')return {ok:false,code:'exists'};throw err;}
      return {ok:true,file:output};
    }catch{return {ok:false};}finally{if(tmp)await fs.promises.unlink(tmp).catch(()=>{});}
  }
  function photoExportBase(value){
    return String(value||'photo').replace(/[\\/:*?"<>|\0-\x1f]/g,'_').replace(/\.[A-Za-z0-9]{1,5}$/,'').slice(0,120)||'photo';
  }
  function batchSources(paths){
    if(!Array.isArray(paths)||!paths.length||paths.length>require('./renderer/photolib').GALLERY_LIMIT)return null;
    const sources=new Set();
    for(const p of paths){
      const f=allowedFile(p,imageTypes);
      if(!f||!galleryGrants.has(f)||sources.has(f))return null;
      sources.add(f);
    }
    return sources;
  }
  function createPhotoBatch(e,parent,paths,format,prefix=null){
    const sources=batchSources(paths),root=localDirectory(parent);
    const copy=format==='copy',P=require('./renderer/photolib');
    if(!trusted(e)||photoBatch||!root||!sources||!(copy?P.batchCopyName(prefix,'a.png',0):Object.hasOwn(SAVE_FORMATS,format)))return null;
    const token=randomBytes(16).toString('hex');
    photoBatch={token,owner:e.sender.id,parent:root,sources,format,copyNames:copy?new Map([...sources].map((f,i)=>[f,P.batchCopyName(prefix,path.basename(f),i)])):null};
    return token;
  }
  ipcMain.handle('photo:batch-begin',async(e,paths,format,prefix=null)=>{
    if(!trusted(e)||imagePickBusy||imageSaveBusy||photoBatch||!batchSources(paths)||!(format==='copy'?require('./renderer/photolib').batchCopyName(prefix,'a.png',0):Object.hasOwn(SAVE_FORMATS,format)))return null;
    imagePickBusy=true;
    try{
      const r=await dialog.showOpenDialog(getMainWin(),{properties:['openDirectory'],title:'Batch export folder / Φάκελος μαζικής εξαγωγής'});
      return r.canceled?null:createPhotoBatch(e,r.filePaths[0],paths,format,prefix);
    }finally{imagePickBusy=false;}
  });
  ipcMain.handle('photo:batch-end',(e,token)=>{
    if(!trusted(e)||!photoBatch||photoBatch.token!==token||photoBatch.owner!==e.sender.id)return false;
    photoBatch=null;return true;
  });
  ipcMain.handle('photo:batch-copy',async(e,token,source)=>{
    const b=photoBatch;
    if(!trusted(e)||imageSaveBusy||!b||b.format!=='copy'||b.token!==token||b.owner!==e.sender.id||!b.sources.has(source)||!galleryGrants.has(source))return {ok:false};
    const leaf=b.copyNames.get(source);if(!leaf)return {ok:false};
    imageSaveBusy=true;
    try{
      const r=await readPhoto(e,source,token);
      if(!r?.bytes||r.error||photoBatch!==b||!galleryGrants.has(source))return {ok:false,canceled:photoBatch!==b};
      b.sources.delete(source);
      return await writePhotoNew(e,b.parent,leaf,'copy',Buffer.from(r.bytes),()=>photoBatch===b&&galleryGrants.has(source));
    }finally{imageSaveBusy=false;}
  });
  ipcMain.handle('photo:batch-write',async(e,req)=>{
    const b=photoBatch;
    if(!trusted(e)||imageSaveBusy||!b||b.format==='copy'||!req||req.token!==b.token||e.sender.id!==b.owner||
       !b.sources.has(req.source)||!galleryGrants.has(req.source)||
       allowedFile(req.source,imageTypes)!==req.source||!(req.bytes instanceof ArrayBuffer||ArrayBuffer.isView(req.bytes))||
       !req.bytes.byteLength||req.bytes.byteLength>MAX_SAVE_BYTES)return {ok:false};
    const bytes=req.bytes instanceof ArrayBuffer?Buffer.from(req.bytes):Buffer.from(req.bytes.buffer,req.bytes.byteOffset,req.bytes.byteLength);
    const ext=SAVE_FORMATS[b.format][0],P=require('./renderer/photolib'),d=P.headerSize(bytes.subarray(0,1024*1024));
    const signature=b.format==='png'?bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):b.format==='jpeg'?bytes[0]===255&&bytes[1]===216:bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP';
    if(!signature||!d||!P.validImageSize(d.width,d.height))return {ok:false};
    b.sources.delete(req.source);imageSaveBusy=true;
    try{return await writePhotoNew(e,b.parent,photoExportBase(path.basename(req.source))+'-edited.'+ext,b.format,bytes,()=>photoBatch===b&&galleryGrants.has(req.source));}
    finally{imageSaveBusy=false;}
  });
  // Print only a bounded JPEG into a separate sandboxed Chromium document.
  // Never load user-supplied URLs, HTML, paths, scripts or external resources.
  function pdfPageCount(pdf){
    if(!Buffer.isBuffer(pdf)||pdf.subarray(0,5).toString()!=='%PDF-')return 0;
    return (pdf.toString('latin1').match(/[/]Type\s*[/]Page\b/g)||[]).length;
  }
  const PrintDevices=require('./renderer/print-devices');
  // Two visible printer pickers can share one in-flight OS query. Results
  // are not cached across requests; a bounded wait protects the renderer.
  let printerDiscovery=null;
  ipcMain.handle('photo:printers',async(e)=>{
    const failure={ok:false,printers:[]};
    if(!trusted(e))return failure;
    if(!printerDiscovery){
      const owner=e.sender;
      let timer;
      const task=Promise.race([
        Promise.all([Promise.resolve().then(()=>owner.getPrintersAsync()),Promise.resolve().then(()=>getSystemDefaultPrinter()).catch(()=>null)])
          .then(([raw,defaultName])=>({ok:true,printers:PrintDevices.normalizePrinters(raw,defaultName)})).catch(()=>failure),
        new Promise(resolve=>{timer=setTimeout(()=>resolve(failure),10000);})
      ]).finally(()=>{clearTimeout(timer);if(printerDiscovery?.task===task)printerDiscovery=null;});
      printerDiscovery={owner,task};
    }
    const current=printerDiscovery;
    if(current.owner!==e.sender)return failure;
    const result=await current.task;
    return trusted(e)?result:failure;
  });
  async function createPhotoPdf(bytes,options={},print=false,testDevice=null,userJob=null){
    // Only the existing isolated native self-test may bypass the print dialog.
    if(testDevice!==null&&(!print||process.env.WAVEFRAME_SELFTEST!=='1'||process.platform!=='win32'||![process.env.OPSIS_R5_PRINT_QUEUE_PORTRAIT,process.env.OPSIS_R5_PRINT_QUEUE_LANDSCAPE].includes(testDevice)||!/^OPSIS-R5-PDF-[0-9]+-[0-9]+-(portrait|landscape)$/.test(testDevice)))return null;
    const P=require('./renderer/photolib');
    if(!Buffer.isBuffer(bytes)||bytes.length<4||bytes.length>8*1024*1024||bytes[0]!==255||bytes[1]!==216)return null;
    const d=P.headerSize(bytes.subarray(0,1024*1024));
    if(!d||!P.validImageSize(d.width,d.height)||Math.max(d.width,d.height)>4096)return null;
    // Leave 1 mm slack on each dimension for Chromium page rounding.
    const layout=P.pdfLayout(d.width,d.height,options);if(!layout)return null;
    const {landscape,width,height,margin,fit,contentWidth:wide,contentHeight:high}=layout;
    let win,timer,expire;
    // The deadline covers rendering and spooling, not the time the user reads our confirmation.
    const armDeadline=()=>{timer=setTimeout(expire,print?300000:30000);};
    try{
      win=new BrowserWindow({show:false,webPreferences:{contextIsolation:true,nodeIntegration:false,sandbox:true,webSecurity:true,partition:'opsis-photo-print'}});
      const wc=win.webContents;
      wc.setWindowOpenHandler(()=>({action:'deny'}));
      wc.on('will-navigate',e=>e.preventDefault());
      wc.on('will-redirect',e=>e.preventDefault());
      wc.on('will-attach-webview',e=>e.preventDefault());
      wc.session.setPermissionRequestHandler((_contents,_permission,done)=>done(false));
      wc.session.setPermissionCheckHandler(()=>false);
      const html='<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'"><style>@page{size:'+width+'mm '+height+'mm;margin:'+margin+'mm}html,body{margin:0;padding:0}body{width:'+wide+'mm;height:'+high+'mm;display:flex;align-items:center;justify-content:center}img{display:block;width:100%;height:100%;object-fit:'+fit+'}</style><img id="photo" alt="">';
      const work=async()=>{
        await win.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent(html));
        const source='data:image/jpeg;base64,'+bytes.toString('base64');
        const decoded=await wc.executeJavaScript("(async()=>{const i=document.getElementById('photo');i.src="+JSON.stringify(source)+";await i.decode();return [i.naturalWidth,i.naturalHeight]})()");
        if(!Array.isArray(decoded)||decoded[0]!==d.width||decoded[1]!==d.height)return null;
        if(print){
          const printers=PrintDevices.normalizePrinters(await wc.getPrintersAsync());
          if(!printers.length||testDevice!==null&&!printers.some(p=>p.name===testDevice))return {ok:false,code:'no-printer'};
          let chosen=testDevice,copies=1;
          if(userJob){
            if(!userJob.allowed())return {ok:false,canceled:true};
            if(userJob.device!==null){
              const match=PrintDevices.selection(userJob.device,printers);
              if(!match.ok)return {ok:false,code:'no-printer'};
              const p=printers.find(x=>x.name===match.device),l=require('./renderer/feature-guide').printerUi(userJob.lang);
              clearTimeout(timer);
              const r=await dialog.showMessageBox(getMainWin(),{type:'question',title:l.confirm,message:l.confirm,detail:p.displayName+(p.name!==p.displayName?'\n'+p.name:'')+'\n'+layout.paper+' · '+width+' × '+height+' mm\n'+l.copies+': '+userJob.copies,buttons:[l.cancel,l.print],defaultId:0,cancelId:0,noLink:true});
              armDeadline();
              if(r.response!==1||!userJob.allowed())return {ok:false,canceled:true};
              if(!PrintDevices.selection(match.device,PrintDevices.normalizePrinters(await wc.getPrintersAsync())).ok)return {ok:false,code:'no-printer'};
              if(!userJob.allowed())return {ok:false,canceled:true};
              chosen=match.device;copies=userJob.copies;
            }
          }
          const named=['A3','A4','A5','A6','Legal','Letter','Tabloid'].includes(layout.paper);
          const pageSize=named?layout.paper:{width:Math.round(Math.min(width,height)*1000),height:Math.round(Math.max(width,height)*1000)};
          const submitted=await new Promise(resolve=>wc.print({silent:chosen!==null,...(chosen!==null?{deviceName:chosen,copies}:{}),printBackground:true,landscape,pageSize,margins:{marginType:'none'}},(ok,reason)=>resolve({ok,canceled:!ok&&/cancel/i.test(reason||'')})));
          // A spool submission callback is not evidence that the file finished.
          // Keep the isolated test window alive until that exact PDF is complete.
          if(submitted.ok&&testDevice!==null){
            const orientation=testDevice.endsWith('-landscape')?'landscape':'portrait';
            const output=path.join(process.env.OPSIS_R5_PRINT_EVIDENCE,'microsoft-'+orientation+'.pdf');
            const deadline=Date.now()+90000;
            let previous=0;
            while(Date.now()<deadline){
              try{
                const stat=fs.statSync(output);
                if(stat.size>0&&stat.size<=MAX_SAVE_BYTES&&stat.size===previous){
                  const fd=fs.openSync(output,'r');
                  try{
                    const tail=Buffer.alloc(Math.min(stat.size,2048));fs.readSync(fd,tail,0,tail.length,stat.size-tail.length);
                    if(/%%EOF\s*$/.test(tail.toString('latin1')))return submitted;
                  }finally{fs.closeSync(fd);}
                }
                previous=stat.size;
              }catch{}
              await new Promise(resolve=>setTimeout(resolve,500));
            }
            return {ok:false,code:'spool-output-timeout'};
          }
          return submitted;
        }
        const pdf=await wc.printToPDF({preferCSSPageSize:true,printBackground:true});
        return Buffer.isBuffer(pdf)&&pdf.length<=MAX_SAVE_BYTES&&pdfPageCount(pdf)===1?pdf:null;
      };
      return await Promise.race([work(),new Promise(resolve=>{expire=()=>resolve(null);armDeadline();})]);
    }catch{return null;}finally{clearTimeout(timer);if(win&&!win.isDestroyed())win.destroy();}
  }
  // Project files are bounded data only; opening never grants their source paths.
  ipcMain.handle('photo:collage-project-save',async(e,data)=>{
    if(!trusted(e)||imageSaveBusy)return {ok:false};
    const C=require('./renderer/collage'),clean=C.validateProject(data,[...galleryGrants]);
    if(!clean)return {ok:false};
    const bytes=Buffer.from(JSON.stringify(clean,null,2)+'\n','utf8');
    if(bytes.length>C.PROJECT_LIMIT)return {ok:false};
    imageSaveBusy=true;try{
      const r=await dialog.showSaveDialog(getMainWin(),{defaultPath:path.join(app.getPath('pictures'),'collage.opsis-collage'),filters:[{name:'OPSIS Collage',extensions:['opsis-collage']}]});
      if(r.canceled||!r.filePath||!trusted(e))return {ok:false,canceled:true};
      if(extOf(r.filePath)!=='opsis-collage')return {ok:false};
      const root=localDirectory(path.dirname(r.filePath));if(!root)return {ok:false};
      return await writePhotoNew(e,root,path.basename(r.filePath),'collage',bytes,()=>clean.cells.every(c=>galleryGrants.has(c.path))&&(!clean.config.backgroundPath||galleryGrants.has(clean.config.backgroundPath)));
    }catch{return {ok:false};}finally{imageSaveBusy=false;}
  });
  ipcMain.handle('photo:collage-project-open',async(e)=>{
    if(!trusted(e)||imagePickBusy)return {ok:false};
    const C=require('./renderer/collage');imagePickBusy=true;let handle;
    try{
      const r=await dialog.showOpenDialog(getMainWin(),{properties:['openFile'],filters:[{name:'OPSIS Collage',extensions:['opsis-collage']}]});
      if(r.canceled||!trusted(e))return {canceled:true};
      const file=allowedFile(r.filePaths[0],new Set(['opsis-collage']));if(!file)return {ok:false};
      handle=await fs.promises.open(file,'r');const st=await handle.stat();
      if(!st.isFile()||st.size<1||st.size>C.PROJECT_LIMIT)return {ok:false};
      const buf=Buffer.alloc(C.PROJECT_LIMIT+1);let offset=0;
      while(offset<buf.length){const n=(await handle.read(buf,offset,buf.length-offset,offset)).bytesRead;if(!n)break;offset+=n;}
      if(offset>C.PROJECT_LIMIT||!trusted(e))return {ok:false};
      const data=C.parseProject(buf.subarray(0,offset).toString('utf8'),[...galleryGrants]);
      return data?{ok:true,data}:{ok:false};
    }catch{return {ok:false};}finally{if(handle)await handle.close().catch(()=>{});imagePickBusy=false;}
  });
  // Fixed local OS query, no renderer-controlled command or arguments, no font bytes.
  let collageFontBusy=false,collageFontCache=null;
  ipcMain.handle('photo:collage-fonts',async(e)=>{
    if(!trusted(e)||collageFontBusy)return [];
    if(collageFontCache)return collageFontCache.slice();
    if(process.platform!=='win32'&&process.platform!=='linux')return [];
    collageFontBusy=true;try{
      const exe=process.platform==='win32'?path.join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe'):'/usr/bin/fc-list';
      const args=process.platform==='win32'?['-NoProfile','-NonInteractive','-Command','[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; Add-Type -AssemblyName System.Drawing; $f=New-Object System.Drawing.Text.InstalledFontCollection; try { $f.Families | ForEach-Object { $_.Name } } finally { $f.Dispose() }']:['--format','%{family}\\n'];
      const raw=await new Promise((resolve,reject)=>require('node:child_process').execFile(exe,args,{encoding:'utf8',windowsHide:true,timeout:10000,maxBuffer:512*1024},(err,stdout)=>err?reject(err):resolve(stdout)));
      if(!trusted(e))return [];
      const C=require('./renderer/collage'),names=[...new Set(raw.split(/\r?\n/).flatMap(s=>s.split(',')).map(s=>s.trim()).filter(s=>s&&C.typography({font:s})))].sort((a,b)=>a.localeCompare(b)).slice(0,2048);
      collageFontCache=names;return names.slice();
    }catch{return [];}finally{collageFontBusy=false;}
  });
  ipcMain.handle('photo:collage-print',async(e,req)=>{
    if(!trusted(e)||imageSaveBusy||!req||!(req.bytes instanceof ArrayBuffer||ArrayBuffer.isView(req.bytes))||!req.bytes.byteLength||req.bytes.byteLength>8*1024*1024)return {ok:false};
    const device=req.device??null,copies=req.copies??1;
    if(device!==null&&!PrintDevices.validName(device)||!Number.isInteger(copies)||copies<1||copies>20||device===null&&copies!==1)return {ok:false};
    const lang=typeof req.lang==='string'&&/^[a-z]{2}$/.test(req.lang)?req.lang:'en';
    imageSaveBusy=true;try{const bytes=req.bytes instanceof ArrayBuffer?Buffer.from(req.bytes):Buffer.from(req.bytes.buffer,req.bytes.byteOffset,req.bytes.byteLength);return await createPhotoPdf(bytes,req.options,true,null,{device,copies,lang,allowed:()=>trusted(e)})||{ok:false};}catch{return {ok:false};}finally{imageSaveBusy=false;}
  });
  ipcMain.handle('photo:pdf',async(e,req)=>{
    if(!trusted(e)||imageSaveBusy||!req||!(req.bytes instanceof ArrayBuffer||ArrayBuffer.isView(req.bytes))||!req.bytes.byteLength||req.bytes.byteLength>8*1024*1024)return {ok:false};
    imageSaveBusy=true;
    try{
      const bytes=req.bytes instanceof ArrayBuffer?Buffer.from(req.bytes):Buffer.from(req.bytes.buffer,req.bytes.byteOffset,req.bytes.byteLength);
      const pdf=await createPhotoPdf(bytes,req.options===undefined?{}:req.options);if(!pdf||!trusted(e))return {ok:false};
      const r=await dialog.showSaveDialog(getMainWin(),{defaultPath:path.join(app.getPath('pictures'),photoExportBase(req.name)+'-print.pdf'),filters:[{name:'PDF',extensions:['pdf']}]});
      if(r.canceled||!r.filePath||!trusted(e))return {ok:false,canceled:true};
      if(extOf(r.filePath)!=='pdf')return {ok:false};
      const parent=localDirectory(path.dirname(r.filePath));if(!parent)return {ok:false};
      return await writePhotoNew(e,parent,path.basename(r.filePath),'pdf',pdf);
    }catch{return {ok:false};}finally{imageSaveBusy=false;}
  });
  ipcMain.handle('photo:save', async (e, req) => {
    if(!trusted(e)||imageSaveBusy||!req||!Object.hasOwn(SAVE_FORMATS,req.format)||!(req.bytes instanceof ArrayBuffer||ArrayBuffer.isView(req.bytes))||!req.bytes.byteLength||req.bytes.byteLength>MAX_SAVE_BYTES)return {ok:false};
    const captureDate=req.captureToken==null?null:typeof req.captureToken==='string'&&req.captureToken.length===32?captureDates.get(req.captureToken):undefined;
    if(req.captureToken!=null&&!captureDate)return {ok:false,code:'capture-date-unavailable'};
    imageSaveBusy=true;
    try{
      const base=photoExportBase(req.name);
      const ext=SAVE_FORMATS[req.format][0];
      const r=await dialog.showSaveDialog(getMainWin(),{defaultPath:path.join(app.getPath('pictures'),base+'-edited.'+ext),filters:[{name:ext.toUpperCase(),extensions:SAVE_FORMATS[req.format]}]});
      if(r.canceled||!r.filePath||!trusted(e))return {ok:false,canceled:true};
      if(!SAVE_FORMATS[req.format].includes(extOf(r.filePath)))return {ok:false};
      const parent=localDirectory(path.dirname(r.filePath)),leaf=path.basename(r.filePath);
      if(!parent||!leaf||/[\\/:*?"<>|\0-\x1f]/.test(leaf))return {ok:false};
      let bytes=req.bytes instanceof ArrayBuffer?Buffer.from(req.bytes):Buffer.from(req.bytes.buffer,req.bytes.byteOffset,req.bytes.byteLength);
      if(captureDate){
        const M=require('./photo-metadata');
        const tagged=M.attachCaptureDate(bytes,req.format,captureDate);
        if(tagged===bytes||tagged.length>MAX_SAVE_BYTES||M.captureDate(tagged)!==captureDate)return {ok:false,code:'capture-date-unavailable'};
        bytes=tagged;
      }
      return await writePhotoNew(e,parent,leaf,req.format,bytes);
    }catch{return {ok:false};}finally{imageSaveBusy=false;}
  });

  // WAVEFRAME_SELFTEST: the real renderer plays a generated clip through wfmedia: with its subtitle, edits a generated photo, and audits the layout.
  // generated clip (APPDATA is not touched).
  async function selfTest() {
    const out = []; const check = (name, ok, extra) => out.push({ name, ok: !!ok, extra: ok ? extra : (extra || 'failed') });
    const win = getMainWin(); const os = require('os'); const crypto = require('crypto');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wf-media-self-'));
    const js = (code) => win.webContents.executeJavaScript(code);
    const until = async (code, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await js(code)) return true; await new Promise((r) => setTimeout(r, 150)); } return false; };
    // Chromium exposes an audio decoder byte counter: require actual playback
    // progress AND decoded audio, not only dimensions or a declared track.
    // This does not certify the physical Windows endpoint or speaker output.
    const decodedAudio = async (label) => {
      const expression = "(()=>{const v=document.getElementById('vpVideo');return !v.paused&&!v.muted&&v.volume>0&&v.currentTime>.1&&Number(v.webkitAudioDecodedByteCount)>0})()";
      const ok = await until(expression, 3500);
      const detail = await js("(()=>{const v=document.getElementById('vpVideo');return JSON.stringify({time:v.currentTime,paused:v.paused,muted:v.muted,volume:v.volume,audioDecodedBytes:v.webkitAudioDecodedByteCount??null})})()");
      check(label + ' actual unmuted playback with decoded audio bytes', ok, detail);
    };
    try {
      /* video player */
      const ff = await resolveFfmpegPath();
      if (ff) {
        const file = path.join(dir,'clip.webm');
        const make = await new Promise(res => require('child_process').execFile(ff,['-hide_banner','-v','error','-y','-f','lavfi','-i','testsrc2=size=320x180:rate=25:duration=5','-f','lavfi','-i','sine=frequency=440:duration=5','-c:v','libvpx','-c:a','libvorbis','-shortest',file],{timeout:60000},err=>res(!err)));
        check('WebM test fixture generated',make && fs.existsSync(file),'VP8/Vorbis');
        if (fs.existsSync(file)) {
          remember(allowedFile(file, PLAY_EXTS));
          fs.writeFileSync(path.join(dir, path.basename(file, path.extname(file)) + '.srt'), '1\r\n00:00:00,200 --> 00:00:01,500\r\nΚαλημέρα\r\n\r\n');
          await js("document.querySelector('.tab-btn[data-tab=\"video\"]').click(); loadVideoPlayer().then(() => 1)");
          await until("!!window.WaveframeVideoPlayer", 8000);
          check('shared local entry accepts the real WebM fixture',await js(`openSelectedMedia([${JSON.stringify(file)}])`)===true);
          const ok = await until("(() => { const v = document.getElementById('vpVideo'); return v && v.readyState >= 2 && v.videoWidth === 320; })()", 15000);
          check('shared local entry activates the actual video surface',ok&&await js("document.getElementById('tab-video').classList.contains('active')&&document.querySelectorAll('#vpOpen').length===1"));
          check('common queue includes actual admitted WebM occurrence',await js("currentMixedRows().some(r=>r.kind==='video'&&r.source==="+JSON.stringify(file)+")"));
          const info = await js("(() => { const v = document.getElementById('vpVideo'); return JSON.stringify({ w: v.videoWidth, h: v.videoHeight, dur: Math.round(v.duration * 10) / 10, err: v.error && v.error.code, media: document.getElementById('vpFrame').classList.contains('has-media'), tracks: v.textTracks.length }); })()");
          check('video player plays a local WebM clip through wfmedia (320x180)', ok, info);
          if(ok){
            await decodedAudio('VP8/Vorbis WebM');
            check('video settings start closed and the gear of the common player opens them',await js("(()=>{const d=document.getElementById('vpSettings'),g=document.getElementById('mixedSettings');const closed=!d.open;g.click();OpsisSections.reveal(document.getElementById('vpBright'));return closed&&d.open&&document.getElementById('vpBright').getClientRects().length>0})()"));
            check('common player mirrors speed and offers full screen and subtitles for video',await js("(()=>{const c=document.getElementById('mixedSpeed'),s=document.getElementById('vpSpeed');if(c.hidden||document.getElementById('mixedFull').hidden||document.getElementById('mixedSubs').hidden||!document.getElementById('mixedSleep').hidden||c.options.length!==s.options.length)return false;const before=s.value;c.value='1.5';c.dispatchEvent(new Event('change'));const ok=s.value==='1.5'&&document.getElementById('vpVideo').playbackRate===1.5;c.value=before;c.dispatchEvent(new Event('change'));return ok})()"));
            check('settings arrow hides and restores controls without interrupting playback',await js("(()=>{const v=document.getElementById('vpVideo'),d=document.getElementById('vpSettings'),s=d.querySelector('summary'),control=document.getElementById('vpBright'),src=v.currentSrc,before=v.paused;OpsisSections.reveal(document.getElementById('vpBright'));s.click();const hidden=!d.open&&control.getClientRects().length===0;s.click();return hidden&&d.open&&control.getClientRects().length>0&&v===document.getElementById('vpVideo')&&v.currentSrc===src&&v.paused===before})()"));
            check('each of the five video setting categories shows only its own controls',await js("(()=>{const groups=[...document.querySelectorAll('.vp-setting-group')],tabs=[...document.querySelectorAll('.sec-nav[data-sections=video] .sec-tab')];const shown=d=>d.getClientRects().length>0;const ok=groups.length===5&&tabs.length===5&&groups.every((d,i)=>{tabs[i].click();return d.open&&tabs[i].getAttribute('aria-selected')==='true'&&groups.filter(shown).length===1&&shown(d)&&[...d.querySelectorAll('.vp-setting-body input,.vp-setting-body button,.vp-setting-body select')].some(shown)});tabs[0].click();return ok})()"));
            check('subtitle launcher navigates to real controls and preserves the video occurrence',await js("(()=>{const v=document.getElementById('vpVideo'),src=v.currentSrc,before=v.paused,b=document.getElementById('openSubtitleCenter');OpsisSections.reveal(b);b.click();const visible=document.getElementById('tab-subtitles').classList.contains('active')&&document.querySelectorAll('#vpSubTrack').length===1;document.getElementById('subtitleBackVideo').click();return visible&&document.getElementById('tab-video').classList.contains('active')&&v.currentSrc===src&&v.paused===before})()"));
            // Test real button handlers on a loaded decoded video, not the
            // mere existence of controls. Pause to preserve the short fixture.
            await js("document.getElementById('vpVideo').pause();1");
            check('video picture controls update actual rendered style and reset',await js("(()=>{const v=document.getElementById('vpVideo'),b=document.getElementById('vpBright'),c=document.getElementById('vpContrast'),s=document.getElementById('vpSat');for(const [e,n] of [[b,120],[c,110],[s,90]]){e.value=String(n);e.dispatchEvent(new Event('input'))}const filter=getComputedStyle(v).filter;document.getElementById('vpRot').click();const rotated=v.style.transform.includes('rotate(90deg)');document.getElementById('vpFlipH').click();const flipped=v.style.transform.includes('scaleX(-1)');document.getElementById('vpPicReset').click();return filter.includes('brightness(1.2)')&&filter.includes('contrast(1.1)')&&filter.includes('saturate(0.9)')&&rotated&&flipped&&getComputedStyle(v).filter==='none'&&b.value==='100'})()"));
            check('video zoom and view mode update actual media and reset',await js("(()=>{const v=document.getElementById('vpVideo'),z=document.getElementById('vpZoom'),m=document.getElementById('vpViewMode');z.value='150';z.dispatchEvent(new Event('input'));m.value='cover';m.dispatchEvent(new Event('change'));const ok=v.style.transform.includes('scale(1.5)')&&getComputedStyle(v).objectFit==='cover';document.getElementById('vpPicReset').click();return ok&&z.value==='100'&&getComputedStyle(v).objectFit==='contain'})()"));
            check('video speed control updates actual media rate',await js("(()=>{const v=document.getElementById('vpVideo'),s=document.getElementById('vpSpeed');s.value='1.5';s.dispatchEvent(new Event('change'));const ok=v.playbackRate===1.5;s.value='1';s.dispatchEvent(new Event('change'));return ok&&v.playbackRate===1})()"));
            // Explicit userGesture flag is required for Chromium fullscreen.
            // Verify both the real DOM state and window state, then exit.
            await win.webContents.executeJavaScript("document.getElementById('vpFull').click();1",true);
            const full=await until("document.fullscreenElement===document.getElementById('vpStage')",3500);
            check('video fullscreen button enters actual HTML fullscreen',full);
            if(full){
              await win.webContents.executeJavaScript("document.getElementById('vpFull').click();1",true);
              check('video fullscreen button exits actual HTML fullscreen',await until("document.fullscreenElement===null",3500));
            }
            check('video volume zero then unmute restores previous 37 percent',await js("(()=>{const v=document.getElementById('vpVideo'),s=document.getElementById('vpVolume'),m=document.getElementById('vpMute');const set=n=>{s.value=String(n);s.dispatchEvent(new Event('input'))};set(37);set(0);const zero=v.muted&&v.volume===0;m.click();const restored=!v.muted&&Math.abs(v.volume-.37)<.001&&s.value==='37';set(100);return zero&&restored})()"));
            check('video mute twice preserves nonzero volume',await js("(()=>{const v=document.getElementById('vpVideo'),m=document.getElementById('vpMute');m.click();const muted=v.muted;m.click();return muted&&!v.muted&&v.volume===1})()"));
          }
          if(ok){
            await win.webContents.executeJavaScript("document.getElementById('vpPlay').click();document.getElementById('vpFx').click();1",true);
            const fxReady=await until("WaveframeVideoPlayer.diagnostics().fx&&WaveframeVideoPlayer.diagnostics().fxContext==='running'&&document.getElementById('vpFx').getAttribute('aria-pressed')==='true'",3500);
            check('video EQ button connects and resumes actual Web Audio context',fxReady);
            await js("document.getElementById('vpFx').click();1");
            check('video EQ off restores dry route',await until("WaveframeVideoPlayer.diagnostics().fxRoute==='dry'&&document.getElementById('vpFx').getAttribute('aria-pressed')==='false'",3500));
            await js("document.getElementById('vpVideo').pause();1");
            for(const [id,key] of [['vpAudioStatus','vpm.audioBytes'],['vpPlaybackStats','vpm.resolution'],['vpInfo','vpm.playbackEngine'],['vpResourceDiagnostics','vpm.workingSet'],['vpGpuDiagnostics','vpm.gpuHeader'],['vpCodecs','vpm.activeEngine']]){
              const marker=await js("t("+JSON.stringify(key)+").split('{x}')[0]");
              await js("document.getElementById("+JSON.stringify(id)+").click();1");
              // Registry inventory may legitimately take two bounded 20s attempts.
              const seen=await until("document.getElementById('inputModalOverlay').classList.contains('open')&&document.getElementById('inputModalMessage').textContent.includes("+JSON.stringify(marker)+")",id==='vpCodecs'?45000:15000);
              check('real video diagnostic button '+id,seen);
              if(seen)await js("document.getElementById('inputModalOk').click();1");
              if(id==='vpCodecs')check('codec diagnostics settles and releases its busy state',await until("!document.getElementById('vpCodecs').disabled&&!document.getElementById('inputModalOverlay').classList.contains('open')",5000));
            }
          }
          const hasCues = await until("(() => {const v=document.getElementById('vpVideo');return Array.from(v.textTracks).some(tr=>tr.mode==='showing' && tr.cues && tr.cues.length===1);})()",6000);
          await js("(() => { const v=document.getElementById('vpVideo'); v.pause(); if(Number.isFinite(v.duration)) v.currentTime=0.8; return 1; })()");
          const subOk = await until("(() => { const v=document.getElementById('vpVideo'); return !v.seeking && Math.abs(v.currentTime-0.8)<0.2 && Array.from(v.textTracks).some(tr=>tr.mode==='showing' && Array.from(tr.activeCues || []).some(c=>c.text==='Καλημέρα')); })()",6000);
          check('video player activates the correct Greek subtitle cue at 0.8 s', hasCues && subOk, await js("(() => {const v=document.getElementById('vpVideo');return JSON.stringify({time:v.currentTime,ready:v.readyState,seeking:v.seeking,tracks:Array.from(v.textTracks).map(tr=>({mode:tr.mode,cues:tr.cues?.length,active:Array.from(tr.activeCues||[]).map(c=>c.text)}))});})()"));
          await js("document.getElementById('vpSubTrack').value='-1';document.getElementById('vpSubTrack').dispatchEvent(new Event('change'));1");
          check('subtitle off clears active cues',await js("Array.from(document.getElementById('vpVideo').textTracks).every(tr=>tr.mode==='disabled')"),'off');
          await js("document.getElementById('vpSubTrack').value='0';document.getElementById('vpSubTrack').dispatchEvent(new Event('change'));1");
          check('second subtitle shows its own cues at the top and switches off again',await js("(()=>{const v=document.getElementById('vpVideo'),main=document.getElementById('vpSubTrack'),second=document.getElementById('vpSubSecond'),file=document.getElementById('vpSubLoad');const showing=()=>Array.from(v.textTracks).filter(t=>t.mode==='showing');main.value='-1';main.dispatchEvent(new Event('change'));second.value='0';second.dispatchEvent(new Event('change'));const only=showing();const ok=only.length===1&&only[0].label==='OPSIS second subtitles'&&only[0].cues.length===1&&only[0].cues[0].line===5&&only[0].cues[0].snapToLines===false;second.value='-1';second.dispatchEvent(new Event('change'));const off=showing().length===0;main.value='0';main.dispatchEvent(new Event('change'));return ok&&off&&showing().length===1})()"));
          check('subtitle selection restores one track and cue',await until("Array.from(document.getElementById('vpVideo').textTracks).filter(tr=>tr.mode==='showing' && tr.cues?.length===1).length===1",3000),'on');
          await js("document.getElementById('vpVideo').pause();document.getElementById('vpSubPlus').click();document.getElementById('vpSubPreviewCue').click();1");
          check('actual cue preview seeks to shifted Greek subtitle without resuming playback',await until("(()=>{const v=document.getElementById('vpVideo');return v.paused&&!v.seeking&&Array.from(v.textTracks).some(t=>t.mode==='showing'&&Array.from(t.activeCues||[]).some(c=>c.text==='Καλημέρα'&&Math.abs(v.currentTime-(c.startTime+c.endTime)/2)<.15))})()",5000));
          await js("document.getElementById('vpSubReset').click();1");
          check('subtitle delay buttons change actual WebVTT cue timestamps and reset',await js("(()=>{const v=document.getElementById('vpVideo'),cue=()=>Array.from(v.textTracks).find(t=>t.mode==='showing')?.cues?.[0]?.startTime;const base=cue();document.getElementById('vpSubPlus').click();const shifted=cue();document.getElementById('vpSubMinus').click();const restored=cue();document.getElementById('vpSubReset').click();return Number.isFinite(base)&&Math.abs(shifted-base-.5)<.001&&Math.abs(restored-base)<.001&&Math.abs(cue()-base)<.001})()"));
          check('subtitle size and colour change rendered cue style',await js("(()=>{const v=document.getElementById('vpVideo'),s=document.getElementById('vpSubSize'),c=document.getElementById('vpSubColor'),oldS=s.value,oldC=c.value;s.value='24';s.dispatchEvent(new Event('input'));c.value='#ffcc00';c.dispatchEvent(new Event('input'));const ok=getComputedStyle(v).getPropertyValue('--vp-sub-size').trim()==='150'&&getComputedStyle(v).getPropertyValue('--vp-sub-color').trim()==='#ffcc00';s.value=oldS;s.dispatchEvent(new Event('input'));c.value=oldC;c.dispatchEvent(new Event('input'));return ok})()"));
          check('online subtitle settings toggle actual panel visibility in the independent workspace',await js("(()=>{showTab('subtitles');const p=document.getElementById('vpSubOnline'),b=document.getElementById('vpSubOnlineToggle');OpsisSections.reveal(b);if(!p.hidden)b.click();b.click();const shown=!p.hidden&&p.getClientRects().length>0;b.click();const ok=shown&&p.hidden&&p.getClientRects().length===0;showTab('video');return ok})()"));
          check('subtitle FPS selector changes actual cue timing and resets',await js("(()=>{const v=document.getElementById('vpVideo'),s=document.getElementById('vpSubFps'),cue=()=>Array.from(v.textTracks).find(t=>t.mode==='showing')?.cues?.[0]?.endTime;const base=cue();s.value='0.96';s.dispatchEvent(new Event('change'));const changed=cue();s.value='1';s.dispatchEvent(new Event('change'));return Number.isFinite(base)&&Math.abs(changed-base*.96)<.002&&Math.abs(cue()-base)<.002})()"));
          check('subtitle editor changes actual cue in a copy and undo restores original',await js("(()=>{const v=document.getElementById('vpVideo'),editor=document.getElementById('vpSubEditor'),field=document.getElementById('vpSubEditText'),tracks=document.getElementById('vpSubTrack'),cue=()=>Array.from(v.textTracks).find(t=>t.mode==='showing')?.cues?.[0]?.text;editor.open=true;const original=cue(),count=tracks.options.length;field.value='OPSIS test cue';document.getElementById('vpSubEditApply').click();const edited=cue()==='OPSIS test cue'&&tracks.options.length===count+1;document.getElementById('vpSubEditUndo').click();editor.open=false;return edited&&cue()===original&&tracks.options.length===count})()"));
          check('subtitle exact delay updates actual cue timing and reset restores timing',await js("(()=>{const e=document.getElementById('vpSubDelayExact'),v=document.getElementById('vpVideo'),cue=()=>Array.from(v.textTracks).find(t=>t.mode==='showing')?.cues?.[0]?.startTime;const before=cue();e.value='0.25';e.dispatchEvent(new Event('change'));const shifted=cue();document.getElementById('vpSubReset').click();return Math.abs(shifted-before-.25)<.001&&Math.abs(cue()-before)<.001})()"));
          check('subtitle delay preserves unsaved editor text and cue selection',await js("(()=>{const e=document.getElementById('vpSubEditText'),sel=document.getElementById('vpSubCue'),old=e.value,option=sel.options[sel.selectedIndex];e.value='Πρόχειρη διόρθωση';document.getElementById('vpSubPlus').click();const ok=e.value==='Πρόχειρη διόρθωση'&&sel.options[sel.selectedIndex]===option;document.getElementById('vpSubReset').click();e.value=old;return ok})()"));
          // Exact timeline input uses the same loop and real media element, without encoding.
          await js("(()=>{const v=document.getElementById('vpVideo'),a=document.getElementById('vpTimelineA'),b=document.getElementById('vpTimelineB'),p=document.getElementById('vpTimeline');v.pause();OpsisSections.reveal(p);p.open=true;a.value='1.25';a.dispatchEvent(new Event('input'));b.value='3.5';b.dispatchEvent(new Event('input'));document.getElementById('vpTimelineApply').click();return 1})()");
          check('timeline exact A-B selection seeks actual decoded video',await until("Math.abs(document.getElementById('vpVideo').currentTime-1.25)<.1&&document.getElementById('vpTimelineA').value==='1.25'&&document.getElementById('vpTimelineB').value==='3.5'&&!document.getElementById('vpTimelineRange').hidden",4000));
          if(process.env.OPSIS_R5_PRINT_EVIDENCE){await js("document.getElementById('vpTimeline').scrollIntoView({block:'center',behavior:'instant'});1");await new Promise(r=>setTimeout(r,200));const image=await win.webContents.capturePage();check('real video timeline screenshot',!image.isEmpty());if(!image.isEmpty())fs.writeFileSync(path.join(process.env.OPSIS_R5_PRINT_EVIDENCE,'video-timeline.png'),image.toPNG());}
          await js("document.getElementById('vpTimelineClear').click();1");
          check('timeline clear removes actual loop selection',await js("document.getElementById('vpTimelineRange').hidden&&document.getElementById('vpTimelineA').value===''&&document.getElementById('vpTimelineB').value===''"));
          await js("document.getElementById('vpTimeline').open=false;1");
          // Real local video identity and A-B transfer using the already approved fixture.
          const identity=await js(`(()=>{const p=WaveframeVideoPlayer,v=document.getElementById('vpVideo'),rows=document.getElementById('vpList');const before=p.diagnostics().selected;p.enqueue([${JSON.stringify(file)}]);const next=rows.children[before+1]?.querySelector('.vp-name');if(!next)return false;next.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowUp',altKey:true,bubbles:true,cancelable:true}));const ok=p.diagnostics().selected===before+1&&document.getElementById('vpVideo')===v;rows.children[before].querySelector('.vp-x').click();return ok;})()`);
          check('loaded video keeps exact active occurrence after duplicate reorder',identity);
          await js("(()=>{const v=document.getElementById('vpVideo');v.pause();v.currentTime=1;return 1})()");
          const aReady=await until("!document.getElementById('vpVideo').seeking&&Math.abs(document.getElementById('vpVideo').currentTime-1)<.1",4000);
          await js("document.getElementById('vpAB').click();document.getElementById('vpVideo').currentTime=3;1");
          const bReady=await until("!document.getElementById('vpVideo').seeking&&Math.abs(document.getElementById('vpVideo').currentTime-3)<.1",4000);
          await js("WaveframeVideoUi.clearItems();document.getElementById('vpAB').click();document.getElementById('vpABExport').click();1");
          const abDialog=await until("document.getElementById('inputModalOverlay').classList.contains('open')&&document.getElementById('inputModalMessage').textContent.includes(t('vpm.abBody'))",3000);
          check('A-B transfer opens its own confirmation, not a stale diagnostics dialog',abDialog);
          if(abDialog)await js("inputModalOk.click();1");
          const transferred=await until("document.getElementById('tab-converter').classList.contains('active')&&document.getElementById('vidOperation').value==='remux'&&Math.abs(Number(document.getElementById('vidTrimStart').value)-1)<.1&&Math.abs(Number(document.getElementById('vidTrimEnd').value)-3)<.1&&!WaveframeVideoUi.busy()",4000);
          check('approved decoded video A-B dialog transfers range without starting conversion',aReady&&bReady&&abDialog&&transferred);
          await js("WaveframeVideoUi.clearItems();showTab('video');document.getElementById('vpAB').click();1");
          // Real HTTP transfer through the same provider client and real IPC/UI.
          // Only the self-test injects a fixture transport; production uses fixed HTTPS origins.
          const http=require('node:http'),requests=[];
          const server=http.createServer((req,res)=>{
            requests.push(req.url);
            if(req.url.startsWith('/subtitles?')){res.setHeader('content-type','application/json');res.end(JSON.stringify({data:[{attributes:{language:'el',files:[{file_id:123,file_name:'fixture.el.srt'}],release:'OPSIS generated test'}}]}));}
            else if(req.url==='/download'){res.setHeader('content-type','application/json');res.end(JSON.stringify({link:'https://dl.opensubtitles.com/download/fixture',remaining:1}));}
            else if(req.url==='/download/fixture'){res.setHeader('content-type','text/plain; charset=utf-8');res.end('1\n00:00:01,000 --> 00:00:02,000\nΔοκιμή υποτίτλων\n\n2\n00:00:03,000 --> 00:00:04,000\nΔεύτερη φράση\n');}
            else{res.statusCode=404;res.end();}
          });
          await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
          const savedProvider=subtitleProvider;
          try{
            subtitleProvider=createProvider({decode:decodeText,fetchImpl:(url,opts)=>{const u=new URL(url);const route=u.hostname==='api.opensubtitles.com'?u.pathname.replace('/api/v1','')+u.search:u.pathname;return fetch('http://127.0.0.1:'+server.address().port+route,opts);}});
            await js("document.getElementById('vpSubOnlineToggle').click();document.getElementById('vpSubKey').value='fixture-key';document.getElementById('vpSubQuery').value='OPSIS generated test';document.getElementById('vpSubLanguage').value='el';document.getElementById('vpSubSearch').click();1");
            const found=await until("document.getElementById('vpSubResults').options.length===1&&!document.getElementById('vpSubDownload').disabled",5000);
            await new Promise(r=>setTimeout(r,800));
            await js("document.getElementById('vpSubDownload').click();1");
            const loaded=await until("Array.from(document.getElementById('vpVideo').textTracks).some(t=>t.mode==='showing'&&t.cues?.length===2)",5000);
            check('online subtitle real HTTP fixture search and download attaches two Greek cues',found&&loaded&&requests.length===3,JSON.stringify(requests));
            check('downloaded Greek subtitle automatically saved beside approved video',await until("document.getElementById('vpSubOnlineStatus').textContent.includes('clip.el.srt')",4000)&&fs.readFileSync(path.join(dir,'clip.el.srt'),'utf8').includes('Δοκιμή υποτίτλων')&&fs.readFileSync(path.join(dir,'clip.srt'),'utf8').includes('Καλημέρα'));
            const seek=async t=>{await js("(()=>{const v=document.getElementById('vpVideo');v.pause();v.currentTime="+t+";return 1})()");return until("!document.getElementById('vpVideo').seeking&&Math.abs(document.getElementById('vpVideo').currentTime-"+t+")<.15",4000);};
            const active=()=>js("Array.from(document.getElementById('vpVideo').textTracks).flatMap(t=>t.mode==='showing'?Array.from(t.activeCues||[]).map(c=>c.text):[])");
            await seek(0.5);check('downloaded subtitle not active before start',(await active()).length===0);
            await seek(1.3);check('downloaded Greek subtitle active at 1.3s',await until("Array.from(document.getElementById('vpVideo').textTracks).some(t=>Array.from(t.activeCues||[]).some(c=>c.text==='Δοκιμή υποτίτλων'))",3000));
            // Compare the same paused video frame with captions on/off in the compositor.
            // Report difference independently from timing; a cue event alone does not prove pixels.
            await js("showTab('video');document.getElementById('vpVideo').scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});1");
            await new Promise(r=>setTimeout(r,250));
            const rect=await js("(()=>{const r=document.getElementById('vpVideo').getBoundingClientRect();return {x:Math.max(0,Math.floor(r.x)),y:Math.max(0,Math.floor(r.y)),width:Math.floor(Math.min(r.right,innerWidth)-Math.max(0,r.left)),height:Math.floor(Math.min(r.bottom,innerHeight)-Math.max(0,r.top))}})()");
            if(rect.width>0&&rect.height>0){
              await new Promise(r=>setTimeout(r,250));const on=(await win.webContents.capturePage(rect)).toBitmap();
              const selected=await js("document.getElementById('vpSubTrack').value");
              await js("document.getElementById('vpSubTrack').value='-1';document.getElementById('vpSubTrack').dispatchEvent(new Event('change'));1");
              await new Promise(r=>setTimeout(r,250));const off=(await win.webContents.capturePage(rect)).toBitmap();
              let changed=0;if(on.length===off.length)for(let k=0;k<on.length;k+=4)if(Math.abs(on[k]-off[k])+Math.abs(on[k+1]-off[k+1])+Math.abs(on[k+2]-off[k+2])>30)changed++;
              check('downloaded subtitle changes actual captured video pixels',changed>20,'changed pixels='+changed);
              await js("document.getElementById('vpSubTrack').value="+JSON.stringify(selected)+";document.getElementById('vpSubTrack').dispatchEvent(new Event('change'));1");
            }else check('downloaded subtitle changes actual captured video pixels',false,'video outside viewport');
            await js("document.getElementById('vpSubDelayExact').value='1';document.getElementById('vpSubDelayExact').dispatchEvent(new Event('change'));1");
            await seek(1.3);check('positive delay removes old active cue',(await active()).length===0);
            await seek(2.3);check('positive 1s delay activates downloaded Greek cue at 2.3s',await until("Array.from(document.getElementById('vpVideo').textTracks).some(t=>Array.from(t.activeCues||[]).some(c=>c.text==='Δοκιμή υποτίτλων'))",3000));
            await seek(0.7);
            await js("document.getElementById('vpSubCue').selectedIndex=0;document.getElementById('vpSubSyncHere').click();1");
            check('align selected cue computes exact negative offset',await js("Math.abs(Number(document.getElementById('vpSubDelayExact').value)+0.3)<.15"));
            await seek(0.9);check('aligned cue active at corrected time',await until("Array.from(document.getElementById('vpVideo').textTracks).some(t=>Array.from(t.activeCues||[]).some(c=>c.text==='Δοκιμή υποτίτλων'))",3000));
            await seek(0.7);
            await js("document.getElementById('vpSubCue').selectedIndex=0;document.getElementById('vpSubAnchorA').click();1");
            await seek(3.1);
            await js("document.getElementById('vpSubCue').selectedIndex=1;document.getElementById('vpSubAnchorB').click();1");
            check('two-point subtitle correction adjusts drift and offset',await js("(()=>{const t=Array.from(document.getElementById('vpVideo').textTracks).find(t=>t.mode==='showing');return t?.cues?.length===2&&Math.abs(t.cues[0].startTime-.7)<.18&&Math.abs(t.cues[1].startTime-3.1)<.18;})()"));
            await js("document.getElementById('vpSubAnchorReset').click();document.getElementById('vpSubCue').selectedIndex=0;document.getElementById('vpSubCue').dispatchEvent(new Event('change'));document.getElementById('vpSubEditText').value='Διορθωμένη φράση';document.getElementById('vpSubEditStart').value='1.2';document.getElementById('vpSubEditApply').click();1");
            check('subtitle editor creates corrected track with changed timing and text',await js("(()=>{const t=Array.from(document.getElementById('vpVideo').textTracks).find(t=>t.mode==='showing');return t?.cues?.[0]?.text==='Διορθωμένη φράση'&&Math.abs(t.cues[0].startTime-1.2)<.001;})()"));
            await js("document.getElementById('vpSubEditUndo').click();1");
            check('subtitle editor undo restores original downloaded cue',await js("(()=>{const t=Array.from(document.getElementById('vpVideo').textTracks).find(t=>t.mode==='showing');return t?.cues?.[0]?.text==='Δοκιμή υποτίτλων'&&Math.abs(t.cues[0].startTime-1)<.001;})()"));
            await js("document.getElementById('vpSubOnlineToggle').click();1");
          }finally{subtitleProvider=savedProvider;server.closeAllConnections();await new Promise(r=>server.close(r));}
          await js("document.getElementById('vpFx').click(); 1");
          await new Promise((r) => setTimeout(r, 400));
          check('equalizer on the video sound turns on (CORS-enabled wfmedia: source)', await js("document.getElementById('vpFx').getAttribute('aria-pressed') === 'true' && ![t('vp.fxFailed'),t('vp.fxLocalOnly')].includes(document.getElementById('vpStatus').textContent)"), await js("document.getElementById('vpStatus').textContent"));
          const fxState=await js("({bass:engine.state.bassBoost,master:engine.state.masterEnabled,bypass:engine.state.routeBypass})");
          await js("engine.setMasterEnable(true);engine.setRouteBypass(false);engine.setBassBoost(6);1");
          check('video DSP constructs processing branch only when selected and nonneutral',await until("WaveframeVideoPlayer.diagnostics().fxProcessors>0&&WaveframeVideoPlayer.diagnostics().fxRoute==='web'",2000));
          await js("engine.setRouteBypass(true);1");
          check('video external bypass releases processing nodes',await until("WaveframeVideoPlayer.diagnostics().fxProcessors===0&&WaveframeVideoPlayer.diagnostics().fxRoute==='dry'",2000));
          await js("engine.setBassBoost("+JSON.stringify(fxState.bass)+");engine.setMasterEnable("+JSON.stringify(fxState.master)+");engine.setRouteBypass("+JSON.stringify(fxState.bypass)+");1");
          const parked=await js("(async()=>{const p=WaveframeVideoPlayer;const el=document.getElementById('vpVideo');el.pause();el.currentTime=1;p.parkForAudio();return {...p.diagnostics(),src:document.getElementById('vpVideo').getAttribute('src')};})()");
          check('audio ownership parks video without losing selection',parked.parked&&!parked.session&&!parked.ticket&&!parked.fx&&!parked.saveTimer&&!parked.src&&parked.selected>=0,JSON.stringify(parked));
          await js("document.getElementById('vpPlay').click();1");
          check('parked video resumes from retained position',await until("(()=>{const v=document.getElementById('vpVideo');return !WaveframeVideoPlayer.diagnostics().parked&&v.readyState>=2&&v.currentTime>=.9&&!v.paused;})()",10000));
          await js("WaveframeVideoPlayer.parkForAudio();document.body.dispatchEvent(new KeyboardEvent('keydown',{key:' ',bubbles:true,cancelable:true}));1");
          check('parked video resumes via keyboard transport',await until("(()=>{const v=document.getElementById('vpVideo');return !WaveframeVideoPlayer.diagnostics().parked&&v.readyState>=2&&!v.paused;})()",10000));
          check('native stop IPC acknowledges idle native host',await js("waveframe.vpNativeStop()")===true);
          const unapproved = path.join(dir,'unapproved.mp4'); fs.copyFileSync(file, unapproved);
          const unauthorized = await js(`fetch('wfmedia://f/' + encodeURIComponent(${JSON.stringify(unapproved)})).then(r => r.status).catch(() => 'blocked')`);
          check('wfmedia rejects an unapproved media path', unauthorized === 404 || unauthorized === 'blocked', String(unauthorized));
          check('video existence IPC refuses unapproved local media',await js(`waveframe.vpExists([${JSON.stringify(unapproved)}]).then(r=>r[0]===false)`));
          check('player probe rejects unapproved media',await js(`waveframe.vpProbe(${JSON.stringify(unapproved)}).then(r=>r===null)`));
          check('player approved media probe returns actual audio codec independently of converter grants',await js(`waveframe.vpProbe(${JSON.stringify(file)}).then(r=>r?.video?.codec==='vp8'&&r.audio?.some(a=>a.codec==='vorbis'))`));
          const guard = await js("fetch('wfmedia://f/' + encodeURIComponent('C:\\Windows\\System32\\drivers\\etc\\hosts')).then((r) => r.status).catch(() => 'blocked')");
          check('wfmedia: refuses files that are not media / subtitles', guard === 404 || guard === 'blocked', String(guard));
          // MP4 is a separate required capability; a successful WebM fixture is not proof of H.264 playback.
          const mp4 = path.join(dir,'h264.mp4');
          const mp4Built = await new Promise(res => require('child_process').execFile(ff,['-hide_banner','-v','error','-y','-f','lavfi','-i','testsrc2=size=352x192:rate=25:duration=3','-f','lavfi','-i','sine=frequency=440:duration=3','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-movflags','+faststart','-shortest',mp4],{timeout:60000},err=>res(!err)));
          check('H.264/AAC MP4 test fixture generated',mp4Built && fs.existsSync(mp4),'MP4');
          // Exercise real embedded track metadata and text extraction, not just
          // a mocked codec list. FFprobe may be absent from a standalone install.
          const probeExe=await resolveProbe(ff);
          if(probeExe){
            const mkv=path.join(dir,'embedded.mkv'),sourceSub=path.join(dir,'embedded-fixture.srt');
            fs.writeFileSync(sourceSub,'1\n00:00:00,500 --> 00:00:02,000\nΕνσωματωμένος ελληνικός υπότιτλος\n','utf8');
            const mkvBuilt=await new Promise(res=>require('child_process').execFile(ff,['-hide_banner','-v','error','-y','-i',file,'-i',sourceSub,'-map','0:v:0','-map','1:s:0','-c:v','copy','-c:s','srt','-metadata:s:s:0','language=gre',mkv],{timeout:30000},err=>res(!err)));
            const tracks=mkvBuilt?await probeEmbedded(probeExe,localPath(mkv)):null;
            const track=tracks?.find(x=>x.language==='el'&&canExtract(x));
            const extracted=track?await extractEmbedded(ff,localPath(mkv),track):null;
            check('real MKV Greek subtitle metadata and SRT extraction',!!extracted&&extracted.text.includes('Ενσωματωμένος ελληνικός υπότιτλος'));
            if(extracted){
              const approvedMkv=localPath(mkv);remember(approvedMkv);
              const saved=await saveBesideVideo({video:approvedMkv,subtitle:extracted,language:'el',extensions:new Set(VIDEO_EXTS),approved:p=>approved.has(p)});
              check('real extracted MKV subtitle persisted adjacent',saved.ok&&fs.readFileSync(path.join(dir,saved.name),'utf8').includes('Ενσωματωμένος ελληνικός υπότιτλος'));
            }
          }

          if(mp4Built&&probeExe){
            const sub=path.join(dir,'embedded-fixture.srt'),mp4Sub=path.join(dir,'embedded-text.mp4');
            const made=await new Promise(res=>require('child_process').execFile(ff,['-hide_banner','-v','error','-y','-i',mp4,'-i',sub,'-map','0:v:0','-map','1:s:0','-map','1:s:0','-c:v','copy','-c:s','mov_text','-metadata:s:s:0','language=gre','-metadata:s:s:1','language=eng','-disposition:s:0','default','-disposition:s:1','forced',mp4Sub],{timeout:30000},err=>res(!err)));
            const safe=made?allowedFile(mp4Sub,PLAY_EXTS):null;
            check('real MP4 mov_text fixture with two subtitle tracks generated',!!safe);
            if(safe){
              const denied=await js('waveframe.vpSubEmbeddedList('+JSON.stringify(safe)+')');
              check('embedded MP4 probe refuses unapproved file',denied?.ok===false);
              remember(safe);
              const result=await js('waveframe.vpSubEmbeddedList('+JSON.stringify(safe)+')');
              const tr=result?.tracks?.find(t=>t.language==='el'&&t.codec==='mov_text');
              check('real approved MP4 IPC returns two text tracks and default disposition',result?.ok&&result.tracks.length===2&&!!tr&&tr.default&&tr.extractable,JSON.stringify(result));
              if(tr){
                const out=await js('waveframe.vpSubEmbeddedExtract('+JSON.stringify(safe)+','+tr.index+',false)');
                check('real selected MP4 text stream extracted as Greek SRT',out?.ok&&out.subtitle?.text.includes('Ενσωματωμένος ελληνικός υπότιτλος')&&!out.saved);
              }
            }
          }
          if(mp4Built && fs.existsSync(mp4)) {
            remember(allowedFile(mp4,PLAY_EXTS));
            await js(`window.WaveframeVideoPlayer.open(${JSON.stringify(mp4)});1`);
            const mp4Ok=await until("(() => {const v=document.getElementById('vpVideo');return v.readyState>=2 && v.videoWidth===352;})()",15000);
            check('H.264/AAC MP4 playback',mp4Ok,await js("(() => {const v=document.getElementById('vpVideo');return JSON.stringify({w:v.videoWidth,error:v.error?.code,message:v.error?.message,mp4:v.canPlayType('video/mp4'),ready:v.readyState});})()"));
            check('no stale subtitle track after source change',await js("document.getElementById('vpVideo').textTracks.length===0"),'new media');
            if(mp4Ok){
              await decodedAudio('H.264/AAC MP4');
              check('OS media route owns loaded video',await until("currentOsMedia().owner==='video'",3000));
              await js("routeMediaCommand('pause');1");
              check('OS media pause targets video',await until("document.getElementById('vpVideo').paused&&currentOsMedia().owner==='video'",3000));
              check('compact player uses actual video identity and suppresses music visuals',await until("document.getElementById('miniBarName').textContent===currentOsMedia().title&&document.getElementById('miniBarVis').disabled&&document.getElementById('miniVis').hidden&&document.getElementById('miniBarPlay').textContent==='▶'",3000));
              await js("document.getElementById('miniBarPlay').click();1");
              check('compact play resumes actual video through shared route',await until("!document.getElementById('vpVideo').paused&&currentOsMedia().owner==='video'&&document.getElementById('miniBarPlay').textContent==='⏸'",3000));
              await js("document.getElementById('miniBarPlay').click();1");
              check('compact pause targets actual video',await until("document.getElementById('vpVideo').paused&&currentOsMedia().owner==='video'",3000));
              await js("routeMediaCommand('play');1");
              check('OS media play resumes video',await until("!document.getElementById('vpVideo').paused&&currentOsMedia().owner==='video'",3000));
              await js("WaveframeVideoPlayer.parkForAudio();1");
              check('parked video releases OS media ownership',await until("currentOsMedia().owner==='audio'",3000));
              check('compact player restores music visualization capability after video parks',await until("!document.getElementById('miniBarVis').disabled&&!document.getElementById('miniVis').hidden",3000));
              // Real silent and AC-3 files: absence of decoded bytes is not
              // equivalent to absence of an audio stream. Never auto-switch here.
              const silent=path.join(dir,'video-no-audio.mp4'),ac3=path.join(dir,'video-ac3.mp4');
              const make=async(args)=>new Promise(res=>require('child_process').execFile(ff,args,{timeout:60000},err=>res(!err)));
              const silentBuilt=await make(['-hide_banner','-v','error','-y','-i',mp4,'-map','0:v:0','-c:v','copy','-an',silent]);
              const ac3Built=await make(['-hide_banner','-v','error','-y','-i',mp4,'-map','0:v:0','-map','0:a:0','-c:v','copy','-c:a','ac3',ac3]);
              check('silent and AC-3 video fixtures generated',silentBuilt&&ac3Built);
              if(silentBuilt){
                remember(allowedFile(silent,PLAY_EXTS));
                await js("document.getElementById('vpNativeFallback').checked=false;WaveframeVideoPlayer.open("+JSON.stringify(silent)+");1");
                check('real silent file correctly reports no audio stream',await until("document.getElementById('vpAudioNotice').dataset.state==='no-stream'",12000));
              }
              if(ac3Built){
                remember(allowedFile(ac3,PLAY_EXTS));
                const info=await js(`waveframe.vpProbe(${JSON.stringify(ac3)})`);
                check('real AC-3 fixture has identified audio stream',Array.isArray(info?.audio)&&info.audio.some(a=>a.codec==='ac3'));
                await js("WaveframeVideoPlayer.open("+JSON.stringify(ac3)+");1");
                const result=await until("(()=>{const v=document.getElementById('vpVideo'),n=document.getElementById('vpAudioNotice');return Number(v.webkitAudioDecodedByteCount)>0||n.dataset.state==='missing-decode'||!!v.error})()",15000);
                const detail=await js("(()=>{const v=document.getElementById('vpVideo');return JSON.stringify({decoded:v.webkitAudioDecodedByteCount,warning:document.getElementById('vpAudioNotice').dataset.state,error:v.error?.code})})()");
                check('AC-3 path either decodes, reports missing decode or explicit playback error',result,detail);
                await js("WaveframeVideoPlayer.open("+JSON.stringify(mp4)+");1");
                check('audio warning clears on next supported source',await until("document.getElementById('vpAudioNotice').hidden&&Number(document.getElementById('vpVideo').webkitAudioDecodedByteCount)>0",15000));
              }
            }
          }
        }
      }
      // Exercise the real packaged renderer -> IPC -> native executable
      // transition. Silent synthetic media deliberately does not require an
      // active physical endpoint; that is an independent strict release gate.
      if(process.env.WAVEFRAME_SELFTEST==='1'&&app.isPackaged&&process.env.OPSIS_PACKAGED_SELFTEST_EXE){
        const transitionFile=path.join(dir,'native-transition.mp4');
        const ready=!!ff&&nativeHost.available()&&await new Promise(res=>require('child_process').execFile(ff,['-hide_banner','-v','error','-y','-f','lavfi','-i','testsrc2=size=320x180:rate=25:duration=30','-an','-c:v','libx264','-pix_fmt','yuv420p','-movflags','+faststart',transitionFile],{timeout:60000},err=>res(!err)));
        check('packaged native transition fixture and executable available',ready);
        if(ready){
          remember(allowedFile(transitionFile,PLAY_EXTS));
          fs.writeFileSync(path.join(dir,'native-transition.srt'),'1\n00:00:01,000 --> 00:00:10,000\nΕλληνικός υπότιτλος\n','utf8');
          try{
            await js("showTab('video');document.getElementById('vpNativeFallback').checked=false;setMixedMode('off');WaveframeVideoPlayer.open("+JSON.stringify(transitionFile)+");1");
            const chromium=await until("(()=>{const v=document.getElementById('vpVideo'),d=WaveframeVideoPlayer.diagnostics();return d.session&&d.ticket&&v.readyState>=2&&v.duration>=29&&d.subtitleEditorCues===1})()",15000);
            check('transition starts with actual Chromium source and Greek cue',chromium);
            if(chromium){
              await js("(()=>{const v=document.getElementById('vpVideo'),s=document.getElementById('vpVolume');v.pause();v.currentTime=2;s.value='37';s.dispatchEvent(new Event('input'));document.getElementById('vpMute').click();return 1})()");
              await until("!document.getElementById('vpVideo').seeking&&Math.abs(document.getElementById('vpVideo').currentTime-2)<.15",4000);
              await js("document.getElementById('vpNativeDecode').value='none';document.getElementById('vpNative').click();1");
              const nativeReady=await until("(()=>{const d=WaveframeVideoPlayer.diagnostics();return d.nativeActive&&!d.session&&!d.ticket&&!d.fx&&!d.saveTimer&&!d.chromiumSubtitleTrack&&!document.getElementById('vpVideo').getAttribute('src')&&d.subtitleEditorCues===1})()",18000);
              check('real native handoff releases Chromium source, ticket, cues and audio graph',nativeReady,JSON.stringify(nativeHost.status()));
              if(nativeReady){
                const initial=nativeHost.status();
                check('LibVLC ready follows actual decode and restored initial position',initial.playbackStats?.decodedVideo>0&&initial.positionMs>=1500&&initial.durationMs>=29000,JSON.stringify(initial));
                const pauseQueued=await js("WaveframeVideoPlayer.mediaCommand('pause')");
                check('native pause accepted by renderer transport queue',pauseQueued===true);
                const paused=pauseQueued===true&&await until("waveframe.vpNativeStatus().then(s=>s.phase==='playing'&&s.playing===false&&s.durationMs>0)",6000);
                check('native pause acknowledged by real host status',paused);
                const sought=await js("WaveframeVideoPlayer.mediaCommand('seek',200)");
                check('native seek accepted by renderer transport queue',sought===true);
                const seekVerified=sought&&await until("waveframe.vpNativeStatus().then(s=>Math.abs(s.positionMs-6000)<500&&s.playing===false)",6000);
                check('native seek uses actual host position',seekVerified,JSON.stringify(nativeHost.status()));
                const audioState=nativeHost.status();
                const rejected=await nativeHost.command(audioState.session,'audio-level',62);
                check('silent native source rejects audio command without selected stream',audioState.audioTrack===-1&&rejected.ok===false);
                check('silent native status preserves intended volume and mute in media progress',await js("(()=>{const a=WaveframeVideoPlayer.mediaProgress();return a?.volume===37&&a.muted===true})()"));
                if(paused&&seekVerified){
                  await new Promise(r=>setTimeout(r,1100));
                  await js("showTab('video');document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'b',bubbles:true,cancelable:true}));1");
                  check('native bookmark records actual six-second position',await js("Array.from(document.querySelectorAll('#vpBookmarks .vp-name')).some(b=>b.textContent.includes('0:06'))"));
                }
                const selectedTrack=await until("waveframe.vpNativeStatus().then(s=>Number.isInteger(s.subtitleTrack)&&s.subtitleTrack>=0)",6000);
                check('native Greek sidecar has actual selected subtitle track',selectedTrack);
                await js("document.getElementById('vpSubDelayExact').value='-20';document.getElementById('vpSubDelayExact').dispatchEvent(new Event('change'));1");
                check('all clipped native cues disable the previous track',await until("waveframe.vpNativeStatus().then(s=>s.subtitleTrack===-1)",6000));
                await js("document.getElementById('vpSubReset').click();1");
                check('reset after clipped cues restores actual native subtitle selection',await until("waveframe.vpNativeStatus().then(s=>Number.isInteger(s.subtitleTrack)&&s.subtitleTrack>=0)",6000));
                await js("document.getElementById('vpSubEditText').value='Διορθωμένος υπότιτλος';document.getElementById('vpSubEditApply').click();1");
                check('native subtitle editor retains edited cue without Chromium text track',await js("WaveframeVideoPlayer.diagnostics().subtitleEditorCues===1&&!WaveframeVideoPlayer.diagnostics().chromiumSubtitleTrack&&document.getElementById('vpSubEditText').value==='Διορθωμένος υπότιτλος'"));
                // Deliberately different inactive music gain must not leak into
                // the native-to-Chromium return, even on a silent video.
                await js("engine.setVolume(.81);engine.setMuted(false);document.getElementById('vpNativeStop').click();1");
                const returned=await until("(()=>{const d=WaveframeVideoPlayer.diagnostics(),v=document.getElementById('vpVideo');return !d.nativeActive&&!d.nativeStopping&&!d.nativeStopUnconfirmed&&d.session&&d.ticket&&v.readyState>=2&&v.currentTime>=5.4&&Array.from(v.textTracks).some(t=>t.mode==='showing'&&t.cues?.[0]?.text==='Διορθωμένος υπότιτλος')})()",18000);
                check('real return to Chromium restores native position and edited Greek cue',returned&&!nativeHost.busy(),JSON.stringify(nativeHost.status()));
                check('return from silent native source preserves 37 percent and mute',await js("(()=>{const v=document.getElementById('vpVideo');return Math.abs(v.volume-.37)<.001&&v.muted===true})()"));
                await js("document.getElementById('vpMute').click();1");
                check('unmute after native return restores 37 percent',await js("(()=>{const v=document.getElementById('vpVideo');return Math.abs(v.volume-.37)<.001&&!v.muted})()"));
                check('native return remains common video owner at restored gain',await js("(()=>{const a=mixedAudioState();return a?.owner==='video'&&a.volume===37&&!a.muted})()"));
                await js("document.getElementById('vpNative').click();1");
                const second=await until("WaveframeVideoPlayer.diagnostics().nativeActive&&document.getElementById('vpNativeSubtitleTrack').options.length>1",18000);
                check('second LibVLC session exposes native subtitle selector',second);
                if(second){
                  await js("(()=>{const s=document.getElementById('vpNativeSubtitleTrack');s.value='-1';s.dispatchEvent(new Event('change'));return 1})()");
                  const offConfirmed=await until("waveframe.vpNativeStatus().then(s=>s.subtitleTrack===-1&&!document.getElementById('vpNativeSubtitleTrack').disabled)",7000);
                  check('explicit native subtitle off confirmed through renderer control',offConfirmed);
                  await js("document.getElementById('vpNativeStop').click();1");
                  const noCue=await until("(()=>{const v=document.getElementById('vpVideo'),d=WaveframeVideoPlayer.diagnostics();return !d.nativeActive&&d.session&&v.readyState>=2&&d.subtitleEditorCues===1&&Array.from(v.textTracks).every(t=>t.mode==='disabled')})()",18000);
                  check('native off survives Chromium return without losing editor text',noCue);
                  if(noCue){
                    await js("(()=>{const s=document.getElementById('vpSubTrack');s.dispatchEvent(new Event('change'));return 1})()");
                    check('explicit editor selection restores edited cue after native off',await until("Array.from(document.getElementById('vpVideo').textTracks).some(t=>t.mode==='showing'&&t.cues?.[0]?.text==='Διορθωμένος υπότιτλος')",5000));
                  }
                }
              }
            }
          }finally{
            await js("document.getElementById('vpCloseMedia').click();1").catch(()=>{});
            const stopped=await nativeHost.stop();
            check('packaged native transition releases host on cleanup',stopped&&!nativeHost.busy());
            if(stopped){
              const styled="[Script Info]\nScriptType: v4.00+\nPlayResX: 320\nPlayResY: 180\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Default,Arial,24,&H0000FFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,1,0,2,10,10,10,1\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\nDialogue: 0,0:00:00.50,0:00:12.00,Default,,0,0,0,,{\\i1}Ελληνικός υπότιτλος{\\i0}\n";
              try{
                const opened=await nativeHost.open(transitionFile,'libvlc',1000,{format:'ass',text:styled},null,'none');
                const selected=opened.ok&&await until("waveframe.vpNativeStatus().then(s=>s.subtitleTrack>=0&&s.playbackStats?.decodedVideo>0)",6000);
                check('actual LibVLC accepts and selects styled ASS sidecar',opened.ok&&opened.subtitleAccepted===true&&selected,JSON.stringify(nativeHost.status()));
                if(opened.ok){
                  const swapped=await nativeHost.replaceSubtitle(opened.session,'1\n00:00:00,500 --> 00:00:12,000\nΑπλό κείμενο\n');
                  check('styled session accepts numbered SRT replacement',swapped.ok,JSON.stringify(swapped));
                  const rowsReady=await until("waveframe.vpNativeStatus().then(s=>s.subtitleTracks?.length>0)",5000);
                  const rows=nativeHost.status().subtitleTracks||[],id=rows[0]?.id;
                  check('real LibVLC subtitle track inventory has bounded session ids',rowsReady&&rows.length<=16&&Number.isInteger(id),JSON.stringify(rows));
                  const invalid=await nativeHost.command(opened.session,'subtitle-track',2147483647);
                  check('unknown native subtitle track rejected before command',invalid.ok===false&&invalid.code==='unknown-subtitle-track');
                  if(Number.isInteger(id)){
                    const off=await nativeHost.command(opened.session,'subtitle-track',-1);
                    check('real native subtitle off confirmed',off.ok&&await until("waveframe.vpNativeStatus().then(s=>s.subtitleTrack===-1)",5000));
                    const on=await nativeHost.command(opened.session,'subtitle-track',id);
                    check('real native subtitle selection confirmed by host readback',on.ok&&await until("waveframe.vpNativeStatus().then(s=>s.subtitleTrack==="+id+")",5000));
                  }
                }
              }finally{check('styled native session stops cleanly',await nativeHost.stop());}
              // Dedicated production renderer -> native host -> Chromium -> native
              // round trip. Silent AAC streams distinguish track identity without
              // asking a VM to certify physical loudspeaker output.
              const multiAudio=path.join(dir,'native-dual-audio.mp4');
              const madeMultiAudio=await new Promise(res=>require('child_process').execFile(ff,['-hide_banner','-v','error','-y','-f','lavfi','-i','testsrc2=size=160x90:rate=15:duration=45','-f','lavfi','-i','anullsrc=r=48000:cl=mono','-f','lavfi','-i','anullsrc=r=48000:cl=stereo','-map','0:v','-map','1:a','-map','2:a','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-metadata:s:a:0','language=eng','-metadata:s:a:1','language=ell','-metadata:s:a:0','handler_name=English','-metadata:s:a:1','handler_name=Greek','-disposition:a:0','default','-disposition:a:1','0','-t','45','-movflags','+faststart',multiAudio],{timeout:60000},err=>res(!err)));
              const allowedMultiAudio=madeMultiAudio?allowedFile(multiAudio,PLAY_EXTS):null;
              check('real two-track AAC MP4 fixture generated',!!allowedMultiAudio);
              if(allowedMultiAudio){
                remember(allowedMultiAudio);
                try{
                  await js("showTab('video');setMixedMode('off');document.getElementById('vpNativeFallback').checked=false;WaveframeVideoPlayer.open("+JSON.stringify(multiAudio)+");1");
                  const chromiumReady=await until("(()=>{const v=document.getElementById('vpVideo'),d=WaveframeVideoPlayer.diagnostics();return d.session&&d.ticket&&!d.nativeActive&&v.readyState>=2&&v.videoWidth===160&&v.duration>=44})()",15000);
                  check('dual-audio source starts in actual Chromium player',chromiumReady);
                  if(chromiumReady){
                    await js("(()=>{const v=document.getElementById('vpVideo');v.pause();v.currentTime=1;v.muted=true;return 1})()");
                    await until("!document.getElementById('vpVideo').seeking",3000);
                    await js("document.getElementById('vpNativeDecode').value='none';document.getElementById('vpNative').click();1");
                    const readyAudio=await until("WaveframeVideoPlayer.diagnostics().nativeActive&&!document.getElementById('vpNativeAudioTrack').disabled&&document.getElementById('vpNativeAudioTrack').options.length===2",18000);
                    const firstAudio=nativeHost.status();
                    const rows=firstAudio.audioTracks||[];
                    const choice=rows.find(r=>r.id!==firstAudio.audioTrack&&rows.filter(x=>x.name===r.name).length===1);
                    check('actual two named audio tracks exposed in renderer',readyAudio&&rows.length===2&&!!choice&&firstAudio.audioTracksTruncated!==true,JSON.stringify({selected:firstAudio.audioTrack,rows,readyAudio}));
                    if(readyAudio&&choice){
                      // Do not infer success from the setter ACK. Both the
                      // native status and the translated UI readback must agree.
                      await js("(()=>{const a=document.getElementById('vpNativeAudioTrack');a.value="+JSON.stringify(String(choice.id))+";a.dispatchEvent(new Event('change'));return 1})()");
                      const confirmed=await until("waveframe.vpNativeStatus().then(s=>s.audioTrack==="+choice.id+"&&!document.getElementById('vpNativeAudioTrack').disabled&&document.getElementById('vpNativeTrackStatus').textContent===t('vp.audioTrackConfirmed'))",12000);
                      check('actual native audio selection confirmed by host readback and UI',confirmed,JSON.stringify(nativeHost.status()));
                      const rejected=await nativeHost.command(firstAudio.session,'audio-track',2147483647);
                      check('unknown native audio track rejected before command',rejected?.ok===false&&rejected.code==='unknown-audio-track');
                      if(confirmed){
                        await js("document.getElementById('vpNativeStop').click();1");
                        const returned=await until("(()=>{const d=WaveframeVideoPlayer.diagnostics(),v=document.getElementById('vpVideo');return !d.nativeActive&&!d.nativeStopping&&!d.nativeStopUnconfirmed&&d.session&&d.ticket&&v.readyState>=2&&v.videoWidth===160})()",18000);
                        check('dual-audio native return releases old host',returned&&!nativeHost.busy());
                        if(returned){
                          await js("document.getElementById('vpVideo').pause();document.getElementById('vpNative').click();1");
                          const name=JSON.stringify(choice.name),oldSession=JSON.stringify(firstAudio.session);
                          const restored=await until("waveframe.vpNativeStatus().then(s=>s.session!=="+oldSession+"&&s.audioTracks?.find(r=>r.id===s.audioTrack)?.name==="+name+"&&WaveframeVideoPlayer.diagnostics().nativeActive&&!document.getElementById('vpNativeAudioTrack').disabled&&document.getElementById('vpNativeTrackStatus').textContent===t('vp.audioTrackConfirmed'))",22000);
                          check('audio intent restored by unique name in a real new LibVLC session',restored,JSON.stringify({oldSession:firstAudio.session,expected:choice.name,current:nativeHost.status()}));
                        }
                      }
                    }
                  }
                }finally{
                  await js("document.getElementById('vpCloseMedia').click();1").catch(()=>{});
                  const clean=await nativeHost.stop();
                  check('dual-audio session cleanup releases real native host',clean&&!nativeHost.busy());
                }
              }
              // Original synthetic PGS bitmap, no external content or download.
              // Black frame + white rectangle makes real bitmap compositing
              // measurable independently of fonts, language and audio devices.
              const u16=n=>{const b=Buffer.alloc(2);b.writeUInt16BE(n);return b;};
              const u24=n=>Buffer.from([n>>16&255,n>>8&255,n&255]);
              const segment=(pts,type,body)=>{const head=Buffer.alloc(13);head.write('PG');head.writeUInt32BE(pts,2);head[10]=type;head.writeUInt16BE(body.length,11);return Buffer.concat([head,body]);};
              const display=(pts,num,show)=>{
                const pack=(...b)=>Buffer.concat(b);
                let pcs=pack(u16(320),u16(180),Buffer.from([0x10]),u16(num),Buffer.from([show?0x80:0,0,0,show?1:0]));
                if(show)pcs=pack(pcs,u16(0),Buffer.from([0,0]),u16(120),u16(125));
                const parts=[segment(pts,0x16,pcs)];
                if(show){
                  const rle=Buffer.concat(Array.from({length:24},()=>Buffer.from([0,0xc0,80,1,0,0])));
                  parts.push(segment(pts,0x17,pack(Buffer.from([1,0]),u16(120),u16(125),u16(80),u16(24))),
                    segment(pts,0x14,Buffer.from([0,0,0,16,128,128,0,1,235,128,128,255])),
                    segment(pts,0x15,pack(u16(0),Buffer.from([0,0xc0]),u24(rle.length+4),u16(80),u16(24),rle)));
                }
                parts.push(segment(pts,0x80,Buffer.alloc(0)));return Buffer.concat(parts);
              };
              const sup=path.join(dir,'bitmap-fixture.sup'),bitmap=path.join(dir,'bitmap-fixture.mkv');
              fs.writeFileSync(sup,Buffer.concat([display(90000,0,true),display(2520000,1,false)]));
              const builtBitmap=await new Promise(res=>require('child_process').execFile(ff,['-hide_banner','-v','error','-y','-f','lavfi','-i','color=c=black:s=320x180:r=25:d=30','-i',sup,'-map','0:v','-map','1:s','-map','1:s','-c:v','libx264','-c:s:0','copy','-c:s:1','dvdsub','-metadata:s:s:0','language=eng','-metadata:s:s:1','language=gre',bitmap],{timeout:60000},err=>res(!err)));
              const safeBitmap=builtBitmap?allowedFile(bitmap,PLAY_EXTS):null;
              check('real synthetic PGS and VobSub MKV fixture generated',!!safeBitmap);
              if(safeBitmap){
                remember(safeBitmap);
                const probe=await resolveProbe(ff),tracks=probe?await probeEmbedded(probe,safeBitmap):null;
                check('PGS and DVD subtitle streams identified but not offered as text extraction',tracks?.length===2&&tracks.some(t=>t.codec==='hdmv_pgs_subtitle')&&tracks.some(t=>t.codec==='dvd_subtitle')&&tracks.every(t=>!canExtract(t)),JSON.stringify(tracks));
                try{
                  const opened=await nativeHost.open(safeBitmap,'libvlc',0,null,null,'none');
                  const ready=opened.ok&&await until("waveframe.vpNativeStatus().then(s=>s.subtitleTracks?.length===2&&s.playbackStats?.decodedVideo>0)",6000);
                  const ids=(nativeHost.status().subtitleTracks||[]).map(t=>t.id);
                  check('LibVLC exposes two actual bitmap subtitle tracks',ready&&ids.length===2,JSON.stringify(ids));
                  if(ready){
                    const whitePixels=async()=>{
                      const snap=await nativeHost.snapshot(opened.session);
                      if(!snap.ok)return null;
                      const img=require('electron').nativeImage.createFromBuffer(Buffer.from(snap.bytes));
                      if(img.isEmpty())return null;
                      const pixels=img.toBitmap();let white=0;
                      for(let j=0;j<pixels.length;j+=4)if(pixels[j]>180&&pixels[j+1]>180&&pixels[j+2]>180)white++;
                      return white;
                    };
                    const capture=async (visible)=>{
                      let count=null;
                      for(let attempt=0;attempt<5;attempt++){
                        count=await whitePixels();if(count!==null&&(visible?count>500:count<50))break;
                        await new Promise(r=>setTimeout(r,200));
                      }
                      return count;
                    };
                    for(const id of ids){
                      const result=await nativeHost.command(opened.session,'subtitle-track',id);
                      const selected=result.ok&&await until("waveframe.vpNativeStatus().then(s=>s.subtitleTrack==="+id+")",5000);
                      const sought=selected&&await nativeHost.command(opened.session,'seek',0);
                      const moving=sought?.ok&&await until("waveframe.vpNativeStatus().then(s=>s.positionMs>=1500&&s.positionMs<10000&&s.playbackStats?.decodedVideo>0)",8000);
                      const white=moving?await capture(true):null;
                      check('actual bitmap subtitle rendered pixels for native track '+id,white!==null&&white>500,JSON.stringify({selected,moving,white}));
                    }
                    const off=await nativeHost.command(opened.session,'subtitle-track',-1);
                    const disabled=off.ok&&await until("waveframe.vpNativeStatus().then(s=>s.subtitleTrack===-1)",5000);
                    const black=disabled?await capture(false):null;
                    check('native bitmap subtitles off removes rendered white pixels',black!==null&&black<50,JSON.stringify({disabled,white:black}));
                  }
                }finally{check('bitmap native session stops cleanly',await nativeHost.stop());}
              }
            }
          }
        }
      }
      if(process.env.WAVEFRAME_SELFTEST==='1'&&process.env.OPSIS_PUBLIC_SUBTITLE_FIXTURE==='1'){
        const source=path.join(__dirname,'public-subtitle-fixture'),file=path.join(source,'sintel.mp4'),sub=path.join(source,'sintel.en.vtt');
        const approvedFile=allowedFile(file,PLAY_EXTS);
        const expected=require('./renderer/vplib').subtitleToVtt(readSubtitle(sub).text,'vtt',0).entries;
        remember(approvedFile);
        await js("document.querySelector('.tab-btn[data-tab=\"video\"]').click();loadVideoPlayer().then(()=>1)");
        await js("WaveframeVideoPlayer.open("+JSON.stringify(file)+");1");
        const ready=await until("document.getElementById('vpVideo').readyState>=2&&document.getElementById('vpVideo').videoWidth>0&&Array.from(document.getElementById('vpVideo').textTracks).some(t=>t.mode==='showing'&&t.cues?.length>=2)",15000);
        check('public MDN Sintel video and downloaded WebVTT loaded',ready,expected.length+' parsed cues');
        const cue=expected[1],mid=(cue.start+cue.end)/2;
        await js("(()=>{const v=document.getElementById('vpVideo');v.pause();v.currentTime="+mid+";return 1})()");
        const matches=await until("!document.getElementById('vpVideo').seeking&&Array.from(document.getElementById('vpVideo').textTracks).some(t=>Array.from(t.activeCues||[]).some(c=>c.text==="+JSON.stringify(cue.text)+"))",6000);
        check('downloaded public subtitle active at matching source time',matches,mid+' s');
        await new Promise(r=>setTimeout(r,250));
        fs.writeFileSync(path.join(source,'sintel-caption.png'),(await win.webContents.capturePage()).toPNG());
        await js("document.getElementById('vpSubDelayExact').value='2';document.getElementById('vpSubDelayExact').dispatchEvent(new Event('change'));1");
        const target=cue.start+2+.25;
        await js("document.getElementById('vpVideo').currentTime="+target+";1");
        const shifted=await until("!document.getElementById('vpVideo').seeking&&Array.from(document.getElementById('vpVideo').textTracks).some(t=>Array.from(t.activeCues||[]).some(c=>c.text==="+JSON.stringify(cue.text)+"&&Math.abs(c.startTime-"+(cue.start+2)+")<.001))",6000);
        check('downloaded public subtitle follows 2s timing correction',shifted,target+' s');
        fs.writeFileSync(path.join(source,'sintel-caption-synced.png'),(await win.webContents.capturePage()).toPNG());
        // Real soundtrack, original MDN captions and an intentionally shifted copy.
        // Energy correlation can legitimately abstain on a music/effects-heavy clip.
        const usable=expected.filter(c=>c.start>=2&&c.end<=Number.MAX_SAFE_INTEGER).map(c=>({start:c.start,end:c.end}));
        const original=await js("waveframe.vpSubAutoSync("+JSON.stringify({path:file,cues:usable})+")");
        const shiftedCues=usable.map(c=>({start:c.start+2,end:c.end+2}));
        const shiftedAudio=await js("waveframe.vpSubAutoSync("+JSON.stringify({path:file,cues:shiftedCues})+")");
        const consistent=original?.ok&&shiftedAudio?.ok&&Math.abs(original.scale-shiftedAudio.scale)<.001&&Math.abs((shiftedAudio.delay-original.delay)+2*original.scale)<=.35;
        const evidence={source:"MDN Sintel",artificialDelaySeconds:2,original,shifted:shiftedAudio,consistent:!!consistent,originalOffsetWithin1s:original?.ok?Math.abs(original.delay)<=1:null};
        fs.writeFileSync(path.join(source,'sintel-audio-sync.json'),JSON.stringify(evidence,null,2));
        console.log('INFO real soundtrack audio-sync '+JSON.stringify(evidence));
        check('real soundtrack sync returns explicit suggestion or abstention',typeof original?.ok==='boolean'&&typeof shiftedAudio?.ok==='boolean');
        check('real soundtrack rejects known weak false alignment',!shiftedAudio?.ok||consistent,JSON.stringify(evidence));

      }
      // Real file decode + authorized IPC + timing estimator. The waveform
      // is synthetic and has known irregular audio activity, not spoken words.
      if(ff){
        const cues=[{start:2,end:3.1},{start:6,end:7.7},{start:11,end:12.4},{start:18,end:20.3},{start:27,end:28.2},{start:36,end:38.5},{start:46,end:47.5},{start:53,end:55.1}];
        const rate=8000,seconds=65,samples=rate*seconds;
        const wav=Buffer.alloc(44+samples*2);
        wav.write('RIFF',0);wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(rate,24);wav.writeUInt32LE(rate*2,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(samples*2,40);
        for(const c of cues){const a=Math.round((c.start+1.7)*rate),b=Math.round((c.end+1.7)*rate);for(let i=a;i<b;i++)wav.writeInt16LE(Math.round(10000*Math.sin(i*2*Math.PI*440/rate)),44+i*2);}
        const file=path.join(dir,'audio-sync.wav');fs.writeFileSync(file,wav);
        const req={path:file,cues};
        const denied=await js("waveframe.vpSubAutoSync("+JSON.stringify(req)+")");
        check('audio sync refuses unapproved source',denied?.code==='denied');
        remember(allowedFile(file,PLAY_EXTS));
        const result=await js("waveframe.vpSubAutoSync("+JSON.stringify(req)+")");
        check('real FFmpeg audio activity sync recovers 1.7s offset',result?.ok&&Math.abs(result.delay-1.7)<=.15&&result.scale===1,JSON.stringify(result));
        const silent=path.join(dir,'audio-sync-silence.wav');wav.fill(0,44);fs.writeFileSync(silent,wav);remember(allowedFile(silent,PLAY_EXTS));
        const silence=await js("waveframe.vpSubAutoSync("+JSON.stringify({path:silent,cues})+")");
        check('real FFmpeg silent audio gives no sync suggestion',silence?.ok===false,JSON.stringify(silence));
      }
      if(process.env.WAVEFRAME_SELFTEST==='1'&&process.env.OPSIS_PACKAGED_SELFTEST_EXE){
        const nativeStatus=await js('waveframe.vpNativeStatus()');
        check('packaged native host discovered in resources',app.isPackaged&&nativeStatus?.available===true);
      }
      const ttml=await js("WaveframeVp.subtitleToVtt('<tt xmlns=\"http://www.w3.org/ns/ttml\"><body><div><p begin=\"1.2s\" dur=\"2s\">Γεια<br/>κόσμε</p><p begin=\"4s\" end=\"5s\">Second</p></div></body></tt>','ttml',500)");
      check('TTML absolute media timing and Greek multiline text',ttml.cues===2&&ttml.entries[0].start===1.7&&ttml.entries[0].end===3.7&&ttml.entries[0].text==='Γεια\nκόσμε');
      const rejected=await js("WaveframeVp.subtitleToVtt('<!DOCTYPE tt [<!ENTITY x SYSTEM \"file:///C:/test\">]><tt><body><p begin=\"1s\" end=\"2s\">&x;</p></body></tt>','ttml',0)");
      check('TTML rejects DTD and external entity input',rejected.cues===0);
      const codecReport = await inventory();
      check('Windows codec inventory returns bounded registry metadata', process.platform !== 'win32' || (codecReport.status==='ok' && Array.isArray(codecReport.packs) && Array.isArray(codecReport.filters) && Array.isArray(codecReport.transforms)), JSON.stringify({status:codecReport.status,reason:codecReport.reason||null,arch:codecReport.arch,packs:codecReport.packs.length,filters:codecReport.filters.length,transforms:codecReport.transforms.length}));
      /* photo editor */
      const { nativeImage } = require('electron');
      const W = 64, H = 48, buf = Buffer.alloc(W * H * 4);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; buf[i] = 40 + x * 2; buf[i + 1] = 90; buf[i + 2] = 160 - y; buf[i + 3] = 255; } // BGRA
      const png = path.join(dir, 'photo.png'); fs.writeFileSync(png, nativeImage.createFromBitmap(buf, { width: W, height: H }).toPNG());
      let tiffDropFixture=null;
      if(ff){
        let tif=path.join(dir,'import-fixture.tiff');
        const made=await require('./conv-engine').runFfmpeg(ff,['-hide_banner','-v','error','-i',png,'-frames:v','1','-c:v','tiff','-pix_fmt','rgb24',tif],{timeoutMs:15000}).promise;
        if(made.code===0&&fs.existsSync(tif)){
          // Gallery rows and batch grants use the canonical path; a temp folder given as a Windows 8.3
          // short name (CI runners) must be expanded before the fixture compares or copies it.
          tif=require('./local-media-policy').localPath(tif)||tif;
          const original=fs.readFileSync(tif);
          // A separate, ungranted file verifies the renderer drop never grants its path.
          const dropPath=path.join(dir,'ungranted-drop.tiff');fs.writeFileSync(dropPath,original);
          tiffDropFixture={path:dropPath,base64:original.toString('base64')};
          check('TIFF import denies unapproved file',await js("waveframe.photoRead("+JSON.stringify(tif)+")")===null);
          const blobCode="Uint8Array.from(atob("+JSON.stringify(original.toString('base64'))+"),c=>c.charCodeAt(0))";
          const dropped=await js("waveframe.photoDecodeTiffBlob("+blobCode+")");
          check('TIFF byte IPC decodes actual input without granting its path',!!dropped?.bytes&&JSON.stringify(require('./renderer/photolib').headerSize(new Uint8Array(dropped.bytes)))===JSON.stringify({width:W,height:H})&&await js("waveframe.photoRead("+JSON.stringify(tif)+")")===null&&fs.readFileSync(tif).equals(original));
          approveImage(tif);
          const decoded=await js("waveframe.photoRead("+JSON.stringify(tif)+")");
          check('real FFmpeg TIFF import returns matching PNG dimensions and preserves source',decoded?.importedFormat==='TIFF'&&!!decoded?.bytes&&JSON.stringify(require('./renderer/photolib').headerSize(new Uint8Array(decoded.bytes)))===JSON.stringify({width:W,height:H})&&fs.readFileSync(tif).equals(original));
          const tiffRows=approveGallery([tif]),tiffEvent={sender:win.webContents,senderFrame:win.webContents.mainFrame};
          check('TIFF gallery admits selected image',tiffRows.length===1&&tiffRows[0].path===tif);
          const thumb=await js("waveframe.photoThumbnail("+JSON.stringify(tif)+",'')");
          check('TIFF gallery produces real thumbnail',typeof thumb?.payload==='string'&&thumb.payload.startsWith('data:image/png;base64,'));
          const cached=await js("waveframe.photoThumbnail("+JSON.stringify(tif)+","+JSON.stringify(thumb?.version)+")");
          check('TIFF thumbnail reuses unchanged cache',cached?.unchanged===true);
          const out=path.join(dir,'tiff-batch');fs.mkdirSync(out);
          const token=createPhotoBatch(tiffEvent,out,[tif],'webp');
          if(token){
            const r=await js("waveframe.photoRead("+JSON.stringify(tif)+","+JSON.stringify(token)+")");
            check('TIFF batch editing receives decoded PNG not original TIFF',r?.importedFormat==='TIFF'&&!!r?.bytes&&!Object.hasOwn(r,'captureToken'));
            photoBatch=null;
          }else check('TIFF batch grant created',false);
          const copyToken=createPhotoBatch(tiffEvent,out,[tif],'copy','album');
          if(copyToken){
            const copied=await js("waveframe.photoBatchCopy("+JSON.stringify(copyToken)+","+JSON.stringify(tif)+")");
            const dest=path.join(out,'album-001.tiff');
            check('TIFF numbered copy preserves original bytes and extension',copied?.ok&&fs.existsSync(dest)&&fs.readFileSync(dest).equals(original)&&fs.readFileSync(tif).equals(original));
          }else check('TIFF copy grant created',false);
          photoBatch=null;galleryGrants.clear();
        }else check('TIFF import fixture generated',false);
      }
      const deniedPhoto=await js(`waveframe.photoRead(${JSON.stringify(png)}).then(r=>r===null)`);
      check('photo IPC denies unapproved image path',deniedPhoto);
      approveImage(png);
      await js("document.querySelector('.tab-btn[data-tab=\"photo\"]').click(); loadPhoto().then(() => 1)");
      await until("!!window.WaveframePhotoUi", 8000);
      check('empty photo editor disables document-dependent actions',await js("['phSave','phCloseMedia','phAuto','phLookApply','phCrop','ph_exposure','phHslHue'].every(id=>document.getElementById(id).disabled)&&!document.getElementById('phOpen').disabled"));
      if(tiffDropFixture){
        const dropScript="(()=>{const dt=new DataTransfer();dt.items.add(new File([Uint8Array.from(atob("+JSON.stringify(tiffDropFixture.base64)+"),c=>c.charCodeAt(0))],'ungranted-drop.tiff',{type:'image/tiff'}));document.getElementById('phDrop').dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true}));return true;})()";
        await js(dropScript);
        const opened=await until("document.getElementById('phCanvas').width===64&&document.getElementById('phCanvas').height===48&&document.getElementById('phSourceInfo').textContent.startsWith('ungranted-drop.tiff')&&!document.getElementById('phOpen').disabled&&!document.getElementById('phSave').disabled",30000);
        check('TIFF renderer drop opens real decoded pixels without disk permission',opened&&await js("waveframe.photoRead("+JSON.stringify(tiffDropFixture.path)+")")===null&&fs.readFileSync(tiffDropFixture.path).toString('base64')===tiffDropFixture.base64);
        await js("(()=>{const dt=new DataTransfer();dt.items.add(new File([new Uint8Array([1,2,3])],'invalid.tiff',{type:'image/tiff'}));document.getElementById('phDrop').dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true}));return true;})()");
        check('invalid TIFF drop retains existing document and re-enables actions',await until("document.getElementById('phCanvas').width===64&&document.getElementById('phSourceInfo').textContent.startsWith('ungranted-drop.tiff')&&document.getElementById('phInfo').textContent===t('ph.cantOpen')&&!document.getElementById('phOpen').disabled&&!document.getElementById('phSave').disabled",5000));
        await js("document.getElementById('phCloseMedia').click();1");
        check('closing TIFF drop releases editor before ordinary photo tests',await until("document.getElementById('phCloseMedia').disabled&&!document.getElementById('phDrop').classList.contains('has-media')",5000));
      }
      {
        const original=fs.readFileSync(png),parts=[original.subarray(0,8)],chunk=Buffer.alloc(13);chunk.writeUInt32BE(1);chunk.write('sRGB',4);chunk.writeUInt32BE(require('node:zlib').crc32(chunk.subarray(4,9)),9);
        for(let p=8;p+12<=original.length;){const n=original.readUInt32BE(p),type=original.toString('ascii',p+4,p+8),next=p+12+n;if(next>original.length)break;if(!['iCCP','sRGB','gAMA','cHRM'].includes(type))parts.push(original.subarray(p,next));if(type==='IHDR')parts.push(chunk);p=next;}
        const tagged=Buffer.concat(parts),file=path.join(dir,'source-srgb.png');fs.writeFileSync(file,tagged);approveImage(file);
        await js("WaveframePhotoUi.open("+JSON.stringify(file)+");1");
        check('source profile inspector displays actual declared PNG sRGB',await until("document.getElementById('phColorProfileStatus').dataset.state==='srgb'&&document.getElementById('phCanvas').width===64",8000));
        if(process.env.OPSIS_R5_PRINT_EVIDENCE){await js("(()=>{const e=document.getElementById('phColorProfile');OpsisSections.reveal(e);e.open=true;e.scrollIntoView({block:'center',behavior:'instant'});return 1})()");await new Promise(r=>setTimeout(r,200));const image=await win.webContents.capturePage();check('real source color profile screenshot',!image.isEmpty());if(!image.isEmpty())fs.writeFileSync(path.join(process.env.OPSIS_R5_PRINT_EVIDENCE,'photo-source-color-profile.png'),image.toPNG());}
        check('source profile metadata inspection preserves original PNG bytes',fs.readFileSync(file).equals(tagged)&&fs.readFileSync(png).equals(original));
        await js("document.getElementById('phColorProfile').open=false;document.getElementById('phCloseMedia').click();1");
        check('source color profile clears when actual photo closes',await until("document.getElementById('phColorProfileStatus').dataset.state==='empty'&&document.getElementById('phCanvas').width===0",5000));
        // Original synthetic narrow-gamut matrix fixture, not a measured monitor profile.
        const targetProfile=Buffer.from('0000013400000000042000006d6e74725247422058595a200000000000000000000000006163737000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000077258595a000000d8000000146758595a000000ec000000146258595a000001000000001477747074000001140000001472545243000001280000000c67545243000001280000000c62545243000001280000000c58595a200000000000005e06000049fc00002bad58595a2000000000000058cc00007c9c0000343258595a200000000000004005000039680000736258595a20000000000000f6d6000100000000d32d637572760000000000000000','hex'),redBytes=Buffer.alloc(32*24*4);
        for(let i=0;i<redBytes.length;i+=4){redBytes[i+2]=255;redBytes[i+3]=255;}
        const proofFile=path.join(dir,'proof-red.png'),proofBytes=nativeImage.createFromBitmap(redBytes,{width:32,height:24}).toPNG();fs.writeFileSync(proofFile,proofBytes);approveImage(proofFile);
        await js("WaveframePhotoUi.open("+JSON.stringify(proofFile)+");1");await until("document.getElementById('phCanvas').width===32&&!document.getElementById('phProofFile').disabled",5000);
        const pixel="(()=>{const c=document.getElementById('phCanvas');return [...c.getContext('2d').getImageData(5,5,1,1).data].join(',')})()",before=await js(pixel);
        await js("(()=>{const dt=new DataTransfer();dt.items.add(new File([new Uint8Array("+JSON.stringify([...targetProfile])+ ")],'reference-matrix.icc'));const f=document.getElementById('phProofFile');f.files=dt.files;f.dispatchEvent(new Event('change'));return 1})()");
        check('RGB matrix proof uses actual selected profile and warns on saturated photo',await until("document.getElementById('phProofStatus').dataset.state==='measured'&&document.getElementById('phProofStatus').textContent.includes('768/768')&&"+pixel+"==='255,0,255,255'",6000));
        if(process.env.OPSIS_R5_PRINT_EVIDENCE){await js("(()=>{const e=document.getElementById('phColorProfile');OpsisSections.reveal(e);e.open=true;e.scrollIntoView({block:'center',behavior:'instant'});return 1})()");await new Promise(r=>setTimeout(r,200));const image=await win.webContents.capturePage();check('real RGB matrix gamut warning screenshot',!image.isEmpty());if(!image.isEmpty())fs.writeFileSync(path.join(process.env.OPSIS_R5_PRINT_EVIDENCE,'photo-rgb-gamut-proof.png'),image.toPNG());}
        await js("(()=>{const s=document.getElementById('phProofMode');s.value='simulate';s.dispatchEvent(new Event('change'));return 1})()");
        check('RGB matrix simulation changes preview only',await until(pixel+"!=='255,0,255,255'&&"+pixel+"!=="+JSON.stringify(before),3000)&&fs.readFileSync(proofFile).equals(proofBytes));
        await js("document.getElementById('phProofClear').click();1");check('clearing proof restores exact original preview',await until(pixel+"==="+JSON.stringify(before),3000)&&await js("document.getElementById('phUndo').disabled"));
        await js("document.getElementById('phColorProfile').open=false;document.getElementById('phCloseMedia').click();1");await until("document.getElementById('phCanvas').width===0",3000);
      }
      await js(`WaveframePhotoUi.open(${JSON.stringify(png)}); 1`);
      const loaded = await until("document.getElementById('phCanvas').width === 64", 8000);
      check('photo open enables real document controls',loaded&&await js("['phSave','phCloseMedia','phAuto','phLookApply','phCrop','ph_exposure','phHslHue'].every(id=>!document.getElementById(id).disabled)"));
      {
        const original=fs.readFileSync(png),frames=[];
        for(const id of ["goldenHour","blueHour","productClean","matteFilm","nightRecovery","botanicalColor"]){
          await js("(()=>{const e=document.getElementById('phLookPreviewPanel');OpsisSections.reveal(e);e.open=true;const s=document.getElementById('phLook');s.value="+JSON.stringify(id)+";s.dispatchEvent(new Event('change'));return 1})()");
          const frame=await until("document.getElementById('phLookAfter').width===64",3000)&&await js("document.getElementById('phLookAfter').toDataURL('image/png')");
          check('actual look preview '+id,typeof frame==='string'&&frame.startsWith('data:image/png;base64,'));
          if(typeof frame==='string')frames.push(frame);
          if(process.env.OPSIS_R5_PRINT_EVIDENCE&&typeof frame==='string')fs.writeFileSync(path.join(process.env.OPSIS_R5_PRINT_EVIDENCE,'photo-look-'+id+'.png'),Buffer.from(frame.split(',')[1],'base64'));
        }
        check('all six actual look previews are distinct',new Set(frames).size===6);
        if(process.env.OPSIS_R5_PRINT_EVIDENCE){const originalFrame=await js("document.getElementById('phLookBefore').toDataURL('image/png')");if(typeof originalFrame==='string'&&originalFrame.startsWith('data:image/png;base64,'))fs.writeFileSync(path.join(process.env.OPSIS_R5_PRINT_EVIDENCE,'photo-look-original.png'),Buffer.from(originalFrame.split(',')[1],'base64'));}
        check('creative preview does not edit current photo or original',frames.length===6&&await js("document.getElementById('phUndo').disabled&&document.getElementById('ph_exposure').value==='0'")&&fs.readFileSync(png).equals(original));
        if(process.env.OPSIS_R5_PRINT_EVIDENCE){await js("document.getElementById('phLookPreviewPanel').scrollIntoView({block:'center',behavior:'instant'});1");await new Promise(r=>setTimeout(r,150));const image=await win.webContents.capturePage();check('actual photo look preview screenshot',!image.isEmpty());if(!image.isEmpty())fs.writeFileSync(path.join(process.env.OPSIS_R5_PRINT_EVIDENCE,'photo-look-preview.png'),image.toPNG());}
        await js("(()=>{document.getElementById('phLookPreviewPanel').open=false;document.getElementById('phLook').value='neutral';return 1})()");
        check('closing look preview releases both surfaces',await until("document.getElementById('phLookBefore').width===0&&document.getElementById('phLookAfter').width===0",3000));
      }
      await js("(()=>{const q=document.getElementById('featureGuideQuery');q.focus();q.value='Film grain';q.dispatchEvent(new Event('input'));const b=document.querySelector('#featureGuideResults button');if(b)b.click();return 1})()");
      check('finder focuses enabled photo grain control without changing pixels',await until("document.activeElement?.id==='ph_grain'&&document.getElementById('ph_grain').value==='0'&&document.getElementById('featureGuidePopover').hidden",5000));
      await js("(()=>{const q=document.getElementById('featureGuideQuery');q.value='';return 1})()");
      check('photo adjustments are grouped in sections; the finder opens the right one and changes are marked',await js("(()=>{const all=[...document.querySelectorAll('#phList_light input,#phList_curve input,#phList_color input,#phList_detail input,#phList_effects input,#phList_geometry input')];const s=document.getElementById('ph_vignette'),g=document.getElementById('phGroup_effects');if(all.length!==29||!g.open||g.classList.contains('ph-changed'))return false;s.value='40';s.dispatchEvent(new Event('input'));const marked=g.classList.contains('ph-changed');s.dispatchEvent(new MouseEvent('dblclick'));return marked&&!g.classList.contains('ph-changed')&&s.value==='0'})()"));
      const before = await js("(() => { const c = document.getElementById('phCanvas'); const d = c.getContext('2d').getImageData(10, 10, 1, 1).data; return [d[0], d[1], d[2]].join(','); })()");
      await js("(() => { const s = document.getElementById('ph_exposure'); s.value = '1'; s.dispatchEvent(new Event('input')); return 1; })()");
      await new Promise((r) => setTimeout(r, 300));
      const after = await js("(() => { const c = document.getElementById('phCanvas'); const d = c.getContext('2d').getImageData(10, 10, 1, 1).data; return [d[0], d[1], d[2]].join(','); })()");
      check('photo editor opens a PNG and the exposure slider changes the preview', loaded && before !== after && Number(after.split(',')[1]) > Number(before.split(',')[1]), before + ' -> ' + after);
      // free tone curve: real pixels, keyboard editing, undo and reset
      await js("(()=>{OpsisSections.reveal(document.getElementById('phCurveCanvas'));document.getElementById('phGroup_curve').open=true;return 1})()");
      await new Promise((r) => setTimeout(r, 300));
      const curveBefore = await js("(()=>{const d=document.getElementById('phCanvas').getContext('2d').getImageData(10,10,1,1).data;return d[1]})()");
      await js("document.getElementById('phCurveAdd').click();1");
      const curveAdded = await js("document.getElementById('phCurveStatus').textContent");
      await js("(()=>{const c=document.getElementById('phCurveCanvas');for(let i=0;i<4;i++)c.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowUp',shiftKey:true,bubbles:true,cancelable:true}));return 1})()");
      await new Promise((r) => setTimeout(r, 300));
      const curveAfter = await js("(()=>{const d=document.getElementById('phCanvas').getContext('2d').getImageData(10,10,1,1).data;return d[1]})()");
      check('free tone curve: adding a point and raising it with the keyboard brightens the actual preview pixel', /2.*3/.test(curveAdded) && curveAfter > curveBefore, curveAdded + ' ' + curveBefore + ' -> ' + curveAfter);
      check('free tone curve marks its section, enables reset and shows the point values', await js("document.getElementById('phGroup_curve').classList.contains('ph-changed')&&!document.getElementById('phCurveReset').disabled&&document.getElementById('phCurveOut').value!==document.getElementById('phCurveIn').value"));
      await js("for(let i=0;i<4;i++)document.getElementById('phUndo').click();1");
      await new Promise((r) => setTimeout(r, 300));
      check('free tone curve undo walks back to the untouched pixel and redo returns the curve', await (async () => { const back = await js("(()=>{const d=document.getElementById('phCanvas').getContext('2d').getImageData(10,10,1,1).data;return d[1]})()"); await js("for(let i=0;i<4;i++)document.getElementById('phRedo').click();1"); await new Promise((r) => setTimeout(r, 300)); return back === curveBefore && await js("(()=>{const d=document.getElementById('phCanvas').getContext('2d').getImageData(10,10,1,1).data;return d[1]})()") === curveAfter; })());
      await js("document.getElementById('phCurveReset').click();1");
      await new Promise((r) => setTimeout(r, 300));
      check('free tone curve reset restores the neutral pixel and disables itself', await js("(()=>{const d=document.getElementById('phCanvas').getContext('2d').getImageData(10,10,1,1).data;return d[1]})()") === curveBefore && await js("document.getElementById('phCurveReset').disabled&&!document.getElementById('phGroup_curve').classList.contains('ph-changed')"));
      await js("(() => { document.getElementById('phRotR').click(); return 1; })()");
      await new Promise((r) => setTimeout(r, 200));
      check('photo editor rotates 90 degrees (64x48 -> 48x64)', await js("document.getElementById('phCanvas').width === 48 && document.getElementById('phCanvas').height === 64"));
      await js("showTab('settings');1");
      check('hidden photo releases rendered preview but keeps edit state',await js("document.getElementById('phCanvas').width===0&&document.getElementById('phDrop').classList.contains('has-media')&&document.getElementById('ph_exposure').value==='1'"));
      await js("showTab('photo');1");
      check('visible photo reconstructs preview with retained rotation',await until("document.getElementById('phCanvas').width===48&&document.getElementById('phCanvas').height===64",3000));
      const workerOk=await js("(async()=>{const data=new Uint8ClampedArray([10,20,30,255,40,50,60,255]);const r=await WaveframePhotoUi.processExport({width:2,height:1,data},{rotate:90},0);return r.width===1&&r.height===2&&r.data[3]===255&&data.byteLength===0;})()");
      check('photo export worker transfers pixels and rotates',workerOk);
      const encoded=await js("(async()=>{const out={width:64,height:48,data:new Uint8ClampedArray(64*48*4)};const results=[];for(const f of ['png','jpeg','webp']){const r=await WaveframePhotoUi.encodeExport(out,f,.95,32,'#00ff00');const bmp=await createImageBitmap(r.blob);const c=document.createElement('canvas');c.width=bmp.width;c.height=bmp.height;c.getContext('2d').drawImage(bmp,0,0);const rgba=Array.from(c.getContext('2d').getImageData(16,12,1,1).data);results.push({f,w:bmp.width,h:bmp.height,mime:r.blob.type,rgba});bmp.close();c.width=0;c.height=0;}return results;})()");
      check('photo real PNG JPEG WebP encode/decode, resized dimensions and alpha/matte',encoded.length===3&&encoded.every(x=>x.w===32&&x.h===24&&x.mime==='image/'+x.f&&(x.f==='jpeg'?x.rgba[1]>235&&x.rgba[0]<20&&x.rgba[2]<20&&x.rgba[3]===255:x.rgba[3]===0)),JSON.stringify(encoded));
      // Exercise actual Chromium canvas WebP bytes through the shared date writer,
      // then decode again and compare every RGBA byte with the original decode.
      const photoDate='2024:07:18 09:14:30',dateWriter=require('./photo-metadata');
      const webpFixture=Buffer.from(await js("(async()=>{const out={width:4,height:3,data:new Uint8ClampedArray(4*3*4)};for(let i=0;i<out.data.length;i+=4){out.data[i]=80;out.data[i+1]=160;out.data[i+2]=240;out.data[i+3]=i%8?255:0;}const r=await WaveframePhotoUi.encodeExport(out,'webp',.95,0,'#000000');return Array.from(new Uint8Array(await r.blob.arrayBuffer()));})()"));
      const datedWebp=dateWriter.attachCaptureDate(webpFixture,'webp',photoDate);
      const decodedPair=await js("(async()=>{const result=[];for(const bytes of "+JSON.stringify([Array.from(webpFixture),Array.from(datedWebp)])+"){const b=await createImageBitmap(new Blob([new Uint8Array(bytes)],{type:'image/webp'}));const c=document.createElement('canvas');c.width=b.width;c.height=b.height;const g=c.getContext('2d');g.drawImage(b,0,0);result.push([b.width,b.height,...g.getImageData(0,0,b.width,b.height).data]);b.close();c.width=0;c.height=0;}return result;})()");
      check('photo real WebP date export preserves decoded pixels',datedWebp!==webpFixture&&dateWriter.captureDate(datedWebp)===photoDate&&JSON.stringify(decodedPair[0])===JSON.stringify(decodedPair[1]),JSON.stringify({inputBytes:webpFixture.length,outputBytes:datedWebp.length,firstHeader:webpFixture.subarray(0,40).toString('hex'),date:dateWriter.captureDate(datedWebp),pixelMatch:JSON.stringify(decodedPair[0])===JSON.stringify(decodedPair[1])}));
      await js("document.getElementById('phUndo').click();1");
      check('photo undo restores original orientation',await until("document.getElementById('phCanvas').width===64",3000));
      await js("document.getElementById('phRedo').click();1");
      check('photo redo restores rotation',await until("document.getElementById('phCanvas').width===48",3000));
      await js("document.getElementById('phLook').value='monochrome';document.getElementById('phLookStrength').value='50';document.getElementById('phLookApply').click();1");
      check('photo look applies adjustable intensity',await js("document.getElementById('ph_saturation').value==='-50'&&document.getElementById('phCanvas').width===48"));
      await js("document.getElementById('phUndo').click();document.getElementById('phCrop').value='1:1';document.getElementById('phCrop').dispatchEvent(new Event('change'));1");
      check('photo square crop actual preview matches export dimensions',await until("document.getElementById('phCanvas').width===48&&document.getElementById('phCanvas').height===48&&document.getElementById('phDimensions').textContent==='48 × 48 px'",3000));
      await js("document.getElementById('phCropX').value='100';document.getElementById('phCropX').dispatchEvent(new Event('input'));document.getElementById('phCropX').dispatchEvent(new Event('change'));1");
      await js("document.getElementById('phUndo').click();1");
      check('photo crop position undo restores center',await js("document.getElementById('phCropX').value==='50'"));
      await js("document.getElementById('phHistMode').value='rgb';document.getElementById('phHistMode').dispatchEvent(new Event('change'));1");
      check('photo RGB histogram and clipping statistics render',await until("document.getElementById('phClipping').textContent.includes('%')&&document.getElementById('phHistMode').value==='rgb'",3000));
      await js("document.getElementById('phReset').click();1");
      const colorPixel="(()=>{const c=document.getElementById('phCanvas');return c.width===64?Array.from(c.getContext('2d').getImageData(10,10,1,1).data).join(','):'';})()";
      await until("document.getElementById('phCanvas').width===64",3000);
      const neutralColor=await js(colorPixel);
      await js("(()=>{const s=document.getElementById('ph_exposure');s.value='2';s.dispatchEvent(new Event('input'));s.dispatchEvent(new Event('change'));return 1})()");
      const exposed=await until(colorPixel+"!=="+JSON.stringify(neutralColor),3000);
      const realPixel=await js(colorPixel),realStats=await js("document.getElementById('phClipping').textContent");
      await js("document.getElementById('phClipOverlay').click();1");
      check('photo clipping overlay marks actual near-saturated preview',exposed&&await until(colorPixel+"==='255,48,48,255'",3000));
      check('photo clipping statistics remain based on unmarked pixels',await js("document.getElementById('phClipping').textContent")===realStats);
      await js("document.getElementById('phClipOverlay').click();1");
      check('photo clipping overlay off restores exact adjusted preview',await until(colorPixel+"==="+JSON.stringify(realPixel),3000));
      await js("document.getElementById('phUndo').click();1");
      check('photo diagnostic did not create an edit history entry',await until(colorPixel+"==="+JSON.stringify(neutralColor),3000));
      const clipWorker=await js("(async()=>{const out=await WaveframePhotoUi.processExport({width:1,height:1,data:new Uint8ClampedArray([250,20,10,255])},{},0);return Array.from(out.data).join(',')})()");
      check('photo export excludes diagnostic clipping overlay',clipWorker==='250,20,10,255',clipWorker);
      await js("(()=>{const s=document.getElementById('ph_hue');s.value='120';s.dispatchEvent(new Event('input'));s.dispatchEvent(new Event('change'));return 1})()");
      check('photo hue slider changes real preview pixels',await until(colorPixel+"!=="+JSON.stringify(neutralColor),3000));
      const hueColor=await js(colorPixel);
      await js("(()=>{const s=document.getElementById('ph_curveMidtones');s.value='50';s.dispatchEvent(new Event('input'));s.dispatchEvent(new Event('change'));return 1})()");
      check('photo midtone curve changes real preview pixels',await until(colorPixel+"!=="+JSON.stringify(hueColor),3000));
      await js("document.getElementById('phUndo').click();1");
      check('photo curve undo restores hue-only pixels',await until(colorPixel+"==="+JSON.stringify(hueColor),3000));
      check('photo PDF page parser distinguishes /Page and /Pages',pdfPageCount(Buffer.from('%PDF-1.4\n/Type /Pages\n/Type /Page\n/Type /PageLabel'))===1);
      const pdfJpeg=await js("(()=>{const c=document.createElement('canvas');c.width=120;c.height=80;const g=c.getContext('2d');g.fillStyle='#336699';g.fillRect(0,0,120,80);return c.toDataURL('image/jpeg',.92).split(',')[1]})()");
      const printPdf=await createPhotoPdf(Buffer.from(pdfJpeg,'base64'));
      check('photo PDF real Chromium single landscape page',pdfPageCount(printPdf)===1);
      const portraitJpeg=await js("(()=>{const c=document.createElement('canvas');c.width=80;c.height=120;const g=c.getContext('2d');g.fillStyle='#336699';g.fillRect(0,0,80,120);return c.toDataURL('image/jpeg',.92).split(',')[1]})()");
      const portraitPdf=await createPhotoPdf(Buffer.from(portraitJpeg,'base64'));
      check('photo PDF real Chromium single portrait page',pdfPageCount(portraitPdf)===1);
      const photoPaper=await createPhotoPdf(Buffer.from(pdfJpeg,'base64'),{paper:'4x6',orientation:'portrait',margin:5,fit:'cover'});
      check('photo PDF real Chromium 4x6 forced portrait cover single page',pdfPageCount(photoPaper)===1&&/MediaBox\s*\[\s*0\s+0\s+28[0-9](?:\.\d+)?\s+43[0-9](?:\.\d+)?\s*\]/.test(photoPaper.toString('latin1')));
      check('photo PDF rejects injected layout',await createPhotoPdf(Buffer.from(pdfJpeg,'base64'),{paper:'A4; color:red'})===null);
      check('photo PDF rejects malformed non-JPEG',await createPhotoPdf(Buffer.from('not JPEG'))===null);
      const watermarkEncoded=await js("(async()=>{const w=120,h=80,data=new Uint8ClampedArray(w*h*4);for(let i=3;i<data.length;i+=4)data[i]=255;const r=await WaveframePhotoUi.encodeExport({width:w,height:h,data},'png',1,0,'#ffffff',{text:'TEST',position:'center',size:20,opacity:100,color:'#ffffff'});const b=await createImageBitmap(r.blob),c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');g.drawImage(b,0,0);b.close();const a=g.getImageData(0,0,w,h).data;return a.some((v,i)=>i%4===0&&v>0)&&a[0]===0&&r.size.width===w})()");
      check('watermark uses real canvas and is present in encoded PNG',watermarkEncoded);
      const watermarkBefore=await js("Array.from(document.getElementById('phCanvas').getContext('2d').getImageData(0,0,64,48).data).join(',')");
      await js("document.getElementById('phWatermarkTools').open=true;document.getElementById('phWatermarkText').value='TEST';document.getElementById('phWatermarkSize').value='20';document.getElementById('phWatermarkApply').click();1");
      check('watermark visibly changes actual preview',await until("Array.from(document.getElementById('phCanvas').getContext('2d').getImageData(0,0,64,48).data).join(',')!=="+JSON.stringify(watermarkBefore),3000));
      await js("document.getElementById('phUndo').click();1");
      check('watermark undo restores exact prior preview',await until("document.getElementById('phWatermarkClear').disabled&&Array.from(document.getElementById('phCanvas').getContext('2d').getImageData(0,0,64,48).data).join(',')==="+JSON.stringify(watermarkBefore),3000));
      const retouchWorker=await js("(async()=>{const w=40,h=40,data=new Uint8ClampedArray(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++)data.set(x<20?[180,90,30,255]:[30,60,90,255],(y*w+x)*4);const out=await WaveframePhotoUi.processExport({width:w,height:h,data},{retouch:[{sx:.25,sy:.5,x:.75,y:.5,radius:.1,mode:'clone'}]},0),i=(20*w+30)*4;return Array.from(out.data.slice(i,i+4)).join(',')==='180,90,30,255'})()");
      check('retouch worker clones source into bounded target',retouchWorker);
      await js("document.getElementById('phRetouchTools').open=true;document.getElementById('phRetouchApply').click();1");
      check('retouch UI records a document-local spot',await until("document.getElementById('phRetouchCount').textContent==='1 / 16'",3000));
      await js("document.getElementById('phUndo').click();1");
      check('retouch undo removes spot',await until("document.getElementById('phRetouchCount').textContent==='0 / 16'",3000));
      const maskWorker=await js("(async()=>{const w=40,h=40,data=new Uint8ClampedArray(w*h*4);for(let i=0;i<data.length;i+=4)data.set([100,100,100,255],i);const out=await WaveframePhotoUi.processExport({width:w,height:h,data},{masks:[{x:.5,y:.5,radius:.25,feather:.5,exposure:1,saturation:0}]},0),i=(20*w+20)*4;return Array.from(out.data.slice(i,i+4)).join(',')==='200,200,200,255'&&out.data[0]===100})()");
      check('radial mask worker applies local exposure only',maskWorker);
      await js("document.getElementById('phMaskTools').open=true;document.getElementById('phMaskApply').click();1");
      check('mask UI records a bounded local adjustment',await until("document.getElementById('phMaskCount').textContent==='1 / 8'",3000));
      await js("document.getElementById('phUndo').click();1");
      check('mask undo removes local adjustment',await until("document.getElementById('phMaskCount').textContent==='0 / 8'",3000));
      const perspectiveWorker=await js("(async()=>{const w=12,h=10,data=new Uint8ClampedArray(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++)data.set([x*20,y*20,30,255],(y*w+x)*4);const img={width:w,height:h,data},p={perspectiveX:100,perspectiveY:-100},expected=WaveframePhoto.process(img,p),out=await WaveframePhotoUi.processExport(img,p,0);return out.width===w&&out.height===h&&Array.from(out.data).every((v,i)=>v===expected.data[i])&&expected.data.some((v,i)=>v!==data[i])})()");
      check('perspective worker produces same changed pixels as preview engine',perspectiveWorker);
      const redEyeWorker=await js("(async()=>{const w=20,h=20,data=new Uint8ClampedArray(w*h*4);for(let i=0;i<data.length;i+=4)data.set([220,20,40,255],i);const img={width:w,height:h,data},out=await WaveframePhotoUi.processExport(img,{redEyes:[{x:.525,y:.525,radius:.1}]},0),i=(10*w+10)*4;return Array.from(out.data.slice(i,i+4)).join(',')==='30,30,30,255'&&Array.from(out.data.slice(0,4)).join(',')==='220,20,40,255'})()");
      check('red-eye worker corrects selected pixel and preserves unselected red pixel',redEyeWorker);
      await js("document.getElementById('phRedEyeTools').open=true;document.getElementById('phRedEyeApply').click();1");
      check('red-eye controls add bounded region',await until("document.getElementById('phRedEyeCount').textContent==='1 / 16'",3000));
      await js("document.getElementById('phUndo').click();1");
      check('red-eye undo removes selected region',await until("document.getElementById('phRedEyeCount').textContent==='0 / 16'",3000));
      await js("(()=>{const s=document.getElementById('ph_perspectiveX');s.value='60';s.dispatchEvent(new Event('input'));s.dispatchEvent(new Event('change'));return 1})()");
      check('perspective slider preserves original preview dimensions',await until("document.getElementById('phCanvas').width===64&&document.getElementById('phCanvas').height===48&&document.getElementById('ph_perspectiveX').value==='60'",3000));
      await js("document.getElementById('phUndo').click();1");await until("document.getElementById('ph_perspectiveX').value==='0'&&("+colorPixel+")==="+JSON.stringify(hueColor),3000);
      await js("document.getElementById('phCompareSide').click();1");
      check('side by side uses real unchanged and edited preview pixels',await until("(()=>{const a=document.getElementById('phBeforeCanvas'),b=document.getElementById('phCanvas');return !a.hidden&&a.width===b.width&&a.height===b.height&&a.width>0&&Array.from(a.getContext('2d').getImageData(10,10,1,1).data).join(',')===("+JSON.stringify(neutralColor)+")&&("+colorPixel+")===("+JSON.stringify(hueColor)+")&&document.getElementById('phZoom').disabled})()",3000));
      await js("document.getElementById('phCompareSide').click();1");
      check('side by side off releases reference surface and retains edit',await until("document.getElementById('phBeforeCanvas').width===0&&document.getElementById('phBeforeCanvas').hidden&&!document.getElementById('phZoom').disabled&&("+colorPixel+")==="+JSON.stringify(hueColor),3000));
      const colorWorker=await js("(async()=>{const r=await WaveframePhotoUi.processExport({width:1,height:1,data:new Uint8ClampedArray([255,0,0,111])},{hue:120},0);return Array.from(r.data).join(',')})()");
      check('photo export worker applies same hue transformation and preserves alpha',colorWorker==='0,255,0,111',colorWorker);
      await js("document.getElementById('phReset').click();document.querySelector('#phHslControls summary').click();1");
      await until(colorPixel+"==="+JSON.stringify(neutralColor),3000);
      await js("(()=>{const s=document.getElementById('phHslHue');s.value='120';s.dispatchEvent(new Event('input'));s.dispatchEvent(new Event('change'));return 1})()");
      check('selective HSL red hue changes real preview pixels',await until(colorPixel+"!=="+JSON.stringify(neutralColor),3000));
      const selectiveColor=await js(colorPixel);
      await js("(()=>{const s=document.getElementById('phHslBand');s.value='Blue';s.dispatchEvent(new Event('change'));return 1})()");
      check('selective HSL band switch keeps independent adjustment',await js("document.getElementById('phHslHue').value==='0'")&&await js(colorPixel)===selectiveColor);
      await js("document.getElementById('phUndo').click();1");
      check('selective HSL undo restores real preview',await until(colorPixel+"==="+JSON.stringify(neutralColor),3000));
      const selectiveWorker=await js("(async()=>{const r=await WaveframePhotoUi.processExport({width:2,height:1,data:new Uint8ClampedArray([255,0,0,111,0,0,255,255])},{hslRedHue:120},0);return Array.from(r.data).join(',')})()");
      check('selective HSL export changes red only and preserves alpha',selectiveWorker==='0,255,0,111,0,0,255,255',selectiveWorker);
      const grainPixels="(()=>{const c=document.getElementById('phCanvas');return Array.from(c.getContext('2d').getImageData(4,4,8,8).data).join(',')})()";
      const beforeGrain=await js(grainPixels);
      await js("(()=>{const s=document.getElementById('ph_grain');s.value='100';s.dispatchEvent(new Event('input'));s.dispatchEvent(new Event('change'));return 1})()");
      check('photo film grain slider modifies actual preview pixels',await until(grainPixels+"!=="+JSON.stringify(beforeGrain),3000));
      const fineGrain=await js(grainPixels);
      await js("(()=>{const s=document.getElementById('ph_grainSize');s.value='5';s.dispatchEvent(new Event('input'));s.dispatchEvent(new Event('change'));return 1})()");
      check('photo grain size changes actual preview texture',await until(grainPixels+"!=="+JSON.stringify(fineGrain),3000));
      await js("document.getElementById('phUndo').click();1");
      check('photo grain size undo reproduces deterministic preview',await until(grainPixels+"==="+JSON.stringify(fineGrain),3000));
      await js("document.getElementById('phUndo').click();1");
      check('photo grain undo restores original pixels',await until(grainPixels+"==="+JSON.stringify(beforeGrain),3000));
      check('photo grain export worker matches shared processing and preserves alpha',await js("(async()=>{const source={width:8,height:8,data:new Uint8ClampedArray(256).fill(128)},params={grain:75,grainSize:2};const expected=WaveframePhoto.process(source,params),actual=await WaveframePhotoUi.processExport(source,params,0);return expected.data.every((v,i)=>actual.data[i]===v&&(i%4!==3||v===128))})()"));
      const beforeHaze=await js(grainPixels);
      await js("(()=>{const s=document.getElementById('ph_dehaze');s.value='-100';s.dispatchEvent(new Event('input'));s.dispatchEvent(new Event('change'));return 1})()");
      check('photo negative dehaze adds a visible veil to actual preview',await until(grainPixels+"!=="+JSON.stringify(beforeHaze),3000));
      await js("document.getElementById('phUndo').click();1");
      check('photo dehaze undo restores exact preview pixels',await until(grainPixels+"==="+JSON.stringify(beforeHaze),3000));
      check('photo dehaze export worker matches shared processing and preserves alpha',await js("(async()=>{const source={width:8,height:8,data:new Uint8ClampedArray(256).fill(128)},params={dehaze:75};const expected=WaveframePhoto.process(source,params),actual=await WaveframePhotoUi.processExport(source,params,0);return expected.data[0]<128&&expected.data.every((v,i)=>actual.data[i]===v&&(i%4!==3||v===128))})()"));
      await js("(()=>{const s=document.getElementById('ph_exposure');s.value='1';s.dispatchEvent(new Event('input'));s.dispatchEvent(new Event('change'));return 1})()");
      const dirtyPixel=await until(colorPixel+"!=="+JSON.stringify(neutralColor),3000);
      const retainedPixel=await js(colorPixel);
      await js("void WaveframePhotoUi.open("+JSON.stringify(png)+");1");
      await js("document.getElementById('inputModalCancel').click();1");
      check('photo replacement cancellation preserves unsaved edits and original preview',dirtyPixel&&await js(colorPixel)===retainedPixel&&await js("document.getElementById('ph_exposure').value==='1'"));
      // Exercise stale confirmation through the real modal and edit controls.
      await js("void WaveframePhotoUi.open("+JSON.stringify(png)+");1");
      await js("(()=>{const s=document.getElementById('ph_exposure');s.value='1.5';s.dispatchEvent(new Event('input'));s.dispatchEvent(new Event('change'));document.getElementById('inputModalOk').click();return 1})()");
      check('stale replacement consent preserves newer edits',await until("!document.getElementById('phOpen').disabled&&document.getElementById('phDrop').classList.contains('has-media')&&document.getElementById('ph_exposure').value==='1.5'",3000));
      await js("document.getElementById('phCloseMedia').click();document.getElementById('inputModalCancel').click();1");
      check('photo close cancellation retains open image',await js("document.getElementById('phDrop').classList.contains('has-media')"));
      await js("document.getElementById('phCloseMedia').click();(()=>{const s=document.getElementById('ph_exposure');s.value='0.5';s.dispatchEvent(new Event('input'));s.dispatchEvent(new Event('change'));document.getElementById('inputModalOk').click()})();1");
      check('stale close consent preserves newer edits',await until("!document.getElementById('phOpen').disabled&&document.getElementById('phDrop').classList.contains('has-media')&&Number(document.getElementById('ph_exposure').value)===0.5",3000));
      await js("document.getElementById('phCloseMedia').click();document.getElementById('inputModalOk').click();1");
      check('confirmed photo close releases preview surface',await until("document.getElementById('phCanvas').width===0&&document.getElementById('phCloseMedia').disabled&&!document.getElementById('phDrop').classList.contains('has-media')",3000));
      await js("WaveframePhotoUi.open("+JSON.stringify(png)+")");
      check('clean photo reopens with neutral edits',await until("document.getElementById('phDrop').classList.contains('has-media')&&Number(document.getElementById('ph_exposure').value)===0",3000));
      const originalPhotoBytes=fs.readFileSync(png);
      await js("(()=>{document.getElementById('phPdfLayout').open=true;document.getElementById('phPdfPaper').value='A3';document.getElementById('phPdfOrientation').value='landscape';document.getElementById('phPhotoPrintPreview').click();return 1})()");
      const photoPaperReady=await until("(()=>{const c=document.getElementById('phPhotoPaperPreview');return !c.hidden&&c.width===500&&c.height===354&&!document.getElementById('phOpen').disabled})()",10000);
      check('photo print preview uses actual edited export raster on A3 landscape',photoPaperReady&&fs.readFileSync(png).equals(originalPhotoBytes));
      if(photoPaperReady&&process.env.OPSIS_R5_PRINT_EVIDENCE){
        await js("document.getElementById('phPhotoPaperPreview').scrollIntoView({block:'center',behavior:'instant'});1");
        await new Promise(resolve=>setTimeout(resolve,200));
        const capture=await win.webContents.capturePage();check('real photo paper preview screenshot nonempty',!capture.isEmpty());
        if(!capture.isEmpty())fs.writeFileSync(path.join(process.env.OPSIS_R5_PRINT_EVIDENCE,'photo-paper-preview-a3-landscape.png'),capture.toPNG());
      }
      await js("(()=>{const o=document.getElementById('phPdfOrientation');o.value='portrait';o.dispatchEvent(new Event('change'));return 1})()");
      check('changing photo paper invalidates stale preview',await js("(()=>{const c=document.getElementById('phPhotoPaperPreview');return c.hidden&&c.width===0&&c.height===0})()"));
      await js("document.getElementById('phPhotoPrintPreview').click();1");
      check('photo print preview regenerates A3 portrait',await until("(()=>{const c=document.getElementById('phPhotoPaperPreview');return !c.hidden&&c.width===354&&c.height===500&&!document.getElementById('phOpen').disabled})()",10000));
      await js("(()=>{document.getElementById('phPdfPaper').value='A4';const o=document.getElementById('phPdfOrientation');o.value='auto';o.dispatchEvent(new Event('change'));document.getElementById('phPdfLayout').open=false;return 1})()");
      await js("(()=>{document.getElementById('phVirtualCopies').open=true;const e=document.getElementById('ph_exposure');e.value='1';e.dispatchEvent(new Event('input'));e.dispatchEvent(new Event('change'));document.getElementById('phVirtualName').value='Native virtual copy';document.getElementById('phVirtualSave').click();return 1})()");
      check('virtual copy persisted for actual photo',await js("(()=>{const r=WaveframePhoto.parseVirtualCopies(localStorage.getItem(WaveframePhoto.VIRTUAL_KEY));return r?.some(x=>x.name==='Native virtual copy'&&x.snapshot.params.exposure===1)})()"));
      await js("(()=>{const e=document.getElementById('ph_exposure');e.value='0';e.dispatchEvent(new Event('input'));e.dispatchEvent(new Event('change'));document.getElementById('phVirtualApply').click();return 1})()");
      check('virtual copy restores actual photo edits without original writes',await js("document.getElementById('ph_exposure').value==='1'")&&fs.readFileSync(png).equals(originalPhotoBytes));
      if(process.env.OPSIS_R5_PRINT_EVIDENCE){await js("document.getElementById('phVirtualCopies').scrollIntoView({block:'center',behavior:'instant'});1");await new Promise(r=>setTimeout(r,200));const image=await win.webContents.capturePage();check('real virtual copy screenshot',!image.isEmpty());if(!image.isEmpty())fs.writeFileSync(path.join(process.env.OPSIS_R5_PRINT_EVIDENCE,'photo-virtual-copies.png'),image.toPNG());}
      await js("document.getElementById('phUndo').click();1");
      check('virtual copy application is undoable',await js("document.getElementById('ph_exposure').value==='0'"));
      await js("document.getElementById('phVirtualDelete').click();document.getElementById('inputModalOk').click();1");
      await until("!document.getElementById('phVirtualName').disabled",3000);
      await js("document.getElementById('phVirtualCopies').open=false;1");
      const badPhoto=path.join(dir,'oversized-photo.png'),badBytes=Buffer.from(originalPhotoBytes);badBytes.writeUInt32BE(100000,16);fs.writeFileSync(badPhoto,badBytes);approveImage(badPhoto);
      await js("WaveframePhotoUi.open("+JSON.stringify(badPhoto)+")");
      // Opening the preceding clean document schedules its first paint.
      // Observe the actual canvas readiness before judging the replacement.
      const badPreserved=await until("document.getElementById('phDrop').classList.contains('has-media')&&document.getElementById('phCanvas').width===64&&document.getElementById('phInfo').textContent===t('ph.tooLarge')&&!document.getElementById('phSave').disabled",3000);
      check('oversized replacement rejected without closing current document',badPreserved,await js("JSON.stringify({media:document.getElementById('phDrop').classList.contains('has-media'),width:document.getElementById('phCanvas').width,info:document.getElementById('phInfo').textContent,expected:t('ph.tooLarge'),saveDisabled:document.getElementById('phSave').disabled})") );
      await js("(()=>{document.getElementById('phSave').click();document.getElementById('phCancelExport').click();return 1})()");
      check('photo export cancellation restores actions without writing source',await until("document.getElementById('phCancelExport').hidden&&!document.getElementById('phSave').disabled&&!document.getElementById('phOpen').disabled&&document.getElementById('phInfo').textContent===t('ph.exportCancelled')",4000)&&fs.readFileSync(png).equals(originalPhotoBytes));
      await js("document.getElementById('phCloseMedia').click();1");
      check('clean photo closes immediately without discard confirmation',await until("document.getElementById('phCanvas').width===0&&document.getElementById('phCloseMedia').disabled",3000));
      check('photo close resets document-dependent actions',await js("['phSave','phAuto','phLookApply','phCrop','ph_exposure','phHslHue'].every(id=>document.getElementById(id).disabled)&&!document.getElementById('phOpen').disabled"));
      // Real two-document recipe test: source and destination are distinct
      // physical PNGs, with independent geometry and immutable source bytes.
      await js("WaveframePhotoUi.open("+JSON.stringify(png)+")");
      await until("document.getElementById('phCanvas').width===64&&!document.getElementById('phRecipeCopy').disabled",3000);
      await js("(()=>{const s=document.getElementById('ph_exposure');s.value='1';s.dispatchEvent(new Event('input'));s.dispatchEvent(new Event('change'));document.getElementById('phRotR').click();document.getElementById('phRecipeCopy').click();return 1})()");
      check('photo recipe copied without exporting or changing source pixels on disk',await js("!document.getElementById('phRecipePaste').disabled&&document.getElementById('phRecipeState').textContent===t('ph.recipeReady')")&&fs.readFileSync(png).equals(originalPhotoBytes));
      await js("document.getElementById('phCloseMedia').click();document.getElementById('inputModalOk').click();1");
      check('recipe survives closing source document but paste is disabled while empty',await until("document.getElementById('phCanvas').width===0&&document.getElementById('phRecipePaste').disabled&&!document.getElementById('phRecipeClear').disabled",3000));
      // Electron nativeImage consumes premultiplied BGRA. Use opaque midtone
      // pixels: RGB=alpha=100 decodes to saturated white and cannot brighten.
      const recipeDest=path.join(dir,'recipe-destination.png'),recipeBitmap=Buffer.alloc(32*24*4,80);
      for(let i=3;i<recipeBitmap.length;i+=4)recipeBitmap[i]=255;
      const recipeBytes=nativeImage.createFromBitmap(recipeBitmap,{width:32,height:24}).toPNG();fs.writeFileSync(recipeDest,recipeBytes);approveImage(recipeDest);
      await js("WaveframePhotoUi.open("+JSON.stringify(recipeDest)+")");
      const destReady=await until("document.getElementById('phCanvas').width===32&&!document.getElementById('phRecipePaste').disabled",3000);
      check('photo recipe available on another real image',destReady);
      await js("document.getElementById('phCrop').value='1:1';document.getElementById('phCrop').dispatchEvent(new Event('change'));1");
      await until("document.getElementById('phCanvas').width===24&&document.getElementById('phCanvas').height===24",3000);
      const recipePixel="Array.from(document.getElementById('phCanvas').getContext('2d').getImageData(5,5,1,1).data).join(',')";
      const beforeRecipe=await js(recipePixel);
      check('recipe destination fixture has actual opaque midtone pixels',beforeRecipe==='80,80,80,255',beforeRecipe);
      await js("document.getElementById('phRecipePaste').click();1");
      const pasted=await until("document.getElementById('ph_exposure').value==='1'&&document.getElementById('phCrop').value==='1:1'&&document.getElementById('phCanvas').width===24&&document.getElementById('phCanvas').height===24&&"+recipePixel+"!=="+JSON.stringify(beforeRecipe),3000);
      check('photo recipe changes rendered pixels and preserves destination geometry',pasted,JSON.stringify({before:beforeRecipe,after:await js(recipePixel),crop:await js("document.getElementById('phCrop').value"),exposure:await js("document.getElementById('ph_exposure').value")}));
      await js("document.getElementById('phRecipePaste').click();document.getElementById('phUndo').click();1");
      check('repeated recipe paste is a no-op; one undo restores original adjustments and crop',await until("Number(document.getElementById('ph_exposure').value)===0&&document.getElementById('phCrop').value==='1:1'&&"+recipePixel+"==="+JSON.stringify(beforeRecipe),3000));
      await js("document.getElementById('phRedo').click();document.getElementById('phRecipeClear').click();1");
      check('recipe clear does not undo current edits',await js("Number(document.getElementById('ph_exposure').value)===1&&document.getElementById('phRecipePaste').disabled&&document.getElementById('phRecipeState').textContent===t('ph.recipeEmpty')"));
      check('photo recipe leaves both source files untouched',fs.readFileSync(png).equals(originalPhotoBytes)&&fs.readFileSync(recipeDest).equals(recipeBytes));
      await js("(()=>{document.getElementById('phRecipeLibrary').open=true;document.getElementById('phRecipeName').value='R16.6 look';document.getElementById('phRecipeSaveNamed').click();return 1})()");
      check('named recipe saved locally with no geometry or file data',await js("(()=>{const rows=JSON.parse(localStorage.getItem('waveframe.photo.recipes'));return rows.length===1&&rows[0].name==='R16.6 look'&&rows[0].recipe.exposure===1&&!Object.hasOwn(rows[0].recipe,'rotate')&&document.getElementById('phRecipeSelect').value==='R16.6 look'})()"));
      await js("document.getElementById('phRecipeName').value='r16.6 LOOK';document.getElementById('phRecipeSaveNamed').click();1");
      check('duplicate recipe name rejected without replacing stored look',await js("JSON.parse(localStorage.getItem('waveframe.photo.recipes')).length===1&&document.getElementById('phRecipeLibraryStatus').textContent===t('ph.recipeNameInvalid')"));
      await js("document.getElementById('phUndo').click();document.getElementById('phRecipeApplyNamed').click();1");
      check('named recipe applies through shared undoable editor',await until("Number(document.getElementById('ph_exposure').value)===1&&document.getElementById('phCrop').value==='1:1'",3000));
      check('settings backup contains only validated named recipes',await js("JSON.parse(collectBackupData()['waveframe.photo.recipes'])[0].name==='R16.6 look'"));
      // Apply only a tone group from the stored recipe, retaining an
      // independently edited color setting and destination crop.
      await js("(()=>{const s=document.getElementById('ph_saturation');s.value='35';s.dispatchEvent(new Event('input'));s.dispatchEvent(new Event('change'));const e=document.getElementById('ph_exposure');e.value='0';e.dispatchEvent(new Event('input'));e.dispatchEvent(new Event('change'));for(const g of ['color','detail']){const c=document.getElementById('phRecipeGroup_'+g);c.checked=false;c.dispatchEvent(new Event('change'));}document.getElementById('phRecipeApplyNamed').click();return 1})()");
      check('selective named recipe applies tone without changing color or crop',await until("Number(document.getElementById('ph_exposure').value)===1&&Number(document.getElementById('ph_saturation').value)===35&&document.getElementById('phCrop').value==='1:1'",3000));
      await js("document.getElementById('phUndo').click();1");
      check('selective recipe undo restores only applied group',await until("Number(document.getElementById('ph_exposure').value)===0&&Number(document.getElementById('ph_saturation').value)===35",3000));
      await js("(()=>{document.getElementById('phRecipeCopy').click();const c=document.getElementById('phRecipeGroup_tone');c.checked=false;c.dispatchEvent(new Event('change'));return 1})()");
      check('empty recipe mask disables both paste and named apply',await js("document.getElementById('phRecipePaste').disabled&&document.getElementById('phRecipeApplyNamed').disabled&&document.getElementById('phRecipeGroupStatus').textContent===t('ph.recipeGroupNone')"));
      await js("document.getElementById('phRecipeGroupAll').click();document.getElementById('phRecipeApplyNamed').click();1");
      check('all groups restore full recipe without geometry or source writes',await until("Number(document.getElementById('ph_exposure').value)===1&&Number(document.getElementById('ph_saturation').value)===0&&document.getElementById('phCrop').value==='1:1'&&['tone','color','detail'].every(g=>document.getElementById('phRecipeGroup_'+g).checked)",3000)&&fs.readFileSync(recipeDest).equals(recipeBytes));
      await js("document.getElementById('phRecipeClear').click();1");
      await js("document.getElementById('phRecipeDeleteNamed').click();document.getElementById('inputModalCancel').click();1");
      check('named recipe delete cancellation preserves stored data',await until("!document.getElementById('phRecipeDeleteNamed').disabled&&JSON.parse(localStorage.getItem('waveframe.photo.recipes')).length===1",3000));
      await js("document.getElementById('phRecipeDeleteNamed').click();document.getElementById('inputModalOk').click();1");
      check('confirmed recipe deletion updates local storage without changing edit',await until("JSON.parse(localStorage.getItem('waveframe.photo.recipes')).length===0&&document.getElementById('phRecipeApplyNamed').disabled&&Number(document.getElementById('ph_exposure').value)===1",3000));
      await js("document.getElementById('phCloseMedia').click();document.getElementById('inputModalOk').click();1");
      await until("document.getElementById('phCanvas').width===0",3000);
      // Test the production grant helper and real thumbnail IPC, with a
      // deterministic preselected list instead of automating the OS dialog.
      const galleryDenied=await js("waveframe.photoThumbnail("+JSON.stringify(png)+")");check('thumbnail IPC denies a previously opened but non-gallery file',galleryDenied===null);
      const galleryPaths=[png,recipeDest,...Array.from({length:7},(_,i)=>{const f=path.join(dir,'gallery-'+i+'.png');fs.writeFileSync(f,recipeBytes);return f;})];
      const galleryRows=approveGallery([...galleryPaths,png]);check('gallery grants deduplicate approved images',galleryRows.length===9);
      await js("document.getElementById('phGallery').open=true;WaveframePhotoUi.setGallery("+JSON.stringify(galleryRows)+");1");
      check('gallery loads only first eight actual thumbnail buttons',await until("document.getElementById('phGalleryItems').querySelectorAll('button').length===8&&Array.from(document.querySelectorAll('#phGalleryItems img')).every(i=>!i.hidden&&i.complete&&i.naturalWidth>0)",6000));
      check('gallery reuses Opsis.UI tile contract',await js("Array.from(document.querySelectorAll('#phGalleryItems button')).every(b=>b.classList.contains('opsis-ui6-tile')&&getComputedStyle(b).getPropertyValue('--opsis-accent').trim().length>0)"));
      await js("(()=>{OpsisSections.reveal(document.getElementById('phGalleryItems'));const b=document.querySelectorAll('#phGalleryItems button')[7];b.focus();b.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true,cancelable:true}));return 1})()");
      check('gallery keyboard crosses page boundary without opening photo',await until("document.querySelectorAll('#phGalleryItems button').length===1&&document.activeElement?.dataset.index==='8'&&document.activeElement.getAttribute('aria-pressed')==='false'",3000));
      await js("(()=>{document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Home',bubbles:true,cancelable:true}));return 1})()");
      check('gallery Home returns keyboard focus to first page without activating item',await until("document.querySelectorAll('#phGalleryItems button').length===8&&document.activeElement?.dataset.index==='0'",3000));
      await js("document.getElementById('phGalleryNext').click();1");
      check('gallery second page shows one item and previous navigation',await until("document.querySelectorAll('#phGalleryItems button').length===1&&!document.getElementById('phGalleryPrev').disabled&&document.getElementById('phGalleryNext').disabled",3000));
      await js("document.getElementById('phGalleryPrev').click();document.querySelector('#phGalleryItems button').click();1");
      check('gallery opens approved image through full editor',await until("document.getElementById('phCanvas').width===64&&document.querySelector('#phGalleryItems button').getAttribute('aria-pressed')==='true'",4000));
      await js("(()=>{const s=document.getElementById('ph_exposure');s.value='1';s.dispatchEvent(new Event('input'));s.dispatchEvent(new Event('change'));document.querySelectorAll('#phGalleryItems button')[1].click();return 1})()");
      await until("document.getElementById('inputModalOk').getClientRects().length>0",3000);
      await js("document.getElementById('inputModalCancel').click();1");
      check('gallery navigation cancellation preserves dirty image and active selection',await until("document.getElementById('phCanvas').width===64&&Number(document.getElementById('ph_exposure').value)===1&&document.querySelector('#phGalleryItems button').getAttribute('aria-pressed')==='true'&&!document.querySelectorAll('#phGalleryItems button')[1].disabled",4000));
      check('slideshow refuses dirty document',await js("document.getElementById('phGallerySlideshow').disabled===true"));
      await js("document.querySelectorAll('#phGalleryItems button')[1].click();1");await until("document.getElementById('inputModalOk').getClientRects().length>0",3000);await js("document.getElementById('inputModalOk').click();1");
      check('confirmed gallery navigation opens new image and resets edits',await until("document.getElementById('phCanvas').width===32&&Number(document.getElementById('ph_exposure').value)===0&&document.querySelectorAll('#phGalleryItems button')[1].getAttribute('aria-pressed')==='true'",4000));
      await js("document.getElementById('phGalleryImagePrev').click();1");
      check('previous image control opens prior photo without wrapping',await until("document.getElementById('phCanvas').width===64&&document.getElementById('phGalleryImagePrev').disabled",4000));
      await js("document.getElementById('phGalleryImageNext').click();1");
      check('next image control returns to selected photo',await until("document.getElementById('phCanvas').width===32&&document.querySelectorAll('#phGalleryItems button')[1].getAttribute('aria-pressed')==='true'",4000));
      await js("document.getElementById('phGallerySlideshow').click();1");
      check('slideshow advances through approved gallery',await until("document.querySelectorAll('#phGalleryItems button')[2].getAttribute('aria-pressed')==='true'&&document.getElementById('phGallerySlideshow').getAttribute('aria-pressed')==='true'",8000));
      await js("document.getElementById('phGalleryImagePrev').click();1");
      check('manual navigation stops slideshow and restores second item',await until("document.querySelectorAll('#phGalleryItems button')[1].getAttribute('aria-pressed')==='true'&&document.getElementById('phGallerySlideshow').getAttribute('aria-pressed')==='false'",4000));
      await js("(()=>{const r=document.getElementById('phGalleryRating');r.value='5';r.dispatchEvent(new Event('change'));const f=document.getElementById('phGalleryRatingFilter');f.value='4';f.dispatchEvent(new Event('change'));return 1})()");
      check('gallery rating filters current collection without modifying source or edits',await until("document.querySelectorAll('#phGalleryItems button').length===1&&document.querySelector('#phGalleryItems button').textContent.includes('5/5')&&document.querySelector('#phGalleryItems button').getAttribute('aria-pressed')==='true'&&Number(document.getElementById('ph_exposure').value)===0",3000)&&fs.readFileSync(recipeDest).equals(recipeBytes));
      const ratedAgain=approveGallery(galleryPaths);
      await js("WaveframePhotoUi.setGallery("+JSON.stringify(ratedAgain)+");1");
      check('persistent rating survives gallery replacement with same approved file identity',await until("document.getElementById('phGalleryRating').value==='5'&&document.querySelectorAll('#phGalleryItems button')[1].textContent.includes('5/5')",3000));
      check('rating store contains bounded digests, not original paths',await js("(()=>{const r=JSON.parse(localStorage.getItem('waveframe.photo.ratings'));return r.length===1&&/^[a-f0-9]{64}$/.test(r[0][0])&&r[0][1]===5})()"));
      check('source info shows original resolution and encoded size',await js("document.getElementById('phSourceInfo').textContent.includes('32 × 24 px')&&document.getElementById('phSourceInfo').textContent.includes('MiB')"));
      await js("(()=>{const f=document.getElementById('phGalleryRatingFilter');f.value='0';f.dispatchEvent(new Event('change'));const r=document.getElementById('phGalleryRating');r.value='0';r.dispatchEvent(new Event('change'));return 1})()");
      check('clearing rating restores unfiltered gallery',await until("document.querySelectorAll('#phGalleryItems button').length===8&&Array.from(document.querySelectorAll('#phGalleryItems button')).every(b=>!b.textContent.includes('5/5'))&&localStorage.getItem('waveframe.photo.ratings')==='[]'",3000));
      await js("document.getElementById('phGalleryClear').click();1");
      check('gallery clear revokes thumbnail grants but preserves current photo',await until("document.getElementById('phGalleryItems').children.length===0&&document.getElementById('phCanvas').width===32",3000)&&await js("waveframe.photoThumbnail("+JSON.stringify(recipeDest)+")")===null);
      // Bounded folder scan uses the same production helper as the native
      // directory picker. Nested and non-image files must not be approved.
      const photoFolder=path.join(dir,'gallery-folder');fs.mkdirSync(photoFolder,{recursive:true});fs.mkdirSync(path.join(photoFolder,'nested'),{recursive:true});
      for(const name of ['pic10.png','pic2.png','nested/hidden.png'])fs.writeFileSync(path.join(photoFolder,name),recipeBytes);
      fs.writeFileSync(path.join(photoFolder,'ignore.txt'),'not an image');
      const scan=await scanGalleryFolder(photoFolder);
      check('folder gallery scans direct images in natural order only',scan?.paths.map(p=>path.basename(p)).join('|')==='pic2.png|pic10.png'&&!scan.limited);
      const folderRows=approveGallery(scan?.paths||[]);
      await js("WaveframePhotoUi.setGallery("+JSON.stringify(folderRows)+",false,true);1");
      check('folder gallery renders approved results in default name order',await until("Array.from(document.querySelectorAll('#phGalleryItems button')).map(b=>b.title).join('|')==='pic2.png|pic10.png'&&Array.from(document.querySelectorAll('#phGalleryItems img')).every(i=>!i.hidden&&i.complete&&i.naturalWidth>0)",6000));
      await js("(()=>{const q=document.getElementById('phGalleryQuery');q.value='PIC10';q.dispatchEvent(new Event('input'));return 1})()");
      check('gallery filename filter is case-insensitive without altering collection',await until("document.querySelectorAll('#phGalleryItems button').length===1&&document.querySelector('#phGalleryItems button').title==='pic10.png'",3000));
      await js("(()=>{const q=document.getElementById('phGalleryQuery'),s=document.getElementById('phGallerySort');q.value='';q.dispatchEvent(new Event('input'));s.value='nameDesc';s.dispatchEvent(new Event('change'));return 1})()");
      check('rapid gallery filter and sort retains all current-page thumbnails',await until("Array.from(document.querySelectorAll('#phGalleryItems button')).map(b=>b.title).join('|')==='pic10.png|pic2.png'&&Array.from(document.querySelectorAll('#phGalleryItems img')).every(i=>!i.hidden&&i.complete&&i.naturalWidth>0)",6000));
      check('nested image remains outside gallery grants',await js("waveframe.photoThumbnail("+JSON.stringify(path.join(photoFolder,'nested','hidden.png'))+")")===null);
      // Collage: use two real approved local PNG files, real canvas drawing and controls.
      const editorBeforeCollage=await js("JSON.stringify([document.getElementById('phCanvas').width,document.getElementById('ph_exposure').value])");
      await js("(()=>{document.getElementById('phCollage').open=true;document.getElementById('phCollageBuild').click();return 1})()");
      check('collage builds actual grid without replacing photo editor',await until("document.getElementById('phCollageStatus').dataset.state==='ready'&&document.getElementById('phCollageCanvas').width===1600&&!document.getElementById('phCollageSave').disabled",10000));
      const fitBeforeContact=await js("document.getElementById('phCollageFit').value");
      await js("(()=>{const q=document.getElementById('phCollageLayout');q.value='contact';q.dispatchEvent(new Event('change'));return 1})()");
      check('contact sheet real photo layout uses contain and a reserved caption strip',await until("(()=>{const c=document.getElementById('phCollageCanvas');if(document.getElementById('phCollageStatus').dataset.state!=='ready'||document.getElementById('phCollageFit').value!=='contain'||document.getElementById('phCollageContactHint').hidden)return false;const cell=WaveframeCollage.tiles(2,c.width,c.height,'contact',12,12)[0],r=WaveframeCollage.contactSplit(cell,Number(document.getElementById('phCollageTextSize').value)).label,px=c.getContext('2d').getImageData(r.x+2,r.y+2,1,1).data;return px[0]<150&&px[1]<150&&px[2]<150&&px[3]===255})()",10000));
      const contactPng=await js("(async()=>{const r=await WaveframePhotoUi.encodeCollage(2400,'png',92),im=await createImageBitmap(new Blob([r.bytes],{type:'image/png'}));try{return {w:im.width,h:im.height}}finally{im.close()}})()");
      check('contact sheet actual PNG export uses same composition',contactPng?.w===2400&&contactPng?.h===2400);
      if(process.env.OPSIS_R5_PRINT_EVIDENCE){await js("document.getElementById('phCollageCanvas').scrollIntoView({block:'center',behavior:'instant'});1");await new Promise(r=>setTimeout(r,200));const image=await win.webContents.capturePage();check('real contact sheet screenshot',!image.isEmpty());if(!image.isEmpty())fs.writeFileSync(path.join(process.env.OPSIS_R5_PRINT_EVIDENCE,'photo-contact-sheet.png'),image.toPNG());}
      await js("(()=>{const q=document.getElementById('phCollageLayout');q.value='grid';document.getElementById('phCollageFit').value="+JSON.stringify(fitBeforeContact)+";q.dispatchEvent(new Event('change'));return 1})()");
      check('contact sheet returns to original grid with originals unchanged',await until("document.getElementById('phCollageStatus').dataset.state==='ready'&&document.getElementById('phCollageContactHint').hidden",10000)&&folderRows.every(r=>fs.readFileSync(r.path).equals(recipeBytes)));
      await js("(()=>{const q=document.getElementById('phCollageRatio');q.value='16:9';q.dispatchEvent(new Event('change'));return 1})()");
      check('collage ratio automatically rebuilds actual preview',await until("document.getElementById('phCollageStatus').dataset.state==='ready'&&document.getElementById('phCollageCanvas').height===900",10000));
      await js("(()=>{const q=document.getElementById('phCollageBackground');q.value='#ff0000';q.dispatchEvent(new Event('change'));return 1})()");
      check('collage canvas uses configured background and draws real source pixels',await until("document.getElementById('phCollageStatus').dataset.state==='ready'&&(()=>{const c=document.getElementById('phCollageCanvas').getContext('2d');return Array.from(c.getImageData(0,0,1,1).data).join(',')==='255,0,0,255'&&Array.from(c.getImageData(100,100,1,1).data).join(',')!=='255,0,0,255'})()",10000));
      const firstCollageCell=await js("document.getElementById('phCollageCell').options[0].textContent");
      await js("document.getElementById('phCollageMoveNext').click();1");
      check('collage swap uses actual controls and changes order',await until("document.getElementById('phCollageStatus').dataset.state==='ready'&&document.getElementById('phCollageCell').value==='1'&&!document.getElementById('phCollageUndo').disabled",10000)&&firstCollageCell!==await js("document.getElementById('phCollageCell').options[0].textContent"));
      await js("(()=>{const z=document.getElementById('phCollageZoom');z.value='200';z.dispatchEvent(new Event('change'));return 1})()");
      check('collage zoom commits per cell and can undo',await until("document.getElementById('phCollageStatus').dataset.state==='ready'&&document.getElementById('phCollageZoom').value==='200'",10000));
      await js("document.getElementById('phCollageUndo').click();1");
      check('collage undo restores framing and enables redo',await until("document.getElementById('phCollageStatus').dataset.state==='ready'&&document.getElementById('phCollageZoom').value==='100'&&!document.getElementById('phCollageRedo').disabled",10000));
      await js("document.getElementById('phCollageRedo').click();1");
      check('collage redo restores framing',await until("document.getElementById('phCollageStatus').dataset.state==='ready'&&document.getElementById('phCollageZoom').value==='200'",10000));
      await js("(()=>{const s=document.getElementById('phCollageReplace');const current=document.getElementById('phCollageCell').selectedOptions[0].textContent.slice(3);s.value=Array.from(s.options).find(o=>o.textContent!==current).value;s.dispatchEvent(new Event('change'));document.getElementById('phCollageReplaceApply').click();return 1})()");
      check('collage replacement from approved gallery resets framing',await until("document.getElementById('phCollageStatus').dataset.state==='ready'&&document.getElementById('phCollageZoom').value==='100'&&document.getElementById('phCollageCell').options[0].textContent.slice(3)===document.getElementById('phCollageCell').options[1].textContent.slice(3)",10000));
      await js("(()=>{const q=document.getElementById('phCollageFrameWidth');q.value='10';q.dispatchEvent(new Event('change'));return 1})()");
      check('collage draws a real colored inside frame',await until("document.getElementById('phCollageStatus').dataset.state==='ready'&&(()=>{const g=document.getElementById('phCollageCanvas').getContext('2d');return Array.from(g.getImageData(15,100,1,1).data).join(',')==='255,255,255,255'})()",10000));
      await js("(()=>{const q=document.getElementById('phCollageCaption');q.value='Test caption';q.dispatchEvent(new Event('change'));return 1})()");
      check('collage caption persists after actual rebuild',await until("document.getElementById('phCollageStatus').dataset.state==='ready'&&document.getElementById('phCollageCaption').value==='Test caption'",10000));
      await js("document.getElementById('phCollageDuplicateCell').click();1");
      check('collage duplicates selected photo and caption in actual renderer',await until("document.getElementById('phCollageStatus').dataset.state==='ready'&&document.getElementById('phCollageCell').options.length===3&&document.getElementById('phCollageCell').value==='2'&&document.getElementById('phCollageCaption').value==='Test caption'",10000));
      await js("document.getElementById('phCollageRemoveCell').click();1");
      check('collage removes only selected composition cell and clamps selection',await until("document.getElementById('phCollageStatus').dataset.state==='ready'&&document.getElementById('phCollageCell').options.length===2&&document.getElementById('phCollageCell').value==='1'&&document.getElementById('phCollageRemoveCell').disabled&&document.getElementById('phCollageCaption').value==='Test caption'",10000));
      await js("document.getElementById('phCollageInsertCell').click();1");
      check('collage inserts approved photo with fresh framing',await until("document.getElementById('phCollageStatus').dataset.state==='ready'&&document.getElementById('phCollageCell').options.length===3&&document.getElementById('phCollageCaption').value===''&&document.getElementById('phCollageZoom').value==='100'",10000));
      await js("document.getElementById('phCollageUndo').click();1");
      check('collage global undo restores original count and caption',await until("document.getElementById('phCollageStatus').dataset.state==='ready'&&document.getElementById('phCollageCell').options.length===2&&document.getElementById('phCollageCaption').value==='Test caption'",10000));
      await js("document.getElementById('phCollageRedo').click();1");
      check('collage global redo restores inserted cell',await until("document.getElementById('phCollageStatus').dataset.state==='ready'&&document.getElementById('phCollageCell').options.length===3",10000));
      await js("document.getElementById('phCollageUndo').click();1");
      check('collage restores two-cell fixture for remaining export tests',await until("document.getElementById('phCollageStatus').dataset.state==='ready'&&document.getElementById('phCollageCell').options.length===2&&document.getElementById('phCollageCell').value==='1'",10000));
      await js("(()=>{const q=document.getElementById('phCollageEffect');q.value='warm';q.dispatchEvent(new Event('change'));return 1})()");
      check('collage single photo look ready',await until("document.getElementById('phCollageStatus').dataset.state==='ready'&&document.getElementById('phCollageEffect').value==='warm'",10000));
      await js("document.getElementById('phCollageLookAll').click();1");
      check('collage shared color look applies and disables redundant action',await until("document.getElementById('phCollageStatus').dataset.state==='ready'&&document.getElementById('phCollageLookAll').disabled",10000));
      await js("(()=>{const q=document.getElementById('phCollageCell');q.value='0';q.dispatchEvent(new Event('change'));return 1})()");
      check('collage other photo has copied color look',await js("document.getElementById('phCollageEffect').value==='warm'"));
      await js("document.getElementById('phCollageUndo').click();1");
      check('collage undo restores independent photo look',await until("document.getElementById('phCollageStatus').dataset.state==='ready'&&document.getElementById('phCollageEffect').value==='none'",10000));
      await js("document.getElementById('phCollageUndo').click();1");
      check('collage undo restores neutral export fixture',await until("document.getElementById('phCollageStatus').dataset.state==='ready'",10000));
      await js("(()=>{const q=document.getElementById('phCollageCell');q.value='1';q.dispatchEvent(new Event('change'));return 1})()");
      await js("(()=>{const q=document.getElementById('phCollageOutputEdge');q.value='4096';q.dispatchEvent(new Event('change'));const f=document.getElementById('phCollageFormat');f.value='webp';f.dispatchEvent(new Event('change'));return 1})()");
      check('collage high-resolution selection retains bounded preview and enables export',await js("document.getElementById('phCollageCanvas').width===1600&&!document.getElementById('phCollageSave').disabled&&!document.getElementById('phCollageProjectSave').disabled"));
      for(const format of ['png','jpeg','webp','pdf']){
        const actual=await js("(async()=>{const r=await WaveframePhotoUi.encodeCollage(4096,"+JSON.stringify(format)+",92);const bytes=new Uint8Array(r.bytes),d=WaveframePhoto.headerSize(bytes.subarray(0,1048576));const im=await createImageBitmap(new Blob([r.bytes],{type:'image/'+r.format}));try{return {d,format:r.format,w:im.width,h:im.height,pdf:"+JSON.stringify(format)+"==='pdf'?Array.from(bytes):null}}finally{im.close()}})()");
        check('collage actual original-source 4096 export '+format,actual?.d?.width===4096&&actual?.d?.height===2304&&actual?.w===4096&&actual?.h===2304&&actual?.format===(format==='pdf'?'jpeg':format));
        if(format==='pdf'){
          const bytes=Buffer.from(actual?.pdf||[]);
          check('collage actual PDF A4 single page',pdfPageCount(await createPhotoPdf(bytes))===1);
          for(const paper of ['A3','Legal','4x6'])check('advanced A3 actual PDF '+paper+' single page',pdfPageCount(await createPhotoPdf(bytes,{paper,orientation:'portrait',margin:5,fit:'contain'}))===1);
          const evidence=process.env.OPSIS_R5_PRINT_EVIDENCE;
          if(evidence&&process.env.WAVEFRAME_SELFTEST==='1'){
            const folder=path.resolve(evidence);
            fs.mkdirSync(folder,{recursive:true});
            const P=require('./renderer/photolib'),cases=[];
            for(const orientation of ['portrait','landscape']){
              const options={paper:'A3',orientation,margin:12,fit:'contain'};
              const layout=P.pdfLayout(actual.w,actual.h,options),reference=await createPhotoPdf(bytes,options);
              const row={orientation,reference:'chromium-'+orientation+'.pdf',driver:'microsoft-'+orientation+'.pdf',width:layout.width,height:layout.height,margin:layout.margin,source:[actual.w,actual.h],submission:'blocked-no-driver'};
              check('A3 '+orientation+' reference PDF is one page',pdfPageCount(reference)===1);
              if(reference)fs.writeFileSync(path.join(folder,row.reference),reference,{flag:'wx'});
              const device=orientation==='portrait'?process.env.OPSIS_R5_PRINT_QUEUE_PORTRAIT:process.env.OPSIS_R5_PRINT_QUEUE_LANDSCAPE;
              if(device){
                const listed=await js("window.waveframe.photoPrinters()");
                check('installed printer enumeration includes actual '+orientation+' Windows queue',listed?.ok===true&&listed.printers.some(p=>p.name===device));
                if(orientation==='portrait'){
                  const pickerState=await js("(async()=>{const target=document.getElementById('phCollagePrinter'),details=target.closest('details');for(let p=target.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;document.getElementById('phCollagePrintersRefresh').click();for(let i=0;i<80&&document.getElementById('phCollagePrinterStatus').dataset.state!=='ready';i++)await new Promise(r=>setTimeout(r,100));return {names:[...target.options].map(o=>o.value),state:document.getElementById('phCollagePrinterStatus').dataset.state};})()");
                  check('collage printer picker displays actual installed Windows queue',pickerState?.state==='ready'&&pickerState.names.includes(device));
                }
              }
              if(device){
                const result=await createPhotoPdf(bytes,options,true,device);
                row.submission=result?.ok?'submitted':'failed';
                check('Microsoft Print to PDF '+orientation+' isolated queue accepted actual collage',result?.ok===true);
              }else console.log('PRINT_DRIVER_BLOCKED '+orientation+' — no isolated Microsoft queue');
              cases.push(row);
              fs.writeFileSync(path.join(folder,'print-cases.json'),JSON.stringify({commit:process.env.GITHUB_SHA||null,cases},null,2));
            }
          }
        }
      }
      await js("(()=>{const q=document.getElementById('phCollageShape');q.value='circle';q.dispatchEvent(new Event('change'));return 1})()");
      check('advanced collage non-rectangular mask removes corner pixels',await until("document.getElementById('phCollageStatus').dataset.state==='ready'&&document.getElementById('phCollageShape').value==='circle'&&Array.from(document.getElementById('phCollageCanvas').getContext('2d').getImageData(810,15,1,1).data).join(',')==='255,0,0,255'",10000));
      await js("(()=>{const q=document.getElementById('phCollageAngle');q.value='25';q.dispatchEvent(new Event('change'));return 1})()");
      check('advanced collage rotation commits into cell history',await until("document.getElementById('phCollageStatus').dataset.state==='ready'&&document.getElementById('phCollageAngle').value==='25'",10000));
      await js("document.getElementById('phCollageOrnamentAdd').click();1");
      check('advanced collage decorative shape is rendered',await until("document.getElementById('phCollageStatus').dataset.state==='ready'&&document.getElementById('phCollageOrnamentSelect').options.length===1&&Array.from(document.getElementById('phCollageCanvas').getContext('2d').getImageData(800,450,1,1).data).join(',')==='255,209,102,255'",10000));
      await js("(()=>{const q=document.getElementById('phCollagePaper');q.value='A3';q.dispatchEvent(new Event('change'));document.getElementById('phCollagePrintPreview').click();return 1})()");
      check('advanced collage A3 paper preview uses correct landscape ratio',await js("(()=>{const c=document.getElementById('phCollagePaperPreview');return !c.hidden&&c.width===500&&c.height===354})()"));
      await js("document.getElementById('phCollageTextAdd').click();1");
      check('advanced A2 independent extra text layer',await until("document.getElementById('phCollageStatus').dataset.state==='ready'&&document.getElementById('phCollageTextSelect').options.length===1",10000));
      await js("(()=>{const q=document.getElementById('phCollageEffect');q.value='mono';q.dispatchEvent(new Event('change'));return 1})()");
      check('advanced A2 per-photo filter persists after actual render',await until("document.getElementById('phCollageStatus').dataset.state==='ready'&&document.getElementById('phCollageEffect').value==='mono'",10000));
      await js("document.getElementById('phCollageUndo').click();1");
      check('advanced A2 global undo restores prior filter',await until("document.getElementById('phCollageStatus').dataset.state==='ready'&&document.getElementById('phCollageEffect').value==='none'",10000));
      await js("document.getElementById('phCollageUndo').click();1");
      check('advanced A2 global undo removes extra text',await until("document.getElementById('phCollageStatus').dataset.state==='ready'&&document.getElementById('phCollageTextSelect').options.length===0",10000));
      await js("(()=>{document.getElementById('phCollageTemplate').value='travel';document.getElementById('phCollageTemplateApply').click();return 1})()");
      check('advanced A2 editable travel template applied',await until("document.getElementById('phCollageStatus').dataset.state==='ready'&&document.getElementById('phCollageTheme').value==='ocean'&&document.getElementById('phCollageLayout').value==='hero-top'",10000));
      for(const [id,layout] of [["editorial","hero-bottom"],["filmstrip","horizontal"],["portfolioContact","contact"],["geometricGallery","staggered"]]){
        await js("(()=>{document.getElementById('phCollageTemplate').value="+JSON.stringify(id)+";document.getElementById('phCollageTemplateApply').click();return 1})()");
        const ready=await until("document.getElementById('phCollageStatus').dataset.state==='ready'&&document.getElementById('phCollageLayout').value==="+JSON.stringify(layout)+"&&!document.getElementById('phCollageSave').disabled",10000);
        check('actual creative collage template '+id,ready);
        if(ready&&process.env.OPSIS_R5_PRINT_EVIDENCE){const frame=await js("document.getElementById('phCollageCanvas').toDataURL('image/png')");if(typeof frame==='string'&&frame.startsWith('data:image/png;base64,'))fs.writeFileSync(path.join(process.env.OPSIS_R5_PRINT_EVIDENCE,'collage-template-'+id+'.png'),Buffer.from(frame.split(',')[1],'base64'));}
      }
      check('creative collage templates preserve source bytes',folderRows.every(r=>fs.readFileSync(r.path).equals(recipeBytes)));
      await js("(()=>{document.getElementById('phCollageTemplate').value='travel';document.getElementById('phCollageTemplateApply').click();return 1})()");
      check('travel layout remains available after creative templates',await until("document.getElementById('phCollageStatus').dataset.state==='ready'&&document.getElementById('phCollageLayout').value==='hero-top'",10000));
      check('advanced A3 precise rotated mask hit-testing',await js("(()=>{const C=WaveframeCollage,g=document.createElement('canvas').getContext('2d'),d={x:100,y:100,w:100,h:100};return C.hitShape(g,d,{shape:'circle',angle:0},0,{x:150,y:150})&&!C.hitShape(g,d,{shape:'circle',angle:0},0,{x:101,y:101})&&C.hitShape(g,d,{shape:'diamond',angle:45},0,{x:150,y:150})&&!C.hitShape(g,d,{shape:'diamond',angle:45},0,{x:101,y:101})})()"));
      const offsetBefore=Number(await js("document.getElementById('phCollageOffsetX').value"));
      await js("(()=>{const c=document.getElementById('phCollageCanvas');c.focus();c.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));return 1})()");
      check('advanced A3 keyboard canvas movement commits to scene',await until("document.getElementById('phCollageStatus').dataset.state==='ready'&&Number(document.getElementById('phCollageOffsetX').value)==="+(offsetBefore+1),10000));
      const fontNames=await js("waveframe.collageFonts()");
      check('advanced A3 actual installed Windows font enumeration',process.platform!=='win32'||Array.isArray(fontNames)&&fontNames.length>0&&fontNames.every(x=>typeof x==='string'&&x.length<=80));
      await js("document.getElementById('phCollageFontsLoad').click();1");
      check('advanced A3 font families loaded into local picker',process.platform!=='win32'||await until("document.getElementById('phCollageFontsStatus').textContent.includes(' · ')&&document.getElementById('phCollageFonts').options.length>=13",12000));
      await js("(()=>{document.getElementById('phCollageBuild').click();document.getElementById('phCollageCancel').click();return 1})()");
      check('collage cancellation blocks export and releases temporary surface',await until("document.getElementById('phCollageStatus').dataset.state==='cancelled'&&document.getElementById('phCollageCanvas').width===0&&document.getElementById('phCollageSave').disabled&&!document.getElementById('phCollageBuild').disabled",10000));
      await js("document.getElementById('phCollageBuild').click();1");await until("document.getElementById('phCollageStatus').dataset.state==='ready'",10000);
      await js("(()=>{const q=document.getElementById('phGalleryQuery');q.value='PIC10';q.dispatchEvent(new Event('input'));return 1})()");
      check('collage stale selection cannot export old preview',await until("document.getElementById('phCollageSave').disabled&&document.getElementById('phCollageStatus').dataset.state==='stale'",3000));
      await js("(()=>{document.getElementById('phCollageClear').click();const q=document.getElementById('phGalleryQuery');q.value='';q.dispatchEvent(new Event('input'));return 1})()");
      check('collage clear releases canvas and preserves current editor and originals',await js("document.getElementById('phCollageCanvas').width===0&&document.getElementById('phCollageCanvas').hidden&&document.getElementById('phCollageSave').disabled")&&editorBeforeCollage===await js("JSON.stringify([document.getElementById('phCanvas').width,document.getElementById('ph_exposure').value])")&&folderRows.every(r=>fs.readFileSync(r.path).equals(recipeBytes)));
      await until("Array.from(document.querySelectorAll('#phGalleryItems img')).every(i=>!i.hidden&&i.complete)",6000);
      const thumbPath=folderRows[0].path;
      const thumbFirst=await js("waveframe.photoThumbnail("+JSON.stringify(thumbPath)+",'')");
      const thumbSame=await js("waveframe.photoThumbnail("+JSON.stringify(thumbPath)+","+JSON.stringify(thumbFirst?.version)+")");
      fs.utimesSync(thumbPath,new Date(),new Date(Date.now()+5000));
      const thumbChanged=await js("waveframe.photoThumbnail("+JSON.stringify(thumbPath)+","+JSON.stringify(thumbFirst?.version)+")");
      check('thumbnail cache stat validation reuses unchanged file and invalidates changed file',typeof thumbFirst?.payload==='string'&&thumbSame?.unchanged===true&&typeof thumbChanged?.payload==='string'&&thumbChanged.version!==thumbFirst.version);
      const batchOut=path.join(dir,'batch-output');fs.mkdirSync(batchOut,{recursive:true});
      const collision=path.join(batchOut,'pic10-edited.png');fs.writeFileSync(collision,recipeBytes);
      const batchEvent={sender:win.webContents,senderFrame:win.webContents.mainFrame};
      check('batch refuses non-gallery source',createPhotoBatch(batchEvent,batchOut,[path.join(photoFolder,'nested','hidden.png')],'png')===null);
      const batchToken=createPhotoBatch(batchEvent,batchOut,folderRows.map(r=>r.path),'png');
      if(batchToken){
        const result=await js("(async()=>{const p=WaveframePhoto.applyRecipe(WaveframePhoto.defaults(),WaveframePhoto.captureRecipe({...WaveframePhoto.defaults(),exposure:1}));return WaveframePhotoUi.runPhotoBatch("+JSON.stringify(batchToken)+","+JSON.stringify(folderRows)+",p,{f:'png',q:1,maxEdge:0,matte:'#ffffff'})})()");
        const written=path.join(batchOut,'pic2-edited.png'),actual=fs.existsSync(written)?nativeImage.createFromPath(written):null;
        check('serial photo batch writes edited pixels and skips existing output',result?.ok===1&&result?.exists===1&&result?.failed===0&&actual&&!actual.isEmpty()&&actual.toBitmap()[0]>80&&fs.readFileSync(collision).equals(recipeBytes));
        check('batch leaves original gallery sources and current editor intact',folderRows.every(r=>fs.readFileSync(r.path).equals(recipeBytes))&&await js("document.getElementById('phCanvas').width===32"));
        check('batch token revoked after completion',photoBatch===null&&await js("waveframe.photoBatchWrite({token:"+JSON.stringify(batchToken)+",source:"+JSON.stringify(folderRows[0].path)+",bytes:new Uint8Array([1,2,3])})").then(x=>x?.ok===false));
        check('batch report lists saved dimensions and existing destination by filename',await js("(()=>{const a=Array.from(document.querySelectorAll('#phBatchReportRows li')).map(x=>x.textContent);return a.length===2&&a[0].includes('pic2.png')&&a[0].includes('32 × 24')&&a[1].includes('pic10.png')&&a[1].includes(t('ph.batchExists'))})()"));
      }else check('batch destination grant created',false);
      const copyOut=path.join(dir,'batch-copy');fs.mkdirSync(copyOut);fs.writeFileSync(path.join(copyOut,'album-002.png'),Buffer.from('existing'));
      const copyToken=createPhotoBatch(batchEvent,copyOut,folderRows.map(r=>r.path),'copy','album');
      if(copyToken){
        const result=await js("WaveframePhotoUi.runPhotoBatch("+JSON.stringify(copyToken)+","+JSON.stringify(folderRows)+",null,{f:'copy',prefix:'album'})");
        const copied=path.join(copyOut,'album-001.png');
        check('numbered copies preserve exact bytes, skip collision and retain originals',result?.ok===1&&result?.exists===1&&fs.existsSync(copied)&&fs.readFileSync(copied).equals(recipeBytes)&&fs.readFileSync(path.join(copyOut,'album-002.png'),'utf8')==='existing'&&folderRows.every(r=>fs.readFileSync(r.path).equals(recipeBytes))&&photoBatch===null);
      }else check('numbered copy grant created',false);
      await js("document.getElementById('phGalleryClear').click();1");await until("document.getElementById('phGalleryItems').children.length===0",3000);
      // Actual Chromium-generated WebP and a deterministic 24-bit BMP.
      const webpPath=path.join(dir,'thumb.webp'),bmpPath=path.join(dir,'thumb.bmp');
      const webpBase64=await js("(()=>{const c=document.createElement('canvas');c.width=32;c.height=24;const g=c.getContext('2d');g.fillStyle='#505050';g.fillRect(0,0,32,24);return c.toDataURL('image/webp').split(',')[1]})()");
      fs.writeFileSync(webpPath,Buffer.from(webpBase64,'base64'));
      const bmpBytes=Buffer.alloc(54+32*24*3,80);bmpBytes.fill(0,0,54);bmpBytes.write('BM');bmpBytes.writeUInt32LE(bmpBytes.length,2);bmpBytes.writeUInt32LE(54,10);bmpBytes.writeUInt32LE(40,14);bmpBytes.writeInt32LE(32,18);bmpBytes.writeInt32LE(24,22);bmpBytes.writeUInt16LE(1,26);bmpBytes.writeUInt16LE(24,28);fs.writeFileSync(bmpPath,bmpBytes);
      const extraRows=approveGallery([webpPath,bmpPath]);
      await js("WaveframePhotoUi.setGallery("+JSON.stringify(extraRows)+");1");
      check('gallery decodes actual static WebP and BMP thumbnails through Chromium',await until("document.querySelectorAll('#phGalleryItems img').length===2&&Array.from(document.querySelectorAll('#phGalleryItems img')).every(i=>!i.hidden&&i.complete&&i.naturalWidth===32&&i.naturalHeight===24)",6000));
      const cancelOut=path.join(dir,'batch-cancel');fs.mkdirSync(cancelOut);
      const cancelToken=createPhotoBatch(batchEvent,cancelOut,extraRows.map(r=>r.path),'png');
      if(cancelToken){
        const dateCount=captureDates.size;
        const read=await js("waveframe.photoRead("+JSON.stringify(webpPath)+","+JSON.stringify(cancelToken)+")");
        check('batch read does not issue editor capture-date grants',!!read?.bytes&&!Object.hasOwn(read,'captureToken')&&captureDates.size===dateCount);
        const cancelResult=await js("(async()=>{const p=WaveframePhoto.defaults(),task=WaveframePhotoUi.runPhotoBatch("+JSON.stringify(cancelToken)+","+JSON.stringify(extraRows)+",p,{f:'png',q:1,maxEdge:0,matte:'#ffffff'});document.getElementById('phBatchCancel').click();return task})()");
        check('batch cancellation revokes grant without writing next image',cancelResult?.done===0&&photoBatch===null&&fs.readdirSync(cancelOut).length===0);
        check('cancelled batch report marks unprocessed items',await js("Array.from(document.querySelectorAll('#phBatchReportRows li')).length===2&&Array.from(document.querySelectorAll('#phBatchReportRows li')).every(x=>x.textContent.includes(t('ph.batchStopped')))"));
      }else check('batch cancellation grant created',false);
      await js("document.getElementById('phGalleryClear').click();1");await until("document.getElementById('phGalleryItems').children.length===0",3000);
      // Tiny original 32x24 fixtures encoded by Pillow, not a mocked decoder.
      const gifPath=path.join(dir,'thumb.gif'),avifPath=path.join(dir,'thumb-avif.avif');
      fs.writeFileSync(gifPath,Buffer.from('R0lGODdhIAAYAIEAAFBQUAAAAAAAAAAAACwAAAAAIAAYAEAILwABCBxIsKDBgwgTKlzIsKHDhxAjSpxIsaLFixgzatzIsaPHjyBDihxJsqTJjQEBADs=','base64'));
      fs.writeFileSync(avifPath,Buffer.from('AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAADrbWV0YQAAAAAAAAAhaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAAAAAAAOcGl0bQAAAAAAAQAAAB5pbG9jAAAAAEQAAAEAAQAAAAEAAAETAAAAIwAAAChpaW5mAAAAAAABAAAAGmluZmUCAAAAAAEAAGF2MDFDb2xvcgAAAABqaXBycAAAAEtpcGNvAAAAFGlzcGUAAAAAAAAAIAAAABgAAAAQcGl4aQAAAAADCAgIAAAADGF2MUOBAAwAAAAAE2NvbHJuY2x4AAEADQAGgAAAABdpcG1hAAAAAAAAAAEAAQQBAoMEAAAAK21kYXQSAAoJGBE/dogIaDQgMhQUx4eGZQIIIJ5QAAAARdWbC67woA==','base64'));
      const stillRows=approveGallery([gifPath,avifPath]);
      await js("WaveframePhotoUi.setGallery("+JSON.stringify(stillRows)+");1");
      check('gallery decodes actual static GIF and simple AVIF thumbnails',await until("document.querySelectorAll('#phGalleryItems img').length===2&&Array.from(document.querySelectorAll('#phGalleryItems img')).every(i=>!i.hidden&&i.complete&&i.naturalWidth===32&&i.naturalHeight===24)",6000));
      const largePath=path.join(dir,'batch-large.png');
      const largeEncoded=await js("(()=>{const c=document.createElement('canvas');c.width=3200;c.height=3000;const g=c.getContext('2d');g.fillStyle='#505050';g.fillRect(0,0,c.width,c.height);const data=c.toDataURL('image/png').split(',')[1];c.width=0;c.height=0;return data})()");
      fs.writeFileSync(largePath,Buffer.from(largeEncoded,'base64'));
      const expandedRows=approveGallery([gifPath,avifPath,largePath]);
      await js("WaveframePhotoUi.setGallery("+JSON.stringify(expandedRows)+");1");
      const expandedOut=path.join(dir,'batch-expanded');fs.mkdirSync(expandedOut);
      const expandedToken=createPhotoBatch(batchEvent,expandedOut,expandedRows.map(row=>row.path),'png');
      if(expandedToken){
        const result=await js("(async()=>{const p=WaveframePhoto.defaults();p.exposure=.5;return WaveframePhotoUi.runPhotoBatch("+JSON.stringify(expandedToken)+","+JSON.stringify(expandedRows)+",p,{f:'png',q:1,maxEdge:0,matte:'#ffffff'})})()");
        const largeResult=path.join(expandedOut,'batch-large-edited.png'),d=fs.existsSync(largeResult)?require('./renderer/photolib').headerSize(fs.readFileSync(largeResult)):null;
        check('actual serial batch accepts static GIF simple AVIF and 9.6 MP source',result?.ok===3&&result?.failed===0&&d?.width===3200&&d?.height===3000&&fs.existsSync(path.join(expandedOut,'thumb-edited.png'))&&fs.existsSync(path.join(expandedOut,'thumb-avif-edited.png')));
      }else check('expanded batch grant created',false);
      await js("document.getElementById('phGalleryClear').click();1");await until("document.getElementById('phGalleryItems').children.length===0",3000);
      await js("document.getElementById('phCloseMedia').click();1");await until("document.getElementById('phCanvas').width===0",3000);
      // R5: richer original procedural fixtures, not stock photography. Exercise
      // the same admitted file, renderer, batch worker and high-resolution collage export.
      if(process.env.OPSIS_R5_PRINT_EVIDENCE||app.isPackaged){
        const richDir=path.join(dir,'creative-rich');fs.mkdirSync(richDir);
        const evidence=process.env.OPSIS_R5_PRINT_EVIDENCE?path.join(process.env.OPSIS_R5_PRINT_EVIDENCE,'creative-rich'):null;
        if(evidence)fs.mkdirSync(evidence,{recursive:true});
        const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
        const P=require('./renderer/photolib'),C=require('./renderer/collage'),sources=[],lookResults=[],collageResults=[];
        const fixtures=[
          {id:'coastal-dusk',width:960,height:640,kind:0},
          {id:'botanical-study',width:640,height:960,kind:1},
          {id:'studio-objects',width:800,height:800,kind:2},
          {id:'blue-hour-city',width:960,height:640,kind:3}
        ];
        // Only deterministic original vector/raster drawing commands, no external
        // URLs, fonts, media, downloads or copyrighted stock assets.
        const drawFixture=spec=>{
          const canvas=document.createElement('canvas');canvas.width=spec.width;canvas.height=spec.height;
          const g=canvas.getContext('2d');g.scale(spec.width/960,spec.height/640);
          let seed=341+spec.kind*919;const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
          function grad(x0,y0,x1,y1,stops){const a=g.createLinearGradient(x0,y0,x1,y1);for(const [p,col] of stops)a.addColorStop(p,col);return a;}
          function shape(points,color){g.fillStyle=color;g.beginPath();for(const [i,p] of points.entries())i?g.lineTo(...p):g.moveTo(...p);g.closePath();g.fill();}
          function ellipse(x,y,rx,ry,col,angle=0){g.fillStyle=col;g.beginPath();g.ellipse(x,y,rx,ry,angle,0,Math.PI*2);g.fill();}
          function glow(x,y,r,inner,outer){const a=g.createRadialGradient(x,y,0,x,y,r);a.addColorStop(0,inner);a.addColorStop(1,outer);g.fillStyle=a;g.fillRect(x-r,y-r,r*2,r*2);}
          if(spec.kind===0){
            g.fillStyle=grad(0,0,0,410,[[0,'#1d355f'],[.47,'#777ba5'],[.79,'#e9ad83'],[1,'#f0cf9c']]);g.fillRect(0,0,960,640);
            glow(675,210,175,'#ffd7a6bb','#ffd7a600');ellipse(675,216,47,47,'#ffdea4');
            for(let i=0;i<35;i++){const x=rand()*960,y=30+rand()*200;g.globalAlpha=.13;ellipse(x,y,35+rand()*110,2+rand()*9,'#ffd1bd');}g.globalAlpha=1;
            for(let k=0;k<4;k++){const pts=[[0,365+k*22]];for(let x=0;x<=960;x+=24)pts.push([x,315+k*22+28*Math.sin(x/118+k)+rand()*31]);pts.push([960,480],[0,480]);shape(pts,['#9993a8','#68798e','#4d6376','#324b61'][k]);}
            g.fillStyle=grad(0,390,0,640,[[0,'#73959b'],[.42,'#527c8a'],[1,'#153e56']]);g.fillRect(0,390,960,250);
            for(let i=0;i<240;i++){const y=394+rand()*246,x=rand()*960;g.globalAlpha=.08+rand()*.28;g.fillStyle=x>520&&x<790?'#e7bc8d':'#b8d2cf';g.fillRect(x,y,3+rand()*85,1+rand()*2);}g.globalAlpha=1;
            shape([[0,500],[145,469],[273,498],[379,580],[470,640],[0,640]],'#283b40');
            for(let i=0;i<60;i++){let x=rand()*340,y=530+rand()*110;ellipse(x,y,9+rand()*40,4+rand()*14,['#526054','#79816b','#354749'][i%3],-.12);}
          }else if(spec.kind===1){
            g.fillStyle=grad(0,0,960,640,[[0,'#182c29'],[.45,'#5e7950'],[1,'#132b31']]);g.fillRect(0,0,960,640);
            for(let i=0;i<38;i++)glow(rand()*960,rand()*640,24+rand()*82,'#a7c87f38','#a7c87f00');
            for(let i=0;i<17;i++){const x=80+rand()*800,y=40+rand()*480,a=-2.9+rand()*2.2;
              g.strokeStyle='#c1ba7d';g.lineWidth=2;g.beginPath();g.moveTo(480,650);g.quadraticCurveTo(x,510,x,y);g.stroke();
              g.save();g.translate(x,y);g.rotate(a);const leaf=grad(-85,0,85,0,[[0,'#123b31'],[.45,'#58984e'],[.7,'#b3c97c'],[1,'#26624b']]);
              g.fillStyle=leaf;g.beginPath();g.moveTo(-92,0);g.bezierCurveTo(-40,-63,54,-58,94,0);g.bezierCurveTo(45,48,-47,53,-92,0);g.fill();g.strokeStyle='#dae5b0aa';g.beginPath();g.moveTo(-84,0);g.lineTo(84,0);g.stroke();g.restore();
            }
            for(let k=0;k<3;k++){const x=230+k*245,y=160+(k%2)*155;for(let i=0;i<7;i++){const a=i*Math.PI*2/7;ellipse(x+34*Math.cos(a),y+34*Math.sin(a),40,15,k===1?'#ba9bc8':'#e2baa0',a);}ellipse(x,y,16,16,'#d7a353');}
          }else if(spec.kind===2){
            g.fillStyle=grad(0,0,960,640,[[0,'#f2e7d4'],[.55,'#c7c6bd'],[1,'#949d9e']]);g.fillRect(0,0,960,640);
            g.fillStyle=grad(0,400,0,640,[[0,'#d4c9b5'],[1,'#9b8e79']]);g.fillRect(0,400,960,240);
            for(let i=0;i<8;i++){g.globalAlpha=.04;shape([[i*142,0],[i*142+45,0],[i*142-190,640],[i*142-235,640]],'#fff9e4');}g.globalAlpha=1;
            ellipse(540,505,310,45,'#4c493b39');ellipse(335,507,146,34,'#3f453a32');
            g.fillStyle=grad(200,0,430,0,[[0,'#748e94'],[.42,'#d2e0d9'],[.65,'#92b4b1'],[1,'#436f78']]);g.fillRect(235,258,198,226);ellipse(334,258,99,19,'#dbe6dd');ellipse(334,482,99,22,'#648e92');
            g.fillStyle=grad(560,0,730,0,[[0,'#8e5141'],[.4,'#d5a47b'],[.7,'#b87555'],[1,'#70443c']]);g.beginPath();g.moveTo(598,196);g.bezierCurveTo(598,280,534,325,563,456);g.quadraticCurveTo(641,509,719,456);g.bezierCurveTo(746,325,680,280,680,196);g.closePath();g.fill();ellipse(639,196,41,12,'#8c5c4d');
            for(let i=0;i<3;i++){const x=460+i*44,y=497+(i%2)*9;ellipse(x,y,25,24,['#cfaa55','#d88d54','#c5a35b'][i]);ellipse(x-5,y-7,9,7,'#fff0bb66');}
          }else{
            g.fillStyle=grad(0,0,0,640,[[0,'#111b36'],[.48,'#384a70'],[.68,'#85657e'],[1,'#202e49']]);g.fillRect(0,0,960,640);
            glow(710,285,150,'#d6a1a044','#d6a1a000');
            for(let i=0;i<22;i++){let x=i*48-15,w=38+rand()*35,h=60+rand()*240,y=475-h;g.fillStyle=['#202a43','#263650','#323c54'][i%3];g.fillRect(x,y,w,h);
              for(let j=0;j<Math.floor(h/20);j++)for(let k=0;k<Math.floor(w/11);k++){g.fillStyle=rand()>.58?'#d9b677':'#46516a';g.fillRect(x+5+k*11,y+10+j*20,5,8);}}
            g.fillStyle=grad(0,470,0,640,[[0,'#43566b'],[1,'#152c44']]);g.fillRect(0,475,960,165);
            for(let i=0;i<160;i++){const x=rand()*960,y=480+rand()*160;g.globalAlpha=.15+rand()*.2;g.fillStyle=i%3?'#71869d':'#d7aa69';g.fillRect(x,y,8+rand()*35,1);}g.globalAlpha=1;
            for(let i=0;i<6;i++)glow(75+i*154,466,27,'#f7d69abf','#f7d69a00');
          }
          // Fine deterministic luminance variation exercises tonal processing,
          // without relying on photographic noise or a random external image.
          const pix=g.getImageData(0,0,canvas.width,canvas.height);for(let i=0;i<pix.data.length;i+=4){const n=Math.round((rand()-.5)*8);for(let j=0;j<3;j++)pix.data[i+j]=Math.max(0,Math.min(255,pix.data[i+j]+n));}g.putImageData(pix,0,0);
          const data=canvas.toDataURL('image/png').split(',')[1];canvas.width=canvas.height=0;return data;
        };
        for(const spec of fixtures){
          const bytes=Buffer.from(await js('('+drawFixture.toString()+')('+JSON.stringify(spec)+')'),'base64'),file=spec.id+'.png',p=path.join(richDir,file);
          fs.writeFileSync(p,bytes);if(evidence)fs.writeFileSync(path.join(evidence,file),bytes);
          const size=P.headerSize(bytes);if(size?.width!==spec.width||size?.height!==spec.height)throw Error('Rich source dimensions '+spec.id);
          sources.push({...spec,file,path:p,sha256:digest(bytes)});
        }
        check('rich creative fixtures four distinct original PNGs',new Set(sources.map(s=>s.sha256)).size===4);
        const rows=approveGallery(sources.map(s=>s.path));await js('WaveframePhotoUi.setGallery('+JSON.stringify(rows)+');1');
        if(rows.length!==4)throw Error('Rich gallery source admission');
        await js('WaveframePhotoUi.open('+JSON.stringify(rows[0].path)+');1');
        if(!await until("document.getElementById('phCanvas').width===960&&!document.getElementById('phLookApply').disabled",8000))throw Error('Rich source did not open');
        await js("(()=>{const e=document.getElementById('phLookPreviewPanel');OpsisSections.reveal(e);e.open=true;document.getElementById('phLookStrength').value='100';return 1})()");
        const richEvent={sender:win.webContents,senderFrame:win.webContents.mainFrame};
        const readCanvas=async id=>Buffer.from((await js("document.getElementById("+JSON.stringify(id)+").toDataURL('image/png')")).split(',')[1],'base64');
        for(const id of Object.keys(P.CREATIVE_LOOKS)){
          await js("(()=>{const s=document.getElementById('phLook');s.value="+JSON.stringify(id)+";s.dispatchEvent(new Event('change'));return 1})()");
          const ready=await until("document.getElementById('phLookAfter').width===384&&document.getElementById('phLookAfter').height===256",4000);
          if(!ready)throw Error('Rich look preview '+id);
          const preview=await readCanvas('phLookAfter'),before=await readCanvas('phLookBefore');
          const dest=path.join(richDir,id);fs.mkdirSync(dest);
          const token=createPhotoBatch(richEvent,dest,[rows[0].path],'png');if(!token)throw Error('Rich batch token '+id);
          const result=await js("WaveframePhotoUi.runPhotoBatch("+JSON.stringify(token)+","+JSON.stringify([rows[0]])+",WaveframePhoto.applyLook(WaveframePhoto.defaults(),"+JSON.stringify(id)+",100),{f:'png',q:1,maxEdge:0,matte:'#ffffff'})");
          const out=fs.readFileSync(path.join(dest,'coastal-dusk-edited.png')),size=P.headerSize(out),file='look-'+id+'.png',previewFile='preview-'+id+'.png';
          const ok=result?.ok===1&&result?.failed===0&&photoBatch===null&&size?.width===960&&size?.height===640&&!preview.equals(before)&&!out.equals(fs.readFileSync(rows[0].path));
          check('rich actual photo preview and full worker export '+id,ok,JSON.stringify(size));
          if(evidence){fs.writeFileSync(path.join(evidence,file),out);fs.writeFileSync(path.join(evidence,previewFile),preview);fs.writeFileSync(path.join(evidence,'preview-original.png'),before);}
          lookResults.push({id,file,sha256:digest(out),previewFile,previewSha256:digest(preview),width:size?.width,height:size?.height,source:'coastal-dusk.png',ok});
        }
        check('rich six photo exports and previews have distinct bytes',new Set(lookResults.map(x=>x.sha256)).size===6&&new Set(lookResults.map(x=>x.previewSha256)).size===6);
        check('rich look exports do not edit the current document',await js("document.getElementById('phUndo').disabled&&document.getElementById('ph_exposure').value==='0'"));
        if(evidence){await js("document.getElementById('phLookPreviewPanel').scrollIntoView({block:'center',behavior:'instant'});1");await new Promise(r=>setTimeout(r,150));const img=await win.webContents.capturePage();if(img.isEmpty())throw Error('Rich photo screenshot');fs.writeFileSync(path.join(evidence,'photo-ui.png'),img.toPNG());}
        await js("document.getElementById('phLookPreviewPanel').open=false;document.getElementById('phCloseMedia').click();1");
        check('rich photo close releases preview surfaces',await until("document.getElementById('phCanvas').width===0&&document.getElementById('phLookBefore').width===0&&document.getElementById('phLookAfter').width===0",5000));
        await js("(()=>{document.getElementById('phCollage').open=true;document.getElementById('phCollageTitle').value='';document.getElementById('phCollageSubtitle').value='';document.getElementById('phCollageBuild').click();return 1})()");
        if(!await until("document.getElementById('phCollageStatus').dataset.state==='ready'&&!document.getElementById('phCollageTemplateApply').disabled",15000))throw Error('Rich collage build');
        for(const [id,recipe] of Object.entries(C.CREATIVE_TEMPLATES)){
          await js("(()=>{document.getElementById('phCollageTemplate').value="+JSON.stringify(id)+";document.getElementById('phCollageTemplateApply').click();return 1})()");
          const expected=C.exportSpec(2400,'png',92,recipe.ratio);
          if(!await until("document.getElementById('phCollageStatus').dataset.state==='ready'&&!document.getElementById('phCollageSave').disabled&&document.getElementById('phCollageLayout').value==="+JSON.stringify(recipe.layout),15000))throw Error('Rich collage template '+id);
          const preview=await readCanvas('phCollageCanvas');
          const encoded=await js("(async()=>{const r=await WaveframePhotoUi.encodeCollage(2400,'png',92),im=await createImageBitmap(new Blob([r.bytes],{type:'image/png'}));try{const c=document.createElement('canvas');c.width=im.width;c.height=im.height;c.getContext('2d').drawImage(im,0,0);const bytes=new Uint8Array(r.bytes);let str='';for(let i=0;i<bytes.length;i+=8192)str+=String.fromCharCode(...bytes.subarray(i,i+8192));c.width=c.height=0;return {w:im.width,h:im.height,data:btoa(str)}}finally{im.close()}})()");
          const out=Buffer.from(encoded.data,'base64'),size=P.headerSize(out),file='collage-'+id+'.png',previewFile='collage-preview-'+id+'.png';
          const ok=encoded.w===expected.w&&encoded.h===expected.h&&size?.width===expected.w&&size?.height===expected.h&&out.length>10000;
          check('rich actual 2400-edge collage export '+id,ok,JSON.stringify(size));
          if(evidence){fs.writeFileSync(path.join(evidence,file),out);fs.writeFileSync(path.join(evidence,previewFile),preview);}
          collageResults.push({id,file,sha256:digest(out),previewFile,previewSha256:digest(preview),width:size?.width,height:size?.height,ok});
        }
        check('rich four collage exports and previews have distinct bytes',new Set(collageResults.map(x=>x.sha256)).size===4&&new Set(collageResults.map(x=>x.previewSha256)).size===4);
        const originalsPreserved=sources.every(s=>digest(fs.readFileSync(s.path))===s.sha256);
        check('rich photo and collage work preserves all four original files',originalsPreserved);
        if(evidence){
          await js("document.getElementById('phCollageCanvas').scrollIntoView({block:'center',behavior:'instant'});1");await new Promise(r=>setTimeout(r,150));const img=await win.webContents.capturePage();if(img.isEmpty())throw Error('Rich collage screenshot');fs.writeFileSync(path.join(evidence,'collage-ui.png'),img.toPNG());
          fs.writeFileSync(path.join(evidence,'manifest.json'),JSON.stringify({commit:process.env.GITHUB_SHA||null,fixtureKind:'ORIGINAL_PROCEDURAL_TEST_IMAGES_NOT_PHOTOGRAPHS',sources:sources.map(({path,...s})=>s),looks:lookResults,collages:collageResults,originalsPreserved},null,2));
        }
        await js("document.getElementById('phCollageClear').click();document.getElementById('phGalleryClear').click();1");
        check('rich collage teardown releases preview and source grants',await until("document.getElementById('phCollageCanvas').width===0&&document.getElementById('phGalleryItems').children.length===0",6000)&&galleryGrants.size===0);
      }
      await js("document.getElementById('vpCloseMedia').click();1");
      check('video close releases media element and retains playlist',await js("!document.getElementById('vpVideo').getAttribute('src')&&!document.getElementById('vpFrame').classList.contains('has-media')"));
      // Real mixed playback on the same renderer/engine; retain deliberate repeats.
      if(ff&&fs.existsSync(path.join(dir,'clip.webm'))){
        const mixedAudio=path.join(dir,'mixed-sequence.wav'),mixedVideo=path.join(dir,'clip.webm');
        const made=await new Promise(res=>require('child_process').execFile(ff,['-hide_banner','-v','error','-y','-f','lavfi','-i','sine=frequency=330:duration=8','-c:a','pcm_s16le',mixedAudio],{timeout:30000},err=>res(!err)));
        check('mixed audio fixture generated',made);
        const audioContainer=path.join(dir,'audio-only.mp4');
        const audioContainerMade=await new Promise(res=>require('child_process').execFile(ff,['-hide_banner','-v','error','-y','-f','lavfi','-i','sine=frequency=220:duration=2','-vn','-c:a','aac',audioContainer],{timeout:30000},err=>res(!err)));
        check('audio-only MP4 fixture generated',audioContainerMade);
        if(audioContainerMade){remember(allowedFile(audioContainer,PLAY_EXTS));const info=await js('waveframe.vpProbe('+JSON.stringify(audioContainer)+')');check('approved stream inventory identifies audio-only MP4 despite extension',!!info&&info.video===null&&info.audio.length>0&&await js('WaveframeVp.streamKind('+JSON.stringify(audioContainer)+','+JSON.stringify(info)+')')==='audio');}
        if(made){
          remember(allowedFile(mixedVideo,PLAY_EXTS));remember(allowedFile(mixedAudio,PLAY_EXTS));
          const selection=[mixedAudio,mixedVideo,mixedAudio];
          await js("showTab('player');mixedMode='off';setSleepStep(0);1");
          check('mixed import starts first admitted audio occurrence',await js("openSelectedMedia("+JSON.stringify(selection)+")")===true);
          const sound=await until("engine.slots[engine.activeSlot].item?.path==="+JSON.stringify(mixedAudio)+"&&!engine.activeEl.paused&&engine.activeEl.currentTime>.1&&Number(engine.activeEl.webkitAudioDecodedByteCount)>0",12000);
          check('mixed queue first audio actually decodes',sound);
          const mixedIndices=await js("currentMixedRows().slice(-3).map(r=>[r.kind,r.index,r.kind==='audio'?r.source.path:r.source])");
          check('mixed queue keeps exact source order and duplicate audio occurrences',mixedIndices.length===3&&mixedIndices.map(x=>x[0]).join()==='audio,video,audio'&&mixedIndices[0][1]!==mixedIndices[2][1]&&mixedIndices.map(x=>x[2]).join('|')===selection.join('|'),JSON.stringify(mixedIndices));
          check('mixed queue commits complete ordered sources as one versioned value',await js("(()=>{const q=JSON.parse(localStorage.getItem(MIXED_KEY));return q.version===2&&q.rows.slice(-3).map(r=>r.kind==='audio'?r.source.path:r.source).join('|')==="+JSON.stringify(selection.join('|'))+"})()"));
          check('single shared controls also visible before mixed playback',await js("!document.getElementById('mixedTransport').hidden&&document.getElementById('btnPlay').getClientRects().length===0"));
          check('mixed occurrences have unique persisted identities',await js("(()=>{const ids=currentMixedRows().slice(-3).map(r=>r.id),q=JSON.parse(localStorage.getItem(MIXED_KEY));return ids.every(WaveframeVp.validMixedId)&&new Set(ids).size===3&&q.rows.slice(-3).map(r=>r.id).join()===ids.join()})()"));
          if(sound){
            check('mixed editor preserves identity of moved repeated file',await js("(()=>{const rows=currentMixedRows(),n=rows.length,id=rows[n-1].id;return reorderMixedQueue('move',n-1,n-3)&&currentMixedRows()[n-3].id===id&&reorderMixedQueue('move',n-3,n-1)&&currentMixedRows()[n-1].id===id})()"));
            check('mixed editor moves exact occurrence without restarting active audio',await js("(()=>{const n=currentMixedRows().length,slot=engine.slots[engine.activeSlot],item=slot.item,src=slot.el.currentSrc;return reorderMixedQueue('move',n-1,n-3)&&playlist[currentTrackIndex]===item&&slot.el.currentSrc===src&&!slot.el.paused&&reorderMixedQueue('move',n-3,n-1)&&playlist[currentTrackIndex]===item})()"));
            await js("document.getElementById('mixedVolume').value='37';document.getElementById('mixedVolume').dispatchEvent(new Event('input'));engine.activeEl.currentTime=engine.activeEl.duration-.1;1");
            const switched=await until("document.getElementById('tab-video').classList.contains('active')&&document.getElementById('vpVideo').videoWidth===320&&!document.getElementById('vpVideo').paused&&document.getElementById('vpVideo').currentTime>.1",15000);
            check('mixed audio EOF automatically opens and decodes video',switched);
            if(switched){
              check('common transport visible and legacy video play hidden',await js("!document.getElementById('mixedTransport').hidden&&document.getElementById('mixedQueuePlay').getClientRects().length>0&&document.getElementById('vpPlay').getClientRects().length===0"));
              check('common volume carried into video',await js("Math.abs(document.getElementById('vpVideo').volume-.37)<.01"));
              check('mixed video occupies stationary common stage and stops music visualizer',await js("commonMediaStageVisible('video')&&commonStage.contains(document.getElementById('vpVideo'))&&commonMusicSurface.hidden&&!visibleVisualizer()"));
              await js("showTab('player');1");
              check('browsing music tools does not replace active video surface',await js("commonMediaStageVisible('video')&&!document.getElementById('vpVideo').paused&&mediaShortcutTab()==='video'"));
              await js("showTab('video');1");
              await js("document.getElementById('mixedQueueNext').click();1");
              check('mixed next returns to distinct second audio occurrence',await until("document.getElementById('tab-player').classList.contains('active')&&currentTrackIndex==="+mixedIndices[2][1]+"&&engine.slots[engine.activeSlot].item?.path==="+JSON.stringify(mixedAudio)+"&&!engine.activeEl.paused&&engine.activeEl.currentTime>.1",15000));
              check('mixed transition releases video ticket and session',await js("!WaveframeVideoPlayer.diagnostics().ticket&&!WaveframeVideoPlayer.diagnostics().session"));
              check('mixed audio returns to original canvas in shared stage',await js("commonMediaStageVisible('player')&&commonStage.contains(canvas)&&commonVideoSurface.hidden&&document.querySelectorAll('#visualizer').length===1"));
            }
          }
          // Independent real DOM saved-list transaction with approved WAV/WebM fixtures.
          await js("(()=>{mixedBatch=true;try{clearMixedQueue();}finally{mixedBatch=false;syncMixedQueue();}setMixedMode('list');document.getElementById('mixedQueuePanel').open=true;return true})()");
          check('named mixed queue fixture admitted without autoplay',await js("openSelectedMedia("+JSON.stringify(selection)+",{autoplay:false})")===true);
          const named='opsis-ci-mixed-list';
          await js("document.getElementById('vpSavePl').click();inputModalField.value="+JSON.stringify(named)+";inputModalOk.click();1");
          check('real common save button persists ordered typed named list',await until("(()=>{const q=readCommonSavedLists()?.["+JSON.stringify(named)+"];return q?.mode==='list'&&q.rows.map(r=>r.kind).join()==='audio,video,audio'})()",5000));
          await js("(()=>{document.getElementById('mixedQueueClear').click();inputModalOk.click();return 1})()");
          check('confirmed common clear removes both projections without deleting source files',await until("currentMixedRows().length===0&&!currentOsMedia().playing",5000)&&selection.every(p=>fs.existsSync(p)));
          await js("(()=>{const sel=document.getElementById('vpPlSelect');sel.value="+JSON.stringify(named)+";sel.dispatchEvent(new Event('change'));document.getElementById('vpPlLoad').click();return 1})()");
          check('real common append restores exact ordered sources without autoplay',await until("currentMixedRows().map(r=>r.kind==='audio'?r.source.path:r.source).join('|')==="+JSON.stringify(selection.join('|'))+"&&!currentOsMedia().playing",5000));
          const beforeReplace=await js("currentMixedRows().map(r=>r.id).join('|')");
          await js("setMixedMode('off');document.getElementById('mixedQueueReplace').click();inputModalOk.click();1");
          check('confirmed replace restores saved mode and creates distinct queue occurrences',await until("mixedMode==='list'&&currentMixedRows().length===3&&currentMixedRows().map(r=>r.id).join('|')!=="+JSON.stringify(beforeReplace)+"&&!currentOsMedia().playing",5000));
          await js("document.getElementById('vpPlDelete').click();inputModalOk.click();1");
          check('deleting named list leaves live queue intact',await until("!Object.hasOwn(readCommonSavedLists(),"+JSON.stringify(named)+")&&currentMixedRows().length===3",5000));
          check('common filter changes visibility without changing canonical queue or hidden slots',await js("(()=>{const s=document.getElementById('mixedQueueFilter'),ul=document.getElementById('mixedQueueRows'),before=localStorage.getItem(MIXED_KEY),ids=currentMixedRows().map(r=>r.id);s.value='audio';s.dispatchEvent(new Event('change'));const filtered=ul.children.length===2&&localStorage.getItem(MIXED_KEY)===before;ul.children[0].querySelector('.vp-name').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',altKey:true,bubbles:true,cancelable:true}));const moved=currentMixedRows().map(r=>r.id).join()=== [ids[2],ids[1],ids[0]].join();s.value='all';s.dispatchEvent(new Event('change'));return filtered&&moved&&ul.children.length===3})()"));
          await js("(()=>{mixedBatch=true;try{clearMixedQueue();}finally{mixedBatch=false;syncMixedQueue();}setMixedMode('off');return 1})()");
        }
      }
    } catch (e) { check('media self-test threw', false, e && e.stack || e); }
    try {
      /* layout of the three new areas in all 20 languages, at 100 % and 150 % zoom: no overlapping controls, no clipped button text, no sideways scroll */
    try {
      const audit = `(async () => {
        const tabs = ['video', 'photo', 'settings'], bad = [];
        const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
        for (const l of LANGUAGES.map((x) => x.code)) {
          setLanguage(l);
          for (const z of [1, 1.5]) {
            window.waveframe.setZoomForTest && window.waveframe.setZoomForTest(z);
            document.documentElement.style.setProperty('zoom', String(z));
            for (const tab of tabs) {
              document.querySelector('.tab-btn[data-tab="' + tab + '"]').click();
              if(tab==='video')document.getElementById('vpSettings').open=true; // audit the settings controls too
              if(tab==='photo')for(const d of document.querySelectorAll('.ph-group'))d.open=true;
              await new Promise((r) => setTimeout(r, 30));
              const root = document.getElementById('tab-' + tab);
              const roots=tab==='video'?[root,document.getElementById('commonMediaStage'),document.getElementById('mixedTransport'),document.getElementById('mixedQueuePanel')]:[root];
              const els = roots.flatMap(r=>[...r.querySelectorAll('button, select, input[type=range], input[type=color], label.vp-inline, .ph-slider')]).filter((e) => vis(e) && !e.closest('.dep-hidden') && !e.closest('#mppResult'));
              for (const e of els) { if ((e.tagName === 'BUTTON' || e.tagName === 'LABEL') && e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflow !== 'visible') bad.push(l + '/' + z + '/' + tab + ': clipped ' + (e.id || e.textContent.slice(0, 20))); }
              const bars = roots.flatMap(r=>[...r.querySelectorAll('.vp-bar')]);
              for (const bar of bars) {
                const kids = [...bar.children].filter(vis);
                for (let i = 0; i < kids.length; i++) for (let j = i + 1; j < kids.length; j++) {
                  const a = kids[i].getBoundingClientRect(), b = kids[j].getBoundingClientRect();
                  const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left), oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
                  if (ox > 2 && oy > 2) bad.push(l + '/' + z + '/' + tab + ': overlap ' + (kids[i].id || kids[i].textContent.slice(0, 15)) + ' x ' + (kids[j].id || kids[j].textContent.slice(0, 15)));
                }
              }
              if (document.documentElement.scrollWidth > window.innerWidth + 4) bad.push(l + '/' + z + '/' + tab + ': page scrolls sideways');
            }
          }
        }
        document.documentElement.style.removeProperty('zoom'); setLanguage('el');
        document.querySelector('.tab-btn[data-tab="player"]').click();
        return JSON.stringify(bad.slice(0, 12));
      })()`;
      const bad = JSON.parse(await js(audit));
      check('video / photo / import areas: no overlapping or clipped controls (20 languages x 100 % / 150 %)', bad.length === 0, bad.join(' ; '));
    } catch (e) { check('media layout audit threw', false, e && e.stack || e); }
    } catch (e) { check('media self-test threw', false, e && e.stack || e); }
    finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (_) { /* temp */ } }
    return out;
  }

  let playlistExportBusy=false;
  ipcMain.handle('vp:export-m3u',async(e,items)=>{
    if(!trusted(e)||playlistExportBusy)return {ok:false,code:'denied'};
    playlistExportBusy=true;let tmp=null;
    try{
      const data=M3U.serializeM3u(items);
      if(!items.length||items.some(p=>!VP.playable(p)))return {ok:false,code:'invalid-list'};
      const r=await dialog.showSaveDialog(getMainWin(),{title:'Export playlist (paths and URLs) / Εξαγωγή λίστας',defaultPath:path.join(app.getPath('documents'),'playlist.m3u8'),filters:[{name:'UTF-8 M3U',extensions:['m3u8','m3u']}]});
      if(r.canceled||!r.filePath||!trusted(e))return {ok:false,canceled:true};
      const parent=localDirectory(path.dirname(r.filePath)),leaf=path.basename(r.filePath);
      if(!parent||!/^.+\.m3u8?$/i.test(leaf)||/[<>:"/\\|?*\x00-\x1f]/.test(leaf))return {ok:false,code:'invalid-output'};
      const output=path.join(parent,leaf),scratch=path.join(parent,'.opsis-playlist-'+randomBytes(16).toString('hex')+'.tmp');
      const handle=await fs.promises.open(scratch,'wx',0o600);tmp=scratch;
      try{await handle.writeFile(data,'utf8');}finally{await handle.close();}
      if(!trusted(e)||localDirectory(parent)!==parent)return {ok:false,canceled:true};
      try{await fs.promises.link(tmp,output);}catch(err){if(err.code==='EEXIST')return {ok:false,code:'exists'};throw err;}
      return {ok:true};
    }catch{return {ok:false,code:'export-failed'};}finally{if(tmp)await fs.promises.unlink(tmp).catch(()=>{});playlistExportBusy=false;}
  });
  ipcMain.handle('vp:pick-m3u', async (e) => {
    if (!trusted(e)) return [];
    const r = await dialog.showOpenDialog(getMainWin(), { properties: ['openFile', 'multiSelections'], filters: [{ name: 'Playlists', extensions: ['m3u', 'm3u8'] }] });
    if (r.canceled||!trusted(e)) return [];
    return r.filePaths.slice(0,20).map(p=>allowedFile(p,new Set(['m3u','m3u8']))).filter(Boolean).map(M3U.readM3uFile).filter(Boolean);
  });

  return { selfTest,remember,approveCatalogImage:approveImage,shutdownBusy:()=>nativeHost.busy()||dspBridge.busy()||playerProbeBusy||autoSyncBusy||embeddedBusy||providerBusy||imageReadBusy||imageSaveBusy||imagePickBusy||thumbnailBusy||audioInventoryBusy||mediaConsentBusy||playlistExportBusy||!!batchState?.running };
}

module.exports = { init, registerScheme, decodeText, siblingSubtitles, VIDEO_EXTS, AUDIO_EXTS, SUB_EXTS, IMG_EXTS };
