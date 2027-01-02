'use strict';
// Unit tests for the video encoder logic (renderer/vidlib.js): presets, validation, argument building, encoder choice, size prediction.
const test = require('node:test');
const assert = require('node:assert/strict');
const V = require('../renderer/vidlib.js');
const C = require('../renderer/convlib.js');

const opts = (o) => { const v = V.validateOptions(o); assert.ok(v.ok, v.errors.join()); return v.options; };
const args = (o, enc, extra = {}) => V.buildArgs({ input: 'C:\\v\\in.mp4', output: 'C:\\v\\out', options: opts(o), encoder: enc, ...extra });

test('every preset is valid and builds an argument array (no shell string)', () => {
  for (const p of Object.keys(V.PRESETS)) {
    const v = V.validateOptions({ preset: p });
    assert.ok(v.ok, `${p}: ${v.errors}`);
    const enc = v.options.audioOnly || v.options.gif ? null : V.CODECS[v.options.codec].sw[0];
    const a = V.buildArgs({ input: 'C:\\v\\in.mp4', output: 'C:\\v\\out.' + V.outputExt(v.options), options: v.options, encoder: enc });
    assert.ok(Array.isArray(a) && a.every((x) => typeof x === 'string'), p);
    assert.equal(a[a.indexOf('-i') + 1], 'C:\\v\\in.mp4', 'the input path is ONE argument, untouched');
    // no argument is a glued "flag value" string: only filter graphs / the two paths may contain spaces
    assert.ok(a.filter((x) => /\s/.test(x)).every((x) => x.startsWith('C:\\')), `${p}: glued argument`);
  }
});

test('presets: YouTube 1080p/4K never upscale, archive H.265 copies audio, WebM is VP9+Opus, GIF has no audio, audio-only drops video', () => {
  assert.ok(args({ preset: 'youtube1080' }, 'libx264').includes('scale=-2:min(1080\\,ih):flags=lanczos'));
  assert.ok(args({ preset: 'youtube4k' }, 'libx264').includes('scale=-2:min(2160\\,ih):flags=lanczos'));
  const h265 = args({ preset: 'archiveH265' }, 'libx265');
  assert.deepEqual(h265.slice(h265.indexOf('-c:a'), h265.indexOf('-c:a') + 2), ['-c:a', 'copy']);
  assert.ok(h265.includes('matroska'));
  const webm = args({ preset: 'webm' }, 'libvpx-vp9');
  assert.ok(webm.includes('libopus') && webm.includes('webm') && webm.includes('-row-mt'));
  const gif = args({ preset: 'gif' }, null);
  assert.ok(gif.includes('-an') && gif.includes('gif') && gif.some((x) => /palettegen/.test(x)));
  const au = args({ preset: 'audioOnly' }, null);
  assert.ok(au.includes('-vn') && !au.includes('-c:v'));
  assert.equal(V.outputExt(opts({ preset: 'audioOnly' })), 'm4a');
});

test('validation rejects out-of-range and injected values', () => {
  const bad = (o, code) => assert.ok(V.validateOptions(o).errors.includes(code), `${JSON.stringify(o)} -> ${code}`);
  bad({ codec: 'wmv' }, 'codec');
  bad({ height: 100 }, 'height'); bad({ height: 9000 }, 'height'); bad({ height: 720.5 }, 'height');
  bad({ fps: 500 }, 'fps'); bad({ fps: -1 }, 'fps');
  bad({ codec: 'h264', crf: 60 }, 'crf'); bad({ codec: 'vp9', crf: 64 }, 'crf');
  assert.ok(V.validateOptions({ codec: 'vp9', container: 'webm', crf: 60 }).ok, 'VP9 allows up to 63');
  bad({ bitrate: 10 }, 'bitrate'); bad({ bitrate: 999999 }, 'bitrate');
  bad({ passes: 3 }, 'passes'); bad({ rateMode: 'abr' }, 'rateMode'); bad({ speed: 'ludicrous' }, 'speed');
  bad({ audioCodec: 'wma' }, 'audioCodec'); bad({ audioBitrate: 8 }, 'audioBitrate');
  bad({ audioTrack: 99 }, 'audioTrack'); bad({ subtitleTrack: -1 }, 'subtitleTrack'); bad({ subtitle: 'hard' }, 'subtitle');
  bad({ trimStart: 5, trimEnd: 2 }, 'trim'); bad({ trimStart: -1 }, 'trim');
  bad({ height: '1080' }, 'height');
  bad({ subtitle: 'burn', subtitleFile: "C:\\a\\x.srt'; rm" }, 'subtitleFile');
  bad({ subtitle: 'burn', subtitleFile: 'relative.srt' }, 'subtitleFile');
  bad({ subtitle: 'burn', subtitleFile: 'C:\\a\\x.exe' }, 'subtitleFile');
  bad({ audioOnlyFormat: 'wav' }, 'audioOnlyFormat');
  assert.equal(V.validateOptions(null).ok, true, 'null falls back to defaults');
});

test('container is corrected to one the codec supports; suffix cannot inject a path; two passes need a target bitrate', () => {
  const v = V.validateOptions({ codec: 'vp9', container: 'mp4' });
  assert.equal(v.options.container, 'webm'); assert.deepEqual(v.warnings, ['container-changed']);
  assert.equal(V.validateOptions({ suffix: '..\\..\\evil/x' }).options.suffix, '....evilx');
  assert.equal(V.validateOptions({ suffix: '' }).options.suffix, '-video');
  const p = V.validateOptions({ passes: 2, rateMode: 'crf' });
  assert.equal(p.options.passes, 1); assert.ok(p.warnings.includes('passes-needs-bitrate'));
});

