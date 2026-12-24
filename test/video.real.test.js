'use strict';
// REAL transcodes with whatever ffmpeg is available (PATH, or WAVEFRAME_FFMPEG = e.g. the LGPL build Waveframe downloads): a generated
// test video is encoded with the real presets and every output is decoded again. Skipped when no ffmpeg exists.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const V = require('../renderer/vidlib.js');
const EA = require('../conv-engine.js');
const EV = require('../conv-video.js');

function findFfmpeg() {
  const c = process.env.WAVEFRAME_FFMPEG || 'ffmpeg';
  try { execFileSync(c, ['-version'], { stdio: 'ignore' }); return c; } catch (_) { return null; }
}
const FFMPEG = findFfmpeg();
const skip = FFMPEG ? false : 'ffmpeg not available';
const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'wf-vid-')));
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));

const ff = (args) => execFileSync(FFMPEG, ['-hide_banner', '-v', 'error', '-y', ...args], { stdio: 'ignore' });
const SRC = path.join(dir, 'clip.mp4');
let AVAIL = new Set();

test.before(async () => {
  if (!FFMPEG) return;
  ff(['-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=25:duration=3', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=3', '-f', 'lavfi', '-i', 'sine=frequency=880:duration=3', '-map', '0:v', '-map', '1:a', '-map', '2:a', '-c:v', 'mpeg4', '-q:v', '4', '-c:a', 'aac', SRC]);
  AVAIL = (await EV.detectEncoders(FFMPEG)).encoders;
});

const sw264 = () => ['libx264', 'libopenh264'].find((e) => AVAIL.has(e));
async function encode(o, available = AVAIL, input = SRC) {
  const v = V.validateOptions(o);
  assert.ok(v.ok, v.errors.join());
  const job = await EV.encodeVideo({ ffmpegPath: FFMPEG, input, options: v.options, available });
  return job.promise;
}
async function check(file) {
  const dec = await EA.verifyDecodes(FFMPEG, file);
  assert.ok(dec.ok, 'output decodes without errors');
  return { dec, info: await EV.probeVideo(FFMPEG, file) };
}

test('encoders are detected; this ffmpeg can encode H.264 in some way', { skip }, () => {
  assert.ok(AVAIL.size > 0);
  assert.ok(V.encoderOrder('h264', AVAIL).length > 0, 'no H.264 encoder at all');
});

test('web preset (H.264, 720p max, AAC) -> decodes, h264, never upscaled, next to the source', { skip }, async () => {
  const r = await encode({ preset: 'webSmall' }, new Set([sw264()]));
  assert.equal(fs.realpathSync.native(path.dirname(r.output)), fs.realpathSync.native(dir));
  assert.match(path.basename(r.output), /^clip-video\.mp4$/);
  const { dec, info } = await check(r.output);
  assert.equal(info.video.codec, 'h264');
  assert.equal(info.video.height, 360, '640x360 is not upscaled to 720');
  assert.ok(Math.abs(dec.decodedSeconds - 3) < 0.3);
  assert.equal(info.audio.length, 1);
});

test('downscale: 1080p preset on a 360p source keeps 360p; a 240p cap scales down', { skip }, async () => {
  const r = await encode({ preset: 'webSmall', height: 240, suffix: '-240' }, new Set([sw264()]));
  const { info } = await check(r.output);
  assert.equal(info.video.height, 240);
});

test('every software codec available here produces a valid file (H.264 / H.265 / VP9 / AV1)', { skip }, async () => {
  const cases = [['h264', 'mp4', { crf: 28 }], ['h265', 'mkv', { crf: 30 }], ['vp9', 'webm', { crf: 40, speed: 'veryfast' }], ['av1', 'mkv', { crf: 45, speed: 'veryfast' }]];
  for (const [codec, container, extra] of cases) {
    const soft = V.encoderOrder(codec, AVAIL).filter((e) => !V.isHardware(e));
    if (!soft.length) continue; // e.g. the LGPL build has no software H.265
    const r = await encode({ codec, container, height: 0, audioCodec: codec === 'vp9' ? 'opus' : 'aac', suffix: `-${codec}`, ...extra }, new Set([soft[0]]));
    const { info } = await check(r.output);
    assert.ok(info.video, codec);
    assert.ok(path.extname(r.output) === `.${container}`, codec);
  }
});

test('hardware encoder first, software fallback: a failing GPU encoder falls through and the file is still produced', { skip }, async () => {
  const soft = sw264();
  const avail = new Set(['h264_nvenc', 'h264_qsv', 'h264_amf', soft]);
  const r = await encode({ preset: 'webSmall', suffix: '-hwfallback' }, avail);
  const { info } = await check(r.output);
  assert.equal(info.video.codec, 'h264');
  // either a GPU encoded it, or the first hardware encoder failed and a later one (ultimately software) did
  assert.ok(V.isHardware(r.encoder) || r.fellBackFrom, JSON.stringify(r));
});

test('no encoder for the codec -> clear error, nothing written', { skip }, async () => {
  const before = fs.readdirSync(dir).length;
  await assert.rejects(encode({ codec: 'vp9', container: 'webm' }, new Set(['libx264'])), { code: 'no-encoder' });
  assert.equal(fs.readdirSync(dir).length, before);
});

test('trim, remove audio and audio-track selection', { skip }, async () => {
  const e = new Set([sw264()]);
  const t = await encode({ preset: 'webSmall', trimStart: 1, trimEnd: 2.5, removeAudio: true, suffix: '-trim' }, e);
  const a = await check(t.output);
  assert.ok(Math.abs(a.dec.decodedSeconds - 1.5) < 0.3, `trim ${a.dec.decodedSeconds}`);
  assert.equal(a.info.audio.length, 0, 'audio removed');
  const second = await encode({ preset: 'webSmall', audioTrack: 1, suffix: '-track2' }, e);
  const b = await check(second.output);
  assert.equal(b.info.audio.length, 1, 'exactly the chosen audio track');
});

test('two-pass VP9 (target bitrate) runs both passes, leaves no pass files behind and decodes', { skip }, async (t) => {
  if (!AVAIL.has('libvpx-vp9')) return t.skip('no libvpx-vp9 in this ffmpeg'); // decided at run time: AVAIL is filled by the async before-hook
  const before = fs.readdirSync(os.tmpdir()).filter((f) => f.startsWith('waveframe-pass-')).length;
  const r = await encode({ codec: 'vp9', container: 'webm', rateMode: 'bitrate', bitrate: 600, passes: 2, height: 0, speed: 'veryfast', audioCodec: 'opus', suffix: '-2pass' }, new Set(['libvpx-vp9']));
  await check(r.output);
  assert.equal(fs.readdirSync(os.tmpdir()).filter((f) => f.startsWith('waveframe-pass-')).length, before, 'pass logs cleaned up');
});

test('GIF and audio-only extraction presets', { skip }, async () => {
  const g = await encode({ preset: 'gif', suffix: '-gif' });
  assert.ok(fs.statSync(g.output).size > 1000);
  assert.equal(fs.readFileSync(g.output).slice(0, 3).toString(), 'GIF');
  const a = await encode({ preset: 'audioOnly', suffix: '-audio' });
  const { dec, info } = await check(a.output);
  assert.equal(info.video, null);
  assert.ok(Math.abs(dec.decodedSeconds - 3) < 0.3);
  assert.equal(path.extname(a.output), '.m4a');
});

test('subtitles: embedded into MP4 (mov_text) and burned in from an external SRT', { skip }, async () => {
  fs.mkdirSync(path.join(dir, 'sub dir, [odd]'), { recursive: true });
  const srt = path.join(dir, 'sub dir, [odd]', 'my sub;1=a.srt'); // spaces, comma, brackets, semicolon and '=' must all survive the filter parsing
  fs.writeFileSync(srt, '1\n00:00:00,500 --> 00:00:02,500\nHello Waveframe\n\n');
  const withSub = path.join(dir, 'with-sub.mkv');
  ff(['-i', SRC, '-i', srt, '-map', '0:v', '-map', '0:a:0', '-map', '1:0', '-c:v', 'copy', '-c:a', 'copy', '-c:s', 'srt', withSub]);
  const e = new Set([sw264()]);
  const emb = await encode({ preset: 'webSmall', subtitle: 'embed', subtitleTrack: 0, suffix: '-emb' }, e, withSub);
  const { info } = await check(emb.output);
  assert.equal(info.subtitles.length, 1, 'the subtitle track is embedded');
  const filters = execFileSync(FFMPEG, ['-hide_banner', '-filters']).toString();
  if (!/\bsubtitles\b/.test(filters)) return; // this ffmpeg has no libass: burn-in cannot be tested
  // A black source distinguishes visible glyphs from an accidentally dropped track.
  const black = path.join(dir,'black.mp4');
  ff(['-f','lavfi','-i','color=black:size=640x360:rate=25:duration=3','-c:v','mpeg4',black]);
  const burn = await encode({ preset: 'webSmall', subtitle: 'burn', subtitleFile: srt, suffix: '-burn' }, e, black);
  const b = await check(burn.output);
  assert.equal(b.info.subtitles.length, 0, 'burned in: no separate subtitle track');
  const litPixels = seconds => execFileSync(FFMPEG, ['-v','error','-ss',String(seconds),'-i',burn.output,
    '-frames:v','1','-pix_fmt','gray','-f','rawvideo','pipe:1'], { maxBuffer: 8*1024*1024 })
    .reduce((n,value) => n + Number(value > 128), 0);
  assert.equal(litPixels(0.2),0,'blank before cue');
  assert.ok(litPixels(1.5)>20,'visible text during cue');
  assert.equal(litPixels(2.8),0,'blank after cue');
});

test('cancel stops ffmpeg, rejects with "cancelled" and leaves no partial file', { skip }, async () => {
  const long = path.join(dir, 'long.mp4');
  ff(['-f', 'lavfi', '-i', 'testsrc2=size=1280x720:rate=30:duration=60', '-c:v', 'mpeg4', '-q:v', '3', long]);
  const v = V.validateOptions({ preset: 'webSmall', height: 0, speed: 'veryslow', suffix: '-cancel' });
  const job = await EV.encodeVideo({ ffmpegPath: FFMPEG, input: long, options: v.options, available: new Set([sw264()]) });
  setTimeout(() => job.cancel(), 400);
  await assert.rejects(job.promise, { code: 'cancelled' });
  assert.equal(fs.existsSync(path.join(dir, 'long-cancel.mp4')), false);
  assert.deepEqual(fs.readdirSync(dir).filter((f) => f.startsWith('.waveframe-')), [], 'no temp files left behind');
});

test('output folder: created on demand and collisions are numbered, the source is never touched', { skip }, async () => {
  const target = path.join(dir, 'Videos', 'Opsis Media Suite');
  const before = fs.readFileSync(SRC);
  const v = V.validateOptions({ preset: 'webSmall', suffix: '-out' });
  const e = new Set([sw264()]);
  const one = await (await EV.encodeVideo({ ffmpegPath: FFMPEG, input: SRC, options: v.options, available: e, outDir: target })).promise;
  const two = await (await EV.encodeVideo({ ffmpegPath: FFMPEG, input: SRC, options: v.options, available: e, outDir: target })).promise;
  assert.equal(fs.realpathSync.native(path.dirname(one.output)), fs.realpathSync.native(target));
  assert.equal(path.basename(one.output), 'clip-out.mp4');
  assert.equal(path.basename(two.output), 'clip-out (1).mp4');
  assert.ok(before.equals(fs.readFileSync(SRC)), 'the original is unchanged');
});

test('a file without video and a missing file fail cleanly', { skip }, async () => {
  const audioOnly = path.join(dir, 'tone.m4a');
  ff(['-f', 'lavfi', '-i', 'sine=frequency=440:duration=1', audioOnly]);
  const v = V.validateOptions({ preset: 'webSmall' });
  await assert.rejects(EV.encodeVideo({ ffmpegPath: FFMPEG, input: audioOnly, options: v.options, available: new Set([sw264()]) }), { code: 'no-video' });
  await assert.rejects(EV.encodeVideo({ ffmpegPath: FFMPEG, input: path.join(dir, 'nope.mp4'), options: v.options, available: new Set([sw264()]) }));
});

test('thumbnail: a PNG data URL of one frame', { skip }, async () => {
  const t = await EV.thumbnail(FFMPEG, SRC, 1);
  assert.match(t, /^data:image\/png;base64,/);
  assert.ok(t.length > 500);
  assert.equal(await EV.thumbnail(FFMPEG, path.join(dir, 'nope.mp4'), 1), null);
});


test('real filtered video export decodes with gamma, sharpen and deinterlace',{skip},async()=>{const encoder=sw264();if(!encoder)return;const r=await encode({preset:'webSmall',gamma:1.2,sharpen:.3,deinterlace:true,suffix:'-filters'},new Set([encoder]));assert.equal((await EA.verifyDecodes(FFMPEG,r.output)).ok,true);});


test('real remux preserves both audio streams and original codecs',{skip},async()=>{const before=await EV.probeVideo(FFMPEG,SRC);const r=await encode({operation:'remux',suffix:'-remux'},new Set());const after=(await check(r.output)).info;assert.equal(after.video.codec,before.video.codec);assert.deepEqual(after.audio.map(x=>x.codec),before.audio.map(x=>x.codec));assert.equal(after.audio.length,2);});
test('real poster, contact sheet and bounded PNG sequence',{skip},async()=>{for(const operation of ['poster','contact','sequence']){const r=await encode({operation,frameInterval:1,frameCount:2,suffix:'-'+operation},new Set());const b=fs.readFileSync(r.output);assert.deepEqual([...b.subarray(0,8)],[137,80,78,71,13,10,26,10]);const w=b.readUInt32BE(16),h=b.readUInt32BE(20);assert.ok(w>0&&h>0);if(operation==='contact'){assert.equal(w,2560);assert.equal(h,1080);}if(operation==='sequence'){assert.equal(r.outputCount,2);assert.equal(fs.readdirSync(path.dirname(r.output)).length,2);assert.ok(w<=640&&h<=360);}}});

test('audio extraction can add a local cover before publication without source or backup changes',{skip},async()=>{
 const data=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1sAAAAASUVORK5CYII=','base64');
 const before=fs.readFileSync(SRC);
 const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'opsis-export-cover-'));
 try{
  const mm=await import('music-metadata'),outputs=[];
  for(const format of ['mp3','flac','m4a','opus']){
   const validated=V.validateOptions({audioOnly:true,audioOnlyFormat:format,suffix:'-cover'});
   const job=await EV.encodeVideo({ffmpegPath:FFMPEG,input:SRC,options:validated.options,available:new Set(),outDir:dir,outputCover:{data}});
   const result=await job.promise;assert.equal(result.coverStatus,'added',format);
   const meta=await mm.parseFile(result.output);
   assert.ok(meta.common.picture.some(p=>Buffer.from(p.data).equals(data)),format);
   outputs.push(path.basename(result.output));
  }
  assert.deepEqual(fs.readFileSync(SRC),before);
  assert.deepEqual(fs.readdirSync(dir).sort(),outputs.sort());
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('real quality check reports the black, frozen and silent part and the decoding peak', { skip }, async () => {
  const faulty = path.join(dir, 'faulty.mkv');
  // 3 s of moving picture with tone, then 3 s of black with silence.
  ff(['-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=25:duration=3', '-f', 'lavfi', '-i', 'color=black:size=320x180:rate=25:duration=3',
    '-f', 'lavfi', '-i', 'sine=frequency=440:duration=3', '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono', '-filter_complex',
    '[0:v][1:v]concat=n=2:v=1:a=0[v];[3:a]atrim=duration=3[q];[2:a][q]concat=n=2:v=0:a=1[a]', '-map', '[v]', '-map', '[a]', '-c:v', 'mpeg4', '-c:a', 'flac', faulty]);
  const r = await encode({ operation: 'inspect' }, AVAIL, faulty);
  assert.match(r.output, /\.csv$/);
  assert.equal(r.inspection.black, 1); assert.equal(r.inspection.frozen, 1); assert.equal(r.inspection.silence, 1); assert.equal(r.inspection.errors, 0);
  assert.ok(Number.isFinite(r.inspection.peak));
  const csv = fs.readFileSync(r.output, 'utf8');
  assert.match(csv, /"black";"00:00:03\.0/); assert.match(csv, /"silence";"00:00:03\.0/);
});

test('real noise reduction lowers the noise of a noisy recording', { skip }, async () => {
  const noisy = path.join(dir, 'noisy.wav');
  ff(['-f', 'lavfi', '-i', 'anoisesrc=color=white:amplitude=0.05:duration=6:sample_rate=44100', noisy]);
  const rms = (file) => Number(/mean_volume: (-?[\d.]+) dB/.exec(require('node:child_process').spawnSync(FFMPEG, ['-hide_banner', '-ss', '2', '-i', file, '-af', 'volumedetect', '-f', 'null', '-'], { encoding: 'utf8' }).stderr)[1]);
  const plain = await encode({ audioOnly: true, audioOnlyFormat: 'flac' }, AVAIL, noisy);
  const clean = await encode({ audioOnly: true, audioOnlyFormat: 'flac', denoise: true, suffix: '-clean' }, AVAIL, noisy);
  assert.ok(rms(clean.output) < rms(plain.output) - 6, rms(clean.output) + ' vs ' + rms(plain.output));
});

test('four creative encoding profiles produce actual decodable H264 outputs without touching the input',{skip},async()=>{
 const encoder=sw264();assert.ok(encoder,'software H264 encoder required');const before=fs.readFileSync(SRC);
 const evidence=process.env.OPSIS_R5_CREATIVE_ENCODE_EVIDENCE;
 const crypto=require('node:crypto'),digest=b=>crypto.createHash('sha256').update(b).digest('hex'),records=[];
 // Actual interlaced moving video, not merely a progressive clip with a filter enabled.
 const interlaced=path.join(dir,'interlaced-fixture.mkv');
 ff(['-i',SRC,'-map','0:v:0','-map','0:a:0','-vf','fps=50,tinterlace=mode=interleave_top','-c:v','mpeg2video','-flags','+ilme+ildct','-top','1','-q:v','3','-c:a','copy',interlaced]);
 const interlacedBefore=fs.readFileSync(interlaced);
 if(evidence){fs.mkdirSync(evidence,{recursive:true});fs.copyFileSync(SRC,path.join(evidence,'source.mp4'));fs.copyFileSync(interlaced,path.join(evidence,'source-interlaced.mkv'));}
 for(const preset of Object.keys(V.CREATIVE_PRESETS)){
  const input=preset==='interlaced25'?interlaced:SRC,config=V.validateOptions({preset});
  assert.ok(config.ok);const r=await encode({preset,suffix:'-'+preset},new Set([encoder]),input),{info,dec}=await check(r.output);
  assert.equal(info.video.codec,'h264');assert.ok(info.video.height<=360);assert.ok(Math.abs(dec.decodedSeconds-3)<.4);
  assert.ok(Math.abs(info.video.fps-(preset==='lowBandwidth'?24:25))<.1);
  assert.equal(info.audio.length,preset==='silentReview'?0:1);assert.ok(fs.statSync(r.output).size>0);
  if(evidence){
   const file='encode-'+preset+'.mp4',frame='encode-'+preset+'.png',clip=path.join(evidence,file),image=path.join(evidence,frame);
   fs.copyFileSync(r.output,clip);ff(['-ss','0.5','-i',clip,'-frames:v','1','-vf','scale=480:-2','-threads','1',image]);
   records.push({id:preset,config:V.CREATIVE_PRESETS[preset],source:preset==='interlaced25'?'source-interlaced.mkv':'source.mp4',file,frame,sha256:digest(fs.readFileSync(clip)),frameSha256:digest(fs.readFileSync(image)),bytes:fs.statSync(clip).size,video:info.video,audioStreams:info.audio.length,decodedSeconds:dec.decodedSeconds});
  }
 }
 assert.deepEqual(fs.readFileSync(SRC),before);assert.deepEqual(fs.readFileSync(interlaced),interlacedBefore);
 if(evidence)fs.writeFileSync(path.join(evidence,'manifest.json'),JSON.stringify({commit:process.env.GITHUB_SHA||null,source:'Original generated FFmpeg test signal, not real user footage',sourceSha256:digest(before),interlacedSha256:digest(interlacedBefore),records},null,2));
});

test('editing timeline: real export with chapters and retimed subtitles, source untouched, waveform read', { skip }, async () => {
  const source = path.join(dir, 'tl.mp4');
  ff(['-f', 'lavfi', '-i', 'testsrc2=size=320x180:rate=25:duration=8', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=8', '-c:v', sw264(), '-c:a', 'aac', '-shortest', source]);
  const srt = path.join(dir, 'tl.srt');
  fs.writeFileSync(srt, '1\n00:00:01,000 --> 00:00:02,000\nfirst\n\n2\n00:00:06,000 --> 00:00:07,000\nsecond\n');
  const before = fs.readFileSync(source), subsBefore = fs.readFileSync(srt);
  const r = await encode({ operation: 'timeline', segments: [{ start: 5, end: 8, title: 'End' }, { start: 0, end: 2.5, title: 'Start' }], subtitleFile: srt, suffix: '-cut' }, new Set([sw264()]), source);
  const { dec, info } = await check(r.output);
  assert.ok(Math.abs(dec.decodedSeconds - 5.5) < 0.3, 'joined length ' + dec.decodedSeconds);
  assert.equal(info.audio.length, 1);
  assert.deepEqual(info.chapters.map((c) => [c.title, Math.round(c.start * 10) / 10]), [['End', 0], ['Start', 3]]);
  assert.equal(fs.readFileSync(r.subtitles, 'utf8').replace(/^\uFEFF/, ''), '1\n00:00:01,000 --> 00:00:02,000\nsecond\n\n2\n00:00:04,000 --> 00:00:05,000\nfirst\n');
  assert.ok(before.equals(fs.readFileSync(source)) && subsBefore.equals(fs.readFileSync(srt)), 'sources unchanged');
  const peaks = await EV.waveform(FFMPEG, source, 8, 100);
  assert.equal(peaks.length, 100);
  assert.ok(peaks.filter((v) => v > 0.05).length > 90, 'a continuous tone fills the picture');
  await assert.rejects(encode({ operation: 'timeline', segments: [{ start: 20, end: 25 }] }, new Set([sw264()]), source), /bad-range/);
});
