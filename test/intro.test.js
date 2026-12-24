'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const I=require('../intro-main');
const root=path.join(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8').replace(/\r\n/g,'\n');

test('the bundled video is the approved master, byte for byte',()=>{
 const hash=crypto.createHash('sha256').update(fs.readFileSync(path.join(root,'renderer/intro/intro.webm'))).digest('hex');
 assert.equal(hash,'248b4d5c282f57f25a47b768d4fe4edf62be6f22d2fc99f20a5dfbf690089e20');
 for(const f of ['index.html','intro.css','intro.js','poster.png'])assert.ok(fs.statSync(path.join(root,'renderer/intro',f)).size>0,f);
});
test('only the explicit setup flag starts the intro; unknown languages play in English',()=>{
 assert.equal(I.requested(['app.exe']),null);
 assert.equal(I.requested(['app.exe','C:\\music\\--installer-intro.mp3']),null);
 assert.equal(I.requested(['app.exe',I.FLAG,'greek']),'greek');
 assert.equal(I.requested(['app.exe',I.FLAG,'finnish']),'english');
 assert.equal(I.requested(['app.exe',I.FLAG]),'english');
});
test('the player is skippable, bounded, honours reduced motion and cannot reach the network',()=>{
 const js=read('renderer/intro/intro.js'),html=read('renderer/intro/index.html'),main=read('intro-main.js');
 assert.match(html,/default-src 'none'/);assert.match(html,/connect-src 'none'/);assert.doesNotMatch(html,/style="/);
 assert.match(js,/e\.key==='Escape'/);assert.match(js,/prefers-reduced-motion/);assert.match(js,/window\.close\(\)/);
 assert.ok(I.WATCHDOG_MS<=22000);
 assert.match(main,/cancel:!details\.url\.startsWith\(allowed\)/);assert.match(main,/sandbox:true/);
 // the approved video is shown as it is, with nothing drawn over it
 assert.doesNotMatch(html+js,/plate|caption\.textContent/);
});
test('setup offers it after install only, never in silent installs, without waiting for it',()=>{
 const iss=read('installer/OpsisMediaSuite.iss');
 const run=iss.split('\n').filter(l=>l.includes('--installer-intro'));
 assert.equal(run.length,1);
 for(const flag of ['postinstall','skipifsilent','runasoriginaluser','nowait'])assert.match(run[0],new RegExp('\\b'+flag+'\\b'));
 const languages=[...iss.matchAll(/^Name: "(\w+)"; MessagesFile/gm)].map(m=>m[1]);
 assert.ok(languages.length>=4&&languages.includes('greek')&&languages.includes('english'));
 for(const l of languages)assert.match(iss,new RegExp('^'+l+'\\.IntroTask=.+$','m'),l);
 assert.match(read('main.js'),/require\('\.\/intro-main'\)/);
});

test('installer intro exposes a native volume range, localized label and motion-safe audio group',()=>{
 const html=read('renderer/intro/index.html'),js=read('renderer/intro/intro.js'),css=read('renderer/intro/intro.css');
 assert.match(html,/id="volume" type="range" min="0" max="100"/);
 assert.match(js,/volume\.setAttribute\('aria-label',volumeLabels\[lang\]\)/);
 assert.match(js,/volume\.addEventListener\('input'/);
 assert.match(js,/Math\.max\(0,Math\.min\(100,n\)\)/);
 assert.match(js,/audioControls\.hidden=true/);
 assert.match(css,/#volume:focus-visible/);assert.match(css,/#audio-controls\[hidden\]\{display:none\}/);
});

// R6 remains independently hash-pinned above. R7 is the recovered video with the authentic horizontal GS App Labs logo
// (INTRO-BRAND-01) composited over the typeset company name; the recovered original stays in git history.
test('R7 branded intro is exact and selected by the isolated player',()=>{
 assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(root,'renderer/intro/intro-r7.mp4'))).digest('hex'),'ed9d2357c302abed23d6a2f09241fb7b8bf01fd392b5483161a88c8fe140641d');
 assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(root,'renderer/intro/poster-r7.png'))).digest('hex'),'e0b38c0666b7cd24bbcf7e5a6c30aa2bea436e769cfc446c9fe5640008c842d2');
 assert.ok(read('renderer/intro/index.html').includes('src="intro-r7.mp4" poster="poster-r7.png"'));
 assert.ok(read('intro-main.js').includes("path.join(folder,'intro-r7.mp4')"));
 assert.ok(read('intro-main.js').includes("path.join(folder,'poster-r7.png')"));
});

test('R7 reduced-motion still is the selected R7 poster, not the retained R6 poster',()=>{
 const html=read('renderer/intro/index.html'),css=read('renderer/intro/intro.css');
 const poster=html.match(/poster="([^"]+)"/)[1];
 assert.equal(poster,'poster-r7.png');
 assert.ok(css.includes('#stage.still{background:url('+poster+')'));
 assert.ok(!css.includes('#stage.still{background:url(poster.png)'));
});
test('isolated installer playback cannot use the main player taskbar identity',()=>{
 assert.notEqual(I.INTRO_APP_ID,'com.example.waveframe');
 assert.notEqual(I.INTRO_APP_ID,'gs-applabs.opsis-media-suite.dev');
 const main=read('main.js'),intro=read('intro-main.js');
 assert.ok(main.indexOf("const introLanguage = require('./intro-main').requested(process.argv);")<main.indexOf("app.setAppUserModelId(appId)"));
 assert.match(main,/if \(process\.platform === 'win32' && !introLanguage\)/);
 assert.match(intro,/app\.setAppUserModelId\(INTRO_APP_ID\)/);
 assert.match(intro,/skipTaskbar:true/);
});
