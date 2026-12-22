'use strict';
// Static security checks (run with `npm test`): window hardening, CSP, IPC guards, no markup injection from user data.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

// The legacy Electron 45 candidate used an older builder. Keep the current
// manifest and resolved security overrides synchronized rather than replaying it.
test('current Electron candidate and patched dependency lock agree without version rollback', () => {
  const pkg=JSON.parse(read('package.json')),lock=JSON.parse(read('package-lock.json'));
  assert.deepEqual(lock.packages[''].devDependencies,pkg.devDependencies);
  for(const name of ['electron','electron-builder']) {
    assert.match(pkg.devDependencies[name],/^\d+\.\d+\.\d+$/);
    assert.equal(lock.packages['node_modules/'+name].version,pkg.devDependencies[name]);
  }
  assert.equal(pkg.overrides['semver@7'],'7.8.6');
  for(const [key,value] of Object.entries(lock.packages).filter(([key])=>key.endsWith('/semver'))){
    const major=Number(value.version.split('.')[0]);
    assert.equal(value.version,({5:'5.7.3',6:'6.3.2',7:'7.8.6'})[major],key);
  }
  for(const name of ['minimatch','cross-spawn','tar']) {
    const copies=Object.entries(lock.packages).filter(([key])=>key.endsWith('/'+name));
    assert.ok(copies.length>0,name+' missing from lock');
    for(const [key,value] of copies) assert.equal(value.version,pkg.overrides[name],key);
  }
});

test('every BrowserWindow keeps contextIsolation on, nodeIntegration off and the sandbox on', () => {
  for (const f of ['main.js', 'suite-main.js', 'flyout-main.js']) {
    const src = read(f);
    const wins = [...src.matchAll(/new BrowserWindow\(\{[\s\S]*?\n\s*\}\);/g)].map((m) => m[0]);
    assert.ok(wins.length >= 1, `${f}: no BrowserWindow found`);
    for (const w of wins) {
      assert.match(w, /contextIsolation:\s*true/, `${f}: contextIsolation`);
      assert.match(w, /nodeIntegration:\s*false/, `${f}: nodeIntegration`);
      assert.match(w, /sandbox:\s*true/, `${f}: sandbox`);
    }
  }
});

test('all local windows deny renderer navigation, redirects, popups and embedded webviews', () => {
  for (const [file,count] of [['main.js',2],['suite-main.js',1],['flyout-main.js',1],['intro-main.js',1]]) {
    const src=read(file);
    for(const event of ['will-navigate','will-redirect','will-attach-webview'])
      assert.equal(src.split(".on('"+event+"'").length-1,count,file+': '+event);
    assert.equal(src.split('.setWindowOpenHandler(').length-1,count,file+': popup policy');
  }
});

