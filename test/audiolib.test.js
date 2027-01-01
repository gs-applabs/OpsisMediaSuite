'use strict';
// Unit tests for renderer/audiolib.js — run with `npm test` (node's built-in test runner, no extra dependencies).
const test = require('node:test');
const assert = require('node:assert/strict');
const lib = require('../renderer/audiolib.js');

function sine(freq, seconds, fs, amplitude) {
  const a = new Float32Array(Math.round(seconds * fs));
  for (let i = 0; i < a.length; i++) a[i] = amplitude * Math.sin(2 * Math.PI * freq * i / fs);
  return a;
}
const dbfs = (db) => Math.pow(10, db / 20);

test('K-weighting coefficients at 48 kHz match the BS.1770-4 reference table', () => {
  const [shelf, high] = lib.kWeighting(48000);
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} vs ${b}`);
  near(shelf.b[0], 1.53512485958697); near(shelf.b[1], -2.69169618940638); near(shelf.b[2], 1.19839281085285);
  near(shelf.a[1], -1.69065929318241); near(shelf.a[2], 0.73248077421585);
  near(high.a[1], -1.99004745483398); near(high.a[2], 0.99007225036621);
});

test('stereo 997 Hz sine at -23 dBFS measures -23.0 LUFS (EBU Tech 3341 calibration)', () => {
  const fs = 48000, s = sine(997, 10, fs, dbfs(-23));
  const l = lib.integratedLufs([s, s], fs);
  assert.ok(Math.abs(l - -23.0) < 0.1, `got ${l}`);
});

test('measurement is sample-rate independent (44.1 kHz, same -23 LUFS)', () => {
  const fs = 44100, s = sine(997, 10, fs, dbfs(-23));
  const l = lib.integratedLufs([s, s], fs);
  assert.ok(Math.abs(l - -23.0) < 0.15, `got ${l}`);
});

test('a mono sine reads 3 LU lower than the same sine on both channels', () => {
  const fs = 48000, s = sine(997, 10, fs, dbfs(-20));
  const stereo = lib.integratedLufs([s, s], fs), mono = lib.integratedLufs([s], fs);
  assert.ok(Math.abs((stereo - mono) - 3.01) < 0.05, `diff ${stereo - mono}`);
});

test('loudness follows level: +6 dB of amplitude = +6 LU', () => {
  const fs = 48000;
  const quiet = sine(997, 8, fs, dbfs(-30)), loud = sine(997, 8, fs, dbfs(-24));
  const d = lib.integratedLufs([loud, loud], fs) - lib.integratedLufs([quiet, quiet], fs);
  assert.ok(Math.abs(d - 6) < 0.05, `diff ${d}`);
});

test('the relative gate ignores a very quiet passage (gated, not averaged in)', () => {
  const fs = 48000;
  const loud = sine(997, 6, fs, dbfs(-20)), quiet = sine(997, 6, fs, dbfs(-60));
  const both = new Float32Array(loud.length + quiet.length); both.set(loud, 0); both.set(quiet, loud.length);
  const gated = lib.integratedLufs([both, both], fs), loudOnly = lib.integratedLufs([loud, loud], fs);
  assert.ok(Math.abs(gated - loudOnly) < 0.2, `gated ${gated} vs ${loudOnly}`);
});

test('silence and too-short material return -Infinity (never NaN)', () => {
  const fs = 48000;
  assert.equal(lib.integratedLufs([new Float32Array(fs * 3)], fs), -Infinity);
  assert.equal(lib.integratedLufs([new Float32Array(1000)], fs), -Infinity);
  assert.equal(lib.integratedLufs([], fs), -Infinity);
});

test('lufsToGainDb moves a track to the target and clamps', () => {
  assert.equal(lib.lufsToGainDb(-24, -18), 6);
  assert.equal(lib.lufsToGainDb(-10, -18), -8);
  assert.equal(lib.lufsToGainDb(-50, -18), 12);     // clamp +12
  assert.equal(lib.lufsToGainDb(0, -18), -12);      // clamp -12
  assert.equal(lib.lufsToGainDb(-Infinity, -18), 0);
});

test('toEqualizerApo writes a preamp that cancels the largest boost and one filter per active band', () => {
  const txt = lib.toEqualizerApo({ bands: [8, 7, 5, 2, 0, 0, 0, 0, 0, -3], bassBoost: 0 }, 'Bass boost');
  assert.match(txt, /Preamp: -8\.0 dB/);
  assert.match(txt, /Filter 1: ON LSC Fc 32 Hz Gain 8\.0 dB Q 0\.70/);
  assert.match(txt, /Filter 4: ON PK Fc 250 Hz Gain 2\.0 dB Q 1\.41/);
  assert.match(txt, /ON HSC Fc 16000 Hz Gain -3\.0 dB/);
  assert.equal((txt.match(/^Filter /gm) || []).length, 5);        // 32, 64, 125, 250, 16000
  assert.ok(txt.endsWith('\r\n'));
});

test('a flat EQ exports a flat file (preamp 0, no filters)', () => {
  const txt = lib.toEqualizerApo({ bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] });
  assert.match(txt, /Preamp: 0\.0 dB/);
  assert.equal((txt.match(/^Filter /gm) || []).length, 0);
});

test('bass boost adds a shelf and is counted in the headroom', () => {
  const txt = lib.toEqualizerApo({ bands: [4, 0, 0, 0, 0, 0, 0, 0, 0, 0], bassBoost: 6 });
  assert.match(txt, /Preamp: -10\.0 dB/);                          // 4 (band) + 6 (shelf) overlap at the lowest band
  assert.match(txt, /ON LSC Fc 100 Hz Gain 6\.0 dB/);
});

test('export then parse round-trips every filter', () => {
  const bands = [3, 2, 1, 0, 1, 2, 1, 1, 2, 2];
  const parsed = lib.parseEqualizerApo(lib.toEqualizerApo({ bands }));
  assert.equal(parsed.preamp, -3);
  const byFc = Object.fromEntries(parsed.filters.map((f) => [f.fc, f.gain]));
  lib.EQ_FREQS.forEach((fc, i) => { if (bands[i]) assert.equal(byFc[fc], bands[i], `band ${fc}`); });
});

test('parse ignores comments, junk and OFF filters', () => {
  const p = lib.parseEqualizerApo('# hi\nInclude: evil.txt\nPreamp: -2 dB\nFilter 1: OFF PK Fc 1000 Hz Gain 3 dB Q 1\nFilter 2: ON PK Fc 1000 Hz Gain 3 dB Q 1\nrandom');
  assert.equal(p.preamp, -2);
  assert.equal(p.filters.length, 1);
});

test('sleep fade: full volume until the last 10 s, then linear to silence', () => {
  assert.equal(lib.sleepFadeGain(60000), 1);
  assert.equal(lib.sleepFadeGain(10000), 1);
  assert.equal(lib.sleepFadeGain(5000), 0.5);
  assert.equal(lib.sleepFadeGain(0), 0);
  assert.equal(lib.sleepFadeGain(-5), 0);
});

test('FxSound policy bypasses only explicit external mode or confirmed auto output',()=>{
 assert.equal(lib.routeBypass('native',true),false);
 assert.equal(lib.routeBypass('external',false),true);
 assert.equal(lib.routeBypass('auto',true),true);
 assert.equal(lib.routeBypass('auto',false),false);
 assert.equal(lib.routeBypass('auto',null),false);
 assert.equal(lib.routeBypass('unknown',true),false);
});

test('presence and stereo balance are bounded and neutral by default',()=>{
 assert.equal(lib.presenceParams(0).gain,0);assert.equal(lib.presenceParams(100).gain,6);assert.equal(lib.presenceParams(200).gain,6);assert.equal(lib.presenceParams(-10).gain,0);
 assert.equal(lib.balanceValue(-200),-1);assert.equal(lib.balanceValue(25),.25);assert.equal(lib.balanceValue(NaN),0);
});

test('compressor modes retain legacy standard and bound all parameters',()=>{assert.equal(lib.compressorParams('standard').ratio,8);assert.equal(lib.compressorParams('gentle').ratio,2);assert.equal(lib.compressorParams('night').threshold,-32);assert.deepEqual(lib.compressorParams('__proto__'),lib.compressorParams('standard'));});

test('effect mix is bounded and retains legacy defaults',()=>{assert.equal(lib.effectMix(100,.28),.28);assert.equal(lib.effectMix(50,.28),.14);assert.equal(lib.effectMix(-1,.35),0);assert.equal(lib.effectMix(200,.35),.35);assert.equal(lib.effectMix(undefined,.28),.28);});

test('reverb impulse is repeatable, stereo independent and correct for export sample rate',()=>{const a=lib.impulseSamples(8000,.1,2,0),b=lib.impulseSamples(8000,.1,2,0),r=lib.impulseSamples(8000,.1,2,1);assert.deepEqual(a,b);assert.notDeepEqual(a,r);assert.equal(a.length,800);assert.equal(lib.impulseSamples(48000,.1).length,4800);assert.ok(Math.abs(a.at(-1))<.001);assert.throws(()=>lib.impulseSamples(1));});


test('native DSP snapshot reuses existing settings and respects external bypass',()=>{
 const state={masterEnabled:true,eqBands:[2,NaN,30],bassBoost:6,presence:50,balance:-25,surround:40,volumeBoost:2,compressor:true};
 const before={...state,eqBands:state.eqBands.slice()};
 const cfg=lib.nativeDspConfig(state,'native',true);
 assert.equal(cfg.enabled,1);assert.deepEqual(cfg.eq_db,[2,0,12,0,0,0,0,0,0,0]);assert.equal(cfg.presence_percent,50);
 assert.equal(lib.nativeDspConfig(state,'external').enabled,0);
 assert.equal(lib.nativeDspConfig(state,'auto',true).enabled,0);
 assert.equal(lib.nativeDspConfig({...state,masterEnabled:false}).enabled,0);
 assert.deepEqual(state,before);
});


test('v2 native effects map existing toggles and preset amounts without new routing',()=>{
 const state={masterEnabled:true,compressor:true,compressorMode:'night',reverb:true,reverbAmount:45,exciter:false,exciterAmount:80};
 const cfg=lib.nativeDspConfigV2(state);
 assert.equal(cfg.base.version,1);assert.equal(cfg.version,2);assert.equal(cfg.compressor_mode,3);
 assert.equal(cfg.ambience_percent,45);assert.equal(cfg.exciter_percent,0);
 assert.equal(lib.nativeDspConfigV2(state,'external').base.enabled,0);
 assert.equal(lib.nativeDspConfigV2({...state,compressor:false}).compressor_mode,0);
});


test('native offline wire validates format, all settings and frame budget',()=>{
 const {makeRequest}=require('../native-dsp-bridge');
 const cfg=lib.nativeDspConfigV2({masterEnabled:true,eqBands:[0,0,0,0,0,6]});
 const pcm=new Uint8Array(8),packet=makeRequest(48000,2,pcm,cfg);
 assert.equal(packet.length,104);assert.equal(packet.toString('ascii',0,4),'ODP2');
 assert.equal(packet.readUInt32LE(12),1);assert.equal(packet.readFloatLE(40),6);
 assert.equal(makeRequest(8000,2,pcm,cfg),null);
 assert.equal(makeRequest(48000,6,pcm,cfg),null);
 assert.equal(makeRequest(48000,2,new Uint8Array(7),cfg),null);
 assert.equal(makeRequest(48000,2,pcm,{...cfg,ambience_percent:101}),null);
});
test('native offline adapter actually processes PCM when built by CI',async t=>{
 const {createDspBridge}=require('../native-dsp-bridge');
 const bridge=createDspBridge({app:{isPackaged:false}});
 if(!bridge.available()){
   if(process.platform==='win32'&&process.env.GITHUB_ACTIONS==='true')assert.fail('CI native DSP adapter absent');
   t.skip('native DSP developer build absent');return;
 }
 const rate=48000,frames=rate,bytes=new Uint8Array(frames*8),v=new DataView(bytes.buffer);
 for(let i=0;i<frames;i++){const x=.025*Math.sin(2*Math.PI*1000*i/rate);v.setFloat32(i*8,x,true);v.setFloat32(i*8+4,x,true);}
 const cfg=lib.nativeDspConfigV2({masterEnabled:true,eqBands:[0,0,0,0,0,6]});
 const out=await bridge.render(rate,2,bytes,cfg);assert.equal(out.ok,true,out.code);
 assert.equal(out.pcm.byteLength,bytes.byteLength);
 const view=new DataView(out.pcm.buffer,out.pcm.byteOffset,out.pcm.byteLength);let a=0,b=0;
 for(let i=rate/2;i<rate;i++){a+=v.getFloat32(i*8,true)**2;b+=view.getFloat32(i*8,true)**2;}
 assert.ok(Math.abs(10*Math.log10(b/a)-6)<.2);
 const bypass=await bridge.render(rate,2,bytes,{...cfg,base:{...cfg.base,enabled:0}});
 assert.equal(bypass.ok,true);assert.deepEqual(bypass.pcm,bytes);
});


test('native stream bounds and session state; preserves ambience across PCM chunk boundary',async t=>{
 const {createDspBridge,makeHeader,BLOCK_FRAMES}=require('../native-dsp-bridge');
 const cfg=lib.nativeDspConfigV2({masterEnabled:true,reverb:true,reverbAmount:100});
 assert.equal(makeHeader(96000,2,96000*300,cfg),null); // byte cap
 assert.equal(makeHeader(48000,2,48000*301,cfg),null);
 assert.ok(makeHeader(48000,2,48000*35,cfg));
 const bridge=createDspBridge({app:{isPackaged:false}});
 if(!bridge.available()){if(process.platform==='win32'&&process.env.GITHUB_ACTIONS==='true')assert.fail('CI native DSP adapter absent');t.skip('native DSP developer build absent');return;}
 const frames=48000*35,s=bridge.open(48000,2,frames,cfg);assert.equal(s.ok,true);
 assert.equal(bridge.open(48000,2,1,cfg).code,'native-dsp-busy');
 assert.equal((await bridge.chunk('wrong',new Uint8Array(8))).ok,false);
 try{
  let measured=false;
  for(let offset=0;offset<frames;offset+=BLOCK_FRAMES){
   const count=Math.min(BLOCK_FRAMES,frames-offset),pcm=new Uint8Array(count*8);
   if(offset===0)new DataView(pcm.buffer).setFloat32((BLOCK_FRAMES-1)*8,.5,true);
   const res=await bridge.chunk(s.session,pcm);assert.equal(res.ok,true,res.code);
   if(offset===BLOCK_FRAMES){
    const view=new DataView(res.pcm.buffer,res.pcm.byteOffset,res.pcm.byteLength);
    assert.ok(Math.abs(view.getFloat32((Math.floor(48000*.037)-1)*8,true)-.14)<1e-5);
    measured=true;
   }
  }
  assert.ok(measured);assert.equal((await bridge.finish(s.session)).ok,true);
 }finally{bridge.cancel(s.session);}
});


test('bounded loudness accumulation rejects malformed input and stays stable on a long quiet tail',()=>{
 const fs=8000,a=sine(997,2,fs,dbfs(-23));
 const long=new Float32Array(fs*120);long.set(a);
 const short=new Float32Array(fs*4);short.set(a);
 assert.ok(Math.abs(lib.integratedLufs([long,long],fs)-lib.integratedLufs([short,short],fs))<.05);
 assert.equal(lib.integratedLufs([a,a.subarray(1)],fs),-Infinity);
 assert.equal(lib.integratedLufs([a],NaN),-Infinity);
});


test('video DSP config activates only selected supported effects, respects external bypass',()=>{
 const A=require('../renderer/audiolib');
 const state={masterEnabled:true,routeBypass:false,eqBands:[0,0,6],bassBoost:3,presence:50,balance:-25};
 const active=A.videoFxConfig(state,true);assert.equal(active.active,true);assert.equal(active.eq[2],6);assert.equal(active.bass,3);assert.equal(active.balance,-.25);
 assert.equal(A.videoFxConfig({...state,routeBypass:true},true).active,false);
 assert.equal(A.videoFxConfig({...state,masterEnabled:false},true).active,false);
 assert.equal(A.videoFxConfig(state,false).active,false);
 assert.equal(A.videoFxConfig({masterEnabled:true,compressor:true,reverb:true},true).active,false);
});


test('automatic crossfade respects playback rate, short tracks and remaining time',()=>{
 const A=require('../renderer/audiolib');
 assert.equal(A.autoFadeDue(60,55,1,5),true);
 assert.equal(A.autoFadeDue(60,54,1,5),false);
 assert.equal(A.autoFadeDue(60,50,2,5),true);
 assert.equal(A.autoFadeDue(4,1,1,20),false);
 assert.equal(A.autoFadeDue(4,2,1,20),true);
 for(const row of [[60,60,1,5],[60,59.99,1,5],[Infinity,10,1,5],[60,55,1,0],[60,55,0,5]])assert.equal(A.autoFadeDue(...row),false);
 assert.equal(A.remainingFade(5,60,58,2),1);
 assert.equal(A.remainingFade(5,60,60,1),0);
 assert.equal(A.remainingFade(60,100,0,1),30);
});


test('normalization headroom uses measured true peak without changing the LUFS target',()=>{
 const quiet=lib.normalizationPlan(-23,-20);assert.equal(quiet.requestedDb,5);assert.equal(quiet.gainDb,5);assert.equal(quiet.peakLimited,false);
 const transient=lib.normalizationPlan(-23,-.1);assert.equal(transient.requestedDb,5);assert.ok(Math.abs(transient.gainDb+.9)<1e-12);assert.ok(transient.peakLimited);assert.ok(Math.abs(transient.gain-lib.dbToLinear(-.9))<1e-12);
 const loud=lib.normalizationPlan(-10,-.1);assert.equal(loud.gainDb,-8);assert.equal(loud.peakLimited,false);
 const clipped=lib.normalizationPlan(-20,2);assert.equal(clipped.gainDb,-3);
 assert.equal(lib.normalizationPlan(-Infinity,-Infinity).gain,1);
 assert.equal(lib.normalizationPlan(-30,NaN).gain,1);assert.equal(lib.normalizationPlan(-30,NaN).peakVerified,false);
 assert.equal(lib.normalizationPlan(-10,NaN).gainDb,-8);
});

test('APO headroom matches rounded profile gains and numeric strings', () => {
  const profile = { bands: ['4.05', -0.049], bassBoost: '6.05' };
  const p = lib.parseEqualizerApo(lib.toEqualizerApo(profile));
  assert.deepEqual(p.filters.map(f => f.gain), [4.1, 6.1]);
  assert.equal(p.preamp, -10.2);
  assert.deepEqual(profile.bands, ['4.05', -0.049]);
});

test('APO export clamps restored values and ignores invalid or absent bands', () => {
  const text = lib.toEqualizerApo({ bands: new Float32Array([NaN, Infinity, -24, 42]), bassBoost: 'invalid' });
  assert.doesNotMatch(text, /NaN|Infinity/);
  const p = lib.parseEqualizerApo(text);
  assert.equal(p.preamp, -12);
  assert.deepEqual(p.filters.map(f => [f.fc, f.gain]), [[125, -12], [250, 12]]);
  assert.deepEqual(lib.parseEqualizerApo(lib.toEqualizerApo(null)), {preamp: 0, filters: []});
});

test('DSP preset startup and import share control limits and accept legacy EQ-only profiles', () => {
  const B = require('../renderer/backup');
  const legacy = { name: 'Δοκιμή', bands: [-12, 12, 0, 0, 0, 0, 0, 0, 0, 0] };
  const full = { ...legacy, balance: -100, bassBoost: 12, volumeBoost: 12, presence: 100,
    reverbAmount: 0, exciterAmount: 100, surround: 100, compressorMode: 'night' };
  const restore = p => B.sanitize({ 'waveframe.userPresets': JSON.stringify([legacy, p]) });
  assert.ok(restore(full));
  assert.equal(B.validPreset({ ...legacy, bands: Array(10) }), false);
  for (const change of [{ bands: Array(10).fill(-13) }, { balance: -101 }, { bassBoost: -1 },
    { volumeBoost: 1e30 }, { presence: 101 }, { reverbAmount: -1 }, { exciterAmount: 101 },
    { surround: 101 }, { compressorMode: 'invalid' }]) {
    const bad = { ...full, ...change };
    assert.equal(B.validPreset(bad), false);
    assert.equal(restore(bad), null);
  }
});

test('invalid peak data cannot authorize positive normalization gain',()=>{
 for(const bad of [null,[],[[]],[[0,NaN]],[[0,Infinity]],[[.1],[.1,.2]],[[0,'0']]]){
  const peak=lib.truePeakDb(bad);
  assert.ok(Number.isNaN(peak));
  const plan=lib.normalizationPlan(-30,peak);
  assert.equal(plan.gainDb,0);assert.equal(plan.peakVerified,false);
 }
 assert.equal(lib.truePeakDb([new Float32Array(10)]),-Infinity);
 assert.ok(Number.isFinite(lib.truePeakDb([new Float32Array([0,.5,0])])));
});

// Header fixtures exercise admission only; the actual Electron self-test
// feeds an encoded PCM file through Chromium decoding and the real DSP graph.
function abWavFixture({rate=48000,channels=2,seconds=1}={}){
 const size=rate*seconds*channels*2,bytes=new Uint8Array(44+size),v=new DataView(bytes.buffer);
 const ascii=(o,s)=>{for(let i=0;i<s.length;i++)bytes[o+i]=s.charCodeAt(i);};
 ascii(0,'RIFF');v.setUint32(4,bytes.length-8,true);ascii(8,'WAVE');ascii(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,channels,true);v.setUint32(24,rate,true);v.setUint32(28,rate*channels*2,true);v.setUint16(32,channels*2,true);v.setUint16(34,16,true);ascii(36,'data');v.setUint32(40,size,true);
 return bytes;
}
test('A/B WAV admission accepts bounded PCM mono and stereo across sample rates',()=>{
 for(const channels of [1,2])for(const rate of [8000,44100,48000,96000]){
  const bytes=abWavFixture({rate,channels,seconds:.5});
  assert.deepEqual(lib.abWavReferenceInfo(bytes),{channels,sampleRate:rate,frames:rate/2,seconds:.5});
 }
 const max=abWavFixture({rate:8000,channels:1,seconds:30});assert.equal(lib.abWavReferenceInfo(max).seconds,30);
 assert.equal(lib.abWavReferenceInfo(abWavFixture({rate:96000,channels:2,seconds:30})),null);
});
test('A/B WAV admission rejects compressed malformed oversize and truncated references',()=>{
 const bad=(offset,method,value)=>{const a=abWavFixture();new DataView(a.buffer)[method](offset,value,true);return a;};
 for(const a of [null,{},new Uint8Array(43),new Uint8Array(8*1024*1024+1),abWavFixture({seconds:.25}),abWavFixture({rate:8000,channels:1,seconds:31}),bad(4,'setUint32',0),bad(16,'setUint32',17),bad(20,'setUint16',3),bad(22,'setUint16',6),bad(24,'setUint32',200000),bad(28,'setUint32',1),bad(32,'setUint16',1),bad(34,'setUint16',24),bad(40,'setUint32',0xffffffff),abWavFixture().subarray(0,-1)])assert.equal(lib.abWavReferenceInfo(a),null);
});
test('A/B WAV admission respects aligned extra chunks and rejects ambiguous duplicate chunks',()=>{
 const old=abWavFixture({channels:1,rate:8000}),extra=new Uint8Array([74,85,78,75,3,0,0,0,1,2,3,0]);
 const withChunk=new Uint8Array(old.length+extra.length);withChunk.set(old.subarray(0,12));withChunk.set(extra,12);withChunk.set(old.subarray(12),12+extra.length);new DataView(withChunk.buffer).setUint32(4,withChunk.length-8,true);
 assert.equal(lib.abWavReferenceInfo(withChunk).frames,8000);
 const duplicate=new Uint8Array(old.length+24);duplicate.set(old.subarray(0,36));duplicate.set(old.subarray(12,36),36);duplicate.set(old.subarray(36),60);new DataView(duplicate.buffer).setUint32(4,duplicate.length-8,true);assert.equal(lib.abWavReferenceInfo(duplicate),null);
 const malformed=withChunk.slice();new DataView(malformed.buffer).setUint32(16,0xffffffff,true);assert.equal(lib.abWavReferenceInfo(malformed),null);
});

test('A/B temporal envelope measures pooled stereo RMS and sample peaks over exact non-overlapping windows',()=>{
 const rate=8000,left=new Float32Array(rate),right=new Float32Array(rate);
 left.fill(.25,0,rate/2);right.fill(-.5,0,rate/2);left.fill(.75,rate/2);right.fill(.75,rate/2);
 const e=lib.abTemporalEnvelope([left,right],rate,2);
 assert.equal(e.duration,1);assert.equal(e.windows.length,2);
 assert.equal(e.windows[0].start,0);assert.equal(e.windows[0].end,.5);
 assert.ok(Math.abs(e.windows[0].peak-20*Math.log10(.5))<1e-10);
 assert.ok(Math.abs(e.windows[0].rms-20*Math.log10(Math.sqrt((.25**2+.5**2)/2)))<1e-10);
 assert.equal(e.windows[1].start,.5);assert.equal(e.windows[1].end,1);
 assert.ok(Math.abs(e.windows[1].peak-20*Math.log10(.75))<1e-10);
 assert.ok(Math.abs(e.windows[1].rms-e.windows[1].peak)<1e-10);
 assert.equal(left[0],.25);assert.equal(right[0],-.5);
});
test('A/B temporal envelope represents silence, retains tail, handles uneven windows and attenuation',()=>{
 const rate=48000,frames=4*rate+1,source=new Float32Array(frames);
 source.fill(.25,0,rate*3);
 const original=lib.abTemporalEnvelope([source],rate),matched=lib.abTemporalEnvelope([Float32Array.from(source,v=>v*.5)],rate);
 assert.equal(original.windows.length,80);assert.equal(original.windows[0].start,0);
 assert.equal(original.windows.at(-1).end,frames/rate);
 for(let i=1;i<80;i++)assert.equal(original.windows[i].start,original.windows[i-1].end);
 assert.equal(original.windows.at(-1).peak,null);assert.equal(original.windows.at(-1).rms,null);
 assert.ok(Math.abs(matched.windows[1].rms-original.windows[1].rms+20*Math.log10(2))<1e-10);
 assert.ok(Math.abs(matched.windows[1].peak-original.windows[1].peak+20*Math.log10(2))<1e-10);
 const serialized=JSON.parse(JSON.stringify(original));assert.equal(serialized.windows.at(-1).rms,null);
});
test('A/B temporal envelope rejects mismatched, nonfinite or unbounded inputs and preserves over-range',()=>{
 const data=new Float32Array(8000);data[0]=1.25;
 assert.ok(lib.abTemporalEnvelope([data],8000).windows[0].peak>0);
 for(const args of [[null,8000],[[data,data,data],8000],[[data,new Float32Array(10)],8000],[[data],7999],[[data],96001],[[data],8000,121],[[data],8000,0],[[new Float32Array(4*8000+2)],8000],[[Array.from(data)],8000],[[new Float32Array([0])],8000]]){
  assert.equal(lib.abTemporalEnvelope(...args),null);
 }
 data[5]=NaN;assert.equal(lib.abTemporalEnvelope([data],8000),null);
});


test('EQ plot keeps handles visible, uses logarithmic frequency spacing and matches half-dB sliders',()=>{
 const p=lib.eqPlot(600,150);
 assert.equal(p.x(0),p.left);assert.equal(p.x(9),p.right);
 assert.ok(p.x(1)>p.x(0));assert.equal(p.nearest(p.x(7)),7);
 assert.equal(p.gain(p.y(6.5)),6.5);assert.equal(p.gain(p.y(-5.5)),-5.5);
 assert.equal(p.gain(-100),12);assert.equal(p.gain(1000),-12);
 assert.equal(p.gain(NaN),null);assert.equal(p.nearest(Infinity),null);
 assert.equal(lib.eqPlot(0,150),null);assert.equal(lib.eqPlot(600,12),null);
});


test('A/B window selection uses synchronized actual measurement boundaries',()=>{
 const a={duration:1,windows:[{start:0,end:.3,rms:-20,peak:-10},{start:.3,end:1,rms:null,peak:null}]};
 const b={duration:1,windows:[{start:0,end:.3,rms:-19,peak:-9},{start:.3,end:1,rms:-40,peak:-30}]};
 const m=lib.abWindowModel(a,b,'rms');assert.ok(m);assert.equal(m.indexAt(0),0);assert.equal(m.indexAt(.299),0);assert.equal(m.indexAt(.3),1);assert.equal(m.indexAt(1),1);assert.equal(m.indexAt(NaN),null);
 assert.equal(lib.abWindowModel(a,{...b,windows:[{...b.windows[0],end:.4},b.windows[1]]},'rms'),null);
 assert.equal(lib.abWindowModel(a,{...b,windows:[{...b.windows[0],rms:Infinity},b.windows[1]]},'rms'),null);
 assert.equal(lib.abWindowModel(a,b,'lufs'),null);
 assert.equal(lib.abWindowModel(a,{...b,duration:2},'peak'),null);
});


test('EQ view switching exposes pressed state and releases an interrupted drag',()=>{
 const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
 const html=fs.readFileSync(path.join(__dirname,'../renderer/index.html'),'utf8');
 const source=fs.readFileSync(path.join(__dirname,'../renderer/app.js'),'utf8');
 assert.match(html,/data-eq-view="sliders" aria-controls="eqRack" aria-pressed="true"/);
 assert.match(html,/data-eq-view="curve" aria-controls="eqCurveCanvas" aria-pressed="false"/);
 const start=source.indexOf("eqViewSeg.addEventListener('click'");
 const end=source.indexOf('\nfunction setEqUi',start);
 assert.ok(start>=0&&end>start);
 let click,resized=0,released=null;
 const make=(view)=>({dataset:{eqView:view},attrs:{},classList:{toggle(k,v){this[k]=v;}},setAttribute(k,v){this.attrs[k]=v;}});
 const sliders=make('sliders'),curve=make('curve'),rack=make('rack'),canvas=make('canvas');
 canvas.hasPointerCapture=id=>id===7;canvas.releasePointerCapture=id=>{released=id;};
 const seg={children:[sliders,curve],contains:b=>b===sliders||b===curve,addEventListener:(type,fn)=>{click=fn;}};
 const context={eqViewSeg:seg,els:{eqRack:rack},eqCurveCanvas:canvas,resizeEqCurve:()=>resized++,draggingEqPointer:7};
 vm.runInNewContext(source.slice(start,end),context);
 click({target:{closest:()=>curve}});
 assert.equal(curve.attrs['aria-pressed'],'true');assert.equal(sliders.attrs['aria-pressed'],'false');
 assert.equal(rack.classList['dep-hidden'],true);assert.equal(canvas.classList['dep-hidden'],false);assert.equal(resized,1);
 click({target:{closest:()=>sliders}});
 assert.equal(sliders.attrs['aria-pressed'],'true');assert.equal(curve.attrs['aria-pressed'],'false');
 assert.equal(rack.classList['dep-hidden'],false);assert.equal(canvas.classList['dep-hidden'],true);
 assert.equal(released,7);assert.equal(context.draggingEqPointer,null);
 click({target:{closest:()=>make('curve')}});assert.equal(resized,1);
});
