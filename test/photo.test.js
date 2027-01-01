'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../renderer/photolib.js');

const img = (w, h, fn) => { const d = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [r, g, b] = fn(x, y); const i = (y * w + x) * 4; d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255; } return { data: d, width: w, height: h }; };
const flat = (v, w = 8, h = 8) => img(w, h, () => [v, v, v]);
const mean = (im) => { let s = 0; for (let i = 0; i < im.data.length; i += 4) s += im.data[i]; return s / (im.data.length / 4); };

test('neutral parameters leave the pixels untouched and never modify the source', () => {
  const src = img(6, 4, (x, y) => [x * 40, y * 60, 128]);
  const copy = new Uint8ClampedArray(src.data);
  const out = P.process(src, P.defaults());
  assert.deepEqual([...out.data], [...copy]);
  assert.deepEqual([...src.data], [...copy]);
  assert.notEqual(out.data, src.data);
  assert.equal(P.isNeutral({}), true); assert.equal(P.isNeutral({ exposure: 0.5 }), false);
});

test('parameters are clamped and sanitised', () => {
  const p = P.clampParams({ exposure: 99, contrast: -500, gamma: 'x', black: 300, white: 10, rotate: 45, crop: { x: -1, y: 2, w: 5, h: 0 }, flipH: 1 });
  assert.equal(p.exposure, 2); assert.equal(p.contrast, -100); assert.equal(p.gamma, 1); assert.ok(p.white > p.black);
  assert.equal(p.rotate, 0); assert.equal(p.flipH, true);
  assert.ok(p.crop.x >= 0 && p.crop.y <= 0.99 && p.crop.x + p.crop.w <= 1.0001 && p.crop.h >= 0.01);
  assert.equal(P.clampParams({ crop: { x: 'a' } }).crop, null);
});

test('exposure, contrast, shadows and highlights move the tones in the right direction', () => {
  assert.ok(mean(P.process(flat(100), { exposure: 1 })) > 150);
  assert.ok(mean(P.process(flat(100), { exposure: -1 })) < 70);
  const lut = P.toneLut(P.clampParams({ contrast: 60 }));
  assert.ok(lut[40] < 40 && lut[220] > 220, 'contrast darkens darks and brightens brights');
  const low = P.toneLut(P.clampParams({ contrast: -60 }));
  assert.ok(low[40] > 40 && low[220] < 220, 'negative contrast flattens');
  assert.ok(P.toneLut(P.clampParams({ shadows: 80 }))[40] > 40, 'shadows lifted');
  assert.ok(P.toneLut(P.clampParams({ highlights: -80 }))[220] < 220, 'highlights recovered');
  assert.ok(P.toneLut(P.clampParams({ shadows: 80 }))[250] === 250 || Math.abs(P.toneLut(P.clampParams({ shadows: 80 }))[250] - 250) <= 3, 'bright end barely moved by shadows');
  const l = P.toneLut(P.clampParams({ black: 50, white: 200 }));
  assert.equal(l[50], 0); assert.equal(l[200], 255);
  for (let i = 1; i < 256; i++) assert.ok(P.toneLut(P.clampParams({ exposure: 0.7, contrast: 40, shadows: 30, highlights: -30 }))[i] >= P.toneLut(P.clampParams({ exposure: 0.7, contrast: 40, shadows: 30, highlights: -30 }))[i - 1] - 1, 'curve stays (almost) monotonic');
});

test('saturation and white balance', () => {
  const px = img(2, 2, () => [200, 100, 50]);
  const gray = P.process(px, { saturation: -100 });
  assert.ok(Math.abs(gray.data[0] - gray.data[1]) <= 1 && Math.abs(gray.data[1] - gray.data[2]) <= 1, 'fully desaturated is gray');
  const sat = P.process(px, { saturation: 60 });
  assert.ok(sat.data[0] - sat.data[2] > px.data[0] - px.data[2]);
  const warm = P.process(flat(120), { temperature: 60 });
  assert.ok(warm.data[0] > warm.data[2]);
  const cool = P.process(flat(120), { temperature: -60 });
  assert.ok(cool.data[2] > cool.data[0]);
  const mag = P.process(flat(120), { tint: 60 });
  assert.ok(mag.data[1] < mag.data[0]);
});

test('sharpen raises edge contrast, flat areas stay flat', () => {
  const edge = img(8, 8, (x) => (x < 4 ? [80, 80, 80] : [160, 160, 160]));
  const out = P.process(edge, { sharpen: 100 });
  assert.ok(out.data[(3) * 4] < 80 && out.data[(4) * 4] > 160, 'overshoot on both sides of the edge');
  assert.equal(out.data[0], 80); assert.equal(out.data[7 * 4], 160);
});

test('denoise lowers noise but keeps a strong edge', () => {
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const noisy = img(24, 24, (x) => { const base = x < 12 ? 60 : 190, n = Math.round((rnd() - 0.5) * 24); return [base + n, base + n, base + n]; });
  const variance = (im, x0, x1) => { let s = 0, s2 = 0, n = 0; for (let y = 2; y < 22; y++) for (let x = x0; x < x1; x++) { const v = im.data[(y * 24 + x) * 4]; s += v; s2 += v * v; n++; } return s2 / n - (s / n) ** 2; };
  const out = P.process(noisy, { denoise: 100 });
  assert.ok(variance(out, 2, 10) < variance(noisy, 2, 10) * 0.6, 'noise reduced');
  assert.ok(out.data[(10 * 24 + 15) * 4] - out.data[(10 * 24 + 8) * 4] > 100, 'edge kept');
});

test('geometry: crop, flips and rotations', () => {
  const src = img(4, 2, (x, y) => [x * 10 + y, 0, 0]);   // values 0 10 20 30 / 1 11 21 31
  const val = (im, x, y) => im.data[(y * im.width + x) * 4];
  const r90 = P.process(src, { rotate: 90 });
  assert.deepEqual([r90.width, r90.height], [2, 4]);
  assert.equal(val(r90, 1, 0), 0, 'top-left of the source ends up top-right after a clockwise turn');
  assert.equal(val(r90, 0, 0), 1);
  const r180 = P.process(src, { rotate: 180 });
  assert.equal(val(r180, 0, 0), 31); assert.equal(val(r180, 3, 1), 0);
  const r270 = P.process(src, { rotate: 270 });
  assert.equal(val(r270, 0, 0), 30);
  const fh = P.process(src, { flipH: true }); assert.equal(val(fh, 0, 0), 30);
  const fv = P.process(src, { flipV: true }); assert.equal(val(fv, 0, 0), 1);
  const cr = P.process(src, { crop: { x: 0.5, y: 0, w: 0.5, h: 1 } });
  assert.deepEqual([cr.width, cr.height], [2, 2]); assert.equal(val(cr, 0, 0), 20);
  assert.deepEqual(P.outputSize(4000, 3000, { rotate: 90, crop: { x: 0, y: 0, w: 0.5, h: 1 } }), { width: 3000, height: 2000 });
});

test('auto enhance stretches a dull image and leaves a full-range one nearly alone', () => {
  const dull = img(32, 32, (x) => { const v = 90 + Math.floor((x / 31) * 70); return [v, v, v]; });
  const p = P.autoParams(dull);
  assert.ok(p.black > 60 && p.white < 200 + 60);
  const out = P.process(dull, p);
  const range = (im) => { let lo = 255, hi = 0; for (let i = 0; i < im.data.length; i += 4) { lo = Math.min(lo, im.data[i]); hi = Math.max(hi, im.data[i]); } return hi - lo; };
  assert.ok(range(out) > range(dull) * 1.4);
  const full = img(32, 32, (x) => { const v = Math.floor((x / 31) * 255); return [v, v, v]; });
  const pf = P.autoParams(full);
  assert.ok(pf.black <= 10 && pf.white >= 245 && pf.gamma > 0.85 && pf.gamma < 1.2);
});

test('preview size keeps the aspect ratio and never upscales; histogram counts every pixel', () => {
  assert.deepEqual(P.previewSize(6000, 3000, 1500), { width: 1500, height: 750, scale: 0.25 });
  assert.equal(P.previewSize(800, 600, 1500).scale, 1);
  const h = P.histogram(flat(10, 5, 5).data); assert.equal(h[10], 25); assert.equal(h.reduce((a, b) => a + b, 0), 25);
});

test('creative photo controls preserve alpha, source and neutral output', () => {
  const P = require('../renderer/photolib.js');
  const img = {data: new Uint8ClampedArray([80,100,120,99, 120,80,40,255]), width:2,height:1};
  const source = Array.from(img.data);
  assert.deepEqual(Array.from(P.process(img,P.defaults()).data),source);
  const out=P.process(img,{vibrance:75,sepia:50});
  assert.notDeepEqual(Array.from(out.data),source);
  assert.equal(out.data[3],99); assert.equal(out.data[7],255);
  assert.deepEqual(Array.from(img.data),source);
  const uniform={data:new Uint8ClampedArray(5*5*4).fill(200),width:5,height:5};
  const v=P.process(uniform,{vignette:100});
  assert.ok(v.data[0]<v.data[(2*5+2)*4]); assert.equal(v.data[3],200);
});

test('parameter history is bounded, independent and clears redo after new edits',()=>{
 const h=P.createHistory({x:0},3);h.push({x:1});h.push({x:2});h.push({x:3});
 assert.equal(h.undo().x,2);assert.equal(h.undo().x,1);assert.equal(h.canUndo(),false);
 const v=h.current();v.x=99;assert.equal(h.current().x,1);h.push({x:4});assert.equal(h.canRedo(),false);
});
test('auto enhance preserves geometry and creative adjustments',()=>{
 const p=P.applyAuto(flat(8,8,90),{...P.defaults(),rotate:90,flipH:true,vignette:70});
 assert.equal(p.rotate,90);assert.equal(p.flipH,true);assert.equal(p.vignette,70);
});

test('resize output preserves aspect ratio, never upscales and validates budget',()=>{
 assert.deepEqual(P.resizeOutput(4000,3000,2048),{width:2048,height:1536});
 assert.deepEqual(P.resizeOutput(100,50,2048),{width:100,height:50});
 assert.equal(P.exportBudget(8000,10000,{},0),false);
 assert.equal(P.exportBudget(4000,3000,{},2048),true);
 assert.equal(P.exportBudget(0,10,{},0),false);
});

test('RGB channels and clarity preserve alpha and source data',()=>{
 const img={width:3,height:1,data:new Uint8ClampedArray([80,80,80,90,120,120,120,100,80,80,80,110])};
 const c=P.process(img,{...P.defaults(),red:100,blue:-100});
 assert.equal(c.data[0],120);assert.equal(c.data[2],40);assert.equal(c.data[3],90);assert.equal(img.data[0],80);
 const crisp=P.process(img,{...P.defaults(),clarity:100});
 assert.ok(crisp.data[4]>120);assert.equal(crisp.data[7],100);
 assert.deepEqual(P.process(img,P.defaults()).data,img.data);
});

test('photo looks retain geometry and blend from neutral',()=>{const p={...P.defaults(),rotate:90,flipH:true,crop:{x:.1,y:.1,w:.5,h:.5}};const q=P.applyLook(p,'monochrome',50);assert.equal(q.saturation,-50);assert.equal(q.rotate,90);assert.equal(q.flipH,true);assert.deepEqual(q.crop,p.crop);assert.equal(p.saturation,0);assert.equal(P.applyLook(q,'portrait',0).contrast,0);});

test('RGB histogram ignores transparent pixels and crop anchors stay inside original',()=>{const r=P.colorHistogram(new Uint8ClampedArray([0,0,0,255,255,0,0,255,0,0,255,0]));assert.equal(r.total,2);assert.equal(r.shadow,1);assert.equal(r.highlight,1);assert.equal(r.blue[255],0);const c=P.aspectCrop(400,200,1,0,100,50);assert.deepEqual(c,{x:.5,y:0,w:.5,h:1});assert.equal(P.aspectCrop(400,200,1,0,0,50).x,0);});

test('crop output size always agrees with actual pixels on odd dimensions and near edges',()=>{for(const width of [3,5,9,13])for(const height of [3,7,11])for(const rotate of [0,90,180,270]){const data=new Uint8ClampedArray(width*height*4),params={...P.defaults(),rotate,crop:{x:.5,y:.5,w:.5,h:.5}};const out=P.geometry({width,height,data},params),size=P.outputSize(width,height,params);assert.equal(out.width,size.width);assert.equal(out.height,size.height);assert.equal(out.data.length,size.width*size.height*4);}});

test('image header preflight catches oversized PNG and reads GIF/JPEG dimensions',()=>{const png=Buffer.alloc(24);Buffer.from([137,80,78,71,13,10,26,10]).copy(png);png.write('IHDR',12);png.writeUInt32BE(20000,16);png.writeUInt32BE(20000,20);assert.deepEqual(P.headerSize(png),{width:20000,height:20000});assert.equal(P.validImageSize(20000,20000),false);const gif=Buffer.from('47494638396140003000','hex');assert.deepEqual(P.headerSize(gif),{width:64,height:48});const jpg=Buffer.from('ffd8ffc0000b080030004001011100','hex');assert.deepEqual(P.headerSize(jpg),{width:64,height:48});assert.equal(P.headerSize(Buffer.alloc(4)),null);});


test('history limits are clamped and export rejects extreme single-axis images',()=>{
 const h=P.createHistory({x:0},0);h.push({x:1});assert.equal(h.canUndo(),false);assert.deepEqual(h.current(),{x:1});
 assert.equal(P.exportBudget(40000,10,P.defaults(),1024),false);
});


