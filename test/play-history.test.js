'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const H=require('../renderer/play-history');
const B=require('../renderer/backup');
const DAY=86400000,NOW=100*DAY;

test('a listen counts after ten seconds or half of a short track',()=>{
 assert.equal(H.listened(9.9,200),false);assert.equal(H.listened(10,200),true);
 assert.equal(H.listened(2,6),false);assert.equal(H.listened(3,6),true);
 assert.equal(H.listened(10,NaN),true);
 for(const bad of [0,-1,NaN,Infinity])assert.equal(H.listened(bad,10),false);
});
test('smart collections: recent, most played and never played',()=>{
 const h=new Map();
 for(let i=0;i<3;i++)H.record(h,'c:\\a.mp3',NOW);
 H.record(h,'c:\\old.mp3',NOW-31*DAY);
 const pick=view=>['c:\\a.mp3','c:\\old.mp3','c:\\new.mp3'].filter(k=>H.matches(h,k,view,NOW));
 assert.deepEqual(pick('recent'),['c:\\a.mp3']);
 assert.deepEqual(pick('most'),['c:\\a.mp3']);
 assert.deepEqual(pick('never'),['c:\\new.mp3']);
 assert.equal(H.matches(h,'','never',NOW),false);assert.equal(H.matches(h,'c:\\a.mp3','other',NOW),false);
});
test('history is bounded and drops the least recently played first',()=>{
 const h=new Map();
 for(let i=0;i<=H.MAX_ENTRIES;i++)H.record(h,'k'+i,1000+i);
 assert.equal(h.size,H.MAX_ENTRIES);assert.equal(h.has('k0'),false);assert.equal(h.has('k1'),true);
});
test('stored history round-trips and damaged data is refused, also by the settings backup',()=>{
 const h=new Map();H.record(h,'__proto__',5);H.record(h,'c:\\a.mp3',6);
 const text=H.serialize(h);
 assert.deepEqual([...H.parse(text)],[...h]);
 assert.ok(B.sanitize({'waveframe.playHistory':text}));
 for(const bad of ['x','[]','null','{"a":1}','{"a":[0,1]}','{"a":[1,-1]}','{"a":[1,2,3]}']){
  assert.equal(H.parse(bad).size,0,bad);
  assert.equal(B.sanitize({'waveframe.playHistory':bad}),null,bad);
 }
});


test('future or invalid timestamps cannot appear in recent collection',()=>{
 const h=new Map();H.record(h,'future',NOW+DAY);H.record(h,'today',NOW);
 assert.equal(H.matches(h,'future','recent',NOW),false);
 assert.equal(H.matches(h,'today','recent',NOW),true);
 assert.equal(H.matches(h,'today','recent',NaN),false);
 assert.equal(H.matches(h,'today','recent',NOW+30*DAY),true);
 assert.equal(H.matches(h,'today','recent',NOW+30*DAY+1),false);
});


test('history uses actual played ranges rather than seek position and counts union only',()=>{
 const ranges=rows=>({length:rows.length,start:i=>rows[i][0],end:i=>rows[i][1]});
 assert.equal(H.playedSeconds(ranges([]),300),0);
 assert.equal(H.playedSeconds(ranges([[100,100.25]]),300),.25);
 assert.equal(H.listened(H.playedSeconds(ranges([[100,100.25]]),300),300),false);
 assert.equal(H.playedSeconds(ranges([[0,4],[100,106]]),300),10);
 assert.equal(H.listened(H.playedSeconds(ranges([[0,4],[100,106]]),300),300),true);
 assert.equal(H.playedSeconds(ranges([[0,4],[2,5],[5,7]]),6),6);
 assert.equal(H.playedSeconds(ranges([[100,106],[0,4],[101,103]]),300),10);
 assert.equal(H.playedSeconds(ranges([[3,4]]),3),0);
 for(const bad of [null,ranges([[NaN,5]]),ranges([[5,2]]),ranges([[-1,3]]),{length:1,start(){throw Error('invalid');}}])assert.equal(H.playedSeconds(bad,300),0);
 assert.equal(H.playedSeconds({length:100000,start:i=>i*2,end:i=>i*2+1},Infinity),4096);
});