test('every page has a strict CSP (no inline script/style, no eval, no plugins, no base/form hijack) and no inline style attributes', () => {
  for (const f of ['index.html', 'help.html', 'splash.html', 'flyout.html']) {
    const html = read(path.join('renderer', f));
    const csp = /Content-Security-Policy" content="([^"]+)"/.exec(html);
    assert.ok(csp, `${f}: no CSP`);
    assert.match(csp[1], /script-src 'self'/);
    assert.match(csp[1], /style-src 'self'/);
    assert.match(csp[1], /object-src 'none'/);
    assert.match(csp[1], /base-uri 'none'/);
    assert.match(csp[1], /form-action 'none'/);
    assert.ok(!/unsafe-inline|unsafe-eval/.test(csp[1]), `${f}: unsafe CSP`);
    assert.ok(!/\sstyle="/.test(html), `${f}: inline style attribute`);
    assert.ok(!/\son[a-z]+="/i.test(html), `${f}: inline event handler`);
  }
});

test('every main, converter, media and suite IPC channel checks who is asking', () => {
  const cases = [['main.js', /fromMain\(|fromApp\(/], ['conv-main.js', /trusted\(/], ['media-main.js', /trusted\(/], ['suite-main.js', /fromSplash\(|isTrusted\(/]];
  for (const [file, guard] of cases) {
    const src = read(file);
    const parts = src.split(/\n\s*ipcMain\.(?:on|handle)\(/).slice(1);
    assert.ok(parts.length > 3, `${file}: channels not found`);
    for (const part of parts) {
      const chan = /^'([^']+)'/.exec(part)[1];
      const body = part.split(/\n\s*(?:ipcMain\.|\/\*|function |async function )/)[0];
      // the three read-only constants / dialogs delegate to the guard on the first line of their body as well
      assert.match(body, guard, `${file}: channel ${chan} has no sender check`);
    }
  }
});

test('IPC arguments are validated in main.js (types, sizes, patterns)', () => {
  const m = read('main.js');
  assert.match(m, /typeof enabled === 'boolean'/);
  assert.match(m, /PNG_DATA_URL/);
  assert.match(m, /slice\(0,\s*4000\)/, 'crash log entries are bounded');
  assert.match(m, /appendBoundedLog\(logPath,/, 'crash log uses bounded writer');
  assert.match(read('resource-diagnostics.js'), /max=512\*1024/, 'crash log is rotated');
  assert.match(m, /path\.isAbsolute\(filePath\)/);
  assert.match(m, /AUDIO_FILE_EXTENSIONS\.includes/);
  assert.match(m, /\^\[a-z0-9-\]\{1,30\}\$/, 'theme names are a strict pattern');
});

test('names of tracks and presets never reach innerHTML', () => {
  const app = read(path.join('renderer', 'app.js'));
  for (const bad of ['${item.name}', '${p.name}', '${track.name}', '${f.name}', '${item.picture}']) {
    assert.ok(!app.includes(bad), `app.js interpolates ${bad} into markup`);
  }
  const conv = read(path.join('renderer', 'converter.js'));
  assert.ok(!/innerHTML/.test(conv), 'converter.js must not use innerHTML');
  const splash = read(path.join('renderer', 'splash.js'));
  assert.ok(!/innerHTML/.test(splash), 'splash.js (catalogue text from the network) must not use innerHTML');
});

test('the update never runs a download that was not verified: hash is required and re-checked by the helper', () => {
  const sm = read('suite-main.js');
  assert.match(sm, /isTrustedReleaseDownload\(asset\.url/);
  assert.match(sm, /expectedSha256: sha/);
  assert.match(sm, /buildUpdateScript/);
  assert.ok(!/execFile\([^)]*setupPath|spawn\([^)]*asset\.url/.test(sm));
});

test('media ticket and converter read are bounded and main-frame checked', () => {
  const media=read('media-main.js'), conv=read('conv-main.js');
  assert.match(media,/randomBytes\(32\)/);
  assert.match(media,/tickets\.get\(key\)/);
  assert.match(media,/senderFrame === w\.webContents\.mainFrame/);
  assert.match(conv,/senderFrame === w\.webContents\.mainFrame/);
  assert.match(conv,/!inputFile\(p\)/);
  assert.match(conv,/req\.wav\.byteLength > MAX_READ/);
});

test('explicit executable paths and media ticket revocation', () => {
  const main=read('main.js'), video=read('renderer/videoplayer.js'), media=read('media-main.js');
  assert.match(main,/localPath\(path\.join\(dir,name\)\)/);
  assert.doesNotMatch(main,/execFile\('ffmpeg'/);
  assert.match(media,/tickets\.delete\(m\[1\]\)/);
  assert.match(video,/vpReleaseSource/);
});


test('experimental WASM page and artifact are excluded from release and require explicit developer opt-in',()=>{
 const m=read('main.js'),p=JSON.parse(read('package.json')),html=read('renderer/index.html');
 assert.match(m,/!app\.isPackaged&&process\.env\.OPSIS_EXPERIMENTAL_DSP==='1'/);
 assert.ok(p.build.files.includes('!renderer/index-dsp-dev.html'));
 assert.ok(p.build.files.includes('!renderer/dsp-dev/**/*'));
 assert.ok(!html.includes('wasm-unsafe-eval'));
});

test('local media policy rejects control characters and network paths before filesystem access',()=>{
 const {localPath,localDirectory}=require('../local-media-policy');
 const os=require('node:os'),dir=fs.mkdtempSync(path.join(os.tmpdir(),'opsis-local-'));
 try{
  const file=path.join(dir,'sample.mp3');fs.writeFileSync(file,'fixture');assert.equal(localPath(file),fs.realpathSync.native(file));
  for(const bad of [file+'\t',file+'\x01',file+'\x7f','//server/share/file','\\\\server\\share\\file']){assert.equal(localPath(bad),null);assert.equal(localDirectory(bad),null);}
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});

test('settings backup uses one allowlist, validates before restore, and rolls back on quota failure',()=>{
 const B=require('../renderer/backup');
 const initial=new Map([['waveframe.lang','el'],['waveframe.skin','midnight'],['waveframe.unrecognized','do not export']]);
 let failed=false;
 const storage={getItem:k=>initial.has(k)?initial.get(k):null,setItem:(k,v)=>{if(k==='waveframe.skin'&&v==='light'&&!failed){failed=true;throw Error('quota');}initial.set(k,v);},removeItem:k=>initial.delete(k)};
 assert.deepEqual(B.collect(storage),{'waveframe.lang':'el','waveframe.skin':'midnight'});
 assert.equal(B.restore(storage,{'waveframe.lang':'en','waveframe.playlist':'{"bad":1}'}),false);assert.equal(initial.get('waveframe.lang'),'el');
 assert.equal(B.restore(storage,{'waveframe.lang':'en','waveframe.skin':'light'}),false);assert.equal(initial.get('waveframe.lang'),'el');assert.equal(initial.get('waveframe.skin'),'midnight');
 assert.equal(B.restore(storage,{'waveframe.lang':'en','waveframe.metadata.inferDisplay':'true','waveframe.video.remainingTime':'true','waveframe.unrecognized':'new'}),true);
 assert.equal(initial.get('waveframe.unrecognized'),'do not export');assert.equal(initial.get('waveframe.lang'),'en');
 assert.equal(B.sanitize({'waveframe.destFolder':'\\\\server\\share'}),null);
 assert.equal(B.sanitize({'waveframe.video.resume':'{"a":"bad"}'}),null);
});

test('all guide renderers load shared path identity before feature-guide',()=>{
 for(const page of ['renderer/index.html','renderer/help.html','renderer/splash.html']){
  const html=read(page);assert.ok(html.indexOf('src="path-identity.js"')>=0,page);
  assert.ok(html.indexOf('src="path-identity.js"')<html.indexOf('src="feature-guide.js"'),page);
 }
});

test('backup covers all persisted current video and converter keys and validates their actual encodings',()=>{
 const B=require('../renderer/backup');
 const current=['renderer/videoplayer.js','renderer/video.js','renderer/converter.js'];
 for(const file of current){
  const code=read(file);
  const keys=new Set(code.match(/waveframe\.(?:video\.[\w]+|vid\.opts|vidDestFolder|vidDestMode|conv\.opts|destFolder|destMode)\b/g)||[]);
  for(const key of keys)assert.ok(B.keys.includes(key),key);
 }
 const valid={'waveframe.video.nativeDecoder':'"d3d11va"','waveframe.video.nativeAudioOutput':'"mmdevice"','waveframe.video.repeat':'"shuffle"','waveframe.video.remainingTime':'true','waveframe.video.subSaveBeside':'false','waveframe.fxSoundMode':'external','waveframe.vidDestMode':'custom'};
 assert.deepEqual(B.sanitize(valid),valid);
 for(const [key,value] of [['waveframe.video.nativeDecoder','"arbitrary"'],['waveframe.video.nativeAudioOutput','"dummy"'],['waveframe.video.repeat','"unknown"'],['waveframe.video.remainingTime','"false"'],['waveframe.video.subSaveBeside','null'],['waveframe.fxSoundMode','invalid'],['waveframe.vidDestMode','invalid']])assert.equal(B.sanitize({[key]:value}),null,key);
});


test('backup preserves normal Windows output folders without treating them as filesystem grants',()=>{
 const B=require('../renderer/backup');
 const valid={'waveframe.destFolder':'C:\\Users\\User\\Music','waveframe.vidDestFolder':'D:/Video output'};
 assert.deepEqual(B.sanitize(valid),valid);
 const m=new Map(Object.entries(valid));
 assert.deepEqual(B.collect({getItem:k=>m.get(k)??null}),valid);
 for(const value of ['C:relative','\\\\server\\share','\\\\?\\C:\\Music','C:\\Music:stream','C:\\Music\x7f','C:\\Music\n','C:\\'+'a'.repeat(32765)]) {
  for(const key of ['waveframe.destFolder','waveframe.vidDestFolder']) assert.equal(B.sanitize({[key]:value}),null,value.slice(0,40));
 }
});


test('backup restore avoids unchanged writes and rolls back only changed keys',()=>{
 const B=require('../renderer/backup'),m=new Map([['waveframe.lang','el'],['waveframe.skin','midnight']]),writes=[];
 const storage={getItem:k=>m.get(k)??null,setItem:(k,v)=>{writes.push([k,v]);if(k==='waveframe.skin'&&v==='light')throw Error('quota');m.set(k,v);},removeItem:k=>m.delete(k)};
 assert.equal(B.restore(storage,{'waveframe.lang':'el','waveframe.skin':'midnight'}),true);
 assert.deepEqual(writes,[]);
 assert.equal(B.restore(storage,{'waveframe.lang':'en','waveframe.skin':'light'}),false);
 assert.deepEqual(writes,[['waveframe.lang','en'],['waveframe.skin','light'],['waveframe.lang','el']]);assert.equal(m.get('waveframe.lang'),'el');
});


test('backup import locks only restored keys against stale renderer saves until reload',()=>{
 const B=require('../renderer/backup'),m=new Map([['waveframe.lang','el']]);
 const storage={getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};
 assert.equal(B.restoreForReload(storage,{'waveframe.video.speed':'"bad"'}),false);
 assert.equal(B.canPersist('waveframe.video.speed'),true);
 assert.equal(B.restoreForReload(storage,{'waveframe.playlist':'[]','waveframe.video.resume':'{}','waveframe.lang':'en'}),true);
 for(const key of ['waveframe.playlist','waveframe.video.resume','waveframe.lang'])assert.equal(B.canPersist(key),false);
 assert.equal(B.canPersist('waveframe.accentColor'),true);
 assert.equal(m.get('waveframe.lang'),'en');
});


test('music import cancellation stays within the current on-demand folder job and preflights artwork',()=>{
 const m=read('main.js'),preload=read('preload.js'),html=read('renderer/index.html');
 assert.match(m,/ipcMain\.handle\('music:cancel-folder'/);assert.match(m,/musicFolderJob\.cancelled=true/);
 assert.match(m,/scanFolder\(picked\.filePaths\[0\],\{cancelled\}\)/);
 assert.match(preload,/cancelMusicFolder: \(\) => ipcRenderer\.invoke\('music:cancel-folder'\)/);
 assert.match(html,/id="playlistFolderCancel" hidden/);
 assert.match(m,/const img=safe\?nativeImage\.createFromBuffer\(bytes\):null/);
});

test('local flyout has scoped sender, finite auto-dismiss and no polling or media engine',()=>{
 const f=read('flyout-main.js'),p=read('flyout-preload.js'),html=read('renderer/flyout.html');
 assert.match(f,/e.sender!==win.webContents/);assert.match(f,/e.senderFrame!==win.webContents.mainFrame/);
 assert.match(f,/ipcMain.removeListener\('flyout:command',command\)/);
 assert.match(f,/setTimeout\(close,6500\)/);assert.doesNotMatch(f,/setInterval|spawn\(/);
 assert.doesNotMatch(html,/<audio|<video/);assert.doesNotMatch(p,/ipcRenderer.invoke|webUtils/);
});


test('flyout progress and variable commands are bounded and tied to current playback target',()=>{
 const P=require('../flyout-policy'),state={owner:'audio',title:'Track',id:1};
 const good={...state,duration:100,position:25,volume:60,muted:false};
 assert.deepEqual(P.progress(good,state),{duration:100,position:25,volume:60,muted:false});
 for(const bad of [{...good,owner:'video'},{...good,title:'Other'},{...good,position:101},{...good,volume:Infinity},{...good,duration:604801},{...good,muted:'false'}])assert.equal(P.progress(bad,state),null);
 assert.deepEqual(P.command({...state,action:'seek',value:400},state),{...state,action:'seek',value:400});
 for(const bad of [{...state,action:'seek',value:1001},{...state,action:'volume',value:-1},{...state,action:'exec',value:0},{...state,title:'Stale',action:'mute'}])assert.equal(P.command(bad,state),null);
});


test('preset startup and backup reject invalid shape before renderer applies EQ',()=>{
 const B=require('../renderer/backup'),p={name:'Test',bands:Array(10).fill(0)};
 assert.equal(B.validPreset(p),true);
 for(const bad of [{...p,bands:[0]},{...p,bands:Array(10).fill(1000)},{...p,presence:'bad'},{...p,compressor:'yes'},null])assert.equal(B.validPreset(bad),false);
 assert.equal(B.sanitize({'waveframe.userPresets':JSON.stringify([{...p,bands:[1]}])}),null);
});
test('all flyout transport commands require the displayed target except dismiss',()=>{
 const P=require('../flyout-policy'),state={owner:'audio',title:'A',id:1};
 for(const action of ['prev','next','playpause','stop','mute']){
  assert.equal(P.command(action,state),null);
  assert.equal(P.command({...state,action},state).action,action);
  assert.equal(P.command({...state,action,title:'B'},state),null);
 }
 assert.deepEqual(P.command('dismiss',state),{action:'dismiss'});
});
test('a command or progress for an earlier item with the same title never reaches the current item',()=>{
 const P=require('../flyout-policy'),G=require('../renderer/feature-guide'),identity=G.createMediaIdentity();
 const first={name:'01 Intro'},second={name:'01 Intro'};
 const a={owner:'audio',title:first.name,id:identity(first)},b={owner:'audio',title:second.name,id:identity(second)};
 assert.notEqual(a.id,b.id);assert.equal(identity(first),a.id);
 assert.notEqual(identity('C:/one/clip.mp4'),identity('C:/two/clip.mp4'));assert.equal(identity(undefined),0);
 for(const action of ['prev','next','playpause','stop','mute'])assert.equal(P.command({...a,action},b),null);
 for(const action of ['seek','volume'])assert.equal(P.command({...a,action,value:50},b),null);
 assert.equal(P.progress({...a,duration:10,position:1,volume:50,muted:false},b),null);
 for(const id of [undefined,'2',-1,1.5])assert.equal(P.command({...b,id,action:'mute'},{...b,id}),null);
 // every hop of the route carries the identity
 const app=read('renderer/app.js');
 assert.match(app,/updateNowPlaying\?\.\(\{title,playing,owner,id,artist,picture\}\)/);assert.match(app,/target\.id!==media\.id/);
 assert.match(read('flyout-main.js'),/title:cmd\.title,id:cmd\.id/);assert.match(read('renderer/flyout.js'),/owner:state\.owner,id:state\.id/);
 assert.match(read('main.js'),/flyoutState\.id===id/);assert.match(read('renderer/videoplayer.js'),/source:current\(\)/);
});


test('official blue icon stays exact across the application, splash and installer',()=>{
 const crypto=require('node:crypto');
 const digest=p=>crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname,'..',p))).digest('hex');
 assert.equal(digest('icon.svg'),'74ec593360d1dc1ad82303481bf80d887605ce1ccc4f6face4d953ca50ff1dbb');
 assert.equal(digest('icon.png'),'f0942ca652ffb135f793fca6f0eb476427ff61c1f5f76ceb49319c0406bc407a');
 assert.equal(digest('icon.ico'),'1d7e0639bc33b8c5cc45fc62825571fb694c115fc20cd62c0747c03a3ca7ada7');
 assert.equal(digest('docs/img/icon.png'),digest('icon.png'));
 assert.ok(JSON.parse(read('package.json')).build.files.includes('icon.svg'));
 for(const f of ['renderer/index.html','renderer/splash.html','renderer/splash.js']){assert.ok(read(f).includes('app-icon.svg'));assert.ok(!read(f).includes('M2 10v3'));}
 assert.equal(digest('renderer/app-icon.svg'),digest('icon.svg'));
 assert.ok(JSON.parse(read('package.json')).build.files.includes('renderer/**/*'));
 assert.ok(read('installer/make-wizard-art.js').includes('#12b5d8'));
 assert.ok(read('installer/OpsisMediaSuite.iss').includes('SetupIconFile=..\\icon.ico'));
});

test('flyout late range events cannot seek or change volume of a different playback item',()=>{
 const vm=require('node:vm'),controls=new Map(),commands=[];
 class Control{
  constructor(){this.handlers={};this.value='0';this.disabled=false;}
  addEventListener(event,fn){(this.handlers[event]??=[]).push(fn);}
  setAttribute(){}
  dispatch(event,extra={}){for(const fn of this.handlers[event]||[])fn(extra);}
 }
 const get=id=>{if(!controls.has(id))controls.set(id,new Control());return controls.get(id);};
 let receive;
 const document={getElementById:get,documentElement:{dataset:{}},addEventListener(){}};
 vm.runInNewContext(read('renderer/flyout.js'),{document,window:{mediaFlyout:{onState:fn=>{receive=fn;},command:cmd=>commands.push(cmd)}}});
 const labels=Object.fromEntries(['audio','video','empty','seek','volume','mute','unmute','prev','next','pause','play','stop','close'].map(k=>[k,k]));
 const state=id=>({id,owner:'audio',title:'Same title',lang:'en',theme:'dark',labels,playing:true,progress:{position:2,duration:20,volume:50,muted:false}});
 receive(state(1));get('seek').dispatch('pointerdown');
 get('seek').value='750';get('seek').dispatch('input');receive(state(1));
 assert.equal(get('elapsed').textContent,'0:15');assert.equal(commands.length,0);
 receive(state(2));assert.equal(get('elapsed').textContent,'0:02');get('seek').value='800';get('seek').dispatch('pointerup');get('seek').dispatch('change');
 assert.equal(commands.length,0);
 get('volume').dispatch('keydown',{key:'ArrowRight'});receive(state(3));get('volume').value='72';get('volume').dispatch('change');assert.equal(commands.length,0);
 get('volume').dispatch('pointerdown');get('volume').value='33';get('volume').dispatch('input');receive(state(3));assert.equal(get('volume-level').textContent,'33%');get('volume').dispatch('change');assert.equal(commands.length,1);assert.equal(commands[0].id,3);assert.equal(commands[0].value,33);
 get('seek').dispatch('pointerdown');get('seek').dispatch('pointercancel');get('seek').dispatch('change');assert.equal(commands.length,1);
});


test('global finder scope is included in backup with strict category validation',()=>{
 const B=require('../renderer/backup');const key='waveframe.featureGuideGroup';assert.ok(B.keys.includes(key));
 for(const scope of ['','player','enhance','converter','video','photo','settings'])assert.deepEqual(B.sanitize({[key]:scope}),{[key]:scope});
 assert.equal(B.sanitize({[key]:'invalid-tab'}),null);
});


test('mixed order backup accepts versioned slots and repeat mode but rejects malformed or oversized data',()=>{
 const B=require('../renderer/backup'),key='waveframe.mixedQueueOrder';
 const good={[key]:JSON.stringify({version:1,order:['audio','video','audio'],mode:'shuffle'})};
 assert.deepEqual(B.sanitize(good),good);
 for(const row of [{version:2,order:[]},{version:1,order:['file']},{version:1,order:[],mode:'invalid'},{version:1,order:Array(100001).fill('audio')}])assert.equal(B.sanitize({[key]:JSON.stringify(row)}),null);
});


test('canonical queue import reconstructs mirrors, and old partial backup replaces only its supplied type',()=>{
 const B=require('../renderer/backup'),k='waveframe.mixedQueueOrder',a='waveframe.playlist',v='waveframe.video.queue';
 const snapshot={version:2,mode:'list',rows:[{kind:'video',source:'C:/old.mp4'},{kind:'audio',source:{name:'old',path:'C:/old.mp3',url:null}}]};
 const m=new Map(),storage={getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};
 assert.equal(B.restoreForReload(storage,{[k]:JSON.stringify(snapshot)}),true);
 assert.deepEqual(JSON.parse(m.get(v)),['C:/old.mp4']);assert.equal(JSON.parse(m.get(a))[0].name,'old');
 const incoming=JSON.stringify([{name:'new',path:'C:/new.mp3',url:null}]);
 assert.equal(B.restoreForReload(storage,{[a]:incoming}),true);
 assert.equal(m.get(a),incoming);assert.deepEqual(JSON.parse(m.get(v)),['C:/old.mp4']);assert.deepEqual(JSON.parse(m.get(k)),{version:1,order:[],mode:'list'});
 assert.equal(B.sanitize({[k]:JSON.stringify({...snapshot,rows:[{kind:'video',source:'C:/bad.exe'}]})}),null);
});

test('backup accepts mixed and legacy named playlists but rejects malformed sources',()=>{
 const B=require('../renderer/backup'),key='waveframe.video.playlists';
 const mixed={version:2,mode:'off',rows:[{kind:'audio',source:{path:'C:/music.mp3',url:null,name:'music'}},{kind:'video',source:'C:/movie.mp4'}]};
 assert.ok(B.sanitize({[key]:JSON.stringify({legacy:['C:/old.mp4'],mixed})}));
 assert.equal(B.sanitize({[key]:JSON.stringify({mixed:{...mixed,rows:[{kind:'video',source:'C:/evil.exe'}]}})}),null);
});

test('isolated print and intro surfaces deny navigation, redirects, webviews, popups and permissions',()=>{
 const media=read('media-main.js'),intro=read('intro-main.js');
 const start=media.indexOf("partition:'opsis-photo-print'"),end=media.indexOf('const html=',start);
 assert.ok(start>=0&&end>start);const print=media.slice(start,end);
 for(const source of [print,intro]){
  for(const name of ['will-navigate','will-redirect','will-attach-webview'])assert.ok(source.includes("'"+name+"'"),name);
  assert.match(source,/setWindowOpenHandler\(\(\)\s*=>\s*\(\{\s*action:\s*'deny'/);
  assert.match(source,/setPermissionRequestHandler\([^\n]+done\(false\)/);
  assert.match(source,/setPermissionCheckHandler\(\(\)=>false\)/);
 }
 assert.match(media,/sandbox:true,webSecurity:true,partition:'opsis-photo-print'/);
});

test('Help preload exposes only the four necessary capabilities and suite mutations require main owner',()=>{
 const main=read('main.js'),preload=read('help-preload.js'),suite=read('suite-main.js'),pkg=JSON.parse(read('package.json'));
 assert.match(main,/preload: path.join\(__dirname, 'help-preload.js'\)/);
 assert.ok(pkg.build.files.includes('help-preload.js'));
 assert.deepEqual([...preload.matchAll(/ipcRenderer\.(?:sendSync|send|on)\('([^']+)'/g)].map(x=>x[1]).sort(),['app:version-sync','suite:open','suite:open','theme:sync']);
 assert.doesNotMatch(preload,/ipcRenderer.invoke|webUtils|paths:music-sync/);
 assert.equal((suite.match(/isHelpTrusted\(e.sender\)/g)||[]).length,1);
});
test('successful Electron selftest must use the normal coordinated quit and verify drain',()=>{
 const main=read('main.js'),conv=read('conv-main.js'),runner=read('selftest.js');
 assert.match(main,/app.once\('will-quit',[\s\S]*?converterApi.shutdownReport\(\)[\s\S]*?app.quit\(\)/);
 assert.match(conv,/shutdownReport=\{drained:!active,pending:pending.size/);
 assert.match(runner,/missing normal shutdown acceptance/);
});


test('splash privileges are scoped by screen and download reservation precedes asynchronous preflight',()=>{
 const s=read('suite-main.js');
 for(const c of ['update:install','update:skip','update:whatsnew'])assert.match(s.slice(s.indexOf(`ipcMain.handle('${c}'`),s.indexOf(`ipcMain.handle('${c}'`)+300),/fromSplash\(e, 'update'\)/);
 for(const c of ['suite:catalogue','suite:releases','suite:action'])assert.match(s.slice(s.indexOf(`ipcMain.handle('${c}'`),s.indexOf(`ipcMain.handle('${c}'`)+300),/fromSplash\(e, 'family'\)/);
 assert.match(s,/if \(downloading\) return \{ status: 'busy' \};\s*downloading = true;\s*try \{\s*const rel = await/);
 assert.match(s,/finally \{ downloading = false; \}/);
 assert.match(s,/if \(closing \|\| updateInterval\) return;/);
 assert.match(s,/clearInterval\(updateInterval\)/);
 assert.match(s,/\.\.\.store.get\(\).releases, \[repo\]/);
});

test('shared converter preference writes respect validated restore barrier and avoid redundant writes',()=>{
 const B=require('../renderer/backup'),m=new Map(),writes=[];
 const storage={getItem:k=>m.get(k)??null,setItem:(k,v)=>{writes.push(k);m.set(k,v);},removeItem:k=>m.delete(k)};
 // Isolate this test from earlier restore fixtures by using converter keys
 // that were not restored by them.
 const key='waveframe.conv.opts',mode='waveframe.vidDestMode',folder='waveframe.vidDestFolder';
 assert.equal(B.persist(storage,key,'{"format":"flac"}'),true);
 assert.equal(B.persist(storage,key,'{"format":"flac"}'),true);
 assert.equal(writes.length,1);
 assert.equal(B.persist(storage,folder,'relative'),false);
 assert.equal(B.restoreForReload(storage,{[key]:'{"format":"mp3"}',[mode]:'source'}),true);
 assert.equal(B.persist(storage,key,'{"format":"wav"}'),false);
 assert.equal(B.persist(storage,mode,'default'),false);
 assert.equal(m.get(key),'{"format":"mp3"}');
 assert.equal(m.get(mode),'source');
 assert.equal(B.persist(storage,folder,'D:/output'),true);
});

test('backup carries the selected tab of every sectioned panel', () => {
  const B = require('../renderer/backup');
  const names = [...read('renderer/app.js').matchAll(/OpsisSections\.mount\('([a-z-]+)'/g)].map((m) => m[1]);
  assert.ok(names.length >= 9);
  for (const name of names) assert.ok(B.keys.includes('waveframe.section.' + name), name);
  assert.deepEqual(B.sanitize({ 'waveframe.section.video': '2' }), { 'waveframe.section.video': '2' });
  assert.equal(B.sanitize({ 'waveframe.section.video': '"x"' }), null);
});

test('elevated installer does not execute registry-controlled legacy uninstallers',()=>{
  const src=read('installer/OpsisMediaSuite.iss');
  assert.doesNotMatch(src,/\b(?:Exec|ExecAsOriginalUser|ShellExec|ShellExecAsOriginalUser)\s*\(/i);
  assert.match(src,/function LegacyInstallPresent: Boolean/);
  assert.match(src,/if LegacyInstallPresent then[\s\S]*?OPSIS_LEGACY_MANUAL_MIGRATION_REQUIRED[\s\S]*?Exit;[\s\S]*?MigrateLegacyAutostart;/);
  for(const lang of ['greek','english','french','german']) assert.match(src,new RegExp('^'+lang+'\\.LegacyMigrationRequired=','m'));
});

test('native endpoint absence is explicitly untested, not fabricated audio success',()=>{
 const src=read('.github/workflows/native-player.yml');
 const block=src.slice(src.indexOf('if ($active.Count -eq 0)'),src.indexOf('ffmpeg -hide_banner -v error -y -f lavfi -i testsrc2=size=320x180:rate=25:duration=15'));
 assert.match(block,/audioVerified=\$false/);
 assert.match(block,/physicalOutputVerified=\$false/);
 assert.match(block,/status='NOT_TESTED'/);
 assert.match(block,/reason='no-active-render-endpoint'/);
 assert.match(block,/exit 0/);
 assert.match(src,/if \(\$p.ExitCode -ne 0\) \{ throw "native real output control failed:/);
 assert.doesNotMatch(src,/continue-on-error:\s*true/);
});

test('a file given by Windows at launch is granted by main; renderer paths still need consent', () => {
  const read = (f) => require('node:fs').readFileSync(require('node:path').join(__dirname, '..', f), 'utf8');
  const main = read('main.js'), media = read('media-main.js');
  const body = main.slice(main.indexOf('function forwardOpenFile'), main.indexOf('function updateJumpList'));
  assert.ok(body.indexOf('mediaApi?.remember(safe)') > body.indexOf('allowedFile('), 'granted only after the path check');
  const catalog=main.slice(main.indexOf("ipcMain.handle('catalog:open'"),main.indexOf("win.once('closed',()=>{stopCatalogWatch()"));
  assert.equal(main.split('mediaApi?.remember(').length,3,'only shell launch and explicit catalogue selection may grant media');
  assert.match(catalog,/if\(!fromMain\(e\).*revision!==catalogRevision/);
  assert.match(catalog,/catalogRows\.find\(r=>r\.relative===relative\)/);
  assert.ok(catalog.indexOf('mediaApi?.remember(row.path)')>catalog.indexOf('st.size!==row.size'),'grant follows current stat check');
  assert.ok(catalog.indexOf('mediaApi?.remember(row.path)')>catalog.indexOf('localPath(row.path)!==row.path'),'grant follows local path check');
  assert.equal(body.split('mediaApi?.remember(').length,2);
  assert.equal(catalog.split('mediaApi?.remember(').length,2);
  assert.ok(!/ipcMain\.(handle|on)\([^\n]*remember/.test(media), 'no IPC channel can grant a path');
  assert.ok(media.includes('if(!await authorize(p)||!trusted(e))return null;'));
});

test('catalogue permissions are session-bound to native picker and exact current relative rows',()=>{const m=read('main.js'),preload=read('preload.js');assert.match(m,/ipcMain\.handle\('catalog:pick',async e=>\{[\s\S]*?dialog\.showOpenDialog\(win,\{title:'Media library/);assert.match(m,/revision!==catalogRevision\|\|typeof relative/);assert.match(m,/catalogRows\.find\(r=>r\.relative===relative\)/);assert.match(m,/localPath\(row\.path\)!==row\.path/);assert.match(m,/st\.size!==row\.size\|\|st\.mtimeMs!==row\.modified/);assert.match(m,/win\.once\('closed',\(\)=>\{stopCatalogWatch\(\)/);assert.match(preload,/catalogPick:\(\)=>ipcRenderer\.invoke\('catalog:pick'\)/);assert.doesNotMatch(preload,/catalogPick:\([^)]*root/);});
