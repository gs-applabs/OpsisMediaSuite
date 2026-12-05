'use strict';
// Local collage geometry and lazy Photo Studio UI. No external dependencies.
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.WaveframeCollage=factory();})(typeof self!=='undefined'?self:this,function core(){
  const MAX_IMAGES=12, MAX_EDGE=1600, MAX_PIXELS=MAX_EDGE*MAX_EDGE;
  const RATIOS=Object.freeze({'1:1':[1,1],'4:3':[4,3],'3:2':[3,2],'16:9':[16,9],'3:4':[3,4],'2:3':[2,3],'9:16':[9,16],'4:5':[4,5],'5:4':[5,4]});
  const LAYOUTS=Object.freeze(['grid','horizontal','vertical','hero-left','hero-top','mosaic','staggered']);
  function dimensions(ratio){
    if(!Object.hasOwn(RATIOS,ratio))return null;
    const [a,b]=RATIOS[ratio],scale=MAX_EDGE/Math.max(a,b);
    return {w:Math.round(a*scale),h:Math.round(b*scale)};
  }
  function partition(length,weights,gap){
    const avail=length-gap*(weights.length-1),total=weights.reduce((a,b)=>a+b,0);
    if(avail<weights.length||!total)return null;
    let acc=0;
    const result=weights.map((v,i)=>{const start=Math.floor(avail*acc/total)+i*gap;acc+=v;return [start,Math.floor(avail*acc/total)+(i*gap)-start];});
    return result.every(r=>r[1]>0)?result:null;
  }
  function tiles(n,w,h,kind='grid',gap=12,margin=12){
    if(![n,w,h,gap,margin].every(Number.isSafeInteger)||n<2||n>MAX_IMAGES||w<1||h<1||w>MAX_EDGE||h>MAX_EDGE||gap<0||margin<0||gap>80||margin>80||!LAYOUTS.includes(kind))return null;
    const W=w-2*margin,H=h-2*margin;
    if(W<1||H<1)return null;
    const cells=[];
    function bands(counts,weights,transpose=false,variable=false){
      const cross=partition(transpose?W:H,weights,gap);
      if(!cross)return false;
      for(let i=0;i<counts.length;i++){
        const count=counts[i],along=partition(transpose?H:W,Array.from({length:count},(_,j)=>variable?(j+i)%2===0?2:1:1),gap);
        if(!along)return false;
        for(const [a,alen] of along){
          const [b,blen]=cross[i];
          cells.push(transpose?{x:margin+b,y:margin+a,w:blen,h:alen}:{x:margin+a,y:margin+b,w:alen,h:blen});
        }
      }
      return true;
    }
    function balanced(total,groups){return Array.from({length:groups},(_,i)=>Math.floor(total/groups)+(i<total%groups?1:0));}
    let ok;
    if(kind==='horizontal')ok=bands([n],[1]);
    else if(kind==='vertical')ok=bands([n],[1],true);
    else if(kind==='hero-left'||kind==='hero-top')ok=bands([1,n-1],[3,2],kind==='hero-left');
    else if(kind==='mosaic'){
      const groups=Math.min(n,Math.max(2,Math.ceil(Math.sqrt(n*h/w))));
      ok=bands(balanced(n,groups),Array.from({length:groups},(_,i)=>i%2?1:2),false,true);
    }else if(kind==='staggered'){
      const groups=Math.min(n,Math.max(2,Math.ceil(Math.sqrt(n*w/h))));
      ok=bands(balanced(n,groups),Array.from({length:groups},()=>1),true,true);
    }else{
      const cols=Math.min(n,Math.max(1,Math.ceil(Math.sqrt(n*w/h)))),groups=Math.ceil(n/cols);
      const counts=Array.from({length:groups},(_,i)=>Math.min(cols,n-i*cols));
      ok=bands(counts,counts.map(()=>1));
    }
    return ok&&cells.length===n?cells:null;
  }
  function grid(n,w,h,gap=12,margin=12){return tiles(n,w,h,'grid',gap,margin);}
  function fit(sw,sh,d,mode='cover'){
    if(![sw,sh,d?.x,d?.y,d?.w,d?.h].every(Number.isFinite)||sw<=0||sh<=0||d.w<=0||d.h<=0||!['cover','contain'].includes(mode))return null;
    if(mode==='cover'){
      const scale=Math.max(d.w/sw,d.h/sh),w=Math.min(sw,d.w/scale),h=Math.min(sh,d.h/scale);
      return [(sw-w)/2,(sh-h)/2,w,h,d.x,d.y,d.w,d.h];
    }
    const scale=Math.min(d.w/sw,d.h/sh),w=sw*scale,h=sh*scale;
    return [0,0,sw,sh,d.x+(d.w-w)/2,d.y+(d.h-h)/2,w,h];
  }
  function options(raw){
    const size=dimensions(raw?.ratio);
    if(!size||!LAYOUTS.includes(raw.layout)||!['cover','contain'].includes(raw.fit)||typeof raw.background!=='string'||!/^#[0-9a-f]{6}$/i.test(raw.background)||![raw.gap,raw.margin,raw.radius].every(v=>Number.isSafeInteger(v)&&v>=0&&v<=80))return null;
    return {...size,ratio:raw.ratio,layout:raw.layout,fit:raw.fit,background:raw.background.toLowerCase(),gap:raw.gap,margin:raw.margin,radius:raw.radius};
  }
  function drawCell(ctx,image,cell,mode,radius){
    const args=fit(image.width,image.height,cell,mode);
    if(!args)throw Error('fit');
    ctx.save();
    try{
      ctx.beginPath();ctx.roundRect(cell.x,cell.y,cell.w,cell.h,Math.min(radius,cell.w/2,cell.h/2));ctx.clip();
      ctx.drawImage(image,...args);
    }finally{ctx.restore();}
  }
  function mount({P,api,rows,locked,visible,previous,waitThumbs,setBusy,syncActions}){
    const $=id=>document.getElementById(id),canvas=$('phCollageCanvas'),status=$('phCollageStatus');
    const ids=['Layout','Ratio','Fit','Gap','Margin','Radius','Background'];
    let readyKey=null;
    const say=(el,en,state)=>{status.textContent=(localStorage.getItem('waveframe.lang')||'el')==='el'?el:en;status.dataset.state=state;};
    function config(){return options({layout:$('phCollageLayout').value,ratio:$('phCollageRatio').value,fit:$('phCollageFit').value,gap:Number($('phCollageGap').value),margin:Number($('phCollageMargin').value),radius:Number($('phCollageRadius').value),background:$('phCollageBackground').value});}
    function key(selected,cfg){return cfg?JSON.stringify([selected.map(r=>r.path),cfg]):null;}
    function sync(){
      const selected=rows(),count=selected.length,busy=locked(),cfg=config(),valid=cfg&&tiles(count,cfg.w,cfg.h,cfg.layout,cfg.gap,cfg.margin);
      const current=!!readyKey&&readyKey===key(selected,cfg);
      $('phCollageBuild').disabled=busy||!valid;
      $('phCollageSave').disabled=busy||!current;
      $('phCollageClear').disabled=busy||!readyKey;
      for(const id of ids)$('phCollage'+id).disabled=busy;
      status.dataset.count=String(count);
      $('phCollageCount').textContent=count+' / '+MAX_IMAGES;
      if(!busy&&readyKey&&!current&&status.dataset.state!=='error')say('Η επιλογή ή οι ρυθμίσεις άλλαξαν. Δημιουργήστε νέο κολάζ.','Selection or settings changed. Rebuild the collage.','stale');
      if(!busy&&current&&status.dataset.state==='stale')say('Έτοιμο κολάζ','Collage ready','ready');
    }
    function clear(){if(locked())return;readyKey=null;canvas.width=0;canvas.height=0;canvas.hidden=true;status.textContent='';status.dataset.state='empty';sync();}
    function permitted(w,h,bytes){
      const old=previous();
      return P.batchInputAllowed(w,h,bytes)&&P.replacementBudget(w,h,bytes,old)&&
        (old?old.width*old.height*4:0)+bytes*2+w*h*4+16*P.LIMITS.previewEdge**2+MAX_PIXELS*16<=P.LIMITS.exportWorkBytes;
    }
    async function build(){
      if(locked()||!visible())return;
      const selected=rows().slice(),cfg=config();
      if(!cfg)return;
      const {w,h,layout,gap,margin,background,fit:mode,radius}=cfg,cells=tiles(selected.length,w,h,layout,gap,margin);
      if(!cells)return;
      const snapshot=key(selected,cfg),current=()=>visible()&&snapshot===key(rows(),config());
      readyKey=null;canvas.width=0;canvas.height=0;canvas.hidden=true;
      setBusy(true);syncActions();say('Δημιουργία…','Creating…','building');
      const scratch=document.createElement('canvas');let image=null;
      try{
        await waitThumbs();
        scratch.width=w;scratch.height=h;
        const ctx=scratch.getContext('2d');if(!ctx)throw Error('canvas');
        ctx.fillStyle=background;ctx.fillRect(0,0,w,h);ctx.imageSmoothingQuality='high';
        for(const [i,row] of selected.entries()){
          if(!current())throw Error('changed');
          const r=await api.photoRead(row.path);
          if(!current()||!r||r.error||!(r.bytes instanceof ArrayBuffer))throw Error('read');
          const bytes=r.bytes.byteLength,header=P.headerSize(new Uint8Array(r.bytes,0,Math.min(bytes,1024*1024)));
          if(!header||!permitted(header.width,header.height,bytes))throw Error('budget');
          try{
            image=await createImageBitmap(new Blob([r.bytes]),{imageOrientation:'from-image'});
            if(!current()||!permitted(image.width,image.height,bytes))throw Error('budget');
            drawCell(ctx,image,cells[i],mode,radius);
          }finally{image?.close();image=null;}
        }
        if(!current())throw Error('changed');
        canvas.width=w;canvas.height=h;canvas.getContext('2d').drawImage(scratch,0,0);
        canvas.hidden=false;readyKey=snapshot;say('Έτοιμο κολάζ '+w+' × '+h,'Collage ready: '+w+' × '+h,'ready');
      }catch{canvas.width=0;canvas.height=0;canvas.hidden=true;say('Αποτυχία σύνθεσης. Ελέγξτε τις φωτογραφίες ή τα όρια μεγέθους.','Composition failed. Check images or size limits.','error');}
      finally{image?.close();scratch.width=0;scratch.height=0;setBusy(false);syncActions();}
    }
    async function save(){
      if(locked()||!visible()||!readyKey||readyKey!==key(rows(),config()))return;
      setBusy(true);syncActions();
      try{
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
        if(!blob||blob.type!=='image/png')throw Error('encode');
        const result=await api.photoSave({format:'png',name:'collage',bytes:await blob.arrayBuffer()});
        if(result?.ok)say('Το κολάζ αποθηκεύτηκε.','Collage saved.','saved');
        else if(result?.canceled)say('Η αποθήκευση ακυρώθηκε.','Save cancelled.','cancelled');
        else say('Αποτυχία αποθήκευσης.','Save failed.','error');
      }catch{say('Αποτυχία αποθήκευσης.','Save failed.','error');}
      finally{setBusy(false);syncActions();}
    }
    $('phCollageBuild').addEventListener('click',()=>void build());
    $('phCollageSave').addEventListener('click',()=>void save());
    $('phCollageClear').addEventListener('click',clear);
    for(const id of ids)$('phCollage'+id).addEventListener('change',()=>{if(readyKey&&!locked()&&visible())void build();else sync();});
    sync();return {sync};
  }
  return {MAX_IMAGES,MAX_EDGE,RATIOS,LAYOUTS,dimensions,tiles,grid,fit,options,drawCell,mount};
});
