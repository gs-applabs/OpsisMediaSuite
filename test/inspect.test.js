'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const V=require('../renderer/vidlib');
const opts=o=>V.validateOptions(o).options;

test('quality check analyses without writing media and maps only what exists',()=>{
 const o=opts({operation:'inspect',trimStart:5});
 const a=V.buildArgs({input:'C:/a.mp4',output:null,options:o,info:{duration:20,video:{},audio:[{}]}});
 assert.deepEqual(a.slice(-3),['-f','null','-']);assert.ok(a.includes('level+info'));assert.ok(a.includes('-vf'));assert.ok(a.includes('-af'));
 const audio=V.buildArgs({input:'C:/a.wav',output:null,options:o,info:{duration:20,video:null,audio:[{}]}});
 assert.ok(!audio.includes('-vf'));assert.equal(V.outputExt(o),'csv');
});

test('findings are read line by line, offset by the start time, open ranges closed at the end',()=>{
 const i=V.createInspector({start:10,span:20});
 for(const line of ['[blackdetect @ 1] [info] black_start:1 black_end:2.5 black_duration:1.5','[freezedetect @ 2] [info] lavfi.freezedetect.freeze_start: 4',
  '[silencedetect @ 3] [info] silence_start: -0.01','[silencedetect @ 3] [info] silence_end: 3 | silence_duration: 3',
  '[Parsed_volumedetect_1 @ 4] [info] mean_volume: -20.5 dB','[Parsed_volumedetect_1 @ 4] [info] max_volume: -3.0 dB','[h264 @ 5] [error] =cmd|broken']) i.line(line);
 const r=i.finish();
 assert.deepEqual(r.summary,{black:1,frozen:1,silence:1,errors:1,peak:-3,mean:-20.5});
 assert.deepEqual(r.rows.find(x=>x.type==='black'),{type:'black',from:11,to:12.5,value:''});
 assert.deepEqual(r.rows.find(x=>x.type==='frozen'),{type:'frozen',from:14,to:30,value:''});
 const csv=V.inspectionCsv(r);
 assert.ok(csv.startsWith('\ufeff"type";"from";"to";"value"\r\n'));assert.ok(csv.includes('"black";"00:00:11.000";"00:00:12.500";""'));
 assert.ok(csv.includes('"\'=cmd|broken"'));assert.ok(csv.includes('"-3"'));
});

test('noise reduction applies only when the audio is re-encoded',()=>{
 const args=o=>V.buildArgs({input:'C:/a.mp4',output:'C:/b.m4a',options:opts(o),encoder:null,info:{duration:10}});
 assert.ok(args({audioOnly:true,denoise:true}).join(' ').includes('afftdn'));
 assert.ok(!args({audioOnly:true}).join(' ').includes('afftdn'));
});
