'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const V = require('../renderer/vplib.js');
const M = require('../media-main.js');

test('srt -> vtt: timestamps, indexes, ASS-style tags, shift and clamping', () => {
  const srt = '\uFEFF1\r\n00:00:01,500 --> 00:00:03,000\r\n{\\an8}Γεια <i>σου</i>\r\n\r\n2\r\n00:00:04,000 --> 00:00:05,250\r\nΔεύτερο\r\nδιπλό\r\n\r\ngarbage\r\n\r\n3\r\n00:00:06,000 --> 00:00:05,000\r\nreverse\r\n';
  const r = V.srtToVtt(srt, 0);
  assert.equal(r.cues, 2);
  assert.ok(r.vtt.startsWith('WEBVTT\n\n00:00:01.500 --> 00:00:03.000\nΓεια <i>σου</i>\n'));
  assert.ok(r.vtt.includes('00:00:04.000 --> 00:00:05.250\nΔεύτερο\nδιπλό'));
  const later = V.srtToVtt(srt, 2000);
  assert.ok(later.vtt.includes('00:00:03.500 --> 00:00:05.000'));
  const earlier = V.srtToVtt(srt, -2000);
  assert.equal(earlier.cues, 2, 'a cue that starts before 0 is kept when it still ends after 0');
  assert.ok(earlier.vtt.includes('00:00:00.000 --> 00:00:01.000'));
  assert.equal(V.srtToVtt(srt, -9000).cues, 0);
  assert.equal(V.srtToVtt('', 0).cues, 0);
});

test('vtt input passes through, ass dialogue is converted', () => {
  const vtt = 'WEBVTT\n\n00:01.000 --> 00:02.000\nshort form\n';
  assert.equal(V.srtToVtt(vtt, 0).cues, 1);
  assert.ok(V.srtToVtt(vtt, 0).vtt.includes('00:00:01.000 --> 00:00:02.000'));
  const ass = '[Script Info]\nTitle: x\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\nDialogue: 0,0:00:01.50,0:00:03.00,Default,,0,0,0,,{\\i1}Hello, world\\Nsecond\nDialogue: 0,bad,0:00:03.00,Default,,0,0,0,,x\n';
  const r = V.subtitleToVtt(ass, 'ass', 0);
  assert.equal(r.cues, 1);
  assert.ok(r.vtt.includes('00:00:01.500 --> 00:00:03.000\nHello, world\nsecond'));
});

test('resume, recent, bookmarks', () => {
  assert.equal(V.resumeAction(2000, 600000), 'clear');
  assert.equal(V.resumeAction(120000, 600000), 'save');
  assert.equal(V.resumeAction(595000, 600000), 'clear');
  assert.equal(V.resumeAction(1000, 0), 'keep');
  assert.deepEqual(V.pushRecent(['a', 'b', 'c'], 'b', 3), ['b', 'a', 'c']);
  assert.equal(V.pushRecent(Array.from({ length: 40 }, (_, i) => 'p' + i), 'new').length, 30);
  let bm = V.addBookmark([], 'x.mp4', 5000); bm = V.addBookmark(bm, 'x.mp4', 5400); bm = V.addBookmark(bm, 'x.mp4', 1000);
  assert.deepEqual(V.sortedBookmarks(bm, 'x.mp4').map((b) => b.ms), [1000, 5000]);
  assert.equal(V.clock(3723000), '1:02:03'); assert.equal(V.clock(65000), '1:05'); assert.equal(V.clock(-5), '0:00');
});

test('ROLLING15 bookmark labels are bounded, compatible and reject stale edits',()=>{
  const rows=[{path:'x.mp4',ms:1000},{path:'y.mp4',ms:1000,label:'Other'},{path:'x.mp4',ms:3000}];
  const next=V.renameBookmark(rows,'x.mp4',1000,'','  Εισαγωγή  ');
  assert.equal(next[0].label,'Εισαγωγή');assert.equal(rows[0].label,undefined);assert.equal(next[1].label,'Other');
  assert.equal(V.renameBookmark(next,'x.mp4',1000,'','Stale'),null);
  assert.equal(V.renameBookmark(next,'x.mp4',1000,'Εισαγωγή','x'.repeat(121)),null);
  assert.equal(V.renameBookmark(next,'x.mp4',1000,'Εισαγωγή','a\nb'),null);
  assert.equal(V.renameBookmark(next,'x.mp4',999,'','No match'),null);
  assert.equal(V.renameBookmark(next,'x.mp4',1000,'Εισαγωγή','')[0].label,undefined);
  assert.deepEqual(V.sortedBookmarks(next,'x.mp4').map(b=>b.ms),[1000,3000]);
});

test('file kinds, titles and URLs', () => {
  assert.equal(V.kindOf('C:\\a\\b.MKV'), 'video'); assert.equal(V.kindOf('C:\\a\\b.flac'), 'audio'); assert.equal(V.kindOf('C:\\a\\b.txt'), '');
  assert.equal(V.kindOf('https://x.org/live'), 'video');
  assert.equal(V.titleOf('C:\\Films\\My.Movie.2020.mkv'), 'My.Movie.2020'); assert.equal(V.titleOf('https://x.org/a/b.mp4?token=1'), 'b');
  assert.equal(V.mediaUrl('C:\\Films\\a b.mp4'), null);
  assert.equal(V.mediaUrl('https://x.org/a.mp4'), 'https://x.org/a.mp4');
  assert.equal(V.mediaUrl('C:\\Films\\a b.mp4'), null, 'local media must obtain an opaque ticket from main');
  assert.equal(V.playable('C:\\x\\y.mp4'), true); assert.equal(V.playable('C:\\x\\y.exe'), false); assert.equal(V.playable('..\\y.mp4'), false); assert.equal(V.playable(5), false);
  assert.equal(V.playable('C:\\x\\y.mp4\n'), false); assert.equal(V.playable('C:\\x\\y\0.mp4'), false); assert.equal(V.playable('\\\\srv\\share\\y.mp4'), false);
});

test('subtitle bytes: UTF-8, UTF-8 BOM and Windows-1253 (Greek) all decode', () => {
  assert.equal(M.decodeText(Buffer.from('Καλημέρα', 'utf8')), 'Καλημέρα');
  assert.equal(M.decodeText(Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from('Καλημέρα')])), 'Καλημέρα');
  assert.equal(M.decodeText(Buffer.from([0xca, 0xe1, 0xeb, 0xe7, 0xec, 0xdd, 0xf1, 0xe1])), 'Καλημέρα');
});

test('the main process side only serves media and subtitles, never other file types', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'media-main.js'), 'utf8');
  assert.match(src, /SERVE_EXTS = new Set\(\[\.\.\.VIDEO_EXTS, \.\.\.AUDIO_EXTS, \.\.\.SUB_EXTS\]\)/);
  for (const ch of ['vp:pick', 'vp:subs-for', 'vp:pick-sub', 'vp:exists', 'photo:pick', 'photo:read', 'photo:save', 'vp:pick-m3u']) {
    const i = src.indexOf(`'${ch}'`); assert.ok(i > 0, ch);
    assert.ok(/trusted\(e\)/.test(src.slice(i, i + 220)), ch + ' checks the sender');
  }
  assert.ok(!/\.sub|exe|bat|dll/.test(M.VIDEO_EXTS.join(',') + M.AUDIO_EXTS.join(',')));
  assert.ok(![...M.VIDEO_EXTS, ...M.AUDIO_EXTS].some((e) => ['exe', 'bat', 'cmd', 'dll', 'js', 'ps1', 'json'].includes(e)));
});

test('repeat modes decide what plays next', () => {
  assert.equal(V.nextIndex('off', 0, 3), 1); assert.equal(V.nextIndex('off', 2, 3), -1);
  assert.equal(V.nextIndex('list', 2, 3), 0); assert.equal(V.nextIndex('file', 1, 3), 1);
  assert.equal(V.nextIndex('off', 0, 0), -1);
  for (let i = 0; i < 20; i++) { const n = V.nextIndex('shuffle', 2, 5, i / 20); assert.ok(n >= 0 && n < 5 && n !== 2, 'shuffle never repeats the current one: ' + n); }
  assert.equal(V.nextIndex('shuffle', 0, 1), 0);
});

test('picture controls build a CSS filter and transform, neutral gives empty strings', () => {
  assert.deepEqual(V.pictureCss({ brightness: 100, contrast: 100, saturation: 100, rotate: 0 }, 800, 450), { filter: '', transform: '' });
  const c = V.pictureCss({ brightness: 120, contrast: 90, saturation: 300, rotate: 90, flipH: true }, 800, 450);
  assert.match(c.filter, /brightness\(120%\).*contrast\(90%\).*saturate\(200%\)/);
  assert.match(c.transform, /rotate\(90deg\) scale\(0\.5\d*\) scaleX\(-1\)/);
  assert.equal(V.pictureCss({ rotate: 45 }, 800, 450).transform, '');
});

test('A-B loop goes none -> A -> loop -> none and ignores a B that is not after A', () => {
  let s = V.abStep(undefined, 10); assert.deepEqual(s, { stage: 'a', a: 10, b: 0 });
  assert.equal(V.abStep(s, 10.1).stage, 'a');
  s = V.abStep(s, 25); assert.deepEqual(s, { stage: 'loop', a: 10, b: 25 });
  assert.equal(V.abStep(s, 30).stage, 'off');
});

test('live duration and invalid clock are safe', () => {
  assert.equal(V.resumeAction(10000, Infinity),'keep');
  assert.equal(V.clock(Infinity),'0:00');
});
test('UTF-16 big endian Greek subtitles decode and SSA is recognized', () => {
  const b = Buffer.from('Καλημέρα','utf16le').swap16();
  assert.equal(M.decodeText(Buffer.concat([Buffer.from([0xfe,0xff]),b])), 'Καλημέρα');
  assert.ok(M.SUB_EXTS.includes('ssa'));
  assert.ok(M.SUB_EXTS.includes('sub')); // text MicroDVD only; binary is rejected
});
test('subtitle blank-line whitespace and VTT NOTE blocks', () => {
  const r = V.srtToVtt('WEBVTT\n\nNOTE ignore\n00:00:01.000 --> 00:00:02.000\nno\n\n00:00:01.000 --> 00:00:02.000\nyes\n \n00:00:02.000 --> 00:00:03.000\nnext',0);
  assert.equal(r.cues,2); assert.ok(!r.vtt.includes('\nno\n'));
});
test('local file policy rejects nonmedia and symlink aliases', () => {
  const fs=require('node:fs'), os=require('node:os'), path=require('node:path'), P=require('../local-media-policy.js');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wf-policy-'));
  try {
    const file=path.join(dir,'a.mp4'), other=path.join(dir,'a.txt');
    fs.writeFileSync(file,'x'); fs.writeFileSync(other,'x');
    assert.ok(P.allowedFile(file,new Set(['mp4'])));
    assert.equal(P.allowedFile(other,new Set(['mp4'])),null);
    assert.equal(P.localPath('relative.mp4'),null);
    const link=path.join(dir,'alias.mp4');
    try { fs.symlinkSync(file,link,'file'); } catch(e) { if (!['EPERM','EACCES'].includes(e.code)) throw e; }
    if(fs.existsSync(link)) assert.equal(P.localPath(link),null);
  } finally { fs.rmSync(dir,{recursive:true,force:true}); }
});

test('invalid subtitle seconds are not accepted as a shorter timestamp; VTT settings survive', () => {
  const r=V.srtToVtt('WEBVTT\n\n00:00:99.000 --> 00:01:00.000\ninvalid\n\n00:01.000 --> 00:02.000 line:10% align:start\nvalid',0);
  assert.equal(r.cues,1); assert.ok(r.vtt.includes('line:10% align:start'));
  assert.equal(V.playable('C:\\movie.mp4:stream.mp4'),false);
});

