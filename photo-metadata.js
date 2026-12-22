'use strict';

const { crc32 } = require('node:zlib');
const exif = Buffer.from('Exif\0\0');
const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const datePattern = /^\d{4}:(?:0[1-9]|1[0-2]):(?:0[1-9]|[12]\d|3[01]) (?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/;

// EXIF timestamps are local wall-clock metadata, not UTC instants.
// Validate Gregorian dates without Date's timezone or year-0..99 coercion.
function validCaptureDate(value) {
  if(typeof value!=='string'||!datePattern.test(value))return false;
  const year=Number(value.slice(0,4)),month=Number(value.slice(5,7)),day=Number(value.slice(8,10));
  if(year===0)return false;
  const leap=year%4===0&&(year%100!==0||year%400===0);
  return day<=[31,leap?29:28,31,30,31,30,31,31,30,31,30,31][month-1];
}

function findExif(bytes) {
  if (!Buffer.isBuffer(bytes)) return null;
  const end = Math.min(bytes.length, 1024 * 1024);
  if (bytes.subarray(0, 8).equals(png)) {
    for (let p = 8; p + 12 <= end;) {
      const length = bytes.readUInt32BE(p);
      const type = bytes.toString('ascii', p + 4, p + 8);
      if (p + 12 + length > end || type === 'IDAT') break;
      if (type === 'eXIf') return bytes.subarray(p + 8, p + 8 + length);
      p += 12 + length;
    }
  } else if (end >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') {
    // Skip compressed image payloads by chunk length, without copying or
    // scanning pixel data. A caller may supply a prefix or the complete file.
    // Bound the number of chunk headers and the EXIF payload itself.
    const declaredEnd = 8 + bytes.readUInt32LE(4);
    if (declaredEnd < 12) return null;
    const boundary = Math.min(bytes.length, declaredEnd);
    for (let p = 12, count = 0; p + 8 <= boundary && count++ < 4096;) {
      const length = bytes.readUInt32LE(p + 4);
      const next = p + 8 + length + (length & 1);
      if (next > boundary) break;
      if (bytes.toString('ascii', p, p + 4) === 'EXIF') {
        if (length > 1024 * 1024) return null;
        const chunk = bytes.subarray(p + 8, p + 8 + length);
        return chunk.subarray(0, 6).equals(exif) ? chunk.subarray(6) : chunk;
      }
      p = next;
    }
  } else if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    for (let p = 2; p + 4 <= end && bytes[p] === 0xff;) {
      const marker = bytes[p + 1];
      if (marker === 0xda || marker === 0xd9) break;
      const length = bytes.readUInt16BE(p + 2);
      if (length < 2 || p + 2 + length > end) break;
      if (marker === 0xe1 && length >= 8 && bytes.subarray(p + 4, p + 10).equals(exif)) {
        return bytes.subarray(p + 10, p + 2 + length);
      }
      p += 2 + length;
    }
  }
  return null;
}

function captureDate(bytes) {
  const data = findExif(bytes);
  if (!data || data.length < 8) return null;
  const order = data.toString('ascii', 0, 2);
  if (order !== 'II' && order !== 'MM') return null;
  const little = order === 'II';
  const u16 = (p) => little ? data.readUInt16LE(p) : data.readUInt16BE(p);
  const u32 = (p) => little ? data.readUInt32LE(p) : data.readUInt32BE(p);
  function entry(dir, tag) {
    if (dir < 8 || dir + 2 > data.length) return -1;
    const count = u16(dir);
    if (count > 512 || dir + 2 + 12 * count > data.length) return -1;
    let found=-1;
    for (let p = dir + 2; p < dir + 2 + 12 * count; p += 12) {
      if(u16(p)!==tag)continue;
      if(found!==-1)return -1; // ambiguous duplicate tag
      found=p;
    }
    return found;
  }
  if (u16(2) !== 42) return null;
  const pointer = entry(u32(4), 0x8769);
  if (pointer < 0 || u16(pointer + 2) !== 4 || u32(pointer + 4) !== 1) return null;
  const date = entry(u32(pointer + 8), 0x9003);
  if (date < 0 || u16(date + 2) !== 2 || u32(date + 4) !== 20) return null;
  const start = u32(date + 8);
  if (start < 8 || start + 20 > data.length || data[start + 19] !== 0) return null;
  if(data.subarray(start,start+19).some(b=>b<0x20||b>0x7e))return null;
  const value = data.toString('ascii', start, start + 19);
  return validCaptureDate(value) ? value : null;
}

