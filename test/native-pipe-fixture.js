'use strict';
const {spawn}=require('node:child_process'),path=require('node:path'),assert=require('node:assert/strict'),fs=require('node:fs');
const {normalizeCommand,parseHostEvent}=require('../native-host');
const directshow=process.env.OPSIS_PIPE_ENGINE==='directshow';
const exe=path.resolve(process.env.OPSIS_NATIVE_TEST_EXE||'native-player/publish/Opsis.NativePlayer.exe');
const fixture=path.resolve(process.env.OPSIS_NATIVE_PIPE_FIXTURE||(directshow?'fixture.wav':'fixture.mkv'));
// Same working directory as the production native host; fixture path is absolute.
const child=spawn(exe,[directshow?'--directshow-pipe':'--selftest-pipe',fixture],{cwd:path.dirname(exe),stdio:['pipe','pipe','pipe'],windowsHide:true});
const events=[],errors=[];let buffer='',notify=()=>{};
child.stdout.setEncoding('utf8');child.stdout.on('data',s=>{buffer+=s;let i;while((i=buffer.indexOf('\n'))>=0){const line=buffer.slice(0,i).trim();buffer=buffer.slice(i+1);try{const e=JSON.parse(line);events.push(e);notify();}catch{}}});
child.stderr.on('data',b=>{if(errors.length<64)errors.push(String(b).slice(0,1024));});
child.stdin.on('error',()=>{});
const exited=new Promise((res,rej)=>{child.once('error',rej);child.once('close',res);});
exited.catch(()=>{});
function waitFor(fn){return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{notify=()=>{};reject(Error('missing native event'));},8000);notify=()=>{const r=events.find(fn);if(r){clearTimeout(timer);notify=()=>{};resolve(r);}};notify();});}
async function send(id,name,value,expected=true){
 const cmd=expected?normalizeCommand(name,value):{name,...(value===undefined?{}:{value})};
 assert.ok(cmd);child.stdin.write(JSON.stringify({id,...cmd})+'\n');
 const ack=await waitFor(e=>e.event==='ack'&&e.id===id);assert.equal(ack.ok,expected,JSON.stringify(ack));
}
const watchdog=setTimeout(()=>child.kill(),44000);
(async()=>{
 const ready=await waitFor(e=>e.event==='ready');assert.ok(parseHostEvent(JSON.stringify(ready)).durationMs>=(directshow?2500:4000));
 await send(1,'pause');await send(2,'seek',1500);
 assert.ok(await waitFor(e=>e.event==='position'&&Math.abs(e.positionMs-1500)<=300));
 await send(3,'seek',-1,false);await send(4,'seek',undefined,false);await send(5,'open','C:\\invalid',false);
 // Invalid oversized frames must not disable transport for subsequent valid commands.
 child.stdin.write('x'.repeat(257)+'\n');
 assert.equal((await waitFor(e=>e.event==='ack'&&e.id===0)).ok,false);
 await send(6,'pause');await send(7,'seek',1000);
 assert.ok(await waitFor(e=>e.event==='position'&&Math.abs(e.positionMs-1000)<=300));
 await send(8,'volume',101,false);
 if(!directshow){
   const initial=parseHostEvent(JSON.stringify(ready));assert.ok(initial.audioTracks?.length>=2,'Multitrack fixture must contain at least two actual selectable audio streams: '+JSON.stringify(initial));
   const selected=initial.audioTracks.find(t=>t.id!==initial.audioTrack);assert.ok(selected);
   await send(9,'audio-track',selected.id);
   assert.ok(await waitFor(e=>e.event==='position'&&e.audioTrack===selected.id&&events.indexOf(e)>events.findIndex(x=>x.event==='ack'&&x.id===9)));
   await send(10,'audio-track',2147483647,false);
   await send(11,'audio-track',initial.audioTrack);
   assert.ok(await waitFor(e=>e.event==='position'&&e.audioTrack===initial.audioTrack&&events.indexOf(e)>events.findIndex(x=>x.event==='ack'&&x.id===11)));
 }
 child.stdin.end();const code=await exited;assert.equal(code,0,'Native pipe process exit '+code+'; '+JSON.stringify({fixture:path.basename(fixture),errors,lastEvents:events.slice(-5)}));
 {const end=events.findIndex(e=>e.event==='position'&&parseHostEvent(JSON.stringify(e)).ended===true);assert.ok(end>=0,'Real native EOF was not reported');assert.ok(events.slice(0,end).some(e=>e.event==='position'&&e.ended===false&&e.playing===false),'Paused must not be reported as EOF');assert.ok(events.slice(end+1).some(e=>e.event==='position'&&e.ended===false&&e.playing===true),'Replay after actual EOF was not reported');}
 console.log('Native redirected pipe acknowledgments and seek verified; actual EOF and replay verified');
})().catch(e=>{console.error(e);console.error(JSON.stringify({fixture:path.basename(fixture),errors,lastEvents:events.slice(-5)}));process.exitCode=1;child.kill();}).finally(()=>{clearTimeout(watchdog);fs.writeFileSync(process.env.OPSIS_NATIVE_PIPE_EVIDENCE||(directshow?'directshow-pipe-result.json':'pipe-result.json'),JSON.stringify({fixture:path.basename(fixture),events,errors},null,2));});