test('parsed subtitle entries provide explicit timing and Greek text',()=>{
 const r=V.srtToVtt('1\n00:00:00,200 --> 00:00:01,500\nΚαλημέρα',0);
 assert.deepEqual(r.entries,[{start:.2,end:1.5,text:'Καλημέρα',settings:''}]);
});
test('byte ranges reject invalid and multi ranges and clamp valid ends',()=>{
 const {parseRange}=require('../media-stream');
 assert.deepEqual(parseRange('bytes=2-99',10),{start:2,end:9,partial:true});
 assert.deepEqual(parseRange('bytes=-3',10),{start:7,end:9,partial:true});
 assert.deepEqual(parseRange('bytes=0-',10),{start:0,end:9,partial:true});
 for(const r of ['bytes=10-','bytes=4-2','bytes=-0','bytes=0-1,4-5','bytes=999999999999999999999-'])assert.equal(parseRange(r,10),null);
});
test('media responses stream exact requested bytes with explicit MIME',async()=>{
 const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
 const {serveFile}=require('../media-stream');const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wf-range-'));
 try{const p=path.join(dir,'sample.webm');fs.writeFileSync(p,Buffer.from([1,2,3,4,5]));
 const r=await serveFile(p,'webm',new Request('https://localhost/',{headers:{range:'bytes=1-3'}}));
 assert.equal(r.status,206);assert.equal(r.headers.get('content-type'),'video/webm');assert.equal(r.headers.get('content-range'),'bytes 1-3/5');assert.deepEqual([...new Uint8Array(await r.arrayBuffer())],[2,3,4]);
 const h=await serveFile(p,'webm',new Request('https://localhost/',{method:'HEAD'}));assert.equal(h.headers.get('content-length'),'5');assert.equal(h.body,null);
 const invalid=await serveFile(p,'webm',new Request('https://localhost/',{headers:{range:'bytes=9-'}}));assert.equal(invalid.status,416);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('engine candidates are ordered, deduplicated and exclude DirectShow for remote sources',()=>{
 const {candidates}=require('../playback-core');assert.deepEqual(candidates({available:['chromium','directshow','libvlc'],preferred:'directshow',local:false}),['libvlc','chromium']);
 assert.deepEqual(candidates({available:['chromium','directshow','libvlc'],preferred:'directshow'}),['directshow','libvlc','chromium']);
});
test('playback session falls back only once per adapter and disposes failures',async()=>{
 const {PlaybackSession}=require('../playback-core');let closed=0;
 const adapter=ok=>({open:async()=>({ok}),play:async()=>{},pause:async()=>{},seek:async()=>{},stop:async()=>{},dispose:async()=>{closed++;}});
 const s=new PlaybackSession({libvlc:()=>adapter(false),chromium:()=>adapter(true)});
 const r=await s.open('clip',{local:true});assert.equal(r.engine,'chromium');assert.equal(closed,1);assert.equal(await s.seek(Infinity),false);assert.equal(await s.play(),true);await s.stop();assert.equal(closed,2);
});
test('superseded engine opening cannot replace a newer session',async()=>{
 const {PlaybackSession}=require('../playback-core');let release,closed=0,calls=0;
 const s=new PlaybackSession({chromium:()=>{const first=++calls===1;return {open:()=>first?new Promise(r=>{release=r;}):Promise.resolve({ok:true}),play:async()=>{},pause:async()=>{},seek:async()=>{},stop:async()=>{},dispose:async()=>{closed++;}};}});
 const old=s.open('first');await new Promise(r=>setImmediate(r));const newer=await s.open('second');release({ok:true});assert.equal((await old).code,'superseded');assert.equal(newer.ok,true);assert.equal(s.state,'ready');assert.equal(closed,1);await s.stop();
});

test('codec inventory accepts only bounded known metadata and deduplicates registry views',()=>{
 const {normalize}=require('../codec-inventory');const report=normalize({packs:[{name:'K-Lite Codec Pack Mega',version:'19',view:'64'},{name:'K-Lite Codec Pack Mega',view:'64'},{name:'Unrelated tool',view:'64'}],filters:[{name:'LAV Video Decoder',view:'32'},{name:'arbitrary',view:'64'}],transforms:[{name:'AV1 Decoder',view:'64'}]},'x64');
 assert.equal(report.packs.length,1);assert.equal(report.filters[0].name,'LAV Video Decoder');assert.equal(report.transforms.length,1);assert.equal(report.arch,'x64');
});

test('stop disposes pending adapter and cancels an opening session',async()=>{
 const {PlaybackSession}=require('../playback-core');let finish,disposed=0;
 const s=new PlaybackSession({chromium:()=>({open:()=>new Promise(r=>{finish=r;}),play:async()=>{},pause:async()=>{},seek:async()=>{},stop:async()=>{},dispose:async()=>{disposed++;finish({ok:false});}})});
 const p=s.open('clip');await new Promise(r=>setImmediate(r));await s.stop();assert.equal((await p).code,'superseded');assert.equal(disposed,1);assert.equal(s.state,'idle');
});

test('subtitle FPS correction scales timestamps before offset and supports Greek language aliases',()=>{
 const r=V.subtitleToVtt('1\n00:00:10,000 --> 00:00:20,000\nGreek','srt',500,.96);
 assert.equal(r.entries[0].start,10.1);assert.equal(r.entries[0].end,19.7);
 assert.equal(V.preferredSubtitle([{name:'film.en.srt'},{name:'film.Greek.srt'}]),1);
 assert.equal(V.preferredSubtitle([],['el']),-1);
});

test('LAV registration classification distinguishes name, architecture and user override; never enables a decoder',()=>{
 const {classifyLav}=require('../codec-inventory');
 const id='{EE30215D-164F-4A92-A4EB-9D4C13390F9F}',p='C:\\Program Files\\LAV\\LAVVideo.ax';
 const base={clsid:id,server:p,hive:'LocalMachine',view:'64'};
 const inspect=()=>({file:p,machine:'x64'});
 assert.equal(classifyLav([base],'x64',inspect)[0].status,'identity-review-required');
 assert.equal(classifyLav([{...base,hive:'CurrentUser'}],'x64',inspect)[0].status,'user-override-review');
 assert.equal(classifyLav([{...base,view:'32'}],'x64',inspect)[0].status,'architecture-mismatch');
 assert.equal(classifyLav([{...base,server:'C:\\bad.dll'}],'x64',inspect)[0].status,'missing-or-invalid-file');
 assert.equal(classifyLav([{...base,clsid:'unknown'}],'x64',inspect).length,0);
});

test('codec inventory recognizes alternate K-Lite product labels and keeps registry provenance',()=>{
 const {normalize}=require('../codec-inventory');
 const r=normalize({packs:[{name:'K-Lite Mega Codec Pack',version:'20.1.0',view:'32'},{name:'K-Lite Codec Pack',version:'20.1.0',view:'64',source:'product-registry'}]});
 assert.equal(r.packs.length,2);assert.ok(r.packs.some(x=>x.source==='product-registry'));
});

test('MicroDVD uses explicit or declared FPS and refuses unknown timing',()=>{
 const r=V.subtitleToVtt('{1}{1}25\n{25}{50}Καλημέρα|κόσμε','sub',0);
 assert.equal(r.cues,1);assert.equal(r.entries[0].start,1);assert.equal(r.entries[0].end,2);assert.equal(r.entries[0].text,'Καλημέρα\nκόσμε');
 assert.equal(V.subtitleToVtt('{24}{48}text','sub',0).needsFps,true);
 assert.equal(V.subtitleToVtt('{24}{48}text','sub',0,1,24).entries[0].end,2);
 assert.equal(V.subtitleToVtt('{24}{12}bad','sub',0,1,24).cues,0);
});

test('native host protocol accepts bounded known events only',()=>{
 const {parseHostEvent}=require('../native-host');
 assert.deepEqual(parseHostEvent('{"event":"ready","positionMs":100,"durationMs":5000}'),{event:'ready',positionMs:100,durationMs:5000});
 assert.equal(parseHostEvent('{"event":"spawn","positionMs":5}'),null);
 assert.equal(parseHostEvent('x'.repeat(1025)),null);
 assert.equal(parseHostEvent('{"event":"position","positionMs":-5}').positionMs,0);
});

test('synchronized subtitle export round trips timing without replacing original',()=>{
 const parsed=V.subtitleToVtt('1\n00:00:10,000 --> 00:00:20,000\nΚαλημέρα','srt',500,.96);
 for(const format of ['srt','vtt']){
  const text=V.exportSubtitles(parsed.entries,format),r=V.subtitleToVtt(text,format,0);
  assert.equal(r.cues,1);assert.equal(r.entries[0].start,10.1);assert.equal(r.entries[0].end,19.7);assert.equal(r.entries[0].text,'Καλημέρα');
 }
 assert.equal(V.exportSubtitles([{start:4,end:2,text:'x'}],'srt'),'');
});

test('OpenSubtitles provider search, download and hostile link guards',async()=>{
 const {createProvider,downloadUrl}=require('../subtitle-provider');
 assert.equal(downloadUrl('https://dl.opensubtitles.com.evil.example/download/a'),null);
 assert.equal(downloadUrl('http://dl.opensubtitles.com/download/a'),null);
 assert.equal(downloadUrl('https://dl.opensubtitles.com/download/a'),'https://dl.opensubtitles.com/download/a');
 const seen=[];const provider=createProvider({fetchImpl:async(url,opts)=>{
  seen.push({url,opts});
  if(url.includes('subtitles?'))return Response.json({data:[{attributes:{language:'el',files:[{file_id:123,file_name:'test.el.srt'}]}}]});
  if(url.endsWith('/download'))return Response.json({link:'https://dl.opensubtitles.com/download/test',remaining:3});
  return new Response('1\n00:00:00,500 --> 00:00:02,000\nΚαλημέρα\n');
 }});
 const r=await provider.search({query:'Example',language:'el',apiKey:'fixture-key'});assert.equal(r.items[0].id,123);
 await new Promise(r=>setTimeout(r,760));
 const out=await provider.download(123);assert.equal(out.ok,true);assert.match(out.subtitle.text,/Καλημέρα/);assert.equal(seen[2].opts.headers['Api-Key'],undefined);assert.equal(seen[2].opts.redirect,'error');
 await new Promise(r=>setTimeout(r,760));assert.equal((await provider.download(456)).code,'not-in-results');
});

test('two point sync corrects both offset and drift',()=>{
 const r=V.twoPointSync({subtitle:10,video:12},{subtitle:110,video:117});
 assert.equal(r.scale,1.05);assert.equal(r.delay,1.5);
 const out=V.subtitleToVtt('1\n00:00:10,000 --> 00:00:11,000\nA\n\n2\n00:01:50,000 --> 00:01:51,000\nB','srt',r.delay*1000,r.scale);
 assert.equal(out.entries[0].start,12);assert.equal(out.entries[1].start,117);
 assert.equal(V.twoPointSync({subtitle:5,video:1},{subtitle:6,video:2}),null);
 assert.equal(V.twoPointSync({subtitle:5,video:8},{subtitle:10,video:2}),null);
});

test('OpenSubtitles moviehash reads first and last 64KiB and matches unsigned 64-bit algorithm',async()=>{
 const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
 const {movieHash}=require('../subtitle-provider');const dir=fs.mkdtempSync(path.join(os.tmpdir(),'opsis-hash-'));
 try{
  const p=path.join(dir,'fixture.mkv'),buf=Buffer.alloc(131072);buf.writeBigUInt64LE(0xffffffffffffffffn,0);buf.writeBigUInt64LE(3n,65536);fs.writeFileSync(p,buf);
  assert.equal(await movieHash(p),'0000000000020002');
  fs.writeFileSync(p,Buffer.alloc(12));assert.equal(await movieHash(p),null);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('local audio activity sync detects known offset and rejects constant or ambiguous audio',()=>{
 const A=require('../subtitle-autosync');
 const cues=[{start:2,end:3.1},{start:6,end:7.7},{start:11,end:12.4},{start:18,end:20.3},{start:27,end:28.2},{start:36,end:38.5},{start:46,end:47.5},{start:53,end:55.1}];
 const activity=new Uint8Array(650);
 for(const c of cues)activity.fill(1,Math.round((c.start+1.7)*10),Math.round((c.end+1.7)*10));
 const r=A.estimate(activity,cues);assert.equal(r.ok,true,JSON.stringify(r));assert.equal(r.scale,1);assert.equal(r.delay,1.7);
 assert.equal(A.estimate(new Uint8Array(650).fill(1),cues).ok,false);
 assert.equal(A.activityFromPcm(Buffer.alloc(16000*15)),null);
});

test('audio activity envelope recognizes intermittent PCM signal and rejects silence',()=>{
 const A=require('../subtitle-autosync'),b=Buffer.alloc(16000*15);
 for(let i=8000;i<24000;i++)b.writeInt16LE(Math.round(10000*Math.sin(i*Math.PI/10)),i*2);
 const a=A.activityFromPcm(b);assert.ok(a);assert.equal(a[0],0);assert.equal(a[15],1);assert.equal(a[50],0);
});

test('native subtitle handoff canonicalizes synchronized SRT and rejects invalid input',()=>{
 const {prepareSubtitle}=require('../native-host');
 assert.match(prepareSubtitle('1\n00:00:01,200 --> 00:00:04,000\nΚαλημέρα'),/00:00:01,200 --> 00:00:04,000/);
 assert.equal(prepareSubtitle('not a subtitle'),null);
 assert.equal(prepareSubtitle('x'.repeat(5*1024*1024+1)),null);
});

test('audio analysis rejects invalid audio stream and pre-aborted request before spawning',async()=>{
 const A=require('../subtitle-autosync'),c=new AbortController();c.abort();
 await assert.rejects(A.extractActivity('not-run','not-run',10,{audioIndex:64}),/bad-audio-index/);
 await assert.rejects(A.extractActivity('not-run','not-run',10,{signal:c.signal}),/cancelled/);
});

test('cue editing preserves original data and WebVTT settings, rejects invalid timing',()=>{
 const original=V.subtitleToVtt('WEBVTT\n\n00:00:01.000 --> 00:00:02.000 align:start\nOriginal','vtt',0).entries;
 const edited=V.editCue(original,0,{start:1.2,end:2.4,text:'Διορθωμένο'});
 assert.equal(original[0].text,'Original');assert.equal(edited[0].start,1.2);
 const round=V.subtitleToVtt(V.exportSubtitles(edited,'vtt'),'vtt',0).entries;
 assert.equal(round[0].settings,'align:start');assert.equal(round[0].text,'Διορθωμένο');
 assert.equal(V.editCue(original,0,{start:3,end:2,text:'x'}),null);
 assert.equal(V.editCue(original,0,{start:1,end:2,text:'--> injected'}),null);
});

test('native control accepts only bounded fixed commands',()=>{
 const {normalizeCommand}=require('../native-host');
 assert.deepEqual(normalizeCommand('toggle'),{name:'toggle'});
 assert.deepEqual(normalizeCommand('seek',1500.4),{name:'seek',value:1500});
 assert.equal(normalizeCommand('seek',-1),null);assert.equal(normalizeCommand('volume',101),null);assert.equal(normalizeCommand('rate',Infinity),null);assert.equal(normalizeCommand('open','C:\\x'),null);
});

test('TTML simple media times reject unsupported frames and malformed units',()=>{assert.equal(V.ttmlSeconds('00:01:02.500'),62.5);assert.equal(V.ttmlSeconds('250ms'),.25);assert.equal(V.ttmlSeconds('1.5m'),90);assert.equal(V.ttmlSeconds('12f'),null);assert.equal(V.ttmlSeconds('00:00:99'),null);});


test('native stdout framing recovers after oversized lines and preserves subsequent acknowledgments',()=>{
 const {createLineFramer}=require('../native-host'),lines=[];
 const feed=createLineFramer(s=>lines.push(s));
 feed('{"event":"rea');feed('dy"}\r\n'+'x'.repeat(20000)+'\n{"event":"ack","id":1,"ok":true}\n');
 feed('x'.repeat(1025));feed('{"event":"ready"}\n');feed('{"event":"position"}\n');
 assert.deepEqual(lines,['{"event":"ready"}','{"event":"ack","id":1,"ok":true}','{"event":"position"}']);
 const burst='{}\n'.repeat(6000);feed(burst);assert.equal(lines.length,6003);
});


test('native subtitle delay is signed, bounded and rounded to milliseconds',()=>{
 const {normalizeCommand}=require('../native-host');
 assert.deepEqual(normalizeCommand('subtitle-delay',-750.4),{name:'subtitle-delay',value:-750});
 assert.deepEqual(normalizeCommand('subtitle-delay',7200000),{name:'subtitle-delay',value:7200000});
 assert.equal(normalizeCommand('subtitle-delay',-7200001),null);
 assert.equal(normalizeCommand('subtitle-delay',Infinity),null);
 assert.equal(normalizeCommand('subtitle-delay',undefined),null);
});


test('renderer cannot submit arbitrary native subtitle revision paths as commands',()=>{
 const {normalizeCommand,prepareSubtitle}=require('../native-host');
 assert.equal(normalizeCommand('subtitle-replace',1),null);
 assert.equal(normalizeCommand('subtitle-off'),null);
 assert.equal(prepareSubtitle('C:\\untrusted.srt'),null);
 assert.ok(prepareSubtitle('1\n00:00:01,000 --> 00:00:02,000\nΚαλημέρα'));
});


test('native Media Foundation engine still uses fixed bounded transport commands',()=>{
 const {normalizeCommand}=require('../native-host');
 assert.deepEqual(normalizeCommand('seek',1000),{name:'seek',value:1000});
 assert.equal(normalizeCommand('open','https://example.com'),null);
 assert.equal(normalizeCommand('rate',5),null);
});


test('safe subtitle sidecars use approved video stem and never overwrite original',async()=>{
 const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
 const {saveBesideVideo,website}=require('../subtitle-sidecar');
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'opsis-sidecar-'));
 try{
  const video=path.join(dir,'Episode.mkv');await fs.writeFile(video,'fixture');
  const source=require('../local-media-policy').localPath(video);
  const old=path.join(dir,'Episode.el.srt');await fs.writeFile(old,'original');
  const req={video,subtitle:{ext:'srt',text:'1\n00:00:01,000 --> 00:00:02,000\nΚαλημέρα',name:'../../bad.srt'},language:'el',extensions:new Set(['mkv']),approved:p=>p===source};
  const saved=await saveBesideVideo(req);assert.deepEqual(saved,{ok:true,name:'Episode.el.2.srt'});
  assert.equal(await fs.readFile(old,'utf8'),'original');assert.match(await fs.readFile(path.join(dir,saved.name),'utf8'),/Καλημέρα/);
  assert.equal((await saveBesideVideo({...req,approved:()=>false})).code,'video-not-approved');
  assert.equal((await saveBesideVideo({...req,subtitle:{ext:'srt',text:'<html>verify</html>'}})).code,'invalid-subtitle');
  assert.equal(website('subs4series'),'https://www.subs4series.com/');assert.equal(website('https://untrusted.example'),null);assert.equal(website('__proto__'),null);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});

test('provider refuses HTML challenges and respects rate limits without automatic retry',async()=>{
 const {createProvider,retrySeconds}=require('../subtitle-provider');let calls=0;
 const provider=createProvider({fetchImpl:async()=>{calls++;return new Response('<html>Verify</html>',{status:403,headers:{'content-type':'text/html','retry-after':'120'}});}});
 const req={query:'Example',language:'el',apiKey:'fixture'};
 const first=await provider.search(req);assert.equal(first.code,'provider-blocked');assert.equal(first.retryAfter,120);
 const second=await provider.search(req);assert.equal(second.code,'provider-cooldown');assert.equal(calls,1);
 assert.equal(retrySeconds('0'),30);assert.equal(retrySeconds('not-a-date'),60);
 const limited=createProvider({fetchImpl:async()=>new Response('quota',{status:429,headers:{'retry-after':'90'}})});
 assert.equal((await limited.search(req)).code,'quota');assert.equal((await limited.search(req)).code,'provider-cooldown');
});


test('episode and release ranking rejects explicit different episodes',()=>{
 const x=V.releaseInfo('Show.Name.S02E03.1080p.WEB-DL-GROUP.mkv');
 assert.equal(x.title,'Show Name');assert.equal(x.season,2);assert.equal(x.episode,3);assert.equal(x.source,'WEB-DL');
 assert.equal(V.releaseInfo('Show.2x03.HDTV.avi').episode,3);
 assert.equal(V.releaseInfo('Show.S02E03E04.mkv').season,null);
 assert.equal(V.releaseScore('Show.S02E03.mkv','Show.S02E04.srt'),-1000);
 assert.ok(V.releaseScore('Show.S02E03.1080p.WEB-DL-GROUP.mkv','Show.S02E03.1080p.WEB-DL-GROUP.srt')>V.releaseScore('Show.S02E03.1080p.WEB-DL-GROUP.mkv','Show.S02E03.HDTV.srt'));
});

test('ZIP subtitle import bounds decompression, skips traversal and never extracts files',()=>{
 const AdmZip=require('adm-zip'),{zipSubtitles}=require('../subtitle-archive');
 const text='1\n00:00:01,000 --> 00:00:02,000\nΚαλημέρα';
 const zip=new AdmZip();zip.addFile('nested/Show.S01E01.srt',Buffer.from(text));zip.addFile('other.exe',Buffer.from('ignored'));
 const data=zip.toBuffer();const out=zipSubtitles(data,b=>b.toString('utf8'));
 assert.equal(out.length,1);assert.equal(out[0].name,'Show.S01E01.srt');assert.match(out[0].text,/Καλημέρα/);
 const tooLarge=new AdmZip();tooLarge.addFile('large.srt',Buffer.alloc(5*1024*1024+1,65));
 assert.throws(()=>zipSubtitles(tooLarge.toBuffer(),b=>b.toString('utf8')));
 assert.throws(()=>zipSubtitles(Buffer.from('not zip'),b=>b.toString('utf8')));
 const damaged=Buffer.from(data);const central=damaged.indexOf(Buffer.from([0x50,0x4b,0x01,0x02]));damaged[central+16]^=1;
 assert.throws(()=>zipSubtitles(damaged,b=>b.toString('utf8')));
});

test('ZIP subtitle local and central metadata agree before decoding',()=>{
 const AdmZip=require('adm-zip'),{zipSubtitles}=require('../subtitle-archive');
 const zip=new AdmZip();zip.addFile('a.srt',Buffer.from('1\n00:00:01,000 --> 00:00:02,000\nHello'));
 const data=zip.toBuffer();
 for(const offset of [14,18,22]){
  const altered=Buffer.from(data);altered.writeUInt32LE((altered.readUInt32LE(offset)^1)>>>0,offset);
  let decodes=0;
  assert.throws(()=>zipSubtitles(altered,b=>{decodes++;return b.toString('utf8');}),/invalid-zip-metadata/);
  assert.equal(decodes,0);
 }
});

test('ZIP subtitle reader rejects duplicate central entries sharing a local record',()=>{
 const AdmZip=require('adm-zip'),{zipSubtitles}=require('../subtitle-archive');
 const zip=new AdmZip();zip.addFile('a.srt',Buffer.from('1\n00:00:01,000 --> 00:00:02,000\nHello'));
 const data=zip.toBuffer(),end=data.length-22,start=data.readUInt32LE(end+16);
 const central=data.subarray(start,end),eocd=Buffer.from(data.subarray(end));
 eocd.writeUInt16LE(2,8);eocd.writeUInt16LE(2,10);eocd.writeUInt32LE(central.length*2,12);
 const duplicate=Buffer.concat([data.subarray(0,start),central,central,eocd]);
 assert.throws(()=>zipSubtitles(duplicate,b=>b.toString('utf8')),/invalid-zip-overlap/);
});

test('ZIP subtitle data descriptors support both standard layouts and reject inconsistent sizes',()=>{
 const {zipSubtitles,crc32}=require('../subtitle-archive');
 const name=Buffer.from('a.srt'),payload=Buffer.from('1\n00:00:01,000 --> 00:00:02,000\nHello');
 for(const signed of [false,true]){
  const local=Buffer.alloc(30);local.writeUInt32LE(0x04034b50);local.writeUInt16LE(20,4);local.writeUInt16LE(8,6);local.writeUInt16LE(name.length,26);
  const descriptor=Buffer.alloc(signed?16:12),p=signed?4:0;
  if(signed)descriptor.writeUInt32LE(0x08074b50);
  descriptor.writeUInt32LE(crc32(payload),p);descriptor.writeUInt32LE(payload.length,p+4);descriptor.writeUInt32LE(payload.length,p+8);
  const central=Buffer.alloc(46);central.writeUInt32LE(0x02014b50);central.writeUInt16LE(20,4);central.writeUInt16LE(20,6);central.writeUInt16LE(8,8);
  central.writeUInt32LE(crc32(payload),16);central.writeUInt32LE(payload.length,20);central.writeUInt32LE(payload.length,24);central.writeUInt16LE(name.length,28);
  const eocd=Buffer.alloc(22);eocd.writeUInt32LE(0x06054b50);eocd.writeUInt16LE(1,8);eocd.writeUInt16LE(1,10);
  eocd.writeUInt32LE(central.length+name.length,12);eocd.writeUInt32LE(local.length+name.length+payload.length+descriptor.length,16);
  const build=()=>Buffer.concat([local,name,payload,descriptor,central,name,eocd]);
  assert.equal(zipSubtitles(build(),b=>b.toString('utf8')).length,1);
  descriptor.writeUInt32LE(payload.length+1,p+4);
  assert.throws(()=>zipSubtitles(build(),b=>b.toString('utf8')),/invalid-zip-descriptor/);
 }
});

test('OpenSubtitles sends explicit episode parameters and ranks matching releases',async()=>{
 const {createProvider}=require('../subtitle-provider');let params;
 const provider=createProvider({fetchImpl:async(url)=>{params=new URL(url).searchParams;return new Response(JSON.stringify({data:[
 {attributes:{language:'el',files:[{file_id:11,file_name:'Show.S02E04.srt'}]}},
 {attributes:{language:'el',files:[{file_id:12,file_name:'Show.S02E03.HDTV.srt'}],download_count:999}},
 {attributes:{language:'el',files:[{file_id:13,file_name:'Show.S02E03.WEB-DL-GROUP.srt'}],download_count:1}}
 ]}),{headers:{'content-type':'application/json'}});}});
 const result=await provider.search({query:'Show.S02E03.WEB-DL-GROUP',language:'el',apiKey:'fixture'});
 assert.equal(params.get('query'),'Show');assert.equal(params.get('season_number'),'2');assert.equal(params.get('episode_number'),'3');
 assert.deepEqual(result.items.map(x=>x.id),[13,12]);
});


test('duplicate sidecars are reused and synced variants do not overwrite originals',async()=>{
 const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
 const {saveBesideVideo}=require('../subtitle-sidecar'),{localPath}=require('../local-media-policy');
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'opsis-dedup-'));
 try{
  const video=path.join(dir,'Episode.mkv');await fs.writeFile(video,'fixture');const real=localPath(video);
  const req={video,subtitle:{ext:'srt',text:'1\n00:00:01,000 --> 00:00:02,000\nΓεια'},language:'el',extensions:new Set(['mkv']),approved:p=>p===real};
  const first=await saveBesideVideo(req);assert.equal(first.name,'Episode.el.srt');
  const again=await saveBesideVideo(req);assert.equal(again.reused,true);assert.equal(again.name,first.name);
  const synced=await saveBesideVideo({...req,synced:true});assert.equal(synced.name,'Episode.el.synced.srt');
  assert.equal((await saveBesideVideo({...req,synced:true})).reused,true);
  assert.equal((await fs.readdir(dir)).length,3);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});

test('playlist subtitle audit distinguishes Greek filename tags, unknown, missing and unapproved',async()=>{
 const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
 const {auditSubtitles}=require('../subtitle-sidecar'),{localPath}=require('../local-media-policy');
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'opsis-audit-'));
 try{
  const videos=['A','B','C','D','E'].map(n=>path.join(dir,n+'.mkv'));
  for(const file of videos)await fs.writeFile(file,'fixture');
  for(const n of ['A.el.srt','B.srt','C.en.srt','D.el.srt'])await fs.writeFile(path.join(dir,n),n.startsWith('D')?'':'fixture');
  const result=await auditSubtitles({videos,extensions:new Set(['mkv']),approved:p=>p!==localPath(videos[4])});
  assert.deepEqual(result.rows.map(r=>r.status),['greek','unknown','other-language','missing','not-approved']);
  assert.equal(result.truncated,false);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});


test('Greek script detection uses parsed dialogue and abstains on short or mixed text',()=>{
 const {detectGreekScript}=require('../subtitle-sidecar');
 const sub=text=>({ext:'srt',text:'1\n00:00:01,000 --> 00:00:03,000\n'+text});
 assert.equal(detectGreekScript(sub('Καλημέρα σας, σήμερα θα πάμε όλοι μαζί στην όμορφη πόλη.')),'greek');
 assert.equal(detectGreekScript(sub('This is a sufficiently long sentence with many letters and no Greek dialogue at all.')),'non-greek');
 assert.equal(detectGreekScript(sub('Γεια')),'unknown');
 assert.equal(detectGreekScript({ext:'srt',text:'<html>Καλημέρα σας</html>'}),'invalid');
});

test('MKV probe parses subtitle stream language metadata conservatively',()=>{
 const {parseTracks}=require('../subtitle-probe');
 assert.deepEqual(parseTracks(JSON.stringify({streams:[{index:2,codec_name:'subrip',tags:{language:'gre'}},{index:3,codec_name:'hdmv_pgs_subtitle',tags:{language:'eng'}},{index:4,codec_name:'ass'}]})),[{index:2,codec:'subrip',language:'el'},{index:3,codec:'hdmv_pgs_subtitle',language:'eng'},{index:4,codec:'ass',language:''}].map(x=>({...x,title:'',default:false,forced:false,hearingImpaired:false})));
 assert.deepEqual(parseTracks('{"streams":[]}'),[]);
 assert.equal(parseTracks('not json'),null);
 assert.equal(parseTracks('{"streams":[{"index":-1}]}'),null);
});

test('audit recognizes Greek text in unlabeled file and preserves embedded uncertainty',async()=>{
 const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
 const {auditSubtitles}=require('../subtitle-sidecar');
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'opsis-greek-audit-'));
 try{
  const videos=['A','B','C','D'].map(n=>path.join(dir,n+'.mkv'));
  for(const p of videos)await fs.writeFile(p,'fixture');
  await fs.writeFile(path.join(dir,'A.srt'),'1\n00:00:01,000 --> 00:00:02,000\nΚαλημέρα σας, σήμερα θα πάμε όλοι μαζί στην όμορφη πόλη.');
  await fs.writeFile(path.join(dir,'D.el.srt'),'1\n00:00:01,000 --> 00:00:02,000\nThis is a sufficiently long sentence with many letters and no Greek dialogue at all.');
  const result=await auditSubtitles({videos,extensions:new Set(['mkv']),approved:()=>true,decode:b=>b.toString('utf8'),embeddedProbe:async p=>path.basename(p)==='B.mkv'?[{language:'el'}]:path.basename(p)==='C.mkv'?null:[]});
  assert.deepEqual(result.rows.map(x=>x.status),['greek','embedded-greek','incomplete','unknown']);
  assert.equal(result.rows[0].evidence,'text-script');assert.equal(result.rows[3].evidence,'tag-text-conflict');
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});


test('SubDL individual subtitle links, episode and language checks, separate download credentials',async()=>{
 const {createSubdl,subdlLink}=require('../subtitle-subdl');
 assert.equal(subdlLink('//evil.example/subtitle/a/b'),null);assert.equal(subdlLink('/subtitle/a/../b'),null);
 const seen=[],file={name:'Show.S01E02.srt',format:'srt',size:100,season:1,episode:2,language:'EL',url:'/subtitle/abc/file123'};
 const client=createSubdl({fetchImpl:async(url,options)=>{seen.push({url,options});if(url.startsWith('https://api.subdl.com/'))return new Response(JSON.stringify({status:true,subtitles:[{unpack_files:[file,{...file,episode:3},{...file,language:'EN'},{...file,url:'https://evil.example/'}]}]}),{headers:{'content-type':'application/json'}});return new Response('1\n00:00:01,000 --> 00:00:02,000\nΚαλημέρα',{headers:{'content-type':'text/plain'}});}});
 const result=await client.search({query:'Show.S01E02',language:'el',apiKey:'fixture'});
 assert.equal(result.items.length,1);assert.equal(new URL(seen[0].url).searchParams.get('episode_number'),'2');
 await new Promise(r=>setTimeout(r,760));
 const out=await client.download(result.items[0].id);assert.equal(out.ok,true);assert.match(out.subtitle.text,/Καλημέρα/);
 assert.equal(seen[1].url,'https://dl.subdl.com/subtitle/abc/file123');assert.equal(seen[1].options.redirect,'error');
});

test('MKV extraction permits only explicit text subtitle codecs',()=>{
 const {canExtract}=require('../subtitle-probe');
 assert.equal(canExtract({index:2,codec:'subrip'}),true);
 assert.equal(canExtract({index:3,codec:'hdmv_pgs_subtitle'}),false);
 assert.equal(canExtract({index:3,codec:'dvd_subtitle'}),false);
 assert.equal(canExtract({index:-1,codec:'ass'}),false);
});


test('season plan selects same show and season and excludes multi-episode files',()=>{
 const {seasonPlan}=require('../subtitle-batch');
 const files=['Show.S01E03.mkv','Show.S01E01.mkv','Other.S01E01.mkv','Show.S02E01.mkv','Show.S01E02E03.mkv','Show.S01E01.mkv'];
 assert.deepEqual(seasonPlan(files,'Show.S01E03.mkv'),['Show.S01E01.mkv','Show.S01E03.mkv']);
 assert.deepEqual(seasonPlan(files,'Movie.mkv'),[]);
});
test('season batch skips existing and uncertain files, saves one exact hash only, stops at quota',async()=>{
 const {runSeasonBatch}=require('../subtitle-batch');
 const calls=[],files=['a','b','c','d','e','f'];
 const result=await runSeasonBatch({files,providerId:'opensubtitles',credentials:{apiKey:'fixture'},autoSave:true,hashEnabled:true,approved:()=>true,audit:async p=>p==='a'?'greek':p==='b'?'unknown':'missing',hash:async()=> '0123456789abcdef',sleep:async()=>{},
 provider:{search:async req=>{calls.push(['search',req.apiKey]);return {ok:true,items:[{id:1,language:'el',hashMatch:calls.length!==1,name:'candidate.srt'}]};},download:async()=>{calls.push(['download']);return {ok:true,language:'el',subtitle:{ext:'srt',text:'1\n00:00:01,000 --> 00:00:03,000\nΑυτό είναι ένα ελληνικό κείμενο υποτίτλων για δοκιμή.\n'},remaining:0};}},
 save:async()=>({ok:true,name:'saved.el.srt'})});
 assert.deepEqual(result.rows.map(r=>r.status),['already-present','local-review','review','saved']);
 assert.equal(result.stopped,'quota');assert.deepEqual(calls,[['search','fixture'],['search',undefined],['download']]);
});
test('season batch refuses mislabeled or unconfirmed Greek downloads even when hashes match',async()=>{
 const {runSeasonBatch}=require('../subtitle-batch');
 let saved=0;
 const greek='1\n00:00:01,000 --> 00:00:03,000\nΑυτό είναι ένα ελληνικό κείμενο υποτίτλων για δοκιμή.\n';
 for(const reply of [{language:'el',text:'1\n00:00:01,000 --> 00:00:03,000\nThis subtitle is not Greek and must not be automatically saved.\n'},{language:'en',text:greek},{text:greek}]){
  const result=await runSeasonBatch({files:['episode.mkv'],providerId:'opensubtitles',autoSave:true,hashEnabled:true,approved:()=>true,audit:async()=> 'missing',hash:async()=> '0123456789abcdef',sleep:async()=>{},provider:{search:async()=>({ok:true,items:[{id:1,language:'el',hashMatch:true}]}),download:async()=>({ok:true,language:reply.language,subtitle:{ext:'srt',text:reply.text},remaining:0})},save:async()=>{saved++;return {ok:true};}});
  assert.equal(result.rows[0].status,'local-review');assert.equal(result.rows[0].code,'language-not-confirmed');assert.equal(result.stopped,'quota');
 }
 assert.equal(saved,0);
});
test('season batch respects cancellation and never auto-downloads SubDL or ambiguous hash results',async()=>{
 const {runSeasonBatch}=require('../subtitle-batch');
 let cancelled=false,downloads=0;
 const base={files:['a','b'],providerId:'subdl',autoSave:true,hashEnabled:true,approved:()=>true,audit:async()=> 'missing',hash:async()=> '0123456789abcdef',sleep:async()=>{},provider:{search:async()=>({ok:true,items:[{id:1,language:'el',hashMatch:true,name:'a.srt'}]}),download:async()=>{downloads++;return {ok:true};}},save:async()=>({ok:true})};
 const first=await runSeasonBatch({...base,cancelled:()=>cancelled,progress:()=>{cancelled=true;}});
 assert.equal(first.rows[0].status,'review');assert.equal(first.stopped,'cancelled');assert.equal(downloads,0);
 const second=await runSeasonBatch({...base,providerId:'opensubtitles',provider:{...base.provider,search:async()=>({ok:true,items:[{id:1,language:'el',hashMatch:true},{id:2,language:'el',hashMatch:true}]})}});
 assert.deepEqual(second.rows.map(r=>r.status),['review','review']);assert.equal(downloads,0);
});


test('combined provider results preserve provider identity, independent keys and partial failures',async()=>{
 const {searchProviders}=require('../subtitle-multi');
 const calls=[];
 const reply=await searchProviders({query:'Show.S01E01',language:'el',moviehash:'abcd',credentials:{openKey:'open',subdlKey:'sub',username:'u',password:'p'},providers:{
  opensubtitles:{search:async req=>{calls.push(req);return {ok:true,items:[{id:1,language:'el',hashMatch:true,name:'open.srt'}]};}},
  subdl:{search:async req=>{calls.push(req);return {ok:true,items:[{id:1,language:'el',name:'sub.srt'}]};}}
 }});
 assert.deepEqual(reply.items.map(x=>[x.provider,x.id]),[['opensubtitles',1],['subdl',1]]);
 assert.equal(calls[0].apiKey,'open');assert.equal(calls[1].apiKey,'sub');assert.equal(calls[1].moviehash,undefined);assert.equal(calls[1].password,undefined);
 const partial=await searchProviders({query:'Show',language:'el',providers:{opensubtitles:{search:async()=>({ok:false,code:'quota'})},subdl:{search:async()=>({ok:true,items:[]})}}});
 assert.equal(partial.ok,true);assert.equal(partial.statuses[0].code,'quota');
});
test('season pages cover later episodes without repeating the first ten',()=>{
 const {seasonPage}=require('../subtitle-batch');const files=Array.from({length:23},(_,i)=>'episode-'+i);
 assert.equal(seasonPage(files,0).next,10);
 assert.deepEqual(seasonPage(files,20),{files:files.slice(20),offset:20,total:23,next:null});
 assert.equal(seasonPage(files,23),null);assert.equal(seasonPage(files,-1),null);
});
test('OpenSubtitles fallback title search cannot confer an exact hash match',async()=>{
 const {createProvider}=require('../subtitle-provider');let calls=0;
 const provider=createProvider({fetchImpl:async()=>new Response(JSON.stringify({data:++calls===1?[]:[{attributes:{language:'el',moviehash_match:true,files:[{file_id:123,file_name:'Show.S01E01.srt'}]}}]}),{headers:{'content-type':'application/json'}})});
 const result=await provider.search({query:'Show.S01E01',language:'el',moviehash:'0123456789abcdef',apiKey:'fixture'});
 assert.equal(result.items[0].hashMatch,false);assert.equal(calls,2);
});


test('RAR listing accepts only bounded literal subtitle members and rejects encrypted, duplicate and oversized entries',()=>{
 const {parseListing,signature}=require('../subtitle-rar');
 const block=(name,size=80,extra='')=>'Path = '+name+'\nSize = '+size+'\nEncrypted = -\nCRC = 1234ABCD\nAttributes = A'+extra;
 const good=parseListing(block('nested\\Show.S01E01.srt')+'\n\n'+block('ignored.exe'));
 assert.equal(good.length,1);assert.equal(good[0].name,'Show.S01E01.srt');
 assert.deepEqual(parseListing(block('../bad.srt')+'\n\n'+block('@list.srt')),[]);
 assert.equal(parseListing(block('a.srt')+'\n\n'+block('A.srt')),null);
 assert.equal(parseListing(block('a.srt',5*1024*1024+1)),null);
 assert.equal(parseListing(block('a.srt').replace('Encrypted = -','Encrypted = +')),null);
 assert.deepEqual(parseListing(block('a.srt',80,'\nSymbolic Link = target')),[]);
 assert.equal(signature(Buffer.from('526172211a0700','hex')),true);
 assert.equal(signature(Buffer.from('526172211a070100','hex')),true);
 assert.equal(signature(Buffer.from('504b0304','hex')),false);
});


test('embedded viewport accepts only bounded normalized rectangles and dedicated IPC',()=>{
 const {normalizeViewport,normalizeCommand}=require('../native-host');
 assert.equal(normalizeViewport(null),0);
 assert.equal(normalizeViewport({x:100,y:100,w:500,h:500}),((100*1024+100)*1024+500)*1024+500);
 for(const rect of [{x:-1,y:0,w:1,h:1},{x:900,y:0,w:101,h:1},{x:0,y:0,w:0,h:1},{x:0,y:0,w:1.5,h:1},{x:0,y:0,w:1000,h:1001},{}])assert.equal(normalizeViewport(rect),null);
 assert.equal(normalizeCommand('viewport',1),null);
});


test('decoder policy accepts only named LibVLC modes, never arbitrary arguments',()=>{
 const {decoderMode,gpuSummary}=require('../gpu-diagnostics');
 for(const mode of ['auto','d3d11va','dxva2','none'])assert.equal(decoderMode(mode),mode);
 assert.equal(decoderMode('--sout=file'),null);assert.equal(decoderMode(null),null);
 const summary=gpuSummary({video_decode:'enabled',arbitrary:'secret'},{gpuDevice:[{active:true,deviceId:123,deviceString:'Adapter',driverVersion:'1.2',extra:'private'}]});
 assert.deepEqual(summary,{features:{video_decode:'enabled'},devices:[{active:true,deviceId:123,deviceString:'Adapter',driverVersion:'1.2'}]});
 assert.equal(Object.hasOwn(summary,'hardwareActive'),false);
});


test('resume checkpoints suppress small periodic changes and save explicit pause/close',()=>{
 const {resumeUpdate}=V;
 assert.equal(resumeUpdate({clip:20000},'clip',25000,100000),null);
 assert.deepEqual(resumeUpdate({clip:20000},'clip',25000,100000,true),{clip:25000});
 assert.deepEqual(resumeUpdate({clip:20000},'clip',35000,100000),{clip:35000});
 assert.deepEqual(resumeUpdate({clip:20000},'clip',95000,100000),{});
 assert.equal(resumeUpdate({},'clip',0,100000),null);
});
test('long subtitle stems no longer alias distinct videos',()=>{
 const {sidecarStem,classifyName}=require('../subtitle-sidecar');
 const a='x'.repeat(220)+'a.mkv',b='x'.repeat(220)+'b.mkv';
 const sa=sidecarStem(a),sb=sidecarStem(b);
 assert.notEqual(sa,sb);assert.ok(Buffer.byteLength(sa)<=200);
 assert.equal(classifyName(a,sa+'.el.srt'),'greek');
 assert.equal(classifyName(b,sa+'.el.srt'),null);
});
test('resource snapshot excludes extra fields and distinguishes missing measurements',()=>{
 const {summarizeMetrics}=require('../resource-diagnostics');
 const out=summarizeMetrics([{pid:12,type:'Browser',cpu:{percentCPUUsage:2.345},memory:{workingSetSize:1024,peakWorkingSetSize:2048},extra:'private'},{pid:0}]);
 assert.deepEqual(out,{rows:[{pid:12,type:'Browser',cpuPercent:2.35,workingSetKiB:1024,peakWorkingSetKiB:2048}],workingSetKiB:1024});
 assert.equal(summarizeMetrics([{pid:1}]).workingSetKiB,null);
});


test('audio endpoint report is read-only, bounded and excludes raw device IDs',()=>{
 const {parseAudioEndpoints}=require('../native-host');
 const row={name:'Speakers',state:1,console:true,multimedia:true,communications:false,id:'secret'};
 const r=parseAudioEndpoints(JSON.stringify({ok:true,rows:[row],partial:false,rolesKnown:[true,true,true]}));
 assert.deepEqual(r,{rows:[{name:'Speakers',state:1,console:true,multimedia:true,communications:false}],partial:false,rolesKnown:[true,true,true]});
 assert.equal(parseAudioEndpoints(JSON.stringify({ok:true,rows:[{...row,state:99}],rolesKnown:[true,true,true]})),null);
 assert.equal(parseAudioEndpoints(JSON.stringify({ok:true,rows:Array(65).fill(row),rolesKnown:[true,true,true]})),null);
 assert.equal(parseAudioEndpoints('invalid'),null);
});


test('underscore-separated releases are scored by resolution and source',()=>{
 const r=V.releaseInfo('Show_S02E03_1080p_WEB_DL-GROUP.mkv');
 assert.equal(r.source,'WEB-DL');assert.equal(r.resolution,'1080p');
 assert.equal(r.season,2);assert.equal(r.episode,3);
});
test('resume map preserves a literal prototype-named key without altering prototype',()=>{
 const r=V.resumeUpdate({},'__proto__',20000,100000,true);
 assert.equal(Object.getPrototypeOf(r),Object.prototype);
 assert.equal(Object.hasOwn(r,'__proto__'),true);assert.equal(r.__proto__,20000);
});
test('concurrent sidecar saves never overwrite or leave staging files',async()=>{
 const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
 const {saveBesideVideo}=require('../subtitle-sidecar');
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'opsis-sidecar-race-'));
 try{
  const video=path.join(dir,'Episode.mkv');await fs.writeFile(video,'fixture');
  const req={video,subtitle:{ext:'srt',text:'1\n00:00:01,000 --> 00:00:02,000\nΚαλημέρα'},language:'el',extensions:new Set(['mkv']),approved:()=>true};
  const results=await Promise.all([saveBesideVideo(req),saveBesideVideo(req)]);
  assert.ok(results.every(x=>x.ok),JSON.stringify(results));assert.equal(results[0].name,results[1].name);
  assert.deepEqual((await fs.readdir(dir)).sort(),['Episode.el.srt','Episode.mkv']);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});


test('generated RAR fixture has CRC-protected headers and expected member data',()=>{
 const {storedRar}=require('./rar-fixture'),{signature}=require('../subtitle-rar'),{crc32}=require('../subtitle-archive');
 const data=Buffer.from('hello'),archive=storedRar([{name:'a.srt',data}]);
 assert.ok(signature(archive));
 let offset=7;
 for(const type of [0x73,0x74,0x7b]){
  const size=archive.readUInt16LE(offset+5);
  assert.equal(archive[offset+2],type);
  assert.equal(archive.readUInt16LE(offset),crc32(archive.subarray(offset+2,offset+size))&65535);
  offset+=size;if(type===0x74){assert.deepEqual(archive.subarray(offset,offset+data.length),data);offset+=data.length;}
 }
 assert.equal(offset,archive.length);
});


test('RAR technical listing preserves blank trailing field values and CRLF',()=>{
 const {parseListing}=require('../subtitle-rar');
 const row='Path = episode.el.srt\r\nSize = 80\r\nEncrypted = -\r\nCRC = 1234ABCD\r\nCharacteristics = \r\n';
 assert.equal(parseListing(row)?.[0]?.name,'episode.el.srt');
 assert.equal(parseListing('\r\n'+row+'\r\n')?.length,1);
 assert.equal(parseListing(row.replace('Encrypted = -','Encrypted = +')),null);
 assert.equal(parseListing(row.replace('Characteristics = ','Malformed')),null);
});

test('resource aggregates distinguish missing values and summarize measured samples',()=>{const {aggregateSamples}=require('../resource-diagnostics');assert.deepEqual(aggregateSamples([{rows:[{cpuPercent:2},{cpuPercent:3}],workingSetKiB:100},{rows:[{cpuPercent:7}],workingSetKiB:200}]),{samples:2,workingSetKiBMean:150,workingSetKiBMax:200,cpuPercentMean:6,cpuPercentMax:7});assert.equal(aggregateSamples([{rows:[{cpuPercent:null}],workingSetKiB:null}]).cpuPercentMean,null);});


test('native stop awaits actual child close instead of kill request',async()=>{
 const {stopChildAndWait}=require('../native-host');
 const {spawn}=require('node:child_process');
 const child=spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{stdio:'ignore',windowsHide:true});
 let closed=false;
 child.once('close',()=>{closed=true;});
 try{const stop=stopChildAndWait(child,5000);assert.equal(closed,false);assert.equal(await stop,true);assert.equal(closed,true);}
 finally{if(!closed)child.kill();}
});
test('native stop timeout is not a successful acknowledgement and removes listener',async()=>{
 const {stopChildAndWait}=require('../native-host');
 const {EventEmitter}=require('node:events');
 const child=new EventEmitter();let kills=0;child.kill=()=>{kills++;return true;};
 assert.equal(await stopChildAndWait(child,15),false);assert.equal(kills,1);assert.equal(child.listenerCount('close'),0);
});


