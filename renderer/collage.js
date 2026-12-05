'use strict';
// Local collage geometry and lazy Photo Studio UI. No external dependencies.
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.WaveframeCollage=factory();})(typeof self!=='undefined'?self:this,function core(){
  const MAX_IMAGES=12, MAX_EDGE=1600, MAX_PIXELS=MAX_EDGE*MAX_EDGE;
  function grid(n,w,h,gap=12,margin=12){
    if(![n,w,h,gap,margin].every(Number.isSafeInteger)||n<2||n>MAX_IMAGES||w<1||h<1||w>MAX_EDGE||h>MAX_EDGE||gap<0||margin<0||gap>80||margin>80)return null;
    const cols=Math.min(n,Math.max(1,Math.ceil(Math.sqrt(n*w/h)))), rows=Math.ceil(n/cols);
    const innerW=w-2*margin,innerH=h-2*margin,availH=innerH-(rows-1)*gap;
    if(availH<rows)return null;
    const cells=[];
    for(let row=0;row<rows;row++){
      const count=Math.min(cols,n-cells.length),availW=innerW-(count-1)*gap;
      if(availW<count)return null;
      const y=margin+Math.floor(row*availH/rows)+row*gap, bottom=margin+Math.floor((row+1)*availH/rows)+row*gap;
      for(let col=0;col<count;col++){
        const x=margin+Math.floor(col*availW/count)+col*gap,right=margin+Math.floor((col+1)*availW/count)+col*gap;
        cells.push({x,y,w:right-x,h:bottom-y});
      }
    }
    return cells;
  }
  function fit(sw,sh,d,mode='cover'){
    if(![sw,sh,d?.x,d?.y,d?.w,d?.h].every(Number.isFinite)||sw<=0||sh<=0||d.w<=0||d.h<=0||!['cover','contain'].includes(mode))return null;
    if(mode==='cover'){
      const scale=Math.max(d.w/sw,d.h/sh),w=Math.min(sw,d.w/scale),h=Math.min(sh,d.h/scale);
      return [(sw-w)/2,(sh-h)/2,w,h,d.x,d.y,d.w,d.h];
    }
    const scale=Math.min(d.w/sw,d.h/sh),w=sw*scale,h=sh*scale;
    return [0,0,sw,sh,d.x+(d.w-w)/2,d.y+(d.h-h)/2,w,h];
  }
  function mount({P,api,rows,locked,visible,previous,waitThumbs,setBusy,syncActions}){
    const $=id=>document.getElementById(id),canvas=$('phCollageCanvas'),status=$('phCollageStatus');
    let ready=false;
    const say=(el,en)=>{status.textContent=localStorage.getItem('waveframe.lang')==='el'?el:en;};
    function sync(){
      const count=rows().length, busy=locked();
      $('phCollageBuild').disabled=busy||count<2||count>MAX_IMAGES;
      $('phCollageSave').disabled=busy||!ready;
      $('phCollageClear').disabled=busy||!ready;
      status.dataset.count=String(count);
      $('phCollageCount').textContent=count+' / '+MAX_IMAGES;
    }
    function clear(){if(locked())return;ready=false;canvas.width=0;canvas.height=0;canvas.hidden=true;status.textContent='';sync();}
    function permitted(w,h,bytes){
      const old=previous();
      return P.batchInputAllowed(w,h,bytes)&&P.replacementBudget(w,h,bytes,old)&&
        (old?old.width*old.height*4:0)+bytes*2+w*h*4+16*P.LIMITS.previewEdge**2+MAX_PIXELS*16<=P.LIMITS.exportWorkBytes;
    }
    async function build(){
      if(locked()||!visible())return;
      const selected=rows().slice(),w=MAX_EDGE,h=MAX_EDGE,cells=grid(selected.length,w,h);
      if(!cells)return;
      setBusy(true);syncActions();say('Δημιουργία…','Creating…');
      const scratch=document.createElement('canvas');let image=null;
      try{
        await waitThumbs();
        scratch.width=w;scratch.height=h;
        const ctx=scratch.getContext('2d');if(!ctx)throw Error('canvas');
        ctx.fillStyle='#ffffff';ctx.fillRect(0,0,w,h);ctx.imageSmoothingQuality='high';
        for(const [i,row] of selected.entries()){
          if(!visible())throw Error('hidden');
          const r=await api.photoRead(row.path);
          if(!visible()||!r||r.error||!(r.bytes instanceof ArrayBuffer))throw Error('read');
          const bytes=r.bytes.byteLength,header=P.headerSize(new Uint8Array(r.bytes,0,Math.min(bytes,1024*1024)));
          if(!header||!permitted(header.width,header.height,bytes))throw Error('budget');
          try{
            image=await createImageBitmap(new Blob([r.bytes]),{imageOrientation:'from-image'});
            if(!visible()||!permitted(image.width,image.height,bytes))throw Error('budget');
            ctx.drawImage(image,...fit(image.width,image.height,cells[i]));
          }finally{image?.close();image=null;}
        }
        if(!visible())throw Error('hidden');
        canvas.width=w;canvas.height=h;canvas.getContext('2d').drawImage(scratch,0,0);
        canvas.hidden=false;ready=true;say('Έτοιμο κολάζ 1600 × 1600','Collage ready: 1600 × 1600');
      }catch{say('Αποτυχία σύνθεσης. Ελέγξτε τις φωτογραφίες ή τα όρια μεγέθους.','Composition failed. Check images or size limits.');}
      finally{image?.close();scratch.width=0;scratch.height=0;setBusy(false);syncActions();}
    }
    async function save(){
      if(locked()||!ready)return;
      setBusy(true);syncActions();
      try{
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
        if(!blob||blob.type!=='image/png')throw Error('encode');
        const result=await api.photoSave({format:'png',name:'collage',bytes:await blob.arrayBuffer()});
        if(result?.ok)say('Το κολάζ αποθηκεύτηκε.','Collage saved.');
        else if(result?.canceled)say('Η αποθήκευση ακυρώθηκε.','Save cancelled.');
        else say('Αποτυχία αποθήκευσης.','Save failed.');
      }catch{say('Αποτυχία αποθήκευσης.','Save failed.');}
      finally{setBusy(false);syncActions();}
    }
    $('phCollageBuild').addEventListener('click',()=>void build());
    $('phCollageSave').addEventListener('click',()=>void save());
    $('phCollageClear').addEventListener('click',clear);
    sync();return {sync};
  }
  return {MAX_IMAGES,MAX_EDGE,grid,fit,mount};
});
