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
  const SHAPES=['rectangle','ellipse','circle','triangle','diamond','hexagon','octagon','star','heart'];
  const THEMES=['solid','gradient','radial','stripes','dots','checker','vintage','ocean','forest','night','pastel'];
  const colorValid=s=>typeof s==='string'&&/^#[0-9a-f]{6}$/i.test(s);
  function appearance(v={}){
    if(!v||typeof v!=='object'||Array.isArray(v))return null;
    const a={shape:v.shape??'rectangle',angle:v.angle??0,fill:v.fill??'#ffffff',border:v.border??'',opacity:v.opacity??100,flipX:v.flipX??false,flipY:v.flipY??false,offsetX:v.offsetX??0,offsetY:v.offsetY??0,scale:v.scale??100,z:v.z??0};
    return SHAPES.includes(a.shape)&&Number.isInteger(a.angle)&&Math.abs(a.angle)<=180&&colorValid(a.fill)&&(a.border===''||colorValid(a.border))&&Number.isInteger(a.opacity)&&a.opacity>=10&&a.opacity<=100&&typeof a.flipX==='boolean'&&typeof a.flipY==='boolean'&&[a.offsetX,a.offsetY,a.scale,a.z].every(Number.isInteger)&&Math.abs(a.offsetX)<=100&&Math.abs(a.offsetY)<=100&&a.scale>=25&&a.scale<=200&&Math.abs(a.z)<=12?a:null;
  }
  function typography(v={},defaults={}){
    if(!v||typeof v!=='object'||Array.isArray(v))return null;
    const a={font:v.font??'sans-serif',size:v.size??defaults.size??36,color:v.color??defaults.color??'#ffffff',x:v.x??50,y:v.y??defaults.y??5,align:v.align??'center',bold:v.bold??false,italic:v.italic??false,underline:v.underline??false,shadow:v.shadow??false,outline:v.outline??false,backdrop:v.backdrop??true,angle:v.angle??0,opacity:v.opacity??100,weight:v.weight??400,letterSpacing:v.letterSpacing??0,strike:v.strike??false,backdropColor:v.backdropColor??'#000000',outlineColor:v.outlineColor??'#000000',shadowColor:v.shadowColor??'#000000'};
    return typeof a.font==='string'&&a.font.length<=80&&/^[\p{L}\p{N} _-]+$/u.test(a.font)&&Number.isInteger(a.size)&&a.size>=8&&a.size<=160&&colorValid(a.color)&&[a.x,a.y,a.opacity,a.angle].every(Number.isInteger)&&a.x>=0&&a.x<=100&&a.y>=0&&a.y<=100&&a.opacity>=10&&a.opacity<=100&&Math.abs(a.angle)<=180&&['left','center','right'].includes(a.align)&&[a.bold,a.italic,a.underline,a.shadow,a.outline,a.backdrop,a.strike].every(v=>typeof v==='boolean')&&[100,200,300,400,500,600,700,800,900].includes(a.weight)&&Number.isInteger(a.letterSpacing)&&a.letterSpacing>=-3&&a.letterSpacing<=30&&[a.backdropColor,a.outlineColor,a.shadowColor].every(colorValid)?a:null;
  }
  function traceShape(ctx,d,shape,radius){
    const {x,y,w,h}=d,cx=x+w/2,cy=y+h/2;
    ctx.beginPath();
    if(shape==='rectangle'){ctx.roundRect(x,y,w,h,Math.min(radius,w/2,h/2));return;}
    if(shape==='circle'||shape==='ellipse'){const r=Math.min(w,h)/2;ctx.ellipse(cx,cy,shape==='circle'?r:w/2,shape==='circle'?r:h/2,0,0,Math.PI*2);return;}
    if(shape==='heart'){ctx.moveTo(cx,y+h*.94);ctx.bezierCurveTo(x-w*.1,y+h*.48,x,y-h*.1,cx,y+h*.24);ctx.bezierCurveTo(x+w,y-h*.1,x+w*1.1,y+h*.48,cx,y+h*.94);ctx.closePath();return;}
    const n={triangle:3,diamond:4,hexagon:6,octagon:8,star:10}[shape]||4;
    for(let i=0;i<n;i++){const a=i*2*Math.PI/n-Math.PI/2,scale=shape==='star'&&i%2?.44:1,px=cx+Math.cos(a)*w/2*scale,py=cy+Math.sin(a)*h/2*scale;if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);}ctx.closePath();
  }
  function rotateCell(ctx,d,angle){
    const a=angle*Math.PI/180,c=Math.abs(Math.cos(a)),s=Math.abs(Math.sin(a)),scale=Math.min(1,d.w/(d.w*c+d.h*s),d.h/(d.w*s+d.h*c));
    ctx.translate(d.x+d.w/2,d.y+d.h/2);ctx.rotate(a);ctx.scale(scale,scale);ctx.translate(-d.x-d.w/2,-d.y-d.h/2);
  }
  function paintBackground(ctx,cfg){
    const {w,h,theme,background:bg,background2:b}=cfg;
    const palette={vintage:['#f5e6ca','#ae7951'],ocean:['#0b365e','#4fc3dc'],forest:['#183f32','#a6c58e'],night:['#0c1026','#533c87'],pastel:['#f9dce8','#b9dbe9']};
    const colors=palette[theme]||[bg,b];
    ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
    if(['gradient','radial',...Object.keys(palette)].includes(theme)){const g=theme==='radial'?ctx.createRadialGradient(w/2,h/2,0,w/2,h/2,Math.hypot(w,h)/2):ctx.createLinearGradient(0,0,w,h);g.addColorStop(0,colors[0]);g.addColorStop(1,colors[1]);ctx.fillStyle=g;ctx.fillRect(0,0,w,h);}
    else if(['stripes','dots','checker'].includes(theme)){ctx.fillStyle=b;const step=48;for(let y=0;y<h;y+=step)for(let x=0;x<w;x+=step){if(theme==='dots'){ctx.beginPath();ctx.arc(x+24,y+24,6,0,Math.PI*2);ctx.fill();}else if(theme==='checker'?(x/step+y/step)%2===0:x/step%2===0)ctx.fillRect(x,y,theme==='stripes'?16:step,step);}}
  }
  function textLayer(ctx,text,cfg,a){
    if(!text)return;ctx.save();try{
      ctx.translate(cfg.w*a.x/100,cfg.h*a.y/100);ctx.rotate(a.angle*Math.PI/180);ctx.globalAlpha=a.opacity/100;
      const family=['sans-serif','serif','monospace','cursive','system-ui'].includes(a.font)?a.font:'"'+a.font+'"';
      ctx.font=(a.italic?'italic ':'')+(a.bold?Math.max(700,a.weight):a.weight)+' '+a.size+'px '+family;
      if('letterSpacing' in ctx)ctx.letterSpacing=a.letterSpacing+'px';
      ctx.textAlign=a.align;ctx.textBaseline='middle';
      const w=Math.min(cfg.w*.95,ctx.measureText(text).width),left=a.align==='left'?0:a.align==='right'?-w:-w/2;
      if(a.backdrop){ctx.fillStyle=a.backdropColor+'9e';ctx.fillRect(left-8,-a.size*.8,w+16,a.size*1.6);}
      if(a.shadow){ctx.shadowColor=a.shadowColor;ctx.shadowBlur=6;ctx.shadowOffsetX=3;ctx.shadowOffsetY=3;}
      if(a.outline){ctx.strokeStyle=a.outlineColor;ctx.lineWidth=Math.max(1,a.size/16);ctx.strokeText(text,0,0,cfg.w*.95);}
      ctx.fillStyle=a.color;ctx.fillText(text,0,0,cfg.w*.95);if(a.underline)ctx.fillRect(left,a.size*.52,w,Math.max(1,a.size/18));if(a.strike)ctx.fillRect(left,-a.size*.05,w,Math.max(1,a.size/18));
    }finally{ctx.restore();}
  }
  function ornaments(value=[]){
    if(!Array.isArray(value)||value.length>8)return null;
    const items=[];
    for(const v of value){
      if(!v||!SHAPES.includes(v.shape)||!colorValid(v.fill)||![v.x,v.y,v.size,v.angle,v.opacity].every(Number.isInteger)||v.x<0||v.x>100||v.y<0||v.y>100||v.size<5||v.size>100||Math.abs(v.angle)>180||v.opacity<10||v.opacity>100)return null;
      items.push({shape:v.shape,fill:v.fill,x:v.x,y:v.y,size:v.size,angle:v.angle,opacity:v.opacity});
    }
    return items;
  }
  function positionCell(d,a,cfg){
    const w=d.w*(a.scale??100)/100,h=d.h*(a.scale??100)/100;
    const x=d.x+d.w/2+(a.offsetX??0)*cfg.w/100,y=d.y+d.h/2+(a.offsetY??0)*cfg.h/100;
    return {x:x-w/2,y:y-h/2,w,h};
  }
  function drawOrnament(ctx,v,cfg){
    const s=Math.min(cfg.w,cfg.h)*v.size/100;
    ctx.save();try{ctx.translate(cfg.w*v.x/100,cfg.h*v.y/100);ctx.rotate(v.angle*Math.PI/180);ctx.globalAlpha=v.opacity/100;traceShape(ctx,{x:-s/2,y:-s/2,w:s,h:s},v.shape,0);ctx.fillStyle=v.fill;ctx.fill();}finally{ctx.restore();}
  }
  function printSettings(v={}){if(!v||typeof v!=='object'||Array.isArray(v))return null;const p={paper:v.paper??'A4',orientation:v.orientation??'auto',margin:v.margin??12,fit:v.fit??'contain'};return ['A3','A4','A5','A6','Letter','Legal','Tabloid','4x6','5x7','8x10'].includes(p.paper)&&['auto','portrait','landscape'].includes(p.orientation)&&[5,10,12,15,20].includes(p.margin)&&['contain','cover'].includes(p.fit)?p:null;}
  function styleOptions(raw){
    const c=options(raw);
    if(!c||!textValid(raw.title??'',120)||!/^#[0-9a-f]{6}$/i.test(raw.ink??'#ffffff')||!/^#[0-9a-f]{6}$/i.test(raw.frameColor??'#ffffff')||!Number.isInteger(raw.frameWidth??0)||(raw.frameWidth??0)<0||(raw.frameWidth??0)>40||!Number.isInteger(raw.textSize??36)||(raw.textSize??36)<16||(raw.textSize??36)>80)return null;
    const theme=raw.theme??'solid',background2=raw.background2??'#cbd5e1',subtitle=raw.subtitle??'',titleStyle=typography(raw.titleStyle,{size:raw.textSize??36,color:raw.ink??'#ffffff'}),subtitleStyle=typography(raw.subtitleStyle,{size:24,y:92});
    const decorations=ornaments(raw.decorations);if(!THEMES.includes(theme)||!colorValid(background2)||!textValid(subtitle,120)||!titleStyle||!subtitleStyle||!decorations)return null;
    return {...c,theme,background2,subtitle,titleStyle,subtitleStyle,decorations,title:raw.title??'',ink:(raw.ink??'#ffffff').toLowerCase(),frameColor:(raw.frameColor??'#ffffff').toLowerCase(),frameWidth:raw.frameWidth??0,textSize:raw.textSize??36};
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
      const a=appearance(c);if(!a)return null;cells.push({path:c.path,zoom:c.zoom,x:c.x,y:c.y,caption:c.caption??'',...a});
    }
    const print=printSettings(value.print);if(!print)return null;return {version:1,config:cfg,output:out,cells,print};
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
  function drawDecor(ctx,cell,style,caption,frame){
    ctx.save();try{
      const r=Math.min(style.radius,cell.w/2,cell.h/2);
      traceShape(ctx,cell,frame.shape,r);ctx.clip();
      if(caption){const h=Math.min(cell.h/3,style.textSize*1.6);drawText(ctx,caption,cell.x,cell.y+cell.h-h,cell.w,h,style);}
      if(style.frameWidth){ctx.strokeStyle=frame.border||style.frameColor;ctx.lineWidth=2*Math.min(style.frameWidth,cell.w/4,cell.h/4);ctx.stroke();}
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
  function newCell(path){return {path,zoom:1,x:0,y:0,caption:'',...appearance()};}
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
  }else if(op.type==='appearance'){
    const a=appearance(op.appearance);if(!a)return null;next[i]={...next[i],...a};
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
      traceShape(ctx,cell,frame.shape||'rectangle',radius);ctx.clip();
      if(mode==='contain'&&frame.fill){ctx.fillStyle=frame.fill;ctx.fillRect(cell.x,cell.y,cell.w,cell.h);}
      if(frame.flipX||frame.flipY){ctx.translate(cell.x+cell.w/2,cell.y+cell.h/2);ctx.scale(frame.flipX?-1:1,frame.flipY?-1:1);ctx.translate(-cell.x-cell.w/2,-cell.y-cell.h/2);}
      ctx.drawImage(image,...args);
    }finally{ctx.restore();}
  }
  function mount({P,api,rows,allRows=rows,locked,visible,previous,waitThumbs,setBusy,syncActions}){
  const $=id=>document.getElementById(id),canvas=$('phCollageCanvas'),status=$('phCollageStatus');
  const ids=['Layout','Ratio','Fit','Gap','Margin','Radius','Background','Title','Ink','FrameColor','FrameWidth','TextSize','Theme','Background2','Subtitle'];
  const styleFields=['Font','Size','Color','X','Y','Align','Bold','Italic','Underline','Shadow','Outline','Backdrop','Angle','Opacity','Weight','LetterSpacing','Strike','BackdropColor','OutlineColor','ShadowColor'];
  const styleIds=['Title','Subtitle'].flatMap(prefix=>styleFields.map(field=>prefix+'Style'+field));
  const appearanceIds=['Shape','Angle','Fill','Border','Opacity','FlipX','FlipY','OffsetX','OffsetY','Scale','Z'];
  const ornamentIds=['OrnamentSelect','OrnamentAdd','OrnamentRemove','OrnamentUp','OrnamentDown','OrnamentShape','OrnamentFill','OrnamentX','OrnamentY','OrnamentSize','OrnamentAngle','OrnamentOpacity'];
  const ornamentFields=['Shape','Fill','X','Y','Size','Angle','Opacity'];let decorations=[],ornamentIndex=0;
  const printIds=['Paper','Orientation','PrintMargin','PrintFit'];
  const editIds=['Cell','Zoom','PanX','PanY','Replace','ReplaceApply','ResetFrame','MovePrev','MoveNext','Undo','Redo','Caption',...appearanceIds];
  let readyKey=null,history=null,sourceKey=null,active=0,controller=null,drag=null,renderedListKey=null,previewCells=[];
  let statusKey='',statusSuffix='';
  const say=(key,state,suffix='')=>{statusKey=key;statusSuffix=suffix;status.textContent=t(key)+suffix;status.dataset.state=state;};
  document.addEventListener('waveframe:language-changed',()=>{if(statusKey)status.textContent=t(statusKey)+statusSuffix;});
  function readTypography(prefix){return Object.fromEntries(styleFields.map(field=>{const el=$('phCollage'+prefix+'Style'+field);return [field[0].toLowerCase()+field.slice(1),el.type==='checkbox'?el.checked:(el.type==='number'||field==='Weight')?el.value!==''&&el.validity.valid?Number(el.value):NaN:el.value];}));}
  function config(){const num=id=>{const el=$('phCollage'+id);return el.value!==''&&el.validity.valid?Number(el.value):NaN;};return styleOptions({layout:$('phCollageLayout').value,ratio:$('phCollageRatio').value,fit:$('phCollageFit').value,gap:num('Gap'),margin:num('Margin'),radius:num('Radius'),background:$('phCollageBackground').value,title:$('phCollageTitle').value,ink:$('phCollageInk').value,frameColor:$('phCollageFrameColor').value,frameWidth:num('FrameWidth'),textSize:num('TextSize'),theme:$('phCollageTheme').value,background2:$('phCollageBackground2').value,subtitle:$('phCollageSubtitle').value,titleStyle:readTypography('Title'),subtitleStyle:readTypography('Subtitle'),decorations});}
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
    const a=appearance(current);for(const field of appearanceIds){const el=$('phCollage'+field),v=a[field[0].toLowerCase()+field.slice(1)];if(el.type==='checkbox')el.checked=v;else el.value=String(v===''?'#ffffff':v);}
    $('phCollagePanX').value=String(Math.round(current.x*100));$('phCollagePanY').value=String(Math.round(current.y*100));
    $('phCollageMovePrev').disabled=!enabled||active===0;$('phCollageMoveNext').disabled=!enabled||active===cells.length-1;
    $('phCollageUndo').disabled=!enabled||!history.canUndo();$('phCollageRedo').disabled=!enabled||!history.canRedo();
    $('phCollageReplaceApply').disabled=!enabled||replace.value===current.path||!names.has(replace.value);
  }
  function syncOrnaments(busy){const select=$('phCollageOrnamentSelect');if(select.options.length!==decorations.length){select.replaceChildren();decorations.forEach((v,i)=>{const o=document.createElement('option');o.value=String(i);o.textContent=String(i+1);select.append(o);});}ornamentIndex=Math.max(0,Math.min(ornamentIndex,decorations.length-1));select.value=String(ornamentIndex);const v=decorations[ornamentIndex];for(const id of ornamentIds)$('phCollage'+id).disabled=busy||!v;$('phCollageOrnamentAdd').disabled=busy||decorations.length>=8;$('phCollageOrnamentUp').disabled=busy||!v||ornamentIndex===0;$('phCollageOrnamentDown').disabled=busy||!v||ornamentIndex===decorations.length-1;if(v)for(const field of ornamentFields)$('phCollageOrnament'+field).value=String(v[field[0].toLowerCase()+field.slice(1)]);}
  function sync(){
    const selected=rows(),count=modelCurrent()?history.current().length:selected.length,busy=locked(),cfg=config(),valid=cfg&&tiles(count,cfg.w,cfg.h,cfg.layout,cfg.gap,cfg.margin),out=output();
    const current=!!readyKey&&readyKey===key(cfg);
    $('phCollageBuild').disabled=busy||!valid;$('phCollageSave').disabled=busy||!current||!out;
    $('phCollageProjectSave').disabled=busy||!modelCurrent()||!valid||!out;$('phCollageProjectOpen').disabled=busy||!allRows().length;
    for(const id of ['OutputEdge','Format','Quality'])$('phCollage'+id).disabled=busy;
    $('phCollageQuality').disabled=busy||out?.format==='png';
    $('phCollageClear').disabled=busy||(!history&&!readyKey);$('phCollageCancel').disabled=!controller||controller.signal.aborted;
    for(const id of [...ids,...styleIds,...printIds])$('phCollage'+id).disabled=busy;
    $('phCollagePrintPreview').disabled=busy||!current;$('phCollagePrint').disabled=busy||!current;
    if(!current){const c=$('phCollagePaperPreview');c.hidden=true;c.width=0;c.height=0;}
    status.dataset.count=String(count);$('phCollageCount').textContent=count+' / '+MAX_IMAGES;
    renderEditor(modelCurrent()?history.current():[],busy);syncOrnaments(busy);
    if(!busy&&readyKey&&!current&&status.dataset.state!=='error')say('collage.stale','stale');
    if(!busy&&current&&status.dataset.state==='stale')say('collage.ready','ready');
  }
  function clear(){if(locked())return;release();history=null;sourceKey=null;active=0;drag=null;decorations=[];ornamentIndex=0;statusKey='';statusSuffix='';status.textContent='';status.dataset.state='empty';sync();}
  function permitted(w,h,bytes,outputPixels=MAX_PIXELS){
    const old=previous();
    return P.batchInputAllowed(w,h,bytes)&&P.replacementBudget(w,h,bytes,old)&&
      (old?old.width*old.height*4:0)+bytes*2+w*h*4+16*P.LIMITS.previewEdge**2+MAX_PIXELS*8+outputPixels*12<=P.LIMITS.exportWorkBytes;
  }
  async function paint(target,selected,cfg,size,current){
    const slots=tiles(selected.length,cfg.w,cfg.h,cfg.layout,cfg.gap,cfg.margin);
    if(!slots)throw Error('layout');
    const cells=slots.map((d,i)=>positionCell(d,selected[i],cfg)),order=selected.map((_,i)=>i).sort((a,b)=>(selected[a].z??0)-(selected[b].z??0)||a-b);
    await waitThumbs();if(!current())throw Error('changed');
    target.width=size.w;target.height=size.h;const ctx=target.getContext('2d');if(!ctx)throw Error('canvas');
    ctx.scale(size.w/cfg.w,size.h/cfg.h);
    paintBackground(ctx,cfg);ctx.imageSmoothingQuality='high';
    for(const i of order){const row=selected[i];
      if(!current())throw Error('changed');
      const r=await api.photoRead(row.path);
      if(!current()||!r||r.error||!(r.bytes instanceof ArrayBuffer))throw Error('read');
      const bytes=r.bytes.byteLength,header=P.headerSize(new Uint8Array(r.bytes,0,Math.min(bytes,1024*1024)));
      if(!header||!permitted(header.width,header.height,bytes,size.w*size.h))throw Error('budget');
      let image=null;try{
        image=await createImageBitmap(new Blob([r.bytes]),{imageOrientation:'from-image'});
        if(!current()||!permitted(image.width,image.height,bytes,size.w*size.h))throw Error('budget');
        ctx.save();try{rotateCell(ctx,cells[i],row.angle??0);ctx.globalAlpha=(row.opacity??100)/100;drawCell(ctx,image,cells[i],cfg.fit,cfg.radius,row);drawDecor(ctx,cells[i],cfg,row.caption,row);}finally{ctx.restore();}
      }finally{image?.close();}
    }
    if(!current())throw Error('changed');
    for(const item of cfg.decorations)drawOrnament(ctx,item,cfg);
    textLayer(ctx,cfg.title,cfg,cfg.titleStyle);textLayer(ctx,cfg.subtitle,cfg,cfg.subtitleStyle);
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
      const result=out.format==='pdf'?await api.photoPdf({name:'collage',bytes,options:printOptions()}):await api.photoSave({format,name:'collage',bytes});
      if(result?.ok)say('ph.batchSaved','saved');
      else if(result?.canceled)say('ph.exportCancelled','cancelled');
      else say('ph.saveFailed','error');
    }catch{if(job.signal.aborted)say('ph.exportCancelled','cancelled');else say('collage.error','error');}
    finally{target.width=0;target.height=0;controller=null;setBusy(false);syncActions();}
  }
  function project(){return modelCurrent()?validateProject({version:1,config:config(),output:output(),cells:history.current(),print:printOptions()},allRows().map(r=>r.path)):null;}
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
      release();history=cellHistory(data.cells);sourceKey=selectionKey();active=0;renderedListKey=null;decorations=data.config.decorations;ornamentIndex=0;
      for(const id of ids){const k=id[0].toLowerCase()+id.slice(1);$('phCollage'+id).value=String(data.config[k]);}
      for(const prefix of ['Title','Subtitle'])for(const field of styleFields){const el=$('phCollage'+prefix+'Style'+field),v=data.config[prefix.toLowerCase()+'Style'][field[0].toLowerCase()+field.slice(1)];if(el.type==='checkbox')el.checked=v;else el.value=String(v);}
      $('phCollageOutputEdge').value=String(data.output.edge);$('phCollageFormat').value=data.output.format;$('phCollageQuality').value=String(data.output.quality);$('phCollagePaper').value=data.print.paper;$('phCollageOrientation').value=data.print.orientation;$('phCollagePrintMargin').value=String(data.print.margin);$('phCollagePrintFit').value=data.print.fit;loaded=true;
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
  for(const field of appearanceIds)$('phCollage'+field).addEventListener('change',()=>{if(!modelCurrent()||locked())return;const a=appearance(history.current()[active]),el=$('phCollage'+field);a[field[0].toLowerCase()+field.slice(1)]=el.type==='checkbox'?el.checked:el.type==='number'?Number(el.value):el.value;change({type:'appearance',index:active,appearance:a});});
  $('phCollageCaption').addEventListener('change',()=>change({type:'caption',index:active,caption:$('phCollageCaption').value}));
  $('phCollageCancel').addEventListener('click',()=>{controller?.abort();sync();});
  for(const id of [...ids,...styleIds])$('phCollage'+id).addEventListener('change',()=>{if(modelCurrent()&&!locked()&&visible())void build();else sync();});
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
  canvas.addEventListener('click',e=>{if(locked()||!readyKey||readyKey!==key(config()))return;const r=canvas.getBoundingClientRect();if(!r.width||!r.height)return;const x=(e.clientX-r.left)*canvas.width/r.width,y=(e.clientY-r.top)*canvas.height/r.height;const model=history.current(),order=previewCells.map((_,i)=>i).sort((a,b)=>(model[b].z??0)-(model[a].z??0)||b-a);const i=order.find(i=>{const c=previewCells[i];return x>=c.x&&y>=c.y&&x<c.x+c.w&&y<c.y+c.h;});if(i!==undefined)select(i);});
  const onVisibility=()=>{if(!visible()){controller?.abort();drag=null;}};
  window.addEventListener('waveframe:tab-selected',onVisibility);document.addEventListener('visibilitychange',onVisibility);
  async function encodeCurrent(edge,format,quality){
    const cfg=config(),out=exportSpec(edge,format,quality,cfg?.ratio);
    if(locked()||!visible()||!out||!modelCurrent()||!readyKey||readyKey!==key(cfg))throw Error('collage-state');
    const snapshot=readyKey,job=controller=new AbortController(),current=()=>!job.signal.aborted&&visible()&&snapshot===key(config());
    setBusy(true);syncActions();const target=document.createElement('canvas');
    try{return await encode(target,history.current(),cfg,out,current);}finally{target.width=0;target.height=0;controller=null;setBusy(false);syncActions();}
  }
  function refreshOrnaments(){if(modelCurrent()&&!locked()&&visible())void build();else sync();}
  $('phCollageOrnamentSelect').addEventListener('change',()=>{if(locked())return;ornamentIndex=Number($('phCollageOrnamentSelect').value);sync();});
  $('phCollageOrnamentAdd').addEventListener('click',()=>{if(locked()||decorations.length>=8)return;decorations=[...decorations,{shape:'star',fill:'#ffd166',x:50,y:50,size:15,angle:0,opacity:100}];ornamentIndex=decorations.length-1;refreshOrnaments();});
  $('phCollageOrnamentRemove').addEventListener('click',()=>{if(locked()||!decorations[ornamentIndex])return;decorations=decorations.filter((_,i)=>i!==ornamentIndex);refreshOrnaments();});
  for(const [id,delta] of [['Up',-1],['Down',1]])$('phCollageOrnament'+id).addEventListener('click',()=>{const j=ornamentIndex+delta;if(locked()||j<0||j>=decorations.length)return;const next=decorations.slice();[next[j],next[ornamentIndex]]=[next[ornamentIndex],next[j]];decorations=next;ornamentIndex=j;refreshOrnaments();});
  for(const field of ornamentFields)$('phCollageOrnament'+field).addEventListener('change',()=>{if(locked()||!decorations[ornamentIndex])return;const el=$('phCollageOrnament'+field),next=decorations.map(v=>({...v}));next[ornamentIndex][field[0].toLowerCase()+field.slice(1)]=el.type==='number'?Number(el.value):el.value;const valid=ornaments(next);if(!valid){sync();return;}decorations=valid;refreshOrnaments();});
  function printOptions(){return printSettings({paper:$('phCollagePaper').value,orientation:$('phCollageOrientation').value,margin:Number($('phCollagePrintMargin').value),fit:$('phCollagePrintFit').value});}
  function printPreview(){
    if(locked()||!readyKey||readyKey!==key(config()))return;
    const o=P.pdfLayout(canvas.width,canvas.height,printOptions());if(!o)return;
    const c=$('phCollagePaperPreview'),s=500/Math.max(o.width,o.height);
    c.width=Math.round(o.width*s);c.height=Math.round(o.height*s);const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);
    const box={x:o.margin*s,y:o.margin*s,w:o.contentWidth*s,h:o.contentHeight*s};g.drawImage(canvas,...fit(canvas.width,canvas.height,box,o.fit));c.hidden=false;
  }
  for(const id of printIds)$('phCollage'+id).addEventListener('change',()=>{if(!$('phCollagePaperPreview').hidden)printPreview();});
  $('phCollagePrintPreview').addEventListener('click',printPreview);
  $('phCollagePrint').addEventListener('click',async()=>{
    if(locked()||!readyKey||readyKey!==key(config()))return;
    let owns=false;try{const o=printOptions(),r=await encodeCurrent(Number($('phCollageOutputEdge').value),'pdf',92);if(!visible()||locked()||!readyKey||readyKey!==key(config()))return;setBusy(true);owns=true;syncActions();const result=await api.collagePrint({bytes:r.bytes,options:o});say(result?.ok?'ph.batchSaved':result?.canceled?'ph.exportCancelled':'ph.saveFailed',result?.ok?'saved':result?.canceled?'cancelled':'error');}
    catch{say('collage.error','error');}finally{if(owns)setBusy(false);syncActions();}
  });
  sync();return {sync,encodeCurrent};
}
  return {MAX_IMAGES,MAX_EDGE,RATIOS,LAYOUTS,dimensions,tiles,grid,fit,options,styleOptions,appearance,typography,ornaments,positionCell,printSettings,SHAPES,THEMES,exportSpec,validateProject,parseProject,PROJECT_LIMIT,MAX_OUTPUT_EDGE,validFrame,framedFit,newCell,editCells,cellHistory,drawCell,mount};
});
