'use strict';

const WaveframeBackup = (() => {
  const keys = [
    'accentColor', 'automaticFlyout', 'minimizeToTray', 'featureGuideGroup', 'fxSoundMode', 'metadata.inferDisplay', 'video.nativeDecoder', 'video.nativeAudioOutput', 'video.remainingTime', 'video.subSaveBeside', 'bg', 'btnStyle', 'conv.opts', 'destFolder', 'destMode', 'hueMode', 'hueValue',
    'lang', 'lastDarkSkin', 'layout', 'material', 'lockFlyout', 'localLockToast', 'notifyUpdates', 'playHistory', 'musicViews', 'music.resume', 'photo.recipes', 'photo.ratings', 'playlist', 'mixedQueueOrder', 'playlistHeight', 'preferManagedFfmpeg', 'skin',
    'taskbarWidget', 'taskbarWidgetCoverBackground', 'taskbarWidgetMinimizedOnly', 'taskbarWidgetOffset',
    'taskbarWidgetPosition', 'trackNotifications', 'tutorialSeen', 'userPresets', 'vid.opts', 'vidDestFolder',
    'vidDestMode', 'video.bookmarks', 'video.playlists', 'video.queue', 'video.recent', 'video.repeat', 'video.settingsOpen',
    'video.resume', 'video.speed', 'video.subs', 'visMode',
  ].map((key) => 'waveframe.' + key);
  // The selected tab of each panel built by sections.js.
  const sectionKeys = ['video', 'subtitles', 'subtitle-online', 'photo-work', 'photo-side', 'collage', 'collage-texts', 'enhance', 'settings'].map((name) => 'waveframe.section.' + name);
  keys.push(...sectionKeys,...['default','classic','compact'].map(layout=>'waveframe.mediaShortcuts.'+layout));
  const allowed = new Set([...keys,'waveframe.finderPreferences','waveframe.workspace','waveframe.musicLibraryView','waveframe.enhancerView','waveframe.photoGalleryView','waveframe.photo.virtualCopies','waveframe.mediaCatalog','waveframe.audio.outputProfiles','waveframe.layoutHeight.classic','waveframe.layoutHeight.compact','waveframe.layoutContext.default','waveframe.layoutContext.classic','waveframe.layoutContext.compact','waveframe.visualTreatment',...['default','classic','compact'].flatMap(layout=>['waveframe.playlistDock.'+layout,'waveframe.playlistDockWidth.'+layout])]);
  const outputFolders = new Set(['waveframe.destFolder', 'waveframe.vidDestFolder']);
  const maxBytes = 8 * 1024 * 1024;
  // Match actual persisted value encodings, not display labels.
  const literalEnums={
    'waveframe.lang':["el","en","fr","de","es","it","pt","ru","tr","pl","nl","sv","da","no","fi","cs","sk","hu","ro","uk"],
    'waveframe.skin':["midnight","light","retro","sunset","mono","ocean","forest","rose","amber","ice","lavender","crimson","emerald","slate","coral","neon","sepia","graphite","mint","solar"],
    'waveframe.lastDarkSkin':["midnight","retro","sunset","mono","ocean","forest","rose","amber","crimson","emerald","slate","neon","graphite","solar"],
    'waveframe.layout':["default","classic","compact"],
    'waveframe.layoutContext.default':['0','1'],
    'waveframe.layoutContext.classic':['0','1'],
    'waveframe.layoutContext.compact':['0','1'],
    'waveframe.playlistDock.default':['bottom','left','right'],
    'waveframe.playlistDock.classic':['bottom','left','right'],
    'waveframe.playlistDock.compact':['bottom','left','right'],
    'waveframe.visualTreatment':['standard','signatureglass'],
    'waveframe.musicLibraryView':['list','grid','albums'],
    'waveframe.enhancerView':['basic','advanced'],
    'waveframe.photoGalleryView':['grid','list'],
    'waveframe.btnStyle':["rounded","square","outline","glossy"],
    'waveframe.hueMode':["auto","manual"],
    'waveframe.bg':["none","equalizer","waves","nebula","starfield","aurora","vinylspin","particledrift","mesh","grid","bokeh"],
    'waveframe.visMode':["none","bars","wave","circular","mirrorBars","dualWave","particles","starfield","tunnel","spiral","battery","plasma","fireworks","ribbon","kaleidoscope","rain","pulseRings","gridWave","vortex","sunburst","bubbles","waterfall","frequencyTerrain","stereoConstellation","auroraRibbons","harmonicLattice","cinematicOrbit","cymaticPlate","spectralPrism","ferrofluid","sonicMechanism"],
    'waveframe.tutorialSeen':["0","1"],
    'waveframe.material':['none','mica','acrylic'],
    'waveframe.fxSoundMode':['native','external','auto'],
    'waveframe.featureGuideGroup':['','home','player','enhance','converter','video','subtitles','photo','settings'],
    'waveframe.automaticFlyout':['0','1'],
    'waveframe.taskbarPlayer':['0','1'],
    'waveframe.minimizeToTray':['0','1'],
    'waveframe.localLockToast':['0','1'],
    'waveframe.metadata.inferDisplay':['true','false'],
    'waveframe.destMode':['default','source','custom'],
    'waveframe.vidDestMode':['default','source','custom'],
    'waveframe.notifyUpdates':['0','1'],
    'waveframe.trackNotifications':['0','1'],
    'waveframe.video.settingsOpen':['0','1'],
  };

  const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value) && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
  const strings = (value) => Array.isArray(value) && value.every((item) => typeof item === 'string');
  // Use the same validation for startup/rendering and imported settings.
  function validPreset(item){
    if(!isRecord(item)||typeof item.name!=='string'||!item.name.trim()||item.name.length>512||!Array.isArray(item.bands)||item.bands.length!==10)return false;
    // Keep older presets with optional effects omitted. Bound supplied controls
    // before applying them to either the Web Audio graph or the native DSP.
    const within=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max;
    for(const gain of item.bands)if(!within(gain,-12,12))return false;
    for(const k of ['bassBoost','volumeBoost'])if(item[k]!==undefined&&!within(item[k],0,12))return false;
    for(const k of ['presence','reverbAmount','exciterAmount','surround'])if(item[k]!==undefined&&!within(item[k],0,100))return false;
    if(item.balance!==undefined&&!within(item.balance,-100,100))return false;
    for(const k of ['compressor','reverb','exciter'])if(item[k]!==undefined&&typeof item[k]!=='boolean')return false;
    return item.compressorMode===undefined||['gentle','standard','night'].includes(item.compressorMode);
  }
  const mixedLib=()=>typeof module!=='undefined'&&module.exports?require('./vplib'):globalThis.WaveframeVp;
  const schemas = {
    ...Object.fromEntries(['default','classic','compact'].map(layout=>['waveframe.mediaShortcuts.'+layout,data=>(typeof module!=='undefined'&&module.exports?require('./feature-guide'):globalThis.OpsisFeatureGuide).validMediaShortcuts(data)])),
    'waveframe.playlist': (list) => Array.isArray(list) && list.every((item) =>
      isRecord(item) && typeof item.name === 'string' &&
      (typeof item.path === 'string' || typeof item.url === 'string')),
    'waveframe.mixedQueueOrder': data => mixedLib().validMixedSnapshot(data)||isRecord(data)&&data.version===1&&(data.mode===undefined||['off','list','file','shuffle'].includes(data.mode))&&Array.isArray(data.order)&&data.order.length<=100000&&data.order.every(k=>k==='audio'||k==='video'),
    'waveframe.photo.ratings': data => (typeof module !== 'undefined' && module.exports ? require('./photolib') : globalThis.WaveframePhoto).parseRatingLibrary(JSON.stringify(data))!==null,
    'waveframe.audio.outputProfiles': data => (typeof module !== 'undefined' && module.exports ? require('./feature-guide') : globalThis.OpsisFeatureGuide).validOutputProfiles(data),
    'waveframe.mediaCatalog': data => (typeof module !== 'undefined' && module.exports ? require('./feature-guide') : globalThis.OpsisFeatureGuide).validCatalogSnapshot(data),
    'waveframe.photo.virtualCopies': data => (typeof module !== 'undefined' && module.exports ? require('./photolib') : globalThis.WaveframePhoto).validVirtualCopies(data),
    'waveframe.photo.recipes': data => (typeof module !== 'undefined' && module.exports ? require('./photolib') : globalThis.WaveframePhoto).validRecipeLibrary(data),
    'waveframe.musicViews': data => (typeof module !== 'undefined' && module.exports ? require('./feature-guide') : globalThis.OpsisFeatureGuide).validMusicViews(data),
    'waveframe.finderPreferences': data => (typeof module !== 'undefined' && module.exports ? require('./feature-guide') : globalThis.OpsisFeatureGuide).validFinderPreferences(data),
    'waveframe.workspace': data => (typeof module !== 'undefined' && module.exports ? require('./feature-guide') : globalThis.OpsisFeatureGuide).validWorkspace(data),
    'waveframe.music.resume': item => isRecord(item) && typeof item.last === 'string' && isRecord(item.positions) && Object.values(item.positions).every(v=>Number.isFinite(v)&&v>=0),
    'waveframe.playHistory': data => (typeof module !== 'undefined' && module.exports ? require('./play-history') : globalThis.OpsisPlayHistory).valid(data),
    'waveframe.userPresets': list => Array.isArray(list)&&list.every(validPreset),
    'waveframe.video.bookmarks': (list) => Array.isArray(list) && list.every((item) =>
      isRecord(item) && typeof item.path === 'string' && Number.isFinite(item.ms) &&
      (item.label===undefined||mixedLib().normalizeBookmarkLabel(item.label)!==null)),
    'waveframe.video.playlists': item => isRecord(item)&&mixedLib().validSavedLists(item),
    'waveframe.video.recent': strings,
    'waveframe.video.queue': strings,
    'waveframe.video.resume': (item) => isRecord(item) && Object.values(item).every(v=>Number.isFinite(v)&&v>=0),
    'waveframe.video.subs': (item) => isRecord(item) && (item.languages == null || strings(item.languages)),
    'waveframe.video.speed': v => Number.isFinite(v)&&v>=0.25&&v<=4,
    'waveframe.video.nativeDecoder': v=>['auto','d3d11va','dxva2','none'].includes(v),
    'waveframe.video.nativeAudioOutput': v=>['auto','mmdevice','directsound','waveout'].includes(v),
    'waveframe.video.repeat': v=>['off','list','file','shuffle'].includes(v),
    'waveframe.video.remainingTime': v=>typeof v==='boolean',
    'waveframe.video.subSaveBeside': v=>typeof v==='boolean',
    'waveframe.conv.opts': isRecord,
    'waveframe.vid.opts': isRecord,
  };

  function validStoredValue(key, value) {
    if (typeof value !== 'string' || value.length >= 5 * 1024 * 1024) return false;
    if (outputFolders.has(key) && value && (value.length > 32767 || !/^[a-z]:[\\/]/i.test(value) || /[\u0000-\u001f\u007f:]/.test(value.slice(2)))) return false;
    if(sectionKeys.includes(key)&&!/^\d{1,2}$/.test(value))return false;
    if(['waveframe.playlistDockWidth.default','waveframe.playlistDockWidth.classic','waveframe.playlistDockWidth.compact'].includes(key)&&(!/^\d{3}$/.test(value)||Number(value)<260||Number(value)>560))return false;
    if(['waveframe.playlistHeight','waveframe.layoutHeight.classic','waveframe.layoutHeight.compact'].includes(key)&&(!/^\d{3}$/.test(value)||Number(value)<120||Number(value)>500))return false;
    if(key==='waveframe.accentColor'&&!/^#[0-9a-f]{6}$/i.test(value))return false;
    if(key==='waveframe.hueValue'&&(!/^\d{1,3}$/.test(value)||Number(value)>360))return false;
    if(Object.hasOwn(literalEnums,key)&&!literalEnums[key].includes(value))return false;
    if (!Object.hasOwn(schemas, key)) return true;
    try { return schemas[key](JSON.parse(value)); } catch { return false; }
  }

  function collect(storage) {
    return Object.fromEntries(keys.map((key) => [key, storage.getItem(key)]).filter(([key, value]) => value !== null && validStoredValue(key,value)));
  }

  function sanitize(data) {
    if (!isRecord(data)) return null;
    const entries = Object.entries(data).filter(([key]) => keys.includes(key));
    if (entries.some(([key, value]) => !validStoredValue(key, value))) return null;
    const clean = Object.fromEntries(entries);
    if (new TextEncoder().encode(JSON.stringify(clean,null,2)).byteLength > maxBytes) return null;
    return clean;
  }
  function restore(storage, data) {
    const clean=sanitize(data);if(!clean)return false;
    const entries=Object.entries(clean);
    const applied = [];
    try {
      for (const [key, value] of entries) {
        const original = storage.getItem(key);
        if(original===value)continue;
        storage.setItem(key, value);
        applied.push([key, original]);
      }
      return true;
    } catch {
      for (const [key, value] of applied.reverse()) {
        try { if (value === null) storage.removeItem(key); else storage.setItem(key, value); } catch { /* storage may have become unavailable */ }
      }
      return false;
    }
  }

  // A successful import is authoritative until this renderer reloads.
  // Pending UI/timer/unload saves must not overwrite restored keys.
  const reloadKeys=new Set();
  function restoreForReload(storage,data){
    const clean=sanitize(data);if(!clean)return false;
    const key='waveframe.mixedQueueOrder',audio='waveframe.playlist',video='waveframe.video.queue';
    try{
      // Importing an old backup must not be masked by a newer canonical queue.
      // Preserve the omitted type from the canonical projection, not a stale mirror.
      if(!Object.hasOwn(clean,key)&&(Object.hasOwn(clean,audio)||Object.hasOwn(clean,video))){
        const prior=mixedLib().mixedProjection(JSON.parse(storage.getItem(key)||'null'));
        if(prior){
          if(!Object.hasOwn(clean,audio))clean[audio]=JSON.stringify(prior.audio);
          if(!Object.hasOwn(clean,video))clean[video]=JSON.stringify(prior.video);
          clean[key]=JSON.stringify({version:1,order:[],mode:prior.mode});
        }
      }
      if(Object.hasOwn(clean,key)){
        const canonical=mixedLib().mixedProjection(JSON.parse(clean[key]));
        if(canonical){clean[audio]=JSON.stringify(canonical.audio);clean[video]=JSON.stringify(canonical.video);}
      }
    }catch{return false;}
    if(!restore(storage,clean))return false;
    for(const key of Object.keys(clean))reloadKeys.add(key);
    return true;
  }
  const canPersist=key=>!reloadKeys.has(key);
  // All converter preference writes, including async folder pick completion and
  // rebuilding controls, share the import reload barrier.
  function persist(storage,key,value){
    if(!allowed.has(key)||!canPersist(key)||!validStoredValue(key,value))return false;
    try{if(storage.getItem(key)!==value)storage.setItem(key,value);return true;}catch{return false;}
  }
  // Startup and live consumers must not apply unsupported values left by old
  // builds or manual storage edits. Do not write defaults while reading.
  function readPreference(storage,key,fallback=null){
    if(!allowed.has(key))return fallback;
    try{const value=storage.getItem(key);return value!==null&&validStoredValue(key,value)?value:fallback;}catch{return fallback;}
  }
  function remove(storage,key){
    if(!allowed.has(key)||!canPersist(key))return false;
    try{if(storage.getItem(key)!==null)storage.removeItem(key);return true;}catch{return false;}
  }
  return { collect, restore, restoreForReload, canPersist, persist, readPreference, remove, sanitize, validPreset, keys:Object.freeze([...keys]) };
})();

if (typeof module !== 'undefined') module.exports = WaveframeBackup;