test('two-pass: pass 1 writes to the null device without audio, pass 2 encodes; only libx264/VP9/libaom support it', () => {
  const o = { rateMode: 'bitrate', bitrate: 4000, passes: 2 };
  const p1 = args(o, 'libx264', { pass: 1, passLog: 'C:\\t\\log' });
  assert.deepEqual(p1.slice(p1.indexOf('-passlogfile'), p1.indexOf('-passlogfile') + 2), ['-passlogfile', 'C:\\t\\log']);
  assert.ok(p1.includes('-an') && p1.includes('null') && p1.includes('-b:v') && p1.includes('4000k'));
  assert.equal(p1[p1.indexOf('-pass') + 1], '1');
  const p2 = args(o, 'libx264', { pass: 2, passLog: 'C:\\t\\log' });
  assert.equal(p2[p2.indexOf('-pass') + 1], '2'); assert.ok(p2.includes('mp4') && p2.includes('-c:a'));
  assert.deepEqual(['libx264', 'libvpx-vp9', 'libaom-av1', 'libx265', 'h264_nvenc', 'libopenh264', 'libsvtav1'].map(V.canTwoPass), [true, true, true, false, false, false, false]);
});

test('encoder arguments per family (hardware, software, LGPL libopenh264)', () => {
  const crf = { rateMode: 'crf', crf: 20, speed: 'slow' };
  const nv = args(crf, 'h264_nvenc'); assert.ok(nv.includes('-cq') && nv.includes('p5') && nv.includes('-rc'));
  const qsv = args(crf, 'h264_qsv'); assert.ok(qsv.includes('-global_quality') && qsv.includes('slow'));
  const amf = args(crf, 'h264_amf'); assert.ok(amf.includes('-qp_i') && amf.includes('quality'));
  const x264 = args(crf, 'libx264'); assert.ok(x264.includes('-crf') && x264.includes('-profile:v'));
  const x265 = args({ preset: 'archiveH265', container: 'mp4' }, 'libx265'); assert.ok(x265.includes('hvc1'), 'HEVC in MP4 gets the hvc1 tag');
  const av1 = args({ codec: 'av1', container: 'mkv', crf: 30, speed: 'fast' }, 'libsvtav1'); assert.ok(av1.includes('-preset') && av1.includes('8'));
  const aom = args({ codec: 'av1', container: 'mkv', crf: 30 }, 'libaom-av1'); assert.ok(aom.includes('-cpu-used') && aom.includes('-crf'));
  const oh = args({ ...crf, height: 0 }, 'libopenh264', { info: { video: { width: 1280, height: 720, fps: 25 } } });
  assert.ok(!oh.includes('-crf') && !oh.includes('-preset'), 'libopenh264 has no CRF/preset');
  const kb = parseInt(oh[oh.indexOf('-b:v') + 1], 10);
  assert.ok(kb > 500 && kb < 20000, `derived bitrate ${kb}k`);
  const lower = parseInt(args({ rateMode: 'crf', crf: 30, height: 0 }, 'libopenh264', { info: { video: { width: 1280, height: 720, fps: 25 } } }).reduce((acc, x, i, a) => (a[i - 1] === '-b:v' ? x : acc), '0'), 10);
  assert.ok(lower < kb, 'a higher CRF gives a lower derived bitrate');
});

test('trim, fps, remove audio, audio track, copy/convert audio, embedded and burned subtitles', () => {
  const a = args({ trimStart: 2, trimEnd: 10, fps: 24, audioTrack: 2, audioCodec: 'opus', audioBitrate: 96 }, 'libx264');
  assert.deepEqual(a.slice(a.indexOf('-ss'), a.indexOf('-ss') + 4), ['-ss', '2', '-t', '8']);
  assert.ok(a.some((x) => /fps=24/.test(x)) && a.includes('0:a:2?') && a.includes('libopus'));
  const na = args({ removeAudio: true }, 'libx264');
  assert.ok(na.includes('-an') && !na.includes('-c:a'));
  const emb = args({ subtitle: 'embed', subtitleTrack: 1 }, 'libx264');
  assert.ok(emb.includes('0:s:1?') && emb.includes('mov_text'));
  const embMkv = args({ subtitle: 'embed', codec: 'h264', container: 'mkv' }, 'libx264');
  assert.deepEqual(embMkv.slice(embMkv.indexOf('-c:s'), embMkv.indexOf('-c:s') + 2), ['-c:s', 'copy']);
  const burn = args({ subtitle: 'burn', subtitleFile: 'C:\\subs dir\\my,file[1].srt' }, 'libx264');
  const vf = burn[burn.indexOf('-vf') + 1];
  assert.ok(vf.includes("subtitles='C\\:/subs dir/my,file[1].srt'"), vf);
  const burnEmb = args({ subtitle: 'burn', subtitleTrack: 1 }, 'libx264');
  assert.ok(burnEmb[burnEmb.indexOf('-vf') + 1].includes("subtitles='C\\:/v/in.mp4':si=1"));
});

test('filter path escaping and subtitle path validation', () => {
  assert.equal(V.escapeFilterPath('C:\\a b\\c;d=e.srt'), 'C\\:/a b/c;d=e.srt');
  assert.equal(V.validSubtitlePath('C:\\Users\\me\\sub.SRT'), true);
  for (const bad of ["C:\\a'b.srt", 'C:\\a\nb.srt', 'D:\\a%b.srt', 'C:\\a$b.srt', 'x.srt', 'C:\\a\\b.mp4', 12, null]) assert.equal(V.validSubtitlePath(bad), false, String(bad));
});

