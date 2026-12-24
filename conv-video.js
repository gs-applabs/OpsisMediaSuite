'use strict';
// Video encoding engine (Opsis Media Suite step 1, 2.1.0): ffmpeg encoder detection, probing, thumbnails and the encode job with
// hardware -> software fallback, optional two-pass, cancel and cleanup. Electron-free (unit and real-transcode tests use it directly).
// Shares runFfmpeg / naming with the audio converter (conv-engine.js) so there is ONE ffmpeg mechanism; arguments are always arrays.

const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const L = require('./renderer/convlib.js');
const V = require('./renderer/vidlib.js');
const { runFfmpeg,publishOutput,ensureRunning } = require('./conv-engine.js');

const encoderCache = new Map(),encoderPending=new Map(),auxChildren=new Set();
let shuttingDown=false;
function beginShutdown(){shuttingDown=true;cancelAuxiliary();}
function activeAuxCount(){return auxChildren.size;}
function trackAux(child){auxChildren.add(child);child.once('close',()=>auxChildren.delete(child));child.once('error',()=>auxChildren.delete(child));}
function cancelAuxiliary(){for(const child of auxChildren)try{child.kill();}catch{}}


// Runs ffmpeg and returns ALL of stdout + stderr (capped at 1 MB): the encoder list is longer than runFfmpeg's progress tail.
function capture(ffmpegPath, args, timeoutMs = 15000, strict=false) {
  if(shuttingDown)return Promise.resolve('');
  return new Promise((resolve) => {
    let out = ''; let child,timedOut=false,truncated=false;
    try { child = spawn(ffmpegPath, args, { windowsHide: true,stdio:['ignore','pipe','pipe'] }); } catch (_) { return resolve(''); }
    trackAux(child);
    const timer = setTimeout(() => { timedOut=true;try { child.kill(); } catch (_) { /* gone */ } }, timeoutMs);
    const take = (c) => {const chunk=c.toString(),room=1024*1024-out.length;if(chunk.length>room)truncated=true;if(room>0)out+=chunk.slice(0,room);};
    child.stdout.on('data', take);
    child.stderr.on('data', take);
    child.on('error', () => { clearTimeout(timer); resolve(strict?'':out); });
    child.on('close', code => { clearTimeout(timer); resolve(strict&&(code!==0||timedOut||truncated)?'':out); });
  });
}

// Asks ffmpeg what it can encode and which hardware accelerators it knows. Cached per binary.
async function detectEncoders(ffmpegPath) {
  // Same path may point at a freshly updated FFmpeg binary.
  let key=ffmpegPath;try{const st=fs.statSync(ffmpegPath);key=ffmpegPath+'|'+st.size+'|'+st.mtimeMs;}catch{}
  if (encoderCache.has(key)) return encoderCache.get(key);
  if(encoderPending.has(key))return encoderPending.get(key);
  const task=(async()=>{
    const listing=await capture(ffmpegPath,['-hide_banner','-encoders'],15000,true);
    const encoders=V.parseEncoders(listing),audioEncoders=V.parseEncoders(listing,'A');
    const res={encoders,audioEncoders,encoderListKnown:encoders.size>0||audioEncoders.size>0,
      hwaccels:V.parseHwaccels(await capture(ffmpegPath,['-hide_banner','-hwaccels'],15000,true))};
    if(res.encoderListKnown){if(encoderCache.size>=8)encoderCache.delete(encoderCache.keys().next().value);encoderCache.set(key,res);}
    return res;
  })();
  encoderPending.set(key,task);try{return await task;}finally{encoderPending.delete(key);}
}

async function probeVideo(ffmpegPath, file) {
  const r = await runFfmpeg(ffmpegPath, ['-hide_banner', '-protocol_whitelist','file,pipe','-i', file], {timeoutMs:30000}).promise; // exit code 1 is normal (no output file)
  return V.parseProbe(r.stderr);
}

// One frame as a small PNG data URL (preview of the file). stdout is captured and capped at 2 MB.
function thumbnail(ffmpegPath, file, atSec = 1) {
  if(shuttingDown)return Promise.resolve(null);
  return new Promise((resolve) => {
    const at = Number.isFinite(atSec) && atSec >= 0 ? atSec : 1;
    const chunks = []; let n = 0; let child;
    try { child = spawn(ffmpegPath, ['-hide_banner', '-nostdin', '-v', 'error', '-ss', String(at), '-protocol_whitelist','file,pipe','-i', file, '-frames:v', '1', '-vf', 'scale=320:-2', '-f', 'image2pipe', '-c:v', 'png', 'pipe:1'], { windowsHide: true }); } catch (_) { return resolve(null); }
    trackAux(child);
    const timer = setTimeout(() => { try { child.kill(); } catch (_) {} },15000); timer.unref();
    child.stdout.on('data', (c) => { n += c.length; if (n > 2 * 1024 * 1024) child.kill(); else chunks.push(c); });
    child.stderr.on('data', () => {});
    child.on('error', () => { clearTimeout(timer); resolve(null); });
    child.on('close', code => { clearTimeout(timer); resolve(code === 0 && n > 0 && n <= 2 * 1024 * 1024 ? 'data:image/png;base64,' + Buffer.concat(chunks).toString('base64') : null); });
  });
}



