const { app, BrowserWindow, ipcMain, dialog, globalShortcut, nativeImage, Notification, screen, Menu, Tray } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const https = require('https');
const { execFile, spawn } = require('child_process');
const { localPath } = require('./local-media-policy.js');
const { isUiPage, isMainPage } = require('./ipc-page-policy');
// The archive library is loaded only during a user-authorized FFmpeg install.
const suite = require('./suite-main.js');
const suiteLib = require('./suite.js');
const converter = require('./conv-main.js');
const taskbar = require('./taskbar-policy.js');
const media = require('./media-main.js');
media.registerScheme(); // the read-only wfmedia: protocol of the video player must be declared before the app is ready

// Isolated profile for tests/self-test (never touches the real settings).
if (process.env.WAVEFRAME_USER_DATA) app.setPath('userData', process.env.WAVEFRAME_USER_DATA);
const introLanguage = require('./intro-main').requested(process.argv);
// Run from source (not installed), Windows labels the taskbar button with the generic Electron identity and its
// atom icon, whatever the window icon says. Give every window of such a run its own identity and our icon.
if (process.platform === 'win32' && !introLanguage) {
  // Match process identity to the existing window/packaged identity before ready.
  // This is not a new identity and does not register or alter installed shortcuts.
  const appId = app.isPackaged ? 'com.example.waveframe' : 'gs-applabs.opsis-media-suite.dev';
  app.setAppUserModelId(appId);
  if (!app.isPackaged) {
    app.on('browser-window-created', (event, window) => window.setAppDetails({ appId, appIconPath: path.join(__dirname, 'icon.ico'), appIconIndex: 0 }));
  }
}

const FALLBACK_DIR = () => path.join(app.getPath('userData'), 'bin');
const FALLBACK_FFMPEG = () => path.join(FALLBACK_DIR(), 'ffmpeg.exe');
// LGPL build (not GPL): Waveframe only needs audio codecs (mp3/vorbis/opus/aac/wma/flac),
// none of which require GPL-only components — this avoids GPL source-distribution
// obligations entirely. See CLAUDE.md rule 11.
const FFMPEG_RELEASE_API = 'https://api.github.com/repos/BtbN/FFmpeg-Builds/releases/tags/latest';
const FFMPEG_ASSET_NAME = 'ffmpeg-master-latest-win64-lgpl.zip';

const WINDOW_WIDTH = 1180;
const WINDOW_HEIGHT = 760;

const FORMATS = {
  wav: { ext: 'wav', name: 'WAV', filters: [{ name: 'WAV Audio', extensions: ['wav'] }] },
  mp3: { ext: 'mp3', codec: 'libmp3lame', name: 'MP3', filters: [{ name: 'MP3 Audio', extensions: ['mp3'] }] },
  flac: { ext: 'flac', codec: 'flac', lossless: true, name: 'FLAC', filters: [{ name: 'FLAC Audio', extensions: ['flac'] }] },
  ogg: { ext: 'ogg', codec: 'libvorbis', name: 'OGG Vorbis', filters: [{ name: 'OGG Audio', extensions: ['ogg'] }] },
  m4a: { ext: 'm4a', codec: 'aac', name: 'AAC (M4A)', filters: [{ name: 'AAC Audio', extensions: ['m4a'] }] },
  opus: { ext: 'opus', codec: 'libopus', name: 'Opus', filters: [{ name: 'Opus Audio', extensions: ['opus'] }] },
  wma: { ext: 'wma', codec: 'wmav2', name: 'WMA', filters: [{ name: 'WMA Audio', extensions: ['wma'] }] },
};

function testFfmpeg(ffmpegPath) {
  return new Promise((resolve) => {
    if (!ffmpegPath || !fs.existsSync(ffmpegPath)) return resolve(false);
    execFile(ffmpegPath, ['-version'], { timeout: 5000, windowsHide: true, maxBuffer: 256 * 1024, cwd: path.dirname(ffmpegPath) }, (error, stdout) => resolve(!error && /^ffmpeg version /i.test(stdout)));
  });
}

// Search only explicit absolute PATH entries, never implicit working-directory
// lookup. Return the exact executable validated, not a bare command name.
async function resolveFfmpegPath() {
  const name = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';
  for (const raw of String(process.env.PATH || '').split(path.delimiter).slice(0,256)) {
    const dir = raw.trim().replace(/^"|"$/g,'');
    if (!path.isAbsolute(dir)) continue;
    const candidate = localPath(path.join(dir,name));
    if (candidate && await testFfmpeg(candidate)) return candidate;
  }
  const fallback = localPath(FALLBACK_FFMPEG());
  return fallback && await testFfmpeg(fallback) ? fallback : null;
}

// Source, size and SHA-256 of the LGPL ffmpeg build, straight from the GitHub release (asset digest, or the release's checksums.sha256).
async function getFfmpegAsset() {
  const r = await suiteLib.httpGet(FFMPEG_RELEASE_API, { timeout: 8000, maxBytes: 4 * 1024 * 1024, hostOpts: { hosts: suiteLib.API_HOSTS } });
  const rel = JSON.parse(r.body.toString('utf8'));
  const assets = Array.isArray(rel.assets) ? rel.assets : [];
  const asset = assets.find((a) => a && a.name === FFMPEG_ASSET_NAME);
  if (!asset || !suiteLib.isAllowedUrl(asset.browser_download_url, suiteLib.DOWNLOAD_OPTS) || !new URL(asset.browser_download_url).pathname.startsWith('/BtbN/FFmpeg-Builds/')) throw new Error('ffmpeg asset not found');
  let sha = suiteLib.digestSha256(asset);
  if (!sha) {
    const sums = assets.find((a) => a && a.name === 'checksums.sha256');
    if (sums && suiteLib.isAllowedUrl(sums.browser_download_url, suiteLib.DOWNLOAD_OPTS)) {
      const t = (await suiteLib.httpGet(sums.browser_download_url, { timeout: 8000, maxBytes: 256 * 1024 })).body.toString('utf8');
      sha = suiteLib.parseChecksumText(t, FFMPEG_ASSET_NAME);
    }
  }
  if (!sha) throw new Error('no checksum published');
  return { url: asset.browser_download_url, size: Number(asset.size) || 0, sha256: sha, name: asset.name };
}

// confirm(info) -> Promise<boolean> shows the source/size/SHA-256 to the user first; nothing is downloaded without a yes.
async function installFfmpeg(onProgress, confirm) {
  const info = await getFfmpegAsset();
  if (confirm && !(await confirm(info))) { const e = new Error('cancelled'); e.code = 'cancelled'; throw e; }
  const dir = FALLBACK_DIR();
  fs.mkdirSync(dir, { recursive: true });
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'waveframe-ffmpeg-'));
  const zipPath = path.join(scratch,'download.zip');
  try {

  onProgress({ phase: 'download', pct: 0 });
  try {
    await suiteLib.downloadVerified(info.url, zipPath, { expectedSha256: info.sha256, expectedSize: info.size, maxBytes: 400 * 1024 * 1024, onProgress: (pct) => onProgress({ phase: 'download', pct }) });
  } catch (e) {
    if (e.code === 'sha-mismatch' || e.code === 'size-mismatch') throw new Error('Το αρχείο που κατέβηκε δεν ταιριάζει με το δημοσιευμένο SHA-256 και διαγράφηκε.');
    throw e;
  }

  onProgress({ phase: 'extract', pct: 0 });
  const zip = new (require('adm-zip'))(zipPath);
  const entry = zip.getEntries().find((e) => /(^|\/)bin\/ffmpeg\.exe$/i.test(e.entryName));
  if (!entry || entry.header.size > 256 * 1024 * 1024) throw new Error('Invalid FFmpeg archive entry');
  const tempExe = path.join(dir, 'ffmpeg-' + require('node:crypto').randomBytes(8).toString('hex') + '.exe');
  try { fs.writeFileSync(tempExe, entry.getData(), { flag: 'wx' });
    if (!(await testFfmpeg(tempExe))) throw new Error('Invalid FFmpeg executable');
    fs.renameSync(tempExe, FALLBACK_FFMPEG());
  } finally { try { fs.unlinkSync(tempExe); } catch (_) {} }
  onProgress({ phase: 'done', pct: 1 });

  const ok = await testFfmpeg(FALLBACK_FFMPEG());
  if (!ok) throw new Error('Η εγκατάσταση ολοκληρώθηκε αλλά το ffmpeg δεν εκτελείται σωστά.');
  return FALLBACK_FFMPEG();
  } finally { try { fs.rmSync(scratch, {recursive:true,force:true}); } catch (_) {} }
}

async function confirmFfmpegDownload(win, info) {
  const tx = (k, v) => suiteApi.tx(k, v);
  const r = await dialog.showMessageBox(win, {
    type: 'question', title: 'Opsis Media Suite', message: tx('ff.title'),
    detail: tx('ff.detail', { name: info.name, mb: (info.size / 1048576).toFixed(0), sha: info.sha256.slice(0, 16) }),
    buttons: [tx('ff.go'), tx('ff.no')], defaultId: 0, cancelId: 1, noLink: true,
  });
  return r.response === 0;
}

let helpWindow = null;
// 2.2.0 rename: the installer removes the old "Waveframe" autostart entry (it pointed to the old exe) and leaves this flag;
// the new exe registers itself again, once, so a user who had autostart on keeps it.
function reapplyAutostartAfterRename() {
  try {
    const flag = path.join(app.getPath('userData'), 'reenable-autostart.flag');
    if (!fs.existsSync(flag)) return;
    app.setLoginItemSettings({ openAtLogin: true, path: process.execPath });
    fs.unlinkSync(flag);
  } catch { /* best effort */ }
}
let helpLang = 'el'; // the app language, forwarded to the Help window for its changelog
let currentTheme = 'midnight';

function createHelpWindow(parent) {
  if (helpWindow && !helpWindow.isDestroyed()) { helpWindow.focus(); return; }
  helpWindow = new BrowserWindow({
    width: 720, height: 620, minWidth: 560, minHeight: 420,
    parent,
    title: 'Opsis Media Suite — Βοήθεια',
    icon: path.join(__dirname, 'icon.ico'),
    backgroundColor: '#0b0b14',
    webPreferences: {
      contextIsolation: true, nodeIntegration: false, sandbox: true,
      preload: path.join(__dirname, 'help-preload.js'),
    },
  });
  helpWindow.setMenuBarVisibility(false);
  helpWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  helpWindow.webContents.on('will-navigate', e => e.preventDefault());
  helpWindow.webContents.on('will-redirect', e => e.preventDefault());
  helpWindow.webContents.on('will-attach-webview', e => e.preventDefault());
  helpWindow.loadFile(path.join(__dirname, 'renderer', 'help.html'), { search: `theme=${encodeURIComponent(currentTheme)}&lang=${encodeURIComponent(helpLang)}` });
  helpWindow.on('closed', () => { helpWindow = null; });
}

const WINDOW_STATE_FILE = () => path.join(app.getPath('userData'), 'window-state.json');
let lastWindowState=null;
function loadWindowState() {
  try {
    const state = JSON.parse(fs.readFileSync(WINDOW_STATE_FILE(), 'utf-8'));
    const onScreen = screen.getAllDisplays().some((d) => {
      const b = d.bounds;
      return state.x >= b.x - 50 && state.y >= b.y - 50 && state.x < b.x + b.width && state.y < b.y + b.height;
    });
    if(onScreen)lastWindowState=JSON.stringify(state);
    return onScreen ? state : null;
  } catch { return null; }
}
function saveWindowState(win) {
  if (win.isDestroyed() || win.isMinimized() || win.isMaximized() || win.isFullScreen()) return;
  try {
    const next=JSON.stringify(win.getBounds());
    if(next===lastWindowState)return;
    fs.writeFileSync(WINDOW_STATE_FILE(),next);lastWindowState=next;
  } catch { /* best-effort */ }
}

const AUDIO_FILE_EXTENSIONS = require('./music-library').MUSIC_EXTENSIONS;
// One source classification for shell open; keep the two existing preload
// events compatible during migration, and preserve the first supported argument.
function forwardOpenFile(argv) {
  if(!mainWin||mainWin.isDestroyed())return;
  const VP=require('./renderer/vplib');
  const p=argv.find(a=>!VP.isUrl(a)&&VP.kindOf(a)&&fs.existsSync(a));
  if(!p)return;
  const safe=require('./local-media-policy').allowedFile(p,new Set([...VP.VIDEO,...VP.AUDIO]));
  if(!safe)return;
  // This path comes from the Windows launch command line (Explorer, "Open with"), not from the renderer:
  // the user already chose the file, so the video gate must not ask a second time.
  mediaApi?.remember(safe);
  mainWin.webContents.send(VP.kindOf(safe)==='audio'?'open-file':'open-video',safe);
}

function updateJumpList(labels) {
  if (process.platform !== 'win32') return;
  let result;
  try { result = app.setJumpList(taskbar.jumpListCategories(labels, process.execPath)); } catch { result = 'error'; }
  if (result !== 'ok') app.setJumpList([{ type: 'tasks', items: taskbar.jumpListTasks(labels, process.execPath) }]);
}

// One entry for the tray menu and the jump list. Playback commands leave the window where it is;
// the rest bring it forward first, because they show something.
function runDesktopCommand(action) {
  if (!mainWin || mainWin.isDestroyed()) return;
  if (taskbar.TRANSPORT_ACTIONS.includes(action)) { mainWin.webContents.send('media-key', action); return; }
  if (mainWin.isMinimized()) mainWin.restore();
  mainWin.show();
  mainWin.focus();
  mainWin.webContents.send('desktop:command', action);
}

