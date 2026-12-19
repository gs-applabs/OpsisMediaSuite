'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync}=require('node:child_process');
const {createTagUndo,MAX_BATCHES}=require('../music-undo');
const {complete}=require('../music-tags');

function folder(t){
 const dir=fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(),'opsis-undo-')));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 return dir;
}
// A fake completed write: the backup holds the old bytes, the file the new ones.
function write(dir,name,before='before',after='after'){
 const file=path.join(dir,name),backup=file+'.opsis-x.bak';
 fs.writeFileSync(backup,before);fs.writeFileSync(file,after);
 return {file,status:'updated',backup};
}
const read=f=>fs.readFileSync(f,'utf8');

test('undo restores the newest batch only and keeps the backups',async t=>{
 const dir=folder(t),undo=createTagUndo();
 const a=write(dir,'a.mp3'),b=write(dir,'b.mp3');
 assert.equal(await undo.record([a]),1);assert.equal(await undo.record([b,{file:'x',status:'skipped'}]),1);
 assert.deepEqual(undo.peek(),[b.file]);
 assert.deepEqual((await undo.undo()).map(r=>r.status),['restored']);
 assert.equal(read(b.file),'before');assert.equal(read(a.file),'after');assert.equal(read(b.backup),'before');
 await undo.undo();assert.equal(read(a.file),'before');
 assert.deepEqual(await undo.undo(),[]);
});
test('a file or backup changed after the write is never overwritten',async t=>{
 const dir=folder(t),undo=createTagUndo();
 const edited=write(dir,'edited.mp3'),tampered=write(dir,'tampered.mp3'),gone=write(dir,'gone.mp3'),deleted=write(dir,'deleted.mp3');
 await undo.record([edited,tampered,gone,deleted]);
 fs.writeFileSync(edited.file,'edited elsewhere');fs.writeFileSync(tampered.backup,'other');fs.rmSync(gone.backup);fs.rmSync(deleted.file);
 const status=Object.fromEntries((await undo.undo()).map(r=>[path.basename(r.file),r.status]));
 assert.deepEqual(status,{'edited.mp3':'changed','tampered.mp3':'backup-changed','gone.mp3':'backup-missing','deleted.mp3':'changed'});
 assert.equal(read(edited.file),'edited elsewhere');assert.equal(read(tampered.file),'after');assert.equal(read(gone.file),'after');
 assert.equal(fs.existsSync(deleted.file),false);
 assert.deepEqual(fs.readdirSync(dir).filter(f=>f.endsWith('.tmp')),[]);
});
test('cancelling keeps the rest for later and the list is bounded',async t=>{
 const dir=folder(t),undo=createTagUndo();
 const rows=[write(dir,'a.mp3'),write(dir,'b.mp3')];
 await undo.record(rows);let n=0;
 assert.equal((await undo.undo({cancelled:()=>n++>0})).length,1);
 assert.deepEqual(undo.peek(),[rows[0].file]);
 for(let i=0;i<MAX_BATCHES+5;i++)await undo.record([write(dir,'n'+i+'.mp3')]);
 assert.equal(undo.size(),MAX_BATCHES);
});
test('a real MP3 tag write is undone byte for byte',async t=>{
 const dir=folder(t),file=path.join(dir,'song.mp3'),undo=createTagUndo();
 execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-f','lavfi','-i','sine=frequency=440:duration=1','-c:a','libmp3lame','-id3v2_version','3',file]);
 const original=fs.readFileSync(file);
 const result=await complete(file,{title:'Νέος τίτλος'});
 assert.equal(result.status,'updated');assert.notDeepEqual(fs.readFileSync(file),original);
 await undo.record([{file,...result}]);
 assert.deepEqual((await undo.undo()).map(r=>r.status),['restored']);
 assert.deepEqual(fs.readFileSync(file),original);
});
