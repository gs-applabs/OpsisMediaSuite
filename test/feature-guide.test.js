'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const guide=require('../renderer/feature-guide');
test('all guide destinations exist in actual markup or declared lazy controls',()=>{
 const read=x=>fs.readFileSync(path.join(__dirname,'../renderer',x),'utf8');
 const html=read('index.html'),dynamic=['converter.js','video.js'].map(read).join('\n'),photo=read('photo.js');
 const sliders=photo.slice(photo.indexOf('const SLIDERS = ['),photo.indexOf('const CROPS = '));
 const photoIds=new Set([...sliders.matchAll(/\['([a-zA-Z][a-zA-Z0-9]*)',\s*-?\d/g)].map(m=>'ph_'+m[1]));
 assert.ok(photo.includes('input.id = `ph_${key}`')&&photoIds.has('ph_grain')&&photoIds.has('ph_grainSize'));
 const rows=guide.list('el');assert.ok(rows.length>=25);
 for(const r of rows){
   assert.ok(html.includes('data-tab="'+r.tab+'"'),r.tab);
   if(!r.target)continue;
   const lazyConverter=r.tab==='converter'&&(dynamic.includes("id: '"+r.target+"'")||dynamic.includes("id:'"+r.target+"'")||dynamic.includes("select('"+r.target+"'")||dynamic.includes("input('"+r.target+"'"));
   assert.ok(html.includes('id="'+r.target+'"')||lazyConverter||(r.tab==='photo'&&photoIds.has(r.target)),r.target);
 }
});
test('Greek accent-insensitive and English cross-language search',()=>{assert.ok(guide.list('el','υποτιτλοι').some(x=>x.target==='vpSubTrack'));assert.ok(guide.list('de','metadata').some(x=>x.target==='metadataAuto'));assert.equal(guide.list('en','not-a-feature-123').length,0);});
test('experimental capability includes prerequisites',()=>{const r=guide.list('en').find(x=>x.target==='metadataFingerprint');assert.match(r.description,/AcoustID key/);assert.match(r.title,/experimental/);});

test('unique destinations and lazy converter routes',()=>{const rows=guide.list('en');assert.equal(rows.length,173);assert.ok(rows.some(x=>x.target==='phCollageHeading'));assert.ok(rows.some(x=>x.target==='phGalleryPick'));assert.ok(rows.some(x=>x.target==='phRecipeCopy'));assert.ok(rows.some(x=>x.target==='phRecipeSaveNamed'));assert.ok(rows.some(x=>x.target==='ph_dehaze'));assert.ok(rows.some(x=>x.target==='ph_grain'));assert.ok(rows.some(x=>x.target==='vpNativeAudioTrack'));assert.ok(rows.some(x=>x.target==='vpAudioDelay'));const ids=rows.filter(x=>x.target).map(x=>x.target);assert.equal(ids.length,new Set(ids).size);assert.ok(rows.some(x=>x.target==='vidCodec'));assert.ok(rows.some(x=>x.target==='convFormat'));});
test('reuse translated tab names for search',()=>{assert.ok(guide.list('de','Untertiteltest',{'tab.video':'Untertiteltest'}).every(x=>x.tab==='video'));assert.ok(guide.list('de','Untertiteltest',{'tab.video':'Untertiteltest'}).length>0);});

test('all 20 languages have explicit finder UI labels',()=>{for(const lang of ["el","en","fr","de","es","it","pt","ru","tr","pl","nl","sv","da","no","fi","cs","sk","hu","ro","uk"]){const u=guide.ui(lang);assert.ok(Object.values(u).every(x=>typeof x==='string'&&x.length>0));if(lang!=='en')assert.notEqual(u.title,guide.ui('en').title);}});
test('guide is grouped in tab order',()=>{const rows=guide.list('en'),order=Object.keys(guide.tabs);assert.ok(rows.every((r,i)=>i===0||order.indexOf(rows[i-1].tab)<=order.indexOf(r.tab)));});

test('keyboard ownership never crosses tabs or interactive controls',()=>{const f=guide.shortcutAllowed;assert.equal(f({},'player','player'),true);assert.equal(f({},'video','player'),false);assert.equal(f({},'settings','player'),false);for(const k of ['defaultPrevented','ctrlKey','altKey','metaKey','interactive','modal'])assert.equal(f({[k]:true},'video','video'),false);});

test('localized existing control labels are searchable without replacing curated meaning',()=>{const dictionary={'vp.openFiles':'Dateien öffnen'},r=guide.rankedList('de','Dateien öffnen',dictionary);assert.deepEqual(r.map(x=>x.target),['vpOpen','phGalleryPick']);assert.equal(r[0].controlLabel,'Dateien öffnen');assert.equal(r[0].description,guide.list('de').find(x=>x.target==='vpOpen').description);assert.notEqual(r[0].title,r[0].controlLabel);assert.ok(r[1].description.includes('TIFF/TIF'));assert.deepEqual(new Set(guide.list('de','Dateien öffnen',dictionary).map(x=>x.target)),new Set(r.map(x=>x.target)));});

test('all supported languages have localized finder guidance and welcome route',()=>{for(const lang of ["el","en","fr","de","es","it","pt","ru","tr","pl","nl","sv","da","no","fi","cs","sk","hu","ro","uk"]){const u=guide.ui(lang);for(const k of ['hint','placeholder','results','loadFailed','availability','experimental','clear','welcome'])assert.ok(u[k]);if(lang!=='en')assert.notEqual(u.welcome,guide.ui('en').welcome);}});
test('priority metadata descriptions translated without losing English search or prerequisites',()=>{for(const lang of ['fr','de','es','it']){const r=guide.list(lang,'AcoustID').find(x=>x.target==='metadataFingerprint');assert.equal(r.descriptionLang,lang);assert.match(r.description,/AcoustID/);assert.notEqual(r.title,guide.list('en').find(x=>x.target===r.target).title);}assert.equal(guide.list('sv').find(x=>x.target==='metadataFingerprint').descriptionLang,'sv');});

test('loudness analysis rejects streams and oversized files, waits for duration',()=>{const f=guide.loudnessEligibility;assert.equal(f({local:false,duration:30}),'local-only');assert.equal(f({local:true,size:32*1024*1024+1,duration:30}),'size-limit');assert.equal(f({local:true,duration:NaN}),'wait');assert.equal(f({local:true,duration:601}),'duration-limit');assert.equal(f({local:true,size:32*1024*1024,duration:600}),'ok');});

test('transient image cache evicts oldest entries under both limits',()=>{const cache=new Map(),add=(k,v)=>guide.retainImage(cache,k,v,16,2);assert.ok(add('a','1234'));assert.ok(add('b','1234'));assert.ok(add('c','1234'));assert.deepEqual([...cache.keys()],['b','c']);assert.equal(add('huge','123456789'),false);assert.ok(add('b','x'));assert.deepEqual([...cache.keys()],['c','b']);});

test('serial queue coalesces duplicates, bounds pending and removes stale jobs',async()=>{let release,active=0,peak=0;const q=guide.createSerialQueue(async key=>{active++;peak=Math.max(peak,active);if(key==='a')await new Promise(r=>release=r);active--;return key;},2);const a=q.request('a');assert.equal(q.request('a',true),a);const b=q.request('b'),c=q.request('c');assert.equal(await q.request('overflow'),null);const d=q.request('d',true);assert.equal(await b,null);q.remove('c');assert.equal(await c,null);assert.equal(q.diagnostics().pending,1);release();assert.deepEqual(await Promise.all([a,d]),['a','d']);assert.equal(peak,1);assert.deepEqual(q.diagnostics(),{pending:0,active:0,peak:2});});
test('serial queue survives thousands of duplicate requests without pile-up',async()=>{let count=0;const q=guide.createSerialQueue(async key=>{count++;return key;},8);const jobs=Array.from({length:10000},()=>q.request('same'));assert.ok(jobs.every(p=>p===jobs[0]));assert.equal(await jobs[0],'same');assert.equal(count,1);assert.equal(q.diagnostics().pending,0);});

test('unchanged preferences do not trigger repeated storage writes',()=>{let writes=0;const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>{writes++;data.set(k,v);}};for(let i=0;i<10000;i++)guide.setIfChanged(storage,'accent','#123456');assert.equal(writes,1);assert.equal(guide.setIfChanged(storage,'accent','#654321'),true);assert.equal(writes,2);});

test('playlist search is accent-insensitive and does not mutate track order',()=>{const item={name:'Καλημέρα κόσμε',artist:'Artist',album:'Album',path:'C:/Music/track.wav'};assert.equal(guide.trackMatches(item,'καλημερα album'),true);assert.equal(guide.trackMatches(item,'track.wav'),true);assert.equal(guide.trackMatches(item,'missing'),false);assert.equal(guide.trackMatches(item,''),true);});

test('duplicate path review is Windows case insensitive, leaves other paths intact',()=>{const items=[{path:'C:/Music/A.mp3'},{path:'c:/music/a.mp3'},{path:'C:/Music/B.mp3'},{url:'https://example.com/song'}];assert.deepEqual([...guide.duplicateMusicPaths(items)],['c:/music/a.mp3']);assert.equal(items.length,4);assert.notEqual(guide.musicPathKey('/music/A.mp3'),guide.musicPathKey('/music/a.mp3'));});


test('static renderer IDs are unique',()=>{const html=fs.readFileSync(path.join(__dirname,'../renderer/index.html'),'utf8');const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);assert.deepEqual(ids.filter((id,i)=>ids.indexOf(id)!==i),[]);});

test('shared path identity preserves URLs and non-Windows case, normalizes Windows separators',()=>{
 const P=require('../renderer/path-identity');
 assert.equal(guide.musicPathKey,P.key);
 assert.equal(P.key('C:\\Music\\A.mp3'),'c:/music/a.mp3');
 assert.equal(P.key('https://example.test/Track'),'https://example.test/Track');
 assert.notEqual(P.key('/tmp/A.mp3'),P.key('/tmp/a.mp3'));
 assert.equal(P.key(null),'');
});

test('music collection filters are case-insensitive, keep unknowns and do not mutate playback list',()=>{
 const rows=[{artist:'Alpha',genre:'Rock'},{artist:'alpha',genre:'Jazz'},{artist:null}];
 const groups=guide.musicGroups(rows,'artist');
 assert.deepEqual(groups,[{key:'g:alpha',label:'Alpha',count:2},{key:'unknown',label:'',count:1}]);
 assert.equal(guide.musicGroupKey(rows[1],'genre'),'g:jazz');
 assert.equal(guide.trackMatches(rows[1],'jazz'),true);assert.equal(rows[1].artist,'alpha');
 assert.deepEqual(guide.musicGroups(rows,'invalid'),[]);
});


test('forced metadata refresh after a tag write queues a fresh read instead of reusing active stale data',async()=>{
 let release,count=0;
 const q=guide.createSerialQueue(async()=>{const n=++count;if(n===1)await new Promise(r=>release=r);return n;},4);
 const old=q.request('track');await Promise.resolve();
 const fresh=q.request('track',true,true);assert.notEqual(old,fresh);
 assert.equal(q.request('track',true,true),fresh);
 release();assert.deepEqual(await Promise.all([old,fresh]),[1,2]);assert.equal(count,2);assert.equal(q.diagnostics().pending,0);
});


test('local audio file URLs escape literal URL punctuation and preserve Unicode paths',()=>{
 const P=require('../renderer/path-identity');
 assert.equal(P.fileUrl('C:\\Music\\Ελληνικά #100%?.mp3'),'file:///C:/Music/%CE%95%CE%BB%CE%BB%CE%B7%CE%BD%CE%B9%CE%BA%CE%AC%20%23100%25%3F.mp3');
 assert.equal(P.fileUrl('/tmp/a#b%20.wav'),'file:///tmp/a%23b%2520.wav');
 assert.equal(P.fileUrl('C:/Music/a+b.wav'),'file:///C:/Music/a%2Bb.wav');
 for(const invalid of ['relative.mp3','https://example.test/a','\\\\server\\share\\a.mp3','C:\\a.mp3:stream','C:\\a\n.mp3','C:/bad\ud800.mp3'])assert.equal(P.fileUrl(invalid),'');
 assert.equal(P.key('C:\\Music\\A.mp3'),'c:/music/a.mp3');
});


test('OS media ownership uses actual playback and parked/closed video state, not tab focus',()=>{
 const f=guide.mediaOwner,audio={title:'Song',playing:false,active:false},video={title:'Movie',playing:true,ready:true};
 assert.equal(f(video,audio).owner,'video');
 assert.equal(f({...video,playing:false},audio).owner,'video');
 assert.equal(f(video,{...audio,playing:true}).owner,'audio');
 assert.equal(f(video,{...audio,active:true}).owner,'audio');
 assert.equal(f(null,audio).title,'Song');
 assert.equal(f(null,{}).playing,false);
});

test('saved music filters are bounded, validated in backups and combine search, history and duplicates',()=>{
 const H=require('../renderer/play-history'),B=require('../renderer/backup'),history=new Map(),now=123456;
 const rule={name:'Rock',query:'alpha',field:'genre',group:'g:rock',duplicates:true};
 const rows=[{name:'Alpha',genre:'Rock',path:'C:/a.mp3'},{name:'Alpha',genre:'Rock',path:'C:/a.mp3'},{name:'Alpha',genre:'Jazz',path:'C:/b.mp3'}];
 const dup=guide.duplicateMusicPaths(rows);
 assert.equal(guide.validMusicViews([rule]),true);
 assert.deepEqual(rows.filter(v=>guide.musicViewMatches(rule,v,dup,history,now)),rows.slice(0,2));
 assert.equal(guide.validMusicViews([rule,{...rule,name:'rock'}]),false);
 assert.equal(guide.validMusicViews([{...rule,field:'saved'}]),false);
 assert.equal(guide.validMusicViews([{...rule,query:'',group:'',duplicates:false}]),false);
 assert.equal(guide.validMusicViews(Array.from({length:25},(_,i)=>({...rule,name:String(i)}))),false);
 H.record(history,guide.musicPathKey(rows[0].path),now);
 assert.equal(guide.musicViewMatches({...rule,field:'history',group:'recent'},rows[0],dup,history,now),true);
 assert.ok(B.sanitize({'waveframe.musicViews':JSON.stringify([rule])}));
 assert.equal(B.sanitize({'waveframe.musicViews':JSON.stringify([{...rule,name:' '}])}),null);
});


test('single global finder lives in the titlebar, settings scope stays in settings',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../renderer/index.html'),'utf8');
 const header=html.slice(html.indexOf('<header'),html.indexOf('</header>'));
 assert.match(header,/id="featureGuideSearch"[\s\S]*id="featureGuideQuery"[\s\S]*id="featureGuidePopover"[\s\S]*id="btnThemeToggle"/);
 assert.equal((html.match(/id="featureGuideQuery"/g)||[]).length,1);assert.doesNotMatch(html,/id="featureGuideQuick"/);
 const settings=html.slice(html.indexOf('id="tab-settings"'));assert.match(settings,/id="featureGuidePanel"[\s\S]*id="featureGuideGroup"/);assert.doesNotMatch(settings,/id="featureGuideQuery"/);
});


test('one top-level playback entry preserves unique music and video internal destinations',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../renderer/index.html'),'utf8');
 const rail=html.match(/<nav class="tab-rail">[\s\S]*?<\/nav>/)[0],modes=html.match(/<nav id="mediaModeNav"[\s\S]*?<\/nav>/)[0];
 assert.equal((rail.match(/<button\b/g)||[]).length,7);
 assert.ok(rail.includes('id="mediaNav"')&&!rail.includes('data-tab="player"')&&!rail.includes('data-tab="video"'));
 for(const mode of ['player','video']){assert.ok(modes.includes('data-tab="'+mode+'"'));assert.equal(html.split('data-tab="'+mode+'"').length,2);}
 assert.equal(html.split('id="visualizer"').length,2);
});


test('shared local picker exists once in playback navigation and obsolete audio picker is removed',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../renderer/index.html'),'utf8');
 const modes=html.match(/<nav id="mediaModeNav"[\s\S]*?<\/nav>/)[0];
 assert.ok(modes.includes('id="vpOpen"'));
 assert.equal(html.split('id="vpOpen"').length,2);
 assert.ok(!html.includes('id="fileInput"')&&!html.includes('id="fileInputLabel"'));
 assert.equal(guide.list('en').filter(r=>r.target==='vpOpen').length,1);
});


