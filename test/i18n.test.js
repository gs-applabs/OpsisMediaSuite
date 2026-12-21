'use strict';
// Localisation coverage: every language has exactly the same keys and placeholders as the Greek reference,
// nothing is left in English in the non-English languages, and every key used by the code exists.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..', 'renderer');
const I18N = new Function('localStorage', 'document', fs.readFileSync(path.join(root, 'i18n.js'), 'utf8') + ';return I18N;')({ getItem: () => null, setItem() {} }, {});
const LANGS = Object.keys(I18N);
const ph = (s) => (String(s).match(/\{[a-z]+\}/gi) || []).sort().join(',');

test('there are 20 languages', () => assert.equal(LANGS.length, 20));

test('every language has exactly the keys of the Greek reference (no missing, no extra, no empty)', () => {
  const ref = Object.keys(I18N.el);
  for (const l of LANGS) {
    const keys = Object.keys(I18N[l]);
    assert.deepEqual(ref.filter((k) => !(k in I18N[l])), [], `${l}: missing keys`);
    assert.deepEqual(keys.filter((k) => !(k in I18N.el)), [], `${l}: extra keys`);
    assert.deepEqual(keys.filter((k) => !String(I18N[l][k]).trim()), [], `${l}: empty values`);
  }
});

test('placeholders ({n}, {v}, {why} ...) are identical in every language', () => {
  for (const l of LANGS) for (const k of Object.keys(I18N.el)) assert.equal(ph(I18N[l][k]), ph(I18N.el[k]), `${l}:${k}`);
});

test('new 1.7-1.9 texts are really translated: no language except English repeats the English long text', () => {
  const newKeys = Object.keys(I18N.en).filter((k) => /^(splash|conv|upd|dl|ff|vid)\./.test(k) && I18N.en[k].length >= 30);
  for (const l of LANGS.filter((x) => x !== 'en')) {
    const same = newKeys.filter((k) => I18N[l][k] === I18N.en[k]);
    assert.deepEqual(same, [], `${l}: English leftovers`);
  }
});

test('no raw keys or stray Greek in the Latin/Cyrillic languages for the new texts', () => {
  const greek = /[Ͱ-Ͽ]/;
  for (const l of LANGS.filter((x) => x !== 'el')) {
    for (const k of Object.keys(I18N.en).filter((x) => /^(splash|conv|upd|dl|ff|vid|settings\.(suite|notify|openFamily|openWelcome|aboutSuite)|tab\.converter)/.test(x))) {
      assert.ok(!greek.test(I18N[l][k]), `${l}:${k} contains Greek`);
      assert.ok(I18N[l][k] !== k && !/^(splash|conv|settings|tab)\.[\w.]+$/.test(I18N[l][k]), `${l}:${k} looks like a raw key`);
    }
  }
});