test('private bytes diagnostics preserve missing and zero values',()=>{
 const {privateBytesKiB}=require('../resource-diagnostics');
 assert.equal(privateBytesKiB([{pid:1,memory:{privateBytes:0}},{pid:2,memory:{privateBytes:2048}}]),2048);
 assert.equal(privateBytesKiB([{pid:1,memory:{workingSetSize:10}}]),null);
 assert.equal(privateBytesKiB([]),null);
 assert.equal(privateBytesKiB([{pid:1,memory:{privateBytes:-1}}]),null);
});
test('resource trend requires enough samples and uses robust window medians',()=>{
 const {resourceTrend}=require('../resource-diagnostics');
 assert.equal(resourceTrend([{x:1},{x:2}], 'x').delta,null);
 assert.deepEqual(resourceTrend([1,2,100,4,5,6,7,8,9,10,11,1000].map(x=>({x})), 'x'),{samples:12,early:2,late:11,delta:9});
 assert.equal(resourceTrend(Array.from({length:12},()=>({x:null})), 'x').samples,0);
});

test('subtitle language preferences validate and preserve requested priority',()=>{assert.deepEqual(V.subtitleLanguages(['fr','el','fr','invalid']),['fr','el']);assert.deepEqual(V.subtitleLanguages(null),['el','en']);assert.equal(V.preferredSubtitle([{name:'film.el.srt'},{name:'film.fr.srt'}],['fr','el']),1);});


