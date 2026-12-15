'use strict';
const $=id=>document.getElementById(id);
let target=null,previousTarget='',editing=new Set(),gestures=new Map();
const identityOf=value=>JSON.stringify(value);
let duration=0;
function preview(id,seconds){
 const seek=id==='seek';
 const value=Number($(id).value);
 const text=seek?clock(seconds??Math.round(value*duration/1000)):value+'%';
 $(seek?'elapsed':'volume-level').textContent=text;
 $(id).setAttribute('aria-valuetext',seek?text+' / '+clock(duration):text);
}
for(const id of ['seek','volume']){
 const control=$(id);
 control.addEventListener('input',()=>{
   if(!control.disabled&&(!gestures.has(id)||identityOf(gestures.get(id))===identityOf(target)))preview(id);
 });
 const begin=()=>{gestures.set(id,target);editing.add(id);};
 control.addEventListener('pointerdown',begin);
 control.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End','PageUp','PageDown'].includes(e.key)&&!e.repeat)begin();});
 for(const event of ['pointerup','keyup'])control.addEventListener(event,()=>editing.delete(id));
 for(const event of ['pointercancel','blur'])control.addEventListener(event,()=>{editing.delete(id);if(gestures.has(id))gestures.set(id,null);});
 control.addEventListener('change',()=>{
   editing.delete(id);
   const started=gestures.has(id)?gestures.get(id):target;
   gestures.delete(id);
   if(target&&started&&identityOf(started)===identityOf(target)&&!control.disabled)window.mediaFlyout.command({...started,action:id,value:Number(control.value)});
 });
}
const clock=s=>Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
$('mute').addEventListener('click',()=>{if(target)window.mediaFlyout.command({...target,action:'mute'});});
$('dismiss').addEventListener('click',()=>window.mediaFlyout.command('dismiss'));
for(const id of ['prev','playpause','next','stop'])$(id).addEventListener('click',()=>{if(target)window.mediaFlyout.command({...target,action:id});});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();window.mediaFlyout.command('dismiss');}});
window.mediaFlyout.onState(state=>{
 document.documentElement.lang=state.lang;
 document.documentElement.dataset.theme=state.theme;
 target=state.title?{title:state.title,owner:state.owner,id:state.id}:null;
 const identity=JSON.stringify(target);
 if(identity!==previousTarget){editing.clear();previousTarget=identity;}
 const p=state.progress;
 for(const id of ['seek','volume','mute'])$(id).disabled=!target||!p||(id==='seek'&&!p.duration);
 for(const id of ['seek','volume'])$(id).setAttribute('aria-label',state.labels[id]);
 $('mute').textContent=p?.muted?'🔇':'🔊';$('mute').setAttribute('aria-label',p?.muted?state.labels.unmute:state.labels.mute);$('mute').setAttribute('aria-pressed',String(!!p?.muted));
 duration=p?.duration||0;
 $('duration').textContent=clock(duration);
 if(!editing.has('seek')||!duration){
  $('seek').value=String(duration?Math.round(p.position/duration*1000):0);
  preview('seek',p?.position||0);
 }
 if(!editing.has('volume')||!p){
  $('volume').value=String(p?.volume??0);
  preview('volume');
 }
 $('source').textContent=state.owner==='video'?state.labels.video:state.labels.audio;
 $('title').textContent=state.title||state.labels.empty;
 $('playpause').textContent=state.playing?'⏸':'▶';
 for(const [id,label] of [['prev',state.labels.prev],['next',state.labels.next],['playpause',state.playing?state.labels.pause:state.labels.play],['stop',state.labels.stop],['dismiss',state.labels.close]]){
  $(id).title=label;$(id).setAttribute('aria-label',label);
  if(id!=='dismiss')$(id).disabled=!state.title;
 }
});
