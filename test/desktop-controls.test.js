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

test('flyout commands require a visible ready window and its exact main frame',async()=>{
 const {EventEmitter}=require('node:events'),vm=require('node:vm'),{pathToFileURL}=require('node:url');
 const ipcMain=new EventEmitter(),panels=[],messages=[];
 const screen=new EventEmitter();let workArea={x:0,y:0,width:900,height:700};
 screen.getCursorScreenPoint=()=>({x:0,y:0});
 screen.getDisplayNearestPoint=screen.getDisplayMatching=()=>({workArea});
 const root=path.join(__dirname,'..'),url=pathToFileURL(path.join(root,'renderer','flyout.html')).href;
 class Panel extends EventEmitter{
  constructor(bounds){super();this.bounds={x:bounds.x,y:bounds.y,width:bounds.width,height:bounds.height};this.visible=false;this.destroyed=false;this.webContents=new EventEmitter();this.webContents.mainFrame={url};this.webContents.isDestroyed=()=>this.destroyed;this.webContents.send=()=>{};this.webContents.setWindowOpenHandler=()=>{};panels.push(this);}
  getBounds(){return this.bounds;}
  setBounds(bounds){this.bounds=bounds;}
  isDestroyed(){return this.destroyed;}
  isVisible(){return this.visible;}
  show(){this.visible=true;}
  showInactive(){this.visible=true;}
  focus(){}
  loadFile(){return Promise.resolve();}
  destroy(){if(this.destroyed)return;this.visible=false;this.destroyed=true;this.emit('closed');}
 }
 const owner=new EventEmitter();owner.webContents=new EventEmitter();owner.isDestroyed=()=>false;
 let ownerContentsDestroyed=false;owner.webContents.isDestroyed=()=>ownerContentsDestroyed;owner.webContents.send=(...args)=>messages.push(args);
 const state={owner:'audio',title:'Track',id:7},mod={exports:{}};
 vm.runInNewContext(read('flyout-main.js'),{module:mod,__dirname:root,setTimeout:()=>1,clearTimeout:()=>{},
  require(name){return name==='electron'?{BrowserWindow:Panel,ipcMain,screen}:name.startsWith('./')?require(path.join(root,name)):require(name);}
 });
 const ctl=mod.exports.attachFlyout(owner,()=>state),loading=ctl.open();
 const panel=panels[0],command={...state,action:'next'};
 const emit=(sender=panel.webContents,frame=panel.webContents.mainFrame,data=command)=>ipcMain.emit('flyout:command',{sender,senderFrame:frame},data);
 const count=()=>messages.filter(m=>m[0]==='media-key').length;
 emit();assert.equal(count(),0,'not ready');
 assert.equal(await loading,true);assert.equal(panel.isVisible(),true);
 assert.equal(screen.listenerCount('display-metrics-changed'),1);
 workArea={x:-240,y:0,width:240,height:180};
 screen.emit('display-removed');
 assert.deepEqual({...panel.getBounds()},workArea);
 workArea={x:0,y:0,width:900,height:700};
 screen.emit('display-metrics-changed');
 assert.equal(panel.getBounds().width,360);
 panel.visible=false;emit();assert.equal(count(),0,'hidden');
 panel.visible=true;emit(owner.webContents);emit(panel.webContents,{url});emit(panel.webContents,panel.webContents.mainFrame,{...command,id:8});assert.equal(count(),0,'wrong sender/frame/target');
 panel.webContents.mainFrame.url='https://example.invalid/';emit();assert.equal(count(),0,'wrong URL');panel.webContents.mainFrame.url=url;
 ownerContentsDestroyed=true;emit();assert.equal(count(),0,'destroyed owner renderer');ownerContentsDestroyed=false;
 emit();assert.equal(count(),1);assert.equal(messages.find(m=>m[0]==='media-key')[1],'next');
 ctl.close();assert.equal(ipcMain.listenerCount('flyout:command'),0);assert.equal(screen.listenerCount('display-metrics-changed'),0);emit();assert.equal(count(),1);
 ownerContentsDestroyed=true;assert.equal(await ctl.open(),false,'cannot reopen with destroyed owner renderer');assert.equal(panels.length,1);
 ownerContentsDestroyed=false;const pending=ctl.open();const second=panels[1];ownerContentsDestroyed=true;
 assert.equal(await pending,false,'owner lost during load');assert.equal(second.isDestroyed(),true);assert.equal(ipcMain.listenerCount('flyout:command'),0);
 ownerContentsDestroyed=false;assert.equal(await ctl.open(),true);const third=panels[2];
 owner.webContents.emit('render-process-gone');assert.equal(third.isDestroyed(),true);assert.equal(ipcMain.listenerCount('flyout:command'),0);
 assert.equal(await ctl.open(),true);const fourth=panels[3];ownerContentsDestroyed=true;owner.webContents.emit('destroyed');
 assert.equal(fourth.isDestroyed(),true);assert.equal(ipcMain.listenerCount('flyout:command'),0);
 for(const name of ['display-added','display-removed','display-metrics-changed'])assert.equal(screen.listenerCount(name),0);
});