test('streamed subtitle audio activity matches whole PCM across odd chunk boundaries',()=>{
 const A=require('../subtitle-autosync'),b=Buffer.alloc(16000*15);
 for(let i=8000*2;i<8000*6;i++)b.writeInt16LE(i%2?10000:-10000,i*2);
 const whole=A.activityFromPcm(b),stream=A.createActivityAccumulator();
 for(let i=0;i<b.length;i+=1001)stream.add(b.subarray(i,i+1001));
 assert.deepEqual(stream.finish(),whole);assert.ok(stream.diagnostics().retainedBytes<150000);assert.equal(stream.diagnostics().bytes,b.length);
 assert.throws(()=>A.createActivityAccumulator(1600).add(Buffer.alloc(1601)),/audio-limit/);
});
test('subtitle activity estimation honours cancellation during scoring',()=>{
 const A=require('../subtitle-autosync'),activity=Uint8Array.from({length:650},(_,i)=>i%20<7?1:0),cues=Array.from({length:10},(_,i)=>({start:i*4,end:i*4+1}));
 assert.deepEqual(A.estimate(activity,cues,{cancelled:()=>true}),{ok:false,code:'cancelled'});
});


test('seek input and remaining display reject invalid times and handle live duration',()=>{assert.equal(V.parseSeekTime('1:02:03.250'),3723.25);assert.equal(V.parseSeekTime('90'),90);assert.equal(V.parseSeekTime('2:15,5'),135.5);for(const x of ['','-1','1:60','1e3','1:2','9999999',null])assert.equal(V.parseSeekTime(x),null);assert.equal(V.displayTime(20,100,true),'-1:20 / 1:40');assert.equal(V.displayTime(20,Infinity,true),'0:20 / LIVE');});


