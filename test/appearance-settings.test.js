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

const {EventEmitter}=require('node:events');
const {bindMaterial}=require('../window-material');
function materialFixture(platform='win32',release='10.0.22621') {
 const theme=new EventEmitter(),win=new EventEmitter(),contents=new EventEmitter();
 const calls=[],messages=[];
 let dead=false,contentsDead=false,full=false,failMaterial='',failTransparent=false;
 win.webContents=contents;
 win.isDestroyed=()=>dead;contents.isDestroyed=()=>contentsDead;
 win.isFullScreen=()=>full;
 win.setBackgroundMaterial=v=>{calls.push(['material',v]);if(v===failMaterial)throw Error('material failed');};
 win.setBackgroundColor=v=>{calls.push(['color',v]);if(failTransparent&&v==='#00000000')throw Error('color failed');};
 contents.send=(...args)=>{if(contentsDead)throw Error('closed');messages.push(args);};
 const apply=bindMaterial(win,theme,platform,release);
 return {theme,win,contents,calls,messages,apply,last:()=>messages.at(-1),full:v=>{full=v;win.emit(v?'enter-full-screen':'leave-full-screen');},fail:v=>{failMaterial=v;},failColor:v=>{failTransparent=v;},crash:()=>contents.emit('render-process-gone'),destroy:()=>{dead=true;contentsDead=true;win.emit('closed');}};
}
test('native material applies only on supported Windows and restores the requested material after restriction',()=>{
 const f=materialFixture();
 f.apply('mica');assert.deepEqual(f.last(),['appearance:material','mica',false]);
 f.full(true);assert.deepEqual(f.last(),['appearance:material','none',true]);
 f.full(false);assert.deepEqual(f.last(),['appearance:material','mica',false]);
 f.theme.prefersReducedTransparency=true;f.theme.emit('updated');
 assert.deepEqual(f.last(),['appearance:material','none',true]);
 f.theme.prefersReducedTransparency=false;f.theme.shouldUseHighContrastColors=true;f.theme.emit('updated');
 assert.deepEqual(f.last(),['appearance:material','none',true]);
 f.theme.shouldUseHighContrastColors=false;f.theme.emit('updated');
 assert.deepEqual(f.last(),['appearance:material','mica',false]);
 f.apply('acrylic');assert.deepEqual(f.last(),['appearance:material','acrylic',false]);
 f.apply('invalid');assert.deepEqual(f.last(),['appearance:material','none',false]);
 for(const x of [materialFixture('linux'),materialFixture('win32','10.0.19045')]){
   x.apply('acrylic');assert.equal(x.calls.length,0);assert.deepEqual(x.last(),['appearance:material','none',true]);
 }
});
test('failed native material or background transition rolls back to opaque and does not report success',()=>{
 const f=materialFixture();f.apply('mica');f.fail('acrylic');f.apply('acrylic');
 assert.deepEqual(f.last(),['appearance:material','none',true]);
 assert.deepEqual(f.calls.slice(-2),[['color','#0b0b14'],['material','none']]);
 f.fail('');f.failColor(true);f.apply('acrylic');
 assert.deepEqual(f.last(),['appearance:material','none',true]);
 f.failColor(false);f.apply('acrylic');
 assert.deepEqual(f.last(),['appearance:material','acrylic',false]);
});
test('renderer recovery replays the material and closing detaches all listeners',()=>{
 const f=materialFixture();f.apply('mica');f.crash();
 assert.deepEqual(f.calls.slice(-2),[['color','#0b0b14'],['material','none']]);
 f.contents.emit('did-finish-load');
 assert.deepEqual(f.last(),['appearance:material','mica',false]);
 f.destroy();const n=f.messages.length;f.apply('acrylic');f.theme.emit('updated');
 assert.equal(f.messages.length,n);
 assert.equal(f.theme.listenerCount('updated'),0);
 assert.equal(f.contents.listenerCount('render-process-gone'),0);
 assert.equal(f.contents.listenerCount('did-finish-load'),0);
 assert.equal(f.win.listenerCount('enter-full-screen'),0);
});

test('OPSIS.UI adapter retains the exact approved CSS bytes on every checkout',()=>{
 const root=path.join(__dirname,'..');
 const actual=fs.readFileSync(path.join(root,'renderer','opsis-ui6.css'));
 const digest=require('node:crypto').createHash('sha256').update(actual).digest('hex');
 assert.equal(digest,'1a7b018b755b97a540d8835b1a1e2d969e914968631ab5cdaa0b576a57126b30');
 assert.match(fs.readFileSync(path.join(root,'renderer','styles.css'),'utf8'),/@import\s+url\(["']?\.\/opsis-ui6\.css["']?\)\s*;/);
});

test('OPSIS.UI renderer manifest identifies the released stable design adapter',()=>{
 const root=path.join(__dirname,'..','renderer');
 const m=JSON.parse(fs.readFileSync(path.join(root,'opsis-ui6.manifest.json'),'utf8'));
 assert.equal(m.version,'0.7.0');
 assert.equal(m.status,'stable-core-library');
 assert.equal(m.framework,'Electron/CSS');
 assert.equal(m.source,'d96d01df75d681255cb981ecb022971816c794ea');
 assert.equal(m.sha256,require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(root,'opsis-ui6.css'))).digest('hex'));
});
