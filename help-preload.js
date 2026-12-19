'use strict';
const {contextBridge,ipcRenderer}=require('electron');
// The help page has no file, converter, player, update or settings authority.
contextBridge.exposeInMainWorld('waveframe',{
  version:ipcRenderer.sendSync('app:version-sync'),
  onThemeSync:cb=>ipcRenderer.on('theme:sync',(_event,theme)=>cb(theme)),
  openWelcome:()=>ipcRenderer.send('suite:open','welcome'),
  openFamily:()=>ipcRenderer.send('suite:open','family')
});