test('video playlist reorder preserves exact active duplicate occurrence',()=>{const a=['C:/z.mp4','C:/a.mp4','C:/z.mp4'];const sorted=V.reorderPlaylist(a,2,'title');assert.deepEqual(sorted,{items:[a[1],a[0],a[2]],selected:2});assert.deepEqual(V.reorderPlaylist(a,2,'move',2,0),{items:[a[2],a[0],a[1]],selected:0});assert.deepEqual(a,['C:/z.mp4','C:/a.mp4','C:/z.mp4']);});
test('M3U export preserves Unicode and rejects injected entries',()=>{const M=require('../m3u');const items=['C:/Μουσική/α.mp3','https://example.com/film.mp4'];assert.deepEqual(M.parseM3u(M.serializeM3u(items),'C:/').items,items);for(const bad of ['C:/a.mp4\n#EXTINF:0,b','\\\\server\\file.mp4','file:///C:/x.mp4'])assert.throws(()=>M.serializeM3u([bad]));});


test('clipboard URL only accepts HTTP(S), without userinfo or multiline injection',()=>{assert.equal(V.clipboardUrl(' https://example.com/a.mp4 '),'https://example.com/a.mp4');for(const u of ['file:///C:/x','https://user:pass@example.com/x','https://x.test/\nabc','javascript:alert(1)'])assert.equal(V.clipboardUrl(u),null);});
test('MKV chapter parser bounds and sanitizes data',()=>{const {parseChapters}=require('../subtitle-probe');assert.deepEqual(parseChapters(JSON.stringify({chapters:[{start_time:'2',end_time:'4',tags:{title:'B'}},{start_time:'0',end_time:'2',tags:{title:'A'}}]})),[{start:0,end:2,title:'A'},{start:2,end:4,title:'B'}]);assert.equal(parseChapters('{"chapters":[{"start_time":"-1","end_time":"4"}]}'),null);assert.equal(parseChapters('{"chapters":[{"start_time":null,"end_time":"4"}]}'),null);});
test('video zoom is bounded and does not change neutral picture',()=>{assert.equal(V.pictureCss({zoom:9},800,450).transform,'scale(2)');assert.equal(V.pictureCss({zoom:1},800,450).transform,'');});


test('moving an inactive playlist occurrence preserves active identity and duplicate positions',()=>{const a=['a.mp4','b.mp4','a.mp4','c.mp4'];assert.deepEqual(V.reorderPlaylist(a,2,'move',0,3),{items:['b.mp4','a.mp4','c.mp4','a.mp4'],selected:1});assert.deepEqual(V.reorderPlaylist(a,2,'move',3,0),{items:['c.mp4','a.mp4','b.mp4','a.mp4'],selected:3});assert.deepEqual(V.reorderPlaylist(a,2,'move',0,4),{items:a,selected:2});assert.deepEqual(V.reorderPlaylist(a,-1,'move',0,3),{items:['b.mp4','a.mp4','c.mp4','a.mp4'],selected:-1});});


test('A-B transfer requires a finite complete local timeline range',()=>{assert.deepEqual(V.exportAB({stage:'loop',a:1.12345,b:3.45678},10),{start:1.123,end:3.457});for(const state of [{stage:'a',a:1,b:3},{stage:'loop',a:-1,b:3},{stage:'loop',a:1,b:11},{stage:'loop',a:1,b:1.1},{stage:'loop',a:NaN,b:3}])assert.equal(V.exportAB(state,10),null);assert.equal(V.exportAB({stage:'loop',a:1,b:3},Infinity),null);});


test('video sleep accepts whole minutes including cancel, rejects invalid and over-limit input',()=>{
 for(const [input,expected] of [['0',0],['1',1],[' 15 ',15],['480',480],['481',null],['-1',null],['1.5',null],['1e2',null],['\\d',null],['',null],[null,null],[15,null]])assert.equal(V.videoSleepMinutes(input),expected);
});


test('stream retry is finite and rejects invalid URL admission',()=>{assert.deepEqual([0,1,2,3,-1,1.5].map(V.streamRetryDelay),[2000,5000,10000,null,null,null]);assert.equal(V.playable('https://example.test/clip.mp4'),true);for(const p of ['https://user:pass@example.test/a.mp4','http://','https://x.test/a\n.mp4'])assert.equal(V.playable(p),false);});

test('native keyboard commands use existing bounded command contract',()=>{
 const status={positionMs:20000,durationMs:60000,volume:98};
 assert.deepEqual(V.nativeShortcut('ArrowRight',status,true),{name:'seek',value:50000});
 assert.deepEqual(V.nativeShortcut('ArrowLeft',status,true),{name:'seek',value:0});
 assert.deepEqual(V.nativeShortcut('End',status),{name:'seek',value:59900});
 assert.deepEqual(V.nativeShortcut('Home',status),{name:'seek',value:0});
 assert.deepEqual(V.nativeShortcut('ArrowUp',status),{name:'volume',value:100});
 assert.deepEqual(V.nativeShortcut('m',{}),{name:'mute'});
 assert.equal(V.nativeShortcut('End',{durationMs:0}),null);
 assert.equal(V.nativeShortcut('f',status),null);
});


test('native initial audio state is bounded and zero is silent',()=>{
 const {normalizeInitialAudio}=require('../native-host');
 assert.deepEqual(normalizeInitialAudio(null),{volume:75,muted:false});
 assert.deepEqual(normalizeInitialAudio({volume:37,muted:true}),{volume:37,muted:true});
 assert.deepEqual(normalizeInitialAudio({volume:0,muted:false}),{volume:0,muted:true});
 for(const value of [{volume:-1,muted:false},{volume:101,muted:false},{volume:1.5,muted:false},{volume:50,muted:0},[],true])assert.equal(normalizeInitialAudio(value),null);
});


test('native video audio actions use bounded integer values and cannot omit the payload',()=>{
 const {normalizeCommand}=require('../native-host');
 assert.deepEqual(normalizeCommand('audio-level',0),{name:'audio-level',value:0});
 assert.deepEqual(normalizeCommand('audio-toggle',37),{name:'audio-toggle',value:37});
 for(const name of ['audio-level','audio-toggle'])for(const x of [undefined,NaN,Infinity,-1,101,12.5,'37'])assert.equal(normalizeCommand(name,x),null);
 assert.equal(normalizeCommand('audio-toggle',0),null);
});


test('audio decode diagnosis distinguishes silence, unsupported stream and failed probe',()=>{
 assert.equal(V.audioDecodeState(128,{audio:[]}), 'decoded');
 assert.equal(V.audioDecodeState(0,{video:{codec:'h264'},audio:[]}), 'no-stream');
 assert.equal(V.audioDecodeState(0,{video:{codec:'h264'},audio:[{codec:'ac3'}]}), 'missing-decode');
 assert.equal(V.audioDecodeState(0,{audio:[]}), 'unknown');
 assert.equal(V.audioDecodeState(0,null), 'unknown');
 assert.equal(V.audioDecodeState(undefined,{audio:[{}]}), 'unknown');
});


test('LibVLC output selection is restricted to fixed upstream modules and unknown native volume is not zero',()=>{
 const {nativeAudioOutput,parseHostEvent}=require('../native-host');
 for(const name of ['auto','mmdevice','directsound','waveout'])assert.equal(nativeAudioOutput(name),name);
 for(const value of [null,undefined,'dummy','afile','--aout=waveout','AUTO','https://example.test',{},[]])assert.equal(nativeAudioOutput(value),null);
 assert.equal(parseHostEvent(JSON.stringify({event:'position',volume:-1,positionMs:1,durationMs:500})).volume,null);
 assert.equal(parseHostEvent(JSON.stringify({event:'position',volume:0,positionMs:1,durationMs:500})).volume,0);
});


test('native audio sync is signed bounded milliseconds and reads actual host state',()=>{
 const {normalizeCommand,parseHostEvent}=require('../native-host');
 for(const value of [-10000,-150,0,250,10000])assert.deepEqual(normalizeCommand('audio-delay',value),{name:'audio-delay',value});
 for(const value of [-10001,10001,.5,NaN,Infinity,'0',undefined])assert.equal(normalizeCommand('audio-delay',value),null);
 assert.equal(parseHostEvent(JSON.stringify({event:'position',audioDelayMs:-150})).audioDelayMs,-150);
 assert.equal(parseHostEvent(JSON.stringify({event:'position',audioDelayMs:10001})).audioDelayMs,undefined);
});


test('native picture adjustment uses a single bounded validated command',()=>{
 const {normalizeCommand}=require('../native-host');
 const p={brightness:120,contrast:110,saturation:90};const value=V.packPictureAdjust(p);
 assert.equal(value,120*65536+110*256+90);assert.deepEqual(V.unpackPictureAdjust(value),p);
 assert.deepEqual(normalizeCommand('picture-adjust',value),{name:'picture-adjust',value});
 for(const bad of [0,-1,0x1000000,151*65536+100*256+100,100*65536+100*256+201,value+.5,'123'])assert.equal(normalizeCommand('picture-adjust',bad),null);
 assert.equal(V.packPictureAdjust({...p,brightness:49}),null);
});


test('native external fullscreen uses a fixed command and actual boolean host status',()=>{
 const {normalizeCommand,parseHostEvent}=require('../native-host');
 assert.deepEqual(normalizeCommand('fullscreen-toggle'),{name:'fullscreen-toggle'});
 assert.equal(parseHostEvent(JSON.stringify({event:'position',fullscreen:true})).fullscreen,true);
 assert.equal(parseHostEvent(JSON.stringify({event:'position',fullscreen:false})).fullscreen,false);
 assert.equal(parseHostEvent(JSON.stringify({event:'position',fullscreen:'true'})).fullscreen,undefined);
});


test('native audio track protocol uses bounded real IDs and untrusted plain labels',()=>{
 const {normalizeCommand,parseHostEvent,createLineFramer}=require('../native-host');
 for(const id of [0,3,2147483647])assert.deepEqual(normalizeCommand('audio-track',id),{name:'audio-track',value:id});
 for(const id of [-1,2147483648,1.5,NaN,'2',undefined])assert.equal(normalizeCommand('audio-track',id),null);
 const row={id:3,name:'Ελληνικά <b>'};const event={event:'position',audioTracks:[row],audioTrack:3,audioTracksTruncated:false};
 assert.deepEqual(parseHostEvent(JSON.stringify(event)).audioTracks,[row]);
 assert.equal(parseHostEvent(JSON.stringify(event)).audioTrack,3);
 for(const rows of [[row,row],[{id:-1,name:'bad'}],[{id:1,name:'a'.repeat(49)}],Array.from({length:17},(_,id)=>({id,name:'x'}))])assert.equal(parseHostEvent(JSON.stringify({...event,audioTracks:rows})).audioTracks,undefined);
 assert.equal(parseHostEvent(JSON.stringify({...event,audioTrack:'3'})).audioTrack,undefined);
 const frames=[];const feed=createLineFramer(line=>frames.push(line),8192);
 const line=JSON.stringify({...event,audioTracks:Array.from({length:16},(_,id)=>({id,name:'α'.repeat(48)}))});
 feed(line+'\n');feed('x'.repeat(8193)+'\n');feed(JSON.stringify(event)+'\n');assert.equal(frames.length,2);
});


test('native initial audio state exposes only actual known protocol statuses',()=>{
 const {parseHostEvent}=require('../native-host');
 for(const state of ['pending','verified','unconfirmed','no-selected-track','user-override'])assert.equal(parseHostEvent(JSON.stringify({event:'position',initialAudioState:state})).initialAudioState,state);
 for(const state of ['success','fake',true,null,{}])assert.equal(parseHostEvent(JSON.stringify({event:'position',initialAudioState:state})).initialAudioState,undefined);
});


