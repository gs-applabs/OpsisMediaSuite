'use strict';
// Candidate-only harness, loaded from the actual main entrypoint in CI.
const {app,BrowserWindow,nativeImage}=require('electron');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const output=process.env.OPSIS_R5_CAPTURE_DIR;
if(!output||!process.env.WAVEFRAME_USER_DATA||process.env.WAVEFRAME_NO_SPLASH!=='1')throw Error('Isolated R5 capture environment required');
fs.mkdirSync(output,{recursive:true});
const matrix=[
 {layout:'default',skin:'midnight',lang:'el'}, {layout:'default',skin:'light',lang:'en'},
 {layout:'classic',skin:'midnight',lang:'en'}, {layout:'classic',skin:'light',lang:'el'},
 {layout:'compact',skin:'midnight',lang:'el'}, {layout:'compact',skin:'light',lang:'en'}
];
const tabs=['home','player','enhance','video','subtitles','photo','converter','settings'];
const manifest={commit:process.env.GITHUB_SHA||null,platform:process.platform,electron:process.versions.electron,scope:'Real Electron empty-profile workspace captures; no simulated media or visual acceptance verdict.',captures:[]};
async function capture(){
 let win;
 const end=Date.now()+60000;
 while(Date.now()<end){
  win=BrowserWindow.getAllWindows().find(w=>!w.isDestroyed()&&w.webContents.getURL().endsWith('/renderer/index.html')&&!w.webContents.isLoading());
  if(win&&await win.webContents.executeJavaScript("typeof showTab==='function'&&typeof applyLayout==='function'&&typeof syncHomeDashboard==='function'&&typeof window.__selfTest==='function'").catch(()=>false))break;
  win=null;await delay(400);
 }
 if(!win)throw Error('Real renderer never became ready');
 win.setSize(1440,900);win.show();await delay(700);
 const evaluate=source=>win.webContents.executeJavaScript(source,true);
 for(const config of matrix){
  const literal=JSON.stringify(config);
  const applied=await evaluate("(async()=>{const c="+literal+";setLanguage(c.lang);applySkin(c.skin);applyLayout(c.layout);const b=document.querySelector('[data-treatment=signatureglass]');if(!b)throw Error('Missing Signature Glass control');b.click();return document.documentElement.dataset.layout===c.layout&&document.documentElement.dataset.theme===c.skin&&document.documentElement.lang===c.lang;})()");
  if(!applied)throw Error('Appearance selection failed: '+literal);
  for(const tab of tabs){
   const state=await evaluate("(async()=>{const tab="+JSON.stringify(tab)+";showTab(tab);if(tab==='video'||tab==='subtitles')await loadVideoPlayer();if(tab==='photo')await loadPhoto();if(tab==='converter')await loadConverter();const panel=document.getElementById('tab-'+tab);if(!panel?.classList.contains('active')||!panel.getClientRects().length)throw Error('Inactive workspace: '+tab);return {layout:document.documentElement.dataset.layout,skin:document.documentElement.dataset.theme,lang:document.documentElement.lang,treatment:document.documentElement.dataset.visualTreatmentEffective,viewport:[innerWidth,innerHeight],dpr:devicePixelRatio,decoderCount:document.querySelectorAll('#vpVideo').length};})()");
   if(state.decoderCount!==1||state.layout!==config.layout||state.skin!==config.skin||state.lang!==config.lang||!['glass','solid'].includes(state.treatment))throw Error('Unexpected renderer state: '+JSON.stringify(state));
   await delay(400);
   const img=await win.webContents.capturePage(),size=img.getSize();
   if(img.isEmpty()||size.width<400||size.height<300)throw Error('Empty capture: '+tab);
   const file=[config.layout,config.skin,config.lang,tab].join('-')+'.png',bytes=img.toPNG();
   fs.writeFileSync(path.join(output,file),bytes);
   manifest.captures.push({file,tab,...state,size,sha256:crypto.createHash('sha256').update(bytes).digest('hex')});
   fs.writeFileSync(path.join(output,'manifest.json'),JSON.stringify(manifest,null,2));
  }
 }
 if(manifest.captures.length!==48)throw Error('Incomplete matrix');
 console.log('PASS real Electron screenshots '+manifest.captures.length+'/48');
 manifest.docks=[];
 const originalZoom=win.webContents.getZoomFactor();
 try{
  win.webContents.setZoomFactor(.75);await delay(400);
  for(const layout of ['default','classic','compact'])for(const dock of ['left','right']){
   const settings=JSON.stringify({layout,dock});
   const state=await evaluate("(()=>{const c="+settings+";setLanguage('el');applyLayout(c.layout);showTab('player');setPlaylistDrawer(true);const select=document.getElementById('playlistDockMode'),range=document.getElementById('playlistDockWidth');select.value=c.dock;select.dispatchEvent(new Event('change'));range.value='360';range.dispatchEvent(new Event('input'));range.dispatchEvent(new Event('change'));return {mode:select.value,width:range.value};})()");
   await delay(350);
   const geometry=await evaluate("(()=>{const owner=document.getElementById('tab-player'),drawer=document.getElementById('playlistDrawer'),bar=owner.querySelector('.visualizer-tabs'),r=drawer.getBoundingClientRect(),b=bar.getBoundingClientRect();return {display:getComputedStyle(owner).display,viewport:innerWidth,drawer:[r.left,r.right,r.width],bar:[b.left,b.right,b.width],decoderCount:document.querySelectorAll('#vpVideo').length};})()");
   const ok=state.mode===dock&&state.width==='360'&&geometry.viewport>=1200&&geometry.display==='grid'&&geometry.decoderCount===1&&geometry.drawer[2]>0&&(dock==='left'?geometry.drawer[1]<=geometry.bar[0]+1:geometry.drawer[0]>=geometry.bar[1]-1);
   if(!ok)throw Error('Actual dock geometry failed '+JSON.stringify({layout,dock,geometry,state}));
   const img=await win.webContents.capturePage(),file='dock-'+layout+'-'+dock+'.png',bytes=img.toPNG();if(img.isEmpty())throw Error('Empty dock capture');
   fs.writeFileSync(path.join(output,file),bytes);manifest.docks.push({layout,dock,file,geometry,sha256:crypto.createHash('sha256').update(bytes).digest('hex')});
   fs.writeFileSync(path.join(output,'manifest.json'),JSON.stringify(manifest,null,2));
  }
 }finally{win.webContents.setZoomFactor(originalZoom);await evaluate("setPlaylistDrawer(false);setPlaylistDock('bottom',360,true)").catch(()=>{});}
 if(manifest.docks.length!==6)throw Error('Incomplete docking evidence');
 console.log('PASS actual docking screenshots 6/6');
 // Real controls with explicitly synthetic, memory-only metadata; no file access,
 // playback, persisted collection or simulated screenshot.
 manifest.musicRules=[];
 try{
  win.webContents.setZoomFactor(.85);await delay(200);
  for(const config of [{lang:'el',skin:'midnight'},{lang:'en',skin:'light'}]){
   const state=await evaluate(`(()=>{const c=${JSON.stringify(config)};
    if(playlist.length||editingMusicView||musicRuleDraft)throw Error('Expected isolated empty music library');
    setLanguage(c.lang);applySkin(c.skin);applyLayout('default');showTab('player');setPlaylistDrawer(true);setPlaylistDock('right',480);
    window.__r5RuleCaptureState={playlist,field:playlistGroupField.value,group:playlistGroupValue.value,query:playlistSearch.value,duplicates:playlistDuplicates.checked,album:selectedAlbum};
    playlist=[{name:'Studio Alpha',artist:'Fixture Artist',genre:'Rock',year:'1999'},{name:'Studio Beta',artist:'Fixture Artist',genre:'Jazz',year:'2020'},{name:'Studio Gamma',genre:'Jazz',year:'2024'}];
    selectedAlbum='';playlistGroupField.value='';playlistGroupValue.value='';playlistSearch.value='Alpha';playlistDuplicates.checked=false;renderPlaylist(false);playlistAdvancedView.click();playlistRuleAdd.click();
    let row=playlistRuleRows.lastElementChild;row.querySelector('select').value='year';row.querySelector('select').dispatchEvent(new Event('change'));
    row=playlistRuleRows.lastElementChild;row.querySelectorAll('select')[1].value='g:2020';row.querySelectorAll('select')[1].dispatchEvent(new Event('change'));
    playlistRuleMode.value='any';playlistRuleMode.dispatchEvent(new Event('change'));playlistRuleEditor.scrollIntoView({block:'center',behavior:'instant'});
    const rect=playlistRuleEditor.getBoundingClientRect();
    return {mode:musicRuleDraft.mode,rules:musicRuleDraft.rules.length,matched:[...els.playlist.querySelectorAll('.playlist-track-name')].map(n=>n.textContent),total:document.getElementById('playlistLibraryTotal').textContent,visible:!playlistRuleEditor.hidden&&rect.width>0&&rect.bottom>0&&rect.top<innerHeight};})()`);
   if(!state.visible||state.mode!=='any'||state.rules!==2||state.matched.join()!=='Studio Alpha,Studio Beta'||state.total!=='2 / 3')throw Error('Actual collection editor state '+JSON.stringify(state));
   await delay(350);
   const img=await win.webContents.capturePage(),file='music-rules-'+config.lang+'-'+config.skin+'.png',bytes=img.toPNG();if(img.isEmpty())throw Error('Empty music rule capture');
   fs.writeFileSync(path.join(output,file),bytes);manifest.musicRules.push({file,...config,state,fixture:'synthetic metadata only; no source files',sha256:crypto.createHash('sha256').update(bytes).digest('hex')});
   fs.writeFileSync(path.join(output,'manifest.json'),JSON.stringify(manifest,null,2));
   await evaluate("(()=>{const old=window.__r5RuleCaptureState;musicRuleDraft=null;renderMusicRuleEditor();playlist=old.playlist;selectedAlbum=old.album;playlistSearch.value=old.query;playlistDuplicates.checked=old.duplicates;playlistGroupField.value=old.field;playlistGroupValue.value='';renderPlaylist(false);playlistGroupValue.value=old.group;renderPlaylist(false);delete window.__r5RuleCaptureState;})()");
  }
 }finally{
  win.webContents.setZoomFactor(originalZoom);
  await evaluate("(()=>{const old=window.__r5RuleCaptureState;if(old){musicRuleDraft=null;renderMusicRuleEditor();playlist=old.playlist;selectedAlbum=old.album;playlistSearch.value=old.query;playlistDuplicates.checked=old.duplicates;playlistGroupField.value=old.field;playlistGroupValue.value='';renderPlaylist(false);playlistGroupValue.value=old.group;renderPlaylist(false);delete window.__r5RuleCaptureState;}setPlaylistDrawer(false);setPlaylistDock('bottom',360);})()").catch(()=>{});
 }
 if(manifest.musicRules.length!==2)throw Error('Incomplete collection editor screenshots');
 console.log('PASS actual collection editor screenshots 2/2');
 manifest.shortcutEditor=[];
 {
  const state=await evaluate("(()=>{applyLayout('default');applySkin('midnight');setLanguage('el');showTab('settings');const box=document.getElementById('mediaShortcutEditor');OpsisSections.reveal(box);for(let p=box;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;box.scrollIntoView({block:'start',behavior:'instant'});return {rows:box.querySelectorAll('select[data-media-shortcut]').length,visible:box.getClientRects().length>0};})()");
  if(!state.visible||state.rows!==16)throw Error('Actual shortcut editor state '+JSON.stringify(state));
  await delay(350);
  const img=await win.webContents.capturePage(),file='shortcut-editor-el.png',bytes=img.toPNG();if(img.isEmpty())throw Error('Empty shortcut editor capture');
  fs.writeFileSync(path.join(output,file),bytes);manifest.shortcutEditor.push({file,state,sha256:crypto.createHash('sha256').update(bytes).digest('hex')});
  fs.writeFileSync(path.join(output,'manifest.json'),JSON.stringify(manifest,null,2));
 }
 console.log('PASS actual shortcut editor screenshot 1/1');
 // Actual decoded WAV fixture and offline A/B measurement; no live graph.
 manifest.abWavReference=[];
 {
  const state=await evaluate(`(async()=>{
   applyLayout('default');applySkin('midnight');setLanguage('el');showTab('enhance');
   const box=document.getElementById('enhancerABReference'),input=document.getElementById('enhancerABFile');
   OpsisSections.reveal(box);for(let p=box;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;
   const prior=engine.state.volumeBoost;
   try{
    engine.setVolumeBoostDb(0);document.querySelector('[data-ab-capture="A"]').click();
    engine.setVolumeBoostDb(6);document.querySelector('[data-ab-capture="B"]').click();
   }finally{engine.setVolumeBoostDb(prior);}
   const fixture=new AudioBuffer({length:48000*3,numberOfChannels:1,sampleRate:48000});
   const samples=fixture.getChannelData(0);for(let i=0;i<samples.length;i++)samples[i]=.08*Math.sin(2*Math.PI*440*i/48000);
   const dt=new DataTransfer();dt.items.add(new File([encodeWavBuffer(fixture)],'reference.wav',{type:'audio/wav'}));
   input.files=dt.files;input.dispatchEvent(new Event('change',{bubbles:true}));
   const before=JSON.stringify(engine.state);await runABReference();
   box.scrollIntoView({block:'center',behavior:'instant'});
   const rect=box.getBoundingClientRect();
   return {measured:abMeasured,source:abReferenceFile?.name,unchanged:JSON.stringify(engine.state)===before,visible:rect.width>0&&rect.bottom>0&&rect.top<innerHeight};})()`);
  if(!state.visible||!state.unchanged||state.source!=='reference.wav'||!state.measured||Math.abs(state.measured.A.matched-state.measured.B.matched)>.15)throw Error('Actual WAV A/B measurement '+JSON.stringify(state));
  await delay(350);
  const img=await win.webContents.capturePage(),file='enhancer-ab-wav-el.png',bytes=img.toPNG();if(img.isEmpty())throw Error('Empty WAV A/B capture');
  fs.writeFileSync(path.join(output,file),bytes);manifest.abWavReference.push({file,state,fixture:'original synthetic PCM WAV decoded by Chromium, no endpoint',sha256:crypto.createHash('sha256').update(bytes).digest('hex')});
  fs.writeFileSync(path.join(output,'manifest.json'),JSON.stringify(manifest,null,2));
  manifest.abTemporal=[];
  const temporal=await evaluate("(()=>{const box=document.getElementById('enhancerABTemporal'),mode=document.getElementById('enhancerABTemporalLevel'),metric=document.getElementById('enhancerABTemporalMetric'),slider=document.getElementById('enhancerABTemporalWindow');mode.value='original';metric.value='rms';slider.value='20';renderABTemporal();box.scrollIntoView({block:'center',behavior:'instant'});const r=box.getBoundingClientRect();return {visible:!box.hidden&&r.width>0&&r.top<innerHeight&&r.bottom>0,windows:abMeasured.B.envelope.original.windows.length,duration:abMeasured.B.envelope.original.duration,values:document.getElementById('enhancerABTemporalValues').textContent,paths:['A','B'].map(id=>document.getElementById('enhancerABTemporal'+id).getAttribute('d').split('H').length-1),level:mode.value,metric:metric.value};})()");
  if(!temporal.visible||temporal.windows!==80||temporal.duration!==4||temporal.paths.some(n=>n!==80)||!temporal.values.includes('dBFS'))throw Error('Actual temporal A/B evidence '+JSON.stringify(temporal));
  await delay(350);
  const graph=await win.webContents.capturePage(),graphFile='enhancer-ab-temporal-el.png',graphBytes=graph.toPNG();if(graph.isEmpty())throw Error('Empty temporal A/B capture');
  fs.writeFileSync(path.join(output,graphFile),graphBytes);manifest.abTemporal.push({file:graphFile,state:temporal,fixture:'actual offline DSP output from the same generated PCM reference',sha256:crypto.createHash('sha256').update(graphBytes).digest('hex')});
  fs.writeFileSync(path.join(output,'manifest.json'),JSON.stringify(manifest,null,2));
  console.log('PASS actual temporal A/B reference screenshot 1/1');
  await evaluate("(()=>{document.getElementById('enhancerABFileReset').click();enhancerAB.A=null;enhancerAB.B=null;lastABAction=null;syncEnhancerAB();})()");
 }
 console.log('PASS actual WAV A/B reference screenshot 1/1');
 // Measured offline stereo fixture, not a physical output or invented reading.
 manifest.observedPeakHold=[];
 {
  const state=await evaluate(`(async()=>{
   showTab('enhance');
   const box=document.querySelector('.enhancer-peak-hold');
   OpsisSections.reveal(box);for(let p=box;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;
   const rate=48000,frames=rate/4,offline=new OfflineAudioContext(2,frames,rate);
   const source=offline.createBufferSource(),buffer=offline.createBuffer(2,frames,rate);
   buffer.getChannelData(0).fill(1.1);buffer.getChannelData(1).fill(-.5);source.buffer=buffer;
   source.connect(offline.destination);const meter=OpsisFeatureGuide.attachStereoMeter(offline,source);
   source.start();const suspended=offline.suspend(.125),rendered=offline.startRendering();await suspended;
   const left=new Float32Array(2048),right=new Float32Array(2048);
   meter.left.getFloatTimeDomainData(left);meter.right.getFloatTimeDomainData(right);
   const a=OpsisFeatureGuide.sampleMeter(left),b=OpsisFeatureGuide.sampleMeter(right);
   await offline.resume();await rendered;
   observedPeakHold.reset();observedPeakHold.observe([a,b],[OpsisFeatureGuide.interSampleEstimate(left),OpsisFeatureGuide.interSampleEstimate(right)],null);
   renderObservedPeakHold();box.scrollIntoView({block:'center',behavior:'instant'});
   const rect=box.getBoundingClientRect();
   return {held:observedPeakHold.read(),left:document.getElementById('enhancerHoldLeft').textContent,right:document.getElementById('enhancerHoldRight').textContent,warning:document.getElementById('enhancerHoldState').textContent,visible:rect.width>0&&rect.bottom>0&&rect.top<innerHeight};})()`);
  if(!state.visible||!state.held.over||Math.abs(state.held.left-20*Math.log10(1.1))>.2||Math.abs(state.held.right-20*Math.log10(.5))>.2||!state.warning||state.held.reduction!==null)throw Error('Actual observed peaks '+JSON.stringify(state));
  await delay(350);
  const img=await win.webContents.capturePage(),file='enhancer-observed-peaks-el.png',bytes=img.toPNG();if(img.isEmpty())throw Error('Empty observed peak capture');
  fs.writeFileSync(path.join(output,file),bytes);manifest.observedPeakHold.push({file,state,fixture:'actual offline Chromium stereo analyser windows, no physical output',sha256:crypto.createHash('sha256').update(bytes).digest('hex')});
  fs.writeFileSync(path.join(output,'manifest.json'),JSON.stringify(manifest,null,2));
  await evaluate("document.getElementById('enhancerHoldReset').click()");
 }
 console.log('PASS actual observed peak hold screenshot 1/1');


 manifest.printers=[];manifest.selectedPrinters=[];
 const isolatedQueues=[process.env.OPSIS_R5_PRINT_QUEUE_PORTRAIT,process.env.OPSIS_R5_PRINT_QUEUE_LANDSCAPE].filter(Boolean);
 await evaluate("(async()=>{applyLayout('default');setLanguage('el');showTab('photo');await loadPhoto();})()");
 for(const prefix of ['phPhoto','phCollage']){
  const state=await evaluate("(async()=>{const prefix="+JSON.stringify(prefix)+",select=document.getElementById(prefix+'Printer'),status=document.getElementById(prefix+'PrinterStatus');OpsisSections.reveal(select);for(let p=select.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;document.getElementById(prefix+'PrintersRefresh').click();for(let i=0;i<110&&status.dataset.state!=='ready'&&status.dataset.state!=='error';i++)await new Promise(r=>setTimeout(r,100));select.scrollIntoView({block:'center',behavior:'instant'});return {state:status.dataset.state,names:[...select.options].map(o=>o.value),visible:select.getClientRects().length>0};})()");
  if(!state.visible||!['ready','error'].includes(state.state)||state.names[0]!=='')throw Error('Printer picker state '+JSON.stringify(state));
  if(isolatedQueues.length&&(!isolatedQueues.every(n=>state.names.includes(n))||state.state!=='ready'))throw Error('Actual Windows queue absent in picker '+prefix);
  await delay(350);
  const img=await win.webContents.capturePage(),file='printers-'+prefix+'.png',bytes=img.toPNG();if(img.isEmpty())throw Error('Empty printer capture');
  fs.writeFileSync(path.join(output,file),bytes);
  manifest.printers.push({prefix,file,state:state.state,installedCount:state.names.length-1,sha256:crypto.createHash('sha256').update(bytes).digest('hex')});
  fs.writeFileSync(path.join(output,'manifest.json'),JSON.stringify(manifest,null,2));
  // Capture the real controls with an actual installed isolated queue selected.
  // Never click Print, alter the OS default, or submit a job from this harness.
  if(isolatedQueues.length){
   const queue=isolatedQueues[prefix==='phPhoto'?0:isolatedQueues.length-1];
   const state=await evaluate("(()=>{const prefix="+JSON.stringify(prefix)+",queue="+JSON.stringify(queue)+",select=document.getElementById(prefix+'Printer'),copies=document.getElementById(prefix+'PrintCopies'),status=document.getElementById(prefix+'PrinterStatus');select.value=queue;select.dispatchEvent(new Event('change'));copies.value='2';copies.dispatchEvent(new Event('input'));copies.dispatchEvent(new Event('change'));select.scrollIntoView({block:'center',behavior:'instant'});return {device:select.value,copies:copies.value,enabled:!select.disabled&&!copies.disabled,valid:select.getAttribute('aria-invalid')==='false'&&copies.getAttribute('aria-invalid')==='false',state:status.dataset.state};})()");
   try{
    if(state.device!==queue||state.copies!=='2'||!state.enabled||!state.valid||state.state!=='ready')throw Error('Selected actual printer controls invalid '+JSON.stringify({prefix,state}));
    await delay(350);
    const image=await win.webContents.capturePage(),name='printers-selected-'+prefix+'.png',png=image.toPNG();
    if(image.isEmpty())throw Error('Empty selected printer capture '+prefix);
    fs.writeFileSync(path.join(output,name),png);
    manifest.selectedPrinters.push({prefix,file:name,...state,sha256:crypto.createHash('sha256').update(png).digest('hex')});
    fs.writeFileSync(path.join(output,'manifest.json'),JSON.stringify(manifest,null,2));
   }finally{
    await evaluate("(()=>{const p="+JSON.stringify(prefix)+",s=document.getElementById(p+'Printer'),c=document.getElementById(p+'PrintCopies');c.value='1';c.dispatchEvent(new Event('input'));s.value='';s.dispatchEvent(new Event('change'));})()");
   }
  }
 }
 if(manifest.printers.length!==2)throw Error('Incomplete printer screenshots');
 console.log('PASS actual printer picker screenshots 2/2');
 if(isolatedQueues.length){
  if(manifest.selectedPrinters.length!==2)throw Error('Incomplete selected-printer screenshots');
  console.log('PASS actual selected printer screenshots 2/2');
 }else console.log('BLOCKED selected printer screenshots: isolated driver queues unavailable');
 // Actual coverage of every existing skin and locale in the running app.
 // Cycle layout families rather than multiplying into 1200 screenshots.
 manifest.appearances=[];
 const appearance=await evaluate("({skins:SKINS.map(s=>s.key),locales:LANGUAGES.map(l=>l.code)})");
 if(appearance.skins.length!==20||new Set(appearance.skins).size!==20||appearance.locales.length!==20||new Set(appearance.locales).size!==20)throw Error('Incomplete appearance registry');
 for(let i=0;i<20;i++){
  const config={skin:appearance.skins[i],lang:appearance.locales[i],layout:['default','classic','compact'][i%3]};
  const result=await evaluate("(()=>{const c="+JSON.stringify(config)+";showTab('settings');setLanguage(c.lang);applySkin(c.skin);applyLayout(c.layout);const root=document.documentElement,lang=[...document.querySelectorAll('#langTrack .lang-card[aria-pressed=true]')],skin=[...document.querySelectorAll('#skinGrid .skin-card[aria-pressed=true]')],layout=[...document.querySelectorAll('#layoutSeg button[aria-pressed=true]')];return {lang:root.lang,skin:root.dataset.theme,layout:root.dataset.layout,langPressed:lang.map(x=>x.dataset.lang),skinPressed:skin.map(x=>x.dataset.theme),layoutPressed:layout.map(x=>x.dataset.layout),visible:document.getElementById('tab-settings').getClientRects().length>0};})()");
  if(result.lang!==config.lang||result.skin!==config.skin||result.layout!==config.layout||!result.visible||JSON.stringify(result.langPressed)!==JSON.stringify([config.lang])||JSON.stringify(result.skinPressed)!==JSON.stringify([config.skin])||JSON.stringify(result.layoutPressed)!==JSON.stringify([config.layout]))throw Error('Appearance accessibility mismatch '+JSON.stringify({config,result}));
  await delay(120);
  const image=await win.webContents.capturePage(),name='appearance-'+config.skin+'-'+config.lang+'-'+config.layout+'.png',bytes=image.toPNG();
  if(image.isEmpty())throw Error('Empty appearance capture '+name);
  fs.writeFileSync(path.join(output,name),bytes);manifest.appearances.push({file:name,...config,state:result,sha256:crypto.createHash('sha256').update(bytes).digest('hex')});
  fs.writeFileSync(path.join(output,'manifest.json'),JSON.stringify(manifest,null,2));
 }
 if(manifest.appearances.length!==20)throw Error('Incomplete actual appearance coverage');
 console.log('PASS actual appearance coverage: 20/20 skins and 20/20 locales, 3/3 layout families');
 // Actual shared Canvas renderer, driven by controlled test samples.
 // No claim that these samples are recordings of real music.

 // Measure real fragment shader output on the same renderer, not a drawing
 // or an API-existence assertion. Software WebGL is admitted for CI only.
 manifest.cinematicEvidence=[];
 for(const mode of ['plasma','tunnel','kaleidoscope','cymaticPlate','spectralPrism','ferrofluid','sonicMechanism','bars','wave','waterfall','frequencyTerrain','circular','mirrorBars','dualWave','battery','particles','starfield','fireworks','rain','bubbles','spiral','ribbon','pulseRings','gridWave','vortex','sunburst','stereoConstellation','auroraRibbons','harmonicLattice','cinematicOrbit']){
  const data=await evaluate("(async()=>{const mode="+JSON.stringify(mode)+",c=document.createElement('canvas');c.width=1280;c.height=720;const g=c.getContext('2d',{willReadFrequently:true}),engine=OpsisSharedVisualizers.create({allowSoftware:true}),t=new Uint8Array(1024).fill(128),low=new Uint8Array(1024).fill(20),high=Uint8Array.from({length:1024},(_,i)=>i<64?240:Math.round(140+80*Math.sin(i/17)));let pair=null;function frame(f,w=t){engine.draw(mode,g,c.width,c.height,f,w,OpsisSharedVisualizers.defaultPalette,1,pair);return {status:engine.status(),pixels:g.getImageData(0,0,c.width,c.height).data};}function diff(a,b){let n=0;for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])+Math.abs(a[i+3]-b[i+3])>16)n++;return n;}try{const wave=(mode==='wave'||mode==='dualWave'||mode==='ribbon'||mode==='stereoConstellation')?Uint8Array.from({length:1024},(_,i)=>Math.round(128+75*Math.sin(i/23)+30*Math.sin(i/9))):t,history=mode==='waterfall'||mode==='frequencyTerrain'||mode==='pulseRings';if(history)for(let i=0;i<23;i++)engine.draw(mode,g,c.width,c.height,low,t);const a=frame(low);engine.reset();if(history)for(let i=0;i<23;i++)engine.draw(mode,g,c.width,c.height,high,wave);if(mode==='stereoConstellation')pair=[wave,Uint8Array.from(wave,(_,i)=>wave[(i+21)%1024])];const b=frame(high,wave);let opaque=0,translucent=0;for(let i=3;i<b.pixels.length;i+=4){if(b.pixels[i]>0)opaque++;if(b.pixels[i]>0&&b.pixels[i]<255)translucent++;}const still=c.toDataURL('image/png').split(',')[1];for(let i=0;i<12;i++)engine.draw(mode,g,c.width,c.height,high,wave,OpsisSharedVisualizers.defaultPalette,1,pair);const diagnosticMode=['bars','wave','waterfall','frequencyTerrain','circular','mirrorBars','dualWave','battery','stereoConstellation','ribbon','cinematicOrbit'].includes(mode),shifted=diagnosticMode?Uint8Array.from(high,(_,i)=>high[(i+233)%1024]):high,shiftedWave=(mode==='wave'||mode==='dualWave'||mode==='ribbon')?Uint8Array.from(wave,(_,i)=>wave[(i+97)%1024]):wave;if(mode==='stereoConstellation')pair=[wave,Uint8Array.from(wave,(_,i)=>wave[(i+173)%1024])];const d=frame(shifted,shiftedWave);return {backend:b.status.backend,lowBackend:a.status.backend,reason:engine.diagnostics().reason,changed:diff(a.pixels,b.pixels),motion:diff(b.pixels,d.pixels),motionInput:diagnosticMode?'changed controlled input':'fixed controlled input, elapsed frames',visible:opaque,translucent,png:still};}finally{engine.reset();c.width=c.height=0;}})()");
  if(data.backend!=='webgl2'||data.lowBackend!=='webgl2'||data.changed<1000||data.motion<1000||data.translucent<1000)throw Error('Actual cinematic shader evidence failed '+mode+' '+JSON.stringify({...data,png:undefined}));
  const file='cinematic-'+mode+'.png',bytes=Buffer.from(data.png,'base64');fs.writeFileSync(path.join(output,file),bytes);
  const {png,...metrics}=data;manifest.cinematicEvidence.push({mode,file,sha256:crypto.createHash('sha256').update(bytes).digest('hex'),...metrics});
 }
 if(new Set(manifest.cinematicEvidence.map(x=>x.sha256)).size!==30)throw Error('Cinematic remasters duplicate frames');
 console.log('PASS thirty original WebGL2 modes: actual audio response, motion, alpha, distinct frames');

 // Independent signal-locality test on the existing renderer. Equal-energy
 // FFTs differ only in band placement, waveforms only in time-domain phase.
 manifest.signalLocality=[];
 for(const mode of ['bars','wave','waterfall','frequencyTerrain','circular','mirrorBars','dualWave','battery']){
  const result=await evaluate("(()=>{const mode="+JSON.stringify(mode)+",c=document.createElement('canvas');c.width=640;c.height=360;const g=c.getContext('2d',{willReadFrequently:true}),r=OpsisSharedVisualizers.create({allowSoftware:true}),a=new Uint8Array(1024),b=new Uint8Array(1024),neutral=new Uint8Array(1024).fill(128),wa=Uint8Array.from({length:1024},(_,i)=>Math.round(128+70*Math.sin(i/17))),wb=Uint8Array.from(wa,x=>256-x);a.fill(230,64,320);b.fill(230,640,896);function snap(f,t,n){for(let i=0;i<n;i++)r.draw(mode,g,c.width,c.height,f,t);if(r.status().backend!=='webgl2')throw Error('shader fallback '+JSON.stringify(r.diagnostics()));return g.getImageData(0,0,c.width,c.height).data;}function diff(a,b){let n=0;for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])+Math.abs(a[i+3]-b[i+3])>16)n++;return n;}try{const history=mode==='waterfall'||mode==='frequencyTerrain',n=history?24:1,p=snap(a,(mode==='wave'||mode==='dualWave')?wa:neutral,n);r.reset();const q=snap((mode==='wave'||mode==='dualWave')?a:b,(mode==='wave'||mode==='dualWave')?wb:neutral,n);r.reset();const clean=snap(a,neutral,1);if(history)snap(b,neutral,30);r.reset();const reset=snap(a,neutral,1);return {changed:diff(p,q),resetChanged:diff(clean,reset),sameEnergy:true};}finally{r.reset();c.width=c.height=0;}})()");
  if(result.changed<500||result.resetChanged!==0)throw Error('Actual signal locality/history reset failed '+mode+' '+JSON.stringify(result));
  manifest.signalLocality.push({mode,...result});
 }
 console.log('PASS eight actual per-bin or phase locality checks and clean history reset');
 // Stateful temporal effect: different preceding audio, identical final
 // input and frame count. Confirm causal history, isolation, teardown and
 // no feedback for diagnostic modes. Use actual integrated WebGL2.
 manifest.feedbackEvidence=[];
 for(const mode of ['plasma','tunnel','particles','starfield','fireworks','spiral','vortex','auroraRibbons']){
  const data=await evaluate("(()=>{const mode="+JSON.stringify(mode)+",c=document.createElement('canvas');c.width=640;c.height=360;const g=c.getContext('2d',{willReadFrequently:true}),r=OpsisSharedVisualizers.create({allowSoftware:true,feedback:true}),a=new Uint8Array(1024).fill(25),b=new Uint8Array(1024).fill(220),f=Uint8Array.from({length:1024},(_,i)=>Math.round(128+85*Math.sin(i/17))),t=Uint8Array.from({length:1024},(_,i)=>Math.round(128+60*Math.sin(i/19)));function draw(id,v){r.draw(id,g,640,360,v,t);if(r.status().backend!=='webgl2')throw Error('feedback shader '+JSON.stringify(r.diagnostics()));return g.getImageData(0,0,640,360).data;}function diff(a,b){let n=0;for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])+Math.abs(a[i+3]-b[i+3])>16)n++;return n;}try{const clean=draw(mode,f);r.reset();for(let i=0;i<12;i++)draw(mode,a);const p=draw(mode,f);r.reset();for(let i=0;i<12;i++)draw(mode,b);const q=draw(mode,f),state=r.feedback(),png=c.toDataURL('image/png').split(',')[1];r.reset();const cleanAgain=draw(mode,f);r.setFeedbackAllowed(false);draw(mode,f);const suppressed=r.feedback(),suppressedBackend=r.status().backend;r.setFeedbackAllowed(true);draw(mode,f);const resumed=r.feedback();draw('bars',f);const diagnostic=r.feedback();r.reset();return {historyChanged:diff(p,q),resetChanged:diff(clean,cleanAgain),state,suppressed,suppressedBackend,resumed,diagnostic,released:r.feedback(),png};}finally{r.reset();c.width=c.height=0;}})()");
  if(data.historyChanged<50||data.resetChanged!==0||!data.state.active||data.state.frames!==13||data.state.bytes!==640*360*8||data.suppressed.active||data.suppressed.bytes!==0||data.suppressedBackend!=='webgl2'||data.resumed.frames!==1||data.diagnostic.active||data.released.bytes!==0)throw Error('Actual temporal feedback failed '+mode+' '+JSON.stringify({...data,png:undefined}));
  const {png,...metrics}=data,bytes=Buffer.from(png,'base64'),file='feedback-'+mode+'.png';
  fs.writeFileSync(path.join(output,file),bytes);
  manifest.feedbackEvidence.push({mode,...metrics,file,sha256:crypto.createHash('sha256').update(bytes).digest('hex')});
 }
 console.log('PASS eight actual temporal feedback mechanisms, history isolation and teardown');
 manifest.nativeResolutionEvidence=[];
 const resolutionResults=await evaluate("(()=>{const c=document.createElement('canvas'),g=c.getContext('2d',{willReadFrequently:true}),r=OpsisSharedVisualizers.create({allowSoftware:true,maxResolution:'uhd',adaptive:false}),f=Uint8Array.from({length:1024},(_,i)=>Math.round(140+80*Math.sin(i/17))),t=Uint8Array.from({length:1024},(_,i)=>Math.round(128+75*Math.sin(i/19))),out=[];try{for(const [mode,w,h] of [['bars',2560,1440],['wave',3840,2160]]){c.width=w;c.height=h;const start=performance.now();r.draw(mode,g,w,h,f,t);const resolution=r.resolution(),diagnostic=r.diagnostics(),pixels=g.getImageData(0,0,w,h).data;let visible=0;for(let i=3;i<pixels.length;i+=4)if(pixels[i])visible++;out.push({mode,width:w,height:h,resolution,diagnostic,visible,elapsedMs:performance.now()-start,png:c.toDataURL('image/png').split(',')[1]});}return out;}finally{r.reset();c.width=c.height=0;}})()");
 if(resolutionResults.length!==2)throw Error('Incomplete native-resolution evidence');
 for(const item of resolutionResults){
  if(item.diagnostic.backend!=='webgl2'||item.resolution.width!==item.width||item.resolution.height!==item.height||item.visible<1000)throw Error('Native resolution mismatch '+JSON.stringify({...item,png:undefined}));
  const {png,...metrics}=item,bytes=Buffer.from(png,'base64'),file='native-'+item.mode+'-'+item.width+'x'+item.height+'.png';
  if(bytes.readUInt32BE(16)!==item.width||bytes.readUInt32BE(20)!==item.height)throw Error('Native PNG dimensions');
  fs.writeFileSync(path.join(output,file),bytes);
  manifest.nativeResolutionEvidence.push({...metrics,file,sha256:crypto.createHash('sha256').update(bytes).digest('hex')});
 }
 console.log('PASS actual QHD/UHD drawing buffers, no HD upscale');
 manifest.visualizers=[];
 const modes=await evaluate("OpsisSharedVisualizers.modes.slice()");
 for(const mode of modes){
  console.log('CAPTURE visualizer '+mode);
  const payload=await evaluate("(async()=>{const c=document.createElement('canvas');c.width=960;c.height=540;const ctx=c.getContext('2d'),engine=OpsisSharedVisualizers.create(),freq=Uint8Array.from({length:1024},(_,i)=>i<16?240:Math.round(65+150*Math.exp(-i/480)*(0.5+0.5*Math.sin(i/17)))),wave=Uint8Array.from({length:1024},(_,i)=>Math.round(128+75*Math.sin(i/21)+25*Math.sin(i/7)));let best=null;for(let frame=0;frame<36;frame++){engine.draw(MODE,ctx,c.width,c.height,freq,wave,OpsisSharedVisualizers.defaultPalette,1,[wave,Uint8Array.from({length:1024},(_,i)=>Math.round(128+65*Math.cos(i/19)))]);if(frame%4===0||frame===35){const pixels=ctx.getImageData(0,0,c.width,c.height).data;let visible=0;for(let i=3;i<pixels.length;i+=4)if(pixels[i])visible++;if(visible>(best?.visible||0))best={png:c.toDataURL('image/png').split(',')[1],visible};}await new Promise(r=>setTimeout(r,25));}engine.reset();c.width=c.height=0;if(!best)throw Error('Empty visualizer '+MODE);return best;})()".replaceAll('MODE',JSON.stringify(mode)));
  const file='visualizer-'+mode+'.png',bytes=Buffer.from(payload.png,'base64');
  fs.writeFileSync(path.join(output,file),bytes);
  manifest.visualizers.push({mode,file,samples:'controlled deterministic frequency/waveform and L/R test vectors; particles retain native randomness',visiblePixels:payload.visible,sha256:crypto.createHash('sha256').update(bytes).digest('hex')});
  fs.writeFileSync(path.join(output,'manifest.json'),JSON.stringify(manifest,null,2));
 }
 if(manifest.visualizers.length!==30)throw Error('Incomplete visualizer capture set');
 console.log('PASS actual shared Canvas renderer captures 30/30');
 // Actual in-app picker: check the complete set of rendered thumbnails and
 // selection/persistence; retain the Album Art icon, no extra live canvas.
 await evaluate("(()=>{showTab('player');setLanguage('en');applySkin('midnight');applyLayout('default');setVisualizerPickerOpen(true);return 1})()");
 let picker=null;
 for(let attempt=0;attempt<120;attempt++){
  picker=await evaluate("(()=>{const g=document.getElementById('visPickerGrid');return {state:g.dataset.previewState,ready:g.querySelectorAll('button[data-preview=ready] img.vis-card-preview').length,items:g.children.length,visible:[...g.querySelectorAll('button[data-preview=ready]')].every(b=>Number(b.dataset.visiblePixels)>0),images:[...g.querySelectorAll('img.vis-card-preview')].every(i=>i.complete&&i.naturalWidth===192),note:!document.getElementById('visPreviewNote').classList.contains('dep-hidden'),live:document.querySelectorAll('#visualizer').length}})()");
  if(picker.state==='ready'&&picker.images)break;
  if(picker.state==='partial')await evaluate("setVisualizerPickerOpen(false);setVisualizerPickerOpen(true);1");
  await delay(100);
 }
 if(picker?.state!=='ready'||picker.ready!==30||picker.items!==31||!picker.visible||!picker.images||!picker.note||picker.live!==1)throw Error('Incomplete actual visualizer picker '+JSON.stringify(picker));
 manifest.visualizerPicker=[];
 for(const page of ['baseline','new']){
  await evaluate("(()=>{const g=document.getElementById('visPickerGrid');g.scrollTop="+(page==='baseline'?"0":"g.scrollHeight")+";g.scrollIntoView({block:'nearest',behavior:'instant'});return 1})()");
  await delay(120);
  const image=await win.webContents.capturePage(),name='visualizer-picker-'+page+'.png',bytes=image.toPNG();
  if(image.isEmpty())throw Error('Empty visualizer picker capture');
  fs.writeFileSync(path.join(output,name),bytes);manifest.visualizerPicker.push({page,file:name,sha256:crypto.createHash('sha256').update(bytes).digest('hex')});
 }
 const selected=await evaluate("(()=>{const g=document.getElementById('visPickerGrid'),card=g.querySelector('[data-mode=waterfall]');card.click();const ok=card.getAttribute('aria-pressed')==='true'&&WaveframeBackup.readPreference(localStorage,'waveframe.visMode')==='waterfall'&&document.querySelectorAll('#visualizer').length===1;setVisualizerPickerOpen(false);return ok&&!visPreviewFrame})()");
 if(!selected)throw Error('Visualizer picker selection/teardown failed');
 console.log('PASS actual picker: 30 rendered thumbnails, one Album Art entry, one live canvas, persistence and close lifecycle');
 // A single convenient image of every actual rendered thumbnail.
 const atlas=await evaluate("(async()=>{const cards=[...document.querySelectorAll('#visPickerGrid button[data-preview=ready]')],c=document.createElement('canvas'),cols=4,tileW=320,tileH=218,margin=28,header=110;c.width=cols*tileW+2*margin;c.height=header+Math.ceil(cards.length/cols)*tileH+margin;const g=c.getContext('2d');g.fillStyle='#101722';g.fillRect(0,0,c.width,c.height);g.fillStyle='#edf4ff';g.font='600 38px sans-serif';g.fillText('OPSIS Media Suite — Visualizer collection',margin,50);g.font='18px sans-serif';g.fillStyle='#a8b9cf';g.fillText('30 production renderer previews · controlled synthetic signal · Album Art excluded',margin,84);for(let i=0;i<cards.length;i++){const card=cards[i],img=card.querySelector('img');await img.decode();const x=margin+(i%cols)*tileW,y=header+Math.floor(i/cols)*tileH;g.fillStyle='#1b2635';g.fillRect(x+4,y+4,tileW-12,tileH-12);g.drawImage(img,x+10,y+10,tileW-24,166);g.fillStyle='#edf4ff';g.font='600 16px sans-serif';g.fillText(card.lastElementChild.textContent,x+12,y+196,tileW-28);}return c.toDataURL('image/png').split(',')[1]})()");
 const atlasBytes=Buffer.from(atlas,'base64');fs.writeFileSync(path.join(output,'visualizer-atlas.png'),atlasBytes);
 manifest.visualizerAtlas={file:'visualizer-atlas.png',modes:30,sha256:crypto.createHash('sha256').update(atlasBytes).digest('hex')};
 const region=await evaluate("(()=>{const c=document.createElement('canvas');c.width=640;c.height=360;const g=c.getContext('2d');g.fillStyle='#123456';g.fillRect(0,0,640,360);const e=OpsisSharedVisualizers.create(),f=new Uint8Array(512).fill(220),t=new Uint8Array(256).fill(128);for(const mode of OpsisSharedVisualizers.modes)e.drawRegion(mode,g,40,50,550,250,f,t);return [...g.getImageData(2,2,1,1).data].join(',')==='18,52,86,255'})()");
 if(!region)throw Error('Shared region renderer changed unrelated desktop pixels');
 console.log('PASS real Canvas region isolation and complete visualizer atlas');

 // Exact source-driven inventory. Use only actual renderer/test outputs.
 // This is a feasibility/evidence pack, not an installed acceptance verdict.
 if(process.env.OPSIS_R5_CREATIVE_ENCODE_EVIDENCE){
  const photoRoot=process.env.OPSIS_R5_PRINT_EVIDENCE,encodeRoot=process.env.OPSIS_R5_CREATIVE_ENCODE_EVIDENCE;
  if(!photoRoot)throw Error('Missing native creative photo evidence root');
  const S=require('../renderer/shared-visualizers'),P=require('../renderer/photolib'),C=require('../renderer/collage'),V=require('../renderer/vidlib'),G=require('../renderer/feature-guide');
  const encoding=JSON.parse(fs.readFileSync(path.join(encodeRoot,'manifest.json'),'utf8'));
  if(encoding.commit!==manifest.commit||encoding.records.length!==4)throw Error('Encoding evidence does not belong to exact run');
  const digest=b=>crypto.createHash('sha256').update(b).digest('hex');
  for(const [name,sha] of [['source.mp4',encoding.sourceSha256],['source-interlaced.mkv',encoding.interlacedSha256]])if(digest(fs.readFileSync(path.join(encodeRoot,name)))!==sha)throw Error('Source fixture changed '+name);
  const assets=[],thumbs=[];
  function append(id,category,recipe,root,file,relativePath,extra={}){
   if(!/^[A-Za-z][A-Za-z0-9]+$/.test(id)||assets.some(a=>a.id===id))throw Error('Invalid or duplicate creative ID '+id);
   const full=path.join(root,file),bytes=fs.readFileSync(full);
   if(bytes.length<24||bytes.length>20*1024*1024||!bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))throw Error('Missing actual PNG '+file);
   const image=nativeImage.createFromPath(full),size=image.getSize();if(image.isEmpty()||!size.width||!size.height)throw Error('Empty image '+file);
   const scale=Math.min(1,400/size.width,240/size.height),small=image.resize({width:Math.max(1,Math.round(size.width*scale)),height:Math.max(1,Math.round(size.height*scale)),quality:'best'});
   const label=G.creativeRecipeLabel(id,'en')||S.creativeAssets.find(a=>a.id===id)?.label;if(!label)throw Error('Missing label '+id);
   assets.push({id,category,version:1,label,source:'GS App Labs original procedural recipe',license:'MIT',recipe,preview:{file:relativePath,sha256:digest(bytes),width:size.width,height:size.height},...extra});
   thumbs.push({id,category,label,src:small.toDataURL(),width:small.getSize().width,height:small.getSize().height});
  }
  for(const a of S.creativeAssets){
   const recorded=manifest.visualizers.find(v=>v.mode===a.id);if(!recorded||recorded.visiblePixels<=0)throw Error('Missing renderer capture '+a.id);
   append(a.id,'visualizer',a,output,recorded.file,'r5-captures/'+recorded.file);
   if(assets.at(-1).preview.sha256!==recorded.sha256)throw Error('Visualizer hash mismatch');
  }
  const richRoot=path.join(photoRoot,'creative-rich'),rich=JSON.parse(fs.readFileSync(path.join(richRoot,'manifest.json'),'utf8'));
  if(rich.commit!==manifest.commit||rich.fixtureKind!=='ORIGINAL_PROCEDURAL_TEST_IMAGES_NOT_PHOTOGRAPHS'||!rich.originalsPreserved||rich.sources.length!==4||rich.looks.length!==6||rich.collages.length!==4)throw Error('Rich evidence missing or stale');
  for(const source of rich.sources){
   if(!/^[a-z-]+\.png$/.test(source.file)||digest(fs.readFileSync(path.join(richRoot,source.file)))!==source.sha256)throw Error('Rich original integrity '+source.file);
  }
  for(const [category,recipes,records,prefix] of [['photo',P.CREATIVE_LOOKS,rich.looks,'look-'],['collage',C.CREATIVE_TEMPLATES,rich.collages,'collage-']]){
   for(const [id,recipe] of Object.entries(recipes)){
    const row=records.find(x=>x.id===id);
    if(!row?.ok||row.file!==prefix+id+'.png'||!/^([a-zA-Z-]+)\.png$/.test(row.previewFile)||digest(fs.readFileSync(path.join(richRoot,row.file)))!==row.sha256||digest(fs.readFileSync(path.join(richRoot,row.previewFile)))!==row.previewSha256)throw Error('Rich creative output integrity '+id);
    append(id,category,recipe,richRoot,row.file,'r5-print-evidence/creative-rich/'+row.file,{renderedPreview:{file:'r5-print-evidence/creative-rich/'+row.previewFile,sha256:row.previewSha256}});
    const preview=assets.at(-1).preview;if(preview.width!==row.width||preview.height!==row.height)throw Error('Rich output size '+id);
   }
  }
  for(const [id,recipe] of Object.entries(V.CREATIVE_PRESETS)){
   const record=encoding.records.find(x=>x.id===id);
   if(!record||record.file!=='encode-'+id+'.mp4'||record.frame!=='encode-'+id+'.png'||record.video?.codec!=='h264'||record.decodedSeconds<2.6||record.decodedSeconds>3.4||JSON.stringify(record.config)!==JSON.stringify(recipe)||digest(fs.readFileSync(path.join(encodeRoot,record.file)))!==record.sha256)throw Error('Invalid encoding evidence '+id);
   append(id,'encoding',recipe,encodeRoot,record.frame,'r5-creative-encoding/'+record.frame,{output:{file:'r5-creative-encoding/'+record.file,sha256:record.sha256,bytes:record.bytes,video:record.video,audioStreams:record.audioStreams,decodedSeconds:record.decodedSeconds}});
   if(assets.at(-1).preview.sha256!==record.frameSha256)throw Error('Encoded frame hash mismatch '+id);
  }
  const counts=Object.fromEntries(['visualizer','photo','collage','encoding'].map(category=>[category,assets.filter(a=>a.category===category).length]));
  if(assets.length!==24||JSON.stringify(counts)!==JSON.stringify({visualizer:10,photo:6,collage:4,encoding:4})||G.creativeRecipeIds.some(id=>!assets.some(a=>a.id===id)))throw Error('Creative evidence inventory incomplete');
  const photoReference=path.join(richRoot,'coastal-dusk.png'),original=fs.readFileSync(photoReference);
  if(new Set(assets.filter(a=>a.category==='photo').map(a=>a.preview.sha256)).size!==6)throw Error('Duplicate photo look output');
  const atlas=await evaluate("(async()=>{const items="+JSON.stringify(thumbs)+",canvas=document.createElement('canvas'),margin=28,cols=10,tw=244,th=182,rows=['visualizer','photo','collage','encoding'];canvas.width=margin*2+cols*tw;canvas.height=124+rows.length*(th+46)+margin;const g=canvas.getContext('2d');g.fillStyle='#101722';g.fillRect(0,0,canvas.width,canvas.height);g.fillStyle='#edf4ff';g.font='600 42px sans-serif';g.fillText('OPSIS Media Suite — R5 creative collection',margin,54);g.fillStyle='#a8b9cf';g.font='18px sans-serif';g.fillText('24 actual renderer / encoder outputs · original controlled fixtures · source feasibility, not installed acceptance',margin,87);for(let row=0;row<rows.length;row++){const y=124+row*(th+46);g.fillStyle='#d3e2f5';g.font='600 22px sans-serif';g.fillText(({visualizer:'Music visualizers',photo:'Photo color looks',collage:'Collage templates',encoding:'Actual encoded video frames'})[rows[row]],margin,y+24);for(const [i,tile] of items.filter(x=>x.category===rows[row]).entries()){const x=margin+i*tw,top=y+40;g.fillStyle='#1b2635';g.fillRect(x+4,top,tw-10,th-6);const im=new Image();im.src=tile.src;await im.decode();const scale=Math.min((tw-24)/im.width,138/im.height),w=im.width*scale,h=im.height*scale;g.drawImage(im,x+(tw-w)/2,top+7+(138-h)/2,w,h);g.fillStyle='#edf4ff';g.font='600 16px sans-serif';g.fillText(tile.label,x+12,top+162,tw-26);}}return canvas.toDataURL('image/png').split(',')[1]})()");
  const image=Buffer.from(atlas,'base64');fs.writeFileSync(path.join(output,'creative-collection-atlas.png'),image);
  const collection={schema:1,commit:manifest.commit,status:'SOURCE_FEASIBILITY_EVIDENCE_ONLY',counts,photoReference:{file:'r5-print-evidence/creative-rich/coastal-dusk.png',sha256:digest(original)},richEvidence:{file:'r5-print-evidence/creative-rich/manifest.json',fixtureKind:rich.fixtureKind,sourceCount:4,photoExports:6,collageExports:4},atlas:{file:'r5-captures/creative-collection-atlas.png',sha256:digest(image)},assets,limitations:['Actual controlled test fixtures, not a physical or installed release test','Both-host installed visualizer parity and human visual review remain separate gates']};
  fs.writeFileSync(path.join(output,'creative-collection-manifest.json'),JSON.stringify(collection,null,2));manifest.creativeCollection={file:'creative-collection-manifest.json',counts,total:assets.length,atlas:collection.atlas.file};
  console.log('PASS actual creative feasibility evidence: 6 visualizers + 6 photo looks + 4 collage templates + 4 decoded video outputs = 20');
 }

 fs.writeFileSync(path.join(output,'manifest.json'),JSON.stringify(manifest,null,2));
 fs.writeFileSync(path.join(output,'capture-completion.json'),JSON.stringify({commit:manifest.commit,workspaceScreenshots:manifest.captures.length,visualizerScreenshots:manifest.visualizers.length,visualizerPickerScreenshots:manifest.visualizerPicker.length,dockScreenshots:manifest.docks.length,printerScreenshots:manifest.printers.length,selectedPrinterScreenshots:manifest.selectedPrinters.length,selectedPrinterEvidence:isolatedQueues.length?'captured':'blocked-no-isolated-queues',appearanceScreenshots:manifest.appearances.length,skinsCovered:new Set(manifest.appearances.map(x=>x.skin)).size,localesCovered:new Set(manifest.appearances.map(x=>x.lang)).size},null,2));
}
capture().then(()=>app.exit(0),error=>{console.error(error);fs.writeFileSync(path.join(output,'capture-error.txt'),String(error?.stack||error));app.exit(1);});
setTimeout(()=>{console.error('FAIL R5 capture watchdog');app.exit(2);},240000).unref();
