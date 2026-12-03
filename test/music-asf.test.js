'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync}=require('node:child_process');
const {complete}=require('../music-tags');
const {patchAsf}=require('../music-asf');

function fixture(t,metadata=[]){
 const dir=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),'opsis-wma-')));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const file=path.join(dir,'song.wma');
 execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','sine=frequency=440:duration=2','-c:a','wmav2',...metadata.flatMap(m=>['-metadata',m]),file]);
 return file;
}
const pcm=file=>execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-i',file,'-f','s16le','-'],{maxBuffer:8*1024*1024});
const tags=async file=>(await (await import('music-metadata')).parseFile(file)).common;

test('WMA: only missing tags are added, audio decodes identically and a backup stays',async t=>{
 const file=fixture(t,['album=Keep me']);
 const original=fs.readFileSync(file),audio=pcm(file);
 const values={title:'Ελληνικός τίτλος',artist:'Καλλιτέχνης',album:'Other album',genre:'Rock',year:'2024',composer:'Composer',albumartist:'Band'};
 const result=await complete(file,values);
 assert.equal(result.status,'updated');assert.equal(result.applied.album,undefined);
 const common=await tags(file);
 assert.equal(common.title,values.title);assert.equal(common.artist,values.artist);assert.equal(common.album,'Keep me');
 assert.deepEqual(common.genre,['Rock']);assert.equal(common.year,2024);assert.equal(common.albumartist,'Band');
 assert.deepEqual(pcm(file),audio);
 assert.deepEqual(fs.readFileSync(result.backup),original);
 assert.equal((await complete(file,values)).status,'skipped');
});
test('WMA: protected and signed headers are refused',()=>{
 // GUIDs written the way the ASF specification prints them, converted here to the on-disk byte order
 const disk=text=>{const [a,b,c,d,e]=text.split('-').map(x=>Buffer.from(x,'hex'));return Buffer.concat([a.reverse(),b.reverse(),c.reverse(),d,e]);};
 const object=(id,body)=>{const size=Buffer.alloc(8);size.writeBigUInt64LE(BigInt(24+body.length));return Buffer.concat([id,size,body]);};
 for(const id of ['2211B3FB-BD23-11D2-B4B7-00A0C955FC6E','298AE614-2622-4C17-B935-DAE07EE9289C','2211B3FC-BD23-11D2-B4B7-00A0C955FC6E']){
  const inner=object(disk(id),Buffer.alloc(8)),head=Buffer.alloc(30);
  disk('75B22630-668E-11CF-A6D9-00AA0062CE6C').copy(head);head.writeBigUInt64LE(BigInt(30+inner.length),16);head.writeUInt32LE(1,24);head[28]=1;head[29]=2;
  assert.throws(()=>patchAsf(Buffer.concat([head,inner]),{title:'x'},{},1000),/protected or signed/,id);
 }
});

test('WMA: damaged, resized or foreign data is refused and left untouched',async t=>{
 const file=fixture(t);
 fs.appendFileSync(file,Buffer.alloc(16));
 const before=fs.readFileSync(file);
 await assert.rejects(complete(file,{title:'x'}));
 assert.deepEqual(fs.readFileSync(file),before);
 assert.throws(()=>patchAsf(Buffer.alloc(40),{title:'x'},{},100),/unsupported ASF header/);
 assert.deepEqual(fs.readdirSync(path.dirname(file)),['song.wma']);
});