const ENC_TEXT = `Encoders:
 V..... = Video
 ------
 V....D libx264              libx264 H.264 / AVC (codec h264)
 V....D h264_nvenc           NVIDIA NVENC H.264 encoder (codec h264)
 V....D libx265              libx265 H.265 / HEVC (codec hevc)
 V....D libvpx-vp9           libvpx VP9 (codec vp9)
 V....D libsvtav1            SVT-AV1 (codec av1)
 A....D aac                  AAC (Advanced Audio Coding)
 V..... mjpeg_qsv            MJPEG (Intel Quick Sync Video acceleration)
`;
test('encoder list and hardware accelerators are parsed; hardware comes first, software is the fallback; missing ones are reported', () => {
  const set = V.parseEncoders(ENC_TEXT);
  assert.ok(set.has('libx264') && set.has('h264_nvenc') && set.has('libsvtav1') && !set.has('aac'), 'audio encoders are not video encoders');
  assert.deepEqual(V.encoderOrder('h264', set), ['h264_nvenc', 'libx264']);
  assert.deepEqual(V.encoderOrder('h264', set, { preferHardware: false }), ['libx264', 'h264_nvenc']);
  assert.deepEqual(V.encoderOrder('h265', set), ['libx265']);
  assert.deepEqual(V.encoderOrder('av1', set), ['libsvtav1']);
  assert.deepEqual(V.encoderOrder('vp9', new Set()), [], 'nothing available');
  const sum = V.summarize(set);
  assert.equal(sum.h264.best, 'h264_nvenc'); assert.deepEqual(sum.h264.software, ['libx264']);
  assert.ok(sum.h265.missing.includes('hevc_nvenc') && sum.h265.best === 'libx265');
  assert.deepEqual(V.parseHwaccels('Hardware acceleration methods:\ncuda\nd3d11va\nqsv\n'), ['cuda', 'd3d11va', 'qsv']);
  assert.deepEqual(V.parseHwaccels('garbage'), []);
  // the LGPL build Waveframe downloads has no libx264/libx265: software H.264 is libopenh264, H.265 only via hardware
  const lgpl = V.parseEncoders(' V....D libopenh264          OpenH264 H.264 / AVC (codec h264)\n V....D hevc_nvenc           NVIDIA NVENC hevc encoder (codec hevc)\n');
  assert.deepEqual(V.encoderOrder('h264', lgpl), ['libopenh264']);
  assert.deepEqual(V.encoderOrder('h265', lgpl), ['hevc_nvenc']);
  assert.equal(V.isHardware('hevc_nvenc'), true); assert.equal(V.isHardware('libx265'), false);
});

test('size prediction: lower CRF = bigger, trim and downscale = smaller, audio-only is small, nothing without a duration', () => {
  const src = { duration: 120, width: 1920, height: 1080, fps: 30 };
  const big = V.predictBytes(src, opts({ crf: 18, height: 0 }));
  const small = V.predictBytes(src, opts({ crf: 28, height: 0 }));
  assert.ok(big > small * 2, `${big} vs ${small}`);
  assert.ok(V.predictBytes(src, opts({ crf: 23, height: 720 })) < V.predictBytes(src, opts({ crf: 23, height: 0 })));
  assert.ok(V.predictBytes(src, opts({ crf: 23, height: 0, trimStart: 0, trimEnd: 30 })) < V.predictBytes(src, opts({ crf: 23, height: 0 })) / 3);
  assert.equal(V.predictBytes({ ...src, duration: 0 }, opts({})), 0);
  const br = V.predictBytes(src, opts({ rateMode: 'bitrate', bitrate: 8000, audioBitrate: 192 }));
  assert.ok(Math.abs(br - (8000 + 192) * 120 * 125) < 2000);
  assert.ok(V.predictBytes(src, opts({ preset: 'audioOnly' })) < 5 * 1024 * 1024);
  assert.ok(V.predictBytes(src, opts({ preset: 'archiveH265', crf: 22 })) < V.predictBytes(src, opts({ crf: 22, height: 0 })), 'HEVC predicts smaller than H.264 at the same CRF');
});

test('ffmpeg banner is parsed into video, audio tracks and subtitle tracks', () => {
  const p = V.parseProbe(`  Duration: 00:01:30.50, start: 0.000000, bitrate: 2500 kb/s
  Stream #0:0(und): Video: h264 (High) (avc1 / 0x31637661), yuv420p(tv, bt709), 1920x1080 [SAR 1:1 DAR 16:9], 24 fps, 24 tbr, 12288 tbn (default)
  Stream #0:1(eng): Audio: aac (LC), 48000 Hz, stereo, fltp, 128 kb/s (default)
  Stream #0:2(ell): Audio: ac3, 48000 Hz, 5.1(side), fltp, 384 kb/s
  Stream #0:3(eng): Subtitle: subrip
  Stream #0:4(ell): Subtitle: mov_text (default)
  Stream #0:5: Video: mjpeg, yuvj420p, 600x600, 90k tbr (attached pic)`);
  assert.equal(p.duration, 90.5);
  assert.deepEqual(p.video, { codec: 'h264', width: 1920, height: 1080, fps: 24 });
  assert.deepEqual(p.audio.map((a) => [a.index, a.codec, a.lang, a.channels]), [[0, 'aac', 'eng', 'stereo'], [1, 'ac3', 'ell', '5.1']]);
  assert.deepEqual(p.subtitles.map((s) => [s.index, s.codec, s.lang]), [[0, 'subrip', 'eng'], [1, 'mov_text', 'ell']]);
  assert.equal(V.parseProbe('nothing').video, null);
});