test('export readback crop preserves exact full-resolution pixels and geometry',()=>{
 const width=13,height=9,data=Uint8ClampedArray.from({length:width*height*4},(_,i)=>i%256);
 for(const rotate of [0,90,180,270]){
  const params={...P.defaults(),crop:{x:.37,y:.21,w:.5,h:.6},rotate,flipH:true,exposure:.3,denoise:20,sharpen:30,clarity:10};
  const plan=P.exportReadPlan(width,height,params),cropped=new Uint8ClampedArray(plan.width*plan.height*4);
  for(let y=0;y<plan.height;y++)cropped.set(data.subarray(((plan.y+y)*width+plan.x)*4,((plan.y+y)*width+plan.x+plan.width)*4),y*plan.width*4);
  assert.deepEqual(P.process({width:plan.width,height:plan.height,data:cropped},plan.params),P.process({width,height,data},params));
 }
 assert.equal(P.exportBudget(8000,10000,{...P.defaults(),crop:{x:0,y:0,w:.2,h:.2}},2048),true);
 assert.equal(P.exportBudget(8000,10000,P.defaults(),0),false);
});

test('recovered capture date helper writes a single minimal EXIF date in JPEG and PNG',()=>{
 const assert=require('node:assert/strict'),M=require('../photo-metadata');
 const date='2024:07:18 09:14:30',jpeg=Buffer.from([0xff,0xd8,0xff,0xd9]);
 const png=Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de0000000049454e44ae426082','hex');
 for(const [format,bytes] of [['jpeg',jpeg],['png',png]]){
  assert.equal(M.captureDate(bytes),null);
  const out=M.attachCaptureDate(bytes,format,date);
  assert.notEqual(out,bytes);assert.equal(M.captureDate(out),date);
  assert.equal(M.attachCaptureDate(out,format,date),out);
  assert.equal(M.attachCaptureDate(bytes,format,'bad'),bytes);
 }
 assert.equal(M.captureDate(Buffer.alloc(2)),null);
 assert.equal(M.captureDate(null),null);
});

test('preview-only zoom clamps pan and never changes image dimensions',()=>{
 assert.deepEqual(P.previewViewport(2,500,-500,300,200,400,300),{scale:2,x:100,y:-50});
 assert.deepEqual(P.previewViewport(1,500,-500,300,200,400,300),{scale:1,x:0,y:0});
 assert.deepEqual(P.previewViewport(99,0,0,300,200,400,300),{scale:3,x:0,y:0});
});

test('free crop uses bounded source-relative dimensions and the existing export path',()=>{
 assert.deepEqual(P.freeCrop(50,25,100,0),{x:.5,y:0,w:.5,h:.25});
 assert.equal(P.freeCrop(100,100),null);
 assert.deepEqual(P.freeCrop(0,200,100,50),{x:.99,y:0,w:.01,h:1});
 const crop=P.freeCrop(50,50,100,100),plan=P.exportReadPlan(800,600,{crop,rotate:90});
 assert.equal(plan.x,400);assert.equal(plan.y,300);assert.equal(plan.width,400);assert.equal(plan.height,300);
 assert.deepEqual(P.outputSize(800,600,{crop,rotate:90}),{width:300,height:400});
});


test('photo capture date reads bounded WebP EXIF and copies only date to JPEG/PNG',()=>{
 const M=require('../photo-metadata'),date='2024:07:18 09:14:30',jpeg=Buffer.from([0xff,0xd8,0xff,0xd9]);
 const tagged=M.attachCaptureDate(jpeg,'jpeg',date),tiff=tagged.subarray(12,tagged.length-2);
 function webp(payload){
  const riff=Buffer.alloc(12),chunk=Buffer.alloc(8+payload.length+(payload.length&1));
  riff.write('RIFF');riff.writeUInt32LE(4+chunk.length,4);riff.write('WEBP',8);
  chunk.write('EXIF');chunk.writeUInt32LE(payload.length,4);payload.copy(chunk,8);
  return Buffer.concat([riff,chunk]);
 }
 for(const payload of [tiff,Buffer.concat([Buffer.from('Exif\0\0'),tiff])]){
  const source=webp(payload);
  assert.equal(M.captureDate(source),date);
  assert.equal(M.captureDate(source.subarray(0,source.length-2)),null);
  const target=M.attachCaptureDate(jpeg,'jpeg',M.captureDate(source));
  assert.equal(M.captureDate(target),date);
  assert.equal(M.attachCaptureDate(source,'webp',date),source);
  const invalid=Buffer.from(source);invalid.writeUInt32LE(0xffffffff,16);
  assert.equal(M.captureDate(invalid),null);
 }
});


test('picked WebP date after large pixel payload is located by bounded chunk jumps',()=>{
 const M=require('../photo-metadata'),date='2024:07:18 09:14:30',jpeg=Buffer.from([0xff,0xd8,0xff,0xd9]);
 const tiff=M.attachCaptureDate(jpeg,'jpeg',date).subarray(12,-2);
 const image=Buffer.alloc(8+2*1024*1024);image.write('VP8 ');image.writeUInt32LE(image.length-8,4);
 const ex=Buffer.alloc(8+tiff.length);ex.write('EXIF');ex.writeUInt32LE(tiff.length,4);tiff.copy(ex,8);
 const riff=Buffer.alloc(12);riff.write('RIFF');riff.writeUInt32LE(4+image.length+ex.length,4);riff.write('WEBP',8);
 const source=Buffer.concat([riff,image,ex]);
 assert.equal(M.captureDate(source),date);
 assert.equal(M.captureDate(source.subarray(0,1024*1024)),null);
 const corrupt=Buffer.from(source);corrupt.writeUInt32LE(0xffffffff,16);assert.equal(M.captureDate(corrupt),null);
});


test('static WebP date export preserves compressed pixels and validates RIFF layout',()=>{
 const M=require('../photo-metadata'),date='2024:07:18 09:14:30';
 function chunk(name,data){const b=Buffer.alloc(8+data.length+(data.length&1));b.write(name);b.writeUInt32LE(data.length,4);data.copy(b,8);return b;}
 function riff(...chunks){const h=Buffer.alloc(12);h.write('RIFF');h.writeUInt32LE(4+chunks.reduce((n,x)=>n+x.length,0),4);h.write('WEBP',8);return Buffer.concat([h,...chunks]);}
 const lossy=Buffer.from([0,0,0,0x9d,1,0x2a,32,0,24,0]),lossless=Buffer.alloc(5);lossless[0]=0x2f;lossless.writeUInt32LE(31|(23<<14)|0x10000000,1);
 for(const [type,payload,alpha] of [['VP8 ',lossy,false],['VP8L',lossless,true]]){
  const pixels=chunk(type,payload),source=riff(pixels),out=M.attachCaptureDate(source,'webp',date);
  assert.notEqual(out,source);assert.equal(M.captureDate(out),date);assert.equal(out.readUInt32LE(4),out.length-8);
  assert.equal(out[20],alpha?0x18:8);assert.equal(out.readUIntLE(24,3),31);assert.equal(out.readUIntLE(27,3),23);
  assert.deepEqual(out.subarray(30,30+pixels.length),pixels);assert.equal(M.attachCaptureDate(out,'webp',date),out);
  const broken=Buffer.from(source);broken.writeUInt32LE(999,16);assert.equal(M.attachCaptureDate(broken,'webp',date),broken);
  const foreign=riff(pixels,chunk('XMP ',Buffer.from('private')));assert.equal(M.attachCaptureDate(foreign,'webp',date),foreign);
 }
 const ext=Buffer.alloc(10);ext[0]=0x10;ext.writeUIntLE(31,4,3);ext.writeUIntLE(23,7,3);
 const alpha=chunk('ALPH',Buffer.from([0,1])),pixels=chunk('VP8 ',lossy),source=riff(chunk('VP8X',ext),alpha,pixels);
 const out=M.attachCaptureDate(source,'webp',date);assert.equal(M.captureDate(out),date);assert.equal(out[20],0x18);assert.deepEqual(out.subarray(30,30+alpha.length+pixels.length),Buffer.concat([alpha,pixels]));
});


test('static WebP date export retains the bounded encoder ICC profile and its feature flag',()=>{
 const M=require('../photo-metadata'),date='2024:07:18 09:14:30';
 function chunk(name,data){const b=Buffer.alloc(8+data.length+(data.length&1));b.write(name);b.writeUInt32LE(data.length,4);data.copy(b,8);return b;}
 function riff(...chunks){const h=Buffer.alloc(12);h.write('RIFF');h.writeUInt32LE(4+chunks.reduce((n,x)=>n+x.length,0),4);h.write('WEBP',8);return Buffer.concat([h,...chunks]);}
 const ext=Buffer.alloc(10);ext[0]=0x30;ext.writeUIntLE(3,4,3);ext.writeUIntLE(2,7,3);
 const icc=Buffer.alloc(128);icc.writeUInt32BE(128);icc.write('acsp',36);
 const pixels=chunk('VP8 ',Buffer.from([0,0,0,0x9d,1,0x2a,4,0,3,0])),alpha=chunk('ALPH',Buffer.from([0,1]));
 const source=riff(chunk('VP8X',ext),chunk('ICCP',icc),alpha,pixels),out=M.attachCaptureDate(source,'webp',date);
 assert.notEqual(out,source);assert.equal(out[20],0x38);assert.equal(M.captureDate(out),date);
 assert.deepEqual(out.subarray(30,source.length),source.subarray(30));
 const bad=Buffer.from(source);bad.write('oops',30+8+36);assert.equal(M.attachCaptureDate(bad,'webp',date),bad);
 const mismatch=Buffer.from(source);mismatch[20]=0x10;assert.equal(M.attachCaptureDate(mismatch,'webp',date),mismatch);
});

test('hue rotation preserves HSL saturation, lightness, alpha and original pixels',()=>{
 const source={width:3,height:1,data:new Uint8ClampedArray([255,0,0,111,40,120,40,255,90,90,90,0])};
 const before=source.data.slice();
 const out=P.process(source,{hue:120});
 assert.deepEqual([...out.data],[0,255,0,111,40,40,120,255,90,90,90,0]);
 assert.deepEqual(source.data,before);
 assert.equal(P.clampParams({hue:999}).hue,180);
 assert.equal(P.clampParams({hue:NaN}).hue,0);
 const inverse=P.process(out,{hue:-120});assert.deepEqual(inverse.data,before);
});
test('three interior curve points preserve endpoints and monotonicity at extremes',()=>{
 const neutral=P.toneLut(P.defaults());
 assert.equal(neutral[64],64);assert.equal(neutral[128],128);assert.equal(neutral[192],192);
 const curve=P.toneLut({...P.defaults(),curveShadows:100,curveMidtones:-100,curveHighlights:100});
 assert.equal(curve[0],0);assert.equal(curve[255],255);
 assert.ok(curve[64]>neutral[64]);assert.ok(curve[128]<neutral[128]);assert.ok(curve[192]>neutral[192]);
 for(let i=1;i<curve.length;i++)assert.ok(curve[i]>=curve[i-1]);
 const out=P.process(flat(128),{curveMidtones:50});assert.ok(mean(out)>128);
 assert.equal(P.applyLook({...P.defaults(),hue:40,curveMidtones:10},'neutral').hue,0);
});

test('selective HSL edits only the chosen colour range and retains alpha and source',()=>{
 const source={width:4,height:1,data:new Uint8ClampedArray([255,0,0,111,0,255,0,255,0,0,255,70,100,100,100,255])};
 const before=source.data.slice(),out=P.process(source,{hslRedHue:120,hslBlueSat:-100});
 assert.deepEqual([...out.data],[0,255,0,111,0,255,0,255,128,128,128,70,100,100,100,255]);
 assert.deepEqual(source.data,before);
 assert.deepEqual(P.process(source,{hslRedLight:100}).data.subarray(0,4),Uint8ClampedArray.of(255,255,255,111));
 assert.deepEqual(P.process(source,{hslRedLight:-100}).data.subarray(0,4),Uint8ClampedArray.of(0,0,0,111));
 assert.equal(P.clampParams({hslBlueHue:999}).hslBlueHue,180);
 assert.equal(P.applyLook({...P.defaults(),hslRedHue:120},'neutral').hslRedHue,0);
});
test('selective HSL interpolates smoothly across the red-yellow boundary',()=>{
 const source={width:3,height:1,data:new Uint8ClampedArray([255,126,0,255,255,127,0,255,255,128,0,255])};
 const out=P.process(source,{hslRedHue:60});
 for(let i=4;i<out.data.length;i+=4)for(let k=0;k<3;k++)assert.ok(Math.abs(out.data[i+k]-out.data[i-4+k])<5);
});


test('film grain is deterministic, bounded, non-destructive and preserves alpha',()=>{
 const src=flat(128,64,48);src.data[3]=0;src.data[7]=111;const before=new Uint8ClampedArray(src.data);
 const neutral=P.process(src,{grain:0,grainSize:5});assert.deepEqual(neutral.data,before);
 const a=P.process(src,{grain:100,grainSize:1}),b=P.process(src,{grain:100,grainSize:1});
 assert.deepEqual(a.data,b.data);assert.deepEqual(src.data,before);assert.notDeepEqual(a.data,before);assert.deepEqual(a.data.slice(0,4),before.slice(0,4));
 let lo=255,hi=0;for(let i=4;i<a.data.length;i+=4){assert.equal(a.data[i+3],before[i+3]);assert.equal(a.data[i],a.data[i+1]);assert.equal(a.data[i],a.data[i+2]);lo=Math.min(lo,a.data[i]);hi=Math.max(hi,a.data[i]);}
 assert.ok(hi-lo>45);assert.ok(Math.abs(mean(a)-128)<3);assert.notDeepEqual(P.process(src,{grain:100,grainSize:5}).data,a.data);
 assert.equal(P.clampParams({grain:200,grainSize:0}).grain,100);assert.equal(P.clampParams({grainSize:100}).grainSize,5);
 assert.equal(P.applyLook({grain:100,grainSize:5},'neutral').grain,0);
});


