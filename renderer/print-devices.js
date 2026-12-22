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
  let printers=[],state='idle',busy=false,stale=false,choice='',labelSignature='';
  function validCopies(){return !choice||copies.value!==''&&Number.isInteger(Number(copies.value))&&Number(copies.value)>=1&&Number(copies.value)<=20;}
  function sync(){
   const l=labels();
   const signature=JSON.stringify([l,printers]);
   if(signature!==labelSignature){
    labelSignature=signature;
    $('PrinterLabel').textContent=l.title;$('PrinterHint').textContent=l.hint;refresh.textContent=l.refresh;
    $('PrintCopiesLabel').textContent=l.copies;
    if(select.options.length)select.options[0].textContent=l.system;
    for(let i=1;i<select.options.length;i++){
     const option=select.options[i],p=printers[i-1];
     if(p&&p.name===option.value)option.textContent=p.displayName+(p.displayName!==p.name?' · '+p.name:'')+(p.isDefault?' ('+l.defaultLabel+')':'');
    }
   }
   const message=stale?l.removed:state==='loading'?l.loading:state==='error'?l.error:state==='ready'&&!printers.length?l.empty:state==='ready'?String(printers.length):'';
   if(status.textContent!==message)status.textContent=message;
   status.dataset.state=state;
   copies.setAttribute('aria-invalid',String(!validCopies()));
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
    select.replaceChildren(new Option('', ''),...printers.map(p=>new Option(p.displayName,p.name)));labelSignature='';
    select.value=choice;busy=false;sync();onChange();
   }
   return state==='ready';
  }
  select.addEventListener('change',()=>{choice=selection(select.value,printers).ok?select.value:'';stale=false;select.value=choice;sync();onChange();});
  copies.addEventListener('input',()=>{sync();onChange();});
  copies.addEventListener('change',()=>{sync();onChange();});
  refresh.addEventListener('click',()=>{stale=false;reload();});
  const details=select.closest('details');
  details?.addEventListener('toggle',()=>{if(details.open)reload();});
  document.addEventListener('waveframe:language-changed',sync);
  sync();if(details?.open)reload();
  return Object.freeze({sync,reload,available:()=>!busy&&!stale&&validCopies()&&(state!=='ready'||printers.length>0),request:()=>({device:choice||null,copies:choice?Number(copies.value):1}),removed:()=>{stale=true;sync();reload();}});
 }
 return {MAX_PRINTERS,validName,normalizePrinters,parseDefaultPrinter,selection,mount};
});
