'use strict';
// Candidate-only harness, loaded from the actual main entrypoint in CI.
const {app,BrowserWindow}=require('electron');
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
 manifest.visualizers=[];
 const modes=await evaluate("OpsisSharedVisualizers.modes.slice()");
 for(const mode of modes){
  console.log('CAPTURE visualizer '+mode);
  const payload=await evaluate("(async()=>{const c=document.createElement('canvas');c.width=960;c.height=540;const ctx=c.getContext('2d'),engine=OpsisSharedVisualizers.create(),freq=Uint8Array.from({length:1024},(_,i)=>i<16?240:Math.round(65+150*Math.exp(-i/480)*(0.5+0.5*Math.sin(i/17)))),wave=Uint8Array.from({length:1024},(_,i)=>Math.round(128+75*Math.sin(i/21)+25*Math.sin(i/7)));let best=null;for(let frame=0;frame<36;frame++){engine.draw(MODE,ctx,c.width,c.height,freq,wave,OpsisSharedVisualizers.defaultPalette,1,[wave,Uint8Array.from({length:1024},(_,i)=>Math.round(128+65*Math.cos(i/19)))]);if(frame%4===0||frame===35){const pixels=ctx.getImageData(0,0,c.width,c.height).data;let visible=0;for(let i=3;i<pixels.length;i+=4)if(pixels[i])visible++;if(visible>(best?.visible||0))best={png:c.toDataURL('image/png').split(',')[1],visible};}await new Promise(r=>setTimeout(r,25));}if(!best)throw Error('Empty visualizer '+MODE);return best;})()".replaceAll('MODE',JSON.stringify(mode)));
  const file='visualizer-'+mode+'.png',bytes=Buffer.from(payload.png,'base64');
  fs.writeFileSync(path.join(output,file),bytes);
  manifest.visualizers.push({mode,file,samples:'controlled deterministic frequency/waveform and L/R test vectors; particles retain native randomness',visiblePixels:payload.visible,sha256:crypto.createHash('sha256').update(bytes).digest('hex')});
  fs.writeFileSync(path.join(output,'manifest.json'),JSON.stringify(manifest,null,2));
 }
 if(manifest.visualizers.length!==26)throw Error('Incomplete visualizer capture set');
 console.log('PASS actual shared Canvas renderer captures 26/26');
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
 if(picker?.state!=='ready'||picker.ready!==26||picker.items!==27||!picker.visible||!picker.images||!picker.note||picker.live!==1)throw Error('Incomplete actual visualizer picker '+JSON.stringify(picker));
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
 console.log('PASS actual picker: 26 rendered thumbnails, one Album Art entry, one live canvas, persistence and close lifecycle');
 // A single convenient image of every actual rendered thumbnail.
 const atlas=await evaluate("(async()=>{const cards=[...document.querySelectorAll('#visPickerGrid button[data-preview=ready]')],c=document.createElement('canvas'),cols=4,tileW=320,tileH=218,margin=28,header=110;c.width=cols*tileW+2*margin;c.height=header+Math.ceil(cards.length/cols)*tileH+margin;const g=c.getContext('2d');g.fillStyle='#101722';g.fillRect(0,0,c.width,c.height);g.fillStyle='#edf4ff';g.font='600 38px sans-serif';g.fillText('OPSIS Media Suite — Visualizer collection',margin,50);g.font='18px sans-serif';g.fillStyle='#a8b9cf';g.fillText('26 production renderer previews · controlled synthetic signal · Album Art excluded',margin,84);for(let i=0;i<cards.length;i++){const card=cards[i],img=card.querySelector('img');await img.decode();const x=margin+(i%cols)*tileW,y=header+Math.floor(i/cols)*tileH;g.fillStyle='#1b2635';g.fillRect(x+4,y+4,tileW-12,tileH-12);g.drawImage(img,x+10,y+10,tileW-24,166);g.fillStyle='#edf4ff';g.font='600 16px sans-serif';g.fillText(card.lastElementChild.textContent,x+12,y+196,tileW-28);}return c.toDataURL('image/png').split(',')[1]})()");
 const atlasBytes=Buffer.from(atlas,'base64');fs.writeFileSync(path.join(output,'visualizer-atlas.png'),atlasBytes);
 manifest.visualizerAtlas={file:'visualizer-atlas.png',modes:26,sha256:crypto.createHash('sha256').update(atlasBytes).digest('hex')};
 const region=await evaluate("(()=>{const c=document.createElement('canvas');c.width=640;c.height=360;const g=c.getContext('2d');g.fillStyle='#123456';g.fillRect(0,0,640,360);const e=OpsisSharedVisualizers.create(),f=new Uint8Array(512).fill(220),t=new Uint8Array(256).fill(128);for(const mode of OpsisSharedVisualizers.modes)e.drawRegion(mode,g,40,50,550,250,f,t);return [...g.getImageData(2,2,1,1).data].join(',')==='18,52,86,255'})()");
 if(!region)throw Error('Shared region renderer changed unrelated desktop pixels');
 console.log('PASS real Canvas region isolation and complete visualizer atlas');
 fs.writeFileSync(path.join(output,'manifest.json'),JSON.stringify(manifest,null,2));
 fs.writeFileSync(path.join(output,'capture-completion.json'),JSON.stringify({commit:manifest.commit,workspaceScreenshots:manifest.captures.length,visualizerScreenshots:manifest.visualizers.length,visualizerPickerScreenshots:manifest.visualizerPicker.length,dockScreenshots:manifest.docks.length,printerScreenshots:manifest.printers.length,selectedPrinterScreenshots:manifest.selectedPrinters.length,selectedPrinterEvidence:isolatedQueues.length?'captured':'blocked-no-isolated-queues',appearanceScreenshots:manifest.appearances.length,skinsCovered:new Set(manifest.appearances.map(x=>x.skin)).size,localesCovered:new Set(manifest.appearances.map(x=>x.lang)).size},null,2));
}
capture().then(()=>app.exit(0),error=>{console.error(error);fs.writeFileSync(path.join(output,'capture-error.txt'),String(error?.stack||error));app.exit(1);});
setTimeout(()=>{console.error('FAIL R5 capture watchdog');app.exit(2);},240000).unref();