test('film grain lattice reuse is byte identical to direct evaluation including transparent gaps',()=>{
 const src=img(37,23,(x,y)=>[(x*17+y*3)%256,(x*5+y*11)%256,(x*13+y*7)%256]);
 for(let i=3;i<src.data.length;i+=4)src.data[i]=i%17===0?0:i%256;
 const noise=(x,y)=>{let n=(Math.imul(x+1,0x9e3779b1)^Math.imul(y+1,0x85ebca77))|0;n=Math.imul(n^(n>>>16),0x7feb352d);n=Math.imul(n^(n>>>15),0x846ca68b);return ((n^(n>>>16))>>>0)/4294967295*2-1;};
 for(const size of [1,1.5,2,5]){
  const expected=new Uint8ClampedArray(src.data),amount=73;
  for(let y=0;y<src.height;y++)for(let x=0;x<src.width;x++){
   const i=(y*src.width+x)*4;if(expected[i+3]===0)continue;
   const gx=x/size,gy=y/size,ix=Math.floor(gx),iy=Math.floor(gy),fx=gx-ix,fy=gy-iy;
   const a=noise(ix,iy)*(1-fx)+noise(ix+1,iy)*fx,b=noise(ix,iy+1)*(1-fx)+noise(ix+1,iy+1)*fx;
   const l=(.2126*expected[i]+.7152*expected[i+1]+.0722*expected[i+2])/255;
   const delta=(a*(1-fy)+b*fy)*amount*.42*(.2+.8*4*l*(1-l));
   expected[i]+=delta;expected[i+1]+=delta;expected[i+2]+=delta;
  }
  assert.deepEqual(P.process(src,{grain:amount,grainSize:size}).data,expected);
 }
});


test('dehaze approximates a neutral veil, preserves alpha and leaves zero strength exact',()=>{
 const clean=img(64,48,(x,y)=>x<32?[30,40,50]:[150,160,170]);
 const fog=img(64,48,(x,y)=>x<32?[98,105,112]:[182,189,196]);
 fog.data[3]=0;fog.data[7]=111;const before=new Uint8ClampedArray(fog.data);
 const restored=P.process(fog,{dehaze:100}),added=P.process(clean,{dehaze:-100});
 assert.deepEqual(P.process(fog,{dehaze:0}).data,before);assert.deepEqual(fog.data,before);
 assert.deepEqual(restored.data.slice(0,4),before.slice(0,4));
 assert.ok(restored.data[4]<fog.data[4]);assert.ok(added.data[0]>clean.data[0]);
 const contrast=d=>d[32*4]-d[4];assert.ok(contrast(restored.data)>contrast(fog.data));assert.ok(contrast(added.data)<contrast(clean.data));
 for(let i=3;i<before.length;i+=4)assert.equal(restored.data[i],before[i]);
 assert.deepEqual(P.process(flat(0),{dehaze:100}).data,flat(0).data);
 assert.equal(P.clampParams({dehaze:999}).dehaze,100);assert.equal(P.clampParams({dehaze:-999}).dehaze,-100);
 assert.equal(P.applyLook({dehaze:50},'neutral').dehaze,0);
});


test('near-clipping overlay shares histogram thresholds, preserves alpha, and is not an edit',()=>{
 const src={width:6,height:1,data:new Uint8ClampedArray([5,4,0,255,6,0,0,255,249,80,40,255,250,10,40,128,255,255,255,0,0,0,0,255])};
 const original=Array.from(src.data),out=P.process(src,{}),stats=P.colorHistogram(out.data);
 assert.equal(stats.total,5);assert.equal(stats.shadow,2);assert.equal(stats.highlight,1);
 assert.equal(P.markClipping(out.data),out.data);
 assert.deepEqual(Array.from(out.data),[0,96,255,255,6,0,0,255,249,80,40,255,255,48,48,128,255,255,255,0,0,96,255,255]);
 assert.deepEqual(Array.from(src.data),original);assert.deepEqual(Array.from(P.process(src,{}).data),original);
});


test('photo edit signature tracks effective edits, crop placement and undo to saved state',()=>{
 const p=P.defaults(),base=P.editSignature(p,'none');
 assert.equal(base,P.editSignature({...p,anchorX:50,freeW:100},'none'));
 assert.notEqual(base,P.editSignature({...p,exposure:1},'none'));
 assert.notEqual(base,P.editSignature(p,'free'));
 assert.notEqual(P.editSignature({...p,freeW:80,anchorX:20},'free'),P.editSignature({...p,freeW:80,anchorX:80},'free'));
 const h=P.createHistory({params:p,cropKey:'none'});h.push({params:{...p,exposure:1},cropKey:'none'});const old=h.undo();assert.equal(P.editSignature(old.params,old.cropKey),base);
});


test('transactional image replacement budgets both decoded bitmaps and compressed copies',()=>{
 const huge={width:8000,height:10000},small={width:64,height:48};
 assert.equal(P.replacementBudget(64,48,1000),true);
 assert.equal(P.replacementBudget(8000,10000,150*1024*1024),true);
 assert.equal(P.replacementBudget(8000,10000,150*1024*1024,huge),false);
 assert.equal(P.replacementBudget(64,48,1000,huge),true);
 assert.equal(P.replacementBudget(8000,10000,150*1024*1024,small),true);
 assert.equal(P.replacementBudget(100000,100000,1000),false);
 assert.equal(P.replacementBudget(64,48,-1),false);
 assert.equal(P.replacementBudget(64,48,P.LIMITS.maxFileBytes+1),false);
});

test('photo session recipe snapshots appearance only and preserves destination geometry',()=>{
 const source={...P.defaults(),exposure:1,contrast:24,hslBlueSat:-30,grain:12,rotate:90,flipH:true,straighten:4,crop:{x:.1,y:.1,w:.8,h:.8},anchorX:20,path:'private.png'};
 const recipe=P.captureRecipe(source);source.exposure=-1;
 assert.equal(recipe.exposure,1);assert.equal(recipe.hslBlueSat,-30);assert.equal(recipe.grain,12);
 for(const k of ['rotate','flipH','flipV','straighten','crop','anchorX','path'])assert.equal(Object.hasOwn(recipe,k),false);
 const dest={...P.defaults(),rotate:270,flipV:true,straighten:-2,anchorX:80,freeW:60,crop:{x:0,y:0,w:.5,h:.5}};
 const applied=P.applyRecipe(dest,recipe);assert.equal(applied.exposure,1);assert.equal(applied.hslBlueSat,-30);assert.equal(applied.rotate,270);assert.equal(applied.flipV,true);assert.equal(applied.straighten,-2);assert.equal(applied.anchorX,80);assert.equal(applied.freeW,60);assert.deepEqual(applied.crop,dest.crop);assert.equal(dest.exposure,0);
 const h=P.createHistory({params:dest,cropKey:'free'});h.push({params:applied,cropKey:'free'});assert.deepEqual(h.undo().params,dest);assert.deepEqual(h.redo().params,applied);
 assert.equal(P.applyRecipe(dest,{...recipe,exposure:99}),null);assert.equal(P.applyRecipe(dest,{...recipe,path:'x'}),null);assert.equal(P.applyRecipe(dest,{...recipe,white:1,black:2}),null);assert.equal(P.applyRecipe(dest,{...recipe,exposure:'1'}),null);assert.equal(P.applyRecipe(dest,null),null);
});

test('named photo recipe library validates strict bounded local and backup data',()=>{
 const recipe=P.captureRecipe({...P.defaults(),exposure:1});const row={name:'Ηλιοβασίλεμα',recipe},rows=[row];
 assert.ok(P.validRecipeLibrary(rows));assert.deepEqual(P.parseRecipeLibrary(JSON.stringify(rows)),rows);assert.deepEqual(P.parseRecipeLibrary(null),[]);assert.equal(P.parseRecipeLibrary('{'),null);assert.equal(P.parseRecipeLibrary(' '.repeat(129*1024)),null);
 for(const invalid of [[{...row,name:' '}],[{...row,name:'x'.repeat(81)}],[{...row,name:'a\nb'}],[{...row,source:'private.png'}],[row,{...row,name:'ΗΛΙΟΒΑΣΊΛΕΜΑ'}],Array.from({length:25},(_,i)=>({...row,name:String(i)})),[{...row,recipe:{...recipe,rotate:90}}]])assert.equal(P.validRecipeLibrary(invalid),false);
 const B=require('../renderer/backup');assert.deepEqual(B.sanitize({'waveframe.photo.recipes':JSON.stringify(rows)}),{'waveframe.photo.recipes':JSON.stringify(rows)});assert.equal(B.sanitize({'waveframe.photo.recipes':JSON.stringify([{...row,source:'private.png'}])}),null);
});

test('recipe groups partition all appearance keys, apply only chosen groups and reject invalid masks',()=>{
 const source={...P.defaults(),exposure:1,black:20,white:200,saturation:40,hslBlueSat:12,grain:60,grainSize:3},recipe=P.captureRecipe(source);
 const groups=Object.values(P.RECIPE_GROUPS).flat();assert.equal(groups.length,44);assert.equal(new Set(groups).size,44);assert.deepEqual([...groups].sort(),Object.keys(recipe).sort());
 const dest={...P.defaults(),exposure:-.5,saturation:-20,grain:10,rotate:90,crop:{x:.1,y:.1,w:.8,h:.8}};
 const tone=P.applyRecipe(dest,recipe,['tone']);assert.equal(tone.exposure,1);assert.equal(tone.black,20);assert.equal(tone.white,200);assert.equal(tone.saturation,-20);assert.equal(tone.grain,10);assert.equal(tone.rotate,90);assert.deepEqual(tone.crop,dest.crop);
 const color=P.applyRecipe(dest,recipe,['color','detail']);assert.equal(color.exposure,-.5);assert.equal(color.saturation,40);assert.equal(color.hslBlueSat,12);assert.equal(color.grain,60);assert.equal(color.grainSize,3);assert.equal(dest.saturation,-20);
 for(const mask of [[],['tone','tone'],['rotate'],['__proto__'],null,'tone'])assert.equal(P.applyRecipe(dest,recipe,mask),null);
 assert.deepEqual(P.applyRecipe(dest,recipe),P.applyRecipe(dest,recipe,Object.keys(P.RECIPE_GROUPS)));
});

test('photo gallery validates bounded rows, deduplicates paths and pages without mutation',()=>{
 const rows=Array.from({length:P.GALLERY_LIMIT},(_,i)=>({path:'C:/photos/'+i+'.png',name:i+'.png'}));
 assert.equal(P.galleryRows(rows).length,P.GALLERY_LIMIT);assert.equal(P.galleryRows([...rows,rows[0]]),null);assert.equal(P.galleryRows([rows[0],{...rows[0],path:rows[0].path.toUpperCase()}]).length,1);assert.equal(P.galleryRows([{path:'x',name:''}]),null);
 assert.equal(P.galleryPage(rows,999).index,11);assert.equal(P.galleryPage(rows,11).rows.length,8);assert.equal(P.galleryPage(rows,-1).index,0);assert.equal(P.galleryPage([],0).count,1);assert.equal(rows.length,P.GALLERY_LIMIT);
});

test('gallery filtering is accent-insensitive and natural sorting does not mutate selection order',()=>{
 const rows=[{path:'C:/a10.png',name:'Άλφα10.png'},{path:'C:/a2.png',name:'Αλφα2.png'},{path:'C:/b.png',name:'Beta.png'}];
 assert.deepEqual(P.galleryView(rows,'αλφα','nameAsc').map(r=>r.path),['C:/a2.png','C:/a10.png']);
 assert.deepEqual(P.galleryView(rows,'αλφα','nameDesc').map(r=>r.path),['C:/a10.png','C:/a2.png']);
 assert.deepEqual(P.galleryView(rows,'missing'),[]);assert.deepEqual(P.galleryView(rows,'','selection'),rows);assert.equal(rows[0].name,'Άλφα10.png');
});


test('gallery keyboard focus navigates filtered rows across pages without wrap',()=>{
 assert.equal(P.galleryFocusIndex(9,7,'ArrowRight'),8);
 assert.equal(P.galleryFocusIndex(9,8,'ArrowDown'),8);
 assert.equal(P.galleryFocusIndex(9,8,'ArrowLeft'),7);
 assert.equal(P.galleryFocusIndex(48,0,'End'),47);
 assert.equal(P.galleryFocusIndex(48,47,'Home'),0);
 assert.equal(P.galleryFocusIndex(9,0,'ArrowUp'),0);
 for(const args of [[0,0,'End'],[P.GALLERY_LIMIT+1,0,'End'],[9,9,'Home'],[9,0,'Enter'],[9,0,' '],[9,0,'Tab']])assert.equal(P.galleryFocusIndex(...args),null);
});


test('serial photo batch input budget rejects oversized or unknown dimensions',()=>{
 assert.equal(P.batchInputAllowed(4000,4000,64*1024*1024),true);
 for(const a of [[4001,4000,100],[8193,1,100],[0,10,100],[10,10,0],[10,10,64*1024*1024+1],[NaN,10,100]])assert.equal(P.batchInputAllowed(...a),false);
});

