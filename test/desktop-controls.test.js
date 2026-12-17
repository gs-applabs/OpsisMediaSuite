'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
test('system mixer delegates only to the fixed Windows Settings URI',()=>{
 const {windowsMixerUri}=require('../taskbar-policy');
 assert.equal(windowsMixerUri('win32'),'ms-settings:apps-volume');
 for(const p of ['darwin','linux','win32;calc',''])assert.equal(windowsMixerUri(p),null);
 const main=read('main.js'),preload=read('preload.js');
 assert.match(main,/desktop:windows-mixer',async event=>\{\s*if\(!fromMain\(event\)\|\|!win.isFocused\(\)\|\|!win.isVisible\(\)\)return false/);
 assert.match(preload,/openWindowsMixer:\(\)=>ipcRenderer.invoke\('desktop:windows-mixer'\)/);
});
test('lock indicator is opt-in, focused, trusted and cleared on blur',()=>{
 const app=read('renderer/app.js'),html=read('renderer/index.html'),backup=read('renderer/backup.js');
 assert.match(app,/waveframe.localLockToast'\)==='1'/);
 assert.match(app,/!event.isTrusted\|\|!document.hasFocus\(\)\|\|document.hidden/);
 assert.match(app,/event.getModifierState\(event.key\)/);
 assert.match(app,/window.addEventListener\('blur',clear\)/);
 assert.match(html,/id="localLockToast"[^>]+role="status"/);
 assert.match(backup,/'waveframe.localLockToast':\['0','1'\]/);
});