test('the shared queue handles video jobs: sequential, progress, per-file errors, cancel', async () => {
  const seen = [];
  const q = C.createQueue(['a.mp4', 'b.mp4', 'c.mp4'], async (item, ctx) => { ctx.report(0.5); if (item === 'b.mp4') throw new Error('no-encoder'); return item; }, (p) => seen.push(p.overall));
  const r = await q.start();
  assert.deepEqual(r.map((x) => x.status), ['done', 'error', 'done']);
  assert.equal(r[1].error, 'no-encoder');
  assert.equal(seen[seen.length - 1], 1);
  let release;
  const q2 = C.createQueue([1, 2], (item) => (item === 1 ? new Promise((res) => { release = res; }) : Promise.resolve(item)));
  const done = q2.start(); q2.cancel(); release('late');
  assert.deepEqual((await done).map((x) => x.status), ['cancelled', 'cancelled']);
});


test('explicit encoder policy is strict and two pass does not silently select one pass',()=>{
 const set=new Set(['h264_nvenc','libx264','libopenh264']);
 assert.deepEqual(V.encoderOrder('h264',set,{policy:'software'}),['libx264','libopenh264']);
 assert.deepEqual(V.encoderOrder('h264',set,{policy:'hardware'}),['h264_nvenc']);
 assert.deepEqual(V.encoderOrder('h264',set,{policy:'auto',passes:2}),['libx264']);
 assert.deepEqual(V.encoderOrder('h264',set,{policy:'hardware',passes:2}),[]);
 assert.equal(V.validateOptions({encoderPolicy:'invalid'}).ok,false);
});


test('video filter options are bounded, neutral by default and ordered',()=>{const a=args({gamma:1.3,sharpen:.4,deinterlace:true},'libx264');const f=a[a.indexOf('-vf')+1];assert.ok(f.startsWith('yadif=mode=send_frame:parity=auto:deint=all,eq=gamma=1.3,unsharp=5:5:0.4:5:5:0'));assert.equal(V.validateOptions({gamma:Infinity}).ok,false);assert.equal(V.validateOptions({sharpen:2}).ok,false);assert.ok(!args({},'libx264').join(' ').includes('unsharp'));});


test('special video tasks use explicit bounded stream copy or image output without encoder selection',()=>{const info={duration:30};const remux=opts({operation:'remux',trimStart:2,trimEnd:9});assert.equal(V.needsVideoEncoder(remux),false);const a=V.buildArgs({input:'in.mp4',output:'out.mkv',options:remux,info});assert.deepEqual(a.slice(a.indexOf('-map'),a.indexOf('-map')+4),['-map','0','-c','copy']);assert.equal(V.outputExt(remux),'mkv');for(const operation of ['poster','contact','sequence']){const o=opts({operation});assert.equal(V.outputExt(o),'png');const a=V.buildArgs({input:'in.mp4',output:'out.png',options:o,info});assert.ok(a.includes('png'));assert.ok(a.includes('0:V:0'));}assert.equal(V.validateOptions({operation:'sequence',frameCount:61}).ok,false);assert.equal(V.validateOptions({operation:'sequence',frameInterval:0}).ok,false);assert.throws(()=>V.buildArgs({input:'in',output:'out',options:opts({operation:'poster',trimStart:40}),info}),{code:'bad-range'});});

test('source metadata option is validated and disables copy in supported output routes',()=>{
 assert.equal(V.validateOptions({sourceMetadata:'false'}).ok,false);
 assert.equal(V.validateOptions({}).options.sourceMetadata,true);
 for(const [options,encoder] of [[{sourceMetadata:false},'libx264'],[{sourceMetadata:false,audioOnly:true},null],[{sourceMetadata:false,operation:'remux'},null]]){
  const a=args(options,encoder,{info:{duration:30}});
  assert.equal(a[a.indexOf('-map_metadata')+1],'-1');
  assert.equal(a[a.indexOf('-map_metadata:s')+1],'-1');
  assert.equal(a[a.indexOf('-map_chapters')+1],'-1');
 }
 const kept=args({operation:'remux'},null,{info:{duration:30}});
 assert.equal(kept[kept.indexOf('-map_metadata')+1],'0');
 assert.equal(kept[kept.indexOf('-map_chapters')+1],'0');
});

test('matched tags are explicit audio-output-only metadata, not arbitrary FFmpeg options',()=>{
 assert.deepEqual(V.matchedAudioTags({title:' Song ',channel:'Artist',album:'Album'},'Spotify'),{title:'Song',artist:'Artist',album:'Album'});
 assert.deepEqual(V.matchedAudioTags({title:'Clip',channel:'Uploader'},'YouTube'),{title:'Clip'});
 assert.equal(V.validateOptions({outputTags:{title:'untrusted'}}).options.outputTags,undefined);
 const o=opts({audioOnly:true,sourceMetadata:false});o.outputTags={title:'-y',artist:'A',album:'B',comment:'not allowed'};
 const a=V.buildArgs({input:'in.mp4',output:'out.m4a',options:o,encoder:null});
 assert.ok(a.includes('title=-y'));assert.ok(a.includes('artist=A'));assert.ok(a.includes('album=B'));assert.ok(!a.includes('comment=not allowed'));
 assert.equal(a.filter(x=>x==='-metadata').length,3);
 assert.ok(!V.buildArgs({input:'in.mp4',output:'out.mp4',options:{...opts({}),outputTags:o.outputTags},encoder:'libx264'}).includes('title=-y'));
});