// Source cues for the editing timeline (SubRip, WebVTT, ASS/SSA text), in seconds.
function readCues(file) {
  const stat = fs.statSync(file);
  if (!stat.isFile() || stat.size > 4 * 1024 * 1024) throw Object.assign(new Error('subtitle-unreadable'), { code: 'subtitle-unreadable' });
  const VP = require('./renderer/vplib.js');
  let text = require('./decode-text.js').decodeText(fs.readFileSync(file));
  if (/\.(ass|ssa)$/i.test(file)) text = VP.assToSrt(text);
  const cues = VP.srtToVtt(text, 0).entries;
  if (!cues.length) throw Object.assign(new Error('subtitle-unreadable'), { code: 'subtitle-unreadable' });
  return cues;
}
// Retimed subtitles beside the finished video, under a free name; the source subtitle file is never written.
function writeSidecar(video, srt, outDir) {
  if (!srt) return null;
  const tmp = path.join(path.dirname(video), `.waveframe-${process.pid}-${crypto.randomBytes(16).toString('hex')}.srt`);
  fs.writeFileSync(tmp, '\uFEFF' + srt, { flag: 'wx' });
  try { return publishOutput(tmp, { input: video, ext: 'srt', suffix: '', outDir }); }
  finally { try { fs.unlinkSync(tmp); } catch {} }
}

// Audio peaks (0..1) for the timeline picture. PCM is reduced while it streams: nothing is kept or written.
function waveform(ffmpegPath, file, duration, buckets = 800, track = 0) {
  if (shuttingDown || !(duration > 0)) return Promise.resolve(null);
  return new Promise((resolve) => {
    const rate = 4000, per = Math.max(1, Math.ceil(duration * rate / buckets)), peaks = new Array(buckets).fill(0);
    let child, index = 0, carry = null;
    try { child = spawn(ffmpegPath, ['-hide_banner', '-nostdin', '-v', 'error', '-protocol_whitelist', 'file,pipe', '-i', file, '-map', '0:a:' + track, '-ac', '1', '-ar', String(rate), '-f', 's16le', 'pipe:1'], { windowsHide: true }); } catch (_) { return resolve(null); }
    trackAux(child);
    const timer = setTimeout(() => { try { child.kill(); } catch (_) {} }, 180000); timer.unref();
    child.stdout.on('data', (chunk) => {
      const data = carry ? Buffer.concat([carry, chunk]) : chunk;
      const even = data.length - (data.length % 2);
      for (let i = 0; i < even; i += 2) {
        const value = Math.abs(data.readInt16LE(i)) / 32768, slot = Math.min(buckets - 1, Math.floor(index++ / per));
        if (value > peaks[slot]) peaks[slot] = value;
      }
      carry = even < data.length ? data.subarray(even) : null;
    });
    child.stderr.on('data', () => {});
    child.on('error', () => { clearTimeout(timer); resolve(null); });
    child.on('close', (code) => { clearTimeout(timer); resolve(code === 0 && index ? peaks.map((v) => Math.round(v * 1000) / 1000) : null); });
  });
}

const lastLines = (text) => String(text).split(/\r?\n/).filter(Boolean).slice(-3).join(' ');

