'use strict';
// A single bounded OS printer model and reusable UI for Photo and Collage.
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.OpsisPrintDevices=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
 const MAX_PRINTERS=256;
 const validName=v=>typeof v==='string'&&v.length>=1&&v.length<=512&&v.trim().length>0&&!/[\u0000-\u001f\u007f-\u009f]/.test(v);
 function normalizePrinters(raw){
  if(!Array.isArray(raw))return [];
  const seen=new Set(),out=[];
  for(const p of raw.slice(0,4096)){
   if(!p||!validName(p.name)||seen.has(p.name))continue;
   seen.add(p.name);
   out.push({name:p.name,displayName:validName(p.displayName)?p.displayName:p.name,isDefault:p.isDefault===true});
  }
  return out.sort((a,b)=>Number(b.isDefault)-Number(a.isDefault)||a.displayName.localeCompare(b.displayName)||a.name.localeCompare(b.name)).slice(0,MAX_PRINTERS);
 }
 function selection(value,printers){
  if(value==='')return {ok:true,device:null};
  if(!validName(value)||!Array.isArray(printers)||!printers.some(p=>p.name===value))return {ok:false,device:null};
  return {ok:true,device:value};
 }
 function mount({prefix,api,labels,locked,onChange=()=>{}}){
  const $=suffix=>document.getElementById(prefix+suffix),select=$('Printer'),refresh=$('PrintersRefresh'),status=$('PrinterStatus'),copies=$('PrintCopies');
  let printers=[],state='idle',busy=false,stale=false,choice='';
  function sync(){
   const l=labels();
   $('PrinterLabel').textContent=l.title;$('PrinterHint').textContent=l.hint;refresh.textContent=l.refresh;
   $('PrintCopiesLabel').textContent=l.copies;
   if(select.options.length)select.options[0].textContent=l.system;
   for(let i=1;i<select.options.length;i++){
    const option=select.options[i],p=printers.find(p=>p.name===option.value);
    if(p)option.textContent=p.displayName+(p.displayName!==p.name?' · '+p.name:'')+(p.isDefault?' ('+l.defaultLabel+')':'');
   }
   status.textContent=stale?l.removed:state==='loading'?l.loading:state==='error'?l.error:state==='ready'&&!printers.length?l.empty:state==='ready'?String(printers.length):'';
   const disabled=locked()||busy;
   select.disabled=disabled;refresh.disabled=disabled;copies.disabled=disabled||!choice;
  }
  async function reload(){
   if(busy||locked())return false;
   busy=true;state='loading';sync();onChange();
   try{
    const r=await api.photoPrinters();
    if(!r?.ok){printers=[];state='error';}
    else{printers=normalizePrinters(r.printers);state='ready';}
   }catch{printers=[];state='error';}
   finally{
    if(choice&&!selection(choice,printers).ok){choice='';stale=true;}
    select.replaceChildren(new Option('', ''),...printers.map(p=>new Option(p.displayName,p.name)));
    select.value=choice;busy=false;sync();onChange();
   }
   return state==='ready';
  }
  select.addEventListener('change',()=>{choice=selection(select.value,printers).ok?select.value:'';stale=false;select.value=choice;sync();onChange();});
  refresh.addEventListener('click',()=>{stale=false;reload();});
  const details=select.closest('details');
  details?.addEventListener('toggle',()=>{if(details.open)reload();});
  document.addEventListener('waveframe:language-changed',sync);
  sync();if(details?.open)reload();
  return Object.freeze({sync,reload,available:()=>!busy&&!stale&&(state!=='ready'||printers.length>0),request:()=>({device:choice||null,copies:choice?Number(copies.value):1}),removed:()=>{stale=true;sync();reload();}});
 }
 return {MAX_PRINTERS,validName,normalizePrinters,selection,mount};
});