test('individual output cover can inherit, override or opt out; format limits shared',()=>{
 const batch='C:/cover.png';
 assert.equal(V.coverForItem({},batch),batch);
 assert.equal(V.coverForItem({outputCover:'C:/track.jpg'},batch),'C:/track.jpg');
 assert.equal(V.coverForItem({outputCover:null},batch),undefined);
 assert.equal(V.coverForItem({},''),undefined);
 for(const format of ['mp3','flac','m4a','opus'])assert.equal(V.supportsOutputCover(opts({audioOnly:true,audioOnlyFormat:format})),true);
 assert.equal(V.supportsOutputCover(opts({})),false);
 assert.equal(V.outputCoverLimit('opus'),40*1024);
 assert.equal(V.outputCoverLimit('m4a'),2*1024*1024);
});

test('subtitle filter accepts native POSIX paths only in non-Windows Node', () => {
  const local = '/tmp/Ελληνικά [1], test/sub;1=a.SRT';
  assert.equal(V.validSubtitlePath(local), process.platform !== 'win32');
  for (const p of ['//host/a.srt','/a//b.srt','/tmp/../b.srt','/tmp/./b.srt',
    '/tmp/a:b.srt','/tmp/a\\b.srt',"/tmp/a'b.srt",'/tmp/a\nb.srt',
    '/tmp/a%1.srt','/tmp/$file.srt','/tmp/in.mp4','https://host/a.srt','/tmp/'+'a'.repeat(260)+'.srt']) {
    assert.equal(V.validSubtitlePath(p), false, p);
  }
  const source = require('node:fs').readFileSync(require.resolve('../renderer/vidlib.js'),'utf8');
  for (const host of [{}, { module:{exports:{}}, process:{platform:'win32'}, require:()=>({}) }]) {
    require('node:vm').runInNewContext(source,host);
    const lib = host.module?.exports || host.WaveframeVideo;
    assert.equal(lib.validSubtitlePath(local),false);
    assert.equal(lib.validSubtitlePath('C:\\subs\\δοκιμή.srt'),true);
  }
});

test('encoder listing separates audio from video and ignores FFmpeg legends',()=>{
 const listing=' V..... = Video\n A..... = Audio\n V....D libx264 H264\n A..... aac AAC\n A..... libopus Opus\n S..... srt Subtitle\n';
 assert.deepEqual([...V.parseEncoders(listing)],['libx264']);
 assert.deepEqual([...V.parseEncoders(listing,'A')],['aac','libopus']);
 assert.equal(V.parseEncoders(listing,'S').size,0);
 assert.equal(V.requiredAudioEncoder({...V.DEFAULTS,audioOnly:true,audioOnlyFormat:'opus'}),'libopus');
 assert.equal(V.requiredAudioEncoder({...V.DEFAULTS,removeAudio:true}),null);
 assert.equal(V.requiredAudioEncoder({...V.DEFAULTS,audioCodec:'copy'}),null);
 assert.equal(V.requiredAudioEncoder({...V.DEFAULTS,operation:'remux'}),null);
 const C=require('../renderer/convlib');
 for(const [format,expected] of [['mp3','libmp3lame'],['aac','aac'],['ogg','libvorbis'],['opus','libopus'],['flac','flac']])
   assert.equal(C.audioEncoder({format}),expected);
});

test('timeline uses the existing A-B contract and actual media duration',()=>{
 const VP=require('../renderer/vplib');
 const ab=VP.timelineRange('0:01.250','3,500',10);
 assert.deepEqual(ab,{stage:'loop',a:1.25,b:3.5});
 assert.deepEqual(VP.exportAB(ab,10),{start:1.25,end:3.5});
 const m=VP.timelineModel(10,2,ab,[{start:0},{start:5},{start:11},{start:-1},{}]);
 assert.equal(m.percent,20);assert.equal(m.a,12.5);assert.equal(m.b,35);assert.deepEqual(m.markers,[{time:0,percent:0},{time:5,percent:50}]);
 assert.equal(VP.timelineRange('3','1',10),null);assert.equal(VP.timelineRange('0','0.1',10),null);assert.equal(VP.timelineRange('1','11',10),null);assert.equal(VP.timelineRange('','5',10),null);assert.equal(VP.timelineRange('1','5',Infinity),null);
 assert.equal(VP.timelineModel(Infinity,1,ab),null);assert.equal(VP.timelineModel(10,20,{stage:'off'},[]).percent,100);
 assert.equal(VP.timelineModel(10,0,{stage:'a',a:2},[]).a,20);
});

test('editing timeline: segments are validated, ordered as listed and never longer than the source', () => {
  assert.deepEqual(V.normalizeSegments([{ start: 5, end: 8, title: ' B\n' }, { start: 0, end: 2 }], 6), [{ start: 5, end: 6, title: 'B' }, { start: 0, end: 2, title: '' }]);
  for (const bad of [[], null, [{ start: 2, end: 2 }], [{ start: -1, end: 2 }], [{ start: '1', end: 2 }], [{ start: 7, end: 9 }], Array(V.MAX_SEGMENTS + 1).fill({ start: 0, end: 1 })]) assert.equal(V.normalizeSegments(bad, 6), null, JSON.stringify(bad).slice(0, 80));
  assert.equal(V.validateOptions({ operation: 'timeline' }).ok, false);
  const o = opts({ operation: 'timeline', segments: [{ start: 1, end: 3 }], audioCodec: 'copy', subtitle: 'burn', trimStart: 9, passes: 2, rateMode: 'bitrate' });
  assert.deepEqual([o.audioCodec, o.subtitle, o.trimStart, o.passes], ['aac', 'none', 0, 1]);
  assert.equal(V.needsVideoEncoder(o), true);
  assert.equal(V.requiredAudioEncoder(o), 'aac');
  assert.equal('segments' in opts({ operation: 'encode', segments: [{ start: 0, end: 1 }] }), false);
});