test('native snapshot accepts only bounded complete PNG and internal commands cannot be sent directly',()=>{
 const {validSnapshotPng,normalizeCommand}=require('../native-host');
 const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64');
 assert.equal(validSnapshotPng(png),true);
 assert.equal(validSnapshotPng(png.subarray(0,png.length-1)),false);
 const oversized=Buffer.from(png);oversized.writeUInt32BE(100000,16);assert.equal(validSnapshotPng(oversized),false);
 const total=Buffer.from(png);total.writeUInt32BE(5000,16);total.writeUInt32BE(4000,20);assert.equal(validSnapshotPng(total),false);
 const tall=Buffer.from(png);tall.writeUInt32BE(16385,20);assert.equal(validSnapshotPng(tall),false);
 const zero=Buffer.from(png);zero.writeUInt32BE(0,20);assert.equal(validSnapshotPng(zero),false);
 assert.equal(validSnapshotPng(Buffer.from('not PNG')),false);
 assert.equal(normalizeCommand('snapshot',1),null);
});


test('native next frame is a fixed command and actual statistics are bounded',()=>{
 const {normalizeCommand,parseHostEvent}=require('../native-host');
 assert.deepEqual(normalizeCommand('frame-next'),{name:'frame-next'});
 assert.equal(normalizeCommand('frame-prev'),null);
 const stats={decodedVideo:50,displayedPictures:47,lostPictures:3,decodedAudio:60,playedAudioBuffers:59,lostAudioBuffers:1};
 const parse=s=>parseHostEvent(JSON.stringify({event:'position',playbackStats:s})).playbackStats;
 assert.deepEqual(parse(stats),stats);assert.equal(parse({...stats,playedAudioBuffers:-1}),undefined);assert.equal(parse({...stats,displayedPictures:1.5}),undefined);assert.equal(parse({...stats,decodedVideo:2147483648}),undefined);assert.equal(parse({}),undefined);
});


test('native view presets share a strict mapping without arbitrary crop or ratio strings',()=>{
 const {normalizeCommand}=require('../native-host');
 assert.equal(V.nativeViews.length,10);assert.equal(V.nativeViewCode('contain'),0);assert.equal(V.nativeViewCode('aspect-4-3'),1);assert.equal(V.nativeViewCode('crop-16-9'),5);assert.equal(V.nativeViewCode('scale-150'),8);
 for(const v of ['cover','fill','100:1','__proto__',null])assert.equal(V.nativeViewCode(v),null);
 for(let i=0;i<10;i++)assert.deepEqual(normalizeCommand('picture-view',i),{name:'picture-view',value:i});
 for(const v of [-1,10,1.5,'1',NaN,Infinity])assert.equal(normalizeCommand('picture-view',v),null);
});


test('native subtitle planning retries unaccepted tracks and preserves clipped-cue replacement',()=>{
 const track={},base={track,text:'one',scale:1,fps:0,delay:0,transferred:true,accepted:true,requested:0};
 assert.deepEqual(V.nativeSubtitlePlan(base,{...base}),{kind:'unchanged'});
 assert.deepEqual(V.nativeSubtitlePlan(base,{...base,delay:1.25}),{kind:'offset',delta:1250});
 assert.deepEqual(V.nativeSubtitlePlan(base,{...base,delay:-1}),{kind:'replace'});
 const clipped={...base,delay:-20,transferred:false,clipped:true,accepted:true};
 assert.deepEqual(V.nativeSubtitlePlan(clipped,{...clipped}),{kind:'unchanged'});
 assert.deepEqual(V.nativeSubtitlePlan(clipped,{...clipped,delay:0}),{kind:'replace'});
 assert.deepEqual(V.nativeSubtitlePlan({...base,accepted:false},{...base}),{kind:'replace'});
 assert.deepEqual(V.nativeSubtitlePlan({...base,delay:-1},{...base,delay:0}),{kind:'replace'});
 assert.deepEqual(V.nativeSubtitlePlan(base,{...base,scale:1.01}),{kind:'replace'});
 assert.deepEqual(V.nativeSubtitlePlan(base,{...base,track:undefined,text:undefined}),{kind:'replace'});
 assert.equal(V.sameNativeSubtitle(null,base),false);
});
test('interrupted native queue invalidates optimistic subtitle and view selections',()=>{
 const marker={commands:[{name:'picture-view',value:5},{name:'subtitle-sync'}],subtitle:{accepted:true},subtitleDesired:{delay:2},nativeView:'crop-16-9',nativeViewAccepted:'aspect-4-3'};
 assert.equal(V.nativeQueueLost(marker),'aspect-4-3');assert.deepEqual(marker.commands,[]);assert.equal(marker.subtitleDesired,null);assert.equal(marker.subtitle.accepted,false);assert.equal(marker.nativeView,'aspect-4-3');
 const empty={commands:[]};assert.equal(V.nativeQueueLost(empty),'contain');
});


test('completion policy shares stop-after, repeat and playlist advance across players',()=>{
 assert.deepEqual(V.playbackEndDecision('file',1,3,true),{action:'stop',consumeStopAfter:true});
 assert.deepEqual(V.playbackEndDecision('file',1,3,false),{action:'replay',consumeStopAfter:false});
 assert.deepEqual(V.playbackEndDecision('list',2,3,false),{action:'advance',index:0,consumeStopAfter:false});
 assert.deepEqual(V.playbackEndDecision('off',0,3,false),{action:'advance',index:1,consumeStopAfter:false});
 assert.deepEqual(V.playbackEndDecision('off',2,3,false),{action:'stop',consumeStopAfter:false});
 assert.deepEqual(V.playbackEndDecision('shuffle',0,1,false),{action:'replay',consumeStopAfter:false});
 assert.equal(V.playbackEndDecision('file',-1,3,false).action,'stop');
});
test('native completion status is a strict boolean, never inferred from pause or position',()=>{
 const {parseHostEvent}=require('../native-host');
 const parse=extra=>parseHostEvent(JSON.stringify({event:'position',positionMs:5000,durationMs:5000,playing:false,...extra}));
 assert.equal(parse({}).ended,undefined);assert.equal(parse({ended:false}).ended,false);assert.equal(parse({ended:true}).ended,true);
 for(const ended of ['true',1,null,{}])assert.equal(parse({ended}).ended,undefined);
});


test('subtitle editor source caches only the selected unshifted cue set and invalidates on edits or FPS changes',()=>{
 const s={text:'1\n00:00:02,000 --> 00:00:04,000\nΚαλημέρα',ext:'srt'};
 const first=V.subtitleEditorSource(null,s,0);assert.equal(first.entries.length,1);assert.equal(first.entries[0].start,2);
 assert.equal(V.subtitleEditorSource(first,s,0),first);
 s.text=s.text.replace('Καλημέρα','Καλησπέρα');const edited=V.subtitleEditorSource(first,s,0);assert.notEqual(edited,first);assert.equal(edited.entries[0].text,'Καλησπέρα');
 assert.notEqual(V.subtitleEditorSource(edited,s,25),edited);
 assert.notEqual(V.subtitleEditorSource(edited,{...s},0),edited);
 assert.equal(V.subtitleEditorSource(edited,null,0),null);
 const micro={text:'{25}{50}Greek',ext:'sub'};assert.equal(V.subtitleEditorSource(null,micro,0).needsFps,true);assert.equal(V.subtitleEditorSource(null,micro,25).entries[0].start,1);
});


test('native bookmarks clamp valid positions and reject missing status; explicit zero wins resume',()=>{
 assert.equal(V.playbackPositionMs(12345.6,60000),12346);
 assert.equal(V.playbackPositionMs(65000,60000),60000);
 for(const [p,d] of [[undefined,60000],[NaN,60000],[-1,60000],[0,0],[1,Infinity],[1,360000001]])assert.equal(V.playbackPositionMs(p,d),null);
 assert.equal(V.handoffResumeMs(0,12,25000),0);
 assert.equal(V.handoffResumeMs(null,0,25000),0);
 assert.equal(V.handoffResumeMs(null,null,25000),25000);
 assert.equal(V.handoffResumeMs(12.345,null,25000),12345);
 assert.equal(V.handoffResumeMs(null,null,NaN),0);
});


test('native video-only or unconfirmed audio does not overwrite the retained volume and mute',()=>{
 const initial={volume:37,muted:true};
 for(const state of ['pending','no-selected-track','unconfirmed','verified','user-override'])assert.equal(V.nativeAudioState('libvlc',{audioTrack:-1,initialAudioState:state,volume:0,muted:false},initial),initial);
 for(const state of ['pending','unconfirmed','no-selected-track'])assert.equal(V.nativeAudioState('libvlc',{audioTrack:1,initialAudioState:state,volume:0,muted:false},initial),initial);
 assert.deepEqual(V.nativeAudioState('libvlc',{audioTrack:1,initialAudioState:'verified',volume:62,muted:false},initial),{volume:62,muted:false});
 assert.deepEqual(V.nativeAudioState('libvlc',{audioTrack:1,initialAudioState:'user-override',volume:0,muted:false},initial),{volume:0,muted:true});
 assert.equal(V.nativeAudioState('directshow',{volume:null,muted:false},initial),initial);
 assert.deepEqual(V.nativeAudioState('media-foundation',{volume:50,muted:true,initialAudioState:'verified'},initial),{volume:50,muted:true});
 assert.equal(V.nativeAudioState('media-foundation',{volume:100,muted:false,initialAudioState:'pending'},initial),initial);
 assert.deepEqual(V.nativeAudioState('directshow',{volume:37,muted:false,initialAudioState:'verified'},initial),{volume:37,muted:false});
 assert.equal(V.nativeAudioState('libvlc',{audioTrack:1,initialAudioState:'verified',volume:101,muted:false},initial),initial);
});


test('native subtitle payload distinguishes clipped valid cues from invalid files and explicit off',()=>{
 const track={ext:'srt'},text='1\n00:00:01,000 --> 00:00:03,000\nΚαλημέρα';
 const next={track,text,delay:0,scale:1,fps:0};
 assert.equal(V.nativeSubtitlePayload(next).kind,'replace');
 const partial=V.nativeSubtitlePayload({...next,delay:-2});assert.equal(partial.kind,'replace');assert.match(partial.body,/00:00:00,000 --> 00:00:01,000/);
 assert.deepEqual(V.nativeSubtitlePayload({...next,delay:-3}),{kind:'clipped',body:null});
 assert.deepEqual(V.nativeSubtitlePayload({...next,text:'invalid'}),{kind:'invalid',body:null});
 assert.deepEqual(V.nativeSubtitlePayload({...next,track:null}),{kind:'off',body:null});
 const {parseHostEvent}=require('../native-host');assert.equal(parseHostEvent(JSON.stringify({event:'position',subtitleTrack:-1})).subtitleTrack,-1);assert.equal(parseHostEvent(JSON.stringify({event:'position',subtitleTrack:'1'})).subtitleTrack,undefined);
});


test('native deinterlace accepts only four fixed LibVLC mode IDs',()=>{
 const {normalizeCommand}=require('../native-host');
 for(let i=0;i<4;i++)assert.deepEqual(normalizeCommand('deinterlace',i),{name:'deinterlace',value:i});
 for(const v of [-1,4,1.5,'2',NaN,Infinity,null,undefined])assert.equal(normalizeCommand('deinterlace',v),null);
});


test('native chapter IPC validates bounded integer index and actual chapter status',()=>{
 const {normalizeCommand,parseHostEvent}=require('../native-host');
 for(const i of [0,1,255])assert.deepEqual(normalizeCommand('chapter',i),{name:'chapter',value:i});
 for(const i of [-1,256,1.5,'1',NaN,Infinity])assert.equal(normalizeCommand('chapter',i),null);
 const ev=(chapterCount,chapter)=>parseHostEvent(JSON.stringify({event:'position',chapterCount,chapter}));
 assert.equal(ev(2,1).chapter,1);assert.equal(ev(2,1).chapterCount,2);assert.equal(ev(0,-1).chapter,-1);assert.equal(ev(2,2).chapter,undefined);assert.equal(ev('2',1).chapterCount,undefined);
});


test('sidecar reuse does not report success after approval is revoked',async()=>{
 const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
 const {saveBesideVideo}=require('../subtitle-sidecar');
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'opsis-sidecar-revoke-'));
 try{
  const video=path.join(dir,'Episode.mkv');await fs.writeFile(video,'fixture');
  const req={video,subtitle:{ext:'srt',text:'1\n00:00:01,000 --> 00:00:02,000\nΚαλημέρα'},language:'el',extensions:new Set(['mkv']),approved:()=>true};
  const first=await saveBesideVideo(req);assert.equal(first.ok,true);
  let calls=0;
  const result=await saveBesideVideo({...req,approved:()=>++calls<=2});
  assert.deepEqual(result,{ok:false,code:'video-no-longer-approved'});
  assert.deepEqual((await fs.readdir(dir)).sort(),['Episode.el.srt','Episode.mkv']);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});

test('subtitle audit discards stale evidence and isolates malformed or failed probes',async()=>{
 const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
 const {auditSubtitles}=require('../subtitle-sidecar');
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'opsis-audit-revoke-'));
 try{
  const videos=['A','B','C','D','E'].map(n=>path.join(dir,n+'.mkv'));
  for(const p of videos)await fs.writeFile(p,'fixture');
  await fs.writeFile(path.join(dir,'A.el.srt'),'1\n00:00:01,000 --> 00:00:02,000\nΚαλημέρα σας, σήμερα θα πάμε όλοι μαζί στην όμορφη πόλη.');
  const revoked=new Set();
  const out=await auditSubtitles({videos,extensions:new Set(['mkv']),approved:p=>!revoked.has(path.basename(p)),decode:b=>{revoked.add('A.mkv');return b.toString('utf8');},embeddedProbe:p=>{
   switch(path.basename(p)){case 'B.mkv':revoked.add('B.mkv');return Promise.resolve([{language:'el'}]);case 'C.mkv':throw Error('probe');case 'D.mkv':return Promise.resolve([null]);default:return Promise.resolve([{language:'el'}]);}
  }});
  assert.deepEqual(out.rows.map(x=>x.status),['not-approved','not-approved','incomplete','incomplete','embedded-greek']);
  assert.deepEqual(out.rows.slice(0,2),videos.slice(0,2).map(p=>({path:p,status:'not-approved'})));
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});


test('unified local selection preserves first eligible type, repeats, and per-queue order',()=>{
 const a='C:/music/A.FLAC',b='C:/video/B.MKV',c='C:/music/C.aac';
 assert.deepEqual(V.localSelection(['C:/a.exe','https://example.test/a.mp4',b,a,b,c]),{first:'video',audio:[a,c],video:[b,b]});
 assert.deepEqual(V.localSelection([a,b,a]),{first:'audio',audio:[a,a],video:[b]});
 assert.deepEqual(V.localSelection(['C:/a.txt','C:/x.mp4:ads',null]),{first:'',audio:[],video:[]});
 assert.equal(V.localSelection(Array(2500).fill(a)).audio.length,V.LIMITS.playlist);
 assert.deepEqual(M.VIDEO_EXTS,V.VIDEO);assert.deepEqual(M.AUDIO_EXTS,V.AUDIO);
});