test('every key referenced by the code exists in the Greek reference', () => {
  const used = new Set();
  for (const f of ['app.js', 'converter.js', 'splash.js', 'video.js', 'photo.js', 'collage.js', 'videoplayer.js', 'index.html']) {
    const s = fs.readFileSync(path.join(root, f), 'utf8');
    for (const m of s.matchAll(/data-i18n(?:-title|-aria)?="([\w.]+)"/g)) used.add(m[1]);
    for (const m of s.matchAll(/\bt\(\s*['"]([\w.]+)['"]/g)) used.add(m[1]);
    for (const m of s.matchAll(/\btr\(\s*['"]([\w.]+)['"]/g)) used.add(m[1]);
  }
  // keys built from a pattern in splash.js (splash.p1..p8.*) and converter.js (conv.st.*, conv.preset.*)
  for (let i = 1; i <= 8; i++) for (const s of ['title', 'intro', 'l']) used.add(`splash.p${i}.${s}`);
  for (const s of ['wait', 'work', 'done', 'cancelled']) used.add(`conv.st.${s}`);
  for (const s of ['low', 'medium', 'high', 'lossless']) used.add(`conv.preset.${s}`);
  for (const s of ['youtube1080', 'youtube4k', 'webSmall', 'archiveH265', 'device', 'webm', 'gif', 'audioOnly']) used.add(`vid.preset.${s}`);
  for (const s of ['veryfast', 'fast', 'medium', 'slow', 'veryslow']) used.add(`vid.speed.${s}`);
  for (const s of ['copy', 'aac', 'opus', 'mp3', 'flac']) used.add(`vid.audio.${s}`);
  const missing = [...used].filter((k) => !(k in I18N.el) && !k.includes('$'));
  assert.deepEqual(missing, []);
});


test('new photo and codec controls have translated labels in all 20 languages',()=>{
 const keys=["ph.hue","ph.grain","ph.grainSize","ph.dehaze","ph.curveShadows","ph.curveMidtones","ph.curveHighlights","ph.look","ph.lookNeutral","ph.lookPortrait","ph.lookLandscape","ph.lookMono","ph.lookVintage","ph.lookDocument","ph.strength","ph.applyLook","ph.undo","ph.redo","ph.histogram","ph.luma","ph.matte","ph.maxEdge","ph.original","ph.nearBlack","ph.nearSaturation","vp.codecManager","vp.gpuDiagnostics","vp.resourceDiagnostics","vp.decoder","vp.decoderAuto","vp.decoderSoftware","vp.closeNative","vp.inventoryUnavailable"];
 for(const lang of LANGS)for(const key of keys){assert.ok(I18N[lang][key],lang+':'+key);if(lang!=='el')assert.ok(!/[\u0370-\u03ff]/.test(I18N[lang][key]),lang+':'+key);}
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
 for(const id of ['phUndo','phRedo','phLookApply','vpCodecs','vpGpuDiagnostics','vpResourceDiagnostics','vpNativeStop'])assert.match(html,new RegExp('id="'+id+'"[^>]*data-i18n="'));
});


test('subtitle and live DSP labels are available in all supported languages',()=>{
 const keys=["vp.onlineSubs","vp.saveSynced","vp.saveSrt","vp.saveVtt","vp.provider","vp.bothApis","vp.downloadDisplay","vp.importDownloaded","vp.checkPlaylist","vp.searchSeason","vp.reviewEpisode","vp.listMkv","vp.extractSrt","vp.suggestSync","vp.editCue","enhance.voicePresence","enhance.dspNative","enhance.dspExternal","enhance.dspAuto","enhance.dspBypass","enhance.audioDevices"];
 for(const lang of LANGS)for(const key of keys){assert.ok(I18N[lang][key],lang+':'+key);if(lang!=='el')assert.ok(!/[\u0370-\u03ff]/.test(I18N[lang][key]),lang+':'+key);}
});

 test('saved music views are localized in all 20 languages',()=>{for(const lang of LANGS)for(const key of ["player.savedViews","player.saveView","player.deleteView","player.viewName","player.viewChoose","player.viewInvalid","player.viewDeleteConfirm","player.viewSaveFailed"])assert.ok(I18N[lang][key],lang+':'+key);});

 test('selective HSL labels exist in all 20 languages',()=>{for(const lang of LANGS)for(const key of ["ph.selectiveHsl","ph.hslColor","ph.yellow","ph.cyan","ph.magenta","ph.hslLightness"])assert.ok(I18N[lang][key],lang+':'+key);});

test('video player status messages come from the dictionary in all 20 languages', () => {
  const keys = Object.keys(I18N.el).filter((k) => k.startsWith('vpm.'));
  assert.ok(keys.length > 150);
  for (const l of LANGS.filter((x) => x !== 'el')) {
    assert.deepEqual(keys.filter((k) => /[Ͱ-Ͽ]/.test(I18N[l][k])), [], `${l}: Greek text`);
    if (l !== 'en') assert.deepEqual(keys.filter((k) => I18N.en[k].length >= 30 && I18N[l][k] === I18N.en[k]), [], `${l}: English leftovers`);
  }
  const code = fs.readFileSync(path.join(root, 'videoplayer.js'), 'utf8').split('\n').filter((line) => !/^\s*(\/\/|\*)/.test(line));
  assert.deepEqual(code.filter((line) => /[Ͱ-Ͽ]/.test(line)).map((line) => line.trim().slice(0, 80)), []);
});


test('collage has 132 localized keys, no inline styling and guide entry in every language',()=>{
 const guide=require('../renderer/feature-guide'),html=fs.readFileSync(path.join(root,'index.html'),'utf8'),section=html.slice(html.indexOf('<details id="phCollage">'),html.indexOf('</details>',html.indexOf('<details id="phCollage">')));
 assert.equal(/\sstyle=/.test(section),false);
 const keys=Object.keys(I18N.el).filter(k=>k.startsWith('collage.'));assert.equal(keys.length,132);
 for(const key of ['collage.frameAll','collage.resetFrameAll'])assert.ok(keys.includes(key),key);
 for(const lang of LANGS){
   for(const key of ['ph.galleryBatchRating','ph.galleryBatchRatingApply','ph.galleryBatchRatingConfirm'])assert.ok(I18N[lang][key],lang+':'+key);
   assert.match(I18N[lang]['ph.galleryBatchRatingConfirm'],/\{n\}/);
   assert.match(I18N[lang]['ph.galleryBatchRatingConfirm'],/\{rating\}/);
 }
 for(const lang of LANGS){for(const k of keys)assert.ok(I18N[lang][k],lang+':'+k);const match=guide.list(lang,I18N[lang]['collage.name'],I18N[lang]).find(x=>x.target==='phCollageHeading');assert.equal(match?.title,I18N[lang]['collage.name']);assert.equal(match?.descriptionLang,lang);}
});

test('visual audit regressions: readable preset titles, named controls, no English-only subtitle and crop labels',()=>{
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8'),css=fs.readFileSync(path.join(root,'styles.css'),'utf8');
 assert.match(css,/\.preset-card \{[^}]*color: var\(--text\)/);
 for(const id of ['crossfade','swMasterEnable','bassBoost','surround','volBoost','swCompressor','swReverb','swExciter','swNormalize','tempo','accentColorPicker','swTrackNotif','swAutostart','swNotifyUpdates'])assert.match(html,new RegExp('id="'+id+'" data-i18n-aria="[a-zA-Z0-9_.]+" aria-label="[^"]+"'),id);
 for(const text of ['>Delay (s) <','>Align selected cue to video time<','>Mark A<','>Reset markers<','>Audio stream # <','>Apply suggestion<','>Apply cue edit<','>Undo last edit<','>Start (s) <','>Crop X <','>Header / Auto<'])assert.ok(!html.includes(text),text);
});

test('shared Help and Welcome guide covers eight pages in all 20 languages without the old timer location',()=>{
 const guide=require('../renderer/guide-copy');
 for(const lang of LANGS){
   const dict=I18N[lang], result=guide.forLocale(dict,lang,'feature hint');
   assert.equal(result.pages.length,8);
   assert.equal(result.shortcuts.length,6);
   for(const p of result.pages)for(const text of [p.title,p.intro,...p.bullets])assert.ok(typeof text==='string'&&text.trim(),lang);
   assert.equal(result.pages[5].bullets[1],dict['player.sleep']+' — '+dict['player.sleepEnd']);
   assert.equal(result.pages[4].intro,dict['splash.x5p']);
   assert.ok(result.pages[4].bullets.includes(dict['splash.x5l']));
   if(lang!=='en')assert.notEqual(result.shortcutsTitle,guide.forLocale(I18N.en,'en').shortcutsTitle);
 }
 for(const file of ['help.html','splash.html'])assert.match(fs.readFileSync(path.join(root,file),'utf8'),/src="guide-copy\.js"/);
 assert.throws(()=>guide.page(I18N.en,9),RangeError);
});

test('FAQ and license navigation copy exists for every language; original licenses remain intact',()=>{
 const guide=require('../renderer/guide-copy');
 for(const lang of LANGS) {
   const support=guide.helpCopy(lang);
   assert.equal(support.faq.length,5);
   for(const entry of support.faq) {
     assert.ok(entry.question&&entry.answer);
     if(lang!=='el')assert.ok(!/[\u0370-\u03ff]/.test(entry.question+entry.answer),lang);
   }
   for(const value of Object.values(support.license))assert.ok(value);
 }
 const html=fs.readFileSync(path.join(root,'help.html'),'utf8');
 for(const id of ['waveframe','electron','musicMetadata','admZip','naudio','lgpl3','gpl3'])assert.ok(html.includes('<pre lang="en" id="lic-'+id+'"'));
});

test('auxiliary dialogs share all 20 palettes with readable primary buttons',()=>{
 const css=fs.readFileSync(path.join(root,'splash.css'),'utf8'),theme=fs.readFileSync(path.join(root,'themes.css'),'utf8');
 assert.match(css,/@import url\("\.\/themes\.css"\)/);
 assert.match(css,/\.btn\.primary \{ background: var\(--accent\);[^}]*color: var\(--on-accent\)/);
 const blocks=[...theme.matchAll(/:root(?:\[data-theme="([^"]+)"\])?\s*\{([^}]+)\}/g)];
 assert.equal(blocks.length,20);
 const luminance=hex=>{const c=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return c[0]*.2126+c[1]*.7152+c[2]*.0722;};
 for(const [_,name,body] of blocks){
  const bg=luminance(body.match(/--accent:\s*(#[\da-f]{6});/i)[1]),fg=luminance(body.match(/--on-accent:\s*(#[\da-f]{6});/i)[1]);
  assert.ok((Math.max(bg,fg)+.05)/(Math.min(bg,fg)+.05)>=4.5,name||'midnight');
 }
});
test('auxiliary dialog source supports short viewports, narrow cards and motion-safe navigation',()=>{
 const css=fs.readFileSync(path.join(root,'splash.css'),'utf8'),js=fs.readFileSync(path.join(root,'splash.js'),'utf8');
 assert.match(css,/minmax\(min\(100%, 300px\), 1fr\)/);
 assert.match(css,/@media \(max-height:360px\)[\s\S]*?\.stage \{ display:block;overflow:auto/);
 assert.match(css,/#updateBody \{ overflow-y:auto/);
 assert.match(css,/\.page:not\(\.active\) \{ display:none/);
 assert.match(js,/if \(reduced\(\)\) return;/);
 assert.match(js,/if \(reduced\(\)\) \{ api\.done\(\); return; \}/);
 assert.match(js,/motion\.addEventListener\('change', syncMotion\)/);
});

test('live reduced-motion changes cancel only owned splash transitions and keep close completion',()=>{
 const js=fs.readFileSync(path.join(root,'splash.js'),'utf8');
 assert.match(js,/const activeMotion=new Set\(\)/);
 assert.match(js,/activeMotion\.add\(a\)/);
 assert.match(js,/a\.finished\.then\(release,release\)/);
 assert.match(js,/if\(reduced\(\)\)for\(const a of \[\.\.\.activeMotion\]\)a\.cancel\(\)/);
 assert.match(js,/a\.finished\.then\(\(\) => api\.done\(\), \(\) => api\.done\(\)\)/);
 assert.match(js,/if\(page===0&&document\.activeElement===\$\('btnBack'\)\)\$\('btnNext'\)\.focus\(\)/);
});
