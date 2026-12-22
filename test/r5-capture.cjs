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
 // Actual shared Canvas renderer, driven by controlled test samples.
 // No claim that these samples are recordings of real music.
 manifest.visualizers=[];
 const modes=await evaluate("OpsisSharedVisualizers.modes.slice()");
 for(const mode of modes){
  console.log('CAPTURE visualizer '+mode);
  const payload=await evaluate("(async()=>{const c=document.createElement('canvas');c.width=960;c.height=540;const ctx=c.getContext('2d'),engine=OpsisSharedVisualizers.create(),freq=Uint8Array.from({length:1024},(_,i)=>i<16?240:Math.round(65+150*Math.exp(-i/480)*(0.5+0.5*Math.sin(i/17)))),wave=Uint8Array.from({length:1024},(_,i)=>Math.round(128+75*Math.sin(i/21)+25*Math.sin(i/7)));let best=null;for(let frame=0;frame<36;frame++){engine.draw(MODE,ctx,c.width,c.height,freq,wave,OpsisSharedVisualizers.defaultPalette,1);if(frame%4===0||frame===35){const pixels=ctx.getImageData(0,0,c.width,c.height).data;let visible=0;for(let i=3;i<pixels.length;i+=4)if(pixels[i])visible++;if(visible>(best?.visible||0))best={png:c.toDataURL('image/png').split(',')[1],visible};}await new Promise(r=>setTimeout(r,25));}if(!best)throw Error('Empty visualizer '+MODE);return best;})()".replaceAll('MODE',JSON.stringify(mode)));
  const file='visualizer-'+mode+'.png',bytes=Buffer.from(payload.png,'base64');
  fs.writeFileSync(path.join(output,file),bytes);
  manifest.visualizers.push({mode,file,samples:'controlled deterministic frequency/waveform test vector; particles retain native randomness',visiblePixels:payload.visible,sha256:crypto.createHash('sha256').update(bytes).digest('hex')});
  fs.writeFileSync(path.join(output,'manifest.json'),JSON.stringify(manifest,null,2));
 }
 if(manifest.visualizers.length!==20)throw Error('Incomplete visualizer capture set');
 console.log('PASS actual shared Canvas renderer captures 20/20');
 fs.writeFileSync(path.join(output,'capture-completion.json'),JSON.stringify({commit:manifest.commit,workspaceScreenshots:manifest.captures.length,visualizerScreenshots:manifest.visualizers.length,dockScreenshots:manifest.docks.length,printerScreenshots:manifest.printers.length,selectedPrinterScreenshots:manifest.selectedPrinters.length,selectedPrinterEvidence:isolatedQueues.length?'captured':'blocked-no-isolated-queues'},null,2));
}
capture().then(()=>app.exit(0),error=>{console.error(error);fs.writeFileSync(path.join(output,'capture-error.txt'),String(error?.stack||error));app.exit(1);});
setTimeout(()=>{console.error('FAIL R5 capture watchdog');app.exit(2);},240000).unref();