test('thumbnail header matches extension, rejects animated WebP and invalid dimensions',()=>{
 const w=new Uint8Array(30);w.set(Buffer.from('RIFF'),0);w.set(Buffer.from('WEBPVP8X'),8);w[24]=63;w[27]=31;
 assert.deepEqual(P.thumbnailHeader(w,'webp'),{width:64,height:32,kind:'webp'});
 assert.equal(P.thumbnailHeader(w,'png'),null);w[20]=2;assert.equal(P.thumbnailHeader(w,'webp'),null);w[20]=0;w[25]=64;assert.equal(P.thumbnailHeader(w,'webp'),null);
 const b=new Uint8Array(26);b.set(Buffer.from('BM'));const v=new DataView(b.buffer);v.setUint32(14,40,true);v.setInt32(18,32,true);v.setInt32(22,-24,true);
 assert.deepEqual(P.thumbnailHeader(b,'bmp'),{width:32,height:24,kind:'bmp'});v.setInt32(18,0,true);assert.equal(P.thumbnailHeader(b,'bmp'),null);
});

 test('expanded gallery supports 96 rows and last-page keyboard focus',()=>{
 const rows=Array.from({length:96},(_,i)=>({path:'C:/p'+i+'.png',name:'p'+i+'.png'}));
 assert.equal(P.galleryRows(rows).length,96);assert.equal(P.galleryPage(rows,99).index,11);assert.equal(P.galleryFocusIndex(96,0,'End'),95);assert.equal(P.galleryRows([...rows,rows[0]]),null);
 });

test('combined batch budget includes encoded bytes and resident editor',()=>{
 assert.equal(P.batchExportBudget(4000,4000,64*1024*1024,P.defaults(),0),true);
 assert.equal(P.batchExportBudget(4000,4000,64*1024*1024,P.defaults(),0,{width:8000,height:8000}),false);
 assert.equal(P.batchExportBudget(4001,4000,100,P.defaults()),false);
});
test('bounded static GIF and simple AVIF thumbnail payloads',()=>{
 const gif=Buffer.from('R0lGODdhIAAYAIEAAFBQUAAAAAAAAAAAACwAAAAAIAAYAEAILwABCBxIsKDBgwgTKlzIsKHDhxAjSpxIsaLFixgzatzIsaPHjyBDihxJsqTJjQEBADs=','base64'),avif=Buffer.from('AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAADrbWV0YQAAAAAAAAAhaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAAAAAAAOcGl0bQAAAAAAAQAAAB5pbG9jAAAAAEQAAAEAAQAAAAEAAAETAAAAIwAAAChpaW5mAAAAAAABAAAAGmluZmUCAAAAAAEAAGF2MDFDb2xvcgAAAABqaXBycAAAAEtpcGNvAAAAFGlzcGUAAAAAAAAAIAAAABgAAAAQcGl4aQAAAAADCAgIAAAADGF2MUOBAAwAAAAAE2NvbHJuY2x4AAEADQAGgAAAABdpcG1hAAAAAAAAAAEAAQQBAoMEAAAAK21kYXQSAAoJGBE/dogIaDQgMhQUx4eGZQIIIJ5QAAAARdWbC67woA==','base64');
 assert.deepEqual(P.thumbnailHeader(gif,'gif'),{width:32,height:24,kind:'gif'});
 assert.deepEqual(P.thumbnailHeader(avif,'avif'),{width:32,height:24,kind:'avif'});
 assert.equal(P.thumbnailPayloadAllowed(gif,'gif'),true);assert.equal(P.thumbnailPayloadAllowed(avif,'avif'),true);
 assert.equal(P.thumbnailPayloadAllowed(gif.subarray(0,gif.length-1),'gif'),false);
 assert.equal(P.thumbnailPayloadAllowed(avif.subarray(0,avif.length-1),'avif'),false);
 const huge=Buffer.from(avif);huge.writeUInt32BE(100000,189);assert.equal(P.thumbnailHeader(huge,'avif'),null);
});

test('gallery neighbor follows filtered order without wrapping',()=>{
 const rows=[{path:'a'},{path:'b'},{path:'c'}];
 assert.equal(P.galleryNeighbor(rows,null,1),rows[0]);assert.equal(P.galleryNeighbor(rows,null,-1),null);
 assert.equal(P.galleryNeighbor(rows,'b',1),rows[2]);assert.equal(P.galleryNeighbor(rows,'a',-1),null);
 assert.equal(P.galleryNeighbor(rows,'c',1),null);assert.equal(P.galleryNeighbor(rows,'a',0),null);
});
test('thumbnail cache is bounded LRU and accepts only tiny PNG data URLs',()=>{
 const cache=P.createThumbnailCache(2),src='data:image/png;base64,AAAA';
 assert.equal(cache.put('a','1',src),true);cache.put('b','2',src);cache.get('a');cache.put('c','3',src);
 assert.equal(cache.get('b'),null);assert.equal(cache.get('a').version,'1');assert.equal(cache.size(),2);
 assert.equal(cache.put('d','4','data:image/jpeg;base64,AAAA'),false);cache.clear();assert.equal(cache.size(),0);
});

test('gallery session ratings combine with filename filter and sort; reject unauthorized values',()=>{
 const rows=[{path:'a',name:'Alpha10.png'},{path:'b',name:'Alpha2.png'},{path:'c',name:'Beta.png'}],ratings=new Map();
 assert.equal(P.setGalleryRating(ratings,rows,'a',5),true);assert.equal(P.setGalleryRating(ratings,rows,'b',3),true);
 assert.equal(P.setGalleryRating(ratings,rows,'outside',5),false);assert.equal(P.setGalleryRating(ratings,rows,'a',6),false);
 assert.deepEqual(P.galleryView(rows,'alpha','nameAsc',ratings,3).map(r=>r.path),['b','a']);
 assert.deepEqual(P.galleryView(rows,'alpha','nameAsc',ratings,4).map(r=>r.path),['a']);
 assert.equal(P.setGalleryRating(ratings,rows,'a',0),true);assert.equal(ratings.has('a'),false);
 assert.equal(P.galleryView(rows,'','selection',ratings,0).length,3);
});

test('persistent rating library validates digests, limits and deletion',()=>{
 const key='a'.repeat(64),other='b'.repeat(64);
 assert.equal(P.parseRatingLibrary(null).size,0);
 const raw=P.updateRatingLibrary(new Map(),key,5);
 assert.equal(P.parseRatingLibrary(raw).get(key),5);
 assert.equal(P.updateRatingLibrary(P.parseRatingLibrary(raw),key,0),'[]');
 for(const bad of ['{','[["C:/photo.jpg",5]]',JSON.stringify([[key,6]]),JSON.stringify([[key,4],[key,3]])])assert.equal(P.parseRatingLibrary(bad),null);
 const full=new Map(Array.from({length:P.RATING_LIMIT},(_,i)=>[i.toString(16).padStart(64,'0'),1]));
 assert.equal(P.updateRatingLibrary(full,other,5),null);
 assert.equal(P.parseRatingLibrary(P.updateRatingLibrary(full,'0'.repeat(64),3)).size,P.RATING_LIMIT);
 assert.equal(P.galleryRows([{path:'x',name:'x',ratingKey:key}])[0].ratingKey,key);
});

test('bounded two-axis perspective preserves dimensions, alpha and geometry-free recipes',()=>{
 const w=12,h=10,data=new Uint8ClampedArray(w*h*4);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)data.set([x*20,y*20,30,255],(y*w+x)*4);
 const img={width:w,height:h,data},original=Array.from(data);
 assert.equal(P.geometry(img,P.defaults()),img);
 const edited=P.process(img,{perspectiveX:100,perspectiveY:-100});
 assert.equal(edited.width,w);assert.equal(edited.height,h);assert.notDeepEqual(Array.from(edited.data),original);assert.deepEqual(Array.from(data),original);
 assert.ok(edited.data.every((v,i)=>i%4!==3||v===255));
 assert.equal(Object.hasOwn(P.captureRecipe({perspectiveX:100}),'perspectiveX'),false);
 assert.equal(P.applyRecipe({perspectiveX:40},P.captureRecipe({exposure:1})).perspectiveX,40);
 assert.equal(P.applyLook({perspectiveY:-40},'portrait').perspectiveY,-40);
 assert.equal(P.exportBudget(5000,5000,{perspectiveX:100}),true);
 assert.equal(P.exportBudget(5300,5000,{perspectiveX:100}),false);
});

test('local red-eye correction is spatially bounded, non-destructive and excluded from recipes',()=>{
 const w=20,h=20,data=new Uint8ClampedArray(w*h*4);
 for(let i=0;i<data.length;i+=4)data.set([220,20,40,255],i);
 const img={width:w,height:h,data},spot={x:.525,y:.525,radius:.1},p={redEyes:[spot]};
 const out=P.process(img,p),i=(10*w+10)*4;
 assert.deepEqual(Array.from(out.data.slice(i,i+4)),[30,30,30,255]);
 assert.deepEqual(Array.from(out.data.slice(0,4)),[220,20,40,255]);
 assert.deepEqual(Array.from(data.slice(i,i+4)),[220,20,40,255]);
 assert.equal(P.validRedEyes(Array.from({length:17},()=>spot)),false);
 assert.equal(P.validRedEyes([{...spot,radius:1}]),false);
 assert.equal(P.clampParams({redEyes:[{...spot,x:NaN}]}).redEyes.length,0);
 assert.equal(Object.hasOwn(P.captureRecipe(p),'redEyes'),false);
 assert.deepEqual(P.applyRecipe(p,P.captureRecipe({exposure:1})).redEyes,[spot]);
});

test('watermark validates bounded text and stays document-local',()=>{
  const w={text:'  Δοκιμή  ',position:'br',size:8,opacity:70,color:'#ABCDEF'};
  const n=P.normalizeWatermark(w);assert.deepEqual(n,{...w,text:'Δοκιμή',color:'#abcdef'});
  for(const bad of [{...w,text:'a'.repeat(121)},{...w,text:'a\nb'},{...w,position:'other'},{...w,size:Infinity},{...w,color:'url(x)'},{...w,opacity:0}])assert.equal(P.normalizeWatermark(bad),null);
  assert.deepEqual(P.clampParams({watermark:w}).watermark,n);
  assert.deepEqual(P.exportReadPlan(100,100,{watermark:w}).params.watermark,n);
  assert.notEqual(P.editSignature({watermark:w},'none'),P.editSignature({},'none'));
  assert.equal(Object.hasOwn(P.captureRecipe({watermark:w}),'watermark'),false);
  assert.deepEqual(P.applyLook({watermark:w},'portrait').watermark,n);
});
test('watermark uses bounded existing canvas context and restores state',()=>{
  const calls=[],ctx={save(){calls.push('save')},restore(){calls.push('restore')},fillText(...args){calls.push(args)}};
  assert.equal(P.drawWatermark(ctx,200,100,{text:'X',position:'br',size:10,opacity:50,color:'#ffffff'}),true);
  assert.deepEqual(calls,['save',['X',196.5,96.5,193],'restore']);
  assert.equal(ctx.globalAlpha,.5);assert.equal(ctx.textAlign,'right');assert.equal(ctx.textBaseline,'bottom');
  assert.equal(P.drawWatermark(ctx,200,100,null),false);
});

test('spot clone samples immutable source, preserves alpha and bounds',()=>{
  const s=img(40,40,(x,y)=>x<20?[180,90,30]:[30,60,90]),copy=s.data.slice();
  const r={sx:.25,sy:.5,x:.75,y:.5,radius:.1,mode:'clone'};
  const out=P.process(s,{retouch:[r]});const at=(x,y)=>(y*40+x)*4;
  assert.deepEqual(Array.from(out.data.slice(at(30,20),at(30,20)+4)),[180,90,30,255]);
  assert.deepEqual(Array.from(out.data.slice(at(0,0),at(0,0)+4)),[180,90,30,255]);
  assert.deepEqual(s.data,copy);
  assert.deepEqual(P.process(s,{retouch:[{...r,mode:'heal'}]}).data,s.data);
  assert.equal(P.validRetouch([{...r,sx:NaN}]),false);
  assert.equal(P.validRetouch(Array(17).fill(r)),false);
  assert.equal(Object.hasOwn(P.captureRecipe({retouch:[r]}),'retouch'),false);
  assert.deepEqual(P.exportReadPlan(40,40,{retouch:[r]}).params.retouch,[r]);
  assert.notEqual(P.editSignature({retouch:[r]},'none'),P.editSignature({},'none'));
});
test('retouch skips transparent samples and never changes destination alpha',()=>{
  const s=img(40,40,(x,y)=>x<20?[200,0,0]:[0,50,100]);
  const r={sx:.25,sy:.5,x:.75,y:.5,radius:.1,mode:'clone'};
  const si=(20*40+10)*4,di=(20*40+30)*4;s.data[si+3]=0;s.data[di+3]=127;
  assert.deepEqual(Array.from(P.process(s,{retouch:[r]}).data.slice(di,di+4)),[0,50,100,127]);
});

