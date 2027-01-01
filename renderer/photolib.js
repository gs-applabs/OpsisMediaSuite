'use strict';
// Photo enhancement maths (2.3.0). Pure functions over RGBA byte arrays ({ data, width, height }), so the same code produces the live preview (on a
// downscaled copy) and the export at the original resolution, and is unit-tested in Node without a browser.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WaveframePhoto = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const LIMITS = { maxPixels: 80e6, previewEdge: 1400, maxFileBytes: 200 * 1024 * 1024, exportWorkBytes: 768 * 1024 * 1024, maxExportEdge: 16384 };
  const HSL_BANDS=Object.freeze(['Red','Yellow','Green','Cyan','Blue','Magenta']);
  const HSL_AXES=Object.freeze(['Hue','Sat','Light']);
  const HSL_RANGE=Object.fromEntries(HSL_BANDS.flatMap(b=>HSL_AXES.map(a=>['hsl'+b+a,a==='Hue'?[-180,180]:[-100,100]])));
  const HSL_ZERO=Object.fromEntries(Object.keys(HSL_RANGE).map(k=>[k,0]));
  const RANGE = {
    ...HSL_RANGE,
    exposure: [-2, 2], contrast: [-100, 100], saturation: [-100, 100], temperature: [-100, 100], tint: [-100, 100],
    highlights: [-100, 100], shadows: [-100, 100], sharpen: [0, 100], denoise: [0, 100],
    black: [0, 254], white: [1, 255], gamma: [0.2, 5], vibrance: [-100, 100], sepia: [0, 100], vignette: [0, 100], red: [-100,100], green: [-100,100], blue: [-100,100], clarity: [-100,100], straighten: [-15,15], perspectiveX: [-100,100], perspectiveY: [-100,100], hue: [-180,180], curveShadows: [-100,100], curveMidtones: [-100,100], curveHighlights: [-100,100], grain: [0,100], grainSize: [1,5], dehaze: [-100,100],
  };
  function defaults() {
    return { ...HSL_ZERO, exposure: 0, contrast: 0, saturation: 0, temperature: 0, tint: 0, highlights: 0, shadows: 0, sharpen: 0, denoise: 0, black: 0, white: 255, gamma: 1, vibrance: 0, sepia: 0, vignette: 0, red:0, green:0, blue:0, clarity:0, straighten:0, perspectiveX:0, perspectiveY:0, hue:0, curveShadows:0, curveMidtones:0, curveHighlights:0, grain:0, grainSize:1, dehaze:0, rotate: 0, flipH: false, flipV: false, crop: null, redEyes: [], watermark: null, retouch: [], masks: [], curve: null };
  }
  const num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
  function clampParams(p) {
    const d = defaults(), o = { ...d };
    for (const k of Object.keys(RANGE)) o[k] = Math.min(RANGE[k][1], Math.max(RANGE[k][0], num(p && p[k], d[k])));
    if (o.white <= o.black) o.white = Math.min(255, o.black + 1);
    o.rotate = [0, 90, 180, 270].includes(Number(p && p.rotate)) ? Number(p.rotate) : 0;
    o.flipH = !!(p && p.flipH); o.flipV = !!(p && p.flipV);
    o.redEyes=validRedEyes(p?.redEyes)?p.redEyes.map(r=>({...r})):[];
    o.watermark=normalizeWatermark(p?.watermark);
    o.retouch=validRetouch(p?.retouch)?p.retouch.map(({sx,sy,x,y,radius,mode})=>({sx,sy,x,y,radius,mode})):[];
    o.masks=validMasks(p?.masks)?p.masks.map(({x,y,radius,feather,exposure,saturation})=>({x,y,radius,feather,exposure,saturation})):[];
    o.curve=normalizeCurve(p?.curve);
    const c = p && p.crop;
    if (c && [c.x, c.y, c.w, c.h].every(Number.isFinite)) {
      const x = Math.min(0.99, Math.max(0, c.x)), y = Math.min(0.99, Math.max(0, c.y));
      o.crop = { x, y, w: Math.min(1 - x, Math.max(0.01, c.w)), h: Math.min(1 - y, Math.max(0.01, c.h)) };
    }
    return o;
  }
  // Document-local plain text only; no external fonts, image URLs or markup.
  function normalizeWatermark(v){
    if(!v||typeof v.text!=='string'||v.text.length>120||/[\u0000-\u001f\u007f]/.test(v.text))return null;
    const text=v.text.trim().normalize('NFC');
    if(!text||text.length>120||!['tl','tr','center','bl','br'].includes(v.position)||
      typeof v.size!=='number'||!Number.isFinite(v.size)||v.size<3||v.size>20||
      typeof v.opacity!=='number'||!Number.isFinite(v.opacity)||v.opacity<10||v.opacity>100||
      typeof v.color!=='string'||!/^#[0-9a-f]{6}$/i.test(v.color))return null;
    return {text,position:v.position,size:v.size,opacity:v.opacity,color:v.color.toLowerCase()};
  }
  // Existing browser Canvas text engine, identical normalized layout for
  // preview and encoder. No new pixel buffer or worker dependency.
  function drawWatermark(ctx,w,h,value){
    const v=normalizeWatermark(value);if(!v||!ctx||!validImageSize(w,h))return false;
    const edge=Math.min(w,h),pad=edge*.035,sz=edge*v.size/100;
    ctx.save();
    try{
      ctx.globalAlpha=v.opacity/100;ctx.globalCompositeOperation='source-over';
      ctx.font='600 '+sz+'px sans-serif';ctx.fillStyle=v.color;
      const center=v.position==='center',left=v.position.endsWith('l'),top=v.position.startsWith('t');
      ctx.textAlign=center?'center':left?'left':'right';
      ctx.textBaseline=center?'middle':top?'top':'bottom';
      const x=center?w/2:left?pad:w-pad,y=center?h/2:top?pad:h-pad;
      ctx.fillText(v.text,x,y,Math.max(1,w-2*pad));return true;
    }finally{ctx.restore();}
  }
  const isNeutral = (p) => JSON.stringify(clampParams(p)) === JSON.stringify(defaults());

  const smooth = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };

  // Free-form tone curve: integer control points on the 0..255 square. Both
  // input ends stay pinned; output values are free (lifted black, inversion).
  const MAX_CURVE_POINTS=16;
  const level=v=>Number.isInteger(v)&&v>=0&&v<=255;
  function validCurve(c){
    return Array.isArray(c)&&c.length>=2&&c.length<=MAX_CURVE_POINTS&&c.every((q,i)=>Array.isArray(q)&&q.length===2&&level(q[0])&&level(q[1])&&(!i||q[0]>c[i-1][0]))&&c[0][0]===0&&c[c.length-1][0]===255;
  }
  // The straight diagonal is the neutral curve and is stored as "no curve".
  function normalizeCurve(c){return validCurve(c)&&c.some(([x,y])=>x!==y)?c.map(([x,y])=>[x,y]):null;}
  // Monotone cubic interpolation (Fritsch-Carlson): passes through every point
  // and never overshoots the two points that bound a segment.
  function curveTable(c){
    const pts=validCurve(c)?c:[[0,0],[255,255]],n=pts.length,d=[],m=new Array(n);
    for(let i=0;i<n-1;i++)d.push((pts[i+1][1]-pts[i][1])/(pts[i+1][0]-pts[i][0]));
    m[0]=d[0];m[n-1]=d[n-2];
    for(let i=1;i<n-1;i++)m[i]=d[i-1]*d[i]<=0?0:(d[i-1]+d[i])/2;
    for(let i=0;i<n-1;i++){
      if(!d[i]){m[i]=m[i+1]=0;continue;}
      const a=m[i]/d[i],b=m[i+1]/d[i],h=Math.hypot(a,b);
      if(h>3){m[i]=3*a/h*d[i];m[i+1]=3*b/h*d[i];}
    }
    const out=new Float64Array(256);
    for(let x=0,i=0;x<256;x++){
      while(i<n-2&&x>pts[i+1][0])i++;
      const [x0,y0]=pts[i],[x1,y1]=pts[i+1],w=x1-x0,t=(x-x0)/w,t2=t*t,t3=t2*t;
      const y=(2*t3-3*t2+1)*y0+(t3-2*t2+t)*w*m[i]+(-2*t3+3*t2)*y1+(t3-t2)*w*m[i+1];
      out[x]=Math.min(Math.max(y0,y1),Math.max(Math.min(y0,y1),y));
    }
    return out;
  }
  // Editing rules shared by the pointer and keyboard controls. Each returns a
  // new list (or null when the change is not allowed) and never mutates input.
  const curvePoints=c=>validCurve(c)?c.map(([x,y])=>[x,y]):[[0,0],[255,255]];
  const toLevel=v=>Math.min(255,Math.max(0,Math.round(Number(v)||0)));
  function addCurvePoint(c,x,y){
    const pts=curvePoints(c),px=toLevel(x);
    if(pts.length>=MAX_CURVE_POINTS||pts.some(q=>q[0]===px))return null;
    const index=pts.findIndex(q=>q[0]>px);
    pts.splice(index,0,[px,toLevel(y)]);
    return {points:pts,index};
  }
  function moveCurvePoint(c,index,x,y){
    const pts=curvePoints(c);
    if(!Number.isInteger(index)||index<0||index>=pts.length)return null;
    const end=index===0||index===pts.length-1;
    pts[index]=[end?pts[index][0]:Math.min(pts[index+1][0]-1,Math.max(pts[index-1][0]+1,toLevel(x))),toLevel(y)];
    return pts;
  }
  function removeCurvePoint(c,index){
    const pts=curvePoints(c);
    if(!Number.isInteger(index)||index<1||index>pts.length-2)return null;
    pts.splice(index,1);
    return pts;
  }
  // One 256-entry curve for the tonal controls: levels -> gamma -> exposure -> shadows/highlights -> contrast (S-curve around the middle).
  function toneLut(p) {
    const lut = new Uint8ClampedArray(256), gain = Math.pow(2, p.exposure), c = p.contrast / 100;
    // Three bounded interior curve points. Adjacent knots remain strictly
    // ordered even at opposite extremes; black/white endpoints are fixed.
    const delta=n=>Math.max(-100,Math.min(100,Number(n)||0))*.0012;
    const points=[0,.25+delta(p.curveShadows),.5+delta(p.curveMidtones),.75+delta(p.curveHighlights),1];
    const shaped=!!(p.curveShadows||p.curveMidtones||p.curveHighlights);
    const free=normalizeCurve(p.curve),table=free&&curveTable(free);
    for (let i = 0; i < 256; i++) {
      let v = Math.min(1, Math.max(0, (i - p.black) / (p.white - p.black)));
      v = Math.pow(v, 1 / p.gamma);
      v = Math.min(1, v * gain);
      v += (p.shadows / 100) * 0.35 * (1 - smooth(0, 0.55, v)) * (1 - v) * 1.4;      // lifts / deepens the dark half
      v += (p.highlights / 100) * 0.35 * smooth(0.45, 1, v) * v;              // recovers / pushes the bright half
      v = Math.min(1, Math.max(0, v));
      if (c > 0) v = v < 0.5 ? 0.5 * Math.pow(2 * v, 1 + c * 1.2) : 1 - 0.5 * Math.pow(2 * (1 - v), 1 + c * 1.2);
      else if (c < 0) v = 0.5 + (v - 0.5) * (1 + c * 0.6);
      if(shaped){
        const x=Math.min(1,Math.max(0,v))*4,j=Math.min(3,Math.floor(x)),f=x-j;
        v=points[j]+(points[j+1]-points[j])*f;
      }
      if(table){
        const x=Math.min(1,Math.max(0,v))*255,j=Math.min(254,Math.floor(x)),f=x-j;
        v=(table[j]+(table[j+1]-table[j])*f)/255;
      }
      lut[i] = Math.round(Math.min(1, Math.max(0, v)) * 255);
    }
    return lut;
  }

  // Rotate hue on the RGB hexcone, keeping the original max/min (and thus
  // HSL lightness/saturation) unchanged. Grayscale and alpha stay unchanged.
  function rotateHue(data,degrees){
    if(!degrees)return data;
    const shift=degrees/60;
    for(let i=0;i<data.length;i+=4){
      const r=data[i],g=data[i+1],b=data[i+2],hi=Math.max(r,g,b),lo=Math.min(r,g,b),d=hi-lo;
      if(!d)continue;
      let h=hi===r?(g-b)/d:hi===g?(b-r)/d+2:(r-g)/d+4;
      h=((h+shift)%6+6)%6;
      const x=d*(1-Math.abs(h%2-1));
      let rr=0,gg=0,bb=0;
      if(h<1){rr=d;gg=x;}else if(h<2){rr=x;gg=d;}else if(h<3){gg=d;bb=x;}else if(h<4){gg=x;bb=d;}else if(h<5){rr=x;bb=d;}else{rr=d;bb=x;}
      data[i]=rr+lo;data[i+1]=gg+lo;data[i+2]=bb+lo;
    }
    return data;
  }

  // Selective HSL: six neighbouring hue centres with smooth interpolation.
  // Compute weights from the colour entering this stage (after global hue).
  // Gray pixels stay gray; alpha and the original source are never touched.
  function selectiveHsl(data,p){
    const adjustments=HSL_BANDS.map(b=>[p['hsl'+b+'Hue']/60,p['hsl'+b+'Sat']/100,p['hsl'+b+'Light']/100]);
    if(!adjustments.some(row=>row.some(Boolean)))return data;
    for(let i=0;i<data.length;i+=4){
      const r=data[i]/255,g=data[i+1]/255,b=data[i+2]/255,hi=Math.max(r,g,b),lo=Math.min(r,g,b),d=hi-lo;
      if(!d)continue;
      let h=hi===r?(g-b)/d:hi===g?(b-r)/d+2:(r-g)/d+4;
      h=(h+6)%6;
      const j=Math.floor(h),f=h-j,w=f*f*(3-2*f),a=adjustments[j],z=adjustments[(j+1)%6];
      const dh=a[0]+(z[0]-a[0])*w,ds=a[1]+(z[1]-a[1])*w,dl=a[2]+(z[2]-a[2])*w;
      if(!dh&&!ds&&!dl)continue;
      let l=(hi+lo)/2,s=d/(1-Math.abs(2*l-1));
      s=Math.max(0,Math.min(1,s+ds*(ds>0?1-s:s)));
      l=Math.max(0,Math.min(1,l+dl*(dl>0?1-l:l)));
      h=((h+dh)%6+6)%6;
      const chroma=(1-Math.abs(2*l-1))*s,x=chroma*(1-Math.abs(h%2-1)),m=l-chroma/2;
      let rr=0,gg=0,bb=0;
      if(h<1){rr=chroma;gg=x;}else if(h<2){rr=x;gg=chroma;}else if(h<3){gg=chroma;bb=x;}else if(h<4){gg=x;bb=chroma;}else if(h<5){rr=x;bb=chroma;}else{rr=chroma;bb=x;}
      data[i]=(rr+m)*255;data[i+1]=(gg+m)*255;data[i+2]=(bb+m)*255;
    }
    return data;
  }

  // Colour: white balance (warm/cool, green/magenta), then saturation around the pixel's luma.
  function applyColor(data, params) {
    const p = clampParams(params), lut = toneLut(p);
    const t = p.temperature / 100, g = p.tint / 100, sat = 1 + p.saturation / 100;
    const mr = (1 + 0.25*t + 0.06*g)*(1+p.red/200), mg=(1-0.12*g)*(1+p.green/200), mb=(1-0.25*t+0.06*g)*(1+p.blue/200);
    const neutral = t===0&&g===0&&p.saturation===0&&!p.red&&!p.green&&!p.blue;
    for (let i = 0; i < data.length; i += 4) {
      let r = lut[data[i]], gg = lut[data[i + 1]], b = lut[data[i + 2]];
      if (!neutral) {
        r *= mr; gg *= mg; b *= mb;
        const y = 0.2126 * r + 0.7152 * gg + 0.0722 * b;
        r = y + (r - y) * sat; gg = y + (gg - y) * sat; b = y + (b - y) * sat;
      }
      data[i] = r < 0 ? 0 : r > 255 ? 255 : r; data[i + 1] = gg < 0 ? 0 : gg > 255 ? 255 : gg; data[i + 2] = b < 0 ? 0 : b > 255 ? 255 : b; // Uint8ClampedArray rounds
    }
    return selectiveHsl(rotateHue(data,p.hue),p);
  }

  // Edge-preserving 3x3 smoothing: neighbours count less the more their colour differs (so edges and texture survive, flat noise is averaged).
  function denoise(img, amount) {
    if (!(amount > 0)) return img;
    const { data, width: w, height: h } = img, out = new Uint8ClampedArray(data.length), k = amount / 100;
    const sigma = 12 + 60 * k, inv = 1 / (2 * sigma * sigma);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4; let sr = 0, sg = 0, sb = 0, sw = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = Math.min(h - 1, Math.max(0, y + dy));
        for (let dx = -1; dx <= 1; dx++) {
          const xx = Math.min(w - 1, Math.max(0, x + dx)), j = (yy * w + xx) * 4;
          const dr = data[j] - data[i], dg = data[j + 1] - data[i + 1], db = data[j + 2] - data[i + 2];
          const wt = Math.exp(-(dr * dr + dg * dg + db * db) * inv);
          sr += data[j] * wt; sg += data[j + 1] * wt; sb += data[j + 2] * wt; sw += wt;
        }
      }
      out[i] = data[i] + (sr / sw - data[i]) * k; out[i + 1] = data[i + 1] + (sg / sw - data[i + 1]) * k; out[i + 2] = data[i + 2] + (sb / sw - data[i + 2]) * k; out[i + 3] = data[i + 3];
    }
    return { data: out, width: w, height: h };
  }

  // Unsharp mask (3x3 blur): original + amount * (original - blurred).
  function sharpen(img, amount) {
    if (!(amount > 0)) return img;
    const { data, width: w, height: h } = img, out = new Uint8ClampedArray(data.length), a = amount / 100 * 1.6;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) {
        let s = 0;
        for (let dy = -1; dy <= 1; dy++) { const yy = Math.min(h - 1, Math.max(0, y + dy)); for (let dx = -1; dx <= 1; dx++) s += data[(yy * w + Math.min(w - 1, Math.max(0, x + dx))) * 4 + c] * (dx === 0 && dy === 0 ? 4 : dx === 0 || dy === 0 ? 2 : 1); }
        const blur = s / 16;
        out[i + c] = data[i + c] + a * (data[i + c] - blur);
      }
      out[i + 3] = data[i + 3];
    }
    return { data: out, width: w, height: h };
  }

  // Crop (normalised rectangle of the ORIGINAL orientation), then flip, then rotate by multiples of 90 degrees.
  function cropBounds(w,h,c){
    if(!c)return {x:0,y:0,width:w,height:h};
    const x=Math.min(w-1,Math.round(c.x*w)),y=Math.min(h-1,Math.round(c.y*h));
    return {x,y,width:Math.max(1,Math.min(w-x,Math.round(c.w*w))),height:Math.max(1,Math.min(h-y,Math.round(c.h*h)))};
  }
  // Small rotation (positive = clockwise), keeping the largest same-shape rectangle without blank corners.
  function straightenSize(w, h, degrees) {
    if (!degrees) return { width: w, height: h };
    const a = Math.abs(degrees) * Math.PI / 180;
    const scale = 1 / (Math.cos(a) + Math.sin(a) * Math.max(w / h, h / w));
    return { width: Math.max(1, Math.floor(w * scale)), height: Math.max(1, Math.floor(h * scale)) };
  }
  function straighten(img, degrees) {
    if (!degrees) return img;
    const { data, width: w, height: h } = img;
    const a = degrees * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a);
    const { width: nw, height: nh } = straightenSize(w, h, degrees);
    const out = new Uint8ClampedArray(nw * nh * 4);
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
      const dx = x + 0.5 - nw / 2, dy = y + 0.5 - nh / 2;
      const sx = Math.min(w - 1, Math.max(0, cos * dx + sin * dy + w / 2 - 0.5)), sy = Math.min(h - 1, Math.max(0, -sin * dx + cos * dy + h / 2 - 0.5));
      const x0 = Math.floor(sx), y0 = Math.floor(sy), x1 = Math.min(w - 1, x0 + 1), y1 = Math.min(h - 1, y0 + 1), fx = sx - x0, fy = sy - y0;
      const d = (y * nw + x) * 4;
      for (let c = 0; c < 4; c++) {
        const top = data[(y0 * w + x0) * 4 + c] * (1 - fx) + data[(y0 * w + x1) * 4 + c] * fx;
        const bottom = data[(y1 * w + x0) * 4 + c] * (1 - fx) + data[(y1 * w + x1) * 4 + c] * fx;
        out[d + c] = top * (1 - fy) + bottom * fy;
      }
    }
    return { data: out, width: nw, height: nh };
  }
  // Upstream solver from ppop123/perspective-correction-js @ 48faa1e2cf69a36896ee2839be60aed5a864ea18, adapted only to local module scope.
  /*
MIT License

Copyright (c) 2026 LensUp contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
  */
  // Solve the 8 coefficients of a homography from 4 point pairs, src[i] -> dst[i]
  function solveHomography(src, dst) {
    const A = [], b = [];
    for (let i = 0; i < 4; i++) {
      const [x, y] = src[i], [X, Y] = dst[i];
      A.push([x, y, 1, 0, 0, 0, -X * x, -X * y]); b.push(X);
      A.push([0, 0, 0, x, y, 1, -Y * x, -Y * y]); b.push(Y);
    }
    for (let col = 0; col < 8; col++) {
      let piv = col; // partial pivoting
      for (let r = col + 1; r < 8; r++) if (Math.abs(A[r][col]) > Math.abs(A[piv][col])) piv = r;
      [A[col], A[piv]] = [A[piv], A[col]]; [b[col], b[piv]] = [b[piv], b[col]];
      const d = A[col][col];
      if (Math.abs(d) < 1e-10) return null; // e.g. three collinear corners: no solution
      for (let c = col; c < 8; c++) A[col][c] /= d;
      b[col] /= d;
      for (let r = 0; r < 8; r++) {
        if (r === col) continue;
        const f = A[r][col];
        for (let c = col; c < 8; c++) A[r][c] -= f * A[col][c];
        b[r] -= f * b[col];
      }
    }
    return b; // [a, b, c, d, e, f, g, h]
  }
  // Bounded two-axis keystone correction. Opposing edge insets remain within
  // 20% each, so all source quads are convex. Use a normalized inverse map,
  // keep dimensions fixed and interpolate premultiplied alpha to avoid halos.
  function perspective(img,px,py){
    if(!px&&!py)return img;
    const {width:w,height:h,data}=img;
    const x=Math.max(-100,Math.min(100,px))/500,y=Math.max(-100,Math.min(100,py))/500;
    const left=Math.max(0,x),right=Math.max(0,-x),top=Math.max(0,y),bottom=Math.max(0,-y);
    const quad=[[top,left],[1-top,right],[1-bottom,1-right],[bottom,1-left]];
    const H=solveHomography([[0,0],[1,0],[1,1],[0,1]],quad);
    if(!H||!H.every(Number.isFinite))throw Error('photo-perspective');
    const [a,b,c,d,e,f,g,j]=H,out=new Uint8ClampedArray(data.length);
    for(let row=0;row<h;row++)for(let col=0;col<w;col++){
      const u=(col+.5)/w,v=(row+.5)/h,den=g*u+j*v+1;
      if(!Number.isFinite(den)||Math.abs(den)<1e-8)throw Error('photo-perspective');
      const sx=Math.max(0,Math.min(w-1,((a*u+b*v+c)/den)*w-.5));
      const sy=Math.max(0,Math.min(h-1,((d*u+e*v+f)/den)*h-.5));
      const x0=Math.floor(sx),y0=Math.floor(sy),x1=Math.min(w-1,x0+1),y1=Math.min(h-1,y0+1),fx=sx-x0,fy=sy-y0;
      const i0=(y0*w+x0)*4,i1=(y0*w+x1)*4,i2=(y1*w+x0)*4,i3=(y1*w+x1)*4;
      const a0=(1-fx)*(1-fy)*data[i0+3],a1=fx*(1-fy)*data[i1+3],a2=(1-fx)*fy*data[i2+3],a3=fx*fy*data[i3+3],alpha=a0+a1+a2+a3,o=(row*w+col)*4;
      out[o+3]=alpha;
      if(alpha>0)for(let k=0;k<3;k++)out[o+k]=(data[i0+k]*a0+data[i1+k]*a1+data[i2+k]*a2+data[i3+k]*a3)/alpha;
    }
    return {width:w,height:h,data:out};
  }
  function geometry(img, params) {
    const p = clampParams(params);
    if (!p.crop && !p.flipH && !p.flipV && !p.rotate && !p.straighten && !p.perspectiveX && !p.perspectiveY) return img;
    let { data, width: w, height: h } = img;
    if (p.crop) {
      const {x:cx,y:cy,width:cw,height:ch}=cropBounds(w,h,p.crop);
      const o = new Uint8ClampedArray(cw * ch * 4);
      for (let y = 0; y < ch; y++) o.set(data.subarray(((cy + y) * w + cx) * 4, ((cy + y) * w + cx + cw) * 4), y * cw * 4);
      data = o; w = cw; h = ch;
    }
    if(p.perspectiveX||p.perspectiveY)({data,width:w,height:h}=perspective({data,width:w,height:h},p.perspectiveX,p.perspectiveY));
    if (p.straighten) ({ data, width: w, height: h } = straighten({ data, width: w, height: h }, p.straighten));
    if(!p.rotate&&!p.flipH&&!p.flipV)return {data,width:w,height:h};
    const nw = p.rotate === 90 || p.rotate === 270 ? h : w, nh = p.rotate === 90 || p.rotate === 270 ? w : h;
    const out = new Uint8ClampedArray(nw * nh * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const sx = p.flipH ? w - 1 - x : x, sy = p.flipV ? h - 1 - y : y;
      let dx, dy;
      if (p.rotate === 0) { dx = x; dy = y; } else if (p.rotate === 90) { dx = h - 1 - y; dy = x; } else if (p.rotate === 180) { dx = w - 1 - x; dy = h - 1 - y; } else { dx = y; dy = w - 1 - x; }
      const s = (sy * w + sx) * 4, d = (dy * nw + dx) * 4;
      out[d] = data[s]; out[d + 1] = data[s + 1]; out[d + 2] = data[s + 2]; out[d + 3] = data[s + 3];
    }
    return { data: out, width: nw, height: nh };
  }

  // Global neutral atmospheric veil approximation, not a depth map.
  // Estimate the low percentile of the minimum channel over a bounded
  // regular sample. Ignore transparent pixels. Positive values remove
  // estimated veil; negative values add a controlled white veil.
  // A fixed 256-entry LUT avoids image-sized temporary buffers.
  function hazeLut(data,amount){
    if(!amount)return null;
    let veil=0;
    if(amount>0){
      const hist=new Uint32Array(256),pixels=data.length/4,stride=Math.max(1,Math.ceil(pixels/8192));
      let total=0;
      for(let p=0;p<pixels;p+=stride){
        const i=p*4;if(data[i+3]<128)continue;
        hist[Math.min(data[i],data[i+1],data[i+2])]++;total++;
      }
      if(!total)return null;
      const target=Math.max(1,Math.ceil(total*.1));let sum=0,low=0;
      for(;low<255;low++){sum+=hist[low];if(sum>=target)break;}
      veil=Math.min(.35,low/255)*amount/100*.85;
      if(veil<1/255)return null;
    }else veil=-amount/100*.35;
    const lut=new Uint8ClampedArray(256);
    for(let i=0;i<256;i++)lut[i]=amount>0?(i-255*veil)/(1-veil):i*(1-veil)+255*veil;
    return lut;
  }
  // Creative controls: adaptive saturation, sepia blend and radial vignette. Alpha is never changed.
  function creative(img, p) {
    if (!p.vibrance && !p.sepia && !p.vignette && !p.dehaze) return img;
    const { data, width: w, height: h } = img;
    const haze=hazeLut(data,p.dehaze);
    if(!haze&&!p.vibrance&&!p.sepia&&!p.vignette)return img;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      let r = data[i], g = data[i+1], b = data[i+2];
      if(haze&&data[i+3]>0){r=haze[r];g=haze[g];b=haze[b];}
      if (p.vibrance) {
        const l = 0.2126*r + 0.7152*g + 0.0722*b;
        const max = Math.max(r,g,b), min = Math.min(r,g,b);
        const s = max ? (max-min)/max : 0;
        const k = 1 + p.vibrance/100 * (p.vibrance > 0 ? 1-s : 1);
        r = l+(r-l)*k; g = l+(g-l)*k; b = l+(b-l)*k;
      }
      if (p.sepia) {
        const k = p.sepia/100, sr = Math.min(255, .393*r+.769*g+.189*b);
        const sg = Math.min(255, .349*r+.686*g+.168*b), sb = Math.min(255, .272*r+.534*g+.131*b);
        r += (sr-r)*k; g += (sg-g)*k; b += (sb-b)*k;
      }
      if (p.vignette) {
        const nx = (2*(x+.5)/w-1), ny = (2*(y+.5)/h-1);
        const k = 1-.85*p.vignette/100*smooth(.25,1,Math.hypot(nx,ny)/Math.SQRT2);
        r*=k; g*=k; b*=k;
      }
      data[i]=r; data[i+1]=g; data[i+2]=b;
    }
    return img;
  }

  // Local luma contrast, scaled to the current image size; preserve alpha.
  // A cross-shaped neighbourhood avoids expensive full-image convolutions.
  function clarity(img,amount){
    if(!amount)return img;
    const {data,width:w,height:h}=img,out=new Uint8ClampedArray(data.length);
    const radius=Math.max(1,Math.min(32,Math.round(Math.min(w,h)/140)));
    const k=amount/100*.65;
    const lum=i=>.2126*data[i]+.7152*data[i+1]+.0722*data[i+2];
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const i=(y*w+x)*4,l=lum(i);
      const n=(lum((y*w+Math.max(0,x-radius))*4)+lum((y*w+Math.min(w-1,x+radius))*4)+lum((Math.max(0,y-radius)*w+x)*4)+lum((Math.min(h-1,y+radius)*w+x)*4))/4;
      const weight=1-Math.abs(l-127.5)/127.5,delta=(l-n)*k*weight;
      out[i]=data[i]+delta;out[i+1]=data[i+1]+delta;out[i+2]=data[i+2]+delta;out[i+3]=data[i+3];
    }
    return {data:out,width:w,height:h};
  }
  // Deterministic monochromatic film grain, after all sharpening and noise
  // reduction. Smooth spatial noise has no extra image allocation or RNG
  // state; relative grain size scales with the shortest image dimension.
  function grain(img,amount,size){
    if(!amount)return img;
    const {data,width:w,height:h}=img,step=Math.max(1,Math.min(w,h)/720)*size;
    const noise=(x,y)=>{
      let n=(Math.imul(x+1,0x9e3779b1)^Math.imul(y+1,0x85ebca77))|0;
      n=Math.imul(n^(n>>>16),0x7feb352d);n=Math.imul(n^(n>>>15),0x846ca68b);
      return ((n^(n>>>16))>>>0)/4294967295*2-1;
    };
    for(let y=0;y<h;y++){
      const gy=y/step,iy=Math.floor(gy),fy=gy-iy;
      // Reuse the two adjacent lattice columns within a row. A high
      // resolution image typically spans many pixels per grain cell.
      let last=-2,a0=0,a1=0,b0=0,b1=0;
      for(let x=0;x<w;x++){
        const i=(y*w+x)*4;if(data[i+3]===0)continue;
        const gx=x/step,ix=Math.floor(gx),fx=gx-ix;
        if(ix!==last){
          if(ix===last+1){a0=a1;b0=b1;}else{a0=noise(ix,iy);b0=noise(ix,iy+1);}
          a1=noise(ix+1,iy);b1=noise(ix+1,iy+1);last=ix;
        }
        const a=a0*(1-fx)+a1*fx;
        const b=b0*(1-fx)+b1*fx;
        const l=(.2126*data[i]+.7152*data[i+1]+.0722*data[i+2])/255;
        const delta=(a*(1-fy)+b*fy)*amount*.42*(.2+.8*4*l*(1-l));
        data[i]+=delta;data[i+1]+=delta;data[i+2]+=delta;
      }
    }
    return img;
  }
  // Whole pipeline. The source is never modified (a copy is made).
  // Manual local red-eye correction, adapted from the threshold and B/G
  // neutralization in leimao/Auto-Red-Eye-Remover @ 384caddb76523516c6f1b9754a57434a58dc708b.
  // No face detector, flood fill or OpenCV dependency.
  /*
The MIT License (MIT)

Copyright (c) 2019 

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
  */
  const MAX_RED_EYES=16;
  function validRedEyes(rows){
    return Array.isArray(rows)&&rows.length<=MAX_RED_EYES&&rows.every(r=>r&&typeof r==='object'&&['x','y','radius'].every(k=>typeof r[k]==='number'&&Number.isFinite(r[k]))&&r.x>=0&&r.x<=1&&r.y>=0&&r.y<=1&&r.radius>=.005&&r.radius<=.1);
  }
  function correctRedEyes(img,regions){
    if(!regions.length)return img;
    const {width:w,height:h,data}=img;
    for(const region of regions){
      const cx=region.x*w,cy=region.y*h,radius=Math.max(.5,region.radius*Math.min(w,h));
      for(let y=Math.max(0,Math.floor(cy-radius));y<Math.min(h,Math.ceil(cy+radius));y++)for(let x=Math.max(0,Math.floor(cx-radius));x<Math.min(w,Math.ceil(cx+radius));x++){
        const distance=Math.hypot(x+.5-cx,y+.5-cy)/radius;
        if(distance>=1)continue;
        const i=(y*w+x)*4,R=data[i],G=data[i+1],B=data[i+2];
        if(!data[i+3]||R<=150||R<=G+B)continue;
        const neutral=(G+B)/2,weight=1-smooth(.7,1,distance);
        data[i]=R+(neutral-R)*weight;data[i+1]=G+(neutral-G)*weight;data[i+2]=B+(neutral-B)*weight;
      }
    }
    return img;
  }
  const MAX_RETOUCH=16;
  function validRetouch(rows){
    return Array.isArray(rows)&&rows.length<=MAX_RETOUCH&&rows.every(r=>r&&
      ['sx','sy','x','y','radius'].every(k=>typeof r[k]==='number'&&Number.isFinite(r[k]))&&
      ['sx','sy','x','y'].every(k=>r[k]>=0&&r[k]<=1)&&r.radius>=.005&&r.radius<=.1&&
      ['clone','heal'].includes(r.mode));
  }
  // Sample the immutable post-geometry image, never already painted pixels.
  // Tone-matched repair uses mean RGB differences on 32 corresponding rim
  // samples; this is a bounded spot retouch, not content-aware inpainting.
  function retouchSpots(img,regions){
    if(!regions.length)return img;
    const {width:w,height:h,data}=img,source=new Uint8ClampedArray(data);
    const offset=(x,y)=>x>=0&&x<w&&y>=0&&y<h?(y*w+x)*4:-1;
    for(const r of regions){
      const sx=Math.min(w-1,Math.floor(r.sx*w)),sy=Math.min(h-1,Math.floor(r.sy*h));
      const cx=Math.min(w-1,Math.floor(r.x*w)),cy=Math.min(h-1,Math.floor(r.y*h));
      const radius=Math.max(1,r.radius*Math.min(w,h));
      const delta=[0,0,0];let samples=0;
      if(r.mode==='heal')for(let k=0;k<32;k++){
        const a=k*Math.PI/16,dx=Math.round(radius*Math.cos(a)),dy=Math.round(radius*Math.sin(a));
        const s=offset(sx+dx,sy+dy),d=offset(cx+dx,cy+dy);
        if(s<0||d<0||source[s+3]!==255||source[d+3]!==255)continue;
        for(let c=0;c<3;c++)delta[c]+=source[d+c]-source[s+c];samples++;
      }
      if(samples)for(let c=0;c<3;c++)delta[c]/=samples;
      for(let y=Math.max(0,Math.floor(cy-radius));y<=Math.min(h-1,Math.ceil(cy+radius));y++)for(let x=Math.max(0,Math.floor(cx-radius));x<=Math.min(w-1,Math.ceil(cx+radius));x++){
        const dx=x-cx,dy=y-cy,distance=Math.hypot(dx,dy)/radius;
        if(distance>=1)continue;
        const s=offset(sx+dx,sy+dy),d=offset(x,y);
        if(s<0||!source[s+3]||!data[d+3])continue;
        const weight=(1-smooth(.6,1,distance))*source[s+3]/255;
        for(let c=0;c<3;c++){
          const sample=Math.max(0,Math.min(255,source[s+c]+delta[c]));
          data[d+c]+=(sample-data[d+c])*weight;
        }
      }
    }
    return img;
  }
  const MAX_MASKS=8;
  function validMasks(rows){
    return Array.isArray(rows)&&rows.length<=MAX_MASKS&&rows.every(r=>r&&
      ['x','y','radius','feather','exposure','saturation'].every(k=>typeof r[k]==='number'&&Number.isFinite(r[k]))&&
      r.x>=0&&r.x<=1&&r.y>=0&&r.y<=1&&r.radius>=.01&&r.radius<=.25&&
      r.feather>=.1&&r.feather<=1&&r.exposure>=-2&&r.exposure<=2&&r.saturation>=-100&&r.saturation<=100);
  }
  // Radial masks share the existing feather function, operate in output
  // coordinates and need no additional image-sized buffer.
  function applyMasks(img,rows){
    const {width:w,height:h,data}=img;
    for(const r of rows){
      if(!r.exposure&&!r.saturation)continue;
      const cx=Math.min(w-1,Math.floor(r.x*w)),cy=Math.min(h-1,Math.floor(r.y*h));
      const radius=Math.max(1,r.radius*Math.min(w,h));
      const gain=Math.pow(2,r.exposure),sat=1+r.saturation/100;
      for(let y=Math.max(0,Math.floor(cy-radius));y<=Math.min(h-1,Math.ceil(cy+radius));y++)for(let x=Math.max(0,Math.floor(cx-radius));x<=Math.min(w-1,Math.ceil(cx+radius));x++){
        const d=Math.hypot(x-cx,y-cy)/radius;
        if(d>=1)continue;
        const i=(y*w+x)*4;if(!data[i+3])continue;
        const weight=1-smooth(1-r.feather,1,d);
        const lum=.2126*data[i]+.7152*data[i+1]+.0722*data[i+2];
        for(let c=0;c<3;c++){
          const v=Math.max(0,Math.min(255,(lum+(data[i+c]-lum)*sat)*gain));
          data[i+c]+=(v-data[i+c])*weight;
        }
      }
    }
    return img;
  }
  function process(img, params) {
    const p = clampParams(params);
    let cur = geometry(img, p);
    if (cur.data === img.data) cur = { data: new Uint8ClampedArray(img.data), width: img.width, height: img.height };
    cur=retouchSpots(cur,p.retouch);
    cur=correctRedEyes(cur,p.redEyes);
    cur = denoise(cur, p.denoise);
    const base=defaults();
    if(['exposure','contrast','saturation','temperature','tint','highlights','shadows','black','white','gamma','red','green','blue','hue','curveShadows','curveMidtones','curveHighlights','curve',...Object.keys(HSL_RANGE)].some(k=>p[k]!==base[k]))applyColor(cur.data,p);
    return applyMasks(grain(sharpen(creative(clarity(cur,p.clarity),p),p.sharpen),p.grain,p.grainSize),p.masks);
  }

  const ICC_LIMIT=1024*1024;
  function inspectIccHeader(data){
    if(!(data instanceof Uint8Array)||data.length<132||data.length>ICC_LIMIT)return null;
    const v=new DataView(data.buffer,data.byteOffset,data.byteLength),sig=(p)=>String.fromCharCode(...data.subarray(p,p+4)),u=p=>v.getUint32(p);
    const space=sig(16),pcs=sig(20),deviceClass=sig(12),major=data[8],minor=data[9]>>4;
    if(u(0)!==data.length||sig(36)!=='acsp'||![2,4].includes(major)||minor>9||
      !['scnr','mntr','prtr','link','spac','abst','nmcl'].includes(deviceClass)||
      !['RGB ','GRAY','CMYK','CMY ','XYZ ','Lab ','Luv ','YCbr','Yxy ','HSV ','HLS '].includes(space)&&!(/^[2-9A-F]CLR$/.test(space))||
      !['XYZ ','Lab '].includes(pcs)||u(64)>3)return null;
    const tagCount=u(128),end=132+12*tagCount;if(!tagCount||tagCount>4096||end>data.length)return null;
    const names=new Set(),ranges=[];
    for(let i=0;i<tagCount;i++){
      const p=132+i*12,key=sig(p),offset=u(p+4),length=u(p+8);
      if(!/^[\x20-\x7e]{4}$/.test(key)||names.has(key)||offset%4||offset<end||length<8||offset+length>data.length)return null;
      names.add(key);ranges.push([offset,offset+length]);
    }
    ranges.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
    for(let i=1;i<ranges.length;i++)if(ranges[i][0]<ranges[i-1][1]&&(ranges[i][0]!==ranges[i-1][0]||ranges[i][1]!==ranges[i-1][1]))return null;
    return {status:'embedded',space:space.trim(),pcs:pcs.trim(),deviceClass,version:major+'.'+minor,bytes:data.length,tags:tagCount};
  }
  

  // Matrix-only RGB gamut preview in the existing 8-bit sRGB working space.
  // Reference: ICC registry https://registry.color.org/rgb-registry/icctransform
  // Profile XYZ colorants are already adapted to the D50 PCS. The simulation
  // clips continuous linear RGB coordinates, not paper/ink, black point or LUTs.
  const SRGB_D50=[.4360747,.3850649,.1430804,.2225045,.7168786,.0606169,.0139322,.0971045,.7141733];
  function inverse3(m){
    const [a,b,c,d,e,f,g,h,i]=m,A=e*i-f*h,B=c*h-b*i,C=b*f-c*e,D=f*g-d*i,E=a*i-c*g,F=c*d-a*f,G=d*h-e*g,H=b*g-a*h,I=a*e-b*d,det=a*A+b*D+c*G;
    return Number.isFinite(det)&&Math.abs(det)>.0001?[A,B,C,D,E,F,G,H,I].map(x=>x/det):null;
  }
  function multiply3(a,b){return Array.from({length:9},(_,i)=>{const r=Math.floor(i/3)*3,c=i%3;return a[r]*b[c]+a[r+1]*b[c+3]+a[r+2]*b[c+6];});}
  const D50_INV=inverse3(SRGB_D50);
  function rgbMatrixProof(data){
    const header=inspectIccHeader(data);if(!header||header.space!=='RGB'||header.pcs!=='XYZ'||header.deviceClass!=='mntr')return null;
    const v=new DataView(data.buffer,data.byteOffset,data.byteLength),sig=p=>String.fromCharCode(...data.subarray(p,p+4)),tags=new Map(),fixed=p=>v.getInt32(p)/65536;
    for(let i=0;i<header.tags;i++){const p=132+i*12;tags.set(sig(p),{p:v.getUint32(p+4),n:v.getUint32(p+8)});}
    // No LUT/MPE transforms, device links or alternate gamut mapping.
    if([...tags.keys()].some(k=>/^(?:A2B|B2A|D2B|B2D)/.test(k)))return null;
    function xyz(key){const t=tags.get(key);if(!t||t.n!==20||sig(t.p)!=='XYZ '||v.getUint32(t.p+4)!==0)return null;return [fixed(t.p+8),fixed(t.p+12),fixed(t.p+16)];}
    function curve(key){
      const t=tags.get(key);if(!t||t.n<12||v.getUint32(t.p+4)!==0)return false;const p=t.p,type=sig(p);
      if(type==='curv'){
        const n=v.getUint32(p+8);if(n>65536||12+2*n>t.n)return false;
        if(n===0)return true;if(n===1)return v.getUint16(p+12)>0;
        let last=-1;for(let i=0;i<n;i++){const x=v.getUint16(p+12+2*i);if(x<last)return false;last=x;}
        return v.getUint16(p+12)<=328&&last>=65207;
      }
      if(type!=='para'||v.getUint16(p+10)!==0)return false;
      const kind=v.getUint16(p+8),count=[1,3,4,5,7][kind];if(!count||12+count*4>t.n)return false;
      const [g,a=1,b=0,c=0,d=0,e=0,f=0]=Array.from({length:count},(_,i)=>fixed(p+12+i*4));
      if(g<=0||g>10||a<=0||a>10||Math.abs(b)>10||Math.abs(c)>10||Math.abs(e)>10||Math.abs(f)>10||d<0||d>1)return false;
      const evalAt=x=>kind===0?x**g:kind===1?x>=-b/a?(a*x+b)**g:0:kind===2?x>=-b/a?(a*x+b)**g+c:c:kind===3?x>=d?(a*x+b)**g:c*x:x>=d?(a*x+b)**g+e:c*x+f;
      let last=-1;for(let i=0;i<=256;i++){const x=evalAt(i/256);if(!Number.isFinite(x)||x<-.005||x>1.005||x<last-1e-6)return false;last=x;}
      return Math.abs(evalAt(0))<=.005&&Math.abs(last-1)<=.005;
    }
    const columns=['rXYZ','gXYZ','bXYZ'].map(xyz),white=xyz('wtpt'),d50=[.9642,1,.8249];
    if(columns.some(x=>!x)||!white||white.some((x,i)=>Math.abs(x-d50[i])>.015)||!['rTRC','gTRC','bTRC'].every(curve))return null;
    const m=Array.from({length:9},(_,i)=>columns[i%3][Math.floor(i/3)]);
    if(m.some(x=>!Number.isFinite(x)||x<-.001||x>1.5)||d50.some((x,i)=>Math.abs(x-m[i*3]-m[i*3+1]-m[i*3+2])>.015))return null;
    const inv=inverse3(m);if(!inv)return null;
    const toTarget=multiply3(inv,SRGB_D50),toSrgb=multiply3(D50_INV,m);
    if([...toTarget,...toSrgb].some(x=>!Number.isFinite(x)||Math.abs(x)>100))return null;
    return Object.freeze({toTarget:Object.freeze(toTarget),toSrgb:Object.freeze(toSrgb),version:header.version});
  }
  const SRGB_LINEAR=Object.freeze(Array.from({length:256},(_,i)=>{const x=i/255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;}));
  const unit=x=>Math.max(0,Math.min(1,x));
  const srgbByte=x=>{x=unit(x);return Math.round(255*(x<=.0031308?12.92*x:1.055*x**(1/2.4)-.055));};
  function renderRgbProof(data,profile,mode='warning'){
    if(!(data instanceof Uint8ClampedArray)||data.length%4||data.length>16000000||!['warning','simulate'].includes(mode)||
      ![profile?.toTarget,profile?.toSrgb].every(m=>Array.isArray(m)&&m.length===9&&m.every(x=>Number.isFinite(x)&&Math.abs(x)<=100)))return null;
    const out=new Uint8ClampedArray(data),a=profile.toTarget,b=profile.toSrgb;let total=0,outside=0;
    for(let i=0;i<data.length;i+=4){
      if(!data[i+3])continue;total++;
      const r=SRGB_LINEAR[data[i]],g=SRGB_LINEAR[data[i+1]],bl=SRGB_LINEAR[data[i+2]];
      const x=a[0]*r+a[1]*g+a[2]*bl,y=a[3]*r+a[4]*g+a[5]*bl,z=a[6]*r+a[7]*g+a[8]*bl;
      if(Math.min(x,y,z)>=-.001&&Math.max(x,y,z)<=1.001)continue;
      outside++;
      if(mode==='warning'){out[i]=255;out[i+1]=0;out[i+2]=255;continue;}
      const X=unit(x),Y=unit(y),Z=unit(z);
      out[i]=srgbByte(b[0]*X+b[1]*Y+b[2]*Z);out[i+1]=srgbByte(b[3]*X+b[4]*Y+b[5]*Z);out[i+2]=srgbByte(b[6]*X+b[7]*Y+b[8]*Z);
    }
    return {data:out,total,outside};
  }

  function histogram(data) {
    const bins = new Uint32Array(256);
    for (let i = 0; i < data.length; i += 4) bins[Math.round(0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2])]++;
    return bins;
  }

  // Use one definition of near-clipping for both numeric statistics and the preview overlay.
  const clippingKind=(r,g,b)=>{const max=Math.max(r,g,b);return max<=5?-1:max>=250?1:0;};
  // Preview-only in-place overlay, applied exclusively to an owned rendered buffer.
  // Never run this in the export pipeline or on original image data.
  function markClipping(data){
    for(let i=0;i+3<data.length;i+=4){
      if(!data[i+3])continue;
      const kind=clippingKind(data[i],data[i+1],data[i+2]);
      if(kind){data[i]=kind>0?255:0;data[i+1]=kind>0?48:96;data[i+2]=kind>0?48:255;}
    }
    return data;
  }
  // Channel histograms and clipping counts ignore fully transparent pixels.
  function colorHistogram(data){
    const red=new Uint32Array(256),green=new Uint32Array(256),blue=new Uint32Array(256),luma=new Uint32Array(256);
    let total=0,shadow=0,highlight=0;
    for(let i=0;i+3<data.length;i+=4){
      if(!data[i+3])continue;
      const r=data[i],g=data[i+1],b=data[i+2];red[r]++;green[g]++;blue[b]++;
      luma[Math.round(.2126*r+.7152*g+.0722*b)]++;
      total++;const kind=clippingKind(r,g,b);if(kind<0)shadow++;else if(kind>0)highlight++;
    }
    return {red,green,blue,luma,total,shadow,highlight};
  }
  // Group adjacent intensity bins only when the rendered backing store is
  // narrower than 256 pixels. Every count survives; endpoints share the
  // same linear scale as interior values, and RGB shares one denominator.
  function histogramPlot(stats,mode,width){
    const columns=Math.max(1,Math.min(256,Math.floor(Number(width)||1)));
    const source=mode==='rgb'?[stats.red,stats.green,stats.blue]:[stats.luma];
    const channels=source.map(bins=>{
      const values=new Float64Array(columns);
      for(let i=0;i<256;i++)values[Math.floor(i*columns/256)]+=bins[i];
      return values;
    });
    let maximum=1;
    for(const values of channels)for(const count of values)maximum=Math.max(maximum,count);
    return {columns,channels,maximum};
  }
  // Width/height are percentages of the oriented source before edit rotation.
  // Anchors position the selected rectangle within the remaining margins.
  function freeCrop(width=100,height=100,anchorX=50,anchorY=50){
    const percent=(v,fallback,min)=>Math.max(min,Math.min(100,Number.isFinite(Number(v))?Number(v):fallback))/100;
    const w=percent(width,100,1),h=percent(height,100,1);
    if(w===1&&h===1)return null;
    return {x:(1-w)*percent(anchorX,50,0),y:(1-h)*percent(anchorY,50,0),w,h};
  }
  function aspectCrop(w,h,ratio,rotate=0,anchorX=50,anchorY=50){
    if(![w,h,ratio].every(Number.isFinite)||w<=0||h<=0||ratio<=0)return null;
    const target=rotate===90||rotate===270?1/ratio:ratio,ar=w/h;
    const x=Math.max(0,Math.min(100,Number(anchorX)||0))/100,y=Math.max(0,Math.min(100,Number(anchorY)||0))/100;
    if(Math.abs(ar-target)<.001)return null;
    return ar>target?{x:(1-target/ar)*x,y:0,w:target/ar,h:1}:{x:0,y:(1-ar/target)*y,w:1,h:ar/target};
  }
  // "Auto": stretch the levels to the 0.5 % / 99.5 % percentiles and move the mean towards the middle with gamma.
  function autoParams(img) {
    const stats=colorHistogram(img.data),bins=stats.luma,total=stats.total;if(!total)return defaults();const lo=total*.005,hi=total*.995;
    let acc = 0, black = 0, white = 255;
    for (let i = 0; i < 256; i++) { acc += bins[i]; if (acc >= lo) { black = i; break; } }
    acc = 0; for (let i = 0; i < 256; i++) { acc += bins[i]; if (acc >= hi) { white = i; break; } }
    if (white - black < 16) { black = 0; white = 255; }
    let mean = 0; for (let i = 0; i < 256; i++) mean += bins[i] * Math.min(1, Math.max(0, (i - black) / (white - black)));
    mean /= total;
    const gamma = Math.min(1.6, Math.max(0.7, mean > 0.01 && mean < 0.99 ? Math.log(0.45) / Math.log(mean) : 1));
    return clampParams({ ...defaults(), black: Math.min(black, 120), white: Math.max(white, 135), gamma: Math.round(gamma * 100) / 100, saturation: 8 });
  }

  // Store parameter snapshots only, never full-resolution image copies.
  function editSignature(params,cropKey){return JSON.stringify({params:clampParams(params),cropKey:typeof cropKey==='string'?cropKey:'none',anchorX:Number(params?.anchorX??50),anchorY:Number(params?.anchorY??50),freeW:Number(params?.freeW??100),freeH:Number(params?.freeH??100)});}
  // A session recipe contains numeric appearance parameters only. Geometry,
  // source paths, metadata, pixels and export settings never enter it.
  const RECIPE_KEYS=Object.freeze(Object.keys(RANGE).filter(k=>!['straighten','perspectiveX','perspectiveY'].includes(k)));
  function captureRecipe(params){
    const p=clampParams(params);
    const recipe=Object.fromEntries(RECIPE_KEYS.map(k=>[k,p[k]]));
    // Written only when used, so recipes without a free curve keep their old shape.
    if(p.curve)recipe.curve=p.curve;
    return recipe;
  }
  function validRecipe(recipe){
    return !!recipe&&typeof recipe==='object'&&!Array.isArray(recipe)&&Object.keys(recipe).length===RECIPE_KEYS.length+(Object.hasOwn(recipe,'curve')?1:0)&&(!Object.hasOwn(recipe,'curve')||validCurve(recipe.curve))&&RECIPE_KEYS.every(k=>Object.hasOwn(recipe,k)&&typeof recipe[k]==='number'&&Number.isFinite(recipe[k])&&recipe[k]>=RANGE[k][0]&&recipe[k]<=RANGE[k][1])&&recipe.white>recipe.black;
  }
  const PDF_PAPERS=Object.freeze({A4:Object.freeze([210,297]),A5:Object.freeze([148,210]),Letter:Object.freeze([215.9,279.4]),'4x6':Object.freeze([101.6,152.4]),A3:Object.freeze([297,420]),A6:Object.freeze([105,148]),Legal:Object.freeze([215.9,355.6]),Tabloid:Object.freeze([279.4,431.8]),'5x7':Object.freeze([127,177.8]),'8x10':Object.freeze([203.2,254])});
  // Fixed allowlist only: no caller CSS, units or custom HTML.
  function pdfLayout(w,h,options={}){
    if(!validImageSize(w,h)||!options||typeof options!=='object'||Array.isArray(options))return null;
    const {paper='A4',orientation='auto',margin=12,fit='contain'}=options;
    if(!Object.hasOwn(PDF_PAPERS,paper)||!['auto','portrait','landscape'].includes(orientation)||
       ![5,10,12,15,20].includes(margin)||!['contain','cover'].includes(fit))return null;
    const landscape=orientation==='auto'?w>h:orientation==='landscape';
    const [a,b]=PDF_PAPERS[paper],width=landscape?b:a,height=landscape?a:b;
    return {paper,landscape,width,height,margin,fit,contentWidth:Math.round((width-2*margin-1)*100)/100,contentHeight:Math.round((height-2*margin-1)*100)/100};
  }
  const GALLERY_LIMIT=96,GALLERY_PAGE=8;
  function batchCopyName(prefix,name,index){
    if(typeof prefix!=='string'||prefix.length>40||typeof name!=='string'||!Number.isInteger(index)||index<0||index>=GALLERY_LIMIT)return null;
    const base=prefix.trim().normalize('NFC');
    if(!base||!/^[\p{L}\p{N}_ -]+$/u.test(base)||base.length>40)return null;
    const ext=name.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase();
    if(!EXTS.includes(ext)&&!['tif','tiff'].includes(ext))return null;
    return base+'-'+String(index+1).padStart(3,'0')+'.'+ext;
  }
  // Preview, activation and the result list must use the same filtered order.
  function batchCopyPlan(prefix,rows){
    if(!Array.isArray(rows)||!rows.length||rows.length>GALLERY_LIMIT)return null;
    const names=[];
    for(const [index,row] of rows.entries()){
      const name=batchCopyName(prefix,row?.name,index);
      if(!name)return null;
      names.push(name);
    }
    return names;
  }
  function galleryRows(rows){
    if(!Array.isArray(rows)||rows.length>GALLERY_LIMIT)return null;
    const seen=new Set(),out=[];
    for(const row of rows){
      if(!row||typeof row.path!=='string'||row.path.length>32767||typeof row.name!=='string'||!row.name||row.name.length>255||/[\u0000-\u001f]/.test(row.path+row.name))return null;
      const key=row.path.toLowerCase();if(seen.has(key))continue;seen.add(key);out.push({path:row.path,name:row.name,...(validRatingKey(row.ratingKey)?{ratingKey:row.ratingKey}:{})});
    }
    return out;
  }
  function galleryView(rows,query='',order='selection',ratings=null,minRating=0){
    const fold=v=>String(v).normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
    const needle=fold(typeof query==='string'?query.slice(0,80).trim():'');
    const threshold=Number.isInteger(minRating)&&minRating>=0&&minRating<=5?minRating:0;
    const out=rows.filter(r=>(!needle||fold(r.name).includes(needle))&&(!threshold||(ratings?.get(r.path)||0)>=threshold));
    if(order==='nameAsc'||order==='nameDesc'){
      const direction=order==='nameAsc'?1:-1;
      out.sort((a,b)=>direction*a.name.localeCompare(b.name,undefined,{numeric:true,sensitivity:'base'}));
    }
    return out;
  }
  // Counts describe the approved gallery only, not the global rating library.
  function gallerySummary(rows,visible,ratings){
    const bins=[0,0,0,0,0,0];
    for(const row of rows){
      const value=ratings?.get(row.path);
      bins[Number.isInteger(value)&&value>=1&&value<=5?value:0]++;
    }
    return {total:rows.length,visible:visible.length,rated:rows.length-bins[0],unrated:bins[0],bins};
  }
  const RATING_LIMIT=2048;
  function validRatingKey(key){return typeof key==='string'&&/^[a-f0-9]{64}$/.test(key);}
  function parseRatingLibrary(raw){
    if(raw===null)return new Map();
    if(typeof raw!=='string'||raw.length>180000)return null;
    try{
      const data=JSON.parse(raw);
      if(!Array.isArray(data)||data.length>RATING_LIMIT)return null;
      const out=new Map();
      for(const row of data){
        if(!Array.isArray(row)||row.length!==2||!validRatingKey(row[0])||!Number.isInteger(row[1])||row[1]<1||row[1]>5||out.has(row[0]))return null;
        out.set(row[0],row[1]);
      }
      return out;
    }catch{return null;}
  }
  function updateRatingLibrary(library,key,value){
    if(!(library instanceof Map)||!validRatingKey(key)||!Number.isInteger(value)||value<0||value>5)return null;
    const next=new Map(library);
    if(value===0)next.delete(key);else next.set(key,value);
    if(next.size>RATING_LIMIT)return null;
    const raw=JSON.stringify([...next]);return parseRatingLibrary(raw)===null?null:raw;
  }
  // Update a whole reviewed batch in one validated local-storage transaction.
  function batchRatingLibrary(library,keys,value){
    if(!(library instanceof Map)||!Array.isArray(keys)||!keys.length||keys.length>GALLERY_LIMIT||
      !keys.every(validRatingKey)||!Number.isInteger(value)||value<0||value>5)return null;
    const next=new Map(library);
    for(const key of new Set(keys)){if(value===0)next.delete(key);else next.set(key,value);}
    if(next.size>RATING_LIMIT)return null;
    const raw=JSON.stringify([...next]);return parseRatingLibrary(raw)===null?null:raw;
  }
  function setGalleryRating(ratings,rows,path,value){
    if(!(ratings instanceof Map)||!Array.isArray(rows)||!rows.some(r=>r.path===path)||!Number.isInteger(value)||value<0||value>5)return false;
    if(value===0)ratings.delete(path);else ratings.set(path,value);return true;
  }
  function galleryNeighbor(rows,current,direction){
    if(!Array.isArray(rows)||![-1,1].includes(direction)||!rows.length)return null;
    const i=rows.findIndex(row=>row.path===current);
    return i<0?(direction===1?rows[0]:null):rows[i+direction]||null;
  }
  // Session-only LRU for decoded 128px PNG data; no full bitmaps or paths on disk.
  function createThumbnailCache(limit=32){
    const map=new Map(),cap=Math.max(1,Math.min(32,Number.isInteger(limit)?limit:32));
    return {
      get(path){const row=map.get(path);if(row){map.delete(path);map.set(path,row);}return row||null;},
      put(path,version,src){
        if(typeof path!=='string'||typeof version!=='string'||version.length>160||typeof src!=='string'||!src.startsWith('data:image/png;base64,')||src.length>=180000)return false;
        map.delete(path);map.set(path,{version,src});while(map.size>cap)map.delete(map.keys().next().value);return true;
      },
      remove(path){map.delete(path);},clear(){map.clear();},size(){return map.size;}
    };
  }
  function galleryPage(rows,page){
    const count=Math.max(1,Math.ceil(rows.length/GALLERY_PAGE));
    const index=Math.max(0,Math.min(count-1,Number.isInteger(page)?page:0));
    return {index,count,rows:rows.slice(index*GALLERY_PAGE,(index+1)*GALLERY_PAGE)};
  }
  // Focus navigation uses the filtered/sorted sequence, not persisted order.
  // Never wrap or select an image as a side effect of moving keyboard focus.
  function galleryFocusIndex(count,index,key){
    if(!Number.isInteger(count)||count<1||count>GALLERY_LIMIT||!Number.isInteger(index)||index<0||index>=count)return null;
    const target=key==='Home'?0:key==='End'?count-1:key==='ArrowLeft'||key==='ArrowUp'?index-1:key==='ArrowRight'||key==='ArrowDown'?index+1:null;
    return target===null?null:Math.max(0,Math.min(count-1,target));
  }
  function batchInputAllowed(w,h,bytes){
    return validImageSize(w,h)&&w*h<=16e6&&Math.max(w,h)<=8192&&Number.isSafeInteger(bytes)&&bytes>0&&bytes<=64*1024*1024;
  }
  // Retain the active editor while processing a separate source. Include
  // encoded copies and bounded preview surfaces in the existing export cap.
  function batchExportBudget(w,h,bytes,params,maxEdge=0,previous=null){
    if(!batchInputAllowed(w,h,bytes)||previous&&!validImageSize(previous.width,previous.height))return false;
    const reserve=bytes*2+16*LIMITS.previewEdge*LIMITS.previewEdge+(previous?previous.width*previous.height*4:0);
    return exportBudget(w,h,params,maxEdge,reserve);
  }
  // Virtual copies store canonical editing instructions, never an image or a path.
  const MAX_VIRTUAL_COPIES=96, VIRTUAL_KEY='waveframe.photo.virtualCopies';
  const VIRTUAL_CROPS=['none','free','1:1','4:3','3:2','16:9','3:4','2:3','9:16'];
  function virtualSnapshot(params,cropKey){
    if(!params||!VIRTUAL_CROPS.includes(cropKey))return null;
    const o=clampParams(params);o.crop=null;
    for(const [k,min,max,d] of [['anchorX',0,100,50],['anchorY',0,100,50],['freeW',1,100,100],['freeH',1,100,100]]){
      const v=params[k]??d;if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max)return null;o[k]=v;
    }
    o.redEyes=o.redEyes.map(({x,y,radius})=>({x,y,radius}));
    return {params:o,cropKey};
  }
  function validVirtualCopies(rows){
    if(!Array.isArray(rows)||rows.length>MAX_VIRTUAL_COPIES)return false;
    const seen=new Set();
    return rows.every(row=>{
      if(!row||Object.keys(row).length!==3||!validRatingKey(row.source)||typeof row.name!=='string'||!row.name.trim()||row.name!==row.name.trim().normalize('NFC')||row.name.length>80||/[\u0000-\u001f\u007f]/.test(row.name))return false;
      const snapshot=virtualSnapshot(row.snapshot?.params,row.snapshot?.cropKey);
      if(!snapshot||JSON.stringify(snapshot)!==JSON.stringify(row.snapshot))return false;
      const key=row.source+':'+row.name.toLowerCase();if(seen.has(key))return false;seen.add(key);return true;
    });
  }
  function parseVirtualCopies(raw){
    if(raw===null)return [];
    if(typeof raw!=='string'||raw.length>1024*1024)return null;
    try{const rows=JSON.parse(raw);return validVirtualCopies(rows)?rows:null;}catch{return null;}
  }
  const MAX_RECIPES=24;
  const recipeNameKey=name=>name.normalize('NFC').toLowerCase();
  function validRecipeLibrary(rows){
    if(!Array.isArray(rows)||rows.length>MAX_RECIPES)return false;
    const seen=new Set();
    return rows.every(row=>{
      if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).length!==2||!Object.hasOwn(row,'name')||!Object.hasOwn(row,'recipe'))return false;
      const name=row.name;
      if(typeof name!=='string'||!name.trim()||name!==name.trim()||name!==name.normalize('NFC')||name.length>80||/[\u0000-\u001f\u007f]/.test(name)||!validRecipe(row.recipe))return false;
      const key=recipeNameKey(name);if(seen.has(key))return false;seen.add(key);return true;
    });
  }
  function parseRecipeLibrary(raw){
    if(raw===null)return [];
    if(typeof raw!=='string'||raw.length>128*1024)return null;
    try{const rows=JSON.parse(raw);return validRecipeLibrary(rows)?rows:null;}catch{return null;}
  }
  // Keep the full persisted recipe schema unchanged; the mask is a transient
  // application choice. Black/white levels are deliberately inseparable.
  const RECIPE_GROUPS=Object.freeze({
    tone:Object.freeze(['exposure','contrast','highlights','shadows','black','white','gamma','curveShadows','curveMidtones','curveHighlights']),
    color:Object.freeze(['saturation','temperature','tint','vibrance','sepia','red','green','blue','hue',...Object.keys(HSL_RANGE)]),
    detail:Object.freeze(['sharpen','denoise','clarity','dehaze','grain','grainSize','vignette'])
  });
  const ALL_RECIPE_GROUPS=Object.freeze(Object.keys(RECIPE_GROUPS));
  function applyRecipe(params,recipe,groups=ALL_RECIPE_GROUPS){
    if(!validRecipe(recipe)||!Array.isArray(groups)||!groups.length||groups.length>ALL_RECIPE_GROUPS.length||new Set(groups).size!==groups.length||!groups.every(g=>typeof g==='string'&&Object.hasOwn(RECIPE_GROUPS,g)))return null;
    const next={...params};
    for(const group of groups)for(const k of RECIPE_GROUPS[group])next[k]=recipe[k];
    // The free curve belongs to the tone group; a recipe without one clears it.
    if(groups.includes('tone'))next.curve=normalizeCurve(recipe.curve);
    return next;
  }
  function createHistory(initial,limit=60) {
    limit=Number.isInteger(limit)?Math.max(1,Math.min(60,limit)):60;
    const clone=v=>JSON.parse(JSON.stringify(v));
    let items=[clone(initial)],index=0;
    return {
      current:()=>clone(items[index]),
      canUndo:()=>index>0,canRedo:()=>index<items.length-1,
      push(v){const next=clone(v);if(JSON.stringify(next)===JSON.stringify(items[index]))return false;items=items.slice(0,index+1);items.push(next);if(items.length>limit)items.shift();index=items.length-1;return true;},
      undo(){if(index>0)index--;return clone(items[index]);},
      redo(){if(index<items.length-1)index++;return clone(items[index]);}
    };
  }
  function applyAuto(img,params) {
    const a=autoParams(img);
    return {...params,black:a.black,white:a.white,gamma:a.gamma,saturation:a.saturation};
  }
  function previewSize(w, h, maxEdge) {
    const m = maxEdge || LIMITS.previewEdge, s = Math.min(1, m / Math.max(w, h));
    return { width: Math.max(1, Math.round(w * s)), height: Math.max(1, Math.round(h * s)), scale: s };
  }
  function outputSize(w, h, params) {
    const p = clampParams(params);
    const bounds=cropBounds(w,h,p.crop),{width:cw,height:ch}=straightenSize(bounds.width,bounds.height,p.straighten);
    return p.rotate === 90 || p.rotate === 270 ? { width: ch, height: cw } : { width: cw, height: ch };
  }
  function resizeOutput(w,h,maxEdge=0) {
    if(!Number.isSafeInteger(w)||!Number.isSafeInteger(h)||w<1||h<1)throw Error('invalid-size');
    const edge=Number(maxEdge)||0;
    const limit=edge>0?Math.min(LIMITS.maxExportEdge,Math.max(1,Math.floor(edge))):Math.max(w,h);
    const scale=Math.min(1,limit/Math.max(w,h));
    return {width:Math.max(1,Math.round(w*scale)),height:Math.max(1,Math.round(h*scale))};
  }
  // Conservative estimate includes decoded bitmap, readback, processing and
  // output surfaces. Not an OS memory guarantee; reject oversized jobs early.
  // Geometry crops first, before every filter. Read back that exact region
  // rather than a full-resolution canvas. No resize before effects.
  function exportReadPlan(w,h,params){
    if(!validImageSize(w,h))throw Error('invalid-size');
    const p=clampParams(params),bounds=cropBounds(w,h,p.crop);
    return {...bounds,params:{...p,crop:null}};
  }
  function exportBudget(w,h,params,maxEdge=0,reserve=0) {
    if(!validImageSize(w,h)||!Number.isSafeInteger(reserve)||reserve<0)return false;
    const size=outputSize(w,h,params),out=resizeOutput(size.width,size.height,maxEdge);
    const read=exportReadPlan(w,h,params);
    // Source bitmap stays resident; cropped readback/processing and output are bounded separately.
    return w*h*4+read.width*read.height*8+size.width*size.height*8+out.width*out.height*8+reserve+((params?.perspectiveX||params?.perspectiveY)?read.width*read.height*4:0)+(validRetouch(params?.retouch)&&params.retouch.length?size.width*size.height*4:0)<=LIMITS.exportWorkBytes && out.width<=LIMITS.maxExportEdge&&out.height<=LIMITS.maxExportEdge;
  }
  const CREATIVE_LOOKS=Object.freeze({"goldenHour":{"temperature":22,"highlights":-24,"shadows":12,"vibrance":18,"hslYellowSat":12,"hslBlueSat":-18,"curveHighlights":8},"blueHour":{"temperature":-28,"tint":9,"exposure":-0.15,"shadows":24,"hslBlueSat":18,"hslCyanLight":-8,"denoise":12},"productClean":{"exposure":0.15,"contrast":9,"highlights":-12,"shadows":14,"white":248,"clarity":12,"sharpen":18,"saturation":-4},"matteFilm":{"contrast":-18,"black":0,"white":245,"curveShadows":28,"curveHighlights":-12,"temperature":8,"saturation":-24,"grain":18,"grainSize":1.5},"nightRecovery":{"exposure":0.35,"highlights":-42,"shadows":38,"denoise":32,"dehaze":9,"vibrance":12,"temperature":-7},"botanicalColor":{"hslGreenHue":-13,"hslGreenSat":30,"hslYellowHue":12,"hslYellowSat":-14,"hslGreenLight":8,"hslMagentaSat":-14,"clarity":9,"vibrance":10}});
  const LOOKS=Object.freeze({
    neutral:{}, portrait:{contrast:5,highlights:-15,shadows:12,vibrance:10,clarity:-8,temperature:5},
    landscape:{contrast:12,vibrance:24,clarity:18,highlights:-12,shadows:10},
    monochrome:{saturation:-100,contrast:15,clarity:10},
    vintage:{sepia:32,contrast:-12,vignette:20,saturation:-20,temperature:12},
    document:{contrast:25,sharpen:25,saturation:-100,white:235},
    ...CREATIVE_LOOKS
  });
  function applyLook(params,name,strength=100){
    if(!Object.hasOwn(LOOKS,name))return clampParams(params);
    const old=clampParams(params),base=defaults(),weight=Math.max(0,Math.min(100,Number(strength)||0))/100;
    for(const k of Object.keys(RANGE))if(!['straighten','perspectiveX','perspectiveY'].includes(k))old[k]=base[k]+((LOOKS[name][k]??base[k])-base[k])*weight;
    old.curve=null;
    return clampParams(old);
  }
  // Deliberately narrow classic TIFF import preflight: one IFD within the
  // inspected prefix, 8-bit gray/RGB, normal orientation, no sub-IFDs.
  // Actual compressed pixel decoding belongs to the existing FFmpeg decoder.
  function tiffImportSize(bytes){
    if(!(bytes instanceof Uint8Array)||bytes.length<14)return null;
    const n=bytes.length,v=new DataView(bytes.buffer,bytes.byteOffset,n);
    const little=bytes[0]===73&&bytes[1]===73;
    if(!little&&!(bytes[0]===77&&bytes[1]===77))return null;
    const u16=i=>v.getUint16(i,little),u32=i=>v.getUint32(i,little);
    if(u16(2)!==42)return null;
    const off=u32(4);if(off<8||off>n-2)return null;
    const count=u16(off),end=off+2+count*12;
    if(!count||count>256||end+4>n||u32(end)!==0)return null;
    const tags=new Map();
    for(let i=off+2;i<end;i+=12){
      const tag=u16(i);if(tags.has(tag)||tag===330)return null;
      tags.set(tag,i);
    }
    function values(tag,max=1){
      const i=tags.get(tag);if(i===undefined)return null;
      const type=u16(i+2),c=u32(i+4),step=type===3?2:type===4?4:0;
      if(!step||!c||c>max)return null;
      const pos=c*step<=4?i+8:u32(i+8);
      if(pos>n-c*step)return null;
      return Array.from({length:c},(_,k)=>step===2?u16(pos+k*step):u32(pos+k*step));
    }
    const width=values(256)?.[0],height=values(257)?.[0],bits=values(258,3),photo=values(262)?.[0],samples=tags.has(277)?values(277)?.[0]:1;
    const orientation=tags.has(274)?values(274)?.[0]:1;
    const sampleFormat=tags.has(339)?values(339,3):[1];
    if(!validImageSize(width,height)||width*height>16e6||!bits||!bits.every(b=>b===8)||orientation!==1||
       !sampleFormat||!sampleFormat.every(x=>x===1)||
       !((samples===1&&bits.length===1&&[0,1].includes(photo))||(samples===3&&bits.length===3&&photo===2)))return null;
    return {width,height};
  }
  // Read bounded image headers before invoking the browser decoder.
  // AVIF and unusual JPEG headers may require decoder fallback.
  function headerSize(bytes){
    if(!(bytes instanceof Uint8Array)||bytes.length<10)return null;
    const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),n=bytes.length;
    const ascii=(o,s)=>o+s.length<=n&&[...s].every((c,i)=>bytes[o+i]===c.charCodeAt(0));
    const size=(width,height)=>({width,height});
    if(n>=24&&bytes[0]===137&&ascii(1,'PNG\r\n\x1a\n')&&ascii(12,'IHDR'))return size(v.getUint32(16),v.getUint32(20));
    if(ascii(0,'GIF87a')||ascii(0,'GIF89a'))return size(v.getUint16(6,true),v.getUint16(8,true));
    if(n>=26&&ascii(0,'BM')){
      const dib=v.getUint32(14,true);
      if(dib===12)return size(v.getUint16(18,true),v.getUint16(20,true));
      if(dib>=40)return size(v.getInt32(18,true),Math.abs(v.getInt32(22,true)));
    }
    if(n>=30&&ascii(0,'RIFF')&&ascii(8,'WEBP')){
      if(ascii(12,'VP8X'))return size(1+bytes[24]+bytes[25]*256+bytes[26]*65536,1+bytes[27]+bytes[28]*256+bytes[29]*65536);
      if(ascii(12,'VP8L')&&bytes[20]===47){const b=v.getUint32(21,true);return size((b&16383)+1,((b>>>14)&16383)+1);}
      if(ascii(12,'VP8 ')&&bytes[23]===157&&bytes[24]===1&&bytes[25]===42)return size(v.getUint16(26,true)&16383,v.getUint16(28,true)&16383);
    }
    if(bytes[0]===255&&bytes[1]===216){
      let i=2;
      while(i+4<=n){
        if(bytes[i++]!==255)break;
        while(i<n&&bytes[i]===255)i++;
        const marker=bytes[i++];if(marker===217||marker===218||i+2>n)break;
        if(marker===1||marker>=208&&marker<=215)continue;
        const len=v.getUint16(i);if(len<2||i+len>n)break;
        if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(marker)&&len>=7)return size(v.getUint16(i+5),v.getUint16(i+3));
        i+=len;
      }
    }
    return simpleAvifSize(bytes);
  }
  // Conservative single-item AVIF metadata subset (32-bit ISO boxes only).
  // Reject grids, auxiliary images, sequences, unknown associations and
  // incomplete metadata rather than guessing dimensions from compressed data.
  function simpleAvifSize(bytes,complete=false){
    if(!(bytes instanceof Uint8Array)||bytes.length<32)return null;
    const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),n=bytes.length;
    const text=(o,l)=>String.fromCharCode(...bytes.subarray(o,o+l));
    function boxes(start,end,allowMdatTail=false){
      const out=[];
      while(start<end){
        if(end-start<8||out.length>=128)return null;
        const size=v.getUint32(start),type=text(start+4,4);
        if(size<8)return null;
        const stop=start+size;
        if(stop>end){
          if(allowMdatTail&&type==='mdat'){out.push({type,p:start+8,end:stop});return out;}
          return null;
        }
        out.push({type,p:start+8,end:stop});start=stop;
      }
      return out;
    }
    const one=(rows,type)=>{const matches=rows?.filter(b=>b.type===type);return matches?.length===1?matches[0]:null;};
    const top=boxes(0,n,!complete);
    if(!top||top[0]?.type!=='ftyp'||top.some(b=>!['ftyp','meta','mdat','free','skip'].includes(b.type)))return null;
    const ft=one(top,'ftyp'),meta=one(top,'meta');if(!ft||!meta||ft.end-ft.p<8||(ft.end-ft.p)%4||meta.end-meta.p<4)return null;
    const brands=[text(ft.p,4)];for(let i=ft.p+8;i<ft.end;i+=4)brands.push(text(i,4));
    if(!brands.includes('avif')||brands.includes('avis')||v.getUint32(meta.p)!==0)return null;
    const children=boxes(meta.p+4,meta.end),pitm=one(children,'pitm'),iinf=one(children,'iinf'),iprp=one(children,'iprp');
    if(!pitm||!iinf||!iprp||pitm.end-pitm.p!==6||v.getUint32(pitm.p)!==0||iinf.end-iinf.p<6||v.getUint32(iinf.p)!==0||v.getUint16(iinf.p+4)!==1)return null;
    const id=v.getUint16(pitm.p+4);if(!id)return null;
    const entries=boxes(iinf.p+6,iinf.end),infe=one(entries,'infe');
    if(entries?.length!==1||!infe||infe.end-infe.p<12||v.getUint32(infe.p)!==0x02000000||v.getUint16(infe.p+4)!==id||text(infe.p+8,4)!=='av01')return null;
    const props=boxes(iprp.p,iprp.end),ipco=one(props,'ipco'),ipma=one(props,'ipma');
    if(!ipco||!ipma||ipma.end-ipma.p<11||v.getUint32(ipma.p)!==0||v.getUint32(ipma.p+4)!==1||v.getUint16(ipma.p+8)!==id)return null;
    const properties=boxes(ipco.p,ipco.end),ispe=one(properties,'ispe'),av1c=one(properties,'av1C');
    if(!ispe||!av1c||ispe.end-ispe.p!==12||v.getUint32(ispe.p)!==0)return null;
    const count=bytes[ipma.p+10];if(ipma.p+11+count!==ipma.end||count>127)return null;
    const indices=Array.from(bytes.subarray(ipma.p+11,ipma.end),x=>x&127);
    if(!indices.includes(properties.indexOf(ispe)+1)||!indices.includes(properties.indexOf(av1c)+1)||indices.some(i=>i<1||i>properties.length))return null;
    return {width:v.getUint32(ispe.p+4),height:v.getUint32(ispe.p+8)};
  }
  // GIF first-frame thumbnails: only accept a complete, bounded single-frame
  // stream; animated GIF remains filename-only until multi-frame validation.
  function staticGif(bytes){
    const d=headerSize(bytes);if(!d||bytes.length<14)return false;
    const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    let p=13,frames=0;
    if(bytes[10]&128)p+=3*(2**((bytes[10]&7)+1));
    const subblocks=()=>{while(p<bytes.length){const size=bytes[p++];if(!size)return true;p+=size;if(p>bytes.length)return false;}return false;};
    while(p<bytes.length){
      const tag=bytes[p++];
      if(tag===0x3b)return frames===1&&p===bytes.length;
      if(tag===0x21){if(p>=bytes.length)return false;p++;if(!subblocks())return false;continue;}
      if(tag!==0x2c||++frames!==1||p+9>bytes.length)return false;
      const x=v.getUint16(p,true),y=v.getUint16(p+2,true),w=v.getUint16(p+4,true),h=v.getUint16(p+6,true),flags=bytes[p+8];p+=9;
      if(!w||!h||x+w>d.width||y+h>d.height)return false;
      if(flags&128)p+=3*(2**((flags&7)+1));
      if(p>=bytes.length||bytes[p]<2||bytes[p]>8)return false;p++;
      if(!subblocks())return false;
    }
    return false;
  }
  function thumbnailPayloadAllowed(bytes,ext){
    return !!thumbnailHeader(bytes,ext)&&(ext==='gif'?staticGif(bytes):ext==='avif'?!!simpleAvifSize(bytes,true):true);
  }
  // Match declared extension to a known static image header.
  function thumbnailHeader(bytes,ext){
    if(!(bytes instanceof Uint8Array)||bytes.length<24)return null;
    const ascii=(o,s)=>o+s.length<=bytes.length&&[...s].every((ch,i)=>bytes[o+i]===ch.charCodeAt(0));
    const png=ext==='png'&&bytes[0]===137&&ascii(1,'PNG\r\n\x1a\n')&&ascii(12,'IHDR');
    const jpeg=(ext==='jpg'||ext==='jpeg')&&bytes[0]===255&&bytes[1]===216;
    const webp=ext==='webp'&&ascii(0,'RIFF')&&ascii(8,'WEBP')&&!(ascii(12,'VP8X')&&(bytes[20]&2));
    const bmp=ext==='bmp'&&ascii(0,'BM');
    const gif=ext==='gif'&&(ascii(0,'GIF87a')||ascii(0,'GIF89a'));
    const avif=ext==='avif'?simpleAvifSize(bytes):null;
    if(!png&&!jpeg&&!webp&&!bmp&&!gif&&!avif)return null;
    const d=avif||headerSize(bytes);
    return d&&validImageSize(d.width,d.height)&&d.width*d.height<=8e6&&Math.max(d.width,d.height)<=8192?{...d,kind:avif?'avif':gif?'gif':webp?'webp':bmp?'bmp':png?'png':'jpeg'}:null;
  }
  // Replacement is transactional: old and candidate bitmaps coexist until
  // the candidate preview is ready. Account for both plus encoded copies
  // and bounded preview surfaces, using the existing conservative work cap.
  // This is an estimate, not a guarantee of decoder/OS allocation.
  function replacementBudget(width,height,encodedBytes,previous=null){
    if(!validImageSize(width,height)||!Number.isSafeInteger(encodedBytes)||encodedBytes<0||encodedBytes>LIMITS.maxFileBytes)return false;
    if(previous&&!validImageSize(previous.width,previous.height))return false;
    const old=previous?previous.width*previous.height*4:0;
    const previews=4*4*LIMITS.previewEdge*LIMITS.previewEdge;
    return old+width*height*4+encodedBytes*2+previews<=LIMITS.exportWorkBytes;
  }
  function validImageSize(w,h){return Number.isSafeInteger(w)&&Number.isSafeInteger(h)&&w>0&&h>0&&w*h<=LIMITS.maxPixels&&Math.max(w,h)<=32768;}
  const EXTS = ['jpg', 'jpeg', 'png', 'webp', 'bmp', 'gif', 'avif'];
  const OUT_FORMATS = { jpeg: { mime: 'image/jpeg', ext: 'jpg' }, png: { mime: 'image/png', ext: 'png' }, webp: { mime: 'image/webp', ext: 'webp' } };

  // A before-preview is transient and cannot outlive document ownership,
  // an export, side-by-side mode or a hidden editor.
  function canHoldComparison(hasBitmap,locked,sideBySide,visible){
    return hasBitmap===true&&locked===false&&sideBySide===false&&visible===true;
  }
  function previewViewport(scale,x,y,width,height,boxWidth,boxHeight){
    const finite=v=>Number.isFinite(v)?v:0;
    scale=Math.max(1,Math.min(3,finite(scale)||1));
    const mx=Math.max(0,(Math.max(0,finite(width))*scale-Math.max(0,finite(boxWidth)))/2),my=Math.max(0,(Math.max(0,finite(height))*scale-Math.max(0,finite(boxHeight)))/2);
    return {scale,x:mx?Math.max(-mx,Math.min(mx,finite(x))):0,y:my?Math.max(-my,Math.min(my,finite(y))):0};
  }
  return { CREATIVE_LOOKS,ICC_LIMIT,inspectIccHeader,rgbMatrixProof,renderRgbProof,MAX_CURVE_POINTS,validCurve,normalizeCurve,curveTable,curvePoints,addCurvePoint,moveCurvePoint,removeCurvePoint,tiffImportSize,pdfLayout,batchCopyName,batchCopyPlan,MAX_MASKS,validMasks,MAX_RETOUCH,validRetouch,normalizeWatermark,drawWatermark,MAX_RED_EYES,validRedEyes,HSL_BANDS,HSL_AXES,freeCrop,canHoldComparison,previewViewport,headerSize,thumbnailHeader,thumbnailPayloadAllowed,validImageSize,replacementBudget,colorHistogram,histogramPlot, markClipping, aspectCrop, applyLook, clarity, resizeOutput, exportReadPlan, exportBudget, editSignature, captureRecipe, applyRecipe, RECIPE_GROUPS, GALLERY_LIMIT, GALLERY_PAGE, galleryRows, galleryView, gallerySummary, parseRatingLibrary, updateRatingLibrary, batchRatingLibrary, RATING_LIMIT, setGalleryRating, galleryNeighbor, createThumbnailCache, galleryPage, galleryFocusIndex, batchInputAllowed, batchExportBudget, MAX_RECIPES, validRecipeLibrary, parseRecipeLibrary, MAX_VIRTUAL_COPIES, VIRTUAL_KEY, virtualSnapshot, validVirtualCopies, parseVirtualCopies, createHistory, applyAuto, LIMITS, RANGE, EXTS, OUT_FORMATS, defaults, clampParams, isNeutral, toneLut, applyColor, denoise, sharpen, geometry, process, histogram, autoParams, previewSize, outputSize };
});
