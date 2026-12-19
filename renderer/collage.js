'use strict';
// Local collage geometry and lazy Photo Studio UI. No external dependencies.
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.WaveframeCollage=factory();})(typeof self!=='undefined'?self:this,function core(){
  const MAX_IMAGES=12, MAX_EDGE=1600, MAX_PIXELS=MAX_EDGE*MAX_EDGE;
  const RATIOS=Object.freeze({'1:1':[1,1],'4:3':[4,3],'3:2':[3,2],'16:9':[16,9],'3:4':[3,4],'2:3':[2,3],'9:16':[9,16],'4:5':[4,5],'5:4':[5,4]});
  const LAYOUTS=Object.freeze(['grid','horizontal','vertical','hero-left','hero-right','hero-top','hero-bottom','mosaic','staggered']);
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
    else if(['hero-left','hero-right','hero-top','hero-bottom'].includes(kind)){
      ok=bands([1,n-1],[3,2],kind==='hero-left'||kind==='hero-right');
      // Mirror geometry, not image pixels or cell order: cell zero remains the hero.
      if(ok&&kind==='hero-right')for(const cell of cells)cell.x=w-cell.x-cell.w;
      if(ok&&kind==='hero-bottom')for(const cell of cells)cell.y=h-cell.y-cell.h;
    }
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
  const SHAPES=['rectangle','ellipse','circle','triangle','diamond','hexagon','octagon','star','heart','sparkle','flower','arrow','cloud','speech','cross'];
  const THEMES=['solid','gradient','radial','stripes','dots','checker','vintage','ocean','forest','night','pastel'];
  const colorValid=s=>typeof s==='string'&&/^#[0-9a-f]{6}$/i.test(s);
  function appearance(v={}){
    if(!v||typeof v!=='object'||Array.isArray(v))return null;
    const a={shape:v.shape??'rectangle',angle:v.angle??0,fill:v.fill??'#ffffff',border:v.border??'',opacity:v.opacity??100,flipX:v.flipX??false,flipY:v.flipY??false,offsetX:v.offsetX??0,offsetY:v.offsetY??0,scale:v.scale??100,z:v.z??0,effect:v.effect??'none',brightness:v.brightness??100,contrast:v.contrast??100,saturation:v.saturation??100,shadow:v.shadow??0,shadowColor:v.shadowColor??'#000000'};
    return SHAPES.includes(a.shape)&&Number.isInteger(a.angle)&&Math.abs(a.angle)<=180&&colorValid(a.fill)&&(a.border===''||colorValid(a.border))&&Number.isInteger(a.opacity)&&a.opacity>=10&&a.opacity<=100&&typeof a.flipX==='boolean'&&typeof a.flipY==='boolean'&&[a.offsetX,a.offsetY,a.scale,a.z].every(Number.isInteger)&&Math.abs(a.offsetX)<=100&&Math.abs(a.offsetY)<=100&&a.scale>=25&&a.scale<=200&&Math.abs(a.z)<=12&&['none','mono','sepia','warm','cool','vivid','fade'].includes(a.effect)&&[a.brightness,a.contrast,a.saturation].every(v=>Number.isInteger(v)&&v>=0&&v<=200)&&Number.isInteger(a.shadow)&&a.shadow>=0&&a.shadow<=40&&colorValid(a.shadowColor)?a:null;
  }
  function photoFilter(a){const effect={none:'',mono:'grayscale(1)',sepia:'sepia(1)',warm:'sepia(.3) saturate(1.3)',cool:'hue-rotate(15deg) saturate(.85)',vivid:'saturate(1.4) contrast(1.1)',fade:'contrast(.8) saturate(.8)'}[a.effect]||'';return [effect,'brightness('+a.brightness+'%)','contrast('+a.contrast+'%)','saturate('+a.saturation+'%)'].filter(Boolean).join(' ');}
  const TEMPLATES=Object.freeze({
    wedding:{theme:'pastel',background:'#fff4ed',background2:'#e7b6ac',layout:'hero-left',ratio:'4:5',shape:'heart',frameColor:'#fff8eb',frameWidth:6},
    birthday:{theme:'dots',background:'#fae4a4',background2:'#e889a9',layout:'mosaic',ratio:'1:1',shape:'circle',frameColor:'#ffffff',frameWidth:5},
    christmas:{theme:'forest',background:'#183f32',background2:'#bd2234',layout:'grid',ratio:'4:5',shape:'star',frameColor:'#ffd166',frameWidth:6},
    travel:{theme:'ocean',background:'#0b365e',background2:'#4fc3dc',layout:'hero-top',ratio:'16:9',shape:'rectangle',frameColor:'#ffffff',frameWidth:6},
    scrapbook:{theme:'vintage',background:'#f5e6ca',background2:'#ae7951',layout:'mosaic',ratio:'4:3',shape:'rectangle',frameColor:'#fff4dc',frameWidth:9},
    minimal:{theme:'solid',background:'#ffffff',background2:'#eeeeee',layout:'grid',ratio:'1:1',shape:'rectangle',frameColor:'#222222',frameWidth:1}
  });
  function textItems(value=[]){
    if(!Array.isArray(value)||value.length>8)return null;
    const items=[];for(const v of value){if(!v||!textValid(v.text,120))return null;const style=typography(v.style);if(!style)return null;items.push({text:v.text,style});}return items;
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
    if(shape==='sparkle'||shape==='flower'||shape==='cross'){const n=shape==='sparkle'?8:shape==='flower'?24:12;for(let i=0;i<n;i++){const a=i*2*Math.PI/n-Math.PI/2,r=shape==='flower'?.72+.28*Math.cos(i*Math.PI/2):shape==='cross'?(i%3===0?.37:1):i%2?.24:1;const px=cx+Math.cos(a)*w/2*r,py=cy+Math.sin(a)*h/2*r;if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);}ctx.closePath();return;}
    if(shape==='arrow'||shape==='speech'){const points=shape==='arrow'?[[0,.3],[.58,.3],[.58,0],[1,.5],[.58,1],[.58,.7],[0,.7]]:[[0,0],[1,0],[1,.76],[.5,.76],[.25,1],[.27,.76],[0,.76]];points.forEach(([a,b],i)=>{if(!i)ctx.moveTo(x+w*a,y+h*b);else ctx.lineTo(x+w*a,y+h*b);});ctx.closePath();return;}
    if(shape==='cloud'){ctx.moveTo(x+w*.16,y+h*.8);ctx.bezierCurveTo(x-w*.08,y+h*.7,x-w*.04,y+h*.33,x+w*.22,y+h*.38);ctx.bezierCurveTo(x+w*.12,y-h*.03,x+w*.64,y-h*.03,x+w*.68,y+h*.25);ctx.bezierCurveTo(x+w*1.05,y+h*.13,x+w*1.12,y+h*.8,x+w*.8,y+h*.8);ctx.closePath();return;}
    const n={triangle:3,diamond:4,hexagon:6,octagon:8,star:10}[shape]||4;
    for(let i=0;i<n;i++){const a=i*2*Math.PI/n-Math.PI/2,scale=shape==='star'&&i%2?.44:1,px=cx+Math.cos(a)*w/2*scale,py=cy+Math.sin(a)*h/2*scale;if(i===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);}ctx.closePath();
  }
  function rotationScale(d,angle){const a=angle*Math.PI/180,c=Math.abs(Math.cos(a)),s=Math.abs(Math.sin(a));return Math.min(1,d.w/(d.w*c+d.h*s),d.h/(d.w*s+d.h*c));}
  function inversePoint(d,angle,point){const a=angle*Math.PI/180,s=rotationScale(d,angle),cx=d.x+d.w/2,cy=d.y+d.h/2,dx=point.x-cx,dy=point.y-cy;return {x:cx+(Math.cos(a)*dx+Math.sin(a)*dy)/s,y:cy+(-Math.sin(a)*dx+Math.cos(a)*dy)/s};}
  function hitShape(ctx,d,frame,radius,point){
    const q=inversePoint(d,frame.angle??0,point);
    ctx.save();try{ctx.setTransform(1,0,0,1,0,0);traceShape(ctx,d,frame.shape??'rectangle',radius);return ctx.isPointInPath(q.x,q.y);}finally{ctx.restore();}
  }
  function rotateCell(ctx,d,angle){
    const a=angle*Math.PI/180,scale=rotationScale(d,angle);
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
    const decorations=ornaments(raw.decorations),texts=textItems(raw.texts),backgroundPath=raw.backgroundPath??'',backgroundOpacity=raw.backgroundOpacity??100;if(!texts||typeof backgroundPath!=='string'||backgroundPath.length>4096||/[\u0000-\u001f\u007f]/.test(backgroundPath)||!Number.isInteger(backgroundOpacity)||backgroundOpacity<0||backgroundOpacity>100||!THEMES.includes(theme)||!colorValid(background2)||!textValid(subtitle,120)||!titleStyle||!subtitleStyle||!decorations)return null;
    return {...c,theme,background2,subtitle,titleStyle,subtitleStyle,decorations,texts,backgroundPath,backgroundOpacity,title:raw.title??'',ink:(raw.ink??'#ffffff').toLowerCase(),frameColor:(raw.frameColor??'#ffffff').toLowerCase(),frameWidth:raw.frameWidth??0,textSize:raw.textSize??36};
  }
  function exportSpec(edge,format,quality,ratio){
    if(![1600,2400,3200,4096].includes(edge)||!['png','jpeg','webp','pdf'].includes(format)||!Number.isInteger(quality)||quality<50||quality>100||!Object.hasOwn(RATIOS,ratio))return null;
    const [a,b]=RATIOS[ratio],scale=edge/Math.max(a,b);
    return {w:Math.round(a*scale),h:Math.round(b*scale),edge,format,quality};
  }
  function validateProject(value,allowed=null){
    if(!value||value.version!==1||!Array.isArray(value.cells)||value.cells.length<2||value.cells.length>MAX_IMAGES)return null;
    const cfg=styleOptions(value.config),out=value.output&&exportSpec(value.output.edge,value.output.format,value.output.quality,cfg?.ratio);
    if(!cfg||!out||(cfg.backgroundPath&&allowed&&!allowed.includes(cfg.backgroundPath))||!tiles(value.cells.length,cfg.w,cfg.h,cfg.layout,cfg.gap,cfg.margin))return null;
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
  }else if(op.type==='insert'){
    if(next.length>=MAX_IMAGES||typeof op.path!=='string'||!allowed.includes(op.path))return null;
    next.splice(i+1,0,newCell(op.path));
  }else if(op.type==='duplicate'){
    if(next.length>=MAX_IMAGES||!allowed.includes(next[i].path))return null;
    next.splice(i+1,0,{...next[i]});
  }else if(op.type==='remove'){
    if(next.length<=2)return null;
    next.splice(i,1);
  }else if(op.type==='frame'){
    if(!validFrame(op.frame))return null;
    next[i]={...next[i],zoom:op.frame.zoom,x:op.frame.x,y:op.frame.y};
  }else if(op.type==='frameAll'||op.type==='resetFrameAll'){
    const frame=op.type==='resetFrameAll'?{zoom:1,x:0,y:0}:next[i];
    if(!validFrame(frame)||!next.every(c=>allowed.includes(c.path)))return null;
    for(let n=0;n<next.length;n++)next[n]={...next[n],zoom:frame.zoom,x:frame.x,y:frame.y};
  }else if(op.type==='appearance'){
    const a=appearance(op.appearance);if(!a)return null;next[i]={...next[i],...a};
  }else if(op.type==='lookAll'||op.type==='resetLookAll'){
    const a=appearance(op.type==='resetLookAll'?{}:next[i]);if(!a||!next.every(c=>allowed.includes(c.path)))return null;
    const look={effect:a.effect,brightness:a.brightness,contrast:a.contrast,saturation:a.saturation};
    for(let n=0;n<next.length;n++)next[n]={...next[n],...look};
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
  function sceneHistory(initial){let values=[JSON.stringify(initial)],index=0;const get=()=>JSON.parse(values[index]);return {canUndo:()=>index>0,canRedo:()=>index+1<values.length,push(v){const next=JSON.stringify(v);if(next===values[index])return false;values=values.slice(0,index+1);values.push(next);if(values.length>33)values.shift();index=values.length-1;return true;},undo(){if(index>0)index--;return get();},redo(){if(index+1<values.length)index++;return get();}};}
  function drawCell(ctx,image,cell,mode,radius,frame){
    const args=framedFit(image.width,image.height,cell,mode,frame);
    if(!args)throw Error('fit');
    ctx.save();
    try{
      traceShape(ctx,cell,frame.shape||'rectangle',radius);ctx.clip();
      if(mode==='contain'&&frame.fill){ctx.fillStyle=frame.fill;ctx.fillRect(cell.x,cell.y,cell.w,cell.h);}
      if(frame.flipX||frame.flipY){ctx.translate(cell.x+cell.w/2,cell.y+cell.h/2);ctx.scale(frame.flipX?-1:1,frame.flipY?-1:1);ctx.translate(-cell.x-cell.w/2,-cell.y-cell.h/2);}
      if(frame.effect&&frame.effect!=='none'||[frame.brightness,frame.contrast,frame.saturation].some(v=>v!==undefined&&v!==100))ctx.filter=photoFilter({...appearance(),...frame});ctx.drawImage(image,...args);
    }finally{ctx.restore();}
  }
  function mount({P,api,rows,allRows=rows,locked,visible,previous,waitThumbs,setBusy,syncActions}){
  const $=id=>document.getElementById(id),canvas=$('phCollageCanvas'),status=$('phCollageStatus');
  const ids=['Layout','Ratio','Fit','Gap','Margin','Radius','Background','Title','Ink','FrameColor','FrameWidth','TextSize','Theme','Background2','Subtitle','BackgroundPath','BackgroundOpacity'];
  const styleFields=['Font','Size','Color','X','Y','Align','Bold','Italic','Underline','Shadow','Outline','Backdrop','Angle','Opacity','Weight','LetterSpacing','Strike','BackdropColor','OutlineColor','ShadowColor'];
  const styleIds=['Title','Subtitle'].flatMap(prefix=>styleFields.map(field=>prefix+'Style'+field));
  const appearanceIds=['Shape','Angle','Fill','Border','Opacity','FlipX','FlipY','OffsetX','OffsetY','Scale','Z','Effect','Brightness','Contrast','Saturation','Shadow','ShadowColor'];
  const ornamentIds=['OrnamentSelect','OrnamentAdd','OrnamentRemove','OrnamentUp','OrnamentDown','OrnamentShape','OrnamentFill','OrnamentX','OrnamentY','OrnamentSize','OrnamentAngle','OrnamentOpacity'];
  const ornamentFields=['Shape','Fill','X','Y','Size','Angle','Opacity'];let decorations=[],ornamentIndex=0,texts=[],textIndex=0,scene=null,gesture=null,fontLoading=false;
  const textControls=['TextSelect','TextAdd','TextRemove','TextUp','TextDown','TextValue',...styleFields.map(x=>'ExtraStyle'+x)];
  const printIds=['Paper','Orientation','PrintMargin','PrintFit'];
  const editIds=['Cell','Zoom','PanX','PanY','Replace','ReplaceApply','InsertCell','DuplicateCell','RemoveCell','ResetFrame','LookAll','ResetLookAll','MovePrev','MoveNext','Undo','Redo','Caption',...appearanceIds];
  let readyKey=null,history=null,sourceKey=null,active=0,controller=null,drag=null,renderedListKey=null,previewCells=[];
  let statusKey='',statusSuffix='';
  const say=(key,state,suffix='')=>{statusKey=key;statusSuffix=suffix;status.textContent=t(key)+suffix;status.dataset.state=state;};
  document.addEventListener('waveframe:language-changed',()=>{if(statusKey)status.textContent=t(statusKey)+statusSuffix;});
  function readTypography(prefix){return Object.fromEntries(styleFields.map(field=>{const el=$('phCollage'+prefix+'Style'+field);return [field[0].toLowerCase()+field.slice(1),el.type==='checkbox'?el.checked:(el.type==='number'||field==='Weight')?el.value!==''&&el.validity.valid?Number(el.value):NaN:el.value];}));}
  function config(){const num=id=>{const el=$('phCollage'+id);return el.value!==''&&el.validity.valid?Number(el.value):NaN;};return styleOptions({layout:$('phCollageLayout').value,ratio:$('phCollageRatio').value,fit:$('phCollageFit').value,gap:num('Gap'),margin:num('Margin'),radius:num('Radius'),background:$('phCollageBackground').value,title:$('phCollageTitle').value,ink:$('phCollageInk').value,frameColor:$('phCollageFrameColor').value,frameWidth:num('FrameWidth'),textSize:num('TextSize'),theme:$('phCollageTheme').value,background2:$('phCollageBackground2').value,subtitle:$('phCollageSubtitle').value,titleStyle:readTypography('Title'),subtitleStyle:readTypography('Subtitle'),decorations,texts,backgroundPath:$('phCollageBackgroundPath').value,backgroundOpacity:num('BackgroundOpacity')});}
  function output(){return exportSpec(Number($('phCollageOutputEdge').value),$('phCollageFormat').value,Number($('phCollageQuality').value),$('phCollageRatio').value);}
  function selectionKey(){return JSON.stringify([rows().map(r=>r.path),allRows().map(r=>r.path)]);}
  function modelCurrent(){return history&&sourceKey===selectionKey();}
  function key(cfg){return cfg&&modelCurrent()?JSON.stringify([sourceKey,history.current(),cfg]):null;}
  function resetModel(){sourceKey=selectionKey();history=cellHistory(rows().map(r=>newCell(r.path)));scene=null;active=0;renderedListKey=null;}
  function clearGesture(){gesture=null;const o=$('phCollageDragPreview');o.hidden=true;o.width=0;o.height=0;}
  function release(){clearGesture();readyKey=null;previewCells=[];canvas.width=0;canvas.height=0;canvas.hidden=true;}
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
    $('phCollageUndo').disabled=!enabled||!scene?.canUndo();$('phCollageRedo').disabled=!enabled||!scene?.canRedo();
    $('phCollageReplaceApply').disabled=!enabled||replace.value===current.path||!names.has(replace.value);
    const cfg=config(),fits=n=>!!cfg&&!!tiles(n,cfg.w,cfg.h,cfg.layout,cfg.gap,cfg.margin);
    const canGrow=enabled&&cells.length<MAX_IMAGES&&fits(cells.length+1);
    $('phCollageInsertCell').disabled=!canGrow||!names.has(replace.value);
    $('phCollageDuplicateCell').disabled=!canGrow||!names.has(current.path);
    $('phCollageRemoveCell').disabled=!enabled||cells.length<=2||!fits(cells.length-1);
    $('phCollageFrameAll').disabled=!enabled||!editCells(cells,{type:'frameAll',index:active},[...names.keys()]);
    $('phCollageResetFrameAll').disabled=!enabled||!editCells(cells,{type:'resetFrameAll',index:active},[...names.keys()]);
    $('phCollageLookAll').disabled=!enabled||!editCells(cells,{type:'lookAll',index:active},[...names.keys()]);
    $('phCollageResetLookAll').disabled=!enabled||!editCells(cells,{type:'resetLookAll',index:active},[...names.keys()]);
  }
  function syncOrnaments(busy){const select=$('phCollageOrnamentSelect');if(select.options.length!==decorations.length){select.replaceChildren();decorations.forEach((v,i)=>{const o=document.createElement('option');o.value=String(i);o.textContent=String(i+1);select.append(o);});}ornamentIndex=Math.max(0,Math.min(ornamentIndex,decorations.length-1));select.value=String(ornamentIndex);const v=decorations[ornamentIndex];for(const id of ornamentIds)$('phCollage'+id).disabled=busy||!v;$('phCollageOrnamentAdd').disabled=busy||decorations.length>=8;$('phCollageOrnamentUp').disabled=busy||!v||ornamentIndex===0;$('phCollageOrnamentDown').disabled=busy||!v||ornamentIndex===decorations.length-1;if(v)for(const field of ornamentFields)$('phCollageOrnament'+field).value=String(v[field[0].toLowerCase()+field.slice(1)]);}
  function syncTexts(busy){const select=$('phCollageTextSelect');if(select.options.length!==texts.length){select.replaceChildren();texts.forEach((v,i)=>{const o=document.createElement('option');o.value=String(i);o.textContent=String(i+1);select.append(o);});}textIndex=Math.max(0,Math.min(textIndex,texts.length-1));select.value=String(textIndex);const v=texts[textIndex];for(const id of textControls)$('phCollage'+id).disabled=busy||!v;$('phCollageTextAdd').disabled=busy||texts.length>=8;$('phCollageTextUp').disabled=busy||!v||textIndex===0;$('phCollageTextDown').disabled=busy||!v||textIndex===texts.length-1;if(v){$('phCollageTextValue').value=v.text;writeTypography('Extra',v.style);}}
  function writeTypography(prefix,style){for(const field of styleFields){const el=$('phCollage'+prefix+'Style'+field),v=style[field[0].toLowerCase()+field.slice(1)];if(el.type==='checkbox')el.checked=v;else el.value=String(v);}}
  function syncBackground(){const el=$('phCollageBackgroundPath'),names=labels(),current=el.value,k=JSON.stringify([...names]);if(el.dataset.key===k)return;el.dataset.key=k;el.replaceChildren();const blank=document.createElement('option');blank.value='';blank.textContent='—';el.append(blank);for(const [path,name] of names){const o=document.createElement('option');o.value=path;o.textContent=name;el.append(o);}el.value=names.has(current)?current:'';}
  function snapshot(){return modelCurrent()?{config:config(),cells:history.current(),output:output(),print:printOptions()}:null;}
  function restoreScene(v){history=cellHistory(v.cells);active=Math.min(active,v.cells.length-1);decorations=v.config.decorations;texts=v.config.texts;for(const id of ids){const k=id[0].toLowerCase()+id.slice(1);$('phCollage'+id).value=String(v.config[k]);}writeTypography('Title',v.config.titleStyle);writeTypography('Subtitle',v.config.subtitleStyle);$('phCollageOutputEdge').value=String(v.output.edge);$('phCollageFormat').value=v.output.format;$('phCollageQuality').value=String(v.output.quality);$('phCollagePaper').value=v.print.paper;$('phCollageOrientation').value=v.print.orientation;$('phCollagePrintMargin').value=String(v.print.margin);$('phCollagePrintFit').value=v.print.fit;renderedListKey=null;}
  function recordScene(){const v=snapshot();if(!v?.config||!v.output||!v.print)return;if(!scene)scene=sceneHistory(v);else scene.push(v);}
  function sync(){syncBackground();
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
    renderEditor(modelCurrent()?history.current():[],busy);syncOrnaments(busy);syncTexts(busy);$('phCollageDragTarget').disabled=busy||!current;$('phCollageFontsLoad').disabled=busy||fontLoading;$('phCollageTemplate').disabled=busy;$('phCollageTemplateApply').disabled=busy||!modelCurrent();
    if(!busy&&readyKey&&!current&&status.dataset.state!=='error')say('collage.stale','stale');
    if(!busy&&current&&status.dataset.state==='stale')say('collage.ready','ready');
  }
  function clear(){if(locked())return;release();history=null;sourceKey=null;active=0;drag=null;decorations=[];ornamentIndex=0;texts=[];textIndex=0;scene=null;gesture=null;statusKey='';statusSuffix='';status.textContent='';status.dataset.state='empty';sync();}
  function permitted(w,h,bytes,outputPixels=MAX_PIXELS){
    const old=previous();
    return P.batchInputAllowed(w,h,bytes)&&P.replacementBudget(w,h,bytes,old)&&
      (old?old.width*old.height*4:0)+bytes*2+w*h*4+16*P.LIMITS.previewEdge**2+MAX_PIXELS*8+outputPixels*12<=P.LIMITS.exportWorkBytes;
  }
  async function withImage(path,size,current,fn){if(!current())throw Error('changed');const r=await api.photoRead(path);if(!current()||!r||r.error||!(r.bytes instanceof ArrayBuffer))throw Error('read');const bytes=r.bytes.byteLength,header=P.headerSize(new Uint8Array(r.bytes,0,Math.min(bytes,1024*1024)));if(!header||!permitted(header.width,header.height,bytes,size.w*size.h))throw Error('budget');let image;try{image=await createImageBitmap(new Blob([r.bytes]),{imageOrientation:'from-image'});if(!current()||!permitted(image.width,image.height,bytes,size.w*size.h))throw Error('budget');fn(image);}finally{image?.close();}}
  async function paint(target,selected,cfg,size,current){
    const slots=tiles(selected.length,cfg.w,cfg.h,cfg.layout,cfg.gap,cfg.margin);
    if(!slots)throw Error('layout');
    const cells=slots.map((d,i)=>positionCell(d,selected[i],cfg)),order=selected.map((_,i)=>i).sort((a,b)=>(selected[a].z??0)-(selected[b].z??0)||a-b);
    await waitThumbs();if(!current())throw Error('changed');
    target.width=size.w;target.height=size.h;const ctx=target.getContext('2d');if(!ctx)throw Error('canvas');
    ctx.scale(size.w/cfg.w,size.h/cfg.h);
    paintBackground(ctx,cfg);ctx.imageSmoothingQuality='high';
    if(cfg.backgroundPath){if(!allRows().some(r=>r.path===cfg.backgroundPath))throw Error('background-grant');await withImage(cfg.backgroundPath,size,current,image=>{ctx.save();try{ctx.globalAlpha=cfg.backgroundOpacity/100;ctx.drawImage(image,...fit(image.width,image.height,{x:0,y:0,w:cfg.w,h:cfg.h},'cover'));}finally{ctx.restore();}});}
    for(const i of order){const row=selected[i];
      if(!current())throw Error('changed');
      const r=await api.photoRead(row.path);
      if(!current()||!r||r.error||!(r.bytes instanceof ArrayBuffer))throw Error('read');
      const bytes=r.bytes.byteLength,header=P.headerSize(new Uint8Array(r.bytes,0,Math.min(bytes,1024*1024)));
      if(!header||!permitted(header.width,header.height,bytes,size.w*size.h))throw Error('budget');
      let image=null;try{
        image=await createImageBitmap(new Blob([r.bytes]),{imageOrientation:'from-image'});
        if(!current()||!permitted(image.width,image.height,bytes,size.w*size.h))throw Error('budget');
        ctx.save();try{rotateCell(ctx,cells[i],row.angle??0);ctx.globalAlpha=(row.opacity??100)/100;if(row.shadow){ctx.save();try{ctx.shadowBlur=row.shadow;ctx.shadowOffsetX=row.shadow/3;ctx.shadowOffsetY=row.shadow/3;ctx.shadowColor=row.shadowColor;traceShape(ctx,cells[i],row.shape,cfg.radius);ctx.fillStyle=row.fill;ctx.fill();}finally{ctx.restore();}}drawCell(ctx,image,cells[i],cfg.fit,cfg.radius,row);drawDecor(ctx,cells[i],cfg,row.caption,row);}finally{ctx.restore();}
      }finally{image?.close();}
    }
    if(!current())throw Error('changed');
    for(const item of cfg.decorations)drawOrnament(ctx,item,cfg);
    textLayer(ctx,cfg.title,cfg,cfg.titleStyle);textLayer(ctx,cfg.subtitle,cfg,cfg.subtitleStyle);for(const v of cfg.texts)textLayer(ctx,v.text,cfg,v.style);
    return cells;
  }
  async function build(){
    if(locked()||!visible())return;
    const cfg=config();if(!cfg){sync();return;}
    if(!modelCurrent())resetModel();
    const selected=history.current();if(!tiles(selected.length,cfg.w,cfg.h,cfg.layout,cfg.gap,cfg.margin)){sync();return;}
    recordScene();const restoreFocus=document.activeElement===canvas,snapshot=key(cfg),job=controller=new AbortController(),current=()=>!job.signal.aborted&&visible()&&snapshot===key(config());
    release();setBusy(true);syncActions();say('ph.processing','building');
    const scratch=document.createElement('canvas');
    try{
      const cells=await paint(scratch,selected,cfg,cfg,current);if(!current())throw Error('changed');
      canvas.width=cfg.w;canvas.height=cfg.h;canvas.getContext('2d').drawImage(scratch,0,0);
      canvas.hidden=false;previewCells=cells;readyKey=snapshot;if(restoreFocus&&(document.activeElement===document.body||document.activeElement===canvas))canvas.focus({preventScroll:true});say('collage.ready','ready',' · '+cfg.w+' × '+cfg.h);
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
    const snapshot=readyKey,print=printOptions(),job=controller=new AbortController(),current=()=>!job.signal.aborted&&visible()&&snapshot===key(config())&&JSON.stringify(out)===JSON.stringify(output())&&(out.format!=='pdf'||JSON.stringify(print)===JSON.stringify(printOptions()));
    setBusy(true);syncActions();say('ph.processing','exporting');
    const target=document.createElement('canvas');
    try{
      const {bytes,format}=await encode(target,history.current(),cfg,out,current);
      if(!current())throw Error('changed');
      controller=null;syncActions();
      const result=out.format==='pdf'?await api.photoPdf({name:'collage',bytes,options:print}):await api.photoSave({format,name:'collage',bytes});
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
      release();history=cellHistory(data.cells);sourceKey=selectionKey();active=0;renderedListKey=null;decorations=data.config.decorations;ornamentIndex=0;texts=data.config.texts;textIndex=0;scene=null;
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
    if(next&&next.length!==history.current().length){
      const cfg=config();
      if(!cfg||!tiles(next.length,cfg.w,cfg.h,cfg.layout,cfg.gap,cfg.margin)){sync();return;}
    }
    if(!history.push(next)){sync();return;}
    active=Math.max(0,Math.min(newIndex,next.length-1));$('phCollageReplace').value=next[active].path;void build();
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
  $('phCollageReplace').addEventListener('change',()=>{
    if(!modelCurrent()||locked())return;
    renderEditor(history.current(),false);
  });
  $('phCollageReplaceApply').addEventListener('click',()=>change({type:'replace',index:active,path:$('phCollageReplace').value}));
  $('phCollageInsertCell').addEventListener('click',()=>change({type:'insert',index:active,path:$('phCollageReplace').value},active+1));
  $('phCollageDuplicateCell').addEventListener('click',()=>change({type:'duplicate',index:active},active+1));
  $('phCollageRemoveCell').addEventListener('click',()=>change({type:'remove',index:active}));
  for(const id of ['Zoom','PanX','PanY'])$('phCollage'+id).addEventListener('change',()=>change({type:'frame',index:active,frame:{zoom:Number($('phCollageZoom').value)/100,x:Number($('phCollagePanX').value)/100,y:Number($('phCollagePanY').value)/100}}));
  $('phCollageResetFrame').addEventListener('click',()=>change({type:'frame',index:active,frame:{zoom:1,x:0,y:0}}));
  $('phCollageFrameAll').addEventListener('click',()=>change({type:'frameAll',index:active}));
  $('phCollageResetFrameAll').addEventListener('click',()=>change({type:'resetFrameAll',index:active}));
  $('phCollageLookAll').addEventListener('click',()=>change({type:'lookAll',index:active}));
  $('phCollageResetLookAll').addEventListener('click',()=>change({type:'resetLookAll',index:active}));
  function swap(from,to){change({type:'swap',index:from,target:to},to);}
  $('phCollageMovePrev').addEventListener('click',()=>swap(active,active-1));$('phCollageMoveNext').addEventListener('click',()=>swap(active,active+1));
  for(const [id,method] of [['Undo','undo'],['Redo','redo']])$('phCollage'+id).addEventListener('click',()=>{if(locked()||!modelCurrent())return;const v=scene?.[method]();if(!v)return;restoreScene(v);$('phCollageReplace').value=history.current()[active].path;void build();});
  const list=$('phCollageOrder'),cellButton=e=>e.target.closest?.('button[data-cell]');
  list.addEventListener('click',e=>{const b=cellButton(e);if(b)select(Number(b.dataset.cell));});
  list.addEventListener('dragstart',e=>{const b=cellButton(e);if(!b||locked()||!modelCurrent()||!e.dataTransfer){e.preventDefault();return;}drag={index:Number(b.dataset.cell),key:sourceKey};e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain','collage-cell');});
  list.addEventListener('dragover',e=>{if(drag&&modelCurrent()&&drag.key===sourceKey&&cellButton(e)&&!locked()){e.preventDefault();e.dataTransfer.dropEffect='move';}});
  list.addEventListener('drop',e=>{const b=cellButton(e),d=drag;drag=null;if(!b||!d||d.key!==sourceKey||!modelCurrent()||locked())return;e.preventDefault();swap(d.index,Number(b.dataset.cell));});
  list.addEventListener('dragend',()=>{drag=null;});
  function canvasPoint(e){const r=canvas.getBoundingClientRect();return {x:(e.clientX-r.left)*canvas.width/r.width,y:(e.clientY-r.top)*canvas.height/r.height};}
  function hitCell(point){const model=history.current(),cfg=config(),ctx=canvas.getContext('2d'),order=previewCells.map((_,i)=>i).sort((a,b)=>(model[b].z??0)-(model[a].z??0)||b-a);return order.find(i=>hitShape(ctx,previewCells[i],model[i],cfg.radius,point));}
  function gestureLayer(target,cfg){
    if(target==='title'||target==='subtitle'){const style=cfg[target+'Style'];return cfg[target]?{target,a:style,cell:{x:cfg.w*style.x/100-style.size*2,y:cfg.h*style.y/100-style.size/2,w:style.size*4,h:style.size}}:null;}
    if(target==='text'){const v=texts[textIndex];if(!v)return null;const style=v.style;return {target,index:textIndex,a:style,cell:{x:cfg.w*style.x/100-style.size*2,y:cfg.h*style.y/100-style.size/2,w:style.size*4,h:style.size}};}
    if(target==='ornament'){const v=decorations[ornamentIndex];if(!v)return null;const s=Math.min(cfg.w,cfg.h)*v.size/100;return {target,index:ornamentIndex,a:v,cell:{x:cfg.w*v.x/100-s/2,y:cfg.h*v.y/100-s/2,w:s,h:s}};}
    return null;
  }
  canvas.addEventListener('pointerdown',e=>{if(e.button!==0||locked()||!readyKey||readyKey!==key(config()))return;const point=canvasPoint(e),target=$('phCollageDragTarget').value;let layer;
    if(target==='photo'){const i=hitCell(point);if(i===undefined)return;select(i);layer={target,i,a:appearance(history.current()[i]),cell:previewCells[i]};}
    else{layer=gestureLayer(target,config());if(!layer)return;}
    gesture={...layer,id:e.pointerId,point,resize:e.shiftKey,rotate:e.altKey,key:readyKey};canvas.focus({preventScroll:true});try{canvas.setPointerCapture(e.pointerId);}catch{clearGesture();return;}e.preventDefault();
  });
  canvas.addEventListener('pointermove',e=>{if(!gesture||gesture.id!==e.pointerId)return;const q=canvasPoint(e),d=gesture.cell;const dx=q.x-gesture.point.x,dy=q.y-gesture.point.y;const overlay=$('phCollageDragPreview');overlay.hidden=false;if(overlay.width!==canvas.width||overlay.height!==canvas.height){overlay.width=canvas.width;overlay.height=canvas.height;}const g=overlay.getContext('2d');g.clearRect(0,0,overlay.width,overlay.height);g.strokeStyle='#ffbd45';g.lineWidth=4;g.setLineDash([12,8]);const k=gesture.resize?Math.max(.25,1+dx/Math.max(1,d.w)):1;g.save();try{g.translate(d.x+d.w/2+(gesture.resize||gesture.rotate?0:dx),d.y+d.h/2+(gesture.resize||gesture.rotate?0:dy));if(gesture.rotate)g.rotate(dx/3*Math.PI/180);g.strokeRect(-d.w*k/2,-d.h*k/2,d.w*k,d.h*k);}finally{g.restore();}});
  function finishGesture(e,commit){const d=gesture;if(!d||d.id!==e.pointerId)return;gesture=null;const o=$('phCollageDragPreview');o.hidden=true;o.width=0;o.height=0;if(!commit||locked()||readyKey!==d.key)return;const q=canvasPoint(e),dx=q.x-d.point.x,dy=q.y-d.point.y;if(Math.hypot(dx,dy)<3)return;applyGesture(d,dx,dy);}
  function applyGesture(d,dx,dy){const a={...d.a},clamp=(n,min,max)=>Math.max(min,Math.min(max,Math.round(n)));if(d.target==='photo'){if(d.resize)a.scale=clamp(a.scale*(1+dx/Math.max(1,d.cell.w)),25,200);else if(d.rotate)a.angle=clamp(a.angle+dx/3,-180,180);else{a.offsetX=clamp(a.offsetX+dx*100/canvas.width,-100,100);a.offsetY=clamp(a.offsetY+dy*100/canvas.height,-100,100);}change({type:'appearance',index:d.i,appearance:a},d.i);return;}
    if(d.resize)a.size=clamp(a.size*(1+dx/Math.max(1,d.cell.w)),d.target==='ornament'?5:8,d.target==='ornament'?100:160);else if(d.rotate)a.angle=clamp(a.angle+dx/3,-180,180);else{a.x=clamp(a.x+dx*100/canvas.width,0,100);a.y=clamp(a.y+dy*100/canvas.height,0,100);}
    if(d.target==='ornament'){const next=decorations.slice();next[d.index]=a;const v=ornaments(next);if(!v)return;decorations=v;}
    else if(d.target==='text'){const next=texts.slice();next[d.index]={...next[d.index],style:a};const v=textItems(next);if(!v)return;texts=v;}
    else writeTypography(d.target==='title'?'Title':'Subtitle',a);
    void build();
  }
  canvas.addEventListener('pointerup',e=>finishGesture(e,true));canvas.addEventListener('pointercancel',e=>finishGesture(e,false));canvas.addEventListener('lostpointercapture',e=>finishGesture(e,false));
  canvas.addEventListener('click',e=>{if($('phCollageDragTarget').value!=='photo'||locked()||!readyKey||readyKey!==key(config()))return;const i=hitCell(canvasPoint(e));if(i!==undefined)select(i);});
  canvas.addEventListener('keydown',e=>{
    if(locked()||!readyKey||readyKey!==key(config()))return;
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();$('phCollage'+(e.shiftKey?'Redo':'Undo')).click();return;}
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)||e.ctrlKey||e.metaKey)return;
    const cfg=config(),target=$('phCollageDragTarget').value,layer=target==='photo'?{target,i:active,a:appearance(history.current()[active]),cell:previewCells[active]}:gestureLayer(target,cfg);
    if(!layer?.cell)return;e.preventDefault();
    const dx=e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0,dy=e.key==='ArrowUp'?-1:e.key==='ArrowDown'?1:0,sign=dx||dy;
    applyGesture({...layer,resize:e.shiftKey,rotate:e.altKey},e.altKey?sign*15:e.shiftKey?sign*layer.cell.w*.05:dx*cfg.w*.01,dy*cfg.h*.01);
  });
  const onVisibility=()=>{if(!visible()){controller?.abort();drag=null;clearGesture();}};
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
  $('phCollageFontsLoad').addEventListener('click',async()=>{if(locked()||fontLoading)return;fontLoading=true;sync();try{const result=await api.collageFonts();if(!Array.isArray(result)||!result.length)throw Error('fonts');const list=$('phCollageFonts'),existing=new Set(Array.from(list.options,o=>o.value));for(const name of result){if(typeof name!=='string'||!typography({font:name})||existing.has(name))continue;const o=document.createElement('option');o.value=name;list.append(o);existing.add(name);} $('phCollageFontsStatus').textContent=String(existing.size)+' · '+t('collage.font');}catch{$('phCollageFontsStatus').textContent=t('collage.fontUnavailable');}finally{fontLoading=false;sync();}});
  $('phCollageTemplateApply').addEventListener('click',()=>{if(locked()||!modelCurrent())return;const preset=TEMPLATES[$('phCollageTemplate').value];if(!preset)return;for(const [k,v] of Object.entries(preset)){const el=$('phCollage'+k[0].toUpperCase()+k.slice(1));if(el)el.value=String(v);}history.push(history.current().map((c,i)=>({...c,shape:preset.shape,angle:$('phCollageTemplate').value==='scrapbook'?(i%2?7:-7):0})));void build();});
  $('phCollageTextSelect').addEventListener('change',()=>{if(!locked()){textIndex=Number($('phCollageTextSelect').value);sync();}});
  $('phCollageTextAdd').addEventListener('click',()=>{if(locked()||texts.length>=8)return;texts=[...texts,{text:t('ph.watermarkText'),style:typography({y:50})}];textIndex=texts.length-1;refreshOrnaments();});
  $('phCollageTextRemove').addEventListener('click',()=>{if(locked()||!texts[textIndex])return;texts=texts.filter((_,i)=>i!==textIndex);refreshOrnaments();});
  for(const [id,delta] of [['Up',-1],['Down',1]])$('phCollageText'+id).addEventListener('click',()=>{const j=textIndex+delta;if(locked()||j<0||j>=texts.length)return;const next=texts.slice();[next[j],next[textIndex]]=[next[textIndex],next[j]];texts=next;textIndex=j;refreshOrnaments();});
  for(const id of ['TextValue',...styleFields.map(x=>'ExtraStyle'+x)])$('phCollage'+id).addEventListener('change',()=>{if(locked()||!texts[textIndex])return;const next=texts.slice();next[textIndex]={text:$('phCollageTextValue').value,style:readTypography('Extra')};const v=textItems(next);if(!v){sync();return;}texts=v;refreshOrnaments();});
  for(const id of ['OutputEdge','Format','Quality',...printIds])$('phCollage'+id).addEventListener('change',()=>{if(!locked()&&modelCurrent())recordScene();sync();});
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
    let owns=false;try{const o=printOptions(),snapshot=readyKey,edge=Number($('phCollageOutputEdge').value),r=await encodeCurrent(edge,'pdf',92);if(!visible()||locked()||!readyKey||readyKey!==snapshot||readyKey!==key(config())||edge!==Number($('phCollageOutputEdge').value)||JSON.stringify(o)!==JSON.stringify(printOptions()))return;setBusy(true);owns=true;syncActions();const result=await api.collagePrint({bytes:r.bytes,options:o});say(result?.ok?'ph.batchSaved':result?.canceled?'ph.exportCancelled':'ph.saveFailed',result?.ok?'saved':result?.canceled?'cancelled':'error');}
    catch{say('collage.error','error');}finally{if(owns)setBusy(false);syncActions();}
  });
  function invalidateSources(){controller?.abort();release();history=null;scene=null;sourceKey=null;renderedListKey=null;active=0;drag=null;statusKey='';statusSuffix='';status.textContent='';status.dataset.state='empty';}
  sync();return {sync,encodeCurrent,invalidateSources};
}
  return {MAX_IMAGES,MAX_EDGE,RATIOS,LAYOUTS,dimensions,tiles,grid,fit,options,styleOptions,appearance,typography,ornaments,textItems,sceneHistory,photoFilter,TEMPLATES,positionCell,rotationScale,inversePoint,hitShape,printSettings,SHAPES,THEMES,exportSpec,validateProject,parseProject,PROJECT_LIMIT,MAX_OUTPUT_EDGE,validFrame,framedFit,newCell,editCells,cellHistory,drawCell,mount};
});