// Only static WebP layouts produced by the canvas encoder; permit its bounded ICC color profile.
// Preserve compressed image chunks exactly; no pixel decode or re-encode.
function attachWebpDate(bytes,tiff){
  if(bytes.length<20||bytes.length>256*1024*1024-100||
     bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WEBP'||
     bytes.readUInt32LE(4)!==bytes.length-8)return bytes;
  let p=12,extended=null,image=null,alphaChunk=false,icc=false;
  for(let count=0;p<bytes.length&&count++<4;){
    if(p+8>bytes.length)return bytes;
    const type=bytes.toString('ascii',p,p+4),length=bytes.readUInt32LE(p+4),start=p+8,next=start+length+(length&1);
    if(next>bytes.length)return bytes;
    if(type==='VP8X'&&p===12&&length===10&&!extended){
      const flags=bytes[start];
      if((flags&~0x30)!==0||bytes[start+1]||bytes[start+2]||bytes[start+3])return bytes;
      extended={flags,width:bytes.readUIntLE(start+4,3)+1,height:bytes.readUIntLE(start+7,3)+1};
    }else if(type==='ICCP'&&extended&&!icc&&!alphaChunk&&!image&&length>=128&&length<=1024*1024){
      if(bytes.readUInt32BE(start)!==length||bytes.toString('ascii',start+36,start+40)!=='acsp')return bytes;
      icc=true;
    }else if(type==='ALPH'&&extended&&!image&&!alphaChunk&&length>0){
      alphaChunk=true;
    }else if(type==='VP8 '&&!image&&length>=10&&!(bytes[start]&1)&&
       bytes[start+3]===0x9d&&bytes[start+4]===1&&bytes[start+5]===0x2a){
      image={width:bytes.readUInt16LE(start+6)&0x3fff,height:bytes.readUInt16LE(start+8)&0x3fff,alpha:alphaChunk};
    }else if(type==='VP8L'&&!image&&!alphaChunk&&length>=5&&bytes[start]===0x2f){
      const bits=bytes.readUInt32LE(start+1);if(bits>>>29)return bytes;
      image={width:(bits&0x3fff)+1,height:((bits>>>14)&0x3fff)+1,alpha:!!(bits&0x10000000)};
    }else return bytes;
    p=next;
  }
  if(p!==bytes.length||!image||!image.width||!image.height)return bytes;
  if(extended&&(extended.width!==image.width||extended.height!==image.height||!!(extended.flags&0x10)!==image.alpha||!!(extended.flags&0x20)!==icc))return bytes;
  const vp8x=Buffer.alloc(18);vp8x.write('VP8X');vp8x.writeUInt32LE(10,4);
  vp8x[8]=0x08|(image.alpha?0x10:0)|(icc?0x20:0);
  vp8x.writeUIntLE(image.width-1,12,3);vp8x.writeUIntLE(image.height-1,15,3);
  const metadata=Buffer.alloc(8+tiff.length);metadata.write('EXIF');metadata.writeUInt32LE(tiff.length,4);tiff.copy(metadata,8);
  const pixels=bytes.subarray(extended?30:12),riff=Buffer.from(bytes.subarray(0,12));
  riff.writeUInt32LE(4+vp8x.length+pixels.length+metadata.length,4);
  return Buffer.concat([riff,vp8x,pixels,metadata]);
}

function attachCaptureDate(bytes, format, value) {
  if (!Buffer.isBuffer(bytes) || !validCaptureDate(value) || findExif(bytes)) return bytes;
  const tiff = Buffer.alloc(64);
  tiff.write('II');
  tiff.writeUInt16LE(42, 2);
  tiff.writeUInt32LE(8, 4);
  tiff.writeUInt16LE(1, 8);
  tiff.writeUInt16LE(0x8769, 10);
  tiff.writeUInt16LE(4, 12);
  tiff.writeUInt32LE(1, 14);
  tiff.writeUInt32LE(26, 18);
  tiff.writeUInt16LE(1, 26);
  tiff.writeUInt16LE(0x9003, 28);
  tiff.writeUInt16LE(2, 30);
  tiff.writeUInt32LE(20, 32);
  tiff.writeUInt32LE(44, 36);
  tiff.write(value, 44, 'ascii');

  if (format === 'webp') return attachWebpDate(bytes,tiff);
  if (format === 'jpeg' && bytes[0] === 0xff && bytes[1] === 0xd8) {
    const header = Buffer.from([0xff, 0xe1, 0, 0]);
    header.writeUInt16BE(2 + exif.length + tiff.length, 2);
    const afterJfif = bytes.length > 6 && bytes[2] === 0xff && bytes[3] === 0xe0 ? 4 + bytes.readUInt16BE(4) : 2;
    const insert = afterJfif <= bytes.length ? afterJfif : 2;
    return Buffer.concat([bytes.subarray(0, insert), header, exif, tiff, bytes.subarray(insert)]);
  }
  if (format === 'png' && bytes.length >= 33 && bytes.subarray(0, 8).equals(png) && bytes.toString('ascii', 12, 16) === 'IHDR') {
    const chunk = Buffer.alloc(12 + tiff.length);
    chunk.writeUInt32BE(tiff.length);
    chunk.write('eXIf', 4);
    tiff.copy(chunk, 8);
    chunk.writeUInt32BE(crc32(chunk.subarray(4, chunk.length - 4)), chunk.length - 4);
    return Buffer.concat([bytes.subarray(0, 33), chunk, bytes.subarray(33)]);
  }
  return bytes;
}