test('mixed order migrates old queues without deduplication and preserves interleaved admissions',()=>{
 const a=['a','a','c'],v=['b','b'];
 assert.deepEqual(V.mixedRows([],a,v).map(r=>r.source),['a','a','c','b','b']);
 const order=['audio','video','audio','video','audio'];
 assert.deepEqual(V.mixedRows(order,a,v).map(r=>r.source),['a','b','a','b','c']);
 assert.deepEqual(V.removeMixedSlot(order,'audio',1),['audio','video','video','audio']);
 assert.deepEqual(V.mixedRows(V.removeMixedSlot(order,'audio',1),['a','c'],v).map(r=>r.source),['a','b','b','c']);
 assert.deepEqual(V.mixedBatchOrder(['C:/a.mp3','C:/b.mp4','C:/c.wav','C:/d.mkv'],2,1),['audio','video','audio']);
 assert.deepEqual(V.mixedOrder(['video','invalid','video','audio'],2,1),['video','audio','audio']);
});


test('canonical mixed snapshot round trips order and repeated occurrences without persisting transient state',()=>{
 const music={name:'A',path:'C:/music/A.mp3',url:'file:///C:/music/A.mp3',picture:'data:image/png;base64,private'};
 const rows=[{kind:'audio',source:music},{kind:'video',source:'C:/video/B.mkv'},{kind:'audio',source:music},{kind:'audio',source:{name:'ephemeral',file:{}}}];
 const value=V.mixedSnapshot(rows,'list');assert.equal(value.version,2);assert.equal(value.rows.length,3);assert.equal(value.rows[0].source.picture,undefined);
 const restored=V.mixedProjection(JSON.parse(JSON.stringify(value)));assert.deepEqual(restored.order,['audio','video','audio']);assert.equal(restored.audio.length,2);assert.deepEqual(restored.audio[0],restored.audio[1]);assert.equal(restored.mode,'list');
 assert.equal(V.mixedSnapshot([{kind:'video',source:'C:/bad.exe'}],'off'),null);
 assert.equal(V.mixedSnapshot([{kind:'audio',source:{name:'bad',path:'C:/x.mp3:ads'}}],'off'),null);
 assert.equal(V.mixedSnapshot([{kind:'audio',source:{name:'bad',url:'javascript:alert(1)'}}],'off'),null);
});


test('mixed editor reorders exact occurrences and validates adapter permutations',()=>{
 const a={name:'same'},b={name:'same'},video=['C:/x.mp4','C:/x.mp4'];
 const rows=V.mixedRows(['audio','video','audio','video'],[a,b],video);
 const moved=V.mixedReorder(rows,'move',2,0);assert.equal(moved[0].source,b);assert.equal(moved[1].source,a);
 const order=moved.filter(r=>r.kind==='audio').map(r=>r.index);const p=V.queuePermutation([a,b],0,order);assert.equal(p.items[0],b);assert.equal(p.selected,1);
 assert.equal(V.queuePermutation(video,0,[0,0]),null);assert.equal(V.queuePermutation(video,0,[1,2]),null);
 assert.equal(V.queuePermutation(video,0,[1,0]).selected,1);
 assert.equal(V.mixedReorder(rows,'move',-1,0),null);assert.equal(rows[0].source,a);
});


test('common source routing uses approved stream evidence for ambiguous containers and never probes URLs',()=>{
 const a='C:/cover.m4a',b='C:/audio.mp4',c='C:/movie.webm';
 const info={video:null,audio:[{codec:'aac'}]};assert.equal(V.streamKind(b,info),'audio');assert.equal(V.streamKind(c,null),'video');
 assert.equal(V.streamKind(a,{video:{codec:'h264'},audio:[]}), 'video');assert.equal(V.streamKind(b,{video:null,audio:[]}), 'video');
 const plan=V.sourceSelection([b,c,b],new Map([[b,'audio']]));assert.deepEqual(plan.audio,[b,b]);assert.deepEqual(plan.video,[c]);assert.deepEqual(V.admittedOrder(plan.rows,2,1),['audio','video','audio']);
 const remote=V.sourceSelection(['https://example.test/a.mp3?x=1','https://example.test/v.mp4','https://example.test/live','https://user:pass@example.test/a.mp3','file:///C:/bad.mp3'],new Map(),true,'audio');assert.deepEqual(remote.rows.map(r=>r.kind),['audio','video','audio']);assert.equal(V.sourceSelection(['https://example.test/a.mp3']).rows.length,0);
});

test('common M3U import preserves mixed order and repeats, rejects unsupported references, and bounds the batch',()=>{
 const a='C:/music/a.flac',v='C:/video/b.mkv',u='https://example.test/live';
 const refs=V.mixedPlaylistPaths([{items:[a,'C:/x.exe',v,a,'file:///C:/x.mp4']},null,{items:[u,'https://user:pass@example.test/a.mp3']}]);
 assert.deepEqual(refs,[a,v,a,u]);
 assert.deepEqual(V.sourceSelection(refs,new Map(),true,'audio').rows.map(r=>r.kind),['audio','video','audio','audio']);
 assert.equal(V.mixedPlaylistPaths([{items:Array(5000).fill(a)},{items:[v]}]).length,V.LIMITS.mixed);
 assert.deepEqual(V.mixedPlaylistPaths([{items:null},...Array(19).fill(null),{items:[v]}]),[]);
 const fs=require('node:fs'),path=require('node:path');
 const html=fs.readFileSync(path.join(__dirname,'../renderer/index.html'),'utf8');
 const app=fs.readFileSync(path.join(__dirname,'../renderer/app.js'),'utf8');
 assert.equal((html.match(/id="mixedQueueImport"/g)||[]).length,1);
 assert.ok(app.includes("pickCommonMedia('playlist')")&&app.includes('mixedPlaylistPaths(lists)')&&app.includes('autoplay:false'));
});

test('identified mixed snapshots preserve duplicate occurrence IDs and accept old V2 snapshots',()=>{
 const a={name:'same',path:'C:/a.mp3',url:null},v='C:/b.mp4';
 const ids=['1','2','3'].map(n=>n.repeat(32));
 const rows=[{kind:'audio',source:a,id:ids[0]},{kind:'video',source:v,id:ids[1]},{kind:'audio',source:a,id:ids[2]}];
 const snapshot=V.mixedSnapshot(V.mixedReorder(rows,'move',2,0),'list');
 assert.equal(snapshot.version,2);
 const restored=V.mixedProjection(JSON.parse(JSON.stringify(snapshot)));
 assert.deepEqual(restored.audioIds,[ids[2],ids[0]]);
 assert.deepEqual(restored.videoIds,[ids[1]]);
 assert.deepEqual(restored.order,['audio','audio','video']);
 assert.equal(V.validMixedSnapshot({...snapshot,rows:snapshot.rows.map(r=>({...r,id:ids[0]}))}),false);
 assert.equal(V.validMixedSnapshot({...snapshot,rows:snapshot.rows.map((r,i)=>i? r:{kind:r.kind,source:r.source})}),false);
 assert.equal(V.validMixedSnapshot({...snapshot,rows:snapshot.rows.map(r=>({...r,id:'bad'}))}),false);
 assert.deepEqual(V.mixedProjection(V.mixedSnapshot(rows.map(({id,...r})=>r),'off')).audioIds,[null,null]);
 assert.deepEqual(V.playlistPermutation([v,'C:/a.mp4',v],'title'),[1,0,2]);
 assert.deepEqual(V.playlistPermutation([v,v],'move',1,0),[1,0]);
});

test('saved mixed lists preserve typed occurrences and legacy video arrays',()=>{
 const snapshot=V.mixedSnapshot([{kind:'audio',source:{name:'sound',path:'C:/a.mp4',url:null}},{kind:'video',source:'C:/b.mp4'},{kind:'audio',source:{name:'sound',path:'C:/a.mp4',url:null}}],'list');
 const old=['C:/old.mp4','C:/old.mp4'];
 assert.equal(V.validSavedLists({old,mixed:snapshot}),true);
 assert.deepEqual(V.savedListPlan(snapshot).rows,[{kind:'audio',path:'C:/a.mp4'},{kind:'video',path:'C:/b.mp4'},{kind:'audio',path:'C:/a.mp4'}]);
 assert.deepEqual(V.savedListPlan(old).video,old);
 assert.equal(V.validSavedLists({bad:{version:2,rows:[{kind:'video',source:'C:/x.exe'}],mode:'off'}}),false);
});

test('saved list preflight rejects invalid or oversized old arrays without silently discarding entries',()=>{
 assert.equal(V.savedListPlan(['C:/a.mp4','C:/bad.exe']),null);
 assert.equal(V.savedListPlan(Array(2001).fill('C:/a.mp4')),null);
 const q=V.mixedSnapshot([{kind:'video',source:'C:/a.mp4'}],'file');
 assert.equal(V.savedListPlan(q).mode,'file');
});

test('full 4000-item mixed M3U roundtrip remains bounded',()=>{
 const M=require('../m3u'),a='C:/music/a.mp3',b='C:/video/b.mp4';
 const refs=Array.from({length:V.LIMITS.mixed},(_,i)=>i%2?a:b);
 const parsed=M.parseM3u(M.serializeM3u(refs),'C:/');
 assert.deepEqual(parsed.items,refs);
 const plan=V.sourceSelection(V.mixedPlaylistPaths([parsed]));
 assert.equal(plan.audio.length,V.LIMITS.playlist);
 assert.equal(plan.video.length,V.LIMITS.playlist);
 assert.throws(()=>M.serializeM3u([...refs,a]));
});

test('codec inventory failure reasons are bounded and do not disclose raw messages',()=>{
 const {inventoryFailure:f}=require('../codec-inventory');
 assert.equal(f({killed:true,message:'private path'}),'timeout');
 assert.equal(f({code:'ENOENT'}),'powershell-missing');
 assert.equal(f({code:'EACCES'}),'access-denied');
 assert.equal(f({code:'ERR_CHILD_PROCESS_STDIO_MAXBUFFER'}),'output-limit');
 assert.equal(f({code:1,message:'private registry path'}),'registry-query-failed');
 assert.equal(f(null),'invalid-json');
});

test('live parked video state is scoped to an exact queue occurrence, not just its path',()=>{
 const path='C:/repeat.mp4',id='1'.repeat(32),other='2'.repeat(32);
 const state={path,id,seconds:6,owner:'video'};
 assert.equal(V.parkedOccurrence(state,path,id),true);
 assert.equal(V.parkedOccurrence(state,path,other),false);
 assert.equal(V.parkedOccurrence(state,'C:/other.mp4',id),false);
 assert.equal(V.parkedOccurrence({path},path,undefined),false);
 assert.equal(V.parkedOccurrence(null,path,id),false);
});

test('filtered mixed reorder changes only visible type slots and preserves hidden occurrences',()=>{
 const rows=[{kind:'audio',source:{name:'Z'},id:1},{kind:'video',source:'C:/z.mp4',id:2},{kind:'audio',source:{name:'A'},id:3},{kind:'video',source:'C:/a.mp4',id:4}];
 assert.deepEqual(V.mixedReorder(rows,'title',undefined,undefined,'audio').map(r=>r.id),[3,2,1,4]);
 assert.deepEqual(V.mixedReorder(rows,'move',1,3,'video').map(r=>r.id),[1,4,3,2]);
 assert.equal(V.mixedReorder(rows,'move',0,1,'audio'),null);
 assert.deepEqual(rows.map(r=>r.id),[1,2,3,4]);
});
test('cue preview uses midpoint of visible transformed interval without clamping invisible cues',()=>{
 const c={start:1,end:3};
 assert.equal(V.cuePreviewTime(c,1,2,10),4);
 assert.equal(V.cuePreviewTime(c,1,-2,10),.5);
 assert.equal(V.cuePreviewTime(c,1,-3,10),null);
 assert.equal(V.cuePreviewTime(c,2,0,3),2.5);
 assert.equal(V.cuePreviewTime(c,1,10,5),null);
 assert.equal(V.cuePreviewTime(c,1,0,Infinity),null);
});

test('embedded subtitle container routing and track dispositions are bounded',()=>{
 const {subtitleInput,parseTracks,SUBTITLE_CONTAINERS}=require('../subtitle-probe');
 for(const ext of SUBTITLE_CONTAINERS){const args=subtitleInput('film.'+ext);assert.ok(args);assert.equal(V.embeddedSubtitleContainer('C:/film.'+ext),true);if(['mp4','m4v','mov'].includes(ext))assert.deepEqual(args.slice(-4),['-enable_drefs','0','-use_absolute_path','0']);}
 assert.equal(subtitleInput('film.avi'),null);assert.equal(V.embeddedSubtitleContainer('https://example.test/a.mp4'),false);
 const track=parseTracks(JSON.stringify({streams:[{index:5,codec_name:'mov_text',tags:{language:'gre',title:'Greek'},disposition:{default:1,forced:1,hearing_impaired:1}}]}))[0];
 assert.deepEqual(track,{index:5,codec:'mov_text',language:'el',title:'Greek',default:true,forced:true,hearingImpaired:true});
 assert.equal(parseTracks('{"streams":[{"index":1},{"index":1}]}'),null);
});

test('native styled ASS is bounded, preserves tags and falls back on transformed timing',()=>{
 const {prepareNativeSubtitle}=require('../native-host');
 const text="[Script Info]\nScriptType: v4.00+\nPlayResX: 320\nPlayResY: 180\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Default,Arial,24,&H0000FFFF,&H000000FF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,1,0,2,10,10,10,1\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\nDialogue: 0,0:00:00.50,0:00:12.00,Default,,0,0,0,,{\\i1}Ελληνικός υπότιτλος{\\i0}\n";
 const body=V.styledSubtitle(text,'ass');assert.ok(body);assert.match(body,/Style: Default/);assert.ok(body.includes('{\\i1}'));
 const initial={track:{ext:'ass'},text,delay:0,scale:1,fps:0};
 assert.deepEqual(V.nativeSubtitlePayload(initial),{kind:'replace',body:{format:'ass',text:body}});
 assert.equal(typeof V.nativeSubtitlePayload({...initial,scale:.96}).body,'string');
 assert.equal(prepareNativeSubtitle({format:'ass',text:text+'[Fonts]\\nfontname: hidden'}),null);
 assert.equal(prepareNativeSubtitle({format:'exe',text}),null);
 assert.deepEqual(prepareNativeSubtitle({format:'ass',text}),{format:'ass',text:body});
 const base={...initial,format:'srt',delay:1,transferred:true,accepted:true,requested:0};
 assert.equal(V.nativeSubtitlePlan(base,initial).kind,'replace');
});

test('native subtitle track commands accept only integer session identifiers or off',()=>{
 const {normalizeCommand,parseHostEvent}=require('../native-host');
 assert.deepEqual(normalizeCommand('subtitle-track',-1),{name:'subtitle-track',value:-1});
 assert.deepEqual(normalizeCommand('subtitle-track',42),{name:'subtitle-track',value:42});
 for(const value of [-2,1.5,2147483648,'1',null])assert.equal(normalizeCommand('subtitle-track',value),null);
 const report=rows=>parseHostEvent(JSON.stringify({event:'position',subtitleTrack:2,subtitleTracks:rows}));
 assert.deepEqual(report([{id:2,name:'Greek'}]).subtitleTracks,[{id:2,name:'Greek'}]);
 assert.equal(report([{id:2,name:'Greek'},{id:2,name:'duplicate'}]).subtitleTracks,undefined);
 assert.equal(report(Array.from({length:17},(_,id)=>({id,name:'track'}))).subtitleTracks,undefined);
});

