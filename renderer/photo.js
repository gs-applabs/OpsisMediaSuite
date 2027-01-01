'use strict';
// Photo enhancement tab (2.3.0): live preview on a downscaled copy, export at the original resolution. The maths is in photolib.js (unit-tested);
// this file only handles files, canvases and the controls. The original file is never modified: export always asks for a new file name.

(function () {
  const P = window.WaveframePhoto;
  const api = window.waveframe;
  const $ = (id) => document.getElementById(id);
  const SLIDERS = [
    ['exposure', -2, 2, 0.05], ['contrast', -100, 100, 1], ['highlights', -100, 100, 1], ['shadows', -100, 100, 1],
    ['saturation', -100, 100, 1], ['temperature', -100, 100, 1], ['tint', -100, 100, 1], ['sharpen', 0, 100, 1], ['denoise', 0, 100, 1],
    ['black', 0, 254, 1], ['white', 1, 255, 1], ['gamma', 0.2, 3, 0.01], ['vibrance', -100, 100, 1], ['sepia', 0, 100, 1], ['vignette', 0, 100, 1], ['straighten',-15,15,0.5],['perspectiveX',-100,100,1],['perspectiveY',-100,100,1],['red',-100,100,1], ['green',-100,100,1], ['blue',-100,100,1], ['clarity',-100,100,1],
    ['hue',-180,180,1], ['curveShadows',-100,100,1], ['curveMidtones',-100,100,1], ['curveHighlights',-100,100,1], ['grain',0,100,1], ['grainSize',1,5,0.5], ['dehaze',-100,100,1],
  ];
  // Collapsible sections in the order photo editors use; every slider belongs to exactly one.
  const GROUPS = {
    light: ['exposure', 'contrast', 'highlights', 'shadows', 'black', 'white', 'gamma'],
    curve: ['curveShadows', 'curveMidtones', 'curveHighlights'],
    color: ['temperature', 'tint', 'saturation', 'vibrance', 'hue', 'red', 'green', 'blue', 'sepia'],
    detail: ['sharpen', 'denoise', 'clarity', 'dehaze'],
    effects: ['vignette', 'grain', 'grainSize'],
    geometry: ['straighten', 'perspectiveX', 'perspectiveY'],
  };
  const CROPS = [['none', null], ['free', null], ['1:1', 1], ['4:3', 4 / 3], ['3:2', 3 / 2], ['16:9', 16 / 9], ['3:4', 3 / 4], ['2:3', 2 / 3], ['9:16', 9 / 16]];
  const fmt = (s, vars) => Object.entries(vars || {}).reduce((acc, [k, v]) => acc.split(`{${k}}`).join(String(v)), s);

  let openGeneration = 0,opening=false,picking=false,exportController=null,exportPhase='idle',captureToken=null,captureDate=null;
  let bmp = null, name = 'photo', params = P.defaults(), cropKey = 'none', preview = null, orig = null, raf = 0, comparing = false, sideBySide=false, built = false, busy = false;

  let savedSignature=P.editSignature(params,cropKey),sessionRecipe=null;
  let histogramStats=null;
  let collage=null,photoPrinter=null,paperPreviewKey=null;
  let sourceColorProfile=null,proofProfile=null,proofName='',proofError=false,proofReading=null,proofEpoch=0;
  let virtualSource=null,virtualCopies=[],virtualAvailable=true,virtualBusy=false,virtualMessage='';
  let gallery=[],galleryIndex=0,galleryGeneration=0,galleryLimited=false,galleryFromFolder=false,currentPhotoPath=null,galleryThumbTask=Promise.resolve();
  const thumbnailCache=P.createThumbnailCache(),galleryRatings=new Map(),RATING_KEY='waveframe.photo.ratings';
  let ratingLibrary=new Map(),ratingAvailable=true,ratingError=false,ratingBusy=false;
  const RECIPE_LIBRARY_KEY='waveframe.photo.recipes';
  let recipeLibrary=[],recipeLibraryAvailable=true,recipeLibraryBusy=false,recipeLibraryMessage='';
  function hasUnsavedEdits(){return !!bmp&&P.editSignature(params,cropKey)!==savedSignature;}
  // Bind consent to the actual document and its effective edit snapshot.
  // Never discard changes made after the prompt or during asynchronous decode.
  function documentGuard(){
    const source=bmp,signature=P.editSignature(params,cropKey);
    return ()=>{const ok=bmp===source&&P.editSignature(params,cropKey)===signature;if(!ok)info(t('ph.editsChanged'));return ok;};
  }
  async function allowReplace(guard){if(!hasUnsavedEdits())return guard();return await showConfirmDialog(t('ph.replaceTitle'),t('ph.replaceBody'))&&guard();}
  let history=P.createHistory({params,cropKey}),view={scale:1,x:0,y:0},pan=null;
  function updateViewport(){
    const c=$('phCanvas'),box=$('phDrop');
    view=P.previewViewport(view.scale,view.x,view.y,c.clientWidth,c.clientHeight,box.clientWidth,box.clientHeight);
    c.style.transform='translate('+view.x+'px,'+view.y+'px) scale('+view.scale+')';
    $('phZoomValue').textContent=Math.round(view.scale*100)+'%';c.classList.toggle('zoomed',view.scale>1);
  }
  function resetViewport(){pan=null;view={scale:1,x:0,y:0};$('phZoom').value='100';$('phZoom').disabled=$('phZoomReset').disabled=!bmp||sideBySide;updateViewport();}
  function updateHistory(){ $('phUndo').disabled=!orig||!history.canUndo();$('phRedo').disabled=!orig||!history.canRedo(); }
  function syncActions(){
    const locked=opening||picking||busy;
    $('phCompare').disabled=!P.canHoldComparison(!!bmp,locked,sideBySide,photoVisible());
    $('phCompareSide').disabled=!bmp||locked;
    if($('phCompare').disabled)setComparing(false);
    const count=params.redEyes?.length||0,retouchCount=params.retouch?.length||0,maskCount=params.masks?.length||0;
    $('phMaskApply').disabled=!bmp||locked||maskCount>=P.MAX_MASKS;
    $('phMaskClear').disabled=!bmp||locked||!maskCount;
    $('phMaskPick').disabled=!bmp||locked||sideBySide;
    $('phMaskCount').textContent=maskCount+' / '+P.MAX_MASKS;
    $('phRetouchApply').disabled=!bmp||locked||retouchCount>=P.MAX_RETOUCH;
    $('phRetouchClear').disabled=!bmp||locked||!retouchCount;
    $('phRetouchSource').disabled=$('phRetouchTarget').disabled=!bmp||locked||sideBySide;
    $('phRetouchCount').textContent=retouchCount+' / '+P.MAX_RETOUCH;
    $('phWatermarkApply').disabled=!bmp||locked;
    $('phWatermarkClear').disabled=!bmp||locked||!params.watermark;
    $('phRedEyeApply').disabled=!bmp||locked||count>=P.MAX_RED_EYES;
    $('phRedEyeClear').disabled=!bmp||locked||!count;
    $('phRedEyePick').disabled=!bmp||locked||sideBySide;
    $('phRedEyeCount').textContent=count+' / '+P.MAX_RED_EYES;
    $('phOpen').disabled=locked;
    $('phSave').disabled=$('phCloseMedia').disabled=$('phPdf').disabled=$('phPhotoPrintPreview').disabled=!bmp||locked;
    syncPaperPreview();
    photoPrinter?.sync();$('phPhotoPrint').disabled=!bmp||locked||!photoPrinter?.available();
    for(const id of ['phPdfPaper','phPdfOrientation','phPdfMargin','phPdfFit'])$(id).disabled=!bmp||locked;
    $('phRecipeCopy').disabled=!bmp||locked;
    const noGroups=recipeGroups().length===0;
    $('phRecipePaste').disabled=!bmp||locked||!sessionRecipe||noGroups;
    for(const group of Object.keys(P.RECIPE_GROUPS))$('phRecipeGroup_'+group).disabled=locked;
    $('phRecipeGroupAll').disabled=locked;
    $('phRecipeGroupStatus').textContent=t(noGroups?'ph.recipeGroupNone':'ph.recipeGroupHint');
    $('phRecipeClear').disabled=locked||!sessionRecipe;
    $('phRecipeState').setAttribute('data-i18n',sessionRecipe?'ph.recipeReady':'ph.recipeEmpty');$('phRecipeState').textContent=t(sessionRecipe?'ph.recipeReady':'ph.recipeEmpty');
    for(const id of ['phLook','phLookStrength','phLookApply'])$(id).disabled=!bmp||locked;
    syncRecipeLibrary();syncGalleryActions();syncVirtualCopies();syncProof();syncLookPreview();
  }
  function recipeGroups(){return Object.keys(P.RECIPE_GROUPS).filter(g=>$('phRecipeGroup_'+g).checked);}
  function visibleGallery(){return P.galleryView(gallery,$('phGalleryQuery').value,$('phGallerySort').value,galleryRatings,Number($('phGalleryRatingFilter').value));}
  let batchController=null,activeBatchToken=null,batchReport=[],batchSummary=null;
  // One demand-driven timer; use the approved gallery and existing transactional
  // image decoder. Never auto-discard edits or keep a hidden slideshow alive.
  let slideEpoch=0,slideActive=false,slideTimer=null;
  function canSlide(){return photoVisible()&&!opening&&!picking&&!busy&&!hasUnsavedEdits();}
  function syncSlideshow(){
    const b=$('phGallerySlideshow');
    b.setAttribute('aria-pressed',String(slideActive));
    b.disabled=!slideActive&&(!canSlide()||!P.galleryNeighbor(visibleGallery(),currentPhotoPath,1));
  }
  function stopSlideshow(){
    if(!slideActive)return;
    slideActive=false;++slideEpoch;
    if(slideTimer!==null){clearTimeout(slideTimer);slideTimer=null;}
    syncSlideshow();
  }
  function queueSlide(epoch,delay=3000){
    if(!slideActive||epoch!==slideEpoch)return;
    slideTimer=setTimeout(()=>{slideTimer=null;void advanceSlide(epoch);},delay);
  }
  async function advanceSlide(epoch){
    const live=()=>slideActive&&epoch===slideEpoch&&photoVisible();
    if(!live()||!canSlide()){if(epoch===slideEpoch)stopSlideshow();return;}
    const next=P.galleryNeighbor(visibleGallery(),currentPhotoPath,1);
    if(!next){stopSlideshow();return;}
    // The guard is checked again after asynchronous read and decode.
    let opened=false;
    try{opened=await openPath(next.path,true,live);}catch{}
    if(!live())return;
    if(!opened||hasUnsavedEdits()){stopSlideshow();return;}
    queueSlide(epoch);
  }
  function toggleSlideshow(){
    if(slideActive){stopSlideshow();return;}
    if(!canSlide()||!P.galleryNeighbor(visibleGallery(),currentPhotoPath,1))return;
    slideActive=true;const epoch=++slideEpoch;syncSlideshow();
    queueSlide(epoch,visibleGallery().some(r=>r.path===currentPhotoPath)?3000:0);
  }
  const galleryViewKey='waveframe.photoGalleryView';
  function galleryLabels(){return OpsisFeatureGuide.photoGalleryUi(WaveframeBackup.readPreference(localStorage,'waveframe.lang','el'));}
  function syncGalleryPresentation(){
    const labels=galleryLabels(),mode=WaveframeBackup.readPreference(localStorage,galleryViewKey,'grid');
    $('phGalleryItems').dataset.galleryView=mode;
    $('phGalleryView').setAttribute('aria-label',labels.view);
    for(const button of $('phGalleryView').querySelectorAll('[data-photo-gallery-view]')){
      button.textContent=labels[button.dataset.photoGalleryView];
      button.setAttribute('aria-pressed',String(button.dataset.photoGalleryView===mode));
    }
  }
  let gallerySummarySignature='';
  function syncGallerySummary(visible){
    const labels=galleryLabels(),summary=P.gallerySummary(gallery,visible,galleryRatings),signature=JSON.stringify([labels,summary]);
    if(signature===gallerySummarySignature)return;
    gallerySummarySignature=signature;
    const box=$('phGallerySummary'),dist=$('phGalleryRatingDistribution');
    box.replaceChildren();dist.replaceChildren();dist.setAttribute('aria-label',labels.distribution);
    for(const [key,value] of [['photos',summary.total],['results',summary.visible],['rated',summary.rated],['unrated',summary.unrated]]){
      const cell=document.createElement('div'),label=document.createElement('dt'),count=document.createElement('dd');
      label.textContent=labels[key];count.textContent=String(value);cell.append(label,count);box.append(cell);
    }
    for(let i=5;i>=0;i--){
      const row=document.createElement('div');row.className='ph-rating-bin';
      const label=document.createElement('span');label.textContent=i+' ★';
      const track=document.createElement('span');track.className='ph-rating-track';track.setAttribute('aria-hidden','true');
      const fill=document.createElement('span');fill.style.width=(summary.total?100*summary.bins[i]/summary.total:0)+'%';track.append(fill);
      const count=document.createElement('span');count.textContent=String(summary.bins[i]);row.append(label,track,count);dist.append(row);
    }
    const empty=$('phGalleryNoMatch');empty.textContent=labels.empty;empty.hidden=!gallery.length||visible.length!==0;
  }
  function syncGalleryActions(){
    const locked=opening||picking||busy||ratingBusy;
    $('phGalleryPick').disabled=$('phGalleryFolder').disabled=locked;
    $('phGalleryClear').disabled=locked||!gallery.length;
    $('phGalleryQuery').disabled=$('phGallerySort').disabled=$('phGalleryRatingFilter').disabled=locked||!gallery.length;
    $('phGalleryRating').disabled=locked||ratingBusy||!WaveframeBackup.canPersist(RATING_KEY)||!ratingAvailable||!gallery.some(row=>row.path===currentPhotoPath&&row.ratingKey);
    $('phGalleryRatingReset').disabled=locked||ratingBusy||!WaveframeBackup.canPersist(RATING_KEY)||(!ratingLibrary.size&&ratingAvailable);
    $('phGalleryRatingStatus').textContent=t(ratingError||!ratingAvailable?'ph.galleryRatingError':'ph.galleryRatingHint');
    $('phGalleryRating').value=String(galleryRatings.get(currentPhotoPath)||0);
    const visible=visibleGallery(),page=P.galleryPage(visible,galleryIndex);
    syncGalleryPresentation();syncGallerySummary(visible);
    $('phGalleryBatchRating').disabled=$('phGalleryBatchRatingApply').disabled=locked||!WaveframeBackup.canPersist(RATING_KEY)||!ratingAvailable||!visible.length||!visible.every(r=>r.ratingKey);
    $('phBatchStart').disabled=locked||!visible.length||!selectedRecipe()||!recipeGroups().length||recipeLibraryBusy||!recipeLibraryAvailable||!WaveframeBackup.canPersist(RECIPE_LIBRARY_KEY);
    $('phBatchSession').disabled=locked||!visible.length||!sessionRecipe||!recipeGroups().length;
    const prefix=$('phCopyPrefix').value;
    $('phCopyPrefix').disabled=locked||!visible.length;
    const names=P.batchCopyPlan(prefix,visible);
    $('phCopyStart').disabled=locked||!names;
    $('phCopyPreview').textContent=!names?'':names.length===1?names[0]:names[0]+' … '+names.at(-1);
    $('phBatchCancel').disabled=!batchController||batchController.signal.aborted;
    $('phGalleryPrev').disabled=locked||page.index===0;
    $('phGalleryNext').disabled=locked||page.index+1>=page.count;
    $('phGalleryImagePrev').disabled=locked||!P.galleryNeighbor(visible,currentPhotoPath,-1);
    $('phGalleryImageNext').disabled=locked||!P.galleryNeighbor(visible,currentPhotoPath,1);
    syncSlideshow();collage?.sync();
    $('phGalleryPage').textContent=visible.length?String(page.index+1)+' / '+page.count+' · '+visible.length+' / '+gallery.length:'0 / '+gallery.length;
    $('phGalleryHint').textContent=t(galleryFromFolder?(galleryLimited?'ph.galleryFolderLimited':'ph.galleryFolderHint'):(galleryLimited?'ph.galleryLimited':'ph.galleryHint'));
    for(const button of $('phGalleryItems').querySelectorAll('button')){
      button.disabled=locked;button.setAttribute('aria-pressed',String(visible[Number(button.dataset.index)]?.path===currentPhotoPath));
    }
  }
  function renderGallery(){
    const generation=++galleryGeneration,page=P.galleryPage(visibleGallery(),galleryIndex);galleryIndex=page.index;
    const box=$('phGalleryItems'),focused=box.contains(document.activeElement)?document.activeElement.closest('button[data-index]'):null;
    const priorPath=focused?.dataset.galleryPath,priorIndex=Number(focused?.dataset.index),scroll=box.scrollTop;
    box.replaceChildren();const pending=[];
    for(const [offset,row] of page.rows.entries()){
      const button=document.createElement('button');button.type='button';button.className='small-btn opsis-ui6-tile';button.dataset.index=String(page.index*P.GALLERY_PAGE+offset);button.dataset.galleryPath=row.path;
      const img=document.createElement('img');img.width=64;img.height=48;img.alt='';img.hidden=true;
      const caption=document.createElement('span');caption.className='ph-gallery-caption';caption.textContent=row.name;button.title=row.name;
      const rating=galleryRatings.get(row.path)||0,mark=document.createElement('small');mark.className='ph-gallery-rating';mark.textContent='★ '+rating+'/5';
      const detail=document.createElement('span');detail.className='ph-gallery-tile-detail';detail.append(caption,mark);
      const artwork=document.createElement('span');artwork.className='ph-gallery-artwork';artwork.append(img);button.append(artwork,detail);
      button.setAttribute('aria-label',row.name+' — '+rating+'/5');
      button.addEventListener('click',()=>{if(!button.disabled&&row.path!==currentPhotoPath)void openPath(row.path);});box.append(button);pending.push({row,img});
    }
    syncGalleryActions();box.scrollTop=scroll;
    if(focused){
      const buttons=[...box.querySelectorAll('button[data-index]')];
      const next=buttons.find(b=>b.dataset.galleryPath===priorPath)||buttons.find(b=>Number(b.dataset.index)>=priorIndex)||buttons.at(-1);
      (next||$('phGalleryQuery')).focus({preventScroll:true});
    }
    // Serialize across page generations too: a new page must not race the
    // main-process single-flight decoder while an older request settles.
    galleryThumbTask=galleryThumbTask.catch(()=>{}).then(async()=>{for(const {row,img} of pending){
      if(generation!==galleryGeneration)return;
      if(batchController)return;
      const cached=thumbnailCache.get(row.path),raw=await api.photoThumbnail(row.path,cached?.version||'').catch(()=>null);
      if(generation!==galleryGeneration||batchController)return;
      const src=raw?.unchanged&&cached?.version===raw.version?cached.src:await thumbnailSource(raw?.payload);
      if(generation!==galleryGeneration||batchController)return;
      if(typeof src==='string'&&src.startsWith('data:image/png;base64,')&&src.length<180000){
        thumbnailCache.put(row.path,raw.version,src);img.src=src;img.hidden=false;
      }else thumbnailCache.remove(row.path);
    }});
  }
  async function thumbnailSource(raw){
    if(typeof raw==='string')return raw;
    if(!raw||!['webp','bmp','gif','avif'].includes(raw.kind)||!(raw.bytes instanceof ArrayBuffer)||raw.bytes.byteLength>8*1024*1024)return null;
    const d=P.thumbnailHeader(new Uint8Array(raw.bytes,0,Math.min(raw.bytes.byteLength,1024*1024)),raw.kind);
    if(!d||!P.thumbnailPayloadAllowed(new Uint8Array(raw.bytes),raw.kind))return null;
    let image=null,canvas=null;
    try{
      image=await createImageBitmap(new Blob([raw.bytes],{type:'image/'+raw.kind}),{imageOrientation:'from-image'});
      if(!P.validImageSize(image.width,image.height)||image.width*image.height>8e6||Math.max(image.width,image.height)>8192)return null;
      const scale=Math.min(1,128/Math.max(image.width,image.height));canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
      canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
      return canvas.toDataURL('image/png');
    }catch{return null;}finally{image?.close();if(canvas){canvas.width=0;canvas.height=0;}}
  }
  function loadRatings(){
    try{const parsed=P.parseRatingLibrary(localStorage.getItem(RATING_KEY));ratingAvailable=parsed!==null;ratingLibrary=parsed||new Map();}
    catch{ratingAvailable=false;ratingLibrary=new Map();}
    galleryRatings.clear();
    for(const row of gallery){const value=ratingLibrary.get(row.ratingKey);if(value)galleryRatings.set(row.path,value);}
  }
  function saveRating(path,value){
    const row=gallery.find(r=>r.path===path);if(!ratingAvailable||!row?.ratingKey||!WaveframeBackup.canPersist(RATING_KEY))return false;
    const raw=P.updateRatingLibrary(ratingLibrary,row.ratingKey,value);if(raw===null)return false;
    try{localStorage.setItem(RATING_KEY,raw);loadRatings();return ratingAvailable;}catch{return false;}
  }
  function setGallery(rows,limited=false,folder=false){
    const clean=P.galleryRows(rows);if(!clean)return false;
    stopSlideshow();thumbnailCache.clear();galleryRatings.clear();$('phGalleryRatingFilter').value='0';batchReport=[];batchSummary=null;renderBatchReport();
    collage?.invalidateSources();gallery=clean;galleryIndex=0;galleryLimited=limited===true;galleryFromFolder=folder===true;ratingError=false;loadRatings();
    $('phGalleryQuery').value='';$('phGallerySort').value=folder?'nameAsc':'selection';
    renderGallery();return true;
  }
  // Append newly picked photos; the collage keeps its work, unlike a fresh selection.
  function addGalleryRows(rows){
    const clean=P.galleryRows([...gallery,...rows]);if(!clean)return null;
    const added=clean.slice(0,P.GALLERY_LIMIT),known=new Set(added.map(r=>r.path.toLowerCase()));
    gallery=added;loadRatings();$('phGalleryQuery').value='';renderGallery();
    return rows.filter(r=>known.has(r.path.toLowerCase())).map(r=>added.find(a=>a.path.toLowerCase()===r.path.toLowerCase()).path);
  }
  function virtualLabels(){return OpsisFeatureGuide.virtualCopyUi(document.documentElement.lang);}
  function selectedVirtual(){return virtualCopies.find(r=>r.source===virtualSource&&r.name===$('phVirtualSelect').value);}
  function syncVirtualCopies(){
    const l=virtualLabels(),select=$('phVirtualSelect'),selected=select.value;
    $('phVirtualTitle').textContent=l.title;$('phVirtualNameLabel').textContent=l.name;$('phVirtualSelectLabel').textContent=l.title;
    $('phVirtualSave').textContent=l.save;$('phVirtualApply').textContent=l.apply;$('phVirtualDelete').textContent=l.remove;
    const matching=virtualCopies.filter(r=>r.source===virtualSource);
    const signature=JSON.stringify([l.choose,matching.map(r=>r.name)]);
    if(select.dataset.signature!==signature){
      select.dataset.signature=signature;select.replaceChildren(new Option(l.choose,''));
      for(const row of matching)select.add(new Option(row.name,row.name));
      select.value=matching.some(r=>r.name===selected)?selected:'';
    }
    const blocked=opening||picking||busy||virtualBusy||!virtualAvailable||!WaveframeBackup.canPersist(P.VIRTUAL_KEY);
    $('phVirtualName').disabled=blocked||!bmp||!virtualSource||virtualCopies.length>=P.MAX_VIRTUAL_COPIES;
    $('phVirtualSave').disabled=$('phVirtualName').disabled;
    select.disabled=blocked||!matching.length;
    $('phVirtualApply').disabled=$('phVirtualDelete').disabled=blocked||!bmp||!selectedVirtual();
    $('phVirtualCount').textContent=matching.length+' / '+virtualCopies.length+' / '+P.MAX_VIRTUAL_COPIES;
    $('phVirtualStatus').textContent=!virtualAvailable?l.error:virtualMessage?l[virtualMessage]:!virtualSource?l.open:l.hint;
  }
  function loadVirtualCopies(){
    try{const data=P.parseVirtualCopies(localStorage.getItem(P.VIRTUAL_KEY));virtualAvailable=data!==null;virtualCopies=data||[];}catch{virtualAvailable=false;}
    syncVirtualCopies();
  }
  function persistVirtualCopies(rows){
    if(!virtualAvailable||!P.validVirtualCopies(rows))return false;
    const raw=JSON.stringify(rows);
    if(P.parseVirtualCopies(raw)===null||!WaveframeBackup.persist(localStorage,P.VIRTUAL_KEY,raw))return false;
    virtualCopies=rows;return true;
  }
  function selectedRecipe(){return recipeLibrary.find(row=>row.name===$('phRecipeSelect').value);}
  function syncRecipeLibrary(){
    const locked=opening||picking||busy||recipeLibraryBusy||!recipeLibraryAvailable||!WaveframeBackup.canPersist(RECIPE_LIBRARY_KEY);
    $('phRecipeName').disabled=locked||!bmp||recipeLibrary.length>=P.MAX_RECIPES;
    $('phRecipeSaveNamed').disabled=locked||!bmp||recipeLibrary.length>=P.MAX_RECIPES;
    $('phRecipeSelect').disabled=locked||!recipeLibrary.length;
    $('phRecipeApplyNamed').disabled=locked||!bmp||!selectedRecipe()||recipeGroups().length===0;
    $('phRecipeDeleteNamed').disabled=locked||!selectedRecipe();
    $('phRecipeLibraryStatus').textContent=t(!recipeLibraryAvailable?'ph.recipeLibraryError':recipeLibraryMessage||'ph.recipeLibraryHint');
  }
  function renderRecipeLibrary(selected=$('phRecipeSelect').value){
    const select=$('phRecipeSelect');select.replaceChildren();
    const empty=document.createElement('option');empty.value='';empty.textContent=t('ph.recipeChoose');select.append(empty);
    for(const row of recipeLibrary){const o=document.createElement('option');o.value=row.name;o.textContent=row.name;select.append(o);}
    select.value=recipeLibrary.some(r=>r.name===selected)?selected:'';syncRecipeLibrary();syncGalleryActions();
  }
  function loadRecipeLibrary(){
    try{const rows=P.parseRecipeLibrary(localStorage.getItem(RECIPE_LIBRARY_KEY));recipeLibraryAvailable=rows!==null;recipeLibrary=rows||[];}catch{recipeLibraryAvailable=false;}
    renderRecipeLibrary();
  }
  function persistRecipeLibrary(rows){
    if(!recipeLibraryAvailable||!WaveframeBackup.canPersist(RECIPE_LIBRARY_KEY)||!P.validRecipeLibrary(rows))return false;
    try{localStorage.setItem(RECIPE_LIBRARY_KEY,JSON.stringify(rows));recipeLibrary=rows;return true;}catch{return false;}
  }
  function pasteAppearance(recipe){
    if(!bmp||busy||opening||picking)return;
    const next=P.applyRecipe(params,recipe,recipeGroups());if(!next||P.editSignature(next,cropKey)===P.editSignature(params,cropKey))return;
    checkpoint();params=next;syncSliders();checkpoint();schedule();
  }
  function syncDocumentControls(){
    const empty=!bmp;
    for(const id of ['phAuto','phLook','phLookStrength','phLookApply','phReset','phCompare','phCompareSide','phRotL','phRotR','phFlipH','phFlipV','phCrop','phHistMode','phClipOverlay','phHslBand',...P.HSL_AXES.map(a=>'phHsl'+a),...SLIDERS.map(([key])=>'ph_'+key)])$(id).disabled=empty;
    $('phCanvas').tabIndex=empty?-1:0;
    syncCrop();updateHistory();syncActions();syncCurve();syncColorProfile();
  }
  function checkpoint(){if(!orig)return;history.push({params,cropKey});updateHistory();syncActions();}
  function restore(snapshot){params=snapshot.params;cropKey=snapshot.cropKey;$('phCrop').value=cropKey;syncCrop();syncSliders();updateHistory();syncActions();schedule();}
  const info = (text) => { $('phInfo').textContent = text || ''; };

  // A dot on a closed section shows that something inside it was changed.
  function markGroups() {
    const neutral = P.defaults();
    for (const [group, keys] of Object.entries(GROUPS)) {
      const all = group === 'color' ? [...keys, ...Object.keys(params).filter(k => k.startsWith('hsl'))] : keys;
      $(`phGroup_${group}`).classList.toggle('ph-changed', all.some(k => params[k] !== neutral[k]) || (group === 'curve' && !!params.curve));
    }
  }

  // The free tone curve editor is attached once the controls exist; syncSliders redraws it after undo, reset and looks.
  let syncCurve = () => {};
  function initCurveEditor() {
    const canvas = $('phCurveCanvas'), ctx = canvas.getContext('2d'), SIZE = canvas.width, PAD = 8, SPAN = SIZE - 2 * PAD;
    let selected = 0, drag = null, dirty = false, working = null;
    // A point placed on the diagonal is neutral and is stored as no curve, so the editor keeps its own list while it is being edited.
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const points = () => { if (working && same(P.normalizeCurve(working), params.curve)) return P.curvePoints(working); working = null; return P.curvePoints(params.curve); };
    const toX = (v) => PAD + v / 255 * SPAN, toY = (v) => SIZE - PAD - v / 255 * SPAN;
    const fromEvent = (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * SIZE, (e.clientY - r.top) / r.height * SIZE].map((v) => Math.min(255, Math.max(0, Math.round((v - PAD) / SPAN * 255)))); };
    const levelY = (y) => 255 - y;
    function draw() {
      const css = getComputedStyle(canvas), accent = css.getPropertyValue('--accent').trim() || '#7c6cf0', line = css.getPropertyValue('--panel-border').trim() || '#555', text = css.getPropertyValue('--text').trim() || '#ddd';
      ctx.clearRect(0, 0, SIZE, SIZE);
      ctx.lineWidth = 1; ctx.strokeStyle = line;
      for (let i = 0; i <= 4; i++) { const p = PAD + SPAN * i / 4; ctx.beginPath(); ctx.moveTo(p, PAD); ctx.lineTo(p, SIZE - PAD); ctx.moveTo(PAD, p); ctx.lineTo(SIZE - PAD, p); ctx.stroke(); }
      ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(toX(0), toY(0)); ctx.lineTo(toX(255), toY(255)); ctx.stroke(); ctx.setLineDash([]);
      const pts = points(), table = P.curveTable(pts);
      ctx.strokeStyle = accent; ctx.lineWidth = 2.5; ctx.beginPath();
      for (let x = 0; x < 256; x++) { if (x) ctx.lineTo(toX(x), toY(table[x])); else ctx.moveTo(toX(0), toY(table[0])); }
      ctx.stroke();
      pts.forEach(([x, y], i) => { ctx.beginPath(); ctx.arc(toX(x), toY(y), i === selected ? 6 : 4, 0, Math.PI * 2); ctx.fillStyle = i === selected ? text : accent; ctx.fill(); if (i === selected) { ctx.lineWidth = 2; ctx.strokeStyle = accent; ctx.stroke(); } });
    }
    function sync() {
      const pts = points(); selected = Math.min(selected, pts.length - 1);
      const empty = !bmp;
      $('phCurveIn').value = String(pts[selected][0]); $('phCurveOut').value = String(pts[selected][1]);
      $('phCurveIn').disabled = empty || selected === 0 || selected === pts.length - 1; $('phCurveOut').disabled = empty;
      $('phCurveAdd').disabled = empty || pts.length >= P.MAX_CURVE_POINTS;
      $('phCurveRemove').disabled = empty || selected === 0 || selected === pts.length - 1;
      $('phCurveReset').disabled = empty || !params.curve;
      if (!params.curve && working && working.length === 2) working = null;
      $('phCurveStatus').textContent = fmt(t('ph.curvePoint'), { n: selected + 1, total: pts.length });
      draw();
    }
    syncCurve = () => { working = null; sync(); };
    const apply = (next, commit) => { working = next; params = { ...params, curve: P.normalizeCurve(next) }; dirty = true; if (commit) { dirty = false; checkpoint(); } markGroups(); sync(); schedule(); };
    const finish = () => { if (dirty) { dirty = false; checkpoint(); } };
    canvas.addEventListener('pointerdown', (e) => {
      if (!bmp) return;
      const pts = points(), [x, y] = fromEvent(e), r = canvas.getBoundingClientRect(), reach = 10 / r.width * 255;
      let hit = -1, best = reach;
      pts.forEach(([px, py], i) => { const d = Math.hypot(px - x, py - levelY(y)); if (d <= best) { best = d; hit = i; } });
      if (hit < 0) { const added = P.addCurvePoint(points(), x, levelY(y)); if (!added) return; selected = added.index; apply(added.points, false); } else selected = hit;
      drag = { id: e.pointerId }; canvas.setPointerCapture(e.pointerId); canvas.focus(); sync(); e.preventDefault();
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      const [x, y] = fromEvent(e), next = P.moveCurvePoint(points(), selected, x, levelY(y));
      if (next) apply(next, false);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, () => { drag = null; finish(); });
    canvas.addEventListener('keydown', (e) => {
      if (!bmp) return;
      const pts = points(), step = e.shiftKey ? 10 : 1, [x, y] = pts[selected];
      const move = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key];
      if (move) { const next = P.moveCurvePoint(points(), selected, x + move[0], y + move[1]); if (next) apply(next, true); e.preventDefault(); return; }
      if (e.key === 'Delete' || e.key === 'Backspace') { const next = P.removeCurvePoint(points(), selected); if (next) { selected = Math.max(1, selected - 1); apply(next, true); } e.preventDefault(); return; }
      if (e.key === 'PageUp' || e.key === 'PageDown') { selected = (selected + (e.key === 'PageUp' ? 1 : -1) + pts.length) % pts.length; sync(); e.preventDefault(); }
    });
    $('phCurveIn').addEventListener('change', () => { const pts = points(); const next = P.moveCurvePoint(points(), selected, Number($('phCurveIn').value), pts[selected][1]); if (next) apply(next, true); else sync(); });
    $('phCurveOut').addEventListener('change', () => { const pts = points(); const next = P.moveCurvePoint(points(), selected, pts[selected][0], Number($('phCurveOut').value)); if (next) apply(next, true); else sync(); });
    $('phCurveAdd').addEventListener('click', () => {
      const pts = points(); let gap = 0; for (let i = 1; i < pts.length; i++) if (pts[i][0] - pts[i - 1][0] > pts[gap + 1][0] - pts[gap][0]) gap = i - 1;
      const x = Math.round((pts[gap][0] + pts[gap + 1][0]) / 2), table = P.curveTable(pts), added = P.addCurvePoint(points(), x, Math.round(table[x]));
      if (added) { selected = added.index; apply(added.points, true); canvas.focus(); }
    });
    $('phCurveRemove').addEventListener('click', () => { const next = P.removeCurvePoint(points(), selected); if (next) { selected = Math.max(1, selected - 1); apply(next, true); } });
    $('phCurveReset').addEventListener('click', () => { selected = 0; apply(null, true); });
    sync();
  }

  let lookPreviewSource=null,lookPreviewKey='';
  function clearLookPreview(){lookPreviewSource=null;lookPreviewKey='';for(const id of ['phLookBefore','phLookAfter']){const c=$(id);c.width=0;c.height=0;}}
  function syncLookLabels(){const lang=document.documentElement.lang;for(const key of Object.keys(P.CREATIVE_LOOKS)){let o=Array.from($('phLook').options).find(o=>o.value===key);if(!o){o=document.createElement('option');o.value=key;$('phLook').append(o);}o.textContent=OpsisFeatureGuide.creativeRecipeLabel(key,lang);}for(const [id,key] of [['phLookPreviewTitle','lookPreview'],['phLookPreviewNote','lookNote'],['phLookBeforeLabel','originalColor'],['phLookAfterLabel','selectedLook']])$(id).textContent=OpsisFeatureGuide.creativeRecipeLabel(key,lang);}
  function syncLookPreview(){
    if(!bmp||!photoVisible()||!$('phLookPreviewPanel').open){clearLookPreview();return;}
    if(opening||picking||busy)return;
    const strength=Number($('phLookStrength').value),id=$('phLook').value,key=id+':'+strength;if(lookPreviewSource===bmp&&lookPreviewKey===key)return;
    const a=$('phLookBefore'),b=$('phLookAfter'),scale=Math.min(1,384/Math.max(bmp.width,bmp.height));a.width=b.width=Math.max(1,Math.round(bmp.width*scale));a.height=b.height=Math.max(1,Math.round(bmp.height*scale));
    try{const ctx=a.getContext('2d',{willReadFrequently:true});ctx.drawImage(bmp,0,0,a.width,a.height);const d=ctx.getImageData(0,0,a.width,a.height),out=P.process({data:d.data,width:d.width,height:d.height},P.applyLook(P.defaults(),id,strength));b.getContext('2d').putImageData(new ImageData(out.data,out.width,out.height),0,0);lookPreviewSource=bmp;lookPreviewKey=key;}catch{clearLookPreview();}
  }
  function build() {
    if (built) return; built = true;
    syncLookLabels();$('phLookPreviewPanel').addEventListener('toggle',syncLookPreview);$('phLook').addEventListener('change',syncLookPreview);$('phLookStrength').addEventListener('change',syncLookPreview);
    initCurveEditor();
    for (const [group, keys] of Object.entries(GROUPS)) for (const [key, min, max, step] of keys.map(k => SLIDERS.find(s => s[0] === k))) {
      const row = document.createElement('div'); row.className = 'ph-slider';
      const label = document.createElement('label'); label.htmlFor = `ph_${key}`; label.setAttribute('data-i18n', `ph.${key}`); label.textContent = t(`ph.${key}`);
      const input = document.createElement('input'); input.type = 'range'; input.id = `ph_${key}`; input.min = String(min); input.max = String(max); input.step = String(step); input.value = String(P.defaults()[key]);
      const out = document.createElement('output'); out.htmlFor = input.id; out.textContent = input.value;
      input.addEventListener('input', () => { params[key] = Number(input.value); out.textContent = key === 'exposure' || key === 'gamma' ? Number(input.value).toFixed(2) : input.value; markGroups(); schedule(); });
      input.addEventListener('change',checkpoint);
      input.addEventListener('dblclick', () => { input.value = String(P.defaults()[key]); input.dispatchEvent(new Event('input')); checkpoint(); });
      row.append(label, input, out); $(`phList_${group}`).append(row);
    }
    $('phHslBand').addEventListener('change',syncHsl);
    for(const axis of P.HSL_AXES){
      const control=$('phHsl'+axis);
      const change=()=>{params['hsl'+$('phHslBand').value+axis]=Number(control.value);control.nextElementSibling.textContent=control.value;markGroups();schedule();};
      control.addEventListener('input',change);
      control.addEventListener('change',checkpoint);
      control.addEventListener('dblclick',()=>{control.value='0';change();checkpoint();});
    }
    for (const [k] of CROPS) { const o = document.createElement('option'); o.value = k; o.textContent = k === 'none' ? t('ph.cropNone') : k==='free'?t('ph.cropFree'):k; $('phCrop').append(o); }
    const pickGallery=async mode=>{
      if(opening||busy||picking)return;
      picking=true;syncActions();
      try{const r=await api.photoGalleryPick(mode);if(r)setGallery(r.rows,r.limited,r.folder);}catch{info(t('ph.cantOpen'));}
      finally{picking=false;syncActions();}
    };
    photoPrinter=OpsisPrintDevices.mount({prefix:'phPhoto',api,labels:()=>OpsisFeatureGuide.printerUi(document.documentElement.lang),locked:()=>opening||busy||picking,onChange:()=>syncActions()});
    collage=window.WaveframeCollage.mount({P,api,rows:visibleGallery,allRows:()=>gallery,addRows:addGalleryRows,locked:()=>opening||busy||picking,visible:photoVisible,previous:()=>bmp,waitThumbs:()=>galleryThumbTask,setBusy:value=>{busy=value;},syncActions});
    for(const button of $('phGalleryView').querySelectorAll('[data-photo-gallery-view]'))button.addEventListener('click',()=>{
      WaveframeBackup.persist(localStorage,galleryViewKey,button.dataset.photoGalleryView);
      // Same tiles and thumbnails: switching views does not decode or reopen files.
      syncGalleryPresentation();
    });
    $('phGalleryPick').addEventListener('click',()=>pickGallery('files'));
    $('phGalleryFolder').addEventListener('click',()=>pickGallery('folder'));
    for(const [id,event] of [['phGalleryQuery','input'],['phGallerySort','change']])$(id).addEventListener(event,()=>{galleryIndex=0;renderGallery();});
    $('phGalleryClear').addEventListener('click',async()=>{
      if(opening||busy||picking)return;
      picking=true;syncActions();
      try{if(await api.photoGalleryClear())setGallery([]);}finally{picking=false;syncActions();}
    });
    $('phGalleryPrev').addEventListener('click',()=>{if(!$('phGalleryPrev').disabled){galleryIndex--;renderGallery();}});
    $('phGalleryNext').addEventListener('click',()=>{if(!$('phGalleryNext').disabled){galleryIndex++;renderGallery();}});
    $('phGalleryRatingFilter').addEventListener('change',()=>{if($('phGalleryRatingFilter').disabled)return;galleryIndex=0;renderGallery();});
    $('phGalleryBatchRatingApply').addEventListener('click',async()=>{
      if($('phGalleryBatchRatingApply').disabled)return;
      const keys=visibleGallery().map(r=>r.ratingKey),value=Number($('phGalleryBatchRating').value);
      const reviewed=JSON.stringify(keys);
      stopSlideshow();ratingBusy=true;syncActions();
      try{
        const message=t('ph.galleryBatchRatingConfirm').replace('{n}',String(keys.length)).replace('{rating}',String(value));
        if(!await showConfirmDialog(t('ph.galleryBatchRatingApply'),message))return;
        if(opening||picking||busy||!WaveframeBackup.canPersist(RATING_KEY)||JSON.stringify(visibleGallery().map(r=>r.ratingKey))!==reviewed)return;
        const current=P.parseRatingLibrary(localStorage.getItem(RATING_KEY));
        const raw=P.batchRatingLibrary(current,keys,value);
        if(raw===null){ratingError=true;return;}
        localStorage.setItem(RATING_KEY,raw);ratingError=false;loadRatings();renderGallery();
      }catch{ratingError=true;}
      finally{ratingBusy=false;syncActions();}
    });
    $('phGalleryRatingReset').addEventListener('click',async()=>{
      if($('phGalleryRatingReset').disabled)return;
      ratingBusy=true;syncActions();
      try{
        if(!await showConfirmDialog(t('ph.galleryRatingReset'),t('ph.galleryRatingConfirm'))||!WaveframeBackup.canPersist(RATING_KEY))return;
        try{localStorage.removeItem(RATING_KEY);ratingError=false;loadRatings();renderGallery();}
        catch{ratingError=true;}
      }finally{ratingBusy=false;syncActions();}
    });
    $('phGalleryRating').addEventListener('change',()=>{
      if($('phGalleryRating').disabled)return;
      ratingError=!saveRating(currentPhotoPath,Number($('phGalleryRating').value));renderGallery();
    });
    for(const [id,direction] of [['phGalleryImagePrev',-1],['phGalleryImageNext',1]])$(id).addEventListener('click',()=>{
      if($(id).disabled)return;
      const row=P.galleryNeighbor(visibleGallery(),currentPhotoPath,direction);if(row)void openPath(row.path,true);
    });
    $('phGallerySlideshow').addEventListener('click',toggleSlideshow);
    // Any other deliberate interaction stops automatic navigation before the
    // normal handler can mutate the document; the toggle remains operable.
    for(const event of ['pointerdown','click','keydown','input','change','drop']){
      $('tab-photo').addEventListener(event,e=>{
        if(e.target.closest?.('#phGallerySlideshow')&&e.key!=='Escape')return;
        stopSlideshow();
      },true);
    }
    $('phBatchStart').addEventListener('click',()=>{if(!$('phBatchStart').disabled)void batchExport();});
    $('phBatchSession').addEventListener('click',()=>{if(!$('phBatchSession').disabled)void batchExport(true);});
    $('phCopyPrefix').addEventListener('input',syncGalleryActions);
    $('phCopyStart').addEventListener('click',()=>{if(!$('phCopyStart').disabled)void batchCopy();});
    $('phBatchCancel').addEventListener('click',()=>{batchController?.abort();if(activeBatchToken)void api.photoBatchEnd(activeBatchToken).catch(()=>{});syncGalleryActions();});
    $('phGalleryItems').addEventListener('keydown',e=>{
      const button=e.target.closest('button[data-index]');
      if(!button||button.disabled||opening||picking||busy||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
      const rows=visibleGallery(),next=P.galleryFocusIndex(rows.length,Number(button.dataset.index),e.key);
      if(next===null)return;
      e.preventDefault();e.stopPropagation();
      const page=Math.floor(next/P.GALLERY_PAGE);
      if(page!==galleryIndex){galleryIndex=page;renderGallery();}
      $('phGalleryItems').querySelector('button[data-index="'+next+'"]')?.focus();
    });
    $('phOpen').addEventListener('click', async () => {
      if(opening||busy||picking)return;
      picking=true;syncActions();
      let p=null;
      try{p=await api.photoPick();}catch{info(t('ph.cantOpen'));}
      finally{picking=false;syncActions();}
      if(p)await openPath(p);
    });
    $('phRecipeCopy').addEventListener('click',()=>{if(!bmp||busy||opening||picking)return;sessionRecipe=P.captureRecipe(params);syncActions();});
    for(const group of Object.keys(P.RECIPE_GROUPS))$('phRecipeGroup_'+group).addEventListener('change',syncActions);
    $('phRecipeGroupAll').addEventListener('click',()=>{for(const group of Object.keys(P.RECIPE_GROUPS))$('phRecipeGroup_'+group).checked=true;syncActions();});
    $('phRecipePaste').addEventListener('click',()=>{if(sessionRecipe)pasteAppearance(sessionRecipe);});
    $('phRecipeSelect').addEventListener('change',()=>{recipeLibraryMessage='';syncActions();});
    $('phRecipeName').addEventListener('input',()=>{recipeLibraryMessage='';syncRecipeLibrary();});
    $('phRecipeSaveNamed').addEventListener('click',()=>{
      if($('phRecipeSaveNamed').disabled||!bmp)return;
      const name=$('phRecipeName').value.trim().normalize('NFC'),next=[...recipeLibrary,{name,recipe:P.captureRecipe(params)}];
      if(!P.validRecipeLibrary(next)){recipeLibraryMessage='ph.recipeNameInvalid';syncRecipeLibrary();return;}
      if(!persistRecipeLibrary(next)){recipeLibraryMessage='ph.recipeLibraryError';syncRecipeLibrary();return;}
      $('phRecipeName').value='';recipeLibraryMessage='ph.recipeSaved';renderRecipeLibrary(name);
    });
    $('phRecipeApplyNamed').addEventListener('click',()=>{if(!$('phRecipeApplyNamed').disabled)pasteAppearance(selectedRecipe()?.recipe);});
    $('phRecipeDeleteNamed').addEventListener('click',async()=>{
      if($('phRecipeDeleteNamed').disabled)return;
      const row=selectedRecipe();if(!row)return;
      recipeLibraryBusy=true;syncActions();
      try{
        if(!await showConfirmDialog(t('ph.recipeLibrary'),t('ph.recipeDeleteConfirm')+' '+row.name))return;
        if(!persistRecipeLibrary(recipeLibrary.filter(r=>r!==row))){recipeLibraryMessage='ph.recipeLibraryError';return;}
        recipeLibraryMessage='';renderRecipeLibrary('');
      }finally{recipeLibraryBusy=false;syncActions();}
    });
    $('phVirtualSelect').addEventListener('change',()=>{virtualMessage='';syncVirtualCopies();});
    $('phVirtualName').addEventListener('input',()=>{virtualMessage='';syncVirtualCopies();});
    $('phVirtualSave').addEventListener('click',()=>{
      if($('phVirtualSave').disabled)return;
      const name=$('phVirtualName').value.trim().normalize('NFC'),snapshot=P.virtualSnapshot(params,cropKey);
      const next=[...virtualCopies,{source:virtualSource,name,snapshot}];
      if(!P.validVirtualCopies(next)){virtualMessage='invalid';syncVirtualCopies();return;}
      if(!persistVirtualCopies(next)){virtualMessage='error';syncVirtualCopies();return;}
      $('phVirtualName').value='';virtualMessage='saved';syncVirtualCopies();$('phVirtualSelect').value=name;syncVirtualCopies();
    });
    $('phVirtualApply').addEventListener('click',()=>{
      const row=selectedVirtual();if($('phVirtualApply').disabled||!row)return;
      const snapshot=P.virtualSnapshot(row.snapshot.params,row.snapshot.cropKey);if(!snapshot)return;
      checkpoint();history.push(snapshot);restore(snapshot);virtualMessage='applied';syncVirtualCopies();
    });
    $('phVirtualDelete').addEventListener('click',async()=>{
      const row=selectedVirtual();if($('phVirtualDelete').disabled||!row)return;
      const source=virtualSource;virtualBusy=true;syncVirtualCopies();
      try{
        if(!await showConfirmDialog(virtualLabels().title,t('ph.recipeDeleteConfirm')+' '+row.name)||source!==virtualSource)return;
        if(!persistVirtualCopies(virtualCopies.filter(r=>r!==row))){virtualMessage='error';return;}
        virtualMessage='';$('phVirtualSelect').value='';
      }finally{virtualBusy=false;syncVirtualCopies();}
    });
    loadRatings();loadRecipeLibrary();loadVirtualCopies();
    $('phRecipeClear').addEventListener('click',()=>{if(busy||opening||picking)return;sessionRecipe=null;syncActions();});
    $('phLookApply').addEventListener('click',()=>{if(!orig||busy||opening||picking)return;checkpoint();params={...P.applyLook(params,$('phLook').value,Number($('phLookStrength').value)),anchorX:params.anchorX,anchorY:params.anchorY,freeW:params.freeW,freeH:params.freeH};syncSliders();checkpoint();schedule();});
    $('phAuto').addEventListener('click', () => { if (!preview) return; params = {...P.applyAuto(preview,params),anchorX:params.anchorX,anchorY:params.anchorY,freeW:params.freeW,freeH:params.freeH}; syncSliders(); checkpoint(); schedule(); });
    $('phWatermarkApply').addEventListener('click',()=>{
      if($('phWatermarkApply').disabled)return;
      const watermark=P.normalizeWatermark({text:$('phWatermarkText').value,position:$('phWatermarkPosition').value,size:Number($('phWatermarkSize').value),opacity:Number($('phWatermarkOpacity').value),color:$('phWatermarkColor').value});
      if(!watermark){$('phWatermarkText').focus();return;}
      params={...params,watermark};checkpoint();schedule();
    });
    $('phWatermarkClear').addEventListener('click',()=>{
      if($('phWatermarkClear').disabled)return;
      params={...params,watermark:null};syncSliders();checkpoint();schedule();
    });
    $('phReset').addEventListener('click', () => { params = P.defaults(); cropKey = 'none'; $('phCrop').value = 'none'; syncCrop();syncSliders(); checkpoint(); schedule(); });
    $('phRotL').addEventListener('click', () => { params.rotate = (params.rotate + 270) % 360; checkpoint(); schedule(); });
    $('phRotR').addEventListener('click', () => { params.rotate = (params.rotate + 90) % 360; checkpoint(); schedule(); });
    $('phFlipH').addEventListener('click', () => { params.flipH = !params.flipH; checkpoint(); schedule(); });
    $('phFlipV').addEventListener('click', () => { params.flipV = !params.flipV; checkpoint(); schedule(); });
    $('phCrop').addEventListener('change', () => { cropKey = $('phCrop').value;syncCrop();checkpoint();schedule(); });
    for(const [id,key] of [['phCropX','anchorX'],['phCropY','anchorY'],['phFreeW','freeW'],['phFreeH','freeH']]){ $(id).addEventListener('input',()=>{params[key]=Number($(id).value);schedule();});$(id).addEventListener('change',checkpoint);}
    $('phHistMode').addEventListener('change',paintHistogram);
    if(typeof window.ResizeObserver==='function')new window.ResizeObserver(()=>{if(photoVisible())paintHistogram();}).observe($('phHist'));
    $('phClipOverlay').addEventListener('change',()=>{if($('phClipOverlay').checked){$('phProofMode').value='off';proofReading=null;syncProof();}schedule();});
    $('phProofMode').addEventListener('change',()=>{if($('phProofMode').value!=='off')$('phClipOverlay').checked=false;proofReading=null;syncProof();schedule();});
    $('phProofClear').addEventListener('click',()=>{resetProof();syncProof();schedule();});
    $('phProofFile').addEventListener('change',async()=>{
      const file=$('phProofFile').files?.[0];$('phProofFile').value='';if(!file||!bmp||opening||busy||picking)return;
      const epoch=++proofEpoch,source=bmp;proofError=false;
      try{
        if(file.size<132||file.size>P.ICC_LIMIT||!/\.(icc|icm)$/i.test(file.name))throw Error('profile');
        const result=P.rgbMatrixProof(new Uint8Array(await file.arrayBuffer()));if(epoch!==proofEpoch||source!==bmp||opening||busy||picking)return;
        if(!result)throw Error('profile');
        proofProfile=result;proofName=file.name.replace(/[\u0000-\u001f\u007f]/g,'').slice(0,120);proofReading=null;
        $('phProofMode').value='warning';$('phClipOverlay').checked=false;
      }catch{if(epoch!==proofEpoch||source!==bmp)return;proofError=true;}
      syncProof();schedule();
    });
    syncCrop();
    $('phUndo').addEventListener('click',()=>{if(orig)restore(history.undo());});$('phRedo').addEventListener('click',()=>{if(orig)restore(history.redo());});updateHistory();
    const cmp = $('phCompare');
    const up = () => setComparing(false);
    $('phCompareSide').addEventListener('click',()=>{if($('phCompareSide').disabled)return;setSideBySide(!sideBySide);schedule();});
    cmp.addEventListener('pointerdown',e=>{
      if(e.button!==0||!e.isPrimary||cmp.disabled)return;
      cmp.focus({preventScroll:true});cmp.setPointerCapture(e.pointerId);setComparing(true);
    });
    for(const ev of ['pointerup','pointerleave','pointercancel','lostpointercapture','blur'])cmp.addEventListener(ev,up);
    window.addEventListener('blur',up);
    cmp.addEventListener('keydown',e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();e.stopPropagation();if(!e.repeat&&!cmp.disabled)setComparing(true);}});
    cmp.addEventListener('keyup',e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();e.stopPropagation();up();}});
    $('phFormat').addEventListener('change', () => { $('phQualityField').classList.toggle('dep-hidden', $('phFormat').value === 'png');$('phMatteField').hidden=$('phFormat').value!=='jpeg';syncCaptureDate(); });
    const canvas=$('phCanvas');
    const disarm=()=>{for(const id of ['phRedEyePick','phRetouchSource','phRetouchTarget','phMaskPick'])$(id).setAttribute('aria-pressed','false');canvas.classList.remove('ph-picking-eye');};
    for(const [id,prefix] of [['phRetouchSource','phRetouchS'],['phRetouchTarget','phRetouchD'],['phMaskPick','phMask']])$(id).addEventListener('click',()=>{
      if($(id).disabled)return;
      const active=$(id).getAttribute('aria-pressed')==='true';disarm();if(active)return;
      resetViewport();$(id).setAttribute('aria-pressed','true');canvas.classList.add('ph-picking-eye');
    });
    $('phMaskApply').addEventListener('click',()=>{
      if($('phMaskApply').disabled)return;
      const ids=['phMaskX','phMaskY','phMaskRadius','phMaskFeather','phMaskExposure','phMaskSaturation'];
      if(!ids.every(id=>$(id).value!==''&&$(id).validity.valid))return;
      const [x,y,radius,feather,exposure,saturation]=ids.map((id,i)=>Number($(id).value)/(i<4?100:1));
      if(!exposure&&!saturation)return;
      const next=[...(params.masks||[]),{x,y,radius,feather,exposure,saturation}];
      if(!P.validMasks(next))return;
      params={...params,masks:next};checkpoint();schedule();disarm();
    });
    $('phMaskClear').addEventListener('click',()=>{
      if($('phMaskClear').disabled)return;
      params={...params,masks:[]};checkpoint();schedule();disarm();
    });
    $('phRetouchApply').addEventListener('click',()=>{
      if($('phRetouchApply').disabled)return;
      const ids=['phRetouchSX','phRetouchSY','phRetouchDX','phRetouchDY','phRetouchRadius'];
      if(!ids.every(id=>$(id).value!==''&&$(id).validity.valid))return;
      const [sx,sy,x,y,radius]=ids.map(id=>Number($(id).value)/100);
      const next=[...(params.retouch||[]),{sx,sy,x,y,radius,mode:$('phRetouchMode').value}];
      if(!P.validRetouch(next))return;
      params={...params,retouch:next};checkpoint();schedule();disarm();
    });
    $('phRetouchClear').addEventListener('click',()=>{
      if($('phRetouchClear').disabled)return;
      params={...params,retouch:[]};checkpoint();schedule();disarm();
    });
    $('phRedEyePick').addEventListener('click',()=>{
      if($('phRedEyePick').disabled)return;
      if($('phRedEyePick').getAttribute('aria-pressed')==='true'){disarm();return;}
      disarm();resetViewport();$('phRedEyePick').setAttribute('aria-pressed','true');canvas.classList.add('ph-picking-eye');
    });
    canvas.addEventListener('click',e=>{
      const active=[['phRedEyePick','phRedEye'],['phRetouchSource','phRetouchS'],['phRetouchTarget','phRetouchD'],['phMaskPick','phMask']].find(([id])=>$(id).getAttribute('aria-pressed')==='true');
      if(!active)return;
      disarm();if(!bmp||busy||opening||picking||sideBySide||view.scale!==1||comparing)return;
      const rect=canvas.getBoundingClientRect();if(!rect.width||!rect.height)return;
      $(active[1]+'X').value=String(Math.round(Math.max(0,Math.min(1,(e.clientX-rect.left)/rect.width))*1000)/10);
      $(active[1]+'Y').value=String(Math.round(Math.max(0,Math.min(1,(e.clientY-rect.top)/rect.height))*1000)/10);
    });
    $('phRedEyeApply').addEventListener('click',()=>{
      if($('phRedEyeApply').disabled)return;
      const next=[...(params.redEyes||[]),{x:Number($('phRedEyeX').value)/100,y:Number($('phRedEyeY').value)/100,radius:Number($('phRedEyeRadius').value)/100}];
      if(!['phRedEyeX','phRedEyeY','phRedEyeRadius'].every(id=>$(id).value!==''&&$(id).validity.valid)||!P.validRedEyes(next))return;
      params={...params,redEyes:next};checkpoint();schedule();disarm();
    });
    $('phRedEyeClear').addEventListener('click',()=>{if(!$('phRedEyeClear').disabled){params={...params,redEyes:[]};checkpoint();schedule();disarm();}});
    $('phZoom').addEventListener('input',()=>{view.scale=Number($('phZoom').value)/100;updateViewport();});
    $('phZoomReset').addEventListener('click',resetViewport);
    canvas.addEventListener('pointerdown',e=>{if(!bmp||view.scale<=1||e.button!==0)return;e.preventDefault();pan={id:e.pointerId,x:e.clientX,y:e.clientY,startX:view.x,startY:view.y};canvas.setPointerCapture(e.pointerId);});
    canvas.addEventListener('pointermove',e=>{if(pan?.id!==e.pointerId)return;view.x=pan.startX+e.clientX-pan.x;view.y=pan.startY+e.clientY-pan.y;updateViewport();});
    for(const ev of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(ev,e=>{if(pan?.id===e.pointerId)pan=null;});
    canvas.addEventListener('keydown',e=>{if(!bmp||view.scale<=1||!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();e.stopPropagation();view.x+=(e.key==='ArrowLeft'?30:e.key==='ArrowRight'?-30:0);view.y+=(e.key==='ArrowUp'?30:e.key==='ArrowDown'?-30:0);updateViewport();});
    window.addEventListener('resize',()=>{if(bmp&&photoVisible()){updateViewport();paintHistogram();}});
    $('phSave').addEventListener('click',()=>save());
    $('phPdf').addEventListener('click',()=>save(true));
    $('phPhotoPrint').addEventListener('click',()=>save(true,true));
    $('phPhotoPrintPreview').addEventListener('click',()=>save(true,false,true));
    for(const id of ['phPdfPaper','phPdfOrientation','phPdfMargin','phPdfFit','phResize','phMatte','phQuality']){
      $(id).addEventListener('input',syncPaperPreview);
      $(id).addEventListener('change',syncPaperPreview);
    }
    $('phPdfLayout').addEventListener('toggle',()=>{if(!$('phPdfLayout').open)clearPhotoPaperPreview();});
    $('phCancelExport').addEventListener('click',()=>{if(exportPhase==='processing')exportController?.abort();});
    $('phCloseMedia').addEventListener('click',async()=>{
      if(!bmp||busy||opening||picking)return;
      if(!hasUnsavedEdits()){releasePhoto();return;}
      const guard=documentGuard(),greek=document.documentElement.lang==='el';
      opening=true;syncActions();
      try{
        const confirmed=await showConfirmDialog(greek?'Κλείσιμο φωτογραφίας':'Close photo',greek?'Οι μη αποθηκευμένες αλλαγές θα χαθούν. Το αρχικό αρχείο δεν επηρεάζεται.':'Unsaved edits will be discarded. The original file is unaffected.');
        if(confirmed&&guard())releasePhoto();
      }finally{opening=false;syncActions();}
    });
    $('phResize').addEventListener('change',exportSize);
    const drop = $('phDrop');
    drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('drag'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('drag'));
    drop.addEventListener('drop', (e) => {
      e.preventDefault(); e.stopPropagation(); drop.classList.remove('drag');
      const f = e.dataTransfer.files[0]; if (!f) return;
      // A real drag/drop File is already authorized by the browser. Do not
      // turn its path into a general-purpose filesystem read capability.
      openBlob(f, f.name);
    });
    document.addEventListener('waveframe:language-changed', () => { syncLookLabels();$('phCrop').options[0].textContent = t('ph.cropNone');const free=[...$('phCrop').options].find(o=>o.value==='free');if(free)free.textContent=t('ph.cropFree');renderRecipeLibrary();syncActions();syncColorProfile();syncProof();renderBatchReport();if(orig)schedule(); });
    syncDocumentControls();
  }

  function resetProof(){++proofEpoch;proofProfile=null;proofName='';proofError=false;proofReading=null;$('phProofFile').value='';$('phProofMode').value='off';}
  function syncProof(){
    const ui=OpsisFeatureGuide.rgbProofUi(WaveframeBackup.readPreference(localStorage,'waveframe.lang','el')),locked=!bmp||opening||picking||busy;
    $('phProofTitle').textContent=ui.title;$('phProofNote').textContent=ui.note;$('phProofFileLabel').textContent=ui.pick;$('phProofModeLabel').textContent=ui.mode;$('phProofClear').textContent=ui.clear;
    for(const o of $('phProofMode').options)o.textContent=ui[o.value];
    $('phProofFile').disabled=locked;$('phProofMode').disabled=locked||!proofProfile;$('phProofClear').disabled=locked||!proofProfile&&!proofError;
    const out=$('phProofStatus');out.dataset.state=proofError?'invalid':!proofProfile?'empty':proofReading?'measured':'ready';
    out.textContent=(proofError?ui.invalid+(proofName?' · ':''):'')+(proofProfile?proofName+' · ICC '+proofProfile.version+(proofReading?' · '+ui.outside+' '+proofReading.outside+'/'+proofReading.total+' ('+(proofReading.total?(100*proofReading.outside/proofReading.total).toFixed(1):'0.0')+'%)':''):'');
  }
  function syncColorProfile(){
    const ui=OpsisFeatureGuide.photoProfileUi(WaveframeBackup.readPreference(localStorage,'waveframe.lang','el')),p=sourceColorProfile;
    const label=$('phColorProfileTitle'),out=$('phColorProfileStatus');label.textContent=ui.title;$('phColorProfileNote').textContent=ui.note;
    const status=!bmp?'unknown':p?.status||'unknown';out.dataset.state=!bmp?'empty':status;
    out.textContent=!bmp?'—':status==='embedded'?ui.embedded+' · '+p.space+' → '+p.pcs+' · ICC '+p.version+' · '+p.deviceClass+' · '+p.tags+' tags · '+(p.bytes/1024).toFixed(1)+' KiB':(ui[status]||ui.unknown);
  }
  function syncCaptureDate(){const field=$('phKeepDate');field.disabled=!captureToken||!Object.hasOwn(P.OUT_FORMATS,$('phFormat').value);if(field.disabled)field.checked=false;$('phCaptureDate').textContent=captureDate||'';}
  function clearReference(){
    const c=$('phBeforeCanvas');c.width=0;c.height=0;
  }
  function setComparing(active){
    const next=!!active&&P.canHoldComparison(!!bmp,opening||picking||busy,sideBySide,photoVisible());
    $('phCompare').setAttribute('aria-pressed',String(next));
    if(comparing!==next){comparing=next;schedule();}
  }
  function setSideBySide(active){
    sideBySide=!!active&&!!bmp;setComparing(false);
    for(const id of ['phRedEyePick','phRetouchSource','phRetouchTarget','phMaskPick'])$(id).setAttribute('aria-pressed','false');$('phCanvas').classList.remove('ph-picking-eye');
    $('phCompareSide').setAttribute('aria-pressed',String(sideBySide));
    $('phDrop').classList.toggle('ph-side-by-side',sideBySide);
    $('phBeforeCanvas').hidden=!sideBySide;
    $('phCompare').disabled=!P.canHoldComparison(!!bmp,opening||picking||busy,sideBySide,photoVisible());
    if(!sideBySide)clearReference();
    resetViewport();syncActions();
  }
  function releasePhoto(){
    stopSlideshow();++openGeneration;if(raf)cancelAnimationFrame(raf);raf=0;previewDirty=false;clearPhotoPaperPreview();
    bmp?.close();bmp=null;orig=null;preview=null;comparing=false;currentPhotoPath=null;virtualSource=null;virtualMessage='';setSideBySide(false);
    resetProof();sourceColorProfile=null;captureToken=null;captureDate=null;$('phKeepDate').checked=false;syncCaptureDate();$('phSourceInfo').textContent='';
    name='photo';params=P.defaults();cropKey='none';history=P.createHistory({params,cropKey});
    $('phCanvas').width=0;$('phCanvas').height=0;
    histogramStats=null;paintHistogram();
    $('phDrop').classList.remove('has-media');$('phCloseMedia').disabled=true;$('phClipOverlay').disabled=true;$('phClipOverlay').checked=false;
    $('phCrop').value='none';syncSliders();syncDocumentControls();
    $('phClipping').textContent='';$('phDimensions').textContent='';$('phSave').title='';info('');
  }
  function syncCrop(){ $('phCropX').value=String(params.anchorX??50);$('phCropY').value=String(params.anchorY??50);$('phCropX').disabled=$('phCropY').disabled=!bmp||cropKey==='none';$('phFreeW').value=String(params.freeW??100);$('phFreeH').value=String(params.freeH??100);$('phFreeCrop').hidden=cropKey!=='free';$('phFreeW').disabled=$('phFreeH').disabled=!bmp||cropKey!=='free'; }
  function syncHsl(){
    const band=$('phHslBand').value;
    for(const axis of P.HSL_AXES){const control=$('phHsl'+axis);control.value=String(params['hsl'+band+axis]??0);control.nextElementSibling.textContent=control.value;}
  }
  function syncSliders() {
    const w=params.watermark;
    $('phWatermarkText').value=w?.text||'';
    $('phWatermarkPosition').value=w?.position||'br';
    $('phWatermarkSize').value=String(w?.size??8);
    $('phWatermarkOpacity').value=String(w?.opacity??70);
    $('phWatermarkColor').value=w?.color||'#ffffff';
    syncHsl();
    syncCurve();
    for (const [key] of SLIDERS) {
      const i = $(`ph_${key}`); i.value = String(params[key]);
      const o = i.nextElementSibling; o.textContent = key === 'exposure' || key === 'gamma' ? Number(params[key]).toFixed(2) : String(params[key]);
    }
    markGroups();
  }

  async function openPath(p,followGallery=false,valid=()=>true) {
    if (busy||opening||picking||!valid()) return;
    opening=true;syncActions();
    const generation = ++openGeneration,checkDocument=documentGuard();
    const guard=()=>valid()&&checkDocument();
    try{
      if(!await allowReplace(guard)||generation!==openGeneration)return;
      info(t('ph.loading'));
      const r = await api.photoRead(p).catch(() => null);
      if (generation !== openGeneration || busy || !valid()) return;
      if (!r || r.error) { info(r?.error==='too-large'?t('ph.tooLarge'):r?.error==='no-ffmpeg'?t('ph.tiffDependency'):t('ph.cantOpen')); return; }
      if(!guard())return;
      if(await decodeBlob(new Blob([r.bytes]),r.name,generation,r.captureToken,r.captureDate,false,guard,r.colorProfile)){
        currentPhotoPath=p;virtualSource=typeof r.sourceKey==='string'&&/^[a-f0-9]{64}$/.test(r.sourceKey)?r.sourceKey:null;virtualMessage='';
        if(followGallery){const i=visibleGallery().findIndex(row=>row.path===p);if(i>=0){galleryIndex=Math.floor(i/P.GALLERY_PAGE);renderGallery();}}
        return true;
      }
    }finally{opening=false;syncActions();}
  }

  async function openBlob(blob,nm){
    if(busy||opening||picking)return;
    opening=true;syncActions();
    try{
      const generation=++openGeneration,guard=documentGuard();
      if(!await allowReplace(guard)||generation!==openGeneration||!guard())return;
      if(/\.tiff?$/i.test(nm||'')){
        if(!blob.size||blob.size>64*1024*1024){info(t('ph.tooLarge'));return;}
        const header=P.tiffImportSize(new Uint8Array(await blob.slice(0,1024*1024).arrayBuffer()));
        if(generation!==openGeneration||!guard())return;
        if(!header){info(t('ph.cantOpen'));return;}
        if(!P.replacementBudget(header.width,header.height,blob.size,bmp)){info(t('ph.tooLarge'));return;}
        info(t('ph.loading'));
        const bytes=await blob.arrayBuffer();
        if(generation!==openGeneration||!guard())return;
        const decoded=await api.photoDecodeTiffBlob(bytes).catch(()=>null);
        if(generation!==openGeneration||!guard())return;
        if(!decoded?.bytes||decoded.error){info(decoded?.error==='no-ffmpeg'?t('ph.tiffDependency'):decoded?.error==='too-large'?t('ph.tooLarge'):t('ph.cantOpen'));return;}
        // Preserve the same transactional replacement path as picker TIFF.
        if(await decodeBlob(new Blob([decoded.bytes]),nm,generation,null,null,false,guard))currentPhotoPath=null;
      }else if(await decodeBlob(blob,nm,generation,null,null,true,guard))currentPhotoPath=null;
    }catch{info(t('ph.cantOpen'));}finally{opening=false;syncActions();}
  }
  async function decodeBlob(blob, nm, generation, token,date,fromDrop,guard,colorProfile=null) {
    if (busy) return;
    if (blob.size > P.LIMITS.maxFileBytes) { info(t('ph.tooLarge')); return; }
    let candidate=null;
    try {
      const prefix=new Uint8Array(await blob.slice(0,1024*1024).arrayBuffer());
      const header=P.headerSize(prefix);
      if(generation!==openGeneration||busy)return;
      if(header&&!P.replacementBudget(header.width,header.height,blob.size,bmp)){info(t('ph.tooLarge'));return;}
      if(fromDrop){
        const result=await api.photoDateFromBlob(prefix).catch(()=>null);
        if(generation!==openGeneration||busy)return;
        token=result?.captureToken;date=result?.captureDate;colorProfile=result?.colorProfile;
      }
      const b = candidate=await createImageBitmap(blob, { imageOrientation: 'from-image' });
      if (generation !== openGeneration || busy || !guard()) return;
      if (!P.replacementBudget(b.width,b.height,blob.size,bmp)) { info(t('ph.tooLarge')); return; }
      // Build preview before replacing the current document.
      const sz = P.previewSize(b.width, b.height);
      const c = document.createElement('canvas'); c.width = sz.width; c.height = sz.height;
      let d;
      try{
        const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(b, 0, 0, sz.width, sz.height);
        d = g.getImageData(0, 0, sz.width, sz.height);
      }finally{c.width=0;c.height=0;}
      if(!guard())return;
      const previous=bmp;bmp=b;candidate=null;previous?.close();virtualSource=null;virtualMessage='';setSideBySide(false);
      resetProof();sourceColorProfile=OpsisFeatureGuide.validPhotoProfile(colorProfile)?colorProfile:null;
      captureToken=typeof token==='string'?token:null;captureDate=typeof date==='string'?date:null;$('phKeepDate').checked=false;syncCaptureDate();
      name=nm||'photo';params=P.defaults();cropKey='none';$('phCrop').value='none';syncCrop();syncSliders();
      orig = { data: d.data, width: d.width, height: d.height };
      preview = orig; history=P.createHistory({params,cropKey});savedSignature=P.editSignature(params,cropKey);setComparing(false);updateHistory();
      $('phDrop').classList.add('has-media');syncDocumentControls();
      $('phSourceInfo').textContent=name+' · '+b.width+' × '+b.height+' px · '+(blob.size/1048576).toFixed(2)+' MiB';
      info(fmt(t('ph.opened'), { name, w: b.width, h: b.height, mp: (b.width * b.height / 1e6).toFixed(1) }));
      schedule();return true;
    } catch (_) { if (generation === openGeneration && !busy) info(t('ph.cantOpen')); }finally{candidate?.close();}
  }

  // Centered crop of the wanted aspect ratio, in the orientation of the ORIGINAL (rotation happens after the crop).
  function cropParams() {
    if(!orig)return null;
    if(cropKey==='free')return P.freeCrop(params.freeW??100,params.freeH??100,params.anchorX??50,params.anchorY??50);
    const e = CROPS.find((c) => c[0] === cropKey); if (!e || !e[1]) return null;
    return P.aspectCrop(bmp.width,bmp.height,e[1],params.rotate,params.anchorX??50,params.anchorY??50);
  }
  const full = () => ({ ...params, crop: cropParams() });

  let previewDirty=false;
  function photoVisible(){return !document.hidden&&$('tab-photo').classList.contains('active');}
  function schedule(){syncSlideshow();syncPaperPreview();if(!orig)return;previewDirty=true;if(!raf&&photoVisible())raf=requestAnimationFrame(()=>{raf=0;if(photoVisible()&&previewDirty){previewDirty=false;render();}});}
  function syncPreviewVisibility(){
    if(!photoVisible()){
      stopSlideshow();syncSlideshow();
      if(raf)cancelAnimationFrame(raf);raf=0;
      setComparing(false);$('phCompare').disabled=true;
      for(const id of ['phRedEyePick','phRetouchSource','phRetouchTarget','phMaskPick'])$(id).setAttribute('aria-pressed','false');$('phCanvas').classList.remove('ph-picking-eye');
      // Retain original bitmap, edit history and preview source; only drop
      // the reconstructible rendered surface while the tab is hidden.
      const canvas=$('phCanvas');
      if(orig&&(canvas.width||canvas.height)){canvas.width=0;canvas.height=0;previewDirty=true;}
      clearReference();clearPhotoPaperPreview();clearLookPreview();
    }else{syncLookPreview();$('phCompare').disabled=!P.canHoldComparison(!!bmp,opening||picking||busy,sideBySide,true);syncSlideshow();if(previewDirty)schedule();}
  }
  window.addEventListener('waveframe:tab-selected',syncPreviewVisibility);
  document.addEventListener('visibilitychange',syncPreviewVisibility);
  function render() {
    if (!orig) return;
    const before=()=>P.geometry(orig,{...P.defaults(),straighten:params.straighten,perspectiveX:params.perspectiveX,perspectiveY:params.perspectiveY,rotate:params.rotate,flipH:params.flipH,flipV:params.flipV,crop:cropParams()});
    const out = comparing ? before() : P.process(orig, full());
    if(sideBySide){
      const ref=before(),c=$('phBeforeCanvas');
      if(c.width!==ref.width||c.height!==ref.height){c.width=ref.width;c.height=ref.height;}
      c.getContext('2d').putImageData(new ImageData(ref.data,ref.width,ref.height),0,0);
    }
    const c = $('phCanvas'); if(c.width!==out.width||c.height!==out.height){c.width=out.width;c.height=out.height;}
    // Measure real adjusted pixels before any diagnostic paint. The comparison
    // geometry can alias orig.data; never mark it. P.process owns its output.
    drawHist(out.data);
    let pixels=out.data;proofReading=null;
    const mode=$('phProofMode').value;
    if(!comparing&&proofProfile&&mode!=='off'){
      const diagnostic=P.renderRgbProof(out.data,proofProfile,mode);
      if(diagnostic){pixels=diagnostic.data;proofReading={total:diagnostic.total,outside:diagnostic.outside};}
    }else if(!comparing&&$('phClipOverlay').checked)P.markClipping(out.data);
    syncProof();
    const ctx=c.getContext('2d');ctx.putImageData(new ImageData(pixels, out.width, out.height), 0, 0);
    if(!comparing)P.drawWatermark(ctx,out.width,out.height,params.watermark);
    updateViewport();
    exportSize();
    const dimensions=P.outputSize(bmp.width,bmp.height,full());
    const o=P.resizeOutput(dimensions.width,dimensions.height,Number($('phResize').value));
    $('phSave').title = fmt(t('ph.outputSize'), { w: o.width, h: o.height });
  }
  function drawHist(data) {
    histogramStats=P.colorHistogram(data);
    paintHistogram();
    const pct=n=>histogramStats.total?(100*n/histogramStats.total).toFixed(1)+'%':'—';
    $('phClipping').textContent=t('ph.nearBlack')+': '+pct(histogramStats.shadow)+' · '+t('ph.nearSaturation')+': '+pct(histogramStats.highlight);
  }

  function paintHistogram(){
    const c=$('phHist'),width=c.clientWidth,height=c.clientHeight;
    if(!width||!height)return;
    const dpr=Math.max(1,Math.min(3,Number(window.devicePixelRatio)||1));
    const w=Math.max(1,Math.round(width*dpr)),h=Math.max(1,Math.round(height*dpr));
    if(c.width!==w)c.width=w;if(c.height!==h)c.height=h;
    const g=c.getContext('2d');if(!g)return;
    g.clearRect(0,0,w,h);
    if(!histogramStats||!histogramStats.total)return;
    const mode=$('phHistMode').value,plot=P.histogramPlot(histogramStats,mode,w);
    const colors=mode==='rgb'?['#ef5350','#4caf50','#42a5f5']:[getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()||'#7c6cf0'];
    g.globalAlpha=0.16;g.fillStyle=getComputedStyle(c).color;
    for(let i=1;i<4;i++){const y=Math.floor(h*i/4);g.fillRect(0,y,w,1);}
    g.globalAlpha=mode==='rgb'?.65:1;
    for(let ch=0;ch<plot.channels.length;ch++){
      g.fillStyle=colors[ch];
      for(let i=0;i<plot.columns;i++){
        const count=plot.channels[ch][i];if(!count)continue;
        const left=Math.floor(i*w/plot.columns),right=Math.floor((i+1)*w/plot.columns);
        const bar=Math.max(1,Math.round(count/plot.maximum*(h-2)));
        g.fillRect(left,h-bar,Math.max(1,right-left),bar);
      }
    }
    g.globalAlpha=1;
  }

  function processExport(img,snapshot,maxEdge,signal) {
    if(signal?.aborted)return Promise.reject(Error('cancelled'));
    return new Promise((resolve,reject)=>{
      const worker=new Worker('photo-worker.js');
      let timer,finished=false;
      const finish=(err,value)=>{if(finished)return;finished=true;clearTimeout(timer);signal?.removeEventListener('abort',cancel);worker.terminate();err?reject(err):resolve(value);};
      const cancel=()=>finish(Error('cancelled'));signal?.addEventListener('abort',cancel,{once:true});
      timer=setTimeout(()=>finish(Error('photo-timeout')),120000);
      worker.onerror=()=>finish(Error('photo-worker'));
      worker.onmessage=({data:r})=>{if(!r?.ok||!P.validImageSize(r.width,r.height)||!(r.buffer instanceof ArrayBuffer)||r.buffer.byteLength!==r.width*r.height*4){finish(Error(r?.error||'photo-worker'));return;}finish(null,{width:r.width,height:r.height,data:new Uint8ClampedArray(r.buffer)});};
      try{worker.postMessage({width:img.width,height:img.height,buffer:img.data.buffer,params:snapshot,maxEdge},[img.data.buffer]);}catch(e){finish(e);}
    });
  }
  // Shared production export and test path: release all temporary canvas
  // surfaces on success, encoder failure, or unsupported output format.
  async function encodeExport(out,f,q,maxEdge=0,matte='#ffffff',watermark=null){
    if(!Object.hasOwn(P.OUT_FORMATS,f)||!P.validImageSize(out.width,out.height)||
       !(out.data instanceof Uint8ClampedArray)||out.data.length!==out.width*out.height*4)throw Error('photo-output');
    const size=P.resizeOutput(out.width,out.height,maxEdge);
    const oc=document.createElement('canvas');let target=oc;
    try{
      oc.width=out.width;oc.height=out.height;
      const baseCtx=oc.getContext('2d');baseCtx.putImageData(new ImageData(out.data,out.width,out.height),0,0);
      P.drawWatermark(baseCtx,out.width,out.height,watermark);
      if(size.width!==out.width||size.height!==out.height){
        target=document.createElement('canvas');target.width=size.width;target.height=size.height;
        const ctx=target.getContext('2d');ctx.imageSmoothingQuality='high';ctx.drawImage(oc,0,0,size.width,size.height);
        oc.width=0;oc.height=0;
      }
      if(f==='jpeg'){
        const ctx=target.getContext('2d');ctx.globalCompositeOperation='destination-over';
        ctx.fillStyle=/^#[0-9a-f]{6}$/i.test(matte)?matte:'#ffffff';
        ctx.fillRect(0,0,target.width,target.height);ctx.globalCompositeOperation='source-over';
      }
      const quality=Number.isFinite(q)?Math.max(0,Math.min(1,q)):.92;
      const blob=await new Promise(res=>target.toBlob(res,P.OUT_FORMATS[f].mime,quality));
      if(!blob||blob.type!==P.OUT_FORMATS[f].mime)throw Error('photo-encode');
      return {blob,size};
    }finally{oc.width=0;oc.height=0;if(target!==oc){target.width=0;target.height=0;}}
  }
  function exportSize(){if(!bmp)return;const s=P.outputSize(bmp.width,bmp.height,full()),o=P.resizeOutput(s.width,s.height,Number($('phResize').value));$('phDimensions').textContent=o.width+' × '+o.height+' px';}
  // Shared readback, worker and encoder; batch never replaces the editor.
  async function renderExportBytes(source,snapshot,f,q,maxEdge,matte,signal){
    const check=()=>{if(signal.aborted)throw Error('cancelled');};
    check();const plan=P.exportReadPlan(source.width,source.height,snapshot);
    const c=document.createElement('canvas');let pixels;
    try{
      c.width=plan.width;c.height=plan.height;
      const g=c.getContext('2d',{willReadFrequently:true});
      g.drawImage(source,plan.x,plan.y,plan.width,plan.height,0,0,plan.width,plan.height);
      pixels=g.getImageData(0,0,c.width,c.height);
    }finally{c.width=0;c.height=0;}
    check();const out=await processExport(pixels,plan.params,maxEdge,signal);
    check();const {blob,size}=await encodeExport(out,f,q,maxEdge,matte,snapshot.watermark);
    check();const bytes=await blob.arrayBuffer();check();return {bytes,size};
  }
  async function batchExport(useSession=false){
    if(busy||opening||picking)return;
    if(!useSession&&(recipeLibraryBusy||!recipeLibraryAvailable||!WaveframeBackup.canPersist(RECIPE_LIBRARY_KEY)))return;
    const recipe=useSession?sessionRecipe:selectedRecipe()?.recipe;
    if(!recipe)return;
    const rows=visibleGallery(),groups=recipeGroups(),snapshot=P.applyRecipe(P.defaults(),recipe,groups);
    if(!rows.length||!groups.length||!snapshot)return;
    const f=$('phFormat').value,q=Number($('phQuality').value)/100,maxEdge=Number($('phResize').value),matte=$('phMatte').value;
    if(!Object.hasOwn(P.OUT_FORMATS,f))return;
    picking=true;syncActions();let token=null;
    try{token=await api.photoBatchBegin(rows.map(r=>r.path),f);}catch{}
    finally{picking=false;syncActions();}
    if(token)await runPhotoBatch(token,rows,snapshot,{f,q,maxEdge,matte});
  }
  async function batchCopy(){
    if(busy||opening||picking)return;
    const rows=visibleGallery(),prefix=$('phCopyPrefix').value;
    const copyNames=P.batchCopyPlan(prefix,rows);
    if(!copyNames)return;
    picking=true;syncActions();let token=null;
    try{token=await api.photoBatchBegin(rows.map(r=>r.path),'copy',prefix);}catch{}
    finally{picking=false;syncActions();}
    if(token)await runPhotoBatch(token,rows,null,{f:'copy',prefix});
  }
  function renderBatchReport(){
    const list=$('phBatchReportRows');list.replaceChildren();
    $('phBatchReport').hidden=!batchReport.length;
    for(const row of batchReport){
      const li=document.createElement('li'),label=document.createElement('span');
      label.textContent=row.name+' — '+t(row.key);li.append(label);
      if(row.size){const size=document.createElement('small');size.textContent=' ('+row.size.width+' × '+row.size.height+' px)';li.append(size);}
      list.append(li);
    }
    $('phBatchStatus').textContent=batchSummary?fmt(t('ph.batchStatus'),batchSummary)+(batchSummary.cancelled?' · '+t('ph.batchStopped'):''):'';
  }
  async function runPhotoBatch(token,rows,snapshot,{f,q,maxEdge,matte,prefix}){
    const copyNames=f==='copy'?P.batchCopyPlan(prefix,rows):null;
    if(busy||opening||picking||(f==='copy'&&!copyNames)){await api.photoBatchEnd(token).catch(()=>{});return;}
    busy=true;activeBatchToken=token;const controller=batchController=new AbortController();syncActions();
    const counts={ok:0,exists:0,failed:0,done:0,total:rows.length};
    batchReport=rows.map((row,i)=>({name:f==='copy'?row.name+' → '+copyNames[i]:row.name,key:'ph.batchPending'}));
    const show=()=>{batchSummary={...counts,cancelled:controller.signal.aborted};renderBatchReport();};
    show();
    try{
      for(const [index,row] of rows.entries()){
        if(controller.signal.aborted)break;
        let source=null,stage='ph.cantOpen';const report=batchReport[index];
        try{
          await galleryThumbTask.catch(()=>{});if(controller.signal.aborted)break;
          if(f==='copy'){
            const result=await api.photoBatchCopy(token,row.path);
            if(result?.ok){counts.ok++;report.key='ph.batchSaved';}
            else if(result?.code==='exists'){counts.exists++;report.key='ph.batchExists';}
            else if(controller.signal.aborted)break;
            else{counts.failed++;report.key='ph.saveFailed';}
            counts.done++;continue;
          }
          const r=await api.photoRead(row.path,token);
          if(controller.signal.aborted)break;
          if(r?.error==='too-large'){stage='ph.tooLarge';throw Error('photo-budget');}
          if(r?.error==='no-ffmpeg'){stage='ph.tiffDependency';throw Error('photo-dependency');}
          if(!r||r.error||!r.bytes)throw Error('photo-read');
          const h=P.headerSize(new Uint8Array(r.bytes,0,Math.min(r.bytes.byteLength,1024*1024)));
          if(!h||!P.batchExportBudget(h.width,h.height,r.bytes.byteLength,snapshot,maxEdge,bmp)){stage='ph.tooLarge';throw Error('photo-budget');}
          source=await createImageBitmap(new Blob([r.bytes]),{imageOrientation:'from-image'});
          if(!P.batchExportBudget(source.width,source.height,r.bytes.byteLength,snapshot,maxEdge,bmp)){stage='ph.tooLarge';throw Error('photo-budget');}
          stage='ph.saveFailed';const {bytes,size}=await renderExportBytes(source,snapshot,f,q,maxEdge,matte,controller.signal);
          if(controller.signal.aborted)break;
          const result=await api.photoBatchWrite({token,source:row.path,bytes});
          if(result?.ok){counts.ok++;report.key='ph.batchSaved';report.size=size;}
          else if(result?.code==='exists'){counts.exists++;report.key='ph.batchExists';}
          else if(controller.signal.aborted){break;}
          else{counts.failed++;report.key='ph.saveFailed';}
          counts.done++;
        }catch{if(controller.signal.aborted)break;counts.failed++;counts.done++;report.key=stage;}
        finally{source?.close();show();}
      }
    }finally{
      await api.photoBatchEnd(token).catch(()=>{});
      if(controller.signal.aborted)for(const report of batchReport)if(report.key==='ph.batchPending')report.key='ph.batchStopped';
      activeBatchToken=null;batchController=null;busy=false;renderGallery();syncActions();show();
    }
    return counts;
  }
  function photoPaperOptions(){return {paper:$('phPdfPaper').value,orientation:$('phPdfOrientation').value,margin:Number($('phPdfMargin').value),fit:$('phPdfFit').value};}
  function paperSignature(){return JSON.stringify([P.editSignature(params,cropKey),photoPaperOptions(),$('phQuality').value,$('phResize').value,$('phMatte').value]);}
  function clearPhotoPaperPreview(){paperPreviewKey=null;const c=$('phPhotoPaperPreview');if(c){c.hidden=true;c.width=0;c.height=0;}}
  function syncPaperPreview(){if(paperPreviewKey&&(!bmp||paperPreviewKey.source!==bmp||paperPreviewKey.signature!==paperSignature()))clearPhotoPaperPreview();}
  async function save(pdf=false,print=false,paperPreview=false) {
    if (!bmp || busy || opening || picking || print&&!photoPrinter?.available()) return;
    const printJob=print?photoPrinter.request():null;
    if(printJob&&(!Number.isInteger(printJob.copies)||printJob.copies<1||printJob.copies>20))return;
    busy = true; ++openGeneration;syncActions();
    const exportSignature=P.editSignature(params,cropKey);
    const snapshot = full(), source = bmp, sourceName = name, f = pdf?'jpeg':$('phFormat').value, q = Number($('phQuality').value) / 100, requested=Number($('phResize').value),maxEdge=pdf?Math.min(requested||4096,4096):requested,matte=$('phMatte').value;
    const keepDate=!pdf&&$('phKeepDate').checked&&!$('phKeepDate').disabled?captureToken:null;
    const pdfOptions=pdf?photoPaperOptions():null,previewSignature=paperPreview?paperSignature():null;
    if(paperPreview)clearPhotoPaperPreview();
    if(!P.exportBudget(source.width,source.height,snapshot,maxEdge)){busy=false;syncActions();info(t('ph.tooLarge'));return;}
    const controller=exportController=new AbortController();exportPhase='processing';
    const check=()=>{if(controller.signal.aborted)throw Error('cancelled');};
    $('phSave').disabled=true;$('phCancelExport').hidden=false;$('phCancelExport').disabled=false;info(t('ph.processing'));
    await new Promise((r) => setTimeout(r, 30)); // let the message paint before the heavy work
    try {
      check();const {bytes,size}=await renderExportBytes(source,snapshot,f,q,maxEdge,matte,controller.signal);check();
      if(paperPreview){
        // Use the identical edited JPEG raster that the real print/PDF path
        // consumes. No spool submission, file picker or dirty-state change.
        if(bytes.byteLength>8*1024*1024)throw Error('photo-preview-size');
        const image=await createImageBitmap(new Blob([bytes],{type:'image/jpeg'}));
        try{
          check();
          if(!photoVisible()||!$('phPdfLayout').open||source!==bmp||previewSignature!==paperSignature()){info('');return;}
          const layout=P.pdfLayout(image.width,image.height,pdfOptions);
          if(!window.WaveframeCollage.drawPaperPreview($('phPhotoPaperPreview'),image,layout)){clearPhotoPaperPreview();throw Error('photo-paper-preview');}
          paperPreviewKey={source,signature:previewSignature};info(t('collage.printPreview'));return;
        }finally{image.close();}
      }
      exportPhase='saving';$('phCancelExport').disabled=true;
      const r=print?await api.collagePrint({bytes,options:pdfOptions,...printJob,lang:document.documentElement.lang}):pdf?await api.photoPdf({name:sourceName,bytes,options:pdfOptions}):await api.photoSave({format:f,name:sourceName,bytes,captureToken:keepDate});
      if(print&&r?.code==='no-printer')photoPrinter.removed();
      if(r?.ok&&!pdf&&bmp===source)savedSignature=exportSignature;
      const l=OpsisFeatureGuide.printerUi(document.documentElement.lang);
      info(r?.ok?(print?l.submitted:fmt(t('ph.saved'),{w:size.width,h:size.height})):r?.canceled?'':r?.code==='no-printer'?l.removed:r?.code==='exists'?t('ph.chooseNewName'):r?.code==='capture-date-unavailable'?t('ph.captureUnavailable'):t('ph.saveFailed'));
    }catch(error){info(controller.signal.aborted?t('ph.exportCancelled'):t('ph.saveFailed'));}
    finally{busy=false;exportController=null;exportPhase='idle';syncActions();$('phCancelExport').hidden=true;$('phCancelExport').disabled=false;}
  }

  window.WaveframePhotoUi = { processExport, encodeExport, setGallery, runPhotoBatch, encodeCollage:(...args)=>collage.encodeCurrent(...args), show() { build(); }, open: (p) => { build(); return openPath(p); } };
  build();
})();
