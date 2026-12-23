'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {createMusicMetadataCache,validPayload}=require('../music-metadata-cache');
const {stableTrackSource}=require('../music-tags');
const payload=(title='Fixture',picture=null)=>({title,artist:'Artist',album:'Album',genre:'Rock',year:'1999',albumartist:null,composer:null,lyricist:null,picture});
async function fixture(t){
 const dir=await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(),'opsis-music-cache-')));
 t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 const file=path.join(dir,'sample.mp3'),store=path.join(dir,'metadata.json');
 await fs.writeFile(file,'synthetic audio identity fixture');
 const make=(options={})=>createMusicMetadataCache({file:store,source:stableTrackSource,flushMs:60000,...options});
 return {dir,file,store,make};
}
test('music metadata cache persists bounded derived records without recording raw source paths',async t=>{
 const {file,store,make}=await fixture(t);let parses=0;
 const readUncached=async()=>{parses++;return payload();};
 const cache=make();
 assert.deepEqual(await cache.read(file,{readUncached}),payload());
 const hit=await cache.read(file,{readUncached});hit.title='modified caller';
 assert.deepEqual(await cache.read(file,{readUncached}),payload());assert.equal(parses,1);
 assert.equal(cache.flush(),true);
 const raw=await fs.readFile(store,'utf8'),state=JSON.parse(raw);
 assert.equal(state.version,1);assert.equal(state.rows.length,1);assert.ok(!raw.includes(file));assert.match(state.rows[0].key,/^[a-f0-9]{64}$/);assert.match(state.rows[0].stamp,/^[a-f0-9]{64}$/);
 const cold=make();assert.deepEqual(await cold.read(file,{readUncached}),payload());assert.equal(parses,1);assert.equal(cold.diagnostics().hits,1);
 assert.equal(await cold.read(file,{allowed:()=>false,readUncached}),null);assert.equal(parses,1);
 assert.equal(cold.clear(),true);assert.deepEqual(JSON.parse(await fs.readFile(store,'utf8')).rows,[]);
});
test('music metadata cache rejects stale identities, missing files and revoked access during parse',async t=>{
 const {file,make}=await fixture(t),cache=make();let parses=0;
 const readUncached=async()=>payload('Title '+(++parses));
 assert.equal((await cache.read(file,{readUncached})).title,'Title 1');
 await fs.appendFile(file,'changed bytes');
 assert.equal((await cache.read(file,{readUncached})).title,'Title 2');
 await fs.appendFile(file,'more bytes');
 assert.equal(await cache.read(file,{readUncached:async()=>{await fs.appendFile(file,'changed while parsing');return payload();}}),null);
 let allowed=true;
 assert.equal(await cache.read(file,{allowed:()=>allowed,readUncached:async()=>{allowed=false;return payload();}}),null);
 assert.equal(cache.diagnostics().entries,0);
 await fs.unlink(file);assert.equal(await cache.read(file,{readUncached}),null);assert.equal(parses,2);
 assert.equal(cache.flush(),true);
});
test('music metadata cache evicts old entries, expires records and skips malformed data',async t=>{
 const {dir,file,store,make}=await fixture(t);let time=1000000,parses=0;
 const readUncached=async()=>{parses++;return payload();},cache=make({maxEntries:2,now:()=>time});
 const b=path.join(dir,'b.mp3'),c=path.join(dir,'c.mp3');await fs.writeFile(b,'b');await fs.writeFile(c,'c');
 await cache.read(file,{readUncached});await cache.read(b,{readUncached});await cache.read(file,{readUncached});await cache.read(c,{readUncached});
 assert.equal(cache.diagnostics().entries,2);assert.equal(cache.diagnostics().evictions,1);assert.equal(parses,3);
 await cache.read(b,{readUncached});assert.equal(parses,4);
 assert.equal(cache.flush(),true);
 time+=31*24*60*60*1000;const cold=make({maxEntries:2,now:()=>time});
 await cold.read(b,{readUncached});assert.equal(parses,5);assert.equal(cold.flush(),true);
 await fs.writeFile(store,'{corrupt json');
 const repaired=make({maxBytes:1024,now:()=>time});await repaired.read(file,{readUncached});assert.equal(parses,6);
 assert.equal(repaired.flush(),true);assert.ok((await fs.stat(store)).size<=1024);
 const huge=payload('x'.repeat(4096));await repaired.read(b,{readUncached:async()=>huge});
 assert.equal(repaired.diagnostics().entries,1);assert.equal(repaired.flush(),true);
 for(const invalid of [{...payload(),extra:true},{...payload(),title:{}},{...payload(),title:'x'.repeat(4097)},payload('x','data:image/png;base64,abc'),payload('x','data:image/jpeg;base64,abc')])assert.equal(validPayload(invalid),false);
 assert.equal(validPayload(payload()),true);
});
test('clearing metadata cache while a read is pending cannot recreate the cleared record',async t=>{
 const {file,store,make}=await fixture(t),cache=make();let complete;
 const work=cache.read(file,{readUncached:()=>new Promise(resolve=>{complete=resolve;})});
 assert.equal(typeof complete,'function');assert.equal(cache.clear(),true);complete(payload());
 assert.deepEqual(await work,payload());assert.equal(cache.diagnostics().entries,0);
 assert.equal(cache.flush(),true);assert.deepEqual(JSON.parse(await fs.readFile(store,'utf8')).rows,[]);
});
test('music cache refuses hard-linked state destinations and preserves the other file',async t=>{
 const {dir,file,store,make}=await fixture(t),other=path.join(dir,'other.json');await fs.writeFile(other,'keep me');
 await fs.link(other,store);
 const cache=make();assert.deepEqual(await cache.read(file,{readUncached:async()=>payload()}),payload());assert.equal(cache.flush(),false);
 assert.equal(await fs.readFile(other,'utf8'),'keep me');
});
test('metadata cache accepts only bounded canonical JPEG thumbnails',()=>{
 // Minimal SOF header fixture tests the same size gate as the existing reader,
 // not full JPEG decoding. Native self-test covers actual decoded covers.
 const jpeg=(w,h)=>'data:image/jpeg;base64,'+Buffer.from([255,216,255,192,0,8,8,h>>8,h&255,w>>8,w&255,0,255,217]).toString('base64');
 assert.equal(validPayload(payload('x',jpeg(384,200))),true);
 assert.equal(validPayload(payload('x',jpeg(385,200))),false);
 assert.equal(validPayload(payload('x',jpeg(0,200))),false);
 assert.equal(validPayload(payload('x',jpeg(200,200).replace(/=+$/,'')+'!')),false);
});