test('native subtitle preference restores only uniquely matching complete inventory, not stale session ids',()=>{
 const first={subtitleTrack:2,subtitleTracks:[{id:1,name:'English'},{id:2,name:'Greek'}]};
 const pref=V.nativeTrackPreference(first);
 assert.deepEqual(V.restoreNativeTrack(pref,{subtitleTracks:[{id:9,name:'Greek'},{id:7,name:'English'}]}),{id:9,matched:true});
 assert.deepEqual(V.restoreNativeTrack(pref,{subtitleTracks:[{id:2,name:'English'},{id:1,name:'English'}]}),{id:-1,matched:false});
 assert.deepEqual(V.restoreNativeTrack(pref,{...first,subtitleTracksTruncated:true}),{id:-1,matched:false});
 assert.deepEqual(V.nativeTrackPreference({subtitleTrack:-1}),{kind:'off'});
 assert.deepEqual(V.restoreNativeTrack({kind:'off'},{}),{id:-1,matched:true});
 assert.deepEqual(V.nativeTrackPreference({subtitleTrack:1,subtitleTracks:[{id:1,name:'same'},{id:2,name:'same'}]}),{kind:'unavailable'});
});


test('native subtitle restore waits for a complete inventory without guessing IDs',()=>{
 const pref=V.nativeTrackPreference({subtitleTrack:2,subtitleTracks:[{id:1,name:'English'},{id:2,name:'Greek'}]});
 const partial={subtitleTracks:[{id:9,name:'Greek'}]};
 const full={subtitleTracks:[{id:9,name:'Greek'},{id:7,name:'English'}]};
 for(let poll=1;poll<5;poll++)assert.equal(V.nativeTrackRestoreStep(pref,partial,poll),null);
 assert.deepEqual(V.nativeTrackRestoreStep(pref,full,3),{id:9,matched:true});
 assert.deepEqual(V.nativeTrackRestoreStep(pref,partial,5),{id:-1,matched:false});
 assert.deepEqual(V.nativeTrackRestoreStep(pref,{...full,subtitleTracksTruncated:true},5),{id:-1,matched:false});
 assert.deepEqual(V.nativeTrackRestoreStep({kind:'off'},{},1),{id:-1,matched:true});
 assert.deepEqual(V.nativeTrackRestoreStep({kind:'unavailable'},{},1),{id:-1,matched:false});
});


test('native audio track restoration waits for full inventory and never requests mute or off fallback',()=>{
 const status={audioTrack:2,audioTracks:[{id:1,name:'English'},{id:2,name:'Greek'}]};
 const pref=V.nativeAudioTrackPreference(status);
 const partial={audioTracks:[{id:9,name:'Greek'}]},full={audioTracks:[{id:9,name:'Greek'},{id:7,name:'English'}]};
 assert.equal(V.nativeAudioTrackRestoreStep(pref,partial,1),null);
 assert.deepEqual(V.nativeAudioTrackRestoreStep(pref,full,2),{id:9,matched:true});
 assert.deepEqual(V.nativeAudioTrackRestoreStep(pref,partial,5),{id:null,matched:false});
 assert.deepEqual(V.nativeAudioTrackRestoreStep(pref,{...full,audioTracksTruncated:true},5),{id:null,matched:false});
 assert.deepEqual(V.nativeAudioTrackPreference({audioTrack:-1}),{kind:'unavailable'});
 assert.deepEqual(V.nativeAudioTrackRestoreStep({kind:'unavailable'},full,1),{id:null,matched:false});
});

test('music place: last track returns, a skipped short song starts over, long recordings keep their place', () => {
  const { musicResumeState, musicResumeSave, musicResumeLeave } = V;
  const empty = musicResumeState(null);
  assert.deepEqual(empty, { last: '', positions: {} });
  assert.deepEqual(musicResumeState({ last: 7, positions: { a: -1, b: 'x', c: 12000 } }), { last: '', positions: { c: 12000 } });
  const playing = musicResumeSave(empty, 'C:/a.mp3', 60000, 200000);
  assert.deepEqual(playing, { last: 'C:/a.mp3', positions: { 'C:/a.mp3': 60000 } });
  assert.deepEqual(musicResumeLeave(playing, 'C:/a.mp3', 200000), { last: 'C:/a.mp3', positions: {} });
  assert.equal(musicResumeLeave(playing, 'C:/a.mp3', 600000), null);
  assert.equal(musicResumeLeave(playing, 'C:/other.mp3', 200000), null);
  // finished: the last track stays, its place does not
  assert.deepEqual(musicResumeSave(playing, 'C:/a.mp3', 199000, 200000), { last: 'C:/a.mp3', positions: {} });
  // the first seconds of a new track still make it the last one
  assert.deepEqual(musicResumeSave(playing, 'C:/b.mp3', 1000, 200000), { last: 'C:/b.mp3', positions: { 'C:/a.mp3': 60000 } });
  assert.equal(musicResumeSave({ last: 'C:/b.mp3', positions: {} }, 'C:/b.mp3', 1000, 200000), null);
});

test('playback serializes transport commands and recovers after a rejected command',async()=>{
 const {PlaybackSession}=require('../playback-core');let release,started;const order=[];
 const entered=new Promise(r=>{started=r;});
 const s=new PlaybackSession({chromium:()=>({open:async()=>({ok:true}),play:()=>{order.push('play');started();return new Promise(r=>{release=r;});},pause:async()=>{order.push('pause');},seek:async n=>{order.push('seek:'+n);if(n===1)throw Error('rejected');},stop:async()=>{},dispose:async()=>{}})});
 await s.open('clip');const play=s.play(),pause=s.pause();await entered;assert.deepEqual(order,['play']);release();assert.equal(await play,true);assert.equal(await pause,true);assert.equal(s.state,'paused');
 await assert.rejects(s.seek(1),/rejected/);assert.equal(await s.seek(2),true);assert.deepEqual(order,['play','pause','seek:1','seek:2']);await s.stop();
});
test('new playback opening waits for previous stop and disposal, stale queued commands do not execute',async()=>{
 const {PlaybackSession}=require('../playback-core');let releaseStop,enteredStop,releasePlay,enteredPlay,calls=0;const order=[];
 const stopped=new Promise(r=>{enteredStop=r;}),playing=new Promise(r=>{enteredPlay=r;});
 const s=new PlaybackSession({chromium:()=>{const id=++calls;return {open:async()=>{order.push('open'+id);return {ok:true};},play:()=>{enteredPlay();return new Promise(r=>{releasePlay=r;});},pause:async()=>{order.push('pause'+id);},seek:async()=>{},stop:()=>{order.push('stop'+id);if(id===1){enteredStop();return new Promise(r=>{releaseStop=r;});}},dispose:async()=>{order.push('dispose'+id);}};}});
 await s.open('first');const play=s.play();await playing;const pause=s.pause();const stopping=s.stop();await stopped;const next=s.open('second');await new Promise(r=>setImmediate(r));assert.equal(calls,1);
 releasePlay();assert.equal(await play,false);assert.equal(await pause,false);releaseStop();await stopping;assert.equal((await next).ok,true);assert.deepEqual(order,['open1','stop1','dispose1','open2']);assert.equal(s.state,'ready');await s.stop();
});

test('bookmark navigation is bounded to current media, avoids current marker and clears only this file',()=>{
 const rows=[{path:'a',ms:1000},{path:'b',ms:1500},{path:'a',ms:5000},{path:'a',ms:12000},null,{path:'a',ms:-3}];
 assert.equal(V.bookmarkNeighbor(rows,'a',1000,10000,1).ms,5000);
 assert.equal(V.bookmarkNeighbor(rows,'a',5000,10000,-1).ms,1000);
 assert.equal(V.bookmarkNeighbor(rows,'a',5000,10000,1),null);
 assert.equal(V.bookmarkNeighbor(rows,'a',NaN,10000,1),null);
 assert.deepEqual(V.clearFileBookmarks(rows,'a'),[{path:'b',ms:1500},null]);
 assert.equal(rows.length,6);
});

test('numbered SRT without blank separators retains independent timing, text and numeric dialogue', () => {
  const src = ['1','00:00:00,000 --> 00:00:01,000','Α','2','κεφάλαια',
    '2','00:00:01,000 --> 00:00:02,000','Β','3','00:00:02,000 --> 00:00:03,000','Γ'].join('\r\n');
  const parsed = V.srtToVtt(src, -500);
  assert.deepEqual(parsed.entries.map(c => [c.start, c.end, c.text]),
    [[0, .5, 'Α\n2\nκεφάλαια'], [.5, 1.5, 'Β'], [1.5, 2.5, 'Γ']]);
  assert.equal(V.srtToVtt(src, -1500).cues, 2);
  assert.equal(V.srtToVtt('WEBVTT\n\nNOTE\n' + src, 0).cues, 0);
});

test('subtitle edit and export survive multiple whitespace-only lines and malformed neighbours', () => {
  const cue = {start: 1, end: 3, text: 'Α\r\n \n\t\nΒ'};
  assert.equal(V.editCue([cue], 0, cue)[0].text, 'Α\nΒ');
  for (const format of ['srt', 'vtt']) {
    const exported = V.exportSubtitles([null, {...cue, end: 1.0001}, {...cue, end: 3600000}, cue], format);
    assert.deepEqual(V.subtitleToVtt(exported, format, 0).entries,
      [{start:1, end:3, text:'Α\nΒ', settings:''}]);
    assert.ok(!exported.includes('1000:00:00'));
    assert.ok(!exported.includes('01.000 --> 00:00:01.000'));
  }
});

test('fractional FPS conversion uses the same precision as serialized cue boundaries', () => {
  const parsed = V.srtToVtt('00:01.001 --> 00:01.002\nshort\n\n00:01.003 --> 00:02.000\nvisible', 0, .5);
  assert.deepEqual(parsed.entries, [{start:.502, end:1, text:'visible', settings:''}]);
  assert.deepEqual(V.srtToVtt(parsed.vtt, 0).entries, parsed.entries);
});

test('asynchronous media work stays bound to occurrence, generation and playback owner',()=>{
 const owner={},element={},scope={source:'same.mp4',generation:7,occurrence:'1',owner,element};
 assert.equal(V.samePlaybackScope(scope,{...scope}),true);
 for(const changed of [{generation:8},{occurrence:'2'},{owner:{}},{element:{}},{source:'other.mp4'}])
   assert.equal(V.samePlaybackScope(scope,{...scope,...changed}),false);
 assert.equal(V.samePlaybackScope({...scope,source:null},{...scope,source:null}),false);
 assert.equal(V.samePlaybackScope(scope,null),false);
});

test('actual renderer cancellation invalidates only the pending video generation',()=>{
  const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
  const src=fs.readFileSync(path.join(__dirname,'../renderer/videoplayer.js'),'utf8');
  const start=src.indexOf('  function cancelPendingStart(){'),end=src.indexOf('  let videoSleep=0;',start);
  assert.ok(start>=0&&end>start);
  const calls=[];
  const ctx=vm.createContext({pendingStart:7,generation:7,playbackEngine:'chromium',resumePath:'clip',
    releaseTicket:()=>calls.push('ticket'),disposeSession:()=>calls.push('session'),replaceVideo:()=>calls.push('element')});
  vm.runInContext(src.slice(start,end),ctx);
  assert.equal(vm.runInContext('cancelPendingStart()',ctx),true);
  assert.equal(ctx.generation,8);assert.equal(ctx.pendingStart,0);
  assert.equal(ctx.playbackEngine,null);assert.equal(ctx.resumePath,null);
  assert.deepEqual(calls,['ticket','session','element']);
  assert.equal(vm.runInContext('cancelPendingStart()',ctx),false);
  ctx.pendingStart=7;assert.equal(vm.runInContext('cancelPendingStart()',ctx),false);
  assert.equal(ctx.generation,8);assert.equal(calls.length,3);
  assert.ok(src.includes('pendingStart=g;')&&src.includes('finally {if(pendingStart===g)pendingStart=0;}'));
  assert.ok(src.includes('if(cancelPendingStart())return; video.pause(); seekTo(0);'));
});

test('subtitle centre reveal is shared by the finder and button, and synchronizes keyboard focus',()=>{
 const fs=require('node:fs'),path=require('node:path');
 const read=p=>fs.readFileSync(path.join(__dirname,'..','renderer',p),'utf8');
 const html=read('index.html'),app=read('app.js'),js=read('videoplayer.js');
 assert.ok(html.includes('id="vpSubOnlineToggle" aria-controls="vpSubOnline" aria-expanded="false"'));
 assert.ok(app.includes("target?.closest('#vpSubOnline'))window.WaveframeVideoPlayer?.setSubtitleSearchOpen(true)"));
 const block=js.slice(js.indexOf('function setSubtitleSearchOpen(open)'),js.indexOf('window.WaveframeVideoPlayer = {'));
 let focused=0;
 const query={value:''}, attrs={},panel={hidden:true,contains:e=>e===query},button={focus(){focused++;doc.activeElement=button;},setAttribute(k,v){attrs[k]=v;}},doc={activeElement:button};
 const set=new Function('$','built','document','current','VP',block+';return setSubtitleSearchOpen;')(id=>({vpSubOnline:panel,vpSubOnlineToggle:button,vpSubQuery:query}[id]),true,doc,()=>'/video/title.mkv',{titleOf:()=> 'Title'});
 assert.equal(set(true),true);assert.equal(panel.hidden,false);assert.equal(attrs['aria-expanded'],'true');assert.equal(query.value,'Title');
 query.value='Typed title';set(true);assert.equal(query.value,'Typed title');
 doc.activeElement=query;assert.equal(set(false),false);assert.equal(panel.hidden,true);assert.equal(attrs['aria-expanded'],'false');assert.equal(focused,1);
 set(false);assert.equal(focused,1);
});

test('standalone subtitle draft revisions add, edit, delete without mutating source entries',()=>{
 const original=V.subtitleToVtt('1\n00:00:02,000 --> 00:00:04,000\nOriginal\n','srt',0).entries;
 const added=V.subtitleDraftChange(original,'add',-1,{start:0,end:1,text:'New'});
 assert.equal(added.index,0);assert.equal(added.entries.length,2);assert.equal(added.entries[1],original[0]);
 const edited=V.subtitleDraftChange(added.entries,'edit',0,{start:.1,end:1.2,text:'Edited'});
 assert.equal(edited.entries[0].text,'Edited');assert.equal(added.entries[0].text,'New');
 const deleted=V.subtitleDraftChange(edited.entries,'delete',0);
 assert.deepEqual(deleted.entries,original);assert.equal(deleted.index,0);
 assert.equal(V.subtitleDraftChange(original,'add',-1,{start:2,end:1,text:'Invalid'}),null);
 assert.equal(V.subtitleDraftChange(original,'delete',99),null);
 assert.equal(V.subtitleDraftChange(original,'invalid',0),null);
 assert.equal(V.subtitleDraftChange(Array(V.LIMITS.cues).fill(original[0]),'add',0,{start:0,end:1,text:'x'}),null);
 assert.equal(V.subtitleToVtt(V.exportSubtitles(edited.entries,'vtt'),'vtt',0).cues,2);
});


test('timeline clock parser keeps short converter fields without loosening player syntax',()=>{
  assert.equal(V.parseSeekTime('1:2',true),62);
  assert.equal(V.parseSeekTime('1:2:3,125',true),3723.125);
  assert.equal(V.parseSeekTime('100:00.001',true),6000.001);
  assert.equal(V.parseSeekTime('1:2'),null);
  for(const x of ['','1.5:30','1:60','1:2.5:3','0:01.1234','100:60','360001','1e2'])assert.equal(V.parseSeekTime(x,true),null);
});