test('radial masks affect only selected pixels, preserve alpha and source',()=>{
  const s=img(40,40,()=>[100,100,100]),copy=s.data.slice();
  const r={x:.5,y:.5,radius:.25,feather:.5,exposure:1,saturation:0},at=(x,y)=>(y*40+x)*4;
  s.data[at(20,20)+3]=127;copy[at(20,20)+3]=127;
  const out=P.process(s,{masks:[r]});
  assert.deepEqual(Array.from(out.data.slice(at(20,20),at(20,20)+4)),[200,200,200,127]);
  assert.equal(out.data[at(29,20)]>100&&out.data[at(29,20)]<200,true);
  assert.equal(out.data[at(30,20)],100);assert.equal(out.data[at(0,0)],100);
  assert.deepEqual(s.data,copy);
  const c=img(40,40,()=>[200,100,0]),v=P.process(c,{masks:[{...r,exposure:0,saturation:-100}]});
  assert.deepEqual(Array.from(v.data.slice(at(20,20),at(20,20)+4)),[114,114,114,255]);
  assert.equal(P.validMasks([{...r,feather:0}]),false);assert.equal(P.validMasks(Array(9).fill(r)),false);
  assert.equal(Object.hasOwn(P.captureRecipe({masks:[r]}),'masks'),false);
  assert.deepEqual(P.exportReadPlan(40,40,{masks:[r]}).params.masks,[r]);
  assert.notEqual(P.editSignature({masks:[r]},'none'),P.editSignature({},'none'));
});

test('numbered copy names are bounded, deterministic and path-safe',()=>{
  assert.equal(P.batchCopyName('Ταξίδι','A.JPG',0),'Ταξίδι-001.jpg');
  assert.equal(P.batchCopyName('album','image.webp',95),'album-096.webp');
  for(const x of ['../x','x/y','x\\y','x:','.', 'a'.repeat(41),''])assert.equal(P.batchCopyName(x,'a.png',0),null);
  assert.equal(P.batchCopyName('ok','a.exe',0),null);assert.equal(P.batchCopyName('ok','a.png',96),null);
});

test('PDF layout uses fixed paper presets, margins and orientation',()=>{
  assert.deepEqual(P.pdfLayout(120,80),{paper:'A4',landscape:true,width:297,height:210,margin:12,fit:'contain',contentWidth:272,contentHeight:185});
  assert.deepEqual(P.pdfLayout(120,80,{paper:'4x6',orientation:'portrait',margin:5,fit:'cover'}),{paper:'4x6',landscape:false,width:101.6,height:152.4,margin:5,fit:'cover',contentWidth:90.6,contentHeight:141.4});
  for(const options of [null,[],{paper:'A4; color:red'},{margin:0},{margin:Infinity},{fit:'url(x)'},{orientation:'bad'}])assert.equal(P.pdfLayout(120,80,options),null);
  assert.equal(P.pdfLayout(0,80),null);
});

test('TIFF import accepts only bounded single-page classic 8-bit grayscale/RGB',()=>{
  function fixture(little=true){
    const b=Buffer.alloc(86),u16=(i,v)=>little?b.writeUInt16LE(v,i):b.writeUInt16BE(v,i),u32=(i,v)=>little?b.writeUInt32LE(v,i):b.writeUInt32BE(v,i);
    b.write(little?'II':'MM');u16(2,42);u32(4,8);u16(8,6);
    [[256,4,64],[257,4,48],[258,3,8],[262,3,1],[274,3,1],[277,3,1]].forEach(([tag,type,value],j)=>{const i=10+j*12;u16(i,tag);u16(i+2,type);u32(i+4,1);if(type===3)u16(i+8,value);else u32(i+8,value);});
    return b;
  }
  const b=fixture();assert.deepEqual(P.tiffImportSize(b),{width:64,height:48});assert.deepEqual(P.tiffImportSize(fixture(false)),{width:64,height:48});
  let bad=Buffer.from(b);bad.writeUInt32LE(42,82);assert.equal(P.tiffImportSize(bad),null);
  bad=Buffer.from(b);bad.writeUInt16LE(16,42);assert.equal(P.tiffImportSize(bad),null);
  bad=Buffer.from(b);bad.writeUInt32LE(1000000,18);assert.equal(P.tiffImportSize(bad),null);
  bad=Buffer.from(b);bad.writeUInt16LE(6,66);assert.equal(P.tiffImportSize(bad),null);
  assert.equal(P.tiffImportSize(b.subarray(0,30)),null);
});

test('numbered TIFF copies retain their original extension',()=>{assert.equal(P.batchCopyName('album','image.TIFF',0),'album-001.tiff');assert.equal(P.batchCopyName('album','image.tif',1),'album-002.tif');});


// Collage session 1: bounded non-overlapping integer geometry and undistorted crop.
require('node:test')('collage grid and fit',()=>{
 const a=require('node:assert/strict'), C=require('../renderer/collage');
 for(let n=2;n<=12;n++){const cells=C.grid(n,1600,1600);a.equal(cells.length,n);for(let i=0;i<n;i++){const r=cells[i];a.ok(r.x>=12&&r.y>=12&&r.x+r.w<=1588&&r.y+r.h<=1588&&r.w>0&&r.h>0);for(const q of cells.slice(0,i))a.ok(r.x>=q.x+q.w||q.x>=r.x+r.w||r.y>=q.y+q.h||q.y>=r.y+r.h);}}
 a.deepEqual(C.fit(400,200,{x:0,y:0,w:100,h:100}),[100,0,200,200,0,0,100,100]);
 a.deepEqual(C.fit(400,200,{x:0,y:0,w:100,h:100},'contain'),[0,0,400,200,0,25,100,50]);
 a.equal(C.grid(13,1600,1600),null);a.equal(C.grid(2,20,20,80,80),null);a.equal(C.fit(0,20,{x:0,y:0,w:100,h:100}),null);
});


test('collage hero right and bottom preserve hero cell identity and mirror positions',()=>{
 const C=require('../renderer/collage');
 const {w,h}=C.dimensions('4:3');
 const left=C.tiles(5,w,h,'hero-left',12,20),right=C.tiles(5,w,h,'hero-right',12,20);
 const top=C.tiles(5,w,h,'hero-top',12,20),bottom=C.tiles(5,w,h,'hero-bottom',12,20);
 assert.deepEqual(right,left.map(r=>({...r,x:w-r.x-r.w})));
 assert.deepEqual(bottom,top.map(r=>({...r,y:h-r.y-r.h})));
 assert.ok(right[0].x>right[1].x&&bottom[0].y>bottom[1].y);
});
test('collage layout matrix preserves integer bounds, gap and zero-gap coverage',()=>{
 const C=require('../renderer/collage');
 for(const ratio of Object.keys(C.RATIOS))for(const layout of C.LAYOUTS)for(let n=2;n<=12;n++)for(const [gap,margin] of [[0,0],[12,12],[80,80]]){
  const {w,h}=C.dimensions(ratio),cells=C.tiles(n,w,h,layout,gap,margin);
  if(!cells){assert.equal(gap,80);continue;}
  assert.equal(cells.length,n);let area=0;
  for(const [i,r] of cells.entries()){assert.ok(Object.values(r).every(Number.isSafeInteger)&&r.x>=margin&&r.y>=margin&&r.x+r.w<=w-margin&&r.y+r.h<=h-margin&&r.w>0&&r.h>0);area+=r.w*r.h;for(const q of cells.slice(0,i))assert.ok(r.x+r.w+gap<=q.x||q.x+q.w+gap<=r.x||r.y+r.h+gap<=q.y||q.y+q.h+gap<=r.y);}
  if(!gap&&!margin)assert.equal(area,w*h);
 }
 assert.deepEqual(C.dimensions('16:9'),{w:1600,h:900});assert.deepEqual(C.dimensions('9:16'),{w:900,h:1600});assert.equal(C.dimensions('__proto__'),null);
 const opts={ratio:'1:1',layout:'mosaic',fit:'contain',background:'#FF0011',gap:12,margin:12,radius:30};assert.equal(C.options(opts).background,'#ff0011');
 for(const patch of [{radius:81},{gap:-1},{margin:1.5},{background:'url(x)'},{fit:'bad'},{layout:'bad'},{ratio:'bad'}])assert.equal(C.options({...opts,...patch}),null);
});


test('collage cell framing, approved replacement, swap and bounded undo/redo',()=>{
 const C=require('../renderer/collage'),d={x:10,y:20,w:100,h:100};
 assert.deepEqual(C.framedFit(400,200,d,'cover',{zoom:2,x:1,y:-1}),[300,0,100,100,10,20,100,100]);
 assert.deepEqual(C.framedFit(400,200,d,'contain',{zoom:2,x:1,y:0}),[0,0,400,200,-90,20,200,100]);
 assert.equal(C.framedFit(400,200,d,'cover',{zoom:9,x:0,y:0}),null);
 const a=[C.newCell('a'),C.newCell('b')],allowed=['a','b','c'],h=C.cellHistory(a);
 assert.equal(C.editCells(a,{type:'replace',index:0,path:'outside'},allowed),null);
 const zoom=C.editCells(a,{type:'frame',index:0,frame:{zoom:2,x:.5,y:0}},allowed);assert.equal(a[0].zoom,1);assert.ok(h.push(zoom));
 assert.ok(h.push(C.editCells(h.current(),{type:'swap',index:0,target:1},allowed)));assert.equal(h.current()[1].zoom,2);
 assert.ok(h.push(C.editCells(h.current(),{type:'replace',index:1,path:'c'},allowed)));assert.deepEqual(h.current()[1],C.newCell('c'));
 assert.equal(h.undo()[1].path,'a');assert.equal(h.redo()[1].path,'c');h.undo();assert.ok(h.push(C.editCells(h.current(),{type:'replace',index:1,path:'b'},allowed)));assert.equal(h.canRedo(),false);
 for(let i=0;i<50;i++)h.push([C.newCell(String(i)),C.newCell('b')]);let n=0;while(h.canUndo()){h.undo();n++;}assert.equal(n,32);const copy=h.current();copy[0].path='external';assert.notEqual(h.current()[0].path,'external');
});


test('collage project schema, captions, resolution and approved path constraints',()=>{
 const C=require('../renderer/collage');const config={ratio:'16:9',layout:'grid',fit:'cover',background:'#ffffff',gap:12,margin:12,radius:5,title:'Holiday',ink:'#ffffff',frameColor:'#000000',frameWidth:4,textSize:36};
 const value={version:1,config,output:{edge:4096,format:'pdf',quality:92},cells:[C.newCell('a'),{...C.newCell('b'),caption:'Sea'}]};
 const data=C.validateProject(value,['a','b']);assert.ok(data);assert.deepEqual(data.output,{w:4096,h:2304,edge:4096,format:'pdf',quality:92});
 assert.deepEqual(C.parseProject(JSON.stringify(data),['a','b']),data);assert.equal(C.parseProject(JSON.stringify(data),['a']),null);
 assert.equal(C.validateProject({...value,version:2}),null);assert.equal(C.validateProject({...value,output:{edge:8192,format:'png',quality:90}}),null);
 assert.equal(C.validateProject({...value,config:{...config,title:'x'.repeat(121)}}),null);assert.equal(C.validateProject({...value,cells:[C.newCell('a'),{...C.newCell('b'),caption:'x'.repeat(101)}]}),null);
 assert.equal(C.parseProject(' '.repeat(C.PROJECT_LIMIT+1)),null);assert.equal(C.parseProject('{'),null);
 const next=C.editCells(data.cells,{type:'caption',index:0,caption:'Beach'},['a','b']);assert.equal(next[0].caption,'Beach');assert.equal(C.editCells(next,{type:'frame',index:0,frame:{zoom:2,x:0,y:0}},['a','b'])[0].caption,'Beach');
});


test('advanced collage validates shape, rotation, colors and typography',()=>{const C=require('../renderer/collage');for(const shape of C.SHAPES)assert.ok(C.appearance({shape,angle:45,fill:'#ff0044'}));for(const bad of [{shape:'url(x)'},{angle:181},{fill:'red'},{opacity:0},{flipX:1}])assert.equal(C.appearance(bad),null);assert.ok(C.typography({font:'Segoe UI',size:80,color:'#11aaff',x:10,y:90,bold:true}));for(const bad of [{font:'x";url(x)'},{size:161},{x:-1},{align:'bad'}])assert.equal(C.typography(bad),null);const a=[C.newCell('a'),C.newCell('b')];const next=C.editCells(a,{type:'appearance',index:0,appearance:{shape:'heart',angle:25}},['a','b']);assert.equal(next[0].shape,'heart');assert.equal(a[0].shape,'rectangle');assert.equal(C.editCells(next,{type:'frame',index:0,frame:{zoom:2,x:0,y:0}},['a','b'])[0].angle,25);});


test('advanced collage paper formats, decorative layers and free cell geometry',()=>{const C=require('../renderer/collage'),p=require('../renderer/photolib');for(const paper of ['A3','A4','A5','A6','Letter','Legal','Tabloid','4x6','5x7','8x10'])assert.ok(p.pdfLayout(400,200,{paper}));const v={shape:'star',fill:'#ff0000',x:50,y:50,size:15,angle:20,opacity:90};assert.deepEqual(C.ornaments([v]),[v]);assert.equal(C.ornaments(Array(9).fill(v)),null);assert.equal(C.ornaments([{...v,size:101}]),null);assert.equal(C.typography(null),null);assert.equal(C.appearance(null),null);assert.equal(C.appearance({scale:201}),null);assert.deepEqual(C.positionCell({x:0,y:0,w:100,h:100},{scale:200,offsetX:10,offsetY:0},{w:1000,h:1000}),{x:50,y:-50,w:200,h:200});});