test('editing timeline: chapter list, retimed subtitles and reusable list file', () => {
  const segments = [{ start: 10, end: 14, title: 'A=1;#' }, { start: 2, end: 5, title: '' }];
  const meta = V.chapterMetadata(segments);
  assert.match(meta, /START=0\nEND=4000\ntitle=A\\=1\\;\\#\n/);
  assert.match(meta, /START=4000\nEND=7000\ntitle=2\n/);
  const cues = [{ start: 1, end: 3, text: 'first' }, { start: 13, end: 20, text: 'late' }, { start: 6, end: 9, text: 'dropped' }];
  assert.equal(V.retimeCues(cues, segments), '1\n00:00:03,000 --> 00:00:04,000\nlate\n\n2\n00:00:04,000 --> 00:00:05,000\nfirst\n');
  const text = V.createEdl({ name: 'clip.mp4', duration: 20 }, segments);
  assert.deepEqual(V.parseEdl(text), { source: { name: 'clip.mp4', duration: 20 }, segments });
  for (const bad of ['', '{}', 'x', JSON.stringify({ format: 'opsis-edl', version: 2, segments }), 'a'.repeat(70000)]) assert.equal(V.parseEdl(bad), null);
});

test('editing timeline: one accurate input per segment, concat, chapters; audio only when the source has it', () => {
  const options = opts({ operation: 'timeline', segments: [{ start: 1, end: 3 }, { start: 0, end: 1 }] });
  const make = (audio) => V.timelineArgs({ input: 'C:\\v\\in.mp4', output: 'C:\\v\\out', options, encoder: 'libx264', chapterFile: 'C:\\t\\c.txt', info: { video: { width: 640, height: 360 }, audio } });
  const a = make([{ index: 0 }]);
  assert.equal(a.filter((x) => x === '-i').length, 3);
  assert.match(a[a.indexOf('-filter_complex') + 1], /concat=n=2:v=1:a=1\[vc\]\[ac\]/);
  assert.equal(a[a.indexOf('-map_chapters') + 1], '2');
  const silent = make([]);
  assert.match(silent[silent.indexOf('-filter_complex') + 1], /concat=n=2:v=1:a=0/);
  assert.ok(silent.includes('-an'));
});

test('source chapters are read from the probe, and absent when the file has none', () => {
  const probe = V.parseProbe('  Duration: 00:00:10.00, start: 0\n  Chapter #0:0: start 0.000000, end 4.000000\n      Metadata:\n        title           : Intro\n  Chapter #0:1: start 4.000000, end 10.000000\n  Stream #0:0: Video: h264, yuv420p, 640x360\n    Metadata:\n      title           : not a chapter\n');
  assert.deepEqual(probe.chapters, [{ start: 0, end: 4, title: 'Intro' }, { start: 4, end: 10, title: '' }]);
  assert.equal('chapters' in V.parseProbe('  Duration: 00:00:01.00\n'), false);
});


test('timeline canvas keeps CSS coordinates at high DPI and differentiates boundary strokes', () => {
  const fs = require('node:fs');
  const vm = require('node:vm');
  const calls = [];
  const ctx = { setTransform: (...a) => calls.push(['transform', ...a]), clearRect: (...a) => calls.push(['clear', ...a]), fillRect: (...a) => calls.push(['fill', ...a]) };
  class Element {
    constructor(tag) { this.tag = tag; this.children = []; this.events = {}; this.value = ''; this.className = ''; this.clientWidth = 100; this.clientHeight = 40; this.classList = { contains: k => this.className.split(' ').includes(k), toggle: (k, on) => { const s = new Set(this.className.split(' ')); if (on) s.add(k); else s.delete(k); this.className = [...s].join(' '); } }; }
    append(...nodes) { this.children.push(...nodes); }
    setAttribute(k,v) { this[k] = v; }
    addEventListener(k,v) { this.events[k] = v; }
    getContext() { return ctx; }
    set textContent(v) { this.text = v; this.children = []; }
    get textContent() { return this.text; }
    querySelector(s) { if ('#' + this.id === s) return this; for (const child of this.children) { const e = child.querySelector?.(s); if (e) return e; } return null; }
  }
  let observer;
  const window = { devicePixelRatio: 2, WaveframeVideo: V, WaveframeVp: require('../renderer/vplib.js'),
    waveframe: { vidTimelineInfo: async () => ({duration:10, peaks:[0.5], chapters:[{start:3},{start:3.01},{start:Infinity},{start:11}]}) },
    ResizeObserver: class {
      constructor(fn) { this.fn = fn; observer = this; }
      observe(el) { this.el = el; }
      disconnect() { this.disconnected = true; }
    },
    addEventListener() {} };
  vm.runInNewContext(fs.readFileSync(require.resolve('../renderer/timeline.js'), 'utf8'), {window, document:{createElement: tag => new Element(tag), documentElement:{lang:'en'}}, getComputedStyle: () => ({color:'#fff', getPropertyValue: () => '#0af'}), t:k=>k, OpsisFeatureGuide:{conversionCenterUi:()=>({up:'Up',down:'Down'})}});
  const box = window.OpsisTimeline.build();
  const field = id => box.querySelector('#' + id);
  window.OpsisTimeline.update({id:'test',path:'test.mp4',name:'test.mp4'}, true, 1);
  return new Promise(resolve => setImmediate(resolve)).then(() => {
    const canvas=field('vidTlWave');
    assert.equal(canvas.width,200); assert.equal(canvas.height,80);
    field('vidTlStart').value='2'; field('vidTlEnd').value='8'; calls.length=0;
    field('vidTlEnd').events.input();
    assert.ok(calls.some(a=>a.join(',')==='transform,2,0,0,2,0,0'));
    assert.ok(calls.some(a=>a.join(',')==='fill,20,0,2,40'));
    assert.ok(calls.some(a=>a.join(',')==='fill,80,8,2,4'));
    assert.ok(!calls.some(a=>a.join(',')==='fill,80,0,2,40'));
    assert.ok(calls.some(a=>a.join(',')==='fill,20,0,60,40'), 'draft shading');
    assert.equal(calls.filter(a=>a.join(',')==='fill,30,0,1,7').length,1,'nearby chapter marks are deduplicated');
    field('vidTlStart').value='9'; calls.length=0; field('vidTlStart').events.input();
    assert.ok(!calls.some(a=>a.join(',')==='fill,20,0,60,40'));
    assert.ok(!calls.some(a=>a[0]==='fill' && a[3]<0),'no reversed selection');
    assert.equal(observer.el,canvas);
    canvas.clientWidth=180; observer.fn(); assert.equal(canvas.width,360);
    const previous=observer;
    window.OpsisTimeline.build();
    assert.equal(previous.disconnected,true);
    calls.length=0;previous.fn();assert.equal(calls.length,0,'stale observer must not draw');
  });
});


test('timeline edits keep keyboard focus and reject stale edit-list reads', async () => {
  const source = require('node:fs').readFileSync(require.resolve('../renderer/timeline.js'), 'utf8');
  async function timelineInteractionFixture(source, V, VP, assert) {
    const document = { documentElement:{lang:'en'}, activeElement:null };
    const ctx = {setTransform(){}, clearRect(){}, fillRect(){}};
    class Element {
      constructor(tag) {
        this.tag=tag; this.children=[]; this.events={}; this.value=''; this.className=''; this.scrollTop=0;
        this.clientWidth=100; this.clientHeight=40; this.disabled=false;
        this.classList={contains:k=>this.className.split(' ').includes(k),toggle:(k,on)=>{const a=new Set(this.className.split(' '));if(on)a.add(k);else a.delete(k);this.className=[...a].join(' ');}};
      }
      append(...nodes){this.children.push(...nodes);}
      setAttribute(k,v){this[k]=v;}
      addEventListener(k,v){this.events[k]=v;}
      getContext(){return ctx;}
      focus(){document.activeElement=this;}
      click(){}
      contains(n){return this===n||this.children.some(c=>c.contains(n));}
      set textContent(v){this.text=v;if(this.children.some(c=>c.contains(document.activeElement)))document.activeElement=null;this.children=[];}
      get textContent(){return this.text;}
      querySelector(s){if('#'+this.id===s)return this;for(const c of this.children){const found=c.querySelector(s);if(found)return found;}return null;}
    }
    document.createElement=tag=>new Element(tag);
    let duration=20, probes=0;
    const window={WaveframeVideo:V,WaveframeVp:VP,devicePixelRatio:1,waveframe:{vidTimelineInfo:async()=>{probes++;return {duration,peaks:[0.5],chapters:[]};}},addEventListener(){},removeEventListener(){}};
    new Function('window','document','getComputedStyle','t','OpsisFeatureGuide',source)(window,document,()=>({color:'#fff',getPropertyValue:()=> '#0af'}),k=>k,{conversionCenterUi:()=>({up:'Up',down:'Down'})});
    const api=window.OpsisTimeline,A={id:'a',path:'a.mp4',name:'a.mp4'},B={id:'b',path:'b.mp4',name:'b.mp4'};
    const settle=async()=>{await Promise.resolve();await Promise.resolve();};
    let changes=0,box=api.build(()=>changes++);
    let field=id=>box.querySelector('#'+id),rows=()=>field('vidTlList').children;
    api.update(A,true,1);await settle();
    assert.ok(api.add([{start:0,end:2,title:'A'},{start:3,end:5,title:'B'},{start:6,end:8,title:'C'}]));
    const titles=()=>api.segments(A).map(s=>s.title);
    rows()[0].children[3].focus();
    const old=rows()[0].children[3];old.onclick();
    assert.deepEqual(titles(),['B','A','C']);
    assert.equal(document.activeElement,rows()[1].children[3]);
    const count=changes;old.onclick();assert.equal(changes,count);
    rows()[1].children[4].focus();rows()[1].children[4].onclick();
    assert.deepEqual(titles(),['B','C']);assert.equal(document.activeElement,rows()[1].children[4]);
    field('vidTlTitle').focus();api.update(A,true,1);assert.equal(document.activeElement,field('vidTlTitle'));
    const edl=V.createEdl({name:A.name,duration:20},[{start:8,end:9,title:'Import'}]);
    const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {resolve,promise};};
    const choose=()=>field('vidTlLoad').events.click();
    const deliver=d=>field('vidTlFile').events.change({target:{files:[{size:edl.length,text:()=>d.promise}],value:'file'}});
    const upload=d=>{choose();return deliver(d);};
    let d=deferred(),pending=upload(d);api.add([{start:10,end:11,title:'New'}]);d.resolve(edl);await pending;
    assert.deepEqual(titles(),['B','C','New']);
    d=deferred();pending=upload(d);api.update(B,true,1);await settle();api.update(A,true,1);d.resolve(edl);await pending;
    assert.deepEqual(titles(),['B','C','New']);
    d=deferred();pending=upload(d);field('vidTlTitle').value='draft';field('vidTlTitle').events.input();d.resolve(edl);await pending;
    assert.deepEqual(titles(),['B','C','New']);
    d=deferred();pending=upload(d);api.update(A,false,1);api.update(A,true,1);d.resolve(edl);await pending;
    assert.deepEqual(titles(),['B','C','New']);
    d=deferred();pending=upload(d);const first=box;box=api.build(()=>changes++);api.update(A,true,1);d.resolve(edl);await pending;
    assert.deepEqual(titles(),['B','C','New']);assert.equal(field('vidTlTitle').value,'draft');
    const before=changes;first.querySelector('#vidTlAdd').events.click();assert.equal(changes,before);
    let earlier=deferred(),later=deferred(),p1=upload(earlier),p2=upload(later);
    const latest=V.createEdl({name:A.name,duration:20},[{start:12,end:13,title:'Latest'}]);
    later.resolve(latest);await p2;earlier.resolve(edl);await p1;assert.deepEqual(titles(),['Latest']);
    rows()[0].children[4].focus();rows()[0].children[4].onclick();assert.deepEqual(titles(),[]);
    assert.equal(document.activeElement,field('vidTlAdd'));
    // Re-adding a path must not inherit the previous queue item's edit list.
    assert.ok(api.add([{start:1,end:3,title:'Old file'}]));
    const replacement={id:'a-readded',path:A.path,name:A.name};
    d=deferred();pending=upload(d);
    assert.deepEqual(api.segments(replacement),[]);
    duration=15;
    api.update(replacement,true,1);await settle();
    d.resolve(edl);await pending;
    assert.deepEqual(api.segments(replacement),[]);
    assert.deepEqual(titles(),['Old file']);
    assert.equal(probes,3);
    assert.equal(field('vidTlEnd').value,'0:15.000');
    assert.equal(field('vidTlTitle').value,'');
    assert.ok(api.add([{start:2,end:4,title:'New file'}]));
    assert.deepEqual(api.segments(replacement).map(s=>s.title),['New file']);
    assert.deepEqual(titles(),['Old file']);
    assert.deepEqual(api.segments({id:replacement.id,path:'different.mp4'}),[]);
    // A row rebuilt without changing the array is still retired.
    const detached=rows()[0].children[4], unchanged=changes;
    api.update(replacement,true,1);detached.onclick();
    assert.equal(changes,unchanged);
    assert.deepEqual(api.segments(replacement).map(s=>s.title),['New file']);
    // A native chooser opened for A cannot import after switching to B,
    // nor after a new local edit or an explicit cancel.
    let reads=0;
    const late=()=>field('vidTlFile').events.change({target:{files:[{size:edl.length,text:async()=>{reads++;return edl;}}],value:'file'}});
    choose();api.update(B,true,1);await late();
    assert.equal(reads,0);assert.deepEqual(api.segments(B),[]);
    api.update(replacement,true,1);choose();
    field('vidTlTitle').value='changed';field('vidTlTitle').events.input();
    await late();assert.equal(reads,0);
    choose();field('vidTlFile').events.cancel();await late();assert.equal(reads,0);
    choose();api.update(replacement,false,1);api.update(replacement,true,1);await late();assert.equal(reads,0);
    // Invalid clock syntax must not silently describe a different cut.
    const n=api.segments(replacement).length;
    field('vidTlEnd').value='0:04';
    for(const bad of ['1.5:02','0:60','0:01.1234','1:2.5:3']){
      field('vidTlStart').value=bad;field('vidTlAdd').events.click();
      assert.equal(api.segments(replacement).length,n);
      assert.equal(field('vidTlStatus').textContent,'vid.tl.badRange');
    }
    field('vidTlStart').value='0:2,500';field('vidTlEnd').value='0:4';field('vidTlTitle').value='Precise';
    field('vidTlAdd').events.click();
    assert.deepEqual(api.segments(replacement).at(-1),{start:2.5,end:4,title:'Precise'});
  }
  await timelineInteractionFixture(source, V, require('../renderer/vplib.js'), assert);
});


test('video converter hides the timeline before returning from hidden preview handling', () => {
  const source=require('node:fs').readFileSync(require.resolve('../renderer/video.js'),'utf8');
  const handler=source.match(/function syncPreviewVisibility\(\)\{[^\n]+\}/)[0];
  const calls=[];
  let visible=false;
  const run=new Function('$','syncTimeline','previewVisible','clearTimeout','refreshPreviews','drainPreviews',
    'let previewRender=1,previewDirty=true;'+handler+';syncPreviewVisibility();');
  const invoke=()=>run(()=>({}),()=>calls.push('timeline'),()=>visible,()=>calls.push('clear'),()=>calls.push('refresh'),()=>calls.push('drain'));
  invoke();assert.deepEqual(calls,['timeline','clear']);
  calls.length=0;visible=true;invoke();assert.deepEqual(calls,['timeline','refresh','drain']);
});