test('shared stationary media stage has original unique surfaces outside specialist tabs',()=>{
 const html=fs.readFileSync(path.join(__dirname,'../renderer/index.html'),'utf8');
 const start=html.indexOf('id="commonMediaStage"'),end=html.indexOf('id="mixedTransport"');
 assert.ok(start>=0&&end>start);const stage=html.slice(start,end);
 for(const id of ['visualizer','visualizerWrap','vpStage','vpVideo','vpFrame']){assert.ok(stage.includes('id="'+id+'"'));assert.equal(html.split('id="'+id+'"').length,2);}
 assert.ok(html.indexOf('id="tab-player"')>end&&html.indexOf('id="tab-video"')>end);
});

test('shared range retains the original occurrence and playback engine until a fresh gesture',()=>{
 const handlers={},sent=[],control={disabled:false,value:'400',addEventListener:(event,fn)=>{handlers[event]=fn;}};
 const emit=(event,detail={})=>handlers[event](detail);
 let state={owner:'audio',id:1,title:'Same title',native:false};
 guide.bindMediaRange(control,()=>({...state}),(value,target)=>sent.push({value,target}));
 emit('pointerdown');emit('input');assert.equal(sent.length,1);
 state={...state,id:2};emit('input');emit('change');assert.equal(sent.length,1);
 emit('pointerdown');emit('input');assert.equal(sent.length,2);assert.equal(sent[1].target.id,2);
 state={...state,owner:'video',native:true};emit('pointerdown');emit('input');assert.equal(sent.length,2);
 emit('change');assert.equal(sent.length,3);assert.equal(sent[2].target.native,true);
 emit('pointerdown');state={...state,native:false};emit('change');emit('input');assert.equal(sent.length,3);
 emit('pointerdown');emit('input');assert.equal(sent.length,4);
});
test('shared range suppresses cancelled, blurred and disabled gestures and held-key cross-track events',()=>{
 const handlers={},sent=[],control={disabled:false,value:'42',addEventListener:(event,fn)=>{handlers[event]=fn;}};
 const emit=(event,detail={})=>handlers[event](detail);
 let state={owner:'video',id:9,title:'Video',native:true};
 guide.bindMediaRange(control,()=>({...state}),(value,target)=>sent.push(value));
 emit('pointerdown');emit('pointercancel');emit('change');assert.equal(sent.length,0);
 emit('pointerdown');emit('blur');emit('change');assert.equal(sent.length,0);
 emit('pointerdown');control.disabled=true;emit('change');assert.equal(sent.length,0);
 control.disabled=false;emit('keydown',{key:'ArrowRight',repeat:false});emit('input');emit('change');assert.equal(sent.length,1);
 state={...state,id:10};emit('keydown',{key:'ArrowRight',repeat:true});emit('change');assert.equal(sent.length,1);
 emit('keydown',{key:'ArrowRight',repeat:false});emit('change');assert.equal(sent.length,2);
 control.value='bad';emit('change');assert.equal(sent.length,2);
});

