'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const backup=require('../renderer/backup');
test('appearance and desktop preferences share validated import and persist values',()=>{
 const values={'waveframe.skin':'ocean','waveframe.lastDarkSkin':'midnight','waveframe.lang':'el','waveframe.layout':'classic','waveframe.btnStyle':'glossy','waveframe.bg':'aurora','waveframe.visMode':'dualWave','waveframe.hueMode':'manual','waveframe.hueValue':'360','waveframe.accentColor':'#ff6600','waveframe.localLockToast':'1','waveframe.automaticFlyout':'0','waveframe.section.settings':'2'};
 assert.deepEqual(backup.sanitize(values),values);
 for(const [key,value] of Object.entries({'waveframe.skin':'fake','waveframe.lang':'zz','waveframe.layout':'wrong','waveframe.btnStyle':'invalid','waveframe.bg':'unsupported','waveframe.visMode':'x','waveframe.hueValue':'361','waveframe.accentColor':'url(x)','waveframe.localLockToast':'yes','waveframe.section.settings':'-1'})){
  assert.equal(backup.sanitize({[key]:value}),null,key);
 }
 const entries=new Map();let writes=0,removes=0;
 const storage={getItem:k=>entries.get(k)??null,setItem:(k,v)=>{writes++;entries.set(k,v);},removeItem:k=>{removes++;entries.delete(k);}};
 assert.equal(backup.persist(storage,'waveframe.skin','ocean'),true);
 assert.equal(backup.persist(storage,'waveframe.skin','ocean'),true);
 assert.equal(writes,1);
 assert.equal(backup.persist(storage,'waveframe.skin','unknown'),false);
 assert.equal(backup.restoreForReload(storage,values),true);
 assert.equal(backup.persist(storage,'waveframe.skin','light'),false);
 assert.equal(backup.persist(storage,'waveframe.section.settings','1'),false);
 assert.equal(backup.remove(storage,'waveframe.accentColor'),false);
 assert.equal(removes,0);
 assert.equal(storage.getItem('waveframe.accentColor'),'#ff6600');
 assert.equal(storage.getItem('waveframe.skin'),'ocean');
 assert.equal(backup.persist(storage,'waveframe.notifyUpdates','0'),true);
 assert.equal(backup.remove(storage,'waveframe.notifyUpdates'),true);
 assert.equal(storage.getItem('waveframe.notifyUpdates'),null);
});
test('main renderer appearance writers use the shared persistence policy',()=>{
 const root=path.join(__dirname,'..','renderer'),source=fs.readFileSync(path.join(root,'app.js'),'utf8');
 for(const key of ['skin','material','accentColor','layout','btnStyle','bg','hueMode','automaticFlyout','localLockToast','minimizeToTray','notifyUpdates','trackNotifications']){
  assert.ok(source.includes("WaveframeBackup.persist(localStorage,'waveframe."+key+"'"),key);
 }
 assert.ok(source.includes("WaveframeBackup.remove(localStorage,'waveframe.accentColor')"));
});

test('validated startup reads reject legacy invalid values without changing stored data',()=>{
 const data=new Map([['waveframe.skin','unknown'],['waveframe.lang','zz'],['waveframe.hueValue','999'],['waveframe.accentColor','bad'],['waveframe.bg','aurora']]);
 const storage={getItem:k=>data.get(k)??null,setItem(){throw Error('read must not write');},removeItem(){throw Error('read must not delete');}};
 assert.equal(backup.readPreference(storage,'waveframe.skin','midnight'),'midnight');
 assert.equal(backup.readPreference(storage,'waveframe.lang','el'),'el');
 assert.equal(backup.readPreference(storage,'waveframe.hueValue','0'),'0');
 assert.equal(backup.readPreference(storage,'waveframe.accentColor'),null);
 assert.equal(backup.readPreference(storage,'waveframe.bg','equalizer'),'aurora');
 assert.equal(data.get('waveframe.skin'),'unknown');
 assert.equal(backup.readPreference({getItem(){throw Error('offline');}},'waveframe.skin','midnight'),'midnight');
});