test('advanced typography weight, tracking, effects and paper settings are bounded',()=>{const C=require('../renderer/collage');assert.ok(C.typography({weight:800,letterSpacing:4,strike:true,backdropColor:'#ccaa55',outlineColor:'#334455',shadowColor:'#112233'}));for(const bad of [{weight:750},{letterSpacing:31},{shadowColor:'red'},{strike:1}])assert.equal(C.typography(bad),null);assert.deepEqual(C.printSettings({paper:'A3',orientation:'landscape',margin:5,fit:'cover'}),{paper:'A3',orientation:'landscape',margin:5,fit:'cover'});assert.equal(C.printSettings({paper:'custom'}),null);assert.equal(C.printSettings({margin:0}),null);});


test('advanced A2 validates text layers, filters, background grants and scene history',()=>{const C=require('../renderer/collage');assert.deepEqual(Object.keys(C.TEMPLATES).sort(),['wedding','birthday','christmas','travel','scrapbook','minimal','editorial','filmstrip','portfolioContact','geometricGallery'].sort());assert.ok(C.appearance({effect:'sepia',brightness:140,shadow:12}));assert.equal(C.appearance({effect:'url(x)'}),null);assert.equal(C.appearance({contrast:201}),null);assert.match(C.photoFilter(C.appearance({effect:'mono'})),/grayscale/);assert.ok(C.textItems([{text:'Hello',style:{font:'Arial'}}]));assert.equal(C.textItems(Array(9).fill({text:'x',style:{}})),null);const h=C.sceneHistory({cells:[{x:1}],config:{theme:'solid'}});h.push({cells:[{x:2}],config:{theme:'ocean'}});assert.equal(h.undo().config.theme,'solid');assert.equal(h.redo().cells[0].x,2);const p={version:1,config:{ratio:'1:1',layout:'grid',fit:'cover',background:'#ffffff',gap:12,margin:12,radius:0,backgroundPath:'bg'},output:{edge:1600,format:'png',quality:90},cells:[C.newCell('a'),C.newCell('b')]};assert.equal(C.validateProject(p,['a','b']),null);assert.ok(C.validateProject(p,['a','b','bg']));});


test('advanced A2 decorative masks include six extra vector stickers',()=>{const C=require('../renderer/collage');assert.equal(C.SHAPES.length,15);for(const shape of ['sparkle','flower','arrow','cloud','speech','cross'])assert.ok(C.appearance({shape}));});


test('advanced A3 inverse transform matches rotated cell geometry',()=>{const C=require('../renderer/collage'),d={x:10,y:20,w:200,h:100};for(const angle of [-180,-90,-45,0,25,90,180]){const s=C.rotationScale(d,angle),a=angle*Math.PI/180,cx=110,cy=70,x=30,y=-10;const q=C.inversePoint(d,angle,{x:cx+s*(x*Math.cos(a)-y*Math.sin(a)),y:cy+s*(x*Math.sin(a)+y*Math.cos(a))});assert.ok(Math.abs(q.x-(cx+x))<1e-8);assert.ok(Math.abs(q.y-(cy+y))<1e-8);}});

test('free tone curve: validation, neutral storage, bounded editing and monotone interpolation', () => {
  assert.equal(P.normalizeCurve([[0, 0], [255, 255]]), null, 'the diagonal is stored as no curve');
  assert.equal(P.normalizeCurve([[0, 0], [100, 100], [255, 255]]), null);
  assert.deepEqual(P.normalizeCurve([[0, 0], [128, 160], [255, 255]]), [[0, 0], [128, 160], [255, 255]]);
  for (const bad of [[[0, 0]], [[0, 0], [255]], [[1, 0], [255, 255]], [[0, 0], [254, 255]], [[0, 0], [100, 5], [100, 6], [255, 255]], [[0, 0], [300, 5], [255, 255]], [[0, 0], [10.5, 5], [255, 255]], 'x', null, Array.from({ length: 17 }, (_, i) => [i === 16 ? 255 : i * 10, i])]) assert.equal(P.normalizeCurve(bad), null);
  let c = null;
  for (let x = 10; c === null || c.length < P.MAX_CURVE_POINTS; x += 10) { const added = P.addCurvePoint(c, x, x + 5); assert.ok(added); c = added.points; }
  assert.equal(c.length, 16);
  assert.equal(P.addCurvePoint(c, 7, 7), null, 'no more than 16 points');
  assert.equal(P.addCurvePoint(null, 0, 9), null, 'a point cannot share an input level');
  assert.equal(P.removeCurvePoint(c, 0), null);
  assert.equal(P.removeCurvePoint(c, c.length - 1), null);
  assert.equal(P.removeCurvePoint(c, 3).length, 15);
  const pts = [[0, 0], [100, 100], [255, 255]];
  assert.deepEqual(P.moveCurvePoint(pts, 1, 300, 300)[1], [254, 255], 'interior points stay between their neighbours');
  assert.deepEqual(P.moveCurvePoint(pts, 0, 50, 20)[0], [0, 20], 'the end points move only vertically');
  assert.equal(P.moveCurvePoint(pts, 9, 1, 1), null);
  assert.deepEqual(pts, [[0, 0], [100, 100], [255, 255]], 'editing never mutates its input');
  const steep = [[0, 0], [10, 250], [20, 5], [255, 255]], table = P.curveTable(steep);
  for (let x = 0; x < 256; x++) assert.ok(table[x] >= 0 && table[x] <= 255);
  for (const [x, y] of steep) assert.ok(Math.abs(table[x] - y) < 1e-9, 'passes through every point');
  const rising = P.curveTable([[0, 0], [60, 40], [200, 230], [255, 255]]);
  for (let x = 1; x < 256; x++) assert.ok(rising[x] >= rising[x - 1] - 1e-9, 'rising control points give a rising curve');
});

test('free tone curve changes real pixels, survives clamping, recipes and looks', () => {
  const lift = [[0, 0], [128, 200], [255, 255]];
  const base = P.toneLut(P.defaults()), shaped = P.toneLut({ ...P.defaults(), curve: lift });
  assert.equal(base[128], 128);
  assert.ok(shaped[128] >= 198 && shaped[128] <= 202);
  assert.equal(shaped[0], 0); assert.equal(shaped[255], 255);
  const invert = P.toneLut({ ...P.defaults(), curve: [[0, 255], [255, 0]] });
  assert.equal(invert[0], 255); assert.equal(invert[255], 0);
  const img = { width: 2, height: 1, data: new Uint8ClampedArray([128, 128, 128, 255, 40, 40, 40, 255]) };
  const out = P.process(img, { ...P.defaults(), curve: lift });
  assert.ok(out.data[0] >= 198 && out.data[0] <= 202);
  assert.deepEqual([...P.process(img, P.defaults()).data], [...img.data], 'no curve leaves pixels alone');
  assert.equal(P.isNeutral({ ...P.defaults(), curve: [[0, 0], [255, 255]] }), true);
  assert.equal(P.isNeutral({ ...P.defaults(), curve: lift }), false);
  assert.deepEqual(P.clampParams({ curve: lift }).curve, lift);
  assert.equal(P.clampParams({ curve: [[5, 5]] }).curve, null);
  assert.notEqual(P.editSignature({ ...P.defaults(), curve: lift }, 'none'), P.editSignature(P.defaults(), 'none'));
  const recipe = P.captureRecipe({ ...P.defaults(), curve: lift });
  assert.deepEqual(recipe.curve, lift);
  assert.equal(Object.hasOwn(P.captureRecipe(P.defaults()), 'curve'), false, 'recipes without a curve keep their old shape');
  const applied = P.applyRecipe({ ...P.defaults() }, recipe, ['tone']);
  assert.deepEqual(applied.curve, lift);
  assert.equal(P.applyRecipe({ ...P.defaults(), curve: lift }, P.captureRecipe(P.defaults()), ['tone']).curve, null, 'a recipe without a curve clears it');
  assert.deepEqual(P.applyLook({ ...P.defaults(), curve: lift }, 'no-such-look', 100).curve, lift, 'an unknown look changes nothing');
  assert.equal(P.applyLook({ ...P.defaults(), curve: lift }, 'monochrome', 100).curve, null, 'a look replaces the whole tone setting, curve included');
});


test('collage inserts, duplicates and removes cells without changing original files or other edits',()=>{
 const C=require('../renderer/collage'),allowed=['a','b','c'];
 const initial=[{...C.newCell('a'),caption:'Keep',zoom:2,x:.4,angle:25},C.newCell('b')];
 const inserted=C.editCells(initial,{type:'insert',index:0,path:'c'},allowed);
 assert.deepEqual(inserted,[initial[0],C.newCell('c'),initial[1]]);
 const duplicate=C.editCells(inserted,{type:'duplicate',index:0},allowed);
 assert.deepEqual(duplicate[1],initial[0]);assert.notEqual(duplicate[0],duplicate[1]);
 const removed=C.editCells(duplicate,{type:'remove',index:0},allowed);
 assert.deepEqual(removed,inserted);assert.equal(initial.length,2);
 assert.equal(C.editCells(initial,{type:'remove',index:0},allowed),null);
 assert.equal(C.editCells(initial,{type:'insert',index:0,path:'outside'},allowed),null);
 assert.equal(C.editCells(initial,{type:'duplicate',index:0},['b']),null);
 const full=Array.from({length:12},()=>C.newCell('a'));
 assert.equal(C.editCells(full,{type:'insert',index:0,path:'c'},allowed),null);
 assert.equal(C.editCells(full,{type:'duplicate',index:0},allowed),null);
 const history=C.sceneHistory({cells:initial});history.push({cells:inserted});history.push({cells:duplicate});history.push({cells:removed});
 assert.deepEqual(history.undo().cells,duplicate);assert.deepEqual(history.undo().cells,inserted);assert.deepEqual(history.redo().cells,duplicate);
});

test('collage applies only color adjustments across granted cells as one undoable edit',()=>{
 const C=require('../renderer/collage'),allowed=['a','b'];
 const cells=[{...C.newCell('a'),effect:'warm',brightness:125,contrast:110,saturation:80,angle:33,caption:'A'}, {...C.newCell('b'),shape:'heart',offsetX:20,zoom:2,caption:'B'}];
 const next=C.editCells(cells,{type:'lookAll',index:0},allowed);
 assert.deepEqual(next[0],cells[0]);assert.deepEqual(next[1],{...cells[1],effect:'warm',brightness:125,contrast:110,saturation:80});
 assert.equal(C.editCells(next,{type:'lookAll',index:0},allowed),null);
 assert.equal(C.editCells(cells,{type:'lookAll',index:0},['a']),null);
 const hist=C.cellHistory(cells);assert.ok(hist.push(next));assert.deepEqual(hist.undo(),cells);assert.deepEqual(hist.redo(),next);
});


test('reset all collage color adjustments is undoable and preserves geometry, captions and permissions',()=>{
 const C=require('../renderer/collage'),base=[{...C.newCell('a'),brightness:140,angle:20,caption:'A'}, {...C.newCell('b'),effect:'mono',zoom:2,contrast:130}];
 const op={type:'resetLookAll',index:0},out=C.editCells(base,op,['a','b']);
 assert.deepEqual(out,[{...base[0],brightness:100},{...base[1],effect:'none',contrast:100}]);
 assert.equal(C.editCells(out,op,['a','b']),null);assert.equal(C.editCells(base,op,['a']),null);
 const hist=C.sceneHistory({cells:base});hist.push({cells:out});assert.deepEqual(hist.undo().cells,base);assert.deepEqual(hist.redo().cells,out);
});

test('bulk ratings preserve unselected entries, reject invalid keys and capacity atomically',()=>{
 const a='a'.repeat(64),b='b'.repeat(64),c='c'.repeat(64),old=new Map([[a,2],[c,5]]);
 assert.deepEqual([...P.parseRatingLibrary(P.batchRatingLibrary(old,[a,b,b],4))],[[a,4],[c,5],[b,4]]);
 assert.deepEqual([...old],[[a,2],[c,5]]);
 assert.deepEqual([...P.parseRatingLibrary(P.batchRatingLibrary(old,[a],0))],[[c,5]]);
 assert.equal(P.batchRatingLibrary(old,[a,'outside'],5),null);
 const full=new Map(Array.from({length:P.RATING_LIMIT},(_,i)=>[i.toString(16).padStart(64,'0'),1]));
 assert.equal(P.batchRatingLibrary(full,[a,b],5),null);assert.equal(full.size,P.RATING_LIMIT);
});
test('collage all-frame edit preserves captions, color, order and undo; denies unapproved sources',()=>{
 const C=require('../renderer/collage'),rows=[{...C.newCell('a'),zoom:2,x:0.25,y:-0.5,caption:'first'}, {...C.newCell('b'),caption:'second',brightness:20}];
 const changed=C.editCells(rows,{type:'frameAll',index:0},['a','b']);
 assert.equal(changed[1].zoom,2);assert.equal(changed[1].x,0.25);assert.equal(changed[1].caption,'second');assert.equal(changed[1].brightness,20);
 assert.equal(C.editCells(rows,{type:'frameAll',index:0},['a']),null);
 const reset=C.editCells(changed,{type:'resetFrameAll',index:0},['a','b']);
 assert.equal(reset[0].zoom,1);assert.equal(reset[1].y,0);
 const history=C.cellHistory(rows);assert.equal(history.push(changed),true);assert.deepEqual(history.undo(),rows);
});