test('R4.1 all twenty native skins choose readable on-accent text',()=>{
 for(const sheet of ['styles.css','help.css'])assert.ok(fs.readFileSync(path.join(__dirname,'../renderer',sheet),'utf8').includes('@import url("./themes.css")'));
 const css=fs.readFileSync(path.join(__dirname,'../renderer/themes.css'),'utf8');
 const colors=[...css.matchAll(/:root(?:\[data-theme="([^"]+)"\])? \{([^}]+)\}/g)].map(m=>[m[2].match(/--accent:\s*(#[0-9a-f]{6});/i)?.[1],m[2].match(/--on-accent:\s*(#[0-9a-f]{6});/i)?.[1]]).filter(x=>x[0]);
 assert.equal(colors.length,20);
 const lum=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
 for(const [bg,fg] of colors){assert.equal(fg,guide.onAccent(bg));assert.ok((Math.max(lum(bg),lum(fg))+.05)/(Math.min(lum(bg),lum(fg))+.05)>=4.5,bg);}
});
test('custom accent foreground uses canonical luminance and rejects malformed values',()=>{
 assert.equal(guide.onAccent('#ffffff'),'#000000');assert.equal(guide.onAccent('#000000'),'#ffffff');
 assert.equal(guide.onAccent('#757575'),'#ffffff');assert.equal(guide.onAccent('#767676'),'#000000');
 for(const bad of [null,'','red','#fff','url(x)','#00000000'])assert.equal(guide.onAccent(bad),null);
});

test('seven metadata features are localized in every supported language with current format boundaries',()=>{
 const langs=["el","en","fr","de","es","it","pt","ru","tr","pl","nl","sv","da","no","fi","cs","sk","hu","ro","uk"];
 const ids=["metadataAuto","metadataManual","metadataOnline","metadataFingerprint","metadataInferDisplay","metadataCover","metadataUndo"];
 for(const lang of langs){const rows=guide.list(lang);for(const id of ids){const r=rows.find(x=>x.target===id);assert.ok(r,id);assert.equal(r.descriptionLang,lang,lang+' '+id);assert.ok(r.title&&r.description);}
  for(const id of ['metadataAuto','metadataCover']){const d=rows.find(x=>x.target===id).description;for(const format of ['MP3','FLAC','WAV','M4A','OGG','OPUS'])assert.ok(d.includes(format),lang+' '+format);}
  assert.ok(guide.list(lang,'AcoustID').some(x=>x.target==='metadataFingerprint'&&x.description.includes('AcoustID')));
 }
});

test('all 14 enhancer entries use requested language and retain LUFS prerequisites',()=>{
 for(const lang of ["el","en","fr","de","es","it","pt","ru","tr","pl","nl","sv","da","no","fi","cs","sk","hu","ro","uk"]){
 const rows=guide.list(lang).filter(r=>r.tab==='enhance'&&!['enhancerViewMode','enhancerABTitle','enhancerSignalTitle','btnResetEq','btnResetBasicFx','btnResetAdvancedFx'].includes(r.target));assert.equal(rows.length,14);assert.ok(rows.some(r=>r.target==='enhancerDeviceProfiles'));
 for(const r of rows){assert.equal(r.descriptionLang,lang,lang+' '+r.target);assert.ok(r.title&&r.description);}
 const normalization=rows.find(r=>r.target==='swNormalize');assert.match(normalization.description,/32 Mi(?:B|o)/);assert.match(normalization.description,/10/);
 assert.ok(guide.list(lang,'AudioWorklet').some(r=>r.target==='experimentalWorklet'));
 }
});

test('finder opens all playlist destinations and rejects stale async navigation',()=>{
 const app=fs.readFileSync(path.join(__dirname,'..','renderer','app.js'),'utf8');
 const body=app.slice(app.indexOf('function initFeatureGuide()'),app.indexOf('initFeatureGuide();'));
 for(const fragment of ["target?.closest('#playlistDrawer')","try { showTab(row.tab); } finally { routing=false; }","if(!routing)++navGeneration","function open(){++navGeneration","generation!==navGeneration","dest.tabIndex=-1","dest.removeAttribute('tabindex')"])assert.ok(body.includes(fragment),fragment);
});

test('playlist drawer source connects expansion, inertness and focus to every entry path',()=>{
 const read=p=>fs.readFileSync(path.join(__dirname,'..','renderer',p),'utf8');
 const html=read('index.html'),app=read('app.js'),css=read('styles.css');
 assert.ok(html.includes('id="btnTogglePlaylist" aria-controls="playlistDrawer" aria-expanded="false"'));
 assert.ok(html.includes('id="playlistDrawer" inert'));
 assert.ok(app.includes("if(row.tab==='player'&&target?.closest('#playlistDrawer'))setPlaylistDrawer(true)"));
 assert.ok(app.includes("drawer.inert=!expanded"));
 assert.ok(app.includes("drawer.contains(document.activeElement))button.focus"));
 assert.ok(app.includes("button.setAttribute('aria-expanded',String(expanded))"));
 assert.ok(css.includes('.playlist-drawer.open { max-height: none; overflow: visible;'));
});


test('interactive finder ranks exact destination names ahead of prose while Help keeps its order',()=>{
 const rows=guide.list('en','metadata'),ranked=guide.rankedList('en','metadata');
 assert.deepEqual(new Set(ranked.map(r=>r.target)),new Set(rows.map(r=>r.target)));
 assert.equal(guide.rankedList('en','Duplicate path review')[0].target,'playlistDuplicates');
 assert.equal(guide.rankedList('el','ΕΛΕΓΧΟΣ ΔΙΠΛΩΝ ΔΙΑΔΡΟΜΩΝ')[0].target,'playlistDuplicates');
 assert.equal(guide.rankedList('de','Dateien öffnen',{'vp.openFiles':'Dateien öffnen'})[0].target,'vpOpen');
 assert.deepEqual(guide.rankedList('en',''),guide.list('en',''));
 assert.deepEqual(guide.rankedList('en','not-a-feature-123'),[]);
});
test('finder highlighting preserves graphemes and untrusted text without adding markup',()=>{
 const f=guide.highlightParts;
 assert.deepEqual(f('Υπότιτλοι και ήχος','υποτιτλοι'),[{text:'Υπότιτλοι',match:true},{text:' και ήχος',match:false}]);
 assert.deepEqual(f('Cafe\u0301','CAFE'),[{text:'Cafe\u0301',match:true}]);
 assert.deepEqual(f('ΟΣ','ος'),[{text:'ΟΣ',match:true}]);
 assert.deepEqual(f('🎵 Music','🎵'),[{text:'🎵',match:true},{text:' Music',match:false}]);
 assert.deepEqual(f('<img> music','img'),[{text:'<',match:false},{text:'img',match:true},{text:'> music',match:false}]);
 assert.deepEqual(f('Metadata','meta metadata'),[{text:'Metadata',match:true}]);
 assert.deepEqual(f('Metadata',''),[{text:'Metadata',match:false}]);
});
test('interactive result highlighting uses text nodes and existing navigation owner',()=>{
 const app=fs.readFileSync(path.join(__dirname,'../renderer/app.js'),'utf8');
 const block=app.slice(app.indexOf('function initFeatureGuide(){'),app.indexOf('initFeatureGuide();'));
 assert.match(block,/OpsisFeatureGuide\.rankedList/);
 assert.match(block,/document\.createTextNode\(part\.text\)/);
 assert.match(block,/mark\.textContent=part\.text/);
 assert.doesNotMatch(block,/innerHTML/);
 assert.match(block,/e\.key==='Home'\?results\.firstElementChild:e\.key==='End'\?results\.lastElementChild/);
});

test('finder favorites have stable ids for all baseline and R5 routes including tab-level routes',()=>{
 const rows=guide.list('en'),ids=rows.map(guide.finderId),d=guide.defaultFinderPreferences();
 assert.equal(new Set(ids).size,173);assert.ok(ids.includes('tab:converter'));assert.ok(ids.includes('tab:photo'));
 assert.ok(guide.validFinderPreferences(d));assert.equal(guide.validFinderPreferences({...d,favorites:['unknown']}),false);
 assert.equal(guide.validFinderPreferences({...d,favorites:[ids[0],ids[0]]}),false);
 assert.equal(guide.validFinderPreferences({...d,query:'private'}),false);
 let p=guide.changeFinderPreferences(d,'favorite',ids[0]);
 assert.deepEqual(p.favorites,[ids[0]]);assert.deepEqual(d.favorites,[]);
 assert.deepEqual(guide.filterFinderResults(rows,'favorites',p).map(guide.finderId),[ids[0]]);
 p=guide.changeFinderPreferences(p,'favorite',ids[0]);assert.deepEqual(p.favorites,[]);
});
test('finder history is opt-in, bounded, ordered, deduplicated and clearable',()=>{
 const rows=guide.list('en'),ids=rows.map(guide.finderId),initial=guide.defaultFinderPreferences();
 assert.deepEqual(guide.changeFinderPreferences(initial,'visit',ids[0]),initial);
 let p=guide.changeFinderPreferences(initial,'remember',true);
 for(const id of ids.slice(0,25))p=guide.changeFinderPreferences(p,'visit',id);
 assert.deepEqual(p.recent,ids.slice(5,25).reverse());
 p=guide.changeFinderPreferences(p,'visit',ids[10]);assert.equal(p.recent[0],ids[10]);assert.equal(new Set(p.recent).size,20);
 assert.deepEqual(guide.filterFinderResults(rows,'recent',p).map(guide.finderId),p.recent);
 assert.deepEqual(guide.changeFinderPreferences(p,'clearRecent').recent,[]);
 p=guide.changeFinderPreferences(p,'remember',false);assert.equal(p.rememberRecent,false);assert.deepEqual(p.recent,[]);
 assert.equal(guide.validFinderPreferences({...p,recent:[ids[0]]}),false);
});
test('finder preferences use validated local storage without backup export or import',()=>{
 const B=require('../renderer/backup'),key='waveframe.finderPreferences',d=guide.defaultFinderPreferences();
 const store=new Map(),storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
 assert.ok(B.persist(storage,key,JSON.stringify(d)));assert.deepEqual(JSON.parse(B.readPreference(storage,key)),d);
 assert.equal(B.persist(storage,key,JSON.stringify({...d,query:'private'})),false);
 assert.equal(B.persist(storage,key,JSON.stringify({...d,favorites:['unknown']})),false);
 assert.equal(B.persist(storage,key,JSON.stringify({...d,recent:['metadataOnline']})),false);
 assert.equal(Object.hasOwn(B.collect(storage),key),false);
 assert.deepEqual(B.sanitize({[key]:JSON.stringify({...d,favorites:['metadataOnline']})}),{});
 assert.ok(B.restore(storage,{[key]:JSON.stringify({...d,favorites:['metadataOnline']})}));
 assert.deepEqual(JSON.parse(B.readPreference(storage,key)),d);
});
test('all 20 finder preference labels are explicitly localized',()=>{
 for(const lang of ['el','en','fr','de','es','it','pt','ru','tr','pl','nl','sv','da','no','fi','cs','sk','hu','ro','uk']){
  const labels=guide.finderUi(lang);assert.equal(Object.keys(labels).length,9);assert.ok(Object.values(labels).every(s=>typeof s==='string'&&s.length));
  if(lang!=='en')assert.notEqual(labels.remember,guide.finderUi('en').remember);
 }
});

test('workspace selection is a closed set and remembers the last media mode',()=>{
 let p=guide.defaultWorkspace();
 assert.deepEqual(p,{tab:'player',media:'player'});
 p=guide.selectWorkspace(p,'video');assert.deepEqual(p,{tab:'video',media:'video'});
 for(const tab of ['enhance','converter','photo','settings']){
  p=guide.selectWorkspace(p,tab);assert.deepEqual(p,{tab,media:'video'});assert.ok(guide.validWorkspace(p));
 }
 assert.deepEqual(guide.selectWorkspace(p,'player'),{tab:'player',media:'player'});
 assert.equal(guide.selectWorkspace(p,'__proto__'),null);
 for(const invalid of [{tab:'evil',media:'player'},{tab:'video',media:'player'},{tab:'player',media:'video'},{tab:'photo',media:'other'},{tab:'photo',media:'video',path:'x'},null])assert.equal(guide.validWorkspace(invalid),false);
});
test('workspace shortcuts are existing same-tab registry entries in all languages',()=>{
 for(const lang of ['el','en','fr','de','es','it','pt','ru','tr','pl','nl','sv','da','no','fi','cs','sk','hu','ro','uk']){
  for(const tab of Object.keys(guide.tabs)){
   const links=guide.workspaceLinks(tab,lang);assert.equal(links.length,3);assert.equal(new Set(links.map(r=>r.target)).size,3);
   for(const link of links)if(tab!=='home')assert.equal(link.tab,tab);
  }
 }
 assert.deepEqual(guide.workspaceLinks('video','en').map(r=>r.target),['vpChapters','vpViewMode','vpPip']);
 assert.deepEqual(guide.workspaceLinks('subtitles','en').map(r=>r.target),['vpSubTrack','vpSubAutoSync','vpSubEditor']);
 assert.deepEqual(guide.workspaceLinks('constructor','en'),[]);
});
test('workspace preference is validated and local to the device',()=>{
 const B=require('../renderer/backup'),key='waveframe.workspace',p={tab:'photo',media:'video'},map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
 assert.ok(B.persist(storage,key,JSON.stringify(p)));
 assert.deepEqual(JSON.parse(B.readPreference(storage,key)),p);
 assert.equal(B.persist(storage,key,JSON.stringify({tab:'video',media:'player'})),false);
 assert.equal(Object.hasOwn(B.collect(storage),key),false);
 assert.deepEqual(B.sanitize({[key]:JSON.stringify(guide.defaultWorkspace())}),{});
 assert.deepEqual(JSON.parse(B.readPreference(storage,key)),p);
});

test('folder collections respect Windows and POSIX path identity, and exclude streams',()=>{
 const rows=[{path:'C:/Music/Album/a.wav'},{path:'c:/music/album/b.wav'},{path:'/Music/Album/c.wav'},{path:'/music/album/d.wav'},{url:'https://example.test/a.mp3'}];
 assert.deepEqual(guide.musicGroups(rows,'folder').map(x=>x.count).sort(),[1,1,1,2]);
 assert.equal(guide.musicGroupKey(rows[0],'folder'),guide.musicGroupKey(rows[1],'folder'));
 assert.notEqual(guide.musicGroupKey(rows[2],'folder'),guide.musicGroupKey(rows[3],'folder'));
 assert.equal(guide.musicFolder({path:'C:/a.wav'}),'C:/');assert.equal(guide.musicFolder({path:'/a.wav'}),'/');
 assert.equal(guide.musicFolder({path:'https://example.test/a.mp3'}),'');assert.equal(guide.musicFolder({path:'relative/a.wav'}),'');
 assert.equal(guide.musicFolder({path:'/'.padEnd(515,'a')+'/song.wav'}),'');
 const view={name:'Local album',query:'',field:'folder',group:guide.musicGroupKey(rows[0],'folder'),duplicates:false};
 assert.ok(guide.validMusicViews([view]));
 assert.deepEqual(rows.filter(row=>guide.musicViewMatches(view,row,null,null,0)),rows.slice(0,2));
});
test('music library view is a validated device-local preference with localized controls',()=>{
 const B=require('../renderer/backup'),key='waveframe.musicLibraryView',map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
 assert.equal(B.readPreference(storage,key,'list'),'list');assert.ok(B.persist(storage,key,'grid'));
 assert.equal(B.readPreference(storage,key),'grid');assert.equal(B.persist(storage,key,'unknown'),false);
 assert.equal(Object.hasOwn(B.collect(storage),key),false);assert.deepEqual(B.sanitize({[key]:'list'}),{});
 for(const lang of ['el','en','fr','de','es','it','pt','ru','tr','pl','nl','sv','da','no','fi','cs','sk','hu','ro','uk']){
  assert.equal(Object.keys(guide.libraryUi(lang)).length,6);
  assert.ok(Object.values(guide.libraryUi(lang)).every(s=>typeof s==='string'&&s.length));
 }
});

test('album cards preserve occurrence identity, separate artists and never fetch cover URLs',()=>{
 const rows=[{idx:0,item:{album:'Same',artist:'A',picture:'https://example.test/cover.jpg'}},{idx:1,item:{album:'same',artist:'a',picture:'data:image/png;base64,abc'}},{idx:2,item:{album:'Same',artist:'B'}},{idx:3,item:{artist:'A'}},{idx:4,item:{album:'Compilation',artist:'X',albumartist:'Various'}},{idx:5,item:{album:'Compilation',artist:'Y',albumartist:'Various'}}];
 const before=JSON.stringify(rows),cards=guide.albumCards(rows);
 assert.equal(cards.length,4);assert.deepEqual(cards.map(x=>x.count).sort(),[1,1,2,2]);
 assert.equal(cards.find(x=>x.artist==='A').picture,'data:image/png;base64,abc');
 assert.notEqual(guide.albumIdentity(rows[0].item),guide.albumIdentity(rows[2].item));
 assert.equal(guide.albumIdentity(rows[4].item),guide.albumIdentity(rows[5].item));
 assert.equal(cards.at(-1).key,'unknown');assert.equal(JSON.stringify(rows),before);
 assert.deepEqual(rows.filter(row=>guide.albumIdentity(row.item)===guide.albumIdentity(rows[0].item)).map(row=>row.idx),[0,1]);
});
test('album view and inspector strings are supported in all application locales',()=>{
 const B=require('../renderer/backup'),key='waveframe.musicLibraryView',store=new Map(),storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
 assert.ok(B.persist(storage,key,'albums'));assert.equal(B.readPreference(storage,key,'list'),'albums');
 for(const lang of ['el','en','fr','de','es','it','pt','ru','tr','pl','nl','sv','da','no','fi','cs','sk','hu','ro','uk'])assert.ok(Object.values(guide.albumUi(lang)).every(s=>typeof s==='string'&&s.length));
});

test('A/B snapshots capture bounded processing only and never share mutable EQ arrays',()=>{
 const state={eqBands:Array(10).fill(0),bassBoost:2,volumeBoost:1,presence:20,balance:-10,surround:30,compressorMode:'night',reverbAmount:50,exciterAmount:40,compressor:true,reverb:false,exciter:true,volume:.8,tempo:1.25,routeBypass:true,masterEnabled:false};
 const snapshot=guide.captureEffects(state);assert.ok(require('../renderer/backup').validPreset(snapshot));assert.ok(Object.isFrozen(snapshot.bands));
 state.eqBands[0]=6;assert.equal(snapshot.bands[0],0);
 for(const key of ['volume','tempo','routeBypass','masterEnabled'])assert.equal(Object.hasOwn(snapshot,key),false);
 assert.equal(guide.captureEffects({...state,bassBoost:13}),null);assert.equal(guide.captureEffects({...state,eqBands:Array(9).fill(0)}),null);
 assert.equal(guide.captureEffects({...state,compressor:'yes'}),null);
});
test('sample meter measures actual peak and RMS, with explicit sample over-range',()=>{
 const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-10);
 const silence=guide.sampleMeter([0,0]);assert.equal(silence.peakDb,-Infinity);assert.equal(silence.level,0);
 const half=guide.sampleMeter([.5,-.5]);close(half.peakDb,20*Math.log10(.5));close(half.rmsDb,half.peakDb);assert.equal(half.over,false);
 const impulse=guide.sampleMeter([1,0,0,0]);assert.equal(impulse.peakDb,0);close(impulse.rmsDb,20*Math.log10(.5));assert.equal(impulse.over,true);
 assert.equal(guide.sampleMeter([-1.1]).over,true);assert.equal(guide.sampleMeter([NaN,Infinity]).level,0);
});
test('enhancer workbench labels are localized in all supported languages',()=>{
 for(const lang of ['el','en','fr','de','es','it','pt','ru','tr','pl','nl','sv','da','no','fi','cs','sk','hu','ro','uk']){
  const labels=guide.enhancerUi(lang);assert.equal(Object.keys(labels).length,13);assert.ok(Object.values(labels).every(s=>typeof s==='string'&&s.length));
 }
});

test('enhancer view setting is local, validated and localized',()=>{
 const B=require('../renderer/backup'),key='waveframe.enhancerView',store=new Map(),storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
 assert.equal(B.readPreference(storage,key,'advanced'),'advanced');assert.ok(B.persist(storage,key,'basic'));
 assert.equal(B.readPreference(storage,key),'basic');assert.equal(B.persist(storage,key,'invalid'),false);
 assert.equal(Object.hasOwn(B.collect(storage),key),false);assert.deepEqual(B.sanitize({[key]:'advanced'}),{});
 for(const lang of ['el','en','fr','de','es','it','pt','ru','tr','pl','nl','sv','da','no','fi','cs','sk','hu','ro','uk'])assert.ok(Object.values(guide.enhancerViewUi(lang)).every(s=>typeof s==='string'&&s.length));
});
test('enhancer overview uses existing panels, retains category and prepares advanced search targets',()=>{
 const fs=require('node:fs'),path=require('node:path');
 const read=name=>fs.readFileSync(path.join(__dirname,'../renderer',name),'utf8');
 const app=read('app.js'),sections=read('sections.js'),html=read('index.html');
 assert.ok(app.includes("setOverview(mode==='basic'?['enhance.presets','enhance.fxTitle']:null)"));
 assert.ok(app.includes("if(row.tab==='enhance')prepareEnhancerTarget(target);"));
 assert.ok(sections.includes('group.nav.hidden=!!group.overview'));
 assert.ok(sections.includes('select(group.selected)'));
 assert.ok(sections.includes('group.containsOverviewTarget(target)'));
 for(const id of ['presetGrid','eqRack','btnResetFx','fxPresence','swMasterEnable'])assert.equal(html.split('id="'+id+'"').length,2);
});

test('video tool selections reject stale generation, changed options and unsupported choices',()=>{
 const options=[{value:'a',textContent:'A'},{value:'b',textContent:'B',disabled:true},{value:'c',textContent:'C',hidden:true}];
 const signature=guide.videoControlSignature(options),capture={epoch:1,signature,ready:true};
 assert.equal(guide.validVideoControlChange(capture,capture,'a',options),true);
 assert.equal(guide.validVideoControlChange(capture,{...capture,epoch:2},'a',options),false);
 assert.equal(guide.validVideoControlChange(capture,{...capture,signature:'changed'},'a',options),false);
 assert.equal(guide.validVideoControlChange(capture,{...capture,ready:false},'a',options),false);
 for(const value of ['b','c','unknown'])assert.equal(guide.validVideoControlChange(capture,capture,value,options),false);
 assert.notEqual(guide.videoControlSignature(options),guide.videoControlSignature(options.map(o=>({...o,hidden:true}))));
});
test('video toolbar localization and canonical ownership are retained',()=>{
 const fs=require('node:fs'),path=require('node:path');
 const read=name=>fs.readFileSync(path.join(__dirname,'../renderer',name),'utf8');
 const html=read('index.html'),app=read('app.js'),vid=read('videoplayer.js');
 for(const id of ['vpChapters','vpChapterSelect','vpNativeAudioTrack','vpNativeSubtitleTrack','vpViewMode','vpPip','vpVideo'])assert.equal(html.split('id="'+id+'"').length,2);
 assert.ok(app.includes('source.dispatchEvent(new Event(\'change\',{bubbles:true}))'));
 assert.ok(vid.includes('quickControlState:()=>({epoch:generation'));
 for(const lang of ['el','en','fr','de','es','it','pt','ru','tr','pl','nl','sv','da','no','fi','cs','sk','hu','ro','uk'])assert.ok(Object.values(guide.videoToolsUi(lang)).every(s=>typeof s==='string'&&s.length));
});

test('subtitle workspace moves all existing subtitle routes without changing favorite identity',()=>{
 const rows=guide.list('en'),subs=rows.filter(r=>r.tab==='subtitles'&&r.target.startsWith('vpSub'));
 assert.equal(subs.length,11);assert.ok(subs.every(r=>r.target.startsWith('vpSub')&&guide.finderId(r)===r.target));
 assert.equal(new Set(rows.map(guide.finderId)).size,173);
 assert.deepEqual(guide.selectWorkspace({tab:'video',media:'video'},'subtitles'),{tab:'subtitles',media:'video'});
 assert.ok(guide.validWorkspace({tab:'subtitles',media:'player'}));
 assert.ok(guide.list('de','Untertitelzentrum').every(r=>r.tab==='subtitles'));
});
test('subtitle workspace contains the single original panel and polling follows its visibility',()=>{
 const fs=require('node:fs'),path=require('node:path');
 const read=name=>fs.readFileSync(path.join(__dirname,'../renderer',name),'utf8');
 const html=read('index.html'),app=read('app.js'),vid=read('videoplayer.js');
 const panel=html.slice(html.indexOf('id="tab-subtitles"'),html.indexOf('<!-- PHOTO TAB -->'));
 for(const id of ['vpSubTrack','vpSubEditor','vpSubOnline','vpSubBatchStart','vpSubSaveSrt']){
  assert.ok(panel.includes('id="'+id+'"'));assert.equal(html.split('id="'+id+'"').length,2);
 }
 assert.ok(app.includes("if(['video','subtitles'].includes(row.tab))await loadVideoPlayer();"));
 assert.ok(vid.includes("const batchVisible=()=>!document.hidden&&$('tab-subtitles').classList.contains('active')"));
});

test('photo gallery summary counts only approved rows and distinguishes filtered results',()=>{
 const P=require('../renderer/photolib'),rows=[{path:'a'},{path:'b'},{path:'c'},{path:'d'}],ratings=new Map([['a',5],['b',3],['c',9],['outside',5]]);
 assert.deepEqual(P.gallerySummary(rows,[rows[0]],ratings),{total:4,visible:1,rated:2,unrated:2,bins:[2,0,0,1,0,1]});
 assert.deepEqual(P.gallerySummary([],[],ratings),{total:0,visible:0,rated:0,unrated:0,bins:[0,0,0,0,0,0]});
 assert.equal(ratings.size,4);assert.equal(rows.length,4);
});
test('photo catalogue view is a local validated setting and all labels are localized',()=>{
 const B=require('../renderer/backup'),key='waveframe.photoGalleryView',map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
 assert.ok(B.persist(storage,key,'list'));assert.equal(B.readPreference(storage,key,'grid'),'list');
 assert.equal(B.persist(storage,key,'other'),false);assert.equal(Object.hasOwn(B.collect(storage),key),false);
 for(const lang of ['el','en','fr','de','es','it','pt','ru','tr','pl','nl','sv','da','no','fi','cs','sk','hu','ro','uk'])assert.ok(Object.values(guide.photoGalleryUi(lang)).every(s=>typeof s==='string'&&s.length));
});

test('unified conversion summary reads actual state without mutating jobs',()=>{
 const C=require('../renderer/convlib'),rows=[{id:'a',state:'done',pct:0},{id:'b',state:'work',pct:.42,name:'Current'},{id:'c',state:'failed'},{id:'d',state:'cancelled'},{id:'e',state:'wait'}],before=JSON.stringify(rows);
 assert.deepEqual(C.queueOverview(rows,true),{counts:{total:5,wait:1,work:1,done:1,failed:1,cancelled:1},busy:true,active:{name:'Current',percent:42}});
 assert.equal(JSON.stringify(rows),before);
 assert.equal(C.queueOverview([],true).active,null);
});
test('idle conversion reordering preserves original objects, completed state and input order on rejection',()=>{
 const C=require('../renderer/convlib'),rows=[{id:'a',state:'done'},{id:'b',state:'failed'},{id:'c',state:'wait'}];
 const moved=C.moveQueueItem(rows,'b',1);
 assert.deepEqual(moved.map(x=>x.id),['a','c','b']);assert.equal(moved[2],rows[1]);assert.equal(moved[0].state,'done');
 assert.deepEqual(rows.map(x=>x.id),['a','b','c']);
 assert.equal(C.moveQueueItem(rows,'a',-1),null);assert.equal(C.moveQueueItem(rows,'b',1,true),null);
 assert.equal(C.moveQueueItem([...rows,rows[1]],'b',1),null);
});
test('conversion dashboard labels and both canonical queue owners remain available',()=>{
 const fs=require('node:fs'),path=require('node:path');
 const read=name=>fs.readFileSync(path.join(__dirname,'../renderer',name),'utf8');
 for(const name of ['converter.js','video.js']){
  const source=read(name);assert.ok(source.includes('queueOverview:()=>C.queueOverview('));assert.ok(source.includes('C.moveQueueItem('));assert.ok(source.includes('C.createQueue(selected,'));
 }
 for(const lang of ['el','en','fr','de','es','it','pt','ru','tr','pl','nl','sv','da','no','fi','cs','sk','hu','ro','uk'])assert.ok(Object.values(guide.conversionCenterUi(lang)).every(s=>typeof s==='string'&&s.length));
});

test('adaptive layout modes retain legacy default and isolate panel preferences',()=>{
 const B=require('../renderer/backup'),map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
 for(const layout of ['default','classic','compact'])assert.ok(B.persist(storage,'waveframe.layout',layout));
 assert.equal(B.persist(storage,'waveframe.layout','invalid'),false);
 assert.equal(guide.layoutHeightKey('default'),'waveframe.playlistHeight');
 assert.ok(B.persist(storage,guide.layoutHeightKey('default'),'260'));
 assert.ok(B.persist(storage,guide.layoutHeightKey('classic'),'320'));
 assert.ok(B.persist(storage,guide.layoutHeightKey('compact'),'160'));
 assert.equal(B.readPreference(storage,guide.layoutHeightKey('default')),'260');
 assert.equal(B.readPreference(storage,guide.layoutHeightKey('classic')),'320');
 assert.equal(B.readPreference(storage,guide.layoutHeightKey('compact')),'160');
 assert.equal(B.persist(storage,guide.layoutHeightKey('compact'),'999'),false);
 assert.ok(B.persist(storage,guide.layoutContextKey('compact'),'0'));
 assert.equal(Object.hasOwn(B.collect(storage),guide.layoutHeightKey('compact')),false);
 assert.equal(Object.hasOwn(B.collect(storage),guide.layoutContextKey('compact')),false);
 assert.equal(B.collect(storage)['waveframe.playlistHeight'],'260');
});
test('adaptive layout labels exist for every locale',()=>{
 for(const lang of ['el','en','fr','de','es','it','pt','ru','tr','pl','nl','sv','da','no','fi','cs','sk','hu','ro','uk'])assert.ok(Object.values(guide.layoutUi(lang)).every(s=>typeof s==='string'&&s.length));
});

test('Signature Glass is independent of native material and uses conservative opaque fallback',()=>{
 const g=guide.visualTreatmentState,env={backdrop:true,transparency:true,forcedColors:false,restricted:false};
 assert.equal(g('standard',env),'standard');assert.equal(g('signatureglass',env),'glass');
 for(const patch of [{backdrop:false},{transparency:false},{forcedColors:true},{restricted:true}])assert.equal(g('signatureglass',{...env,...patch}),'solid');
 assert.equal(g('signatureglass',{}),'solid');
 const B=require('../renderer/backup'),key='waveframe.visualTreatment',map=new Map(),storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
 assert.ok(B.persist(storage,key,'signatureglass'));assert.ok(B.persist(storage,'waveframe.layout','compact'));
 assert.ok(B.persist(storage,'waveframe.skin','forest'));assert.ok(B.persist(storage,'waveframe.material','mica'));
 assert.equal(B.readPreference(storage,key),'signatureglass');assert.equal(B.persist(storage,key,'invalid'),false);
 assert.equal(Object.hasOwn(B.collect(storage),key),false);
});
test('conversion queue actions are grouped instead of occupying overlapping grid cells',()=>{
 for(const file of ['converter.js','video.js']){
  const source=fs.readFileSync(path.join(__dirname,'../renderer',file),'utf8');
  assert.ok(source.includes("const actions=h('div',{class:'conv-row-actions'})"));
  assert.ok(source.includes('if(actions.children.length)row.append(actions);'));
  assert.ok(source.includes("'data-queue-action':key"));
 }
});

test('Home restores a workspace without changing last media selection or finder identities',()=>{
 assert.deepEqual(guide.selectWorkspace({tab:'video',media:'video'},'home'),{tab:'home',media:'video'});
 assert.ok(guide.validWorkspace({tab:'home',media:'player'}));
 assert.deepEqual(guide.workspaceLinks('home','en').map(r=>r.target),['btnTogglePlaylist','vpChapters','convStart']);
 assert.equal(new Set(guide.list('en').map(guide.finderId)).size,173);
});
test('Home media projection bounds progress and never exposes non-image URL artwork',()=>{
 const m=guide.homeMediaModel({title:'Song',owner:'audio',playing:true,artist:'Artist',picture:'data:image/png;base64,abc'},{duration:60,position:30});
 assert.equal(m.percent,500);assert.equal(m.picture,'data:image/png;base64,abc');assert.equal(m.artist,'Artist');
 assert.equal(guide.homeMediaModel({title:'Video',owner:'video',picture:'data:image/png;base64,abc'},{duration:10,position:100}).percent,1000);
 assert.equal(guide.homeMediaModel({title:'Song',picture:'https://example.test/a.jpg'},{duration:0,position:12}).picture,'');
 assert.equal(guide.homeMediaModel({}, {duration:60,position:30}).percent,0);
});

test('R5 search additions preserve the entire baseline identity set and use localized actual labels',()=>{
 const baseline=["btnTogglePlaylist","metadataAuto","metadataManual","metadataOnline","metadataFingerprint","playlistFolder","playlistDuplicates","playlistSearch","metadataCover","metadataInferDisplay","btnVisPicker","btnSleep","vpPasteUrl","btnUrl","btnMic","crossfade","vpImportM3u","vpSavePl","btnTestTone","mixedQueueMode","mixedVolume","playlistGroupField","playlistSaveView","metadataUndo","vpOpenFolder","mixedQueuePanel","playlistExport","playlistLyrics","swMasterEnable","fxSoundNotice","btnExportApo","eqRack","btnSavePreset","swNormalize","fxPresence","swCompressor","tempo","audioEndpointInventory","bassBoost","btnResetFx","experimentalWorklet","tab:converter","convFormat","convFromPlaylist","convTrimStart","convNorm","convOut","vidPresets","vidOperation","vidGamma","vidCodec","vidSubtitle","vidAudioCodec","vidOut","convNativeDsp","convStart","vidStart","vidOnlineAnalyze","vidOnlineDownload","vidYoutubePreview","vidSpotifyPreview","vidOtherPreview","vidYoutubeMatch","vidYoutubeQueue","vidYoutubeCancel","vidSourceMetadata","vidUseOnlineTags","vidCoverPick","vpChapters","vpCopyFrame","vpViewMode","vpPip","vpReveal","vpExportM3u","vpSort","vpGoTime","vpPlaybackStats","vpGPlay","vpCodecs","vpGpuDiagnostics","vpNative","vpBookmark","vpGPic","vpFx","vpResourceDiagnostics","vpOpen","vpSnap","vpNativeDecode","vpAudioDelay","vpNativeAudioTrack","vpCloseMedia","vpABExport","vpSleepVideo","vpReconnect","vpSubPreferredLanguage","vpSubTrack","vpSubOnlineToggle","vpSubAudit","vpSubAutoSync","vpSubEmbeddedList","vpSubEditor","vpSubImportBeside","vpSubBatchStart","vpSubSaveSrt","vpSubSize","phLook","phCancelExport","phSave","phAuto","phSliders","phCrop","phHistMode","phUndo","phOpen","phResize","phCloseMedia","phClipOverlay","phRecipeCopy","phRecipeSaveNamed","phGalleryPick","ph_dehaze","ph_grain","phHslBand","phKeepDate","phZoom","tab:photo","phCollageHeading","depsPanel","btnBackupExport","btnShowTutorial","swNotifyUpdates","langTrack","skinGrid","bgGrid","swAutostart","swTrackNotif","btnOpenHelp","btnOpenFamily","layoutSeg","btnStyleSeg","accentColorPicker","hueModeSeg","btnBackupImport","btnMediaFlyout"],added=["homeNowTitle","homeQueueTitle","homeWorkspacesTitle","playlistLibraryView","playlistResizeHandle","enhancerViewMode","enhancerABTitle","enhancerSignalTitle","videoQuickTitle","subtitleCenterHeading","phGalleryView","phGalleryRatingDistribution","conversionCenterTitle","visualTreatmentSeg","workspaceContextToggle"];
 const rows=guide.list('en'),ids=rows.map(guide.finderId);
 assert.equal(ids.length,173);assert.equal(new Set(ids).size,173);
 for(const id of [...baseline,...added])assert.ok(ids.includes(id),id);
 for(const lang of ['el','en','fr','de','es','it','pt','ru','tr','pl','nl','sv','da','no','fi','cs','sk','hu','ro','uk']){
  const localized=guide.list(lang);
  for(const id of added){
   const row=localized.find(r=>r.target===id);assert.equal(row.titleLang,lang);assert.ok(row.title&&row.description);
   assert.ok(guide.list(lang,row.title).some(r=>r.target===id),id+' '+lang);
   assert.equal(row.descriptionLang,["homeNowTitle","homeQueueTitle","homeWorkspacesTitle","playlistLibraryView","playlistResizeHandle","enhancerViewMode","enhancerABTitle","enhancerSignalTitle","subtitleCenterHeading","videoQuickTitle","visualTreatmentSeg","workspaceContextToggle","conversionCenterTitle","phGalleryView","phGalleryRatingDistribution"].includes(id)?lang:lang==='el'?'el':'en');
  }
 }
 const oldPrefs={favorites:baseline,rememberRecent:false,recent:[]};
 assert.ok(guide.validFinderPreferences(oldPrefs));
 assert.ok(guide.validFinderPreferences(guide.changeFinderPreferences(oldPrefs,'favorite',added[0])));
});
test('Home has a localized finder scope with validated persistence',()=>{
 const B=require('../renderer/backup'),m=new Map(),storage={getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};
 assert.ok(B.persist(storage,'waveframe.featureGuideGroup','home'));
 assert.equal(B.readPreference(storage,'waveframe.featureGuideGroup'),'home');
 assert.equal(guide.list('en').filter(r=>r.tab==='home').length,4);
 assert.ok(guide.list('en').some(r=>r.tab==='home'&&r.target==='homeCatalogTitle'));
 assert.equal(guide.categoryLabel('home','de'),guide.homeUi('de').title);
});

test('scoped enhancer reset plans isolate effects from unrelated DSP and playback settings',()=>{
 const basic=guide.enhancerResetPlan('basic'),advanced=guide.enhancerResetPlan('advanced');
 assert.deepEqual(basic,[['bassBoost',0],['surround',0],['volBoost',0]]);
 assert.deepEqual(advanced,[['fxPresence',0],['fxBalance',0],['swCompressor',false],['fxCompressorMode','standard'],['swReverb',false],['fx_reverbAmount',100],['swExciter',false],['fx_exciterAmount',100]]);
 for(const id of ['tempo','swPreservePitch','swNormalize'])assert.equal(guide.enhancerResetPlan(id).length,1);
 for(const id of ['__proto__','constructor','volume','muted','masterEnabled','routeBypass','eqBands'])assert.deepEqual(guide.enhancerResetPlan(id),[]);
 basic[0][1]=99;assert.equal(guide.enhancerResetPlan('basic')[0][1],0);
 for(const lang of ['el','en','fr','de','es','it','pt','ru','tr','pl','nl','sv','da','no','fi','cs','sk','hu','ro','uk']){
  for(const id of ['btnResetEq','btnResetBasicFx','btnResetAdvancedFx']){
   const row=guide.list(lang).find(r=>r.target===id);assert.ok(row.title&&row.titleLang===lang);assert.ok(guide.list(lang,row.title).some(r=>r.target===id));
  }
 }
});

test('standalone subtitle editor is a localized non-action search destination',()=>{
 for(const lang of ['el','en','fr','de','es','it','pt','ru','tr','pl','nl','sv','da','no','fi','cs','sk','hu','ro','uk']){
  const labels=guide.subtitleDraftUi(lang),row=guide.list(lang).find(r=>r.target==='subtitleDraftHeading');
  assert.equal(row.title,labels.title);assert.equal(row.titleLang,lang);assert.ok(guide.list(lang,labels.title).some(r=>r.target===row.target));
 }
});


function exerciseSharedVisualizers(S){
 let saves=0,draws=0;
 const finite=(...args)=>{if(args.some(x=>typeof x==='number'&&!Number.isFinite(x)))throw Error('Nonfinite coordinate');draws++;};
 const gradient={addColorStop(offset,color){finite(offset);if(typeof color!=='string')throw Error('Invalid color');}};
 const ctx=new Proxy({save(){saves++;},restore(){if(--saves<0)throw Error('Restore underflow');},createLinearGradient(...args){finite(...args);return gradient;},createRadialGradient(...args){finite(...args);return gradient;},arc(x,y,r,...args){if(r<0)throw Error('Negative radius');finite(x,y,r,...args);}},{
  get(o,k){return k in o?o[k]:finite;},set(o,k,v){if(typeof v==='number'&&!Number.isFinite(v))throw Error('Invalid property '+String(k));o[k]=v;return true;}
 });
 const engine=S.create();let cases=0;
 for(const mode of S.modes)for(const [w,h,dpr] of [[320,180,1],[1440,900,2],[32,24,1],[128,96,4]])for(const n of [0,16,1024]){
  const freq=new Uint8Array(n).fill(200),wave=new Uint8Array(n).fill(128);
  if(!engine.draw(mode,ctx,w,h,freq,wave,['#111111','#ffffff'],dpr))throw Error(mode+' did not draw');
  if(saves!==0)throw Error('Unbalanced context');
  cases++;
 }
 engine.reset();
 if(engine.draw('constructor',ctx,100,100)||engine.draw('bars',ctx,1,1))throw Error('Invalid mode or size accepted');
 return {cases,draws};
}

test('shared Spectrum visualizer adapter preserves 20 pinned modes and exercises ten new original recipes',()=>{
 const S=require('../renderer/shared-visualizers');assert.equal(S.baselineModes.length,20);assert.equal(S.creativeAssets.length,10);assert.equal(S.modes.length,30);assert.equal(new Set(S.modes).size,30);assert.equal(exerciseSharedVisualizers(S).cases,360);
 const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
 const source=fs.readFileSync(path.join(__dirname,'../renderer/shared-visualizers.js'),'utf8').replace(/\r\n/g,'\n');
 const producer=source.slice(source.indexOf('// Canvas visualizers adapted'),source.indexOf('\n }\n const modes=') );
 const bytes=Buffer.from(producer);assert.equal(crypto.createHash('sha1').update('blob '+bytes.length+String.fromCharCode(0)).update(bytes).digest('hex'),'9e05523fc42bddfa35515481f5a53f6d66ff5637');
});

test('playlist docking preferences are isolated per layout and nonportable',()=>{
 const B=require('../renderer/backup'),m=new Map(),storage={getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)};
 for(const [layout,mode,width] of [['default','bottom','360'],['classic','left','420'],['compact','right','300']]){
  assert.ok(B.persist(storage,guide.playlistDockKey(layout),mode));
  assert.ok(B.persist(storage,guide.playlistDockWidthKey(layout),width));
 }
 assert.equal(B.readPreference(storage,guide.playlistDockKey('classic')),'left');
 assert.equal(B.readPreference(storage,guide.playlistDockWidthKey('classic')),'420');
 assert.equal(B.readPreference(storage,guide.playlistDockKey('compact')),'right');
 assert.equal(B.persist(storage,guide.playlistDockKey('default'),'float'),false);
 assert.equal(B.persist(storage,guide.playlistDockWidthKey('classic'),'999'),false);
 assert.equal(Object.keys(B.collect(storage)).some(k=>k.includes('playlistDock')),false);
 for(const lang of ['el','en','fr','de','es','it','pt','ru','tr','pl','nl','sv','da','no','fi','cs','sk','hu','ro','uk']){
  const labels=guide.playlistDockUi(lang),row=guide.list(lang).find(r=>r.target==='playlistDockMode');
  assert.equal(row.title,labels.title);assert.ok(guide.list(lang,labels.title).some(r=>r.target===row.target));
 }
});

