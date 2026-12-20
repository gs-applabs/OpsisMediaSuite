'use strict';
// Local listening history for the smart collections of the playlist. Stored only on this computer
// (localStorage "waveframe.playHistory", part of the user's own settings backup); nothing is sent anywhere.
(function(root){
const MAX_ENTRIES=2000,RECENT_MS=30*24*60*60*1000,MOST_PLAYS=3,MIN_SECONDS=10;
const VIEWS=Object.freeze(['recent','most','never']);
const validKey=k=>typeof k==='string'&&k.length>0&&k.length<=4096;
const validEntry=e=>Array.isArray(e)&&e.length===2&&Number.isSafeInteger(e[0])&&e[0]>0&&Number.isSafeInteger(e[1])&&e[1]>=0;
// {path key: [times played, last played in ms]}
function valid(data){
 if(!data||typeof data!=='object'||Array.isArray(data))return false;
 const rows=Object.entries(data);
 return rows.length<=MAX_ENTRIES&&rows.every(([k,e])=>validKey(k)&&validEntry(e));
}
function parse(text){
 try{const data=JSON.parse(text);if(valid(data))return new Map(Object.entries(data));}catch{}
 return new Map();
}
const serialize=history=>JSON.stringify(Object.fromEntries(history));
// Counts one listen; the least recently played entries leave first when the history is full.
function record(history,key,now){
 if(!validKey(key)||!Number.isSafeInteger(now)||now<0)return false;
 const old=history.get(key);history.delete(key);
 history.set(key,[Math.min((old?.[0]||0)+1,1000000),now]);
 while(history.size>MAX_ENTRIES){
  let oldest=null,at=Infinity;
  for(const [k,e] of history)if(e[1]<at){at=e[1];oldest=k;}
  history.delete(oldest);
 }
 return true;
}
// A listen counts after ten seconds, or half of a shorter track.
function listened(seconds,duration){
 if(!Number.isFinite(seconds)||seconds<=0)return false;
 return seconds>=(Number.isFinite(duration)&&duration>0?Math.min(MIN_SECONDS,duration/2):MIN_SECONDS);
}
// HTMLMediaElement.played reports actual covered ranges, unlike currentTime
// which jumps on a seek. Count their union, not the current position, and
// never count a range twice. Bound work for extremely fragmented playback.
function playedSeconds(ranges,duration){
 const count=ranges?.length;
 if(!Number.isSafeInteger(count)||count<=0)return 0;
 const limit=Number.isFinite(duration)&&duration>0?duration:Infinity;
 const clipped=[];
 try{
  for(let i=0;i<Math.min(count,4096);i++){
   const a=ranges.start(i),b=ranges.end(i);
   if(!Number.isFinite(a)||!Number.isFinite(b)||a<0||b<a)return 0;
   const start=Math.min(limit,a),stop=Math.min(limit,b);
   if(stop>start)clipped.push([start,stop]);
  }
 }catch{return 0;}
 // Native TimeRanges are ordered. Preserve union semantics for restored
 // or injected range providers too, without counting overlapping time twice.
 clipped.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 let total=0,end=0;
 for(const [a,b] of clipped){const start=Math.max(a,end);if(b>start){total+=b-start;end=b;}}
 return total;
}
// Items without a local path key cannot be tracked, so they belong to no collection.
function matches(history,key,view,now){
 if(!validKey(key)||!VIEWS.includes(view))return false;
 const e=history.get(key);
 if(view==='never')return !e;
 if(!e)return false;
 return view==='most'?e[0]>=MOST_PLAYS:Number.isSafeInteger(now)&&now>=e[1]&&now-e[1]<=RECENT_MS;
}
const api={MAX_ENTRIES,VIEWS,valid,parse,serialize,record,listened,playedSeconds,matches};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.OpsisPlayHistory=api;
})(typeof window!=='undefined'?window:globalThis);