test('photo ratings use the shared backup schema, reject malformed data and block stale writes after restore',()=>{
 const B=require('../renderer/backup'),key='waveframe.photo.ratings',raw=JSON.stringify([['a'.repeat(64),4],['b'.repeat(64),2]]);
 assert.ok(B.keys.includes(key));
 const m=new Map(),storage={getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};
 assert.equal(B.restoreForReload(storage,{[key]:raw}),true);
 assert.equal(B.canPersist(key),false);
 assert.equal(B.collect(storage)[key],raw);
 for(const invalid of [null,{},[['a'.repeat(64),6]],[['a'.repeat(64),4],['a'.repeat(64),3]],[['C:/private.png',3]]]){
   assert.equal(B.sanitize({[key]:JSON.stringify(invalid)}),null);
   assert.equal(B.restore(storage,{[key]:JSON.stringify(invalid)}),false);
   assert.equal(storage.getItem(key),raw);
 }
});

test('batch copy preview validates the full filtered order before opening a destination',()=>{
  const row=name=>({name});
  assert.deepEqual(P.batchCopyPlan('Δείγμα',[row('x.TIFF')]),['Δείγμα-001.tiff']);
  assert.deepEqual(P.batchCopyPlan('X',[row('z.JPG'),row('a.png')]),['X-001.jpg','X-002.png']);
  for(const rows of [[],null,[row('a.png'),row('b.exe'),row('c.png')],Array(97).fill(row('x.png'))])
    assert.equal(P.batchCopyPlan('X',rows),null);
  assert.equal(P.batchCopyPlan('X',Array(96).fill(row('x.png'))).at(-1),'X-096.png');
});

test('momentary before-preview requires an active unlocked single-image document',()=>{
 for(const a of [false,true])for(const b of [false,true])for(const c of [false,true])for(const d of [false,true])
  assert.equal(P.canHoldComparison(a,b,c,d),a&&!b&&!c&&d);
});

test('collage dividers resize neighbouring places, within limits, and reset when the photos change', () => {
  const C = require('../renderer/collage');
  const cells = ['a', 'b', 'c', 'd'].map(C.newCell), slots = C.tiles(4, 1600, 1600, 'grid', 12, 12);
  const line = slots[0].x + slots[0].w + 6;
  const divider = C.findDivider(slots, 12, { x: line, y: 100 }, 4);
  assert.deepEqual([divider.axis, divider.before, divider.after], ['x', [0, 2], [1, 3]]);
  assert.equal(C.findDivider(slots, 12, { x: 300, y: 300 }, 4), null);
  const moved = C.moveDivider(cells, slots, divider, 100);
  const after = slots.map((d, i) => C.applyEdges(d, moved[i]));
  assert.equal(after[0].w, slots[0].w + 100);
  assert.equal(after[1].w, slots[1].w - 100);
  assert.equal(after[1].x - (after[0].x + after[0].w), 12, 'the gap stays');
  // a place never shrinks below 80 pixels, however far the drag goes
  const far = C.moveDivider(cells, slots, divider, 9999);
  assert.equal(C.applyEdges(slots[1], far[1]).w, 80);
  // swapping photos keeps the places; adding one starts a new grid
  const swapped = C.editCells(moved, { type: 'swap', index: 0, target: 1 }, ['a', 'b', 'c', 'd']);
  assert.deepEqual([swapped[0].path, swapped[0].edgeR, swapped[1].path, swapped[1].edgeL], ['b', 100, 'a', 100]);
  const added = C.editCells(moved, { type: 'add', index: 0, paths: ['e'] }, ['a', 'b', 'c', 'd', 'e']);
  assert.equal(added.length, 5);
  assert.ok(added.every((c) => !c.edgeL && !c.edgeR));
  assert.equal(C.editCells(moved, { type: 'add', index: 0, paths: ['x'] }, ['a']), null);
  const shuffled = C.editCells(moved, { type: 'shuffle', index: 0, order: [3, 2, 1, 0] }, ['a', 'b', 'c', 'd']);
  assert.deepEqual(shuffled.map((c) => c.path), ['d', 'c', 'b', 'a']);
  assert.equal(C.editCells(moved, { type: 'shuffle', index: 0, order: [0, 0, 1, 2] }, []), null);
  const reset = C.editCells(moved, { type: 'resetSizes', index: 0 }, []);
  assert.ok(reset.every((c) => !c.edgeL && !c.edgeR && c.scale === 100));
  assert.equal(C.appearance({ edgeL: 5000 }), null);
  assert.equal(C.appearance({ effect: 'noir' }).effect, 'noir');
});

test('collage arranges itself by date or by what the pictures look like', () => {
  const C = require('../renderer/collage');
  const fact = (date, width, height, hue, saturation, light) => ({ date, width, height, hue, saturation, light });
  const facts = new Map([
    ['a', fact('2024:05:02 10:00:00', 1000, 2000, 240, .8, .3)],
    ['b', fact('2023:01:01 09:00:00', 2000, 1000, 10, .9, .6)],
    ['c', fact('2025:07:09 18:00:00', 1000, 1000, 120, .7, .5)],
    ['d', fact('', 1000, 1000, 15, .9, .62)],
  ]);
  const paths = ['a', 'b', 'c', 'd'], square = C.tiles(4, 1600, 1600, 'grid', 12, 12);
  const named = (mode, slots = square) => C.arrange(mode, paths, facts, slots).map((i) => paths[i]).join('');
  assert.equal(named('dateOld'), 'bacd');
  assert.equal(named('dateNew'), 'cabd');
  assert.equal(named('light'), 'dbca');
  assert.equal(named('color'), 'bdca');
  assert.equal(named('similar'), 'dbca');
  // the portrait photo goes to the tall place, the landscape one to the wide place
  const uneven = [{ w: 500, h: 500 }, { w: 500, h: 500 }, { w: 400, h: 800 }, { w: 800, h: 400 }];
  const fit = named('fit', uneven);
  assert.equal(fit[2], 'a');
  assert.equal(fit[3], 'b');
  assert.equal(C.arrange('dateOld', ['a', 'x'], facts, square.slice(0, 2)), null, 'nothing is guessed for an unread photo');
  assert.equal(C.arrange('random', paths, facts, square), null);
  assert.equal(C.stamp('2020:01:01 00:00:00', 5), '2020:01:01 00:00:00');
  assert.match(C.stamp(null, Date.UTC(2022, 5, 15, 12)), /^2022:06:15 /);
  assert.deepEqual(C.colourFacts([255, 0, 0, 255]), { hue: 0, saturation: 1, light: .299 });
});

test('collage paper preview is released with the current scene and cannot display a stale page',()=>{
 const fs=require('node:fs'),path=require('node:path');
 const read=p=>fs.readFileSync(path.join(__dirname,'..','renderer',p),'utf8'),js=read('collage.js');
 const clear=js.slice(js.indexOf('function clearPaperPreview()'),js.indexOf('// --- selection outline'));
 const preview=js.slice(js.indexOf('function printPreview()'),js.indexOf("for(const id of printIds)$('phCollage'+id).addEventListener('change',()=>{if(!$('phCollagePaperPreview').hidden)"));
 const paper={hidden:false,width:300,height:500},canvas={width:1000,height:500,hidden:false};
 const fixture=new Function('$','canvas','clearGesture','P','locked','visible','config','key','printOptions','fit',
 "let readyKey='current',previewCells=[1];"+clear+preview+";return {release,printPreview};")(
 id=>id==='phCollagePaperPreview'?paper:null,canvas,()=>{}, {pdfLayout:()=>null},()=>false,()=>true,()=>({}),()=> 'current',()=>({}),()=>null);
 fixture.printPreview();assert.equal(paper.hidden,true);assert.equal(paper.width,0);assert.equal(paper.height,0);
 paper.hidden=false;paper.width=300;paper.height=500;
 fixture.release();assert.equal(paper.hidden,true);assert.equal(paper.width,0);assert.equal(paper.height,0);assert.equal(canvas.width,0);
 assert.ok(read('index.html').includes('data-i18n-aria="collage.printPreview" aria-label="Προεπισκόπηση εκτύπωσης"'));
});

test('collage A3 output and print summary use exact paper content geometry',()=>{
 const C=require('../renderer/collage'),P=require('../renderer/photolib');
 const portrait=C.exportSpec(4096,'pdf',92,'A3'),landscape=C.exportSpec(4096,'pdf',92,'A3 ↔');
 assert.deepEqual([portrait.w,portrait.h],[2896,4096]);assert.deepEqual([landscape.w,landscape.h],[4096,2896]);
 const layout=P.pdfLayout(portrait.w,portrait.h,{paper:'A3',orientation:'portrait',margin:12,fit:'contain'});
 const m=C.printSummary(portrait,layout);
 assert.deepEqual(m.paper,[297,420]);assert.deepEqual(m.content,[272,395]);assert.equal(m.cropPercent,0);
 assert.ok(m.ppi>=260&&m.ppi<=280);
 const cover=C.printSummary(landscape,{...layout,fit:'cover'});
 assert.ok(cover.cropPercent>45);assert.deepEqual(cover.placed,[272,395]);assert.ok(cover.ppi<m.ppi);
 assert.equal(C.printSummary(null,layout),null);
 assert.equal(C.printSummary(portrait,{...layout,contentWidth:0}),null);
});

test('shared paper preview draws the exact contain/cover geometry and bounds the canvas',()=>{
 const C=require('../renderer/collage'),P=require('../renderer/photolib');
 const calls=[],source={width:1200,height:800},target={hidden:true,getContext:()=>({fillRect:(...a)=>calls.push(a),drawImage:(...a)=>calls.push(a)})};
 const layout=P.pdfLayout(1200,800,{paper:'A3',orientation:'landscape',margin:12,fit:'contain'});
 assert.equal(C.drawPaperPreview(target,source,layout),true);
 assert.deepEqual([target.width,target.height,target.hidden],[500,354,false]);
 assert.deepEqual(calls[0],[0,0,500,354]);
 const s=500/layout.width,expected=C.fit(1200,800,{x:12*s,y:12*s,w:layout.contentWidth*s,h:layout.contentHeight*s},'contain');
 assert.deepEqual(calls[1],[source,...expected]);
 const cover=P.pdfLayout(1200,800,{paper:'A3',orientation:'portrait',margin:12,fit:'cover'});
 assert.equal(C.drawPaperPreview(target,source,cover),true);assert.deepEqual([target.width,target.height],[354,500]);
 assert.equal(C.drawPaperPreview(target,source,{...cover,contentWidth:9999}),false);
 assert.equal(C.drawPaperPreview(target,source,null),false);
});
test('photo paper preview uses the existing export path, no print or save and exact stale guard',()=>{
 const fs=require('node:fs'),path=require('node:path'),read=p=>fs.readFileSync(path.join(__dirname,'..','renderer',p),'utf8'),js=read('photo.js');
 const branch=js.slice(js.indexOf('if(paperPreview){'),js.indexOf("exportPhase='saving';$('phCancelExport').disabled=true;",js.indexOf('if(paperPreview){')));
 assert.ok(branch.includes('createImageBitmap(new Blob([bytes]')&&branch.includes('source!==bmp')&&branch.includes('previewSignature!==paperSignature()')&&branch.includes('image.close()'));
 assert.ok(!branch.includes('api.collagePrint')&&!branch.includes('api.photoSave')&&!branch.includes('api.photoPdf'));
 assert.match(js,/function schedule\(\)\{syncSlideshow\(\);syncPaperPreview\(\)/);
 assert.ok(read('index.html').includes('id="phPhotoPaperPreview"'));
});

test('virtual photo copies bind canonical complete edit snapshots to exact content keys',()=>{
 const source='a'.repeat(64),snap=P.virtualSnapshot({...P.defaults(),exposure:1,rotate:90,anchorX:40,freeW:60,watermark:{text:'Test',position:'br',size:8,opacity:70,color:'#ffffff'}},'free');
 const row={source,name:'Edit A',snapshot:snap},rows=[row];
 assert.equal(snap.params.rotate,90);assert.equal(snap.params.freeW,60);assert.equal(snap.params.watermark.text,'Test');
 assert.ok(P.validVirtualCopies(rows));assert.deepEqual(P.parseVirtualCopies(JSON.stringify(rows)),rows);
 assert.equal(P.validVirtualCopies([row,{...row,name:'EDIT A'}]),false);
 assert.equal(P.validVirtualCopies([{...row,source:'untrusted path'}]),false);
 assert.equal(P.validVirtualCopies([{...row,snapshot:{...snap,params:{...snap.params,exposure:99}}}]),false);
 assert.equal(P.validVirtualCopies([{...row,snapshot:{...snap,params:{...snap.params,path:'private.png'}}}]),false);
 assert.equal(P.virtualSnapshot({...P.defaults(),freeW:0},'free'),null);
 assert.equal(P.parseVirtualCopies('x'),null);
 assert.equal(P.parseVirtualCopies(' '.repeat(1024*1024+1)),null);
 const B=require('../renderer/backup'),storage=new Map(),api={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)};
 assert.ok(B.persist(api,P.VIRTUAL_KEY,JSON.stringify(rows)));assert.equal(Object.hasOwn(B.collect(api),P.VIRTUAL_KEY),false);
});

test('contact sheet reserves a separate caption band with only the filename and uses the existing grid',()=>{
 const C=require('../renderer/collage');
 for(const ratio of Object.keys(C.RATIOS))for(let n=2;n<=12;n++){
  const {w,h}=C.dimensions(ratio),rows=C.tiles(n,w,h,'contact',12,12);
  assert.deepEqual(rows,C.grid(n,w,h,12,12));
  for(const cell of rows){const a=C.contactSplit(cell,36);assert.ok(a);assert.equal(a.image.h+a.label.h,cell.h);assert.equal(a.label.y,a.image.y+a.image.h);assert.equal(a.image.w,a.label.w);}
 }
 assert.equal(C.contactCaption({path:'C:\\private\\album\\φωτο.png'}),'φωτο.png');
 assert.equal(C.contactCaption({path:'/home/private/image.jpg',caption:'Portrait'}),'Portrait');
 assert.equal(C.contactCaption({path:'/home/private/image.jpg',caption:' '}),'image.jpg');
 assert.equal(C.contactCaption({path:'/home/private/'+ 'α'.repeat(140)+'.png'}).length,100);
 assert.equal(C.contactSplit({x:0,y:0,w:4,h:5},36),null);
 assert.ok(C.options({ratio:'A4',layout:'contact',fit:'contain',background:'#ffffff',gap:12,margin:12,radius:0}));
});

