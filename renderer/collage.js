'use strict';
// Local collage geometry and lazy Photo Studio UI. No external dependencies.
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.WaveframeCollage=factory();})(typeof self!=='undefined'?self:this,function core(){
  const MAX_IMAGES=12, MAX_EDGE=1600, MAX_PIXELS=MAX_EDGE*MAX_EDGE;
  const RATIOS=Object.freeze({'1:1':[1,1],'4:3':[4,3],'3:2':[3,2],'16:9':[16,9],'3:4':[3,4],'2:3':[2,3],'9:16':[9,16],'4:5':[4,5],'5:4':[5,4],'2:1':[2,1],'1:2':[1,2],'21:9':[21,9],'A4':[210,297],'A4 ↔':[297,210],'A3':[297,420],'A3 ↔':[420,297]});
  const LAYOUTS=Object.freeze(['grid','horizontal','vertical','hero-left','hero-right','hero-top','hero-bottom','mosaic','staggered','contact']);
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
  // Both Photo and Collage use the same validated page geometry and fit.
  // This is a bounded screen preview, not a physical-driver proof.
  function drawPaperPreview(target,source,layout){
    if(!target||!source||!layout||![layout.width,layout.height,layout.margin,layout.contentWidth,layout.contentHeight].every(Number.isFinite)||layout.width<=0||layout.height<=0||layout.margin<0||layout.contentWidth<=0||layout.contentHeight<=0||layout.contentWidth+2*layout.margin>layout.width||layout.contentHeight+2*layout.margin>layout.height)return false;
    const s=500/Math.max(layout.width,layout.height);
    const placement=fit(source.width,source.height,{x:layout.margin*s,y:layout.margin*s,w:layout.contentWidth*s,h:layout.contentHeight*s},layout.fit);
    if(!placement)return false;
    target.width=Math.max(1,Math.round(layout.width*s));target.height=Math.max(1,Math.round(layout.height*s));
    const g=target.getContext('2d');if(!g)return false;
    g.fillStyle='#fff';g.fillRect(0,0,target.width,target.height);g.drawImage(source,...placement);target.hidden=false;return true;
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
  const EFFECTS=['none','mono','sepia','warm','cool','vivid','fade','noir','vintage','dramatic'];
  // How far the photo's slot was stretched by dragging the dividers between photos, in preview pixels.
  const EDGES=['edgeL','edgeT','edgeR','edgeB'], MIN_SLOT=80;
  const colorValid=s=>typeof s==='string'&&/^#[0-9a-f]{6}$/i.test(s);
  function appearance(v={}){
    if(!v||typeof v!=='object'||Array.isArray(v))return null;
    const a={shape:v.shape??'rectangle',angle:v.angle??0,fill:v.fill??'#ffffff',border:v.border??'',opacity:v.opacity??100,flipX:v.flipX??false,flipY:v.flipY??false,offsetX:v.offsetX??0,offsetY:v.offsetY??0,scale:v.scale??100,z:v.z??0,effect:v.effect??'none',brightness:v.brightness??100,contrast:v.contrast??100,saturation:v.saturation??100,shadow:v.shadow??0,shadowColor:v.shadowColor??'#000000',edgeL:v.edgeL??0,edgeT:v.edgeT??0,edgeR:v.edgeR??0,edgeB:v.edgeB??0};
    return EDGES.every(k=>Number.isInteger(a[k])&&Math.abs(a[k])<=MAX_EDGE)&&SHAPES.includes(a.shape)&&Number.isInteger(a.angle)&&Math.abs(a.angle)<=180&&colorValid(a.fill)&&(a.border===''||colorValid(a.border))&&Number.isInteger(a.opacity)&&a.opacity>=10&&a.opacity<=100&&typeof a.flipX==='boolean'&&typeof a.flipY==='boolean'&&[a.offsetX,a.offsetY,a.scale,a.z].every(Number.isInteger)&&Math.abs(a.offsetX)<=100&&Math.abs(a.offsetY)<=100&&a.scale>=25&&a.scale<=200&&Math.abs(a.z)<=12&&EFFECTS.includes(a.effect)&&[a.brightness,a.contrast,a.saturation].every(v=>Number.isInteger(v)&&v>=0&&v<=200)&&Number.isInteger(a.shadow)&&a.shadow>=0&&a.shadow<=40&&colorValid(a.shadowColor)?a:null;
  }
  function photoFilter(a){const effect={none:'',mono:'grayscale(1)',sepia:'sepia(1)',warm:'sepia(.3) saturate(1.3)',cool:'hue-rotate(15deg) saturate(.85)',vivid:'saturate(1.4) contrast(1.1)',fade:'contrast(.8) saturate(.8)',noir:'grayscale(1) contrast(1.45) brightness(.92)',vintage:'sepia(.55) contrast(.9) saturate(.8)',dramatic:'contrast(1.4) saturate(1.15) brightness(.95)'}[a.effect]||'';return [effect,'brightness('+a.brightness+'%)','contrast('+a.contrast+'%)','saturate('+a.saturation+'%)'].filter(Boolean).join(' ');}
  const CREATIVE_TEMPLATES=Object.freeze({"editorial":{"theme":"solid","background":"#f4f1e9","background2":"#e2ded1","layout":"hero-bottom","ratio":"A4","shape":"rectangle","frameColor":"#373d45","frameWidth":2,"fit":"contain","gap":22,"margin":36,"radius":0},"filmstrip":{"theme":"solid","background":"#15171c","background2":"#373b45","layout":"horizontal","ratio":"21:9","shape":"rectangle","frameColor":"#d1d6df","frameWidth":3,"fit":"cover","gap":16,"margin":36,"radius":0},"portfolioContact":{"theme":"solid","background":"#e7e9ed","background2":"#ffffff","layout":"contact","ratio":"A3 ↔","shape":"rectangle","frameColor":"#384457","frameWidth":2,"fit":"contain","gap":18,"margin":28,"radius":0},"geometricGallery":{"theme":"radial","background":"#192a42","background2":"#7650a1","layout":"staggered","ratio":"4:5","shape":"hexagon","frameColor":"#d9c8ff","frameWidth":5,"fit":"cover","gap":10,"margin":24,"radius":0}});
  const TEMPLATES=Object.freeze({
    wedding:{theme:'pastel',background:'#fff4ed',background2:'#e7b6ac',layout:'hero-left',ratio:'4:5',shape:'heart',frameColor:'#fff8eb',frameWidth:6},
    birthday:{theme:'dots',background:'#fae4a4',background2:'#e889a9',layout:'mosaic',ratio:'1:1',shape:'circle',frameColor:'#ffffff',frameWidth:5},
    christmas:{theme:'forest',background:'#183f32',background2:'#bd2234',layout:'grid',ratio:'4:5',shape:'star',frameColor:'#ffd166',frameWidth:6},
    travel:{theme:'ocean',background:'#0b365e',background2:'#4fc3dc',layout:'hero-top',ratio:'16:9',shape:'rectangle',frameColor:'#ffffff',frameWidth:6},
    scrapbook:{theme:'vintage',background:'#f5e6ca',background2:'#ae7951',layout:'mosaic',ratio:'4:3',shape:'rectangle',frameColor:'#fff4dc',frameWidth:9},
    minimal:{theme:'solid',background:'#ffffff',background2:'#eeeeee',layout:'grid',ratio:'1:1',shape:'rectangle',frameColor:'#222222',frameWidth:1},
    ...CREATIVE_TEMPLATES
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
  function applyEdges(d,a){return {x:d.x+(a.edgeL??0),y:d.y+(a.edgeT??0),w:Math.max(1,d.w-(a.edgeL??0)+(a.edgeR??0)),h:Math.max(1,d.h-(a.edgeT??0)+(a.edgeB??0))};}
  // The boundary under the pointer: the photos that end on it and the photos that start after the gap.
  function findDivider(slots,gap,point,tolerance){
    for(const [axis,pos,len,cross,span] of [['x','x','w','y','h'],['y','y','h','x','w']]){
      for(const d of slots){
        const line=d[pos]+d[len];
        if(Math.abs(point[axis]-line-gap/2)>gap/2+tolerance||point[cross]<d[cross]||point[cross]>d[cross]+d[span])continue;
        const before=[],after=[];
        slots.forEach((s,i)=>{if(Math.abs(s[pos]+s[len]-line)<=2)before.push(i);else if(Math.abs(s[pos]-line-gap)<=2)after.push(i);});
        if(after.length)return {axis,line:line+gap/2,before,after};
      }
    }
    return null;
  }
  function moveDivider(cells,slots,divider,delta){
    if(!divider||!Number.isFinite(delta)||cells.length!==slots.length)return null;
    const len=divider.axis==='x'?'w':'h',[end,start]=divider.axis==='x'?['edgeR','edgeL']:['edgeB','edgeT'];
    const low=-Math.max(0,Math.min(...divider.before.map(i=>slots[i][len]-MIN_SLOT))),high=Math.max(0,Math.min(...divider.after.map(i=>slots[i][len]-MIN_SLOT)));
    const d=Math.round(Math.max(low,Math.min(high,delta)));if(!d)return null;
    return cells.map((c,i)=>divider.before.includes(i)?{...c,[end]:(c[end]??0)+d}:divider.after.includes(i)?{...c,[start]:(c[start]??0)+d}:{...c});
  }
  // Automatic arrangement. Returns order[place]=index of the photo that goes there, or null when nothing is known.
  // facts: capture date as 'YYYY:MM:DD HH:MM:SS', width/height, and average colour as hue (0-360), saturation and light (0-1).
  const ARRANGE=['dateOld','dateNew','fit','color','similar','light'];
  function arrange(mode,paths,facts,slots){
    if(!ARRANGE.includes(mode)||!Array.isArray(paths)||!Array.isArray(slots)||paths.length!==slots.length)return null;
    const f=paths.map(p=>facts.get(p));if(f.some(v=>!v))return null;
    const index=paths.map((_,i)=>i),by=key=>index.slice().sort((a,b)=>{const x=key(f[a]),y=key(f[b]);return x<y?-1:x>y?1:a-b;});
    if(mode==='dateOld')return by(v=>v.date||'9999');
    if(mode==='dateNew')return by(v=>v.date||'').reverse();
    if(mode==='light')return by(v=>-v.light);
    if(mode==='color')return by(v=>v.saturation<.15?1000-v.light:v.hue);
    const distance=(a,b)=>{const hue=Math.abs(a.hue-b.hue),turn=Math.min(hue,360-hue)/180;return turn*Math.min(a.saturation,b.saturation)*2+Math.abs(a.light-b.light)+Math.abs(a.saturation-b.saturation)/2;};
    if(mode==='similar'){
      const left=by(v=>-v.light),order=[left.shift()];
      while(left.length){const last=f[order[order.length-1]];let best=0;for(let i=1;i<left.length;i++)if(distance(f[left[i]],last)<distance(f[left[best]],last))best=i;order.push(...left.splice(best,1));}
      return order;
    }
    // fit: the assignment of photos to places that crops the least, over all of them (at most 12, so every subset is tried)
    const n=paths.length,cost=(photo,place)=>Math.abs(Math.log((f[photo].width/f[photo].height)/(slots[place].w/slots[place].h)));
    const best=new Array(1<<n).fill(Infinity),pick=new Array(1<<n);best[0]=0;
    for(let used=0;used<(1<<n);used++){
      if(best[used]===Infinity)continue;let place=0;for(let bits=used;bits;bits&=bits-1)place++;
      for(let i=0;i<n;i++){if(used&(1<<i))continue;const next=used|(1<<i),total=best[used]+cost(i,place)+(i===place?0:1e-9);if(total<best[next]){best[next]=total;pick[next]=i;}}
    }
    const order=new Array(n);for(let used=(1<<n)-1,place=n-1;place>=0;place--){order[place]=pick[used];used&=~(1<<pick[used]);}
    return order;
  }
  function colourFacts(data){
    let r=0,g=0,b=0;const n=data.length/4;for(let i=0;i<data.length;i+=4){r+=data[i];g+=data[i+1];b+=data[i+2];}r/=n*255;g/=n*255;b/=n*255;
    const max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min;
    let hue=0;if(d)hue=max===r?((g-b)/d+6)%6:max===g?(b-r)/d+2:(r-g)/d+4;
    return {hue:hue*60,saturation:max?d/max:0,light:(r*.299+g*.587+b*.114)};
  }
  function stamp(captured,created){
    if(typeof captured==='string'&&captured)return captured;
    const t=new Date(created);if(!Number.isFinite(created)||Number.isNaN(t.getTime()))return '';
    const two=v=>String(v).padStart(2,'0');return t.getFullYear()+':'+two(t.getMonth()+1)+':'+two(t.getDate())+' '+two(t.getHours())+':'+two(t.getMinutes())+':'+two(t.getSeconds());
  }
  const flatSlots=cells=>cells.map(c=>({...c,edgeL:0,edgeT:0,edgeR:0,edgeB:0}));
  function positionCell(slot,a,cfg){
    const d=applyEdges(slot,a),w=d.w*(a.scale??100)/100,h=d.h*(a.scale??100)/100;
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
    const decorations=ornaments(raw.decorations),texts=textItems(raw.texts),backgroundPath=raw.backgroundPath??'',backgroundOpacity=raw.backgroundOpacity??100,backgroundBlur=raw.backgroundBlur??0;if(!Number.isInteger(backgroundBlur)||backgroundBlur<0||backgroundBlur>40)return null;if(!texts||typeof backgroundPath!=='string'||backgroundPath.length>4096||/[\u0000-\u001f\u007f]/.test(backgroundPath)||!Number.isInteger(backgroundOpacity)||backgroundOpacity<0||backgroundOpacity>100||!THEMES.includes(theme)||!colorValid(background2)||!textValid(subtitle,120)||!titleStyle||!subtitleStyle||!decorations)return null;
    return {...c,theme,background2,subtitle,titleStyle,subtitleStyle,decorations,texts,backgroundPath,backgroundOpacity,backgroundBlur,title:raw.title??'',ink:(raw.ink??'#ffffff').toLowerCase(),frameColor:(raw.frameColor??'#ffffff').toLowerCase(),frameWidth:raw.frameWidth??0,textSize:raw.textSize??36};
  }
  function exportSpec(edge,format,quality,ratio){
    if(![1600,2400,3200,4096].includes(edge)||!['png','jpeg','webp','pdf'].includes(format)||!Number.isInteger(quality)||quality<50||quality>100||!Object.hasOwn(RATIOS,ratio))return null;
    const [a,b]=RATIOS[ratio],scale=edge/Math.max(a,b);
    return {w:Math.round(a*scale),h:Math.round(b*scale),edge,format,quality};
  }
  // Geometry uses the same content box and fit function as the print preview.
  // PPI describes the nominal exported raster, not source-photo detail.
  function printSummary(out,layout){
    if(!out||!layout||![out.w,out.h].every(Number.isSafeInteger)||out.w<1||out.h<1||out.w>MAX_OUTPUT_EDGE||out.h>MAX_OUTPUT_EDGE)return null;
    const placement=fit(out.w,out.h,{x:layout.margin,y:layout.margin,w:layout.contentWidth,h:layout.contentHeight},layout.fit);
    if(!placement)return null;
    const [, ,sw,sh, , ,w,h]=placement;
    return {pixels:[out.w,out.h],paper:[layout.width,layout.height],content:[layout.contentWidth,layout.contentHeight],
      placed:[Math.round(w*10)/10,Math.round(h*10)/10],
      ppi:Math.floor(Math.min(sw/w,sh/h)*25.4),
      cropPercent:Math.round(Math.max(0,Math.min(1,1-sw*sh/(out.w*out.h)))*1000)/10};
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
  // Contact sheets share the grid and fit engine, but reserve a distinct
  // caption band. Never put a filename over the image or expose its path.
  function contactCaption(row){
    if(typeof row?.caption==='string'&&row.caption.trim())return textValid(row.caption,100)?row.caption:'';
    const name=typeof row?.path==='string'?row.path.split(/[\\/]/).at(-1).replace(/[\u0000-\u001f\u007f]/g,'').trim():'';
    if(name.length<=100)return name;
    let out='';for(const ch of name){if(out.length+ch.length>99)break;out+=ch;}return out+'…';
  }
  function contactSplit(cell,textSize){
    if(!cell||![cell.x,cell.y,cell.w,cell.h,textSize].every(Number.isFinite)||cell.w<12||cell.h<24||textSize<=0)return null;
    const h=Math.min(Math.floor(cell.h/3),Math.max(8,Math.ceil(textSize*1.6)));
    return {image:{...cell,h:cell.h-h},label:{x:cell.x,y:cell.y+cell.h-h,w:cell.w,h}};
  }
  function drawContactCell(ctx,image,cell,cfg,row){
    const split=contactSplit(cell,cfg.textSize);
    if(!split){drawCell(ctx,image,cell,cfg.fit,cfg.radius,row);drawDecor(ctx,cell,cfg,'',row);return;}
    drawCell(ctx,image,split.image,cfg.fit,cfg.radius,row);drawDecor(ctx,split.image,cfg,'',row);
    const d=split.label;drawText(ctx,contactCaption(row),d.x,d.y,d.w,d.h,{...cfg,ink:'#ffffff'});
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
    // the divider sizes belong to the place, not to the photo that moves
    for(const n of [i,op.target])for(const k of EDGES)next[n][k]=cells[n][k]??0;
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
  }else if(op.type==='shuffle'){
    const order=op.order;
    if(!Array.isArray(order)||order.length!==next.length||new Set(order).size!==next.length||!order.every(n=>Number.isInteger(n)&&n>=0&&n<next.length))return null;
    order.forEach((from,to)=>{next[to]={...cells[from]};for(const k of EDGES)next[to][k]=cells[to][k]??0;});
  }else if(op.type==='scatter'){
    if(!Array.isArray(op.jitter)||op.jitter.length!==next.length)return null;
    for(let n=0;n<next.length;n++){const a=appearance({...next[n],angle:op.jitter[n].angle,offsetX:op.jitter[n].offsetX,offsetY:op.jitter[n].offsetY});if(!a)return null;next[n]={...next[n],...a};}
  }else if(op.type==='resetSizes'){
    for(let n=0;n<next.length;n++)next[n]={...next[n],edgeL:0,edgeT:0,edgeR:0,edgeB:0,scale:100,offsetX:0,offsetY:0,angle:0,z:0};
  }else if(op.type==='add'){
    if(!Array.isArray(op.paths)||!op.paths.length||next.length+op.paths.length>MAX_IMAGES||!op.paths.every(p=>typeof p==='string'&&allowed.includes(p)))return null;
    next.push(...op.paths.map(newCell));
  }else if(op.type==='appearance'){
    const a=appearance(op.appearance);if(!a)return null;next[i]={...next[i],...a};
  }else if(op.type==='lookAll'||op.type==='resetLookAll'){
    const a=appearance(op.type==='resetLookAll'?{}:next[i]);if(!a||!next.every(c=>allowed.includes(c.path)))return null;
    const look={effect:a.effect,brightness:a.brightness,contrast:a.contrast,saturation:a.saturation};
    for(let n=0;n<next.length;n++)next[n]={...next[n],...look};
  }else if(op.type==='caption'){
    if(!textValid(op.caption,100))return null;next[i].caption=op.caption;
  }else return null;
  // a different number of photos gets a new grid, so divider sizes start over
  const result=next.length===cells.length?next:flatSlots(next);
  return JSON.stringify(result)===JSON.stringify(cells)?null:result;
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
  // Overlay coordinates are scene pixels; gesture tolerances are CSS pixels.
  // Keep the relationship explicit so small previews do not trigger tiny drags.
  function previewMetrics(width,height,rect){
    if(![width,height,rect?.width,rect?.height,rect?.left,rect?.top].every(Number.isFinite)||
       width<=0||height<=0||rect.width<=0||rect.height<=0)return null;
    const sx=width/rect.width,sy=height/rect.height;
    return {sx,sy,point:(x,y)=>Number.isFinite(x)&&Number.isFinite(y)?
      {x:(x-rect.left)*sx,y:(y-rect.top)*sy}:null,
      distance:(dx,dy)=>Math.hypot(dx/sx,dy/sy)};
  }
  function mount({P,api,rows,allRows=rows,addRows,locked,visible,previous,waitThumbs,setBusy,syncActions}){
  const $=id=>document.getElementById(id),canvas=$('phCollageCanvas'),status=$('phCollageStatus');
  const ids=['Layout','Ratio','Fit','Gap','Margin','Radius','Background','Title','Ink','FrameColor','FrameWidth','TextSize','Theme','Background2','Subtitle','BackgroundPath','BackgroundOpacity','BackgroundBlur'];
  const styleFields=['Font','Size','Color','X','Y','Align','Bold','Italic','Underline','Shadow','Outline','Backdrop','Angle','Opacity','Weight','LetterSpacing','Strike','BackdropColor','OutlineColor','ShadowColor'];
  const styleIds=['Title','Subtitle'].flatMap(prefix=>styleFields.map(field=>prefix+'Style'+field));
  const appearanceIds=['Shape','Angle','Fill','Border','Opacity','FlipX','FlipY','OffsetX','OffsetY','Scale','Z','Effect','Brightness','Contrast','Saturation','Shadow','ShadowColor'];
  const ornamentIds=['OrnamentSelect','OrnamentAdd','OrnamentRemove','OrnamentUp','OrnamentDown','OrnamentShape','OrnamentFill','OrnamentX','OrnamentY','OrnamentSize','OrnamentAngle','OrnamentOpacity'];
  const ornamentFields=['Shape','Fill','X','Y','Size','Angle','Opacity'];let decorations=[],ornamentIndex=0,texts=[],textIndex=0,scene=null,gesture=null,fontLoading=false;
  const textControls=['TextSelect','TextAdd','TextRemove','TextUp','TextDown','TextValue',...styleFields.map(x=>'ExtraStyle'+x)];
  const printIds=['Paper','Orientation','PrintMargin','PrintFit'];let printerPicker=null;
  const editIds=['Cell','Zoom','PanX','PanY','Replace','ReplaceApply','InsertCell','DuplicateCell','RemoveCell','ResetFrame','LookAll','ResetLookAll','MovePrev','MoveNext','Undo','Redo','Caption','Shuffle','Scatter','ResetSizes','ReplaceFile','Size','Arrange',...appearanceIds];
  const thumbs=new Map(),facts=new Map();let pendingArrange=false;
  const emojiButtons=()=>$('phCollageStickers').querySelectorAll('button');
  let selectionPainted=false;
  let readyKey=null,history=null,sourceKey=null,active=0,controller=null,drag=null,renderedListKey=null,previewCells=[];
  let statusKey='',statusSuffix='';
  const say=(key,state,suffix='')=>{statusKey=key;statusSuffix=suffix;status.textContent=t(key)+suffix;status.dataset.state=state;};
  function syncCreativeTemplates(){for(const key of Object.keys(CREATIVE_TEMPLATES)){let o=Array.from($('phCollageTemplate').options).find(o=>o.value===key);if(!o){o=document.createElement('option');o.value=key;$('phCollageTemplate').append(o);}o.textContent=OpsisFeatureGuide.creativeRecipeLabel(key,document.documentElement.lang);}}
  syncCreativeTemplates();
  document.addEventListener('waveframe:language-changed',()=>{syncCreativeTemplates();if(statusKey)status.textContent=t(statusKey)+statusSuffix;});
  function readTypography(prefix){return Object.fromEntries(styleFields.map(field=>{const el=$('phCollage'+prefix+'Style'+field);return [field[0].toLowerCase()+field.slice(1),el.type==='checkbox'?el.checked:(el.type==='number'||field==='Weight')?el.value!==''&&el.validity.valid?Number(el.value):NaN:el.value];}));}
  function config(){const num=id=>{const el=$('phCollage'+id);return el.value!==''&&el.validity.valid?Number(el.value):NaN;};return styleOptions({layout:$('phCollageLayout').value,ratio:$('phCollageRatio').value,fit:$('phCollageFit').value,gap:num('Gap'),margin:num('Margin'),radius:num('Radius'),background:$('phCollageBackground').value,title:$('phCollageTitle').value,ink:$('phCollageInk').value,frameColor:$('phCollageFrameColor').value,frameWidth:num('FrameWidth'),textSize:num('TextSize'),theme:$('phCollageTheme').value,background2:$('phCollageBackground2').value,subtitle:$('phCollageSubtitle').value,titleStyle:readTypography('Title'),subtitleStyle:readTypography('Subtitle'),decorations,texts,backgroundPath:$('phCollageBackgroundPath').value,backgroundOpacity:num('BackgroundOpacity')});}
  function output(){return exportSpec(Number($('phCollageOutputEdge').value),$('phCollageFormat').value,Number($('phCollageQuality').value),$('phCollageRatio').value);}
  function selectionKey(){return JSON.stringify([rows().map(r=>r.path),allRows().map(r=>r.path)]);}
  function modelCurrent(){return history&&sourceKey===selectionKey();}
  function key(cfg){return cfg&&modelCurrent()?JSON.stringify([sourceKey,history.current(),cfg]):null;}
  function resetModel(){pendingArrange=true;sourceKey=selectionKey();history=cellHistory(rows().map(r=>newCell(r.path)));scene=null;active=0;renderedListKey=null;}
  function clearOverlay(){const o=$('phCollageDragPreview');o.hidden=true;o.width=0;o.height=0;selectionPainted=false;}
  function clearGesture(){gesture=null;clearOverlay();}
  function clearPaperPreview(){const c=$('phCollagePaperPreview');c.hidden=true;c.width=0;c.height=0;}
  function release(){clearGesture();readyKey=null;previewCells=[];canvas.width=0;canvas.height=0;canvas.hidden=true;clearPaperPreview();}
  // --- selection outline with resize and rotate handles, drawn over the preview (never exported) ---
  const photoMode=()=>['photo','pan','swap'].includes($('phCollageDragTarget').value);
  const metrics=()=>previewMetrics(canvas.width,canvas.height,canvas.getBoundingClientRect());
  const pixel=()=>metrics()?.sx??1;
  function handlePoints(i){
    const d=previewCells[i],cell=history.current()[i];if(!d||!cell)return null;
    const a=(cell.angle??0)*Math.PI/180,k=rotationScale(d,cell.angle??0),cx=d.x+d.w/2,cy=d.y+d.h/2,size=14*pixel(),inset=v=>Math.max(size/2,v);
    const at=(x,y)=>({x:Math.min(canvas.width-size/2,inset(cx+(Math.cos(a)*x-Math.sin(a)*y)*k)),y:Math.min(canvas.height-size/2,inset(cy+(Math.sin(a)*x+Math.cos(a)*y)*k))});
    // Turn round the middle: the rotate handle sits inside the top edge so it never leaves the picture.
    const corner=(x,y)=>{const px=cx+(Math.cos(a)*x-Math.sin(a)*y)*k,py=cy+(Math.sin(a)*x+Math.cos(a)*y)*k;return {x:Math.min(canvas.width-size/2,inset(px)),y:Math.min(canvas.height-size/2,inset(py))};};
    return {size,centre:{x:cx,y:cy},corners:[corner(-d.w/2,-d.h/2),corner(d.w/2,-d.h/2),corner(d.w/2,d.h/2),corner(-d.w/2,d.h/2)],rotate:at(0,-d.h/2+Math.min(d.h/3,size*2.2))};
  }
  function handleAt(point){
    if(!selectionPainted)return null;const h=handlePoints(active);if(!h)return null;const near=p=>Math.abs(point.x-p.x)<=h.size&&Math.abs(point.y-p.y)<=h.size;
    if(near(h.rotate))return {kind:'rotate',centre:h.centre};return h.corners.some(near)?{kind:'resize',centre:h.centre}:null;
  }
  function drawSelection(){
    if(gesture)return;
    if(!metrics()){clearOverlay();return;}
    if(!readyKey||locked()||!modelCurrent()||readyKey!==key(config())||$('phCollageDragTarget').value!=='photo'){clearOverlay();return;}
    const h=handlePoints(active);if(!h){clearOverlay();return;}
    const overlay=$('phCollageDragPreview');overlay.hidden=false;overlay.width=canvas.width;overlay.height=canvas.height;const g=overlay.getContext('2d'),line=2*pixel();
    const trace=()=>{g.beginPath();h.corners.forEach((p,n)=>n?g.lineTo(p.x,p.y):g.moveTo(p.x,p.y));g.closePath();};
    g.lineJoin='round';g.lineWidth=line*2;g.strokeStyle='rgba(0,0,0,.55)';trace();g.stroke();g.lineWidth=line;g.strokeStyle='#ffbd45';trace();g.stroke();
    g.fillStyle='#ffbd45';g.strokeStyle='#1a1200';g.lineWidth=line/2;
    for(const p of h.corners){g.fillRect(p.x-h.size/2,p.y-h.size/2,h.size,h.size);g.strokeRect(p.x-h.size/2,p.y-h.size/2,h.size,h.size);}
    g.beginPath();g.arc(h.rotate.x,h.rotate.y,h.size*.62,0,Math.PI*2);g.fill();g.stroke();g.beginPath();g.arc(h.rotate.x,h.rotate.y,h.size*.3,-.4,Math.PI*1.4);g.stroke();
    selectionPainted=true;
  }
  function slotRects(cells,cfg){const base=tiles(cells.length,cfg.w,cfg.h,cfg.layout,cfg.gap,cfg.margin);return base&&base.map((d,i)=>applyEdges(d,cells[i]));}
  function dividerAt(point){if(!photoMode()||!modelCurrent())return null;const cfg=config(),slots=cfg&&slotRects(history.current(),cfg);return slots?findDivider(slots,cfg.gap,point,5*pixel()):null;}
  function labels(){return new Map(allRows().map(r=>[r.path,r.name]));}
  function renderEditor(cells,busy){
    const select=$('phCollageCell'),replace=$('phCollageReplace'),list=$('phCollageOrder'),names=labels(),current=cells[active];
    const lk=JSON.stringify([cells.map(c=>c.path),[...names],cells.map(c=>thumbs.has(c.path))]);
    const rebuilt=lk!==renderedListKey;
    if(rebuilt){
      renderedListKey=lk;select.replaceChildren();replace.replaceChildren();list.replaceChildren();
      for(const [i,c] of cells.entries()){
        const o=document.createElement('option');o.value=String(i);o.textContent=(i+1)+'. '+(names.get(c.path)||'');select.append(o);
        const b=document.createElement('button');b.type='button';b.className='small-btn opsis-ui6-tile';b.dataset.cell=String(i);b.title=o.textContent;
        const small=thumbs.get(c.path);if(small){const picture=document.createElement('canvas');picture.width=picture.height=96;picture.setAttribute('aria-hidden','true');picture.getContext('2d').drawImage(small,0,0);b.append(picture);}
        const label=document.createElement('span');label.textContent=o.textContent;b.append(label);list.append(b);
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
    $('phCollageSize').value=String(current.scale??100);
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
    $('phCollageResetSizes').disabled=!enabled||!editCells(cells,{type:'resetSizes',index:active},[...names.keys()]);
  }
  function syncOrnaments(busy){const select=$('phCollageOrnamentSelect');if(select.options.length!==decorations.length){select.replaceChildren();decorations.forEach((v,i)=>{const o=document.createElement('option');o.value=String(i);o.textContent=String(i+1);select.append(o);});}ornamentIndex=Math.max(0,Math.min(ornamentIndex,decorations.length-1));select.value=String(ornamentIndex);const v=decorations[ornamentIndex];for(const id of ornamentIds)$('phCollage'+id).disabled=busy||!v;$('phCollageOrnamentAdd').disabled=busy||decorations.length>=8;$('phCollageOrnamentUp').disabled=busy||!v||ornamentIndex===0;$('phCollageOrnamentDown').disabled=busy||!v||ornamentIndex===decorations.length-1;if(v)for(const field of ornamentFields)$('phCollageOrnament'+field).value=String(v[field[0].toLowerCase()+field.slice(1)]);}
  function syncTexts(busy){const select=$('phCollageTextSelect');if(select.options.length!==texts.length){select.replaceChildren();texts.forEach((v,i)=>{const o=document.createElement('option');o.value=String(i);o.textContent=String(i+1);select.append(o);});}textIndex=Math.max(0,Math.min(textIndex,texts.length-1));select.value=String(textIndex);const v=texts[textIndex];for(const id of textControls)$('phCollage'+id).disabled=busy||!v;$('phCollageTextAdd').disabled=busy||texts.length>=8;$('phCollageTextUp').disabled=busy||!v||textIndex===0;$('phCollageTextDown').disabled=busy||!v||textIndex===texts.length-1;if(v){$('phCollageTextValue').value=v.text;writeTypography('Extra',v.style);}}
  function writeTypography(prefix,style){for(const field of styleFields){const el=$('phCollage'+prefix+'Style'+field),v=style[field[0].toLowerCase()+field.slice(1)];if(el.type==='checkbox')el.checked=v;else el.value=String(v);}}
  function syncBackground(){const el=$('phCollageBackgroundPath'),names=labels(),current=el.value,k=JSON.stringify([...names]);if(el.dataset.key===k)return;el.dataset.key=k;el.replaceChildren();const blank=document.createElement('option');blank.value='';blank.textContent='—';el.append(blank);for(const [path,name] of names){const o=document.createElement('option');o.value=path;o.textContent=name;el.append(o);}el.value=names.has(current)?current:'';}
  function snapshot(){return modelCurrent()?{config:config(),cells:history.current(),output:output(),print:printOptions()}:null;}
  function restoreScene(v){history=cellHistory(v.cells);active=Math.min(active,v.cells.length-1);decorations=v.config.decorations;texts=v.config.texts;for(const id of ids){const k=id[0].toLowerCase()+id.slice(1);$('phCollage'+id).value=String(v.config[k]);}writeTypography('Title',v.config.titleStyle);writeTypography('Subtitle',v.config.subtitleStyle);$('phCollageOutputEdge').value=String(v.output.edge);$('phCollageFormat').value=v.output.format;$('phCollageQuality').value=String(v.output.quality);$('phCollagePaper').value=v.print.paper;$('phCollageOrientation').value=v.print.orientation;$('phCollagePrintMargin').value=String(v.print.margin);$('phCollagePrintFit').value=v.print.fit;renderedListKey=null;}
  function recordScene(){const v=snapshot();if(!v?.config||!v.output||!v.print)return;if(!scene)scene=sceneHistory(v);else scene.push(v);}
  function sync(){syncBackground();
    const contact=OpsisFeatureGuide.contactSheetUi(WaveframeBackup.readPreference(localStorage,'waveframe.lang','el'));
    $('phCollageContactOption').textContent=contact.title;$('phCollageContactHint').textContent=contact.hint;$('phCollageContactHint').hidden=$('phCollageLayout').value!=='contact';
    const selected=rows(),count=modelCurrent()?history.current().length:selected.length,busy=locked(),cfg=config(),valid=cfg&&tiles(count,cfg.w,cfg.h,cfg.layout,cfg.gap,cfg.margin),out=output();
    const current=!!readyKey&&readyKey===key(cfg);
    syncPrintSummary(out);
    $('phCollageBuild').disabled=busy||!valid;$('phCollageSave').disabled=busy||!current||!out;
    $('phCollageProjectSave').disabled=busy||!modelCurrent()||!valid||!out;$('phCollageProjectOpen').disabled=busy||!allRows().length;
    for(const id of ['OutputEdge','Format','Quality'])$('phCollage'+id).disabled=busy;
    $('phCollageQuality').disabled=busy||out?.format==='png';
    $('phCollageClear').disabled=busy||(!history&&!readyKey);$('phCollageCancel').disabled=!controller||controller.signal.aborted;
    for(const id of [...ids,...styleIds,...printIds])$('phCollage'+id).disabled=busy;
    printerPicker?.sync();$('phCollagePrintPreview').disabled=busy||!current;$('phCollagePrint').disabled=busy||!current||!printerPicker?.available();
    if(!current)clearPaperPreview();
    status.dataset.count=String(count);$('phCollageCount').textContent=count+' / '+MAX_IMAGES;
    renderEditor(modelCurrent()?history.current():[],busy);syncOrnaments(busy);syncTexts(busy);$('phCollageDragTarget').disabled=busy||!current;$('phCollageFontsLoad').disabled=busy||fontLoading;$('phCollageTemplate').disabled=busy;$('phCollageTemplateApply').disabled=busy||!modelCurrent();
    $('phCollageAdd').disabled=busy||(modelCurrent()&&count>=MAX_IMAGES);for(const b of emojiButtons())b.disabled=busy||texts.length>=8;
    if(!modelCurrent())for(const id of ['Shuffle','Scatter','ResetSizes','ReplaceFile','Size','DuplicateCell','RemoveCell','MovePrev','MoveNext'])$('phCollage'+id).disabled=true;
    $('phCollageArrange').disabled=busy;
    if(!busy&&readyKey&&!current&&status.dataset.state!=='error')say('collage.stale','stale');
    if(!busy&&current&&status.dataset.state==='stale')say('collage.ready','ready');
    drawSelection();
  }
  function clear(){if(locked())return;release();thumbs.clear();facts.clear();history=null;sourceKey=null;active=0;drag=null;decorations=[];ornamentIndex=0;texts=[];textIndex=0;scene=null;gesture=null;statusKey='';statusSuffix='';status.textContent='';status.dataset.state='empty';sync();}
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
    if(cfg.backgroundPath){if(!allRows().some(r=>r.path===cfg.backgroundPath))throw Error('background-grant');await withImage(cfg.backgroundPath,size,current,image=>{ctx.save();try{ctx.globalAlpha=cfg.backgroundOpacity/100;const blur=cfg.backgroundBlur,pad=blur*2;if(blur)ctx.filter='blur('+(blur*size.w/cfg.w)+'px)';ctx.drawImage(image,...fit(image.width,image.height,{x:-pad,y:-pad,w:cfg.w+2*pad,h:cfg.h+2*pad},'cover'));}finally{ctx.restore();}});}
    for(const i of order){const row=selected[i];
      if(!current())throw Error('changed');
      const r=await api.photoRead(row.path);
      if(!current()||!r||r.error||!(r.bytes instanceof ArrayBuffer))throw Error('read');
      const bytes=r.bytes.byteLength,header=P.headerSize(new Uint8Array(r.bytes,0,Math.min(bytes,1024*1024)));
      if(!header||!permitted(header.width,header.height,bytes,size.w*size.h))throw Error('budget');
      let image=null;try{
        image=await createImageBitmap(new Blob([r.bytes]),{imageOrientation:'from-image'});
        if(!current()||!permitted(image.width,image.height,bytes,size.w*size.h))throw Error('budget');
        ctx.save();try{rotateCell(ctx,cells[i],row.angle??0);ctx.globalAlpha=(row.opacity??100)/100;if(row.shadow){ctx.save();try{ctx.shadowBlur=row.shadow;ctx.shadowOffsetX=row.shadow/3;ctx.shadowOffsetY=row.shadow/3;ctx.shadowColor=row.shadowColor;traceShape(ctx,cells[i],row.shape,cfg.radius);ctx.fillStyle=row.fill;ctx.fill();}finally{ctx.restore();}}if(cfg.layout==='contact')drawContactCell(ctx,image,cells[i],cfg,row);else{drawCell(ctx,image,cells[i],cfg.fit,cfg.radius,row);drawDecor(ctx,cells[i],cfg,row.caption,row);}}finally{ctx.restore();}
        if(!thumbs.has(row.path)){const small=document.createElement('canvas');small.width=small.height=96;small.getContext('2d').drawImage(image,...fit(image.width,image.height,{x:0,y:0,w:96,h:96},'cover'));thumbs.set(row.path,small);
          const sample=document.createElement('canvas');sample.width=sample.height=16;const s2=sample.getContext('2d',{willReadFrequently:true});s2.drawImage(small,0,0,16,16);
          facts.set(row.path,{width:image.width,height:image.height,date:stamp(r.captureDate,r.created),captured:!!r.captureDate,...colourFacts(s2.getImageData(0,0,16,16).data)});}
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
    clearGesture();readyKey=null;setBusy(true);syncActions();say('ph.processing','building');
    const scratch=document.createElement('canvas');let painted=false;
    try{
      const cells=await paint(scratch,selected,cfg,cfg,current);if(!current())throw Error('changed');
      canvas.width=cfg.w;canvas.height=cfg.h;canvas.getContext('2d').drawImage(scratch,0,0);
      canvas.hidden=false;previewCells=cells;readyKey=snapshot;if(restoreFocus&&(document.activeElement===document.body||document.activeElement===canvas))canvas.focus({preventScroll:true});say('collage.ready','ready',' · '+cfg.w+' × '+cfg.h);painted=true;
    }catch{release();if(job.signal.aborted)say('ph.exportCancelled','cancelled');else say('collage.error','error');}
    finally{scratch.width=0;scratch.height=0;controller=null;setBusy(false);syncActions();}
    if(painted&&pendingArrange){pendingArrange=false;applyArrange();}
  }
  function applyArrange(){
    const mode=$('phCollageArrange').value;if(!mode||locked()||!modelCurrent())return;
    const cells=history.current(),cfg=config(),slots=cfg&&slotRects(cells,cfg),order=slots&&arrange(mode,cells.map(c=>c.path),facts,slots);
    if(!order)return;
    const note=mode.startsWith('date')?cells.filter(c=>!facts.get(c.path)?.captured).length:0;
    $('phCollageArrangeNote').textContent=note?t('collage.arrangeNoDate').replace('{n}',String(note)):'';
    if(order.some((from,to)=>from!==to))change({type:'shuffle',index:active,order});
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
      release();history=cellHistory(data.cells);sourceKey=selectionKey();active=0;pendingArrange=false;renderedListKey=null;decorations=data.config.decorations;ornamentIndex=0;texts=data.config.texts;textIndex=0;scene=null;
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
  const gridIds=['Layout','Ratio','Margin','Gap'];
  for(const id of [...ids,...styleIds])$('phCollage'+id).addEventListener('change',()=>{if(id==='Layout'&&!locked()&&$('phCollageLayout').value==='contact')$('phCollageFit').value='contain';if(modelCurrent()&&!locked()&&visible()){if(gridIds.includes(id))history.push(flatSlots(history.current()));void build();}else sync();});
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
  function canvasPoint(e){return metrics()?.point(e.clientX,e.clientY)??null;}
  function hitCell(point){if(!point)return undefined;const model=history.current(),cfg=config(),ctx=canvas.getContext('2d'),order=previewCells.map((_,i)=>i).sort((a,b)=>(model[b].z??0)-(model[a].z??0)||b-a);return order.find(i=>hitShape(ctx,previewCells[i],model[i],cfg.radius,point));}
  function gestureLayer(target,cfg){
    if(target==='title'||target==='subtitle'){const style=cfg[target+'Style'];return cfg[target]?{target,a:style,cell:{x:cfg.w*style.x/100-style.size*2,y:cfg.h*style.y/100-style.size/2,w:style.size*4,h:style.size}}:null;}
    if(target==='text'){const v=texts[textIndex];if(!v)return null;const style=v.style;return {target,index:textIndex,a:style,cell:{x:cfg.w*style.x/100-style.size*2,y:cfg.h*style.y/100-style.size/2,w:style.size*4,h:style.size}};}
    if(target==='ornament'){const v=decorations[ornamentIndex];if(!v)return null;const s=Math.min(cfg.w,cfg.h)*v.size/100;return {target,index:ornamentIndex,a:v,cell:{x:cfg.w*v.x/100-s/2,y:cfg.h*v.y/100-s/2,w:s,h:s}};}
    return null;
  }
  canvas.addEventListener('pointerdown',e=>{if(e.button!==0||locked()||!readyKey||readyKey!==key(config()))return;const point=canvasPoint(e),target=$('phCollageDragTarget').value;if(!point)return;let layer;
    const handle=handleAt(point),divider=!handle&&!e.shiftKey&&!e.altKey?dividerAt(point):null;
    if(handle)layer={target:'photo',i:active,a:appearance(history.current()[active]),cell:previewCells[active],handle};
    else if(divider)layer={target:'divider',divider,cell:{x:0,y:0,w:canvas.width,h:canvas.height}};
    else if(photoMode()){const i=hitCell(point);if(i===undefined)return;select(i);layer={target,i,a:appearance(history.current()[i]),cell:previewCells[i]};}
    else{layer=gestureLayer(target,config());if(!layer)return;}
    gesture={...layer,id:e.pointerId,point,resize:handle?handle.kind==='resize':e.shiftKey,rotate:handle?handle.kind==='rotate':e.altKey,key:readyKey};canvas.focus({preventScroll:true});try{canvas.setPointerCapture(e.pointerId);}catch{clearGesture();return;}e.preventDefault();
  });
  const spread=(p,c)=>Math.max(1,Math.hypot(p.x-c.x,p.y-c.y)),turn=(p,c)=>Math.atan2(p.y-c.y,p.x-c.x)*180/Math.PI;
  const handleFactor=(d,q)=>spread(q,d.handle.centre)/spread(d.point,d.handle.centre);
  const handleTurn=(d,q)=>(((turn(q,d.handle.centre)-turn(d.point,d.handle.centre))%360)+540)%360-180;
  function hover(e){
    if(locked()||!readyKey||readyKey!==key(config())){canvas.style.cursor='';return;}
    const point=canvasPoint(e);if(!point){canvas.style.cursor='';return;}
    const handle=handleAt(point),divider=handle?null:dividerAt(point);
    canvas.style.cursor=handle?(handle.kind==='rotate'?'grab':'nwse-resize'):divider?(divider.axis==='x'?'col-resize':'row-resize'):'';
  }
  canvas.addEventListener('pointermove',e=>{if(!gesture){hover(e);return;}if(gesture.id!==e.pointerId)return;const q=canvasPoint(e),d=gesture.cell;if(!q)return;const dx=q.x-gesture.point.x,dy=q.y-gesture.point.y;const overlay=$('phCollageDragPreview');overlay.hidden=false;if(overlay.width!==canvas.width||overlay.height!==canvas.height){overlay.width=canvas.width;overlay.height=canvas.height;}const g=overlay.getContext('2d');g.clearRect(0,0,overlay.width,overlay.height);g.strokeStyle='#ffbd45';g.lineWidth=2*pixel();g.setLineDash([6*pixel(),4*pixel()]);if(gesture.target==='divider'){const x=gesture.divider.axis==='x',at=gesture.divider.line+(x?dx:dy);g.beginPath();g.moveTo(x?at:0,x?0:at);g.lineTo(x?at:canvas.width,x?canvas.height:at);g.stroke();return;}
    const k=gesture.resize?Math.max(.25,gesture.handle?handleFactor(gesture,q):1+dx/Math.max(1,d.w)):1,still=gesture.resize||gesture.rotate||gesture.target==='pan';g.save();try{g.translate(d.x+d.w/2+(still?0:dx),d.y+d.h/2+(still?0:dy));if(gesture.rotate)g.rotate((gesture.handle?(gesture.a.angle??0)+handleTurn(gesture,q):dx/3)*Math.PI/180);g.strokeRect(-d.w*k/2,-d.h*k/2,d.w*k,d.h*k);}finally{g.restore();}});
  function finishGesture(e,commit){const d=gesture;if(!d||d.id!==e.pointerId)return;gesture=null;clearOverlay();if(!commit||locked()||readyKey!==d.key){drawSelection();return;}const q=canvasPoint(e),m=metrics();if(!q||!m){drawSelection();return;}const dx=q.x-d.point.x,dy=q.y-d.point.y;if(m.distance(dx,dy)<3){drawSelection();return;}
    if(d.target==='divider'){const cells=history.current(),next=moveDivider(cells,slotRects(cells,config()),d.divider,d.divider.axis==='x'?dx:dy);if(next&&history.push(next))void build();else drawSelection();return;}
    if(d.target==='swap'){const j=hitCell(q);if(j!==undefined&&j!==d.i)swap(d.i,j);return;}
    if(d.target==='pan'){const cell=history.current()[d.i],clamp=v=>Math.max(-1,Math.min(1,v));change({type:'frame',index:d.i,frame:{zoom:cell.zoom,x:clamp(cell.x-dx*2/d.cell.w),y:clamp(cell.y-dy*2/d.cell.h)}},d.i);return;}
    if(d.handle){const a={...d.a};if(d.resize)a.scale=Math.max(25,Math.min(200,Math.round(a.scale*handleFactor(d,q))));else a.angle=Math.max(-180,Math.min(180,Math.round(a.angle+handleTurn(d,q))));change({type:'appearance',index:d.i,appearance:a},d.i);return;}
    applyGesture(d,dx,dy);}
  function applyGesture(d,dx,dy){const a={...d.a},clamp=(n,min,max)=>Math.max(min,Math.min(max,Math.round(n)));if(d.target==='photo'){if(d.resize)a.scale=clamp(a.scale*(1+dx/Math.max(1,d.cell.w)),25,200);else if(d.rotate)a.angle=clamp(a.angle+dx/3,-180,180);else{a.offsetX=clamp(a.offsetX+dx*100/canvas.width,-100,100);a.offsetY=clamp(a.offsetY+dy*100/canvas.height,-100,100);}change({type:'appearance',index:d.i,appearance:a},d.i);return;}
    if(d.resize)a.size=clamp(a.size*(1+dx/Math.max(1,d.cell.w)),d.target==='ornament'?5:8,d.target==='ornament'?100:160);else if(d.rotate)a.angle=clamp(a.angle+dx/3,-180,180);else{a.x=clamp(a.x+dx*100/canvas.width,0,100);a.y=clamp(a.y+dy*100/canvas.height,0,100);}
    if(d.target==='ornament'){const next=decorations.slice();next[d.index]=a;const v=ornaments(next);if(!v)return;decorations=v;}
    else if(d.target==='text'){const next=texts.slice();next[d.index]={...next[d.index],style:a};const v=textItems(next);if(!v)return;texts=v;}
    else writeTypography(d.target==='title'?'Title':'Subtitle',a);
    void build();
  }
  canvas.addEventListener('pointerup',e=>finishGesture(e,true));canvas.addEventListener('pointercancel',e=>finishGesture(e,false));canvas.addEventListener('lostpointercapture',e=>finishGesture(e,false));
  canvas.addEventListener('click',e=>{if(!photoMode()||locked()||!readyKey||readyKey!==key(config()))return;const i=hitCell(canvasPoint(e));if(i!==undefined)select(i);});
  canvas.addEventListener('keydown',e=>{
    if(locked()||!readyKey||readyKey!==key(config()))return;
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();$('phCollage'+(e.shiftKey?'Redo':'Undo')).click();return;}
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Delete','Backspace'].includes(e.key)||e.ctrlKey||e.metaKey)return;
    if((e.key==='Delete'||e.key==='Backspace')&&photoMode()){e.preventDefault();$('phCollageRemoveCell').click();return;}
    const cfg=config(),target=photoMode()?'photo':$('phCollageDragTarget').value,layer=target==='photo'?{target,i:active,a:appearance(history.current()[active]),cell:previewCells[active]}:gestureLayer(target,cfg);
    if(!layer?.cell)return;e.preventDefault();
    const dx=e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0,dy=e.key==='ArrowUp'?-1:e.key==='ArrowDown'?1:0,sign=dx||dy;
    applyGesture({...layer,resize:e.shiftKey,rotate:e.altKey},e.altKey?sign*15:e.shiftKey?sign*layer.cell.w*.05:dx*cfg.w*.01,dy*cfg.h*.01);
  });
  // Mouse wheel over the selected photo: zoom the picture inside its frame; with Ctrl, the size of the photo itself.
  let wheelSteps=0,wheelTimer=0;
  canvas.addEventListener('wheel',e=>{
    if(locked()||!photoMode()||!readyKey||readyKey!==key(config())||hitCell(canvasPoint(e))!==active)return;
    e.preventDefault();wheelSteps+=e.deltaY<0?1:-1;const size=e.ctrlKey,i=active;clearTimeout(wheelTimer);
    wheelTimer=setTimeout(()=>{const steps=wheelSteps;wheelSteps=0;if(locked()||!modelCurrent()||active!==i||!steps)return;const cell=history.current()[i];
      if(size){const a=appearance(cell);a.scale=Math.max(25,Math.min(200,a.scale+steps*5));change({type:'appearance',index:i,appearance:a},i);}
      else change({type:'frame',index:i,frame:{zoom:Math.max(1,Math.min(4,cell.zoom+steps*.1)),x:cell.x,y:cell.y}},i);},160);
  },{passive:false});
  $('phCollageDragTarget').addEventListener('change',sync);
  const refreshSelection=()=>{if(visible())drawSelection();};
  // This surface is mounted once by Photo Studio. Observe the actual canvas
  // so resizing a dock or opening a settings panel updates the existing overlay.
  if(typeof window.ResizeObserver==='function')new window.ResizeObserver(refreshSelection).observe(canvas);
  window.addEventListener('resize',refreshSelection);
  // Photos from disk: added to the gallery without rebuilding it, so the collage keeps its edits.
  async function pickPhotos(){
    setBusy(true);syncActions();
    try{const result=await api.photoGalleryPick('add');return result?.rows?.length?addRows(result.rows):null;}
    catch{say('ph.cantOpen','error');return null;}
    finally{setBusy(false);syncActions();}
  }
  async function addPhotos(){
    if(locked()||!visible())return;const had=modelCurrent()?history.current():null;
    const paths=await pickPhotos();if(!paths){if(had){sourceKey=selectionKey();}sync();return;}
    if(had){
      pendingArrange=true;sourceKey=selectionKey();const known=new Set(had.map(c=>c.path)),room=MAX_IMAGES-had.length;
      const fresh=paths.filter(p=>!known.has(p)),next=editCells(had,{type:'add',index:0,paths:(fresh.length?fresh:paths).slice(0,room)},allRows().map(r=>r.path));
      const cfg=config();if(next&&cfg&&tiles(next.length,cfg.w,cfg.h,cfg.layout,cfg.gap,cfg.margin)&&history.push(next)){active=had.length;void build();return;}
      sync();return;
    }
    if(rows().length>=2&&rows().length<=MAX_IMAGES)void build();else sync();
  }
  async function replaceFromDisk(){
    if(locked()||!visible()||!modelCurrent())return;const i=active;
    const paths=await pickPhotos();sourceKey=selectionKey();if(!paths){sync();return;}
    active=i;change({type:'replace',index:i,path:paths[0]},i);sync();
  }
  $('phCollageArrange').addEventListener('change',applyArrange);
  $('phCollageAdd').addEventListener('click',()=>void addPhotos());
  $('phCollageReplaceFile').addEventListener('click',()=>void replaceFromDisk());
  $('phCollageSize').addEventListener('change',()=>{if(locked()||!modelCurrent())return;const a=appearance(history.current()[active]);a.scale=Number($('phCollageSize').value);change({type:'appearance',index:active,appearance:a});});
  $('phCollageShuffle').addEventListener('click',()=>{if(locked()||!modelCurrent())return;const n=history.current().length,order=Array.from({length:n},(_,i)=>i);do{for(let i=n-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[order[i],order[j]]=[order[j],order[i]];}}while(order.every((v,i)=>v===i));change({type:'shuffle',index:active,order});});
  $('phCollageScatter').addEventListener('click',()=>{if(locked()||!modelCurrent())return;const random=max=>Math.round((Math.random()*2-1)*max);change({type:'scatter',index:active,jitter:history.current().map(()=>({angle:random(12),offsetX:random(3),offsetY:random(3)}))});});
  $('phCollageResetSizes').addEventListener('click',()=>change({type:'resetSizes',index:active}));
  $('phCollageStickers').addEventListener('click',e=>{
    const b=e.target.closest?.('button[data-sticker]');if(!b||locked()||texts.length>=8)return;
    texts=[...texts,{text:b.dataset.sticker,style:typography({size:160,x:50,y:50,backdrop:false})}];textIndex=texts.length-1;$('phCollageDragTarget').value='text';refreshOrnaments();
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
  $('phCollageTemplateApply').addEventListener('click',()=>{if(locked()||!modelCurrent())return;const preset=TEMPLATES[$('phCollageTemplate').value];if(!preset)return;for(const [k,v] of Object.entries(preset)){const el=$('phCollage'+k[0].toUpperCase()+k.slice(1));if(el)el.value=String(v);}history.push(flatSlots(history.current()).map((c,i)=>({...c,shape:preset.shape,angle:$('phCollageTemplate').value==='scrapbook'?(i%2?7:-7):0})));void build();});
  $('phCollageTextSelect').addEventListener('change',()=>{if(!locked()){textIndex=Number($('phCollageTextSelect').value);sync();}});
  $('phCollageTextAdd').addEventListener('click',()=>{if(locked()||texts.length>=8)return;texts=[...texts,{text:t('ph.watermarkText'),style:typography({y:50})}];textIndex=texts.length-1;refreshOrnaments();});
  $('phCollageTextRemove').addEventListener('click',()=>{if(locked()||!texts[textIndex])return;texts=texts.filter((_,i)=>i!==textIndex);refreshOrnaments();});
  for(const [id,delta] of [['Up',-1],['Down',1]])$('phCollageText'+id).addEventListener('click',()=>{const j=textIndex+delta;if(locked()||j<0||j>=texts.length)return;const next=texts.slice();[next[j],next[textIndex]]=[next[textIndex],next[j]];texts=next;textIndex=j;refreshOrnaments();});
  for(const id of ['TextValue',...styleFields.map(x=>'ExtraStyle'+x)])$('phCollage'+id).addEventListener('change',()=>{if(locked()||!texts[textIndex])return;const next=texts.slice();next[textIndex]={text:$('phCollageTextValue').value,style:readTypography('Extra')};const v=textItems(next);if(!v){sync();return;}texts=v;refreshOrnaments();});
  for(const id of ['OutputEdge','Format','Quality',...printIds])$('phCollage'+id).addEventListener('change',()=>{if(!locked()&&modelCurrent())recordScene();sync();});
  function printOptions(){return printSettings({paper:$('phCollagePaper').value,orientation:$('phCollageOrientation').value,margin:Number($('phCollagePrintMargin').value),fit:$('phCollagePrintFit').value});}
  let lastPrintSummary='';
  function syncPrintSummary(out){
    const lang=WaveframeBackup.readPreference(localStorage,'waveframe.lang','el'),l=OpsisFeatureGuide.collagePrintUi(lang);
    const layout=out&&P.pdfLayout(out.w,out.h,printOptions()),model=printSummary(out,layout);
    const signature=JSON.stringify([lang,model]);
    if(signature===lastPrintSummary)return;lastPrintSummary=signature;
    $('phCollagePrintInfoTitle').textContent=l.title;$('phCollagePrintInfoHint').textContent=l.hint;
    const dl=$('phCollagePrintInfo');dl.replaceChildren();dl.hidden=!model;
    if(!model)return;
    const number=new Intl.NumberFormat(lang,{maximumFractionDigits:2}),size=(v,unit)=>v.map(n=>number.format(n)).join(' × ')+' '+unit;
    for(const [label,value] of [[l.pixels,size(model.pixels,'px')],[l.paper,size(model.paper,'mm')],[l.content,size(model.content,'mm')],[l.placed,size(model.placed,'mm')],[l.ppi,number.format(model.ppi)+' PPI'],[l.crop,number.format(model.cropPercent)+'%']]){
      const cell=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');
      dt.textContent=label;dd.textContent=value;cell.append(dt,dd);dl.append(cell);
    }
  }
  function printPreview(){
    if(locked())return;
    if(!visible()||!readyKey||readyKey!==key(config())){clearPaperPreview();return;}
    const o=P.pdfLayout(canvas.width,canvas.height,printOptions());if(!o){clearPaperPreview();return;}
    if(!drawPaperPreview($('phCollagePaperPreview'),canvas,o))clearPaperPreview();
  }
  for(const id of printIds)$('phCollage'+id).addEventListener('change',()=>{if(!$('phCollagePaperPreview').hidden)printPreview();});
  $('phCollagePrintPreview').addEventListener('click',printPreview);
  printerPicker=OpsisPrintDevices.mount({prefix:'phCollage',api,labels:()=>OpsisFeatureGuide.printerUi(document.documentElement.lang),locked,onChange:()=>sync()});
  $('phCollagePrint').addEventListener('click',async()=>{
    if(locked()||!readyKey||readyKey!==key(config())||!printerPicker.available())return;
    const printJob=printerPicker.request();if(!Number.isInteger(printJob.copies)||printJob.copies<1||printJob.copies>20)return;
    let owns=false;try{
      const o=printOptions(),snapshot=readyKey,edge=Number($('phCollageOutputEdge').value),r=await encodeCurrent(edge,'pdf',92);
      if(!visible()||locked()||!readyKey||readyKey!==snapshot||readyKey!==key(config())||edge!==Number($('phCollageOutputEdge').value)||JSON.stringify(o)!==JSON.stringify(printOptions())||JSON.stringify(printJob)!==JSON.stringify(printerPicker.request())||!printerPicker.available())return;
      setBusy(true);owns=true;syncActions();
      const result=await api.collagePrint({bytes:r.bytes,options:o,...printJob,lang:document.documentElement.lang});
      if(result?.code==='no-printer')printerPicker.removed();
      say(result?.ok?'ph.batchSaved':result?.canceled?'ph.exportCancelled':'ph.saveFailed',result?.ok?'saved':result?.canceled?'cancelled':'error');
      if(result?.ok){statusKey='';statusSuffix='';status.textContent=OpsisFeatureGuide.printerUi(document.documentElement.lang).submitted;}
    }
    catch{say('collage.error','error');}finally{if(owns)setBusy(false);syncActions();}
  });
  function invalidateSources(){controller?.abort();release();thumbs.clear();facts.clear();history=null;scene=null;sourceKey=null;renderedListKey=null;active=0;drag=null;statusKey='';statusSuffix='';status.textContent='';status.dataset.state='empty';}
  document.addEventListener('waveframe:language-changed',()=>{syncPrintSummary(output());sync();});
  sync();return {sync,encodeCurrent,invalidateSources};
}
  return {previewMetrics,CREATIVE_TEMPLATES,MAX_IMAGES,MAX_EDGE,RATIOS,LAYOUTS,dimensions,tiles,grid,fit,applyEdges,findDivider,moveDivider,arrange,ARRANGE,colourFacts,stamp,EFFECTS,options,styleOptions,appearance,typography,ornaments,textItems,sceneHistory,photoFilter,TEMPLATES,positionCell,rotationScale,inversePoint,hitShape,printSettings,printSummary,drawPaperPreview,SHAPES,THEMES,exportSpec,validateProject,parseProject,PROJECT_LIMIT,MAX_OUTPUT_EDGE,validFrame,framedFit,newCell,editCells,cellHistory,contactCaption,contactSplit,drawContactCell,drawCell,mount};
});
