'use strict';
// A single bounded OS printer model and reusable UI for Photo and Collage.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.OpsisPrintDevices=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
 const MAX_PRINTERS=256;
 const validName=v=>typeof v==='string'&&v.length>=1&&v.length<=512&&v.trim().length>0&&!/[\u0000-\u001f\u007f-\u009f]/.test(v);
 function normalizePrinters(raw,defaultName=null){
  if(!Array.isArray(raw))return [];
  const seen=new Set(),out=[];
  for(const p of raw.slice(0,4096)){
   if(!p||!validName(p.name)||seen.has(p.name))continue;
   seen.add(p.name);
   out.push({name:p.name,displayName:validName(p.displayName)?p.displayName:p.name,isDefault:validName(defaultName)?p.name===defaultName:p.isDefault===true});
  }
  return out.sort((a,b)=>Number(b.isDefault)-Number(a.isDefault)||a.displayName.localeCompare(b.displayName)||a.name.localeCompare(b.name)).slice(0,MAX_PRINTERS);
 }
 function parseDefaultPrinter(raw,platform){
  if(typeof raw!=='string'||raw.length>4096)return null;
  let value=raw.replace(/^\uFEFF/,'').trim();
  if(platform!=='win32'){
   const match=/^system default destination: (.+)$/i.exec(value);
   value=match?.[1]||'';
  }
  return validName(value)?value:null;
 }
 function selection(value,printers){
  if(value==='')return {ok:true,device:null};
  if(!validName(value)||!Array.isArray(printers)||!printers.some(p=>p.name===value))return {ok:false,device:null};
  return {ok:true,device:value};
 }
 function mount({prefix,api,labels,locked,onChange=()=>{}}){
  const $=suffix=>document.getElementById(prefix+suffix),select=$('Printer'),refresh=$('PrintersRefresh'),status=$('PrinterStatus'),copies=$('PrintCopies');
  let printers=[],state='idle',busy=false,stale=false,pending=false,scheduled=false,choice='',labelSignature='';
  function validCopies(){return !choice||copies.value!==''&&Number.isInteger(Number(copies.value))&&Number(copies.value)>=1&&Number(copies.value)<=20;}
  function sync(){
   const l=labels();
   const signature=JSON.stringify([l,printers,choice,stale,state]);
   if(signature!==labelSignature){
    labelSignature=signature;
    $('PrinterLabel').textContent=l.title;$('PrinterHint').textContent=l.hint;refresh.textContent=l.refresh;
    $('PrintCopiesLabel').textContent=l.copies;
    const defaultPrinter=printers.find(p=>p.isDefault);
    if(select.options.length)select.options[0].textContent=l.system+(defaultPrinter?' · '+l.defaultLabel+': '+defaultPrinter.displayName:'');
    for(let i=1;i<select.options.length;i++){
     const option=select.options[i],p=printers.find(p=>p.name===option.value);
     if(p)option.textContent=p.displayName+(p.displayName!==p.name?' · '+p.name:'')+(p.isDefault?' ('+l.defaultLabel+')':'');
     else if(option.value===choice)option.textContent=choice+' — '+(stale?l.removed:l.error);
    }
   }
   const message=state==='loading'?l.loading:state==='error'?l.error:stale?l.removed:state==='ready'&&!printers.length?l.empty:state==='ready'?l.title+': '+printers.length:'';
   if(status.textContent!==message)status.textContent=message;
   status.dataset.state=stale&&state==='ready'?'removed':state;
   select.setAttribute('aria-invalid',String(!!choice&&(stale||state==='error')));
   copies.setAttribute('aria-invalid',String(!validCopies()));
   const disabled=locked()||busy;
   select.disabled=disabled;refresh.disabled=disabled;copies.disabled=disabled||!choice||stale||state==='error';
   // An error may arrive while Photo/Collage still owns the export lock.
   // Defer one fresh discovery until the existing owner unlocks, never print.
   if(pending&&!disabled&&!scheduled){
    scheduled=true;
    Promise.resolve().then(()=>{scheduled=false;if(pending&&!busy&&!locked())void reload();});
   }
  }
  async function reload(){
   if(busy)return false;
   if(locked()){pending=true;return false;}
   pending=false;busy=true;state='loading';sync();onChange();
   try{
    const r=await api.photoPrinters();
    if(!r?.ok){printers=[];state='error';}
    else{printers=normalizePrinters(r.printers);state='ready';stale=choice?!selection(choice,printers).ok:!printers.length&&stale;}
   }catch{printers=[];state='error';}
   finally{
    // Keep an unavailable explicit destination visible. Never silently change
    // an intended office printer to the OS dialog/default on discovery failure.
    const options=[new Option('', ''),...printers.map(p=>new Option(p.displayName,p.name))];
    if(choice&&!selection(choice,printers).ok){const missing=new Option(choice,choice);missing.disabled=true;options.push(missing);}
    select.replaceChildren(...options);labelSignature='';
    select.value=choice;busy=false;sync();onChange();
   }
   return state==='ready';
  }
  select.addEventListener('change',()=>{
   // Unknown or disabled values must never become an implicit system-dialog choice.
   if(locked()||busy||!selection(select.value,printers).ok){select.value=choice;return;}
   choice=select.value;stale=false;select.value=choice;sync();onChange();
  });
  copies.addEventListener('input',()=>{sync();onChange();});
  copies.addEventListener('change',()=>{sync();onChange();});
  refresh.addEventListener('click',reload);
  const details=select.closest('details');
  details?.addEventListener('toggle',()=>{if(details.open)reload();});
  // Refresh only an open, visible panel after returning from OS settings.
  // Shared main-process discovery coalesces simultaneous calls.
  globalThis.addEventListener?.('focus',()=>{if(details?.open&&select.getClientRects().length)reload();});
  document.addEventListener('waveframe:language-changed',sync);
  sync();if(details?.open)reload();
  return Object.freeze({sync,reload,available:()=>!busy&&!pending&&!stale&&validCopies()&&(!choice||state==='ready'&&selection(choice,printers).ok)&&(state!=='ready'||printers.length>0),request:()=>({device:choice||null,copies:choice?Number(copies.value):1}),removed:()=>{stale=true;pending=true;sync();if(!locked()&&!busy)void reload();}});
 }
 return {MAX_PRINTERS,validName,normalizePrinters,parseDefaultPrinter,selection,mount};
});