test('ICC header inspection admits bounded tag extents, rejects malformed or ambiguous profiles',()=>{
 const M=require('../photo-metadata');
 const icc=new Uint8Array(152),v=new DataView(icc.buffer),write=(p,s)=>{for(let i=0;i<s.length;i++)icc[p+i]=s.charCodeAt(i);};
 v.setUint32(0,icc.length);icc[8]=4;icc[9]=0x20;write(12,'mntr');write(16,'RGB ');write(20,'XYZ ');write(36,'acsp');v.setUint32(128,1);write(132,'wtpt');v.setUint32(136,144);v.setUint32(140,8);write(144,'XYZ ');
 const expected={status:'embedded',space:'RGB',pcs:'XYZ',deviceClass:'mntr',version:'4.2',bytes:152,tags:1};
 assert.deepEqual(M.inspectIccHeader(icc),expected);
 const concat=(...parts)=>{const a=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));let p=0;for(const x of parts){a.set(x,p);p+=x.length;}return a;};
 const part=(seq,n,bytes)=>{const a=new Uint8Array(18+bytes.length),v=new DataView(a.buffer);a.set([255,226]);v.setUint16(2,a.length-2);a.set(Array.from('ICC_PROFILE\0',s=>s.charCodeAt(0)),4);a[16]=seq;a[17]=n;a.set(bytes,18);return a;};
 const jpeg=concat(new Uint8Array([255,216]),part(2,2,icc.subarray(80)),part(1,2,icc.subarray(0,80)),new Uint8Array([255,218]));
 assert.deepEqual(M.inspectColorProfile(jpeg),expected);
 assert.equal(M.inspectColorProfile(concat(new Uint8Array([255,216]),part(1,2,icc),new Uint8Array([255,218]))).status,'invalid');
 assert.equal(M.inspectColorProfile(concat(new Uint8Array([255,216]),part(1,2,icc),part(1,2,icc),new Uint8Array([255,218]))).status,'invalid');
 assert.equal(M.inspectColorProfile(new Uint8Array([255,216,255,218,0,0,0,0])).status,'none');
 assert.equal(M.inspectColorProfile(jpeg.subarray(0,40)).status,'unknown');
 for(const [offset,value] of [[0,999],[128,0],[136,140],[140,999]]){
  const copy=icc.slice();new DataView(copy.buffer).setUint32(offset,value);assert.equal(M.inspectIccHeader(copy),null);
 }
 const chunk=(name,bytes)=>{const a=new Uint8Array(8+bytes.length+(bytes.length&1));a.set(Array.from(name,s=>s.charCodeAt(0)));new DataView(a.buffer).setUint32(4,bytes.length,true);a.set(bytes,8);return a;};
 const x=new Uint8Array(10);x[0]=32;const body=concat(chunk('VP8X',x),chunk('ICCP',icc),chunk('VP8 ',new Uint8Array(10)));
 const riff=new Uint8Array(12);riff.set([82,73,70,70]);new DataView(riff.buffer).setUint32(4,body.length+4,true);riff.set([87,69,66,80],8);
 assert.deepEqual(M.inspectColorProfile(concat(riff,body)),expected);
 x[0]=0;assert.equal(M.inspectColorProfile(concat(riff,chunk('VP8X',x),chunk('ICCP',icc),chunk('VP8 ',new Uint8Array(10)))).status,'invalid');
 assert.equal(M.inspectColorProfile(new Uint8Array(32)).status,'unknown');
 assert.equal(M.inspectIccHeader(new Uint8Array(1048577)),null);
});

test('PNG iCCP uses real bounded decompression and CRC; explicit sRGB differs from missing or malformed ICC',()=>{
 const M=require('../photo-metadata'),z=require('node:zlib');
 const chunk=(kind,data)=>{const a=Buffer.alloc(data.length+12);a.writeUInt32BE(data.length);a.write(kind,4);Buffer.from(data).copy(a,8);a.writeUInt32BE(z.crc32(a.subarray(4,a.length-4)),a.length-4);return a;};
 const header=Buffer.from([137,80,78,71,13,10,26,10]),idat=chunk('IDAT',Buffer.alloc(1));
 const icc=Buffer.alloc(152);icc.writeUInt32BE(152);icc[8]=4;icc[9]=0x20;icc.write('mntr',12);icc.write('RGB ',16);icc.write('XYZ ',20);icc.write('acsp',36);icc.writeUInt32BE(1,128);icc.write('wtpt',132);icc.writeUInt32BE(144,136);icc.writeUInt32BE(8,140);icc.write('XYZ ',144);
 const tag=chunk('iCCP',Buffer.concat([Buffer.from('Reference\0\0'),z.deflateSync(icc)])),srgb=chunk('sRGB',Buffer.from([0]));
 assert.equal(M.inspectColorProfile(Buffer.concat([header,tag,idat])).status,'embedded');
 assert.equal(M.inspectColorProfile(Buffer.concat([header,srgb,idat])).status,'srgb');
 assert.equal(M.inspectColorProfile(Buffer.concat([header,idat])).status,'none');
 assert.equal(M.inspectColorProfile(Buffer.concat([header,tag,srgb,idat])).status,'invalid');
 const bad=Buffer.from(tag);bad[bad.length-1]^=1;assert.equal(M.inspectColorProfile(Buffer.concat([header,bad,idat])).status,'invalid');
 const bomb=chunk('iCCP',Buffer.concat([Buffer.from('Reference\0\0'),z.deflateSync(Buffer.alloc(1048577))]));assert.equal(M.inspectColorProfile(Buffer.concat([header,bomb,idat])).status,'invalid');
});

test('bounded RGB matrix proof preserves pixels inside gamut, warns or simulates outside, and never mutates original',()=>{
 function matrixFixture(narrow=false){
 const S=[.4360747,.3850649,.1430804,.2225045,.7168786,.0606169,.0139322,.0971045,.7141733],mix=narrow?[.6,.2,.2,.2,.6,.2,.2,.2,.6]:[1,0,0,0,1,0,0,0,1];
 const m=Array.from({length:9},(_,i)=>{const r=Math.floor(i/3)*3,c=i%3;return S[r]*mix[c]+S[r+1]*mix[c+3]+S[r+2]*mix[c+6];});
 const bytes=new Uint8Array(308),v=new DataView(bytes.buffer),write=(p,s)=>{for(let i=0;i<s.length;i++)bytes[p+i]=s.charCodeAt(i);};
 const fixed=(p,x)=>v.setInt32(p,Math.round(x*65536));v.setUint32(0,bytes.length);bytes[8]=4;bytes[9]=32;write(12,'mntr');write(16,'RGB ');write(20,'XYZ ');write(36,'acsp');v.setUint32(128,7);
 const names=['rXYZ','gXYZ','bXYZ','wtpt','rTRC','gTRC','bTRC'];
 names.forEach((key,i)=>{const p=132+i*12,offset=i<4?216+i*20:296;write(p,key);v.setUint32(p+4,offset);v.setUint32(p+8,i<4?20:12);if(i<4){write(offset,'XYZ ');const vals=i===3?[.9642,1,.8249]:[m[i],m[i+3],m[i+6]];vals.forEach((x,j)=>fixed(offset+8+4*j,x));}else write(offset,'curv');});
 return bytes;
}
 const normal=P.rgbMatrixProof(matrixFixture()),narrow=P.rgbMatrixProof(matrixFixture(true));assert.ok(normal&&narrow);
 const source=new Uint8ClampedArray([255,0,0,255,128,128,128,255,0,255,0,0,0,0,0,255,255,255,255,255]);
 const before=Array.from(source),identity=P.renderRgbProof(source,normal,'simulate');assert.equal(identity.outside,0);assert.deepEqual(Array.from(identity.data),before);
 const warn=P.renderRgbProof(source,narrow,'warning');assert.equal(warn.total,4);assert.equal(warn.outside,1);assert.deepEqual(Array.from(warn.data.slice(0,4)),[255,0,255,255]);
 assert.deepEqual(Array.from(warn.data.slice(4)),before.slice(4));
 const sim=P.renderRgbProof(source,narrow,'simulate');assert.equal(sim.outside,1);assert.ok(sim.data[0]<255&&sim.data[1]>0&&sim.data[2]>0);assert.deepEqual(Array.from(sim.data.slice(4)),before.slice(4));assert.deepEqual(Array.from(source),before);
 for(const [offset,str] of [[12,'prtr'],[16,'CMYK'],[132,'A2B0'],[296,'oops']]){const bad=matrixFixture();for(let i=0;i<str.length;i++)bad[offset+i]=str.charCodeAt(i);assert.equal(P.rgbMatrixProof(bad),null);}
 const singular=matrixFixture();singular.set(singular.slice(224,236),244);assert.equal(P.rgbMatrixProof(singular),null);
 assert.equal(P.renderRgbProof(source,narrow,'bad'),null);assert.equal(P.renderRgbProof(new Uint8ClampedArray(16000004),narrow),null);
});

test('six original photo looks change real pixels, preserve source and geometry; zero strength is neutral',()=>{
 const source=img(48,32,(x,y)=>[(x*17+y*3)%256,(x*5+y*13)%256,(x*11+y*7)%256]),before=Array.from(source.data),fingerprints=[];
 assert.equal(Object.keys(P.CREATIVE_LOOKS).length,6);
 for(const id of Object.keys(P.CREATIVE_LOOKS)){
  const recipe=P.applyLook({...P.defaults(),rotate:90,straighten:3,perspectiveX:12,flipH:true},id,100);
  assert.equal(recipe.rotate,90);assert.equal(recipe.straighten,3);assert.equal(recipe.perspectiveX,12);assert.equal(recipe.flipH,true);
  const out=P.process(source,P.applyLook(P.defaults(),id,100));assert.equal(out.width,48);assert.equal(out.height,32);assert.notDeepEqual(Array.from(out.data),before);fingerprints.push(JSON.stringify(Array.from(out.data)));
  assert.deepEqual(Array.from(P.process(source,P.applyLook(P.defaults(),id,0)).data),before);
 }
 assert.equal(new Set(fingerprints).size,6);assert.deepEqual(Array.from(source.data),before);
});
test('four original collage templates use existing validated editable layouts at all supported selection sizes',()=>{
 const C=require('../renderer/collage'),keys=Object.keys(C.CREATIVE_TEMPLATES);assert.equal(keys.length,4);
 for(const key of keys){const a=C.TEMPLATES[key],cfg=C.styleOptions(a);assert.ok(cfg,key);assert.ok(C.SHAPES.includes(a.shape));for(let n=2;n<=12;n++){const cells=C.tiles(n,cfg.w,cfg.h,cfg.layout,cfg.gap,cfg.margin);assert.equal(cells?.length,n,key+' '+n);assert.ok(cells.every(c=>c.x>=0&&c.y>=0&&c.x+c.w<=cfg.w&&c.y+c.h<=cfg.h));}}
});


test('histogram plot preserves endpoints, channel totals and a common linear scale at narrow widths',()=>{
 const pixels=new Uint8ClampedArray([0,0,0,255,255,0,0,255,255,255,255,255,0,0,255,0]);
 const stats=P.colorHistogram(pixels),sum=b=>Array.from(b).reduce((a,v)=>a+v,0);
 const full=P.histogramPlot(stats,'rgb',512);assert.equal(full.columns,256);assert.equal(full.maximum,2);
 assert.equal(full.channels[0][255],2);assert.equal(full.channels[1][0],2);assert.deepEqual(full.channels.map(sum),[3,3,3]);
 const narrow=P.histogramPlot(stats,'rgb',17);assert.equal(narrow.columns,17);assert.deepEqual(narrow.channels.map(sum),[3,3,3]);assert.equal(narrow.channels[0][16],2);
 const one=P.histogramPlot(stats,'luma',1);assert.equal(one.maximum,3);assert.equal(one.channels[0][0],3);
 const empty=P.histogramPlot(P.colorHistogram(new Uint8ClampedArray([255,0,0,0])),'rgb',256);assert.equal(empty.maximum,1);assert.deepEqual(empty.channels.map(sum),[0,0,0]);
});


test('collage overlay pointer metrics preserve scene coordinates and CSS drag threshold',()=>{
 const C=require('../renderer/collage');
 const full=C.previewMetrics(1600,800,{left:10,top:20,width:800,height:400});
 const small=C.previewMetrics(1600,800,{left:10,top:20,width:200,height:100});
 assert.deepEqual(full.point(410,220),{x:800,y:400});
 assert.deepEqual(small.point(110,70),{x:800,y:400});
 assert.equal(full.distance(6,0),3);assert.equal(small.distance(24,0),3);
 assert.equal(small.distance(0,8),1);assert.equal(small.point(NaN,0),null);
 assert.equal(C.previewMetrics(1600,800,{left:0,top:0,width:0,height:100}),null);
 assert.equal(C.previewMetrics(0,800,{left:0,top:0,width:200,height:100}),null);
});