// Read-only bounded ICC inspection; this validates the header and tag
// extents, not a profile's transform, gamut, conformance or device accuracy.
// No profile bytes or arbitrary description strings leave the parser.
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
function inspectColorProfile(data,inflate=bytes=>require('node:zlib').inflateSync(bytes,{maxOutputLength:ICC_LIMIT}),crc=bytes=>require('node:zlib').crc32(bytes)){
  const state=status=>({status}),unknown=()=>state('unknown'),invalid=()=>state('invalid');
  if(!(data instanceof Uint8Array)||data.length<8)return unknown();
  const v=new DataView(data.buffer,data.byteOffset,data.byteLength),sig=(p,n=4)=>String.fromCharCode(...data.subarray(p,p+n)),be=p=>v.getUint32(p),le=p=>v.getUint32(p,true),profile=b=>inspectIccHeader(b)||invalid();
  try{
    if([137,80,78,71,13,10,26,10].every((x,i)=>data[i]===x)){
      let found=null;
      for(let p=8,count=0;p+8<=data.length&&p<4*ICC_LIMIT&&count++<4096;){
        const len=be(p),kind=sig(p+4),start=p+8,next=p+12+len;
        if(kind==='IDAT')return found||state('none');
        if(next>data.length)return found?.status==='invalid'?found:unknown();
        if(kind==='iCCP'||kind==='sRGB'){
          if(found||len>ICC_LIMIT||crc(data.subarray(p+4,start+len))!==be(start+len))return invalid();
          if(kind==='sRGB'){if(len!==1||data[start]>3)return invalid();found=state('srgb');}
          else{
            const chunk=data.subarray(start,start+len),zero=chunk.indexOf(0);
            if(zero<1||zero>79||zero+2>=len||chunk[zero+1]!==0)return invalid();
            found=profile(inflate(chunk.subarray(zero+2)));if(found.status==='invalid')return found;
          }
        }
        if(kind==='IEND')return unknown();
        p=next;
      }
      return unknown();
    }
    if(data[0]===255&&data[1]===216){
      const parts=new Map();let total=0,size=0;
      for(let p=2,count=0;p+2<=data.length&&p<4*ICC_LIMIT&&count++<4096;){
        if(data[p++]!==255)return unknown();while(p<data.length&&data[p]===255)p++;
        const marker=data[p++];
        if(marker===218||marker===217){
          if(!total)return state('none');if(parts.size!==total)return invalid();
          const joined=new Uint8Array(size);let offset=0;
          for(let i=1;i<=total;i++){const part=parts.get(i);if(!part)return invalid();joined.set(part,offset);offset+=part.length;}return profile(joined);
        }
        if(p+2>data.length)return unknown();
        const len=v.getUint16(p),start=p+2,end=p+len;if(len<2||end>data.length)return unknown();
        if(marker===226&&len>=14&&sig(start,12)==='ICC_PROFILE\0'){
          if(len<17)return invalid();const seq=data[start+12],num=data[start+13],part=data.subarray(start+14,end);
          if(!num||!seq||seq>num||total&&num!==total||parts.has(seq)||(size+=part.length)>ICC_LIMIT)return invalid();
          total=num;parts.set(seq,part);
        }
        p=end;
      }
      return unknown();
    }
    if(data.length>=12&&sig(0)==='RIFF'&&sig(8)==='WEBP'){
      const declared=8+le(4);if(declared<12)return invalid();
      let found=null,extended=false,flag=false;
      for(let p=12,count=0;p+8<=Math.min(declared,data.length)&&count++<4096;){
        const kind=sig(p),len=le(p+4),start=p+8,next=start+len+(len&1);
        if(next>declared)return invalid();
        if(['VP8 ','VP8L','ANIM','ANMF'].includes(kind))return flag!==!!found?invalid():found||state('none');
        if(next>data.length)return unknown();
        if(kind==='VP8X'){if(extended||p!==12||len!==10)return invalid();extended=true;flag=!!(data[start]&32);}
        if(kind==='ICCP'){if(found||!extended||!flag||len>ICC_LIMIT)return invalid();found=profile(data.subarray(start,start+len));if(found.status==='invalid')return found;}
        p=next;
      }
      return unknown();
    }
  }catch{return invalid();}
  return unknown();
}

module.exports = { captureDate, attachCaptureDate, inspectColorProfile, inspectIccHeader };