test('installed printer search routes are localized and do not submit jobs',()=>{
 for(const lang of ["el","en","fr","de","es","it","pt","ru","tr","pl","nl","sv","da","no","fi","cs","sk","hu","ro","uk"]){
  const labels=guide.printerUi(lang);assert.ok(labels.title&&labels.confirm&&labels.submitted);
  for(const target of ['phPhotoPrinter','phCollagePrinter']){const row=guide.list(lang).find(r=>r.target===target);assert.ok(row.title.startsWith(labels.title));assert.ok(guide.list(lang,row.title).some(r=>r.target===target));}
 }
});

test('language carousel syncs its accessible pressed state and respects reduced motion',()=>{
 const source=fs.readFileSync(path.join(__dirname,'../renderer/app.js'),'utf8');
 const start=source.indexOf('function syncLangActiveCard()'),end=source.indexOf('let langPickTimeout',start);
 assert.ok(start>=0&&end>start);
 let selected='el',reduce=false;
 const cards=['el','en','de'].map(lang=>({dataset:{lang},pressed:null,active:false,classList:{toggle(_,v){cards.find(c=>c.dataset.lang===lang).active=v;}},setAttribute(_,v){this.pressed=v;}}));
 const run=new Function('langTrack','currentLang','window',source.slice(start,end)+';syncLangActiveCard();return languageScrollBehavior();');
 assert.equal(run({children:cards},selected,{matchMedia:()=>({matches:reduce})}),'smooth');
 assert.deepEqual(cards.map(c=>[c.active,c.pressed]),[[true,'true'],[false,'false'],[false,'false']]);
 selected='de';reduce=true;
 assert.equal(run({children:cards},selected,{matchMedia:()=>({matches:reduce})}),'auto');
 assert.deepEqual(cards.map(c=>[c.active,c.pressed]),[[false,'false'],[false,'false'],[true,'true']]);
 assert.match(source,/behavior: languageScrollBehavior\(\), inline: 'center'/);
 assert.equal((source.match(/scrollBy\(\{ left: (?:-160|160), behavior: languageScrollBehavior\(\)/g)||[]).length,2);
});

test('virtual copy labels and route exist in all twenty locales',()=>{for(const lang of ['el','en','fr','de','es','it','pt','ru','tr','pl','nl','sv','da','no','fi','cs','sk','hu','ro','uk']){const l=guide.virtualCopyUi(lang);assert.ok(Object.values(l).every(x=>typeof x==='string'&&x.length));assert.ok(guide.list(lang,l.title).some(x=>x.target==='phVirtualCopies'));}});

test('cross-media catalogue validates local cached rows and paginates filtered results',()=>{const rows=Array.from({length:82},(_,i)=>({relative:'Album/'+i+'.mp3',name:i+'.mp3',kind:'audio',size:10,modified:1})),snapshot={root:'Music',checked:1,complete:true,rows,delta:{added:82,changed:0,removed:0}};assert.ok(guide.validCatalogSnapshot(snapshot));assert.equal(guide.catalogPage(snapshot,'','audio',1).rows.length,40);assert.equal(guide.catalogPage(snapshot,'','photo',0).total,0);assert.equal(guide.catalogPage(snapshot,'ALBUM/1.mp3','all',0).total,1);assert.equal(guide.validCatalogSnapshot({...snapshot,rows:[{...rows[0],relative:'../x.mp3'}]}),false);assert.equal(guide.validCatalogSnapshot({...snapshot,rows:[rows[0],rows[0]]}),false);for(const lang of ['el','en','fr','de','es','it','pt','ru','tr','pl','nl','sv','da','no','fi','cs','sk','hu','ro','uk'])assert.ok(guide.list(lang,guide.catalogUi(lang).title).some(x=>x.target==='homeCatalogTitle'));});

test('timeline is a single localized route with three new labels',()=>{for(const lang of ['el','en','fr','de','es','it','pt','ru','tr','pl','nl','sv','da','no','fi','cs','sk','hu','ro','uk']){const ui=guide.timelineUi(lang);assert.equal(Object.keys(ui).length,3);assert.ok(Object.values(ui).every(v=>typeof v==='string'&&v));assert.ok(guide.list(lang,ui.title).some(x=>x.target==='vpTimeline'));}});

test('contact sheet selector has a localized finder route and hint in all locales',()=>{for(const lang of ['el','en','fr','de','es','it','pt','ru','tr','pl','nl','sv','da','no','fi','cs','sk','hu','ro','uk']){const ui=guide.contactSheetUi(lang);assert.ok(ui.title&&ui.hint);assert.ok(guide.list(lang,ui.title).some(x=>x.target==='phCollageLayout'));}});

test('stereo meter is a passive two-channel measurement branch and interpolation is bounded',()=>{
 const connections=[];const create=(kind)=>({kind,gain:{value:0},connect(target,index=0){connections.push([this,target,index]);}});
 const ctx={createGain:()=>create('gain'),createChannelSplitter:n=>{assert.equal(n,2);return create('split');},createAnalyser:()=>create('analyser')},source=create('source');
 const tap=guide.attachStereoMeter(ctx,source);assert.equal(tap.tap.gain.value,1);assert.equal(tap.tap.channelCount,2);assert.equal(tap.tap.channelInterpretation,'speakers');assert.equal(tap.left.fftSize,2048);assert.equal(tap.right.fftSize,2048);
 assert.deepEqual(connections,[[source,tap.tap,0],[tap.tap,tap.split,0],[tap.split,tap.left,0],[tap.split,tap.right,1]]);
 const silence=guide.interSampleEstimate(new Float32Array(32));assert.equal(silence.db,-Infinity);assert.equal(silence.over,false);
 const dc=guide.interSampleEstimate(new Float32Array(32).fill(.5));assert.ok(Math.abs(dc.db-20*Math.log10(.5))<1e-9);
 const samples=Float32Array.from({length:2048},(_,i)=>1.05*Math.sin(i*Math.PI/2+Math.PI/4)),before=Array.from(samples);
 assert.equal(guide.sampleMeter(samples).over,false);const estimated=guide.interSampleEstimate(samples);
 assert.ok(estimated.interpolated&&estimated.over&&Math.abs(estimated.db-20*Math.log10(1.05))<.15);assert.deepEqual(Array.from(samples),before);
 assert.equal(guide.interSampleEstimate([0,NaN]),null);assert.equal(guide.interSampleEstimate([]),null);assert.equal(guide.interSampleEstimate(new Float32Array(4097)),null);
 assert.equal(guide.interSampleEstimate([1]).interpolated,false);
 for(const lang of ['el','en','fr','de','es','it','pt','ru','tr','pl','nl','sv','da','no','fi','cs','sk','hu','ro','uk'])assert.ok(Object.values(guide.stereoMeterUi(lang)).every(x=>typeof x==='string'&&x.length));
});

test('device DSP profiles validate exact local identities and never persist route or playback state',()=>{
 const rows=guide.outputProfileCandidates([{kind:'audiooutput',deviceId:'default',label:'Default'},{kind:'audiooutput',deviceId:'communications',label:'Communications'},{kind:'audioinput',deviceId:'mic',label:'Mic'},{kind:'audiooutput',deviceId:'a',label:'Speakers'},{kind:'audiooutput',deviceId:'a',label:'Duplicate'},{kind:'audiooutput',deviceId:'b',label:''},{kind:'audiooutput',deviceId:'c',label:'Headphones'}]);
 assert.deepEqual(rows,[{id:'c',label:'Headphones'},{id:'a',label:'Speakers'}]);
 const state={eqBands:Array(10).fill(0),bassBoost:2,volumeBoost:1,presence:20,balance:-10,surround:30,compressorMode:'night',reverbAmount:50,exciterAmount:40,compressor:true,reverb:false,exciter:true,volume:.8,tempo:1.25,routeBypass:true,masterEnabled:false};
 const id='a'.repeat(64),next=guide.storeOutputProfile([],id,state);assert.ok(guide.validOutputProfiles(next));assert.equal(next[0].snapshot.bassBoost,2);assert.equal(Object.hasOwn(next[0].snapshot,'volume'),false);assert.equal(Object.hasOwn(next[0].snapshot,'routeBypass'),false);
 assert.equal(guide.storeOutputProfile(next,id,{...state,bassBoost:4}).length,1);assert.equal(guide.validOutputProfiles([...next,...next]),false);assert.equal(guide.validOutputProfiles([{...next[0],label:'Private'}]),false);assert.equal(guide.validOutputProfiles([{...next[0],snapshot:{...next[0].snapshot,volume:1}}]),false);assert.equal(guide.storeOutputProfile([],id,{...state,bassBoost:90}),null);
 const B=require('../renderer/backup'),m=new Map(),storage={getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)},key='waveframe.audio.outputProfiles';
 assert.ok(B.persist(storage,key,JSON.stringify(next)));assert.deepEqual(JSON.parse(B.readPreference(storage,key)),next);assert.equal(Object.hasOwn(B.collect(storage),key),false);assert.equal(B.persist(storage,key,JSON.stringify([{...next[0],key:'raw-device-id'}])),false);assert.ok(B.remove(storage,key));
 for(const lang of ['el','en','fr','de','es','it','pt','ru','tr','pl','nl','sv','da','no','fi','cs','sk','hu','ro','uk']){const ui=guide.deviceProfileUi(lang);assert.ok(Object.values(ui).every(x=>typeof x==='string'&&x.length));assert.ok(guide.list(lang,ui.title).some(x=>x.target==='enhancerDeviceProfiles'));}
});

test('A/B diagnostic attenuation targets lower measured loudness and estimated peak headroom',()=>{
 assert.deepEqual(guide.abAttenuationPlan({lufs:-20,peak:-5},{lufs:-14,peak:-2}),{target:-20,A:0,B:-6});
 assert.deepEqual(guide.abAttenuationPlan({lufs:-20,peak:1},{lufs:-21,peak:-5}),{target:-22,A:-2,B:-1});
 assert.equal(guide.abAttenuationPlan({lufs:-Infinity,peak:-Infinity},{lufs:-20,peak:-3}),null);
 assert.equal(guide.abAttenuationPlan({lufs:-20,peak:NaN},{lufs:-14,peak:-2}),null);
 for(const lang of ['el','en','fr','de','es','it','pt','ru','tr','pl','nl','sv','da','no','fi','cs','sk','hu','ro','uk'])assert.ok(Object.values(guide.abReferenceUi(lang)).every(x=>typeof x==='string'&&x.length));
});

test('ICC source status is bounded and localized without implying conversion',()=>{for(const lang of ['el','en','fr','de','es','it','pt','ru','tr','pl','nl','sv','da','no','fi','cs','sk','hu','ro','uk']){const ui=guide.photoProfileUi(lang);assert.ok(Object.values(ui).every(x=>typeof x==='string'&&x.length));const route=guide.list(lang,ui.title).find(x=>x.target==='phColorProfile');assert.ok(route);assert.equal(route.descriptionLang,lang);}const p={status:'embedded',space:'RGB',pcs:'XYZ',deviceClass:'mntr',version:'4.2',bytes:152,tags:1};assert.ok(guide.validPhotoProfile(p));assert.equal(guide.validPhotoProfile({...p,bytes:Infinity}),false);assert.equal(guide.validPhotoProfile({...p,raw:'private'}),false);assert.equal(guide.validPhotoProfile({status:'unknown',data:'private'}),false);for(const status of ['srgb','none','invalid','unknown'])assert.ok(guide.validPhotoProfile({status}));});

test('RGB proof controls use localized explicit non-printing scope in every locale',()=>{for(const lang of ['el','en','fr','de','es','it','pt','ru','tr','pl','nl','sv','da','no','fi','cs','sk','hu','ro','uk']){const ui=guide.rgbProofUi(lang);assert.equal(Object.keys(ui).length,10);assert.ok(Object.values(ui).every(v=>typeof v==='string'&&v));}});

test('new visualizer recipes have stable IDs, bounded palettes and distinct frame commands',()=>{
 const S=require('../renderer/shared-visualizers'),B=require('../renderer/backup'),frames=new Map();
 for(const a of S.creativeAssets){assert.equal(a.version,1);assert.equal(a.license,'MIT');assert.ok(a.palette.every(x=>/^#[0-9a-f]{6}$/i.test(x)));const m=new Map(),storage={getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};assert.ok(B.persist(storage,'waveframe.visMode',a.id));assert.equal(B.readPreference(storage,'waveframe.visMode'),a.id);
 const cmds=[],gradient={addColorStop(...v){cmds.push(['stop',...v]);}},ctx=new Proxy({createLinearGradient(){return gradient},createRadialGradient(){return gradient}},{get(o,k){return k in o?o[k]:(...v)=>cmds.push([k,...v]);},set(o,k,v){cmds.push([k,v]);return true;}});
 const e=S.create(),f=Uint8Array.from({length:1024},(_,i)=>Math.round(160+90*Math.sin(i/22))),t=Uint8Array.from({length:1024},(_,i)=>Math.round(128+75*Math.sin(i/19))),r=Uint8Array.from({length:1024},(_,i)=>Math.round(128+65*Math.cos(i/17)));
 assert.ok(e.draw(a.id,ctx,960,540,f,t,S.defaultPalette,1,[t,r]));assert.ok(cmds.length>15);assert.ok(cmds.length<15000);frames.set(a.id,JSON.stringify(cmds));}
 assert.equal(new Set(frames.values()).size,10);
});

test('visualizer picker previews are bounded, non-audible and reduced motion stops continuous visualizer rendering',()=>{
 const app=fs.readFileSync(path.join(__dirname,'..','renderer','app.js'),'utf8'),html=fs.readFileSync(path.join(__dirname,'..','renderer','index.html'),'utf8');
 const block=app.slice(app.indexOf('function renderVisualizerThumbnail('),app.indexOf("visPickerGrid.addEventListener('keydown'"));
 for(const fragment of ["c.width=192;c.height=108","frame<32","renderer.draw(mode","c.toDataURL('image/png')","renderer.reset();c.width=0;c.height=0","if(visPreviewFrame||!previewPickerVisible())return","visPreviewFrame=requestAnimationFrame","else stopVisualizerPreviews()","c.dataset.mode!=='none'"])assert.ok(block.includes(fragment),fragment);
 assert.ok(!block.includes('AudioContext')&&!block.includes('engine.analyser')&&!block.includes('getUserMedia'));
 assert.ok(html.includes('aria-describedby="visPreviewNote"'));
 assert.ok(app.includes('drawVis=vis&&(visualDirty||!visualMotionQuery.matches)'));assert.ok(app.includes('if(active&&(meter||(vis&&!visualMotionQuery.matches)))scheduleVisual()'));
});

test('shared renderer region API preserves the desktop host canvas and all modes',()=>{
 const S=require('../renderer/shared-visualizers'),f=new Uint8Array(512).fill(200),t=new Uint8Array(256).fill(128),r=new Uint8Array(256).fill(180);
 let saves=0,clears=0,translations=[],rectangles=[];
 const grad={addColorStop(){}},ctx=new Proxy({save(){saves++},restore(){saves--},clearRect(){clears++},translate(x,y){translations.push([x,y])},rect(x,y,w,h){rectangles.push([x,y,w,h])},createLinearGradient(){return grad},createRadialGradient(){return grad}},{get(o,k){return k in o?o[k]:()=>{};},set(o,k,v){o[k]=v;return true;}});
 const e=S.create();for(const mode of S.modes){translations=[];rectangles=[];assert.ok(e.drawRegion(mode,ctx,17,29,340,180,f,t,S.defaultPalette,[t,r]));assert.equal(saves,0);assert.deepEqual(translations[0],[17,29]);assert.deepEqual(rectangles[0],[17,29,340,180]);}
 assert.equal(clears,0);
 assert.equal(e.drawRegion('constructor',ctx,17,29,340,180,f,t),false);assert.equal(e.drawRegion('bars',ctx,Infinity,0,340,180,f,t),false);
});

test('all 14 new creative recipe labels and photo preview labels are available in 20 locales',()=>{assert.equal(guide.creativeRecipeIds.length,14);assert.equal(new Set(guide.creativeRecipeIds).size,14);for(const lang of ['el','en','fr','de','es','it','pt','ru','tr','pl','nl','sv','da','no','fi','cs','sk','hu','ro','uk'])for(const key of [...guide.creativeRecipeIds,'lookPreview','originalColor','selectedLook','lookNote'])assert.ok(guide.creativeRecipeLabel(key,lang));assert.equal(guide.creativeRecipeLabel('constructor','en'),null);});

test('creative inventory has exactly 24 unique production-owner recipes without counting baseline modes',()=>{
 const S=require('../renderer/shared-visualizers'),P=require('../renderer/photolib'),C=require('../renderer/collage'),V=require('../renderer/vidlib');
 const visualizers=S.creativeAssets.map(a=>a.id),recipes=[...Object.keys(P.CREATIVE_LOOKS),...Object.keys(C.CREATIVE_TEMPLATES),...Object.keys(V.CREATIVE_PRESETS)];
 assert.equal(visualizers.length,10);assert.equal(recipes.length,14);assert.deepEqual([...guide.creativeRecipeIds].sort(),recipes.sort());
 assert.equal(new Set([...visualizers,...recipes]).size,24);
 assert.ok(visualizers.every(id=>!S.baselineModes.includes(id)));
 assert.equal(Object.keys(V.PRESETS).length,12);
});


test('cinematic remasters preserve all existing mode IDs and fall back without WebGL2',()=>{
 const S=require('../renderer/shared-visualizers');
 assert.deepEqual(S.cinematicModes,['plasma','tunnel','kaleidoscope','cymaticPlate','spectralPrism','ferrofluid','sonicMechanism','bars','wave','waterfall','frequencyTerrain','circular','mirrorBars','dualWave','battery','particles','starfield','fireworks','rain','bubbles','spiral','ribbon','pulseRings','gridWave','vortex','sunburst','stereoConstellation','auroraRibbons','harmonicLattice','cinematicOrbit']);
 assert.ok(S.cinematicModes.slice(0,3).every(id=>S.baselineModes.includes(id))&&S.cinematicModes.slice(3,7).every(id=>S.creativeAssets.some(a=>a.id===id))&&S.cinematicModes.slice(7).every(id=>S.modes.includes(id)));
 assert.equal(S.modes.length,30);
 const e=S.create(),f=new Uint8Array(512).fill(200),t=new Uint8Array(256).fill(128);
 let depth=0;const grad={addColorStop(){}},ctx=new Proxy({save(){depth++;},restore(){depth--;},createRadialGradient(){return grad},createLinearGradient(){return grad}},{get(o,k){return k in o?o[k]:()=>{}},set(o,k,v){o[k]=v;return true;}});
 for(const mode of S.cinematicModes){assert.ok(e.drawRegion(mode,ctx,10,20,640,360,f,t));assert.deepEqual(e.status(),{mode,backend:'legacy-canvas'});assert.equal(depth,0);}
 e.reset();assert.deepEqual(e.status(),{mode:null,backend:'legacy-canvas'});
});


test('remastered existing modes have immutable four-color factory palettes, not new IDs',()=>{const S=require('../renderer/shared-visualizers');assert.deepEqual(Object.keys(S.cinematicPalettes),S.cinematicModes);for(const id of S.cinematicModes){const p=S.cinematicPalettes[id];assert.equal(p.length,4);assert.ok(Object.isFrozen(p));assert.ok(p.every(c=>/^#[0-9a-f]{6}$/.test(c)));}assert.equal(new Set(Object.values(S.cinematicPalettes).map(x=>x.join())).size,30);assert.equal(S.modes.length,30);});

test('four added physical-inspired modes keep short custom palettes and bounded CPU fallback',()=>{
 const S=require('../renderer/shared-visualizers'),f=new Uint8Array(512).fill(200),t=new Uint8Array(256).fill(128);
 for(const palette of [['#224466'],['#224466','#ffeeaa'],S.defaultPalette]){
  const engine=S.create();let depth=0,commands=0;
  const grad={addColorStop(offset,color){assert.ok(Number.isFinite(offset));assert.equal(typeof color,'string');assert.ok(!color.includes('undefined'));}};
  const ctx=new Proxy({save(){depth++;},restore(){depth--;},createLinearGradient(){return grad;},createRadialGradient(){return grad;}},{get(o,k){return k in o?o[k]:()=>{commands++;}},set(o,k,v){if(typeof v==='string')assert.ok(!v.includes('undefined'));return true;}});
  for(const id of ['cymaticPlate','spectralPrism','ferrofluid','sonicMechanism']){assert.ok(engine.drawRegion(id,ctx,10,20,192,108,f,t,palette));assert.equal(engine.status().backend,'legacy-canvas');assert.equal(depth,0);}
  engine.reset();assert.ok(commands>0&&commands<15000);
 }
});

test('shared GLSL uses portable identifiers and leaves fallback diagnostics bounded',()=>{
 const source=fs.readFileSync(path.join(__dirname,'../renderer/shared-visualizers.js'),'utf8'),shader=source.split('const shaderFragment='+String.fromCharCode(96))[1].split(String.fromCharCode(96)+';')[0];
 assert.ok(shader.includes('float spectralLevel=historySample(x,age)'));
 assert.ok(!/\b(?:float|int|vec[234]|bool)\s+sample\b/.test(shader));
 const S=require('../renderer/shared-visualizers'),r=S.create();
 assert.deepEqual(r.diagnostics(),{backend:'legacy-canvas',reason:null});
 assert.ok(Object.isFrozen(r.diagnostics()));
});


test('stereo raster uses paired observed samples only and clears old trace on missing stereo',()=>{
 const S=require('../renderer/shared-visualizers'),target=new Uint8Array(65536),l=Uint8Array.from({length:256},(_,i)=>Math.round(128+75*Math.sin(i/13))),r=Uint8Array.from({length:256},(_,i)=>Math.round(128+65*Math.cos(i/11)));
 assert.ok(S.rasterStereo([l,r],target));const paired=target.slice();assert.ok(paired.some(x=>x>0));
 assert.ok(S.rasterStereo([r,l],target));assert.notDeepEqual(target,paired);
 assert.equal(S.rasterStereo(null,target),false);assert.ok(target.every(x=>x===0));
 assert.equal(S.rasterStereo([l],target),false);assert.equal(S.rasterStereo([l,new Uint8Array(0)],target),false);
 assert.equal(S.rasterStereo([l,r],new Uint8Array(1)),false);
});

test('visualizer budgets native QHD/UHD without oversizing previews or exceeding hardware limits',()=>{
 const S=require('../renderer/shared-visualizers'),d=S.renderDimensions;
 assert.deepEqual(d(192,108,1,3),{width:192,height:108});
 assert.deepEqual(d(2560,1440,1,2),{width:2560,height:1440});
 assert.deepEqual(d(1920,1080,2,3),{width:3840,height:2160});
 assert.deepEqual(d(2160,3840,1,3),{width:2160,height:3840});
 assert.deepEqual(d(3840,2160,1,3,2048,2048),{width:2048,height:1152});
 assert.deepEqual(d(7680,4320,4,3),{width:3840,height:2160});
 assert.deepEqual(d(3840,2160,1,0),{width:1280,height:720});
 assert.equal(d(Infinity,720,1,3),null);assert.equal(d(0,720,1,3),null);
});
test('automatic visualizer budget has asymmetric hysteresis and deterministic reset',()=>{
 const S=require('../renderer/shared-visualizers'),b=S.createRenderBudget(3);
 for(let i=0;i<89;i++)b.observe(5,true);assert.equal(b.tier(),0);
 b.observe(5,true);assert.equal(b.tier(),1);
 for(let i=0;i<180;i++)b.observe(5,true);assert.equal(b.tier(),3);
 for(let i=0;i<2;i++)b.observe(40,true);assert.equal(b.tier(),3);
 b.observe(40,true);assert.equal(b.tier(),2);
 for(let i=0;i<300;i++)b.observe(5,false);assert.equal(b.tier(),2);
 b.reset();assert.equal(b.tier(),0);assert.equal(S.createRenderBudget(3,false).tier(),3);
 const r=S.create();assert.deepEqual(r.resolution(),{width:0,height:0,tier:0,ceiling:0});
});

test('temporal feedback is bounded to eight admitted existing mechanisms and FHD allocation',()=>{
 const S=require('../renderer/shared-visualizers');
 assert.equal(Object.keys(S.feedbackProfiles).length,8);
 assert.ok(Object.isFrozen(S.feedbackProfiles));
 for(const mode of Object.keys(S.feedbackProfiles)){assert.ok(S.modes.includes(mode));assert.ok(S.feedbackEligible(mode,1920,1080));assert.equal(S.feedbackEligible(mode,3840,2160),false);}
 for(const mode of ['bars','wave','stereoConstellation','waterfall','frequencyTerrain','pulseRings'])assert.equal(S.feedbackEligible(mode,640,360),false);
 assert.equal(S.feedbackEligible('plasma',-1,720),false);assert.equal(S.feedbackEligible('plasma',640.5,360),false);
 const r=S.create({feedback:true});assert.deepEqual(r.feedback(),{active:false,frames:0,width:0,height:0,bytes:0});r.setFeedbackAllowed(false);assert.equal(r.feedback().bytes,0);r.setFeedbackAllowed(true);r.reset();assert.equal(r.feedback().bytes,0);
});

test('Home and core playlist guidance is explicit in every locale without losing canonical routes',()=>{
 const ids=["homeNowTitle","homeQueueTitle","homeWorkspacesTitle","homeCatalogTitle","btnTogglePlaylist","playlistFolder","playlistDuplicates","playlistSearch","btnVisPicker","btnSleep"],langs=["fr","de","es","it","pt","ru","tr","pl","nl","sv","da","no","fi","cs","sk","hu","ro","uk"];
 for(const lang of langs){const rows=guide.list(lang);assert.equal(rows.length,173);for(const id of ids){const row=rows.find(x=>x.target===id),en=guide.list('en').find(x=>x.target===id);assert.equal(row.descriptionLang,lang);assert.equal(row.titleLang,lang);assert.notEqual(row.description,en.description);assert.ok(guide.list(lang,en.title).some(x=>x.target===id));}}
});

test('all Music workspace guide routes are explicitly translated across 20 locales',()=>{
 const langs=["el","en","fr","de","es","it","pt","ru","tr","pl","nl","sv","da","no","fi","cs","sk","hu","ro","uk"];
 for(const lang of langs){const rows=guide.list(lang).filter(x=>x.tab==='player');assert.equal(rows.length,31);for(const row of rows){assert.equal(row.descriptionLang,lang);assert.equal(row.titleLang,lang);const en=guide.list('en').find(x=>x.target===row.target);if(lang!=='en')assert.notEqual(row.description,en.description);assert.ok(guide.list(lang,en.title).some(x=>x.target===row.target));}}
});

test('all Enhancer guide routes are explicitly translated across 20 locales',()=>{
 const langs=["el","en","fr","de","es","it","pt","ru","tr","pl","nl","sv","da","no","fi","cs","sk","hu","ro","uk"];
 for(const lang of langs){const rows=guide.list(lang).filter(x=>x.tab==='enhance');assert.equal(rows.length,20);for(const row of rows){assert.equal(row.descriptionLang,lang);assert.equal(row.titleLang,lang);const en=guide.list('en').find(x=>x.target===row.target);if(lang!=='en')assert.notEqual(row.description,en.description);assert.ok(guide.list(lang,en.title).some(x=>x.target===row.target));}}
});

test('all Subtitle Center guide routes are explicitly translated across 20 locales',()=>{
 const langs=["el","en","fr","de","es","it","pt","ru","tr","pl","nl","sv","da","no","fi","cs","sk","hu","ro","uk"];
 for(const lang of langs){const rows=guide.list(lang).filter(x=>x.tab==='subtitles');assert.equal(rows.length,13);for(const row of rows){assert.equal(row.descriptionLang,lang);assert.equal(row.titleLang,lang);const en=guide.list('en').find(x=>x.target===row.target);if(lang!=='en')assert.notEqual(row.description,en.description);assert.ok(guide.list(lang,en.title).some(x=>x.target===row.target));}}
});

test('all Video workspace guide routes are explicitly translated across 20 locales',()=>{
 const langs=["el","en","fr","de","es","it","pt","ru","tr","pl","nl","sv","da","no","fi","cs","sk","hu","ro","uk"];
 for(const lang of langs){const rows=guide.list(lang).filter(x=>x.tab==='video');assert.equal(rows.length,28);for(const row of rows){assert.equal(row.descriptionLang,lang);assert.equal(row.titleLang,lang);const en=guide.list('en').find(x=>x.target===row.target);if(lang!=='en')assert.notEqual(row.description,en.description);assert.ok(guide.list(lang,en.title).some(x=>x.target===row.target));assert.ok(guide.list(lang,row.title).some(x=>x.target===row.target));}}
});

test('all Settings workspace guide routes are explicitly translated across 20 locales',()=>{
 const langs=["el","en","fr","de","es","it","pt","ru","tr","pl","nl","sv","da","no","fi","cs","sk","hu","ro","uk"];
 for(const lang of langs){const rows=guide.list(lang).filter(x=>x.tab==='settings');assert.equal(rows.length,19);for(const row of rows){assert.equal(row.descriptionLang,lang);assert.equal(row.titleLang,lang);const en=guide.list('en').find(x=>x.target===row.target);if(lang!=='en')assert.notEqual(row.description,en.description);assert.ok(guide.list(lang,en.title).some(x=>x.target===row.target));assert.ok(guide.list(lang,row.title).some(x=>x.target===row.target));}}
});

test('core converter guide is translated in all locales and tab-only navigation stays null',()=>{
 const langs=["el","en","fr","de","es","it","pt","ru","tr","pl","nl","sv","da","no","fi","cs","sk","hu","ro","uk"],ids=["tab:converter","convFormat","convFromPlaylist","convTrimStart","convNorm","convOut","vidPresets","vidOperation","vidGamma","vidCodec","vidSubtitle","vidAudioCodec","vidOut","convNativeDsp","convStart","vidStart"];
 const key=r=>r.target||'tab:'+r.tab;
 for(const lang of langs){const rows=guide.list(lang);assert.equal(rows.length,173);for(const id of ids){const row=rows.find(x=>key(x)===id),en=guide.list('en').find(x=>key(x)===id);assert.equal(row.descriptionLang,lang);assert.equal(row.titleLang,lang);if(lang!=='en')assert.notEqual(row.description,en.description);assert.ok(guide.list(lang,en.title).some(x=>key(x)===id));assert.ok(guide.list(lang,row.title).some(x=>key(x)===id));}assert.equal(rows.find(x=>key(x)==='tab:converter').target,null);assert.equal(rows.find(x=>key(x)==='tab:photo').target,null);}
});

test('all Converter workspace guide routes are explicitly translated across 20 locales',()=>{
 const langs=["el","en","fr","de","es","it","pt","ru","tr","pl","nl","sv","da","no","fi","cs","sk","hu","ro","uk"],key=r=>r.target||'tab:'+r.tab;
 for(const lang of langs){const rows=guide.list(lang).filter(x=>x.tab==='converter');assert.equal(rows.length,28);for(const row of rows){assert.equal(row.descriptionLang,lang);assert.equal(row.titleLang,lang);const en=guide.list('en').find(x=>key(x)===key(row));if(lang!=='en')assert.notEqual(row.description,en.description);assert.ok(guide.list(lang,en.title).some(x=>key(x)===key(row)));assert.ok(guide.list(lang,row.title).some(x=>key(x)===key(row)));}}
});

test('core non-destructive Photo guide is translated in all locales',()=>{
 const langs=["el","en","fr","de","es","it","pt","ru","tr","pl","nl","sv","da","no","fi","cs","sk","hu","ro","uk"],ids=["phLook","phCancelExport","phSave","phAuto","phSliders","phCrop","phHistMode","phUndo","phOpen","phResize","phCloseMedia","phClipOverlay","phRecipeCopy","phRecipeSaveNamed"];
 for(const lang of langs){const rows=guide.list(lang);assert.equal(rows.length,173);for(const id of ids){const row=rows.find(x=>x.target===id),en=guide.list('en').find(x=>x.target===id);assert.equal(row.descriptionLang,lang);assert.equal(row.titleLang,lang);if(lang!=='en')assert.notEqual(row.description,en.description);assert.ok(guide.list(lang,en.title).some(x=>x.target===id));assert.ok(guide.list(lang,row.title).some(x=>x.target===id));}}
});

test('advanced Photo and Collage guide is translated in all locales',()=>{
 const langs=["el","en","fr","de","es","it","pt","ru","tr","pl","nl","sv","da","no","fi","cs","sk","hu","ro","uk"],ids=["ph_dehaze","ph_grain","phHslBand","phKeepDate","phZoom","tab:photo","phGalleryView","phGalleryRatingDistribution","phPhotoPrinter","phCollagePrinter","phPhotoPrintPreview","phVirtualCopies","phCollageLayout","phCollageHeading"],key=r=>r.target||'tab:'+r.tab;
 for(const lang of langs){const rows=guide.list(lang);assert.equal(rows.length,173);for(const id of ids){const row=rows.find(x=>key(x)===id),en=guide.list('en').find(x=>key(x)===id);assert.equal(row.descriptionLang,lang);assert.equal(row.titleLang,lang);if(lang!=='en')assert.notEqual(row.description,en.description);assert.ok(guide.list(lang,en.title).some(x=>key(x)===id));assert.ok(guide.list(lang,row.title).some(x=>key(x)===id));}assert.equal(rows.find(x=>key(x)==='tab:photo').target,null);}
});

test('complete guide has 173 explicit titles and descriptions in every supported locale',()=>{
 const langs=["el","en","fr","de","es","it","pt","ru","tr","pl","nl","sv","da","no","fi","cs","sk","hu","ro","uk"],key=r=>r.target||'tab:'+r.tab;
 const expected=guide.list('en').map(key),counts={home:4,player:31,enhance:20,converter:28,video:28,subtitles:13,photo:30,settings:19};
 for(const lang of langs){const rows=guide.list(lang);assert.equal(rows.length,173);assert.equal(new Set(rows.map(key)).size,173);assert.deepEqual(rows.map(key),expected);for(const [tab,n] of Object.entries(counts))assert.equal(rows.filter(r=>r.tab===tab).length,n);for(const row of rows){assert.equal(row.descriptionLang,lang);assert.equal(row.titleLang,lang);assert.ok(row.title.trim()&&row.description.trim());assert.ok(guide.list(lang,row.title).some(x=>key(x)===key(row)));}const gallery=rows.find(x=>x.target==='phGalleryPick');if(lang!=='el'&&lang!=='en'){for(const token of ["TIFF/TIF","FFmpeg","16 MP / 64 MiB","8 MP / 8 MiB","RAW/ICC","96","0–5","3","JPEG/PNG","WebP/BMP/GIF","AVIF","A4/A5/Letter/4×6"])assert.ok(gallery.description.includes(token),lang+' '+token);assert.ok(gallery.description.length>900);}}
});

test('finder folds Turkish I, German sharp s, Polish l and Nordic o consistently',()=>{
 for(const [lang,query,id] of [["tr","KIRPMA VE GEOMETRI","phCrop"],["tr","ALTYAZI MERKEZİ","subtitleCenterHeading"],["de","Video schliessen","vpCloseMedia"],["pl","GLOSNOSC I WYCISZENIE","mixedVolume"],["no","SOK I MUSIKKLISTEN","playlistSearch"]])assert.equal(guide.rankedList(lang,query)[0].target,id,lang+' '+query);
 const f=guide.highlightParts;
 for(const [source,query] of [['Kırpma','KIRPMA'],['schließen','SCHLIESSEN'],['Głośność','GLOSNOSC'],['Søk','SOK'],['œuvre','OEUVRE'],['Æ','AE']])assert.deepEqual(f(source,query),[{text:source,match:true}]);
 assert.deepEqual(f('Straße','s'),[{text:'S',match:true},{text:'tra',match:false},{text:'ß',match:true},{text:'e',match:false}]);
 assert.equal(f('Kırpma ve geometri','KIRPMA').map(p=>p.text).join(''),'Kırpma ve geometri');
});
test('catalogue folded search returns original distinct filenames without changing stored identity',()=>{
 const rows=[{relative:'Album/Straße.mp3',name:'Straße.mp3',kind:'audio',size:10,modified:1},{relative:'Album/Strasse.mp3',name:'Strasse.mp3',kind:'audio',size:10,modified:1}],snapshot={root:'Music',checked:1,complete:true,rows,delta:{added:2,changed:0,removed:0}};
 const before=JSON.stringify(snapshot);assert.ok(guide.validCatalogSnapshot(snapshot));assert.deepEqual(guide.catalogPage(snapshot,'STRASSE','all',0).rows,rows);assert.equal(JSON.stringify(snapshot),before);
});

test('media keyboard policy suppresses one-shot repeat without consuming text entry or other workspaces',()=>{
 const f=guide.mediaShortcutIntent,plain={closest:()=>null};
 for(const owner of ['player','video']){
  for(const key of [' ','m','M','n','P']){assert.equal(f({key,target:plain},owner,owner),'dispatch');assert.equal(f({key,repeat:true,target:plain},owner,owner),'suppress');}
  for(const key of ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'])assert.equal(f({key,repeat:true,shiftKey:true,target:plain},owner,owner),'dispatch');
  for(const prop of ['defaultPrevented','ctrlKey','altKey','metaKey','isComposing'])assert.equal(f({key:'m',[prop]:true,target:plain},owner,owner),'ignore');
  assert.equal(f({key:'m',keyCode:229},owner,owner),'ignore');assert.equal(f({key:'m'},owner,owner,true),'ignore');assert.equal(f({key:'m'},'settings',owner),'ignore');assert.equal(f({key:'m'},owner==='player'?'video':'player',owner),'ignore');assert.equal(f({key:'x',repeat:true},owner,owner),'ignore');
  assert.equal(f({key:'m',target:{isContentEditable:true}},owner,owner),'ignore');assert.equal(f({key:'m',target:{closest:s=>s.includes('[contenteditable]:not([contenteditable="false"])')?{}:null}},owner,owner),'ignore');assert.equal(f({key:'m',target:{closest:s=>s.includes('[role="textbox"]')?{}:null}},owner,owner),'ignore');
 }
 for(const key of ['f','s','b','l','.',',','Home','End']){assert.equal(f({key},'video','video'),'dispatch');assert.equal(f({key,repeat:true},'video','video'),'suppress');assert.equal(f({key},'player','player'),'ignore');}
});
test('both actual media handlers share policy and suppress repeat before their action paths',()=>{
 const app=fs.readFileSync(path.join(__dirname,'../renderer/app.js'),'utf8'),video=fs.readFileSync(path.join(__dirname,'../renderer/videoplayer.js'),'utf8');
 assert.match(app,/mediaShortcutIntent\(e,mediaShortcutTab\(\),'player'[\s\S]{0,250}intent==='suppress'\)return;[\s\S]{0,60}switch \(OpsisFeatureGuide\.mediaShortcutKey\(e,'player',bindings\)\)/);
 assert.match(video,/mediaShortcutIntent\(e,mediaShortcutTab\(\),'video'[\s\S]{0,250}intent==='suppress'\)\{e.preventDefault\(\);return;\}[\s\S]{0,100}mediaShortcutKey\(e,'video',bindings\);[\s\S]{0,60}if\(handoff\)/);
 assert.ok(app.includes('music mute keyboard press acts once')&&app.includes('video mute keyboard press acts once'));
});

test('layout media shortcuts are complete collision-free bounded maps with stable defaults',()=>{
 const g=guide,d=g.defaultMediaShortcuts(),ids=Object.keys(g.mediaShortcutActions);assert.equal(ids.length,16);assert.ok(g.validMediaShortcuts(d));assert.deepEqual(d,g.mediaShortcutActions);assert.notEqual(d,g.defaultMediaShortcuts());
 for(const layout of ['default','classic','compact'])assert.equal(g.mediaShortcutsKey(layout),'waveframe.mediaShortcuts.'+layout);
 assert.equal(g.mediaShortcutsKey('unknown'),null);
 for(const invalid of [null,[],{}, {...d,extra:'q'},{...d,mute:'n'},{...d,mute:'Q'},{...d,mute:'Escape'},{...d,mute:'Ctrl+q'},{...d,mute:'F1'},{...d,mute:1}])assert.equal(g.validMediaShortcuts(invalid),false);
 for(const id of ids){assert.equal(g.updateMediaShortcut(d,id,'Escape'),null);assert.deepEqual(g.updateMediaShortcut(d,id,d[id]),d);}
 assert.equal(g.updateMediaShortcut(d,'__proto__','q'),null);assert.equal(g.updateMediaShortcut(d,'mute','n'),null);
 const custom=g.updateMediaShortcut(d,'mute','q');assert.equal(d.mute,'m');assert.equal(custom.mute,'q');assert.ok(g.validMediaShortcuts(custom));
 for(const owner of ['player','video']){assert.equal(g.mediaShortcutKey({key:'Q'},owner,custom),'m');assert.equal(g.mediaShortcutKey({key:'m'},owner,custom),null);assert.equal(g.mediaShortcutIntent({key:'q',repeat:true},owner,owner,false,custom),'suppress');assert.equal(g.mediaShortcutIntent({key:'q',ctrlKey:true},owner,owner,false,custom),'ignore');assert.equal(g.mediaShortcutIntent({key:'q',isComposing:true},owner,owner,false,custom),'ignore');}
 const seek=g.updateMediaShortcut(custom,'seekForward','r');assert.equal(g.mediaShortcutIntent({key:'r',repeat:true},'video','video',false,seek),'dispatch');assert.equal(g.mediaShortcutKey({key:'r'},'video',seek),'ArrowRight');assert.equal(g.mediaShortcutKey({key:'ArrowRight'},'video',seek),null);
 assert.equal(g.mediaShortcutKey({key:'f'},'player',d),null);assert.equal(g.mediaShortcutKey({key:'f'},'video',d),'f');assert.equal(g.mediaShortcutKey({key:'m'},'player',{}),'m');
 for(const lang of ['el','en','fr','de','es','it','pt','ru','tr','pl','nl','sv','da','no','fi','cs','sk','hu','ro','uk']){const ui=g.mediaShortcutUi(lang);assert.ok(Object.values(ui).every(v=>typeof v==='string'&&v.trim()));if(lang!=='en')assert.notEqual(ui.title,g.mediaShortcutUi('en').title);assert.equal(g.rankedList(lang,ui.title)[0].target,'layoutSeg');}
});
test('shortcut layout backup includes validated maps and rejects collisions without changing existing values',()=>{
 const backup=require('../renderer/backup'),data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
 const d=guide.defaultMediaShortcuts(),custom=guide.updateMediaShortcut(d,'mute','q'),key=guide.mediaShortcutsKey('default'),other=guide.mediaShortcutsKey('classic'),raw=JSON.stringify(custom);
 assert.ok(backup.persist(storage,key,raw));assert.ok(backup.persist(storage,other,JSON.stringify(d)));assert.equal(backup.collect(storage)[key],raw);assert.equal(backup.readPreference(storage,key),raw);assert.equal(JSON.parse(backup.readPreference(storage,other)).mute,'m');
 assert.equal(backup.persist(storage,key,JSON.stringify({...d,mute:'n'})),false);assert.equal(backup.readPreference(storage,key),raw);assert.equal(backup.sanitize({[key]:'{}'}),null);assert.deepEqual(backup.sanitize({[key]:raw}),{[key]:raw});assert.ok(backup.restore(storage,{[other]:raw}));assert.equal(JSON.parse(backup.readPreference(storage,other)).mute,'q');
});

test('expanded library collections use real tag fields, preserve unknowns and match keyboard aliases',()=>{
 const rows=[{name:'One',year:1999,albumartist:'Various Artists',composer:'Głośność',lyricist:'Kırpma',path:'C:/a.mp3'},{name:'Two',year:'1999',albumartist:'various artists',composer:'Głośność',path:'C:/b.mp3'},{name:'Three',year:'2020',albumartist:'Other'},{name:'Four',year:'0000'},{name:'Five',year:20200}],original=JSON.stringify(rows);
 assert.deepEqual(guide.musicGroups(rows,'year'),[{key:'g:1999',label:'1999',count:2},{key:'g:2020',label:'2020',count:1},{key:'unknown',label:'',count:2}]);
 assert.equal(guide.musicGroups(rows,'albumartist').find(v=>v.key==='g:various artists').count,2);assert.equal(guide.musicGroups(rows,'composer').find(v=>v.key==='g:głośność').count,2);assert.equal(guide.musicGroups(rows,'lyricist').find(v=>v.key==='g:kırpma').count,1);
 assert.equal(guide.trackMatches(rows[0],'GLOSNOSC KIRPMA 1999'),true);assert.equal(guide.trackMatches(rows[1],'KIRPMA'),false);
 assert.equal(guide.trackMatches({name:'Other',title:'Straße'},'STRASSE'),true);assert.equal(JSON.stringify(rows),original);
 const rule={name:'Nineties',query:'',field:'year',group:'g:1999',duplicates:false};assert.ok(guide.validMusicViews([rule]));assert.deepEqual(rows.filter(v=>guide.musicViewMatches(rule,v)),rows.slice(0,2));
 for(const group of ['g:0000','g:19990','g:invalid'])assert.equal(guide.validMusicViews([{...rule,group}]),false);
});
test('editing a saved collection replaces its exact rule atomically and respects backup validation',()=>{
 const B=require('../renderer/backup'),a={name:'Old',query:'',field:'year',group:'g:1999',duplicates:false},b={name:'Other',query:'other',field:'',group:'',duplicates:false},c={...a,name:'New',field:'albumartist',group:'g:various artists'},rows=[a,b],before=JSON.stringify(rows);
 assert.deepEqual(guide.replaceMusicView(rows,a,c),[c,b]);assert.equal(guide.replaceMusicView(rows,{...a},c),null);assert.equal(guide.replaceMusicView(rows,a,{...c,name:'other'}),null);assert.equal(guide.replaceMusicView(rows,a,{...c,field:'saved'}),null);assert.equal(JSON.stringify(rows),before);
 const next=guide.replaceMusicView(rows,a,c);assert.deepEqual(B.sanitize({'waveframe.musicViews':JSON.stringify(next)}),{'waveframe.musicViews':JSON.stringify(next)});
 for(const lang of ['el','en','fr','de','es','it','pt','ru','tr','pl','nl','sv','da','no','fi','cs','sk','hu','ro','uk'])assert.equal(guide.rankedList(lang,guide.musicViewEditLabel(lang))[0].target,'playlistGroupField');
});

test('advanced music views combine metadata, history, duplicates and query with ALL or ANY without mutating tracks',()=>{
 const H=require('../renderer/play-history'),history=new Map(),now=123456;
 const rows=[{name:'Alpha',year:1999,genre:'Rock',path:'C:/a.mp3'},{name:'Beta',year:1999,genre:'Jazz',path:'C:/b.mp3'},{name:'Alpha',year:2020,genre:'Rock',path:'C:/a.mp3'},{name:'Gamma',genre:'Jazz',path:'C:/c.mp3'}],before=JSON.stringify(rows);
 H.record(history,guide.musicPathKey(rows[0].path),now);
 const duplicates=guide.duplicateMusicPaths(rows),a={name:'Rock 1999',mode:'all',rules:[{field:'year',value:'g:1999'},{field:'genre',value:'g:rock'}]};
 const matching=view=>rows.filter(r=>guide.musicViewMatches(view,r,duplicates,history,now));
 assert.deepEqual(matching(a),[rows[0]]);assert.deepEqual(matching({...a,mode:'any'}),rows.slice(0,3));
 const b={name:'Listened alpha',mode:'all',rules:[{field:'query',value:'alpha'},{field:'history',value:'recent'},{field:'duplicates',value:'yes'}]};
 assert.deepEqual(matching(b),[rows[0],rows[2]]);assert.equal(guide.musicViewNeedsDuplicates(b),true);
 assert.deepEqual(matching({mode:'all',rules:[{field:'duplicates',value:'no'}]}),[rows[1],rows[3]]);
 assert.equal(guide.musicViewNeedsDuplicates(a),false);assert.equal(JSON.stringify(rows),before);
 const predicate=guide.musicViewMatcher(a,duplicates,history,now);const original=a.rules[0].value;a.rules[0].value='g:2020';assert.deepEqual(rows.filter(predicate),[rows[0]]);a.rules[0].value=original;
 assert.equal(guide.musicViewMatches({mode:'all',rules:null},rows[0]),false);
 assert.ok(guide.validMusicViews([a,b]));
});
test('advanced music view validation preserves old shape, rejects malformed rules and round trips backups',()=>{
 const B=require('../renderer/backup'),old={name:'Old',query:'alpha',field:'year',group:'g:1999',duplicates:true};
 const draft=guide.musicViewRuleSet(old),next={name:'New',...draft},rows=[old,next];
 assert.deepEqual(draft,{mode:'all',rules:[{field:'query',value:'alpha'},{field:'year',value:'g:1999'},{field:'duplicates',value:'yes'}]});
 assert.ok(guide.validMusicViews(rows));assert.deepEqual(B.sanitize({'waveframe.musicViews':JSON.stringify(rows)}),{'waveframe.musicViews':JSON.stringify(rows)});
 assert.equal(guide.validMusicViews([old,{...next,name:'old'}]),false);
 for(const bad of [{mode:'bad',rules:draft.rules},{mode:'all',rules:[]},{mode:'any',rules:Array.from({length:7},(_,i)=>({field:'query',value:String(i)}))},{mode:'all',rules:[draft.rules[0],draft.rules[0]]},{mode:'all',rules:[{field:'year',value:'g:0000'}]},{mode:'all',rules:[{field:'history',value:'today'}]},{mode:'all',rules:[{field:'query',value:' '} ]},{mode:'all',rules:[{field:'folder',value:'../bad'}]},{mode:'all',rules:[{field:'duplicates',value:'true'}]},{mode:'all',rules:[{field:'query',value:'x',extra:1}]}]){
  assert.equal(guide.validMusicRuleSet(bad),false);assert.equal(guide.validMusicViews([{name:'Bad',...bad}]),false);assert.equal(guide.musicViewMatches(bad,{name:'alpha'}),false);assert.equal(B.sanitize({'waveframe.musicViews':JSON.stringify([{name:'Bad',...bad}])}),null);
 }
 const copy=guide.musicViewRuleSet(next);copy.rules[0].value='beta';assert.equal(next.rules[0].value,'alpha');
 assert.deepEqual(guide.replaceMusicView([old],old,next),[next]);assert.equal(guide.replaceMusicView([old],{...old},next),null);
 for(const lang of ['el','en','fr','de','es','it','pt','ru','tr','pl','nl','sv','da','no','fi','cs','sk','hu','ro','uk']){assert.ok(Object.values(guide.musicRuleUi(lang)).every(v=>typeof v==='string'&&v.trim()));assert.equal(guide.rankedList(lang,guide.musicRuleUi(lang).title)[0].target,'playlistGroupField');}
});

test('catalogue music synchronization is opt-in, append-only, bounded and root-local',async()=>{
 const row=(name,kind='audio')=>({relative:name,name,kind,size:10,modified:1}),state=(rev,rows,extra={})=>({attached:true,watching:true,busy:false,rootEpoch:1,revision:rev,snapshot:{root:'Music',checked:rev,complete:true,rows},...extra});
 const a=row('a.mp3'),b=row('b.wav'),photo=row('cover.jpg','photo'),unsupported=row('track.aac'),opened=[],appended=[];
 const c=guide.createCatalogMusicSync({open:async(rev,relative)=>{opened.push([rev,relative]);return {kind:'audio',path:'C:/Music/'+relative};},append:paths=>{appended.push(...paths);return paths.length;}});
 c.receive(state(1,[a,photo,unsupported]));await c.whenIdle();assert.deepEqual(opened,[]);assert.ok(c.setEnabled(true));await c.whenIdle();assert.deepEqual(opened,[[1,'a.mp3']]);assert.deepEqual(appended,['C:/Music/a.mp3']);
 c.receive(state(2,[a,b,photo]));await c.whenIdle();assert.deepEqual(opened,[[1,'a.mp3'],[2,'b.wav']]);assert.equal(c.status().added,2);
 c.receive(state(3,[a]));await c.whenIdle();c.receive(state(4,[a,b]));await c.whenIdle();assert.equal(appended.length,2);
 c.setEnabled(false);c.receive(state(5,[a,b,row('c.flac')]));await c.whenIdle();assert.equal(appended.length,2);assert.ok(c.setEnabled(true));await c.whenIdle();assert.equal(appended.length,3);
 c.receive(state(6,[a],{rootEpoch:2}));await c.whenIdle();assert.equal(c.status().enabled,false);assert.equal(c.status().added,0);assert.equal(appended.length,3);
 assert.ok(c.setEnabled(true));await c.whenIdle();assert.equal(appended.length,4);c.receive(state(7,[a,b],{rootEpoch:2,watching:false}));await c.whenIdle();assert.equal(c.status().enabled,false);assert.equal(appended.length,4);
 const capped=guide.createCatalogMusicSync({limit:1,open:async(_rev,relative)=>({kind:'audio',path:'C:/Music/'+relative}),append:p=>p.length});capped.receive(state(1,[a,b]));assert.ok(capped.setEnabled(true));await capped.whenIdle();assert.equal(capped.status().added,1);assert.equal(capped.status().limited,true);assert.equal(capped.setEnabled(true),false);
});
test('catalogue music sync discards stale asynchronous admission and retries only on a fresh stable revision',async()=>{
 const row=(name)=>({relative:name,name,kind:'audio',size:10,modified:1}),state=(rev,rows,extra={})=>({attached:true,watching:true,busy:false,rootEpoch:1,revision:rev,snapshot:{root:'Music',checked:rev,complete:true,rows},...extra});
 let resolve,opened=0,appended=[];const a=row('a.wav'),b=row('b.wav');
 const c=guide.createCatalogMusicSync({open:async()=>{opened++;return new Promise(r=>{resolve=r;});},append:paths=>{appended.push(...paths);return paths.length;}});
 c.receive(state(1,[a]));assert.ok(c.setEnabled(true));await Promise.resolve();assert.equal(opened,1);
 c.receive(state(2,[b],{rootEpoch:2}));resolve({kind:'audio',path:'C:/old/a.wav'});await c.whenIdle();assert.deepEqual(appended,[]);assert.equal(c.status().enabled,false);
 c.receive({...state(3,[b],{rootEpoch:2}),snapshot:{root:'Music',checked:3,complete:false,rows:[b]}});assert.equal(c.setEnabled(true),false);
 c.receive(state(4,[b],{rootEpoch:2}));assert.ok(c.setEnabled(true));await Promise.resolve();c.setEnabled(false);resolve({kind:'audio',path:'C:/new/b.wav'});await c.whenIdle();assert.deepEqual(appended,[]);
 let attempts=0;const retry=guide.createCatalogMusicSync({open:async()=>{attempts++;return attempts===1?null:{kind:'audio',path:'C:/new/b.wav'};},append:p=>p.length});retry.receive(state(1,[b]));retry.setEnabled(true);await retry.whenIdle();assert.equal(attempts,1);assert.equal(retry.status().failed,1);
 retry.receive(state(1,[b]));await retry.whenIdle();assert.equal(attempts,1);retry.receive(state(2,[b],{busy:true}));await retry.whenIdle();assert.equal(attempts,1);retry.receive(state(2,[b]));await retry.whenIdle();assert.equal(attempts,2);assert.equal(retry.status().added,1);
 for(const lang of ['el','en','fr','de','es','it','pt','ru','tr','pl','nl','sv','da','no','fi','cs','sk','hu','ro','uk']){const ui=guide.catalogMusicUi(lang);assert.ok(Object.values(ui).every(v=>typeof v==='string'&&v.trim()));assert.ok(ui.counts.includes('{n}')&&ui.counts.includes('{p}'));}
});

test('watched music refreshes modified or restored paths without adding occurrences again',async()=>{
 const row=(name,modified=1,size=10)=>({relative:name,name,kind:'audio',modified,size});
 const state=(revision,rows,extra={})=>({attached:true,watching:true,busy:false,rootEpoch:1,revision,snapshot:{root:'Music',checked:revision,complete:true,rows},...extra});
 const added=[],refreshed=[],opened=[],a=row('a.wav'),b=row('b.wav');
 const sync=guide.createCatalogMusicSync({open:async(rev,relative)=>{opened.push([rev,relative]);return {kind:'audio',path:'C:/Music/'+relative};},append:paths=>{added.push(...paths);return paths.length;},refresh:paths=>{refreshed.push(...paths);return paths.length;}});
 sync.receive(state(1,[a,b]));sync.setEnabled(true);await sync.whenIdle();
 assert.equal(added.length,2);assert.equal(refreshed.length,0);
 sync.receive(state(2,[row('a.wav',2),b]));await sync.whenIdle();
 assert.deepEqual(refreshed,['C:/Music/a.wav']);assert.equal(added.length,2);assert.equal(sync.status().refreshed,1);
 sync.receive(state(3,[row('a.wav',2),b]));await sync.whenIdle();assert.equal(refreshed.length,1);
 sync.receive(state(4,[row('a.wav',2)]));await sync.whenIdle();
 sync.receive(state(5,[row('a.wav',2),b]));await sync.whenIdle();assert.deepEqual(refreshed,['C:/Music/a.wav','C:/Music/b.wav']);assert.equal(added.length,2);
 sync.setEnabled(false);sync.receive(state(6,[row('a.wav',2,20),b]));await sync.whenIdle();assert.equal(refreshed.length,2);
 sync.setEnabled(true);await sync.whenIdle();assert.equal(refreshed.length,3);
 sync.receive(state(7,[a],{rootEpoch:2}));await sync.whenIdle();assert.equal(sync.status().refreshed,0);assert.equal(sync.status().enabled,false);
});
test('watched music refresh discards stale admission and retries a failed callback on new revision',async()=>{
 const row=modified=>({relative:'a.wav',name:'a.wav',kind:'audio',size:10,modified});
 const state=(revision,modified,extra={})=>({attached:true,watching:true,busy:false,rootEpoch:1,revision,snapshot:{root:'Music',checked:revision,complete:true,rows:[row(modified)]},...extra});
 let resolve,delay=false,fail=false,added=0,refreshed=0,opened=0;
 const sync=guide.createCatalogMusicSync({open:async()=>{opened++;return delay?new Promise(r=>resolve=r):{kind:'audio',path:'C:/Music/a.wav'};},append:p=>{added+=p.length;return p.length;},refresh:p=>{if(fail)throw Error('fixture');refreshed+=p.length;return p.length;}});
 sync.receive(state(1,1));sync.setEnabled(true);await sync.whenIdle();assert.equal(added,1);
 delay=true;sync.receive(state(2,2));await Promise.resolve();assert.equal(typeof resolve,'function');
 sync.setEnabled(false);resolve({kind:'audio',path:'C:/Music/a.wav'});await sync.whenIdle();assert.equal(refreshed,0);
 delay=false;fail=true;sync.setEnabled(true);await sync.whenIdle();assert.equal(sync.status().failed,1);
 fail=false;sync.receive(state(3,2));await sync.whenIdle();assert.equal(refreshed,1);assert.equal(added,1);
 assert.equal(opened,4);
});

test('observed peak hold retains actual channel maxima, deepest limiter reduction and latched over-range until reset',()=>{
 const h=guide.createObservedPeakHold();
 assert.deepEqual(h.read(),{left:null,right:null,reduction:null,over:false});
 h.observe([guide.sampleMeter(new Float32Array([.25,-.25])),guide.sampleMeter(new Float32Array([.5,-.5]))],null,-3);
 const initial=h.read();assert.ok(Math.abs(initial.left-20*Math.log10(.25))<1e-6);assert.ok(Math.abs(initial.right-20*Math.log10(.5))<1e-6);assert.equal(initial.reduction,-3);assert.equal(initial.over,false);
 h.observe([guide.sampleMeter(new Float32Array([.125])),guide.sampleMeter(new Float32Array([.75]))],null,-7);
 assert.equal(h.read().left,initial.left);assert.ok(Math.abs(h.read().right-20*Math.log10(.75))<1e-6);assert.equal(h.read().reduction,-7);
 h.observe(null,[{interpolated:false,db:2},{interpolated:true,db:.1}],null);assert.equal(h.read().over,true);
 h.observe([{peakDb:-Infinity},{peakDb:NaN}],null,-1);assert.equal(h.read().over,true);assert.equal(h.read().reduction,-7);assert.equal(h.read().left,initial.left);
 const copy=h.read();copy.left=99;assert.equal(h.read().left,initial.left);
 h.reset();assert.deepEqual(h.read(),{left:null,right:null,reduction:null,over:false});
 h.observe([{peakDb:-Infinity},{peakDb:NaN}],[{interpolated:false,db:2}],5);assert.deepEqual(h.read(),{left:-Infinity,right:null,reduction:null,over:false});
 h.observe([{peakDb:0}],null,0);assert.equal(h.read().over,true);assert.equal(h.read().reduction,0);
});
test('observed peak hold labels cover all locales and distinguish sampled windows from continuous recording',()=>{
 for(const lang of ['el','en','fr','de','es','it','pt','ru','tr','pl','nl','sv','da','no','fi','cs','sk','hu','ro','uk']){
  const ui=guide.observedPeakUi(lang);assert.ok(ui.title.length>0&&ui.note.length>20);
 }
 assert.match(guide.observedPeakUi('en').note,/Not continuous/);
 assert.deepEqual(guide.observedPeakUi('unknown'),guide.observedPeakUi('en'));
});


test('A/B reference picker localizes visible choice and synthetic state in every supported language',()=>{
 const langs=['el','en','fr','de','es','it','pt','ru','tr','pl','nl','sv','da','no','fi','cs','sk','hu','ro','uk'];
 const picks=new Set(),states=new Set();
 for(const lang of langs){const ui=guide.abSourceUi(lang);assert.equal(Object.keys(ui).length,6);assert.ok(Object.values(ui).every(v=>typeof v==='string'&&v.trim().length));assert.ok(ui.pick.includes('WAV'));picks.add(ui.pick);states.add(ui.synthetic);}
 assert.equal(picks.size,20);assert.equal(states.size,20);assert.deepEqual(guide.abSourceUi('unknown'),guide.abSourceUi('en'));
 const html=fs.readFileSync(path.join(__dirname,'..','renderer','index.html'),'utf8'),app=fs.readFileSync(path.join(__dirname,'..','renderer','app.js'),'utf8');
 assert.match(html,/<input type="file" id="enhancerABFile"[^>]+ hidden>/);
 assert.match(html,/<button type="button"[^>]+id="enhancerABFilePick"/);
 assert.match(html,/<output id="enhancerABFileName"[^>]+aria-live="polite"/);
 assert.ok(app.includes("if(!abMeasureBusy)document.getElementById('enhancerABFile').click()"));
 assert.ok(app.includes("abReferenceFile?abReferenceFile.name:source.synthetic"));
 assert.ok(app.includes("if($('FileName').textContent!==fileName)$('FileName').textContent=fileName"));
});

test('catalogue folder views and file-evidence ordering compose with search and kind without mutating the snapshot',()=>{
 const row=(relative,kind,size,modified)=>({relative,name:relative.split('/').at(-1),kind,size,modified});
 const rows=[row('a.wav','audio',50,2),row('Album/b.wav','audio',500,3),row('Album/c.png','photo',80,8),row('Album/Sub/d.mp4','video',1000,7),row('Album/e.wav','audio',500,3)];
 const snapshot={root:'Media',checked:10,complete:true,rows};
 const before=JSON.stringify(snapshot);
 assert.deepEqual(guide.catalogFolders(snapshot),['.','Album','Album/Sub']);
 assert.deepEqual(guide.catalogPage(snapshot,'','all',0,{folder:'.'}).rows,[rows[0]]);
 assert.deepEqual(guide.catalogPage(snapshot,'','audio',0,{folder:'Album',order:'largest'}).rows,[rows[1],rows[4]]);
 assert.deepEqual(guide.catalogPage(snapshot,'','all',0,{order:'recent'}).rows,[rows[2],rows[3],rows[1],rows[4],rows[0]]);
 assert.deepEqual(guide.catalogPage(snapshot,'','all',0,{order:'largest'}).rows,[rows[3],rows[1],rows[4],rows[2],rows[0]]);
 assert.equal(guide.catalogPage(snapshot,'c.png','all',0,{folder:'Album'}).total,1);
 assert.equal(guide.catalogPage(snapshot,'','all',0,{folder:'missing'}).total,0);
 assert.deepEqual(guide.catalogPage(snapshot,'','all',0,{order:'unexpected'}).rows,rows);
 assert.deepEqual(guide.catalogFolders({...snapshot,rows:[{...rows[0],relative:'../a.wav'}]}),[]);
 assert.equal(JSON.stringify(snapshot),before);
 for(const lang of ['el','en','fr','de','es','it','pt','ru','tr','pl','nl','sv','da','no','fi','cs','sk','hu','ro','uk'])assert.ok(Object.values(guide.catalogBrowseUi(lang)).every(x=>typeof x==='string'&&x.trim()));
});

test('cross-media smart collections filter actual file evidence and compose with existing views',()=>{
 const now=100*86400000,day=86400000,large=100*1024*1024;
 const row=(relative,kind,size,modified)=>({relative,name:relative.split('/').at(-1),kind,size,modified});
 const rows=[row('a.wav','audio',1,now-7*day),row('A/b.mp4','video',large,now-8*day),row('A/c.png','photo',large-1,now-30*day),row('A/d.wav','audio',large+1,now+1),row('e.png','photo',1,now-31*day)];
 const snapshot={root:'Media',checked:now,complete:true,rows},before=JSON.stringify(snapshot);
 assert.deepEqual(guide.catalogPage(snapshot,'','all',0,{collection:'week',now}).rows,[rows[0]]);
 assert.deepEqual(guide.catalogPage(snapshot,'','all',0,{collection:'month',now}).rows,rows.slice(0,3));
 assert.deepEqual(guide.catalogPage(snapshot,'','all',0,{collection:'large',now}).rows,[rows[1],rows[3]]);
 assert.deepEqual(guide.catalogPage(snapshot,'','video',0,{folder:'A',collection:'large',now}).rows,[rows[1]]);
 assert.equal(guide.catalogPage(snapshot,'e.png','all',0,{collection:'month',now}).total,0);
 assert.equal(guide.catalogPage(snapshot,'','all',0,{collection:'week',now:NaN}).total,0);
 assert.equal(JSON.stringify(snapshot),before);
 for(const lang of ['el','en','fr','de','es','it','pt','ru','tr','pl','nl','sv','da','no','fi','cs','sk','hu','ro','uk'])assert.ok(Object.values(guide.catalogCollectionUi(lang)).every(x=>typeof x==='string'&&x.trim()));
});


test('paused visualizer frames never allocate WebGL and keep all 30 mode IDs',()=>{
 const source=fs.readFileSync(path.join(__dirname,'../renderer/shared-visualizers.js'),'utf8');
 const module={exports:{}};let allocations=0;
 new Function('module','document',source)(module,{createElement(){allocations++;return {getContext(){return null;}};}});
 const S=module.exports,r=S.create(),f=new Uint8Array(1024),t=new Uint8Array(1024).fill(128),grad={addColorStop(){}};
 const ctx=new Proxy({createLinearGradient(){return grad;},createRadialGradient(){return grad;}},{get(o,k){return k in o?o[k]:()=>{};},set(o,k,v){o[k]=v;return true;}});
 assert.equal(S.modes.length,30);
 for(const id of ['bars','cymaticPlate'])for(let i=0;i<3;i++){assert.ok(r.draw(id,ctx,192,108,f,t,S.defaultPalette,1,null,false));assert.equal(r.status().backend,'legacy-canvas');}
 assert.equal(allocations,0);assert.equal(r.feedback().bytes,0);assert.equal(r.resolution().width,0);
 const id=S.cinematicModes[0];assert.ok(r.draw(id,ctx,192,108,f,t));assert.equal(allocations,1);
 assert.ok(r.draw(id,ctx,192,108,f,t,S.defaultPalette,1,null,false));assert.equal(allocations,1);r.reset();
});
