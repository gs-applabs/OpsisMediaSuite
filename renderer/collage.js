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
  const MAX_OUTPUT_EDGE=4096, PROJECT_LIMIT=65536;
  const textValid=(s,max)=>typeof s==='string'&&s.length<=max&&!/[\u0000-\u001f\u007f]/.test(s);
  function styleOptions(raw){
    const c=options(raw);
    if(!c||!textValid(raw.title??'',120)||!/^#[0-9a-f]{6}$/i.test(raw.ink??'#ffffff')||!/^#[0-9a-f]{6}$/i.test(raw.frameColor??'#ffffff')||!Number.isInteger(raw.frameWidth??0)||(raw.frameWidth??0)<0||(raw.frameWidth??0)>40||!Number.isInteger(raw.textSize??36)||(raw.textSize??36)<16||(raw.textSize??36)>80)return null;
    return {...c,title:raw.title??'',ink:(raw.ink??'#ffffff').toLowerCase(),frameColor:(raw.frameColor??'#ffffff').toLowerCase(),frameWidth:raw.frameWidth??0,textSize:raw.textSize??36};
  }
  function exportSpec(edge,format,quality,ratio){
    if(![1600,2400,3200,4096].includes(edge)||!['png','jpeg','webp','pdf'].includes(format)||!Number.isInteger(quality)||quality<50||quality>100||!Object.hasOwn(RATIOS,ratio))return null;
    const [a,b]=RATIOS[ratio],scale=edge/Math.max(a,b);
    return {w:Math.round(a*scale),h:Math.round(b*scale),edge,format,quality};
  }
  function validateProject(value,allowed=null){
    if(!value||value.version!==1||!Array.isArray(value.cells)||value.cells.length<2||value.cells.length>MAX_IMAGES)return null;
    const cfg=styleOptions(value.config),out=value.output&&exportSpec(value.output.edge,value.output.format,value.output.quality,cfg?.ratio);
    if(!cfg||!out||!tiles(value.cells.length,cfg.w,cfg.h,cfg.layout,cfg.gap,cfg.margin))return null;
    const cells=[];
    for(const c of value.cells){
      if(!c||typeof c.path!=='string'||!c.path.length||c.path.length>4096||/[\u0000-\u001f\u007f]/.test(c.path)||!validFrame(c)||!textValid(c.caption??'',100)||(allowed&&!allowed.includes(c.path)))return null;
      cells.push({path:c.path,zoom:c.zoom,x:c.x,y:c.y,caption:c.caption??''});
    }
    return {version:1,config:cfg,output:out,cells};
  }
  function parseProject(raw,allowed=null){
    if(typeof raw!=='string'||raw.length>PROJECT_LIMIT)return null;
    try{return validateProject(JSON.parse(raw),allowed);}catch{return null;}
  }
  function drawText(ctx,text,x,y,w,h,style){
    if(!text||w<12||h<8)return;
    const size=Math.max(8,Math.min(style.textSize,Math.floor(h*.8)));
    ctx.save();try{
      ctx.fillStyle='rgba(0,0,0,.62)';ctx.fillRect(x,y,w,h);
      ctx.font=size+'px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=style.ink;
      ctx.fillText(text,x+w/2,y+h/2,Math.max(1,w-12));
    }finally{ctx.restore();}
  }
  function drawDecor(ctx,cell,style,caption){
    ctx.save();try{
      const r=Math.min(style.radius,cell.w/2,cell.h/2);
      ctx.beginPath();ctx.roundRect(cell.x,cell.y,cell.w,cell.h,r);ctx.clip();
      if(caption){const h=Math.min(cell.h/3,style.textSize*1.6);drawText(ctx,caption,cell.x,cell.y+cell.h-h,cell.w,h,style);}
      if(style.frameWidth){ctx.strokeStyle=style.frameColor;ctx.lineWidth=2*Math.min(style.frameWidth,cell.w/4,cell.h/4);ctx.stroke();}
    }finally{ctx.restore();}
  }
  function validFrame(frame){
  return !!frame&&Number.isFinite(frame.zoom)&&frame.zoom>=1&&frame.zoom<=4&&Number.isFinite(frame.x)&&Math.abs(frame.x)<=1&&Number.isFinite(frame.y)&&Math.abs(frame.y)<=1;
}
  function framedFit(sw,sh,d,mode,frame={zoom:1,x:0,y:0}){
  if(!validFrame(frame)||!fit(sw,sh,d,mode))return null;
  if(mode==='cover'){
    const scale=Math.max(d.w/sw,d.h/sh)*frame.zoom,w=Math.min(sw,d.w/scale),h=Math.min(sh,d.h/scale);
    return [(sw-w)*(frame.x+1)/2,(sh-h)*(frame.y+1)/2,w,h,d.x,d.y,d.w,d.h];
  }
  const scale=Math.min(d.w/sw,d.h/sh)*frame.zoom,w=sw*scale,h=sh*scale;
  return [0,0,sw,sh,d.x+(d.w-w)/2-Math.max(0,w-d.w)*frame.x/2,d.y+(d.h-h)/2-Math.max(0,h-d.h)*frame.y/2,w,h];
}
  function newCell(path){return {path,zoom:1,x:0,y:0,caption:''};}
  function editCells(cells,op,allowed){
  if(!Array.isArray(cells)||!Array.isArray(allowed)||!op||!Number.isInteger(op.index)||op.index<0||op.index>=cells.length)return null;
  const next=cells.map(c=>({...c})),i=op.index;
  if(op.type==='swap'){
    if(!Number.isInteger(op.target)||op.target<0||op.target>=next.length||i===op.target)return null;
    [next[i],next[op.target]]=[next[op.target],next[i]];
  }else if(op.type==='replace'){
    if(typeof op.path!=='string'||!allowed.includes(op.path)||op.path===next[i].path)return null;
    next[i]=newCell(op.path);
  }else if(op.type==='frame'){
    if(!validFrame(op.frame))return null;
    next[i]={...next[i],zoom:op.frame.zoom,x:op.frame.x,y:op.frame.y};
  }else if(op.type==='caption'){
    if(!textValid(op.caption,100))return null;next[i].caption=op.caption;
  }else return null;
  return JSON.stringify(next)===JSON.stringify(cells)?null:next;
}
  function cellHistory(initial){
  let states=[initial.map(c=>({...c}))],index=0;
  const copy=()=>states[index].map(c=>({...c}));
  return {current:copy,canUndo:()=>index>0,canRedo:()=>index+1<states.length,
    push(next){if(!next||JSON.stringify(next)===JSON.stringify(states[index]))return false;states=states.slice(0,index+1);states.push(next.map(c=>({...c})));if(states.length>33)states.shift();index=states.length-1;return true;},
    undo(){if(index>0)index--;return copy();},redo(){if(index+1<states.length)index++;return copy();}};
}
  function drawCell(ctx,image,cell,mode,radius,frame){
    const args=framedFit(image.width,image.height,cell,mode,frame);
    if(!args)throw Error('fit');
    ctx.save();
    try{
      ctx.beginPath();ctx.roundRect(cell.x,cell.y,cell.w,cell.h,Math.min(radius,cell.w/2,cell.h/2));ctx.clip();
      ctx.drawImage(image,...args);
    }finally{ctx.restore();}
  }
  function mount({P,api,rows,allRows=rows,locked,visible,previous,waitThumbs,setBusy,syncActions}){
  const $=id=>document.getElementById(id),canvas=$('phCollageCanvas'),status=$('phCollageStatus');
  const ids=['Layout','Ratio','Fit','Gap','Margin','Radius','Background','Title','Ink','FrameColor','FrameWidth','TextSize'];
  const editIds=['Cell','Zoom','PanX','PanY','Replace','ReplaceApply','ResetFrame','MovePrev','MoveNext','Undo','Redo','Caption'];
  let readyKey=null,history=null,sourceKey=null,active=0,controller=null,drag=null,renderedListKey=null,previewCells=[];
  let statusKey='',statusSuffix='';
  const say=(key,state,suffix='')=>{statusKey=key;statusSuffix=suffix;status.textContent=t(key)+suffix;status.dataset.state=state;};
  document.addEventListener('waveframe:language-changed',()=>{if(statusKey)status.textContent=t(statusKey)+statusSuffix;});
  function config(){const num=id=>{const el=$('phCollage'+id);return el.value!==''&&el.validity.valid?Number(el.value):NaN;};return styleOptions({layout:$('phCollageLayout').value,ratio:$('phCollageRatio').value,fit:$('phCollageFit').value,gap:num('Gap'),margin:num('Margin'),radius:num('Radius'),background:$('phCollageBackground').value,title:$('phCollageTitle').value,ink:$('phCollageInk').value,frameColor:$('phCollageFrameColor').value,frameWidth:num('FrameWidth'),textSize:num('TextSize')});}
  function output(){return exportSpec(Number($('phCollageOutputEdge').value),$('phCollageFormat').value,Number($('phCollageQuality').value),$('phCollageRatio').value);}
  function selectionKey(){return JSON.stringify([rows().map(r=>r.path),allRows().map(r=>r.path)]);}
  function modelCurrent(){return history&&sourceKey===selectionKey();}
  function key(cfg){return cfg&&modelCurrent()?JSON.stringify([sourceKey,history.current(),cfg]):null;}
  function resetModel(){sourceKey=selectionKey();history=cellHistory(rows().map(r=>newCell(r.path)));active=0;renderedListKey=null;}
  function release(){readyKey=null;previewCells=[];canvas.width=0;canvas.height=0;canvas.hidden=true;}
  function labels(){return new Map(allRows().map(r=>[r.path,r.name]));}
  function renderEditor(cells,busy){
    const select=$('phCollageCell'),replace=$('phCollageReplace'),list=$('phCollageOrder'),names=labels(),current=cells[active];
    const lk=JSON.stringify([cells.map(c=>c.path),[...names]]);
    const rebuilt=lk!==renderedListKey;
    if(rebuilt){
      renderedListKey=lk;select.replaceChildren();replace.replaceChildren();list.replaceChildren();
      for(const [i,c] of cells.entries()){
        const o=document.createElement('option');o.value=String(i);o.textContent=(i+1)+'. '+(names.get(c.path)||'');select.append(o);
        const b=document.createElement('button');b.type='button';b.className='small-btn opsis-ui6-tile';b.dataset.cell=String(i);b.textContent=o.textContent;b.title=o.textContent;list.append(b);
      }
      for(const [path,name] of names){const o=document.createElement('option');o.value=path;o.textContent=name;replace.append(o);}
    }
    const enabled=!!current&&!busy;
    $('phCollageCellEditor').hidden=!current;
    for(const id of editIds)$('phCollage'+id).disabled=!enabled;
    for(const b of list.querySelectorAll('button')){b.disabled=!enabled;b.draggable=enabled;b.setAttribute('aria-pressed',String(Number(b.dataset.cell)===active));}
    if(!current)return;
    select.value=String(active);
    if(rebuilt||!names.has(replace.value))replace.value=current.path;
    $('phCollageZoom').value=String(Math.round(current.zoom*100));
    $('phCollageCaption').value=current.caption||'';
    $('phCollagePanX').value=String(Math.round(current.x*100));$('phCollagePanY').value=String(Math.round(current.y*100));
    $('phCollageMovePrev').disabled=!enabled||active===0;$('phCollageMoveNext').disabled=!enabled||active===cells.length-1;
    $('phCollageUndo').disabled=!enabled||!history.canUndo();$('phCollageRedo').disabled=!enabled||!history.canRedo();
    $('phCollageReplaceApply').disabled=!enabled||replace.value===current.path||!names.has(replace.value);
  }
  function sync(){
    const selected=rows(),count=modelCurrent()?history.current().length:selected.length,busy=locked(),cfg=config(),valid=cfg&&tiles(count,cfg.w,cfg.h,cfg.layout,cfg.gap,cfg.margin),out=output();
    const current=!!readyKey&&readyKey===key(cfg);
    $('phCollageBuild').disabled=busy||!valid;$('phCollageSave').disabled=busy||!current||!out;
    $('phCollageProjectSave').disabled=busy||!modelCurrent()||!valid||!out;$('phCollageProjectOpen').disabled=busy||!allRows().length;
    for(const id of ['OutputEdge','Format','Quality'])$('phCollage'+id).disabled=busy;
    $('phCollageQuality').disabled=busy||out?.format==='png';
    $('phCollageClear').disabled=busy||(!history&&!readyKey);$('phCollageCancel').disabled=!controller||controller.signal.aborted;
    for(const id of ids)$('phCollage'+id).disabled=busy;
    status.dataset.count=String(count);$('phCollageCount').textContent=count+' / '+MAX_IMAGES;
    renderEditor(modelCurrent()?history.current():[],busy);
    if(!busy&&readyKey&&!current&&status.dataset.state!=='error')say('collage.stale','stale');
    if(!busy&&current&&status.dataset.state==='stale')say('collage.ready','ready');
  }
  function clear(){if(locked())return;release();history=null;sourceKey=null;active=0;drag=null;statusKey='';statusSuffix='';status.textContent='';status.dataset.state='empty';sync();}
  function permitted(w,h,bytes,outputPixels=MAX_PIXELS){
    const old=previous();
    return P.batchInputAllowed(w,h,bytes)&&P.replacementBudget(w,h,bytes,old)&&
      (old?old.width*old.height*4:0)+bytes*2+w*h*4+16*P.LIMITS.previewEdge**2+MAX_PIXELS*8+outputPixels*12<=P.LIMITS.exportWorkBytes;
  }
  async function paint(target,selected,cfg,size,current){
    const cells=tiles(selected.length,cfg.w,cfg.h,cfg.layout,cfg.gap,cfg.margin);
    if(!cells)throw Error('layout');
    await waitThumbs();if(!current())throw Error('changed');
    target.width=size.w;target.height=size.h;const ctx=target.getContext('2d');if(!ctx)throw Error('canvas');
    ctx.scale(size.w/cfg.w,size.h/cfg.h);
    ctx.fillStyle=cfg.background;ctx.fillRect(0,0,cfg.w,cfg.h);ctx.imageSmoothingQuality='high';
    for(const [i,row] of selected.entries()){
      if(!current())throw Error('changed');
      const r=await api.photoRead(row.path);
      if(!current()||!r||r.error||!(r.bytes instanceof ArrayBuffer))throw Error('read');
      const bytes=r.bytes.byteLength,header=P.headerSize(new Uint8Array(r.bytes,0,Math.min(bytes,1024*1024)));
      if(!header||!permitted(header.width,header.height,bytes,size.w*size.h))throw Error('budget');
      let image=null;try{
        image=await createImageBitmap(new Blob([r.bytes]),{imageOrientation:'from-image'});
        if(!current()||!permitted(image.width,image.height,bytes,size.w*size.h))throw Error('budget');
        drawCell(ctx,image,cells[i],cfg.fit,cfg.radius,row);drawDecor(ctx,cells[i],cfg,row.caption);
      }finally{image?.close();}
    }
    if(!current())throw Error('changed');
    if(cfg.title){const h=Math.min(cfg.h/4,cfg.textSize*1.8);drawText(ctx,cfg.title,cfg.margin,cfg.margin,cfg.w-2*cfg.margin,h,cfg);}
    return cells;
  }
  async function build(){
    if(locked()||!visible())return;
    const cfg=config();if(!cfg)return;
    if(!modelCurrent())resetModel();
    const selected=history.current();if(!tiles(selected.length,cfg.w,cfg.h,cfg.layout,cfg.gap,cfg.margin)){sync();return;}
    const snapshot=key(cfg),job=controller=new AbortController(),current=()=>!job.signal.aborted&&visible()&&snapshot===key(config());
    release();setBusy(true);syncActions();say('ph.processing','building');
    const scratch=document.createElement('canvas');
    try{
      const cells=await paint(scratch,selected,cfg,cfg,current);if(!current())throw Error('changed');
      canvas.width=cfg.w;canvas.height=cfg.h;canvas.getContext('2d').drawImage(scratch,0,0);
      canvas.hidden=false;previewCells=cells;readyKey=snapshot;say('collage.ready','ready',' · '+cfg.w+' × '+cfg.h);
    }catch{release();if(job.signal.aborted)say('ph.exportCancelled','cancelled');else say('collage.error','error');}
    finally{scratch.width=0;scratch.height=0;controller=null;setBusy(false);syncActions();}
  }
  async function encode(target,selected,cfg,out,current){
      await paint(target,selected,cfg,out,current);
      const format=out.format==='pdf'?'jpeg':out.format,mime='image/'+format;
      let blob=null;
      for(const q of out.format==='pdf'?[...new Set([.92,.8,.65,.5].map(q=>Math.min(q,out.quality/100)))]:[out.quality/100]){
        if(!current())throw Error('changed');
        blob=await new Promise(resolve=>target.toBlob(resolve,mime,q));
        if(!blob||blob.type!==mime)throw Error('encode');
        if(out.format!=='pdf'||blob.size<=8*1024*1024)break;
      }
      if(!current()||!blob||(out.format==='pdf'&&blob.size>8*1024*1024))throw Error('encode');
      const bytes=await blob.arrayBuffer();if(!current())throw Error('changed');return {bytes,format};
  }
  async function save(){
    const cfg=config(),out=output();
    if(locked()||!visible()||!out||!readyKey||readyKey!==key(cfg))return;
    const snapshot=readyKey,job=controller=new AbortController(),current=()=>!job.signal.aborted&&visible()&&snapshot===key(config())&&JSON.stringify(out)===JSON.stringify(output());
    setBusy(true);syncActions();say('ph.processing','exporting');
    const target=document.createElement('canvas');
    try{
      const {bytes,format}=await encode(target,history.current(),cfg,out,current);
      controller=null;syncActions();
      const result=out.format==='pdf'?await api.photoPdf({name:'collage',bytes,options:{paper:'A4',orientation:'auto',margin:12,fit:'contain'}}):await api.photoSave({format,name:'collage',bytes});
      if(result?.ok)say('ph.batchSaved','saved');
      else if(result?.canceled)say('ph.exportCancelled','cancelled');
      else say('ph.saveFailed','error');
    }catch{if(job.signal.aborted)say('ph.exportCancelled','cancelled');else say('collage.error','error');}
    finally{target.width=0;target.height=0;controller=null;setBusy(false);syncActions();}
  }
  function project(){return modelCurrent()?validateProject({version:1,config:config(),output:output(),cells:history.current()},allRows().map(r=>r.path)):null;}
  async function saveProject(){
    if(locked())return;const data=project();if(!data)return;
    setBusy(true);syncActions();try{const r=await api.collageProjectSave(data);if(r?.ok)say('ph.batchSaved','saved');else if(!r?.canceled)say('ph.saveFailed','error');}catch{say('ph.saveFailed','error');}finally{setBusy(false);syncActions();}
  }
  async function openProject(){
    if(locked()||!visible())return;
    if(history&&!await showConfirmDialog(t('collage.openProject'),t('collage.replaceConfirm')))return;
    if(locked()||!visible())return;
    setBusy(true);syncActions();let loaded=false;
    try{
      const result=await api.collageProjectOpen();if(result?.canceled)return;
      const data=validateProject(result?.data,allRows().map(r=>r.path));
      if(!data||!visible()){say('collage.projectHint','error');return;}
      release();history=cellHistory(data.cells);sourceKey=selectionKey();active=0;renderedListKey=null;
      for(const id of ids){const k=id[0].toLowerCase()+id.slice(1);$('phCollage'+id).value=String(data.config[k]);}
      $('phCollageOutputEdge').value=String(data.output.edge);$('phCollageFormat').value=data.output.format;$('phCollageQuality').value=String(data.output.quality);loaded=true;
    }catch{say('ph.cantOpen','error');}
    finally{setBusy(false);syncActions();}
    if(loaded)void build();
  }
  function select(index){
    if(locked()||!modelCurrent()||!Number.isInteger(index)||index<0||index>=history.current().length)return;
    active=index;$('phCollageReplace').value=history.current()[active].path;sync();
  }
  function change(op,newIndex=active){
    if(locked()||!modelCurrent())return;
    const next=editCells(history.current(),op,allRows().map(r=>r.path));
    if(!history.push(next))return;
    active=newIndex;$('phCollageReplace').value=next[active].path;void build();
  }
  $('phCollageBuild').addEventListener('click',()=>void build());
  $('phCollageSave').addEventListener('click',()=>void save());
  $('phCollageClear').addEventListener('click',clear);
  $('phCollageProjectSave').addEventListener('click',()=>void saveProject());$('phCollageProjectOpen').addEventListener('click',()=>void openProject());
  for(const id of ['OutputEdge','Format','Quality'])$('phCollage'+id).addEventListener('change',sync);
  $('phCollageCaption').addEventListener('change',()=>change({type:'caption',index:active,caption:$('phCollageCaption').value}));
  $('phCollageCancel').addEventListener('click',()=>{controller?.abort();sync();});
  for(const id of ids)$('phCollage'+id).addEventListener('change',()=>{if(modelCurrent()&&!locked()&&visible())void build();else sync();});
  $('phCollageCell').addEventListener('change',()=>select(Number($('phCollageCell').value)));
  $('phCollageReplace').addEventListener('change',()=>{const c=modelCurrent()?history.current()[active]:null;$('phCollageReplaceApply').disabled=locked()||!c||$('phCollageReplace').value===c.path||!labels().has($('phCollageReplace').value);});
  $('phCollageReplaceApply').addEventListener('click',()=>change({type:'replace',index:active,path:$('phCollageReplace').value}));
  for(const id of ['Zoom','PanX','PanY'])$('phCollage'+id).addEventListener('change',()=>change({type:'frame',index:active,frame:{zoom:Number($('phCollageZoom').value)/100,x:Number($('phCollagePanX').value)/100,y:Number($('phCollagePanY').value)/100}}));
  $('phCollageResetFrame').addEventListener('click',()=>change({type:'frame',index:active,frame:{zoom:1,x:0,y:0}}));
  function swap(from,to){change({type:'swap',index:from,target:to},to);}
  $('phCollageMovePrev').addEventListener('click',()=>swap(active,active-1));$('phCollageMoveNext').addEventListener('click',()=>swap(active,active+1));
  for(const [id,method] of [['Undo','undo'],['Redo','redo']])$('phCollage'+id).addEventListener('click',()=>{if(locked()||!modelCurrent())return;history[method]();$('phCollageReplace').value=history.current()[active].path;void build();});
  const list=$('phCollageOrder'),cellButton=e=>e.target.closest?.('button[data-cell]');
  list.addEventListener('click',e=>{const b=cellButton(e);if(b)select(Number(b.dataset.cell));});
  list.addEventListener('dragstart',e=>{const b=cellButton(e);if(!b||locked()||!modelCurrent()||!e.dataTransfer){e.preventDefault();return;}drag={index:Number(b.dataset.cell),key:sourceKey};e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain','collage-cell');});
  list.addEventListener('dragover',e=>{if(drag&&modelCurrent()&&drag.key===sourceKey&&cellButton(e)&&!locked()){e.preventDefault();e.dataTransfer.dropEffect='move';}});
  list.addEventListener('drop',e=>{const b=cellButton(e),d=drag;drag=null;if(!b||!d||d.key!==sourceKey||!modelCurrent()||locked())return;e.preventDefault();swap(d.index,Number(b.dataset.cell));});
  list.addEventListener('dragend',()=>{drag=null;});
  canvas.addEventListener('click',e=>{if(locked()||!readyKey||readyKey!==key(config()))return;const r=canvas.getBoundingClientRect();if(!r.width||!r.height)return;const x=(e.clientX-r.left)*canvas.width/r.width,y=(e.clientY-r.top)*canvas.height/r.height;const i=previewCells.findIndex(c=>x>=c.x&&y>=c.y&&x<c.x+c.w&&y<c.y+c.h);if(i>=0)select(i);});
  const onVisibility=()=>{if(!visible()){controller?.abort();drag=null;}};
  window.addEventListener('waveframe:tab-selected',onVisibility);document.addEventListener('visibilitychange',onVisibility);
  async function encodeCurrent(edge,format,quality){
    const cfg=config(),out=exportSpec(edge,format,quality,cfg?.ratio);
    if(locked()||!visible()||!out||!modelCurrent()||!readyKey||readyKey!==key(cfg))throw Error('collage-state');
    const snapshot=readyKey,job=controller=new AbortController(),current=()=>!job.signal.aborted&&visible()&&snapshot===key(config());
    setBusy(true);syncActions();const target=document.createElement('canvas');
    try{return await encode(target,history.current(),cfg,out,current);}finally{target.width=0;target.height=0;controller=null;setBusy(false);syncActions();}
  }
  sync();return {sync,encodeCurrent};
}
  return {MAX_IMAGES,MAX_EDGE,RATIOS,LAYOUTS,dimensions,tiles,grid,fit,options,styleOptions,exportSpec,validateProject,parseProject,PROJECT_LIMIT,MAX_OUTPUT_EDGE,validFrame,framedFit,newCell,editCells,cellHistory,drawCell,mount};
});
