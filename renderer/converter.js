'use strict';
// Export / convert tab (1.8.0 converter, merged with the old Export tab in 1.9.0: playlist tracks and files share one list and one set of options). Loaded lazily the first time the tab is opened (see app.js), so it costs nothing until then.
// Two routes per file:
//  - direct:    ffmpeg (main process) reads the original and does decode / trim / rate / channels / codec;
//  - processed: used when loudness normalisation or the Enhancer's effects are requested, or when no ffmpeg exists and the output is WAV:
//               decode here (Web Audio), trim, render through OfflineAudioContext, BS.1770 gain, then write WAV (pure JS) or hand it to ffmpeg.
// Pure logic (validation, naming, WAV writer, gain maths, queue) lives in convlib.js.

(function () {
  const C = window.WaveframeConv;
  const pathKey=window.OpsisPathIdentity.key;
  const api = window.waveframe;
  const OPT_KEY = 'waveframe.conv.opts';
  const root = document.getElementById('tab-converter');
  const $ = (id) => document.getElementById(id);
  let files = [];
  let running = null,starting=false,preflightCancelled=false,languagePending=false;
  let seq = 0,activeDspSession=null;

  const h = (tag, props = {}, kids = []) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) { if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k.startsWith('data-') || k.startsWith('aria-') || k === 'role') e.setAttribute(k, v); else e[k] = v; }
    for (const c of [].concat(kids)) if (c) e.append(c);
    return e;
  };
  const fmt = (s, vars) => Object.entries(vars || {}).reduce((acc, [k, v]) => acc.split(`{${k}}`).join(String(v)), s);

  function conversionLabels(){return OpsisFeatureGuide.conversionCenterUi(WaveframeBackup.readPreference(localStorage,'waveframe.lang','el'));}
  function queueChanged(){document.dispatchEvent(new Event('waveframe:converter-queue-changed'));}

  // Both original queues remain independent owners; the shared overview only
  // reads their snapshots and navigates to the selected original panel.
  function syncConversionCenter(){
    const center=$('conversionCenter');if(!center)return;
    const labels=conversionLabels(),snapshots=[
      ['audio',t('vp.groupSound'),window.WaveframeConverter?.queueOverview(), 'convTitle',window.WaveframeConverter?.queueControls()],
      ['video',t('tab.video'),window.WaveframeVideoUi?.queueOverview(), 'vidTitle',window.WaveframeVideoUi?.queueControls()]
    ];
    const empty=C.queueOverview([],false),rows=snapshots.map(([kind,title,state,target,controls])=>({kind,title,state:state||empty,target,controls:controls||{}}));
    const pauseLabels=OpsisFeatureGuide.queuePauseUi(WaveframeBackup.readPreference(localStorage,'waveframe.lang','el'));
    const total={total:0,wait:0,work:0,done:0,failed:0,cancelled:0};
    for(const row of rows)for(const key of Object.keys(total))total[key]+=row.state.counts[key];
    const signature=JSON.stringify([labels,pauseLabels,rows,total]);
    if(center.dataset.signature===signature)return;
    center.dataset.signature=signature;
    $('conversionCenterTitle').textContent=labels.title;
    const counts=$('conversionCenterCounts');
    counts.replaceChildren(...Object.entries(total).map(([key,value])=>h('div',{class:'conversion-count'},[h('dt',{text:labels[key]}),h('dd',{text:String(value)})])));
    for(const {kind,title,state,target,controls} of rows){
      const card=$('conversionCenter-'+kind),button=card.querySelector('[data-center-action="open"]'),status=card.querySelector('p'),heading=card.querySelector('h3');
      heading.textContent=title;
      status.textContent=state.active?state.active.name+' · '+state.active.percent+'%':state.busy?labels.preparing:labels.total+': '+state.counts.total+' · '+labels.done+': '+state.counts.done;
      button.textContent=labels.open;button.setAttribute('aria-label',labels.open+' — '+title);
      button.disabled=!$(target);
      if(controls.waiting)status.textContent=pauseLabels.paused;
      else if(controls.pauseRequested)status.textContent+=' · '+pauseLabels.requested;
      for(const [action,label,enabled] of [['pause',controls.pauseRequested?pauseLabels.resume:pauseLabels.pause,controls.pauseRequested||controls.canPause],['cancel',t('conv.cancel'),controls.canCancel],['retry',t('conv.resume'),controls.canRetry]]){
        const control=card.querySelector('[data-center-action="'+action+'"]');control.textContent=label;control.setAttribute('aria-label',label+' — '+title);control.disabled=!enabled;
      }
    }
  }
  function buildConversionCenter(){
    const labels=conversionLabels(),center=h('section',{class:'panel conversion-center',id:'conversionCenter','aria-labelledby':'conversionCenterTitle'});
    center.append(h('h2',{id:'conversionCenterTitle',text:labels.title}),h('dl',{id:'conversionCenterCounts',class:'conversion-center-counts'}));
    const cards=h('div',{class:'conversion-center-cards'});
    for(const [kind,target] of [['audio','convTitle'],['video','vidTitle']]){
      const button=h('button',{type:'button',class:'small-btn',text:labels.open,'data-center-action':'open'});
      button.addEventListener('click',()=>{
        const heading=$(target);if(!heading)return;
        OpsisSections.reveal(heading);
        heading.tabIndex=-1;heading.focus({preventScroll:true});heading.scrollIntoView({block:'nearest',behavior:'instant'});
      });
      const owner=()=>kind==='audio'?window.WaveframeConverter:window.WaveframeVideoUi;
      const actions=h('div',{class:'conversion-center-actions'},[button]);
      for(const action of ['pause','cancel','retry']){
        const control=h('button',{type:'button',class:'small-btn','data-center-action':action,disabled:true});
        control.addEventListener('click',()=>{
          const queue=owner();if(!queue)return;
          const state=queue.queueControls();
          if(action==='pause'){if(state.pauseRequested)queue.continueQueue();else if(state.canPause)queue.pauseAfterCurrent();}
          else if(action==='cancel'&&state.canCancel)queue.cancelQueue();
          else if(action==='retry'&&state.canRetry)queue.retryQueue();
        });actions.append(control);
      }
      cards.append(h('div',{id:'conversionCenter-'+kind,class:'conversion-center-card'},[h('h3'),h('p',{class:'hint'}),actions]));
    }
    center.append(cards);return center;
  }
  document.addEventListener('waveframe:converter-queue-changed',syncConversionCenter);

  /* ---------------- pure helpers ---------------- */

  // "90", "1:30", "0:01:30.5", "" -> seconds (NaN when malformed)
  function parseTime(text) {
    const s = String(text == null ? '' : text).trim().replace(',', '.');
    if (!s) return 0;
    if (!/^\d+(\.\d+)?(:\d{1,2}(\.\d+)?){0,2}$/.test(s)) return NaN;
    return s.split(':').reduce((acc, part) => acc * 60 + parseFloat(part), 0);
  }

  async function decode(bytes, rate) {
    const ctx = new (window.AudioContext || window.webkitAudioContext)(rate >= 8000 && rate <= 96000 ? { sampleRate: rate } : undefined);
    try {
      const copy = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
      return await ctx.decodeAudioData(copy);
    } finally { ctx.close().catch(() => {}); }
  }

  // decoded AudioBuffer + validated options -> { channels, sampleRate, lufs, gainDb, limited }
  async function processBuffer(decoded, o, hooks = {}) {
    const sr = decoded.sampleRate, rateOut = o.sampleRate || sr;
    const start = Math.round(o.trimStart * sr);
    const end = o.trimEnd > 0 ? Math.min(decoded.length, Math.round(o.trimEnd * sr)) : decoded.length;
    if (start >= end) throw Object.assign(new Error('trim'), { code: 'trim' });
    const len = end - start;
    let chs = [];
    if(o.effects&&o.nativeDsp===true){
      if(decoded.numberOfChannels>2||rateOut<44100||rateOut>96000||len/sr>300)throw Object.assign(new Error('Experimental native DSP: mono/stereo, 44.1–96 kHz, max 5 minutes'),{code:'native-dsp-format'});
      const frames=Math.round(len/sr*rateOut);
      if(!frames||frames>rateOut*300||frames*8>128*1024*1024)throw new Error('Native DSP: 128 MiB PCM limit');
      // Same-rate input is read directly from the decoded channel views.
      // For resampling use the original buffer with a trim offset, then reuse
      // the private resampled output as destination. Never mutate the source.
      let l,rr,inputOffset=0,output;
      if(rateOut===sr){
        l=decoded.getChannelData(0);rr=decoded.getChannelData(decoded.numberOfChannels===1?0:1);
        inputOffset=start;output=[new Float32Array(frames),new Float32Array(frames)];
      }else{
        const ctx=new OfflineAudioContext(2,frames,rateOut);
        const src=ctx.createBufferSource();src.buffer=decoded;src.connect(ctx.destination);
        src.start(0,start/sr,len/sr);
        const dry=await ctx.startRendering();
        l=dry.getChannelData(0);rr=dry.getChannelData(1);output=[l,rr];
      }
      if(hooks.cancelled?.())throw Object.assign(new Error('cancelled'),{code:'cancelled'});
      const cfg=o.nativeDspConfig||WaveframeAudio.nativeDspConfigV2(engine.state,'native',false);
      const opened=await api.nativeDspOpen(rateOut,2,frames,cfg);
      if(!opened?.ok)throw new Error(opened?.code||'native-dsp-failed');
      const session=opened.session;activeDspSession=session;
      try{
        if(opened.blockFrames!==32768)throw new Error('native-dsp-protocol');
        chs=output;
        for(let offset=0;offset<frames;offset+=opened.blockFrames){
          if(hooks.cancelled?.())throw Object.assign(new Error('cancelled'),{code:'cancelled'});
          const count=Math.min(opened.blockFrames,frames-offset),pcm=new Uint8Array(count*8),view=new DataView(pcm.buffer);
          for(let i=0;i<count;i++){view.setFloat32(i*8,l[inputOffset+offset+i],true);view.setFloat32(i*8+4,rr[inputOffset+offset+i],true);}
          const result=await api.nativeDspChunk(session,pcm);
          if(hooks.cancelled?.())throw Object.assign(new Error('cancelled'),{code:'cancelled'});
          if(!result?.ok||!(result.pcm instanceof Uint8Array)||result.pcm.byteLength!==pcm.byteLength)throw new Error(result?.code||'native-dsp-failed');
          const out=new DataView(result.pcm.buffer,result.pcm.byteOffset,result.pcm.byteLength);
          for(let i=0;i<count;i++){chs[0][offset+i]=out.getFloat32(i*8,true);chs[1][offset+i]=out.getFloat32(i*8+4,true);}
          hooks.progress?.((offset+count)/frames);
        }
        const done=await api.nativeDspFinish(session);
        if(!done?.ok)throw new Error(done?.code||'native-dsp-failed');
      }finally{if(activeDspSession===session)activeDspSession=null;await api.nativeDspCancel(session).catch(()=>{});}
    } else if (o.effects) {
      const tb = new AudioBuffer({ length: len, numberOfChannels: decoded.numberOfChannels, sampleRate: sr });
      for (let c = 0; c < decoded.numberOfChannels; c++) tb.copyToChannel(decoded.getChannelData(c).subarray(start, end), c);
      const rendered = await engine.renderOffline(tb, { tempo: 1, rate: rateOut }); // the Enhancer's live chain, at normal speed
      const frames = Math.round(len / sr * rateOut);
      chs = [rendered.getChannelData(0).slice(0, frames), rendered.getChannelData(1).slice(0, frames)];
    } else if (rateOut !== sr) {
      const ctx = new OfflineAudioContext(decoded.numberOfChannels, Math.ceil(len / sr * rateOut), rateOut);
      const tb = ctx.createBuffer(decoded.numberOfChannels, len, sr);
      for (let c = 0; c < decoded.numberOfChannels; c++) tb.copyToChannel(decoded.getChannelData(c).subarray(start, end), c);
      const src = ctx.createBufferSource(); src.buffer = tb; src.connect(ctx.destination); src.start();
      const rendered = await ctx.startRendering();
      for (let c = 0; c < rendered.numberOfChannels; c++) chs.push(rendered.getChannelData(c));
    } else {
      for (let c = 0; c < decoded.numberOfChannels; c++) chs.push(decoded.getChannelData(c).slice(start, end));
    }
    chs = C.mapChannels(chs, o.channels);
    let lufs = NaN, gainDb = 0, limited = false;
    if (o.normalize) {
      lufs = WaveframeAudio.integratedLufs(chs, rateOut);
      let peak = 0;
      for (const ch of chs) for (let i = 0; i < ch.length; i++) { const a = Math.abs(ch[i]); if (a > peak) peak = a; }
      const safe = C.peakSafeGainDb(C.targetGainDb(lufs, o.targetLufs), peak);
      gainDb = safe.gainDb; limited = safe.limited;
      if (gainDb !== 0) C.applyGainDb(chs,gainDb);
    }
    return { channels: chs, sampleRate: rateOut, lufs, gainDb, limited };
  }

  /* ---------------- one file ---------------- */

  async function convertFile(item, o, ctx) {
    const id = item.id;
    const out = { outMode: ctx.outMode || 'default', outDir: ctx.outDir };
    const isTrack = item.kind === 'track';
    const processed = isTrack || o.normalize || o.effects || !ctx.ffmpeg;
    if (!processed) {
      const r = await api.convDirect({ id, path: item.path, options: o, ...out });
      if (!r.ok) throw Object.assign(new Error(r.error || r.code), { code: r.code });
      return { output: r.output };
    }
    const info = ctx.ffmpeg && !isTrack ? await api.convProbe(item.path) : null;
    if (info && !info.hasAudio) throw Object.assign(new Error('no-audio'), { code: 'no-audio' });
    if(ctx.cancelled())throw Object.assign(Error('cancelled'),{code:'cancelled'});
    ctx.report(0.05);
    let read;
    if (isTrack) {
      const t0 = item.track; // playlist entry: a File from the picker or a URL
      read = { bytes: new Uint8Array(t0.file ? await t0.file.arrayBuffer() : await (await fetch(t0.url)).arrayBuffer()) };
    } else read = await api.convRead(item.path);
    if (!read || read.tooLarge) throw Object.assign(new Error('file too large to process in memory'), { code: 'too-large' });
    if(ctx.cancelled())throw Object.assign(Error('cancelled'),{code:'cancelled'});
    let decoded;
    try { decoded = await decode(read.bytes, info && info.sampleRate); }
    catch (_) {
      if(ctx.cancelled())throw Object.assign(Error('cancelled'),{code:'cancelled'});
      read=null;
      const pre = ctx.ffmpeg && !isTrack ? await api.convPredecode(item.path, info && info.sampleRate) : null; // WMA, AIFF, video containers ...
      if (!pre) throw Object.assign(new Error('decode-failed'), { code: 'decode-failed' });
      decoded = await decode(pre.bytes, info && info.sampleRate);
    }
    read = null;
    if (ctx.cancelled()) throw Object.assign(new Error('cancelled'), { code: 'cancelled' });
    ctx.report(0.25);
    const p = await processBuffer(decoded, o,{cancelled:ctx.cancelled,progress:f=>ctx.report(.25+.25*f)});
    if (ctx.cancelled()) throw Object.assign(new Error('cancelled'), { code: 'cancelled' });
    ctx.report(0.5);
    const depth = o.format === 'wav' ? o.depth : 24;
    const wav = C.writeWav(p.channels, p.sampleRate, depth);
    if(ctx.cancelled())throw Object.assign(Error('cancelled'),{code:'cancelled'});
    ctx.setBase(0.5);
    const r = await api.convEncode({ id, ...(isTrack ? { name: item.name } : { path: item.path }), wav: new Uint8Array(wav), options: o, duration: p.channels[0].length / p.sampleRate, ...out });
    if (!r.ok) throw Object.assign(new Error(r.error || r.code), { code: r.code });
    return { output: r.output, lufs: p.lufs, gainDb: p.gainDb, limited: p.limited };
  }

  /* ---------------- UI ---------------- */

  // the quality presets of the old Export tab
  const PRESETS = [
    { key: 'low', format: 'mp3', bitrate: 96, sampleRate: 22050 },
    { key: 'medium', format: 'mp3', bitrate: 128, sampleRate: 44100 },
    { key: 'high', format: 'mp3', bitrate: 320, sampleRate: 48000 },
    { key: 'lossless', format: 'flac', depth: 16, sampleRate: 48000 },
  ];
  function applyPreset(p) {
    $('convFormat').value = p.format; $('convMode').value = 'cbr';
    if (p.bitrate) $('convBitrate').value = String(p.bitrate);
    if (p.depth) $('convDepth').value = String(p.depth);
    $('convRate').value = String(p.sampleRate);
    $('convFormat').dispatchEvent(new Event('change'));
  }

  const FORMAT_KEYS = ['mp3', 'flac', 'wav', 'aac', 'ogg', 'opus', 'aiff', 'alac', 'wma'];
  const FORMAT_LABEL = { mp3: 'MP3', flac: 'FLAC', wav: 'WAV', aac: 'AAC (M4A)', ogg: 'OGG Vorbis', opus: 'Opus', aiff: 'AIFF', alac: 'ALAC (M4A)', wma: 'WMA' };

  function loadSaved() { try { return JSON.parse(localStorage.getItem(OPT_KEY) || '{}'); } catch (_) { return {}; } }
  function save(o) { WaveframeBackup.persist(localStorage,OPT_KEY,JSON.stringify(o)); }

  // One titled frame per kind of setting.
  const box = (key, kids) => h('div', { class: 'opt-box' }, [h('h4', { class: 'opt-title', 'data-i18n': key, text: t(key) }), ...kids]);
  function select(id, options, value) {
    const s = h('select', { id });
    for (const [v, label] of options) s.append(h('option', { value: String(v), text: label }));
    s.value = String(value);
    return s;
  }
  function field(labelKey, control, id) { return h('div', { class: 'conv-field', id }, [h('label', { class: 'field-label', 'data-i18n': labelKey, text: t(labelKey), ...(control.id ? { htmlFor: control.id } : {}) }), control]); }

  function build() {
    const saved = { ...C.DEFAULTS, effects: true, ...loadSaved() };
    const customDir = localStorage.getItem('waveframe.destFolder') || '';
    // a folder picked in the old Export tab becomes the custom destination; otherwise Music\WaveFrame
    const outMode = localStorage.getItem('waveframe.destMode') || (customDir ? 'custom' : 'default');
    root.textContent = '';
    const panel = h('div', { class: 'panel conv-panel' });
    panel.setAttribute('aria-labelledby', 'convTitle');
    panel.append(h('h2', { id: 'convTitle', 'data-i18n': 'conv.title', text: t('conv.title') }), h('p', { class: 'hint', 'data-i18n': 'conv.hint', text: t('conv.hint') }));

    const drop = h('div', { class: 'conv-drop', id: 'convDrop', tabIndex: 0, role:'button', 'aria-label':t('conv.drop') }, [h('span', { 'data-i18n': 'conv.drop', text: t('conv.drop') })]);
    const list = h('div', { class: 'conv-list', id: 'convList' });
    const btnAdd = h('button', { class: 'small-btn', id: 'convAdd', 'data-i18n': 'conv.add', text: t('conv.add') });
    const btnPlaylist = h('button', { class: 'small-btn', id: 'convFromPlaylist', 'data-i18n': 'conv.fromPlaylist', text: t('conv.fromPlaylist') });
    const btnClear = h('button', { class: 'small-btn', id: 'convClear', 'data-i18n': 'conv.clear', text: t('conv.clear') });
    panel.append(box('box.files', [drop, list, h('div', { class: 'settings-btn-row' }, [btnAdd, btnPlaylist, btnClear])]));

    const formatSel = select('convFormat', FORMAT_KEYS.map((k) => [k, FORMAT_LABEL[k]]), saved.format);
    const depthSel = select('convDepth', [[16, '16-bit'], [24, '24-bit'], [32, t('conv.depthFloat')]], saved.depth);
    const bitrateSel = select('convBitrate', [64, 96, 128, 160, 192, 224, 256, 320].map((b) => [b, `${b}`]), saved.bitrate);
    const modeSel = select('convMode', [['cbr', t('conv.cbr')], ['vbr', t('conv.vbr')]], saved.mode);
    const vbrSel = select('convVbr', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((q) => [q, `${q}`]), saved.vbrQuality);
    const rateSel = select('convRate', C.RATES.map((r) => [r, r ? `${r} Hz` : t('conv.auto')]), saved.sampleRate);
    const chSel = select('convChannels', [[0, t('conv.auto')], [1, t('conv.mono')], [2, t('conv.stereo')]], saved.channels);
    const tStart = h('input', { id: 'convTrimStart', type: 'text', placeholder: '0:00', value: saved.trimStartText || '' });
    const tEnd = h('input', { id: 'convTrimEnd', type: 'text', placeholder: '', value: saved.trimEndText || '' });
    const metadata = h('input', { id: 'convMetadata', type:'checkbox', checked:saved.preserveMetadata!==false });
    const norm = h('input', { id: 'convNorm', type: 'checkbox', checked: !!saved.normalize });
    const target = h('input', { id: 'convTarget', 'data-i18n-aria': 'conv.target', ariaLabel: t('conv.target'), type: 'number', min: -40, max: -5, step: 1, value: saved.targetLufs });
    const fx = h('input', { id: 'convFx', type: 'checkbox', checked: !!saved.effects });
    const nativeFx=h('input',{id:'convNativeDsp',type:'checkbox',checked:false,disabled:true});
    const nativeRow=h('label',{class:'conv-check',hidden:true},[nativeFx,h('span',{text:t('conv.nativeDsp')})]);
    api.nativeDspAvailable().then(ok=>{nativeRow.hidden=!ok;nativeFx.disabled=!ok||!fx.checked;}).catch(()=>{});
    const suffix = h('input', { id: 'convSuffix', type: 'text', maxLength: 40, value: saved.suffix });

    const presets = h('div', { class: 'conv-presets' }, PRESETS.map((p) => h('button', { class: 'small-btn', 'data-i18n': `conv.preset.${p.key}`, text: t(`conv.preset.${p.key}`), onclick: () => applyPreset(p) })));
    const outSel = select('convOut', [['default', t('conv.out.default')], ['source', t('conv.out.source')], ['custom', t('conv.out.custom')]], outMode);
    const outPath = h('span', { class: 'dest-path', id: 'convOutPath', text: customDir });
    const outPick = h('button', { class: 'small-btn', id: 'convOutPick', 'data-i18n': 'conv.out.choose', text: t('conv.out.choose') });
    const outRow = h('div', { class: 'dest-row', id: 'convOutRow' }, [outPath, outPick]);
    panel.append(
      box('box.format', [presets, h('div', { class: 'conv-grid' }, [
        field('conv.format', formatSel), field('conv.depth', depthSel, 'convDepthField'), field('conv.bitrate', bitrateSel, 'convBitrateField'),
        field('conv.mp3mode', modeSel, 'convModeField'), field('conv.vbrq', vbrSel, 'convVbrField'),
        field('conv.rate', rateSel), field('conv.channels', chSel),
      ])]),
      box('box.trimSave', [h('div', { class: 'conv-grid' }, [field('conv.trimStart', tStart), field('conv.trimEnd', tEnd), field('conv.suffix', suffix), field('conv.out', outSel)]), outRow]),
      box('box.processing', [
      h('label', { class: 'conv-check' }, [norm, h('span', { 'data-i18n': 'conv.normalize', text: t('conv.normalize') }), h('span', { class: 'conv-inline' }, [h('span', { 'data-i18n': 'conv.target', text: t('conv.target') }), target])]),
      h('label', { class: 'conv-check' }, [fx, h('span', { 'data-i18n': 'conv.effects', text: t('conv.effects') })]),
      nativeRow,
      h('label',{class:'conv-check'},[metadata,h('span',{'data-i18n':'conv.preserveMetadata',text:t('conv.preserveMetadata')})]),
      h('p', { class: 'hint', id: 'convNote', 'data-i18n': 'conv.processedNote', text: t('conv.processedNote') }),
      ]),
    );
    const bStart = h('button', { class: 'export-btn', id: 'convStart', 'data-i18n': 'conv.start', text: t('conv.start') });
    const bCancel = h('button', { class: 'small-btn dep-hidden', id: 'convCancel', 'data-i18n': 'conv.cancel', text: t('conv.cancel') });
    const track = h('div', { class: 'progress-track dep-hidden', id: 'convTrack', role: 'progressbar', 'aria-labelledby': 'convTitle', 'aria-valuemin':'0', 'aria-valuemax':'100', 'aria-valuenow':'0' }, [h('div', { class: 'progress-fill', id: 'convFill' })]);
    const bResume=h('button',{class:'small-btn',id:'convResume',text:t('conv.resume'),disabled:true});
    bResume.addEventListener('click',()=>start(true));
    panel.append(bStart, bResume, bCancel, track, h('p', { class: 'export-status', id: 'convStatus', role: 'status' }));
    // the audio card and the video card (video.js) sit side by side when there is room, stacked otherwise
    root.append(buildConversionCenter(),h('div', { class: 'conv-cols', id: 'convCols' }, [panel]));
    document.dispatchEvent(new Event('waveframe:converter-built'));

    const syncVisibility = () => {
      const spec = C.FORMATS[formatSel.value];
      $('convDepthField').classList.toggle('dep-hidden', !spec.depths);
      depthSel.querySelector('option[value="32"]').hidden = formatSel.value !== 'wav';
      if (formatSel.value !== 'wav' && depthSel.value === '32') depthSel.value = '24';
      $('convBitrateField').classList.toggle('dep-hidden', !spec.bitrates || (formatSel.value === 'mp3' && modeSel.value === 'vbr'));
      $('convModeField').classList.toggle('dep-hidden', formatSel.value !== 'mp3');
      $('convVbrField').classList.toggle('dep-hidden', !(formatSel.value === 'mp3' && modeSel.value === 'vbr'));
      if (spec.bitrates && ![...bitrateSel.options].some((o) => +o.value === +bitrateSel.value)) bitrateSel.value = '192';
      const opusRates = new Set(spec.fixedRates || []);
      for (const o of rateSel.options) o.hidden = (spec.fixedRates && +o.value !== 0 && !opusRates.has(+o.value)) || (spec.maxRate && +o.value > spec.maxRate);
      if (rateSel.selectedOptions[0] && rateSel.selectedOptions[0].hidden) rateSel.value = spec.fixedRates ? '48000' : '0';
      const bitrates = spec.bitrates || [];
      for (const o of bitrateSel.options) o.hidden = bitrates.length > 0 && !bitrates.includes(+o.value);
      if (bitrates.length && !bitrates.includes(+bitrateSel.value)) bitrateSel.value = String(bitrates.includes(192) ? 192 : bitrates[Math.floor(bitrates.length / 2)]);
      $('convNote').classList.toggle('dep-hidden', !metadata.checked);
      nativeFx.disabled=nativeRow.hidden||!fx.checked;if(!fx.checked)nativeFx.checked=false;
    };
    const syncOut = () => { outRow.classList.toggle('dep-hidden', outSel.value !== 'custom'); WaveframeBackup.persist(localStorage,'waveframe.destMode',outSel.value); };
    outSel.addEventListener('change', syncOut); syncOut();
    outPick.addEventListener('click', async () => {
      const r = await api.convChooseFolder();
      if (r && !r.canceled && WaveframeBackup.persist(localStorage,'waveframe.destFolder',r.folderPath)) outPath.textContent = r.folderPath;
    });
    btnPlaylist.addEventListener('click', () => addTracks());
    for (const el of [formatSel, modeSel, norm, fx, metadata]) el.addEventListener('change', syncVisibility);
    syncVisibility();

    btnAdd.addEventListener('click', async () => addPaths(await api.convPick()));
    btnClear.addEventListener('click', () => { if (!running&&!starting) { files = []; renderList(); } });
    drop.addEventListener('click', async () => addPaths(await api.convPick()));
    drop.addEventListener('keydown', async (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if(e.repeat||running||starting)return; addPaths(await api.convPick()); if($('convDrop').classList.contains('dep-hidden'))$('convAdd').focus(); } });
    for (const ev of ['dragenter', 'dragover']) drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', async (e) => {
      e.preventDefault(); drop.classList.remove('over');
      addPaths(await api.convApproveDrop([...e.dataTransfer.files].map(f=>api.pathForFile(f)).filter(Boolean)).catch(()=>[]));
    });
    bStart.addEventListener('click', ()=>start());
    bCancel.addEventListener('click', cancel);
    renderList();
  }

  function addTracks() {
    if(starting||running)return;
    const list = typeof playlist !== 'undefined' ? playlist : [];
    for (const t0 of list) {
      if (!files.some((f) => f.track === t0)) files.push({ id: `c${Date.now().toString(36)}${++seq}`, kind: 'track', track: t0, name: t0.name || 'track', path: '', state: 'wait', pct: 0 });
    }
    renderList();
  }

  function addPaths(paths) {
    if(starting||running)return;
    const seen=new Set(files.map(f=>pathKey(f.path)).filter(Boolean));
    for (const p of paths || []) {
      const key=pathKey(p);if(!key||seen.has(key))continue;seen.add(key);
      files.push({ id: `c${Date.now().toString(36)}${++seq}`, kind: 'file', path: p, name: p.split(/[\\/]/).pop(), state: 'wait', pct: 0 });
    }
    renderList();
  }

  function renderList() {
    const list = $('convList');
    if (!list) return;
    const previousFocus=C.captureQueueFocus(list,document.activeElement);
    list.textContent = '';
    $('convResume').disabled=!!(running||starting)||!C.canResumeQueue(files);
    $('convDrop').classList.toggle('dep-hidden', files.length > 0);
    for (const f of files) {
      const status = f.state === 'failed' ? fmt(t('conv.st.failed'), { why: f.err || '' }) : t(`conv.st.${f.state === 'work' ? 'work' : f.state}`);
      const row = h('div', { class: `conv-row ${f.state}`, 'data-queue-id':f.id }, [
        h('div', { class: 'conv-name', title: f.path || f.name, text: (f.kind === 'track' ? '\u266a ' : '') + f.name }),
        h('div', { class: 'conv-state', text: status + (f.note ? ` · ${f.note}` : '') }),
        h('div', { class: 'conv-bar', role:'progressbar', 'aria-label':f.name, 'aria-valuemin':'0', 'aria-valuemax':'100', 'aria-valuenow':String(C.itemPercent(f.state,f.pct)) }, [h('div', { class: 'conv-bar-fill', id: `bar-${f.id}` })]),
        h('span',{class:'conv-percent', 'aria-hidden':'true',text:C.itemPercent(f.state,f.pct)+'%'}),
      ]);
      const actions=h('div',{class:'conv-row-actions'});
      if (f.state === 'done' && f.out) actions.append(h('button', { class: 'small-btn', text: t('conv.reveal'), 'data-queue-action':'reveal', 'aria-label':t('conv.reveal')+' — '+f.name, onclick: () => api.convReveal(f.out) }));
      if (!running&&!starting) actions.append(h('button', { class: 'small-btn', text: t('conv.remove'), 'data-queue-action':'remove', 'aria-label':t('conv.remove')+' — '+f.name, onclick: () => { if(starting||running)return;files = files.filter((x) => x !== f); renderList(); } }));
      if(!running&&!starting){
        const index=files.indexOf(f),labels=conversionLabels();
        for(const [direction,key,symbol] of [[-1,'up','↑'],[1,'down','↓']]){
          actions.append(h('button',{type:'button',class:'small-btn',text:symbol,title:labels[key],'aria-label':labels[key]+' — '+f.name,'data-queue-action':key,disabled:index+direction<0||index+direction>=files.length,onclick:()=>{
            const moved=C.moveQueueItem(files,f.id,direction,!!(running||starting));
            if(moved){files=moved;renderList();}
          }}));
        }
      }
      if(actions.children.length)row.append(actions);
      list.append(row);
      const bar = $(`bar-${f.id}`);
      C.updateItemProgress(bar,f.state,f.pct);
    }
    C.restoreQueueFocus(list,previousFocus,$('convAdd'));queueChanged();
  }

  let current = null, base = 0;
  function onProgress(p) {
    if (p.phase === 'ffmpeg') { $('convStatus').textContent = fmt(t('conv.ffmpegDownloading'), { n: Math.round((p.pct || 0) * 100) }); return; }
    if (!current || p.id !== current.id || !Number.isFinite(p.pct)) return;
    const previous=C.itemPercent(current.state,current.pct);
    current.pct = Math.max(0,Math.min(1,base + (1 - base) * p.pct));
    const bar = $(`bar-${current.id}`);
    if(C.updateItemProgress(bar,current.state,current.pct)!==previous)queueChanged();
  }

  function collect() {
    const ts = parseTime($('convTrimStart').value), te = parseTime($('convTrimEnd').value);
    const raw = {
      format: $('convFormat').value, depth: +$('convDepth').value, bitrate: +$('convBitrate').value, mode: $('convMode').value, vbrQuality: +$('convVbr').value,
      sampleRate: +$('convRate').value, channels: +$('convChannels').value, trimStart: ts, trimEnd: te,
      preserveMetadata:$('convMetadata').checked, normalize: $('convNorm').checked, targetLufs: +$('convTarget').value, effects: $('convFx').checked, suffix: $('convSuffix').value,
    };
    save({ ...raw, trimStartText: $('convTrimStart').value, trimEndText: $('convTrimEnd').value });
    return raw;
  }

  async function start(unfinishedOnly=false) {
    if(running||starting)return;
    starting=true;preflightCancelled=false;$('convCancel').disabled=false;$('convCancel').classList.remove('dep-hidden');
    const startButton=$('convStart');startButton.disabled=true;
    $('convResume').disabled=true;renderList();
    try{await startQueue(unfinishedOnly);}
    catch(e){$('convStatus').textContent=String(e?.message||e).slice(0,200);}
    finally{
      starting=false;preflightCancelled=false;running=null;current=null;$('convCancel').disabled=false;
      $('convStart').disabled=false;
      $('convStart').classList.remove('dep-hidden');$('convCancel').classList.add('dep-hidden');renderList();
      refreshLanguageWhenIdle();
    }
  }
  async function startQueue(unfinishedOnly=false) {
    const status = $('convStatus'),selected=C.queueSelection(files,unfinishedOnly);
    if (!selected.length) { status.textContent = t('conv.needFiles'); return; }
    const v = C.validateOptions(collect());
    if (!v.ok) { status.textContent = fmt(t('conv.invalid'), { what: v.errors.join(', ') }); return; }
    const o = {...v.options};
    const outMode=$('convOut').value,outDir=localStorage.getItem('waveframe.destFolder')||'';
    if(o.effects&&$('convNativeDsp').checked&&!$('convNativeDsp').disabled){
      o.nativeDsp=true;
      o.nativeDspConfig=WaveframeAudio.nativeDspConfigV2(engine.state,'native',false);
    }
    const warn = v.warnings.map((w) => t(w === 'rate-forced' ? 'conv.warn.rateForced' : 'conv.warn.rateClamped')).join(' ');
    let st = await api.convStatus();
    if(preflightCancelled)return;
    if (o.format !== 'wav' && !st.ffmpeg) {
      status.textContent = '';
      const r = await api.convEnsureFfmpeg();
      if(preflightCancelled)return;
      if (!r.ok) { status.textContent = r.declined ? t('conv.ffmpegDeclined') : fmt(t('conv.ffmpegFailed'), { why: r.error || '' }); return; }
      st = await api.convStatus();
      if(preflightCancelled)return;
    }
    if(o.format!=='wav'&&st?.encoderListKnown&&!st.audioEncoders?.includes(C.audioEncoder(o))){status.textContent=fmt(t('vid.err.noEncoder'),{codec:C.audioEncoder(o)});return;}
    if (outMode === 'custom' && !outDir) { status.textContent = t('conv.out.needFolder'); return; }
    for (const f of selected) { f.state = 'wait'; f.pct = 0; f.err = ''; f.note = ''; f.out = ''; }
    $('convStart').classList.add('dep-hidden'); $('convCancel').classList.remove('dep-hidden'); $('convFill').style.width = '0%';
    $('convTrack').setAttribute('aria-valuenow', '0');
    $('convTrack').classList.remove('dep-hidden');
    status.textContent = warn;
    const queue = C.createQueue(selected, async (item, qctx) => {
      current = item; base = 0; item.state = 'work'; renderList();
      const ctx = { outMode, outDir, ffmpeg: st.ffmpeg, cancelled: qctx.cancelled, report: (p) => { if(!Number.isFinite(p))return; item.pct=Math.max(0,Math.min(1,p)); qctx.report(item.pct); C.updateItemProgress($(`bar-${item.id}`),item.state,item.pct); queueChanged(); }, setBase: (b) => { base = b; } };
      try {
        const r = await convertFile(item, o, ctx);
        item.state = 'done'; item.out = r.output;
        if (r.limited) item.note = fmt(t('conv.limited'), { lufs: Number.isFinite(r.lufs) ? r.lufs.toFixed(1) : '?' });
        return r;
      } catch (e) {
        item.state = e.code === 'cancelled' ? 'cancelled' : 'failed';
        item.err = ({ 'decode-failed': t('conv.err.decode'), 'no-audio': t('conv.err.noaudio'), trim: t('conv.err.trim') })[e.code] || e.message;
        throw e;
      } finally { current=null;renderList(); }
    }, (p) => { const pct = Math.round(p.overall * 100); $('convFill').style.width = pct + '%'; $('convTrack').setAttribute('aria-valuenow', String(pct)); }, queueChanged);
    running = queue;queueChanged();
    const results = await queue.start();
    for(const result of results)if(result.status==='cancelled'&&result.item.state!=='done')result.item.state='cancelled';
    running = null; current = null;
    $('convStart').classList.remove('dep-hidden'); $('convCancel').classList.add('dep-hidden');
    const ok = results.filter((r) => r.status === 'done').length;
    status.textContent = fmt(t('conv.summary'), { ok, n: results.length }) + (warn ? ` ${warn}` : '');
    renderList();
  }

  function cancel() {
    if(starting&&!running){preflightCancelled=true;$('convCancel').disabled=true;$('convStatus').textContent=t('conv.st.cancelled');queueChanged();return;}
    if (!running) return;
    running.cancel();
    if(activeDspSession)api.nativeDspCancel(activeDspSession).catch(()=>{});
    if (current) api.convCancel(current.id);
  }

  build();
  api.onConvProgress(onProgress);
  // Both cards share the same root. Never rebuild it during either queue.
  function refreshLanguageWhenIdle(){
    if(!languagePending||running||starting||window.WaveframeVideoUi?.busy())return;
    languagePending=false;if($('convFormat'))collect();build();
  }
  document.addEventListener('waveframe:language-changed',()=>{languagePending=true;refreshLanguageWhenIdle();});
  document.addEventListener('waveframe:converter-idle',refreshLanguageWhenIdle);
  // addPaths / showRunning are exposed for the layout self-test (every language x zoom, with files in the list and while converting)
  function showRunning(on) { $('convStart').classList.toggle('dep-hidden', on); $('convCancel').classList.toggle('dep-hidden', !on); $('convTrack').classList.toggle('dep-hidden', !on); }
  window.WaveframeConverter = { queueOverview:()=>C.queueOverview(files,!!(running||starting)), queueControls:()=>({...(running?.controls||{canPause:false,pauseRequested:false,waiting:false,cancelled:false}),canCancel:!!(running||starting)&&!preflightCancelled&&!running?.isCancelled,canRetry:!running&&!starting&&C.canResumeQueue(files)}), pauseAfterCurrent:()=>running?.pause()||false,continueQueue:()=>running?.resume()||false,cancelQueue:cancel,retryQueue:()=>start(true), busy:()=>!!(running||starting), processBuffer, convertFile, parseTime, decode, addPaths, showRunning, clearFiles: () => { if(starting||running)return;files = []; renderList(); } };
  queueChanged();
})();