let mainWin = null;
let suiteApi = null;
let converterApi = null;
let mediaApi = null;

function createWindow() {
  const savedState = loadWindowState();
  const floorDisplay = savedState && Number.isFinite(savedState.x) && Number.isFinite(savedState.y)
    ? screen.getDisplayMatching({ x: savedState.x, y: savedState.y, width: savedState.width || WINDOW_WIDTH, height: savedState.height || WINDOW_HEIGHT })
    : screen.getPrimaryDisplay();
  const floor = taskbar.windowFloor(WINDOW_WIDTH, WINDOW_HEIGHT, floorDisplay.workArea);
  const win = new BrowserWindow({
    width: Math.min(savedState?.width || floor.width, floorDisplay.workArea.width),
    height: Math.min(savedState?.height || floor.height, floorDisplay.workArea.height),
    x: savedState?.x,
    y: savedState?.y,
    resizable: true,
    maximizable: true,
    fullscreenable: true,
    minWidth: floor.width,
    minHeight: floor.height,
    frame: false,
    icon: path.join(__dirname, 'icon.ico'),
    backgroundColor: '#0b0b14',
    title: 'Opsis Media Suite',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  mainWin = win;
  const trayLifecycle=taskbar.createTrayLifecycle({window:win,createTray:()=>new Tray(path.join(__dirname,'icon.ico')),menu:items=>Menu.buildFromTemplate(items),run:runDesktopCommand});
  win.on('minimize',()=>trayLifecycle.minimize());
  win.on('show',()=>trayLifecycle.destroy());
  // Restoring a window that was hidden while minimized leaves the page "hidden" (frozen picture) until show() is called.
  win.on('restore',()=>{win.show();trayLifecycle.destroy();});
  win.once('closed',()=>trayLifecycle.destroy());
  // Hardening + stability: the app only ever shows its own local pages.
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.on('will-redirect', e => e.preventDefault());
  win.webContents.on('will-attach-webview', e => e.preventDefault());
  // Only the trusted main renderer may request fullscreen or microphone input.
  // Never grant remote subframes, other windows, cameras or other permissions.
  win.webContents.session.setPermissionRequestHandler((wc, permission, cb, details) => {
    const owner=wc===win.webContents&&details.isMainFrame===true&&isMainPage(wc.mainFrame?.url,app.isPackaged);
    cb(owner&&(permission==='fullscreen'||(permission==='media'&&Array.isArray(details.mediaTypes)&&details.mediaTypes.length===1&&details.mediaTypes[0]==='audio')));
  });
  // A crashed/killed renderer (GPU driver reset, out of memory on low-RAM PCs) used to leave a blank window until restart.
  win.webContents.on('render-process-gone', (_e, details) => {
    if (details.reason === 'clean-exit' || win.isDestroyed()) return;
    try { win.reload(); } catch (_) { /* window is closing */ }
  });
  win.on('unresponsive', () => { /* keep the window: the audio engine may just be busy decoding a large file */ });
  // Explicit developer opt-in only. Never load the generated page in a packaged app.
  const experimentalDsp=!app.isPackaged&&process.env.OPSIS_EXPERIMENTAL_DSP==='1'
    &&!!localPath(path.join(__dirname,'renderer','index-dsp-dev.html'))
    &&!!localPath(path.join(__dirname,'renderer','dsp-dev','opsis-dsp.wasm'));
  win.loadFile(path.join(__dirname,'renderer',experimentalDsp?'index-dsp-dev.html':'index.html'));
  if(experimentalDsp&&process.env.OPSIS_WORKLET_PLAYER_TEST==='1'){
    win.webContents.once('did-finish-load',async()=>{
      try{
        const result=await win.webContents.executeJavaScript('window.__workletPlayerTest()');
        console.log('PASS experimental Player '+JSON.stringify(result));app.exit(0);
      }catch(e){console.error('FAIL experimental Player '+e);app.exit(1);}
    });
  }
  // Three separate app processes verify migration and restart, not just
  // a JSON roundtrip. Test-only, non-packaged and isolated temp profile.
  const queuePhase=process.env.OPSIS_QUEUE_RESTART_TEST;
  if(!app.isPackaged&&['seed','migrate','restore'].includes(queuePhase)&&
     process.env.WAVEFRAME_USER_DATA&&path.basename(app.getPath('userData')).startsWith('opsis-queue-restart-')){
    win.webContents.once('did-finish-load',async()=>{
      try{
        const js=source=>win.webContents.executeJavaScript(source);
        const dir=app.getPath('userData'),expectedFile=path.join(dir,'queue-expected.json');
        const audio=path.join(dir,'fixture-a.wav'),video=path.join(dir,'fixture-b.mp4');
        const paths=[audio,video,audio],legacy={name:'fixture-a',path:audio,url:null};
        if(queuePhase==='seed'){
          const backup={'waveframe.playlist':JSON.stringify([legacy,legacy]),'waveframe.video.queue':JSON.stringify([video]),'waveframe.mixedQueueOrder':JSON.stringify({version:1,order:['audio','video','audio'],mode:'list'}),'waveframe.video.playlists':JSON.stringify({legacy:[video]})};
          if(!await js('WaveframeBackup.restoreForReload(localStorage,'+JSON.stringify(backup)+')'))throw Error('legacy seed failed');
          // Seed through the production backup contract; the two later
          // Electron processes must restore the recipe through the actual UI.
          if(!await js("(async()=>{await loadPhotoMath();const rows=[{name:'Restart recipe',recipe:WaveframePhoto.captureRecipe({...WaveframePhoto.defaults(),exposure:0.75,saturation:22})}];return WaveframeBackup.restoreForReload(localStorage,{'waveframe.photo.recipes':JSON.stringify(rows)})})()"))throw Error('photo recipe seed failed');
          const ratingsSeeded=await js("(()=>{const key='waveframe.photo.ratings',raw=JSON.stringify([['a'.repeat(64),4]]);return WaveframeBackup.restoreForReload(localStorage,{[key]:raw})&&!WaveframeBackup.canPersist(key)&&WaveframeBackup.collect(localStorage)[key]===raw})()");
          if(!ratingsSeeded)throw Error('photo ratings backup seed/export mismatch');
          const converterRestored=await js("(async()=>{const values={'waveframe.conv.opts':JSON.stringify({format:'flac',depth:24}),'waveframe.vid.opts':JSON.stringify({codec:'h265',container:'mkv'}),'waveframe.destMode':'source','waveframe.vidDestMode':'source'};if(!WaveframeBackup.restoreForReload(localStorage,values))return false;await loadConverter();const a=document.getElementById('convOut'),v=document.getElementById('vidOut');if(a.value!=='source'||v.value!=='source'||document.getElementById('convFormat').value!=='flac'||document.getElementById('vidCodec').value!=='h265')return false;a.value='default';a.dispatchEvent(new Event('change'));v.value='default';v.dispatchEvent(new Event('change'));WaveframeVideoUi.collect();return Object.entries(values).every(([key,value])=>localStorage.getItem(key)===value)})()");
          if(!converterRestored)throw Error('converter restore barrier mismatch');
          console.log('PASS converter preferences restored and stale controls blocked');
        }else{
          const state=await js("(()=>{const rows=currentMixedRows(),q=JSON.parse(localStorage.getItem(MIXED_KEY));return {ids:rows.map(r=>r.id),paths:rows.map(r=>r.kind==='audio'?r.source.path:r.source),kinds:rows.map(r=>r.kind),mode:mixedMode,canonical:q,oldAudio:JSON.parse(localStorage.getItem(PLAYLIST_KEY)),oldVideo:JSON.parse(localStorage.getItem(VIDEO_QUEUE_KEY)),lazy:!window.WaveframeVideoPlayer?.queueSnapshot()?.built,playing:currentOsMedia().playing}})()");
          const same=(x,y)=>JSON.stringify(x)===JSON.stringify(y);
          const recipeState=await js("(async()=>{const lazy=!window.WaveframePhotoUi;await loadPhoto();WaveframePhotoUi.show();const rows=WaveframePhoto.parseRecipeLibrary(localStorage.getItem('waveframe.photo.recipes'));const expected=WaveframePhoto.captureRecipe({...WaveframePhoto.defaults(),exposure:0.75,saturation:22});const select=document.getElementById('phRecipeSelect');return {lazy,valid:JSON.stringify(rows)===JSON.stringify([{name:'Restart recipe',recipe:expected}]),names:Array.from(select.options).map(o=>o.value),sessionEmpty:document.getElementById('phRecipeClear').disabled,applyDisabled:document.getElementById('phRecipeApplyNamed').disabled,canvasEmpty:document.getElementById('phCanvas').width===0||!document.getElementById('phDrop').classList.contains('has-media')}})()");
          if(!recipeState.lazy||!recipeState.valid||!same(recipeState.names,['','Restart recipe'])||!recipeState.sessionEmpty||!recipeState.applyDisabled||!recipeState.canvasEmpty)throw Error('photo recipe restart mismatch: '+JSON.stringify(recipeState));
          console.log('PASS photo recipe backup persistence and lazy UI '+queuePhase);
          const ratingRestored=await js("(()=>{WaveframePhotoUi.setGallery([{path:'C:/rating-fixture.png',name:'rating-fixture.png',ratingKey:'a'.repeat(64)}]);const ok=document.querySelector('#phGalleryItems button')?.textContent.includes('4/5')===true;WaveframePhotoUi.setGallery([]);return ok})()");
          if(!ratingRestored)throw Error('photo rating restart mismatch');
          console.log('PASS local photo rating restored by actual UI '+queuePhase);
          if(!same(state.paths,paths)||!same(state.kinds,['audio','video','audio'])||state.mode!=='list'||state.canonical.version!==2||new Set(state.ids).size!==3||!state.ids.every(id=>/^[0-9a-f]{32}$/.test(id))||!same(state.ids,state.canonical.rows.map(r=>r.id))||!same(state.oldAudio.map(r=>r.path),[audio,audio])||!same(state.oldVideo,[video])||!state.lazy||state.playing)throw Error('queue startup migration mismatch');
          if(queuePhase==='migrate'){
            if(!await js("(()=>{const all=readCommonSavedLists();if(!Array.isArray(all?.legacy))return false;all.mixed=WaveframeVp.mixedSnapshot(currentMixedRows().map(({id,...r})=>r),mixedMode);return writeCommonSavedLists(all)})()"))throw Error('named list migration failed');
            fs.writeFileSync(expectedFile,JSON.stringify(state.ids),'utf8');
            const rate=8000,seconds=40,wav=Buffer.alloc(44+rate*seconds*2);
            wav.write('RIFF',0);wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(rate,24);wav.writeUInt32LE(rate*2,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(rate*seconds*2,40);
            fs.writeFileSync(audio,wav);
            const left=await js("(async()=>{const until=async f=>{for(let i=0;i<100&&!f();i++)await new Promise(r=>setTimeout(r,100));return f()};playTrackAt(0);if(!await until(()=>engine.activeEl.duration>39&&!engine.activeEl.paused&&engine.activeEl.currentTime>0))return false;engine.pauseActive();engine.activeEl.currentTime=20;return until(()=>readMusicResume().positions[playlist[0].path]===20000)})()");
            if(!left)throw Error('music place was not saved');
          }else{
            const expected=JSON.parse(fs.readFileSync(expectedFile,'utf8'));
            if(!same(state.ids,expected))throw Error('occurrence IDs changed on restart');
            const back=await js("(async()=>{const until=async f=>{for(let i=0;i<100&&!f();i++)await new Promise(r=>setTimeout(r,100));return f()};const shown=await until(()=>currentTrackIndex===0&&Math.abs(engine.activeEl.currentTime-20)<0.5&&Math.abs(Number(document.getElementById('seek').value)-500)<15);const quiet=engine.activeEl.paused&&engine.ctx===null;document.getElementById('btnPlay').click();const resumes=await until(()=>!engine.activeEl.paused&&engine.activeEl.currentTime>20.2&&engine.activeEl.currentTime<30);engine.pauseActive();return {shown,quiet,resumes,index:currentTrackIndex,at:engine.activeEl.currentTime}})()");
            if(!back.shown||!back.quiet||!back.resumes)throw Error('music place restart mismatch: '+JSON.stringify(back));
            console.log('PASS music returns paused at its place after restart and resumes from there');
            const loaded=await js("(async()=>{const lists=readCommonSavedLists(),plan=WaveframeVp.savedListPlan(lists?.mixed);await loadVideoPlayer();WaveframeVideoPlayer.show();return {ids:currentMixedRows().map(r=>r.id),video:videoSources(),kinds:plan?.rows.map(r=>r.kind),legacy:lists?.legacy,playing:currentOsMedia().playing}})()");
            if(!same(loaded.ids,expected)||!same(loaded.video,[video])||!same(loaded.kinds,['audio','video','audio'])||!same(loaded.legacy,[video])||loaded.playing)throw Error('lazy video or saved-list restart mismatch');
          }
        }
        // The restore phase also proves that the actual converter engine drains a
        // live FFmpeg subprocess during the normal quit path. No output file or
        // device is touched; the generated signal goes to the null muxer.
        let activeFixture=null;
        if(queuePhase==='restore'){
          const ff=await resolveFfmpegPath();
          if(!ff)throw Error('FFmpeg required for active shutdown fixture');
          const engine=require('./conv-engine.js');
          let signalProgress;
          const ready=new Promise(resolve=>{signalProgress=resolve;});
          const run=engine.runFfmpeg(ff,['-hide_banner','-stats','-re','-f','lavfi','-i','sine=frequency=440:duration=30','-f','null','-'],{duration:30,timeoutMs:40000,onProgress:p=>{if(p>0)signalProgress(true);}});
          activeFixture={outcome:'pending',engine};
          run.promise.then(()=>{activeFixture.outcome='completed';signalProgress(false);},err=>{activeFixture.outcome=err?.code||'error';signalProgress(false);});
          let timer;
          try{
            const started=await Promise.race([ready,new Promise(resolve=>{timer=setTimeout(()=>resolve(false),8000);})]);
            if(!started||activeFixture.outcome!=='pending'||engine.activeRunCount()<1){run.cancel();throw Error('FFmpeg was not active before shutdown');}
            console.log('PASS active FFmpeg before normal shutdown');
          }finally{clearTimeout(timer);}
        }
        win.webContents.session.flushStorageData();
        console.log('PASS queue restart '+queuePhase);
        app.once('will-quit',()=>{
          const report=converterApi.shutdownReport();
          console.log((report?.drained===true?'PASS':'FAIL')+' queue normal shutdown '+queuePhase+' '+JSON.stringify(report));
          if(activeFixture){
            const ok=report?.drained===true&&activeFixture.outcome==='cancelled'&&activeFixture.engine.activeRunCount()===0;
            console.log((ok?'PASS':'FAIL')+' active FFmpeg cancelled and drained '+activeFixture.outcome);
          }
        });
        app.quit();
      }catch(e){console.error('FAIL queue restart '+queuePhase+': '+e.message);app.exit(1);}
    });
  }
  if (process.env.WAVEFRAME_SELFTEST === '1') {
    win.webContents.once('did-finish-load', () => {
      setTimeout(async () => {
        let code = 1;
        try {
          const profile=process.env.OPSIS_RESOURCE_PROFILE==='1';
          const sample=async phase=>{if(!profile)return;const {summarizeMetrics,aggregateSamples}=require('./resource-diagnostics.js');const rows=[];app.getAppMetrics();for(let i=0;i<5;i++){await new Promise(r=>setTimeout(r,1000));rows.push(summarizeMetrics(app.getAppMetrics()));}console.log('RESOURCE_PROFILE '+JSON.stringify({phase,...aggregateSamples(rows),scope:'Electron processes only; summed working sets may double-count shared pages'}));};
          await sample('startup-idle');
          const results = await win.webContents.executeJavaScript('window.__selfTest()');
          if(process.env.OPSIS_R5_PRINT_EVIDENCE){const shown=await win.webContents.executeJavaScript("(async()=>{showTab('enhance');const e=document.getElementById('enhancerABReference');OpsisSections.reveal(e);e.open=true;const before=JSON.stringify(engine.state);if(abReferenceFile!==null||!enhancerAB.A||!enhancerAB.B)return false;await runABReference();e.scrollIntoView({block:'center',behavior:'instant'});return !!abMeasured&&Number.isFinite(abMeasured.A.matched)&&Number.isFinite(abMeasured.B.matched)&&Math.abs(abMeasured.A.matched-abMeasured.B.matched)<.15&&JSON.stringify(engine.state)===before&&!document.getElementById('enhancerABMeasures').hidden})()");if(shown){await new Promise(r=>setTimeout(r,200));const image=await win.webContents.capturePage();results.push({name:'real measured A/B reference screenshot',ok:!image.isEmpty()});if(!image.isEmpty())fs.writeFileSync(path.join(process.env.OPSIS_R5_PRINT_EVIDENCE,'enhancer-ab-reference.png'),image.toPNG());}else results.push({name:'real measured A/B reference screenshot',ok:false});}
          results.push(...await suiteApi.selfTest());
          results.push(...await converterApi.selfTest());
          results.push(...await mediaApi.selfTest());
          const flyoutCheck=(name,ok,extra)=>results.push({name,ok:!!ok,...(extra?{extra:String(extra).slice(0,300)}:{})});
          flyoutCheck('local flyout is not created at startup',!flyout?.window());
          // Use real generated media and actual flyout DOM controls, not IPC mocks.
          const js=source=>win.webContents.executeJavaScript(source);
          const until=async(source,ms=6000)=>{const end=Date.now()+ms;while(Date.now()<end){if(await js(source))return true;await new Promise(r=>setTimeout(r,50));}return false;};
          await testCatalogNative(js,until,flyoutCheck);
          await js("(()=>{mixedBatch=true;try{clearMixedQueue();}finally{mixedBatch=false;syncMixedQueue();}setMixedMode('off');engine.crossfadeSeconds=0;engine.setNormalizationEnabled(false);engine.setMuted(true);engine.slots.forEach(s=>s.el.muted=true);const rate=22050,n=rate*30;const data=WaveframeConv.writeWav([new Float32Array(n)],rate,16);addFilesToPlaylist(['rc-flyout-a.wav','rc-flyout-b.wav'].map(name=>new File([data],name,{type:'audio/wav'})));showTab('player');return true;})()");
          flyoutCheck('flyout fixture uses exactly two common audio occurrences',await js("currentMixedRows().length===2&&currentMixedRows().every(r=>r.kind==='audio')&&mixedMode==='off'"));
          flyoutCheck('flyout fixture actually plays decoded audio',await until("currentTrackIndex===0&&engine.activeEl.readyState>=2&&!engine.activeEl.paused&&engine.activeEl.duration>20"));
          if(process.platform==='win32'){
            const ownerId=win.webContents.id;
            const waitWindow=async(predicate)=>{const end=Date.now()+2500;while(Date.now()<end){if(predicate())return true;await new Promise(r=>setTimeout(r,25));}return predicate();};
            try{
              await js("waveframe.setTraySettings({enabled:true,show:'Show',quit:'Quit'});true");
              win.minimize();
              flyoutCheck('opt-in tray minimizes the existing window with a live restore surface',await waitWindow(()=>trayLifecycle.active()&&!win.isVisible()));
              trayLifecycle.restore();
              flyoutCheck('tray restores the same window and actual audio playback',await waitWindow(()=>win.isVisible()&&!trayLifecycle.active())&&win.webContents.id===ownerId&&await js("currentTrackIndex===0&&!engine.activeEl.paused"));
              // Tray and jump list commands against the real renderer.
              win.minimize();await waitWindow(()=>trayLifecycle.active());
              runDesktopCommand('playpause');
              flyoutCheck('a playback command pauses without bringing the window back',await until("engine.activeEl.paused")&&!win.isVisible()&&trayLifecycle.active());
              runDesktopCommand('playpause');
              flyoutCheck('and resumes from the notification area',await until("!engine.activeEl.paused")&&!win.isVisible());
              runDesktopCommand('photo');
              flyoutCheck('a section command restores the window and opens photo editing',await waitWindow(()=>win.isVisible()&&!trayLifecycle.active())&&await until("document.querySelector('.tab-btn.active')?.dataset.tab==='photo'"));
              for(const [command,probe] of [['collage',"document.querySelectorAll('[data-sections=photo-work] [role=tab]')[1]?.getAttribute('aria-selected')==='true'"],['video',"document.querySelector('.tab-btn.active')?.dataset.tab==='video'"],['enhance',"document.querySelector('.tab-btn.active')?.dataset.tab==='enhance'"],['converter',"document.querySelector('.tab-btn.active')?.dataset.tab==='converter'"],['mini',"document.body.classList.contains('mini-mode')"],['player',"!document.body.classList.contains('mini-mode')&&document.querySelector('.tab-btn.active')?.dataset.tab==='player'"]]){
                runDesktopCommand(command);
                flyoutCheck('desktop command opens '+command,await until(probe));
              }
              flyoutCheck('playback survives the section commands',await js("currentTrackIndex===0&&!engine.activeEl.paused"));
              flyoutCheck('the minimize choice drives the tray setting',await js("(()=>{const s=document.getElementById('selMinimizeTo'),set=v=>{s.value=v;s.dispatchEvent(new Event('change'));return localStorage.getItem('waveframe.minimizeToTray');};return set('tray')==='1'&&set('taskbar')==='0';})()"));
              win.minimize();
              flyoutCheck('the taskbar choice keeps a normal taskbar minimize',await waitWindow(()=>win.isMinimized())&&!trayLifecycle.active());
              win.restore();await waitWindow(()=>!win.isMinimized());
              // A second launch must not leave a tray-hidden window showing a frozen page.
              trayLifecycle.configure({enabled:true,show:'Show',quit:'Quit'});
              win.minimize();await waitWindow(()=>trayLifecycle.active());
              app.emit('second-instance',{},['opsis']);
              flyoutCheck('a second launch brings the tray window back with a live page',await waitWindow(()=>win.isVisible()&&!win.isMinimized())&&await until("document.visibilityState==='visible'"));
              trayLifecycle.configure({enabled:false,show:'Show',quit:'Quit'});
              win.maximize();await waitWindow(()=>win.isMaximized());
              await js("enterMiniMode();true");
              flyoutCheck('mini player from a maximized window takes the mini size',await waitWindow(()=>!win.isMaximized()&&win.getBounds().width<=taskbar.MINI_SIZE.width+20));
              await js("leaveMiniMode();true");
              flyoutCheck('leaving it returns to the maximized window',await waitWindow(()=>win.isMaximized()));
              win.unmaximize();await waitWindow(()=>!win.isMaximized());
            }finally{
              trayLifecycle.configure({enabled:false,show:'Show',quit:'Quit'});
              trayLifecycle.restore();
            }
          }
          await js("document.getElementById('btnMediaFlyout').click();true");
          await new Promise(r=>setTimeout(r,100));
          await win.webContents.executeJavaScript("waveframe.openFlyout()");
          const fw=flyout?.window();
          flyoutCheck('explicit local flyout opens isolated renderer',!!fw&&!fw.isDestroyed()&&fw.isVisible());
          if(fw&&!fw.isDestroyed())flyoutCheck('local flyout stays inside the selected display work area',taskbar.insideWorkArea(fw.getBounds(),screen.getDisplayMatching(fw.getBounds()).workArea));
          if(fw&&!fw.isDestroyed()){
            flyoutCheck('flyout only exposes restricted playback bridge',await fw.webContents.executeJavaScript("!!window.mediaFlyout&&!window.waveframe&&!window.require"));
            flyoutCheck('flyout rejects owner invoking restricted command',await win.webContents.executeJavaScript("typeof waveframe.flyoutCommand==='undefined'"));
            const fj=source=>fw.webContents.executeJavaScript(source);
            const waitFlyout=async(source,ms=6000)=>{const end=Date.now()+ms;while(Date.now()<end){if(await fj(source))return true;await new Promise(r=>setTimeout(r,50));}return false;};
            flyoutCheck('flyout receives actual audio title and finite duration',await waitFlyout("document.getElementById('title').textContent==='rc-flyout-a'&&!document.getElementById('seek').disabled"));
            await fj("document.getElementById('playpause').click();true");
            flyoutCheck('flyout playpause actually pauses audio',await until("engine.activeEl.paused"));
            await fj("(()=>{const e=document.getElementById('seek');e.value='500';e.dispatchEvent(new Event('change'));return true})()");
            flyoutCheck('flyout seek changes actual media currentTime',await until("Math.abs(engine.activeEl.currentTime-engine.activeEl.duration*.5)<.3"));
            await fj("(()=>{const e=document.getElementById('volume');e.value='37';e.dispatchEvent(new Event('change'));return true})()");
            flyoutCheck('flyout volume changes actual engine and main control',await until("Math.abs(engine.state.volume-.37)<.001&&els.volume.value==='37'"));
            await fj("document.getElementById('mute').click();true");
            flyoutCheck('flyout mute changes actual audio route',await until("!engine.state.muted"));
            await fj("document.getElementById('mute').click();true");
            flyoutCheck('flyout mute restores actual mute state',await until("engine.state.muted"));
            await fj("document.getElementById('playpause').click();true");
            flyoutCheck('flyout resumes actual audio',await until("!engine.activeEl.paused"));
            await fj("document.getElementById('next').click();true");
            flyoutCheck('flyout next changes selected decoded track',await until("currentTrackIndex===1&&engine.slots[engine.activeSlot].item===playlist[1]&&engine.activeEl.readyState>=2&&!engine.activeEl.paused"));
            await waitFlyout("document.getElementById('title').textContent==='rc-flyout-b'");
            await fj("document.getElementById('prev').click();true");
            flyoutCheck('flyout previous selects original track',await until("currentTrackIndex===0&&engine.activeEl.readyState>=2&&!engine.activeEl.paused"));
            await waitFlyout("document.getElementById('title').textContent==='rc-flyout-a'");
            await fj("document.getElementById('stop').click();true");
            flyoutCheck('flyout stop halts actual playback',await until("engine.activeEl.paused"));
            await fw.webContents.executeJavaScript("document.getElementById('dismiss').click();true").catch(()=>false);
            for(let i=0;i<20&&flyout?.window();i++)await new Promise(r=>setTimeout(r,25));
            flyoutCheck('closing flyout destroys its renderer',!flyout?.window());
          }
          // Taskbar: thumbnail toolbar, shared media keys, mini player placement (real window, real OS key registration).
          {
            const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
            const original = win.setThumbarButtons.bind(win);
            let lastButtons = null;
            win.setThumbarButtons = (buttons) => { lastButtons = buttons; return original(buttons); };
            const rendererJs = (code) => win.webContents.executeJavaScript(code);
            await rendererJs("waveframe.setFlyoutSettings({automatic:false,lang:'de',labels:{audio:'Musik',video:'Video',empty:'Kein Titel',prev:'Zurück',next:'Weiter',play:'Wiedergabe',pause:'Pause',stop:'Stopp',close:'Schließen',seek:'Suchen',volume:'Lautstärke',mute:'Stumm',unmute:'Ton an'}});waveframe.updateNowPlaying({playing:true,title:'tb-a',owner:'audio',id:7});1");
            await sleep(300);
            flyoutCheck('taskbar thumbnail toolbar: three buttons with German tooltips while playing', lastButtons && lastButtons.length === 3 && lastButtons.map((b) => b.tooltip).join('|') === 'Zurück|Pause|Weiter');
            await rendererJs("waveframe.updateNowPlaying({playing:false,title:'tb-a',owner:'audio',id:7});1"); await sleep(200);
            flyoutCheck('taskbar thumbnail toolbar: play/pause button follows the state', lastButtons && lastButtons[1].tooltip === 'Wiedergabe');
            await rendererJs("window.__tbSeen=[];waveframe.onMediaKey(a=>window.__tbSeen.push(a));1");
            for (const button of lastButtons) button.click();
            await sleep(300);
            flyoutCheck('taskbar thumbnail toolbar: previous, play/pause and next send their media-key actions', (await rendererJs('window.__tbSeen.join()')) === 'prev,playpause,next');
            win.setThumbarButtons = original;
            await rendererJs("waveframe.setFlyoutSettings({automatic:false,lang:'el',labels:{audio:'Music',video:'Video',empty:'No track loaded',prev:'Previous',next:'Next',play:'Play',pause:'Pause',stop:'Stop',close:'Close',seek:'Seek',volume:'Volume',mute:'Mute',unmute:'Unmute'}});waveframe.updateNowPlaying({playing:false,title:'',owner:'audio',id:0});1");

            // No global media shortcut on Windows: avoid competing ownership of media commands.
            // Retain the real toolbar checks above; the separate
            // four-app SMTC gate must still verify actual OS transport and playback readback.
            const shared = taskbar.registerMediaKeys(globalShortcut, sendMediaKey);
            flyoutCheck('Windows media keys: system session owns transport and no shortcuts are registered',
              shared.owner === 'system-media-session' && shared.registered.length === 0 &&
              shared.refused.length === 0 && taskbar.MEDIA_KEYS.every(k => !globalShortcut.isRegistered(k.accelerator)));
            flyoutCheck('Windows media keys: repeat registration cannot claim a second owner',
              taskbar.registerMediaKeys(globalShortcut, sendMediaKey).registered.length === 0);
            flyoutCheck('Windows media keys: existing renderer exposes media session',
              await rendererJs("'mediaSession' in navigator"));

            // mini player: small, on top, inside the work area even when dragged over the taskbar, and the old window comes back
            const before = win.getBounds();
            await rendererJs("waveframe.setMiniMode(true);1"); await sleep(400);
            const mini = win.getBounds(), work = screen.getDisplayMatching(mini).workArea;
            flyoutCheck('mini player: 340x130, always on top, not resizable, inside the work area', mini.width === 340 && mini.height === 130 && win.isAlwaysOnTop() && !win.isResizable() && taskbar.insideWorkArea(mini, work), JSON.stringify({ mini, work }));
            const display = screen.getDisplayMatching(mini), strip = display.bounds.y + display.bounds.height;
            win.setBounds({ x: work.x + work.width - 200, y: strip - 60, width: 340, height: 130 });
            win.emit('moved'); await sleep(300);
            const dragged = win.getBounds(), workNow = screen.getDisplayMatching(dragged).workArea;
            flyoutCheck('mini player: dragged over the taskbar it is brought back above it', taskbar.insideWorkArea(dragged, workNow), JSON.stringify({ dragged, workNow }));
            const flyoutWork = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
            flyoutCheck('work area excludes the taskbar band (or the taskbar hides itself)', flyoutWork.height <= screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).bounds.height);
            await rendererJs("waveframe.setMiniMode(false);1"); await sleep(400);
            const back = win.getBounds();
            flyoutCheck('mini player: leaving it restores size and normal window behaviour', back.width === before.width && back.height === before.height && !win.isAlwaysOnTop() && win.isResizable(), JSON.stringify({ before, back }));
            flyoutCheck('exactly one window of the app is visible (one taskbar button) while the flyout is closed', BrowserWindow.getAllWindows().filter((w) => !w.isDestroyed() && w.isVisible()).length === 1 && !flyout?.window());
          }
          await js("(()=>{engine.pauseActive();engine.stopAlternateSources();engine.slots.forEach(s=>{s.el.removeAttribute('src');s.el.load();if(s.objectUrl)URL.revokeObjectURL(s.objectUrl);s.objectUrl=null;s.item=null;s.name='';});playlist=[];currentTrackIndex=-1;renderPlaylist();updateTrackNameUi();syncPlayButton();return true;})()");
          createHelpWindow(win);
          const help=helpWindow;
          if(help.webContents.isLoading())await new Promise((resolve,reject)=>{help.webContents.once('did-finish-load',resolve);help.webContents.once('did-fail-load',()=>reject(Error('help load failed')));});
          flyoutCheck('Help has only its four required bridge capabilities',await help.webContents.executeJavaScript("Object.keys(window.waveframe).sort().join(',')==='onThemeSync,openFamily,openWelcome,version'"));
          flyoutCheck('Help version is visible and privileged APIs are absent',await help.webContents.executeJavaScript("document.getElementById('helpVersion').textContent.startsWith('v')&&!waveframe.convPick&&!waveframe.setSuiteSettings&&!waveframe.offerUpdate&&!waveframe.musicPath"));
          help.close();
          await sample('post-selftest');
          if(profile&&process.env.OPSIS_RESOURCE_SOAK==='1'){
            const cycles=Math.max(20,Math.min(1200,Number.parseInt(process.env.OPSIS_SOAK_CYCLES,10)||20));
            const {summarizeMetrics,privateBytesKiB,resourceTrend}=require('./resource-diagnostics.js');
            const history=[];const capture=()=>{try{const metrics=app.getAppMetrics(),summary=summarizeMetrics(metrics);if(history.length<300)history.push({elapsedMs:Date.now()-started,workingSetKiB:summary.workingSetKiB,privateBytesKiB:privateBytesKiB(metrics),processCount:summary.rows.length});}catch{}};
            const started=Date.now();capture();
            const ticker=setInterval(capture,15000);
            try{results.push(...await win.webContents.executeJavaScript('window.__resourceSoak('+cycles+')'));}
            finally{clearInterval(ticker);capture();console.log('RESOURCE_TREND '+JSON.stringify({elapsedMs:Date.now()-started,samples:history.length,workingSetKiB:resourceTrend(history,'workingSetKiB'),privateBytesKiB:resourceTrend(history,'privateBytesKiB'),processCount:resourceTrend(history,'processCount'),scope:'Electron only; diagnostic, not leak certification'}));}
            await sample('post-soak');
          }
          for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'} ${r.name}${r.extra ? ' — ' + r.extra : ''}`);
          code = results.every((r) => r.ok) ? 0 : 1;
        } catch (e) { console.log('FAIL self-test could not run: ' + e); }
        if(code!==0){app.exit(code);return;}
        app.once('will-quit',()=>{
          const report=converterApi.shutdownReport();
          console.log((report?.drained===true?'PASS':'FAIL')+' normal app.quit coordinated shutdown '+JSON.stringify(report));
        });
        app.quit();
      }, 1500);
    });
  }
  win.on('closed', () => { if (mainWin === win) mainWin = null; });
  updateJumpList({});

  let isMiniMode = false;
  let saveStateTimeout = null;
  const scheduleSaveState = () => {
    if (isMiniMode) return;
    clearTimeout(saveStateTimeout);
    saveStateTimeout = setTimeout(() => saveWindowState(win), 500);
  };
  // The mini player is always on top: keep it inside the work area so it never covers the taskbar or a strip drawn in it.
  const keepMiniInWorkArea = () => {
    if (!isMiniMode || win.isDestroyed()) return;
    const bounds = win.getBounds(), work = screen.getDisplayMatching(bounds).workArea;
    const next=taskbar.miniBounds(bounds,work);
    if(!next)return;
    const [minWidth,minHeight]=win.getMinimumSize();
    if(minWidth!==next.width||minHeight!==next.height)win.setMinimumSize(next.width,next.height);
    if(['x','y','width','height'].some(k=>bounds[k]!==next[k]))win.setBounds(next);
  };
  win.on('moved', keepMiniInWorkArea);
  const stopMiniDisplayWatch=taskbar.watchDisplayChanges(screen,keepMiniInWorkArea);
  win.once('closed',stopMiniDisplayWatch);
  win.on('resize', scheduleSaveState);
  win.on('move', scheduleSaveState);
  win.on('close', () => { clearTimeout(saveStateTimeout); if (!isMiniMode) saveWindowState(win); });

  // Windows delegates media keys to the renderer MediaSession, not globalShortcut.
  const sendMediaKey = (action) => { if (!win.isDestroyed()) win.webContents.send('media-key', action); };
  const mediaKeys = taskbar.registerMediaKeys(globalShortcut, sendMediaKey);
  console.log('media key owner: ' + mediaKeys.owner);
  if (mediaKeys.refused.length) console.log('media keys owned by another program: ' + mediaKeys.refused.join(', '));
  win.on('closed', () => taskbar.releaseMediaKeys(globalShortcut));

  let thumbbarIcons = null;
  let isPlaying = false;
  function updateThumbbar() {
    if (!thumbbarIcons || win.isDestroyed()) return;
    win.setThumbarButtons(taskbar.thumbbarButtons({ playing: isPlaying, labels: flyoutLabels, icons: thumbbarIcons }).map((b) => ({ icon: b.icon, tooltip: b.tooltip, click: () => sendMediaKey(b.action) })));
  }

  // IPC hardening: every channel is answered only to the main window (or, for the two read-only constants, the Help window)
  // and every argument is type-checked and size-limited here - the renderer is not trusted.
  const fromMain = (e) => !win.isDestroyed() && e.sender === win.webContents && !!e.senderFrame && e.senderFrame === win.webContents.mainFrame && isMainPage(e.senderFrame.url,app.isPackaged);
  ipcMain.handle('audio:worklet-dev',async e=>{
    if(!fromMain(e)||!experimentalDsp)return null;
    const file=localPath(path.join(__dirname,'renderer','dsp-dev','opsis-dsp.wasm'));
    if(!file)return null;
    try{
      const handle=await fs.promises.open(file,'r');
      try{
        const stat=await handle.stat();
        if(stat.size<8||stat.size>4*1024*1024)return null;
        const bytes=Buffer.alloc(stat.size);
        let offset=0;while(offset<bytes.length){const q=await handle.read(bytes,offset,bytes.length-offset,offset);if(!q.bytesRead)return null;offset+=q.bytesRead;}
        if((await handle.stat()).size!==stat.size||bytes.readUInt32LE(0)!==0x6d736100||!fromMain(e))return null;
        return new Uint8Array(bytes);
      }finally{await handle.close();}
    }catch{return null;}
  });
  const fromApp = (e) => fromMain(e) || (!!helpWindow && !helpWindow.isDestroyed() && e.sender === helpWindow.webContents && !!e.senderFrame && e.senderFrame === helpWindow.webContents.mainFrame && isUiPage(e.senderFrame.url,'help.html'));
  // Read-only detection of installed FxSound; never launch it or change system audio settings.
  let fxStatusCache=null,fxStatusAt=0,fxStatusPending=null;
  function fxSoundStatus() {
    if(process.platform!=='win32')return Promise.resolve({installed:null,running:null});
    if(fxStatusCache&&Date.now()-fxStatusAt<30000)return Promise.resolve(fxStatusCache);
    if(fxStatusPending)return fxStatusPending;
    const ps=path.join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
    const script="$ErrorActionPreference='Stop'; $p=@('HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKLM:\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKCU:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*'); $installed=[bool](Get-ItemProperty $p -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -match '^FxSound(?:\\s|$)' } | Select-Object -First 1); $running=[bool](Get-Process -Name FxSound -ErrorAction SilentlyContinue | Select-Object -First 1); @{installed=$installed;running=$running} | ConvertTo-Json -Compress";
    fxStatusPending=new Promise(resolve=>execFile(ps,['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,timeout:5000,maxBuffer:4096},(err,out)=>{
      let result={installed:null,running:null};
      if(!err)try{const r=JSON.parse(out);result={installed:typeof r.installed==='boolean'?r.installed:null,running:typeof r.running==='boolean'?r.running:null};}catch{}
      fxStatusCache=result;fxStatusAt=Date.now();resolve(result);
    })).finally(()=>{fxStatusPending=null;});
    return fxStatusPending;
  }
  ipcMain.handle('fxsound:detect',async(e)=>fromMain(e)?(await fxSoundStatus()).installed:null);
  ipcMain.handle('fxsound:status',async(e)=>fromMain(e)?fxSoundStatus():null);
  const PNG_DATA_URL = /^data:image\/png;base64,[A-Za-z0-9+/=]{1,200000}$/;

  ipcMain.on('thumbbar:icons', (event, icons) => {
    if (!fromMain(event) || !icons || !['prev', 'play', 'pause', 'next'].every((k) => typeof icons[k] === 'string' && PNG_DATA_URL.test(icons[k]))) return;
    thumbbarIcons = {
      prev: nativeImage.createFromDataURL(icons.prev),
      play: nativeImage.createFromDataURL(icons.play),
      pause: nativeImage.createFromDataURL(icons.pause),
      next: nativeImage.createFromDataURL(icons.next),
    };
    updateThumbbar();
  });

  // Local flyout is lazy, shares the existing media-key route, and has no
  // desktop watcher. Restore opt-in using the previous branch's setting key.
  let flyout=null,flyoutAuto=false,flyoutTitle='',flyoutLang='el';
  let flyoutState={title:'',playing:false,owner:'audio',id:0,progress:null};
  let flyoutLabels={audio:'Music',video:'Video',empty:'No track loaded',prev:'Previous',next:'Next',play:'Play',pause:'Pause',stop:'Stop',close:'Close',seek:'Seek',volume:'Volume',mute:'Mute',unmute:'Unmute'};
  function openFlyout(manual){
    if(!flyout)flyout=require('./flyout-main').attachFlyout(win,()=>({...flyoutState,theme:currentTheme,lang:flyoutLang,labels:flyoutLabels}),()=>{flyoutState.progress=null;});
    return flyout.open(manual);
  }
  ipcMain.handle('flyout:open',event=>fromMain(event)?openFlyout(true):false);
  // The player inside the Windows taskbar: same actions as the thumbnail toolbar and the media keys.
  let taskbarPlayerStatus='';
  const taskbarPositionFile=path.join(app.getPath('userData'),'taskbar-player-position.json');
  const taskbarPlayer=require('./taskbar-widget').createTaskbarWidget({
    loadPosition:()=>JSON.parse(fs.readFileSync(taskbarPositionFile,'utf8')),
    savePosition:value=>fs.writeFileSync(taskbarPositionFile,JSON.stringify(value)),
    onAction:action=>{
      if(win.isDestroyed())return;
      if(action!=='open'){sendMediaKey(action);return;}
      if(win.isMinimized())win.restore();
      win.show();win.focus();
    },
    onStatus:status=>{taskbarPlayerStatus=status;if(!win.isDestroyed())win.webContents.send('taskbar-player:status',status);},
  });
  let taskbarDragLabel='';
  const taskbarPlayerSettings=()=>({lang:flyoutLang,labels:{...flyoutLabels,drag:taskbarDragLabel}});
  let taskbarPlayerOn=false;
  ipcMain.handle('taskbar-player:set',(event,on)=>{
    if(!fromMain(event)||typeof on!=='boolean')return null;
    taskbarPlayerOn=on;taskbarPlayer.setEnabled(on,taskbarPlayerSettings());
    return {available:taskbarPlayer.available,status:taskbarPlayerStatus};
  });
  win.on('closed',()=>taskbarPlayer.close());
  app.once('will-quit',()=>taskbarPlayer.close());
  ipcMain.handle('desktop:windows-mixer',async event=>{
    if(!fromMain(event)||!win.isFocused()||!win.isVisible())return false;
    const uri=taskbar.windowsMixerUri(process.platform);
    if(!uri)return false;
    try{await require('electron').shell.openExternal(uri);return true;}catch{return false;}
  });
  ipcMain.on('flyout:settings',(event,data)=>{
    if(!fromMain(event)||!data||typeof data.automatic!=='boolean'||typeof data.lang!=='string'||!/^[a-z]{2}$/.test(data.lang))return;
    if(!data.labels||!Object.keys(flyoutLabels).every(k=>typeof data.labels[k]==='string'&&data.labels[k].length<=120))return;
    flyoutAuto=data.automatic;flyoutLang=data.lang;flyoutLabels=Object.fromEntries(Object.keys(flyoutLabels).map(k=>[k,data.labels[k]]));
    updateThumbbar();
    if(!flyoutAuto)flyout?.closeAutomatic();
    flyout?.send();
    if(taskbarPlayerOn)taskbarPlayer.setEnabled(true,taskbarPlayerSettings());
  });
  ipcMain.on('flyout:progress',(event,data)=>{
    if(!fromMain(event)||!flyout?.window())return;
    const next=require('./flyout-policy').progress(data,flyoutState);
    if(!next||JSON.stringify(next)===JSON.stringify(flyoutState.progress))return;
    flyoutState.progress=next;flyout.send();
  });
  const trackNotifications = require('./track-notification-policy').createTrackNotificationPolicy();
  // Wait for the renderer's saved preference before any native submission.
  let trackNotificationsEnabled = false;
  ipcMain.on('settings:track-notifications', (event, enabled) => { if (fromMain(event) && typeof enabled === 'boolean') trackNotificationsEnabled = enabled; });

  let lastCrashText='',lastCrashAt=0,crashWindowStart=0,crashWindowCount=0;
  ipcMain.on('crash:log', (event, details) => {
    if (!fromMain(event) || typeof details !== 'string') return;
    try {
      const logPath = path.join(app.getPath('userData'), 'crash.log');
      const now=Date.now(),message=details.slice(0,4000);
      if(now-crashWindowStart>=60000){crashWindowStart=now;crashWindowCount=0;}
      if(crashWindowCount>=12||(message===lastCrashText&&now-lastCrashAt<10000))return;
      crashWindowCount++;lastCrashText=message;lastCrashAt=now;
      require('./resource-diagnostics').appendBoundedLog(logPath,`[${new Date(now).toISOString()}] ${message}\n`);
    } catch { /* best-effort — never let logging itself crash the app */ }
  });
  ipcMain.handle('crash:get-log-path', (e) => (fromMain(e) ? path.join(app.getPath('userData'), 'crash.log') : null));

  ipcMain.handle('autostart:get', (e) => (fromMain(e) ? app.getLoginItemSettings().openAtLogin : false));
  ipcMain.on('autostart:set', (event, enabled) => {
    if (!fromMain(event) || typeof enabled !== 'boolean') return;
    app.setLoginItemSettings({ openAtLogin: enabled, path: process.execPath });
  });
  // The widget takes a small JPEG; convert once per cover, not on every play/pause.
  let coverSource='',coverSmall='';
  function taskbarCover(picture){
    if(picture===coverSource)return coverSmall;
    coverSource=picture;coverSmall='';
    if(typeof picture!=='string'||picture.length>2000000||!/^data:image\/(?:png|jpeg);base64,/.test(picture))return coverSmall;
    try{
      const image=nativeImage.createFromDataURL(picture);
      if(!image.isEmpty()){
        const {width,height}=image.getSize();
        const encoded=image.resize({...(width>=height?{width:80}:{height:80}),quality:'good'}).toJPEG(78).toString('base64');
        if(encoded.length<=12000)coverSmall=encoded;
      }
    }catch{/* a damaged cover keeps the music icon */}
    return coverSmall;
  }
  ipcMain.on('now-playing:update', (event, payload) => {
    if (!fromMain(event) || !payload || typeof payload !== 'object') return;
    const playing = payload.playing === true;
    const title = typeof payload.title === 'string' ? payload.title.slice(0, 300) : '';
    const owner=payload.owner==='video'?'video':'audio';
    const id=Number.isSafeInteger(payload.id)&&payload.id>=0?payload.id:0;
    const progress=flyoutState.title===title&&flyoutState.owner===owner&&flyoutState.id===id?flyoutState.progress:null;
    flyoutState={title,playing,owner,id,progress};
    const identity=title?owner+':'+id+':'+title:'';
    if(flyoutAuto&&playing&&identity&&identity!==flyoutTitle)void openFlyout(false);
    if(playing||!title)flyoutTitle=identity;
    flyout?.send();
    isPlaying = playing;
    win.setTitle(title ? `${title} — Opsis Media Suite` : 'Opsis Media Suite');
    updateThumbbar();
    const artist=typeof payload.artist==='string'?payload.artist.slice(0,300):'';
    taskbarPlayer.update({title,artist,artwork:taskbarCover(payload.picture),playing});
    try {
      trackNotifications.update({identity,playing,enabled:trackNotificationsEnabled},()=>{
        if(!Notification.isSupported())return false;
        new Notification({title:'Opsis Media Suite',body:title,silent:true}).show();
        return true;
      });
    } catch { /* a failed OS presentation must not interrupt playback */ }
  });

  const applyMaterial = require('./window-material').bindMaterial(
    win, require('electron').nativeTheme, process.platform, os.release());
  ipcMain.on('theme:changed', (event, theme, material) => {
    if (!fromMain(event) || typeof theme !== 'string' || !/^[a-z0-9-]{1,30}$/.test(theme)) return;
    currentTheme = theme;
    applyMaterial(material);
    flyout?.send();
    if (helpWindow && !helpWindow.isDestroyed()) {
      helpWindow.webContents.send('theme:sync', theme);
    }
  });

  ipcMain.on('window:tray-settings',(e,data)=>{
    if(!fromMain(e)||!trayLifecycle.configure(data))return;
    if(data.menu&&typeof data.menu==='object'){
      updateJumpList(taskbar.menuLabels(data.menu));
      taskbarDragLabel=typeof data.menu.drag==='string'?data.menu.drag.slice(0,120):'';
      if(taskbarPlayerOn)taskbarPlayer.setEnabled(true,taskbarPlayerSettings());
    }
  });
  ipcMain.on('window:minimize', (e) => { if (fromMain(e)) win.minimize(); });
  ipcMain.on('window:maximize-toggle', (e) => {
    if (!fromMain(e)) return;
    if (isMiniMode) return;
    if (win.isMaximized()) win.unmaximize(); else win.maximize();
  });

  let normalBounds = null, miniFromMaximized = false;
  ipcMain.on('window:mini-mode', (event, enable) => {
    if (!fromMain(event) || typeof enable !== 'boolean' || enable === isMiniMode) return;
    isMiniMode = enable;
    if (enable) {
      // A maximized window ignores the mini size and would come back with screen-sized normal bounds.
      miniFromMaximized = win.isMaximized();
      if (miniFromMaximized) win.unmaximize();
      normalBounds = win.getBounds();
      win.setAlwaysOnTop(true);
      win.setResizable(false);
      win.setMinimumSize(taskbar.MINI_SIZE.width, taskbar.MINI_SIZE.height); // the normal 1180x760 floor would otherwise keep the window from shrinking
      win.setSize(taskbar.MINI_SIZE.width, taskbar.MINI_SIZE.height);
      keepMiniInWorkArea();
    } else {
      win.setAlwaysOnTop(false);
      win.setResizable(true);
      const floor = taskbar.windowFloor(WINDOW_WIDTH, WINDOW_HEIGHT, screen.getDisplayMatching(normalBounds || win.getBounds()).workArea);
      win.setMinimumSize(floor.width, floor.height);
      if (normalBounds) win.setBounds(normalBounds);
      else win.setSize(floor.width, floor.height);
      normalBounds = null;
      if (miniFromMaximized) win.maximize();
    }
  });
  win.on('maximize', () => win.webContents.send('window:maximized-state', true));
  win.on('unmaximize', () => win.webContents.send('window:maximized-state', false));
  ipcMain.on('window:close', (e) => { if (fromMain(e)) win.close(); });
  ipcMain.on('app:version-sync', (event) => { event.returnValue = fromApp(event) ? app.getVersion() : ''; });
  ipcMain.on('paths:music-sync', (event) => { event.returnValue = fromMain(event) ? app.getPath('music') : ''; });
  ipcMain.on('help:open', (e) => { if (fromMain(e)) createHelpWindow(win); });

  ipcMain.handle('deps:check', async (e) => {
    if (!fromMain(e)) return { ffmpeg: { ok: false, path: null } };
    const ffmpegPath = await resolveFfmpegPath();
    return { ffmpeg: { ok: !!ffmpegPath, path: ffmpegPath } };
  });

  ipcMain.handle('deps:install', async (e) => {
    if (!fromMain(e)) return { ok: false, error: 'denied' };
    try {
      const installedPath = await installFfmpeg((progress) => {
        win.webContents.send('deps:progress', progress);
      }, (info) => confirmFfmpegDownload(win, info));
      return { ok: true, path: installedPath };
    } catch (err) {
      return { ok: false, error: err.message, cancelled: err.code === 'cancelled' };
    }
  });

  let metadataBusy=false, metadataCancelled=false;
  const tagUndo=require('./music-undo').createTagUndo();
  const tagsWritten=async rows=>{await tagUndo.record(rows);return {rows,undo:tagUndo.size()};};
  ipcMain.handle('metadata:undo',async event=>{
    if(!fromMain(event)||metadataBusy)return {error:'busy or denied'};
    metadataBusy=true;metadataCancelled=false;
    try{
      const files=tagUndo.peek();
      if(!files.length)return {error:'Nothing to undo in this session / Δεν υπάρχει κάτι για αναίρεση σε αυτή τη συνεδρία'};
      const confirm=await dialog.showMessageBox(win,{type:'question',buttons:['Cancel / Ακύρωση','Undo / Αναίρεση'],defaultId:0,cancelId:0,message:'Undo the last tag change? / Αναίρεση της τελευταίας αλλαγής tags;',detail:'Each file returns to its backup only if it has not changed since. Backups are kept.\n'+files.slice(0,12).map(f=>path.basename(f)).join('\n')+(files.length>12?'\n… '+(files.length-12)+' more':'')});
      if(confirm.response!==1||metadataCancelled||win.isDestroyed())return {cancelled:true};
      const rows=await tagUndo.undo({cancelled:()=>metadataCancelled||win.isDestroyed()});
      return {rows,undo:tagUndo.size()};
    }catch(err){return {error:String(err.message).slice(0,250)};}
    finally{metadataBusy=false;}
  });
  win.once('closed',()=>{metadataCancelled=true;});
  ipcMain.handle('metadata:cancel',e=>{if(!fromMain(e)||!metadataBusy)return false;metadataCancelled=true;return true;});
  ipcMain.handle('metadata:complete',async(event,mode,values)=>{
    if(!fromMain(event)||metadataBusy||!['auto','manual','selectedManual','online','fingerprint','cover','legacy'].includes(mode))return {error:'busy or denied'};
    metadataBusy=true;metadataCancelled=false;
    try{
      const tags=require('./music-tags');
      const formats=mode==='legacy'?['mp3']:mode==='fingerprint'?['mp3','flac']:mode==='cover'?['mp3','flac','wav','m4a','ogg','opus']:['mp3','flac','wav','m4a','ogg','opus','wma'];
      // Renderer-provided path is a selection hint, not a write grant.
      const selectedMode=mode==='selectedManual';
      const selected=selectedMode&&typeof values?.selectedPath==='string'&&values.selectedPath.length<=4096?localPath(values.selectedPath):null;
      const proposed=selectedMode?tags.clean(values?.tags):null;
      if(selectedMode&&(!selected||!formats.includes(path.extname(selected).slice(1).toLowerCase())||!Object.keys(proposed).length))return {error:'No supported local track or usable tag values'};
      const picked=await dialog.showOpenDialog(win,{title:'Select '+formats.join(' / ').toUpperCase()+' files',properties:mode==='auto'?['openFile','multiSelections']:['openFile'],...(selectedMode?{defaultPath:selected}:{}),filters:[{name:formats.join(' / ').toUpperCase(),extensions:formats}]});
      if(picked.canceled||metadataCancelled||win.isDestroyed())return {cancelled:true};
      if(picked.filePaths.length>50)return {error:'Maximum 50 files per batch'};
      if(selectedMode){
        if(picked.filePaths.length!==1||localPath(picked.filePaths[0])!==selected)return {error:'Select the exact inspected track / Επιλέξτε το ίδιο τραγούδι'};
        const {mediaIdentitySync}=require('./media-stream'),expected=mediaIdentitySync(selected);
        const allowed=()=>!!expected&&fromMain(event)&&!metadataCancelled&&!win.isDestroyed()&&localPath(selected)===selected&&mediaIdentitySync(selected)===expected;
        const metadata=await tags.readStableTrackMetadata(selected,{skipCovers:true,singleLink:true,allowed});
        if(!metadata||!allowed())return {error:'Unsupported or changed local file'};
        const preview=tags.selectedTagPreview(proposed,metadata);
        if(!Object.keys(preview.add).length)return {error:'The proposed tags already exist / Οι προτεινόμενες ετικέτες υπάρχουν'};
        const detail=[path.basename(selected),...Object.entries(preview.add).map(([k,v])=>k+' = '+v),
          ...(preview.keep.length?['Existing fields kept: '+preview.keep.join(', ')]:[]),
          'Only missing tags in supported layouts are added; existing frames and audio remain untouched. Original backup retained.'].join('\n');
        const confirm=await dialog.showMessageBox(win,{type:'question',message:'Review missing tags / Έλεγχος νέων ετικετών',detail,buttons:['Cancel / Ακύρωση','Complete tags / Συμπλήρωση'],defaultId:0,cancelId:0,noLink:true});
        if(confirm.response!==1||!allowed())return {cancelled:true};
        return tagsWritten([{file:selected,...await tags.complete(selected,preview.add,{expectedIdentity:expected,cancelled:()=>!allowed()})}]);
      }
      if(mode==='legacy'){
        const file=localPath(picked.filePaths[0]);
        if(!file||path.extname(file).toLowerCase()!=='.mp3')return {error:'Unsupported local MP3'};
        const allowed=()=>fromMain(event)&&!metadataCancelled&&!win.isDestroyed();
        const metadata=await tags.readStableTrackMetadata(file,{skipCovers:true,singleLink:true,allowed});
        if(!allowed())return {cancelled:true};
        if(!metadata)return {error:'Unsupported or changed local file'};
        return {legacyPreview:tags.previewLegacyGreek(metadata)};
      }
      if(mode==='cover'){
        const file=picked.filePaths[0];
        const image=await dialog.showOpenDialog(win,{title:'Select local cover (JPEG / PNG)',properties:['openFile'],filters:[{name:'JPEG / PNG',extensions:['jpg','jpeg','png']}]});
        if(image.canceled||metadataCancelled||win.isDestroyed())return {cancelled:true};
        const cover=await tags.readLocalCover(image.filePaths[0]);
        if(!cover||nativeImage.createFromBuffer(cover.data).isEmpty())return {error:'Invalid JPEG / PNG cover (maximum 4096 px)'};
        const confirm=await dialog.showMessageBox(win,{type:'question',message:'Add missing cover only? / Προσθήκη μόνο αν λείπει εξώφυλλο;',detail:path.basename(file)+' — '+cover.width+' × '+cover.height+' px. Original backup retained; existing artwork is never replaced.',buttons:['Cancel / Ακύρωση','Add cover / Προσθήκη'],defaultId:0,cancelId:0});
        if(confirm.response!==1||metadataCancelled||win.isDestroyed())return {cancelled:true};
        return tagsWritten([{file,...await tags.complete(file,{}, {cover,cancelled:()=>metadataCancelled||win.isDestroyed()})}]);
      }
      if(mode==='online'||mode==='fingerprint'){
        const file=picked.filePaths[0], stat=await fs.promises.lstat(file);
        if(!stat.isFile()||stat.size>512*1024*1024||/^(\\\\|\/\/)/.test(file))return {error:'Unsupported local file'};
        const real=await fs.promises.realpath(file);
        if(path.resolve(file).toLowerCase()!==real.toLowerCase()||stat.nlink!==1)return {error:'Redirected or linked file'};
        const mm=await import('music-metadata');const m=await mm.parseFile(file,{duration:mode==='fingerprint',skipCovers:true});
        const lookup=require('./music-lookup');let choices;
        if(mode==='fingerprint'){
          const key=process.env.OPSIS_ACOUSTID_APP_KEY;
          if(!key)return {error:'AcoustID application key is not configured. Fingerprint identification is unavailable in this build.'};
          const ffmpeg=await resolveFfmpegPath();
          if(!ffmpeg)return {error:'FFmpeg is not installed'};
          if(!Number.isFinite(m.format.duration))return {error:'Audio duration unavailable'};
          const consent=await dialog.showMessageBox(win,{type:'question',message:'Send acoustic fingerprint and duration to AcoustID?',detail:'The fingerprint is derived locally from up to 120 seconds. No audio file, file name or path is uploaded.',buttons:['Cancel / Ακύρωση','Identify / Αναγνώριση'],defaultId:0,cancelId:0});
          if(consent.response!==1||metadataCancelled||win.isDestroyed())return {cancelled:true};
          const fp=await lookup.fingerprint(ffmpeg,file);
          if(metadataCancelled||win.isDestroyed())return {cancelled:true};
          choices=await lookup.acousticSearch(fp,m.format.duration,key);
        }else{
          const guessed=tags.infer(file), displayed=tags.readTrackText(m),artist=displayed.artist||guessed.artist,title=displayed.title||guessed.title;
          if(!artist||!title)return {error:'Artist and title needed / Απαιτούνται καλλιτέχνης και τίτλος'};
          const consent=await dialog.showMessageBox(win,{type:'question',buttons:['Cancel / Ακύρωση','Search MusicBrainz'],defaultId:0,cancelId:0,message:'Send artist and title to MusicBrainz?',detail:artist+' — '+title+'\nNo file, path or audio is uploaded.'});
          if(consent.response!==1||metadataCancelled||win.isDestroyed())return {cancelled:true};
          choices=await lookup.search({artist,title});
        }
        if(metadataCancelled||win.isDestroyed())return {cancelled:true};
        if(!choices.length)return {error:'No matches / Χωρίς αποτελέσματα'};
        // Native dialog buttons are intentionally limited to five candidates per page.
        let selected=null;
        for(let i=0;i<choices.length;i+=5){
          const page=choices.slice(i,i+5),more=i+5<choices.length;
          const labels=page.map((r,j)=>(i+j+1)+'. '+r.title+' — '+r.artist+' | '+(r.album||'—')+' '+r.year);
          const answer=await dialog.showMessageBox(win,{type:'question',message:'Choose exact recording and album / Επιλέξτε έκδοση',detail:'Search scores are not proof of identity. Existing tags will not be overwritten.',buttons:['Cancel / Ακύρωση',...labels,...(more?['More / Περισσότερα']:[])],defaultId:0,cancelId:0,noLink:true});
          if(answer.response===0||metadataCancelled||win.isDestroyed())return {cancelled:true};
          if(answer.response<=page.length){selected=page[answer.response-1];break;}
        }
        if(!selected)return {cancelled:true};
        const ok=await dialog.showMessageBox(win,{type:'question',message:'Fill only missing tags?',detail:[selected.title,selected.artist,selected.album,selected.year].filter(Boolean).join(' — '),buttons:['Cancel / Ακύρωση','Save tags / Αποθήκευση','View cover online / Εξώφυλλο'],defaultId:0,cancelId:0});
        if(ok.response===2){const link=lookup.coverURL(selected.releaseId);if(link)await require('electron').shell.openExternal(link);return {cancelled:true};}
        if(ok.response!==1||metadataCancelled||win.isDestroyed())return {cancelled:true};
        return tagsWritten([{file,...await tags.complete(file,selected,{cancelled:()=>metadataCancelled||win.isDestroyed()})}]);
      }
      const planned=picked.filePaths.map(file=>({file,values:mode==='auto'?tags.clean(tags.infer(file)):tags.clean(values)}));
      const usable=planned.filter(row=>Object.keys(row.values).length);
      if(!usable.length)return {error:'No usable tag values / Δεν βρέθηκαν στοιχεία'};
      const preview=usable.slice(0,12).map(row=>path.basename(row.file)+': '+Object.entries(row.values).map(([k,v])=>k+'='+v).join(', ')).join('\n');
      const confirm=await dialog.showMessageBox(win,{type:'question',buttons:['Cancel / Ακύρωση','Complete tags / Συμπλήρωση'],defaultId:0,cancelId:0,message:'Fill missing tags in supported audio layouts only? / Συμπλήρωση μόνο κενών tags;',detail:'Original backups are retained beside the files. Existing tags are not replaced. Close players using these files.\n'+preview+(usable.length>12?'\n… '+(usable.length-12)+' more':'')});
      if(confirm.response!==1)return {cancelled:true};
      const rows=[];
      for(const row of planned){
        const {file,values}=row;
        if(metadataCancelled||win.isDestroyed()){rows.push({file,status:'cancelled'});continue;}
        if(!Object.keys(values).length)rows.push({file,status:'skipped'});
        else try{rows.push({file,...await tags.complete(file,values,{cancelled:()=>metadataCancelled||win.isDestroyed()})});}
        catch(err){rows.push({file,status:err.code==='cancelled'?'cancelled':'failed',error:String(err.message).slice(0,250)});}
        if(!win.isDestroyed())win.webContents.send('metadata:progress',{done:rows.length,total:planned.length});
      }
      return tagsWritten(rows);
    }catch(err){return {error:String(err.message).slice(0,250)};}
    finally{metadataBusy=false;}
  });
  let musicFolderJob=null,catalogJob=null;
  ipcMain.handle('music:import-folder',async e=>{
    if(win.isDestroyed()||!fromMain(e)||musicFolderJob||catalogJob)return {error:'busy or denied'};
    const job=musicFolderJob={cancelled:false};
    const cancelled=()=>job.cancelled||win.isDestroyed();
    try{
      const picked=await dialog.showOpenDialog(win,{title:'Import music folder / Εισαγωγή φακέλου μουσικής',properties:['openDirectory']});
      if(picked.canceled||cancelled()||!fromMain(e))return {cancelled:true};
      const result=await require('./music-library').scanFolder(picked.filePaths[0],{cancelled});
      return cancelled()||!fromMain(e)?{cancelled:true}:result;
    }catch{return cancelled()?{cancelled:true}:{error:'Music folder could not be read'};}
    finally{if(musicFolderJob===job)musicFolderJob=null;}
  });
  ipcMain.handle('music:cancel-folder',e=>{
    if(win.isDestroyed()||!fromMain(e)||!musicFolderJob)return false;
    musicFolderJob.cancelled=true;return true;
  });
  // One explicitly granted catalogue root per window; persisted renderer
  // cache is display-only, never an authorization token after restart.
  const library=require('./music-library');
  const {localDirectory}=require('./local-media-policy');
  let catalogRoot=null,catalogRows=[],catalogSnapshot=null,catalogRevision=0,catalogRootEpoch=0,catalogWatch=null,catalogTimer=null,catalogDirty=false,catalogSequence=0,catalogWatchFailed=false;
  function stopCatalogWatch(){if(catalogTimer!==null)clearTimeout(catalogTimer);catalogTimer=null;catalogWatch?.close();catalogWatch=null;catalogDirty=false;}
  function catalogState(){return {ok:true,attached:!!catalogRoot,watching:!!catalogWatch,watchFailed:catalogWatchFailed,busy:!!catalogJob,revision:catalogRevision,rootEpoch:catalogRootEpoch,sequence:catalogSequence,snapshot:catalogSnapshot};}
  function publishCatalog(){catalogSequence++;if(!win.isDestroyed()&&isMainPage(win.webContents.mainFrame?.url,app.isPackaged))win.webContents.send('catalog:state',catalogState());}
  async function refreshCatalog(root,job){
    const same=root===catalogRoot;
    const result=await library.scanMediaFolder(root,{cancelled:()=>job.cancelled||win.isDestroyed()});
    if(result.cancelled||job.cancelled||win.isDestroyed())return false;
    const complete=!result.truncated&&!result.failures;
    const delta=library.catalogDelta(same?catalogRows:[],result.rows,complete&&(!same||catalogSnapshot?.complete===true));
    if(!same){stopCatalogWatch();catalogWatchFailed=false;catalogRootEpoch++;}
    catalogRoot=result.root;catalogRows=result.rows;
    catalogSnapshot={root:path.basename(result.root)||result.root,checked:Date.now(),complete,rows:result.rows.map(({path,...r})=>r),delta};
    catalogRevision++;return true;
  }
  function queueCatalogRefresh(){
    catalogDirty=true;
    if(!catalogWatch||catalogTimer!==null)return;
    const watch=catalogWatch;
    catalogTimer=setTimeout(async()=>{
      catalogTimer=null;if(catalogWatch!==watch||!catalogRoot||win.isDestroyed())return;
      if(catalogJob||musicFolderJob){queueCatalogRefresh();return;}
      if(!catalogDirty)return;catalogDirty=false;const job=catalogJob={cancelled:false};publishCatalog();
      try{await refreshCatalog(catalogRoot,job);}catch{if(catalogSnapshot){catalogSnapshot={...catalogSnapshot,complete:false};catalogRevision++;}}
      finally{if(catalogJob===job)catalogJob=null;publishCatalog();if(catalogDirty)queueCatalogRefresh();}
    },2000);
    catalogTimer.unref?.();
  }
  ipcMain.handle('catalog:pick',async e=>{
    if(!fromMain(e)||win.isDestroyed()||catalogJob||musicFolderJob)return {ok:false};
    const job=catalogJob={cancelled:false};publishCatalog();
    try{
      const picked=await dialog.showOpenDialog(win,{title:'Media library / Βιβλιοθήκη πολυμέσων',properties:['openDirectory']});
      if(picked.canceled||job.cancelled||!fromMain(e))return {canceled:true};
      const root=localDirectory(picked.filePaths[0]);if(!root)return {ok:false};
      return {ok:await refreshCatalog(root,job)};
    }catch{return {ok:false};}finally{if(catalogJob===job)catalogJob=null;publishCatalog();}
  });
  ipcMain.handle('catalog:refresh',async e=>{
    if(!fromMain(e)||win.isDestroyed()||!catalogRoot||catalogJob||musicFolderJob)return {ok:false};
    const job=catalogJob={cancelled:false};publishCatalog();
    try{return {ok:await refreshCatalog(catalogRoot,job)};}catch{if(catalogSnapshot){catalogSnapshot={...catalogSnapshot,complete:false};catalogRevision++;}return {ok:false};}
    finally{if(catalogJob===job)catalogJob=null;publishCatalog();}
  });
  ipcMain.handle('catalog:state',e=>fromMain(e)?catalogState():null);
  ipcMain.handle('catalog:watch',(e,on)=>{
    if(!fromMain(e)||win.isDestroyed()||typeof on!=='boolean'||catalogJob||!catalogRoot)return false;
    stopCatalogWatch();catalogWatchFailed=false;
    if(on)try{
      if(localDirectory(catalogRoot)!==catalogRoot)throw Error('catalogue root unavailable');
      const watcher=fs.watch(catalogRoot,{recursive:true,persistent:false},()=>{if(catalogWatch===watcher)queueCatalogRefresh();});catalogWatch=watcher;
      watcher.on('error',()=>{if(catalogWatch===watcher){stopCatalogWatch();catalogWatchFailed=true;publishCatalog();}});
    }catch{catalogWatchFailed=true;publishCatalog();return false;}
    publishCatalog();return !!catalogWatch===on;
  });
  ipcMain.handle('catalog:clear',e=>{
    if(!fromMain(e)||catalogJob)return false;stopCatalogWatch();catalogWatchFailed=false;catalogRoot=null;catalogRows=[];catalogSnapshot=null;catalogRevision++;catalogRootEpoch++;publishCatalog();return true;
  });
  ipcMain.handle('catalog:open',async(e,revision,relative)=>{
    if(!fromMain(e)||win.isDestroyed()||catalogJob||!Number.isSafeInteger(revision)||revision!==catalogRevision||typeof relative!=='string'||relative.length>1024||!catalogRoot)return null;
    const row=catalogRows.find(r=>r.relative===relative);if(!row||localPath(row.path)!==row.path)return null;
    const rel=path.relative(catalogRoot,row.path).split(path.sep).join('/');if(rel!==row.relative||rel.startsWith('../')||path.isAbsolute(rel))return null;
    try{const st=await fs.promises.stat(row.path);if(!st.isFile()||st.size!==row.size||st.mtimeMs!==row.modified||catalogJob||revision!==catalogRevision||!fromMain(e)||localPath(row.path)!==row.path)return null;
      if(row.kind==='photo'){if(!mediaApi?.approveCatalogImage(row.path))return null;}
      else if(!mediaApi?.remember(row.path))return null;
      return {kind:row.kind,path:row.path};
    }catch{return null;}
  });
  win.once('closed',()=>{stopCatalogWatch();if(catalogJob)catalogJob.cancelled=true;});
  // Called only by the existing isolated Electron self-test; no test IPC.
  async function testCatalogNative(js,until,check){
    if(process.env.WAVEFRAME_SELFTEST!=='1'||!process.env.WAVEFRAME_USER_DATA)return;
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'opsis-catalog-native-'));
    const root=localDirectory(dir),photo=path.join(root,'sample.png');
    try{
      const pixels=Buffer.alloc(32*24*4,255);for(let i=0;i<pixels.length;i+=4){pixels[i]=30;pixels[i+1]=130;pixels[i+2]=230;}
      const image=nativeImage.createFromBitmap(pixels,{width:32,height:24}).toPNG();fs.writeFileSync(photo,image);
      const wave=Buffer.alloc(44+8000*2);wave.write('RIFF',0);wave.writeUInt32LE(wave.length-8,4);wave.write('WAVEfmt ',8);wave.writeUInt32LE(16,16);wave.writeUInt16LE(1,20);wave.writeUInt16LE(1,22);wave.writeUInt32LE(8000,24);wave.writeUInt32LE(16000,28);wave.writeUInt16LE(2,32);wave.writeUInt16LE(16,34);wave.write('data',36);wave.writeUInt32LE(wave.length-44,40);
      fs.writeFileSync(path.join(root,'sample.wav'),wave);
      const job=catalogJob={cancelled:false};
      try{check('catalogue indexes real authorized local PNG and PCM WAV',await refreshCatalog(root,job));}finally{catalogJob=null;publishCatalog();}
      await js("showTab('home');1");
      check('catalogue Home shows real audio and photo counts',await until("document.getElementById('homeCatalogAudio').textContent==='1'&&document.getElementById('homeCatalogPhoto').textContent==='1'&&document.querySelectorAll('#homeCatalogRows button').length===2"));
      check('catalogue displays real size/date metadata for both files',await js("Array.from(document.querySelectorAll('#homeCatalogRows .catalog-row-meta')).length===2&&Array.from(document.querySelectorAll('#homeCatalogRows .catalog-row-meta')).every(x=>x.textContent.includes(' · '))"));
      check('catalogue state exposes monotonic sequence',await js("waveframe.catalogState().then(s=>Number.isSafeInteger(s.sequence)&&s.sequence>=0&&s.watchFailed===false)"));
      await js("(()=>{const s=document.getElementById('homeCatalogSort');s.value='largest';s.dispatchEvent(new Event('change'));return 1})()");
      const expectedOrder=fs.statSync(path.join(root,'sample.wav')).size>=fs.statSync(photo).size?'sample.wav':'sample.png';
      check('catalogue native view sorts real files by size',await until("document.querySelector('#homeCatalogRows button')?.dataset.catalogRow==="+JSON.stringify(expectedOrder)));
      await js("(()=>{const f=document.getElementById('homeCatalogFolder');f.value='.';f.dispatchEvent(new Event('change'));const s=document.getElementById('homeCatalogSort');s.value='path';s.dispatchEvent(new Event('change'));return 1})()");
      check('catalogue native root folder filter preserves both real files',await until("document.querySelectorAll('#homeCatalogRows button').length===2&&document.getElementById('homeCatalogFolder').value==='.'"));
      await js("(()=>{const c=document.getElementById('homeCatalogCollection');c.value='large';c.dispatchEvent(new Event('change'));return 1})()");
      check('catalogue smart large collection has no small real fixture files',await until("document.getElementById('homeCatalogEmpty').hidden===false&&document.querySelectorAll('#homeCatalogRows button').length===0"));
      await js("(()=>{const c=document.getElementById('homeCatalogCollection');c.value='week';c.dispatchEvent(new Event('change'));return 1})()");
      check('catalogue smart recent collection includes new fixture files',await until("document.querySelectorAll('#homeCatalogRows button').length===2"));
      await js("(()=>{const c=document.getElementById('homeCatalogCollection');c.value='all';c.dispatchEvent(new Event('change'));return 1})()");
      await js("(()=>{const f=document.getElementById('homeCatalogFolder');f.value='';f.dispatchEvent(new Event('change'));return 1})()");
      check('catalogue cache contains only relative display rows',await js("(()=>{const v=JSON.parse(localStorage.getItem('waveframe.mediaCatalog'));return OpsisFeatureGuide.validCatalogSnapshot(v)&&v.rows.length===2&&v.rows.every(r=>!Object.hasOwn(r,'path'))&&!Object.hasOwn(WaveframeBackup.collect(localStorage),'waveframe.mediaCatalog')})()"));
      check('music cache tests wait for existing metadata reader',await until("!metadataScanBusy&&metadataQueue.diagnostics().active===0&&metadataQueue.diagnostics().pending===0",12000));
      const cachePath=path.join(root,'sample.wav'),cacheStart=metadataCache.diagnostics();
      const firstMeta=await js("waveframe.readMetadata("+JSON.stringify(cachePath)+")");
      const secondMeta=await js("waveframe.readMetadata("+JSON.stringify(cachePath)+")");
      check('music cache real WAV repeated metadata read hits',!!firstMeta&&JSON.stringify(firstMeta)===JSON.stringify(secondMeta)&&metadataCache.diagnostics().hits>cacheStart.hits);
      const cacheSaved=metadataCache.flush(),diskFile=path.join(app.getPath('userData'),'music-metadata-cache-v1.json');
      check('music cache writes bounded private derived data',cacheSaved&&fs.existsSync(diskFile)&&fs.statSync(diskFile).size<=16*1024*1024&&!fs.readFileSync(diskFile,'utf8').includes(cachePath));
      const cold=require('./music-metadata-cache').createMusicMetadataCache({file:diskFile,source:require('./music-tags').stableTrackSource});
      let reparsed=false;const coldMeta=await cold.read(cachePath,{readUncached:async()=>{reparsed=true;return null;}});
      check('music cache cold instance reuses actual persisted metadata',!reparsed&&JSON.stringify(coldMeta)===JSON.stringify(firstMeta)&&cold.diagnostics().hits===1);
      await js("document.getElementById('metadataClearCache').click();1");
      check('music cache actual clear control removes disk records without deleting source',await until("document.getElementById('metadataCacheStatus').textContent===cacheUi().cleared")&&JSON.parse(fs.readFileSync(diskFile,'utf8')).rows.length===0&&fs.existsSync(cachePath));
      const revision=catalogRevision;
      check('catalogue rejects path traversal and stale revision',await js("Promise.all([waveframe.catalogOpen("+revision+",'../outside.png'),waveframe.catalogOpen("+Math.max(0,revision-1)+",'sample.png')]).then(r=>r.every(x=>x===null))"));
      const admitted=await js("waveframe.catalogOpen("+revision+",'sample.png')");
      const decoded=admitted&&await js("waveframe.photoRead("+JSON.stringify(admitted.path)+")");
      check('catalogue selected photo uses existing authorized reader',admitted?.kind==='photo'&&admitted.path===photo&&decoded?.bytes?.byteLength===image.length);
      const watched=await js("waveframe.catalogWatch(true)");check('explicit catalogue watch enabled on native runner',watched===true);
      if(watched){
        // Use the actual opt-in, existing authorized read path and queue owner.
        const before=await js("playlist.length"),priorIndex=await js("currentTrackIndex");
        await js("document.getElementById('homeCatalogMusicSync').click();1");
        check('music watch adds existing authorized audio without playback',await until("playlist.some(x=>x.path==="+JSON.stringify(path.join(root,'sample.wav'))+")&&playlist.length==="+(before+1)+"&&currentTrackIndex==="+priorIndex));
        // Real RIFF INFO title edit on a fixture only. The same path remains
        // in the queue, while its metadata must be re-read after the watch scan.
        const title=Buffer.from('Watched title\0','ascii'),info=Buffer.alloc(4+8+title.length+(title.length%2));
        info.write('INFO',0);info.write('INAM',4);info.writeUInt32LE(title.length,8);title.copy(info,12);
        const chunk=Buffer.alloc(8);chunk.write('LIST');chunk.writeUInt32LE(info.length,4);
        const changedWave=Buffer.concat([wave,chunk,info]);changedWave.writeUInt32LE(changedWave.length-8,4);
        const watchedPath=path.join(root,'sample.wav');
        check('music watch initial metadata scan settles',await until("!metadataScanBusy&&metadataQueue.diagnostics().active===0&&metadataQueue.diagnostics().pending===0",12000));
        fs.writeFileSync(watchedPath,changedWave);
        check('music watch refreshes real changed WAV title without replacing queue',await until("playlist.some(x=>x.path==="+JSON.stringify(watchedPath)+"&&x.title==='Watched title')&&playlist.length==="+(before+1)+"&&currentTrackIndex==="+priorIndex,12000));
        fs.writeFileSync(path.join(root,'watch-new.wav'),wave);
        check('music watch appends newly discovered real WAV',await until("playlist.some(x=>x.path==="+JSON.stringify(path.join(root,'watch-new.wav'))+")&&playlist.length==="+(before+2),12000));
        await js("(()=>{const i=playlist.findIndex(x=>x.path==="+JSON.stringify(path.join(root,'watch-new.wav'))+");if(i>=0)removeMusicOccurrence(i);return 1;})()");
        fs.writeFileSync(path.join(root,'watch-new.wav'),changedWave);
        await js("waveframe.catalogRefresh()");
        check('music watch does not re-add a manually removed occurrence',await until("!document.getElementById('homeCatalogRefresh').disabled&&playlist.length==="+(before+1)+"&&!playlist.some(x=>x.path==="+JSON.stringify(path.join(root,'watch-new.wav'))+")"));
        await js("document.getElementById('homeCatalogMusicSync').click();1");
        fs.writeFileSync(path.join(root,'watch-disabled.wav'),wave);
        check('disabled music sync preserves queue while catalogue still watches',await until("document.getElementById('homeCatalogAudio').textContent==='3'&&playlist.length==="+(before+1),12000));
        await js("(()=>{const i=playlist.findIndex(x=>x.path==="+JSON.stringify(path.join(root,'sample.wav'))+");if(i>=0)removeMusicOccurrence(i);return 1;})()");
      }
      if(watched){
        fs.writeFileSync(path.join(root,'second.png'),image);
        check('native watch reconciles new file in current Home view',await until("document.getElementById('homeCatalogPhoto').textContent==='2'&&!document.getElementById('homeCatalogRefresh').disabled",12000));
        check('catalogue watcher stops explicitly',await js("waveframe.catalogWatch(false)"));
      }
      await js("document.getElementById('homeCatalogTitle').scrollIntoView({block:'start',behavior:'instant'});1");
      if(process.env.OPSIS_R5_PRINT_EVIDENCE){await new Promise(r=>setTimeout(r,200));const image=await win.webContents.capturePage();check('real populated media catalogue screenshot',!image.isEmpty());if(!image.isEmpty())fs.writeFileSync(path.join(process.env.OPSIS_R5_PRINT_EVIDENCE,'home-media-catalog.png'),image.toPNG());}
      check('catalogue preserves actual file bytes',fs.readFileSync(photo).equals(image));
      await js("document.getElementById('homeCatalogClear').click();1");
      check('clear catalogue removes cache but not original files',await until("localStorage.getItem('waveframe.mediaCatalog')===null&&document.getElementById('homeCatalogPhoto').textContent==='0'")&&fs.existsSync(photo));
      const clearJob=catalogJob={cancelled:false};
      try{check('catalogue can reattach the same authorized fixture',await refreshCatalog(root,clearJob));}finally{catalogJob=null;publishCatalog();}
      check('reattached catalogue state is visible',await until("document.getElementById('homeCatalogPhoto').textContent!=='0'&&localStorage.getItem('waveframe.mediaCatalog')!==null"));
      check('direct existing clear IPC also clears renderer cache',await js("waveframe.catalogClear()")&&await until("localStorage.getItem('waveframe.mediaCatalog')===null&&document.getElementById('homeCatalogRows').children.length===0")&&fs.existsSync(photo));
    }finally{
      stopCatalogWatch();catalogRoot=null;catalogRows=[];catalogSnapshot=null;catalogRevision++;catalogRootEpoch++;publishCatalog();
      fs.rmSync(dir,{recursive:true,force:true});
    }
  }
  let lyricsBusy=false;
  ipcMain.handle('metadata:lyrics',async(event,filePath)=>{
    if(lyricsBusy||!fromMain(event)||typeof filePath!=='string'||!path.isAbsolute(filePath))return {error:'busy or denied'};
    lyricsBusy=true;
    try{
      const tags=require('./music-tags');
      const meta=await tags.readStableTrackMetadata(filePath,{skipCovers:true,allowed:()=>fromMain(event)});
      return meta?{lyrics:tags.lyricsText(meta.common)}:{error:'unreadable'};
    }catch{return {error:'unreadable'};}
    finally{lyricsBusy=false;}
  });
  const metadataTags=require('./music-tags');
  const metadataCache=require('./music-metadata-cache').createMusicMetadataCache({file:path.join(app.getPath('userData'),'music-metadata-cache-v1.json'),source:metadataTags.stableTrackSource});
  app.once('will-quit',()=>metadataCache.flush());
  ipcMain.handle('metadata:cache-clear',e=>fromMain(e)&&!win.isDestroyed()&&metadataCache.clear());
  let metadataReadBusy=false;
  ipcMain.handle('metadata:read', async (event, filePath) => {
    if(metadataReadBusy)return null;
    metadataReadBusy=true;
    try {
      if (!fromMain(event) || typeof filePath !== 'string' || !path.isAbsolute(filePath) || !AUDIO_FILE_EXTENSIONS.includes(path.extname(filePath).toLowerCase())) return null;
      const tags=metadataTags,allowed=()=>fromMain(event)&&!win.isDestroyed();
      return await metadataCache.read(filePath,{allowed,readUncached:async safePath=>{
      const meta=await tags.readStableTrackMetadata(safePath,{allowed});
      if(!meta)return null;
      const { common } = meta;
      const displayed=tags.readTrackText(meta);
      let picture = null;
      if (common.picture && common.picture[0]) {
        const pic = common.picture[0];
        if(['image/jpeg','image/png','image/webp'].includes(pic.format)&&pic.data?.length<=2*1024*1024){
          // Bound retained album art per track. Preserve originals on disk.
          const bytes=Buffer.from(pic.data);
          const header=require('./renderer/photolib').headerSize(bytes);
          // Reject oversized/unknown image headers before native decode.
          // An invalid cover must not suppress readable text metadata.
          const safe=header&&Number.isSafeInteger(header.width)&&Number.isSafeInteger(header.height)&&header.width>0&&header.height>0&&header.width<=8192&&header.height<=8192&&header.width*header.height<=16000000;
          const img=safe?nativeImage.createFromBuffer(bytes):null;
          const size=img?.getSize();
          if(img&&!img.isEmpty()&&size.width>0&&size.height>0&&size.width<=8192&&size.height<=8192&&size.width*size.height<=16000000){
            const factor=Math.min(1,384/Math.max(size.width,size.height));
            const thumb=factor<1?img.resize({width:Math.max(1,Math.round(size.width*factor)),height:Math.max(1,Math.round(size.height*factor)),quality:'good'}):img;
            const jpeg=thumb.toJPEG(82);if(jpeg.length<=256*1024)picture='data:image/jpeg;base64,'+jpeg.toString('base64');
          }
        }
      }
      return {
        title: displayed.title,
        artist: displayed.artist,
        album: displayed.album,
        ...tags.libraryTagFields(common),
        picture,
      };
      }});
    } catch {
      return null;
    }finally{metadataReadBusy=false;}
  });

  ipcMain.handle('settings:export', async (event, data) => {
    if (!fromMain(event) || !data || typeof data !== 'object' || Array.isArray(data) || Buffer.byteLength(JSON.stringify(data)) > 8 * 1024 * 1024) return { canceled: false, ok: false, error: 'invalid data' };
    const clean = require('./renderer/backup').sanitize(data);
    if (!clean) return { canceled: false, ok: false, error: 'invalid data' };
    const result = await dialog.showSaveDialog(win, {
      defaultPath: 'opsis-media-suite-backup.json',
      filters: [{ name: 'Opsis Media Suite Backup', extensions: ['json'] }],
    });
    if (result.canceled || !result.filePath) return { canceled: true };
    try {
      if(!fromMain(event))return {canceled:true};
      const parent=require('./local-media-policy').localDirectory(path.dirname(result.filePath));
      const leaf=path.basename(result.filePath);
      if(!parent||!leaf||/[\\/:*?"<>|\x00-\x1f\x7f]/.test(leaf)||path.extname(leaf).toLowerCase()!=='.json')throw Error('invalid backup path');
      const output=path.join(parent,leaf);
      require('./atomic-write').atomicWrite(output,JSON.stringify(clean,null,2));
      return { canceled: false, ok: true, path: result.filePath };
    } catch (err) {
      return { canceled: false, ok: false, error: err.message };
    }
  });

  ipcMain.handle('settings:import', async (event) => {
    if (!fromMain(event)) return { canceled: true };
    const result = await dialog.showOpenDialog(win, {
      properties: ['openFile'],
      filters: [{ name: 'Opsis Media Suite Backup', extensions: ['json'] }],
    });
    if (result.canceled || !result.filePaths[0]) return { canceled: true };
    try {
      if(!fromMain(event))return {canceled:true};
      const file=localPath(result.filePaths[0]);if(!file||path.extname(file).toLowerCase()!=='.json')throw Error('invalid backup path');
      const limit=8*1024*1024,fd=fs.openSync(file,'r');
      let raw;
      try{if(fs.fstatSync(fd).size>limit)throw Error('file too large');
        const b=Buffer.alloc(limit+1);let n=0,k;while(n<b.length&&(k=fs.readSync(fd,b,n,b.length-n,null))>0)n+=k;
        if(n>limit)throw Error('file too large');raw=new TextDecoder('utf-8',{fatal:true}).decode(b.subarray(0,n));
      }finally{fs.closeSync(fd);}
      const data=require('./renderer/backup').sanitize(JSON.parse(raw));if(!data)throw Error('invalid backup data');
      return { canceled: false, ok: true, data };
    } catch (err) {
      return { canceled: false, ok: false, error: err.message };
    }
  });

  ipcMain.handle('dialog:choose-folder', async (event) => {
    if (!fromMain(event)) return { canceled: true };
    const { canceled, filePaths } = await dialog.showOpenDialog(win, {
      properties: ['openDirectory', 'createDirectory'],
    });
    if (canceled || !filePaths[0]) return { canceled: true };
    return { canceled: false, folderPath: filePaths[0] };
  });
}

function forwardJumpListAction(argv) {
  const action = taskbar.jumpListAction(argv);
  if (action) runDesktopCommand(action);
}

// Setup may start the exe just to play the introduction: nothing else of the app is initialised then.
const gotSingleInstanceLock = !introLanguage && app.requestSingleInstanceLock();
if (introLanguage) {
  require('./intro-main').play(require('electron'), introLanguage);
} else if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', (event, argv) => {
    if (mainWin) {
      const action = taskbar.jumpListAction(argv);
      if (action) { forwardJumpListAction(argv); return; }
      if (mainWin.isMinimized()) mainWin.restore();
      mainWin.show();
      mainWin.focus();
      forwardOpenFile(argv);
    }
  });

  app.whenReady().then(() => {
    reapplyAutostartAfterRename();
    suiteApi = suite.init({
      onLang: (l) => { helpLang = l; },
      getMainWin: () => mainWin,
      getTheme: () => currentTheme,
      isMini: () => !!mainWin && !mainWin.isDestroyed() && taskbar.isMiniWidth(mainWin.getBounds().width),
      isTrusted: (wc) => !!mainWin && !mainWin.isDestroyed() && wc === mainWin.webContents && isMainPage(wc.mainFrame?.url,app.isPackaged),
      isHelpTrusted: (wc) => !!helpWindow && !helpWindow.isDestroyed() && wc === helpWindow.webContents && isUiPage(wc.mainFrame?.url,'help.html'),
    });
    converterApi = converter.init({
      getMainWin: () => mainWin, resolveFfmpegPath, installFfmpeg, confirmFfmpegDownload,
      otherBusy:()=>mediaApi?.shutdownBusy()===true || suiteApi?.shutdownBusy()===true,
      // default place for every encode: Windows Music folder > Opsis Media Suite (created automatically; the old Music\WaveFrame folder of earlier versions is left as it is)
      defaultVideoOutDir: () => { const d = path.join(app.getPath('videos'), 'Opsis Media Suite'); fs.mkdirSync(d, { recursive: true }); return d; },
      defaultOutDir: () => { const d = path.join(app.getPath('music'), 'Opsis Media Suite'); fs.mkdirSync(d, { recursive: true }); return d; },
    });
    mediaApi = media.init({ getMainWin: () => mainWin, resolveFfmpegPath });
    createWindow();
    mainWin.webContents.once('did-finish-load', () => {
      // A jump list entry used while the app was closed: show its section; there is nothing to play yet.
      if (!taskbar.TRANSPORT_ACTIONS.includes(taskbar.jumpListAction(process.argv))) forwardJumpListAction(process.argv);
      forwardOpenFile(process.argv);
    });
    if (process.env.WAVEFRAME_SELFTEST !== '1' && process.env.WAVEFRAME_NO_SPLASH !== '1') mainWin.webContents.once('did-finish-load', () => suiteApi.onMainLoaded());

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
      else if(mainWin&&!mainWin.isDestroyed()){if(mainWin.isMinimized())mainWin.restore();mainWin.show();mainWin.focus();}
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
