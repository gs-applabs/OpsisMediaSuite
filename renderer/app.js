'use strict';

/* ------------------------------------------------------------------ */
/* Global error handling — crash overlay + local log file             */
/* ------------------------------------------------------------------ */
function handleFatalError(message, details) {
  window.waveframe?.logCrash?.(`${message}\n${details || ''}`);
  const overlay = document.getElementById('crashOverlay');
  const detailsEl = document.getElementById('crashDetails');
  if (!overlay || !detailsEl) return; // can happen if DOM isn't ready yet
  detailsEl.textContent = `${message}\n${details || ''}`.trim();
  overlay.classList.remove('dep-hidden');
}
window.addEventListener('error', (e) => {
  handleFatalError(e.message, e.error?.stack);
});
window.addEventListener('unhandledrejection', (e) => {
  handleFatalError('Unhandled promise rejection', e.reason?.stack || String(e.reason));
});

/* ------------------------------------------------------------------ */
/* Constants                                                          */
/* ------------------------------------------------------------------ */

const EQ_FREQS = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];

const PRESETS = [
  { key: 'flat', icon: '⚖️', bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { key: 'music', icon: '🎵', bands: [3, 2, 1, 0, 1, 2, 1, 1, 2, 2] },
  { key: 'gaming', icon: '🎮', bands: [4, 3, 1, -1, -1, 0, 2, 3, 4, 4] },
  { key: 'movies', icon: '🎬', bands: [6, 5, 3, 1, 0, 0, 1, 2, 3, 4] },
  { key: 'voice', icon: '🎙️', bands: [-4, -3, -2, 0, 2, 4, 5, 3, 1, 0] },
  { key: 'bassBoost', icon: '🔊', bands: [8, 7, 5, 2, 0, 0, 0, 0, 0, 0] },
  { key: 'classical', icon: '🎻', bands: [1, 1, 0, 0, 0, 0, 0, 1, 2, 2] },
  { key: 'rock', icon: '🎸', bands: [3, 2, 1, -1, -1, 1, 2, 3, 3, 2] },
  { key: 'pop', icon: '⭐', bands: [-1, 0, 2, 4, 4, 2, 0, -1, -1, -1] },
  { key: 'jazz', icon: '🎷', bands: [2, 1, 0, 1, 2, 2, 1, 1, 2, 3] },
  { key: 'electronic', icon: '🎛️', bands: [5, 4, 1, 0, -1, 1, 1, 2, 4, 5] },
  { key: 'hiphop', icon: '🎤', bands: [6, 5, 3, 1, 0, -1, 0, 1, 2, 2] },
  { key: 'acoustic', icon: '🪕', bands: [2, 2, 1, 0, 0, 1, 2, 2, 1, 1] },
  { key: 'latin', icon: '💃', bands: [3, 2, 1, 0, 1, 2, 3, 3, 2, 1] },
  { key: 'smallSpeakers', icon: '🔈', bands: [4, 3, 2, 1, 0, 1, 2, 3, 3, 2] },
  { key: 'trebleBoost', icon: '✨', bands: [0, 0, 0, 0, 0, 1, 3, 5, 6, 6] },
];

const QUALITY = {
  low: { sampleRate: 22050, bitrate: 96 },
  medium: { sampleRate: 44100, bitrate: 128 },
  high: { sampleRate: 48000, bitrate: 320 },
  lossless: { sampleRate: 48000, bitrate: null },
};
// Opus is far more efficient than MP3/AAC at a given bitrate, so the shared
// QUALITY bitrates (up to 320k) would be wasteful for it — use its own,
// lower bitrate ladder instead (still forced to 48kHz, see main.js).
const OPUS_BITRATES = { low: 64, medium: 96, high: 160 };

const USER_PRESET_KEY = 'waveframe.userPresets';

/* ------------------------------------------------------------------ */
/* Audio engine                                                       */
/* ------------------------------------------------------------------ */

class AudioEngine {
  constructor() {
    this.ctx=null;
    this.workletPreference=false;this.workletReady=false;this.normalizationGain=1;

    this.slots = [
      { el: document.getElementById('audioSlotA'), source: null, gain: null, name: null },
      { el: document.getElementById('audioSlotB'), source: null, gain: null, name: null },
    ];
    this.activeSlot = 0;
    this.crossfadeSeconds = 0;
    this.transitionEpoch=0;this.transitionTimer=null;this.pendingTransition=null;

    this.micStream = null;
    this.micSource = null;
    this.testOsc = null;

    this.state = {
      eqBands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      bassBoost: 0,
      reverbAmount:100,exciterAmount:100,
      compressorMode:'standard',
      presence:0,
      balance:0,
      volumeBoost: 0,
      surround: 0,
      compressor: false,
      reverb: false,
      exciter: false,
      tempo: 1,
      preservePitch: true,
      volume: 0.8,
      muted: false,
      normalizationEnabled: true,
      masterEnabled: true,
      routeBypass: false,
    };

  }

  // UI preferences exist independently of the real-time audio device.
  // Only actual playback, microphone, test tone or developer worklet needs it.
  ensureGraph(){
    if(this.ctx)return;
    this.ctx=new (window.AudioContext||window.webkitAudioContext)();
    this._buildGraph();
    const s=this.state;
    this.applyEqBands(s.eqBands.slice());this.setBassBoost(s.bassBoost);this.setVolumeBoostDb(s.volumeBoost);
    this.setPresence(s.presence);this.setBalance(s.balance);this.setSurround(s.surround);
    this.setCompressorMode(s.compressorMode);this.setCompressor(s.compressor);
    this.setReverb(s.reverb);this.setExciter(s.exciter);this.setNormalizationGain(this.normalizationGain);
    this.setMuted(s.muted);this.applyLiveBypass(true);
    window.dispatchEvent(new Event('waveframe:audio-graph-ready'));
  }

  _buildGraph() {
    const ctx = this.ctx;

    this.mixSum = ctx.createGain();
    this.mixSum.gain.value = 1;

    this.slots.forEach((slot) => {
      slot.source = ctx.createMediaElementSource(slot.el);
      slot.gain = ctx.createGain();
      slot.gain.gain.value = 0;
      slot.source.connect(slot.gain);
      slot.gain.connect(this.mixSum);
    });

    this.micGain = ctx.createGain();
    this.micGain.gain.value = 0;
    this.micGain.connect(this.mixSum);

    this.toneGain = ctx.createGain();
    this.toneGain.gain.value = 0;
    this.toneGain.connect(this.mixSum);

    // Normalization feeds both the ordinary Web Audio and optional worklet paths.
    this.normGain=ctx.createGain();this.normGain.gain.value=1;
    this.mixSum.connect(this.normGain);
    this.toneStages={};
    const optional=(key,input)=>{
      const dry=ctx.createGain(),wet=ctx.createGain(),sum=ctx.createGain();
      dry.gain.value=1;wet.gain.value=0;input.connect(dry);dry.connect(sum);wet.connect(sum);
      this.toneStages[key]={input,dry,wet,sum,branch:null,target:false,timer:0};
      return sum;
    };
    const eqOut=optional('eq',this.normGain);
    const bassOut=optional('bass',eqOut);
    const presenceOut=optional('presence',bassOut);
    this.volumeBoostNode=ctx.createGain();this.volumeBoostNode.gain.value=1;
    presenceOut.connect(this.volumeBoostNode);
    // Retain the former speaker downmix/mono duplication even when width is neutral.
    const stereo=ctx.createGain();stereo.channelCount=2;stereo.channelCountMode='explicit';stereo.channelInterpretation='speakers';
    this.volumeBoostNode.connect(stereo);
    const surroundOut=optional('surround',stereo);
    this.balanceNode=ctx.createStereoPanner();this.balanceNode.pan.value=0;surroundOut.connect(this.balanceNode);

    this.liveEffects={};
    const stage=(kind,input,property)=>{
      const dry=ctx.createGain(),wet=ctx.createGain(),sum=ctx.createGain();
      dry.gain.value=1;wet.gain.value=0;input.connect(dry);dry.connect(sum);wet.connect(sum);
      this[property]=null;this.liveEffects[kind]={input,dry,wet,sum,property,timer:0,target:0};
      return sum;
    };
    this.compSum=stage('compressor',this.balanceNode,'compressorNode');
    this.reverbSum=stage('reverb',this.compSum,'reverbNode');
    this.exciterSum=stage('exciter',this.reverbSum,'exciterNode');

    this.masterBypassDry = ctx.createGain();
    this.masterBypassDry.gain.value = 0;
    this.masterBypassWet = ctx.createGain();
    this.masterBypassWet.gain.value = 1;
    this.mixSum.connect(this.masterBypassDry);
    this.exciterSum.connect(this.masterBypassWet);
    this.masterBypassSum = ctx.createGain();
    this.masterBypassDry.connect(this.masterBypassSum);
    this.masterBypassWet.connect(this.masterBypassSum);
    // One routing authority. The worklet is not registered in production yet.
    this.workletGain=ctx.createGain();this.workletGain.gain.value=0;
    this.workletGain.connect(this.masterBypassSum);
    this.dspRouteGate=new OpsisDspRouting.RouteGate(ctx,{web:this.masterBypassWet,dry:this.masterBypassDry,worklet:this.workletGain});
    this.workletNode=null;this.workletPreference=false;this.workletReady=false;this.workletEpoch=0;this.workletTimer=null;this.workletSent='';

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.state.volume;
    this.masterBypassSum.connect(this.masterGain);

    // Brick-wall-ish limiter at the very end of the chain, catching clipping
    // from any combination of EQ/boost/FX settings, regardless of source.
    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -1;
    this.limiter.knee.value = 0;
    this.limiter.ratio.value = 20;
    this.limiter.attack.value = 0.001;
    this.limiter.release.value = 0.05;
    this.masterGain.connect(this.limiter);

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.limiter.connect(this.analyser);
    this.analyser.connect(ctx.destination);
    // Measurement-only branch, never summed into the output or visualizer.
    this.stereoMeter=OpsisFeatureGuide.attachStereoMeter(ctx,this.analyser);
  }

  _makeImpulseResponse(duration,decay,context=this.ctx) {
    const rate=context.sampleRate,impulse=context.createBuffer(2,Math.floor(rate*duration),rate);
    for(let ch=0;ch<2;ch++)impulse.copyToChannel(WaveframeAudio.impulseSamples(rate,duration,decay,ch),ch);
    return impulse;
  }

  _makeSaturationCurve() {
    const n = 1024;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1;
      curve[i] = Math.tanh(x * 2.2) * 0.9 + x * 0.1;
    }
    return curve;
  }

  resume() {
    this.ensureGraph();
    // A previous suspend request may still be settling. Resume is queued after it.
    this.ctx.resume().catch(()=>{});
  }

  stopAlternateSources() {
    this.micEpoch=(this.micEpoch||0)+1;
    if(!this.ctx)return;
    this.micGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    this.toneGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    if (this.testOsc) {
      try { this.testOsc.stop(); } catch { /* already stopped */ }
      try{this.testOsc.disconnect();}catch{}
      this.testOsc = null;
    }
    if(this.micSource){try{this.micSource.disconnect();}catch{}}
    if (this.micStream) {
      this.micStream.getTracks().forEach((tr) => tr.stop());
      this.micStream = null;
      this.micSource = null;
    }
    window.dispatchEvent(new Event('waveframe:audio-activity'));
  }

  async startMic() {
    this.stopAlternateSources();
    this.pauseActive();
    const epoch=this.micEpoch;
    const stream=await navigator.mediaDevices.getUserMedia({ audio: true });
    if(epoch!==this.micEpoch){stream.getTracks().forEach(tr=>tr.stop());return false;}
    this.resume();
    this.micStream=stream;
    this.micSource = this.ctx.createMediaStreamSource(this.micStream);
    this.micSource.connect(this.micGain);
    this.micGain.gain.setTargetAtTime(1, this.ctx.currentTime, 0.05);
    window.dispatchEvent(new Event('waveframe:audio-activity'));
    return true;
  }

  playTestTone() {
    this.stopAlternateSources();
    this.pauseActive();
    this.resume();
    this.testOsc = this.ctx.createOscillator();
    this.testOsc.type = 'sine';
    this.testOsc.frequency.value = 440;
    this.testOsc.connect(this.toneGain);
    this.testOsc.start();
    this.toneGain.gain.setTargetAtTime(0.4, this.ctx.currentTime, 0.05);
    window.dispatchEvent(new Event('waveframe:audio-activity'));
  }

  get activeEl() { return this.slots[this.activeSlot].el; }

  // This gate coordinates only mutually exclusive live sound sources. Offline
  // conversion, photo work and metadata jobs do not acquire this gate.
  cancelLiveStart(){this.liveStartEpoch=(this.liveStartEpoch||0)+1;this.pendingLiveStart=null;}
  runAfterVideoPark(action,valid=()=>true,park=()=>window.WaveframeVideoPlayer?.parkForAudio()??true,blocked=()=>{
    void showAlertDialog(t('player.loadErrorTitle'),t('app.videoStopUnconfirmed'));
  }){
    this.cancelLiveStart();
    const epoch=this.liveStartEpoch;
    // Invalidate a pending microphone permission before another source starts.
    this.stopAlternateSources();
    const finish=ok=>{
      if(epoch!==this.liveStartEpoch)return false;
      this.pendingLiveStart=null;
      if(ok!==true){blocked();return false;}
      if(!valid())return false;
      return action();
    };
    let result;
    try{result=park();}catch{return finish(false);}
    if(!result||typeof result.then!=='function')return finish(result);
    this.pendingLiveStart=epoch;
    return Promise.resolve(result).then(finish,()=>finish(false));
  }

  play() {
    if(!this.activeEl.getAttribute('src'))return Promise.resolve();
    const slot=this.slots[this.activeSlot],src=slot.el.getAttribute('src');
    return Promise.resolve(this.runAfterVideoPark(()=>{
      this.resume();
      this.cancelCrossfade(true);
      slot.gain.gain.setTargetAtTime(1, this.ctx.currentTime, 0.02);
      slot.el.playbackRate = this.state.tempo;
      slot.el.preservesPitch = this.state.preservePitch;
      return slot.el.play().catch((e) => { if (e && e.name !== 'AbortError') throw e; });
    },()=>this.slots[this.activeSlot]===slot&&slot.el.getAttribute('src')===src));
  }

  pauseActive() { this.cancelLiveStart();this.cancelCrossfade(true);this.slots.forEach((s) => s.el.pause()); }

  togglePlay() {
    if(this.pendingLiveStart){this.cancelLiveStart();return Promise.resolve();}
    if (this.activeEl.paused) return this.play();
    this.pauseActive();
    return Promise.resolve();
  }

  seekTo(fraction) {
    const el = this.activeEl;
    if(Number.isFinite(el.duration)&&el.duration>0&&Number.isFinite(fraction)){
      if(this.pendingTransition?.automatic)this.cancelCrossfade(true);
      el.currentTime=Math.max(0,Math.min(1,fraction))*el.duration;
    }
  }

  setVolume(v) {
    this.state.volume = v;
    if (this.ctx&&!this.state.muted) this.masterGain.gain.setTargetAtTime(v * (this.sleepFactor ?? 1), this.ctx.currentTime, 0.02);
  }

  // Sleep timer fade-out: multiplies the user's volume without touching it (so cancelling the timer restores the exact level).
  setSleepFactor(f) {
    this.sleepFactor = f;
    if (this.ctx&&!this.state.muted) this.masterGain.gain.setTargetAtTime(this.state.volume * f, this.ctx.currentTime, 0.05);
  }

  setMasterEnable(on) {
    this.state.masterEnabled = !!on;
    this.applyLiveBypass();
  }

  setRouteBypass(on) {
    if(this.state.routeBypass===!!on)return;
    this.state.routeBypass=!!on;
    this.applyLiveBypass();
  }

  // Only a developer build can supply the fixed local WASM module.
  async enableExperimentalWorklet(bytes,compiled=null){
    this.ensureGraph();
    if(this.workletNode&&this.workletReady){this.workletPreference=true;this.applyLiveBypass();return true;}
    const epoch=++this.workletEpoch;
    let node=null;
    try{
      if(!(bytes instanceof Uint8Array)||bytes.length>4*1024*1024||this.ctx.sampleRate<44100||this.ctx.sampleRate>96000)throw Error('unsupported worklet');
      const module=compiled||await WebAssembly.compile(bytes);
      if(!this.workletModuleLoaded){await this.ctx.audioWorklet.addModule('dsp-dev/processor.mjs');this.workletModuleLoaded=true;}
      if(epoch!==this.workletEpoch)return false;
      const cfg=this.workletConfig();
      node=new AudioWorkletNode(this.ctx,'opsis-test-dsp',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[2],channelCount:2,channelCountMode:'explicit',processorOptions:{module,config:cfg}});
      this.workletNode=node;
      // Use normalized DRY source, never the processed Web Audio output.
      this.normGain.connect(node);node.connect(this.workletGain);
      await new Promise((resolve,reject)=>{
        const timeout=setTimeout(()=>reject(Error('worklet readiness timeout')),5000);
        const fail=()=>{clearTimeout(timeout);reject(Error('worklet failure'));if(this.workletNode===node)this.disableExperimentalWorklet(true);};
        node.onprocessorerror=fail;
        node.port.onmessage=({data})=>{
          if(data?.type==='ready'){clearTimeout(timeout);resolve();}
          else if(data?.type==='failed'||data?.type==='invalid-settings')fail();
        };
      });
      if(epoch!==this.workletEpoch||this.workletNode!==node)return false;
      this.workletReady=true;this.workletPreference=true;this.workletSent=JSON.stringify(cfg);
      this.syncWorkletSettings();this.applyLiveBypass();return true;
    }catch{
      if(epoch===this.workletEpoch)this.disableExperimentalWorklet(true);
      return false;
    }
  }

  workletConfig(){
    // Global master volume and output limiter remain common to every route.
    // Avoid a second dynamics limiter in the worklet; native sample clipping
    // protection is still intrinsic to the C++ core.
    return {...WaveframeAudio.nativeDspConfigV2(this.state,'native',false),limiter:0};
  }

  syncWorkletSettings(){
    if(!this.workletReady||!this.workletNode)return;
    clearTimeout(this.workletTimer);
    this.workletTimer=setTimeout(()=>{
      if(!this.workletReady||!this.workletNode)return;
      const cfg=this.workletConfig(),key=JSON.stringify(cfg);
      if(key===this.workletSent)return;
      try{this.workletNode.port.postMessage({type:'settings',config:cfg});this.workletSent=key;}
      catch{this.disableExperimentalWorklet(true);}
    },35);
  }

  disableExperimentalWorklet(failed=false){
    ++this.workletEpoch;clearTimeout(this.workletTimer);
    this.workletPreference=false;this.workletReady=false;
    const node=this.workletNode;this.workletNode=null;
    // On processor failure avoid fading from an already silent branch.
    this.applyLiveBypass(true);
    if(node){try{this.normGain.disconnect(node);node.disconnect();node.port.close();}catch{}}
    if(failed)window.dispatchEvent(new CustomEvent('waveframe:worklet-failed'));
  }

  applyLiveBypass(immediate=false) {
    const route=OpsisDspRouting.selectRoute({masterEnabled:this.state.masterEnabled,externalBypass:this.state.routeBypass,preferWorklet:this.workletPreference,workletReady:this.workletReady});
    // Prepare the selected web branch before fading it in.
    if(route==='web'){this.syncToneStages();this.syncLiveEffects();}
    if(this.dspRouteGate)this.dspRouteGate.select(route,immediate);
    if(route!=='web'){this.syncToneStages();this.syncLiveEffects();}
    this.syncWorkletSettings();
    window.dispatchEvent(new CustomEvent('waveframe:dsp-route-changed'));
  }

  setMuted(m) {
    this.state.muted = m;
    if(!this.ctx)return;
    this.masterGain.gain.setTargetAtTime(m ? 0 : this.state.volume * (this.sleepFactor ?? 1), this.ctx.currentTime, 0.02);
  }

  setTempo(rate) {
    this.state.tempo = rate;
    this.slots.forEach((s) => { s.el.playbackRate = rate; });
  }

  setPreservePitch(on) {
    this.state.preservePitch = on;
    this.slots.forEach((s) => { s.el.preservesPitch = on; });
  }

  releaseSlotMedia(slot){
    if(!slot)return;
    const url=slot.objectUrl,hadSource=slot.item||url||slot.el.getAttribute('src');
    slot.el.pause();slot.objectUrl=null;slot.item=null;slot.name='';
    if(hadSource){slot.el.removeAttribute('src');slot.el.load();}
    if(url)URL.revokeObjectURL(url);
  }

  cancelCrossfade(notify=false){
    ++this.transitionEpoch;
    clearTimeout(this.transitionTimer);this.transitionTimer=null;
    const pending=this.pendingTransition;this.pendingTransition=null;
    if(!this.ctx)return;
    const now=this.ctx.currentTime;
    this.slots.forEach((slot,i)=>{
      slot.gain.gain.cancelScheduledValues(now);
      slot.gain.gain.setValueAtTime(i===this.activeSlot?1:0,now);
      if(i!==this.activeSlot)this.releaseSlotMedia(slot);
    });
    if(notify&&pending?.onReady)pending.onReady(this.slots[this.activeSlot],false,'cancelled');
  }

  rejectCrossfade(epoch,reason){
    if(epoch!==this.transitionEpoch||!this.pendingTransition)return false;
    const pending=this.pendingTransition;
    this.cancelCrossfade();
    pending.onReady?.(this.slots[this.activeSlot],false,reason);
    return true;
  }

  switchTrack(loader, onReady,{automatic=false}={}) {
    this.ensureGraph();
    this.cancelCrossfade();
    const epoch=this.transitionEpoch,prevSlotIndex=this.activeSlot;
    const dur=Math.max(0,Math.min(30,Number(this.crossfadeSeconds)||0));
    const nextSlotIndex=dur>0&&!this.activeEl.paused?1-prevSlotIndex:prevSlotIndex;
    const nextSlot=this.slots[nextSlotIndex],prevSlot=this.slots[prevSlotIndex];
    const now=this.ctx.currentTime;
    loader(nextSlotIndex);
    nextSlot.gain.gain.setValueAtTime(nextSlotIndex===prevSlotIndex?1:0,now);
    this.resume();
    nextSlot.el.playbackRate=this.state.tempo;
    nextSlot.el.preservesPitch=this.state.preservePitch;
    if(nextSlotIndex===prevSlotIndex){
      this.pendingTransition={onReady};
      Promise.resolve(nextSlot.el.play()).then(()=>{
        if(epoch!==this.transitionEpoch)return;
        this.pendingTransition=null;
        if(onReady)onReady(nextSlot,true);
      },()=>{
        if(epoch!==this.transitionEpoch)return;
        this.pendingTransition=null;
        if(onReady)onReady(nextSlot,false);
      });
      return;
    }
    this.pendingTransition={onReady,automatic};
    // A stalled automatic candidate must not hold EOF ownership forever.
    // Reuse the existing transition timer; replace it with fade cleanup
    // only after the actual play promise resolves.
    if(automatic)this.transitionTimer=setTimeout(()=>this.rejectCrossfade(epoch,'timeout'),5000);
    // Never commit a rejected or superseded play promise.
    Promise.resolve(nextSlot.el.play()).then(()=>{
      if(epoch!==this.transitionEpoch)return;
      clearTimeout(this.transitionTimer);this.transitionTimer=null;
      this.pendingTransition=null;
      const at=this.ctx.currentTime;
      const fade=automatic?(prevSlot.el.ended?0:WaveframeAudio.remainingFade(dur,prevSlot.el.duration,prevSlot.el.currentTime,prevSlot.el.playbackRate)):dur;
      nextSlot.gain.gain.cancelScheduledValues(at);
      nextSlot.gain.gain.setValueAtTime(0,at);
      nextSlot.gain.gain.linearRampToValueAtTime(1,at+fade);
      prevSlot.gain.gain.cancelScheduledValues(at);
      prevSlot.gain.gain.setValueAtTime(1,at);
      prevSlot.gain.gain.linearRampToValueAtTime(0,at+fade);
      this.activeSlot=nextSlotIndex;
      this.transitionTimer=setTimeout(()=>{
        if(epoch===this.transitionEpoch&&this.activeSlot!==prevSlotIndex){
          this.releaseSlotMedia(prevSlot);this.transitionTimer=null;
        }
      },fade*1000+50);
      if(onReady)onReady(nextSlot,true);
    },()=>this.rejectCrossfade(epoch,'failed'));
  }

  setEqBand(index, db) {
    this.state.eqBands[index] = db;
    window.dispatchEvent(new CustomEvent('waveframe:video-fx-settings'));
    if(!this.ctx)return;
    this.syncToneStage('eq');
    this.syncWorkletSettings();
  }
  applyEqBands(bands) {
    bands.slice(0,EQ_FREQS.length).forEach((db,i)=>{this.state.eqBands[i]=db;});
    window.dispatchEvent(new CustomEvent('waveframe:video-fx-settings'));
    if(this.ctx){this.syncToneStage('eq');this.syncWorkletSettings();}
  }

  setNormalizationEnabled(on) {
    this.state.normalizationEnabled = !!on;
    this.setNormalizationGain(this.normalizationGain);
  }
  setNormalizationGain(linearGain) {
    this.normalizationGain=Number.isFinite(linearGain)&&linearGain>=0?Math.min(WaveframeAudio.dbToLinear(12),linearGain):1;
    if(!this.ctx)return;
    const target = this.state.normalizationEnabled ? this.normalizationGain : 1;
    this.normGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.15);
  }
  setPresence(value) {
    const n=Math.max(0,Math.min(100,Number(value)||0));
    this.state.presence=n;
    if(!this.ctx){window.dispatchEvent(new CustomEvent('waveframe:dsp-route-changed'));return;}
    this.syncToneStage('presence');
    this.syncWorkletSettings();
    window.dispatchEvent(new CustomEvent('waveframe:dsp-route-changed'));
  }
  setBalance(value) {
    const n=Math.max(-100,Math.min(100,Number(value)||0));
    this.state.balance=n;
    if(!this.ctx){window.dispatchEvent(new CustomEvent('waveframe:dsp-route-changed'));return;}
    this.balanceNode.pan.setTargetAtTime(WaveframeAudio.balanceValue(n),this.ctx.currentTime,.03);
    this.syncWorkletSettings();
    window.dispatchEvent(new CustomEvent('waveframe:dsp-route-changed'));
  }
  setBassBoost(db) {
    this.state.bassBoost = db;
    window.dispatchEvent(new CustomEvent('waveframe:video-fx-settings'));
    if(!this.ctx)return;
    this.syncToneStage('bass');
    this.syncWorkletSettings();
  }
  setVolumeBoostDb(db) {
    this.state.volumeBoost = db;
    if(!this.ctx)return;
    this.volumeBoostNode.gain.setTargetAtTime(Math.pow(10, db / 20), this.ctx.currentTime, 0.02);
    this.syncWorkletSettings();
  }
  setSurround(pct) {
    this.state.surround = pct;
    if(!this.ctx)return;
    this.syncToneStage('surround');
    this.syncWorkletSettings();
  }
  syncToneStages(){for(const key of ['eq','bass','presence','surround'])this.syncToneStage(key);}
  syncToneStage(key){
    const stage=this.toneStages?.[key],ctx=this.ctx,s=this.state;
    if(!stage||!ctx)return;
    const requested=key==='eq'?s.eqBands.some(v=>Number(v)!==0):Number(s[key==='bass'?'bassBoost':key])!==0;
    const target=this.webEffectsSelected()&&requested;
    const at=ctx.currentTime;
    // Branch update closures survive multiple slider changes: sample the current audio clock each time.
    const adjust=(param,value)=>{const now=ctx.currentTime;if(ctx.state==='running')param.setTargetAtTime(value,now,.02);else param.setValueAtTime(value,now);};
    if(target){
      clearTimeout(stage.timer);stage.timer=0;
      if(!stage.branch){
        let nodes=[],first,last,update;
        if(key==='eq'){
          nodes=EQ_FREQS.map((freq,i)=>{const n=ctx.createBiquadFilter();n.type=i===0?'lowshelf':i===EQ_FREQS.length-1?'highshelf':'peaking';n.frequency.value=freq;n.Q.value=1.4;n.gain.value=Number(s.eqBands[i])||0;return n;});
          for(let i=1;i<nodes.length;i++)nodes[i-1].connect(nodes[i]);
          first=nodes[0];last=nodes[nodes.length-1];
          update=()=>nodes.forEach((n,i)=>adjust(n.gain,Number(s.eqBands[i])||0));
        }else if(key==='bass'||key==='presence'){
          const n=ctx.createBiquadFilter(),pp=WaveframeAudio.presenceParams(s.presence);
          n.type=key==='bass'?'lowshelf':'peaking';n.frequency.value=key==='bass'?90:pp.frequency;if(key==='presence')n.Q.value=pp.q;
          const gain=()=>key==='bass'?Number(s.bassBoost)||0:WaveframeAudio.presenceParams(s.presence).gain;
          n.gain.value=gain();nodes=[n];first=last=n;update=()=>adjust(n.gain,gain());
        }else{
          const split=ctx.createChannelSplitter(2),merge=ctx.createChannelMerger(2),inv=ctx.createGain(),mid=ctx.createGain(),side=ctx.createGain(),right=ctx.createGain();
          const width=()=>.5*(1+Math.max(0,Math.min(100,Number(s.surround)||0))*.006);
          inv.gain.value=-1;mid.gain.value=.5;side.gain.value=width();right.gain.value=-1;
          split.connect(mid,0);split.connect(mid,1);split.connect(side,0);split.connect(inv,1);inv.connect(side);
          mid.connect(merge,0,0);mid.connect(merge,0,1);side.connect(merge,0,0);side.connect(right);right.connect(merge,0,1);
          nodes=[split,merge,inv,mid,side,right];first=split;last=merge;update=()=>adjust(side.gain,width());
        }
        stage.input.connect(first);last.connect(stage.wet);stage.branch={first,nodes,update};
      }
      stage.branch.update();
    }
    if(stage.target!==target){
      stage.target=target;
      for(const [param,value] of [[stage.dry.gain,target?0:1],[stage.wet.gain,target?1:0]]){
        param.cancelScheduledValues(at);adjust(param,value);
      }
    }
    if(!target&&stage.branch&&!stage.timer){
      const branch=stage.branch;
      const release=()=>{
        stage.timer=0;if(stage.target||stage.branch!==branch)return;
        const now=ctx.currentTime;
        for(const [param,value] of [[stage.dry.gain,1],[stage.wet.gain,0]]){param.cancelScheduledValues(now);param.setValueAtTime(value,now);}
        try{stage.input.disconnect(branch.first);}catch{}
        for(const node of branch.nodes)try{node.disconnect();}catch{}
        stage.branch=null;
      };
      if(ctx.state==='running')stage.timer=setTimeout(release,180);else release();
    }
  }
  webEffectsSelected(){
    return this.state.masterEnabled&&!this.state.routeBypass&&!(this.workletPreference&&this.workletReady);
  }
  syncLiveEffects(){for(const kind of ['compressor','reverb','exciter'])this.syncLiveEffect(kind);}
  syncLiveEffect(kind){
    if(!this.ctx||!this.liveEffects)return;
    const stage=this.liveEffects[kind],ctx=this.ctx;
    const target=this.webEffectsSelected()&&this.state[kind]?(kind==='compressor'?1:WaveframeAudio.effectMix(this.state[kind+'Amount'],kind==='reverb'?.28:.35)):0;
    let node=this[stage.property];
    // Repeated disabled-state sync must not keep extending a pending release.
    if(target>0||ctx.state!=='running'){clearTimeout(stage.timer);stage.timer=0;}
    if(target>0&&!node){
      if(kind==='compressor'){
        node=ctx.createDynamicsCompressor();const params=WaveframeAudio.compressorParams(this.state.compressorMode);
        for(const k of Object.keys(params))node[k].value=params[k];
      }else if(kind==='reverb'){node=ctx.createConvolver();node.buffer=this._makeImpulseResponse(2.2,2.0);}
      else{node=ctx.createWaveShaper();node.curve=this._makeSaturationCurve();node.oversample='4x';}
      stage.input.connect(node);node.connect(stage.wet);this[stage.property]=node;
    }
    const dry=kind==='compressor'?1-target:1;
    const at=ctx.currentTime;
    const set=(param,value,immediate=false)=>{param.cancelScheduledValues(at);if(immediate||ctx.state!=='running')param.setValueAtTime(value,at);else param.setTargetAtTime(value,at,.05);};
    if(stage.target!==target){set(stage.dry.gain,dry);set(stage.wet.gain,target);stage.target=target;}
    if(target===0&&node&&!stage.timer){
      const release=()=>{
        stage.timer=0;
        if(stage.target!==0||this[stage.property]!==node)return;
        const now=ctx.currentTime;
        stage.wet.gain.cancelScheduledValues(now);stage.wet.gain.setValueAtTime(0,now);
        stage.dry.gain.cancelScheduledValues(now);stage.dry.gain.setValueAtTime(1,now);
        try{stage.input.disconnect(node);}catch{}
        try{node.disconnect();}catch{}
        this[stage.property]=null;
      };
      // Let the wet path fade out before dropping the processor. A suspended
      // context has no audible tail and can release it immediately.
      if(ctx.state==='running')stage.timer=setTimeout(release,350);else release();
    }
  }
  setCompressorMode(mode){
    this.state.compressorMode=['gentle','standard','night'].includes(mode)?mode:'standard';
    if(this.compressorNode){
      const p=WaveframeAudio.compressorParams(this.state.compressorMode),tt=this.ctx.currentTime;
      for(const k of Object.keys(p))this.compressorNode[k].setTargetAtTime(p[k],tt,.03);
    }
    this.syncWorkletSettings();
  }
  setCompressor(on){this.state.compressor=!!on;this.syncLiveEffect('compressor');this.syncWorkletSettings();}
  setEffectAmount(kind,value){
    if(!['reverb','exciter'].includes(kind))return;
    this.state[kind+'Amount']=Math.max(0,Math.min(100,Number.isFinite(Number(value))?Number(value):100));
    this.syncLiveEffect(kind);this.syncWorkletSettings();
  }
  setReverb(on){this.state.reverb=!!on;this.syncLiveEffect('reverb');this.syncWorkletSettings();}
  setExciter(on){this.state.exciter=!!on;this.syncLiveEffect('exciter');this.syncWorkletSettings();}
  resetEffects() {
    this.setBassBoost(0);this.setPresence(0);this.setBalance(0);
    this.setVolumeBoostDb(0);
    this.setSurround(0);
    this.setCompressor(false);this.setCompressorMode('standard');
    this.setReverb(false);this.setEffectAmount('reverb',100);
    this.setExciter(false);this.setEffectAmount('exciter',100);
  }

  // opts.tempo / opts.rate override the live tempo and the buffer's rate (the converter renders at tempo 1 and at the chosen sample rate).
  async renderOffline(buffer, opts = {}) {
    // Optional explicit diagnostic snapshot, never applied to the live engine.
    let state=this.state;
    if(opts.effects!==undefined){
      const p=OpsisFeatureGuide.captureEffects({...opts.effects,eqBands:opts.effects?.bands});
      if(!p||!WaveframeBackup.validPreset(p))throw Error('invalid-offline-effects');
      state={...p,eqBands:p.bands,masterEnabled:true,tempo:1};
    }
    const rate = opts.rate || buffer.sampleRate;
    const tempo = opts.tempo || state.tempo;
    const frames = Math.ceil(buffer.duration / tempo * rate) + rate;
    if (!Number.isSafeInteger(frames) || frames < 1 || frames * 8 > 600 * 1024 * 1024) throw new Error('offline-render-too-large');
    const offline = new OfflineAudioContext(2, frames, rate);

    const src = offline.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = tempo;

    if (!state.masterEnabled) {
      src.connect(offline.destination);
      src.start();
      return offline.startRendering();
    }

    const eqNodes = EQ_FREQS.map((freq, i) => {
      const f = offline.createBiquadFilter();
      if (i === 0) f.type = 'lowshelf'; else if (i === EQ_FREQS.length - 1) f.type = 'highshelf'; else f.type = 'peaking';
      f.frequency.value = freq;
      f.Q.value = 1.4;
      f.gain.value = state.eqBands[i];
      return f;
    });
    for (let i = 0; i < eqNodes.length - 1; i++) eqNodes[i].connect(eqNodes[i + 1]);

    const bassBoost = offline.createBiquadFilter();
    bassBoost.type = 'lowshelf';
    bassBoost.frequency.value = 90;
    bassBoost.gain.value = state.bassBoost;

    const volBoost = offline.createGain();
    volBoost.gain.value = Math.pow(10, state.volumeBoost / 20);

    let chainEnd = volBoost;
    src.connect(eqNodes[0]);
    eqNodes[eqNodes.length - 1].connect(bassBoost);
    const presence=offline.createBiquadFilter(), pp=WaveframeAudio.presenceParams(state.presence);presence.type='peaking';presence.frequency.value=pp.frequency;presence.Q.value=pp.q;presence.gain.value=pp.gain;
    bassBoost.connect(presence);presence.connect(volBoost);

    if (state.surround > 0) {
      const stereo = offline.createGain(); stereo.channelCount = 2; stereo.channelCountMode = 'explicit'; stereo.channelInterpretation = 'speakers';
      const split = offline.createChannelSplitter(2), merge = offline.createChannelMerger(2);
      const mid = offline.createGain(), side = offline.createGain(), invert = offline.createGain(), invertR = offline.createGain();
      mid.gain.value=.5; side.gain.value=.5*(1+Math.max(0,Math.min(100,state.surround))/100*.6); invert.gain.value=-1; invertR.gain.value=-1;
      chainEnd.connect(stereo); stereo.connect(split); split.connect(mid,0); split.connect(mid,1); split.connect(side,0); split.connect(invert,1); invert.connect(side);
      mid.connect(merge,0,0); mid.connect(merge,0,1); side.connect(merge,0,0); side.connect(invertR); invertR.connect(merge,0,1); chainEnd=merge;
    }
    if(state.balance){const balance=offline.createStereoPanner();balance.pan.value=WaveframeAudio.balanceValue(state.balance);chainEnd.connect(balance);chainEnd=balance;}
    if (state.compressor) {
      const comp = offline.createDynamicsCompressor();
      const cp=WaveframeAudio.compressorParams(state.compressorMode);for(const k of Object.keys(cp))comp[k].value=cp[k];
      chainEnd.connect(comp);
      chainEnd = comp;
    }
    if (state.reverb) {
      const conv = offline.createConvolver();
      conv.buffer = this._makeImpulseResponse(2.2, 2.0,offline);
      const dry = offline.createGain(); dry.gain.value = 1;
      const wet = offline.createGain(); wet.gain.value = WaveframeAudio.effectMix(state.reverbAmount,.28);
      const sum = offline.createGain();
      chainEnd.connect(dry); dry.connect(sum);
      chainEnd.connect(conv); conv.connect(wet); wet.connect(sum);
      chainEnd = sum;
    }
    if (state.exciter) {
      const shaper = offline.createWaveShaper();
      shaper.curve = this._makeSaturationCurve();
      shaper.oversample = '4x';
      const dry = offline.createGain(); dry.gain.value = 1;
      const wet = offline.createGain(); wet.gain.value = WaveframeAudio.effectMix(state.exciterAmount,.35);
      const sum = offline.createGain();
      chainEnd.connect(dry); dry.connect(sum);
      chainEnd.connect(shaper); shaper.connect(wet); wet.connect(sum);
      chainEnd = sum;
    }

    const limiter = offline.createDynamicsCompressor();
    limiter.threshold.value = -1; limiter.knee.value = 0; limiter.ratio.value = 20;
    limiter.attack.value = 0.001; limiter.release.value = 0.05;
    chainEnd.connect(limiter);
    limiter.connect(offline.destination);
    src.start();
    return offline.startRendering();
  }
}

/* ------------------------------------------------------------------ */
/* WAV encoder (used as the lossless intermediate for every export)   */
/* ------------------------------------------------------------------ */

function encodeWavBuffer(buffer) {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const numFrames = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numFrames * blockAlign;
  const out = new ArrayBuffer(44 + dataSize);
  const view = new DataView(out);
  const writeStr = (offset, str) => { for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i)); };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels = [];
  for (let ch = 0; ch < numChannels; ch++) channels.push(buffer.getChannelData(ch));
  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const s = Math.max(-1, Math.min(1, channels[ch][i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* UI wiring                                                           */
/* ------------------------------------------------------------------ */

const engine = new AudioEngine();

/* ---- generic modal (replaces window.prompt/alert, unsupported in Electron) ---- */
const inputModalOverlay = document.getElementById('inputModalOverlay');
const inputModalTitle = document.getElementById('inputModalTitle');
const inputModalMessage = document.getElementById('inputModalMessage');
const inputModalField = document.getElementById('inputModalField');
const inputModalCancel = document.getElementById('inputModalCancel');
const inputModalOk = document.getElementById('inputModalOk');
let modalResolver = null;

function closeModal(value) {
  inputModalOverlay.classList.remove('open');
  if (modalResolver) { modalResolver(value); modalResolver = null; }
}
inputModalOk.addEventListener('click', () => closeModal(inputModalField.style.display === 'none' ? true : inputModalField.value));
inputModalCancel.addEventListener('click', () => closeModal(null));
inputModalField.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') closeModal(inputModalField.value);
  else if (e.key === 'Escape') closeModal(null);
});

function showInputDialog(title, initial = '') {
  if(modalResolver)return Promise.resolve(null);
  inputModalTitle.textContent = title;
  inputModalMessage.style.display = 'none';
  inputModalField.style.display = 'block';
  inputModalField.value = initial;
  inputModalCancel.style.display = 'inline-block';
  inputModalOverlay.classList.add('open');
  setTimeout(() => inputModalField.focus(), 50);
  return new Promise((resolve) => { modalResolver = resolve; });
}

function showConfirmDialog(title,message){
  if(modalResolver)return Promise.resolve(false);
  inputModalTitle.textContent=title;inputModalMessage.textContent=message;
  inputModalMessage.style.display='block';inputModalField.style.display='none';
  inputModalCancel.style.display='inline-block';inputModalOverlay.classList.add('open');
  inputModalCancel.focus();
  return new Promise(resolve=>{modalResolver=value=>resolve(value===true);});
}
function showAlertDialog(title, message) {
  if(modalResolver)return Promise.resolve();
  inputModalTitle.textContent = title;
  inputModalMessage.textContent = message;
  inputModalMessage.style.display = 'block';
  inputModalField.style.display = 'none';
  inputModalCancel.style.display = 'none';
  inputModalOverlay.classList.add('open');
  return new Promise((resolve) => { modalResolver = () => resolve(); });
}

const els = {
  trackName: document.getElementById('trackName'),
  trackSub: document.getElementById('trackSub'),
  albumArt: document.getElementById('albumArt'),
  albumArtImg: document.getElementById('albumArtImg'),
  seek: document.getElementById('seek'),
  timeLabel: document.getElementById('timeLabel'),
  btnPlay: document.getElementById('btnPlay'),
  btnPrev: document.getElementById('btnPrev'),
  btnNext: document.getElementById('btnNext'),
  btnShuffle: document.getElementById('btnShuffle'),
  btnRepeat: document.getElementById('btnRepeat'),
  btnMute: document.getElementById('btnMute'),
  volume: document.getElementById('volume'),
  btnUrl: document.getElementById('btnUrl'),
  btnMic: document.getElementById('btnMic'),
  btnTestTone: document.getElementById('btnTestTone'),
  btnTogglePlaylist: document.getElementById('btnTogglePlaylist'),
  playlistDrawer: document.getElementById('playlistDrawer'),
  presetGrid: document.getElementById('presetGrid'),
  userPresetList: document.getElementById('userPresetList'),
  btnSavePreset: document.getElementById('btnSavePreset'),
  crossfade: document.getElementById('crossfade'),
  playlist: document.getElementById('playlist'),
  playlistEmptyHint: document.getElementById('playlistEmptyHint'),
  eqRack: document.getElementById('eqRack'),
  bassBoost: document.getElementById('bassBoost'),
  bassBoostVal: document.getElementById('bassBoostVal'),
  knobBassBoost: document.getElementById('knobBassBoost'),
  surround: document.getElementById('surround'),
  surroundVal: document.getElementById('surroundVal'),
  knobSurround: document.getElementById('knobSurround'),
  volBoost: document.getElementById('volBoost'),
  volBoostVal: document.getElementById('volBoostVal'),
  knobVolBoost: document.getElementById('knobVolBoost'),
  btnResetFx: document.getElementById('btnResetFx'),
  swMasterEnable: document.getElementById('swMasterEnable'),
  miniMeter: document.getElementById('miniMeter'),
  swCompressor: document.getElementById('swCompressor'),
  swReverb: document.getElementById('swReverb'),
  swExciter: document.getElementById('swExciter'),
  tempo: document.getElementById('tempo'),
  tempoVal: document.getElementById('tempoVal'),
  swPreservePitch: document.getElementById('swPreservePitch'),
  formatGrid: document.getElementById('formatGrid'),
  qualityGrid: document.getElementById('qualityGrid'),
  btnExport: document.getElementById('btnExport'),
  exportTrackList: document.getElementById('exportTrackList'),
  exportStatus: document.getElementById('exportStatus'),
  destPath: document.getElementById('destPath'),
  btnChooseFolder: document.getElementById('btnChooseFolder'),
  progressTrack: document.getElementById('progressTrack'),
  progressFill: document.getElementById('progressFill'),
  visualizer: document.getElementById('visualizer'),
  skinGrid: document.getElementById('skinGrid'),
  bgGrid: document.getElementById('bgGrid'),
  btnShowTutorial: document.getElementById('btnShowTutorial'),
  btnOpenHelp: document.getElementById('btnOpenHelp'),
  btnBackupExport: document.getElementById('btnBackupExport'),
  btnBackupImport: document.getElementById('btnBackupImport'),
  backupStatus: document.getElementById('backupStatus'),
};

let playlist = [];
let currentTrackIndex = -1;
let mixedKinds=[],mixedReady=false,mixedBatch=false,mixedEpoch=0,mixedMode='off';
let homeQueueCounts={audio:0,video:0};
let selectedForExport = new Set();
let exportSelectionInitialized = false;
let selectedFormat = 'wav';
let selectedQuality = 'medium';
let activePresetKey = 'flat';
let availableFormats = {};

/* ---- window chrome ---- */
document.getElementById('btnMinimize').addEventListener('click', () => window.waveframe.minimize());
document.getElementById('btnCloseWin').addEventListener('click', () => window.waveframe.close());
const btnMaximize = document.getElementById('btnMaximize');
btnMaximize.addEventListener('click', () => window.waveframe.maximizeToggle());
window.waveframe?.onMaximizedState?.((isMaximized) => {
  btnMaximize.innerHTML = isMaximized ? '&#10064;' : '&#9633;';
  const key = isMaximized ? 'win.restore' : 'win.maximize';
  btnMaximize.setAttribute('data-i18n-title', key); btnMaximize.setAttribute('data-i18n-aria', key);
  btnMaximize.title = t(key); btnMaximize.setAttribute('aria-label', t(key));
});
document.getElementById('brandVersion').textContent = `v${window.waveframe.version}`;
document.getElementById('aboutVersion').textContent = `v${window.waveframe.version}`;

/* ---- Mini/compact always-on-top mode ---- */
function syncMiniBar() {
  const media=currentOsMedia(),isVideo=media.owner==='video';
  const nameEl=document.getElementById('miniBarName'),artEl=document.getElementById('miniBarArt'),artImg=document.getElementById('miniBarArtImg');
  if(!nameEl)return;
  const title=media.title||t('player.noTrack'),picture=isVideo?'':media.picture||'';
  if(nameEl.textContent!==title)nameEl.textContent=title;
  if(picture){if(artImg.getAttribute('src')!==picture)artImg.src=picture;}
  else if(artImg.hasAttribute('src'))artImg.removeAttribute('src');
  artEl.classList.toggle('has-art',!!picture);
  const fallback=document.getElementById('miniBarArtFallback'),icon=isVideo?'▶':'🎵';
  if(fallback.textContent!==icon)fallback.textContent=icon;
  const play=document.getElementById('miniBarPlay'),symbol=media.playing?'⏸':'▶';
  if(play.textContent!==symbol)play.textContent=symbol;
  const vis=document.getElementById('miniBarVis');
  vis.disabled=isVideo;
  document.getElementById('miniVis').hidden=isVideo;
  document.body.classList.toggle('mini-video-owner',isVideo);
}
// In mini mode the live visualization replaces the animated page background: the SAME canvas is moved into the mini bar
// (so there is only ever one drawing loop) and the page background is switched off while it is compact.
async function enterMiniMode() {
  // A full-screen page would otherwise keep the window at the mini size after leaving it.
  if (document.fullscreenElement) await document.exitFullscreen().catch(()=>{});
  document.body.classList.add('mini-mode');
  window.waveframe.setMiniMode(true);
  document.getElementById('miniVis').appendChild(canvas);
  Backgrounds.setMode('none');
  syncMiniBar();
  requestAnimationFrame(resizeCanvas);
}
function leaveMiniMode() {
  document.body.classList.remove('mini-mode');
  window.waveframe.setMiniMode(false);
  visualizerWrap.prepend(canvas);
  Backgrounds.setMode(WaveframeBackup.readPreference(localStorage,'waveframe.bg','equalizer'));
  requestAnimationFrame(resizeCanvas);
}
document.getElementById('btnMiniMode').addEventListener('click', enterMiniMode);
document.getElementById('miniBarExpand').addEventListener('click', leaveMiniMode);
// next visualization (skips the album-art-only entry); the choice is shared with the Player tab
document.getElementById('miniBarVis').addEventListener('click', () => {
  if(currentOsMedia().owner==='video')return;
  const modes = VIS_MODES.filter((m) => m.key !== 'none');
  const i = modes.findIndex((m) => m.key === visMode);
  const next = modes[(i + 1) % modes.length];
  visMode = next.key;
  window.dispatchEvent(new Event('waveframe:visual-changed'));
  WaveframeBackup.persist(localStorage,'waveframe.visMode', visMode);
  syncVisualizerSelection();
  visualizerWrap.classList.toggle('mode-none', false);
  document.getElementById('miniBarVis').title = modeLabel(next);
});
// Compact controls share the existing OS/flyout command owner; no music-only copy.
for(const [id,action] of [['miniBarPlay','playpause'],['miniBarPrev','prev'],['miniBarNext','next']]){
  document.getElementById(id).addEventListener('click',()=>routeMediaCommand(action));
}
els.btnOpenHelp.addEventListener('click', () => window.waveframe.openHelp());

/* ---- tabs ---- */
const mediaNav=document.getElementById('mediaNav'),mediaModeNav=document.getElementById('mediaModeNav');
const workspaceKey='waveframe.workspace';
let lastMediaMode='player',workspaceBooted=false;
function readWorkspace(){
 return JSON.parse(WaveframeBackup.readPreference(localStorage,workspaceKey,JSON.stringify(OpsisFeatureGuide.defaultWorkspace())));
}
function restoreWorkspace(){
 const state=readWorkspace();
 lastMediaMode=state.media;
 // Restore presentation only; never issue a playback or file-open command.
 workspaceBooted=true;
 if(state.tab!=='player')showTab(state.tab);
 else syncMediaNavigation('player');
}
function persistWorkspace(tab){
 if(!workspaceBooted)return;
 const previous=readWorkspace(),next=OpsisFeatureGuide.selectWorkspace(previous,tab);
 if(next&&JSON.stringify(next)!==JSON.stringify(previous))WaveframeBackup.persist(localStorage,workspaceKey,JSON.stringify(next));
}
const commonStage=document.getElementById('commonMediaStage'),commonMusicSurface=document.getElementById('commonMusicSurface'),commonVideoSurface=document.getElementById('commonVideoSurface');
function commonMediaStageVisible(mode){
  return !commonStage.hidden&&commonStage.dataset.mode===mode&&!document.body.classList.contains('mini-mode');
}
// Stationary stage: never move the playing video or recreate the canvas.
function syncCommonStage(tab=document.querySelector('.tab-btn.active')?.dataset.tab){
  const media=tab==='player'||tab==='video';
  let mode=media?tab:commonStage.dataset.mode;
  if(media&&mixedReady){
    const owner=currentOsMedia();
    if(owner.title)mode=owner.owner==='video'?'video':'player';
  }
  const changed=commonStage.hidden===media||commonStage.dataset.mode!==mode;
  if(commonStage.hidden===media)commonStage.hidden=!media;
  if(commonStage.dataset.mode!==mode)commonStage.dataset.mode=mode;
  if(commonMusicSurface.hidden!==(mode!=='player'))commonMusicSurface.hidden=mode!=='player';
  if(commonVideoSurface.hidden!==(mode!=='video'))commonVideoSurface.hidden=mode!=='video';
  if(changed&&mixedReady){if(media&&mode==='player')resizeCanvas();invalidateVisual();}
}
function mediaShortcutTab(){
  const tab=document.querySelector('.tab-btn.active')?.dataset.tab;
  return (tab==='player'||tab==='video')&&!commonStage.hidden?commonStage.dataset.mode:tab;
}
// Presentation only: a navigation click does not start or switch playback.
function syncMediaNavigation(tab){
  const media=tab==='player'||tab==='video';
  if(media)lastMediaMode=tab;
  mediaNav.classList.toggle('active',media);
  mediaNav.setAttribute('aria-pressed',String(media));
  mediaModeNav.hidden=!media;document.getElementById('mixedQueuePanel').hidden=!media;syncCommonStage(tab);syncCommonTransport();
  for(const mode of mediaModeNav.querySelectorAll('.tab-btn'))mode.setAttribute('aria-pressed',String(media&&mode.dataset.tab===tab));
  for(const button of document.querySelectorAll('.tab-rail .tab-btn'))button.setAttribute('aria-pressed',String(button.dataset.tab===tab));
}
mediaNav.addEventListener('click',()=>showTab(lastMediaMode));
document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
    document.querySelectorAll('.tab-pane').forEach((p) => p.classList.toggle('active', p.id === `tab-${btn.dataset.tab}`));
    syncMediaNavigation(btn.dataset.tab);
    persistWorkspace(btn.dataset.tab);
    if (btn.dataset.tab === 'player') resizeCanvas();
    if (btn.dataset.tab === 'converter') loadConverter().catch(e=>reportTabLoad('converter',e));
    if (['video','subtitles'].includes(btn.dataset.tab)) loadVideoPlayer().catch(e=>reportTabLoad(btn.dataset.tab,e));
    if (btn.dataset.tab === 'photo') loadPhoto().catch(e=>reportTabLoad('photo',e));
    if (btn.dataset.tab === 'settings') void refreshDepsStatus();
    window.dispatchEvent(new CustomEvent('waveframe:tab-selected',{detail:btn.dataset.tab}));
  });
});

/* Video player and photo editor are fetched the first time they are needed. */
// One loader for all lazy modules. A failed tail must not re-execute already
// loaded scripts (duplicate listeners, subscriptions and DOM owners).
function createLazyLoader(load){
  const groups=new Map(),loaded=new Set();
  return (key,files)=>{
    if(groups.has(key))return groups.get(key);
    const pending=files.reduce((p,file)=>p.then(async()=>{
      if(loaded.has(file))return;
      await load(file);loaded.add(file);
    }),Promise.resolve()).catch(error=>{groups.delete(key);throw error;});
    groups.set(key,pending);return pending;
  };
}
const loadScripts=createLazyLoader(src=>new Promise((resolve,reject)=>{
  const el=document.createElement('script');el.src=src;
  el.onload=()=>resolve();el.onerror=()=>{el.remove();reject(Error('Module load failed: '+src));};
  document.head.appendChild(el);
}));
function reportTabLoad(tab,error){
  if(document.querySelector('.tab-btn.active')?.dataset.tab!==tab)return;
  void showAlertDialog(t('player.loadErrorTitle'),OpsisFeatureGuide.ui(WaveframeBackup.readPreference(localStorage,'waveframe.lang','el')).loadFailed);
}
function loadVideoPlayer() { return loadScripts('video', ['../playback-core.js', 'videoplayer.js']).then(()=>{syncVideoQuickTools();syncSubtitleCenter();}); }
function loadPhotoMath() { return loadScripts('photo-math', ['photolib.js']); }
function loadPhoto() { return loadPhotoMath().then(()=>loadScripts('photo', ['print-devices.js', 'collage.js', 'photo.js'])); }
function showTab(name) { const b = document.querySelector(`.tab-btn[data-tab="${name}"]`); if (b) b.click(); }
function initFeatureGuide(){
 const input=document.getElementById('featureGuideQuery'),results=document.getElementById('featureGuideResults'),status=document.getElementById('featureGuideStatus');
 const group=document.getElementById('featureGuideGroup'),search=document.getElementById('featureGuideSearch'),popover=document.getElementById('featureGuidePopover'),clear=document.getElementById('featureGuideClear');
 const key='waveframe.featureGuideGroup',prefKey='waveframe.finderPreferences';
 const modes=[...document.querySelectorAll('#featureGuideModes [data-finder-mode]')];
 const remember=document.getElementById('featureGuideRemember'),clearRecent=document.getElementById('featureGuideClearRecent'),preferenceStatus=document.getElementById('featureGuidePreferenceStatus');
 let finderMode='all';
 function preferences(){return JSON.parse(WaveframeBackup.readPreference(localStorage,prefKey,JSON.stringify(OpsisFeatureGuide.defaultFinderPreferences())));}
 function changePreferences(action,arg){
  const before=preferences(),next=OpsisFeatureGuide.changeFinderPreferences(before,action,arg);
  if(!next)return null;
  if(JSON.stringify(before)===JSON.stringify(next))return before;
  return WaveframeBackup.persist(localStorage,prefKey,JSON.stringify(next))?next:null;
 }
 function syncPreferences(p=preferences()){
  remember.checked=p.rememberRecent;clearRecent.disabled=p.recent.length===0;
  for(const button of modes)button.setAttribute('aria-pressed',String(button.dataset.finderMode===finderMode));
  return p;
 }
 const lang=()=>WaveframeBackup.readPreference(localStorage,'waveframe.lang','el');
 const gr=()=>lang()==='el';
 const dictionary=()=>I18N[lang()]||I18N.en||{};
 let navGeneration=0, routing=false;
 function renderGroups(){
  const chosen=group.options.length?group.value:(localStorage.getItem(key)||'');
  group.replaceChildren();
  for(const [k,label] of [['',OpsisFeatureGuide.ui(lang()).all],...Object.entries(OpsisFeatureGuide.tabs).map(([k,v])=>[k,OpsisFeatureGuide.categoryLabel(k,lang(),dictionary())])]){
   const opt=document.createElement('option');opt.value=k;opt.textContent=label;group.append(opt);
  }
  group.value=Object.hasOwn(OpsisFeatureGuide.tabs,chosen)?chosen:'';
 }
 function close(restoreFocus=false){
  popover.hidden=true;input.setAttribute('aria-expanded','false');results.replaceChildren();status.textContent='';
  if(restoreFocus){input.focus({preventScroll:true});popover.hidden=true;input.setAttribute('aria-expanded','false');results.replaceChildren();status.textContent='';}
 }
 async function navigate(row,recordRecent=true){
  const generation=++navGeneration;
  close();routing=true;
  try { showTab(row.tab); } finally { routing=false; }
  try{if(row.tab==='converter')await loadConverter();if(['video','subtitles'].includes(row.tab))await loadVideoPlayer();if(row.tab==='photo')await loadPhoto();}
  catch{if(generation===navGeneration&&document.querySelector('.tab-btn.active')?.dataset.tab===row.tab){await showAlertDialog(OpsisFeatureGuide.ui(lang()).title,OpsisFeatureGuide.ui(lang()).loadFailed);}return;}
  if(generation!==navGeneration||document.querySelector('.tab-btn.active')?.dataset.tab!==row.tab)return;
  const target=row.target&&document.getElementById(row.target);
  // Reveal any real control in the drawer, not just tags.
  if(row.tab==='player'&&target?.closest('#playlistDrawer'))setPlaylistDrawer(true);
  if(row.tab==='subtitles'&&target?.closest('#vpSubOnline'))window.WaveframeVideoPlayer?.setSubtitleSearchOpen(true);
  if(target)for(let p=target.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;
  if(row.tab==='enhance')prepareEnhancerTarget(target);
  OpsisSections.reveal(target);
  const visible=target&&target.getClientRects().length&&!target.closest('[hidden],.dep-hidden');
  // A disabled photo control needs an open document first. Keep its visual
  // highlight but focus the actual prerequisite, never run it automatically.
  const photoOpen= row.tab==='photo'&&target?.disabled&&!document.getElementById('phDrop')?.classList.contains('has-media')?document.getElementById('phOpen'):null;
  const tabButton=document.querySelector('.tab-btn[data-tab="'+row.tab+'"]');
  const dest=visible&&!target.disabled?target:photoOpen&&!photoOpen.disabled?photoOpen:tabButton;
  if(dest===target&&dest&&dest.tabIndex<0&&!dest.hasAttribute('tabindex')){
    dest.tabIndex=-1;
    dest.addEventListener('blur',()=>{if(dest.getAttribute('tabindex')==='-1')dest.removeAttribute('tabindex');},{once:true});
  }
  dest?.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});dest?.focus({preventScroll:true});
  if(visible){target.classList.add('feature-guide-highlight');setTimeout(()=>target.classList.remove('feature-guide-highlight'),1800);}
  else if(row.target){await showAlertDialog(OpsisFeatureGuide.ui(lang()).availability,row.description);return;}
  if(dest&&recordRecent)syncPreferences(changePreferences('visit',OpsisFeatureGuide.finderId(row))||preferences());
 }
 const contextTitle=document.getElementById('workspaceContextTitle'),contextLinks=document.getElementById('workspaceContextLinks');
 function renderWorkspaceContext(tab=document.querySelector('.tab-btn.active')?.dataset.tab||'player'){
  const titleKey=tab==='player'?'player.musicMode':'tab.'+tab;
  // The title is updated explicitly, so a language change cannot overwrite it
  // with the initial Music label while another workspace is selected.
  if(tab==='home'||tab==='subtitles'){delete contextTitle.dataset.i18n;contextTitle.textContent=tab==='home'?OpsisFeatureGuide.homeUi(lang()).title:OpsisFeatureGuide.subtitleCenterUi(lang()).title;}
  else{contextTitle.dataset.i18n=titleKey;contextTitle.textContent=t(titleKey);}
  const links=OpsisFeatureGuide.workspaceLinks(tab,lang(),dictionary());
  const focused=contextLinks.contains(document.activeElement)?document.activeElement.dataset.workspaceTarget:null;
  contextLinks.replaceChildren();
  for(const row of links){
   const button=document.createElement('button');button.type='button';button.className='small-btn workspace-context-link';
   button.dataset.workspaceTarget=row.target;button.textContent=row.controlLabel||row.title;
   if(!row.controlLabel)button.lang=row.titleLang||row.descriptionLang;
   button.title=row.description;
   // These are shortcuts to the original controls, not duplicate action owners.
   button.addEventListener('click',()=>navigate(row,false));contextLinks.append(button);
  }
  if(focused)[...contextLinks.children].find(button=>button.dataset.workspaceTarget===focused)?.focus({preventScroll:true});
 }
 function labels(){
  const l=OpsisFeatureGuide.ui(lang());
  document.getElementById('featureGuideTitle').textContent=t('fg.searchSettings');
  document.getElementById('featureGuideHint').textContent=l.hint;
  document.getElementById('featureGuideGroupLabel').textContent=l.tab;
  input.placeholder=l.placeholder;input.title=l.title;input.setAttribute('aria-label',l.title);
  clear.title=l.clear;clear.setAttribute('aria-label',l.clear);
  popover.setAttribute('aria-label',l.results);
  const p=OpsisFeatureGuide.finderUi(lang());
  for(const button of modes)button.textContent=p[button.dataset.finderMode];
  document.getElementById('featureGuideRememberLabel').textContent=p.remember;
  clearRecent.textContent=p.clearRecent;
 }
 function appendMatch(element,value){
  for(const part of OpsisFeatureGuide.highlightParts(value,input.value)){
   if(part.match){const mark=document.createElement('mark');mark.className='feature-guide-match';mark.textContent=part.text;element.append(mark);}
   else element.append(document.createTextNode(part.text));
  }
 }
 function render(){
  const l=OpsisFeatureGuide.ui(lang()),p=OpsisFeatureGuide.finderUi(lang()),prefs=syncPreferences();clear.disabled=!input.value;
  if(popover.hidden)return;
  const ranked=OpsisFeatureGuide.rankedList(lang(),input.value,dictionary()).filter(r=>!group.value||r.tab===group.value);
  const rows=OpsisFeatureGuide.filterFinderResults(ranked,finderMode,prefs,input.value);
  results.replaceChildren();
  for(const row of rows){
   const id=OpsisFeatureGuide.finderId(row),item=document.createElement('div'),btn=document.createElement('button'),pin=document.createElement('button');
   item.className='feature-guide-result-row';item.dataset.finderId=id;
   btn.type='button';btn.className='small-btn feature-guide-result';
   const name=document.createElement('strong');appendMatch(name,row.title);name.lang=row.titleLang||row.descriptionLang;
   const category=document.createElement('span');category.className='feature-guide-category';category.textContent=row.category;btn.append(category,name);
   if(row.controlLabel&&row.controlLabel!==row.title){const alias=document.createElement('span');appendMatch(alias,row.controlLabel);btn.append(alias);}
   const d=document.createElement('span');d.textContent=row.description;d.lang=row.descriptionLang;btn.append(d);
   btn.addEventListener('click',()=>navigate(row));
   pin.type='button';pin.className='small-btn feature-guide-favorite';
   function paintPin(current){
    const pinned=current.favorites.includes(id);
    pin.textContent=pinned?'★':'☆';pin.setAttribute('aria-pressed',String(pinned));
    pin.title=(pinned?p.removeFavorite:p.addFavorite)+': '+row.title;pin.setAttribute('aria-label',pin.title);
   }
   paintPin(prefs);
   pin.addEventListener('click',()=>{
    const current=changePreferences('favorite',id);
    if(!current){status.textContent=p.saveFailed;return;}
    if(finderMode==='favorites'&&!current.favorites.includes(id)){
     const adjacent=(item.nextElementSibling||item.previousElementSibling)?.dataset.finderId;
     render();
     const replacement=[...results.children].find(r=>r.dataset.finderId===adjacent)?.querySelector('.feature-guide-favorite');
     (replacement||modes.find(button=>button.dataset.finderMode==='favorites'))?.focus();
    }else{paintPin(current);status.textContent=rows.length?l.results+': '+rows.length:l.empty;}
   });
   item.append(btn,pin);results.append(item);
  }
  status.textContent=finderMode==='recent'&&!prefs.rememberRecent?p.recentOff:rows.length?l.results+': '+rows.length:l.empty;
 }
 function open(){++navGeneration;popover.hidden=false;input.setAttribute('aria-expanded','true');render();}
 clear.addEventListener('click',()=>{input.value='';input.focus();open();});
 input.addEventListener('focus',open);input.addEventListener('click',()=>{if(popover.hidden)open();});
 input.addEventListener('input',open);
 for(const button of modes)button.addEventListener('click',()=>{finderMode=button.dataset.finderMode;render();});
 remember.addEventListener('change',()=>{
  const p=changePreferences('remember',remember.checked);
  preferenceStatus.textContent=p?'':OpsisFeatureGuide.finderUi(lang()).saveFailed;
  render();
 });
 clearRecent.addEventListener('click',()=>{
  const p=changePreferences('clearRecent');
  preferenceStatus.textContent=p?'':OpsisFeatureGuide.finderUi(lang()).saveFailed;
  render();
  if(p&&clearRecent.disabled)remember.focus();
 });
 search.addEventListener('keydown',e=>{
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close(true);return;}
  if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||e.defaultPrevented)return;
  if(e.target===input&&(e.key==='ArrowDown'||e.key==='Enter')){
   e.preventDefault();if(popover.hidden)open();const first=results.querySelector('.feature-guide-result');
   if(e.key==='Enter')first?.click();else first?.focus();
  }else if(e.target.closest('.feature-guide-result,.feature-guide-favorite')&&['ArrowDown','ArrowUp','Home','End'].includes(e.key)){
   e.preventDefault();
   const row=e.target.closest('.feature-guide-result-row'),selector=e.target.closest('.feature-guide-favorite')?'.feature-guide-favorite':'.feature-guide-result';
   const next=e.key==='Home'?results.firstElementChild:e.key==='End'?results.lastElementChild:e.key==='ArrowDown'?row.nextElementSibling:row.previousElementSibling;
   (next?.querySelector(selector)||(e.key==='ArrowUp'?input:e.target))?.focus();
  }
 });
 document.addEventListener('pointerdown',e=>{if(!popover.hidden&&!search.contains(e.target))close();});
 document.addEventListener('focusin',e=>{if(!popover.hidden&&!search.contains(e.target))close();});
 window.addEventListener('blur',()=>close());
 document.querySelectorAll('.tab-btn[data-tab]').forEach(b=>b.addEventListener('click',()=>{if(!routing)++navGeneration;close();}));
 group.addEventListener('change',()=>{WaveframeBackup.persist(localStorage,key,group.value);render();});
 window.addEventListener('waveframe:tab-selected',e=>renderWorkspaceContext(e.detail));
 document.addEventListener('waveframe:language-changed',()=>{renderGroups();labels();render();renderWorkspaceContext();});
 renderGroups();labels();render();renderWorkspaceContext();
}
initFeatureGuide();
// "Open with" a video file (installer option / command line) or a video dropped on the window: show the video tab and play it
window.waveframe.onOpenVideo(filePath=>void openSelectedMedia([filePath]));
// Only live audio sources are mutually exclusive. A new video intent also
// invalidates an audio start that is waiting for a native stop acknowledgement.
window.addEventListener('waveframe:video-intent',()=>engine.cancelLiveStart());
window.addEventListener('waveframe:video-playing', () => { try { engine.pauseActive();engine.stopAlternateSources();syncPlayButton(); } catch (_) { /* nothing playing */ } });

/* The converter (UI + helpers) is only fetched and run the first time its tab is opened. */
function loadConverter() {return loadScripts('converter',['convlib.js','vidlib.js','converter.js','timeline.js','video.js']);}

function setPlaylistDrawer(open) {
  const drawer=els.playlistDrawer,button=els.btnTogglePlaylist;
  const expanded=Boolean(open);
  if(!expanded&&drawer.contains(document.activeElement))button.focus({preventScroll:true});
  drawer.inert=!expanded;
  drawer.classList.toggle('open',expanded);
  button.setAttribute('aria-expanded',String(expanded));
}
els.btnTogglePlaylist.addEventListener('click',()=>setPlaylistDrawer(!els.playlistDrawer.classList.contains('open')));
els.playlistDrawer.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!e.defaultPrevented){
    e.preventDefault();e.stopPropagation();setPlaylistDrawer(false);
  }
});
setPlaylistDrawer(false);

/* ---- resizable playlist ---- */
const playlistResizeHandle = document.getElementById('playlistResizeHandle');
let playlistDragStartY = null, playlistDragStartH = null;
let pendingPlaylistHeight=null,activePlaylistHeight=220,activeLayout='default';
function renderPlaylistHeight(px){
  activePlaylistHeight=px;
  els.playlist.style.setProperty('--playlist-h',px+'px');
  playlistResizeHandle.setAttribute('aria-valuenow',String(px));
}
function setPlaylistHeight(px) {
  if(!Number.isFinite(px))return;
  const clamped=Math.round(Math.max(120,Math.min(500,px)));
  if(clamped===activePlaylistHeight)return;
  pendingPlaylistHeight={layout:activeLayout,height:clamped};
  renderPlaylistHeight(clamped);
}
function commitPlaylistHeight(){
  if(!pendingPlaylistHeight)return;
  const pending=pendingPlaylistHeight;pendingPlaylistHeight=null;
  const key=OpsisFeatureGuide.layoutHeightKey(pending.layout);
  if(key&&WaveframeBackup.canPersist(key))WaveframeBackup.persist(localStorage,key,String(pending.height));
}
function restorePlaylistHeight(layout){
  const key=OpsisFeatureGuide.layoutHeightKey(layout),fallback=String(OpsisFeatureGuide.defaultLayoutHeight(layout));
  const value=WaveframeBackup.readPreference(localStorage,key,fallback);
  renderPlaylistHeight(Number(value));
}
playlistResizeHandle.addEventListener('mousedown', (e) => {
  if(e.button!==0)return;
  playlistDragStartY=e.clientY;playlistDragStartH=activePlaylistHeight;
  e.preventDefault();
});
window.addEventListener('mousemove', (e) => {
  if(playlistDragStartY===null)return;
  setPlaylistHeight(playlistDragStartH+(e.clientY-playlistDragStartY));
});
function finishPlaylistResize(){playlistDragStartY=null;commitPlaylistHeight();}
window.addEventListener('mouseup',finishPlaylistResize);
window.addEventListener('blur',finishPlaylistResize);
window.addEventListener('beforeunload',finishPlaylistResize);
playlistResizeHandle.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return;
  e.preventDefault();e.stopPropagation();
  const next=e.key==='Home'?120:e.key==='End'?500:activePlaylistHeight+(e.key==='ArrowDown'?1:-1)*(e.shiftKey?40:10);
  setPlaylistHeight(next);commitPlaylistHeight();
});
restorePlaylistHeight(activeLayout);

// On/off switches are plain buttons styled by a class: tell assistive technology their state too.
for (const toggle of document.querySelectorAll('button.switch')) {
  const sync = () => toggle.setAttribute('aria-checked', String(toggle.classList.contains('active')));
  toggle.setAttribute('role', 'switch');
  sync();
  new MutationObserver(sync).observe(toggle, { attributes: true, attributeFilter: ['class'] });
}

/* ---- EQ rack ---- */
EQ_FREQS.forEach((freq, i) => {
  const wrap = document.createElement('div');
  wrap.className = 'eq-band';
  const val = document.createElement('span');
  val.className = 'band-val';
  val.textContent = '0';
  const input = document.createElement('input');
  input.type = 'range';
  input.min = '-12'; input.max = '12'; input.step = '0.5'; input.value = '0';
  input.setAttribute('aria-label', `${freq} Hz`);
  input.addEventListener('input', () => {
    const db = parseFloat(input.value);
    engine.setEqBand(i, db);
    val.textContent = db.toFixed(1);
    activePresetKey = null;
    highlightActivePreset();
    if(!eqCurveCanvas.classList.contains('dep-hidden'))drawEqCurve();
  });
  const label = document.createElement('span');
  label.className = 'band-freq';
  label.textContent = freq >= 1000 ? `${freq / 1000}k` : `${freq}`;
  const reset=document.createElement('button');reset.type='button';reset.className='small-btn eq-band-reset';reset.dataset.eqReset=String(i);reset.textContent='↺';
  reset.addEventListener('click',()=>{if(engine.state.eqBands[i]!==0){input.value='0';input.dispatchEvent(new Event('input',{bubbles:true}));}if(!eqCurveCanvas.classList.contains('dep-hidden'))drawEqCurve();});
  wrap.appendChild(val); wrap.appendChild(input); wrap.appendChild(label);wrap.appendChild(reset);
  els.eqRack.appendChild(wrap);
  wrap._input = input; wrap._val = val;
});

/* ---- EQ band-gain curve (same ten controls, not measured response) ---- */
const eqCurveCanvas = document.getElementById('eqCurveCanvas');
const eqCtx = eqCurveCanvas.getContext('2d');
const eqViewSeg = document.getElementById('eqViewSeg');
let eqPlot=null, selectedEqBand=0, draggingEqPointer=null;
function resizeEqCurve() {
  const width=eqCurveCanvas.clientWidth,height=eqCurveCanvas.clientHeight;
  eqPlot=WaveframeAudio.eqPlot(width,height);
  if(!eqPlot)return;
  const dpr=Math.max(1,Math.min(3,Number(window.devicePixelRatio)||1));
  const w=Math.round(width*dpr),h=Math.round(height*dpr);
  if(eqCurveCanvas.width!==w)eqCurveCanvas.width=w;
  if(eqCurveCanvas.height!==h)eqCurveCanvas.height=h;
  drawEqCurve();
}
setTimeout(resizeEqCurve,0);
window.addEventListener('resize',resizeEqCurve);
if(typeof window.ResizeObserver==='function')new window.ResizeObserver(resizeEqCurve).observe(eqCurveCanvas);
function drawEqCurve() {
  const w=eqCurveCanvas.clientWidth,h=eqCurveCanvas.clientHeight;
  const plot=WaveframeAudio.eqPlot(w,h);
  if(!plot||!eqCtx)return;
  eqPlot=plot;
  eqCtx.setTransform(eqCurveCanvas.width/w,0,0,eqCurveCanvas.height/h,0,0);
  eqCtx.clearRect(0,0,w,h);
  const styles=getComputedStyle(document.documentElement);
  const accent=styles.getPropertyValue('--accent').trim()||'#7c6cf0';
  const fg=styles.getPropertyValue('--text').trim()||'#dddddd';
  eqCtx.font='10px sans-serif';eqCtx.textBaseline='middle';
  for(const db of [12,6,0,-6,-12]){
    const y=plot.y(db);
    eqCtx.strokeStyle=fg;eqCtx.globalAlpha=db===0?.55:.18;eqCtx.lineWidth=1;
    eqCtx.beginPath();eqCtx.moveTo(plot.left,y);eqCtx.lineTo(plot.right,y);eqCtx.stroke();
    if(w>=220){eqCtx.globalAlpha=.8;eqCtx.fillStyle=fg;eqCtx.textAlign='right';eqCtx.fillText(String(db),plot.left-5,y);}
  }
  eqCtx.globalAlpha=1;
  const points=engine.state.eqBands.map((db,i)=>({x:plot.x(i),y:plot.y(db)}));
  eqCtx.strokeStyle=accent;eqCtx.lineWidth=2;
  eqCtx.beginPath();
  points.forEach((p,i)=>i?eqCtx.lineTo(p.x,p.y):eqCtx.moveTo(p.x,p.y));
  eqCtx.stroke();
  points.forEach((p,i)=>{
    const selected=i===selectedEqBand;
    eqCtx.fillStyle=accent;eqCtx.beginPath();eqCtx.arc(p.x,p.y,selected?5:3.5,0,Math.PI*2);eqCtx.fill();
    if(selected){eqCtx.strokeStyle=fg;eqCtx.lineWidth=1.5;eqCtx.beginPath();eqCtx.arc(p.x,p.y,7,0,Math.PI*2);eqCtx.stroke();}
    if(w>=320||i===0||i===points.length-1||(w>=180&&i%3===0)){
      const freq=EQ_FREQS[i],label=freq>=1000?(freq/1000)+'k':String(freq);
      eqCtx.fillStyle=fg;eqCtx.textAlign=i===0?'left':i===points.length-1?'right':'center';
      eqCtx.fillText(label,p.x,h-9);
    }
  });
  const db=engine.state.eqBands[selectedEqBand];
  eqCurveCanvas.setAttribute('aria-valuenow',String(db));
  eqCurveCanvas.setAttribute('aria-valuetext',EQ_FREQS[selectedEqBand]+' Hz · '+db.toFixed(1)+' dB');
  eqCurveCanvas.title=EQ_FREQS[selectedEqBand]+' Hz · '+db.toFixed(1)+' dB';
}
function eqPointFromEvent(e){
  const r=eqCurveCanvas.getBoundingClientRect();
  if(!eqPlot||r.width<=0||r.height<=0||!Number.isFinite(e.clientX)||!Number.isFinite(e.clientY))return null;
  return {x:(e.clientX-r.left)*eqCurveCanvas.clientWidth/r.width,y:(e.clientY-r.top)*eqCurveCanvas.clientHeight/r.height};
}
function updateEqBandFromCurve(index,db){
  if(!Number.isFinite(db)||!Number.isInteger(index)||index<0||index>=EQ_FREQS.length)return;
  selectedEqBand=index;
  const input=els.eqRack.children[index]._input;
  const value=Math.max(-12,Math.min(12,Math.round(db*2)/2));
  // One owner for DSP changes: the existing range-input handler.
  if(engine.state.eqBands[index]!==value){input.value=String(value);input.dispatchEvent(new Event('input',{bubbles:true}));}
  else drawEqCurve();
}
eqCurveCanvas.addEventListener('pointerdown',e=>{
  if(e.button!==0||draggingEqPointer!==null)return;
  const p=eqPointFromEvent(e);if(!p)return;
  const index=eqPlot.nearest(p.x);if(index===null)return;
  draggingEqPointer=e.pointerId;eqCurveCanvas.setPointerCapture(e.pointerId);
  eqCurveCanvas.focus({preventScroll:true});updateEqBandFromCurve(index,eqPlot.gain(p.y));
});
eqCurveCanvas.addEventListener('pointermove',e=>{
  if(draggingEqPointer!==e.pointerId)return;
  const p=eqPointFromEvent(e);if(p)updateEqBandFromCurve(selectedEqBand,eqPlot.gain(p.y));
});
for(const event of ['pointerup','pointercancel','lostpointercapture'])eqCurveCanvas.addEventListener(event,e=>{
  if(draggingEqPointer===e.pointerId)draggingEqPointer=null;
});
eqCurveCanvas.addEventListener('keydown',e=>{
  // Keep the drag bound to its original band until the pointer gesture ends.
  if(draggingEqPointer!==null)return;
  const db=engine.state.eqBands[selectedEqBand];
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
    e.preventDefault();selectedEqBand=Math.max(0,Math.min(EQ_FREQS.length-1,selectedEqBand+(e.key==='ArrowLeft'?-1:1)));drawEqCurve();
  }else if(['ArrowUp','ArrowDown','Home','End','Delete'].includes(e.key)){
    e.preventDefault();updateEqBandFromCurve(selectedEqBand,e.key==='Home'?-12:e.key==='End'?12:e.key==='Delete'?0:db+(e.key==='ArrowUp'?.5:-.5));
  }
});

eqViewSeg.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-eq-view]');
  if (!btn || !eqViewSeg.contains(btn)) return;
  const view = btn.dataset.eqView;
  if(view!=='sliders'&&view!=='curve')return;
  for(const b of eqViewSeg.children){
    const active=b===btn;
    b.classList.toggle('active',active);
    b.setAttribute('aria-pressed',String(active));
  }
  els.eqRack.classList.toggle('dep-hidden', view === 'curve');
  eqCurveCanvas.classList.toggle('dep-hidden', view !== 'curve');
  if (view === 'curve') resizeEqCurve();
  else {
    const pointer=draggingEqPointer;
    draggingEqPointer=null;
    if(pointer!==null&&eqCurveCanvas.hasPointerCapture(pointer))eqCurveCanvas.releasePointerCapture(pointer);
  }
});

function setEqUi(bands) {
  bands.forEach((db, i) => {
    const band = els.eqRack.children[i];
    band._input.value = db;
    band._val.textContent = db.toFixed(1);
  });
}

/* ---- presets ---- */
function renderPresetGrid() {
  els.presetGrid.innerHTML = '';
  PRESETS.forEach((preset) => {
    const card = document.createElement('button');
    card.className = 'preset-card';
    card.innerHTML = `<h3><span class="preset-icon">${preset.icon}</span>${t(`preset.${preset.key}.name`)}</h3><p>${t(`preset.${preset.key}.desc`)}</p>`;
    card.addEventListener('click', () => {
      engine.applyEqBands(preset.bands);
      setEqUi(preset.bands);
      activePresetKey = preset.key;
      highlightActivePreset();
      if(!eqCurveCanvas.classList.contains('dep-hidden'))drawEqCurve();
    });
    card._key = preset.key;
    els.presetGrid.appendChild(card);
  });
  highlightActivePreset();
}
function highlightActivePreset() {
  [...els.presetGrid.children].forEach((c) => c.classList.toggle('active', c._key === activePresetKey));
}

/* ---- user presets ---- */
function loadUserPresets() {
  try { const list=JSON.parse(localStorage.getItem(USER_PRESET_KEY));return Array.isArray(list)?list.filter(WaveframeBackup.validPreset):[]; } catch { return []; }
}
function saveUserPresets(list) {
  if(!WaveframeBackup.canPersist(USER_PRESET_KEY)||!Array.isArray(list)||!list.every(WaveframeBackup.validPreset))return;
  OpsisFeatureGuide.setIfChanged(localStorage,USER_PRESET_KEY,JSON.stringify(list));
}
function renderUserPresets() {
  const list = loadUserPresets();
  els.userPresetList.innerHTML = '';
  if (list.length === 0) {
    els.userPresetList.innerHTML = `<p class="empty-hint">${t('enhance.noUserPresets')}</p>`;
    return;
  }
  list.forEach((p, idx) => {
    const row = document.createElement('div');
    row.className = 'user-preset-item';
    const nameEl = document.createElement('span'); nameEl.textContent = p.name; // preset names are user/backup data: never markup
    row.appendChild(nameEl);
    const applyBtn = document.createElement('button');
    applyBtn.textContent = '▶';
    applyBtn.addEventListener('click', () => applyUserPreset(p));
    const delBtn = document.createElement('button');
    delBtn.textContent = '✕';
    delBtn.addEventListener('click', () => {
      const l = loadUserPresets();
      l.splice(idx, 1);
      saveUserPresets(l);
      renderUserPresets();
    });
    row.appendChild(applyBtn);
    row.appendChild(delBtn);
    els.userPresetList.appendChild(row);
  });
}

function applyUserPreset(p) {
  engine.applyEqBands(p.bands);
  setEqUi(p.bands);
  engine.setPresence(p.presence??0);engine.setBalance(p.balance??0);engine.setCompressorMode(p.compressorMode);engine.setEffectAmount('reverb',p.reverbAmount??100);engine.setEffectAmount('exciter',p.exciterAmount??100);syncProfessionalFx();
  if (typeof p.bassBoost === 'number') {
    engine.setBassBoost(p.bassBoost);
    els.bassBoost.value = String(p.bassBoost);
    els.bassBoostVal.textContent = `${p.bassBoost.toFixed(1)} dB`;
    setKnobPct(els.knobBassBoost, p.bassBoost / 12);
  }
  if (typeof p.volumeBoost === 'number') {
    engine.setVolumeBoostDb(p.volumeBoost);
    els.volBoost.value = String(p.volumeBoost);
    els.volBoostVal.textContent = `${p.volumeBoost.toFixed(1)} dB`;
    setKnobPct(els.knobVolBoost, p.volumeBoost / 12);
  }
  if (typeof p.surround === 'number') {
    engine.setSurround(p.surround);
    els.surround.value = String(p.surround);
    els.surroundVal.textContent = `${Math.round(p.surround)}%`;
    setKnobPct(els.knobSurround, p.surround / 100);
  }
  if (typeof p.compressor === 'boolean') setSwitchState(els.swCompressor, p.compressor, (on) => engine.setCompressor(on));
  if (typeof p.reverb === 'boolean') setSwitchState(els.swReverb, p.reverb, (on) => engine.setReverb(on));
  if (typeof p.exciter === 'boolean') setSwitchState(els.swExciter, p.exciter, (on) => engine.setExciter(on));
  activePresetKey = null;
  highlightActivePreset();
  if(!eqCurveCanvas.classList.contains('dep-hidden'))drawEqCurve();
}

els.btnSavePreset.addEventListener('click', async () => {
  const name = await showInputDialog(t('enhance.presetNamePromptTitle'));
  if (!name) return;
  const list = loadUserPresets();
  list.push({
    name,
    bands: [...engine.state.eqBands],
    bassBoost: engine.state.bassBoost,
    presence:engine.state.presence,balance:engine.state.balance,compressorMode:engine.state.compressorMode,reverbAmount:engine.state.reverbAmount,exciterAmount:engine.state.exciterAmount,
    volumeBoost: engine.state.volumeBoost,
    surround: engine.state.surround,
    compressor: engine.state.compressor,
    reverb: engine.state.reverb,
    exciter: engine.state.exciter,
  });
  saveUserPresets(list);
  renderUserPresets();
});

/* ---- transport ---- */
function updateTrackNameUi() {
  const slot = engine.slots[engine.activeSlot];
  const item = playlist[currentTrackIndex];
  els.trackName.textContent = (item && item.name) || slot.name || t('player.noTrack');
  const sub = item ? [item.artist, item.album].filter(Boolean).join(' — ') : '';
  els.trackSub.textContent = sub;
  if (item && item.picture) {
    els.albumArtImg.src = item.picture;
    els.albumArt.classList.add('has-art');
  } else {
    els.albumArtImg.removeAttribute('src');
    els.albumArt.classList.remove('has-art');
  }
  syncVisAlbumArt(item && item.picture);
  syncOsNowPlaying();
  syncMiniBar();
  syncMediaSession();
}
const mediaIdentity=OpsisFeatureGuide.createMediaIdentity();
function currentOsMedia(){
  const item=playlist[currentTrackIndex],video=window.WaveframeVideoPlayer?.mediaState?.();
  const audio={title:item?.name||'',artist:item?.artist||'',album:item?.album||'',picture:item?.picture||'',playing:!!(engine.activeEl&&!engine.activeEl.paused&&!engine.activeEl.ended),active:!!(engine.micStream||engine.testOsc)};
  const media=OpsisFeatureGuide.mediaOwner(video,audio);
  return {...media,id:mediaIdentity(media.owner==='video'?(media.occurrenceId||media.source):item)};
}
let lastSessionMetadata=null;
function syncMediaSession() {
  // One OS media session; route actions to the active media owner.
  if (!('mediaSession' in navigator)) return;
  const state=currentOsMedia(),session=navigator.mediaSession;
  const {title,artist='',album=''}=state;
  const picture=typeof state.picture==='string'?state.picture:'';
  // Compare values directly: do not serialize large artwork data URLs on transport updates.
  const signature=[title,artist,album,picture];
  if(!lastSessionMetadata||signature.some((value,i)=>value!==lastSessionMetadata[i])){
    const type=picture.startsWith('data:image/jpeg;')?'image/jpeg':picture.startsWith('data:image/png;')?'image/png':'';
    session.metadata=title?new MediaMetadata({title,artist,album,artwork:type?[{src:picture,type}]:[]}):null;
    lastSessionMetadata=signature;
  }
  const playback=state.playing?'playing':title?'paused':'none';
  if(session.playbackState!==playback)session.playbackState=playback;
}
let flyoutVisible=false,lastFlyoutProgress='';
function syncFlyoutProgress(){
 syncCommonTransport();
 if(!flyoutVisible)return;
 const media=currentOsMedia();if(!media.title)return;
 const el=engine.activeEl;
 const p=media.owner==='video'?window.WaveframeVideoPlayer?.mediaProgress?.():{
   duration:engine.slots[engine.activeSlot].item===playlist[currentTrackIndex]?el.duration:0,
   position:el.currentTime,volume:engine.state.volume*100,muted:engine.state.muted};
 if(!p)return;
 const duration=Number.isFinite(p.duration)&&p.duration>0&&p.duration<=604800?Math.ceil(p.duration):0;
 const position=duration&&Number.isFinite(p.position)?Math.min(duration,Math.max(0,Math.floor(p.position))):0;
 const volume=Number.isFinite(p.volume)?Math.max(0,Math.min(100,Math.round(p.volume))):0;
 const data={owner:media.owner,id:media.id,title:media.title.slice(0,300),duration,position,volume,muted:p.muted===true};
 const sig=JSON.stringify(data);if(sig===lastFlyoutProgress)return;
 lastFlyoutProgress=sig;window.waveframe.updateFlyoutProgress(data);
}
window.waveframe.onFlyoutVisible(visible=>{flyoutVisible=visible===true;lastFlyoutProgress='';if(flyoutVisible)syncFlyoutProgress();});
let lastNowPlaying='',lastNowPicture='';
function syncOsNowPlaying() {
  const {title,playing,owner,id,artist='',picture=''}=currentOsMedia();
  const state=JSON.stringify([title,playing,owner,id,artist]);
  // The cover is compared on its own so a large data URL is not serialized on every transport update.
  if(state!==lastNowPlaying||picture!==lastNowPicture){lastNowPlaying=state;lastNowPicture=picture;window.waveframe?.updateNowPlaying?.({title,playing,owner,id,artist,picture});}
  syncFlyoutProgress();
}
function audioVisualActive(){return !!(engine.testOsc||engine.micStream||engine.slots.some(s=>!s.el.paused&&!s.el.ended));}
let audioIdleTimer=0;
function scheduleAudioIdle(){
  clearTimeout(audioIdleTimer);audioIdleTimer=0;
  if(!engine.ctx||audioVisualActive()||engine.pendingTransition)return;
  audioIdleTimer=setTimeout(()=>{
    audioIdleTimer=0;
    if(engine.ctx&&!audioVisualActive()&&!engine.pendingTransition&&engine.ctx.state==='running')engine.ctx.suspend().catch(()=>{});
  },1500);
}
window.addEventListener('waveframe:audio-activity',scheduleAudioIdle);
window.addEventListener('waveframe:audio-graph-ready',scheduleAudioIdle);
function fmtTime(s) {
  if (!isFinite(s)) return '0:00';
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, '0')}`;
}
// No permanent transport polling: native media events and visibility/tab changes
// are sufficient, including paused seeks and switching the crossfade's active slot.
function syncTransportPosition(){
  syncFlyoutProgress();
  if(document.hidden||!document.getElementById('tab-player').classList.contains('active'))return;
  const el=engine.activeEl;
  const valid=!!el&&Number.isFinite(el.duration)&&el.duration>0;
  const time=valid&&Number.isFinite(el.currentTime)?Math.max(0,Math.min(el.currentTime,el.duration)):0;
  const position=String(valid?Math.round(time/el.duration*1000):0);
  const label=`${fmtTime(time)} / ${fmtTime(valid?el.duration:0)}`;
  if(els.seek.value!==position)els.seek.value=position;
  if(els.timeLabel.textContent!==label)els.timeLabel.textContent=label;
}
window.addEventListener('waveframe:tab-selected',syncTransportPosition);
window.addEventListener('waveframe:audio-activity',syncTransportPosition);
document.addEventListener('visibilitychange',syncTransportPosition);
for(const slot of engine.slots){
  for(const event of ['timeupdate','durationchange','loadedmetadata','seeked','emptied']){
    slot.el.addEventListener(event,()=>{if(slot===engine.slots[engine.activeSlot])syncTransportPosition();});
  }
}
syncTransportPosition();
els.seek.addEventListener('input', () => engine.seekTo(parseFloat(els.seek.value) / 1000));

els.btnPlay.addEventListener('click', async () => {
  if (currentTrackIndex === -1 && playlist.length > 0) { playTrackAt(0); return; }
  await engine.togglePlay();
  syncPlayButton();
});
function syncPlayButton() {
  window.dispatchEvent(new Event('waveframe:audio-activity'));
  els.btnPlay.textContent = engine.activeEl.paused ? '▶' : '⏸';
  syncOsNowPlaying();
  syncMiniBar();
  syncMediaSession();
}
function routeMediaCommand(action,value,target){
  const media=currentOsMedia();
  if(target&&(target.owner!==media.owner||target.id!==media.id||target.title!==media.title.slice(0,300)))return;
  if(!media.title&&!media.active&&mixedReady&&['play','playpause','next','prev'].includes(action)){
    const row=currentMixedRows()[0];if(row)void playMixedRow(row,true);
    return;
  }
  if(media.owner==='video'){
    window.WaveframeVideoPlayer?.mediaCommand?.(action,value);
    return;
  }
  if(action==='playpause'||action==='play'){
    if(action==='play'&&!engine.activeEl.paused)return;
    if(currentTrackIndex===-1&&playlist.length)playTrackAt(0);
    else (action==='play'?engine.play():engine.togglePlay()).then(syncPlayButton).catch(()=>{});
  // While a track change is loading, the active element still holds the previous item: never seek it.
  }else if(action==='seek'&&Number.isInteger(value)&&value>=0&&value<=1000&&engine.slots[engine.activeSlot].item===playlist[currentTrackIndex]&&Number.isFinite(engine.activeEl.duration)&&engine.activeEl.duration>0)engine.seekTo(value/1000);
  else if(action==='volume'&&Number.isInteger(value)&&value>=0&&value<=100){els.volume.value=String(value);els.volume.dispatchEvent(new Event('input'));}
  else if(action==='mute')els.btnMute.click();
  else if(action==='pause'){engine.pauseActive();syncPlayButton();}
  else if(action==='next')goNext();
  else if(action==='prev')goPrev();
  else if(action==='stop'){engine.pauseActive();engine.stopAlternateSources();if(Number.isFinite(engine.activeEl.duration)&&engine.activeEl.duration>0)engine.seekTo(0);syncPlayButton();}
}
window.addEventListener('waveframe:video-media-state',()=>{syncOsNowPlaying();syncMediaSession();syncMiniBar();invalidateVisual();});
if ('mediaSession' in navigator) {
  for(const [name,action] of [['play','play'],['pause','pause'],['previoustrack','prev'],['nexttrack','next'],['stop','stop']]){
    try{navigator.mediaSession.setActionHandler(name,()=>routeMediaCommand(action));}catch{}
  }
}
// One history entry per loaded item, based on actually played media
// ranges rather than the seek position. No new timer or audio graph.
const countedPlays=new WeakMap(),autoFadeAttempted=new WeakMap();
engine.slots.forEach((s) => {
  const countListen=(ended=false)=>{
    if(s!==engine.slots[engine.activeSlot]||!s.item||(!ended&&s.el.paused)||s.el.seeking||countedPlays.get(s)===s.item)return;
    const seconds=OpsisPlayHistory.playedSeconds(s.el.played,s.el.duration);
    if(!OpsisPlayHistory.listened(seconds,s.el.duration))return;
    countedPlays.set(s,s.item);notePlay(s.item);
  };
  s.el.addEventListener('emptied',()=>{countedPlays.delete(s);autoFadeAttempted.delete(s);});
  s.el.addEventListener('timeupdate',()=>{countListen();maybeAutoCrossfade(s);});
  s.el.addEventListener('seeked',()=>{
    if(!WaveframeAudio.autoFadeDue(s.el.duration,s.el.currentTime,s.el.playbackRate,engine.crossfadeSeconds))autoFadeAttempted.delete(s);
  });
  s.el.addEventListener('loadedmetadata',()=>{applyMusicResume(s);if(s===engine.slots[engine.activeSlot])requestLoudness(s.item);});
  for(const event of ['playing','pause','seeked'])s.el.addEventListener(event,()=>{if(event==='playing')s.restored=false;saveMusicPosition(s);});
  s.el.addEventListener('timeupdate',()=>{if(!s.el.paused&&Math.abs(s.el.currentTime-(s.savedAt||0))>=15)saveMusicPosition(s);});
  s.el.addEventListener('play', syncPlayButton);
  s.el.addEventListener('playing',()=>{syncPlayButton();if(s===engine.slots[engine.activeSlot])requestLoudness(s.item);});
  s.el.addEventListener('pause', syncPlayButton);
  s.el.addEventListener('ended', () => { countListen(true);syncPlayButton();if (engine.activeSlot === engine.slots.indexOf(s)) onTrackEnded(); });
  s.el.addEventListener('error', () => {
    if (!s.el.src || engine.activeSlot !== engine.slots.indexOf(s)) return;
    // A remembered file that is gone at startup is dropped quietly: nobody asked to play it yet.
    if(s.restored){dropRestoredTrack(s);return;}
    showAlertDialog(t('player.loadErrorTitle'), t('player.loadErrorMsg'));
  });
});
function onTrackEnded() {
  if (sleepWantsStopAtEnd()) return;
  if(engine.pendingTransition?.automatic)return; // existing candidate owns the advance
  advanceMixed('audio',currentTrackIndex,1,mixedMode);
}
// Real loudness (ITU-R BS.1770-4 integrated LUFS with gating, see audiolib.js) instead of a plain RMS estimate:
// quiet classical and loud masters now land on the same perceived level. Result: { gain (linear), lufs }.
function measureLoudness(buffer) {
  const channels = [];
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) channels.push(buffer.getChannelData(ch));
  const lufs = WaveframeAudio.integratedLufs(channels, buffer.sampleRate);
  const gainDb = WaveframeAudio.lufsToGainDb(lufs, -18, 12);
  return { gain: WaveframeAudio.dbToLinear(gainDb), lufs, gainDb };
}
function computeLoudnessGain(buffer) { return measureLoudness(buffer).gain; }
// Keep only the latest requested track waiting for one bounded analysis.
let loudnessBusy=false,loudnessNext=null;
function requestLoudness(item){
  if(!item||engine.activeEl.paused||playlist[currentTrackIndex]!==item||engine.slots[engine.activeSlot].item!==item||!engine.state.normalizationEnabled||typeof item.normGain==='number')return;
  const decision=OpsisFeatureGuide.loudnessEligibility({local:!!(item.file||item.path),size:item.file?.size,duration:engine.activeEl.duration});
  if(decision==='wait')return;
  if(decision!=='ok'){item.normStatus=decision;showLoudnessInfo(item);return;}
  loudnessNext=item;void drainLoudness();
}
async function drainLoudness(){
  if(loudnessBusy)return;loudnessBusy=true;
  try{while(loudnessNext){const item=loudnessNext;loudnessNext=null;
    if(engine.activeEl.paused||playlist[currentTrackIndex]!==item||engine.slots[engine.activeSlot].item!==item||!engine.state.normalizationEnabled||typeof item.normGain==='number')continue;
    const gain=await analyzeLoudness(item);
    if(playlist[currentTrackIndex]===item&&engine.slots[engine.activeSlot].item===item&&engine.state.normalizationEnabled){engine.setNormalizationGain(gain);showLoudnessInfo(item);}
  }}finally{loudnessBusy=false;}
}
async function boundedLoudnessBytes(item){
  const limit=32*1024*1024;
  if(item.file){if(item.file.size>limit)throw Error('size-limit');return item.file.arrayBuffer();}
  if(!item.path||!item.url?.startsWith('file:///'))throw Error('local-only');
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
  let reader;
  try{const response=await fetch(item.url,{signal:controller.signal});
    if(!response.ok||Number(response.headers.get('content-length'))>limit||!response.body)throw Error('read-limit');
    reader=response.body.getReader();const chunks=[];let total=0;
    for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>limit)throw Error('size-limit');chunks.push(value);}
    const bytes=new Uint8Array(total);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.byteLength;}return bytes.buffer;
  }finally{clearTimeout(timer);if(reader)await reader.cancel().catch(()=>{});}
}
// Ten seconds at a time with a pause between blocks, so the interface keeps responding during long tracks.
async function measureTruePeak(buffer) {
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c)), block = 441000, margin = 16;
  let peak = -Infinity;
  for (let from = 0; from < buffer.length; from += block) {
    peak = Math.max(peak, WaveframeAudio.truePeakDb(channels.map((d) => d.subarray(Math.max(0, from - margin), Math.min(d.length, from + block + margin)))));
    await new Promise((resolve) => setTimeout(resolve));
  }
  return peak;
}
async function analyzeLoudness(item) {
  if (typeof item.normGain === 'number') return item.normGain;
  try {
    const arrayBuf = await boundedLoudnessBytes(item);
    // OfflineAudioContext: no audio device / audio thread, and (unlike AudioContext) it never counts against Chromium's
    // limit of live contexts, so loudness analysis of many tracks cannot silently start failing.
    const analysisCtx = new OfflineAudioContext(1, 1, 44100);
    const buffer = await analysisCtx.decodeAudioData(arrayBuf);
    const m = measureLoudness(buffer);
    const peak = await measureTruePeak(buffer);
    const plan=WaveframeAudio.normalizationPlan(m.lufs,peak);
    // Publish the complete result only once both analyses finish, so a
    // concurrent track switch cannot consume an uncapped provisional gain.
    Object.assign(item,{normGain:plan.gain,lufs:m.lufs,normGainDb:plan.gainDb,truePeak:peak,normRequestedDb:plan.requestedDb,normPeakLimited:plan.peakLimited});
    delete item.normStatus;
  } catch {
    item.normGain = 1;item.normStatus='unavailable';
    delete item.lufs;delete item.normGainDb;delete item.truePeak;delete item.normRequestedDb;delete item.normPeakLimited;
  }
  return item.normGain;
}

function maybeAutoCrossfade(slot){
  const el=slot.el,item=slot.item;
  if(slot!==engine.slots[engine.activeSlot]||!item||playlist[currentTrackIndex]!==item||el.paused||el.seeking||el.ended||engine.pendingTransition||engine.pendingLiveStart||engine.transitionTimer!==null||SLEEP_STEPS[sleepStep]==='end'||autoFadeAttempted.get(slot)===item||!(item.file||item.path))return;
  if(!WaveframeAudio.autoFadeDue(el.duration,el.currentTime,el.playbackRate,engine.crossfadeSeconds))return;
  if(mixedMode==='shuffle'||mixedMode==='file')return;
  const mixed=mixedTarget('audio',currentTrackIndex,1,mixedMode);
  if(!mixed||mixed.kind!=='audio')return;
  const index=mixed.index,next=playlist[index];
  if(index<0||!next||next===item||!(next.file||next.path))return;
  autoFadeAttempted.set(slot,item);
  playTrackAt(index,{automaticFrom:slot});
}
function playTrackAt(index,{automaticFrom=null}={}) {
  if (index < 0 || index >= playlist.length) return;
  if(!automaticFrom){
    ++mixedEpoch;
    const prior=mixedAudioState();
    if(prior?.owner==='video'){engine.setVolume(prior.volume/100);engine.setMuted(prior.muted);els.volume.value=String(prior.volume);els.btnMute.textContent=prior.muted?'🔇':'🔊';els.btnMute.classList.toggle('active',prior.muted);}
  }
  const item = playlist[index],previous=automaticFrom?.item;
  return engine.runAfterVideoPark(()=>{
  const leaving=engine.slots[engine.activeSlot],left=leaving.item,fresh=left!==item||!!leaving.restored;
  saveMusicPosition(leaving);
  if(left&&left!==item)writeMusicResume(WaveframeVp.musicResumeLeave(readMusicResume(),left.path,leaving.el.duration*1000));
  const resumeAt=fresh&&item.path?(readMusicResume().positions[item.path]||0)/1000:0;
  // Keep the displayed/current item aligned with the actual active slot
  // during automatic overlap preparation, not the unconfirmed candidate.
  if(!automaticFrom)currentTrackIndex = playlist.indexOf(item);
  if(item.path&&!musicArtCache.has(item)&&!noArtwork.has(item))void enrichTrackMetadata(item,true);
  engine.switchTrack((slotIndex) => {
    const slot=engine.slots[slotIndex],old=slot.objectUrl;
    slot.el.pause();
    slot.restored=false;slot.resumeAt=resumeAt;slot.savedAt=0;
    slot.objectUrl=item.file?URL.createObjectURL(item.file):null;
    slot.el.src=slot.objectUrl||item.url;
    slot.el.load();
    if(old)URL.revokeObjectURL(old);
    slot.item=item;slot.name=item.name;
  },(slot,ok,reason)=>{
    // On failed or cancelled crossfade keep the previous active track.
    const selected=ok?item:slot.item;
    currentTrackIndex=playlist.indexOf(selected);
    engine.setNormalizationGain(typeof selected?.normGain==='number'?selected.normGain:1);
    showLoudnessInfo(selected);
    if(selected&&ok)requestLoudness(selected);
    updateTrackNameUi();syncPlayButton();renderPlaylist();
    // Explicit pause/seek/removal/sleep cancellation must never restart
    // playback from inside the cancellation callback. If the candidate
    // actually failed at EOF, retry that same item once via direct playback.
    if(automaticFrom&&!ok&&reason!=='cancelled'&&slot.el.ended){
      if(sleepWantsStopAtEnd())return;
      const retry=playlist.indexOf(item);
      if(retry>=0)playTrackAt(retry);else onTrackEnded();
    }
  },{automatic:!!automaticFrom});
  },()=>playlist.includes(item)&&(!automaticFrom||(engine.slots[engine.activeSlot]===automaticFrom&&automaticFrom.item===previous&&!automaticFrom.el.paused&&!automaticFrom.el.seeking&&SLEEP_STEPS[sleepStep]!=='end')));
}
function showLoudnessInfo(item) {
  const el = document.getElementById('loudnessInfo');
  if (!el) return;
  if(item?.normStatus){el.textContent=t('enh.lufsSkipped');return;}
  if (!item || !Number.isFinite(item.lufs)) { el.textContent = t('enhance.loudnessNone'); return; }
  const sign = item.normGainDb > 0 ? '+' : '';
  el.textContent = t('enhance.loudnessInfo').replace('{lufs}', item.lufs.toFixed(1)).replace('{gain}', sign + item.normGainDb.toFixed(1))
    + (Number.isFinite(item.truePeak) ? ' · ' + item.truePeak.toFixed(1) + ' dBTP' : '')
    + (item.normPeakLimited?' · '+t('enh.peakLimited'):'');
}
function goNext(){navigateCommonQueue('audio',currentTrackIndex,1);}
function goPrev(){navigateCommonQueue('audio',currentTrackIndex,-1);}
els.btnNext.addEventListener('click', goNext);
els.btnPrev.addEventListener('click', goPrev);
els.btnShuffle.addEventListener('click',()=>setMixedMode(mixedMode==='shuffle'?'off':'shuffle'));
els.btnRepeat.addEventListener('click',()=>setMixedMode(mixedMode==='list'?'off':'list'));
els.btnMute.addEventListener('click', () => {
  const m = !engine.state.muted;
  engine.setMuted(m);
  els.btnMute.classList.toggle('active', m);
  els.btnMute.textContent = m ? '🔇' : '🔊';
  syncFlyoutProgress();
});
els.volume.addEventListener('input', () => {engine.setVolume(parseInt(els.volume.value, 10) / 100);syncFlyoutProgress();});

/* ---- sleep timer: Off -> 15 -> 30 -> 45 -> 60 -> 90 min -> end of track -> Off. Fades the volume out over the last 10 s ---- */
const SLEEP_STEPS = [0, 15, 30, 45, 60, 90, 'end'];
let sleepStep = 0, sleepEndAt = 0, sleepTick = null, customSleepMinutes = null;
const sleepChoice = () => customSleepMinutes ?? SLEEP_STEPS[sleepStep];
function sleepLabel() {
  const s = sleepChoice();
  if (s === 0) return t('player.sleepOff');
  if (s === 'end') return t('player.sleepEnd');
  return t('player.sleepOn').replace('{n}', String(s));
}
function refreshSleepButton() {
  const btn = document.getElementById('btnSleep');
  if (!btn) return;
  const s = sleepChoice();
  btn.classList.toggle('active', s !== 0);
  btn.title = btn.ariaLabel = sleepLabel();
  if (s === 0) btn.textContent = '⏾';
  else if (s === 'end') btn.textContent = '⏾ ⏭';
  else btn.textContent = `⏾ ${Math.max(1, Math.ceil((sleepEndAt - Date.now()) / 60000))}'`;
}
function stopSleepTick() { if (sleepTick) { clearInterval(sleepTick); sleepTick = null; } engine.setSleepFactor(1); }
function fireSleep() {
  stopSleepTick(); sleepStep = 0; customSleepMinutes = null;
  engine.pauseActive();engine.stopAlternateSources();
  engine.setSleepFactor(1);            // restore the user's volume for the next time they press play
  refreshSleepButton(); syncPlayButton();
}
function setSleepStep(step, custom = null) {
  sleepStep = step; customSleepMinutes = custom; stopSleepTick();
  const s = sleepChoice();
  if(s==='end'&&engine.pendingTransition?.automatic){
    engine.cancelCrossfade(true);
    if(engine.activeEl.ended){fireSleep();return;}
  }
  if (typeof s === 'number' && s > 0) {
    sleepEndAt = Date.now() + s * 60000;
    sleepTick = setInterval(() => {
      const left = sleepEndAt - Date.now();
      engine.setSleepFactor(WaveframeAudio.sleepFadeGain(left));
      if (left <= 0) fireSleep(); else refreshSleepButton();
    }, 1000);
  }
  refreshSleepButton();
}
document.getElementById('btnSleep').addEventListener('click', () => setSleepStep(customSleepMinutes!==null?0:(sleepStep + 1) % SLEEP_STEPS.length));
document.getElementById('btnSleepCustom').addEventListener('click', async()=>{
  const prior=sleepChoice(),end=sleepEndAt;
  const value=await showInputDialog(t('vpm.sleepPrompt'),typeof prior==='number'?String(prior):'0');
  if(value==null||sleepChoice()!==prior||sleepEndAt!==end)return;
  const minutes=WaveframeVp.videoSleepMinutes(value);
  if(minutes===null){await showAlertDialog(t('player.sleep'),t('vpm.invalidMinutes'));return;}
  setSleepStep(0,minutes||null);
});
document.addEventListener('waveframe:language-changed', refreshSleepButton);
// "end of track": the existing ended handler asks us whether to stop instead of advancing
function sleepWantsStopAtEnd() { if (SLEEP_STEPS[sleepStep] === 'end') { fireSleep(); return true; } return false; }

/* ---- export the current EQ for Opsis / Equalizer APO (.txt) ---- */
function downloadText(filename, text) {
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
document.getElementById('btnExportApo').addEventListener('click', () => {
  const item = playlist[currentTrackIndex];
  const name = 'Waveframe EQ' + (item && item.name ? ' - ' + item.name : '');
  const txt = WaveframeAudio.toEqualizerApo({ bands: [...engine.state.eqBands], bassBoost: engine.state.bassBoost }, name);
  downloadText('waveframe-eq.txt', txt);
  showAlertDialog(t('enhance.exportApo'), t('enhance.exportedApo'));
});

/* ---- in-app keyboard shortcuts ---- */
window.addEventListener('keydown', (e) => {
  const bindings=readMediaShortcuts();
  const intent=OpsisFeatureGuide.mediaShortcutIntent(e,mediaShortcutTab(),'player',!!document.querySelector('.tutorial-overlay.open,dialog[open]'),bindings);
  if(intent==='ignore')return;
  e.preventDefault();
  if(intent==='suppress')return;
  switch (OpsisFeatureGuide.mediaShortcutKey(e,'player',bindings)) {
    case ' ':
      e.preventDefault();
      routeMediaCommand('playpause');
      break;
    case 'ArrowRight':
      if (engine.activeEl.duration) engine.activeEl.currentTime = Math.min(engine.activeEl.duration, engine.activeEl.currentTime + 5);
      break;
    case 'ArrowLeft':
      if (engine.activeEl.duration) engine.activeEl.currentTime = Math.max(0, engine.activeEl.currentTime - 5);
      break;
    case 'ArrowUp':
      e.preventDefault();
      els.volume.value = String(Math.min(100, parseInt(els.volume.value, 10) + 5));
      els.volume.dispatchEvent(new Event('input'));
      break;
    case 'ArrowDown':
      e.preventDefault();
      els.volume.value = String(Math.max(0, parseInt(els.volume.value, 10) - 5));
      els.volume.dispatchEvent(new Event('input'));
      break;
    case 'm': case 'M':
      els.btnMute.click();
      break;
    case 'n': case 'N':
      routeMediaCommand('next');
      break;
    case 'p': case 'P':
      routeMediaCommand('prev');
      break;
    default:
      break;
  }
});
engine.setVolume(0.8);

/* ---- sources ---- */
// Common local file entry: one picker and routing contract, preserving the
// existing queues until the mixed-queue migration is ready.
let mediaOpenEpoch=0,mediaPickerBusy=false;
const MIXED_KEY='waveframe.mixedQueueOrder',VIDEO_QUEUE_KEY='waveframe.video.queue';
let mixedBoot=null;
const mixedAudioIds=new WeakMap();
let mixedVideoIds=[];
function newMixedId(){
  return Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
}
function mixedAudioIdentity(item){
  if(!mixedAudioIds.has(item))mixedAudioIds.set(item,newMixedId());
  return mixedAudioIds.get(item);
}
function mixedVideoIdentity(count){
  mixedVideoIds.length=count;
  for(let i=0;i<count;i++)if(!WaveframeVp.validMixedId(mixedVideoIds[i]))mixedVideoIds[i]=newMixedId();
  return mixedVideoIds;
}
function mixedVideoReorder(indices,count){
  const result=WaveframeVp.queuePermutation(mixedVideoIdentity(count),-1,indices);
  if(!result)return false;
  mixedVideoIds=result.items;return true;
}
function readMixedBoot(){
  try{
    const saved=JSON.parse(localStorage.getItem(MIXED_KEY)||'null');
    const projection=WaveframeVp.mixedProjection(saved);
    if(projection)return projection;
    if(saved?.version===1&&Array.isArray(saved.order)&&saved.order.length<=100000)return {order:saved.order.filter(k=>k==='audio'||k==='video'),mode:saved.mode};
  }catch{}
  return null;
}
function initialVideoSources(){
  if(mixedBoot?.video)return mixedBoot.video.slice();
  try{const rows=JSON.parse(localStorage.getItem(VIDEO_QUEUE_KEY)||'[]');return Array.isArray(rows)?rows.filter(WaveframeVp.playable).slice(0,WaveframeVp.LIMITS.playlist):[];}catch{return [];}
}
function videoSources(){
  const snapshot=window.WaveframeVideoPlayer?.queueSnapshot();
  return snapshot?.built?snapshot.items:initialVideoSources();
}
function persistMixedQueue(rows){
  if(!mixedReady||mixedBatch||![MIXED_KEY,PLAYLIST_KEY,VIDEO_QUEUE_KEY].every(WaveframeBackup.canPersist))return false;
  const status=document.getElementById('mixedQueueSaveStatus');
  try{
    const snapshot=WaveframeVp.mixedSnapshot(rows,mixedMode);
    if(!snapshot)throw Error('invalid source');
    const value=JSON.stringify(snapshot);
    if(value.length>=5*1024*1024)throw Error('queue size');
    // Commit the complete new state first. A quota error leaves the previous
    // canonical value intact. Only then refresh rollback/old-version mirrors.
    if(localStorage.getItem(MIXED_KEY)!==value)localStorage.setItem(MIXED_KEY,value);
    const projection=WaveframeVp.mixedProjection(snapshot);
    mixedBoot=projection;
    try{
      for(const [key,data] of [[PLAYLIST_KEY,projection.audio],[VIDEO_QUEUE_KEY,projection.video]]){
        const encoded=JSON.stringify(data);if(localStorage.getItem(key)!==encoded)localStorage.setItem(key,encoded);
      }
    }catch{status.textContent=t('mu.queueMirrorFailed');return true;}
    status.textContent='';return true;
  }catch{status.textContent=t('mu.queueNotSaved');return false;}
}
function currentMixedRows(){
  const sources=videoSources(),ids=mixedVideoIdentity(sources.length);
  return WaveframeVp.mixedRows(mixedKinds,playlist,sources).map(row=>({...row,id:row.kind==='audio'?mixedAudioIdentity(row.source):ids[row.index]}));
}
function mixedRowMatches(row){
  if(!row||!WaveframeVp.validMixedId(row.id))return false;
  if(row.kind==='audio')return playlist[row.index]===row.source&&mixedAudioIds.get(row.source)===row.id;
  const sources=videoSources();
  return sources[row.index]===row.source&&mixedVideoIdentity(sources.length)[row.index]===row.id;
}
let mixedRenderRevision=0;
function reorderMixedQueue(mode,from,to,filter='all'){
  if(!mixedReady||mixedBatch)return false;
  const rows=currentMixedRows(),next=WaveframeVp.mixedReorder(rows,mode,from,to,filter);
  if(!next)return false;
  const audioOrder=next.filter(r=>r.kind==='audio').map(r=>r.index),videoOrder=next.filter(r=>r.kind==='video').map(r=>r.index);
  const oldVideo=videoSources(),videoChange=videoOrder.some((v,i)=>v!==i);
  // A cross-kind move needs no video module. Reordering two dormant video
  // occurrences updates the canonical projection, not a decoder.
  if(videoChange&&!WaveframeVp.queuePermutation(oldVideo,-1,videoOrder))return false;
  ++mixedEpoch;mixedBatch=true;
  try{
    if(engine.pendingTransition)engine.cancelCrossfade(true);
    const audio=WaveframeVp.queuePermutation(playlist,currentTrackIndex,audioOrder);
    if(!audio)return false;
    if(videoChange){
      if(window.WaveframeVideoPlayer?.queueSnapshot().built){if(!window.WaveframeVideoPlayer.reorderQueue(videoOrder))return false;}
      else {
        if(!mixedVideoReorder(videoOrder,oldVideo.length))return false;
        mixedBoot={...mixedBoot,video:videoOrder.map(i=>oldVideo[i])};
      }
    }
    playlist=audio.items;currentTrackIndex=audio.selected;mixedKinds=next.map(r=>r.kind);
    renderPlaylist(false);
    return true;
  }finally{mixedBatch=false;syncMixedQueue();}
}
async function removeMixedOccurrence(row,revision){
  if(revision!==mixedRenderRevision||!mixedRowMatches(row))return false;
  if(row.kind==='audio')return removeMusicOccurrence(row.index);
  const epoch=++mixedEpoch;
  if(!window.WaveframeVideoPlayer?.queueSnapshot().built){
    // No decoder load just to edit a stored queue.
    const sources=videoSources();
    if(sources[row.index]!==row.source)return false;
    mixedRemove('video',row.index);sources.splice(row.index,1);mixedBoot={...mixedBoot,video:sources};syncMixedQueue();return true;
  }
  if(epoch!==mixedEpoch||videoSources()[row.index]!==row.source)return false;
  return window.WaveframeVideoPlayer.removeQueueIndex(row.index);
}
function syncMixedQueue(renderOnly=false){
  if(!mixedReady||mixedBatch)return;
  const rows=currentMixedRows();
  homeQueueCounts={audio:rows.filter(r=>r.kind==='audio').length,video:rows.filter(r=>r.kind==='video').length};
  if(renderOnly!==true){mixedKinds=rows.map(r=>r.kind);persistMixedQueue(rows);}
  const panel=document.getElementById('mixedQueuePanel'),ul=document.getElementById('mixedQueueRows');
  const filter=document.getElementById('mixedQueueFilter').value;
  const visible=rows.map((row,position)=>({row,position})).filter(x=>filter==='all'||x.row.kind===filter);
  document.getElementById('mixedQueueCount').textContent=filter==='all'?'('+rows.length+')':'('+visible.length+' / '+rows.length+')';syncCommonTransport();
  const revision=++mixedRenderRevision;
  if(!panel.open){ul.replaceChildren();return;}
  ul.replaceChildren();
  const owner=currentOsMedia().owner,selected=window.WaveframeVideoPlayer?.queueSnapshot()?.selected;
  let dragFrom=-1;
  for(const [visibleIndex,{position,row}] of visible.entries()){
    const li=document.createElement('li'),b=document.createElement('button');li.dataset.queueId=row.id;b.type='button';b.className='vp-name';
    const title=row.kind==='audio'?row.source.name:WaveframeVp.titleOf(row.source);
    b.textContent=(row.kind==='audio'?'♫ ':'▶ ')+title;
    b.addEventListener('click',()=>{if(revision===mixedRenderRevision)void playMixedRow(row,true);});
    const move=to=>{const target=visible[to];if(!target||revision!==mixedRenderRevision||!reorderMixedQueue('move',position,target.position,filter))return;ul.querySelector('[data-queue-id="'+row.id+'"] .vp-name')?.focus();};
    b.draggable=true;b.setAttribute('aria-keyshortcuts','Alt+ArrowUp Alt+ArrowDown');
    b.addEventListener('dragstart',e=>{dragFrom=position;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain','opsis-mixed-row');});
    b.addEventListener('dragend',()=>{dragFrom=-1;});
    li.addEventListener('dragover',e=>{if(dragFrom>=0){e.preventDefault();e.dataTransfer.dropEffect='move';}});
    li.addEventListener('drop',e=>{if(dragFrom<0)return;e.preventDefault();e.stopPropagation();const from=dragFrom;dragFrom=-1;if(revision===mixedRenderRevision)reorderMixedQueue('move',from,position,filter);});
    b.addEventListener('keydown',e=>{if(!e.altKey||!['ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();e.stopPropagation();move(visibleIndex+(e.key==='ArrowUp'?-1:1));});
    const up=document.createElement('button'),down=document.createElement('button'),remove=document.createElement('button');
    for(const [button,symbol,label,fn] of [[up,'↑','vp.moveUp',()=>move(visibleIndex-1)],[down,'↓','vp.moveDown',()=>move(visibleIndex+1)],[remove,'✕','vp.remove',()=>void removeMixedOccurrence(row,revision)]]){button.type='button';button.className='vp-x';button.textContent=symbol;button.setAttribute('aria-label',t(label));button.title=t(label);button.addEventListener('click',fn);}
    up.disabled=visibleIndex===0;down.disabled=visibleIndex===visible.length-1;
    if((row.kind==='audio'&&owner==='audio'&&row.index===currentTrackIndex)||(row.kind==='video'&&owner==='video'&&row.index===selected))li.classList.add('current');
    li.append(b,up,down,remove);ul.append(li);
  }
}
function setMixedMode(mode,persist=true){
  if(!['off','list','file','shuffle'].includes(mode))return;
  if(mode!==mixedMode){
    if(engine.pendingTransition?.automatic)engine.cancelCrossfade(true);
    autoFadeAttempted.delete(engine.slots[engine.activeSlot]);
  }
  mixedMode=mode;
  els.btnShuffle.classList.toggle('active',mode==='shuffle');els.btnRepeat.classList.toggle('active',mode==='list');
  document.getElementById('mixedQueueMode').value=mode;document.getElementById('vpRepeat').value=mode;
  if(persist)syncMixedQueue();
}
function initMixedQueue(){
  if(mixedBoot)mixedKinds=mixedBoot.order;
  let mode=mixedBoot?.mode;
  if(!mode)try{mode=JSON.parse(localStorage.getItem('waveframe.video.repeat')||'"off"');}catch{}
  setMixedMode(mode||'off',false);mixedReady=true;syncMixedQueue();fillCommonSavedLists();
}
function mixedAudioState(){
  const media=currentOsMedia();
  const p=media.owner==='video'?window.WaveframeVideoPlayer?.mediaProgress():{volume:engine.state.volume*100,muted:engine.state.muted};
  return p&&Number.isFinite(p.volume)?{owner:media.owner,volume:Math.max(0,Math.min(100,Math.round(p.volume))),muted:p.muted===true}:null;
}
function homeLabels(){return OpsisFeatureGuide.homeUi(WaveframeBackup.readPreference(localStorage,'waveframe.lang','el'));}
function syncHomeLabels(){
 const labels=homeLabels(),lang=WaveframeBackup.readPreference(localStorage,'waveframe.lang','el');
 for(const [id,key] of [['homeRailLabel','title'],['homeNowTitle','now'],['homeQueueTitle','queue'],['homeOpenPlayback','open'],['homeWorkspacesTitle','workspaces']])document.getElementById(id).textContent=labels[key];
 document.getElementById('homeSubtitleLabel').textContent=OpsisFeatureGuide.subtitleCenterUi(lang).title;
}
function syncHomeDashboard(){
 if(!mixedReady||document.hidden||!document.getElementById('tab-home').classList.contains('active'))return;
 const media=currentOsMedia(),el=engine.activeEl,progress=media.owner==='video'?window.WaveframeVideoPlayer?.mediaProgress():{
  duration:engine.slots[engine.activeSlot].item===playlist[currentTrackIndex]?el.duration:0,position:el.currentTime
 };
 const view=OpsisFeatureGuide.homeMediaModel(media,progress),labels=homeLabels();
 const write=(id,value)=>{const node=document.getElementById(id);if(node.textContent!==value)node.textContent=value;};
 write('homeMediaTitle',view.title||(view.live?labels.live:labels.empty));write('homeMediaMeta',[view.artist,view.album].filter(Boolean).join(' · '));
 write('homeMediaState',view.live?labels.live:view.title?(view.playing?labels.playing:labels.paused):'');
 write('homeMediaTime',WaveframeVp.displayTime(view.position,view.duration,false));
 const bar=document.getElementById('homeMediaProgress');if(bar.value!==view.percent)bar.value=view.percent;
 const art=document.getElementById('homeArtImage'),symbol=document.getElementById('homeArtSymbol');
 if(view.picture){if(art.getAttribute('src')!==view.picture)art.src=view.picture;}
 else if(art.hasAttribute('src'))art.removeAttribute('src');
 art.hidden=!view.picture;symbol.hidden=!!view.picture;const icon=view.owner==='video'?'▶':'♫';if(symbol.textContent!==icon)symbol.textContent=icon;
 const play=document.getElementById('homePlayPause');play.disabled=!view.title||view.live;play.textContent=view.playing?'⏸':'▶';play.setAttribute('aria-label',t(view.playing?'vp.pause':'vp.play'));
 write('homeAudioCount',String(homeQueueCounts.audio));write('homeVideoCount',String(homeQueueCounts.video));
}
for(const button of document.querySelectorAll('[data-home-tab]'))button.addEventListener('click',()=>showTab(button.dataset.homeTab));
document.getElementById('homeOpenPlayback').addEventListener('click',()=>{
 const media=currentOsMedia();showTab(media.title?(media.owner==='video'?'video':'player'):lastMediaMode);
});
document.getElementById('homePlayPause').addEventListener('click',()=>{
 const media=currentOsMedia();if(media.title&&!media.active)routeMediaCommand('playpause',undefined,{owner:media.owner,id:media.id,title:media.title.slice(0,300)});
});
document.addEventListener('waveframe:language-changed',()=>{syncHomeLabels();syncHomeDashboard();});
document.addEventListener('visibilitychange',syncHomeDashboard);
syncHomeLabels();
(function mountMediaCatalog(){
 const $=id=>document.getElementById('homeCatalog'+id),key='waveframe.mediaCatalog';
 let snapshot=null,attached=false,watching=false,busy=false,revision=0,page=0,error=false,localBusy=false,lastSaved=null,sequence=-1,rootEpoch=0,watchFailed=false,folderSignature=null;
 const musicSync=OpsisFeatureGuide.createCatalogMusicSync({
  open:(rev,relative)=>window.waveframe.catalogOpen(rev,relative),
  append:paths=>appendMusicFolderPaths(paths).added,
  refresh:paths=>refreshWatchedMusicPaths(paths),
  onChange:()=>renderMusicSync()
 });
 function renderMusicSync(){
  const l=OpsisFeatureGuide.catalogMusicUi(document.documentElement.lang),s=musicSync.status();
  $('MusicLabel').textContent=l.title;$('MusicHint').textContent=l.hint;$('MusicSync').checked=s.enabled;
  $('MusicSync').disabled=!s.enabled&&(!attached||!watching||busy||localBusy||!snapshot?.complete||s.limited);
  $('MusicStatus').textContent=s.waiting?l.waiting:s.enabled||s.added||s.failed||s.limited?l.counts.replace('{n}',s.added).replace('{p}',s.pending)+(s.failed||s.limited?' · '+l.partial:''):'';
 }
 // A cache is display-only, and malformed or unsafe rows never become visible.
 function clearCache(){
  snapshot=null;lastSaved=null;page=0;folderSignature=null;$('Folder').value='';$('Sort').value='path';$('Collection').value='all';
  if(!WaveframeBackup.remove(localStorage,key)){error=true;return false;}return true;
 }
 try{const raw=localStorage.getItem(key);if(raw!==null){const cached=JSON.parse(raw);if(OpsisFeatureGuide.validCatalogSnapshot(cached)){snapshot=cached;lastSaved=raw;}else clearCache();}}catch{clearCache();}
 function rowDetails(row){
  const lang=document.documentElement.lang||'en',units=[[1e12,'terabyte'],[1e9,'gigabyte'],[1e6,'megabyte'],[1e3,'kilobyte'],[1,'byte']];
  const [divisor,unit]=units.find(([n])=>row.size>=n)||units.at(-1);
  const size=new Intl.NumberFormat(lang,{style:'unit',unit,unitDisplay:'short',maximumFractionDigits:1}).format(row.size/divisor);
  const date=new Date(row.modified);
  return size+(Number.isFinite(date.getTime())?' · '+new Intl.DateTimeFormat(lang,{dateStyle:'medium',timeStyle:'short'}).format(date):'');
 }
 function render(){
  const l=OpsisFeatureGuide.catalogUi(document.documentElement.lang),browse=OpsisFeatureGuide.catalogBrowseUi(document.documentElement.lang);
  $('FolderLabel').textContent=browse.folder;$('SortLabel').textContent=browse.sort;
  const collections=OpsisFeatureGuide.catalogCollectionUi(document.documentElement.lang);$('CollectionLabel').textContent=collections.title;
  for(const [id,k] of [['CollectionAll','all'],['CollectionWeek','week'],['CollectionMonth','month'],['CollectionLarge','large']])$(id).textContent=collections[k];
  $('Collection').disabled=!snapshot?.rows.length;
  for(const [id,k] of [['SortPath','pathOrder'],['SortRecent','recent'],['SortLargest','largest']])$(id).textContent=browse[k];
  const folders=OpsisFeatureGuide.catalogFolders(snapshot),signature=JSON.stringify([browse.allFolders,browse.rootFolder,folders]);
  if(signature!==folderSignature){const previous=$('Folder').value;$('Folder').replaceChildren(new Option(browse.allFolders,''),...folders.map(f=>new Option(f==='.'?browse.rootFolder:f,f)));$('Folder').value=folders.includes(previous)?previous:'';if($('Folder').value!==previous)page=0;folderSignature=signature;}
  $('Folder').disabled=!folders.length;$('Sort').disabled=!snapshot?.rows.length;
  for(const [id,k] of [['Title','title'],['Pick','pick'],['Refresh','refresh'],['WatchLabel','watch'],['Clear','clear'],['QueryLabel','query'],['All','all']])$(id).textContent=l[k];
  $('Kind').setAttribute('aria-label',l.kind);$('Prev').setAttribute('aria-label',t('vp.moveUp'));$('Next').setAttribute('aria-label',t('vp.moveDown'));
  const locked=busy||localBusy;$('Pick').disabled=locked;$('Refresh').disabled=locked||!attached;$('Clear').disabled=locked||!snapshot;
  $('Watch').checked=watching;$('Watch').disabled=locked||!attached;
  renderMusicSync();
  const rows=snapshot?.rows||[];
  for(const [id,k] of [['Audio','audio'],['Video','video'],['Photo','photo']])$(id).textContent=String(rows.filter(r=>r.kind===k).length);
  const summary=locked?l.scanning:!snapshot?l.empty:!attached?l.cached:snapshot.root+' · '+new Date(snapshot.checked).toLocaleString(document.documentElement.lang)+(snapshot.complete?'':' · '+l.partial)+(snapshot.delta?' · +'+snapshot.delta.added+' / ~'+snapshot.delta.changed+' / −'+(snapshot.delta.removed??'—'):'');
  $('Status').textContent=summary+(watchFailed?' · '+l.watch+': '+l.error:error?' · '+l.error:'');
  $('Status').classList.toggle('catalog-warning',error||watchFailed||snapshot?.complete===false);
  const view=OpsisFeatureGuide.catalogPage(snapshot,$('Query').value,$('Kind').value,page,{folder:$('Folder').value,order:$('Sort').value,collection:$('Collection').value});page=view.index;
  $('Empty').hidden=!snapshot||view.total!==0;$('Empty').textContent=browse.empty;
  $('Page').textContent=(page+1)+' / '+view.pages+' · '+view.total;$('Prev').disabled=page===0;$('Next').disabled=page+1>=view.pages;
  const container=$('Rows'),prior=document.activeElement?.dataset?.catalogRow;
  container.setAttribute('aria-busy',String(locked));
  container.replaceChildren();
  for(const row of view.rows){
   const li=document.createElement('li'),b=document.createElement('button'),symbol=document.createElement('span'),text=document.createElement('span'),label=document.createElement('span'),meta=document.createElement('small');
   b.type='button';b.className='small-btn';b.dataset.catalogRow=row.relative;b.disabled=locked||!attached;symbol.textContent={audio:'♫',video:'▶',photo:'▧'}[row.kind];symbol.setAttribute('aria-hidden','true');text.className='catalog-row-text';label.textContent=row.relative;meta.className='catalog-row-meta';meta.textContent=rowDetails(row);text.append(label,meta);b.append(symbol,text);li.append(b);container.append(li);
   b.addEventListener('click',async()=>{if(b.disabled)return;localBusy=true;error=false;render();try{const selected=await window.waveframe.catalogOpen(revision,row.relative);if(!selected||selected.kind!==row.kind){error=true;return;}if(selected.kind==='photo'){showTab('photo');await loadPhoto();await window.WaveframePhotoUi.open(selected.path);}else await openSelectedMedia([selected.path],{probe:true});}catch{error=true;}finally{localBusy=false;render();}});
  }
  if(prior){const next=[...container.querySelectorAll('button')].find(x=>x.dataset.catalogRow===prior);if(next&&!next.disabled)next.focus({preventScroll:true});}
 }
 function receive(state){
  if(!state?.ok||!Number.isSafeInteger(state.sequence)||state.sequence<=sequence||!Number.isSafeInteger(state.rootEpoch)||state.rootEpoch<rootEpoch||!Number.isSafeInteger(state.revision)||state.revision<revision)return;
  const changedRoot=state.rootEpoch>rootEpoch,reset=changedRoot&&!state.attached;
  if(changedRoot){$('Folder').value='';$('Collection').value='all';page=0;}
  sequence=state.sequence;rootEpoch=state.rootEpoch;revision=state.revision;
  const valid=OpsisFeatureGuide.validCatalogSnapshot(state.snapshot);
  attached=state.attached===true&&valid;watching=attached&&state.watching===true;busy=state.busy===true;watchFailed=state.watchFailed===true;
  if(reset)clearCache();
  else if(valid){
   snapshot=state.snapshot;const raw=JSON.stringify(snapshot);
   if(lastSaved!==raw){if(WaveframeBackup.persist(localStorage,key,raw))lastSaved=raw;else error=true;}
  }else if(state.attached)error=true;
  // Never authorize displayed cached rows or auto-add music from an invalid snapshot.
  musicSync.receive(attached?state:{...state,attached:false,watching:false,snapshot:null});render();
 }
 async function action(fn,clear=false){
  if(localBusy||busy)return;localBusy=true;error=false;render();
  try{const r=await fn();if(r===false||r?.ok===false)error=true;else if(clear&&r===true){clearCache();} }
  catch{error=true;}finally{localBusy=false;render();}
 }
 $('Pick').addEventListener('click',()=>void action(()=>window.waveframe.catalogPick()));
 $('Refresh').addEventListener('click',()=>void action(()=>window.waveframe.catalogRefresh()));
 $('Watch').addEventListener('change',()=>{const on=$('Watch').checked;if(!on)musicSync.setEnabled(false);void action(()=>window.waveframe.catalogWatch(on));});
 $('MusicSync').addEventListener('change',()=>{musicSync.setEnabled($('MusicSync').checked);renderMusicSync();});
 $('Clear').addEventListener('click',()=>void action(()=>window.waveframe.catalogClear(),true));
 for(const id of ['Query','Kind','Folder','Sort','Collection'])$(id).addEventListener(id==='Query'?'input':'change',()=>{page=0;render();});
 $('Prev').addEventListener('click',()=>{page--;render();});$('Next').addEventListener('click',()=>{page++;render();});
 window.waveframe.onCatalogState(receive);window.waveframe.catalogState().then(receive).catch(()=>{error=true;render();});
 document.addEventListener('waveframe:language-changed',render);render();
})();
function syncCommonTransport(){
  if(!mixedReady)return;
  syncCommonStage();syncHomeDashboard();
  const panel=document.getElementById('mixedTransport'),visible=['player','video'].includes(document.querySelector('.tab-btn.active')?.dataset.tab);
  if(panel.hidden===visible)panel.hidden=!visible;
  if(document.body.classList.contains('mixed-session')!==visible)document.body.classList.toggle('mixed-session',visible);
  if(!visible){syncVideoQuickTools();return;}
  const m=currentOsMedia(),p=m.owner==='video'?window.WaveframeVideoPlayer?.mediaProgress():{
    duration:engine.slots[engine.activeSlot].item===playlist[currentTrackIndex]?engine.activeEl.duration:0,position:engine.activeEl.currentTime,volume:engine.state.volume*100,muted:engine.state.muted};
  const seek=document.getElementById('mixedSeek'),vol=document.getElementById('mixedVolume'),play=document.getElementById('mixedQueuePlay'),mute=document.getElementById('mixedMute');
  const duration=Number.isFinite(p?.duration)&&p.duration>0?p.duration:0,position=duration&&Number.isFinite(p?.position)?Math.max(0,Math.min(duration,p.position)):0;
  seek.disabled=!duration;if(document.activeElement!==seek)seek.value=String(duration?Math.round(position/duration*1000):0);
  vol.disabled=!p||!Number.isFinite(p.volume);if(document.activeElement!==vol)vol.value=String(Number.isFinite(p?.volume)?Math.round(p.volume):0);
  const videoView=document.querySelector('.tab-btn.active')?.dataset.tab==='video';
  const title=m.title||t(videoView?'vp.noVideo':'player.noTrack'),time=WaveframeVp.displayTime(position,p?.duration,m.owner==='video'&&p?.remaining===true);
  const name=document.getElementById('mixedNow'),clock=document.getElementById('mixedTime');
  if(name.textContent!==title)name.textContent=title;if(clock.textContent!==time)clock.textContent=time;
  // One "now playing" block, as in other players: cover and artist sit with the title above the full-width bar.
  const sub=m.owner==='audio'?[m.artist,m.album].filter(Boolean).join(' — '):'',picture=m.owner==='audio'&&String(m.picture||'').startsWith('data:image/')?m.picture:'';
  const subLine=document.getElementById('mixedSub'),art=document.getElementById('mixedArt'),image=document.getElementById('mixedArtImg'),icon=document.getElementById('mixedArtIcon');
  if(subLine.textContent!==sub)subLine.textContent=sub;
  if(picture){if(image.getAttribute('src')!==picture)image.src=picture;}else if(image.hasAttribute('src'))image.removeAttribute('src');
  art.classList.toggle('has-art',!!picture);const mark=m.owner==='video'||(!m.title&&videoView)?'🎬':'🎵';if(icon.textContent!==mark)icon.textContent=mark;
  const symbol=m.playing?'⏸':'▶',muted=p?.muted===true||p?.volume===0,volumeIcon=muted?'🔇':'🔊';
  if(play.textContent!==symbol)play.textContent=symbol;if(mute.textContent!==volumeIcon)mute.textContent=volumeIcon;
  play.setAttribute('aria-label',t(m.playing?'vp.pause':'vp.play'));mute.setAttribute('aria-label',t(muted?'vp.unmute':'vp.mute'));mute.setAttribute('aria-pressed',String(muted));
  syncCommonExtras();
}
// Subtitles, speed and full screen for video, the sleep timer for music: mirrors of the existing controls, no second owner.
function mirrorSelect(from,to){
  const source=document.getElementById(from),copy=document.getElementById(to);
  const signature=source?[...source.options].map(o=>o.value+'\u0001'+o.textContent+'\u0001'+o.disabled).join('\u0002'):'';
  if(copy.dataset.signature!==signature){copy.dataset.signature=signature;copy.replaceChildren(...[...(source?.options||[])].map(o=>{const n=new Option(o.textContent,o.value);n.disabled=o.disabled;return n;}));}
  if(source&&document.activeElement!==copy)copy.value=source.value;
  copy.disabled=!source||source.disabled||!copy.options.length;
}
const quickVideoSelects=[
 ['videoQuickChapter','vpChapterSelect','videoQuickChapterGroup'],
 ['videoQuickAudio','vpNativeAudioTrack','videoQuickAudioGroup'],
 ['videoQuickSub','vpNativeSubtitleTrack','videoQuickSubGroup'],
 ['videoQuickView','vpViewMode',null]
];
const quickVideoGestures=new Map();
let quickVideoChanged=false;
function videoQuickLabels(){return OpsisFeatureGuide.videoToolsUi(WaveframeBackup.readPreference(localStorage,'waveframe.lang','el'));}
function videoQuickContext(source){
 const state=window.WaveframeVideoPlayer?.quickControlState();
 return state?{epoch:state.epoch,ready:state.ready,signature:OpsisFeatureGuide.videoControlSignature(source.options)}:null;
}
function syncVideoQuickTools(){
 const panel=document.getElementById('videoQuickTools'),tab=document.querySelector('.tab-btn.active')?.dataset.tab;
 panel.hidden=tab!=='video';
 if(panel.hidden){quickVideoGestures.clear();quickVideoChanged=false;return;}
 const state=window.WaveframeVideoPlayer?.quickControlState(),labels=videoQuickLabels(),ready=state?.ready===true;
 for(const [id,key] of [['videoQuickTitle','title'],['videoQuickChapterLabel','chapter'],['videoQuickAudioLabel','audio'],['videoQuickSubLabel','subtitle']]){
  const el=document.getElementById(id);if(el.textContent!==labels[key])el.textContent=labels[key];
 }
 const status=document.getElementById('videoQuickState'),text=quickVideoChanged?labels.changed:!ready?labels.inactive:'';
 if(status.textContent!==text)status.textContent=text;
 for(const [copyId,sourceId,groupId] of quickVideoSelects){
  const copy=document.getElementById(copyId),source=document.getElementById(sourceId);
  const hidden=!!groupId&&(!ready||!!source.closest('[hidden]'));
  if(groupId)document.getElementById(groupId).hidden=hidden;
  const signature=OpsisFeatureGuide.videoControlSignature(source.options);
  if(copy.dataset.signature!==signature){
   copy.dataset.signature=signature;
   copy.replaceChildren(...[...source.options].map(o=>{const n=new Option(o.textContent,o.value);n.disabled=o.disabled;n.hidden=o.hidden;return n;}));
  }
  copy.disabled=!ready||hidden||source.disabled||!copy.options.length;
  copy.title=source.title||'';
  if(document.activeElement!==copy||copy.disabled)copy.value=source.value;
 }
 for(const [copy,source,available] of [['videoQuickChapters','vpChapters',ready&&state.local],['videoQuickPip','vpPip',ready],['videoQuickStats','vpPlaybackStats',ready]]){
  const btn=document.getElementById(copy),original=document.getElementById(source);
  btn.disabled=!available||original.disabled;btn.title=original.title||'';
 }
}
for(const [copyId,sourceId] of quickVideoSelects){
 const copy=document.getElementById(copyId),source=document.getElementById(sourceId);
 const capture=()=>{quickVideoChanged=false;syncVideoQuickTools();quickVideoGestures.set(copyId,videoQuickContext(source));};
 copy.addEventListener('focus',capture);copy.addEventListener('pointerdown',capture);
 copy.addEventListener('keydown',e=>{if(['ArrowUp','ArrowDown','Home','End',' ','Enter'].includes(e.key)&&!quickVideoGestures.has(copyId))capture();});
 copy.addEventListener('blur',()=>quickVideoGestures.delete(copyId));
 copy.addEventListener('change',()=>{
  const captured=quickVideoGestures.get(copyId),current=videoQuickContext(source);
  if(copy.disabled||source.disabled||!OpsisFeatureGuide.validVideoControlChange(captured,current,copy.value,source.options)){
   quickVideoChanged=true;copy.value=source.value;quickVideoGestures.delete(copyId);syncVideoQuickTools();return;
  }
  source.value=copy.value;source.dispatchEvent(new Event('change',{bubbles:true}));
  quickVideoGestures.set(copyId,videoQuickContext(source));syncVideoQuickTools();
 });
}
for(const [copyId,sourceId] of [['videoQuickChapters','vpChapters'],['videoQuickPip','vpPip'],['videoQuickStats','vpPlaybackStats']]){
 document.getElementById(copyId).addEventListener('click',()=>{
  syncVideoQuickTools();const copy=document.getElementById(copyId),source=document.getElementById(sourceId);
  if(!copy.disabled&&!source.disabled)source.click();
  syncVideoQuickTools();
 });
}
window.addEventListener('waveframe:video-controls-changed',syncVideoQuickTools);
document.addEventListener('waveframe:language-changed',syncVideoQuickTools);
function syncCommonExtras(){
  const video=document.querySelector('.tab-btn.active')?.dataset.tab==='video';
  for(const el of document.querySelectorAll('.mixed-video-only'))el.hidden=!video;
  const sleep=document.getElementById('mixedSleep'),original=document.getElementById('btnSleep');
  sleep.hidden=video;sleep.textContent=original.textContent;sleep.title=original.title;sleep.setAttribute('aria-label',original.title);sleep.classList.toggle('active',original.classList.contains('active'));
  document.getElementById('mixedSettings').setAttribute('aria-expanded',String(video&&document.getElementById('vpSettings').open));
  if(video){mirrorSelect('vpSubTrack','mixedSubs');mirrorSelect('vpSpeed','mixedSpeed');document.getElementById('mixedSnap').disabled=document.getElementById('vpSnap').disabled;}
  syncVideoQuickTools();
}
async function playMixedRow(row,explicit=false){
  if(!mixedRowMatches(row))return false;const epoch=++mixedEpoch,prior=mixedAudioState();
  syncCommonTransport();
  const mediaView=()=>['player','video'].includes(document.querySelector('.tab-btn.active')?.dataset.tab);
  if(row.kind==='audio'){
    if(playlist[row.index]!==row.source)return false;
    if(explicit||mediaView())showTab('player');
    playTrackAt(row.index);return true;
  }
  try{await loadVideoPlayer();}catch{if(epoch===mixedEpoch)reportTabLoad('video',Error('Video module'));return false;}
  if(epoch!==mixedEpoch||!mixedRowMatches(row))return false;
  if(explicit||mediaView())showTab('video');
  return window.WaveframeVideoPlayer.playQueueIndex(row.index,prior?.owner==='audio'?prior:null);
}
function mixedTarget(kind,index,d,mode='off'){
  if(!mixedReady)return null;
  const rows=currentMixedRows(),at=rows.findIndex(r=>r.kind===kind&&r.index===index);
  if(at<0||!rows.length)return null;
  if(d<0)return rows[(at-1+rows.length)%rows.length];
  const next=WaveframeVp.nextIndex(mode,at,rows.length);
  return next<0?false:rows[next];
}
function advanceMixed(kind,index,d,mode='off'){
  const target=mixedTarget(kind,index,d,mode);
  if(target===null)return null;
  if(target!==false)void playMixedRow(target);
  return target!==false;
}
function navigateCommonQueue(kind,index,d){
  if(advanceMixed(kind,index,d,mixedMode==='file'?'off':mixedMode)===null)void playMixedRow(currentMixedRows()[0],true);
}
function mixedRemove(kind,index){
  ++mixedEpoch;
  if(kind==='video')mixedVideoIdentity(videoSources().length).splice(index,1);
  if(mixedReady)mixedKinds=WaveframeVp.removeMixedSlot(mixedKinds,kind,index);
}
function mixedReset(kind){
  ++mixedEpoch;if(kind==='video')mixedVideoIds=[];
  if(mixedReady)mixedKinds=mixedKinds.filter(k=>k!==kind);
}
document.getElementById('mixedQueuePanel').addEventListener('toggle',syncMixedQueue);
document.getElementById('mixedQueueFilter').addEventListener('change',()=>syncMixedQueue(true));
document.getElementById('mixedQueueSort').addEventListener('click',()=>reorderMixedQueue('title',undefined,undefined,document.getElementById('mixedQueueFilter').value));
document.getElementById('mixedQueueImport').addEventListener('click',()=>void pickCommonMedia('playlist'));
document.getElementById('mixedQueueExport').addEventListener('click',async()=>{
  const rows=currentMixedRows(),items=rows.map(r=>r.kind==='video'?r.source:r.source.path||r.source.url).filter(p=>typeof p==='string'&&WaveframeVp.playable(p));
  if(!items.length)return;
  if(!await showConfirmDialog('M3U8',t('vp.mixedExportConsent')))return;
  const result=await window.waveframe.vpExportM3u(items).catch(()=>null);
  if(!result?.canceled)await showAlertDialog('M3U8',result?.ok?items.length+' / '+rows.length+' — OK':t('player.loadErrorMsg'));
});
document.addEventListener('waveframe:language-changed',()=>{if(mixedReady&&document.getElementById('mixedQueuePanel').open)syncMixedQueue();});
window.addEventListener('waveframe:video-queue',syncMixedQueue);
for(const [id,action] of [['mixedQueuePrev','prev'],['mixedQueueNext','next']])document.getElementById(id).addEventListener('click',()=>routeMediaCommand(action));
document.getElementById('mixedQueuePlay').addEventListener('click',()=>{
  if(!currentOsMedia().title&&!currentOsMedia().active){void playMixedRow(currentMixedRows()[0],true);return;}
  routeMediaCommand('playpause');
});
document.getElementById('mixedQueueMode').addEventListener('change',e=>setMixedMode(e.target.value));
document.getElementById('mixedTime').addEventListener('click',()=>{if(currentOsMedia().owner==='video')document.getElementById('vpTime').click();});
document.getElementById('mixedStop').addEventListener('click',()=>routeMediaCommand('stop'));
document.getElementById('mixedMute').addEventListener('click',()=>routeMediaCommand('mute'));
for(const [copy,source] of [['mixedSubs','vpSubTrack'],['mixedSpeed','vpSpeed']]){
  const mine=document.getElementById(copy);
  mine.addEventListener('change',()=>{const target=document.getElementById(source);target.value=mine.value;target.dispatchEvent(new Event('change',{bubbles:true}));syncCommonExtras();});
  mine.addEventListener('pointerdown',()=>syncCommonExtras());mine.addEventListener('focus',()=>syncCommonExtras());
}
document.getElementById('mixedSleep').addEventListener('click',()=>{document.getElementById('btnSleep').click();syncCommonExtras();});
// One full-screen action for both kinds of media: the video stage, or the music visualization.
function toggleStageFullscreen(){
  if(commonStage.dataset.mode==='video'){document.getElementById('vpFull').click();return;}
  if(document.fullscreenElement)void document.exitFullscreen().catch(()=>{});
  else void document.getElementById('visualizerWrap').requestFullscreen().catch(()=>{});
}
for(const id of ['mixedFull','visFull','vpFrameFull'])document.getElementById(id).addEventListener('click',toggleStageFullscreen);
document.getElementById('visualizerWrap').addEventListener('dblclick',e=>{if(!e.target.closest('button'))toggleStageFullscreen();});
document.addEventListener('fullscreenchange',()=>requestAnimationFrame(resizeCanvas));
document.getElementById('mixedSnap').addEventListener('click',()=>document.getElementById('vpSnap').click());
// Large groups of settings are shown one category at a time.
let enhancerSectionGroup=null;
{
  const byId=id=>document.getElementById(id),group=(key,...elements)=>({key,elements});
  const videoGroup=id=>byId(id).closest('details');
  OpsisSections.mount('video',[group('vp.groupPlayback',videoGroup('vpGPlay')),group('vp.picture',videoGroup('vpGPic')),group('vp.groupSound',videoGroup('vpGSound')),group('vp.subtitles',videoGroup('vpGSub')),group('vp.groupAdvanced',videoGroup('vpGAdv'))]);
  const framed=(host,key)=>[...host.children].find(child=>child.querySelector(':scope > .opt-title[data-i18n="'+key+'"]'));
  const subBody=byId('subtitleCenterBody');
  OpsisSections.mount('subtitles',[group('box.subChoose',framed(subBody,'box.subChoose')),group('box.subSync',framed(subBody,'box.subSync')),group('vp.editCue',byId('vpSubEditor')),group('box.subStyle',framed(subBody,'box.subStyle'))]);
  OpsisSections.mount('subtitle-online',['box.subProvider','box.search','box.otherSources','box.series','box.embedded'].map(key=>group(key,framed(byId('vpSubOnline'),key))));
  OpsisSections.mount('photo-work',[group('box.modeEdit',document.querySelector('#tab-photo .ph-layout')),group('collage.name',byId('phCollagePanel'))]);
  OpsisSections.mount('photo-side',[group('ph.adjust',byId('phSideAdjust')),group('box.geometry',byId('phSideCrop')),group('box.local',byId('phSideLocal')),group('box.inspect',byId('phSideInspect')),group('ph.gallery',byId('phSideGallery'))]);
  const settings=byId('phCollageSettings');
  OpsisSections.mount('collage',[group('box.layout',framed(settings,'box.layout')),group('box.texts',framed(settings,'box.texts')),group('box.cell',byId('phCollageCellPanel')),group('box.decor',framed(settings,'box.decor')),group('box.export',framed(settings,'box.export')),group('box.print',byId('phCollagePrint').closest('details'))]);
  const typography=[...framed(settings,'box.texts').querySelectorAll(':scope > details')];
  OpsisSections.mount('collage-texts',[group('box.general',byId('phCollageTextGeneral')),group('tag.title',typography[0]),group('collage.subtitle',typography[1]),group('collage.extraText',typography[2])]);
  byId('phGallery').open=true;byId('phCollage').open=true;
  // photo adjustment groups: opening one by hand folds the others, so the side panel never becomes one long column
  for(const summary of document.querySelectorAll('#phSliders > .ph-group > summary'))summary.addEventListener('click',()=>{const own=summary.parentElement;if(own.open)return;for(const other of document.querySelectorAll('#phSliders > .ph-group[open]'))if(other!==own)other.open=false;});
  const panelOf=id=>byId(id).closest('.panel');
  // the curve is drawn at the size it has on screen, so it is measured again when its category returns
  enhancerSectionGroup=OpsisSections.mount('enhance',[{key:'enhance.eq',elements:[panelOf('eqRack')],onShow:resizeEqCurve},group('enhance.presets',panelOf('presetGrid'),panelOf('userPresetList'),panelOf('loudnessInfo')),group('enhance.fxTitle',panelOf('btnResetFx')),group('enhance.advanced',panelOf('fxPresence'))]);
  OpsisSections.mount('settings',[group('box.general',panelOf('featureGuideTitle'),panelOf('btnInstallDeps'),panelOf('langTrack')),group('box.look',panelOf('skinGrid'),panelOf('bgGrid')),group('settings.systemTitle',panelOf('swAutostart'),panelOf('btnBackupExport')),group('settings.about',panelOf('btnShowTutorial'))]);
}
function syncSubtitleCenter(){
 const labels=OpsisFeatureGuide.subtitleCenterUi(WaveframeBackup.readPreference(localStorage,'waveframe.lang','el'));
 for(const [id,key] of [['subtitleRailLabel','title'],['openSubtitleCenter','title'],['subtitleCenterHeading','title'],['subtitleCenterSourceLabel','source'],['subtitleBackVideo','back']]){
  const el=document.getElementById(id);if(el.textContent!==labels[key])el.textContent=labels[key];
 }
 const state=window.WaveframeVideoPlayer?.mediaState(),source=document.getElementById('subtitleCenterSource');
 const title=state?.title||labels.empty;if(source.textContent!==title)source.textContent=title;
}
document.getElementById('openSubtitleCenter').addEventListener('click',()=>showTab('subtitles'));
document.getElementById('subtitleBackVideo').addEventListener('click',()=>showTab('video'));
window.addEventListener('waveframe:video-media-state',syncSubtitleCenter);
window.addEventListener('waveframe:tab-selected',e=>{if(e.detail==='subtitles')syncSubtitleCenter();});
document.addEventListener('waveframe:language-changed',syncSubtitleCenter);
syncSubtitleCenter();
// Independent document only: the existing video subtitle track, clock and
// decoder are not read or modified. Native dialogs remain the only file IO.
(function initStandaloneSubtitleDraft(){
 const V=WaveframeVp,$=id=>document.getElementById('subtitleDraft'+id),PAGE=200,MAX_BYTES=5*1024*1024;
 let entries=[],saved=entries,undo=null,index=-1,name='',busy=false,adding=true,fieldDirty=false;
 const labels=()=>OpsisFeatureGuide.subtitleDraftUi(WaveframeBackup.readPreference(localStorage,'waveframe.lang','el'));
 const fields=[$('Start'),$('End'),$('Text')];
 function status(value){$('Status').textContent=value;}
 function state(){
  $('Name').textContent=(name||labels().newDoc)+' · '+entries.length;
  $('Dirty').textContent=entries!==saved||fieldDirty?labels().dirty:'';
  for(const id of ['New','Open','Add','Apply'])$(id).disabled=busy;
  $('Delete').disabled=busy||adding||index<0;
  $('Undo').disabled=busy||!undo;
  $('Srt').disabled=$('Vtt').disabled=busy||!entries.length||fieldDirty;
  $('Page').disabled=busy||entries.length<=PAGE||fieldDirty;
  $('Cue').disabled=busy||!entries.length||fieldDirty;
  for(const field of fields)field.disabled=busy;
 }
 function syncLabels(){
  const l=labels();
  for(const [id,key] of [['Heading','title'],['Hint','hint'],['New','newDoc'],['Add','add'],['Delete','remove'],['SaveLabel','save']])$(id).textContent=l[key];
  state();
 }
 function fillFields(){
  const cue=entries[index],start=adding?Math.min(3599997,Math.max(0,entries.at(-1)?.end||0)):cue?.start;
  $('Start').value=String(start??0);$('End').value=String(adding?start+2:cue?.end??2);$('Text').value=adding?'':cue?.text||'';
  fieldDirty=false;
 }
 function render(){
  const page=Math.floor(Math.max(0,index)/PAGE),pages=$('Page'),list=$('Cue');
  pages.replaceChildren();list.replaceChildren();
  for(let i=0;i<Math.ceil(entries.length/PAGE);i++){
   const option=document.createElement('option');option.value=String(i);option.textContent=(i*PAGE+1)+'–'+Math.min((i+1)*PAGE,entries.length);pages.append(option);
  }
  pages.value=String(page);
  for(let i=page*PAGE;i<Math.min(entries.length,(page+1)*PAGE);i++){
   const c=entries[i],o=document.createElement('option');o.value=String(i);
   o.textContent=(i+1)+' · '+V.clock(c.start*1000)+' · '+c.text.replace(/<[^>]*>/g,'').slice(0,100);list.append(o);
  }
  list.value=adding?'':String(index);fillFields();state();
 }
 async function discardAllowed(){return entries===saved&&!fieldDirty||await showConfirmDialog(labels().title,labels().discard);}
 function replaceDocument(next,title){
  entries=next;saved=entries;undo=null;name=title;index=entries.length?0:-1;adding=index<0;status('');render();
 }
 async function replace(open){
  if(busy)return;busy=true;state();
  try{
   if(!await discardAllowed())return;
   if(!open){replaceDocument([],'');return;}
   const source=await window.waveframe.vpPickSub();
   if(!source)return;
   if(!['srt','vtt','ass','ssa','ttml','dfxp'].includes(source.ext)){status(t('vpm.chooseFps'));return;}
   const parsed=V.subtitleToVtt(source.text,source.ext,0,1);
   if(!parsed.cues){status(t('vp.subEmpty'));return;}
   replaceDocument(parsed.entries,source.name);
  }catch{status(t('vpm.subSaveFailed'));}finally{busy=false;state();}
 }
 function change(action){
  if(busy)return;
  const start=$('Start').value,end=$('End').value;
  const next=V.subtitleDraftChange(entries,action,index,start!==''&&end!==''?{start:Number(start),end:Number(end),text:$('Text').value}:null);
  const text=next?.entries.length?V.exportSubtitles(next.entries,'vtt'):'';
  if(!next||(next.entries.length&&(!text||new TextEncoder().encode(text).length>MAX_BYTES))){status(t('vpm.invalidCue'));return;}
  undo={entries,index,adding};entries=next.entries;index=next.index;adding=index<0;status('');render();
 }
 async function save(format){
  if(busy||fieldDirty||!entries.length)return;
  const snapshot=entries,text=V.exportSubtitles(snapshot,format);
  if(!text||new TextEncoder().encode(text).length>MAX_BYTES){status(t('vpm.subSaveFailed'));return;}
  busy=true;state();
  try{
   const result=await window.waveframe.vpSaveSub({format,text,name:name||'subtitle'});
   if(result?.ok){saved=snapshot;status(t('vpm.syncedSaved'));}
   else if(!result?.canceled)status(t('vpm.subSaveFailed'));
  }catch{status(t('vpm.subSaveFailed'));}finally{busy=false;state();}
 }
 for(const field of fields)field.addEventListener('input',()=>{fieldDirty=true;state();});
 $('New').addEventListener('click',()=>replace(false));$('Open').addEventListener('click',()=>replace(true));
 $('Add').addEventListener('click',async()=>{
  if(busy)return;if(fieldDirty){busy=true;state();const yes=await showConfirmDialog(labels().title,labels().discard);busy=false;if(!yes){state();return;}}
  adding=true;index=entries.length?entries.length-1:-1;status('');render();$('Text').focus();
 });
 $('Page').addEventListener('change',()=>{index=Number($('Page').value)*PAGE;adding=false;render();});
 $('Cue').addEventListener('change',()=>{if($('Cue').value==='')return;index=Number($('Cue').value);adding=false;fillFields();state();});
 $('Apply').addEventListener('click',()=>change(adding?'add':'edit'));
 $('Delete').addEventListener('click',()=>change('delete'));
 $('Undo').addEventListener('click',()=>{if(!undo||busy)return;({entries,index,adding}=undo);undo=null;status('');render();});
 $('Srt').addEventListener('click',()=>save('srt'));$('Vtt').addEventListener('click',()=>save('vtt'));
 document.addEventListener('waveframe:language-changed',syncLabels);
 syncLabels();render();
})();
const enhancerViewKey='waveframe.enhancerView',enhancerViewMode=document.getElementById('enhancerViewMode'),enhancerViewHint=document.getElementById('enhancerViewHint');
let currentEnhancerView='advanced';
function syncEnhancerViewLabels(){
 const labels=OpsisFeatureGuide.enhancerViewUi(WaveframeBackup.readPreference(localStorage,'waveframe.lang','el'));
 enhancerViewMode.setAttribute('aria-label',labels.view);
 enhancerViewHint.textContent=labels.hint;
 for(const button of enhancerViewMode.querySelectorAll('[data-enhancer-view]')){
  button.textContent=labels[button.dataset.enhancerView];
  button.setAttribute('aria-pressed',String(button.dataset.enhancerView===currentEnhancerView));
 }
}
function setEnhancerView(mode,persist=false){
 if(!['basic','advanced'].includes(mode)||!enhancerSectionGroup)return false;
 if(!enhancerSectionGroup.setOverview(mode==='basic'?['enhance.presets','enhance.fxTitle']:null))return false;
 currentEnhancerView=mode;
 document.getElementById('tab-enhance').dataset.enhancerView=mode;
 enhancerViewHint.hidden=mode!=='basic';
 syncEnhancerViewLabels();
 if(persist)WaveframeBackup.persist(localStorage,enhancerViewKey,mode);
 return true;
}
function prepareEnhancerTarget(target){
 if(currentEnhancerView==='basic'&&target?.closest('[data-section="enhance"]')&&!enhancerSectionGroup.containsOverviewTarget(target))setEnhancerView('advanced');
}
for(const button of enhancerViewMode.querySelectorAll('[data-enhancer-view]'))button.addEventListener('click',()=>setEnhancerView(button.dataset.enhancerView,true));
document.addEventListener('waveframe:language-changed',syncEnhancerViewLabels);
setEnhancerView(WaveframeBackup.readPreference(localStorage,enhancerViewKey,'advanced'));
// the video settings remember whether they were left open; on the music tab the gear opens the audio enhancer
const videoSettings=document.getElementById('vpSettings');
videoSettings.open=localStorage.getItem('waveframe.video.settingsOpen')==='1';
videoSettings.addEventListener('toggle',()=>{WaveframeBackup.persist(localStorage,'waveframe.video.settingsOpen',videoSettings.open?'1':'0');syncCommonExtras();});
document.getElementById('mixedSettings').addEventListener('click',()=>{
  if(document.querySelector('.tab-btn.active')?.dataset.tab!=='video'){showTab('enhance');return;}
  videoSettings.open=!videoSettings.open;if(videoSettings.open)videoSettings.scrollIntoView({block:'nearest'});
});
for(const [id,action] of [['mixedSeek','seek'],['mixedVolume','volume']]){
  const el=document.getElementById(id);
  OpsisFeatureGuide.bindMediaRange(el,()=>{
    const media=currentOsMedia();
    return {owner:media.owner,id:media.id,title:media.title.slice(0,300),
      native:media.owner==='video'&&window.WaveframeVideoPlayer?.diagnostics()?.nativeActive===true};
  },(value,target)=>routeMediaCommand(action,value,target));
}
async function openSelectedMedia(paths,{probe=false,allowUrls=false,urlFallback='video',autoplay=true}={}){
  const initial=WaveframeVp.sourceSelection(paths,new Map(),allowUrls,urlFallback);
  if(!initial.first)return false;
  const epoch=++mediaOpenEpoch;const selectionEpoch=++mixedEpoch;
  const overrides=new Map();
  // Existing IPC rejects unapproved paths and bounds each probe.
  if(probe){
    const candidates=[...new Set(initial.rows.map(r=>r.path).filter(WaveframeVp.ambiguousLocal))].slice(0,4);
    for(const p of candidates){
      if(epoch!==mediaOpenEpoch||selectionEpoch!==mixedEpoch)return false;
      const info=await window.waveframe.vpProbe(p).catch(()=>null);
      if(epoch!==mediaOpenEpoch||selectionEpoch!==mixedEpoch)return false;
      overrides.set(p,WaveframeVp.streamKind(p,info));
    }
  }
  const plan=WaveframeVp.sourceSelection(paths,overrides,allowUrls,urlFallback);
  return admitSelectedPlan(plan,{epoch,selectionEpoch,autoplay});
}
async function admitSelectedPlan(plan,{epoch=++mediaOpenEpoch,selectionEpoch=++mixedEpoch,autoplay=false,replace=false,requireAll=false}={}){
  if(!plan?.first)return false;
  const prepared=plan.rows.map(r=>{
    if(r.kind==='video')return WaveframeVp.playable(r.path)?r:null;
    const remote=WaveframeVp.isUrl(r.path),url=remote?WaveframeVp.clipboardUrl(r.path):pathToFileUrl(r.path);
    return url?{...r,item:{path:remote?null:r.path,url,name:r.name||WaveframeVp.titleOf(r.path)}}:null;
  });
  if(requireAll&&(prepared.some(r=>!r)||plan.video.length+(replace?0:videoSources().length)>WaveframeVp.LIMITS.playlist))return false;
  const rows=prepared.filter(Boolean);if(!rows.length)return false;
  // Do not load native/video code for a music-only selection. Load before
  // committing either queue so a failed lazy load cannot half-import a batch.
  try{if(plan.video.length)await loadVideoPlayer();}catch{if(epoch===mediaOpenEpoch)await showAlertDialog(t('player.loadErrorTitle'),OpsisFeatureGuide.ui(WaveframeBackup.readPreference(localStorage,'waveframe.lang','el')).loadFailed);return false;}
  if(epoch!==mediaOpenEpoch||selectionEpoch!==mixedEpoch)return false;
  mixedBatch=true;
  try{
  if(replace)clearMixedQueue();
  const firstMusic=playlist.length,firstVideo=videoSources().length;
  for(const row of rows)if(row.kind==='audio')playlist.push(row.item);
  if(playlist.length!==firstMusic){renderPlaylist();scheduleMetadataScan();}
  const videos=rows.filter(r=>r.kind==='video').map(r=>r.path);
  const addedVideo=videos.length?window.WaveframeVideoPlayer.enqueue(videos,false):0;
  const addedAudio=playlist.length-firstMusic;
  const order=WaveframeVp.admittedOrder(rows,addedAudio,addedVideo);
  mixedKinds=WaveframeVp.mixedOrder(mixedKinds,firstMusic,firstVideo).concat(order);
  if(replace&&plan.mode)setMixedMode(plan.mode,false);
  mixedBatch=false;syncMixedQueue();
  if(!order.length)return false;
  if(!autoplay)return true;
  // A common import starts precisely the first admitted occurrence, even if
  // the other legacy queue was full. Subsequent mixed navigation is shared.
  const row=currentMixedRows().find(r=>r.kind===order[0]&&r.index===(r.kind==='audio'?firstMusic:firstVideo));
  if(!row)return false;
  return playMixedRow(row,true);
  }finally{mixedBatch=false;}
}
async function pickCommonMedia(kind){
  if(mediaPickerBusy)return;
  const buttons=['vpOpen','vpOpenFolder','mixedQueueImport','vpImportM3u'].map(id=>document.getElementById(id));
  mediaPickerBusy=true;buttons.forEach(b=>b.disabled=true);
  const epoch=mediaOpenEpoch,selectionEpoch=mixedEpoch;
  try{
    if(kind==='playlist'||kind==='saved-playlist'){
      const lists=await window.waveframe.vpPickM3u();
      if(epoch!==mediaOpenEpoch||selectionEpoch!==mixedEpoch||!Array.isArray(lists)||!lists.length)return;
      if(kind==='saved-playlist'){
        const all=readCommonSavedLists();if(!all){await showAlertDialog(t('vp.savedLists'),t('vp.mixedSavedError'));return;}
        for(const entry of lists.slice(0,20)){
          const name=typeof entry?.name==='string'?entry.name.trim().slice(0,60):'';
          const paths=WaveframeVp.mixedPlaylistPaths([entry]);
          if(!name||!paths.length)continue;
          let key=name,n=2;while(Object.hasOwn(all,key))key=name.slice(0,50)+' ('+n+++')';
          const plan=WaveframeVp.sourceSelection(paths,new Map(),true,'video');
          all[key]=WaveframeVp.mixedSnapshot(plan.rows.map(r=>({kind:r.kind,source:r.kind==='video'?r.path:{name:WaveframeVp.titleOf(r.path),path:WaveframeVp.isUrl(r.path)?null:r.path,url:WaveframeVp.isUrl(r.path)?r.path:null}})),'off');
        }
        if(!writeCommonSavedLists(all))await showAlertDialog(t('player.loadErrorTitle'),t('player.loadErrorMsg'));
        return;
      }
      const paths=WaveframeVp.mixedPlaylistPaths(lists);
      // Import is not consent to play remote URLs or grant filesystem access.
      // Keep the currently playing source unchanged; explicit play uses
      // existing authorization. Extensionless URLs use the active stage hint.
      if(!paths.length){await showAlertDialog(t('player.loadErrorTitle'),t('vp.unsupported'));return;}
      await openSelectedMedia(paths,{allowUrls:true,urlFallback:commonStage.dataset.mode==='player'?'audio':'video',autoplay:false});
      return;
    }
    const paths=await window.waveframe.vpPick(kind);
    if(epoch===mediaOpenEpoch&&selectionEpoch===mixedEpoch)await openSelectedMedia(paths,{probe:kind!=='folder'&&paths.length<=8});
  }catch{await showAlertDialog(t('player.loadErrorTitle'),t('player.loadErrorMsg'));}
  finally{mediaPickerBusy=false;buttons.forEach(b=>b.disabled=false);}
}
const COMMON_SAVED_KEY='waveframe.video.playlists';
function readCommonSavedLists(){
  try{const x=JSON.parse(localStorage.getItem(COMMON_SAVED_KEY)||'{}');if(WaveframeVp.validSavedLists(x))return Object.assign(Object.create(null),x);}catch{}
  return null; // Never replace a corrupt or unavailable saved-list store.
}
function fillCommonSavedLists(){
  const sel=document.getElementById('vpPlSelect'),selected=sel.value,all=readCommonSavedLists()||Object.create(null);
  sel.replaceChildren();
  const empty=document.createElement('option');empty.value='';empty.textContent=t('vp.none');sel.append(empty);
  for(const name of Object.keys(all)){
    const opt=document.createElement('option');opt.value=name;opt.textContent=name+' ('+(Array.isArray(all[name])?all[name].length:all[name].rows.length)+')';sel.append(opt);
  }
  if(Object.hasOwn(all,selected))sel.value=selected;
  for(const id of ['vpPlLoad','mixedQueueReplace','vpPlDelete'])document.getElementById(id).disabled=!sel.value;
}
function writeCommonSavedLists(all){
  if(!WaveframeBackup.canPersist(COMMON_SAVED_KEY)||!readCommonSavedLists()||!WaveframeVp.validSavedLists(all))return false;
  try{const value=JSON.stringify(all);if(value.length>=5*1024*1024)return false;localStorage.setItem(COMMON_SAVED_KEY,value);fillCommonSavedLists();return true;}catch{return false;}
}
function clearMixedQueue(){
  ++mixedEpoch;engine.pauseActive();engine.stopAlternateSources();
  for(const slot of engine.slots)engine.releaseSlotMedia(slot);
  for(const item of playlist){metadataQueue.remove(item);metadataReads.delete(item);noArtwork.delete(item);}
  musicArtCache.clear();metadataScanRevision++;playlist=[];currentTrackIndex=-1;
  if(window.WaveframeVideoPlayer?.queueSnapshot().built)window.WaveframeVideoPlayer.clearQueue();
  else{mixedReset('video');mixedBoot={...mixedBoot,video:[]};}
  mixedKinds=[];updateTrackNameUi();syncPlayButton();renderPlaylist(false);
}
document.getElementById('vpSavePl').addEventListener('click',async()=>{
  const rows=currentMixedRows();if(!rows.length)return;
  const snapshot=WaveframeVp.mixedSnapshot(rows.map(({id,...r})=>r),mixedMode);
  if(!snapshot||snapshot.rows.length!==rows.length||rows.length>2*WaveframeVp.LIMITS.playlist){await showAlertDialog(t('player.loadErrorTitle'),t('vp.unsupported'));return;}
  const name=(await showInputDialog(t('vp.plName')))?.trim().slice(0,60);if(!name)return;
  const all=readCommonSavedLists();if(!all){await showAlertDialog(t('vp.savedLists'),t('vp.mixedSavedError'));return;}
  if(Object.hasOwn(all,name)&&!await showConfirmDialog(t('vp.savePl'),name+' — '+t('vp.mixedReplace')))return;
  all[name]=snapshot;if(!writeCommonSavedLists(all))await showAlertDialog(t('player.loadErrorTitle'),t('player.loadErrorMsg'));
});
document.getElementById('vpPlSelect').addEventListener('change',()=>{for(const id of ['vpPlLoad','mixedQueueReplace','vpPlDelete'])document.getElementById(id).disabled=!document.getElementById('vpPlSelect').value;});
async function loadCommonSavedList(replace){
  const name=document.getElementById('vpPlSelect').value,all=readCommonSavedLists();
  if(!all||!Object.hasOwn(all,name))return;
  const plan=WaveframeVp.savedListPlan(all[name]);if(!plan?.first){await showAlertDialog(t('vp.savedLists'),t('vp.mixedSavedError'));return;}
  const epoch=mixedEpoch;
  if(replace&&!await showConfirmDialog(t('vp.load'),name+' — '+t('vp.mixedReplaceConfirm')))return;
  if(epoch!==mixedEpoch)return;
  if(!await admitSelectedPlan(plan,{replace,autoplay:false,requireAll:true}))await showAlertDialog(t('vp.savedLists'),t('vp.mixedSavedError'));
}
document.getElementById('vpPlLoad').addEventListener('click',()=>void loadCommonSavedList(false));
document.getElementById('mixedQueueReplace').addEventListener('click',()=>void loadCommonSavedList(true));
document.getElementById('vpPlDelete').addEventListener('click',async()=>{
  const name=document.getElementById('vpPlSelect').value;
  if(!name||!await showConfirmDialog(t('vp.delete'),name))return;
  const all=readCommonSavedLists();if(!all||!Object.hasOwn(all,name))return;
  delete all[name];if(!writeCommonSavedLists(all))await showAlertDialog(t('player.loadErrorTitle'),t('player.loadErrorMsg'));
});
document.getElementById('vpImportM3u').addEventListener('click',()=>void pickCommonMedia('saved-playlist'));
document.getElementById('mixedQueueClear').addEventListener('click',async()=>{
  const epoch=mixedEpoch;if(!currentMixedRows().length||!await showConfirmDialog(t('vp.clear'),t('vp.mixedClearConfirm')))return;
  if(epoch!==mixedEpoch)return;
  mixedBatch=true;try{clearMixedQueue();}finally{mixedBatch=false;syncMixedQueue();}
});
document.addEventListener('waveframe:language-changed',()=>{if(mixedReady)fillCommonSavedLists();});
window.addEventListener('waveframe:storage-changed',()=>{if(mixedReady)fillCommonSavedLists();});
document.getElementById('vpOpen').addEventListener('click',()=>void pickCommonMedia('files'));
document.getElementById('vpOpenFolder').addEventListener('click',()=>void pickCommonMedia('folder'));
async function openCommonUrl(raw){
  const url=WaveframeVp.clipboardUrl(raw);
  if(!url){if(raw!=null)await showAlertDialog(t('player.loadErrorTitle'),t('vp.unsupported'));return false;}
  const fallback=commonStage.dataset.mode==='player'?'audio':'video';
  return openSelectedMedia([url],{allowUrls:true,urlFallback:fallback});
}
document.getElementById('btnUrl').addEventListener('click',async()=>openCommonUrl(await showInputDialog(t('vp.urlPrompt'))));
document.getElementById('vpPasteUrl').addEventListener('click',async()=>{
  const url=WaveframeVp.clipboardUrl(await window.waveframe.vpClipboardUrl().catch(()=>null));
  if(!url){await showAlertDialog(t('player.loadErrorTitle'),t('vp.unsupported'));return;}
  if(await showConfirmDialog(t('vp.openUrl'),url))await openCommonUrl(url);
});

function addFilesToPlaylist(files) {
  const wasEmpty = playlist.length === 0;
  for(const file of files){
    playlist.push({file,path:window.waveframe.pathForFile(file)||null,name:file.name.replace(/\.[^/.]+$/, '')});
  }
  renderPlaylist();
  if (wasEmpty && playlist.length > 0) playTrackAt(0);
  scheduleMetadataScan();
}

let metadataUiBusy=false;
const metadataProgress=document.getElementById('metadataProgress');
const metadataCancel=document.getElementById('metadataCancel');
const inferDisplay=document.getElementById('metadataInferDisplay');
const metadataClearCache=document.getElementById('metadataClearCache'),metadataCacheStatus=document.getElementById('metadataCacheStatus');
const cacheUi=()=>OpsisFeatureGuide.metadataCacheUi(WaveframeBackup.readPreference(localStorage,'waveframe.lang','el'));
function syncMetadataCacheLabel(){metadataClearCache.textContent=cacheUi().title;metadataCacheStatus.textContent='';}
metadataClearCache.addEventListener('click',async()=>{
 if(metadataClearCache.disabled)return;
 metadataClearCache.disabled=true;
 try{const ok=await window.waveframe.clearMetadataCache();metadataCacheStatus.textContent=ok?cacheUi().cleared:cacheUi().failed;}
 catch{metadataCacheStatus.textContent=cacheUi().failed;}
 finally{metadataClearCache.disabled=false;}
});
document.addEventListener('waveframe:language-changed',syncMetadataCacheLabel);syncMetadataCacheLabel();
inferDisplay.checked=localStorage.getItem('waveframe.metadata.inferDisplay')==='true';
inferDisplay.addEventListener('change',()=>{WaveframeBackup.persist(localStorage,'waveframe.metadata.inferDisplay',String(inferDisplay.checked));scheduleMetadataScan();});
metadataCancel.addEventListener('click',async()=>{metadataCancel.disabled=true;await window.waveframe.cancelMetadata();});
window.waveframe.onMetadataProgress(p=>{if(metadataUiBusy&&Number.isInteger(p.done)&&Number.isInteger(p.total))metadataProgress.textContent=p.done+' / '+p.total;});
async function completeMusicTags(mode,selectedValues=null){
  if(metadataUiBusy)return;
  metadataUiBusy=true;
  const buttons=metadataButtons();
  buttons.forEach(b=>b.disabled=true);metadataUndo.disabled=true;
  try{
  const values={};
  if(mode==='manual'){
    for(const [key,label] of Object.entries({title:t('tag.title'),artist:t('tag.artist'),album:t('tag.album'),genre:t('tag.genre'),year:t('tag.year'),composer:t('tag.composer'),lyricist:t('tag.lyricist'),albumartist:t('tag.albumartist')})){
      const value=await showInputDialog(label+' ('+t('tag.blankSkips')+')','');
      if(value===null||value===undefined)return;
      if(value)values[key]=value;
    }
  }
  metadataProgress.textContent='';
  metadataCancel.hidden=false;metadataCancel.disabled=false;
    const result=await (mode==='undo'?window.waveframe.undoMetadata():window.waveframe.completeMetadata(mode,mode==='selectedManual'?selectedValues:values));
    if(Number.isInteger(result.undo))undoBatches=result.undo;
    if(result.cancelled)return;
    if(result.error){await showAlertDialog('Metadata',result.error);return;}
    if(mode==='legacy'){
      const preview=Array.isArray(result.legacyPreview)?result.legacyPreview:[];
      const labels={title:t('tag.title'),artist:t('tag.artist'),album:t('tag.album')};
      const message=preview.length?preview.map(row=>labels[row.field]+': '+row.original+'\n'+row.candidates.map(c=>c.encodings.join(' / ')+': '+c.text).join('\n')).join('\n\n'):t('pld.legacyNone');
      await showAlertDialog(t('pld.legacyPreview'),t('pld.legacyNotice')+'\n\n'+message);
      return;
    }
    const rows=result.rows||[];
    for(const row of rows.filter(r=>r.status==='updated'||r.status==='restored')){
      const key=OpsisFeatureGuide.musicPathKey(row.file);
      if(key)for(const item of playlist.filter(x=>OpsisFeatureGuide.musicPathKey(x.path)===key)){
        // an undone cover must disappear too
        if(row.status==='restored'){musicArtCache.delete(item);noArtwork.delete(item);}
        await enrichTrackMetadata(item,true);
      }
    }
    await showAlertDialog('Metadata',rows.map(r=>r.file+' — '+r.status+(r.error?': '+r.error:'')+(r.backup?' | Backup: '+r.backup:'')).join('\n'));
    return rows.some(r=>r.status==='updated');
  }catch(err){await showAlertDialog('Metadata',String(err.message||err));}
  finally{metadataUiBusy=false;metadataCancel.hidden=true;buttons.forEach(b=>b.disabled=false);metadataUndo.disabled=!undoBatches;syncTrackEditor();}
}
const metadataUndo=document.getElementById('metadataUndo');
let undoBatches=0;
function metadataButtons(){return ['metadataAuto','metadataManual','metadataOnline','metadataFingerprint','metadataCover','metadataLegacy','trackMetadataEdit','trackMetadataReview'].map(id=>document.getElementById(id));}
metadataUndo.addEventListener('click',()=>completeMusicTags('undo'));
document.getElementById('metadataAuto').addEventListener('click',()=>completeMusicTags('auto'));
document.getElementById('metadataManual').addEventListener('click',()=>completeMusicTags('manual'));
document.getElementById('metadataOnline').addEventListener('click',()=>completeMusicTags('online'));
document.getElementById('metadataFingerprint').addEventListener('click',()=>completeMusicTags('fingerprint'));
document.getElementById('metadataCover').addEventListener('click',()=>completeMusicTags('cover'));
document.getElementById('metadataLegacy').addEventListener('click',()=>completeMusicTags('legacy'));

const metadataReads=new WeakMap(),musicArtCache=new Map(),noArtwork=new WeakSet(),metadataGeneration=new WeakMap(),metadataNeedsFresh=new WeakSet();
let metadataRenderTimer=0,metadataSaveTimer=0,metadataScanBusy=false,metadataScanRevision=0;
const metadataQueue=OpsisFeatureGuide.createSerialQueue(async item=>{
  if(!playlist.includes(item))return null;
  const source=item.path,generation=metadataGeneration.get(item)||0;
  const meta=await window.waveframe.readMetadata(source);
  if(!meta||!playlist.includes(item)||item.path!==source||(metadataGeneration.get(item)||0)!==generation)return null;
  if(meta.picture){noArtwork.delete(item);retainMusicArt(item,meta.picture);}else{noArtwork.add(item);musicArtCache.delete(item);}
  const {picture,...text}=meta;return text;
},64);
function scheduleMetadataScan(){
  metadataScanRevision++;
  if(metadataScanBusy)return;
  metadataScanBusy=true;
  void (async()=>{try{
    let revision;
    do{
      revision=metadataScanRevision;
      // One scan, no array of asynchronous jobs or repeated queued scans.
      for(let i=0;i<playlist.length;i++){
        if(revision!==metadataScanRevision)break;
        const item=playlist[i];if(item?.path)await enrichTrackMetadata(item);
      }
    }while(revision!==metadataScanRevision);
  }finally{metadataScanBusy=false;}})();
}
function retainMusicArt(item,picture){
  for(const key of musicArtCache.keys())if(!playlist.includes(key))musicArtCache.delete(key);
  if(picture)OpsisFeatureGuide.retainImage(musicArtCache,item,picture);
  // Items and resolved metadata promises must not retain evicted cover bytes.
  for(const track of playlist)if(track.picture&&!musicArtCache.has(track))track.picture=null;
  return musicArtCache.get(item)||null;
}
function scheduleMetadataRefresh(){
  if(!metadataRenderTimer)metadataRenderTimer=setTimeout(()=>{metadataRenderTimer=0;renderPlaylist(false);},200);
  clearTimeout(metadataSaveTimer);metadataSaveTimer=setTimeout(()=>{metadataSaveTimer=0;savePlaylist();},1000);
}
window.addEventListener('beforeunload',()=>{if(metadataSaveTimer)savePlaylist();});
async function enrichTrackMetadata(item,force=false) {
  if (!item.path||!playlist.includes(item)) return;
  let task=metadataReads.get(item);
  if(!task||force){
    task=metadataQueue.request(item,force,force||metadataNeedsFresh.has(item));
    metadataNeedsFresh.delete(item);metadataReads.set(item,task);
  }
  const meta=await task;
  if(metadataReads.get(item)!==task||!playlist.includes(item))return;
  if(!meta){if(metadataReads.get(item)===task)metadataReads.delete(item);return;}
  const base=item.path.split(/[\\/]/).pop().replace(/\.[^/.]+$/, '');
  const parts=base.split(' - ');
  const guess=inferDisplay.checked&&parts.length===2&&parts.every(x=>x.trim());
  const title=meta.title||(guess?parts[1].trim():null);
  const artist=meta.artist||(guess?parts[0].trim():null);
  const name=title?(artist?artist+' - '+title:title):base;
  const picture=musicArtCache.get(item)||null;
  const next={name,title:title||null,artist:artist||null,album:meta.album||null,genre:meta.genre||null,year:meta.year||null,albumartist:meta.albumartist||null,composer:meta.composer||null,lyricist:meta.lyricist||null,picture};
  if(Object.entries(next).every(([key,value])=>item[key]===value))return;
  Object.assign(item,next);
  scheduleMetadataRefresh();
  if (playlist[currentTrackIndex] === item) updateTrackNameUi();
}

const MUSIC_RESUME_KEY='waveframe.music.resume';
function readMusicResume(){
  try{return WaveframeVp.musicResumeState(JSON.parse(localStorage.getItem(MUSIC_RESUME_KEY)||'null'));}catch{return WaveframeVp.musicResumeState(null);}
}
function writeMusicResume(next){
  if(!next||!WaveframeBackup.canPersist(MUSIC_RESUME_KEY))return;
  try{localStorage.setItem(MUSIC_RESUME_KEY,JSON.stringify(next));}catch{}
}
function saveMusicPosition(slot){
  const el=slot.el,file=slot.item?.path;
  // Nothing to read while a new source loads or before the remembered place is applied.
  if(slot!==engine.slots[engine.activeSlot]||!file||!el.readyState||!(el.duration>0)||slot.resumeAt)return;
  slot.savedAt=el.currentTime;
  writeMusicResume(WaveframeVp.musicResumeSave(readMusicResume(),file,el.currentTime*1000,el.duration*1000));
}
function applyMusicResume(slot){
  const at=slot.resumeAt;if(!at)return;
  slot.resumeAt=0;
  if(Number.isFinite(slot.el.duration)&&at<slot.el.duration-10){slot.savedAt=at;slot.el.currentTime=at;}
}
// Startup: show the last track paused at its place. No playback and no audio device until the user asks.
function restoreMusicSession(){
  const state=readMusicResume(),slot=engine.slots[engine.activeSlot];
  const index=state.last?playlist.findIndex(i=>i.path===state.last):-1;
  if(index<0||currentTrackIndex!==-1||slot.el.getAttribute('src'))return;
  const item=playlist[index];
  currentTrackIndex=index;slot.item=item;slot.name=item.name;slot.restored=true;slot.resumeAt=(state.positions[item.path]||0)/1000;
  slot.el.src=item.url;slot.el.load();
  updateTrackNameUi();renderPlaylist(false);syncPlayButton();
}
function dropRestoredTrack(slot){
  slot.restored=false;slot.resumeAt=0;
  engine.releaseSlotMedia(slot);currentTrackIndex=-1;
  updateTrackNameUi();renderPlaylist(false);syncPlayButton();
}
window.addEventListener('beforeunload',()=>saveMusicPosition(engine.slots[engine.activeSlot]));

const PLAYLIST_KEY = 'waveframe.playlist';
function pathToFileUrl(p) {
  return OpsisPathIdentity.fileUrl(p);
}

// "Open with Waveframe" from Explorer (file association) or double-clicking
// an audio file while the app is already running (forwarded via second-instance).
window.waveframe.onOpenFile(filePath=>void openSelectedMedia([filePath]));
function savePlaylist() {
  // All live queue writes share the canonical transaction, including metadata
  // refresh and backup. Startup restoration must not rewrite source records.
  if(mixedReady&&!mixedBatch)persistMixedQueue(currentMixedRows());
}
function restorePlaylist() {
  mixedBoot=readMixedBoot();
  mixedVideoIds=mixedBoot?.videoIds?.slice()||[];
  let saved=mixedBoot?.audio;
  if(!saved)try { saved = JSON.parse(localStorage.getItem(PLAYLIST_KEY)) || []; } catch { saved = []; }
  if (!Array.isArray(saved)||saved.length === 0) return;
  saved.forEach((entry,index) => {
    if (!entry||typeof entry!=='object')return;
    let item=null;
    if (typeof entry.path==='string'&&entry.path) {
      const url=pathToFileUrl(entry.path);if(url)item={path:entry.path,url,name:entry.name};
    }
    else if (typeof entry.url==='string'&&entry.url) item={url:entry.url,name:entry.name};
    if(item){
      const id=mixedBoot?.audioIds?.[index];
      if(WaveframeVp.validMixedId(id))mixedAudioIds.set(item,id);
      playlist.push(item);
    }
  });
  renderPlaylist();
  // Refresh tags on restored local files in sequence to avoid unbounded disk IO.
  scheduleMetadataScan();
}
document.body.addEventListener('dragover', (e) => { e.preventDefault(); document.body.classList.add('drag-over'); });
document.body.addEventListener('dragleave', () => document.body.classList.remove('drag-over'));
document.body.addEventListener('drop', (e) => {
  e.preventDefault();
  document.body.classList.remove('drag-over');
  if(!['player','video'].includes(document.querySelector('.tab-btn.active')?.dataset.tab))return;
  const files=[...e.dataTransfer.files];
  const paths=files.map(f=>window.waveframe.pathForFile(f)).filter(Boolean);
  if(WaveframeVp.localSelection(paths).first){void openSelectedMedia(paths);return;}
  // Keep the existing browser File fallback for audio without a native path.
  const audio=files.filter(f=>!window.waveframe.pathForFile(f)&&f.type.startsWith('audio/'));
  if(audio.length)addFilesToPlaylist(audio);
});
els.btnMic.addEventListener('click', async () => {
  try { if(await engine.runAfterVideoPark(()=>engine.startMic()))els.trackName.textContent = t('player.micLabel'); }
  catch (err) { await showAlertDialog(t('player.micErrorTitle'), err.message); }
});
els.btnTestTone.addEventListener('click', () => {
  engine.runAfterVideoPark(()=>{engine.playTestTone();els.trackName.textContent=t('player.toneLabel');});
});

const playlistSearch=document.getElementById('playlistSearch');
const libraryViewKey='waveframe.musicLibraryView',libraryViewGroup=document.getElementById('playlistLibraryView');
const albumBrowser=document.getElementById('playlistAlbumBrowser'),albumCardsEl=document.getElementById('playlistAlbumCards'),albumAll=document.getElementById('playlistAlbumAll');
const trackInspector=document.getElementById('playlistTrackInspector'),inspectorFields=document.getElementById('playlistTrackInspectorFields'),inspectorClose=document.getElementById('playlistTrackInspectorClose');
let selectedAlbum='',inspectedMusicItem=null,inspectedMusicIndex=-1,trackEditorItem=null;
const trackEditorForm=document.getElementById('trackMetadataForm'),trackEditorButton=document.getElementById('trackMetadataEdit'),trackEditorReview=document.getElementById('trackMetadataReview');
function albumLabels(){return OpsisFeatureGuide.albumUi(WaveframeBackup.readPreference(localStorage,'waveframe.lang','el'));}
function closeTrackEditor(focus=false){
 trackEditorItem=null;trackEditorForm.reset();trackEditorForm.hidden=true;trackEditorButton.setAttribute('aria-expanded','false');
 if(focus&&!trackEditorButton.hidden)trackEditorButton.focus({preventScroll:true});
}
function syncTrackEditor(){
 const lang=WaveframeBackup.readPreference(localStorage,'waveframe.lang','el'),labels=OpsisFeatureGuide.trackEditorUi(lang);
 document.getElementById('trackMetadataHint').textContent=labels.hint;trackEditorReview.textContent=labels.review;
 const eligible=!!inspectedMusicItem&&playlist.includes(inspectedMusicItem)&&OpsisFeatureGuide.trackEditorEligible(inspectedMusicItem);
 trackEditorButton.hidden=!eligible;trackEditorButton.disabled=!eligible||metadataUiBusy;trackEditorReview.disabled=!eligible||metadataUiBusy;
 if(!eligible||trackEditorItem&&trackEditorItem!==inspectedMusicItem)closeTrackEditor();
}
trackEditorButton.addEventListener('click',()=>{
 if(trackEditorButton.disabled||trackEditorButton.hidden)return;
 if(!trackEditorForm.hidden){closeTrackEditor(true);return;}
 trackEditorItem=inspectedMusicItem;trackEditorForm.reset();trackEditorForm.hidden=false;trackEditorButton.setAttribute('aria-expanded','true');
 trackEditorForm.elements.namedItem('title').focus({preventScroll:true});
});
document.getElementById('trackMetadataDismiss').addEventListener('click',()=>closeTrackEditor(true));
trackEditorForm.addEventListener('submit',async e=>{
 e.preventDefault();
 const item=trackEditorItem;
 if(metadataUiBusy||item!==inspectedMusicItem||!playlist.includes(item)||!OpsisFeatureGuide.trackEditorEligible(item))return;
 const values=Object.fromEntries(new FormData(trackEditorForm));
 if(!Object.values(values).some(v=>typeof v==='string'&&v.trim()))return;
 const updated=await completeMusicTags('selectedManual',{selectedPath:item.path,tags:values});
 if(updated&&trackEditorItem===item)closeTrackEditor(true);
});
document.addEventListener('waveframe:language-changed',syncTrackEditor);
function renderTrackInspector(){
 if(!inspectedMusicItem||playlist[inspectedMusicIndex]!==inspectedMusicItem){
  // If an earlier occurrence was removed, keep the same object if it remains.
  inspectedMusicIndex=inspectedMusicItem?playlist.indexOf(inspectedMusicItem):-1;
 }
 if(inspectedMusicIndex<0){inspectedMusicItem=null;trackInspector.hidden=true;inspectorFields.replaceChildren();syncTrackEditor();return;}
 const item=inspectedMusicItem,labels=albumLabels();
 document.getElementById('playlistTrackInspectorTitle').textContent=labels.details;
 inspectorClose.title=labels.close;inspectorClose.setAttribute('aria-label',labels.close);
 inspectorFields.replaceChildren();
 for(const [key,value] of [['tag.title',item.name],['tag.artist',item.artist],['tag.album',item.album],['tag.genre',item.genre]]){
  const dt=document.createElement('dt'),dd=document.createElement('dd');
  dt.textContent=t(key);dd.textContent=typeof value==='string'&&value.trim()?value:'—';
  inspectorFields.append(dt,dd);
 }
 trackInspector.hidden=false;syncTrackEditor();
}
inspectorClose.addEventListener('click',()=>{
 const row=[...els.playlist.children].find(node=>{const r=renderedMusicRows.get(node);return r?.item===inspectedMusicItem&&r.idx===inspectedMusicIndex;});
 inspectedMusicItem=null;inspectedMusicIndex=-1;renderTrackInspector();
 (row?.querySelector('.playlist-track-details-btn')||playlistSearch).focus({preventScroll:true});
});
albumAll.addEventListener('click',()=>{selectedAlbum='';renderPlaylist(false);});
function renderAlbumBrowser(rows,mode){
 albumBrowser.hidden=mode!=='albums';
 if(albumBrowser.hidden){albumCardsEl.replaceChildren();return rows;}
 const labels=albumLabels(),groups=OpsisFeatureGuide.albumCards(rows);
 if(!groups.some(group=>group.key===selectedAlbum))selectedAlbum='';
 albumBrowser.setAttribute('aria-label',labels.albums);
 albumAll.textContent=labels.all;albumAll.setAttribute('aria-pressed',String(!selectedAlbum));
 const priorFocus=albumCardsEl.contains(document.activeElement)?document.activeElement.dataset.albumKey:null;
 const priorScroll=albumCardsEl.scrollTop;
 albumCardsEl.replaceChildren();
 for(const group of groups){
  const button=document.createElement('button');button.type='button';button.className='playlist-album-card';
  button.dataset.albumKey=group.key;button.setAttribute('aria-pressed',String(selectedAlbum===group.key));
  const artwork=document.createElement(group.picture?'img':'span');
  artwork.className='playlist-album-art';
  if(group.picture){artwork.src=group.picture;artwork.alt='';artwork.loading='lazy';artwork.decoding='async';}
  else{artwork.textContent='♫';artwork.setAttribute('aria-hidden','true');}
  const name=document.createElement('strong');name.textContent=group.title||labels.unknown;
  const sub=document.createElement('span');sub.textContent=[group.artist,String(group.count)].filter(Boolean).join(' · ');
  button.append(artwork,name,sub);button.title=[name.textContent,sub.textContent].join(' — ');
  button.addEventListener('click',()=>{selectedAlbum=selectedAlbum===group.key?'':group.key;renderPlaylist(false);});
  albumCardsEl.append(button);
 }
 albumCardsEl.scrollTop=priorScroll;
 if(priorFocus)([...albumCardsEl.children].find(button=>button.dataset.albumKey===priorFocus)||albumAll).focus({preventScroll:true});
 return selectedAlbum?rows.filter(row=>OpsisFeatureGuide.albumIdentity(row.item)===selectedAlbum):rows;
}
function syncLibraryView(){
 const mode=WaveframeBackup.readPreference(localStorage,libraryViewKey,'list');
 const labels=OpsisFeatureGuide.libraryUi(WaveframeBackup.readPreference(localStorage,'waveframe.lang','el'));
 els.playlist.dataset.libraryView=mode;libraryViewGroup.setAttribute('aria-label',labels.view);
 for(const button of libraryViewGroup.querySelectorAll('[data-library-view]')){
  button.textContent=button.dataset.libraryView==='albums'?albumLabels().albums:labels[button.dataset.libraryView];
  button.setAttribute('aria-pressed',String(button.dataset.libraryView===mode));
 }
 return labels;
}
for(const button of libraryViewGroup.querySelectorAll('[data-library-view]'))button.addEventListener('click',()=>{
 WaveframeBackup.persist(localStorage,libraryViewKey,button.dataset.libraryView);
 // Browsing changes only presentation and filtering, never queue order.
 selectedAlbum='';renderPlaylist(false);
});
const renderedMusicRows=new WeakMap();
// Single append path for explicit folder imports and authorized catalogue sync.
// Invalidate only the existing occurrences of changed admitted paths. The
// serial metadata owner performs the new reads; no playback, delete or re-add.
function refreshWatchedMusicPaths(paths){
 const keys=new Set(paths.map(OpsisFeatureGuide.musicPathKey).filter(Boolean));let count=0;
 for(const item of playlist){
  if(!keys.has(OpsisFeatureGuide.musicPathKey(item.path)))continue;
  metadataGeneration.set(item,(metadataGeneration.get(item)||0)+1);
  metadataNeedsFresh.add(item);metadataReads.delete(item);metadataQueue.remove(item);count++;
 }
 if(count)scheduleMetadataScan();
 return count;
}
function appendMusicFolderPaths(paths){
 const existing=new Set(playlist.map(x=>OpsisFeatureGuide.musicPathKey(x.path)).filter(Boolean));
 let added=0,duplicates=0;
 for(const p of paths){
  const key=OpsisFeatureGuide.musicPathKey(p),url=pathToFileUrl(p);if(!key||!url)continue;
  if(existing.has(key)){duplicates++;continue;}existing.add(key);
  playlist.push({path:p,url,name:p.split(/[\\/]/).pop().replace(/\.[^/.]+$/,'')});added++;
 }
 if(added){renderPlaylist();scheduleMetadataScan();}
 return {added,duplicates};
}
const playlistFolder=document.getElementById('playlistFolder'),playlistFolderCancel=document.getElementById('playlistFolderCancel');
playlistFolderCancel.addEventListener('click',async()=>{
 playlistFolderCancel.disabled=true;
 try{await window.waveframe.cancelMusicFolder();}catch{}
});
playlistFolder.addEventListener('click',async()=>{
 if(playlistFolder.disabled)return;playlistFolder.disabled=true;
 playlistFolderCancel.hidden=false;playlistFolderCancel.disabled=false;
 try{
  const result=await window.waveframe.importMusicFolder();
  if(result?.cancelled)return;
  if(!result||result.error){await showAlertDialog('Music library',result?.error||'Import unavailable');return;}
  const {added,duplicates}=appendMusicFolderPaths(result.files||[]);
  await showAlertDialog(t('mu.library'),t('mu.imported').replace('{n}',added).replace('{d}',duplicates)+(result.truncated?' · '+t('mu.scanLimit'):'')+(result.skipped?' · '+t('mu.entriesSkipped').replace('{n}',result.skipped):''));
 }catch{await showAlertDialog(t('mu.library'),t('mu.importFailed'));}
 finally{playlistFolder.disabled=false;playlistFolderCancel.hidden=true;playlistFolderCancel.disabled=false;}
});
// Export reuses the video tab's M3U writer: local paths and web addresses only, never overwrites.
document.getElementById('playlistExport').addEventListener('click',async()=>{
 const items=playlist.map(item=>item.path||(/^https?:/i.test(item.url||'')?item.url:null)).filter(Boolean);
 if(!items.length){await showAlertDialog('M3U8',t('mu.nothingToExport'));return;}
 const result=await window.waveframe.vpExportM3u(items).catch(()=>null);
 if(result?.canceled)return;
 const skipped=playlist.length-items.length;
 await showAlertDialog('M3U8',result?.ok?t('mu.exported').replace('{n}',items.length)+(skipped?' · '+t('mu.noPathSkipped').replace('{n}',skipped):''):result?.code==='exists'?t('mu.fileExists'):t('mu.exportFailed'));
});
document.getElementById('playlistLyrics').addEventListener('click',async()=>{
 const item=playlist[currentTrackIndex];
 if(!item?.path){await showAlertDialog(t('mu.lyrics'),t('mu.selectLocalTrack'));return;}
 const result=await window.waveframe.readLyrics(item.path).catch(()=>null);
 await showAlertDialog(t('mu.lyrics')+' — '+item.name,result?.lyrics||(result&&!result.error?t('mu.noLyrics'):t('mu.fileUnreadable')));
});
const playlistGroupField=document.getElementById('playlistGroupField'),playlistGroupValue=document.getElementById('playlistGroupValue');
let musicGroupSignature='';
const playHistory=OpsisPlayHistory.parse(localStorage.getItem('waveframe.playHistory'));
const playlistHistoryClear=document.getElementById('playlistHistoryClear');
const MUSIC_VIEWS_KEY='waveframe.musicViews';
const playlistSaveView=document.getElementById('playlistSaveView'),playlistDeleteView=document.getElementById('playlistDeleteView');
let musicViews=[],editingMusicView=null,musicRuleDraft=null;
const playlistEditView=document.getElementById('playlistEditView'),playlistCancelEditView=document.getElementById('playlistCancelEditView');
try{const rows=JSON.parse(localStorage.getItem(MUSIC_VIEWS_KEY));if(OpsisFeatureGuide.validMusicViews(rows))musicViews=rows;}catch{}
function persistMusicViews(next){
 if(!OpsisFeatureGuide.validMusicViews(next)||!WaveframeBackup.persist(localStorage,MUSIC_VIEWS_KEY,JSON.stringify(next)))return false;
 musicViews=next;return true;
}
const playlistAdvancedView=document.getElementById('playlistAdvancedView'),playlistRuleEditor=document.getElementById('playlistRuleEditor'),playlistRuleRows=document.getElementById('playlistRuleRows'),playlistRuleMode=document.getElementById('playlistRuleMode'),playlistRuleAdd=document.getElementById('playlistRuleAdd');
const ruleFieldLabels={query:'pld.search',artist:'pld.artist',album:'pld.album',genre:'pld.genre',folder:'pld.folder',year:'tag.year',albumartist:'tag.albumartist',composer:'tag.composer',lyricist:'tag.lyricist',history:'pld.history',duplicates:'pld.duplicates'};
const ruleUi=()=>OpsisFeatureGuide.musicRuleUi(WaveframeBackup.readPreference(localStorage,'waveframe.lang','el'));
function renderMusicRuleEditor(){
 const ui=ruleUi();
 playlistRuleEditor.hidden=!musicRuleDraft;
 playlistAdvancedView.textContent=ui.title;
 if(!musicRuleDraft){playlistRuleRows.replaceChildren();return;}
 document.getElementById('playlistRuleTitle').textContent=ui.title;
 playlistRuleMode.options[0].textContent=ui.all;playlistRuleMode.options[1].textContent=ui.any;playlistRuleMode.value=musicRuleDraft.mode;
 playlistRuleAdd.textContent=ui.add;playlistRuleAdd.disabled=musicRuleDraft.rules.length>=OpsisFeatureGuide.MAX_MUSIC_RULES;
 playlistRuleRows.replaceChildren();
 const option=(select,value,label)=>{const o=document.createElement('option');o.value=value;o.textContent=label;select.append(o);};
 musicRuleDraft.rules.forEach((rule,index)=>{
  const row=document.createElement('div'),field=document.createElement('select'),remove=document.createElement('button');
  row.className='music-rule-row';field.setAttribute('aria-label',ui.title+' '+(index+1));
  for(const key of OpsisFeatureGuide.musicRuleFields)option(field,key,t(ruleFieldLabels[key]));
  field.value=rule.field;
  const value=document.createElement(rule.field==='query'?'input':'select');
  value.setAttribute('aria-label',t(ruleFieldLabels[rule.field])+' '+(index+1));
  if(rule.field==='query'){value.type='search';value.maxLength=160;value.value=rule.value;value.addEventListener('input',()=>{rule.value=value.value;renderPlaylist(false);});}
  else{
   option(value,'',ui.choose);
   const groups=rule.field==='history'?historyGroups():rule.field==='duplicates'?[{key:'yes',label:ui.duplicates},{key:'no',label:ui.unique}]:OpsisFeatureGuide.musicGroups(playlist,rule.field);
   if(rule.value&&!groups.some(g=>g.key===rule.value))groups.push({key:rule.value,label:rule.value==='unknown'?'':rule.value.replace(/^g:/,''),count:0});
   for(const g of groups)option(value,g.key,(g.label||t('pld.unknown'))+(Number.isInteger(g.count)?' ('+g.count+')':''));
   value.value=rule.value;value.addEventListener('change',()=>{rule.value=value.value;renderPlaylist(false);});
  }
  field.addEventListener('change',()=>{rule.field=field.value;rule.value='';renderMusicRuleEditor();renderPlaylist(false);playlistRuleRows.children[index]?.querySelector('select')?.focus();});
  remove.type='button';remove.className='small-btn';remove.textContent=ui.remove;remove.disabled=musicRuleDraft.rules.length<=1;
  remove.addEventListener('click',()=>{musicRuleDraft.rules.splice(index,1);renderMusicRuleEditor();renderPlaylist(false);playlistRuleAdd.focus();});
  row.append(field,value,remove);playlistRuleRows.append(row);
 });
}
function openMusicRuleEditor(row){
 musicRuleDraft=OpsisFeatureGuide.musicViewRuleSet(row);
 selectedAlbum='';renderMusicRuleEditor();renderPlaylist(false);playlistRuleMode.focus();
}
playlistAdvancedView.addEventListener('click',()=>{
 if(musicRuleDraft||playlistGroupField.value==='saved')return;
 openMusicRuleEditor({query:playlistSearch.value,field:playlistGroupField.value,group:playlistGroupValue.value,duplicates:playlistDuplicates.checked});
});
playlistRuleMode.addEventListener('change',()=>{if(musicRuleDraft){musicRuleDraft.mode=playlistRuleMode.value;renderPlaylist(false);}});
playlistRuleAdd.addEventListener('click',()=>{if(!musicRuleDraft||musicRuleDraft.rules.length>=OpsisFeatureGuide.MAX_MUSIC_RULES)return;musicRuleDraft.rules.push({field:'query',value:''});renderMusicRuleEditor();renderPlaylist(false);playlistRuleRows.lastElementChild?.querySelector('select')?.focus();});
function savedGroups(){
 const now=Date.now(),duplicates=musicViews.some(OpsisFeatureGuide.musicViewNeedsDuplicates)?OpsisFeatureGuide.duplicateMusicPaths(playlist):null;
 return musicViews.map(v=>({key:v.name,label:v.name,count:playlist.filter(OpsisFeatureGuide.musicViewMatcher(v,duplicates,playHistory,now)).length}));
}
function selectSavedMusicView(row){
 editingMusicView=null;musicRuleDraft=null;renderMusicRuleEditor();selectedAlbum='';playlistSearch.value='';playlistDuplicates.checked=false;
 playlistGroupField.value='saved';playlistGroupValue.value='';renderPlaylist(false);
 playlistGroupValue.value=row?.name||'';renderPlaylist(false);
}
function saveCurrentView(name,filter,original=null){
 const row={name:name.trim(),...filter};
 const next=original?OpsisFeatureGuide.replaceMusicView(musicViews,original,row):[...musicViews,row];
 if(!next||!persistMusicViews(next))return false;
 selectSavedMusicView(row);return true;
}
playlistEditView.addEventListener('click',()=>{
 const row=playlistGroupField.value==='saved'?musicViews.find(v=>v.name===playlistGroupValue.value):null;
 if(!row||editingMusicView)return;
 editingMusicView=row;
 if(Array.isArray(row.rules)){openMusicRuleEditor(row);return;}
 selectedAlbum='';playlistSearch.value=row.query;playlistDuplicates.checked=row.duplicates;
 playlistGroupField.value=row.field;playlistGroupValue.value='';renderPlaylist(false);
 playlistGroupValue.value=row.group;renderPlaylist(false);
 playlistSearch.focus();
});
playlistCancelEditView.addEventListener('click',()=>{
 if(!editingMusicView&&!musicRuleDraft)return;
 if(!editingMusicView){musicRuleDraft=null;renderMusicRuleEditor();renderPlaylist(false);playlistAdvancedView.focus();return;}
 const original=editingMusicView;
 selectSavedMusicView(musicViews.includes(original)?original:null);
 playlistEditView.focus();
});
playlistSaveView.addEventListener('click',async()=>{
 if(playlistGroupField.value==='saved'&&!musicRuleDraft)return;
 const original=editingMusicView,draft=musicRuleDraft;
 const filter=draft?OpsisFeatureGuide.musicViewRuleSet(draft):{query:playlistSearch.value,field:playlistGroupField.value,group:playlistGroupValue.value,duplicates:playlistDuplicates.checked};
 if(draft?!OpsisFeatureGuide.validMusicRuleSet(filter):!filter.query.trim()&&!filter.group&&!filter.duplicates){await showAlertDialog(t('player.savedViews'),t('player.viewChoose'));return;}
 const name=await showInputDialog(t('player.viewName'),original?.name||'');
 if(typeof name!=='string'||!name.trim()||editingMusicView!==original||musicRuleDraft!==draft)return;
 if(!saveCurrentView(name,filter,original))await showAlertDialog(t('player.savedViews'),t('player.viewInvalid'));
});
playlistDeleteView.addEventListener('click',async()=>{
 const original=playlistGroupField.value==='saved'?musicViews.find(v=>v.name===playlistGroupValue.value):null;
 if(!original||editingMusicView||musicRuleDraft||!await showConfirmDialog(t('player.savedViews'),t('player.viewDeleteConfirm'))||!musicViews.includes(original))return;
 if(persistMusicViews(musicViews.filter(v=>v!==original))){playlistGroupValue.value='';renderPlaylist(false);}
 else await showAlertDialog(t('player.savedViews'),t('player.viewSaveFailed'));
});
function historyGroups(){
 const now=Date.now(),labels={recent:t('pld.recent'),most:t('pld.most'),never:t('pld.never')};
 return OpsisPlayHistory.VIEWS.map(view=>({key:view,label:labels[view],count:playlist.filter(item=>OpsisPlayHistory.matches(playHistory,OpsisFeatureGuide.musicPathKey(item.path),view,now)).length}));
}
function notePlay(item){
 if(!WaveframeBackup.canPersist('waveframe.playHistory')||!OpsisPlayHistory.record(playHistory,OpsisFeatureGuide.musicPathKey(item?.path),Date.now()))return;
 OpsisFeatureGuide.setIfChanged(localStorage,'waveframe.playHistory',OpsisPlayHistory.serialize(playHistory));
 if(musicRuleDraft||['history','saved'].includes(playlistGroupField.value))renderPlaylist(false);
}
playlistHistoryClear.addEventListener('click',()=>{
 if(!WaveframeBackup.canPersist('waveframe.playHistory'))return;
 if(WaveframeBackup.remove(localStorage,'waveframe.playHistory')){playHistory.clear();renderPlaylist(false);}
});
function refreshMusicGroups(){
 const field=playlistGroupField.value,groups=field==='saved'?savedGroups():field==='history'?historyGroups():OpsisFeatureGuide.musicGroups(playlist,field),selected=playlistGroupValue.value;
 // Keep an empty/unavailable original criterion editable rather than silently dropping it.
 if(editingMusicView?.field===field&&editingMusicView.group&&!groups.some(g=>g.key===editingMusicView.group)){
  const key=editingMusicView.group;
  groups.push({key,label:key==='unknown'?'':key.startsWith('g:')?key.slice(2):key,count:0});
 }
 playlistHistoryClear.hidden=field!=='history';
 const signature=JSON.stringify([field,groups]);
 if(signature!==musicGroupSignature){
  musicGroupSignature=signature;playlistGroupValue.replaceChildren();
  const all=document.createElement('option');all.value='';all.textContent=t('pld.all');playlistGroupValue.append(all);
  for(const group of groups){const opt=document.createElement('option');opt.value=group.key;opt.textContent=(group.label||t('pld.unknown'))+' ('+group.count+')';playlistGroupValue.append(opt);}
  if(groups.some(g=>g.key===selected))playlistGroupValue.value=selected;
 }
 playlistGroupField.disabled=!!musicRuleDraft;playlistGroupValue.disabled=!field||!!musicRuleDraft;
 playlistSearch.disabled=playlistDuplicates.disabled=!!musicRuleDraft;
 document.getElementById('playlistSearchClear').disabled=!!musicRuleDraft;
 const savedSelected=field==='saved'&&!!playlistGroupValue.value;
 playlistGroupField.querySelector('option[value="saved"]').disabled=!!editingMusicView;
 playlistSaveView.hidden=field==='saved'&&!musicRuleDraft;playlistSaveView.disabled=!!musicRuleDraft&&!OpsisFeatureGuide.validMusicRuleSet(musicRuleDraft);
 playlistDeleteView.hidden=!savedSelected||!!editingMusicView||!!musicRuleDraft;
 playlistEditView.hidden=!savedSelected||!!editingMusicView||!!musicRuleDraft;
 playlistAdvancedView.hidden=field==='saved'||!!musicRuleDraft;playlistAdvancedView.textContent=ruleUi().title;
 playlistHistoryClear.disabled=!!musicRuleDraft;
 playlistEditView.textContent=OpsisFeatureGuide.musicViewEditLabel(WaveframeBackup.readPreference(localStorage,'waveframe.lang','el'));
 playlistCancelEditView.hidden=!editingMusicView&&!musicRuleDraft;
 playlistSaveView.textContent=t('player.saveView')+(editingMusicView?' · '+editingMusicView.name:'');
}
playlistGroupField.addEventListener('change',()=>{playlistGroupValue.value='';renderPlaylist(false);});
document.addEventListener('waveframe:language-changed',()=>{musicGroupSignature='';renderMusicRuleEditor();renderPlaylist(false);});
playlistGroupValue.addEventListener('change',()=>renderPlaylist(false));
const playlistDuplicates=document.getElementById('playlistDuplicates');
playlistDuplicates.addEventListener('change',()=>renderPlaylist(false));
playlistSearch.addEventListener('input',()=>renderPlaylist(false));
document.getElementById('playlistSearchClear').addEventListener('click',()=>{playlistSearch.value='';renderPlaylist(false);playlistSearch.focus();});
function removeMusicOccurrence(idx){
  if(!Number.isInteger(idx)||idx<0||idx>=playlist.length)return false;
      const removed=playlist[idx];
      // A pending crossfade may still reference the removed item. Cancel its
      // callback before changing indices; keep the actual active slot's item.
      const wasSelected=playlist[currentTrackIndex]===removed;
      const isLoaded=engine.slots.some(slot=>slot.item===removed);
      if(isLoaded&&engine.pendingTransition)engine.cancelCrossfade(true);
      const activeItem=engine.slots[engine.activeSlot].item;
      if(activeItem===removed)engine.pauseActive();
      mixedRemove('audio',idx);playlist.splice(idx, 1);
      musicArtCache.delete(removed);metadataReads.delete(removed);noArtwork.delete(removed);metadataQueue.remove(removed);metadataScanRevision++;
      if(activeItem===removed)currentTrackIndex=-1;
      else if(activeItem&&playlist.includes(activeItem))currentTrackIndex=playlist.indexOf(activeItem);
      else if(wasSelected)currentTrackIndex=-1;
      else if(idx<currentTrackIndex)currentTrackIndex--;
      // Release a removed file even if a paused crossfade slot still holds it.
      for(const slot of engine.slots)if(slot.item===removed)engine.releaseSlotMedia(slot);
      updateTrackNameUi();syncPlayButton();
      renderPlaylist();
  return true;
}
function renderPlaylist(persist=true) {
  const focused=document.activeElement,priorRow=els.playlist.contains(focused)?focused.closest('li'):null;
  const prior=priorRow&&renderedMusicRows.get(priorRow),priorRemove=focused?.classList.contains('remove-track'),priorDetails=focused?.classList.contains('playlist-track-details-btn');
  const scroll=els.playlist.scrollTop,labels=syncLibraryView();
  els.playlist.replaceChildren();
  refreshMusicGroups();
  const query=playlistSearch.value,groupField=playlistGroupField.value,groupKey=playlistGroupValue.value;let visible=0;
  const savedView=groupField==='saved'?musicViews.find(v=>v.name===groupKey):null,now=Date.now();
  const duplicateKeys=(playlistDuplicates.checked||OpsisFeatureGuide.musicViewNeedsDuplicates(musicRuleDraft||savedView))?OpsisFeatureGuide.duplicateMusicPaths(playlist):null;
  const duplicates=playlistDuplicates.checked?duplicateKeys:null;
  const viewMatcher=musicRuleDraft||savedView?OpsisFeatureGuide.musicViewMatcher(musicRuleDraft||savedView,duplicateKeys,playHistory,now):null;
  els.playlistEmptyHint.style.display = playlist.length ? 'none' : 'block';
  const candidates=[];
  playlist.forEach((item, idx) => {
    if(musicRuleDraft){if(viewMatcher(item))candidates.push({item,idx});return;}
    const inGroup=!groupKey||(savedView?viewMatcher(item):groupField==='history'?OpsisPlayHistory.matches(playHistory,OpsisFeatureGuide.musicPathKey(item.path),groupKey,now):OpsisFeatureGuide.musicGroupKey(item,groupField)===groupKey);
    if(!OpsisFeatureGuide.trackMatches(item,query)||!inGroup||(duplicates&&!duplicates.has(OpsisFeatureGuide.musicPathKey(item.path))))return;
    candidates.push({item,idx});
  });
  const mode=els.playlist.dataset.libraryView;
  for(const {item,idx} of renderAlbumBrowser(candidates,mode)){
    visible++;
    const li = document.createElement('li');
    li.className = idx === currentTrackIndex ? 'active' : '';
    renderedMusicRows.set(li,{item,idx});
    // built with the DOM, not innerHTML: file names, tags and restored/imported playlists must never be interpreted as markup
    const info = document.createElement('button'); info.type='button';info.className = 'playlist-track-info';
    info.setAttribute('aria-label',labels.play+': '+item.name);
    if(idx===currentTrackIndex)info.setAttribute('aria-current','true');
    if (item.picture && /^data:image\//.test(item.picture)) { const im = document.createElement('img'); im.className = 'playlist-thumb'; im.alt = ''; im.loading='lazy';im.decoding='async'; im.src = item.picture; info.appendChild(im); }
    else { const fb = document.createElement('span'); fb.className = 'playlist-thumb-fallback'; fb.textContent = '🎵'; info.appendChild(fb); }
    const nm = document.createElement('span'); nm.className = 'playlist-track-name'; nm.textContent = item.name;
    const detail=document.createElement('span');detail.className='playlist-track-detail';
    detail.append(nm);nm.title=item.name;
    const sub=[item.artist,item.album].filter(Boolean).join(' · ');
    if(sub){const meta=document.createElement('span');meta.className='playlist-track-meta';meta.textContent=sub;meta.title=sub;detail.append(meta);}
    info.appendChild(detail); li.appendChild(info);
    li.addEventListener('click', () => playTrackAt(idx));
    const rm = document.createElement('button');
    rm.className = 'remove-track';rm.type='button';
    rm.textContent = '✕';rm.title=labels.remove+': '+item.name;rm.setAttribute('aria-label',rm.title);
    rm.addEventListener('click', (e) => {
      e.stopPropagation();
      removeMusicOccurrence(idx);
    });
    const details=document.createElement('button');details.type='button';details.className='small-btn playlist-track-details-btn';
    details.textContent='ⓘ';details.title=albumLabels().details+': '+item.name;details.setAttribute('aria-label',details.title);
    details.addEventListener('click',e=>{
      e.stopPropagation();inspectedMusicItem=item;inspectedMusicIndex=idx;renderTrackInspector();inspectorClose.focus({preventScroll:true});
    });
    const actions=document.createElement('div');actions.className='playlist-track-actions';actions.append(details,rm);
    li.appendChild(actions);
    els.playlist.appendChild(li);
  }
  renderTrackInspector();
  document.getElementById('playlistSearchCount').textContent=musicRuleDraft||query.trim()||duplicates||groupKey?visible+' / '+playlist.length:'';
  const empty=document.getElementById('playlistNoMatch');empty.textContent=labels.empty;empty.hidden=!playlist.length||visible!==0;
  document.getElementById('playlistLibraryTotal').textContent=visible+' / '+playlist.length;
  els.playlist.scrollTop=scroll;
  if(prior){
   const rows=[...els.playlist.children];
   // Restore focus to the same occurrence when metadata refreshes; after
   // removal prefer the next visible occurrence, then the search field.
   const row=rows.find(node=>{const r=renderedMusicRows.get(node);return r.item===prior.item&&r.idx===prior.idx;})||
    rows.find(node=>renderedMusicRows.get(node).item===prior.item)||
    rows.find(node=>renderedMusicRows.get(node).idx>=prior.idx)||rows.at(-1);
   (row?.querySelector(priorRemove?'.remove-track':priorDetails?'.playlist-track-details-btn':'.playlist-track-info')||playlistSearch).focus({preventScroll:true});
  }
  if(persist)syncMixedQueue();
}

els.crossfade.addEventListener('input', () => { engine.crossfadeSeconds = parseFloat(els.crossfade.value); });

/* ---- effects ---- */
function setKnobPct(knobEl, pct) {
  if (knobEl) knobEl.style.setProperty('--pct', String(Math.max(0, Math.min(1, pct))));
}
els.bassBoost.addEventListener('input', () => {
  const db = parseFloat(els.bassBoost.value);
  engine.setBassBoost(db);
  els.bassBoostVal.textContent = `${db.toFixed(1)} dB`;
  setKnobPct(els.knobBassBoost, db / 12);
});
els.surround.addEventListener('input', () => {
  const pct = parseFloat(els.surround.value);
  engine.setSurround(pct);
  els.surroundVal.textContent = `${Math.round(pct)}%`;
  setKnobPct(els.knobSurround, pct / 100);
});
els.volBoost.addEventListener('input', () => {
  const db = parseFloat(els.volBoost.value);
  engine.setVolumeBoostDb(db);
  els.volBoostVal.textContent = `${db.toFixed(1)} dB`;
  setKnobPct(els.knobVolBoost, db / 12);
});
function syncProfessionalFx(){
  const p=document.getElementById('fxPresence'),b=document.getElementById('fxBalance');
  p.value=String(engine.state.presence);b.value=String(engine.state.balance);document.getElementById('fxCompressorMode').value=engine.state.compressorMode;for(const k of ['reverb','exciter']){document.getElementById('fx_'+k+'Amount').value=String(engine.state[k+'Amount']);document.getElementById('fx_'+k+'Value').textContent=engine.state[k+'Amount']+'%';}
  document.getElementById('fxPresenceValue').textContent=WaveframeAudio.presenceParams(engine.state.presence).gain.toFixed(1)+' dB';
  document.getElementById('fxBalanceValue').textContent=String(engine.state.balance);
}
for(const k of ['reverb','exciter'])document.getElementById('fx_'+k+'Amount').addEventListener('input',e=>{engine.setEffectAmount(k,e.target.value);syncProfessionalFx();});
document.getElementById('fxCompressorMode').addEventListener('change',e=>{engine.setCompressorMode(e.target.value);syncProfessionalFx();});
document.getElementById('fxPresence').addEventListener('input',e=>{engine.setPresence(e.target.value);syncProfessionalFx();});
document.getElementById('fxBalance').addEventListener('input',e=>{engine.setBalance(e.target.value);syncProfessionalFx();});
els.btnResetFx.addEventListener('click', () => {
  engine.resetEffects();syncProfessionalFx();
  els.bassBoost.value = '0'; els.bassBoostVal.textContent = '0 dB'; setKnobPct(els.knobBassBoost, 0);
  els.surround.value = '0'; els.surroundVal.textContent = '0%'; setKnobPct(els.knobSurround, 0);
  els.volBoost.value = '0'; els.volBoostVal.textContent = '0 dB'; setKnobPct(els.knobVolBoost, 0);
  for (const sw of [els.swCompressor, els.swReverb, els.swExciter]) sw.classList.remove('active');
  // Resetting effects must not invalidate an unchanged EQ preset.
});
wireSwitch(els.swMasterEnable, (on) => engine.setMasterEnable(on), engine.state.masterEnabled);
// Two explicit, immutable session snapshots. Reuse the established preset
// application path; no parallel audio graph, no change to the routing policy.
const enhancerAB={A:null,B:null};
let lastABAction=null,abMeasureEpoch=0,abMeasureBusy=false,abMeasureError=false,abMeasured=null,abReferenceFile=null;
function enhancerLabels(){return OpsisFeatureGuide.enhancerUi(WaveframeBackup.readPreference(localStorage,'waveframe.lang','el'));}
function syncEnhancerAB(){
 const labels=enhancerLabels();
 document.getElementById('enhancerABTitle').textContent=labels.ab;
 document.getElementById('enhancerABNotice').textContent=labels.notice;
 document.getElementById('enhancerABStatus').textContent=lastABAction?lastABAction.slot+' — '+labels[lastABAction.kind]:'';
 for(const slot of ['A','B']){
  const card=document.querySelector('[data-ab-slot="'+slot+'"]'),capture=card.querySelector('[data-ab-capture]'),apply=card.querySelector('[data-ab-apply]');
  card.querySelector('[data-ab-state]').textContent=enhancerAB[slot]?labels.captured:labels.empty;
  capture.textContent=labels.capture;capture.setAttribute('aria-label',slot+' — '+labels.capture);
  apply.textContent=labels.apply;apply.setAttribute('aria-label',slot+' — '+labels.apply);apply.disabled=!enhancerAB[slot];
 }
 syncABReference();
}
for(const slot of ['A','B']){
 document.querySelector('[data-ab-capture="'+slot+'"]').addEventListener('click',()=>{
  const snapshot=OpsisFeatureGuide.captureEffects(engine.state);
  if(!snapshot||!WaveframeBackup.validPreset(snapshot))return;
  enhancerAB[slot]=snapshot;abMeasureEpoch++;abMeasured=null;abMeasureError=false;lastABAction={slot,kind:'captured'};syncEnhancerAB();
 });
 document.querySelector('[data-ab-apply="'+slot+'"]').addEventListener('click',()=>{
  const snapshot=enhancerAB[slot];
  if(!snapshot||!WaveframeBackup.validPreset(snapshot))return;
  applyUserPreset(snapshot);lastABAction={slot,kind:'applied'};syncEnhancerAB();
 });
}
let abTemporalSelection=null;
function renderABTemporal(){
 const $=id=>document.getElementById('enhancerABTemporal'+id),ui=OpsisFeatureGuide.abTemporalUi(WaveframeBackup.readPreference(localStorage,'waveframe.lang','el'));
 const box=$(''),level=$('Level'),metric=$('Metric'),slider=$('Window');
 $('Title').textContent=ui.title;$('Time').textContent=ui.time;$('Note').textContent=ui.note;
 level.options[0].textContent=ui.matched;level.options[1].textContent=ui.original;
 metric.options[0].textContent=ui.rms;metric.options[1].textContent=ui.peak;
 level.setAttribute('aria-label',ui.matched+' / '+ui.original);metric.setAttribute('aria-label',ui.rms+' / '+ui.peak);
 const kind=level.value==='original'?'original':'matched',measure=metric.value==='peak'?'peak':'rms';
 const a=abMeasured?.A?.envelope?.[kind],b=abMeasured?.B?.envelope?.[kind];
 const model=WaveframeAudio.abWindowModel(a,b,measure);
 box.hidden=!model;abTemporalSelection=null;
 if(box.hidden){$('A').removeAttribute('d');$('B').removeAttribute('d');$('Values').textContent='';$('Grid').replaceChildren();$('Selection').setAttribute('width','0');slider.value='0';slider.removeAttribute('aria-valuetext');return;}
 const width=312,height=136,x0=40,y0=8,floor=-72;
 const highest=Math.max(0,...[a,b].flatMap(e=>e.windows.map(w=>w[measure]??floor)));
 const ceiling=Math.max(0,Math.ceil(highest/6)*6),x=t=>x0+t/a.duration*width,y=v=>y0+(ceiling-Math.max(floor,v??floor))/(ceiling-floor)*height;
 const element=(tag,attrs,text)=>{const n=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));if(text!==undefined)n.textContent=text;return n;};
 const grid=$('Grid');grid.replaceChildren();
 for(const tick of [...new Set([ceiling,0,-18,-36,-54,floor])]){
  const yy=y(tick);grid.append(element('line',{x1:x0,x2:x0+width,y1:yy,y2:yy,class:'ab-grid-line'}),element('text',{x:x0-4,y:yy+3,'text-anchor':'end',class:'ab-axis-text'},String(tick)));
 }
 for(let i=0;i<=4;i++){
  const t=a.duration*i/4,xx=x(t);grid.append(element('line',{x1:xx,x2:xx,y1:y0,y2:y0+height,class:'ab-grid-line'}),element('text',{x:xx,y:161,'text-anchor':i===0?'start':i===4?'end':'middle',class:'ab-axis-text'},t.toFixed(2)+' s'));
 }
 const path=e=>e.windows.map((w,i)=>(i?'L':'M')+x(w.start).toFixed(2)+' '+y(w[measure]).toFixed(2)+' H'+x(w.end).toFixed(2)).join(' ');
 $('A').setAttribute('d',path(a));$('B').setAttribute('d',path(b));
 slider.max=String(a.windows.length-1);const index=Math.max(0,Math.min(a.windows.length-1,Number(slider.value)||0));slider.value=String(index);
 const wa=a.windows[index],wb=b.windows[index],xx=x((wa.start+wa.end)/2);
 abTemporalSelection={model,x0,width};
 $('Selection').setAttribute('x',String(x(wa.start)));$('Selection').setAttribute('width',String(x(wa.end)-x(wa.start)));
 $('Cursor').setAttribute('x1',String(xx));$('Cursor').setAttribute('x2',String(xx));
 const fmt=v=>v===null?'−∞':v.toFixed(1),value=wa.start.toFixed(3)+'–'+wa.end.toFixed(3)+' s · A '+fmt(wa[measure])+' / B '+fmt(wb[measure])+' dBFS';
 $('Values').textContent=value;slider.setAttribute('aria-valuetext',value);
}
for(const id of ['Level','Metric','Window'])document.getElementById('enhancerABTemporal'+id).addEventListener(id==='Window'?'input':'change',renderABTemporal);
document.getElementById('enhancerABTemporalPlot').addEventListener('click',e=>{
 const selection=abTemporalSelection,svg=e.currentTarget;
 if(!selection||!Number.isFinite(e.clientX)||!Number.isFinite(e.clientY))return;
 const matrix=svg.getScreenCTM();if(!matrix)return;
 let point;
 try{point=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());}catch{return;}
 if(!Number.isFinite(point.x)||!Number.isFinite(point.y)||point.x<selection.x0||point.x>selection.x0+selection.width||point.y<8||point.y>144)return;
 const index=selection.model.indexAt((point.x-selection.x0)/selection.width*selection.model.duration);
 if(index===null)return;
 const slider=document.getElementById('enhancerABTemporalWindow');
 slider.value=String(index);renderABTemporal();slider.focus({preventScroll:true});
});
function syncABReference(){
 const $=id=>document.getElementById('enhancerAB'+id),lang=WaveframeBackup.readPreference(localStorage,'waveframe.lang','el'),ui=OpsisFeatureGuide.abReferenceUi(lang),common=OpsisFeatureGuide.catalogUi(lang);
 const source=OpsisFeatureGuide.abSourceUi(lang);
 $('FileLabel').textContent=source.title;$('FileNote').textContent=source.note;$('FileReset').textContent=source.reset;$('FilePick').textContent=source.pick;
 const fileName=abReferenceFile?abReferenceFile.name:source.synthetic;
 if($('FileName').textContent!==fileName)$('FileName').textContent=fileName;
 $('File').disabled=abMeasureBusy;$('FilePick').disabled=abMeasureBusy;$('FileReset').disabled=abMeasureBusy||!abReferenceFile;
 $('ReferenceTitle').textContent=ui.title;$('ReferenceNote').textContent=abReferenceFile?source.note:ui.note;
 $('FileNote').hidden=!!abReferenceFile;$('Measure').textContent=ui.title;$('Measure').disabled=abMeasureBusy||!enhancerAB.A||!enhancerAB.B;
 $('Measures').hidden=!abMeasured;
 $('ReferenceStatus').textContent=abMeasureBusy?common.scanning:abMeasureError?(abReferenceFile?source.error:common.error):abMeasured?'Δ LUFS = '+Math.abs(abMeasured.A.matched-abMeasured.B.matched).toFixed(2):'';
 if(abMeasured)for(const slot of ['A','B'])for(const [id,k] of [['Original','lufs'],['Peak','peak'],['Attenuation','attenuation'],['Matched','matched'],['MatchedPeak','matchedPeak']])$(slot+id).textContent=abMeasured[slot][k].toFixed(2);
 renderABTemporal();
}
async function decodeABReference(file){
 if(!file||!Number.isSafeInteger(file.size)||file.size<44||file.size>8*1024*1024)throw Error('reference-size');
 const bytes=await file.arrayBuffer(),info=WaveframeAudio.abWavReferenceInfo(new Uint8Array(bytes));
 if(!info)throw Error('reference-format');
 const rate=48000,decoded=await new OfflineAudioContext(1,1,rate).decodeAudioData(bytes);
 if(decoded.numberOfChannels!==info.channels||decoded.sampleRate!==rate||Math.abs(decoded.duration-info.seconds)>.02||decoded.length>rate*30+1)throw Error('reference-decode');
 const frames=Math.min(decoded.length,rate*3),buffer=new AudioBuffer({length:frames,numberOfChannels:2,sampleRate:rate});
 // Duplicate mono to stereo, as the normal graph does; never retain source bytes.
 for(let ch=0;ch<2;ch++)buffer.copyToChannel(decoded.getChannelData(Math.min(ch,info.channels-1)).subarray(0,frames),ch);
 return buffer;
}
function changeABReference(file){
 abReferenceFile=file||null;abMeasureEpoch++;abMeasured=null;abMeasureError=false;syncABReference();
}
document.getElementById('enhancerABFilePick').addEventListener('click',()=>{if(!abMeasureBusy)document.getElementById('enhancerABFile').click();});
document.getElementById('enhancerABFile').addEventListener('change',e=>changeABReference(e.target.files?.[0]));
document.getElementById('enhancerABFileReset').addEventListener('click',()=>{document.getElementById('enhancerABFile').value='';changeABReference(null);});
async function runABReference(){
 if(abMeasureBusy||!enhancerAB.A||!enhancerAB.B)return;
 const epoch=abMeasureEpoch,snapshots={...enhancerAB},reference=abReferenceFile;abMeasureBusy=true;abMeasureError=false;abMeasured=null;syncABReference();
 try{
  const rate=48000;
  let buffer;
  if(reference)buffer=await decodeABReference(reference);
  else{
   // Default original bounded stereo reference, no file or audible playback.
   const frames=rate*3;buffer=new AudioBuffer({length:frames,numberOfChannels:2,sampleRate:rate});
   for(let ch=0;ch<2;ch++){
    const data=buffer.getChannelData(ch);
    for(let i=0;i<frames;i++){const t=i/rate,fade=Math.max(0,Math.min(1,t/.04,(3-t)/.04));data[i]=fade*(.065*Math.sin(2*Math.PI*80*t)+.055*Math.sin(2*Math.PI*440*t+ch*.3)+.035*Math.sin(2*Math.PI*3200*t+ch*.7))*(.8+.2*Math.sin(2*Math.PI*.7*t));}
   }
  }
  if(epoch!==abMeasureEpoch)return;
  const results={};
  for(const slot of ['A','B']){
   if(epoch!==abMeasureEpoch)return;
   const rendered=await engine.renderOffline(buffer,{rate,tempo:1,effects:snapshots[slot]});
   if(epoch!==abMeasureEpoch)return;
   const channels=Array.from({length:rendered.numberOfChannels},(_,ch)=>rendered.getChannelData(ch));
   results[slot]={channels,lufs:WaveframeAudio.integratedLufs(channels,rate),peak:WaveframeAudio.truePeakDb(channels)};
   await new Promise(resolve=>setTimeout(resolve,0));
  }
  const plan=OpsisFeatureGuide.abAttenuationPlan(results.A,results.B);if(!plan)throw Error('unmeasurable');
  const measured={};
  for(const slot of ['A','B']){
   if(epoch!==abMeasureEpoch)return;
   const r=results[slot],gain=WaveframeAudio.dbToLinear(plan[slot]);
   const attenuated=r.channels.map(c=>Float32Array.from(c,v=>v*gain));
   const matched=WaveframeAudio.integratedLufs(attenuated,rate),matchedPeak=WaveframeAudio.truePeakDb(attenuated);
   if(!Number.isFinite(matched)||!Number.isFinite(matchedPeak)||matchedPeak>-.99)throw Error('unmeasurable');
   const originalEnvelope=WaveframeAudio.abTemporalEnvelope(r.channels,rate),matchedEnvelope=WaveframeAudio.abTemporalEnvelope(attenuated,rate);
   if(!originalEnvelope||!matchedEnvelope)throw Error('unmeasurable-envelope');
   measured[slot]={lufs:r.lufs,peak:r.peak,attenuation:plan[slot],matched,matchedPeak,envelope:{original:originalEnvelope,matched:matchedEnvelope}};
  }
  if(epoch===abMeasureEpoch)abMeasured=measured;
 }catch{if(epoch===abMeasureEpoch)abMeasureError=true;}
 finally{abMeasureBusy=false;syncABReference();}
}
document.getElementById('enhancerABMeasure').addEventListener('click',()=>void runABReference());
document.addEventListener('waveframe:language-changed',syncEnhancerAB);
syncEnhancerAB();
// Share read-only device enumeration with FxSound detection; never request
// microphone access, assign sinkId, or start sound to discover a device.
let audioDeviceQuery=null;
function readAudioDevices(){
 if(audioDeviceQuery)return audioDeviceQuery;
 audioDeviceQuery=Promise.resolve().then(()=>navigator.mediaDevices?.enumerateDevices?.()||[]).catch(()=>[]).finally(()=>{audioDeviceQuery=null;});
 return audioDeviceQuery;
}
(function mountOutputProfiles(){
 const $=id=>document.getElementById('enhancerDevice'+id),key='waveframe.audio.outputProfiles';
 let profiles=[],available=true,devices=[],selected='',epoch=0,busy=false,message='',opened=false;
 try{const raw=localStorage.getItem(key);if(raw!==null){const value=JSON.parse(raw);available=OpsisFeatureGuide.validOutputProfiles(value);profiles=available?value:[];}}catch{available=false;}
 const labels=()=>OpsisFeatureGuide.deviceProfileUi(WaveframeBackup.readPreference(localStorage,'waveframe.lang','el'));
 function render(){
  const l=labels(),ab=enhancerLabels(),select=$('Select'),row=profiles.find(r=>r.key===selected);
  $('Title').textContent=l.title;$('Label').textContent=l.device;$('Notice').textContent=l.notice;
  $('Refresh').textContent=OpsisFeatureGuide.catalogUi(WaveframeBackup.readPreference(localStorage,'waveframe.lang','el')).refresh;
  $('Save').textContent=ab.capture;$('Apply').textContent=ab.apply;$('Delete').textContent=t('vp.remove');$('Clear').textContent=t('vp.clear');
  const signature=JSON.stringify([l.choose,devices.map(r=>[r.key,r.label])]);
  if(select.dataset.signature!==signature){select.dataset.signature=signature;select.replaceChildren(new Option(l.choose,''));for(const d of devices)select.add(new Option(d.label,d.key));}
  select.value=selected;const locked=busy||!available||!WaveframeBackup.canPersist(key),present=devices.some(d=>d.key===selected);
  $('Refresh').disabled=busy;select.disabled=busy||!devices.length;
  $('Save').disabled=locked||!present||(!row&&profiles.length>=32);$('Apply').disabled=locked||!present||!row;$('Delete').disabled=locked||!present||!row;$('Clear').disabled=busy||(available&&!profiles.length);
  $('Status').textContent=(message?l[message]:!available?l.error:busy?l.scanning:!opened?l.choose:!devices.length?l.empty:row?ab.captured:l.choose)+' · '+profiles.length+'/32';
 }
 async function list(){
  const candidates=OpsisFeatureGuide.outputProfileCandidates(await readAudioDevices());
  if(!globalThis.crypto?.subtle)return [];
  const rows=await Promise.all(candidates.map(async d=>{
   const bytes=new TextEncoder().encode(d.id),digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
   return {key:Array.from(digest,v=>v.toString(16).padStart(2,'0')).join(''),label:d.label};
  }));
  // Exclude duplicate labels rather than imply an ambiguous hardware identity.
  const counts=new Map();for(const r of rows)counts.set(r.label,(counts.get(r.label)||0)+1);
  return rows.filter(r=>counts.get(r.label)===1);
 }
 function persist(next){
  if(!available||!OpsisFeatureGuide.validOutputProfiles(next)||!WaveframeBackup.persist(localStorage,key,JSON.stringify(next)))return false;
  profiles=next;return true;
 }
 async function perform(kind){
  if(busy)return;busy=true;message='';opened=true;const revision=++epoch,old=selected;render();
  try{
   const current=await list();if(revision!==epoch)return;
   devices=current;selected=current.some(r=>r.key===old)?old:'';
   if(kind==='refresh')return;
   if(!selected||!available||!WaveframeBackup.canPersist(key)){message='empty';return;}
   const row=profiles.find(r=>r.key===selected);
   if(kind==='save'){
    const next=OpsisFeatureGuide.storeOutputProfile(profiles,selected,engine.state);
    message=next&&persist(next)?'saved':'error';
   }else if(kind==='apply'&&row){
    // No OS output switch, no auto-application, no change to volume/routing.
    applyUserPreset(row.snapshot);message='applied';
   }else if(kind==='delete'&&row){
    if(await showConfirmDialog(labels().title,t('vp.remove'))&&revision===epoch)message=persist(profiles.filter(r=>r.key!==selected))?'removed':'error';
   }
  }catch{message='error';}finally{busy=false;render();}
 }
 $('Select').addEventListener('change',()=>{selected=$('Select').value;message='';render();});
 for(const [id,kind] of [['Refresh','refresh'],['Save','save'],['Apply','apply'],['Delete','delete']])$(id).addEventListener('click',()=>{if(!$(id).disabled)void perform(kind);});
 $('Clear').addEventListener('click',async()=>{if(busy)return;busy=true;render();try{if(await showConfirmDialog(labels().title,t('vp.clear'))){if(WaveframeBackup.remove(localStorage,key)){profiles=[];available=true;message='removed';}else message='error';}}finally{busy=false;render();}});
 navigator.mediaDevices?.addEventListener('devicechange',()=>{epoch++;devices=[];selected='';message='changed';render();});
 document.addEventListener('waveframe:language-changed',render);render();
})();
// User-selected live DSP policy. Never switch OS devices or alter export settings.
(() => {
  const panel=document.getElementById('fxSoundNotice'),status=document.getElementById('fxSoundStatus'),bypass=document.getElementById('fxSoundBypass'),select=document.getElementById('fxSoundMode');
  let installed=null,running=null,route=false,deviceSeen=false,revision=0;
  let mode='native';try{const saved=localStorage.getItem('waveframe.fxSoundMode');if(['native','external','auto'].includes(saved))mode=saved;}catch{}
  select.value=mode;
  function show() {
    panel.hidden=false; // manual external processing remains available even without detected FxSound
    engine.setRouteBypass(WaveframeAudio.routeBypass(mode,route));
    const state=(value,yes)=>t(value===true?yes:value===false?'fxs.notDetected':'fxs.unknown');
    const details=[t('fxs.installed').replace('{x}',state(installed,'fxs.yes')),t('fxs.process').replace('{x}',state(running,'fxs.detected')),t('fxs.output').replace('{x}',t(route?'fxs.byName':'fxs.unconfirmed'))];
    details.push(t(engine.state.routeBypass?'fxs.bypassed':'fxs.retained'),t('fxs.notVerified'));
    status.textContent=details.join(' · ');
    select.options[0].textContent=t('enhance.dspNative');
    select.options[1].textContent=t('enhance.dspExternal');
    select.options[2].textContent=t('enhance.dspAuto');
    bypass.textContent=t('enhance.dspBypass');
  }
  function change(){mode=select.value;WaveframeBackup.persist(localStorage,'waveframe.fxSoundMode',mode);show();refreshDetection();}
  async function devices(){
    const n=++revision;const list=await readAudioDevices();
    if(n!==revision)return;
    deviceSeen=list.some(d=>d.kind==='audiooutput'&&/fxsound/i.test(d.label));
    route=list.some(d=>d.kind==='audiooutput'&&d.deviceId==='default'&&/fxsound/i.test(d.label));show();
  }
  let detectPending=null;
  function detect(){if(detectPending)return detectPending;detectPending=window.waveframe.fxSoundStatus().catch(()=>null).then(r=>{installed=r?.installed??null;running=r?.running??null;show();}).finally(()=>{detectPending=null;});return detectPending;}
  function refreshDetection(){if(mode==='auto'||document.getElementById('tab-enhance').classList.contains('active')){void devices();void detect();}}
  const experimental=document.getElementById('experimentalWorklet'),workletStatus=document.getElementById('experimentalWorkletStatus');
  let wasmBytes=null;
  function showWorklet(failed=false){
    experimental.textContent=t(engine.workletPreference?'dsp.returnWebAudio':'dsp.experimentalWasm');
    workletStatus.hidden=!wasmBytes;
    workletStatus.textContent=failed?t('dsp.wasmFailed'):t('dsp.experimentalMode').replace('{x}',engine.dspRouteGate?.target||'web');
  }
  window.waveframe.experimentalWorkletBytes().then(bytes=>{
    if(bytes instanceof Uint8Array){wasmBytes=bytes;experimental.hidden=false;showWorklet();}
  }).catch(()=>{});
  experimental.addEventListener('click',async()=>{
    if(!wasmBytes||experimental.disabled)return;
    experimental.disabled=true;
    try{
      if(engine.workletPreference){engine.disableExperimentalWorklet();showWorklet();}
      else{engine.resume();showWorklet(!(await engine.enableExperimentalWorklet(wasmBytes)));}
    }finally{experimental.disabled=false;}
  });
  document.addEventListener('waveframe:language-changed',()=>{if(wasmBytes)showWorklet();});
  window.addEventListener('waveframe:worklet-failed',()=>showWorklet(true));
  window.addEventListener('waveframe:dsp-route-changed',()=>{if(wasmBytes)showWorklet();});
  const inventoryButton=document.getElementById('audioEndpointInventory'),inventoryReport=document.getElementById('audioEndpointReport');
  inventoryButton.addEventListener('click',async()=>{
    inventoryButton.disabled=true;inventoryReport.hidden=false;
    const greek=document.documentElement.lang==='el';
    inventoryReport.textContent=greek?'Ανάγνωση συσκευών…':'Reading devices…';
    try{
      const data=await window.waveframe.audioEndpoints();
      if(!data){inventoryReport.textContent=greek?'Μη διαθέσιμη ανίχνευση Core Audio.':'Core Audio inventory unavailable.';return;}
      const states=greek?{1:'Ενεργή',2:'Απενεργοποιημένη',4:'Απούσα',8:'Αποσυνδεδεμένη'}:{1:'Active',2:'Disabled',4:'Not present',8:'Unplugged'};
      const roles=greek?['Κονσόλα','Πολυμέσα','Επικοινωνίες']:['Console','Multimedia','Communications'];
      const lines=data.rows.map(row=>row.name+' — '+states[row.state]+[row.console,row.multimedia,row.communications].map((on,i)=>on?' · '+roles[i]:'').join(''));
      if(!lines.length)lines.push(greek?'Δεν εντοπίστηκαν έξοδοι.':'No rendering endpoints found.');
      if(data.partial||data.rolesKnown.some(x=>!x))lines.push(greek?'Μερικά στοιχεία δεν ήταν διαθέσιμα.':'Some information was unavailable.');
      lines.push(greek?'Μόνο ανάγνωση — καμία αλλαγή εξόδου ή επιβεβαίωση APO.':'Read only — no output change or APO verification.');
      inventoryReport.textContent=lines.join('\n');
    }catch{inventoryReport.textContent=greek?'Αποτυχία ανάγνωσης.':'Inventory failed.';}finally{inventoryButton.disabled=false;}
  });
  select.addEventListener('change',change);
  bypass.addEventListener('click',()=>{select.value='external';change();});
  navigator.mediaDevices?.addEventListener('devicechange',refreshDetection);
  window.addEventListener('focus',refreshDetection);
  window.addEventListener('waveframe:tab-selected',e=>{if(e.detail==='enhance')refreshDetection();});
  document.addEventListener('waveframe:language-changed',show);
  show();refreshDetection();
})();
// Switches are <button>s: expose them as role=switch and keep aria-checked in step with the 'active' class (whoever toggles it).
function wireSwitch(btn, onChange, initial = false) {
  btn.setAttribute('role', 'switch');
  btn.classList.toggle('active', initial);
  const sync = () => btn.setAttribute('aria-checked', btn.classList.contains('active') ? 'true' : 'false');
  sync();
  new MutationObserver(sync).observe(btn, { attributes: true, attributeFilter: ['class'] });
  btn.addEventListener('click', () => {
    const on = !btn.classList.contains('active');
    btn.classList.toggle('active', on);
    onChange(on);
  });
}
function setSwitchState(btn, on, onChange) {
  btn.classList.toggle('active', on);
  onChange(on);
}
wireSwitch(els.swCompressor, (on) => engine.setCompressor(on), engine.state.compressor);
wireSwitch(els.swReverb, (on) => engine.setReverb(on), engine.state.reverb);
wireSwitch(els.swExciter, (on) => engine.setExciter(on), engine.state.exciter);
wireSwitch(document.getElementById('swNormalize'), (on) => {
  engine.setNormalizationEnabled(on);
  const item = playlist[currentTrackIndex];
  engine.setNormalizationGain(item && typeof item.normGain === 'number' ? item.normGain : 1);
  if(on)requestLoudness(item);else loudnessNext=null;
}, engine.state.normalizationEnabled);
wireSwitch(els.swPreservePitch, (on) => engine.setPreservePitch(on), engine.state.preservePitch);
els.tempo.addEventListener('input', () => {
  const rate = parseFloat(els.tempo.value);
  engine.setTempo(rate);
  els.tempoVal.textContent = `${rate.toFixed(2)}x`;
});
/* Scoped reset controls reuse the real input/switch handlers exactly once. */
const resetControlLabels={bassBoost:'enhance.bassBoost',surround:'enhance.surround',volBoost:'enhance.volBoost',fxPresence:'enhance.voicePresence',fxBalance:'ui.balance',fxCompressorMode:'enhance.compressor',swCompressor:'enhance.compressor',swReverb:'enhance.reverb',fx_reverbAmount:'enhance.reverb',swExciter:'enhance.exciter',fx_exciterAmount:'enhance.exciter',tempo:'enhance.tempo',swPreservePitch:'enhance.preservePitch',swNormalize:'enhance.normalize'};
function resetEnhancerScope(scope){
 for(const [id,value] of OpsisFeatureGuide.enhancerResetPlan(scope)){
  const input=document.getElementById(id);
  if(!input||input.disabled)continue;
  if(typeof value==='boolean'){
   if(input.classList.contains('active')!==value)input.click();
  }else if(input.value!==String(value)){
   input.value=String(value);input.dispatchEvent(new Event(input.tagName==='SELECT'?'change':'input',{bubbles:true}));
  }
 }
}
for(const id of Object.keys(resetControlLabels)){
 const input=document.getElementById(id),button=document.createElement('button');
 button.type='button';button.className='small-btn enhancer-control-reset';button.dataset.resetControl=id;button.textContent='↺';
 button.addEventListener('click',()=>resetEnhancerScope(id));
 // Never nest the new button inside a wrapping label (pitch).
 const parent=input.closest('label');
 if(parent){parent.insertAdjacentElement('afterend',button);}else input.insertAdjacentElement('afterend',button);
}
document.getElementById('btnResetEq').addEventListener('click',()=>{
 const bands=Array(EQ_FREQS.length).fill(0);
 if(engine.state.eqBands.some(db=>db!==0))engine.applyEqBands(bands);
 setEqUi(bands);activePresetKey='flat';highlightActivePreset();
 if(!eqCurveCanvas.classList.contains('dep-hidden'))drawEqCurve();
});
document.getElementById('btnResetBasicFx').addEventListener('click',()=>resetEnhancerScope('basic'));
document.getElementById('btnResetAdvancedFx').addEventListener('click',()=>resetEnhancerScope('advanced'));
function syncEnhancerResetLabels(){
 const lang=WaveframeBackup.readPreference(localStorage,'waveframe.lang','el'),labels=OpsisFeatureGuide.enhancerResetUi(lang);
 for(const [id,key] of [['btnResetEq','eq'],['btnResetBasicFx','basic'],['btnResetAdvancedFx','advanced'],['btnResetFx','all']])document.getElementById(id).textContent=labels[key];
 for(const button of document.querySelectorAll('[data-reset-control]')){
  const id=button.dataset.resetControl,label=labels.reset+' — '+t(resetControlLabels[id])+(id.endsWith('Amount')?' (%)':id==='fxCompressorMode'?' — '+t('ui.mode'):'');
  button.title=label;button.setAttribute('aria-label',label);
 }
 for(const button of document.querySelectorAll('[data-eq-reset]')){
  const label=labels.reset+' — '+EQ_FREQS[Number(button.dataset.eqReset)]+' Hz';
  button.title=label;button.setAttribute('aria-label',label);
 }
}
document.addEventListener('waveframe:language-changed',syncEnhancerResetLabels);syncEnhancerResetLabels();

/* ---- settings: language carousel ---- */
const langCarousel = document.getElementById('langCarousel');
const langTrack = document.getElementById('langTrack');
const langArrowLeft = document.getElementById('langArrowLeft');
const langArrowRight = document.getElementById('langArrowRight');
const langPickPrev = document.getElementById('langPickPrev');
const langPickNext = document.getElementById('langPickNext');

LANGUAGES.forEach((lang) => {
  const btn = document.createElement('button');
  btn.className = 'lang-card';
  btn.type = 'button';
  btn.dataset.lang = lang.code;
  btn.setAttribute('aria-pressed',String(lang.code===currentLang));
  btn.innerHTML = `<span class="lang-flag">${lang.flag}</span><span class="lang-name">${lang.name}</span>`;
  langTrack.appendChild(btn);
});

function syncLangActiveCard() {
  [...langTrack.children].forEach((c) => {
    const active=c.dataset.lang===currentLang;
    c.classList.toggle('active',active);
    c.setAttribute('aria-pressed',String(active));
  });
}
function languageScrollBehavior() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth';
}

let langPickTimeout = null;
function positionLangPickArrows(card) {
  const wrapRect = langCarousel.getBoundingClientRect();
  const cardRect = card.getBoundingClientRect();
  const midY = cardRect.top + cardRect.height / 2 - wrapRect.top;
  langPickPrev.style.top = `${midY}px`;
  langPickNext.style.top = `${midY}px`;
  langPickPrev.style.left = `${cardRect.left - wrapRect.left - 13}px`;
  langPickNext.style.left = `${cardRect.right - wrapRect.left - 13}px`;
}

function pickLanguageAt(index, { confirm = false } = {}) {
  const cards = [...langTrack.children];
  const clamped = Math.max(0, Math.min(cards.length - 1, index));
  const card = cards[clamped];
  cards.forEach((c) => c.classList.remove('picked'));
  card.classList.add('picked');
  langTrack.classList.add('picking');
  card.scrollIntoView({ behavior: languageScrollBehavior(), inline: 'center', block: 'nearest' });
  positionLangPickArrows(card);
  langPickPrev.classList.toggle('visible', clamped > 0);
  langPickNext.classList.toggle('visible', clamped < cards.length - 1);
  if (confirm) {
    setLanguage(card.dataset.lang);
    syncLangActiveCard();
  }
  clearTimeout(langPickTimeout);
  langPickTimeout = setTimeout(() => {
    langTrack.classList.remove('picking');
    langPickPrev.classList.remove('visible');
    langPickNext.classList.remove('visible');
    cards.forEach((c) => c.classList.remove('picked'));
  }, 900);
}

langTrack.addEventListener('click', (e) => {
  const card = e.target.closest('.lang-card');
  if (!card) return;
  pickLanguageAt([...langTrack.children].indexOf(card), { confirm: true });
});
langPickPrev.addEventListener('click', (e) => {
  e.stopPropagation();
  const current = [...langTrack.children].findIndex((c) => c.classList.contains('picked'));
  pickLanguageAt(current - 1, { confirm: true });
});
langPickNext.addEventListener('click', (e) => {
  e.stopPropagation();
  const current = [...langTrack.children].findIndex((c) => c.classList.contains('picked'));
  pickLanguageAt(current + 1, { confirm: true });
});
langArrowLeft.addEventListener('click', () => langTrack.scrollBy({ left: -160, behavior: languageScrollBehavior() }));
langArrowRight.addEventListener('click', () => langTrack.scrollBy({ left: 160, behavior: languageScrollBehavior() }));

document.addEventListener('waveframe:language-changed', () => {
  syncLangActiveCard();
  renderPresetGrid();
  renderUserPresets();
});

const btnThemeToggle = document.getElementById('btnThemeToggle');

const SKINS = [
  { key: 'midnight', name: 'Midnight', isLight: false, swatch: 'linear-gradient(135deg, #14141f, #6366f1)' },
  { key: 'light', name: 'Daylight', isLight: true, swatch: 'linear-gradient(135deg, #ffffff, #a5b4fc)' },
  { key: 'retro', name: 'Retro LCD', isLight: false, swatch: 'linear-gradient(135deg, #001a00, #39ff14)' },
  { key: 'sunset', name: 'Sunset', isLight: false, swatch: 'linear-gradient(135deg, #2a1625, #f97316)' },
  { key: 'mono', name: 'Monochrome', isLight: false, swatch: 'linear-gradient(135deg, #1c1c20, #9ca3af)' },
  { key: 'ocean', name: 'Ocean', isLight: false, swatch: 'linear-gradient(135deg, #071b26, #22b8cf)' },
  { key: 'forest', name: 'Forest', isLight: false, swatch: 'linear-gradient(135deg, #0c1f14, #22c55e)' },
  { key: 'rose', name: 'Rose', isLight: false, swatch: 'linear-gradient(135deg, #22101a, #ec4899)' },
  { key: 'amber', name: 'Amber', isLight: false, swatch: 'linear-gradient(135deg, #1c1305, #f59e0b)' },
  { key: 'ice', name: 'Ice', isLight: true, swatch: 'linear-gradient(135deg, #eef7fb, #0ea5e9)' },
  { key: 'lavender', name: 'Lavender', isLight: true, swatch: 'linear-gradient(135deg, #f3effb, #a855f7)' },
  { key: 'crimson', name: 'Crimson', isLight: false, swatch: 'linear-gradient(135deg, #1a0808, #ef4444)' },
  { key: 'emerald', name: 'Emerald', isLight: false, swatch: 'linear-gradient(135deg, #04120e, #10b981)' },
  { key: 'slate', name: 'Slate', isLight: false, swatch: 'linear-gradient(135deg, #10151c, #64748b)' },
  { key: 'coral', name: 'Coral', isLight: true, swatch: 'linear-gradient(135deg, #fff1ec, #fb7185)' },
  { key: 'neon', name: 'Neon', isLight: false, swatch: 'linear-gradient(135deg, #06040f, #d946ef)' },
  { key: 'sepia', name: 'Sepia', isLight: true, swatch: 'linear-gradient(135deg, #f2e8d5, #92400e)' },
  { key: 'graphite', name: 'Graphite', isLight: false, swatch: 'linear-gradient(135deg, #08090b, #a1a1aa)' },
  { key: 'mint', name: 'Mint', isLight: true, swatch: 'linear-gradient(135deg, #eafbf4, #14b8a6)' },
  { key: 'solar', name: 'Solar', isLight: false, swatch: 'linear-gradient(135deg, #1b1406, #eab308)' },
];
SKINS.forEach((skin) => {
  const card = document.createElement('button');
  card.className = 'skin-card' + (skin.key === 'midnight' ? ' active' : '');
  card.dataset.theme = skin.key;
  card.setAttribute('aria-pressed',String(skin.key==='midnight'));
  card.innerHTML = `<span class="skin-swatch"></span><span>${skin.name}</span>`;
  card.querySelector('.skin-swatch').style.background = skin.swatch;
  els.skinGrid.appendChild(card);
});
function isLightSkin(theme) {
  const skin = SKINS.find((s) => s.key === theme);
  return skin ? skin.isLight : false;
}

const surfaceMode = document.getElementById('surfaceMode');
const surfaceState = document.getElementById('surfaceState');
const savedSurface = WaveframeBackup.readPreference(localStorage,'waveframe.material','none');
const treatmentKey='waveframe.visualTreatment',treatmentSeg=document.getElementById('visualTreatmentSeg');
const treatmentTransparency=window.matchMedia('(prefers-reduced-transparency: no-preference)'),treatmentForcedColors=window.matchMedia('(forced-colors: active)');
let visualTreatment=WaveframeBackup.readPreference(localStorage,treatmentKey,'standard');
function syncVisualTreatment(){
 const root=document.documentElement,labels=OpsisFeatureGuide.glassUi(WaveframeBackup.readPreference(localStorage,'waveframe.lang','el'));
 const effective=OpsisFeatureGuide.visualTreatmentState(visualTreatment,{backdrop:CSS.supports('backdrop-filter','blur(1px)'),transparency:treatmentTransparency.matches,forcedColors:treatmentForcedColors.matches,restricted:root.hasAttribute('data-solid-surface')});
 root.dataset.visualTreatment=visualTreatment;root.dataset.visualTreatmentEffective=effective;
 for(const [id,key] of [['visualTreatmentLabel','title'],['windowMaterialLabel','material'],['visualTreatmentHint','hint']])document.getElementById(id).textContent=labels[key];
 for(const button of treatmentSeg.querySelectorAll('button[data-treatment]')){
  button.textContent=labels[button.dataset.treatment];
  button.classList.toggle('active',button.dataset.treatment===visualTreatment);
  button.setAttribute('aria-pressed',String(button.dataset.treatment===visualTreatment));
 }
 document.getElementById('visualTreatmentStatus').textContent=effective==='glass'?labels.active:effective==='solid'?labels.solid:'';
}
treatmentSeg.addEventListener('click',e=>{
 const button=e.target.closest('button[data-treatment]');
 if(!button||!treatmentSeg.contains(button)||!['standard','signatureglass'].includes(button.dataset.treatment))return;
 visualTreatment=button.dataset.treatment;
 WaveframeBackup.persist(localStorage,treatmentKey,visualTreatment);syncVisualTreatment();
});
treatmentTransparency.addEventListener('change',syncVisualTreatment);
treatmentForcedColors.addEventListener('change',syncVisualTreatment);
document.addEventListener('waveframe:language-changed',syncVisualTreatment);
syncVisualTreatment();
surfaceMode.value = ['mica','acrylic'].includes(savedSurface) ? savedSurface : 'none';
function renderSurfaceState() {
  const root = document.documentElement;
  const actual = root.dataset.material || 'none';
  surfaceState.textContent = actual === 'none'
    ? (surfaceMode.value === 'none' ? '' : '↳ ' + t('settings.layoutDefault'))
    : '✓ ' + (actual === 'mica' ? 'Mica' : 'Acrylic');
}
window.waveframe?.onMaterial?.((value, restricted) => {
  const root = document.documentElement;
  root.dataset.material = ['mica','acrylic'].includes(value) ? value : 'none';
  root.toggleAttribute('data-solid-surface', restricted);
  renderSurfaceState();syncVisualTreatment();
});
surfaceMode.addEventListener('change', () => {
  WaveframeBackup.persist(localStorage,'waveframe.material',surfaceMode.value);
  // Never keep a success badge from the previous material while waiting for the OS.
  document.documentElement.dataset.material='none';
  document.documentElement.toggleAttribute('data-solid-surface',true);
  surfaceState.textContent='';syncVisualTreatment();
  window.waveframe?.sendThemeChange?.(document.documentElement.dataset.theme || 'midnight', surfaceMode.value);
});
document.addEventListener('waveframe:language-changed', renderSurfaceState);

function applySkin(theme) {
  document.documentElement.dataset.theme = theme;
  WaveframeBackup.persist(localStorage,'waveframe.skin', theme);
  [...els.skinGrid.children].forEach((b) => {const selected=b.dataset.theme===theme;b.classList.toggle('active',selected);b.setAttribute('aria-pressed',String(selected));});
  const light = isLightSkin(theme);
  btnThemeToggle.textContent = light ? '🌙' : '☀️';
  if (!light) WaveframeBackup.persist(localStorage,'waveframe.lastDarkSkin', theme);
  window.waveframe?.sendThemeChange?.(theme, surfaceMode.value);
}

els.skinGrid.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-theme]');
  if (!btn) return;
  applySkin(btn.dataset.theme);
});

btnThemeToggle.addEventListener('click', () => {
  const current = document.documentElement.dataset.theme;
  if (isLightSkin(current)) {
    applySkin(WaveframeBackup.readPreference(localStorage,'waveframe.lastDarkSkin','midnight'));
  } else {
    applySkin('light');
  }
});

document.getElementById('skinArrowLeft').addEventListener('click', () => els.skinGrid.scrollBy({ left: -200, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth' }));
document.getElementById('skinArrowRight').addEventListener('click', () => els.skinGrid.scrollBy({ left: 200, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth' }));

/* ---- custom accent color (overrides the active skin's accent) ---- */
function hexToHsl(hex) {
  const r = parseInt(hex.slice(1, 3), 16) / 255, g = parseInt(hex.slice(3, 5), 16) / 255, b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h, s; const l = (max + min) / 2;
  if (max === min) { h = 0; s = 0; } else {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
  }
  return [h * 360, s * 100, l * 100];
}
function hslToHex(h, s, l) {
  h /= 360; s /= 100; l /= 100;
  let r, g, b;
  if (s === 0) { r = g = b = l; } else {
    const hue2rgb = (p, q, t) => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, h + 1 / 3); g = hue2rgb(p, q, h); b = hue2rgb(p, q, h - 1 / 3);
  }
  const toHex = (v) => Math.round(v * 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}
let pendingAccent=null,accentTimer=0;
function commitAccent(){clearTimeout(accentTimer);accentTimer=0;if(pendingAccent!==null){if(WaveframeBackup.canPersist('waveframe.accentColor'))WaveframeBackup.persist(localStorage,'waveframe.accentColor',pendingAccent);pendingAccent=null;}}
function applyAccentColor(hex,persist=true) {
  const foreground=OpsisFeatureGuide.onAccent(hex);if(!foreground)return;
  const [h, s, l] = hexToHsl(hex);
  document.documentElement.style.setProperty('--accent', hex);
  document.documentElement.style.setProperty('--on-accent',foreground);
  document.documentElement.style.setProperty('--accent-2', hslToHex(h, s, Math.max(0, l - 10)));
  document.documentElement.style.setProperty('--accent-3', hslToHex(h, s, Math.min(100, l + 12)));
  if(persist)WaveframeBackup.persist(localStorage,'waveframe.accentColor',hex);
}
function resetAccentColor() {
  clearTimeout(accentTimer);accentTimer=0;pendingAccent=null;
  document.documentElement.style.removeProperty('--accent');
  document.documentElement.style.removeProperty('--on-accent');
  document.documentElement.style.removeProperty('--accent-2');
  document.documentElement.style.removeProperty('--accent-3');
  WaveframeBackup.remove(localStorage,'waveframe.accentColor');
  document.getElementById('accentColorPicker').value = '#7c6cf0';
}
const accentPicker=document.getElementById('accentColorPicker');
accentPicker.addEventListener('input',e=>{applyAccentColor(e.target.value,false);pendingAccent=e.target.value;clearTimeout(accentTimer);accentTimer=setTimeout(commitAccent,500);});
accentPicker.addEventListener('change',commitAccent);
accentPicker.addEventListener('blur',commitAccent);
window.addEventListener('beforeunload',commitAccent);
document.getElementById('btnAccentReset').addEventListener('click', resetAccentColor);

/* ---- track-change notifications ---- */
const swTrackNotif = document.getElementById('swTrackNotif');
wireSwitch(swTrackNotif, (on) => {
  if(!WaveframeBackup.persist(localStorage,'waveframe.trackNotifications',on?'1':'0'))return;
  window.waveframe.setTrackNotifications(on);
}, true);
{
  const savedNotif = localStorage.getItem('waveframe.trackNotifications');
  const enabled = savedNotif === null ? true : savedNotif === '1';
  swTrackNotif.classList.toggle('active', enabled);
  window.waveframe.setTrackNotifications(enabled);
}

/* ---- local desktop playback flyout ---- */
const swMediaFlyout=document.getElementById('swMediaFlyout'),btnMediaFlyout=document.getElementById('btnMediaFlyout');
function pushFlyoutSettings(){
 const labels={audio:t('tab.player'),video:t('tab.video'),empty:t('player.noTrack'),prev:t('vp.prev'),next:t('vp.next'),play:t('vp.play'),pause:t('vp.pause'),stop:t('vp.stop'),close:t('splash.close'),seek:t('vp.seek'),volume:t('vp.volume'),mute:t('vp.mute'),unmute:t('vp.unmute')};
 window.waveframe.setFlyoutSettings({automatic:swMediaFlyout.classList.contains('active'),lang:WaveframeBackup.readPreference(localStorage,'waveframe.lang','el'),labels});
}
wireSwitch(swMediaFlyout,on=>{WaveframeBackup.persist(localStorage,'waveframe.automaticFlyout',on?'1':'0');pushFlyoutSettings();},localStorage.getItem('waveframe.automaticFlyout')==='1');
btnMediaFlyout.addEventListener('click',()=>window.waveframe.openFlyout().catch(()=>{}));
document.addEventListener('waveframe:language-changed',pushFlyoutSettings);
pushFlyoutSettings();
/* ---- player inside the Windows taskbar (on unless the user turns it off) ---- */
const swTaskbarPlayer=document.getElementById('swTaskbarPlayer'),taskbarPlayerStatus=document.getElementById('taskbarPlayerStatus');
let taskbarPlayerState='';
function showTaskbarPlayerState(){
 const key=taskbarPlayerState==='NO-SPACE'?'ui.taskbarPlayerNoSpace':/^(|CHECKING|ATTACHED-\d+|PARTIAL-\d+)$/.test(taskbarPlayerState)?'':'ui.taskbarPlayerFailed';
 taskbarPlayerStatus.textContent=key&&swTaskbarPlayer.classList.contains('active')?t(key):'';
}
function pushTaskbarPlayer(on){
 window.waveframe.setTaskbarPlayer(on).then(result=>{
  document.getElementById('taskbarPlayerRow').classList.toggle('dep-hidden',!result?.available);
  if(result)taskbarPlayerState=result.status;
  showTaskbarPlayerState();
 }).catch(()=>{});
}
window.waveframe.onTaskbarPlayerStatus(status=>{taskbarPlayerState=status;showTaskbarPlayerState();});
document.addEventListener('waveframe:language-changed',showTaskbarPlayerState);
const taskbarPlayerSaved=localStorage.getItem('waveframe.taskbarPlayer')!=='0';
wireSwitch(swTaskbarPlayer,on=>{WaveframeBackup.persist(localStorage,'waveframe.taskbarPlayer',on?'1':'0');pushTaskbarPlayer(on);},taskbarPlayerSaved);
pushTaskbarPlayer(taskbarPlayerSaved);
const desktopControls=document.getElementById('windowsDesktopControls');
if(desktopControls&&window.waveframe.windowsDesktop){
 desktopControls.classList.remove('dep-hidden');
 const button=document.getElementById('btnWindowsMixer'),status=document.getElementById('windowsMixerStatus');
 button.addEventListener('click',async()=>{
   if(button.disabled)return;
   button.disabled=true;status.textContent='';
   try{if(!await window.waveframe.openWindowsMixer())status.textContent=t('ui.windowsMixerFailed');}
   catch{status.textContent=t('ui.windowsMixerFailed');}
   finally{button.disabled=false;}
 });
 document.addEventListener('waveframe:language-changed',()=>{if(status.textContent)status.textContent=t('ui.windowsMixerFailed');});
 const toggle=document.getElementById('swLocalLockToast'),toast=document.getElementById('localLockToast');
 let timer=null,shown=null;
 const preference=()=>WaveframeBackup.readPreference(localStorage,'waveframe.localLockToast','0')==='1';
 const clear=()=>{clearTimeout(timer);timer=null;shown=null;toast.textContent='';};
 const renderLock=()=>{if(shown)toast.textContent=t(shown.key)+' · '+t(shown.on?'ui.lockOn':'ui.lockOff');};
 // A new scoped setting avoids silently re-enabling the legacy global hook.
 wireSwitch(toggle,on=>{
   if(!WaveframeBackup.persist(localStorage,'waveframe.localLockToast',on?'1':'0'))
     toggle.classList.toggle('active',preference());
   if(!preference())clear();
 },preference());
 document.addEventListener('keyup',event=>{
   if(!toggle.classList.contains('active')||!preference()||!event.isTrusted||!document.hasFocus()||document.hidden||event.ctrlKey||event.altKey||event.metaKey||event.isComposing||event.repeat)return;
   if(!['CapsLock','NumLock','ScrollLock'].includes(event.key))return;
   const key=({CapsLock:'ui.lockCaps',NumLock:'ui.lockNum',ScrollLock:'ui.lockScroll'})[event.key];
   clear();shown={key,on:event.getModifierState(event.key)};renderLock();timer=setTimeout(clear,2300);
 });
 window.addEventListener('blur',clear);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)clear();});
 document.addEventListener('waveframe:language-changed',()=>{if(document.hidden||!document.hasFocus()||!preference())clear();else renderLock();});
}
const selMinimizeTo=document.getElementById('selMinimizeTo');
if(selMinimizeTo){
 // The notification-area menu and the taskbar button menu carry the same words as the interface.
 const desktopLabels=()=>({show:t('ui.trayShow'),quit:t('ui.trayQuit'),audio:t('player.musicMode'),video:t('tab.video'),photo:t('tab.photo'),openAudio:t('ui.menuOpenAudio'),openVideo:t('ui.menuOpenVideo'),openPhoto:t('ui.menuOpenPhoto'),player:t('player.musicMode'),videoView:t('tab.video'),photoView:t('tab.photo'),collage:t('collage.name'),enhance:t('tab.enhance'),converter:t('tab.converter'),mini:t('win.mini'),play:t('vp.play'),pause:t('vp.pause'),next:t('vp.next'),prev:t('vp.prev'),drag:t('ui.taskbarPlayerDrag')});
 const pushTraySettings=()=>window.waveframe.setTraySettings({enabled:selMinimizeTo.value==='tray',show:t('ui.trayShow'),quit:t('ui.trayQuit'),menu:desktopLabels()});
 // Same stored preference as the earlier on/off switch: '1' is the notification area.
 selMinimizeTo.value=localStorage.getItem('waveframe.minimizeToTray')==='1'?'tray':'taskbar';
 selMinimizeTo.addEventListener('change',()=>{WaveframeBackup.persist(localStorage,'waveframe.minimizeToTray',selMinimizeTo.value==='tray'?'1':'0');pushTraySettings();});
 document.addEventListener('waveframe:language-changed',pushTraySettings);
 pushTraySettings();
}

// Commands of the tray menu and of the taskbar button menu that show something.
async function runDesktopCommand(command){
  if(command==='mini'){if(!document.body.classList.contains('mini-mode'))enterMiniMode();return;}
  if(document.fullscreenElement)await document.exitFullscreen().catch(()=>{});
  if(document.body.classList.contains('mini-mode'))leaveMiniMode();
  if(command==='open-audio'){showTab('player');await pickCommonMedia('audio');}
  else if(command==='open-video'){showTab('video');await pickCommonMedia('video');}
  else if(command==='open-photo'||command==='photo'||command==='collage'){
    showTab('photo');
    await loadPhoto();
    document.querySelectorAll('[data-sections="photo-work"] [role="tab"]')[command==='collage'?1:0]?.click();
    if(command==='open-photo')document.getElementById('phOpen').click();
  }
  else if(['player','video','enhance','converter'].includes(command))showTab(command);
}
window.waveframe.onDesktopCommand(command=>{runDesktopCommand(command).catch(error=>console.error('desktop command '+command,error));});

/* ---- auto-launch on login ---- */
const swAutostart = document.getElementById('swAutostart');
wireSwitch(swAutostart, (on) => window.waveframe.setAutostart(on));
window.waveframe.getAutostart().then((enabled) => swAutostart.classList.toggle('active', enabled));

/* ---- new-version check: runs in the main process (GitHub latest release, once a day, ETag); nothing is installed automatically ---- */
const swNotifyUpdates = document.getElementById('swNotifyUpdates');
function pushSuiteSettings() {
  window.waveframe.setSuiteSettings({ notify: swNotifyUpdates.classList.contains('active'), lang: WaveframeBackup.readPreference(localStorage,'waveframe.lang','el') });
}
wireSwitch(swNotifyUpdates, (on) => { if(WaveframeBackup.persist(localStorage,'waveframe.notifyUpdates',on?'1':'0'))pushSuiteSettings(); });
swNotifyUpdates.classList.toggle('active', localStorage.getItem('waveframe.notifyUpdates') !== '0');
pushSuiteSettings();
document.addEventListener('waveframe:language-changed', pushSuiteSettings);
const updateCheckButton = document.getElementById('btnCheckUpdates');
const updateInstallButton = document.getElementById('btnInstallUpdate');
const updateNotesButton = document.getElementById('btnUpdateNotes');
updateInstallButton.addEventListener('click', () => window.waveframe.offerUpdate().catch(() => {}));
updateNotesButton.addEventListener('click', () => window.waveframe.openUpdateNotes().catch(() => {}));
updateCheckButton.addEventListener('click', async () => {
  const statusEl = document.getElementById('updateStatus');
  updateCheckButton.disabled = true;
  updateInstallButton.classList.add('dep-hidden'); updateNotesButton.classList.add('dep-hidden');
  statusEl.textContent = t('settings.checkingUpdates');
  try {
    const res = await window.waveframe.checkUpdatesNow();
    if (res.status === 'newer') {
      statusEl.textContent = `${t('settings.updateAvailable')} v${res.version}`;
      updateInstallButton.classList.remove('dep-hidden'); updateNotesButton.classList.remove('dep-hidden');
    } else if (res.status === 'current') statusEl.textContent = t('settings.upToDate');
    else statusEl.textContent = t('settings.updateCheckFailed');
  } catch {
    statusEl.textContent = t('settings.updateCheckFailed');
  } finally { updateCheckButton.disabled = false; }
});

/* ---- crash overlay wiring ---- */
document.getElementById('crashDetailsToggle').addEventListener('click', () => {
  document.getElementById('crashDetails').classList.toggle('dep-hidden');
});
document.getElementById('crashDismiss').addEventListener('click', () => {
  document.getElementById('crashOverlay').classList.add('dep-hidden');
});
document.getElementById('crashReload').addEventListener('click', () => location.reload());

const playlistDockMode=document.getElementById('playlistDockMode'),playlistDockWidth=document.getElementById('playlistDockWidth');
const playlistDockOwner=document.getElementById('tab-player');
function syncPlaylistDockLabels(){
 const labels=OpsisFeatureGuide.playlistDockUi(WaveframeBackup.readPreference(localStorage,'waveframe.lang','el'));
 document.getElementById('playlistDockLabel').textContent=labels.title;document.getElementById('playlistDockWidthLabel').textContent=labels.width;
 document.getElementById('playlistDockHint').textContent=labels.hint;
 for(const option of playlistDockMode.options)option.textContent=labels[option.value];
}
function setPlaylistDock(mode,width,persist=false){
 if(!OpsisFeatureGuide.validPlaylistDock(mode)||!OpsisFeatureGuide.validPlaylistDockWidth(String(width)))return false;
 playlistDockOwner.dataset.playlistDock=mode;playlistDockOwner.style.setProperty('--playlist-dock-width',width+'px');
 playlistDockMode.value=mode;playlistDockWidth.value=String(width);playlistDockWidth.disabled=mode==='bottom';
 document.getElementById('playlistDockWidthValue').textContent=width+' px';
 if(persist){
  WaveframeBackup.persist(localStorage,OpsisFeatureGuide.playlistDockKey(activeLayout),mode);
  WaveframeBackup.persist(localStorage,OpsisFeatureGuide.playlistDockWidthKey(activeLayout),String(width));
 }
 return true;
}
function restorePlaylistDock(layout){
 const mode=WaveframeBackup.readPreference(localStorage,OpsisFeatureGuide.playlistDockKey(layout),'bottom');
 const width=WaveframeBackup.readPreference(localStorage,OpsisFeatureGuide.playlistDockWidthKey(layout),'360');
 setPlaylistDock(mode,width);
}
playlistDockMode.addEventListener('change',()=>setPlaylistDock(playlistDockMode.value,playlistDockWidth.value,true));
playlistDockWidth.addEventListener('input',()=>setPlaylistDock(playlistDockMode.value,playlistDockWidth.value));
playlistDockWidth.addEventListener('change',()=>setPlaylistDock(playlistDockMode.value,playlistDockWidth.value,true));
document.addEventListener('waveframe:language-changed',syncPlaylistDockLabels);
syncPlaylistDockLabels();
const layoutSeg=document.getElementById('layoutSeg'),contextToggle=document.getElementById('workspaceContextToggle'),layoutContextLinks=document.getElementById('workspaceContextLinks');
function syncLayoutLabels(){
  const labels=OpsisFeatureGuide.layoutUi(WaveframeBackup.readPreference(localStorage,'waveframe.lang','el'));
  for(const button of layoutSeg.querySelectorAll('button[data-layout]')){
    button.textContent=labels[button.dataset.layout];
    button.classList.toggle('active',button.dataset.layout===activeLayout);
    button.setAttribute('aria-pressed',String(button.dataset.layout===activeLayout));
  }
  contextToggle.textContent=labels.shortcuts;playlistResizeHandle.setAttribute('aria-label',labels.playlistHeight);
}
function setLayoutContextExpanded(expanded,persist=false){
  if(!expanded&&layoutContextLinks.contains(document.activeElement))contextToggle.focus({preventScroll:true});
  layoutContextLinks.hidden=!expanded;contextToggle.setAttribute('aria-expanded',String(expanded));
  if(persist)WaveframeBackup.persist(localStorage,OpsisFeatureGuide.layoutContextKey(activeLayout),expanded?'1':'0');
}
function applyLayout(layout) {
  if(!OpsisFeatureGuide.validLayout(layout))return false;
  finishPlaylistResize();activeLayout=layout;
  document.documentElement.dataset.layout=layout;
  WaveframeBackup.persist(localStorage,'waveframe.layout',layout);
  restorePlaylistHeight(layout);restorePlaylistDock(layout);
  setLayoutContextExpanded(WaveframeBackup.readPreference(localStorage,OpsisFeatureGuide.layoutContextKey(layout),'1')==='1');
  syncLayoutLabels();renderMediaShortcutEditor();
  requestAnimationFrame(()=>{resizeCanvas();resizeEqCurve();});
  return true;
}
contextToggle.addEventListener('click',()=>setLayoutContextExpanded(layoutContextLinks.hidden,true));
document.addEventListener('waveframe:language-changed',syncLayoutLabels);
layoutSeg.addEventListener('click',e=>{
  const btn=e.target.closest('button[data-layout]');
  if(!btn||!layoutSeg.contains(btn))return;
  applyLayout(btn.dataset.layout);
});

// Layout-local in-app bindings. Never register system shortcuts or execute arbitrary commands.
function readMediaShortcuts(){
 const key=OpsisFeatureGuide.mediaShortcutsKey(activeLayout);
 const raw=WaveframeBackup.readPreference(localStorage,key);
 if(raw!==null)try{const value=JSON.parse(raw);if(OpsisFeatureGuide.validMediaShortcuts(value))return value;}catch{}
 return OpsisFeatureGuide.defaultMediaShortcuts();
}
const mediaShortcutLabelKeys=Object.freeze({
 playpause:'player.playPause',seekBack:'vp.seek',seekForward:'vp.seek',volumeUp:'vp.volume',volumeDown:'vp.volume',mute:'vp.mute',next:'vp.next',previous:'vp.prev',start:'vp.seek',end:'vp.seek',fullscreen:'vp.fullscreen',bookmark:'vp.addBookmark',frameNext:'vp.frameNext',framePrevious:'vp.framePrev',ab:'vp.abLoop',snapshot:'vp.snapshot'
});
const mediaShortcutActionSuffix=Object.freeze({seekBack:' ←',seekForward:' →',volumeUp:' +',volumeDown:' −',start:' |←',end:' →|'});
function mediaShortcutDisplayKey(key){return ({' ':'Space',ArrowLeft:'←',ArrowRight:'→',ArrowUp:'↑',ArrowDown:'↓',Home:'Home',End:'End'})[key]||key.toUpperCase();}
function renderMediaShortcutEditor(){
 const rows=document.getElementById('mediaShortcutRows'),title=document.getElementById('mediaShortcutTitle');
 const lang=WaveframeBackup.readPreference(localStorage,'waveframe.lang','el'),ui=OpsisFeatureGuide.mediaShortcutUi(lang),layout=OpsisFeatureGuide.layoutUi(lang)[activeLayout];
 const bindings=readMediaShortcuts();
 title.textContent=ui.title+' · '+layout;
 document.getElementById('mediaShortcutHint').textContent=ui.hint;
 document.getElementById('mediaShortcutReset').textContent=ui.reset;
 if(!rows.children.length){
  for(const id of Object.keys(OpsisFeatureGuide.mediaShortcutActions)){
   const row=document.createElement('label'),name=document.createElement('span'),select=document.createElement('select');
   row.className='media-shortcut-row';name.className='media-shortcut-name';select.dataset.mediaShortcut=id;
   select.setAttribute('aria-describedby','mediaShortcutHint');
   for(const key of OpsisFeatureGuide.mediaShortcutChoices){const option=document.createElement('option');option.value=key;option.textContent=mediaShortcutDisplayKey(key);select.append(option);}
   row.append(name,select);rows.append(row);
  }
 }
 for(const row of rows.children){
  const select=row.querySelector('select'),id=select.dataset.mediaShortcut;
  const label=t(mediaShortcutLabelKeys[id])+(mediaShortcutActionSuffix[id]||'');
  row.querySelector('span').textContent=label;
  select.value=bindings[id];
  for(const option of select.options)option.disabled=Object.keys(bindings).some(other=>other!==id&&bindings[other]===option.value);
 }
}
function persistMediaShortcuts(value){
 const key=OpsisFeatureGuide.mediaShortcutsKey(activeLayout),ok=OpsisFeatureGuide.validMediaShortcuts(value)&&WaveframeBackup.persist(localStorage,key,JSON.stringify(value));
 renderMediaShortcutEditor();
 const ui=OpsisFeatureGuide.mediaShortcutUi(WaveframeBackup.readPreference(localStorage,'waveframe.lang','el'));
 document.getElementById('mediaShortcutStatus').textContent=ok?ui.saved:ui.failed;
 return ok;
}
document.getElementById('mediaShortcutRows').addEventListener('change',e=>{
 const select=e.target.closest('select[data-media-shortcut]');
 if(select)persistMediaShortcuts(OpsisFeatureGuide.updateMediaShortcut(readMediaShortcuts(),select.dataset.mediaShortcut,select.value));
});
document.getElementById('mediaShortcutReset').addEventListener('click',()=>persistMediaShortcuts(OpsisFeatureGuide.defaultMediaShortcuts()));
document.addEventListener('waveframe:language-changed',()=>{document.getElementById('mediaShortcutStatus').textContent='';renderMediaShortcutEditor();});
renderMediaShortcutEditor();

const btnStyleSeg = document.getElementById('btnStyleSeg');
function applyBtnStyle(style) {
  document.documentElement.dataset.btnStyle = style;
  WaveframeBackup.persist(localStorage,'waveframe.btnStyle', style);
  [...btnStyleSeg.children].forEach((b) => b.classList.toggle('active', b.dataset.btnStyle === style));
}
btnStyleSeg.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-btn-style]');
  if (!btn) return;
  applyBtnStyle(btn.dataset.btnStyle);
});

els.bgGrid.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-bg]');
  if (!btn) return;
  const mode = btn.dataset.bg;
  Backgrounds.setMode(mode);
  WaveframeBackup.persist(localStorage,'waveframe.bg', mode);
  [...els.bgGrid.children].forEach((b) => b.classList.toggle('active', b === btn));
});
document.getElementById('bgArrowLeft').addEventListener('click', () => els.bgGrid.scrollBy({ left: -220, behavior: 'smooth' }));
document.getElementById('bgArrowRight').addEventListener('click', () => els.bgGrid.scrollBy({ left: 220, behavior: 'smooth' }));

/* ---- background hue: auto-cycle or manual ---- */
const bgCanvasEl = document.getElementById('bgCanvas');
const hueModeSeg = document.getElementById('hueModeSeg');
const hueSliderRow = document.getElementById('hueSliderRow');
const hueSlider = document.getElementById('hueSlider');
let hueMode = 'auto';
let autoHue = 0;

function applyHueMode(mode) {
  hueMode = mode;
  WaveframeBackup.persist(localStorage,'waveframe.hueMode', mode);
  [...hueModeSeg.children].forEach((b) => b.classList.toggle('active', b.dataset.hueMode === mode));
  hueSliderRow.classList.toggle('dep-hidden', mode !== 'manual');
  if (mode === 'manual') bgCanvasEl.style.filter = `hue-rotate(${hueSlider.value}deg)`;
  syncHueSchedule();
}
hueModeSeg.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-hue-mode]');
  if (!btn) return;
  applyHueMode(btn.dataset.hueMode);
});
let huePending=false;
function commitHue(){if(!huePending)return;if(!WaveframeBackup.canPersist('waveframe.hueValue')){huePending=false;return;}WaveframeBackup.persist(localStorage,'waveframe.hueValue',hueSlider.value);huePending=false;}
hueSlider.addEventListener('input', () => {
  huePending=true;
  if (hueMode === 'manual') bgCanvasEl.style.filter = `hue-rotate(${hueSlider.value}deg)`;
});
hueSlider.addEventListener('change',commitHue);
hueSlider.addEventListener('blur',commitHue);
window.addEventListener('beforeunload',commitHue);
// Re-filtering a full-window canvas is GPU work on every change: update at ~15 fps (same visible speed: bigger step) and
// not at all while the window is hidden/minimized.
let lastHueTick=0,hueTimer=0;
function hueWanted(){const mode=Backgrounds.getMode();return hueMode==='auto'&&!document.hidden&&!document.body.classList.contains('mini-mode')&&mode!=='none'&&(mode!=='equalizer'||audioVisualActive())&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches;}
function syncHueSchedule(){
  if(!hueWanted()){clearTimeout(hueTimer);hueTimer=0;return;}
  if(!hueTimer){lastHueTick=performance.now();hueTimer=setTimeout(tickAutoHue,66);}
}
function tickAutoHue(){
  hueTimer=0;if(!hueWanted())return;
  const now=performance.now();autoHue=(autoHue+.06*Math.min(100,now-lastHueTick)/16.7)%360;lastHueTick=now;
  bgCanvasEl.style.filter='hue-rotate('+autoHue+'deg)';
  hueTimer=setTimeout(tickAutoHue,66);
}
for(const ev of ['waveframe:audio-activity','waveframe:background-mode'])window.addEventListener(ev,syncHueSchedule);
document.addEventListener('visibilitychange',syncHueSchedule);
window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',syncHueSchedule);

function restorePreferences() {
  const lang = WaveframeBackup.readPreference(localStorage,'waveframe.lang','el');
  setLanguage(lang);
  syncLangActiveCard();

  applySkin(WaveframeBackup.readPreference(localStorage,'waveframe.skin','midnight'));
  applyLayout(WaveframeBackup.readPreference(localStorage,'waveframe.layout','default'));
  applyBtnStyle(WaveframeBackup.readPreference(localStorage,'waveframe.btnStyle','rounded'));
  const savedAccent = WaveframeBackup.readPreference(localStorage,'waveframe.accentColor');
  if (savedAccent) {
    applyAccentColor(savedAccent);
    document.getElementById('accentColorPicker').value = savedAccent;
  }

  const bg = WaveframeBackup.readPreference(localStorage,'waveframe.bg','equalizer');
  Backgrounds.setMode(bg);
  [...els.bgGrid.children].forEach((b) => b.classList.toggle('active', b.dataset.bg === bg));

  hueSlider.value = WaveframeBackup.readPreference(localStorage,'waveframe.hueValue','0');
  applyHueMode(WaveframeBackup.readPreference(localStorage,'waveframe.hueMode','auto'));
}

window.addEventListener('waveframe:audio-graph-ready',()=>Backgrounds.setAnalyser(engine.analyser,new Uint8Array(engine.analyser.frequencyBinCount)));

/* ------------------------------------------------------------------ */
/* Tutorial                                                            */
/* ------------------------------------------------------------------ */

const TUTORIAL_SLIDES = [
  { icon: '👋', key: 's1' },
  { icon: '🎧', key: 's2' },
  { icon: '🎚️', key: 's3' },
  { icon: '⬇️', key: 's4' },
  { icon: '✨', key: 's5' },
];
let tutorialIndex = 0;
const tutorialOverlay = document.getElementById('tutorialOverlay');
const tutorialSlidesEl = document.getElementById('tutorialSlides');
const tutorialDotsEl = document.getElementById('tutorialDots');
const tutorialBack = document.getElementById('tutorialBack');
const tutorialNext = document.getElementById('tutorialNext');
const tutorialSkip = document.getElementById('tutorialSkip');

function renderTutorial() {
  tutorialSlidesEl.innerHTML = '';
  tutorialDotsEl.innerHTML = '';
  TUTORIAL_SLIDES.forEach((slide, i) => {
    const div = document.createElement('div');
    div.className = 'tutorial-slide' + (i === tutorialIndex ? ' active' : '');
    div.innerHTML = `<div class="tutorial-slide-icon">${slide.icon}</div><h3>${t(`tutorial.${slide.key}.title`)}</h3><p>${t(`tutorial.${slide.key}.desc`)}</p>`;
    tutorialSlidesEl.appendChild(div);

    const dot = document.createElement('div');
    dot.className = 'tutorial-dot' + (i === tutorialIndex ? ' active' : '');
    tutorialDotsEl.appendChild(dot);
  });
  tutorialBack.style.visibility = tutorialIndex === 0 ? 'hidden' : 'visible';
  tutorialNext.textContent = tutorialIndex === TUTORIAL_SLIDES.length - 1 ? t('tutorial.finish') : t('tutorial.next');
}
function openTutorial() {
  tutorialIndex = 0;
  renderTutorial();
  tutorialOverlay.classList.add('open');
}
function closeTutorial() {
  tutorialOverlay.classList.remove('open');
  WaveframeBackup.persist(localStorage,'waveframe.tutorialSeen','1');
}
tutorialNext.addEventListener('click', () => {
  if (tutorialIndex === TUTORIAL_SLIDES.length - 1) { closeTutorial(); return; }
  tutorialIndex++;
  renderTutorial();
});
tutorialBack.addEventListener('click', () => {
  if (tutorialIndex === 0) return;
  tutorialIndex--;
  renderTutorial();
});
tutorialSkip.addEventListener('click', closeTutorial);
els.btnShowTutorial.addEventListener('click', () => window.waveframe.openWelcome());
document.getElementById('btnOpenFamily').addEventListener('click', () => window.waveframe.openFamily());
document.addEventListener('waveframe:language-changed', () => { if (tutorialOverlay.classList.contains('open')) renderTutorial(); });

/* ---- Backup & Cloud Sync ---- */
function collectBackupData() {
  finishPlaylistResize();commitAccent();commitHue();
  if(metadataSaveTimer){clearTimeout(metadataSaveTimer);metadataSaveTimer=0;savePlaylist();}
  window.WaveframeVideoPlayer?.checkpointForBackup?.();
  saveMusicPosition(engine.slots[engine.activeSlot]);
  return WaveframeBackup.collect(localStorage);
}
let backupUiBusy=false;
async function runBackup(importing){
  if(backupUiBusy)return;
  backupUiBusy=true;els.btnBackupExport.disabled=els.btnBackupImport.disabled=true;
  let reloading=false;
  try{
    // Load only pure photo schema/math for explicit settings backup, not the editor.
    await loadPhotoMath();
    const result=importing?await window.waveframe.importSettings():await window.waveframe.exportSettings(collectBackupData());
    if(result?.canceled)return;
    if(!result?.ok){els.backupStatus.textContent=result?.error||t('settings.backupError');return;}
    if(!importing){els.backupStatus.textContent=t('settings.backupExportOk');return;}
    if(!WaveframeBackup.restoreForReload(localStorage,result.data)){els.backupStatus.textContent=t('settings.backupError');return;}
    reloading=true;
    try{await showAlertDialog(t('settings.backupImportTitle'),t('settings.backupImportDone'));}
    finally{location.reload();}
  }catch{els.backupStatus.textContent=t('settings.backupError');}
  finally{if(!reloading){backupUiBusy=false;els.btnBackupExport.disabled=els.btnBackupImport.disabled=false;}}
}
els.btnBackupExport.addEventListener('click',()=>runBackup(false));
els.btnBackupImport.addEventListener('click',()=>runBackup(true));

/* ------------------------------------------------------------------ */
/* Visualizer                                                          */
/* ------------------------------------------------------------------ */

const VIS_MODES = [
  { key: 'none', path: 'M3 4H21V20H3ZM3 17L9 10L14 15L17 12L21 16M16 8h1', label: 'Album Art' },
  { key: 'bars', path: 'M4 17V9M8 20V4M12 16V8M16 19V5M20 15V10', label: 'Bars' },
  { key: 'wave', path: 'M2 12C6 -7 8 31 12 12S18 31 22 12', label: 'Oscilloscope' },
  { key: 'circular', path: 'M12 2V7M12 17V22M2 12H7M17 12H22M5 5L8 8M16 16L19 19M5 19L8 16M16 8L19 5', label: 'Radial Spectrum' },
  { key: 'mirrorBars', path: 'M3 12H21M6 6V18M10 3V21M14 7V17M18 5V19', label: 'Mirror Bars' },
  { key: 'dualWave', path: 'M2 8Q7 1 12 8T22 8M2 16Q7 9 12 16T22 16', label: 'Dual Wave' },
  { key: 'particles', path: 'M12 2L14 9L21 11L14 13L12 20L10 13L3 11L10 9ZM4 3V6M2.5 4.5H5.5', label: 'Particles' },
  { key: 'starfield', path: 'M12 2L15 9L22 9L17 14L18 21L12 17L6 21L7 14L2 9L9 9Z', label: 'Starfield' },
  { key: 'tunnel', path: 'M2 2H22V22H2ZM7 7H17V17H7ZM2 2L7 7M22 22L17 17M2 22L7 17M22 2L17 7', label: 'Tunnel' },
  { key: 'spiral', path: 'M12 12C7 8 18 5 17 13S3 20 4 11S22 0 22 13', label: 'Spiral' },
  { key: 'battery', path: 'M2 6H20V18H2ZM22 10V14M6 10V14M10 10V14M14 10V14', label: 'Battery Bars' },
  { key: 'plasma', path: 'M4 10C-2 2 13 0 14 6C24 0 24 18 16 16C13 26 0 19 4 10Z', label: 'Plasma Blobs' },
  { key: 'fireworks', path: 'M12 22V15M12 3V7M4 10H8M16 10H20M5 3L9 7M15 7L19 3M5 17L9 13M15 13L19 17', label: 'Fireworks' },
  { key: 'ribbon', path: 'M2 17C7 -18 18 39 22 7M2 12C7 -8 18 29 22 12', label: 'Ribbon' },
  { key: 'kaleidoscope', path: 'M12 2L21 17H3ZM12 22L3 7H21Z', label: 'Kaleidoscope' },
  { key: 'rain', path: 'M6 3L3 10M13 3L10 10M20 3L17 10M8 14L5 21M15 14L12 21', label: 'Rain' },
  { key: 'pulseRings', path: 'M12 2A10 10 0 1 1 11.99 2M12 7A5 5 0 1 1 11.99 7', label: 'Pulse Rings' },
  { key: 'gridWave', path: 'M3 5Q12 11 21 5M3 12Q12 18 21 12M3 19Q12 25 21 19M7 4V19M17 4V19', label: 'Grid Wave' },
  { key: 'vortex', path: 'M12 12Q3 13 4 3M12 12Q11 3 21 4M12 12Q21 11 20 21M12 12Q13 21 3 20', label: 'Vortex' },
  { key: 'sunburst', path: 'M12 7A5 5 0 1 1 11.99 7M2 12H4M20 12H22M12 2V4M12 20V22M5 5L6 6M18 18L19 19M5 19L6 18M18 6L19 5', label: 'Sunburst' },
  { key: 'bubbles', path: 'M8 10A6 6 0 1 1 7.99 10M17 2A4 4 0 1 1 16.99 2M19 15A3 3 0 1 1 18.99 15', label: 'Bubbles' },
];

VIS_MODES.push(...OpsisSharedVisualizers.creativeAssets.map(a=>({key:a.id,path:a.icon,label:a.label})));
let visMode = WaveframeBackup.readPreference(localStorage,'waveframe.visMode','bars');
if (!VIS_MODES.some(m => m.key === visMode)) visMode = 'bars';
const sharedVisualizer=OpsisSharedVisualizers.create({maxResolution:'uhd',feedback:true});

const canvas = els.visualizer;
const vctx = canvas.getContext('2d');
const freqData = new Uint8Array(1024);
const timeData = new Uint8Array(1024);
const visualStereo=[new Uint8Array(2048),new Uint8Array(2048)];
const visualizerWrap = document.getElementById('visualizerWrap');
const visAlbumArt = document.getElementById('visAlbumArt');
const visAlbumArtImg = document.getElementById('visAlbumArtImg');
const visPickerGrid = document.getElementById('visPickerGrid');
const btnVisPicker = document.getElementById('btnVisPicker');

function syncVisAlbumArt(picture) {
  if (picture) { visAlbumArtImg.src = picture; visAlbumArt.classList.add('has-art'); }
  else { visAlbumArtImg.removeAttribute('src'); visAlbumArt.classList.remove('has-art'); }
}

VIS_MODES.forEach((m) => {
  const card = document.createElement('button');
  card.className = 'vis-picker-card' + (m.key === visMode ? ' active' : '');
  card.type = 'button';
  card.dataset.mode = m.key;
  card.setAttribute('aria-pressed', String(m.key === visMode));
  card.innerHTML = `<span class="vis-picker-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${m.path}"/></svg></span><span>${m.label}</span>`;
  visPickerGrid.appendChild(card);
});
const visualizerLabels = {
  "el": {
    "none": "Εξώφυλλο",
    "bars": "Μπάρες",
    "wave": "Παλμογράφος",
    "circular": "Ακτινικό φάσμα",
    "mirrorBars": "Κατοπτρικές μπάρες",
    "dualWave": "Διπλό κύμα",
    "particles": "Σωματίδια",
    "starfield": "Έναστρος ουρανός",
    "tunnel": "Σήραγγα",
    "spiral": "Σπείρα",
    "battery": "Στάθμες",
    "plasma": "Πλάσμα",
    "fireworks": "Πυροτεχνήματα",
    "ribbon": "Κορδέλα",
    "kaleidoscope": "Καλειδοσκόπιο",
    "rain": "Βροχή",
    "pulseRings": "Παλμικοί δακτύλιοι",
    "gridWave": "Κυματιστό πλέγμα",
    "vortex": "Δίνη",
    "sunburst": "Ηλιακές ακτίνες",
    "bubbles": "Φυσαλίδες"
  },
  "fr": {
    "none": "Pochette",
    "bars": "Barres",
    "wave": "Oscilloscope",
    "circular": "Spectre radial",
    "mirrorBars": "Barres miroir",
    "dualWave": "Double onde",
    "particles": "Particules",
    "starfield": "Ciel étoilé",
    "tunnel": "Tunnel",
    "spiral": "Spirale",
    "battery": "Niveaux",
    "plasma": "Plasma",
    "fireworks": "Feu d’artifice",
    "ribbon": "Ruban",
    "kaleidoscope": "Kaléidoscope",
    "rain": "Pluie",
    "pulseRings": "Anneaux pulsés",
    "gridWave": "Grille ondulée",
    "vortex": "Tourbillon",
    "sunburst": "Rayons de soleil",
    "bubbles": "Bulles"
  },
  "de": {
    "none": "Albumcover",
    "bars": "Balken",
    "wave": "Oszilloskop",
    "circular": "Radialspektrum",
    "mirrorBars": "Spiegelbalken",
    "dualWave": "Doppelwelle",
    "particles": "Partikel",
    "starfield": "Sternenhimmel",
    "tunnel": "Tunnel",
    "spiral": "Spirale",
    "battery": "Pegel",
    "plasma": "Plasma",
    "fireworks": "Feuerwerk",
    "ribbon": "Band",
    "kaleidoscope": "Kaleidoskop",
    "rain": "Regen",
    "pulseRings": "Pulsringe",
    "gridWave": "Wellengitter",
    "vortex": "Wirbel",
    "sunburst": "Sonnenstrahlen",
    "bubbles": "Blasen"
  },
  "es": {
    "none": "Portada",
    "bars": "Barras",
    "wave": "Osciloscopio",
    "circular": "Espectro radial",
    "mirrorBars": "Barras reflejadas",
    "dualWave": "Doble onda",
    "particles": "Partículas",
    "starfield": "Estrellas",
    "tunnel": "Túnel",
    "spiral": "Espiral",
    "battery": "Niveles",
    "plasma": "Plasma",
    "fireworks": "Fuegos artificiales",
    "ribbon": "Cinta",
    "kaleidoscope": "Caleidoscopio",
    "rain": "Lluvia",
    "pulseRings": "Anillos pulsantes",
    "gridWave": "Cuadrícula ondulada",
    "vortex": "Vórtice",
    "sunburst": "Rayos de sol",
    "bubbles": "Burbujas"
  },
  "it": {
    "none": "Copertina",
    "bars": "Barre",
    "wave": "Oscilloscopio",
    "circular": "Spettro radiale",
    "mirrorBars": "Barre speculari",
    "dualWave": "Onda doppia",
    "particles": "Particelle",
    "starfield": "Cielo stellato",
    "tunnel": "Tunnel",
    "spiral": "Spirale",
    "battery": "Livelli",
    "plasma": "Plasma",
    "fireworks": "Fuochi d’artificio",
    "ribbon": "Nastro",
    "kaleidoscope": "Caleidoscopio",
    "rain": "Pioggia",
    "pulseRings": "Anelli pulsanti",
    "gridWave": "Griglia ondulata",
    "vortex": "Vortice",
    "sunburst": "Raggi di sole",
    "bubbles": "Bolle"
  },
  "pt": {
    "none": "Capa",
    "bars": "Barras",
    "wave": "Osciloscópio",
    "circular": "Espectro radial",
    "mirrorBars": "Barras espelhadas",
    "dualWave": "Onda dupla",
    "particles": "Partículas",
    "starfield": "Céu estrelado",
    "tunnel": "Túnel",
    "spiral": "Espiral",
    "battery": "Níveis",
    "plasma": "Plasma",
    "fireworks": "Fogos de artifício",
    "ribbon": "Fita",
    "kaleidoscope": "Caleidoscópio",
    "rain": "Chuva",
    "pulseRings": "Anéis pulsantes",
    "gridWave": "Grelha ondulada",
    "vortex": "Vórtice",
    "sunburst": "Raios solares",
    "bubbles": "Bolhas"
  },
  "ru": {
    "none": "Обложка",
    "bars": "Полосы",
    "wave": "Осциллограф",
    "circular": "Радиальный спектр",
    "mirrorBars": "Зеркальные полосы",
    "dualWave": "Двойная волна",
    "particles": "Частицы",
    "starfield": "Звёздное небо",
    "tunnel": "Туннель",
    "spiral": "Спираль",
    "battery": "Уровни",
    "plasma": "Плазма",
    "fireworks": "Фейерверк",
    "ribbon": "Лента",
    "kaleidoscope": "Калейдоскоп",
    "rain": "Дождь",
    "pulseRings": "Пульсирующие кольца",
    "gridWave": "Волнистая сетка",
    "vortex": "Вихрь",
    "sunburst": "Лучи солнца",
    "bubbles": "Пузыри"
  },
  "tr": {
    "none": "Albüm kapağı",
    "bars": "Çubuklar",
    "wave": "Osiloskop",
    "circular": "Radyal spektrum",
    "mirrorBars": "Aynalı çubuklar",
    "dualWave": "Çift dalga",
    "particles": "Parçacıklar",
    "starfield": "Yıldızlar",
    "tunnel": "Tünel",
    "spiral": "Spiral",
    "battery": "Seviyeler",
    "plasma": "Plazma",
    "fireworks": "Havai fişek",
    "ribbon": "Şerit",
    "kaleidoscope": "Kaleydoskop",
    "rain": "Yağmur",
    "pulseRings": "Nabız halkaları",
    "gridWave": "Dalgalı ızgara",
    "vortex": "Girdap",
    "sunburst": "Güneş ışınları",
    "bubbles": "Kabarcıklar"
  },
  "pl": {
    "none": "Okładka",
    "bars": "Słupki",
    "wave": "Oscyloskop",
    "circular": "Widmo radialne",
    "mirrorBars": "Odbite słupki",
    "dualWave": "Podwójna fala",
    "particles": "Cząstki",
    "starfield": "Gwiazdy",
    "tunnel": "Tunel",
    "spiral": "Spirala",
    "battery": "Poziomy",
    "plasma": "Plazma",
    "fireworks": "Fajerwerki",
    "ribbon": "Wstęga",
    "kaleidoscope": "Kalejdoskop",
    "rain": "Deszcz",
    "pulseRings": "Pulsujące pierścienie",
    "gridWave": "Falista siatka",
    "vortex": "Wir",
    "sunburst": "Promienie słońca",
    "bubbles": "Bąbelki"
  },
  "nl": {
    "none": "Albumhoes",
    "bars": "Balken",
    "wave": "Oscilloscoop",
    "circular": "Radiaal spectrum",
    "mirrorBars": "Spiegelbalken",
    "dualWave": "Dubbele golf",
    "particles": "Deeltjes",
    "starfield": "Sterrenhemel",
    "tunnel": "Tunnel",
    "spiral": "Spiraal",
    "battery": "Niveaus",
    "plasma": "Plasma",
    "fireworks": "Vuurwerk",
    "ribbon": "Lint",
    "kaleidoscope": "Caleidoscoop",
    "rain": "Regen",
    "pulseRings": "Pulserende ringen",
    "gridWave": "Golvend raster",
    "vortex": "Draaikolk",
    "sunburst": "Zonnestralen",
    "bubbles": "Bellen"
  },
  "sv": {
    "none": "Skivomslag",
    "bars": "Staplar",
    "wave": "Oscilloskop",
    "circular": "Radiellt spektrum",
    "mirrorBars": "Speglade staplar",
    "dualWave": "Dubbel våg",
    "particles": "Partiklar",
    "starfield": "Stjärnhimmel",
    "tunnel": "Tunnel",
    "spiral": "Spiral",
    "battery": "Nivåer",
    "plasma": "Plasma",
    "fireworks": "Fyrverkerier",
    "ribbon": "Band",
    "kaleidoscope": "Kalejdoskop",
    "rain": "Regn",
    "pulseRings": "Pulserande ringar",
    "gridWave": "Vågigt rutnät",
    "vortex": "Virvel",
    "sunburst": "Solstrålar",
    "bubbles": "Bubblor"
  },
  "da": {
    "none": "Albumcover",
    "bars": "Søjler",
    "wave": "Oscilloskop",
    "circular": "Radialt spektrum",
    "mirrorBars": "Spejlede søjler",
    "dualWave": "Dobbelt bølge",
    "particles": "Partikler",
    "starfield": "Stjernehimmel",
    "tunnel": "Tunnel",
    "spiral": "Spiral",
    "battery": "Niveauer",
    "plasma": "Plasma",
    "fireworks": "Fyrværkeri",
    "ribbon": "Bånd",
    "kaleidoscope": "Kalejdoskop",
    "rain": "Regn",
    "pulseRings": "Pulserende ringe",
    "gridWave": "Bølget gitter",
    "vortex": "Hvirvel",
    "sunburst": "Solstråler",
    "bubbles": "Bobler"
  },
  "no": {
    "none": "Plateomslag",
    "bars": "Stolper",
    "wave": "Oscilloskop",
    "circular": "Radialt spektrum",
    "mirrorBars": "Speilvendte stolper",
    "dualWave": "Dobbel bølge",
    "particles": "Partikler",
    "starfield": "Stjernehimmel",
    "tunnel": "Tunnel",
    "spiral": "Spiral",
    "battery": "Nivåer",
    "plasma": "Plasma",
    "fireworks": "Fyrverkeri",
    "ribbon": "Bånd",
    "kaleidoscope": "Kaleidoskop",
    "rain": "Regn",
    "pulseRings": "Pulserende ringer",
    "gridWave": "Bølget rutenett",
    "vortex": "Virvel",
    "sunburst": "Solstråler",
    "bubbles": "Bobler"
  },
  "fi": {
    "none": "Kansikuva",
    "bars": "Pylväät",
    "wave": "Oskilloskooppi",
    "circular": "Säteittäinen spektri",
    "mirrorBars": "Peilipylväät",
    "dualWave": "Kaksoisaalto",
    "particles": "Hiukkaset",
    "starfield": "Tähtitaivas",
    "tunnel": "Tunneli",
    "spiral": "Spiraali",
    "battery": "Tasot",
    "plasma": "Plasma",
    "fireworks": "Ilotulitus",
    "ribbon": "Nauha",
    "kaleidoscope": "Kaleidoskooppi",
    "rain": "Sade",
    "pulseRings": "Sykkivät renkaat",
    "gridWave": "Aaltoruudukko",
    "vortex": "Pyörre",
    "sunburst": "Auringonsäteet",
    "bubbles": "Kuplat"
  },
  "cs": {
    "none": "Obal alba",
    "bars": "Sloupce",
    "wave": "Osciloskop",
    "circular": "Radiální spektrum",
    "mirrorBars": "Zrcadlené sloupce",
    "dualWave": "Dvojitá vlna",
    "particles": "Částice",
    "starfield": "Hvězdné nebe",
    "tunnel": "Tunel",
    "spiral": "Spirála",
    "battery": "Úrovně",
    "plasma": "Plazma",
    "fireworks": "Ohňostroj",
    "ribbon": "Stuha",
    "kaleidoscope": "Kaleidoskop",
    "rain": "Déšť",
    "pulseRings": "Pulzující kruhy",
    "gridWave": "Vlnitá mřížka",
    "vortex": "Vír",
    "sunburst": "Sluneční paprsky",
    "bubbles": "Bubliny"
  },
  "sk": {
    "none": "Obal albumu",
    "bars": "Stĺpce",
    "wave": "Osciloskop",
    "circular": "Radiálne spektrum",
    "mirrorBars": "Zrkadlené stĺpce",
    "dualWave": "Dvojitá vlna",
    "particles": "Častice",
    "starfield": "Hviezdna obloha",
    "tunnel": "Tunel",
    "spiral": "Špirála",
    "battery": "Úrovne",
    "plasma": "Plazma",
    "fireworks": "Ohňostroj",
    "ribbon": "Stuha",
    "kaleidoscope": "Kaleidoskop",
    "rain": "Dážď",
    "pulseRings": "Pulzujúce kruhy",
    "gridWave": "Zvlnená mriežka",
    "vortex": "Vír",
    "sunburst": "Slnečné lúče",
    "bubbles": "Bubliny"
  },
  "hu": {
    "none": "Albumborító",
    "bars": "Oszlopok",
    "wave": "Oszcilloszkóp",
    "circular": "Sugaras spektrum",
    "mirrorBars": "Tükrözött oszlopok",
    "dualWave": "Kettős hullám",
    "particles": "Részecskék",
    "starfield": "Csillagos ég",
    "tunnel": "Alagút",
    "spiral": "Spirál",
    "battery": "Szintek",
    "plasma": "Plazma",
    "fireworks": "Tűzijáték",
    "ribbon": "Szalag",
    "kaleidoscope": "Kaleidoszkóp",
    "rain": "Eső",
    "pulseRings": "Pulzáló gyűrűk",
    "gridWave": "Hullámzó rács",
    "vortex": "Örvény",
    "sunburst": "Napsugarak",
    "bubbles": "Buborékok"
  },
  "ro": {
    "none": "Copertă",
    "bars": "Bare",
    "wave": "Osciloscop",
    "circular": "Spectru radial",
    "mirrorBars": "Bare în oglindă",
    "dualWave": "Undă dublă",
    "particles": "Particule",
    "starfield": "Cer înstelat",
    "tunnel": "Tunel",
    "spiral": "Spirală",
    "battery": "Niveluri",
    "plasma": "Plasmă",
    "fireworks": "Artificii",
    "ribbon": "Panglică",
    "kaleidoscope": "Caleidoscop",
    "rain": "Ploaie",
    "pulseRings": "Inele pulsatorii",
    "gridWave": "Grilă ondulată",
    "vortex": "Vârtej",
    "sunburst": "Raze de soare",
    "bubbles": "Bule"
  },
  "uk": {
    "none": "Обкладинка",
    "bars": "Смуги",
    "wave": "Осцилограф",
    "circular": "Радіальний спектр",
    "mirrorBars": "Дзеркальні смуги",
    "dualWave": "Подвійна хвиля",
    "particles": "Частинки",
    "starfield": "Зоряне небо",
    "tunnel": "Тунель",
    "spiral": "Спіраль",
    "battery": "Рівні",
    "plasma": "Плазма",
    "fireworks": "Феєрверк",
    "ribbon": "Стрічка",
    "kaleidoscope": "Калейдоскоп",
    "rain": "Дощ",
    "pulseRings": "Пульсуючі кільця",
    "gridWave": "Хвиляста сітка",
    "vortex": "Вихор",
    "sunburst": "Сонячні промені",
    "bubbles": "Бульбашки"
  }
};
const creativeVisualizerLabels={"el":["Καταρράκτης φάσματος","Ανάγλυφο συχνοτήτων","Στερεοφωνικός αστερισμός φάσης","Κορδέλες σέλαος","Αρμονικό πλέγμα","Κινηματογραφική τροχιά","Κυματική πλάκα","Φασματικό πρίσμα","Σιδηρορευστό","Ηχητικός μηχανισμός"],"en":["Spectrum Waterfall","Frequency Terrain","Stereo Phase Constellation","Aurora Ribbons","Harmonic Lattice","Cinematic Orbit","Cymatic Plate","Spectral Prism","Ferrofluid","Sonic Mechanism"],"fr":["Cascade spectrale","Relief fréquentiel","Constellation de phase stéréo","Rubans auroraux","Réseau harmonique","Orbite cinématique","Plaque cymatique","Prisme spectral","Ferrofluide","Mécanisme sonore"],"de":["Spektrum-Wasserfall","Frequenzlandschaft","Stereo-Phasenkonstellation","Polarlichtbänder","Harmonisches Gitter","Filmische Umlaufbahn","Kymatische Platte","Spektralprisma","Ferrofluid","Klangmechanismus"],"es":["Cascada espectral","Terreno de frecuencias","Constelación de fase estéreo","Cintas de aurora","Red armónica","Órbita cinematográfica","Placa cimática","Prisma espectral","Ferrofluido","Mecanismo sonoro"],"it":["Cascata spettrale","Terreno delle frequenze","Costellazione di fase stereo","Nastri aurorali","Reticolo armonico","Orbita cinematografica","Piastra cimatica","Prisma spettrale","Ferrofluido","Meccanismo sonoro"],"pt":["Cascata espectral","Terreno de frequências","Constelação de fase estéreo","Fitas de aurora","Rede harmónica","Órbita cinematográfica","Placa cimática","Prisma espectral","Ferrofluido","Mecanismo sonoro"],"ru":["Спектральный водопад","Частотный рельеф","Стереофазовое созвездие","Ленты сияния","Гармоническая решётка","Кинематографическая орбита","Киматическая пластина","Спектральная призма","Феррожидкость","Звуковой механизм"],"tr":["Spektrum şelalesi","Frekans arazisi","Stereo faz takımyıldızı","Aurora şeritleri","Harmonik kafes","Sinematik yörünge","Simatik plaka","Spektral prizma","Ferroakışkan","Ses mekanizması"],"pl":["Wodospad widma","Teren częstotliwości","Konstelacja fazy stereo","Wstęgi zorzy","Siatka harmoniczna","Orbita filmowa","Płyta cymatyczna","Pryzmat widmowy","Ferrofluid","Mechanizm dźwiękowy"],"nl":["Spectrumwaterval","Frequentielandschap","Stereo-faseconstellatie","Auroralinten","Harmonisch raster","Cinematische baan","Cymatische plaat","Spectraal prisma","Ferrovloeistof","Geluidsmechanisme"],"sv":["Spektrumvattenfall","Frekvensterräng","Stereofaskonstellation","Norrskensband","Harmoniskt gitter","Filmisk omloppsbana","Kymatisk platta","Spektralprisma","Ferrofluid","Ljudmekanism"],"da":["Spektrumvandfald","Frekvensterræn","Stereofasekonstellation","Nordlysbånd","Harmonisk gitter","Filmisk bane","Kymatisk plade","Spektralprisme","Ferrovæske","Lydmekanisme"],"no":["Spektrumfoss","Frekvensterreng","Stereofasekonstellasjon","Nordlysbånd","Harmonisk gitter","Filmisk bane","Kymatisk plate","Spektralprisme","Ferrovæske","Lydmekanisme"],"fi":["Spektrivesiputous","Taajuusmaasto","Stereovaiheen tähtikuvio","Revontulinauhat","Harmoninen hila","Elokuvallinen kiertorata","Kymatiikkalevy","Spektriprisma","Magneettineste","Äänimekanismi"],"cs":["Spektrální vodopád","Frekvenční terén","Stereo fázová konstelace","Pásy polární záře","Harmonická mřížka","Filmová oběžná dráha","Kymatická deska","Spektrální hranol","Ferrofluid","Zvukový mechanismus"],"sk":["Spektrálny vodopád","Frekvenčný terén","Stereo fázová konštelácia","Pásy polárnej žiary","Harmonická mriežka","Filmová obežná dráha","Kymatická doska","Spektrálny hranol","Ferrofluid","Zvukový mechanizmus"],"hu":["Spektrumvízesés","Frekvenciatáj","Sztereó fáziskonstelláció","Sarki fény szalagok","Harmonikus rács","Filmszerű pálya","Kimatika lemez","Spektrális prizma","Ferrofluid","Hangmechanizmus"],"ro":["Cascadă spectrală","Teren de frecvențe","Constelație de fază stereo","Panglici aurorale","Rețea armonică","Orbită cinematografică","Placă cimatică","Prismă spectrală","Ferofluid","Mecanism sonor"],"uk":["Спектральний водоспад","Частотний рельєф","Стереофазове сузір’я","Стрічки сяйва","Гармонічна ґратка","Кінематографічна орбіта","Кіматична пластина","Спектральна призма","Ферорідина","Звуковий механізм"]};
function modeLabel(mode) {
  const i=OpsisSharedVisualizers.creativeAssets.findIndex(a=>a.id===mode.key);if(i>=0)return (creativeVisualizerLabels[document.documentElement.lang]||creativeVisualizerLabels.en)[i];
  return visualizerLabels[document.documentElement.lang]?.[mode.key] || mode.label;
}
const visualizerPreviewLabels={"el":"Στατικές προεπισκοπήσεις από δοκιμαστικό σήμα.","en":"Static previews from a test signal.","fr":"Aperçus statiques à partir d’un signal de test.","de":"Statische Vorschauen mit Testsignal.","es":"Vistas estáticas con una señal de prueba.","it":"Anteprime statiche da un segnale di prova.","pt":"Pré-visualizações estáticas de um sinal de teste.","ru":"Статические эскизы тестового сигнала.","tr":"Test sinyalinden statik önizlemeler.","pl":"Statyczne podglądy sygnału testowego.","nl":"Statische voorbeelden van een testsignaal.","sv":"Statiska förhandsvisningar från en testsignal.","da":"Statiske forhåndsvisninger fra et testsignal.","no":"Statiske forhåndsvisninger fra et testsignal.","fi":"Staattiset esikatselut testisignaalista.","cs":"Statické náhledy z testovacího signálu.","sk":"Statické náhľady z testovacieho signálu.","hu":"Statikus előnézetek tesztjelből.","ro":"Previzualizări statice dintr-un semnal de test.","uk":"Статичні ескізи тестового сигналу."};
function refreshModeLabels() {
  document.getElementById('visPreviewNote').textContent=visualizerPreviewLabels[document.documentElement.lang]||visualizerPreviewLabels.en;
  for (const [index,mode] of VIS_MODES.entries()) {
    visPickerGrid.children[index].lastElementChild.textContent = modeLabel(mode);
  }
  document.getElementById('miniBarVis').title = modeLabel(VIS_MODES.find(m => m.key === visMode));
}
refreshModeLabels();
document.addEventListener('waveframe:language-changed', refreshModeLabels);
visualizerWrap.classList.toggle('mode-none', visMode === 'none');
visPickerGrid.addEventListener('click', (e) => {
  const card = e.target.closest('.vis-picker-card');
  if (!card) return;
  visMode = card.dataset.mode;
  document.getElementById('miniBarVis').title = modeLabel(VIS_MODES.find(m => m.key === visMode));
  window.dispatchEvent(new Event('waveframe:visual-changed'));
  WaveframeBackup.persist(localStorage,'waveframe.visMode', visMode);
  syncVisualizerSelection();
  visualizerWrap.classList.toggle('mode-none', visMode === 'none');
});
function syncVisualizerSelection() {
  [...visPickerGrid.children].forEach(card => {
    const active = card.dataset.mode === visMode;
    card.classList.toggle('active', active);
    card.setAttribute('aria-pressed', String(active));
  });
}
btnVisPicker.setAttribute('aria-controls', visPickerGrid.id);
btnVisPicker.setAttribute('aria-expanded', String(!visPickerGrid.classList.contains('dep-hidden')));
// Static thumbnail gallery, drawn by the production renderer on demand.
// One pending frame at most, one bounded thumbnail per frame. Album Art
// keeps its original icon, and no demo samples ever reach playback.
let visPreviewFrame=0;
const visPreviewFailures=new Set();
function stopVisualizerPreviews(){
 if(visPreviewFrame)cancelAnimationFrame(visPreviewFrame);visPreviewFrame=0;
}
function previewPickerVisible(){return !document.hidden&&!visPickerGrid.classList.contains('dep-hidden')&&visPickerGrid.getClientRects().length>0;}
function renderVisualizerThumbnail(mode){
 const c=document.createElement('canvas');c.width=192;c.height=108;const g=c.getContext('2d',{willReadFrequently:true});if(!g)return null;
 const renderer=OpsisSharedVisualizers.create(),f=new Uint8Array(1024),l=new Uint8Array(1024),r=new Uint8Array(1024);
 for(let i=0;i<1024;i++){l[i]=Math.round(128+75*Math.sin(i/21)+18*Math.sin(i/7));r[i]=Math.round(128+65*Math.cos(i/19));}
 let best=null,visible=0;
 try{
  for(let frame=0;frame<32;frame++){
   for(let i=0;i<1024;i++)f[i]=i<16?240:Math.round(45+190*Math.exp(-i/650)*(.52+.48*Math.sin(i/34+frame*.15)));
   renderer.draw(mode,g,c.width,c.height,f,l,OpsisSharedVisualizers.defaultPalette,1,[l,r]);
   if(frame%6!==5&&frame!==31)continue;
   const pixels=g.getImageData(0,0,c.width,c.height),data=pixels.data;let count=0;for(let i=3;i<data.length;i+=4)if(data[i])count++;
   if(count>visible){visible=count;best=pixels;}
  }
  if(!best)return null;
  g.putImageData(best,0,0);return {url:c.toDataURL('image/png'),visible};
 }finally{renderer.reset();c.width=0;c.height=0;}
}
function scheduleVisualizerPreviews(){
 if(visPreviewFrame||!previewPickerVisible())return;
 const pending=Array.from(visPickerGrid.children).find(c=>c.dataset.mode!=='none'&&c.dataset.preview!=='ready'&&!visPreviewFailures.has(c.dataset.mode));
 if(!pending){
  visPickerGrid.dataset.previewState=visPreviewFailures.size?'partial':'ready';return;
 }
 visPickerGrid.dataset.previewState='loading';
 visPreviewFrame=requestAnimationFrame(()=>{
  visPreviewFrame=0;if(!previewPickerVisible())return;
  try{
   const result=renderVisualizerThumbnail(pending.dataset.mode);
   if(!result)throw Error('empty-preview');
   const img=document.createElement('img');img.className='vis-card-preview';img.src=result.url;img.alt='';img.setAttribute('aria-hidden','true');
   pending.firstElementChild.replaceWith(img);pending.dataset.preview='ready';pending.dataset.visiblePixels=String(result.visible);
  }catch{visPreviewFailures.add(pending.dataset.mode);}
  scheduleVisualizerPreviews();
 });
}
function syncVisualizerPreviewVisibility(){
 if(previewPickerVisible())scheduleVisualizerPreviews();else stopVisualizerPreviews();
}
function setVisualizerPickerOpen(open){
 visPickerGrid.classList.toggle('dep-hidden',!open);document.getElementById('visPreviewNote').classList.toggle('dep-hidden',!open);
 btnVisPicker.setAttribute('aria-expanded',String(open));
 if(open){visPreviewFailures.clear();scheduleVisualizerPreviews();visPickerGrid.querySelector('[aria-pressed="true"]')?.scrollIntoView({block:'nearest'});}
 else stopVisualizerPreviews();
}
btnVisPicker.addEventListener('click',()=>setVisualizerPickerOpen(visPickerGrid.classList.contains('dep-hidden')));
document.addEventListener('visibilitychange',syncVisualizerPreviewVisibility);
window.addEventListener('waveframe:tab-selected',syncVisualizerPreviewVisibility);
visPickerGrid.addEventListener('keydown', e => {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  const cards = [...visPickerGrid.children];
  const i = cards.indexOf(e.target);
  if (i < 0) return;
  const step = getComputedStyle(visPickerGrid).direction === 'rtl' ? -1 : 1;
  const cols = cards.filter(c => c.offsetTop === cards[0].offsetTop).length;
  const destinations = {Home:0, End:cards.length-1, ArrowLeft:i-step, ArrowRight:i+step, ArrowUp:i-cols, ArrowDown:i+cols};
  if (Object.hasOwn(destinations,e.key)) {
    e.stopPropagation();
    e.preventDefault();
    cards[destinations[e.key]]?.focus();
    return;
  }
  if (e.key !== 'Escape') return;
  e.stopPropagation();
  setVisualizerPickerOpen(false);
  btnVisPicker.focus();
});

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  if (rect.width === 0) return;
  const width=Math.round(rect.width*devicePixelRatio),height=Math.round(rect.height*devicePixelRatio);
  if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
  window.dispatchEvent(new Event('waveframe:visual-changed'));
}
setTimeout(resizeCanvas, 0);
window.addEventListener('resize', resizeCanvas);

const meterBars = els.miniMeter ? Array.from(els.miniMeter.children) : [];
const stereoSamples=[new Float32Array(2048),new Float32Array(2048)];
const stereoNodes=['Left','Right'].map((side,i)=>({channel:i?'R':'L',fill:document.getElementById('enhancer'+side+'Fill'),peak:document.getElementById('enhancer'+side+'Peak'),rms:document.getElementById('enhancer'+side+'Rms'),estimate:document.getElementById('enhancer'+side+'True')}));
let stereoReading=null;
const observedPeakHold=OpsisFeatureGuide.createObservedPeakHold();
function renderObservedPeakHold(){
 const $=id=>document.getElementById('enhancerHold'+id),state=observedPeakHold.read(),lang=WaveframeBackup.readPreference(localStorage,'waveframe.lang','el'),ui=OpsisFeatureGuide.observedPeakUi(lang),base=enhancerLabels();
 const fmt=(value,unit)=>value===null?'—':(Number.isFinite(value)?value.toFixed(1):'−∞')+' '+unit;
 $('Title').textContent=ui.title;$('Note').textContent=ui.note;$('Reset').textContent=OpsisFeatureGuide.enhancerResetUi(lang).reset;
 $('LeftLabel').textContent=$('RightLabel').textContent=base.peak;$('ReductionLabel').textContent=base.reduction;
 $('Left').textContent=fmt(state.left,'dBFS');$('Right').textContent=fmt(state.right,'dBFS');$('Reduction').textContent=fmt(state.reduction,'dB');
 $('State').textContent=state.over?OpsisFeatureGuide.stereoMeterUi(lang).over:'';
 $('State').classList.toggle('over',state.over);
 $('Reset').disabled=state.left===null&&state.right===null&&state.reduction===null&&!state.over;
}
document.getElementById('enhancerHoldReset').addEventListener('click',()=>{observedPeakHold.reset();renderObservedPeakHold();});
document.addEventListener('waveframe:language-changed',renderObservedPeakHold);renderObservedPeakHold();
function syncStereoLabels(){
 const lang=WaveframeBackup.readPreference(localStorage,'waveframe.lang','el'),l=OpsisFeatureGuide.stereoMeterUi(lang),base=enhancerLabels();
 document.getElementById('enhancerStereoTitle').textContent=l.title;document.getElementById('enhancerStereoNote').textContent=l.note;
 for(const n of stereoNodes){for(const [el,label] of [[n.peak,base.peak],[n.rms,base.rms],[n.estimate,l.estimate]]){el.setAttribute('aria-label',n.channel+' · '+label);el.title=n.channel+' · '+label;}}
 document.getElementById('enhancerStereoState').textContent=stereoReading?stereoReading.over?l.over:'':base.idle;
}
function updateStereoMeter(available,refresh){
 const branch=engine.stereoMeter,active=!!(available&&branch);
 if(active){branch.left.getFloatTimeDomainData(stereoSamples[0]);branch.right.getFloatTimeDomainData(stereoSamples[1]);}
 else stereoSamples.forEach(s=>s.fill(0));
 const readings=stereoSamples.map(s=>OpsisFeatureGuide.sampleMeter(s));
 for(const [i,n] of stereoNodes.entries()){n.fill.style.width=(active?readings[i].level*100:0).toFixed(1)+'%';n.fill.classList.toggle('over',active&&readings[i].over);}
 if(active)observedPeakHold.observe(readings,null,engine.limiter?.reduction);
 if(!refresh&&active===!!stereoReading)return;
 const estimates=active?stereoSamples.map(s=>OpsisFeatureGuide.interSampleEstimate(s)):[null,null];
 if(active)observedPeakHold.observe(null,estimates,null);
 renderObservedPeakHold();
 stereoReading=active?{over:readings.some(r=>r.over)||estimates.some(r=>r?.over)}:null;
 const fmt=(value,unit)=>active&&value!==undefined?(Number.isFinite(value)?value.toFixed(1):'−∞')+' '+unit:'—';
 for(const [i,n] of stereoNodes.entries()){n.peak.textContent=fmt(readings[i].peakDb,'dBFS');n.rms.textContent=fmt(readings[i].rmsDb,'dBFS');n.estimate.textContent=fmt(estimates[i]?.interpolated?estimates[i].db:undefined,'dBTP ≈');}
 syncStereoLabels();
}
document.addEventListener('waveframe:language-changed',syncStereoLabels);
syncStereoLabels();
const meterSamples=new Float32Array(2048),signalFill=document.getElementById('enhancerPeakFill'),signalState=document.getElementById('enhancerSignalState');
const signalPeak=document.getElementById('enhancerPeakValue'),signalRms=document.getElementById('enhancerRmsValue'),signalReduction=document.getElementById('enhancerReductionValue');
let lastSignalText=0,previousSignalActive=false,previousSignalOver=false;
function syncSignalLabels(){
 const labels=enhancerLabels();
 for(const [id,key] of [['enhancerSignalTitle','meter'],['enhancerPeakLabel','peak'],['enhancerRmsLabel','rms'],['enhancerReductionLabel','reduction']])document.getElementById(id).textContent=labels[key];
 signalState.textContent=previousSignalActive?(previousSignalOver?labels.over:''):labels.idle;
}
document.addEventListener('waveframe:language-changed',syncSignalLabels);
syncSignalLabels();
function updateMiniMeter(active,now) {
 const available=!!(active&&engine.ctx?.state==='running'&&engine.analyser?.getFloatTimeDomainData);
 if(available)engine.analyser.getFloatTimeDomainData(meterSamples);
 else meterSamples.fill(0);
 const reading=OpsisFeatureGuide.sampleMeter(meterSamples);
 meterBars.forEach((bar,i)=>bar.classList.toggle('lit',available&&reading.level>=(i+1)/meterBars.length));
 signalFill.style.width=(reading.level*100).toFixed(1)+'%';
 signalFill.classList.toggle('over',available&&reading.over);
 // Text readings are throttled, while inactive/over-range transitions are immediate.
 const refresh=now-lastSignalText>=250||available!==previousSignalActive||reading.over!==previousSignalOver;
 updateStereoMeter(available,refresh);
 if(refresh){
  lastSignalText=now;previousSignalActive=available;previousSignalOver=reading.over;
  const format=value=>available?(Number.isFinite(value)?value.toFixed(1):'−∞')+' dBFS':'—';
  signalPeak.textContent=format(reading.peakDb);signalRms.textContent=format(reading.rmsDb);
  const reduction=engine.limiter?.reduction;
  signalReduction.textContent=available&&Number.isFinite(reduction)?reduction.toFixed(1)+' dB':'—';
  syncSignalLabels();
 }
}
const tabPlayerEl = document.getElementById('tab-player');
let lastVisualFrame=0,visualFrameId=0,visualDirty=true;
const visualMotionQuery=window.matchMedia('(prefers-reduced-motion: reduce)');
sharedVisualizer.setFeedbackAllowed(!visualMotionQuery.matches);
const enhanceTabEl=document.getElementById('tab-enhance');
function visibleVisualizer(){const mini=document.body.classList.contains('mini-mode');return (mini?!document.body.classList.contains('mini-video-owner'):commonMediaStageVisible('player'))&&visMode!=='none';}
function visibleMeter(){return meterBars.length>0&&enhanceTabEl.classList.contains('active')&&!document.body.classList.contains('mini-mode');}
function scheduleVisual(){if(!visualFrameId&&!document.hidden&&(visibleVisualizer()||visibleMeter()))visualFrameId=requestAnimationFrame(renderLoop);}
function invalidateVisual(){
  visualDirty=true;
  const active=audioVisualActive();Backgrounds.setAudioActive(active);
  if(document.hidden||!visibleVisualizer())sharedVisualizer.reset();
  if(document.hidden||!(visibleVisualizer()||visibleMeter())){if(visualFrameId)cancelAnimationFrame(visualFrameId);visualFrameId=0;return;}
  scheduleVisual();
}
function renderLoop(now=performance.now()){
  visualFrameId=0;if(document.hidden)return;
  const active=audioVisualActive(),vis=visibleVisualizer(),meter=visibleMeter();
  if(!vis&&!meter)return;
  if(visualDirty||(active&&now-lastVisualFrame>=32)){
    const drawVis=vis&&(visualDirty||!visualMotionQuery.matches);
    lastVisualFrame=now;visualDirty=false;
    if(active&&engine.analyser&&drawVis){engine.analyser.getByteFrequencyData(freqData);engine.analyser.getByteTimeDomainData(timeData);}
    else{freqData.fill(0);timeData.fill(128);}
    if(drawVis){let stereo=null;if(active&&visMode==='stereoConstellation'&&engine.stereoMeter){engine.stereoMeter.left.getByteTimeDomainData(visualStereo[0]);engine.stereoMeter.right.getByteTimeDomainData(visualStereo[1]);stereo=visualStereo;}sharedVisualizer.draw(visMode,vctx,canvas.width,canvas.height,freqData,timeData,OpsisSharedVisualizers.defaultPalette,devicePixelRatio,stereo,active);}
    if(meter)updateMiniMeter(active,now);
  }
  if(active&&(meter||(vis&&!visualMotionQuery.matches)))scheduleVisual();
}
visualMotionQuery.addEventListener('change',()=>{sharedVisualizer.setFeedbackAllowed(!visualMotionQuery.matches);invalidateVisual();});
for(const ev of ['waveframe:audio-activity','waveframe:visual-changed'])window.addEventListener(ev,invalidateVisual);
document.addEventListener('visibilitychange',invalidateVisual);
const visualObserver=new MutationObserver(invalidateVisual);
for(const node of [tabPlayerEl,enhanceTabEl,document.body])visualObserver.observe(node,{attributes:true,attributeFilter:['class']});
invalidateVisual();

/* ------------------------------------------------------------------ */
/* Dependencies (FFmpeg)                                              */
/* ------------------------------------------------------------------ */

const depFfmpegStatus = document.getElementById('depFfmpegStatus');
const btnInstallDeps = document.getElementById('btnInstallDeps');
const depsProgress = document.getElementById('depsProgress');

let depsCheckPending=null;
async function refreshDepsStatus() {
  if(!depsCheckPending)depsCheckPending=window.waveframe.checkDeps().catch(()=>null).finally(()=>{depsCheckPending=null;});
  const status = await depsCheckPending;
  if(!status?.ffmpeg)return;
  const ok = status.ffmpeg.ok;
  depFfmpegStatus.textContent = ok ? t('settings.depsOk') : t('settings.depsMissing');
  depFfmpegStatus.className = 'dep-status ' + (ok ? 'ok' : 'missing');
  btnInstallDeps.style.display = ok ? 'none' : 'inline-block';
}

window.waveframe.onDepsProgress(({ phase, pct }) => {
  if (phase === 'download') depsProgress.textContent = t('settings.depsDownloading') + Math.round(pct * 100) + '%';
  else if (phase === 'extract') depsProgress.textContent = t('settings.depsExtracting');
  else if (phase === 'done') depsProgress.textContent = t('settings.depsDone');
});

btnInstallDeps.addEventListener('click', async () => {
  btnInstallDeps.disabled = true;
  depsProgress.textContent = t('settings.depsDownloading') + '0%';
  try {
    const result = await window.waveframe.installDeps();
    if (result.ok) await refreshDepsStatus();
    else depsProgress.textContent = result.cancelled ? '' : t('settings.depsError') + result.error;
  } catch (err) {
    depsProgress.textContent = t('settings.depsError') + err.message;
  } finally {
    btnInstallDeps.disabled = false;
  }
});

document.addEventListener('waveframe:language-changed',()=>{if(document.querySelector('.tab-btn.active')?.dataset.tab==='settings')void refreshDepsStatus();});

/* ------------------------------------------------------------------ */
/* Boot                                                                */
/* ------------------------------------------------------------------ */

renderPresetGrid();
renderUserPresets();
restorePreferences();
restorePlaylist();
initMixedQueue();
updateTrackNameUi();
restoreWorkspace();

window.waveframe.onMediaKey(routeMediaCommand);
// after the whole script has run; a file opened from Explorer still wins
setTimeout(restoreMusicSession,0);

/* ---- Taskbar thumbnail toolbar icons (drawn on a canvas, no image assets needed) ---- */
function drawThumbIcon(draw) {
  const c = document.createElement('canvas');
  c.width = 32; c.height = 32;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1a1a1a';
  draw(ctx);
  return c.toDataURL('image/png');
}
window.waveframe?.setThumbbarIcons?.({
  prev: drawThumbIcon((ctx) => {
    ctx.fillRect(8, 8, 3, 16);
    ctx.beginPath(); ctx.moveTo(24, 8); ctx.lineTo(24, 24); ctx.lineTo(13, 16); ctx.closePath(); ctx.fill();
  }),
  next: drawThumbIcon((ctx) => {
    ctx.beginPath(); ctx.moveTo(8, 8); ctx.lineTo(8, 24); ctx.lineTo(19, 16); ctx.closePath(); ctx.fill();
    ctx.fillRect(21, 8, 3, 16);
  }),
  play: drawThumbIcon((ctx) => {
    ctx.beginPath(); ctx.moveTo(10, 7); ctx.lineTo(10, 25); ctx.lineTo(25, 16); ctx.closePath(); ctx.fill();
  }),
  pause: drawThumbIcon((ctx) => {
    ctx.fillRect(9, 7, 5, 18);
    ctx.fillRect(18, 7, 5, 18);
  }),
});

// First-run guidance is the welcome splash (main process, once per major.minor version); the old in-page tutorial is no longer auto-opened.


/* ---- renderer self-test: `WAVEFRAME_SELFTEST=1 npm start` runs this inside the real Electron renderer and prints the result ---- */
window.__selfTest = async function () {
  const out = [];
  const check = (name, ok, extra) => out.push({ name, ok: !!ok, extra: extra === undefined ? '' : String(extra) });
  try {
    check('cold renderer does not initialize live audio',engine.ctx===null&&!engine.analyser);
    {
      // every player's seek bar uses the width of its row, however long the media is
      const short=['seek','mixedSeek','vpSeek'].filter(id=>getComputedStyle(document.getElementById(id)).flexGrow!=='1');
      check('all three seek bars stretch across their row',!short.length,short.join());
      check('the common player shows a single now-playing block',!!document.getElementById('mixedArt')&&getComputedStyle(document.querySelector('#tab-player .now-playing')).display===(document.body.classList.contains('mixed-session')?'none':'block'));
    }
    {
      const saved=playlist,field=playlistGroupField.value;
      playlist=[{name:'history-a',path:'C:\\opsis-history\\a.mp3'},{name:'history-b',path:'C:\\opsis-history\\b.mp3'}];
      playHistory.clear();notePlay(playlist[0]);
      playlistGroupField.value='history';playlistGroupValue.value='';renderPlaylist(false);
      const names=()=>[...els.playlist.querySelectorAll('.playlist-track-name')].map(n=>n.textContent).join();
      Object.assign(playlist[0],{year:'1999',albumartist:'Various Artists',composer:'Głośność',lyricist:'Kırpma'});
      Object.assign(playlist[1],{year:'2020',albumartist:'Other Artist'});
      playlistGroupField.value='year';playlistGroupValue.value='';renderPlaylist(false);playlistGroupValue.value='g:1999';renderPlaylist(false);
      check('year collection filters actual playlist without reordering',names()==='history-a'&&playlist.map(v=>v.name).join()==='history-a,history-b');
      playlistGroupField.value='albumartist';playlistGroupValue.value='';renderPlaylist(false);playlistGroupValue.value='g:various artists';renderPlaylist(false);
      check('album artist collection filters actual playlist',names()==='history-a');
      playlistGroupField.value='';playlistGroupValue.value='';playlistSearch.value='GLOSNOSC KIRPMA 1999';renderPlaylist(false);
      check('music search uses extended tags and keyboard aliases',names()==='history-a');
      playlistSearch.value='';playlistGroupField.value='history';playlistGroupValue.value='';renderPlaylist(false);
      playlistGroupValue.value='recent';renderPlaylist(false);const recent=names();
      playlistGroupValue.value='never';renderPlaylist(false);const never=names();
      const noLyrics=await window.waveframe.readLyrics('relative.mp3');
      check('lyrics route refuses a relative path',!!noLyrics.error,JSON.stringify(noLyrics));
      check('playlist export and lyrics buttons exist',!!document.getElementById('playlistExport')&&!!document.getElementById('playlistLyrics'));
      check('tag undo is off until something was written',document.getElementById('metadataUndo').disabled);
      const nothing=await window.waveframe.undoMetadata();
      check('tag undo reaches the main process and reports an empty list',/Nothing to undo/.test(nothing.error||''),nothing.error);
      check('history collections filter the real playlist',recent==='history-a'&&never==='history-b'&&!playlistHistoryClear.hidden,recent+'|'+never);
      playlistHistoryClear.click();playlistGroupValue.value='never';renderPlaylist(false);
      check('clear history empties the stored history',playHistory.size===0&&localStorage.getItem('waveframe.playHistory')===null&&names()==='history-a,history-b');
      const priorViews=musicViews,priorStored=localStorage.getItem(MUSIC_VIEWS_KEY);
      const oldSearch=playlistSearch.value,oldDuplicates=playlistDuplicates.checked;
      musicViews=[];playlistGroupField.value='';playlistGroupValue.value='';playlistSearch.value='history-a';playlistDuplicates.checked=false;
      playlistSaveView.click();inputModalField.value='Selftest view';inputModalOk.click();await Promise.resolve();await Promise.resolve();
      check('save music view button persists rule and filters real playlist',names()==='history-a'&&JSON.parse(localStorage.getItem(MUSIC_VIEWS_KEY)||'[]')[0]?.query==='history-a');
      check('saved music view follows matching items without changing playback order',playlist.map(v=>v.name).join()==='history-a,history-b'&&playlistGroupField.value==='saved');
      playlistEditView.click();
      check('edit collection restores existing rule controls',editingMusicView?.name==='Selftest view'&&playlistSearch.value==='history-a'&&!playlistCancelEditView.hidden&&playlistGroupField.querySelector('option[value="saved"]').disabled);
      playlistSearch.value='history-b';playlistSearch.dispatchEvent(new Event('input'));
      playlistCancelEditView.click();check('cancel collection edit restores original rule and results',editingMusicView===null&&names()==='history-a'&&musicViews[0]?.query==='history-a');
      playlistEditView.click();playlistSearch.value='history-b';playlistSaveView.click();
      check('edit name dialog starts with current name',inputModalField.value==='Selftest view');
      inputModalField.value='Renamed view';inputModalOk.click();await Promise.resolve();await Promise.resolve();
      check('edit collection atomically updates rule and name',musicViews.length===1&&musicViews[0]?.name==='Renamed view'&&musicViews[0]?.query==='history-b'&&names()==='history-b'&&playlistGroupValue.value==='Renamed view');
      check('edited collection persists without altering playback list',JSON.parse(localStorage.getItem(MUSIC_VIEWS_KEY)||'[]')[0]?.name==='Renamed view'&&playlist.map(v=>v.name).join()==='history-a,history-b');
      playlistDeleteView.click();inputModalCancel.click();await Promise.resolve();await Promise.resolve();
      check('saved music view deletion cancellation retains filter',musicViews.length===1&&names()==='history-b');
      playlistDeleteView.click();inputModalOk.click();await Promise.resolve();await Promise.resolve();
      check('delete saved music view button removes only filter',musicViews.length===0&&names()==='history-a,history-b'&&playlist.length===2&&JSON.parse(localStorage.getItem(MUSIC_VIEWS_KEY)||'[]').length===0);
      playlistGroupField.value='';playlistGroupField.dispatchEvent(new Event('change'));playlistSearch.value='history-a';playlistAdvancedView.click();
      playlistRuleAdd.click();
      const last=()=>playlistRuleRows.lastElementChild;
      last().querySelector('select').value='year';last().querySelector('select').dispatchEvent(new Event('change'));
      last().querySelectorAll('select')[1].value='g:2020';last().querySelectorAll('select')[1].dispatchEvent(new Event('change'));
      check('advanced collection AND intersects real playlist rules',names()===''&&playlistSearch.disabled);
      playlistRuleMode.value='any';playlistRuleMode.dispatchEvent(new Event('change'));
      check('advanced collection OR combines real playlist rules',names()==='history-a,history-b');
      playlistSaveView.click();inputModalField.value='Advanced view';inputModalOk.click();await Promise.resolve();await Promise.resolve();
      check('advanced collection saves and selects exact rule set',musicViews.length===1&&musicViews[0]?.mode==='any'&&musicViews[0]?.rules.length===2&&names()==='history-a,history-b');
      playlistEditView.click();playlistRuleMode.value='all';playlistRuleMode.dispatchEvent(new Event('change'));
      check('advanced collection editing previews without persistence',names()===''&&musicViews[0]?.mode==='any');
      playlistCancelEditView.click();check('advanced collection cancel restores saved rules',musicRuleDraft===null&&names()==='history-a,history-b'&&!playlistSearch.disabled);
      editingMusicView=null;musicRuleDraft=null;renderMusicRuleEditor();musicViews=priorViews;if(priorStored===null)localStorage.removeItem(MUSIC_VIEWS_KEY);else localStorage.setItem(MUSIC_VIEWS_KEY,priorStored);
      playlistSearch.value=oldSearch;playlistDuplicates.checked=oldDuplicates;
      playlist=saved;playlistGroupField.value=field;playlistGroupValue.value='';renderPlaylist(false);
    }
    // Real Chromium TimeRanges regression: seek alone must not count as
    // listening. Use an isolated, muted synthetic WAV, then release it.
    {
      const rate=8000,count=rate*4,bytes=new Uint8Array(44+count*2),view=new DataView(bytes.buffer);
      const ascii=(at,s)=>{for(let i=0;i<s.length;i++)bytes[at+i]=s.charCodeAt(i);};
      ascii(0,'RIFF');view.setUint32(4,bytes.length-8,true);ascii(8,'WAVE');ascii(12,'fmt ');view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,rate,true);view.setUint32(28,rate*2,true);view.setUint16(32,2,true);view.setUint16(34,16,true);ascii(36,'data');view.setUint32(40,count*2,true);
      const url=URL.createObjectURL(new Blob([bytes],{type:'audio/wav'})),el=new Audio();
      el.muted=true;el.preload='auto';
      const wait=async(fn,ms=5000)=>{const end=performance.now()+ms;while(performance.now()<end){if(fn())return true;await new Promise(r=>setTimeout(r,40));}return !!fn();};
      const eligible=()=>OpsisPlayHistory.listened(OpsisPlayHistory.playedSeconds(el.played,el.duration),el.duration);
      try{
        el.src=url;
        const loaded=await wait(()=>el.readyState>=2&&Math.abs(el.duration-4)<.1);
        check('history fixture decodes real WAV',loaded);
        if(loaded){
          el.currentTime=3;
          const sought=await wait(()=>!el.seeking&&Math.abs(el.currentTime-3)<.1);
          check('history ignores seek beyond listening threshold',sought&&!eligible());
          await el.play();
          const progressed=await wait(()=>el.currentTime>3.1);
          el.pause();
          check('history rejects short playback after a large seek',progressed&&!eligible());
          el.currentTime=0;
          await wait(()=>!el.seeking&&el.currentTime<.1);
          await el.play();
          const counted=await wait(eligible,5000);
          el.pause();
          check('history counts actual played ranges after sufficient playback',counted,OpsisPlayHistory.playedSeconds(el.played,el.duration));
        }
      }finally{el.pause();el.removeAttribute('src');el.load();URL.revokeObjectURL(url);}
    }
    const seen=[];let failTail=true;
    const loader=createLazyLoader(async name=>{seen.push(name);if(name==='tail'&&failTail){failTail=false;throw Error('fixture');}});
    const first=loader('fixture',['base','tail']);
    check('concurrent lazy loads share one promise',first===loader('fixture',['base','tail']));
    await first.catch(()=>{});
    await loader('fixture',['base','tail']);
    check('lazy module retry does not execute completed prefix twice',seen.join(',')==='base,tail,tail');
    await loader('fixture',['base','tail']);
    check('successful lazy module remains idempotent',seen.length===3);
    engine.setVolume(.65);engine.setBassBoost(3);
    check('inactive audio settings retain state without allocating device',engine.ctx===null&&engine.state.volume===.65&&engine.state.bassBoost===3);
    engine.ensureGraph();
    check('first audio use allocates real graph and retains settings',!!engine.ctx&&!!engine.analyser&&engine.state.bassBoost===3);
    engine.setVolume(.8);engine.setBassBoost(0);
    // Real offline diagnostic renders from the two actual captured presets,
    // remeasure the equal-level output; never apply gain to live playback.
    {
      const old=engine.state.volumeBoost;
      try{
        engine.setVolumeBoostDb(0);document.querySelector('[data-ab-capture="A"]').click();
        engine.setVolumeBoostDb(6);document.querySelector('[data-ab-capture="B"]').click();
        engine.setVolumeBoostDb(old);
        const before=JSON.stringify(engine.state);
        await runABReference();
        check('A/B actual offline renders measure distinct loudness',!!abMeasured&&abMeasured.B.lufs-abMeasured.A.lufs>4,JSON.stringify(abMeasured));
        check('A/B actual remeasurement matches loudness without amplification',!!abMeasured&&Math.abs(abMeasured.A.matched-abMeasured.B.matched)<.15&&abMeasured.A.attenuation<=0&&abMeasured.B.attenuation<=0);
        check('A/B diagnostic leaves live processing and output route unchanged',JSON.stringify(engine.state)===before);
        check('A/B actual measured values appear in workbench',!document.getElementById('enhancerABMeasures').hidden&&document.getElementById('enhancerABBMatched').textContent!=='—');
        const fixture=new AudioBuffer({length:48000*4,numberOfChannels:1,sampleRate:48000});
        const data=fixture.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=.08*Math.sin(2*Math.PI*440*i/48000);
        const input=document.getElementById('enhancerABFile'),selectFile=file=>{const dt=new DataTransfer();dt.items.add(file);input.files=dt.files;input.dispatchEvent(new Event('change',{bubbles:true}));};
        const picker=document.getElementById('enhancerABFilePick'),name=document.getElementById('enhancerABFileName'),sourceUi=OpsisFeatureGuide.abSourceUi(WaveframeBackup.readPreference(localStorage,'waveframe.lang','el'));
        let pickerClicks=0;input.addEventListener('click',e=>{e.preventDefault();pickerClicks++;},{once:true});picker.click();
        check('A/B localized picker uses the original file input without losing the current measurement',input.hidden&&pickerClicks===1&&picker.textContent===sourceUi.pick&&name.textContent===sourceUi.synthetic&&!!abMeasured);
        const file=new File([encodeWavBuffer(fixture)],'reference.wav',{type:'audio/wav'});
        selectFile(file);check('A/B actual WAV selection invalidates old reference measurements',abReferenceFile?.name===file.name&&abReferenceFile.size===file.size&&!abMeasured&&name.textContent===file.name);
        const excerpt=await decodeABReference(abReferenceFile);
        check('A/B actual decoded PCM reference crops and duplicates mono',excerpt.length===144000&&excerpt.numberOfChannels===2&&excerpt.getChannelData(0)[501]===excerpt.getChannelData(1)[501]);
        const pendingReference=runABReference();
        check('A/B picker and reset are locked during the reference measurement',picker.disabled&&input.disabled&&document.getElementById('enhancerABFileReset').disabled);
        await pendingReference;
        check('A/B actual WAV reference measures and matches without changing live state',!!abMeasured&&abMeasured.B.lufs-abMeasured.A.lufs>4&&Math.abs(abMeasured.A.matched-abMeasured.B.matched)<.15&&JSON.stringify(engine.state)===before);
        check('A/B measured matched peak is displayed without exceeding target ceiling',document.getElementById('enhancerABBMatchedPeak').textContent===abMeasured?.B.matchedPeak.toFixed(2)&&abMeasured.B.matchedPeak<=-.99);
        const chart=document.getElementById('enhancerABTemporal'),mode=document.getElementById('enhancerABTemporalLevel'),metric=document.getElementById('enhancerABTemporalMetric'),slider=document.getElementById('enhancerABTemporalWindow');
        const env=abMeasured?.B.envelope,raw=env?.original.windows[20],matched=env?.matched.windows[20];
        check('A/B actual rendered temporal envelopes include tail and matched samples',env?.original.windows.length===80&&env.original.duration===4&&Number.isFinite(raw?.rms)&&Math.abs(raw.rms+abMeasured.B.attenuation-matched.rms)<.001&&!chart.hidden);
        mode.value='original';mode.dispatchEvent(new Event('change'));metric.value='peak';metric.dispatchEvent(new Event('change'));slider.value='20';slider.dispatchEvent(new Event('input'));
        check('A/B temporal chart uses selected measured window and metric',document.getElementById('enhancerABTemporalValues').textContent.includes(raw.peak.toFixed(1)+' dBFS')&&document.getElementById('enhancerABTemporalB').getAttribute('d').split('H').length===81);
        mode.value='matched';metric.value='rms';slider.value='0';renderABTemporal();
        selectFile(new File([new Uint8Array(64)],'bad.wav',{type:'audio/wav'}));await runABReference();
        check('A/B malformed WAV is rejected without synthetic fallback',abMeasureError&&!abMeasured&&document.getElementById('enhancerABMeasures').hidden);
        document.getElementById('enhancerABFileReset').click();
        check('A/B reference reset restores synthetic default',abReferenceFile===null&&!input.files.length&&!abMeasureError&&!picker.disabled&&name.textContent===sourceUi.synthetic);
        check('A/B temporal chart reset removes old plotted measurements',chart.hidden&&!document.getElementById('enhancerABTemporalB').hasAttribute('d')&&!document.getElementById('enhancerABTemporalValues').textContent);

      }finally{engine.setVolumeBoostDb(old);}
    }
    // Actual Chromium audio graph with different signed stereo levels.
    {
      const rate=48000,frames=rate/4,offline=new OfflineAudioContext(2,frames,rate);
      const source=offline.createBufferSource(),buffer=offline.createBuffer(2,frames,rate);
      buffer.getChannelData(0).fill(.25);buffer.getChannelData(1).fill(-.5);source.buffer=buffer;
      source.connect(offline.destination);const meter=OpsisFeatureGuide.attachStereoMeter(offline,source);
      source.start();const suspended=offline.suspend(.125),rendered=offline.startRendering();await suspended;
      const left=new Float32Array(2048),right=new Float32Array(2048);meter.left.getFloatTimeDomainData(left);meter.right.getFloatTimeDomainData(right);
      const a=OpsisFeatureGuide.sampleMeter(left),b=OpsisFeatureGuide.sampleMeter(right);
      // Feed the measured offline channels into the same hold accumulator and
      // DOM display as the live meter. No simulated endpoint or output change.
      observedPeakHold.reset();
      observedPeakHold.observe([a,b],[OpsisFeatureGuide.interSampleEstimate(left),OpsisFeatureGuide.interSampleEstimate(right)],null);
      renderObservedPeakHold();
      check('observed peak hold displays actual offline stereo measurements',document.getElementById('enhancerHoldLeft').textContent===a.peakDb.toFixed(1)+' dBFS'&&document.getElementById('enhancerHoldRight').textContent===b.peakDb.toFixed(1)+' dBFS'&&document.getElementById('enhancerHoldReduction').textContent==='—');
      document.getElementById('enhancerHoldReset').click();
      check('peak hold reset clears only observed measurements',observedPeakHold.read().left===null&&observedPeakHold.read().right===null&&document.getElementById('enhancerHoldLeft').textContent==='—'&&document.getElementById('enhancerHoldReset').disabled);
      check('actual Chromium stereo analysis separates left and right',Math.abs(a.peakDb-20*Math.log10(.25))<.2&&Math.abs(b.peakDb-20*Math.log10(.5))<.2,JSON.stringify([a,b]));
      await offline.resume();const result=await rendered;
      check('stereo measurement branch never sums back into actual output',Math.abs(result.getChannelData(0)[4000]-.25)<1e-6&&Math.abs(result.getChannelData(1)[4000]+.5)<1e-6);
      check('live graph owns independent post-limiter analysers',!!engine.stereoMeter&&engine.stereoMeter.left!==engine.stereoMeter.right&&engine.stereoMeter.left.fftSize===2048);
    }
    // Exercise ownership independently of a physical native video device.
    const gate=Object.create(AudioEngine.prototype);gate.stopAlternateSources=()=>{};
    let starts=0,blocks=0,resolveStop;
    const waitStop=new Promise(r=>{resolveStop=r;});
    const oldRequest=gate.runAfterVideoPark(()=>++starts,()=>true,()=>waitStop,()=>++blocks);
    const newRequest=gate.runAfterVideoPark(()=>++starts,()=>true,()=>waitStop,()=>++blocks);
    check('native stop gates audio start while pending',starts===0&&!!gate.pendingLiveStart);
    resolveStop(true);await Promise.all([oldRequest,newRequest]);
    check('only newest waiting live source starts',starts===1&&!gate.pendingLiveStart);
    let cancelStop;const pendingStop=new Promise(r=>{cancelStop=r;});
    const cancelled=gate.runAfterVideoPark(()=>++starts,()=>true,()=>pendingStop,()=>++blocks);
    gate.cancelLiveStart();cancelStop(true);await cancelled;
    check('cancelled live start cannot resume after native close',starts===1);
    await gate.runAfterVideoPark(()=>++starts,()=>true,()=>Promise.resolve(false),()=>++blocks);
    check('unconfirmed native stop blocks live source only',starts===1&&blocks===1);
    gate.runAfterVideoPark(()=>++starts,()=>false,()=>true,()=>++blocks);
    check('removed queued item cannot start',starts===1);
    gate.runAfterVideoPark(()=>++starts,()=>true,()=>true,()=>++blocks);
    check('no native stop uses synchronous fast path',starts===2);
    // Exercise the real transition methods without opening an audio device.
    const fake=Object.create(AudioEngine.prototype);
    const makeSlot=()=>({el:{paused:false,getAttribute(){return null;},removeAttribute(){},load(){},pause(){this.paused=true;},play(){this.paused=false;return new Promise((resolve,reject)=>{this.resolve=resolve;this.reject=reject;});}},gain:{gain:{cancelScheduledValues(){},setValueAtTime(){},linearRampToValueAtTime(){}}}});
    Object.assign(fake,{slots:[makeSlot(),makeSlot()],activeSlot:0,crossfadeSeconds:1,transitionEpoch:0,transitionTimer:null,pendingTransition:null,ctx:{currentTime:0},state:{tempo:1,preservePitch:true},resume(){}});
    let committed=0,rejected=0;
    const ready=(_,ok)=>ok?committed++:rejected++;
    fake.switchTrack(()=>{},ready);const stale=fake.slots[1].el.resolve;
    fake.switchTrack(()=>{},ready);stale();await Promise.resolve();
    check('superseded crossfade cannot commit',fake.activeSlot===0&&committed===0);
    fake.slots[1].el.reject();await Promise.resolve();
    check('rejected crossfade keeps previous slot',fake.activeSlot===0&&rejected===1);
    fake.switchTrack(()=>{},ready);fake.slots[1].el.resolve();await Promise.resolve();
    check('successful crossfade commits only once',fake.activeSlot===1&&committed===1&&fake.transitionTimer!==null);
    fake.pauseActive();
    check('pause cancels crossfade timer and both slots',fake.transitionTimer===null&&fake.slots.every(s=>s.el.paused));
    fake.crossfadeSeconds=0;let direct=[];
    fake.switchTrack(()=>{},(_,ok)=>direct.push(ok));
    check('direct playback waits for play promise',direct.length===0&&!!fake.pendingTransition);
    fake.slots[fake.activeSlot].el.reject();await Promise.resolve();
    check('direct playback reports rejected play',direct.length===1&&direct[0]===false&&!fake.pendingTransition);
    fake.switchTrack(()=>{},(_,ok)=>direct.push(ok));const staleDirect=fake.slots[fake.activeSlot].el.resolve;
    fake.switchTrack(()=>{},(_,ok)=>direct.push(ok));staleDirect();await Promise.resolve();
    check('superseded direct playback cannot commit',direct.length===1);
    fake.slots[fake.activeSlot].el.resolve();await Promise.resolve();
    check('confirmed direct playback commits once',direct.length===2&&direct[1]===true&&!fake.pendingTransition);
    fake.pauseActive();
    // Controlled pending-play regression uses the real production
    // transition methods and explicitly invokes the timeout path.
    fake.crossfadeSeconds=1;fake.slots[fake.activeSlot].el.paused=false;
    const automatic=[];fake.switchTrack(()=>{},(slot,ok,reason)=>automatic.push({slot,ok,reason}),{automatic:true});
    const oldEpoch=fake.transitionEpoch,late=fake.slots[1-fake.activeSlot].el.resolve;
    check('automatic candidate owns bounded existing transition timer',fake.pendingTransition?.automatic===true&&fake.transitionTimer!==null);
    check('automatic timeout releases pending candidate and restores old slot',fake.rejectCrossfade(oldEpoch,'timeout')&&fake.transitionTimer===null&&!fake.pendingTransition&&automatic.length===1&&automatic[0].reason==='timeout'&&automatic[0].slot===fake.slots[fake.activeSlot]);
    late();await Promise.resolve();
    check('late automatic completion cannot commit after timeout',automatic.length===1&&!fake.pendingTransition&&fake.transitionTimer===null);
    fake.slots[fake.activeSlot].el.paused=false;
    fake.switchTrack(()=>{},(slot,ok,reason)=>automatic.push({slot,ok,reason}),{automatic:true});
    const cancelledAutomaticPlay=fake.slots[1-fake.activeSlot].el.resolve;
    fake.cancelCrossfade(true);cancelledAutomaticPlay();await Promise.resolve();
    check('explicit automatic cancellation is distinct from failure and cannot commit',automatic.length===2&&automatic[1].reason==='cancelled'&&!fake.pendingTransition&&fake.transitionTimer===null);
    fake.pauseActive();
    check('disabled effects allocate no heavy processor',!engine.compressorNode&&!engine.reverbNode&&!engine.exciterNode);
    await new Promise(r=>setTimeout(r,200));
    const tone=engine.toneStages;
    check('neutral tone and width allocate no processing branches',Object.values(tone).every(x=>!x.branch));
    engine.setEqBand(3,4);engine.setSurround(50);
    check('EQ and surround activate independently',!!tone.eq.branch&&!!tone.surround.branch&&!tone.bass.branch&&!tone.presence.branch);
    engine.setBassBoost(4);engine.setPresence(20);
    check('bass and presence allocate only when selected',!!tone.bass.branch&&!!tone.presence.branch);
    engine.setMasterEnable(false);
    await new Promise(r=>setTimeout(r,200));
    check('master bypass releases all tone branches',Object.values(tone).every(x=>!x.branch)&&engine.state.eqBands[3]===4&&engine.state.surround===50);
    engine.setMasterEnable(true);
    check('selected tone settings restored on re-enable',Object.values(tone).every(x=>!!x.branch));
    engine.setEqBand(3,0);engine.setSurround(0);engine.setBassBoost(0);engine.setPresence(0);
    await new Promise(r=>setTimeout(r,200));
    check('returning to neutral releases all tone branches',Object.values(tone).every(x=>!x.branch));
    check('audiolib loaded', typeof WaveframeAudio === 'object' && typeof WaveframeAudio.integratedLufs === 'function');
    engine.setPresence(100);engine.setBalance(-50);syncProfessionalFx();
    const response=new Float32Array(1),phase=new Float32Array(1);const testFilter=new OfflineAudioContext(2,480,48000).createBiquadFilter();
    const pp=WaveframeAudio.presenceParams(engine.state.presence);testFilter.type='peaking';testFilter.frequency.value=pp.frequency;testFilter.Q.value=pp.q;testFilter.gain.value=pp.gain;testFilter.getFrequencyResponse(new Float32Array([2800]),response,phase);
    check('presence filter boosts 2.8kHz by 6dB',Math.abs(20*Math.log10(response[0])-6)<.1);
    check('stereo balance setting reaches engine',engine.state.balance===-50);
    engine.setCompressorMode('night');syncProfessionalFx();check('night compressor profile selected',engine.state.compressorMode==='night'&&document.getElementById('fxCompressorMode').value==='night');engine.setCompressorMode('standard');syncProfessionalFx();
    const rv=document.getElementById('fx_reverbAmount'),ex=document.getElementById('fx_exciterAmount');
    rv.value='35';rv.dispatchEvent(new Event('input'));ex.value='60';ex.dispatchEvent(new Event('input'));
    check('adjustable reverb/exciter mix controls update DSP state',engine.state.reverbAmount===35&&engine.state.exciterAmount===60&&document.getElementById('fx_reverbValue').textContent==='35%');
    engine.setEffectAmount('reverb',100);engine.setEffectAmount('exciter',100);
    engine.setPresence(0);engine.setBalance(0);syncProfessionalFx();
    // Real renderer: one top-level playback destination, two transitional views.
    showTab('player');
    const modes=document.getElementById('mediaModeNav'),nav=document.getElementById('mediaNav');
    check('one playback rail entry and both internal modes',document.querySelectorAll('.tab-rail button').length===7&&modes.querySelectorAll('.tab-btn').length===2&&!modes.hidden&&nav.getAttribute('aria-pressed')==='true');
    showTab('video');await loadVideoPlayer();
    check('video mode uses existing player without autoplay',!modes.hidden&&document.getElementById('tab-video').classList.contains('active')&&!window.WaveframeVideoPlayer.playing&&modes.querySelector('[data-tab="video"]').getAttribute('aria-pressed')==='true');
    showTab('settings');check('media modes hidden outside playback',modes.hidden&&nav.getAttribute('aria-pressed')==='false');
    check('workspace restores non-media selection and retains video return mode',readWorkspace().tab==='settings'&&readWorkspace().media==='video');
    check('settings rail announces its selected state',document.querySelector('.tab-rail [data-tab="settings"]').getAttribute('aria-pressed')==='true');
    check('context links point to three original settings destinations',[...document.querySelectorAll('#workspaceContextLinks button')].map(b=>b.dataset.workspaceTarget).join(',')==='skinGrid,layoutSeg,langTrack');
    showTab('home');check('home preserves last video mode without opening media',readWorkspace().tab==='home'&&readWorkspace().media==='video'&&!window.WaveframeVideoPlayer.playing&&document.getElementById('homePlayPause').disabled);
    nav.click();check('playback rail returns to previous view without autoplay',document.getElementById('tab-video').classList.contains('active')&&!window.WaveframeVideoPlayer.playing);
    check('video context exposes chapter, view and PiP',[...document.querySelectorAll('#workspaceContextLinks button')].map(b=>b.dataset.workspaceTarget).join(',')==='vpChapters,vpViewMode,vpPip');
    showTab('subtitles');await loadVideoPlayer();
    check('subtitle workspace is independent and preserves last video mode',document.getElementById('tab-subtitles').classList.contains('active')&&readWorkspace().tab==='subtitles'&&readWorkspace().media==='video'&&!window.WaveframeVideoPlayer.playing);
    check('subtitle context exposes original controls',[...document.querySelectorAll('#workspaceContextLinks button')].map(b=>b.dataset.workspaceTarget).join(',')==='vpSubTrack,vpSubAutoSync,vpSubEditor');
    check('context links do not duplicate existing subtitle IDs',document.querySelectorAll('#vpSubTrack').length===1&&document.querySelectorAll('#vpSubEditor').length===1);
    showTab('player');check('music mode uses existing visualizer',document.getElementById('tab-player').classList.contains('active')&&modes.querySelector('[data-tab="player"]').getAttribute('aria-pressed')==='true'&&document.querySelectorAll('#visualizer').length===1);
    check('common stationary stage owns both original surfaces',commonStage.contains(canvas)&&commonStage.contains(document.getElementById('vpVideo'))&&commonMediaStageVisible('player')&&commonVideoSurface.hidden);
    showTab('video');check('shared stage switches without creating a second decoder or canvas',commonMediaStageVisible('video')&&commonMusicSurface.hidden&&document.querySelectorAll('#visualizer').length===1&&document.querySelectorAll('#vpVideo').length===1);
    showTab('settings');check('shared stage hidden in independent tool',commonStage.hidden&&!visibleVisualizer());showTab('player');
    // Run in the real renderer, including the unsigned packaged/installed candidate.
    // Album Art is a selection, not an animated mode. Never start a demo audio source.
    {
      const previousMode=visMode,previousOpen=!visPickerGrid.classList.contains('dep-hidden');
      const previousScroll=visPickerGrid.scrollTop;
      try{
        // Actual shader compilation and rendering, not merely nonempty CPU
        // fallback previews. Fail this existing self-test if WebGL2 regresses.
        const shaderCanvas=document.createElement('canvas');shaderCanvas.width=192;shaderCanvas.height=108;
        const shaderCtx=shaderCanvas.getContext('2d',{willReadFrequently:true}),shaderTest=OpsisSharedVisualizers.create({allowSoftware:true});
        try{
          const sf=Uint8Array.from({length:1024},(_,i)=>Math.round(140+80*Math.sin(i/17))),sw=Uint8Array.from({length:1024},(_,i)=>Math.round(128+75*Math.sin(i/19)));
          for(const id of OpsisSharedVisualizers.cinematicModes){
            for(let frame=0;frame<4;frame++)shaderTest.draw(id,shaderCtx,192,108,sf,sw);
            const state=shaderTest.diagnostics(),pixels=shaderCtx.getImageData(0,0,192,108).data;
            let visible=0;for(let i=3;i<pixels.length;i+=4)if(pixels[i])visible++;
            check('actual early shared WebGL2 shader '+id,state.backend==='webgl2'&&visible>0,JSON.stringify({...state,visible}));
          }
        }finally{shaderTest.reset();shaderCanvas.width=shaderCanvas.height=0;}
        const expected=['none','bars','wave','circular','mirrorBars','dualWave','particles','starfield','tunnel','spiral','battery','plasma','fireworks','ribbon','kaleidoscope','rain','pulseRings','gridWave','vortex','sunburst','bubbles','waterfall','frequencyTerrain','stereoConstellation','auroraRibbons','harmonicLattice','cinematicOrbit','cymaticPlate','spectralPrism','ferrofluid','sonicMechanism'].sort();
        const cards=[...visPickerGrid.querySelectorAll('button[data-mode]')];
        check('creative gallery exact 31 selection IDs',JSON.stringify(cards.map(b=>b.dataset.mode).sort())===JSON.stringify(expected));
        setVisualizerPickerOpen(true);
        const deadline=performance.now()+20000;let retried=false;
        while(performance.now()<deadline){
          const ready=cards.filter(b=>b.dataset.preview==='ready');
          if(visPickerGrid.dataset.previewState==='ready'&&ready.length===30&&ready.every(b=>b.querySelector('img')?.complete))break;
          if(visPickerGrid.dataset.previewState==='partial'&&!retried){retried=true;setVisualizerPickerOpen(false);setVisualizerPickerOpen(true);}
          await new Promise(resolve=>setTimeout(resolve,80));
        }
        const ready=cards.filter(b=>b.dataset.preview==='ready');
        check('creative gallery actual 30 nonempty decoded previews',ready.length===30&&visPickerGrid.dataset.previewState==='ready'&&ready.every(b=>Number(b.dataset.visiblePixels)>0&&b.querySelector('img')?.naturalWidth===192&&b.querySelector('img')?.naturalHeight===108)&&!cards.find(b=>b.dataset.mode==='none')?.querySelector('img')&&document.querySelectorAll('#visualizer').length===1,ready.length+'/30');
        for(const id of ['waterfall','frequencyTerrain','stereoConstellation','auroraRibbons','harmonicLattice','cinematicOrbit','cymaticPlate','spectralPrism','ferrofluid','sonicMechanism']){
          cards.find(b=>b.dataset.mode===id)?.click();
          const selected=cards.filter(b=>b.getAttribute('aria-pressed')==='true');
          check('creative gallery actual selection '+id,visMode===id&&selected.length===1&&selected[0].dataset.mode===id&&WaveframeBackup.readPreference(localStorage,'waveframe.visMode')===id);
        }
        setVisualizerPickerOpen(false);
        check('creative gallery stops preview scheduling on close',!visPreviewFrame&&btnVisPicker.getAttribute('aria-expanded')==='false');
      }finally{
        visPickerGrid.querySelector('[data-mode="'+previousMode+'"]')?.click();
        setVisualizerPickerOpen(previousOpen);visPickerGrid.scrollTop=previousScroll;
      }
    }
    // Real renderer: navigate through the finder without triggering file dialogs or changes.
    showTab('player');
    const finder=document.getElementById('featureGuideQuery'),group=document.getElementById('featureGuideGroup'),popover=document.getElementById('featureGuidePopover'),search=document.getElementById('featureGuideSearch');
    const theme=document.getElementById('btnThemeToggle');
    check('finder is unique beside theme and absent from sidebar',search.parentElement===theme.parentElement&&search.nextElementSibling===theme&&document.querySelectorAll('#featureGuideQuery').length===1&&!document.querySelector('.tab-rail #featureGuideQuick')&&group.closest('#tab-settings'));
    check('finder starts closed without building results',popover.hidden&&!document.querySelector('#featureGuideResults button'));
    const rect=search.getBoundingClientRect(),themeRect=theme.getBoundingClientRect(),brandRect=document.querySelector('.titlebar-drag').getBoundingClientRect();
    check('finder fits beside theme without overlap',rect.width>=100&&rect.right<=themeRect.left+1&&rect.left>=0&&themeRect.right<=innerWidth&&(rect.bottom<=brandRect.top+1||rect.left>=brandRect.right-1));
    showTab('settings');group.value='player';group.dispatchEvent(new Event('change'));
    check('finder category persists only from settings',localStorage.getItem('waveframe.featureGuideGroup')==='player');
    showTab('player');finder.focus();finder.value='MusicBrainz';finder.dispatchEvent(new Event('input'));
    check('finder opens over current tab without navigating',!popover.hidden&&document.getElementById('tab-player').classList.contains('active')&&finder.getAttribute('aria-expanded')==='true');
    const matches=document.querySelectorAll('#featureGuideResults .feature-guide-result');
    check('finder locates metadata control',matches.length===1);
    const currentPin=()=>document.querySelector('#featureGuideResults .feature-guide-favorite');
    if(currentPin()?.getAttribute('aria-pressed')==='true')currentPin().click();
    currentPin()?.click();
    check('favorite pin does not navigate or close finder',currentPin()?.getAttribute('aria-pressed')==='true'&&!popover.hidden&&document.getElementById('tab-player').classList.contains('active'));
    document.querySelector('#featureGuideModes [data-finder-mode="favorites"]').click();
    check('favorites filter retains pinned destination',document.querySelectorAll('#featureGuideResults .feature-guide-result').length===1);
    document.querySelector('#featureGuideResults .feature-guide-favorite')?.click();
    check('unpin removes destination from favorites view',document.querySelectorAll('#featureGuideResults .feature-guide-result').length===0);
    document.querySelector('#featureGuideModes [data-finder-mode="all"]').click();
    finder.focus();
    finder.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
    check('finder escape closes results and retains input focus',popover.hidden&&document.activeElement===finder&&finder.getAttribute('aria-expanded')==='false');
    finder.dispatchEvent(new Event('input'));
    finder.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
    check('finder opens playlist without executing metadata action',document.getElementById('tab-player').classList.contains('active')&&document.getElementById('playlistDrawer').classList.contains('open')&&popover.hidden);
    setPlaylistDrawer(false);
    finder.focus();finder.value='Duplicate path review';finder.dispatchEvent(new Event('input'));
    const duplicateResult=document.querySelector('#featureGuideResults [data-finder-id="playlistDuplicates"] .feature-guide-result');
    if(duplicateResult)duplicateResult.click();
    check('finder opens playlist for non-metadata controls too',!!duplicateResult&&document.getElementById('playlistDrawer').classList.contains('open')&&popover.hidden);
    const drawer=document.getElementById('playlistDrawer'),toggle=document.getElementById('btnTogglePlaylist');
    check('finder synchronizes drawer accessibility state',!drawer.inert&&toggle.getAttribute('aria-expanded')==='true');
    document.getElementById('playlistSearch').focus();
    document.getElementById('playlistSearch').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
    check('closing playlist returns keyboard focus and disables hidden controls',drawer.inert&&!drawer.classList.contains('open')&&toggle.getAttribute('aria-expanded')==='false'&&document.activeElement===toggle);
    toggle.click();
    check('playlist toggle restores controls and expanded state',!drawer.inert&&drawer.classList.contains('open')&&toggle.getAttribute('aria-expanded')==='true');
    const oldLayout=activeLayout,oldDock=playlistDockMode.value,oldDockWidth=playlistDockWidth.value,originalDrawer=els.playlistDrawer,originalStage=commonStage;
    applyLayout('classic');setPlaylistDock('left',420,true);
    applyLayout('compact');setPlaylistDock('right',300,true);
    applyLayout('classic');
    check('playlist docking restores per-layout position and width without moving the playback owner',playlistDockMode.value==='left'&&playlistDockWidth.value==='420'&&playlistDockOwner.dataset.playlistDock==='left'&&els.playlistDrawer===originalDrawer&&commonStage===originalStage);
    applyLayout('compact');
    check('compact layout restores independent playlist dock',playlistDockMode.value==='right'&&playlistDockWidth.value==='300'&&els.playlistDrawer===originalDrawer);
    applyLayout(oldLayout);setPlaylistDock(oldDock,oldDockWidth,true);
    setPlaylistDrawer(false);
    showTab('settings');group.value='';group.dispatchEvent(new Event('change'));document.dispatchEvent(new Event('waveframe:language-changed'));check('finder all-tabs scope survives language refresh',group.value===''&&localStorage.getItem('waveframe.featureGuideGroup')==='');showTab('player');finder.value='';finder.dispatchEvent(new Event('input'));theme.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));check('finder closes on outside interaction',popover.hidden);
    setPlaylistDrawer(false);
    const beforeHomeQueue=currentMixedRows().map(r=>r.id).join('|'),beforeHomePaused=engine.activeEl.paused;
    finder.focus();finder.value=OpsisFeatureGuide.homeUi(WaveframeBackup.readPreference(localStorage,'waveframe.lang','el')).now;finder.dispatchEvent(new Event('input'));
    const homeResult=document.querySelector('#featureGuideResults [data-finder-id="homeNowTitle"] .feature-guide-result');
    homeResult?.click();
    check('finder opens Home and focuses Now Playing without changing playback',!!homeResult&&document.getElementById('tab-home').classList.contains('active')&&document.activeElement?.id==='homeNowTitle'&&currentMixedRows().map(r=>r.id).join('|')===beforeHomeQueue&&engine.activeEl.paused===beforeHomePaused);
    showTab('player');
    finder.focus();finder.value='Film grain';finder.dispatchEvent(new Event('input'));
    const photoMatches=document.querySelectorAll('#featureGuideResults .feature-guide-result');
    check('finder locates the lazy film grain control',photoMatches.length===1);
    if(photoMatches.length===1){
      photoMatches[0].click();
      const until=Date.now()+5000;
      while(Date.now()<until&&!['ph_grain','phOpen'].includes(document.activeElement?.id))await new Promise(r=>setTimeout(r,40));
      const control=document.getElementById('ph_grain'),hasPhoto=document.getElementById('phDrop').classList.contains('has-media');
      check('finder focuses enabled grain slider or empty-document open prerequisite without applying effect',document.getElementById('tab-photo').classList.contains('active')&&document.activeElement===(hasPhoto?control:document.getElementById('phOpen'))&&control?.value==='0'&&control?.disabled===!hasPhoto&&popover.hidden);
    }
    showTab('player');finder.value='';
    check('sleep button present', !!document.getElementById('btnSleep'));
    check('export button present', !!document.getElementById('btnExportApo'));
    check('loudness panel present', !!document.getElementById('loudnessInfo'));
    // Real DOM, isolated self-test profile: exercise video sleep dialog wiring.
    showTab('subtitles');await loadVideoPlayer();
    const subOnline=document.getElementById('vpSubOnline'),subToggle=document.getElementById('vpSubOnlineToggle');
    window.WaveframeVideoPlayer.setSubtitleSearchOpen(true);
    check('subtitle search reveal synchronizes accessible state',!subOnline.hidden&&subToggle.getAttribute('aria-expanded')==='true');
    const subQuery=document.getElementById('vpSubQuery');
    OpsisSections.reveal(subQuery);subQuery.focus();
    subQuery.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
    check('subtitle search closes and returns focus',subOnline.hidden&&subToggle.getAttribute('aria-expanded')==='false'&&document.activeElement===subToggle);
    showTab('video');
    const sleepButton=document.getElementById('vpSleepVideo'),videoPlayer=window.WaveframeVideoPlayer;
    const setVideoSleep=async(value)=>{sleepButton.click();inputModalField.value=value;inputModalOk.click();await Promise.resolve();await Promise.resolve();};
    check('video sleep initially inactive',!videoPlayer.diagnostics().videoSleep);
    await setVideoSleep('15');
    check('video sleep dialog arms actual timer',videoPlayer.diagnostics().videoSleep&&sleepButton.getAttribute('aria-pressed')==='true');
    await setVideoSleep('481');
    check('invalid video sleep preserves existing timer',videoPlayer.diagnostics().videoSleep);
    await setVideoSleep('0');
    check('video sleep dialog cancels actual timer',!videoPlayer.diagnostics().videoSleep&&sleepButton.getAttribute('aria-pressed')==='false');
    await setVideoSleep('1');document.getElementById('vpCloseMedia').click();
    check('closing video releases sleep timer',!videoPlayer.diagnostics().videoSleep);
    // Isolated CI profile only: queue synthetic names without opening media.
    const vpList=document.getElementById('vpList'),vpClear=document.getElementById('vpClear');
    const order=()=>Array.from(vpList.querySelectorAll('.vp-name'),b=>b.title);
    const names=['C:/opsis-ci/a.mp4','C:/opsis-ci/b.mp4','C:/opsis-ci/a.mp4','C:/opsis-ci/c.mp4'];
    vpClear.click();
    try{
      videoPlayer.enqueue(names);
      vpList.children[1].querySelector('.vp-name').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',altKey:true,bubbles:true,cancelable:true}));
      check('video playlist real keyboard reorder',JSON.stringify(order())===JSON.stringify([names[0],names[2],names[1],names[3]]));
      const dt=new DataTransfer();
      vpList.children[3].querySelector('.vp-name').dispatchEvent(new DragEvent('dragstart',{dataTransfer:dt,bubbles:true,cancelable:true}));
      vpList.children[0].dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true}));
      check('video playlist real DOM drag reorder',JSON.stringify(order())===JSON.stringify([names[3],names[0],names[2],names[1]]));
      vpList.children[0].dispatchEvent(new DragEvent('drop',{dataTransfer:new DataTransfer(),bubbles:true,cancelable:true}));
      check('external drag cannot reorder video playlist',order()[0]===names[3]&&order().length===4&&videoPlayer.diagnostics().selected===-1);
    }finally{vpClear.click();}
    // Actual DOM keyboard dispatch on the existing music/video transport.
    {
      const send=(key,extra={},target=document.body)=>{const event=new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true,...extra});target.dispatchEvent(event);return event;};
      const editor=document.createElement('div');editor.contentEditable='plaintext-only';document.body.append(editor);
      const videoEl=document.getElementById('vpVideo'),videoSlider=document.getElementById('vpVolume'),videoMute=document.getElementById('vpMute');
      const savedVideo={volume:videoEl.volume,muted:videoEl.muted},savedMusic={volume:els.volume.value,muted:engine.state.muted};
      try{
        showTab('video');videoSlider.value='40';videoSlider.dispatchEvent(new Event('input'));
        check('video keyboard test owns visible video stage',mediaShortcutTab()==='video');
        const vm=videoEl.muted,first=send('m'),held=send('m',{repeat:true});
        check('video mute keyboard press acts once and held key is consumed',first.defaultPrevented&&held.defaultPrevented&&videoEl.muted!==vm&&engine.state.muted===savedMusic.muted);
        const after=videoEl.muted;send('m',{isComposing:true});send('m',{},editor);
        check('video shortcut ignores IME and plaintext editor',videoEl.muted===after);
        videoSlider.value='40';videoSlider.dispatchEvent(new Event('input'));send('ArrowUp');send('ArrowUp',{repeat:true});
        check('video repeat volume arrows remain functional',Math.round(videoEl.volume*100)===50);
        showTab('player');els.volume.value='40';els.volume.dispatchEvent(new Event('input'));
        check('music keyboard test owns visible music stage',mediaShortcutTab()==='player');
        const mm=engine.state.muted,videoBefore=videoEl.muted,press=send('m'),repeat=send('m',{repeat:true});
        check('music mute keyboard press acts once and held key is consumed',press.defaultPrevented&&repeat.defaultPrevented&&engine.state.muted!==mm&&videoEl.muted===videoBefore);
        const now=engine.state.muted;send('m',{isComposing:true});send('m',{},editor);
        check('music shortcut ignores IME and plaintext editor',engine.state.muted===now);
        send('ArrowUp');send('ArrowUp',{repeat:true});check('music repeat volume arrows remain functional',els.volume.value==='50');
        showTab('settings');send('m');check('non-media workspace does not consume transport shortcut',engine.state.muted===now&&videoEl.muted===videoBefore);
      }finally{
        editor.remove();videoSlider.value=String(Math.round(savedVideo.volume*100));videoSlider.dispatchEvent(new Event('input'));if(videoEl.muted!==savedVideo.muted)videoMute.click();
        els.volume.value=savedMusic.volume;els.volume.dispatchEvent(new Event('input'));if(engine.state.muted!==savedMusic.muted)els.btnMute.click();showTab('player');
      }
    }
    // Real settings controls and active keyboard transport; restore all prior layout values.
    {
      const priorLayout=activeLayout,priorMute=engine.state.muted,priorKeys=Object.fromEntries(['default','classic','compact'].map(layout=>[layout,localStorage.getItem(OpsisFeatureGuide.mediaShortcutsKey(layout))]));
      const select=()=>document.querySelector('#mediaShortcutRows select[data-media-shortcut="mute"]');
      const send=key=>{const event=new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true});document.body.dispatchEvent(event);return event;};
      try{
        applyLayout('default');document.getElementById('mediaShortcutReset').click();
        check('shortcut editor has 16 canonical actions',document.querySelectorAll('#mediaShortcutRows select').length===16);
        check('shortcut editor disables duplicate assignments',Array.from(select().options).find(o=>o.value==='n').disabled);
        select().value='q';select().dispatchEvent(new Event('change',{bubbles:true}));
        check('shortcut editor saves actual active layout',readMediaShortcuts().mute==='q'&&select().value==='q');
        showTab('player');const before=engine.state.muted,oldKey=send('m'),newKey=send('q');
        check('custom key reaches existing music mute owner',mediaShortcutTab()==='player'&&!oldKey.defaultPrevented&&newKey.defaultPrevented&&engine.state.muted!==before);
        applyLayout('classic');document.getElementById('mediaShortcutReset').click();
        check('classic has independent default bindings',readMediaShortcuts().mute==='m');
        applyLayout('default');check('return to default restores custom binding',readMediaShortcuts().mute==='q');
        document.getElementById('mediaShortcutReset').click();
        check('shortcut reset restores defaults',readMediaShortcuts().mute==='m'&&select().value==='m');
      }finally{
        for(const [layout,raw] of Object.entries(priorKeys)){
          const key=OpsisFeatureGuide.mediaShortcutsKey(layout);
          if(raw===null)WaveframeBackup.remove(localStorage,key);else WaveframeBackup.persist(localStorage,key,raw);
        }
        applyLayout(priorLayout);if(engine.state.muted!==priorMute)els.btnMute.click();showTab('player');
      }
    }
    showTab('player');
    // loudness through a REAL decoded AudioBuffer: stereo 997 Hz sine at -23 dBFS must read -23 LUFS and need +5 dB to reach -18
    const fs = 48000, ctx = new OfflineAudioContext(2, fs * 6, fs);
    const buf = ctx.createBuffer(2, fs * 6, fs);
    for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = Math.pow(10, -23 / 20) * Math.sin(2 * Math.PI * 997 * i / fs); }
    const m = measureLoudness(buf);
    check('block-wise true peak equals the whole-buffer value', Math.abs((await measureTruePeak(buf)) - WaveframeAudio.truePeakDb(Array.from({ length: buf.numberOfChannels }, (_, c) => buf.getChannelData(c)))) < 0.05);
    check('measureLoudness on an AudioBuffer', Math.abs(m.lufs + 23) < 0.15 && Math.abs(m.gainDb - 5) < 0.15, `${m.lufs.toFixed(2)} LUFS, gain ${m.gainDb.toFixed(2)} dB`);
    // Quiet material with one near-full-scale transient must not receive the
    // same positive LUFS gain as a constant quiet tone.
    for(let c=0;c<buf.numberOfChannels;c++)buf.getChannelData(c)[fs*3]=.99;
    const transient=measureLoudness(buf),transientPeak=await measureTruePeak(buf);
    const capped=WaveframeAudio.normalizationPlan(transient.lufs,transientPeak);
    check('measured true peak limits positive LUFS gain on real AudioBuffer',capped.peakLimited&&capped.requestedDb>0&&transientPeak+capped.gainDb<=-1+1e-8,JSON.stringify(capped));
    const previousNormalization=engine.state.normalizationEnabled,previousGain=engine.normalizationGain;
    try{
      engine.setNormalizationEnabled(true);engine.setNormalizationGain(capped.gain);
      check('live normalization stores measured capped gain',engine.normalizationGain===capped.gain);
      engine.setNormalizationEnabled(false);
      check('disabled normalization retains selected gain for later use',engine.normalizationGain===capped.gain&&!engine.state.normalizationEnabled);
      engine.setNormalizationGain(NaN);
      check('invalid normalization gain returns to unity',engine.normalizationGain===1);
    }finally{engine.setNormalizationGain(previousGain);engine.setNormalizationEnabled(previousNormalization);}
    // sleep timer cycle
    setSleepStep(1); check('sleep timer arms (15 min)', SLEEP_STEPS[sleepStep] === 15 && !!sleepTick && document.getElementById('btnSleep').classList.contains('active'));
    setSleepStep(0); check('sleep timer disarms and restores volume', !sleepTick && engine.sleepFactor === 1);
    document.getElementById('btnSleepCustom').click();inputModalField.value='23';inputModalOk.click();await Promise.resolve();await Promise.resolve();
    check('custom audio sleep uses existing timer',sleepChoice()===23&&!!sleepTick&&document.getElementById('btnSleep').classList.contains('active'));
    setSleepStep(0);check('custom audio sleep cleared by off',sleepChoice()===0&&!sleepTick);
    setSleepStep(6); check('sleep "end of track" mode', SLEEP_STEPS[sleepStep] === 'end' && sleepWantsStopAtEnd() === true);
    // EQ export of the live engine state
    engine.applyEqBands([6, 5, 3, 1, 0, 0, 1, 2, 3, 4]);
    const txt = WaveframeAudio.toEqualizerApo({ bands: [...engine.state.eqBands], bassBoost: engine.state.bassBoost });
    check('EQ export reflects the engine', /Preamp: -6\.0 dB/.test(txt) && /Fc 32 Hz Gain 6\.0/.test(txt), txt.split('\r\n')[1]);
    engine.applyEqBands([0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    // #7: switches are real switches whose initial state comes from the engine
    const sws = ['swMasterEnable', 'swNormalize', 'swPreservePitch', 'swCompressor', 'swReverb', 'swExciter', 'swTrackNotif', 'swAutostart'].map((id) => document.getElementById(id));
    check('switches expose role=switch and aria-checked', sws.every((b) => b && b.getAttribute('role') === 'switch' && /^(true|false)$/.test(b.getAttribute('aria-checked'))));
    {
      const oldView=currentEnhancerView,oldSection=enhancerSectionGroup.selected,oldState=JSON.stringify(engine.state);
      setEnhancerView('basic');
      check('basic enhancer shows original preset and effect controls',enhancerSectionGroup.nav.hidden&&!document.getElementById('presetGrid').closest('.panel').classList.contains('sec-off')&&!document.getElementById('btnResetFx').closest('.panel').classList.contains('sec-off')&&document.getElementById('eqRack').closest('.panel').classList.contains('sec-off'));
      OpsisSections.reveal(document.getElementById('presetGrid'));
      check('basic navigation retains advanced category',enhancerSectionGroup.selected===oldSection&&currentEnhancerView==='basic');
      prepareEnhancerTarget(document.getElementById('eqRack'));
      check('advanced finder target restores full category navigation',currentEnhancerView==='advanced'&&!enhancerSectionGroup.nav.hidden&&enhancerSectionGroup.selected===oldSection);
      check('view changes do not modify DSP state',JSON.stringify(engine.state)===oldState);
      setEnhancerView(oldView);
    }
    check('switch initial states mirror the engine', document.getElementById('swMasterEnable').classList.contains('active') === engine.state.masterEnabled && document.getElementById('swPreservePitch').classList.contains('active') === engine.state.preservePitch && document.getElementById('swNormalize').classList.contains('active') === engine.state.normalizationEnabled);
    els.swReverb.click();
    await new Promise((r) => setTimeout(r, 0)); // MutationObserver callbacks run as microtasks
    check('aria-checked follows a click', els.swReverb.getAttribute('aria-checked') === 'true' && engine.state.reverb === true);
    check('enabling reverb allocates impulse on demand',!!engine.reverbNode?.buffer);
    // #8: "reset effects" also closes compressor / reverb / exciter
    els.swCompressor.click(); els.swExciter.click();
    check('enabling exciter initializes curve on demand',!!engine.exciterNode?.curve&&engine.exciterNode.oversample==='4x');
    check('enabling compressor creates only its selected processor',!!engine.compressorNode);
    engine.setReverb(false);engine.setReverb(true);
    await new Promise(r=>setTimeout(r,400));
    check('rapid re-enable retains active reverb',!!engine.reverbNode?.buffer);
    // Exercise release idempotence with the real live-effect method and a
    // controlled running clock. No physical audio endpoint is needed.
    const releaseProbe=Object.create(AudioEngine.prototype);
    const stubParam=()=>({cancelScheduledValues(){},setTargetAtTime(){},setValueAtTime(){}});
    const probeNode={disconnect(){}};
    Object.assign(releaseProbe,{ctx:{state:'running',currentTime:1},state:{masterEnabled:true,reverb:false},
      reverbNode:probeNode,liveEffects:{reverb:{input:{disconnect(){}},wet:{gain:stubParam()},dry:{gain:stubParam()},property:'reverbNode',timer:0,target:1}}});
    const probeStage=releaseProbe.liveEffects.reverb;
    releaseProbe.syncLiveEffect('reverb');const releaseId=probeStage.timer;
    releaseProbe.syncLiveEffect('reverb');releaseProbe.syncLiveEffect('reverb');
    check('repeated inactive DSP sync retains original release deadline',!!releaseId&&probeStage.timer===releaseId);
    clearTimeout(probeStage.timer);probeStage.timer=0;releaseProbe.ctx.state='suspended';
    releaseProbe.syncLiveEffect('reverb');
    check('suspended DSP releases inactive processor immediately',releaseProbe.reverbNode===null&&!probeStage.timer);
    engine.setMasterEnable(false);
    await new Promise(r=>setTimeout(r,400));
    check('master bypass releases all three optional processors and retains preferences',!engine.compressorNode&&!engine.reverbNode&&!engine.exciterNode&&engine.state.compressor&&engine.state.reverb&&engine.state.exciter);
    engine.setMasterEnable(true);
    check('master re-enable restores only selected effects',!!engine.compressorNode&&!!engine.reverbNode?.buffer&&!!engine.exciterNode?.curve);
    const setRange=(id,value)=>{const input=document.getElementById(id);input.value=String(value);input.dispatchEvent(new Event('input',{bubbles:true}));};
    const band=els.eqRack.children[3]._input;band.value='4';band.dispatchEvent(new Event('input'));
    const band2=els.eqRack.children[4]._input;band2.value='2';band2.dispatchEvent(new Event('input'));
    document.querySelector('[data-eq-reset="3"]').click();
    check('individual EQ reset preserves other bands and active effects',engine.state.eqBands[3]===0&&engine.state.eqBands[4]===2&&engine.state.reverb);
    setRange('bassBoost',5);setRange('surround',25);setRange('volBoost',3);setRange('fxPresence',30);
    document.getElementById('btnResetBasicFx').click();
    check('basic scoped reset preserves advanced effects and EQ',engine.state.bassBoost===0&&engine.state.surround===0&&engine.state.volumeBoost===0&&engine.state.presence===30&&engine.state.eqBands[4]===2&&engine.state.reverb);
    setRange('bassBoost',4);document.getElementById('btnResetAdvancedFx').click();
    check('advanced scoped reset preserves EQ and basic effects',engine.state.presence===0&&!engine.state.compressor&&!engine.state.reverb&&!engine.state.exciter&&engine.state.bassBoost===4&&engine.state.eqBands[4]===2);
    document.getElementById('btnResetEq').click();
    check('EQ category reset preserves basic effects and highlights flat preset',engine.state.eqBands.every(db=>db===0)&&engine.state.bassBoost===4&&activePresetKey==='flat');
    els.btnResetFx.click();
    await new Promise((r) => setTimeout(r, 0));
    check('reset effects turns compressor, reverb and exciter off (engine and UI)', !engine.state.compressor && !engine.state.reverb && !engine.state.exciter && [els.swCompressor, els.swReverb, els.swExciter].every((b) => !b.classList.contains('active') && b.getAttribute('aria-checked') === 'false'));
    await new Promise(r=>setTimeout(r,400));
    check('reset releases all optional effect processors',!engine.compressorNode&&!engine.reverbNode&&!engine.exciterNode);
    engine.setReverb(true);engine.setEffectAmount('reverb',0);
    await new Promise(r=>setTimeout(r,400));
    check('zero wet amount releases optional processor',!engine.reverbNode&&engine.state.reverb);
    engine.setReverb(false);engine.setEffectAmount('reverb',100);
    // Real local audio automatic crossfade and inactive decoder cleanup.
    {
      const old={list:playlist,index:currentTrackIndex,fade:engine.crossfadeSeconds,muted:engine.state.muted,mediaMuted:engine.slots.map(s=>s.el.muted),mode:mixedMode};
      const rate=8000,count=rate*4,bytes=new Uint8Array(44+count*2),view=new DataView(bytes.buffer);
      const ascii=(at,s)=>{for(let i=0;i<s.length;i++)bytes[at+i]=s.charCodeAt(i);};
      ascii(0,'RIFF');view.setUint32(4,bytes.length-8,true);ascii(8,'WAVE');ascii(12,'fmt ');view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,rate,true);view.setUint32(28,rate*2,true);view.setUint16(32,2,true);view.setUint16(34,16,true);ascii(36,'data');view.setUint32(40,count*2,true);
      const wait=async(fn,ms=6000)=>{const end=performance.now()+ms;while(performance.now()<end){if(fn())return true;await new Promise(r=>setTimeout(r,25));}return !!fn();};
      try{
        engine.pauseActive();engine.slots.forEach(s=>engine.releaseSlotMedia(s));
        engine.setMuted(true);engine.slots.forEach(s=>s.el.muted=true);engine.crossfadeSeconds=1.5;setMixedMode('off',false);setSleepStep(0);
        playlist=['crossfade-a.wav','crossfade-b.wav'].map(name=>({name,file:new File([bytes],name,{type:'audio/wav'})}));currentTrackIndex=-1;renderPlaylist(false);showTab('player');
        const first=playlist[0],second=playlist[1];playTrackAt(0);
        const ready=await wait(()=>engine.slots[engine.activeSlot].item===first&&!engine.pendingTransition&&!engine.activeEl.paused&&engine.activeEl.readyState>=2);
        check('automatic crossfade fixture actually plays first track',ready);
        if(ready){
          const previous=engine.slots[engine.activeSlot];
          const overlapped=await wait(()=>engine.slots[engine.activeSlot].item===second&&!engine.pendingTransition&&engine.transitionTimer!==null&&previous.item===first&&!previous.el.ended&&!previous.el.paused);
          check('automatic crossfade starts next real track before previous EOF',overlapped,previous.el.currentTime);
          check('completed crossfade releases previous decoder and object URL',await wait(()=>engine.slots[engine.activeSlot].item===second&&engine.transitionTimer===null&&!previous.objectUrl&&!previous.item&&!previous.el.getAttribute('src')));
          // Real end-of-track sleep must suppress otherwise eligible auto fade.
          engine.pauseActive();engine.slots.forEach(s=>engine.releaseSlotMedia(s));
          setSleepStep(6);playTrackAt(0);
          const sleepingReady=await wait(()=>engine.slots[engine.activeSlot].item===first&&!engine.pendingTransition&&!engine.activeEl.paused&&engine.activeEl.readyState>=2);
          if(sleepingReady){
            const stopped=await wait(()=>sleepStep===0&&engine.activeEl.ended&&engine.activeEl.paused);
            check('end-of-track sleep stops real first track without automatic advance',stopped&&currentTrackIndex===0&&engine.slots[engine.activeSlot].item===first&&engine.slots[1-engine.activeSlot].item==null&&!engine.pendingTransition&&engine.transitionTimer===null);
          }else check('end-of-track sleep fixture starts',false);
        }
      }finally{
        setSleepStep(0);
        engine.pauseActive();engine.slots.forEach(s=>engine.releaseSlotMedia(s));playlist=old.list;currentTrackIndex=old.index;engine.crossfadeSeconds=old.fade;engine.setMuted(old.muted);engine.slots.forEach((s,i)=>s.el.muted=old.mediaMuted[i]);setMixedMode(old.mode,false);renderPlaylist(false);updateTrackNameUi();syncPlayButton();
      }
    }
    // bug audit: names from files / backups are text, never markup
    const savedList = playlist, savedIdx = currentTrackIndex;
    playlist = [{ name: '<b id="xss-probe">bold</b>', picture: '" onerror="1' }]; currentTrackIndex = -1;
    renderPlaylist();
    check('playlist names are rendered as text (no markup injection)', !document.getElementById('xss-probe') && els.playlist.textContent.includes('<b id="xss-probe">'));
    playlist = savedList; currentTrackIndex = savedIdx; renderPlaylist();
    check('i18n has the new keys', t('player.sleep') !== 'player.sleep' && t('enhance.exportApo') !== 'enhance.exportApo');
  } catch (e) { check('self-test threw', false, e && e.stack || e); }
  return out;
};


// Test-only soak, invoked by the isolated Electron CI profile after normal tests.
// Local generated media, muted playback, real DOM/transport. No external files.
window.__resourceSoak=async function(requestedCycles=20){
  const cycles=Math.max(20,Math.min(1200,Number.isInteger(requestedCycles)?requestedCycles:20));
  const out=[],check=(name,ok,extra='')=>out.push({name,ok:!!ok,extra:String(extra)});
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const until=async(fn,ms=2000)=>{const end=performance.now()+ms;while(performance.now()<end){if(fn())return true;await wait(50);}return !!fn();};
  const old={list:playlist,index:currentTrackIndex,crossfade:engine.crossfadeSeconds,normalize:engine.state.normalizationEnabled,muted:engine.state.muted,mediaMuted:engine.slots.map(s=>s.el.muted)};
  let completed=0,advancing=0,removed=0,transitions=0;const failures=[];
  try{
    window.WaveframeVideoPlayer?.parkForAudio();
    engine.pauseActive();engine.stopAlternateSources();engine.setMuted(true);engine.slots.forEach(s=>s.el.muted=true);
    setSleepStep(0);engine.setTempo(1);
    engine.setNormalizationEnabled(false);engine.setNormalizationGain(1);engine.crossfadeSeconds=.15;
    const rate=22050,n=rate*10;
    const samples=new Float32Array(n);for(let i=0;i<n;i++)samples[i]=.02*Math.sin(2*Math.PI*440*i/rate);
    const bytes=WaveframeConv.writeWav([samples],rate,16);
    const files=[new File([bytes],'soak-a.wav',{type:'audio/wav'}),new File([bytes],'soak-b.wav',{type:'audio/wav'})];
    playlist=[];currentTrackIndex=-1;renderPlaylist();
    showTab('player');
    for(let i=0;i<cycles;i++){
      const started=performance.now();
      if(!playlist.length)playlist.push(...files.map(file=>({file,name:file.name})));
      renderPlaylist(false);
      const index=i%playlist.length,item=playlist[index];
      playTrackAt(index);
      const confirmed=()=>{const slot=engine.slots[engine.activeSlot];return !engine.pendingTransition&&slot.item===item&&slot.objectUrl&&slot.el.currentSrc===slot.objectUrl&&!slot.el.paused&&slot.el.readyState>=2;};
      let before=null;
      if(await until(confirmed,3000)){
        transitions++;
        before=engine.activeEl.currentTime;
        if(await until(()=>confirmed()&&engine.activeEl.currentTime>before+.04,2500))advancing++;
        else if(failures.length<30)failures.push({cycle:i+1,before,after:engine.activeEl.currentTime,paused:engine.activeEl.paused,ready:engine.activeEl.readyState,network:engine.activeEl.networkState,ended:engine.activeEl.ended,ctx:engine.ctx.state,pending:!!engine.pendingTransition});
      }else if(failures.length<30)failures.push({cycle:i+1,reason:'not-confirmed',paused:engine.activeEl.paused,ready:engine.activeEl.readyState,ctx:engine.ctx.state,pending:!!engine.pendingTransition});
      showTab(i%2?'enhance':'settings');
      if(i===0){
        const previousLabel=els.timeLabel.textContent;
        engine.activeEl.dispatchEvent(new Event('timeupdate'));
        check('inactive player tab does not update transport UI',els.timeLabel.textContent===previousLabel);
      }
      await wait(100);showTab('player');
      if(i===0&&!document.hidden&&confirmed()){
        const el=engine.activeEl;
        check('returning to player refreshes transport position',Math.abs(Number(els.seek.value)-Math.round(el.currentTime/el.duration*1000))<=2);
      }
      if(i%4===3){
        const idx=playlist.indexOf(item),button=els.playlist.children[idx]?.querySelector('.remove-track');
        if(button){button.click();if(engine.slots.every(s=>s.item!==item&&!((s.item===null)&&s.objectUrl)))removed++;}
      }
      completed++;
      await wait(Math.max(0,3000-(performance.now()-started)));
    }
    check('audio/tab soak completed',completed===cycles,completed+' cycles');
    check('real audio transitions settle on requested track',transitions===cycles,transitions+'/'+cycles);
    check('real playback time advances',advancing===cycles,advancing+'/'+cycles+(failures.length?' '+JSON.stringify(failures):''));
    check('removed audio sources release all slot references',removed===Math.floor(cycles/4),removed+'/'+Math.floor(cycles/4));
    check('metadata queue remains bounded',metadataQueue.diagnostics().peak<=64,JSON.stringify(metadataQueue.diagnostics()));
  }catch(e){check('audio soak threw',false,e?.stack||e);}
  finally{
    engine.pauseActive();engine.stopAlternateSources();
    for(const slot of engine.slots)engine.releaseSlotMedia(slot);
    check('audio soak final cleanup',engine.transitionTimer===null&&engine.slots.every(s=>s.el.paused&&!s.objectUrl&&!s.item));
    playlist=old.list;currentTrackIndex=old.index;engine.crossfadeSeconds=old.crossfade;engine.setNormalizationEnabled(old.normalize);engine.setMuted(old.muted);engine.slots.forEach((s,i)=>s.el.muted=old.mediaMuted[i]);renderPlaylist();updateTrackNameUi();syncPlayButton();
    const previousBg=Backgrounds.getMode();Backgrounds.setMode('equalizer');showTab('player');invalidateVisual();syncHueSchedule();
    await wait(350);
    check('idle equalizer, hue and visualizer stop scheduling frames',!audioVisualActive()&&!visualFrameId&&!hueTimer&&!Backgrounds.diagnostics().framePending);
    Backgrounds.setMode(previousBg);syncHueSchedule();
  }
  return out;
};

// Developer-page-only fixture exercises the actual AudioEngine methods with
// a real OfflineAudioContext because hosted VMs may lack audio endpoints.
window.__workletPlayerTest=async function(){
  const bytes=await window.waveframe.experimentalWorkletBytes();
  if(!(bytes instanceof Uint8Array))throw Error('developer capability missing');
  const ctx=new OfflineAudioContext(2,48000*3,48000);
  const x=Object.create(AudioEngine.prototype);
  const web=ctx.createGain(),dry=ctx.createGain(),wet=ctx.createGain(),sum=ctx.createGain();
  const norm=ctx.createGain(),source=ctx.createOscillator();source.frequency.value=1000;
  const amplitude=ctx.createGain();amplitude.gain.value=.025;source.connect(amplitude);amplitude.connect(norm);
  norm.connect(web);norm.connect(dry);web.connect(sum);dry.connect(sum);wet.connect(sum);sum.connect(ctx.destination);
  Object.assign(x,{ctx,normGain:norm,workletGain:wet,dspRouteGate:new OpsisDspRouting.RouteGate(ctx,{web,dry,worklet:wet}),state:{masterEnabled:true,routeBypass:false,eqBands:[0,0,0,0,0,6],bassBoost:0},workletNode:null,workletPreference:false,workletReady:false,workletEpoch:0,workletTimer:null,workletSent:''});
  // Construction readiness can be asynchronous until rendering begins.
  await ctx.audioWorklet.addModule('dsp-dev/processor.mjs');x.workletModuleLoaded=true;
  const compiled=await WebAssembly.compile(bytes);
  const enabled=x.enableExperimentalWorklet(bytes,compiled);
  const hold=ctx.suspend(.5).then(async()=>{
    if(!await enabled||x.dspRouteGate.target!=='worklet')throw Error('activation failed');
    return ctx.resume();
  });
  const fallback=ctx.suspend(2).then(()=>{
    // Exercise the real failover method; not a spontaneous device fault.
    x.disableExperimentalWorklet(true);
    if(x.dspRouteGate.target!=='web'||x.workletNode!==null)throw Error('fallback failed');
    return ctx.resume();
  });
  source.start();
  const rendered=await ctx.startRendering();await Promise.all([hold,fallback]);
  const data=rendered.getChannelData(0);
  function gain(start,end){let s=0;for(let i=start;i<end;i++)s+=data[i]**2;return 10*Math.log10(s/(end-start)/(.025*.025/2));}
  const active=gain(48000,72000),safe=gain(108000,132000);
  if(Math.abs(active-6)>.2||Math.abs(safe)>.2)throw Error('unexpected Player response '+active+'/'+safe);
  return {active,safe};
};
