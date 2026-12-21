'use strict';
// Setup-only player of the approved OPSIS introduction: "Opsis Media Suite.exe" --installer-intro <language>.
// Separate throw-away process: no single-instance lock, no user profile, no app window, no network. It can always be
// skipped (button, Esc, closing the window) and ends by itself; any failure just closes it, setup never waits for it.
const path=require('node:path'),fs=require('node:fs'),os=require('node:os');
const {pathToFileURL}=require('node:url');
const LANGUAGES=Object.freeze(['greek','english','german','french','spanish','korean','chinese','italian','russian','japanese','portuguese','turkish','arabic','hindi']);
const FLAG='--installer-intro';
// Never advertise installer playback as the installed player's SMTC identity.
const INTRO_APP_ID='gs-applabs.opsis-media-suite.installer-intro';
const WATCHDOG_MS=22000;
const folder=path.join(__dirname,'renderer','intro');

// null when the app was started normally; otherwise one of the supported languages (English for any other).
function requested(argv){
 const i=Array.isArray(argv)?argv.indexOf(FLAG):-1;
 if(i<0)return null;
 const value=String(argv[i+1]||'').toLowerCase();
 return LANGUAGES.includes(value)?value:'english';
}
function createIntroWindow({BrowserWindow,screen},language){
 const area=screen.getPrimaryDisplay().workAreaSize;
 const width=Math.max(320,Math.min(1280,area.width-48,Math.floor((area.height-80)*16/9)));
 const win=new BrowserWindow({
  width,height:Math.max(180,Math.round(width*9/16)),useContentSize:true,center:true,resizable:false,minimizable:false,maximizable:false,
  fullscreenable:false,alwaysOnTop:true,skipTaskbar:true,autoHideMenuBar:true,show:false,backgroundColor:'#050813',title:'OPSIS · GS App Labs',
  icon:path.join(__dirname,'icon.ico'),
  webPreferences:{contextIsolation:true,nodeIntegration:false,sandbox:true,devTools:false,autoplayPolicy:'no-user-gesture-required',partition:'opsis-intro'},
 });
 win.setMenu(null);
 const contents=win.webContents,allowed=pathToFileURL(folder).href+'/';
 contents.session.setPermissionRequestHandler((_c,_p,done)=>done(false));
 contents.session.setPermissionCheckHandler(()=>false);
 contents.session.on('will-download',event=>event.preventDefault());
 // only the bundled intro files may load
 contents.session.webRequest.onBeforeRequest((details,done)=>done({cancel:!details.url.startsWith(allowed)}));
 contents.setWindowOpenHandler(()=>({action:'deny'}));
 contents.on('will-navigate',event=>event.preventDefault());
 contents.on('will-redirect', e => e.preventDefault());
 contents.on('will-attach-webview', e => e.preventDefault());
 const close=()=>{if(!win.isDestroyed())win.destroy();};
 const watchdog=setTimeout(close,WATCHDOG_MS);
 win.once('closed',()=>clearTimeout(watchdog));
 contents.on('render-process-gone',close);
 win.once('ready-to-show',()=>{if(!win.isDestroyed())win.show();});
 win.loadFile(path.join(folder,'index.html'),{query:{lang:language}}).catch(close);
 return win;
}
function play(electron,language){
 const {app}=electron;
 if(process.platform==='win32')app.setAppUserModelId(INTRO_APP_ID);
 let profile=null;
 try{profile=fs.mkdtempSync(path.join(os.tmpdir(),'opsis-intro-'));app.setPath('userData',profile);}catch{app.quit();return;}
 app.on('window-all-closed',()=>app.quit());
 app.on('quit',()=>{try{fs.rmSync(profile,{recursive:true,force:true});}catch{}});
 app.whenReady().then(()=>{
  if(!fs.existsSync(path.join(folder,'intro-r7.mp4'))||!fs.existsSync(path.join(folder,'poster-r7.png'))){app.quit();return;}
  createIntroWindow(electron,language);
 }).catch(()=>app.quit());
}
module.exports={requested,play,createIntroWindow,LANGUAGES,FLAG,WATCHDOG_MS,INTRO_APP_ID};
