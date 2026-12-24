'use strict';
// Video converter card (2.1.0, Opsis Media Suite step 1). Loaded together with the audio converter the first time the Export / Convert tab is
// opened and shown as its own card beside the audio card. The engine is ffmpeg in the main process (hardware encoders first, software as
// fallback); the browser's WebCodecs / MediaRecorder support is only DETECTED and reported. All paths come from main-process dialogs or
// dropped files and are re-validated there; this file never builds a command line.

(function () {
  const V = window.WaveframeVideo;
  const C = window.WaveframeConv;
  const pathKey=window.OpsisPathIdentity.key;
  const api = window.waveframe;
  const KEY = 'waveframe.vid.opts';
  const $ = (id) => document.getElementById(id);
  let items = [];
  const previewQueue=new Set(),previewCache=new Map();
  let previewBusy=false,previewRender=0;
  const previewVisible=()=>!document.hidden&&$('tab-converter').classList.contains('active');
  let previewDirty=false;
  function refreshPreviews(){previewDirty=true;if(!previewRender&&previewVisible())previewRender=setTimeout(()=>{previewRender=0;if(!previewVisible())return;previewDirty=false;renderList();fillTracks();estimate();},200);}
  async function drainPreviews(){
    if(previewBusy||!previewVisible())return;previewBusy=true;
    try{while(previewQueue.size&&previewVisible()){
      const it=previewQueue.values().next().value;previewQueue.delete(it);
      if(!items.includes(it))continue;
      try{if(!it.info){const info=await api.vidProbe(it.path);if(items.includes(it)&&info)it.info=info;}}catch{}
      if(!items.includes(it))continue;
      if(!previewVisible()){previewQueue.add(it);break;}
      try{const th=await api.vidThumb(it.path,1);if(items.includes(it)&&th)OpsisFeatureGuide.retainImage(previewCache,it,th,16*1024*1024,64);}catch{}
      refreshPreviews();
    }}finally{previewBusy=false;}
  }
  function syncPreviewVisibility(){if(!previewVisible()){clearTimeout(previewRender);previewRender=0;return;}if($('vidTimelineBox'))syncTimeline();if(previewDirty)refreshPreviews();void drainPreviews();}
  window.addEventListener('waveframe:tab-selected',syncPreviewVisibility);
  document.addEventListener('visibilitychange',syncPreviewVisibility);
  function forgetPreview(it){previewQueue.delete(it);previewCache.delete(it);}
  function clearPreviews(){previewQueue.clear();previewCache.clear();}

  let running = null,starting=false,preflightCancelled=false;
  let current = null;
  let encInfo = null;      // result of vid:encoders (null until asked, { ffmpeg:false } when no ffmpeg)
  let mode = 'video';      // video | gif | audio (set by presets)
  let subFile = '',outputCover='',coverPickBusy=false;
  let seq = 0;
  let listening = false,onlineListening=false;

  const h = (tag, props = {}, kids = []) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) { if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k.startsWith('data-') || k.startsWith('aria-') || k === 'role') e.setAttribute(k, v); else e[k] = v; }
    for (const c of [].concat(kids)) if (c) e.append(c);
    return e;
  };
  const fmt = (s, vars) => Object.entries(vars || {}).reduce((acc, [k, v]) => acc.split(`{${k}}`).join(String(v)), s);
  const loadSaved = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (_) { return {}; } };
  const save = (o) => { WaveframeBackup.persist(localStorage,KEY,JSON.stringify(o)); };
  const sizeText = (b) => (b >= 1073741824 ? `${(b / 1073741824).toFixed(1)} GB` : `${Math.max(1, Math.round(b / 1048576))} MB`);
  const clock = (s) => { s = Math.round(s || 0); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const parseTime = (text) => { const s = String(text == null ? '' : text).trim().replace(',', '.'); if (!s) return 0; if (!/^\d+(\.\d+)?(:\d{1,2}(\.\d+)?){0,2}$/.test(s)) return NaN; return s.split(':').reduce((a, p) => a * 60 + parseFloat(p), 0); };

  function select(id, labelKey, options, value) {
    const sel = h('select', { id });
    for (const [v, label] of options) sel.append(h('option', { value: String(v), text: label }));
    sel.value = String(value);
    return h('div', { class: 'conv-field', id: `${id}Field` }, [h('label', { class: 'field-label', htmlFor: id, text: t(labelKey) }), sel]);
  }
  function input(id, labelKey, props) {
    return h('div', { class: 'conv-field', id: `${id}Field` }, [h('label', { class: 'field-label', htmlFor: id, text: t(labelKey) }), h('input', { id, ...props })]);
  }

  function conversionLabels(){return OpsisFeatureGuide.conversionCenterUi(WaveframeBackup.readPreference(localStorage,'waveframe.lang','el'));}
  function queueChanged(){document.dispatchEvent(new Event('waveframe:converter-queue-changed'));}

  /* ---------------- build ---------------- */

  function build() {
    const cols = $('convCols');
    if (!cols) return;
    const old = $('vidPanel');
    const keepOpts = old ? collect() : null;
    if (old) old.remove();
    const s = { ...V.DEFAULTS, ...(keepOpts || loadSaved()) };
    mode = s.gif ? 'gif' : s.audioOnly ? 'audio' : 'video';
    subFile = s.subtitleFile || '';
    const outMode = localStorage.getItem('waveframe.vidDestMode') || 'default';
    const customDir = localStorage.getItem('waveframe.vidDestFolder') || '';

    const panel = h('section', { class: 'panel conv-panel vid-panel', id: 'vidPanel', 'aria-labelledby': 'vidTitle' });
    panel.append(h('h2', { id: 'vidTitle', text: t('vid.title') }), h('p', { class: 'hint', text: t('vid.hint') }));
    panel.append(h('div', { class: 'vid-enc', id: 'vidEnc', role: 'status', 'aria-live': 'polite' }));
    const box = (title, kids, key) => h('div', { class: 'opt-box' }, [h('h4', { class: 'opt-title', ...(key ? { 'data-i18n': key } : {}), text: title }), ...kids]);
    const online = h('div', { id: 'vidOnlineArea' }), local = h('div', { id: 'vidConvertArea' });
    panel.append(local, online);
    online.append(box(t('box.url'), [h('div',{class:'conv-field'},[
      h('label',{class:'field-label',htmlFor:'vidOnlineUrl',text:t('ol.url')}),
      h('input',{id:'vidOnlineUrl',type:'url',maxLength:2048,placeholder:'https://…',autocomplete:'off'}),
      h('button',{id:'vidOnlineAnalyze',class:'small-btn',text:t('ol.identify')}),
      h('button',{id:'vidOnlineDownload',class:'small-btn',text:t('ol.download')}),
      h('button',{id:'vidOnlineCancel',class:'small-btn',text:t('ol.cancelDownload'),disabled:true}),
    ])]), box(t('box.services'), [h('div',{class:'conv-field'},[
      h('label',{class:'field-label',htmlFor:'vidYoutubeKey',text:t('ol.youtubeKey')}),
      h('input',{id:'vidYoutubeKey',type:'password',maxLength:128,autocomplete:'off'}),
      h('button',{id:'vidYoutubePreview',class:'small-btn',text:t('ol.youtubePreview')}),
      h('label',{class:'field-label',htmlFor:'vidSpotifyToken',text:t('ol.spotifyToken')}),
      h('input',{id:'vidSpotifyToken',type:'password',maxLength:4096,autocomplete:'off'}),
      h('button',{id:'vidSpotifyPreview',class:'small-btn',text:t('ol.spotifyPreview')}),
      h('button',{id:'vidSpotifyOpen',class:'small-btn',text:t('ol.spotifyOpen'),disabled:true}),
      h('button',{id:'vidOtherPreview',class:'small-btn',text:'Vimeo / Dailymotion / SoundCloud metadata'}),
      h('button',{id:'vidYoutubeCancel',class:'small-btn',text:t('ol.cancelPreview'),disabled:true}),
      h('textarea',{id:'vidYoutubeResults',readOnly:true,rows:4,'aria-label':'YouTube metadata results'}),
      h('label',{class:'field-label',htmlFor:'vidYoutubeItems',text:t('ol.chooseItems')}),
      h('select',{id:'vidYoutubeItems',multiple:true,size:4,'aria-label':'Playlist items'}),
      h('button',{id:'vidYoutubeAll',class:'small-btn',text:t('ol.selectAll'),disabled:true}),
      h('button',{id:'vidYoutubeMatch',class:'small-btn',text:t('ol.matchFile'),disabled:true}),
      h('button',{id:'vidYoutubeQueue',class:'small-btn',text:t('ol.queueMatched'),disabled:true}),
      h('p',{id:'vidYoutubeSelectionStatus',class:'hint',role:'status','aria-live':'polite',text:t('ol.selectionHint')}),
      h('p',{id:'vidOnlineStatus',class:'hint',role:'status','aria-live':'polite',text:t('ol.localOnly')})
    ])]));

    const drop = h('div', { class: 'conv-drop', id: 'vidDrop', tabIndex: 0, role: 'button', 'aria-label': t('vid.drop') }, [h('span', { text: t('vid.drop') })]);
    local.append(box(t('box.files'), [drop, h('div', { class: 'conv-list', id: 'vidList' }),
      h('div', { class: 'settings-btn-row' }, [h('button', { class: 'small-btn', id: 'vidAdd', text: t('vid.add') }), h('button', { class: 'small-btn', id: 'vidClear', text: t('conv.clear') })])]));
    const encode = box(t('box.encode'), []);
    local.append(encode);

    encode.append(h('div', { class: 'conv-presets', id: 'vidPresets', role: 'group', 'aria-label': t('vid.preset') },
      Object.keys(V.PRESETS).map((k) => h('button', { class: 'small-btn', 'data-preset': k, 'aria-pressed': 'false', text: OpsisFeatureGuide.creativeRecipeLabel(k,document.documentElement.lang)||t(`vid.preset.${k}`) }))));

    const codecOpts = Object.keys(V.CODECS).map((k) => [k, V.CODECS[k].label]);
    const heights = [[0, t('vid.keep')], [2160, '2160p (4K)'], [1440, '1440p'], [1080, '1080p'], [720, '720p'], [480, '480p'], [360, '360p']];
    const fpsOpts = [[0, t('vid.keep')], [24, '24'], [25, '25'], [30, '30'], [50, '50'], [60, '60']];
    const audioCodecs = V.PRESETS && ['copy', 'aac', 'opus', 'mp3', 'flac'].map((k) => [k, t(`vid.audio.${k}`)]);
    encode.append(h('div',{class:'conv-field'},[h('label',{class:'field-label',htmlFor:'vidOperation',text:t('vid.task')}),(()=>{const e=h('select',{id:'vidOperation'});for(const [value,text] of [['encode',t('vid.op.encode')],['remux',t('vid.op.remux')],['poster',t('vid.op.poster')],['contact',t('vid.op.contact')],['sequence',t('vid.op.sequence')],['inspect',t('vid.op.inspect')],['timeline',t('vid.op.timeline')]])e.append(h('option',{value,text}));e.value=V.OPERATIONS.includes(s.operation)?s.operation:'encode';return e;})()]));
    encode.append(h('div', { class: 'conv-grid', id: 'vidGrid' }, [
      h('div',{class:'conv-field',id:'vidFrameIntervalField'},[h('label',{class:'field-label',htmlFor:'vidFrameInterval',text:t('vid.frameInterval')}),h('input',{id:'vidFrameInterval',type:'number',min:1,max:60,step:1,value:s.frameInterval})]),
      h('div',{class:'conv-field',id:'vidFrameCountField'},[h('label',{class:'field-label',htmlFor:'vidFrameCount',text:t('vid.frameCount')}),h('input',{id:'vidFrameCount',type:'number',min:1,max:60,step:1,value:s.frameCount})]),
      select('vidCodec', 'vid.codec', codecOpts, s.codec),
      h('div',{class:'conv-field',id:'vidEncoderPolicyField'},[h('label',{class:'field-label',htmlFor:'vidEncoderPolicy',text:t('vid.encoder')}),(()=>{const e=h('select',{id:'vidEncoderPolicy'});for(const [value,text] of [['auto','Auto: GPU → CPU'],['software',t('vid.encoder.cpu')],['hardware',t('vid.encoder.gpu')]])e.append(h('option',{value,text}));e.value=['auto','software','hardware'].includes(s.encoderPolicy)?s.encoderPolicy:'auto';return e;})()]),
      select('vidContainer', 'vid.container', [['mp4', 'MP4'], ['mkv', 'MKV'], ['webm', 'WebM']], s.container),
      select('vidHeight', 'vid.height', heights, s.height),
      select('vidFps', 'vid.fps', fpsOpts, s.fps),
      select('vidRateMode', 'vid.rateMode', [['crf', t('vid.crfMode')], ['bitrate', t('vid.bitrateMode')]], s.rateMode),
      input('vidCrf', 'vid.crfValue', { type: 'number', min: 0, max: 63, step: 1, value: s.crf }),
      input('vidBitrate', 'vid.bitrate', { type: 'number', min: V.LIMITS.minBitrate, max: V.LIMITS.maxBitrate, step: 100, value: s.bitrate }),
      select('vidPasses', 'vid.passes', [[1, t('vid.pass1')], [2, t('vid.pass2')]], s.passes),
      select('vidSpeed', 'vid.speed', V.SPEEDS.map((k) => [k, t(`vid.speed.${k}`)]), s.speed),
      h('div',{class:'conv-field',id:'vidGammaField'},[h('label',{class:'field-label',htmlFor:'vidGamma',text:t('vid.gamma')}),h('input',{id:'vidGamma',type:'number',min:.5,max:2,step:.05,value:s.gamma})]),
      h('div',{class:'conv-field',id:'vidSharpenField'},[h('label',{class:'field-label',htmlFor:'vidSharpen',text:t('vid.sharpen')}),h('input',{id:'vidSharpen',type:'number',min:0,max:1.5,step:.1,value:s.sharpen})]),
      h('div',{class:'conv-field',id:'vidDeinterlaceField'},[h('label',{class:'field-label',htmlFor:'vidDeinterlace',text:t('vid.deinterlace')}),h('input',{id:'vidDeinterlace',type:'checkbox',checked:s.deinterlace===true})]),
      select('vidAudioCodec', 'vid.audio', audioCodecs, s.audioCodec),
      input('vidAudioBitrate', 'vid.audioBitrate', { type: 'number', min: 32, max: 512, step: 16, value: s.audioBitrate }),
      select('vidAudioTrack', 'vid.audioTrack', [[0, fmt(t('vid.track'), { n: 1 })]], s.audioTrack),
      select('vidAudioOnlyFormat', 'vid.audioOnlyFmt', [['m4a', 'AAC (M4A)'], ['mp3', 'MP3'], ['opus', 'Opus'], ['flac', 'FLAC']], s.audioOnlyFormat),
      select('vidSubtitle', 'vid.subtitle', [['none', t('vid.sub.none')], ['embed', t('vid.sub.embed')], ['burn', t('vid.sub.burn')]], s.subtitle),
      select('vidSubtitleTrack', 'vid.subtitleTrack', [[0, fmt(t('vid.track'), { n: 1 })]], s.subtitleTrack),
      input('vidTrimStart', 'conv.trimStart', { type: 'text', placeholder: '0:00', value: s.trimStartText || '' }),
      input('vidTrimEnd', 'conv.trimEnd', { type: 'text', value: s.trimEndText || '' }),
      input('vidSuffix', 'conv.suffix', { type: 'text', maxLength: 40, value: s.suffix }),
      select('vidOut', 'conv.out', [['default', t('vid.out.default')], ['source', t('conv.out.source')], ['custom', t('conv.out.custom')]], outMode),
    ]));
    const extras = box(t('box.extras'), []), output = box(t('box.output'), []);
    local.append(OpsisTimeline.build(() => estimate()), extras, output);
    extras.append(
      h('label', { class: 'conv-check' }, [h('input', { id: 'vidRemoveAudio', type: 'checkbox', checked: !!s.removeAudio }), h('span', { text: t('vid.removeAudio') })]),
      h('label', { class: 'conv-check' }, [h('input', { id: 'vidDenoise', type: 'checkbox', checked: !!s.denoise }), h('span', { text: t('vid.denoise') })]),
      h('label',{class:'conv-check'},[h('input',{id:'vidSourceMetadata',type:'checkbox',checked:s.sourceMetadata!==false}),h('span',{text:t('vid.keepTags')})]),
      h('label',{class:'conv-check'},[h('input',{id:'vidUseOnlineTags',type:'checkbox',checked:false}),h('span',{text:t('vid.useOnlineTags')})]),
      h('div',{class:'conv-check vid-sub-row dep-hidden',id:'vidCoverRow'},[h('button',{class:'small-btn',id:'vidCoverPick',text:t('vid.coverBatch')}),h('button',{class:'small-btn',id:'vidCoverClear',text:t('vid.coverClear')}),h('span',{class:'dest-path',id:'vidCoverName',text:outputCover?outputCover.split(/[\\/]/).pop():t('vid.coverNone')})]),
      h('div', { class: 'conv-check vid-sub-row', id: 'vidSubFileRow' }, [h('button', { class: 'small-btn', id: 'vidSubFile', text: t('vid.subFile') }), h('span', { class: 'dest-path', id: 'vidSubFileName', text: subFile ? subFile.split(/[\\/]/).pop() : t('vid.subFileNone') })]),
    );
    output.append(
      h('div', { class: 'dest-row', id: 'vidOutRow' }, [h('span', { class: 'dest-path', id: 'vidOutPath', text: customDir }), h('button', { class: 'small-btn', id: 'vidOutPick', text: t('conv.out.choose') })]),
      h('p', { class: 'hint vid-estimate', id: 'vidEstimate', role: 'status' }),
      h('button', { class: 'export-btn', id: 'vidStart', text: t('vid.start') }),
      h('button', { class: 'small-btn', id: 'vidResume', text: t('conv.resume'), disabled:true }),
      h('button', { class: 'small-btn dep-hidden', id: 'vidCancel', text: t('conv.cancel') }),
      h('div', { class: 'progress-track dep-hidden', id: 'vidTrack', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0', 'aria-label': t('vid.title') }, [h('div', { class: 'progress-fill', id: 'vidFill' })]),
      h('p', { class: 'export-status', id: 'vidStatus', role: 'status' }),
    );
    cols.append(panel);
    const advanced = h('div', { class: 'conv-grid', id: 'vidGridAdvanced' });
    for (const id of ['vidRateMode', 'vidCrf', 'vidBitrate', 'vidPasses', 'vidSpeed', 'vidGamma', 'vidSharpen', 'vidDeinterlace', 'vidAudioBitrate', 'vidAudioTrack', 'vidSubtitleTrack']) advanced.append($(id).closest('.conv-field'));
    const fold = h('details', { class: 'opt-sub', id: 'vidAdvanced' });
    fold.append(h('summary', { text: t('vp.groupAdvanced') }), advanced);
    encode.append(fold);
    OpsisSections.mount('video-converter', [{ key: 'box.convert', elements: [local] }, { key: 'box.url', elements: [online] }]);
    const audio = cols.querySelector(':scope > .conv-panel:not(.vid-panel)');
    OpsisSections.mount('converter', [{ key: 'vp.groupSound', elements: [audio] }, { key: 'tab.video', elements: [panel] }]);
    wire();
    sync();
    renderList();
    renderEncoders();
    detectWeb();
    if (!encInfo) refreshEncoders();
  }

  /* ---------------- options <-> controls ---------------- */

  function collect() {
    const ts = parseTime($('vidTrimStart').value), te = parseTime($('vidTrimEnd').value);
    const raw = {
      operation:$('vidOperation').value,frameInterval:+$('vidFrameInterval').value,frameCount:+$('vidFrameCount').value,sourceMetadata:$('vidSourceMetadata').checked,
      codec: $('vidCodec').value, container: $('vidContainer').value, height: +$('vidHeight').value, fps: +$('vidFps').value,
      rateMode: $('vidRateMode').value, crf: +$('vidCrf').value, bitrate: +$('vidBitrate').value, passes: +$('vidPasses').value, speed: $('vidSpeed').value,encoderPolicy:$('vidEncoderPolicy').value,gamma:+$('vidGamma').value,sharpen:+$('vidSharpen').value,deinterlace:$('vidDeinterlace').checked,
      audioCodec: $('vidAudioCodec').value, audioBitrate: +$('vidAudioBitrate').value, audioTrack: +$('vidAudioTrack').value,
      removeAudio: $('vidRemoveAudio').checked, denoise: $('vidDenoise').checked, subtitle: $('vidSubtitle').value, subtitleTrack: +$('vidSubtitleTrack').value, subtitleFile: subFile,
      trimStart: ts, trimEnd: te, audioOnly: mode === 'audio', audioOnlyFormat: $('vidAudioOnlyFormat').value, gif: mode === 'gif', suffix: $('vidSuffix').value,
    };
    save({ ...raw, trimStartText: $('vidTrimStart').value, trimEndText: $('vidTrimEnd').value });
    // The edit list belongs to one source and is never saved with the preferences.
    if(raw.operation==='timeline')raw.segments=items.length===1?OpsisTimeline.segments(items[0].path):[];
    return raw;
  }

  function applyPreset(key) {
    if(running||starting||!Object.hasOwn(V.PRESETS,key))return;
    const p = V.PRESETS[key];
    const o = { ...V.DEFAULTS, ...p };
    mode = p.gif ? 'gif' : p.audioOnly ? 'audio' : 'video';$('vidOperation').value='encode';
    $('vidCodec').value = o.codec; $('vidContainer').value = o.container; $('vidHeight').value = String(o.height); $('vidFps').value = String(o.fps);
    $('vidRateMode').value = o.rateMode; $('vidCrf').value = o.crf; $('vidBitrate').value=String(o.bitrate);$('vidPasses').value=String(o.passes); $('vidSpeed').value = o.speed; $('vidAudioCodec').value = o.audioCodec;
    $('vidGamma').value=o.gamma;$('vidSharpen').value=o.sharpen;$('vidDeinterlace').checked=o.deinterlace;
    $('vidAudioBitrate').value = o.audioBitrate; $('vidRemoveAudio').checked = !!o.removeAudio; $('vidDenoise').checked = !!o.denoise; $('vidAudioOnlyFormat').value = o.audioOnlyFormat;
    for (const b of document.querySelectorAll('#vidPresets button')) b.setAttribute('aria-pressed', String(b.dataset.preset === key));
    sync();
  }

  // shows only what applies, keeps values inside the ranges of the chosen codec, and refreshes the size estimate
  function sync() {
    const operation=$('vidOperation').value,normal=operation==='encode',timeline=operation==='timeline';
    const vid = timeline||(normal&&mode === 'video'), gif = normal&&mode === 'gif', aud = normal&&mode === 'audio';
    const codec = V.CODECS[$('vidCodec').value] || V.CODECS.h264;
    const cont = $('vidContainer');
    for (const o of cont.options) o.hidden = !codec.containers.includes(o.value);
    if (!codec.containers.includes(cont.value)) cont.value = codec.containers[0];
    const crf = $('vidCrf');
    crf.min = codec.crf[0]; crf.max = codec.crf[1];
    if (+crf.value > codec.crf[1] || +crf.value < codec.crf[0]) crf.value = Math.min(codec.crf[1], Math.max(codec.crf[0], codec.crfDefault));
    const rateBitrate = $('vidRateMode').value === 'bitrate';
    const candidates=encInfo?V.encoderOrder($('vidCodec').value,new Set(encInfo.encoders||[]),{policy:$('vidEncoderPolicy').value}):[];
    const best=candidates[0];
    const show = (id, on) => $(`${id}Field`).classList.toggle('dep-hidden', !on);
    for (const id of ['vidCodec','vidEncoderPolicy','vidGamma','vidSharpen','vidDeinterlace', 'vidContainer', 'vidRateMode', 'vidSpeed']) show(id, vid);
    show('vidSubtitle',vid&&!timeline);show('vidTrimStart',!timeline);
    show('vidFrameInterval',operation==='sequence');show('vidFrameCount',operation==='sequence');
    show('vidTrimEnd',operation!=='poster'&&!timeline);show('vidHeight', vid || gif); show('vidFps', vid || gif);
    show('vidCrf', vid && !rateBitrate); show('vidBitrate', vid && rateBitrate);
    const canPass=!encInfo||candidates.some(V.canTwoPass);if(!canPass)$('vidPasses').value='1';
    show('vidPasses',vid&&rateBitrate&&canPass&&!timeline);
    show('vidAudioCodec', vid && !$('vidRemoveAudio').checked);
    show('vidAudioBitrate', (vid && !$('vidRemoveAudio').checked && $('vidAudioCodec').value !== 'copy' && $('vidAudioCodec').value !== 'flac') || aud);
    show('vidAudioTrack', vid || aud); show('vidAudioOnlyFormat', aud);
    show('vidSubtitleTrack', vid && !timeline && $('vidSubtitle').value !== 'none' && !subFile);
    $('vidRemoveAudio').closest('label').classList.toggle('dep-hidden', !vid);
    // Filtering needs re-encoding, so it is not offered for a copied stream.
    $('vidDenoise').closest('label').classList.toggle('dep-hidden', !(aud || (vid && !$('vidRemoveAudio').checked && $('vidAudioCodec').value !== 'copy')));
    $('vidSourceMetadata').closest('label').classList.toggle('dep-hidden', !(vid||aud||operation==='remux'));
    $('vidUseOnlineTags').closest('label').classList.toggle('dep-hidden', !aud);
    const coverEnabled=V.supportsOutputCover({operation,audioOnly:aud,audioOnlyFormat:$('vidAudioOnlyFormat').value});
    $('vidCoverRow').classList.toggle('dep-hidden',!coverEnabled);$('vidList').classList.toggle('cover-enabled',coverEnabled);
    $('vidCoverPick').title=$('vidAudioOnlyFormat').value==='opus'?'Opus: έως 40 KiB / up to 40 KiB':'JPEG/PNG ≤ 2 MiB';
    $('vidSubFileRow').classList.toggle('dep-hidden', !(timeline || (vid && $('vidSubtitle').value === 'burn')));
    $('vidSubFile').textContent=t(timeline?'vid.tl.subs':'vid.subFile');
    syncTimeline();
    $('vidOutRow').classList.toggle('dep-hidden', $('vidOut').value !== 'custom');
    for (const b of document.querySelectorAll('#vidPresets button')) { /* aria-pressed is set by applyPreset */ }
    estimate();
  }

  function syncTimeline(){
    OpsisTimeline.update(items.length===1?items[0]:null,$('vidOperation').value==='timeline'&&previewVisible(),items.length);
  }
  function estimate() {
    const el = $('vidEstimate');
    const o = V.validateOptions(collect());
    if (!o.ok) { el.textContent = ''; return; }
    if(o.options.operation!=='encode'&&o.options.operation!=='timeline'){el.textContent=({remux:t('vid.info.remux'),poster:t('vid.info.poster'),contact:t('vid.info.contact'),sequence:t('vid.info.sequence'),inspect:t('vid.info.inspect')})[o.options.operation];return;}
    let total = 0;
    for (const it of items) if (it.info && it.info.duration) total += V.predictBytes({ duration: it.info.duration, width: it.info.video && it.info.video.width, height: it.info.video && it.info.video.height, fps: it.info.video && it.info.video.fps }, o.options);
    if(o.options.operation==='timeline'){el.textContent=t('vid.info.timeline');return;}
    el.textContent = total > 0 ? fmt(t('vid.estimate'), { size: sizeText(total) }) : '';
  }

  function fillTracks() {
    const first = items.find((i) => i.info);
    const fillSel = (id, list, key) => {
      const sel = $(id), keep = sel.value;
      sel.textContent = '';
      const rows = list && list.length ? list : [{ index: 0, lang: '' }];
      for (const x of rows) sel.append(h('option', { value: String(x.index), text: x.lang ? fmt(t('vid.trackLang'), { n: x.index + 1, lang: x.lang }) : fmt(t('vid.track'), { n: x.index + 1 }) }));
      sel.value = [...sel.options].some((o) => o.value === keep) ? keep : '0';
    };
    fillSel('vidAudioTrack', first && first.info.audio);
    fillSel('vidSubtitleTrack', first && first.info.subtitles);
  }

  /* ---------------- encoders ---------------- */

  let encoderPending=null;
  function refreshEncoders(){
    if(encoderPending)return encoderPending;
    encoderPending=(async()=>{
      try{encInfo=await api.vidEncoders();}catch{encInfo={ffmpeg:false};}
      renderEncoders();if($('vidCodec'))sync();
    })().finally(()=>{encoderPending=null;});
    return encoderPending;
  }
  function renderEncoders() {
    const el = $('vidEnc');
    if (!el) return;
    el.textContent = '';
    if (!encInfo) { el.append(h('span', { text: t('conv.st.work') })); return; }
    if (!encInfo.ffmpeg) { el.append(h('span', { class: 'vid-warn', text: t('vid.enc.none') })); return; }
    const rows = [];
    for (const k of Object.keys(V.CODECS)) {
      const s = encInfo.summary[k];
      const text = s.best ? fmt(t('vid.enc.best'), { codec: V.CODECS[k].label, enc: s.best, hw: V.isHardware(s.best) ? ` (${t('vid.enc.gpu')})` : '' }) : fmt(t('vid.enc.nobest'), { codec: V.CODECS[k].label });
      rows.push(h('span', { class: 'vid-chip' + (s.best ? '' : ' none') + (s.best && V.isHardware(s.best) ? ' gpu' : ''), text }));
    }
    el.append(h('span', { class: 'vid-enc-title', text: t('vid.encoders') }), ...rows);
    if(encInfo.encoderListKnown){
      const audio=new Set(encInfo.audioEncoders||[]);
      el.append(h('span',{class:'vid-enc-title',text:t('vid.audio')}),
        ...Object.entries(V.AUDIO_ONLY).map(([format,spec])=>h('span',{class:'vid-chip'+(audio.has(spec.codec)?'':' none'),text:audio.has(spec.codec)?format.toUpperCase()+' · '+spec.codec:fmt(t('vid.enc.nobest'),{codec:format.toUpperCase()})})));
    }
  }
  async function detectWeb() {
    const el = $('vidEnc');
    const parts = [];
    try {
      if (typeof VideoEncoder !== 'undefined') {
        for (const k of Object.keys(V.CODECS)) {
          try { const r = await VideoEncoder.isConfigSupported({ codec: V.CODECS[k].webCodec, width: 1280, height: 720, bitrate: 2000000, framerate: 30 }); parts.push(`${V.CODECS[k].label} ${r.supported ? '✓' : '✗'}`); } catch (_) { parts.push(`${V.CODECS[k].label} ✗`); }
        }
      }
      const mr = typeof MediaRecorder !== 'undefined' ? ['video/webm;codecs=vp9', 'video/webm;codecs=av1', 'video/mp4'].filter((m) => MediaRecorder.isTypeSupported(m)).map((m) => m.replace('video/', '').replace(';codecs=', ' ')) : [];
      if (!document.body.contains(el)) return;
      const line = h('div', { class: 'vid-web', text: `${t('vid.web')} ${parts.join(' · ') || '—'}${mr.length ? ` · MediaRecorder: ${mr.join(', ')}` : ''}` });
      const prev = el.querySelector('.vid-web'); if (prev) prev.remove();
      el.append(line);
    } catch (_) { /* detection is informational only */ }
  }

  /* ---------------- file list ---------------- */

  function addPaths(paths,onlineTags=new Map()) {
    if(starting||running)return;
    const added = [],seen=new Set(items.map(f=>pathKey(f.path)).filter(Boolean));
    for (const p of paths || []) {
      if (pathKey(p) && items.length < V.LIMITS.maxFiles && !seen.has(pathKey(p))) {
        const it = { id: `v${Date.now().toString(36)}${++seq}`, path: p, name: p.split(/[\\/]/).pop(), state: 'wait', pct: 0, info: null, thumb: '' };
        if(onlineTags.has(pathKey(p)))it.onlineTags=onlineTags.get(pathKey(p));
        items.push(it); added.push(it);seen.add(pathKey(p));
      }
    }
    renderList();
    for(const it of added)previewQueue.add(it);
    void drainPreviews();
  }

  function prepareAB(path,range){
    if(starting||running||!$('vidPanel')||typeof path!=='string'||!path.trim()||/^[a-z][a-z0-9+.-]*:\/\//i.test(path)||!Number.isFinite(range?.start)||!Number.isFinite(range?.end)||range.start<0||range.end<=range.start||range.end>360000||items.some(x=>pathKey(x.path)!==pathKey(path)))return false;
    addPaths([path]);if(items.length!==1||pathKey(items[0].path)!==pathKey(path))return false;
    mode='video';$('vidOperation').value='remux';$('vidTrimStart').value=String(range.start);$('vidTrimEnd').value=String(range.end);sync();return true;
  }
  async function pickOutputCover(item=null){
    if(running||starting||coverPickBusy)return;
    coverPickBusy=true;
    const batchButton=$('vidCoverPick');if(batchButton)batchButton.disabled=true;
    try{
      const picked=await api.vidPick('cover');
      if(!picked?.[0]||running||starting)return;
      if(item){if(items.includes(item))item.outputCover=picked[0];}
      else{outputCover=picked[0];$('vidCoverName').textContent=outputCover.split(/[\\/]/).pop();}
    }catch{const status=$('vidStatus');if(status)status.textContent=t('vid.coverUnavailable');}
    finally{coverPickBusy=false;const button=$('vidCoverPick');if(button)button.disabled=false;renderList();}
  }
  function coverControls(item){
    const filename=typeof item.outputCover==='string'&&item.outputCover?item.outputCover.split(/[\\/]/).pop():item.outputCover===null?t('vid.coverNone'):t('vid.coverShared');
    const wrap=h('div',{class:'vid-item-cover'},[h('span',{class:'vid-meta',text:filename,title:filename})]);
    if(!running&&!starting){
      wrap.append(h('button',{class:'small-btn',text:t('vid.cover'),'data-queue-action':'cover-pick','aria-label':t('vid.cover')+' — '+item.name,disabled:coverPickBusy,onclick:()=>pickOutputCover(item)}),
        h('button',{class:'small-btn',text:t('vid.coverShared'),'data-queue-action':'cover-shared','aria-label':t('vid.coverShared')+' — '+item.name,disabled:coverPickBusy,onclick:()=>{if(running||starting||coverPickBusy)return;delete item.outputCover;renderList();}}),
        h('button',{class:'small-btn',text:t('vid.coverNoItem'),'data-queue-action':'cover-none','aria-label':t('vid.coverNoItem')+' — '+item.name,disabled:coverPickBusy,onclick:()=>{if(running||starting||coverPickBusy)return;item.outputCover=null;renderList();}}));
    }
    return wrap;
  }
  function renderList() {
    const list = $('vidList');
    if (!list) return;
    const previousFocus=C.captureQueueFocus(list,document.activeElement);
    list.textContent = '';
    $('vidResume').disabled=!!(running||starting||coverPickBusy)||!C.canResumeQueue(items);
    $('vidDrop').classList.toggle('dep-hidden', items.length > 0);
    for (const f of items) {
      const status = f.state === 'failed' ? fmt(t('conv.st.failed'), { why: f.err || '' }) : t(`conv.st.${f.state}`);
      const meta = f.info ? [f.info.video ? `${f.info.video.width}×${f.info.video.height}` : '', f.info.video ? f.info.video.codec : '', clock(f.info.duration)].filter(Boolean).join(' · ') : '';
      const picture=previewCache.get(f);
      const thumb = picture ? h('img', { class: 'vid-thumb', src: picture, alt: '', loading:'lazy' }) : h('div', { class: 'vid-thumb vid-thumb-empty', 'aria-hidden': 'true', text: '🎞' });
      const row = h('div', { class: `conv-row vid-row ${f.state}`, 'data-queue-id':f.id }, [
        thumb,
        h('div', { class: 'vid-info' }, [h('div', { class: 'conv-name', title: f.path, text: f.name }), h('div', { class: 'vid-meta', text: meta }),...(f.onlineTags?[h('div',{class:'vid-meta',text:t('vid.matched').replace('{x}',()=>[f.onlineTags.title,f.onlineTags.artist,f.onlineTags.album].filter(Boolean).join(' · '))})]:[]),coverControls(f)]),
        h('div', { class: 'conv-state', text: status + (f.note ? ` · ${f.note}` : '') }),
        h('div', { class: 'conv-bar', role:'progressbar', 'aria-label':f.name, 'aria-valuemin':'0', 'aria-valuemax':'100', 'aria-valuenow':String(C.itemPercent(f.state,f.pct)) }, [h('div', { class: 'conv-bar-fill', id: `vbar-${f.id}` })]),
        h('span',{class:'conv-percent', 'aria-hidden':'true',text:C.itemPercent(f.state,f.pct)+'%'}),
      ]);
      const actions=h('div',{class:'conv-row-actions'});
      if (f.state === 'done' && f.out) actions.append(h('button', { class: 'small-btn', text: t('conv.reveal'), 'data-queue-action':'reveal', 'aria-label':t('conv.reveal')+' — '+f.name, onclick: () => api.convReveal(f.out) }));
      if (!running&&!starting) actions.append(h('button', { class: 'small-btn', text: t('conv.remove'), 'data-queue-action':'remove', 'aria-label':t('conv.remove')+' — '+f.name, onclick: () => { if(running||starting)return;forgetPreview(f);items = items.filter((x) => x !== f); renderList(); fillTracks(); estimate(); } }));
      if(!running&&!starting&&!coverPickBusy){
        const index=items.indexOf(f),labels=conversionLabels();
        for(const [direction,key,symbol] of [[-1,'up','↑'],[1,'down','↓']]){
          actions.append(h('button',{type:'button',class:'small-btn',text:symbol,title:labels[key],'aria-label':labels[key]+' — '+f.name,'data-queue-action':key,disabled:index+direction<0||index+direction>=items.length,onclick:()=>{
            const moved=C.moveQueueItem(items,f.id,direction,!!(running||starting||coverPickBusy));
            if(moved){items=moved;renderList();fillTracks();estimate();}
          }}));
        }
      }
      if(actions.children.length)row.append(actions);
      list.append(row);
      const bar = $(`vbar-${f.id}`);
      C.updateItemProgress(bar,f.state,f.pct);
    }
    C.restoreQueueFocus(list,previousFocus,$('vidAdd'));queueChanged();
    if($('vidTimelineBox'))syncTimeline();
  }

  /* ---------------- run ---------------- */

  function onProgress(p) {
    if (!current || p.id !== current.id || !Number.isFinite(p.pct)) return;
    const previous=C.itemPercent(current.state,current.pct);
    current.pct = Math.max(0, Math.min(1, p.pct));
    const bar = $(`vbar-${current.id}`);
    if(C.updateItemProgress(bar,current.state,current.pct)!==previous)queueChanged();
  }

  async function start(unfinishedOnly=false) {
    if(running||starting||coverPickBusy)return;
    starting=true;preflightCancelled=false;$('vidCancel').disabled=false;$('vidCancel').classList.remove('dep-hidden');$('vidStart').disabled=true;
    $('vidResume').disabled=true;renderList();
    try{await startQueue(unfinishedOnly);}
    catch(error){$('vidStatus').textContent=String(error?.message||error).slice(0,200);}
    finally{
      starting=false;preflightCancelled=false;running=null;current=null;$('vidCancel').disabled=false;
      $('vidStart').disabled=false;$('vidStart').classList.remove('dep-hidden');$('vidCancel').classList.add('dep-hidden');
      renderList();document.dispatchEvent(new Event('waveframe:converter-idle'));
    }
  }
  async function startQueue(unfinishedOnly=false){
    const status = $('vidStatus'),selected=C.queueSelection(items,unfinishedOnly);
    if (!selected.length) { status.textContent = t('conv.needFiles'); return; }
    if($('vidOperation').value==='timeline'&&selected.length!==1){status.textContent=t('vid.tl.oneFile');return;}
    const v = V.validateOptions(collect());
    if (!v.ok&&v.errors.includes('segments')) { status.textContent = t('vid.tl.empty'); return; }
    if (!v.ok) { status.textContent = fmt(t('conv.invalid'), { what: v.errors.join(', ') }); return; }
    if ($('vidOut').value === 'custom' && !localStorage.getItem('waveframe.vidDestFolder')) { status.textContent = t('conv.out.needFolder'); return; }
    const outMode=$('vidOut').value,outDir=localStorage.getItem('waveframe.vidDestFolder')||'';
    const applyOnlineTags=v.options.audioOnly&&v.options.operation==='encode'&&$('vidUseOnlineTags').checked;
    const coverEnabled=V.supportsOutputCover(v.options),coverForBatch=coverEnabled?outputCover:undefined;
    const st = await api.convStatus();
    if(preflightCancelled)return;
    if (!st.ffmpeg) {
      const r = await api.convEnsureFfmpeg();
      if(preflightCancelled)return;
      if (!r.ok) { status.textContent = r.declined ? t('vid.ffmpegNeeded') : fmt(t('conv.ffmpegFailed'), { why: r.error || '' }); return; }
      await refreshEncoders();
    } else await refreshEncoders();
    if(preflightCancelled)return;
    const audioEncoder=V.requiredAudioEncoder(v.options);
    // Audio extraction necessarily needs an audio encoder; regular video may
    // have no audio stream, so defer that decision to the actual encode.
    if(v.options.audioOnly&&audioEncoder&&encInfo?.encoderListKnown&&!encInfo.audioEncoders?.includes(audioEncoder)){
      status.textContent=fmt(t('vid.err.noEncoder'),{codec:audioEncoder});return;
    }
    const needsEncoder = V.needsVideoEncoder(v.options);
    if (needsEncoder && encInfo && !V.encoderOrder(v.options.codec,new Set(encInfo.encoders||[]),{policy:v.options.encoderPolicy,passes:v.options.passes}).length) { status.textContent = fmt(t('vid.err.noEncoder'), { codec: V.CODECS[v.options.codec].label }); return; }
    for (const f of selected) { f.state = 'wait'; f.pct = 0; f.err = ''; f.note = ''; f.out = ''; }
    $('vidStart').classList.add('dep-hidden'); $('vidCancel').classList.remove('dep-hidden'); $('vidFill').style.width = '0%';
    $('vidTrack').setAttribute('aria-valuenow', '0');
    $('vidTrack').classList.remove('dep-hidden');
    status.textContent = '';
    const queue = C.createQueue(selected, async (item) => {
      current = item; item.state = 'work'; renderList();
      try {
        const r = await api.vidEncode({ id: item.id, path: item.path, options: v.options, outMode, outDir, outputTags:applyOnlineTags?item.onlineTags:undefined,outputCover:coverEnabled?V.coverForItem(item,coverForBatch):undefined });
        if (!r.ok) throw Object.assign(new Error(r.error || r.code), { code: r.code });
        item.state = 'done'; item.out = r.output;
        if(r.inspection){const i=r.inspection;item.note=fmt(t('vid.note.inspect'),{black:i.black,frozen:i.frozen,silence:i.silence,errors:i.errors,peak:i.peak===null?'—':i.peak+' dB'});}else if(r.outputCount)item.note=r.outputCount+' PNG frames';else if(r.keyframeCut)item.note=t('vid.note.keyframe');
        else if (r.fellBackFrom && r.encoder) item.note = fmt(t('vid.hwFallback'), { from: r.fellBackFrom, to: r.encoder });
        else if (r.encoder && V.isHardware(r.encoder)) item.note = fmt(t('vid.hwUsed'), { enc: r.encoder });
        if(r.subtitles)item.note=[item.note,r.subtitles.split(/[\\/]/).pop()].filter(Boolean).join(' · ');
        if(r.coverStatus)item.note=[item.note,r.coverStatus==='added'?t('vid.note.coverAdded'):t('vid.note.coverKept')].filter(Boolean).join(' · ');
        return r;
      } catch (e) {
        item.state = e.code === 'cancelled' ? 'cancelled' : 'failed';
        item.err = ({ 'no-video': t('vid.err.noVideo'), 'no-audio': t('conv.err.noaudio'), 'no-encoder': fmt(t('vid.err.noEncoder'), { codec: V.CODECS[v.options.codec].label }) })[e.code] || e.message;
        throw e;
      } finally { current=null;renderList(); }
    }, (p) => { const pct = Math.round(p.overall * 100); $('vidFill').style.width = `${pct}%`; $('vidTrack').setAttribute('aria-valuenow', String(pct)); }, queueChanged);
    running = queue;queueChanged();
    const results = await queue.start();
    for(const result of results)if(result.status==='cancelled'&&result.item.state!=='done')result.item.state='cancelled';
    running = null; current = null;
    $('vidStart').classList.remove('dep-hidden'); $('vidCancel').classList.add('dep-hidden');
    status.textContent = fmt(t('conv.summary'), { ok: results.filter((r) => r.status === 'done').length, n: results.length });
    renderList();
  }

  function cancel() {
    if(starting&&!running){preflightCancelled=true;$('vidCancel').disabled=true;$('vidStatus').textContent=t('conv.st.cancelled');queueChanged();return;}
    if (!running) return;
    running.cancel();
    if (current) api.convCancel(current.id); // same cancel channel as the audio converter: kills ffmpeg and removes the partial file
  }

  /* ---------------- wiring ---------------- */

  function wire() {
    const identify=()=>{const result=V.onlineSource($('vidOnlineUrl').value);$('vidOnlineStatus').textContent=!result?t('ol.invalidUrl'):result.provider+' · '+result.kind+' · '+({ 'metadata-only':t('ol.metadataOnly'),'adapter-required':t('ol.adapterPending'),'direct-candidate':t('ol.directCandidate'),'unverified':t('ol.unverified')})[result.capability]+' · '+t('ol.noDownload');};
    $('vidOnlineAnalyze').addEventListener('click',identify);
    const choice=$('vidYoutubeItems'),match=$('vidYoutubeMatch'),queue=$('vidYoutubeQueue'),all=$('vidYoutubeAll'),selectionStatus=$('vidYoutubeSelectionStatus');
    let previewRows=[],bindings=new Map(),matching=false,previewBusy=false,spotifyLink=null,previewProvider=null;
    const selected=()=>Array.from(choice.selectedOptions,x=>Number(x.value));
    const refreshSelection=()=>{
      const sel=selected();all.disabled=!previewRows.length||matching;match.disabled=matching||sel.length!==1;queue.disabled=matching||!sel.length||sel.some(i=>!bindings.has(i));
      $('vidSpotifyOpen').disabled=!spotifyLink;
      selectionStatus.textContent=t('ol.selected').replace('{n}',sel.length).replace('{m}',bindings.size);
    };
    const resetSelection=()=>{previewRows=[];spotifyLink=null;previewProvider=null;bindings.clear();choice.replaceChildren();refreshSelection();};
    choice.addEventListener('change',refreshSelection);
    all.addEventListener('click',()=>{for(const opt of choice.options)opt.selected=true;refreshSelection();});
    match.addEventListener('click',async()=>{
      const sel=selected();if(matching||sel.length!==1)return;
      const index=sel[0],row=previewRows[index];matching=true;refreshSelection();
      try{
        const picked=await api.vidPick('media-one');
        if(!choice.isConnected||previewRows[index]!==row||!picked?.[0])return;
        bindings.set(index,picked[0]);choice.options[index].textContent=(index+1)+'. '+row.title+' — '+row.channel+' [✓ '+picked[0].split(/[\\/]/).pop()+']';
      }finally{matching=false;if(choice.isConnected)refreshSelection();}
    });
    queue.addEventListener('click',()=>{
      if(running||starting||matching){selectionStatus.textContent=t('ol.busy');return;}
      const plan=V.playlistQueuePlan(previewRows,selected(),bindings,items.map(x=>x.path),V.LIMITS.maxFiles-items.length);
      if(!plan.ok){selectionStatus.textContent='Queue: '+plan.code;return;}
      const tags=new Map();for(const index of selected()){const row=previewRows[index],path=bindings.get(index),value=V.matchedAudioTags(row,previewProvider);if(Object.keys(value).length)tags.set(pathKey(path),value);}
      addPaths(plan.paths,tags);selectionStatus.textContent=t('ol.queued').replace('{n}',plan.paths.length);
    });
    $('vidSpotifyOpen').addEventListener('click',()=>{const sel=selected();const link=sel.length===1&&previewRows[sel[0]]?.link||spotifyLink;if(link)void api.vidSpotifyOpen(link).catch(()=>{});});
    const previewButtons=['vidYoutubePreview','vidSpotifyPreview','vidOtherPreview'].map(id=>$(id));
    const cancelPreview=$('vidYoutubeCancel'),previewOutput=$('vidYoutubeResults'),urlField=$('vidOnlineUrl');
    async function runPreview(request,field=null){
      if(previewBusy||matching||!choice.isConnected)return;
      const credential=field?.value,url=urlField.value;if(field)field.value='';
      previewOutput.value='';resetSelection();previewBusy=true;
      for(const b of previewButtons)b.disabled=true;cancelPreview.disabled=false;
      try{
        const result=await request(url,credential);if(!choice.isConnected)return;
        if(!result?.ok){previewOutput.value='Preview: '+(result?.code||'failed');return;}
        const rows=Array.isArray(result.items)?result.items.slice(0,200):[];
        previewProvider=result.source;spotifyLink=result.source==='Spotify'?result.link:null;
        if(!result.collectionOnly){
          previewRows=rows;
          for(const [i,row] of rows.entries())choice.append(h('option',{value:String(i),text:(row.position+1)+'. '+row.title+' — '+row.channel}));
        }
        refreshSelection();
        previewOutput.value=result.source+' — '+rows.length+' items'+(result.truncated?' (limit reached)':'')+'\n'+rows.map(x=>(x.position+1)+'. '+x.title+' — '+x.channel+(x.link?' · '+x.link:'')).join('\n')+(result.collectionOnly?'\n'+t('ol.collectionOnly'):'');
      }catch{if(choice.isConnected)previewOutput.value=t('ol.previewFailed');}
      finally{previewBusy=false;for(const b of previewButtons)b.disabled=false;cancelPreview.disabled=true;}
    }
    previewButtons[0].addEventListener('click',()=>runPreview((url,key)=>api.vidYoutubePreview(url,key),$('vidYoutubeKey')));
    previewButtons[1].addEventListener('click',()=>runPreview((url,token)=>api.vidSpotifyPreview(url,token),$('vidSpotifyToken')));
    previewButtons[2].addEventListener('click',()=>runPreview(url=>api.vidProviderPreview(url)));
    cancelPreview.addEventListener('click',()=>api.vidYoutubeCancel());
    $('vidOnlineCancel').addEventListener('click',()=>api.vidOnlineCancel());
    if(!onlineListening){onlineListening=true;api.onVidOnlineProgress(data=>{
      if(!$('vidOnlineDownload')?.disabled||!data||!Number.isFinite(data.received))return;
      const mib=n=>(n/1048576).toFixed(1)+' MiB';
      $('vidOnlineStatus').textContent=t('ol.downloading')+' '+mib(data.received)+(data.total?' / '+mib(data.total)+' ('+Math.min(100,Math.round(data.received/data.total*100))+'%)':'')+' · '+mib(data.bytesPerSecond||0)+'/s';
    });}
    $('vidOnlineDownload').addEventListener('click',async()=>{
      const button=$('vidOnlineDownload'),cancel=$('vidOnlineCancel'),status=$('vidOnlineStatus');
      if(button.disabled||running||starting||items.length>=V.LIMITS.maxFiles)return;
      const url=$('vidOnlineUrl').value,source=V.onlineSource(url);
      if(source?.capability!=='direct-candidate'||source.kind!=='item'){status.textContent=t('ol.directOnly');return;}
      button.disabled=true;cancel.disabled=false;status.textContent=t('ol.downloading');
      try{const result=await api.vidOnlineDownload(url);if(result?.ok){addPaths([result.path]);status.textContent=items.some(x=>pathKey(x.path)===pathKey(result.path))?t('ol.savedQueued'):t('ol.savedLater');}else status.textContent='Download: '+(result?.code||'failed');}
      catch{status.textContent=t('ol.downloadFailed');}
      finally{button.disabled=false;cancel.disabled=true;}
    });
    $('vidOnlineUrl').addEventListener('input',()=>{$('vidOnlineStatus').textContent=t('ol.identify');});
    $('vidOnlineUrl').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();identify();}});
    $('vidAdd').addEventListener('click', async () => addPaths(await api.vidPick('video')));
    $('vidDrop').addEventListener('click', async () => addPaths(await api.vidPick('video')));
    $('vidDrop').addEventListener('keydown', async (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); addPaths(await api.vidPick('video')); } });
    for (const ev of ['dragenter', 'dragover']) $('vidDrop').addEventListener(ev, (e) => { e.preventDefault(); $('vidDrop').classList.add('over'); });
    $('vidDrop').addEventListener('dragleave', () => $('vidDrop').classList.remove('over'));
    $('vidDrop').addEventListener('drop', async (e) => { e.preventDefault(); $('vidDrop').classList.remove('over'); addPaths(await api.convApproveDrop([...e.dataTransfer.files].map(f=>api.pathForFile(f)).filter(Boolean)).catch(()=>[])); });
    $('vidClear').addEventListener('click', () => { if (!running&&!starting) { clearPreviews();items = []; renderList(); fillTracks(); estimate(); } });
    $('vidPresets').addEventListener('click', (e) => { const b = e.target.closest('button[data-preset]'); if (b) applyPreset(b.dataset.preset); });
    for (const id of ['vidOperation','vidFrameInterval','vidFrameCount','vidSourceMetadata','vidCodec','vidEncoderPolicy','vidGamma','vidSharpen','vidDeinterlace', 'vidContainer', 'vidHeight', 'vidFps', 'vidRateMode', 'vidCrf', 'vidBitrate', 'vidPasses', 'vidSpeed', 'vidAudioCodec', 'vidAudioBitrate', 'vidAudioTrack', 'vidAudioOnlyFormat', 'vidSubtitle', 'vidSubtitleTrack', 'vidTrimStart', 'vidTrimEnd', 'vidRemoveAudio', 'vidDenoise']) {
      $(id).addEventListener('change', sync);
      if ($(id).tagName === 'INPUT') $(id).addEventListener('input', estimate);
    }
    $('vidOut').addEventListener('change', () => { WaveframeBackup.persist(localStorage,'waveframe.vidDestMode',$('vidOut').value); sync(); });
    $('vidOutPick').addEventListener('click', async () => {
      const r = await api.convChooseFolder();
      if (r && !r.canceled && WaveframeBackup.persist(localStorage,'waveframe.vidDestFolder',r.folderPath)) $('vidOutPath').textContent = r.folderPath;
    });
    $('vidSubFile').addEventListener('click', async () => {
      const r = await api.vidPick('subtitle');
      if (r && r[0]) { subFile = r[0]; $('vidSubFileName').textContent = subFile.split(/[\\/]/).pop(); sync(); }
    });
    $('vidCoverPick').addEventListener('click',()=>pickOutputCover());
    $('vidCoverClear').addEventListener('click',()=>{if(running||starting||coverPickBusy)return;outputCover='';$('vidCoverName').textContent=t('vid.coverNone');renderList();});
    $('vidStart').addEventListener('click', ()=>start());
    $('vidResume').addEventListener('click', ()=>start(true));
    $('vidCancel').addEventListener('click', cancel);
    if (!listening) { listening = true; api.onConvProgress(onProgress); }
  }

  document.addEventListener('waveframe:converter-built', () => { if (!running&&!starting) build(); });
  build();
  // exposed for the layout self-test (every language x zoom) and the unit-level checks
  window.WaveframeVideoUi = { queueOverview:()=>C.queueOverview(items,!!(running||starting)), queueControls:()=>({...(running?.controls||{canPause:false,pauseRequested:false,waiting:false,cancelled:false}),canCancel:!!(running||starting)&&!preflightCancelled&&!running?.isCancelled,canRetry:!running&&!starting&&!coverPickBusy&&C.canResumeQueue(items)}), pauseAfterCurrent:()=>running?.pause()||false,continueQueue:()=>running?.resume()||false,cancelQueue:cancel,retryQueue:()=>start(true), busy:()=>!!(running||starting), prepareAB, addPaths, clearItems: () => { if(running||starting)return;clearPreviews();items = []; renderList(); }, showRunning: (on) => { $('vidStart').classList.toggle('dep-hidden', on); $('vidCancel').classList.toggle('dep-hidden', !on); $('vidTrack').classList.toggle('dep-hidden', !on); }, applyPreset, collect, getEncInfo: () => encInfo };
  queueChanged();
})();