// Encodes one video (or extracts its audio / makes a GIF). Tries the available encoders of the chosen codec in order (hardware first, then
// software): a failing hardware encoder (no GPU, missing driver) falls through to the next one. Two passes run only for encoders that
// support -pass. Returns { promise -> { output, encoder, fellBackFrom }, cancel() }; a half-written file is removed on error and on cancel.
async function encodeVideo({ ffmpegPath, input, options, outputCover=null, available, onProgress, outDir, ensureActive=()=>{} }) {
  if(outputCover&&(!V.supportsOutputCover(options)||!Buffer.isBuffer(outputCover.data)||outputCover.data.length>V.outputCoverLimit(options.audioOnlyFormat)))throw Object.assign(Error('Unsupported cover output format'),{code:'invalid-cover'});
  ensureRunning();ensureActive();const info = await probeVideo(ffmpegPath, input);ensureRunning();ensureActive();
  if (!info.video && !options.audioOnly&&options.operation!=='remux'&&!(options.operation==='inspect'&&info.audio.length)) throw Object.assign(new Error('no-video'), { code: 'no-video' });
  if (options.audioOnly && !info.audio.length) throw Object.assign(new Error('no-audio'), { code: 'no-audio' });
  const needsEncoder = V.needsVideoEncoder(options);
  const order = needsEncoder ? V.encoderOrder(options.codec, available,{policy:options.encoderPolicy,passes:options.passes}) : [null];
  if (!order.length) throw Object.assign(new Error('no-encoder'), { code: 'no-encoder' });
  const ext = V.outputExt(options);
  const span = (options.trimEnd > 0 ? Math.min(options.trimEnd, info.duration || options.trimEnd) : info.duration) - options.trimStart;
  let duration = span > 0 ? span : info.duration;
  // Editing timeline: check the list against the real source and read the subtitles before anything is encoded.
  let segments = null, cues = null;
  if (options.operation === 'timeline') {
    segments = info.duration > 0 ? V.normalizeSegments(options.segments, info.duration) : null;
    if (!segments) throw Object.assign(new Error('bad-range'), { code: 'bad-range' });
    options = { ...options, segments };
    duration = V.timelineDuration(segments);
    if (options.subtitleFile) cues = readCues(options.subtitleFile);
  }
  if (outDir) fs.mkdirSync(outDir, { recursive: true });
  // Resolve valid Windows short-name aliases before creating the owned scratch.
  // Keep the canonical destination fixed for the job; never follow symlinks.
  const destination=require('./local-media-policy').localDirectory(outDir||path.dirname(input));
  if(!destination)throw Object.assign(Error('Invalid output folder'),{code:'denied'});
  outDir=destination;
  const finalPath = () => L.buildOutputPath({ inputPath: input, ext, suffix: options.suffix, pathApi: path, exists: fs.existsSync, dir: outDir });
  let current = null, cancelled = false, tmp = null, passLog = null, passScratch=null,sequenceDir=null;
  let chapterScratch=null;
  const cleanup = () => { if(chapterScratch){chapterScratch.release();chapterScratch=null;} if(sequenceDir){try{if(require('./local-media-policy').localDirectory(sequenceDir)===sequenceDir){for(const n of fs.readdirSync(sequenceDir))if(/^frame-\d{4}\.png$/.test(n))fs.unlinkSync(path.join(sequenceDir,n));fs.rmdirSync(sequenceDir);}}catch{}sequenceDir=null;} if (tmp) { try { fs.unlinkSync(tmp); } catch (_) { /* none */ } } if(passScratch)passScratch.release();passScratch=null;tmp=null;passLog=null; };
  const run = (args, scale, offset, onLine) => {
    ensureRunning();ensureActive();
    if(cancelled)throw Object.assign(Error('cancelled'),{code:'cancelled'});
    for(let i=args.length-2;i>=0;i--)if(args[i]==='-i')args.splice(i,0,'-protocol_whitelist','file,pipe');
    current = runFfmpeg(ffmpegPath, args, { duration, onLine, onProgress: (p) => { if (onProgress) onProgress(offset + p * scale); } });
    return current.promise;
  };
  const promise = (async () => {
    let lastError = null, firstTried = null;
    for (const enc of order) {
      if (cancelled) break;
      const twoPass = !!enc && options.passes === 2 && V.canTwoPass(enc);
      tmp = path.join(path.dirname(finalPath()), `.waveframe-${process.pid}-${crypto.randomBytes(16).toString('hex')}.${ext}`);
      try {
        if(options.operation==='sequence'){
          const parent=require('./local-media-policy').localDirectory(path.dirname(finalPath()));if(!parent||parent.includes('%'))throw Object.assign(Error('Unsupported frame destination'),{code:'denied'});
          sequenceDir=fs.mkdtempSync(path.join(parent,'opsis-frames-'));tmp=null;
          const pattern=path.join(sequenceDir,'frame-%04d.png');
          const r=await run(V.buildArgs({input,output:pattern,options,encoder:null,info}),1,0);
          ensureRunning();ensureActive();if(cancelled)throw Object.assign(Error('cancelled'),{code:'cancelled'});
          if(require('./local-media-policy').localDirectory(sequenceDir)!==sequenceDir)throw Object.assign(Error('Output folder changed'),{code:'denied'});
          const names=fs.readdirSync(sequenceDir).sort();if(r.code!==0||!names.length||names.length>options.frameCount||names.some(n=>!/^frame-\d{4}\.png$/.test(n)))throw Error(lastLines(r.stderr)||'frame sequence failed');
          const first=path.join(sequenceDir,names[0]);if(names.some(n=>{const s=fs.lstatSync(path.join(sequenceDir,n));return !s.isFile()||s.isSymbolicLink()||s.size<=0||s.size>2*1024*1024;}))throw Error('invalid frame output');
          const count=names.length;sequenceDir=null;if(onProgress)onProgress(1);return {output:first,outputCount:count,encoder:null,fellBackFrom:null};
        }
        if(options.operation==='inspect'){
          const inspector=V.createInspector({start:options.trimStart,span:duration});
          const r=await run(V.buildArgs({input,output:null,options,encoder:null,info}),1,0,line=>inspector.line(line));
          if(cancelled)throw Object.assign(Error('cancelled'),{code:'cancelled'});ensureRunning();ensureActive();
          if(r.code!==0)throw new Error(lastLines(r.stderr)||'inspection failed');
          const result=inspector.finish();fs.writeFileSync(tmp,V.inspectionCsv(result),{flag:'wx'});
          const out=publishOutput(tmp,{input,ext,suffix:options.suffix,outDir});try{fs.unlinkSync(tmp);}catch{}tmp=null;
          if(onProgress)onProgress(1);return {output:out,encoder:null,fellBackFrom:null,inspection:result.summary};
        }
        if(segments){
          chapterScratch=require('./resource-diagnostics').createScratch('opsis-chapters-');
          const chapterFile=path.join(chapterScratch.dir,'chapters.txt');
          fs.writeFileSync(chapterFile,V.chapterMetadata(segments),{flag:'wx'});
          const r=await run(V.timelineArgs({input,output:tmp,options,encoder:enc,info,chapterFile}),1,0);
          if(r.code!==0||!fs.existsSync(tmp))throw new Error(lastLines(r.stderr)||'timeline export failed');
          if(cancelled)throw Object.assign(Error('cancelled'),{code:'cancelled'});ensureRunning();ensureActive();
          const out=publishOutput(tmp,{input,ext,suffix:options.suffix,outDir});tmp=null;
          chapterScratch.release();chapterScratch=null;
          const subtitles=cues?writeSidecar(out,V.retimeCues(cues,segments),outDir):null;
          if(onProgress)onProgress(1);
          return {output:out,encoder:enc,fellBackFrom:firstTried,subtitles};
        }
        passScratch=twoPass?require('./resource-diagnostics').createScratch('opsis-pass-'):null;
        passLog=passScratch?path.join(passScratch.dir,'ffmpeg-pass'):null;
        if (twoPass) {
          const r1 = await run(V.buildArgs({ input, output: tmp, options, encoder: enc, pass: 1, passLog, info }), 0.5, 0);
          if (r1.code !== 0) throw new Error(lastLines(r1.stderr) || 'pass 1 failed');
          const r2 = await run(V.buildArgs({ input, output: tmp, options, encoder: enc, pass: 2, passLog, info }), 0.5, 0.5);
          if (r2.code !== 0) throw new Error(lastLines(r2.stderr) || 'pass 2 failed');
        } else {
          const r = await run(V.buildArgs({ input, output: tmp, options, encoder: enc, info }), 1, 0);
          if (r.code !== 0 || !fs.existsSync(tmp)) throw new Error(lastLines(r.stderr) || `ffmpeg exited with code ${r.code}`);
        }
        if(cancelled)throw Object.assign(Error('cancelled'),{code:'cancelled'});
        ensureRunning();ensureActive();
        let coverStatus;
        if(outputCover){
          const tags=require('./music-tags');
          const result=await tags.complete(tmp,{}, {cover:outputCover,stagedOutput:true,cancelled:()=>{if(cancelled)return true;try{ensureRunning();ensureActive();return false;}catch{return true;}}});
          coverStatus=result.coverApplied?'added':'existing-preserved';
        }
        if(cancelled)throw Object.assign(Error('cancelled'),{code:'cancelled'});ensureRunning();ensureActive();
        const out=publishOutput(tmp,{input,ext,suffix:options.suffix,outDir});
        try{fs.unlinkSync(tmp);}catch{}
        if(passScratch)passScratch.release();
        passScratch=null;tmp=null;passLog=null;
        if (onProgress) onProgress(1);
        return { output: out, encoder: enc, fellBackFrom: firstTried, coverStatus, keyframeCut:options.operation==='remux'&&(options.trimStart>0||options.trimEnd>0) };
      } catch (e) {
        cleanup();
        if (cancelled || (e && e.code === 'cancelled')) throw Object.assign(new Error('cancelled'), { code: 'cancelled' });
        // A filesystem publication failure is not an encoder failure.
        if(['publish-failed','denied','invalid-output','timeout','input-pipe-failed'].includes(e?.code))throw e;
        lastError = e;
        if (!firstTried) firstTried = enc;
      }
    }
    if (cancelled) throw Object.assign(new Error('cancelled'), { code: 'cancelled' });
    throw lastError || new Error('encode failed');
  })();
  return { promise, cancel() { cancelled = true; if (current) current.cancel(); } };
}

module.exports = { waveform, capture, detectEncoders, probeVideo, thumbnail, encodeVideo, cancelAuxiliary, beginShutdown, activeAuxCount };
