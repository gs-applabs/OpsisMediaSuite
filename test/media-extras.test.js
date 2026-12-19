'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const A=require('../renderer/audiolib');
const P=require('../renderer/photolib');
const {lyricsText}=require('../music-tags');

test('true peak finds the level between samples',()=>{
 const rate=48000,n=rate/4;
 // a quarter-rate sine sampled 45 degrees off its crests: every sample is 3 dB below the real peak
 const x=Float32Array.from({length:n},(_,i)=>Math.sin(Math.PI/2*i+Math.PI/4)*0.5);
 const sample=20*Math.log10(Math.max(...x));
 const peak=A.truePeakDb([x]);
 assert.ok(Math.abs(sample+9.03)<0.05,String(sample));
 assert.ok(Math.abs(peak+6.02)<0.25,String(peak));
 assert.equal(A.truePeakDb([new Float32Array(100)]),-Infinity);
 assert.ok(Math.abs(A.truePeakDb([Float32Array.of(0,1,0)])-0)<0.01);
});

test('straighten rotates inside the picture without blank corners',()=>{
 const w=120,h=80,data=new Uint8ClampedArray(w*h*4);
 for(let i=0;i<w*h;i++)data.set([200,100,50,255],i*4);
 const source={data,width:w,height:h},copy=Uint8ClampedArray.from(data);
 const out=P.geometry(source,{...P.defaults(),straighten:10});
 assert.ok(out.width<w&&out.height<h&&Math.abs(out.width/out.height-w/h)<0.05,out.width+'x'+out.height);
 for(let i=0;i<out.width*out.height;i++)assert.deepEqual([...out.data.subarray(i*4,i*4+4)],[200,100,50,255]);
 assert.deepEqual(data,copy);
 // the size shown before export equals the exported size
 for(const rotate of [0,90])for(const crop of [null,{x:0.1,y:0.2,w:0.5,h:0.6}]){
  const params={...P.defaults(),straighten:-7.5,rotate,crop},real=P.geometry(source,params);
  assert.deepEqual(P.outputSize(w,h,params),{width:real.width,height:real.height});
 }
 assert.equal(P.geometry(source,P.defaults()),source);
 assert.equal(P.clampParams({straighten:90}).straighten,15);
 // direction: positive turns the picture clockwise, so a left-edge mark moves up
 const mark=new Uint8ClampedArray(w*h*4);
 for(let y=38;y<42;y++)for(let x=0;x<w/2;x++)mark.set([255,255,255,255],(y*w+x)*4);
 const turned=P.geometry({data:mark,width:w,height:h},{...P.defaults(),straighten:10});
 const rows=[];for(let y=0;y<turned.height;y++)if(turned.data[(y*turned.width+2)*4]>128)rows.push(y);
 assert.ok(rows.length&&rows[0]<turned.height/2-2,String(rows));
});

test('embedded lyrics become bounded plain text',()=>{
 assert.equal(lyricsText({lyrics:['line one\nline two']}),'line one\nline two');
 assert.equal(lyricsText({lyrics:[{text:'a\u0000b'}]}),'a b');
 assert.equal(lyricsText({lyrics:[{syncText:[{text:'one',timestamp:1},{text:'two',timestamp:2}]}]}),'one\ntwo');
 assert.equal(lyricsText({lyrics:['x'.repeat(50000)]}).length,20000);
 for(const none of [{},{lyrics:[]},{lyrics:[{}]},null])assert.equal(lyricsText(none),'');
});
