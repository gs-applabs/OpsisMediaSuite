'use strict';
// Video player tab (2.3.0): playlist, resume position, bookmarks, recent files, saved playlists,
// subtitles (SRT/VTT/ASS next to the video or chosen by hand, delay, size, colour) and the Suite's equaliser on the video's sound.
// Local files stream through the read-only wfmedia: protocol of the main process; the pure helpers live in vplib.js (unit-tested).

(function () {
  const VP = window.WaveframeVp;
  const api = window.waveframe;
  const $ = (id) => document.getElementById(id);
  const K = { recent: 'waveframe.video.recent', resume: 'waveframe.video.resume', bookmarks: 'waveframe.video.bookmarks', subs: 'waveframe.video.subs', speed: 'waveframe.video.speed', queue: 'waveframe.video.queue' };
  const get = (k, d) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (_) { return d; } };
  const put = (k, v) => { if(!WaveframeBackup.canPersist(k))return;try { const encoded=JSON.stringify(v);if(localStorage.getItem(k)!==encoded)localStorage.setItem(k,encoded); } catch (_) { /* storage unavailable */ } };
  const fmt = (s, vars) => Object.entries(vars || {}).reduce((acc, [k, v]) => acc.split(`{${k}}`).join(String(v)), s);

  let session = null, playbackEngine = null,fxClosing=null,parked=null;
  // Transient only: scoped to current queue occurrence by clearSubs().
  let directSubPreference=null,nativeAudioPreference=null;
  let lastAudibleVolume = 1, audioProbeEpoch = -1, autoNativeSuppressedEpoch=-1;
  let ab = { stage: 'off', a: 0, b: 0 }, pic = { brightness: 100, contrast: 100, saturation: 100, rotate: 0, flipH: false, flipV: false }, stopAfter = false;
  let generation = 0, subRevision = 0, resumePath = null, eventController = null, activeTicket = null, nativeSubtitleTrack = null;
  // A second subtitle shown at the top of the built-in player; held as the source object, so list changes cannot repoint it.
  let secondSubtitle = null, secondSubtitleTrack = null;
  let video, list = [], idx = -1, subSrc = [], subSel = -1, subDelay = 0, subScale = 1, subFps=0, saveTimer = 0, built = false, fx = null;

  const say = (text) => { const e = $('vpStatus'); if (e) e.textContent = text || ''; };
  const current = () => (idx >= 0 ? list[idx] : null);

  /* ---------------- playlist ---------------- */
  let playlistDrag = null;
  function movePlaylistRow(from,to){
    if(!Number.isInteger(from)||!Number.isInteger(to)||from===to||from<0||to<0||from>=list.length||to>=list.length)return;
    ++mixedEpoch;applyQueuePermutation(VP.playlistPermutation(list,'move',from,to));
  }
  function applyQueuePermutation(indices){
    const result=VP.queuePermutation(list,idx,indices);
    if(!result||!mixedVideoReorder(indices,list.length))return false;
    list=result.items;idx=result.selected;renderList();return true;
  }
  function renderList() {
    playlistDrag=null;
    const ul = $('vpList'); ul.textContent = '';
    list.forEach((p, i) => {
      const li = document.createElement('li'); if (i === idx) li.classList.add('current');
      const b = document.createElement('button'); b.className = 'vp-name'; b.textContent = VP.titleOf(p); b.title = p; b.addEventListener('click', () => playAt(i));
      const x = document.createElement('button'); x.className = 'vp-x'; x.textContent = '✕'; x.setAttribute('aria-label', t('vp.remove')); x.addEventListener('click', () => removeAt(i));
      b.draggable=true;
      b.addEventListener('dragstart',e=>{playlistDrag={index:i,path:p};e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain','opsis-playlist-row');});
      b.addEventListener('dragend',()=>{playlistDrag=null;});
      li.addEventListener('dragover',e=>{if(playlistDrag){e.preventDefault();e.dataTransfer.dropEffect='move';}});
      li.addEventListener('drop',e=>{if(!playlistDrag)return;e.preventDefault();e.stopPropagation();const from=playlistDrag.index;const valid=list[from]===playlistDrag.path;playlistDrag=null;if(valid)movePlaylistRow(from,i);});
      b.addEventListener('keydown',e=>{if(!e.altKey||!['ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();e.stopPropagation();const to=i+(e.key==='ArrowUp'?-1:1);if(to<0||to>=list.length)return;movePlaylistRow(i,to);ul.children[to]?.querySelector('.vp-name')?.focus();});
      b.setAttribute('aria-keyshortcuts','Alt+ArrowUp Alt+ArrowDown');
      li.append(b, x); ul.append(li);
    });
    $('vpReveal').disabled=!current()||VP.isUrl(current());$('vpCopyPath').disabled=!current();
    $('vpMoveUp').disabled=idx<=0;$('vpMoveDown').disabled=idx<0||idx>=list.length-1;$('vpSort').disabled=list.length<2;$('vpExportM3u').disabled=!list.length;
    window.dispatchEvent(new Event('waveframe:video-queue'));
  }
  function addPaths(paths, play) {
    const ok = (paths || []).filter(VP.playable);
    if (!ok.length) { say(t('vp.unsupported')); return 0; }
    const first = list.length;
    for (const p of ok) if (list.length < VP.LIMITS.playlist) list.push(p);
    const added=list.length-first;
    renderList();
    if (play && added) playAt(first);
    if(added<ok.length)say(fmt(t('vpm.playlistLimit'),{n:VP.LIMITS.playlist}));
    return added;
  }
  function removeAt(i) {
    if (i === idx) { stop(); idx = -1; }
    else if (i < idx) idx--;
    mixedRemove('video',i);list.splice(i, 1);
    renderList();
  }
  function chromiumAdapter() {
    const el=video;
    let opening=null,closed=false;
    return {
      open(source){return new Promise(resolve=>{
        if(closed){resolve({ok:false});return;}
        let timer; const finish=ok=>{clearTimeout(timer);el.removeEventListener('loadeddata',loaded);el.removeEventListener('error',failed);opening=null;resolve({ok});};
        const loaded=()=>finish(true),failed=()=>finish(false);opening=failed;
        el.addEventListener('loadeddata',loaded,{once:true});el.addEventListener('error',failed,{once:true});
        timer=setTimeout(failed,15000);el.src=source;el.load();
      });},
      play:()=>el.play(),pause:()=>el.pause(),seek:seconds=>{if(Number.isFinite(el.duration))el.currentTime=Math.max(0,Math.min(el.duration,seconds));},
      stop:()=>el.pause(),dispose:()=>{if(closed)return;closed=true;if(opening)opening();el.pause();el.removeAttribute('src');el.load();}
    };
  }
  function releaseTicket() { if (activeTicket) { api.vpReleaseSource(activeTicket).catch(() => {}); activeTicket = null; } }
  function disposeSession(){const previous=session;session=null;if(previous)previous.stop().catch(()=>{});}
  let retryTimer=0,retryCount=0,pendingStart=0;
  function cancelStreamRetry(reset=true){clearTimeout(retryTimer);retryTimer=0;if(reset)retryCount=0;}
  function scheduleStreamRetry(){
    const path=current(),epoch=generation,delay=VP.streamRetryDelay(retryCount);
    if(!path||!VP.clipboardUrl(path)||parked||handoff||retryTimer||!$('vpReconnect').checked||delay===null)return;
    retryCount++;say(fmt(t('vpm.reconnect'),{n:retryCount}));
    retryTimer=setTimeout(()=>{retryTimer=0;if(epoch===generation&&current()===path&&!parked&&$('vpReconnect').checked)void playAt(idx,true);},delay);
  }
  // Covers ticket acquisition, decoder open and asynchronous FX activation.
  // Stop/Pause must not allow an older activation to start playing later.
  function cancelPendingStart(){
    if(!pendingStart||pendingStart!==generation)return false;
    pendingStart=0;++generation;releaseTicket();disposeSession();
    playbackEngine=null;resumePath=null;replaceVideo();return true;
  }
  let videoSleep=0;
  function cancelVideoSleep(){clearTimeout(videoSleep);videoSleep=0;$('vpSleepVideo')?.setAttribute('aria-pressed','false');}
  function stop() { cancelStreamRetry();cancelVideoSleep();clearChapters();parked=null;stopNative();saveResume(); releaseTicket(); ++generation; disposeSession(); playbackEngine=null; resumePath = null; ab = { stage: 'off', a: 0, b: 0 }; seeking = false; clearSubs(); replaceVideo(); }
  function closeMedia(){stop();idx=-1;renderList();renderBookmarks();say('');}
  function clearQueue(){stop();mixedReset('video');list=[];idx=-1;renderList();renderBookmarks();}
  function parkForAudio(){
    cancelStreamRetry();
    if(parked){
      // A video parked for music must not claim the common controls.
      parked.owner='audio';publishMediaState();
      return nativeStopping||(nativeStopUnconfirmed?stopNative():true);
    }
    if(!built||!current()||(!session&&!handoff&&!video.getAttribute('src')&&!playbackEngine&&idx<0))return nativeStopping||(nativeStopUnconfirmed?stopNative():true);
    parked={path:current(),id:mixedVideoIdentity(list.length)[idx],owner:'audio',seconds:handoff?Number(handoff.status?.positionMs||0)/1000:video.currentTime||0,fx:$('vpFx').getAttribute('aria-pressed')==='true'};
    // Keep the selected subtitle and unsaved edits; release only the playback machinery.
    saveResume();++generation;const stopped=stopNative();releaseTicket();disposeSession();playbackEngine=null;resumePath=null;
    replaceVideo();
    say(t('vpm.parked'));
    return stopped;
  }

  let handoff=null,nativePoll=null,viewportTimer=null,nativeStopping=null,nativeStopUnconfirmed=false;
  function clearViewport(){clearInterval(viewportTimer);viewportTimer=null;}
  function viewportRect(){
    const frame=$('vpFrame');
    if(document.getElementById('featureGuidePopover')?.hidden===false)return null;
    if(document.visibilityState!=='visible'||!document.hasFocus()||!commonMediaStageVisible('video')||!frame||!innerWidth||!innerHeight)return null;
    const rect=frame.getBoundingClientRect();
    if(rect.width<40||rect.height<40||rect.left<0||rect.top<0||rect.right>innerWidth||rect.bottom>innerHeight)return null;
    // Do not cover a modal or another HTML surface, and hide if clipped.
    for(const [x,y] of [[rect.left+3,rect.top+3],[rect.right-3,rect.top+3],[rect.left+3,rect.bottom-3],[rect.right-3,rect.bottom-3],[(rect.left+rect.right)/2,(rect.top+rect.bottom)/2]]){
      const hit=document.elementFromPoint(x,y);if(!hit||!frame.contains(hit))return null;
    }
    const x=Math.ceil(rect.left*1000/innerWidth),y=Math.ceil(rect.top*1000/innerHeight),right=Math.floor(rect.right*1000/innerWidth),bottom=Math.floor(rect.bottom*1000/innerHeight);
    return right>x&&bottom>y?{x,y,w:right-x,h:bottom-y}:null;
  }
  function startViewport(marker){
    clearViewport();
    const tick=async()=>{if(marker.viewportInFlight||marker.snapshotInFlight||marker.dispatching||marker.commands.length||handoff!==marker||!marker.session)return;marker.viewportInFlight=true;try{await api.vpNativeViewport(marker.session,viewportRect());}catch{}finally{marker.viewportInFlight=false;if(handoff===marker)drainNativeCommands(marker);}};
    tick();viewportTimer=setInterval(tick,500);
  }
  async function nativeHandoff(engine,p,g,embedded=false){
    if(handoff||!p||VP.isUrl(p)||g!==generation)return false;
    // Do not race a manual native switch with Chromium's unresolved open.
    // Automatic fallback arrives only after the open has failed.
    if(session?.state==='opening'){say(t('vpm.waitOpen'));return false;}
    window.dispatchEvent(new CustomEvent('waveframe:video-intent'));
    const wasPlaying=!video.paused;
    const resume=VP.handoffResumeMs(VP.parkedOccurrence(parked,p,mixedVideoIdentity(list.length)[idx])?parked.seconds:null,session&&video.readyState>0?video.currentTime:null,Number(get(K.resume,{})[p]));
    saveResume();video.pause();
    const initialAudio={volume:Math.round(video.volume*100),muted:video.muted};
    const marker={p,g,resumeMs:resume,session:null,commands:[],dispatching:false,audioState:initialAudio};handoff=marker;syncBackendControls();
    $('vpNativeStop').hidden=false;
    say(engine+' — opening native player…');
    const sub=subSrc[subSel];
    const initialSubtitle={track:sub,text:sub?.text,scale:subScale,fps:subFps,delay:subDelay};
    marker.directSubtitle=engine==='libvlc'&&!!directSubPreference;
    marker.restoreSubtitle=marker.directSubtitle?{preference:directSubPreference,polls:0}:null;
    marker.restoreAudioTrack=engine==='libvlc'&&nativeAudioPreference?{preference:nativeAudioPreference,polls:0}:null;
    const payload=engine==='libvlc'&&!marker.directSubtitle?VP.nativeSubtitlePayload(initialSubtitle):{kind:'off',body:null};
    const text=payload.body;
    marker.subtitle={...initialSubtitle,format:text?.format||'srt',transferred:!!text,requested:0};
    marker.subtitleDesired=marker.subtitle;
    const decode=engine==='libvlc'?$('vpNativeDecode').value:'auto';
    const audioOutput=engine==='libvlc'?$('vpNativeAudioOutput').value:'auto';
    // Do not race a previous native child that has only been asked to exit.
    if(nativeStopping||nativeStopUnconfirmed){
      // A prior timeout is sticky until an explicit retry is acknowledged.
      const stopped=await (nativeStopping||requestNativeStop(g));
      if(handoff!==marker||g!==generation)return false;
      if(!stopped){handoff=null;syncBackendControls();$('vpNativeStop').hidden=true;say(t('vpm.stopUnconfirmed'));return false;}
    }
    // Native hosts may produce sound before the ready event reaches Electron.
    window.dispatchEvent(new CustomEvent('waveframe:video-playing'));
    const r=await api.vpNativeOpen(p,engine,resume,text||null,embedded,decode,initialAudio,audioOutput).catch(()=>null);
    if(handoff!==marker||g!==generation)return false;
    if(!r?.ok){
      // A failed native open can still have a dying child. No Chromium
      // fallback until the host acknowledges that the process is gone.
      const stopped=stopNative(),ok=await stopped;
      if(g!==generation||handoff)return false;
      say(engine+' — '+(r?.code||'unavailable')+(!ok?' · '+t('vpm.stopUnconfirmed'):''));
      if(ok&&wasPlaying)void resumeChromium();return false;
    }
    clearChapters();marker.session=r.session;marker.engine=engine;marker.embedded=r.embedded===true;marker.audioOutputRequested=r.audioOutputRequested||audioOutput;
    if(r.initialStatus?.session===marker.session){marker.status=r.initialStatus;marker.audioState=VP.nativeAudioState(engine,marker.status,marker.audioState);}
    // Keep Chromium alive only until native open is acknowledged. Its
    // decoded buffers, source lease, TextTrack and WebAudio graph are not
    // needed while a native engine owns playback. Preserve subSrc/editor data.
    parked=null;resumePath=null;disposeSession();releaseTicket();replaceVideo();
    if(marker.embedded)$('vpFrame').classList.add('has-media');
    syncBackendControls();publishMediaState();
    window.dispatchEvent(new CustomEvent('waveframe:video-playing'));
    if(marker.embedded)startViewport(marker);marker.subtitle.accepted=r.subtitleAccepted===true;if(engine==='libvlc'&&sub&&(!marker.subtitle.accepted||payload.kind==='clipped'))marker.subtitleDesired=null;playbackEngine=engine;resumePath=null;
    say(fmt(t('vpm.nativeReady'),{x:engine})+(engine==='libvlc'?' · '+fmt(t('vpm.decoderRequested'),{x:decode})+' · '+fmt(t('vpm.outputRequested'),{x:audioOutput}):'')+(text?(r.subtitleAccepted?' · '+(text?.format?t('vpm.assAccepted'):(['ass','ssa'].includes(sub?.ext)?t('vpm.assPlain'):t('vpm.syncedAccepted'))):' · '+t('vpm.subNotAccepted')):'')+(engine!=='libvlc'&&sub?' · '+t('vpm.subHandoffUnavailable'):''));
    const poll=async()=>{
      if(handoff!==marker)return;
      const s=await api.vpNativeStatus().catch(()=>null);
      if(handoff!==marker)return;
      if(s?.session===marker.session&&s.durationMs>0){
        const force=s.ended===true&&!marker.endHandled||s.playing===false&&marker.status?.playing!==false||['closed','error','stopping'].includes(s.phase);
        if(force||!marker.lastResumeAt||Date.now()-marker.lastResumeAt>=15000){checkpoint(p,s.positionMs,s.durationMs,force);marker.lastResumeAt=Date.now();}
      }
      if(s?.session===marker.session){marker.status=s;restoreDirectSubtitle(marker,s);syncAudioTrackIntent(marker,s);syncChapterSelection(marker);marker.audioState=VP.nativeAudioState(marker.engine,s,marker.audioState);syncTime();syncTransport();if(Number.isFinite(s.audioDelayMs)&&!marker.dispatching&&!marker.commands.some(c=>c.name==='audio-delay')&&document.activeElement!==$('vpAudioDelay'))$('vpAudioDelay').value=String(s.audioDelayMs);if(s.initialAudioState==='unconfirmed'&&!marker.initialAudioWarned){marker.initialAudioWarned=true;say(t('vpm.initialAudio'));}if(!volumeGesture&&!marker.dispatching&&!marker.commands.some(c=>['audio-level','audio-toggle','volume','mute'].includes(c.name))&&marker.audioState){const a=marker.audioState;$('vpVolume').value=String(a.muted?0:a.volume);if(a.volume>0)lastAudibleVolume=a.volume/100;}}
      if(!s||['closed','error','stopping'].includes(s.phase)||s.session!==marker.session){parkNative(marker,false);say(engine+(s?.phase==='error'?' — native playback failed':' — native window closed'));return;}
      if(s.ended===true&&!marker.endHandled&&['libvlc','directshow','media-foundation'].includes(engine)){
        marker.endHandled=true;
        if(handlePlaybackEnd(marker))return;
      }else if(s.ended===false&&s.playing===true)marker.endHandled=false;
      nativePoll=setTimeout(poll,1000);
    };
    if(engine==='libvlc'&&[pic.brightness,pic.contrast,pic.saturation].some(v=>v!==100))sendNativePicture();
    syncNativeSubtitle();poll();return true;
  }
  function restoreDirectSubtitle(marker,status){
    const confirm=marker.directSubtitleConfirm;
    if(confirm){
      if(status.subtitleTrack===confirm.id){
        if(!confirm.restore)directSubPreference=VP.nativeTrackPreference(status);
        marker.directSubtitleConfirm=null;
        $('vpNativeSubtitleStatus').textContent=t(confirm.matched===false?'vp.nativeSubMissing':'vp.nativeSubAccepted');
      }else if(++confirm.polls>=5){
        if(!confirm.restore)directSubPreference={kind:'unavailable'};
        marker.directSubtitleConfirm=null;$('vpNativeSubtitleStatus').textContent=t('vp.nativeSubRejected');
      }
    }
    const restore=marker.restoreSubtitle;if(!restore||marker.directSubtitleRequest||marker.directSubtitleConfirm)return;
    const choice=VP.nativeTrackRestoreStep(restore.preference,status,++restore.polls);
    if(!choice)return;
    // Do not consume the restore intent if the existing bounded queue is full.
    if(requestDirectSubtitle(marker,choice.id,true,choice.matched))marker.restoreSubtitle=null;
    else if(restore.polls>=10){marker.restoreSubtitle=null;$('vpNativeSubtitleStatus').textContent=t('vp.nativeSubRejected');}
  }
  function requestDirectSubtitle(marker,id,restore=false,matched=true){
    if(marker!==handoff||marker.directSubtitleRequest||marker.directSubtitleConfirm)return false;
    const previous=!!marker.directSubtitle;
    marker.directSubtitle=true;
    const request={id,previous,restore,matched};
    marker.directSubtitleRequest=request;
    if(nativeCommand('subtitle-track',id,request)){$('vpNativeSubtitleStatus').textContent='…';syncNativeSubtitleTracks(marker);return true;}
    marker.directSubtitle=previous;marker.directSubtitleRequest=null;syncNativeSubtitleTracks(marker,true);return false;
  }
  function requestNativeAudioTrack(marker,id,restore=false){
    if(marker!==handoff||marker.engine!=='libvlc'||marker.audioTrackRequest||marker.audioTrackConfirm||!marker.status?.audioTracks?.some(row=>row.id===id))return false;
    const request={id,restore};
    marker.audioTrackRequest=request;
    if(nativeCommand('audio-track',id,request)){$('vpNativeTrackStatus').textContent='…';syncNativeTracks(marker);return true;}
    marker.audioTrackRequest=null;syncNativeTracks(marker,true);return false;
  }
  function syncAudioTrackIntent(marker,status){
    if(marker.engine!=='libvlc')return;
    const confirm=marker.audioTrackConfirm;
    if(confirm){
      if(status.audioTrack===confirm.id){
        if(!confirm.restore)nativeAudioPreference=VP.nativeAudioTrackPreference(status);
        marker.audioTrackConfirm=null;
        $('vpNativeTrackStatus').textContent=t('vp.audioTrackConfirmed');
      }else if(++confirm.polls>=5){
        marker.audioTrackConfirm=null;
        $('vpNativeTrackStatus').textContent=t('vp.audioTrackUnconfirmed');
      }
    }
    const restore=marker.restoreAudioTrack;
    if(!restore||marker.audioTrackRequest||marker.audioTrackConfirm)return;
    const choice=VP.nativeAudioTrackRestoreStep(restore.preference,status,++restore.polls);
    if(!choice)return;
    if(!choice.matched){marker.restoreAudioTrack=null;$('vpNativeTrackStatus').textContent=t('vp.audioTrackDefault');return;}
    if(requestNativeAudioTrack(marker,choice.id,true))marker.restoreAudioTrack=null;
    else if(restore.polls>=10){marker.restoreAudioTrack=null;$('vpNativeTrackStatus').textContent=t('vp.audioTrackUnconfirmed');}
  }
  function selectEditorSubtitle(){
    directSubPreference=null;
    if(handoff?.directSubtitle){handoff.directSubtitle=false;handoff.restoreSubtitle=null;handoff.directSubtitleRequest=null;handoff.directSubtitleConfirm=null;handoff.subtitleDesired=null;handoff.subtitle.accepted=false;}
  }
  // Serialize transport commands per handoff instead of silently dropping fast clicks.
  async function drainNativeCommands(marker){
    if(marker.dispatching||marker.viewportInFlight||marker.snapshotInFlight)return;marker.dispatching=true;
    try{
      while(handoff===marker&&marker.commands.length){
        const {name,value,request:queuedRequest}=marker.commands.shift();
        // Editor selection may supersede a queued native track request before dispatch.
        if(name==='subtitle-track'&&(!queuedRequest||marker.directSubtitleRequest!==queuedRequest))continue;
        if(name==='audio-track'&&(!queuedRequest||marker.audioTrackRequest!==queuedRequest))continue;
        let result;
        if(name==='subtitle-sync'){
          const base=marker.subtitle,next=value;
          const plan=VP.nativeSubtitlePlan(base,next);
          if(plan.kind==='unchanged')continue;
          let replace=plan.kind==='replace';
          if(plan.kind==='offset'){
            result=await api.vpNativeCommand(marker.session,'subtitle-delay',plan.delta).catch(()=>null);
            if(handoff!==marker)return;
            if(result?.ok)base.requested=plan.delta;
            else{
              // The setter may have changed state without a matching readback.
              // Never cache that offset as accepted. For an explicit rejection
              // only, rebuild the requested timeline through the existing
              // bounded sidecar path. Transport errors must remain fatal.
              base.accepted=false;
              replace=result?.code==='rejected';
            }
          }
          if(replace){
            const payload=VP.nativeSubtitlePayload(next);
            result=payload.kind==='invalid'?{ok:false,code:'no-valid-cues'}:await api.vpNativeSubtitle(marker.session,payload.body).catch(()=>null);
            if(result?.ok)marker.subtitle={...next,format:payload.body?.format||'srt',transferred:!!payload.body,clipped:payload.kind==='clipped',accepted:true,requested:0};
          }
          if(handoff!==marker)return;
          if(!result?.ok&&marker.subtitleDesired===next)marker.subtitleDesired=null;
          if(marker.subtitleDesired===next||!result?.ok)say(result?.ok?t('vpm.subUpdateAccepted')+' · '+(['ass','ssa'].includes(next.track?.ext)?(['ass','ssa'].includes(marker.subtitle.format)?t('vpm.assStyles'):t('vpm.plainSrt')):t('vpm.checkLook')):fmt(t('vpm.subUpdateFailed'),{x:result?.code||t('vpm.unavailable')}));
        }else result=await api.vpNativeCommand(marker.session,name,value).catch(()=>null);
        if(handoff!==marker)return;
        if(name==='subtitle-track'){
          const request=marker.directSubtitleRequest;
          // A successful stale command changed native state, but it must not
          // overwrite a newer editor or direct selection's desired state.
          if(result?.ok)marker.subtitle.accepted=false;
          if(request&&request===queuedRequest){
            if(result?.ok)marker.subtitleDesired=null;
            if(!result?.ok)marker.directSubtitle=request.previous;
            else marker.directSubtitleConfirm={id:value,restore:request.restore,matched:request.matched,polls:0};
            marker.directSubtitleRequest=null;
            $('vpNativeSubtitleStatus').textContent=result?.ok?'…':t('vp.nativeSubRejected');
            if(!result?.ok)syncNativeSubtitleTracks(marker,true);
          }
        }
        if(name==='audio-track'){
          const request=marker.audioTrackRequest;
          if(request&&request===queuedRequest){
            marker.audioTrackRequest=null;
            if(result?.ok)marker.audioTrackConfirm={...request,polls:0};
            $('vpNativeTrackStatus').textContent=result?.ok?'…':t('vp.audioTrackUnconfirmed');
            if(!result?.ok)syncNativeTracks(marker,true);
          }
        }
        if(name==='audio-delay'){$('vpAudioDelayStatus').textContent=result?.ok?'LibVLC: '+value+' ms':t('vpm.audioSyncRejected');if(!result?.ok&&Number.isFinite(marker.status?.audioDelayMs))$('vpAudioDelay').value=String(marker.status.audioDelayMs);}
        if(name==='picture-view'){
          if(result?.ok)marker.nativeViewAccepted=VP.nativeViews[value];
          if(marker.nativeView===VP.nativeViews[value]&&!result?.ok){marker.nativeView=marker.nativeViewAccepted||'contain';$('vpViewMode').value=marker.nativeView;say(t('vpm.viewRejected'));}
        }
        if(name==='chapter'){if(!result?.ok){syncChapterSelection(marker);say(t('vpm.chapterRejected'));}}
        if(name==='deinterlace'){
          if(result?.ok)marker.deinterlaceRequested=value;
          $('vpDeinterlace').value=String(marker.deinterlaceRequested??0);
          $('vpDeinterlaceStatus').textContent=result?.ok?t('vpm.requested'):t('vpm.unconfirmed');
        }
        if(name==='picture-adjust'&&!result?.ok)say(t('vpm.pictureRejected'));
        if(['audio-level','audio-toggle','volume','mute'].includes(name)&&!result?.ok&&marker.audioState){$('vpVolume').value=String(marker.audioState.muted?0:marker.audioState.volume);if(marker.audioState.volume>0)lastAudibleVolume=marker.audioState.volume/100;syncTransport();}
        if(!result?.ok){if(name!=='subtitle-sync'&&name!=='picture-adjust'&&name!=='picture-view')say(t('vpm.commandUnavailable'));if(!result||['timeout','unavailable','pipe-error','native-closed','native-playback-failed'].includes(result.code)){marker.directSubtitleRequest=null;marker.directSubtitleConfirm=null;marker.restoreSubtitle=null;marker.audioTrackRequest=null;marker.audioTrackConfirm=null;marker.restoreAudioTrack=null;const restored=VP.nativeQueueLost(marker);if(marker.engine==='libvlc'){$('vpViewMode').value=restored;if(marker.deinterlaceRequested!==undefined)$('vpDeinterlaceStatus').textContent=t('vpm.unconfirmed');}say(t('vpm.commandInterrupted'));break;}}
      }
    }finally{marker.dispatching=false;}
  }
  function nativeCommand(name,value,request){
    const marker=handoff;if(!marker?.session)return;
    const queue=marker.commands,last=queue[queue.length-1];
    if(last?.name===name&&['seek','volume','audio-level','audio-delay','picture-adjust','picture-view','deinterlace','chapter','rate','subtitle-sync'].includes(name))last.value=value;
    else if(queue.length<8)queue.push({name,value,request});
    else{say(t('vpm.queueFull'));return false;}
    drainNativeCommands(marker);return true;
  }
  function syncNativeSubtitle(){
    const m=handoff;if(!m?.session||!m.subtitle)return;
    if(m.directSubtitle){$('vpNativeSubtitleStatus').textContent=t('vp.nativeSubDirect');return;}
    const track=subSrc[subSel],next={track,text:track?.text,scale:subScale,fps:subFps,delay:subDelay};
    const last=m.subtitleDesired;
    if(VP.sameNativeSubtitle(last,next)&&last.delay===next.delay)return;
    if(m.engine!=='libvlc'){say(m.engine+' subtitle handoff unavailable');return;}
    if(nativeCommand('subtitle-sync',next))m.subtitleDesired=next;
  }
  function requestNativeStop(g){
    if(nativeStopping)return nativeStopping;
    nativeStopUnconfirmed=true;
    const pending=api.vpNativeStop().then(ok=>ok===true,()=>false);
    nativeStopping=pending;
    pending.then(ok=>{
      if(nativeStopping!==pending)return;
      nativeStopping=null;nativeStopUnconfirmed=!ok;
      if(!ok&&!handoff&&generation===g)say(t('vpm.stopUnconfirmed'));
    });
    return pending;
  }
  function stopNative(){
    clearViewport();
    if(!handoff)return nativeStopping||(nativeStopUnconfirmed?requestNativeStop(generation):true);
    const old=handoff;
    if(old.session)$('vpFrame').classList.remove('has-media');
    if(old.status?.durationMs>0)checkpoint(old.p,old.status.positionMs,old.status.durationMs,true);
    if(old.audioState){video.volume=old.audioState.volume/100;if(video.volume>0)lastAudibleVolume=video.volume;video.muted=old.audioState.muted||video.volume===0;$('vpVolume').value=String(video.muted?0:old.audioState.volume);}
    clearChapters();handoff=null;clearTimeout(nativePoll);nativePoll=null;playbackEngine=null;$('vpNativeStop').hidden=true;syncBackendControls();
    publishMediaState();
    return requestNativeStop(generation);
  }
  // After native disposal retain only the selected source and subtitle editor,
  // not a hidden Chromium session. Explicit Stop and EOF rewind to zero.
  function parkNative(marker,rewind){
    if(!marker||handoff!==marker)return false;
    const duration=marker.status?.durationMs,position=VP.playbackPositionMs(marker.status?.positionMs,duration);
    const seconds=rewind?0:position!==null?position/1000:marker.resumeMs/1000;
    const stopped=stopNative();
    parked={path:marker.p,id:mixedVideoIdentity(list.length)[idx],owner:'video',seconds:Number.isFinite(seconds)?seconds:0,fx:false};
    if(rewind&&duration>0)checkpoint(marker.p,0,duration,true);
    syncTime();syncTransport();return stopped;
  }
  // Common Chromium resume gate for click, keyboard, replay and fallback.
  async function resumeChromium(){
    const g=generation,el=video,s=session;
    if(handoff||!current())return false;
    window.dispatchEvent(new CustomEvent('waveframe:video-intent'));
    if(nativeStopping||nativeStopUnconfirmed){
      const ok=await (nativeStopping||requestNativeStop(g));
      if(g!==generation||el!==video||handoff)return false;
      if(!ok){say(t('vpm.stopUnconfirmed'));return false;}
    }
    if(g!==generation||el!==video||handoff)return false;
    window.dispatchEvent(new CustomEvent('waveframe:video-playing'));
    try{if(s&&s===session&&playbackEngine==='chromium')await s.play();else await el.play();return g===generation&&el===video;}catch{return false;}
  }
  async function playAt(i,retrying=false,suppressNative=false,initialAudio=null) {
    cancelStreamRetry(!retrying);
    if (i < 0 || i >= list.length) return;
    if(!retrying){
      ++mixedEpoch;
      if(!initialAudio){
        const prior=mixedAudioState();
        // Native return / parked video resume is not a switch from audio.
        if(prior?.owner==='audio'&&parked?.owner!=='video')initialAudio=prior;
      }
    }
    window.dispatchEvent(new CustomEvent('waveframe:video-intent'));
    const stopped=stopNative();saveResume(); releaseTicket();
    if(initialAudio&&Number.isFinite(initialAudio.volume)){video.volume=Math.max(0,Math.min(100,initialAudio.volume))/100;video.muted=initialAudio.muted===true||video.volume===0;if(video.volume>0)lastAudibleVolume=video.volume;$('vpVolume').value=String(video.muted?0:Math.round(video.volume*100));}
    const g = ++generation;pendingStart=g;
    try {
    autoNativeSuppressedEpoch=suppressNative?g:-1;clearChapters();
    disposeSession(); playbackEngine=null;
    resumePath = null; ab = { stage: 'off', a: 0, b: 0 }; seeking = false;
    idx = i; const p = list[i],resumeParked=VP.parkedOccurrence(parked,p,mixedVideoIdentity(list.length)[idx])?parked:null;
    parked=null;
    if(!resumeParked)clearSubs();
    // A media element bound to Web Audio remains bound even after bypass. Replace
    // it on source change, so non-CORS streams have a fresh native audio path.
    const restoreFx = !VP.isUrl(p) && (resumeParked?.fx||$('vpFx').getAttribute('aria-pressed') === 'true');
    replaceVideo();
    renderList(); renderBookmarks();
    if(stopped!==true){const ok=await stopped;if(g!==generation)return;if(!ok){parked=resumeParked;say(t('vpm.stopUnconfirmed'));return;}}
    const source = VP.isUrl(p) ? p : await api.vpOpenSource(p).catch(() => null);
    if (g !== generation) { if (source && !VP.isUrl(p)) api.vpReleaseSource(source).catch(() => {}); return; }
    if (!source) { parked=resumeParked;$('vpFrame').classList.remove('has-media'); say(t('vp.cantPlay'));syncTransport();return; }
    if (!VP.isUrl(p)) { video.crossOrigin = 'anonymous'; activeTicket = source; }
    const openingSession=new window.OpsisPlayback.PlaybackSession({chromium: chromiumAdapter});
    session=openingSession;
    const opening=openingSession.open(source,{local:!VP.isUrl(p)});
    // The adapter sets the source synchronously on its first microtask. Wait
    // for actual decoded data before declaring the engine ready.
    if (!VP.isUrl(p)&&!resumeParked) loadSiblingSubs(p, g, subRevision);
    const result=await opening;
    if(g!==generation||session!==openingSession||handoff)return;
    if(!result.ok){disposeSession();releaseTicket();parked=resumeParked;say(t('vp.cantPlay'));if(VP.isUrl(p))scheduleStreamRetry();if(!VP.isUrl(p)&&autoNativeSuppressedEpoch!==g&&$('vpNativeFallback').checked){await nativeHandoff('libvlc',p,g);}return;}
    playbackEngine=result.engine;publishMediaState();
    if(resumeParked){seekTo(resumeParked.seconds);rebuildTrack();}
    if (restoreFx) await toggleFx();
    if(g!==generation||session!==openingSession||handoff)return;
    $('vpFrame').classList.add('has-media');
    video.playbackRate = Number($('vpSpeed').value) || 1;
    renderList(); renderBookmarks();
    put(K.recent, VP.pushRecent(get(K.recent, []), p)); fillRecent();
    say(fmt(t('vp.playing'), { name: VP.titleOf(p) })+(directSubPreference&&directSubPreference.kind!=='off'?' · '+t('vp.nativeSubMissing'):''));
    window.dispatchEvent(new CustomEvent('waveframe:video-playing'));
    openingSession.play().catch(err => { if (g === generation && session===openingSession&&!handoff&&err.name !== 'AbortError') say(t('vp.cantPlay') + ' (' + err.name + ')'); });
    refreshFx();
    } finally {if(pendingStart===g)pendingStart=0;}
  }
  const next=d=>navigateCommonQueue('video',idx,d);

  /* ---------------- resume ---------------- */
  function checkpoint(file,pos,duration,force=false){
    const map=VP.resumeUpdate(get(K.resume,{}),file,pos,duration,force);
    if(map)put(K.resume,map);
  }
  function syncResumeTimer(){
    if(saveTimer){clearInterval(saveTimer);saveTimer=0;}
    if(video&&!video.paused&&!video.ended)saveTimer=setInterval(()=>saveResume(false),15000);
  }
  function saveResume(force=true) {
    const it = resumePath; if (!it || it !== current() || !Number.isFinite(video.duration) || video.duration <= 0) return;
    checkpoint(it,video.currentTime*1000,video.duration*1000,force!==false);
  }

  /* ---------------- bookmarks ---------------- */
  function renderBookmarks() {
    const ul = $('vpBookmarks'); ul.textContent = '';
    const it = current(),rows=it?VP.sortedBookmarks(get(K.bookmarks,[]),it):[];
    for(const id of ['vpBookmarkPrev','vpBookmarkNext','vpBookmarkClear'])$(id).disabled=!rows.length;
    if(!it)return;
    for (const b of rows) {
      const li = document.createElement('li');
      const label=VP.normalizeBookmarkLabel(b.label)||'';
      const go = document.createElement('button'); go.className = 'vp-name'; go.textContent = VP.clock(b.ms)+(label?' · '+label:''); go.addEventListener('click', () => { if(current()===it)seekTo(b.ms / 1000); });
      const edit=document.createElement('button');edit.className='vp-x';edit.textContent='✎';
      edit.setAttribute('aria-label',t('vp.bookmarks')+' · ✎ '+VP.clock(b.ms));edit.title=edit.getAttribute('aria-label');
      edit.addEventListener('click',async()=>{
        const epoch=generation;
        if(current()!==it)return;
        const value=await showInputDialog(t('vp.bookmarks')+' · '+VP.clock(b.ms),label);
        if(value===null||epoch!==generation||current()!==it)return;
        const next=VP.renameBookmark(get(K.bookmarks,[]),it,b.ms,label,value);
        if(next===null){say(t('vpm.bookmarkUnavailable'));return;}
        put(K.bookmarks,next);renderBookmarks();
      });
      const x = document.createElement('button'); x.className = 'vp-x'; x.textContent = '✕'; x.setAttribute('aria-label', t('vp.remove'));
      x.addEventListener('click', () => { put(K.bookmarks, get(K.bookmarks, []).filter((m) => !(m.path === it && m.ms === b.ms))); renderBookmarks(); });
      li.append(go, edit, x); ul.append(li);
    }
  }
  function addBookmark() {
    const it = current(); if (!it||parked) return;
    const ms=handoff?VP.playbackPositionMs(handoff.status?.positionMs,handoff.status?.durationMs):VP.playbackPositionMs(video.currentTime*1000,video.duration*1000);
    if(ms===null){say(t('vpm.bookmarkUnavailable'));return;}
    put(K.bookmarks, VP.addBookmark(get(K.bookmarks, []), it, ms)); renderBookmarks();
    say(fmt(t('vp.bookmarkAdded'), { time: VP.clock(ms) }));
  }

  /* ---------------- subtitles ---------------- */
  let syncAnchor=null,autoSuggestion=null;
  function clearSuggestion(){autoSuggestion=null;$('vpSubApplySync').disabled=true;$('vpSubAutoStatus').textContent='';}
  function clearAnchors(){clearSuggestion();syncAnchor=null;$('vpSubAnchorStatus').textContent='';}
  function clearSubs() { directSubPreference=null;nativeAudioPreference=null;$('vpSubEmbeddedTracks').textContent='';$('vpSubEmbeddedExtract').disabled=true;$('vpSubEmbeddedStatus').textContent=''; if(!$('vpSubAutoCancel').disabled)api.vpSubAutoCancel().catch(()=>{});clearAnchors(); $('vpSubQuery').value='';$('vpSubResults').textContent='';$('vpSubDownload').disabled=true;$('vpSubCue').textContent='';$('vpSubDelayExact').value='0'; ++subRevision; subSrc = []; subSel = -1;secondSubtitle=null;editUndo=null;$('vpSubEditStatus').textContent=''; subDelay = 0; subScale=1;subFps=0;$('vpSubFps').value='1';$('vpMicroFps').value='0'; $('vpSubDelay').textContent = '0 s'; rebuildTrack(); fillSubSelect(); }
  function fillSubSelect() {
    const sel = $('vpSubTrack'); sel.textContent = '';
    const off = document.createElement('option'); off.value = '-1'; off.textContent = t('vp.subOff'); sel.append(off);
    subSrc.forEach((s, i) => { const o = document.createElement('option'); o.value = String(i); o.textContent = s.name; sel.append(o); });
    sel.value = String(subSel);
    const second = $('vpSubSecond'); second.textContent = '';
    for (const o of sel.options) second.append(o.cloneNode(true));
    if (!subSrc.includes(secondSubtitle)) secondSubtitle = null;
    second.value = String(secondSubtitle ? subSrc.indexOf(secondSubtitle) : -1);
  }
  function rebuildSecondSubtitle() {
    if (secondSubtitleTrack) {
      secondSubtitleTrack.mode = 'hidden';
      for (const cue of Array.from(secondSubtitleTrack.cues || [])) secondSubtitleTrack.removeCue(cue);
      secondSubtitleTrack.mode = 'disabled';
    }
    if (!secondSubtitle || handoff || directSubPreference || !subSrc.includes(secondSubtitle) || subSrc[subSel] === secondSubtitle) return;
    // The file's own timing: delay and scale belong to the main subtitle.
    const r = VP.subtitleToVtt(secondSubtitle.text, secondSubtitle.ext, 0, 1, subFps);
    if (!r.cues) { say(r.needsFps ? t('vpm.chooseFps') : t('vp.subEmpty')); return; }
    if (!secondSubtitleTrack) secondSubtitleTrack = video.addTextTrack('subtitles', 'OPSIS second subtitles');
    secondSubtitleTrack.mode = 'hidden';
    for (const entry of r.entries) {
      const cue = new VTTCue(entry.start, entry.end, entry.text);
      cue.snapToLines = false; cue.line = 5;
      secondSubtitleTrack.addCue(cue);
    }
    secondSubtitleTrack.mode = 'showing';
  }
  let rawCues=[],editorSource=null,editUndo=null,cuePage=0;
  const CUE_PAGE=500;
  function cueIndex(){return $('vpSubCue').selectedIndex<0?-1:cuePage*CUE_PAGE+$('vpSubCue').selectedIndex;}
  function fillCuePage(index=0){const pages=$('vpSubCuePage'),sel=$('vpSubCue');pages.textContent='';sel.textContent='';const count=Math.ceil(rawCues.length/CUE_PAGE);cuePage=Math.max(0,Math.min(count-1,Math.floor(Math.max(0,index)/CUE_PAGE)));for(let page=0;page<count;page++){const o=document.createElement('option');o.value=String(page);o.textContent=(page*CUE_PAGE+1)+'–'+Math.min((page+1)*CUE_PAGE,rawCues.length);pages.append(o);}pages.value=String(cuePage);pages.disabled=count<=1;for(let i=cuePage*CUE_PAGE;i<Math.min(rawCues.length,(cuePage+1)*CUE_PAGE);i++){const c=rawCues[i],o=document.createElement('option');o.value=String(c.start);o.textContent=(i+1)+' · '+VP.clock(c.start*1000)+' · '+c.text.replace(/<[^>]*>/g,'').slice(0,65);sel.append(o);}if(sel.options.length)sel.selectedIndex=Math.max(0,Math.min(sel.options.length-1,index-cuePage*CUE_PAGE));showCueEditor();}
  function showCueEditor(){const c=rawCues[cueIndex()];$('vpSubEditStart').value=c?String(c.start):'';$('vpSubEditEnd').value=c?String(c.end):'';$('vpSubEditText').value=c?c.text:'';$('vpSubEditApply').disabled=!c;$('vpSubPreviewCue').disabled=!c;$('vpSubEditUndo').disabled=!editUndo||editUndo.track!==subSrc[subSel];}
  function rebuildTrack() {
    syncNativeSubtitle();
    rebuildSecondSubtitle();
    // Programmatic WebVTT cues avoid the asynchronous blob: fetch and the
    // file-origin/CORS differences between Electron releases.
    if (nativeSubtitleTrack) {
      nativeSubtitleTrack.mode = 'hidden';
      for (const cue of Array.from(nativeSubtitleTrack.cues || [])) nativeSubtitleTrack.removeCue(cue);
      nativeSubtitleTrack.mode = 'disabled';
    }
    const selectedCue=cueIndex();
    if (subSel < 0 || !subSrc[subSel]) {editorSource=null;rawCues=[];fillCuePage();return;}
    const s = subSrc[subSel],previous=editorSource;
    editorSource=VP.subtitleEditorSource(editorSource,s,subFps);
    rawCues=editorSource.entries;
    // Delay and scale affect rendered timing, not the unshifted editor.
    // Keep the existing cue list and unsaved editor fields intact.
    if(previous!==editorSource||(!$('vpSubCue').options.length&&rawCues.length))fillCuePage(Math.max(0,selectedCue));
    // Native playback owns subtitle rendering. The editor remains usable,
    // but do not allocate another set of Chromium VTTCue objects or parse
    // shifted text that the native queue will export independently.
    if(directSubPreference&&!handoff?.session)return;
    if(handoff?.session){if(!rawCues.length)say(editorSource.needsFps?t('vpm.chooseFps'):t('vp.subEmpty'));return;}
    const r=VP.subtitleToVtt(s.text,s.ext,subDelay*1000,subScale,subFps);
    if (!r.cues) { say(r.needsFps?t('vpm.chooseFps'):t('vp.subEmpty')); return; }
    if (!nativeSubtitleTrack) nativeSubtitleTrack = video.addTextTrack('subtitles','OPSIS subtitles');
    // Hidden mode allows cues to be populated before native rendering begins.
    nativeSubtitleTrack.mode = 'hidden';
    for (const entry of r.entries) {
      const cue = new VTTCue(entry.start, entry.end, entry.text);
      for (const item of entry.settings.split(/\s+/)) {
        const [key,value] = item.split(':');
        try {
          if (key === 'align' && ['start','center','end','left','right'].includes(value)) cue.align=value;
          if (key === 'vertical' && ['rl','lr'].includes(value)) cue.vertical=value;
          if (key === 'size' && /^\d+(?:\.\d+)?%$/.test(value)) cue.size=parseFloat(value);
          if (key === 'position' && /^\d+(?:\.\d+)?%$/.test(value)) cue.position=parseFloat(value);
          if (key === 'line' && /^-?\d+(?:\.\d+)?%?$/.test(value)) { cue.snapToLines=!value.endsWith('%'); cue.line=parseFloat(value); }
        } catch (_) { /* invalid optional cue setting */ }
      }
      nativeSubtitleTrack.addCue(cue);
    }
    nativeSubtitleTrack.mode = 'showing';

  }
  function preferredIndex() { return VP.preferredSubtitle(subSrc,(get(K.subs,{})||{}).languages); }
  async function loadSiblingSubs(p, g, revision) {
    const found = await api.vpSubsFor(p,VP.subtitleLanguages(get(K.subs,{})?.languages)).catch(() => []);
    if (generation !== g || current() !== p || !Array.isArray(found) || !found.length) return;
    const manual = subRevision !== revision||!!directSubPreference||!!handoff?.directSubtitle;
    for (const s of found) if (subSrc.length < 24 && !subSrc.some(x => x.name === s.name && x.text === s.text)) subSrc.push(s);
    if (!manual) subSel = preferredIndex();
    fillSubSelect(); if (!manual) rebuildTrack();
  }
  async function loadSubFile() {
    if (!current()) return;
    const g = generation; ++subRevision;
    const f = await api.vpPickSub().catch(() => null);
    if (!f || g !== generation) return;
    attachSubtitle(f);
  }
  function attachSubtitle(f){
    selectEditorSubtitle();
    clearAnchors();
    const old = subSrc.findIndex(s => s.name === f.name && s.text === f.text);
    if (old >= 0) subSel = old;
    else { if(subSrc.length>=24){subSrc.shift();}subSrc.push({ name: f.name, ext: f.ext, text: f.text }); subSel = subSrc.length - 1; }
    fillSubSelect(); rebuildTrack();
  }
  function setDelay(d) { if(!Number.isFinite(d))return;++subRevision;clearSuggestion();subDelay = Math.max(-3600, Math.min(3600, Math.round(d * 1000) / 1000)); $('vpSubDelay').textContent = `${subDelay > 0 ? '+' : ''}${subDelay} s`; $('vpSubDelayExact').value=String(subDelay);rebuildTrack(); }
  function applySubStyle() {
    const s = get(K.subs, {}) || {};
    const size = Number($('vpSubSize').value) || 16, color = $('vpSubColor').value || '#ffffff';
    video.style.setProperty('--vp-sub-size', String(Math.round(size / 16 * 100)));
    video.style.setProperty('--vp-sub-color', color);
    put(K.subs, { ...s, fontSize: size, color });
  }

  /* ---------------- sound: the Suite's equaliser on the video ---------------- */
  function releaseVideoFxBranch(graph){
    clearTimeout(graph.releaseTimer);graph.releaseTimer=0;
    if(!graph.nodes)return;
    try{graph.src.disconnect(graph.nodes[0]);}catch{}
    for(const n of graph.nodes)try{n.disconnect();}catch{}
    graph.nodes=null;graph.filters=null;graph.bass=null;graph.presence=null;graph.balance=null;
  }
  function refreshFx() {
    const btn=$('vpFx');if(!fx||!btn)return;
    const graph=fx,ctx=graph.ctx;
    const cfg=WaveframeAudio.videoFxConfig(typeof engine==='undefined'?null:engine.state,btn.getAttribute('aria-pressed')==='true');
    const immediate=ctx.state!=='running';
    if(cfg.active){
      clearTimeout(graph.releaseTimer);graph.releaseTimer=0;
      if(!graph.nodes){
        try{
          const freqs=WaveframeAudio.EQ_FREQS;
          graph.filters=freqs.map((f,i)=>{const n=ctx.createBiquadFilter();n.type=i===0?'lowshelf':i===freqs.length-1?'highshelf':'peaking';n.frequency.value=f;n.Q.value=1;return n;});
          graph.bass=ctx.createBiquadFilter();graph.bass.type='lowshelf';graph.bass.frequency.value=100;
          graph.presence=ctx.createBiquadFilter();graph.presence.type='peaking';graph.presence.frequency.value=2800;graph.presence.Q.value=.85;
          graph.balance=ctx.createStereoPanner();
          graph.nodes=[...graph.filters,graph.bass,graph.presence,graph.balance];
          graph.src.connect(graph.nodes[0]);for(let i=1;i<graph.nodes.length;i++)graph.nodes[i-1].connect(graph.nodes[i]);graph.nodes.at(-1).connect(graph.wet);
        }catch{releaseVideoFxBranch(graph);graph.gate.select('dry',true);say(t('vp.fxFailed'));return;}
      }
      const at=ctx.currentTime,assign=(param,value)=>{param.cancelScheduledValues(at);if(immediate||graph.gate.target==='dry')param.setValueAtTime(value,at);else param.setTargetAtTime(value,at,.02);};
      graph.filters.forEach((f,i)=>assign(f.gain,cfg.eq[i]));assign(graph.bass.gain,cfg.bass);assign(graph.presence.gain,cfg.presence);assign(graph.balance.pan,cfg.balance);
      graph.gate.select('web',immediate);
    }else{
      graph.gate.select('dry',immediate);
      if(graph.nodes&&!graph.releaseTimer){
        if(immediate)releaseVideoFxBranch(graph);
        else graph.releaseTimer=setTimeout(()=>{if(fx===graph&&graph.gate.target==='dry'){graph.gate.select('dry',true);releaseVideoFxBranch(graph);}},80);
      }
    }
  }
  function syncVideoFxActivity(){
    if(!fx)return;const graph=fx,ctx=graph.ctx;
    if(video.paused||video.ended||handoff){if(ctx.state==='running')ctx.suspend().then(()=>{if(fx===graph)refreshFx();}).catch(()=>{});}
    else if(ctx.state==='suspended')ctx.resume().catch(()=>{});
  }
  async function toggleFx() {
    if (!current() || !video.getAttribute('src')) {say(t('vpm.openFirst'));return;}
    const btn = $('vpFx'), on = btn.getAttribute('aria-pressed') !== 'true';
    if (on && VP.isUrl(current())) { say(t('vp.fxLocalOnly')); return; }
    if (!fx) {
      if(!on)return;
      const expected=video,g=generation;
      if(fxClosing){await fxClosing;if(expected!==video||g!==generation||!current())return;if(fx)return;}
      let ctx;
      try{
        ctx=new AudioContext();const src=ctx.createMediaElementSource(video),dry=ctx.createGain(),wet=ctx.createGain();
        src.connect(dry);dry.connect(ctx.destination);wet.connect(ctx.destination);
        fx={ctx,src,dry,wet,gate:new OpsisDspRouting.RouteGate(ctx,{web:wet,dry},'dry'),nodes:null,releaseTimer:0};
      }catch{if(ctx)ctx.close().catch(()=>{});say(t('vp.fxFailed'));return;}
    }
    btn.setAttribute('aria-pressed',String(on));btn.classList.toggle('active',on);
    refreshFx();syncVideoFxActivity();
    say(on?(fx?.gate?.target==='web'?t('vpm.eqActive'):t('vpm.eqNeutral')):t('vpm.eqBypass'));
  }

  /* ---------------- saved playlists, recent ---------------- */
  function fillRecent() {
    const sel = $('vpRecent'); sel.textContent = '';
    const r = get(K.recent, []).filter(VP.playable);
    const o0 = document.createElement('option'); o0.value = ''; o0.textContent = r.length ? t('vp.choose') : t('vp.none'); sel.append(o0);
    for (const p of r) { const o = document.createElement('option'); o.value = p; o.textContent = VP.titleOf(p); o.title = p; sel.append(o); }
  }
  /* ---------------- repeat, frame step, A-B, snapshot, picture, info (2.3.1) ---------------- */
  let chapters=[],chapterGeneration=-1,chapterOwner=null;
  function clearChapters(){chapters=[];chapterGeneration=-1;chapterOwner=null;const sel=$('vpChapterSelect');sel.replaceChildren();sel.hidden=true;}
  function showChapters(rows,owner){
    chapters=rows;chapterGeneration=generation;chapterOwner=owner;const sel=$('vpChapterSelect');sel.replaceChildren();
    const placeholder=document.createElement('option');placeholder.value='';placeholder.setAttribute('data-i18n','vpm.chooseChapter');placeholder.textContent=t('vpm.chooseChapter');sel.append(placeholder);
    rows.forEach((c,i)=>{const o=document.createElement('option');o.value=String(i);o.textContent=owner?fmt(t('vpm.chapterN'),{n:i+1}):VP.clock(c.start*1000)+' · '+(c.title||fmt(t('vpm.chapterN'),{n:i+1}));sel.append(o);});
    sel.hidden=!rows.length;if(!rows.length)say(t('vpm.noChapters'));syncTimeline();
    window.dispatchEvent(new Event('waveframe:video-controls-changed'));
  }
  function syncChapterSelection(marker){
    if(chapterOwner!==marker||chapterGeneration!==generation)return;
    const count=marker.status?.chapterCount;
    if(count!==chapters.length){clearChapters();return;}
    if(!marker.dispatching&&!marker.commands.some(c=>c.name==='chapter'))$('vpChapterSelect').value=marker.status.chapter>=0?String(marker.status.chapter):'';
  }
  function sendNativePicture(){
    if(handoff?.engine!=='libvlc'||!handoff.session)return;
    const value=VP.packPictureAdjust(pic);
    if(value!==null)nativeCommand('picture-adjust',value);
  }
  function setNativeView(value){
    const marker=handoff,code=VP.nativeViewCode(value);
    if(marker?.engine!=='libvlc'||!marker.session||code===null)return false;
    if(!nativeCommand('picture-view',code))return false;
    marker.nativeView=value;return true;
  }
  function applyPicture() {
    const css = VP.pictureCss(pic, video.clientWidth, video.clientHeight);
    video.style.filter = css.filter; video.style.transform = css.transform;
    video.style.objectFit=['contain','cover','fill'].includes(pic.view)?pic.view:'contain';
  }
  function handlePlaybackEnd(marker=null) {
    if(marker&&handoff!==marker)return true;
    const mode=mixedMode;
    if(!stopAfter&&mode!=='file'){
      const mixed=advanceMixed('video',idx,1,mode);
      if(!mixed&&marker)parkNative(marker,true);
      return mixed===true||!!marker;
    }
    const decision=VP.playbackEndDecision(mode,idx,list.length,stopAfter);
    if(decision.consumeStopAfter){stopAfter=false;$('vpStopAfter').checked=false;}
    if(decision.action==='replay'){
      if(marker){if(!nativeCommand('play'))say(t('vpm.replayUnavailable'));}
      else{video.currentTime=0;void resumeChromium();}
      return false;
    }
    if(marker){parkNative(marker,true);return true;}
    return false;
  }
  function onEnded() {
    if(handoff)return;
    saveResume();
    handlePlaybackEnd();
  }
  function stepFrame(d) {
    if(handoff){if(d===1&&handoff.engine==='libvlc'&&handoff.session)nativeCommand('frame-next');else say(t('vpm.prevFrameUnavailable'));return;}
    if (!Number.isFinite(video.duration)) {say(t('vpm.frameUnavailable'));return;} video.pause(); seekTo(video.currentTime + d / 25);
  }
  function toggleAB() {
    ab = VP.abStep(ab, video.currentTime);
    if (ab.stage === 'a') say(fmt(t('vp.abA'), { time: VP.clock(ab.a * 1000) }));
    else if (ab.stage === 'loop') say(fmt(t('vp.abB'), { a: VP.clock(ab.a * 1000), b: VP.clock(ab.b * 1000) }));
    else say(t('vp.abOff'));
    syncTimeline();
  }
  const captureScope=()=>({source:current(),generation,occurrence:mixedVideoIds[idx],owner:handoff,element:video});
  const scopeCurrent=scope=>VP.samePlaybackScope(scope,captureScope());
  let snapshotBusy=false;
  async function snapshot(toClipboard=false) {
    if(snapshotBusy||!current())return;
    const scope=captureScope();
    if(handoff){
      const marker=handoff,source=scope.source;
      if(marker.engine!=='libvlc'||!marker.session)return;
      if(marker.dispatching||marker.viewportInFlight||marker.commands.length){say(t('vpm.playerBusy'));return;}
      snapshotBusy=true;marker.snapshotInFlight=true;
      try{
        const r=await api.vpNativeSnapshot(marker.session);
        // The native capture is complete; do not hold playback commands
        // while a user considers the save dialog or writes to the clipboard.
        marker.snapshotInFlight=false;if(handoff===marker)drainNativeCommands(marker);
        if(!scopeCurrent(scope))return;
        if(!r?.ok){say(fmt(t('vpm.snapshotFailed'),{x:r?.code||t('vpm.unavailable')}));return;}
        if(toClipboard===true){const ok=await api.vpCopyFrame(r.bytes);if(scopeCurrent(scope))say(ok?t('vpm.frameCopied'):t('vpm.clipboardUnavailable'));}
        else {const saved=await api.photoSave({format:'png',name:VP.titleOf(source),bytes:r.bytes});if(scopeCurrent(scope))say(saved?.ok?t('vp.snapSaved'):saved?.canceled?'':t('ph.saveFailed'));}
      }catch{if(scopeCurrent(scope))say(t('ph.saveFailed'));}
      finally{marker.snapshotInFlight=false;snapshotBusy=false;if(handoff===marker)drainNativeCommands(marker);}
      return;
    }
    if(!video.videoWidth||!video.videoHeight)return;
    if(video.videoWidth*video.videoHeight>(toClipboard===true?16000000:80000000)){say(t('vpm.frameTooLarge'));return;}
    snapshotBusy=true;const source=scope.source;let c;
    try {
      c = document.createElement('canvas'); c.width = video.videoWidth; c.height = video.videoHeight;
      c.getContext('2d').drawImage(video, 0, 0);
      const blob = await new Promise((res) => c.toBlob(res, 'image/png'));
      if(!blob||!scopeCurrent(scope))return;
      const bytes=await blob.arrayBuffer();if(!scopeCurrent(scope))return;
      if(toClipboard===true){const ok=await api.vpCopyFrame(bytes);if(scopeCurrent(scope))say(ok?t('vpm.frameCopied'):t('vpm.clipboardUnavailable'));return;}
      const r = await api.photoSave({ format: 'png', name: VP.titleOf(source), bytes });
      if(scopeCurrent(scope))say(r && r.ok ? t('vp.snapSaved') : r && r.canceled ? '' : t('ph.saveFailed'));
    } catch (_) { if(scopeCurrent(scope))say(t('ph.saveFailed')); }finally{if(c){c.width=0;c.height=0;}snapshotBusy=false;}
  }
  let fileInfoRevision=0;
  async function fileInfo() {
    const scope=captureScope(),request=++fileInfoRevision;
    const it=scope.source; if(!it)return;
    const p=VP.isUrl(it)?null:await api.vpProbe(it).catch(()=>null);
    if(request!==fileInfoRevision||!scopeCurrent(scope))return;
    const lines = [VP.titleOf(it), fmt(t('vpm.playbackEngine'),{x:playbackEngine || '—'})];
    if (video.videoWidth) lines.push(`${video.videoWidth}×${video.videoHeight} · ${VP.clock(video.duration * 1000)}`);
    if (p) {
      if (p.video) lines.push(`${p.video.codec} ${p.video.width}×${p.video.height}${p.video.fps ? ' · ' + p.video.fps + ' fps' : ''}`);
      for (const a of p.audio) lines.push(`${a.codec}${a.channels ? ' · ' + a.channels : ''}${a.lang ? ' · ' + a.lang : ''}`);
      for (const sb of p.subtitles) lines.push(`${sb.codec}${sb.lang ? ' · ' + sb.lang : ''}`);
    } else lines.push(t('vp.infoNone'));
    await showAlertDialog(t('vp.info'), lines.join('\n'));
  }
  // OS media commands reuse the same transport and native command queue.
  // A video parked for music releases ownership; a stopped native video
  // retains its own controls until another source explicitly takes over.
  function mediaState(){
    if(!built||!current())return null;
    if(parked)return parked.owner==='video'?{title:VP.titleOf(current()),source:current(),occurrenceId:mixedVideoIds[idx],playing:false,ready:false,parked:true}:null;
    if(!handoff&&!(session&&playbackEngine))return null;
    return {title:VP.titleOf(current()),source:current(),occurrenceId:mixedVideoIds[idx],playing:handoff?handoff.status?.playing===true:!video.paused&&!video.ended,ready:handoff?!!handoff.status:!!video.readyState};
  }
  let osMediaSignature='';
  function publishMediaState(){
    const next=JSON.stringify(mediaState());
    if(next===osMediaSignature)return;
    osMediaSignature=next;window.dispatchEvent(new Event('waveframe:video-media-state'));
  }
  function mediaProgress(){
    if(!mediaState())return null;
    if(parked)return {remaining:remainingTime,duration:0,position:parked.seconds,volume:video.volume*100,muted:video.muted};
    const s=handoff?.status;
    return handoff?{remaining:remainingTime,duration:(s?.durationMs||0)/1000,position:(s?.positionMs||0)/1000,volume:handoff.audioState?.volume,muted:handoff.audioState?.muted===true||handoff.audioState?.volume===0}:{remaining:remainingTime,duration:video.duration,position:video.currentTime,volume:video.volume*100,muted:video.muted};
  }
  function mediaCommand(action,value){
    const state=mediaState();if(!state)return false;
    if(action==='next'||action==='prev'){next(action==='next'?1:-1);return true;}
    if(action==='stop'){$('vpStop').click();return true;}
    if(action==='mute'){$('vpMute').click();return true;}
    if(action==='volume'&&Number.isInteger(value)&&value>=0&&value<=100){if(handoff){if(!nativeCommand('audio-level',value))return false;if(value>0)lastAudibleVolume=value/100;$('vpVolume').value=String(value);return true;}$('vpVolume').value=String(value);$('vpVolume').dispatchEvent(new Event('input'));$('vpVolume').dispatchEvent(new Event('change'));return true;}
    if(action==='seek'&&Number.isInteger(value)&&value>=0&&value<=1000){if(parked)return false;const p=mediaProgress();if(!p||!Number.isFinite(p.duration)||p.duration<=0)return false;if(handoff)return nativeCommand('seek',Math.round(p.duration*value))===true;seekTo(p.duration*value/1000);return true;}
    if(!['play','pause','playpause'].includes(action))return false;
    if(parked){if(action!=='pause')void playAt(idx);return true;}
    // External explicit play/pause must not toggle a stale status snapshot.
    if(handoff)return nativeCommand(action==='playpause'?'toggle':action)===true;
    if(action==='playpause'){$('vpPlay').click();return true;}
    if(!state.ready||!session||!playbackEngine)return false;
    if(action==='play'){if(video.paused||video.ended)void resumeChromium();}
    else if(!video.paused)session.pause().catch(()=>{});
    return true;
  }
  // transport: icon buttons like the music player; labels / tooltips come from the language files
  function syncTransport() {
    const playing = handoff?!!handoff.status?.playing:video && !video.paused && !video.ended, p = $('vpPlay');
    p.textContent = playing ? '⏸' : '▶';
    const lbl = playing ? t('vp.pause') : t('vp.play'); p.title = lbl; p.setAttribute('aria-label', lbl);
    const m = $('vpMute'), muted = handoff?!!handoff.audioState?.muted||handoff.audioState?.volume===0:video.muted || video.volume === 0;
    m.textContent = muted ? '🔇' : '🔊'; m.classList.toggle('active', muted);
    const ml = muted ? t('vp.unmute') : t('vp.mute'); m.title = ml; m.setAttribute('aria-label', ml); m.setAttribute('aria-pressed', String(muted));
    const full=handoff&&!handoff.embedded?handoff.status?.fullscreen===true:document.fullscreenElement===$('vpStage');
    $('vpFull').setAttribute('aria-pressed',String(full));$('vpFull').classList.toggle('active',full);
    syncBackendControls();syncTimeline();publishMediaState();window.syncFlyoutProgress?.();
  }
  let remainingTime=get('waveframe.video.remainingTime',false)===true;
  function syncTime() {
    const d = handoff?(handoff.status?.durationMs||0)/1000:video.duration, c = parked?parked.seconds:handoff?(handoff.status?.positionMs||0)/1000:video.currentTime || 0, finite = Number.isFinite(d) && d > 0;
    $('vpTime').textContent=VP.displayTime(c,d,remainingTime);
    $('vpSeek').disabled = !finite;
    if (!seeking) $('vpSeek').value = finite ? String(Math.round(c / d * 1000)) : '0';
    syncTimeline();window.syncFlyoutProgress?.();
  }
  let timelineSignature='',timelineChapterSignature='',timelineOwner=null;
  function timelineLabels(){return OpsisFeatureGuide.timelineUi(WaveframeBackup.readPreference(localStorage,'waveframe.lang','el'));}
  function timelineCanEdit(){return !!current()&&!parked&&!handoff&&!!video?.readyState&&Number.isFinite(video.duration)&&video.duration>0;}
  function syncTimeline(){
    const panel=$('vpTimeline');if(!panel)return;
    const l=timelineLabels(),d=parked?0:handoff?(handoff.status?.durationMs||0)/1000:video?.duration,c=handoff?(handoff.status?.positionMs||0)/1000:video?.currentTime;
    const model=VP.timelineModel(d,c,ab,chapterGeneration===generation&&!chapterOwner?chapters:[]);
    const edit=timelineCanEdit(),scope=current()?captureScope():null;
    const ownerChanged=scope===null?timelineOwner!==null:!VP.samePlaybackScope(timelineOwner,scope);
    const signature=JSON.stringify([ab.stage,ab.a,ab.b,edit]);
    if(ownerChanged||signature!==timelineSignature){
      timelineOwner=scope;timelineSignature=signature;
      $('vpTimelineA').value=edit&&ab.stage!=='off'?String(Math.round(ab.a*1000)/1000):'';
      $('vpTimelineB').value=edit&&ab.stage==='loop'?String(Math.round(ab.b*1000)/1000):'';
    }
    const title=$('vpTimelineTitle');if(title.textContent!==l.title)title.textContent=l.title;
    for(const id of ['A','B']){const n=$('vpTimelineNow'+id),label=l.current+' → '+id;n.setAttribute('aria-label',label);n.title=label;}
    for(const id of ['A','B','NowA','NowB','Clear'])$('vpTimeline'+id).disabled=!edit;
    const draft=edit?VP.timelineRange($('vpTimelineA').value,$('vpTimelineB').value,d):null;
    $('vpTimelineApply').disabled=!draft;
    if(!panel.open)return;
    $('vpTimelineTime').textContent=model?VP.displayTime(model.position,model.duration,false):'—';
    $('vpTimelinePlayed').style.width=(model?.percent||0)+'%';$('vpTimelineHead').style.left=(model?.percent||0)+'%';
    const range=$('vpTimelineRange');range.hidden=model?.a==null;range.style.left=(model?.a??0)+'%';range.style.width=(model?.b!=null?Math.max(0,model.b-model.a):0)+'%';
    const markers=model?.markers||[],markSignature=JSON.stringify(markers);
    if(markSignature!==timelineChapterSignature){timelineChapterSignature=markSignature;const target=$('vpTimelineChapters');target.replaceChildren();for(const m of markers){const tick=document.createElement('span');tick.style.left=m.percent+'%';target.append(tick);}}
    const status=!edit?(model?t('vpm.chromiumOnly'):t('vpm.frameUnavailable')):ab.stage==='loop'?fmt(t('vp.abB'),{a:VP.clock(ab.a*1000),b:VP.clock(ab.b*1000)}):l.hint;
    if($('vpTimelineStatus').textContent!==status)$('vpTimelineStatus').textContent=status;
  }
  let seeking = false,volumeGesture=false;
  function seekTo(value) {
    if(!Number.isFinite(value)||parked)return false;
    if(handoff){const ms=VP.playbackPositionMs(Math.max(0,value)*1000,handoff.status?.durationMs);return ms!==null&&nativeCommand('seek',ms)===true;}
    if(!Number.isFinite(video.duration)||video.duration<=0)return false;
    video.currentTime=Math.max(0,Math.min(video.duration,value));return true;
  }
  function iconLabels() {
    for (const [id, key] of [['vpPrev', 'vp.prev'], ['vpNext', 'vp.next'], ['vpStop', 'vp.stop'], ['vpSnap', 'vp.snapshot'], ['vpFull', 'vp.fullscreen']]) { const b = $(id); b.title = t(key); b.setAttribute('aria-label', t(key)); }
    $('vpSeek').setAttribute('aria-label', t('vp.seek')); $('vpVolume').setAttribute('aria-label', t('vp.volume'));
    if (video) syncTransport();
  }
  function aria() {
    iconLabels(); $('vpFramePrev').setAttribute('aria-label', t('vp.framePrev')); $('vpFramePrev').title = t('vp.framePrev'); $('vpFrameNext').setAttribute('aria-label', t('vp.frameNext')); $('vpFrameNext').title = t('vp.frameNext'); }

  // One volume path for slider, keyboard, middle-click and remote transport.
  function setVideoVolume(value) {
    if (!Number.isFinite(value)) return;
    if (video.volume > 0) lastAudibleVolume = video.volume;
    const next = Math.max(0, Math.min(1, value));
    video.volume = next;
    video.muted = next === 0;
    if (next > 0) lastAudibleVolume = next;
    $('vpVolume').value = String(Math.round(next * 100));
    syncTransport();
  }
  function toggleVideoMute() {
    if (video.muted || video.volume === 0) {
      setVideoVolume(video.volume > 0 ? video.volume : lastAudibleVolume);
    } else {
      lastAudibleVolume = video.volume;
      video.muted = true;
      $('vpVolume').value = '0';
      syncTransport();
    }
  }

  // One bounded local probe per playback generation; keep a dedicated
  // warning separate from transient transport/subtitle status.
  let audioNoticeInfo=null;
  function showAudioNotice(state,info=null){
    audioNoticeInfo=info;
    const notice=$('vpAudioNotice'),button=$('vpAudioTryNative');
    notice.dataset.state=state;
    notice.hidden=!['missing-decode','no-stream','unknown'].includes(state);
    const codecs=Array.isArray(info?.audio)?info.audio.map(a=>String(a.codec||'?')).slice(0,8).join(', '):'';
    $('vpAudioNoticeText').textContent=state==='missing-decode'?fmt(t('vpm.noDecodedAudio'),{x:codecs}):state==='no-stream'?t('vpm.noAudioStream'):state==='unknown'?t('vpm.audioUnconfirmed'):'';
    button.hidden=state!=='missing-decode'||!current()||VP.isUrl(current())||$('vpNative').hidden||!!handoff;
  }
  async function checkVideoAudio() {
    const g=generation,el=video,p=current(),decoded=el.webkitAudioDecodedByteCount;
    if(!p||handoff||parked)return;
    if(Number.isFinite(decoded)&&decoded>0){if(!$('vpAudioNotice').hidden)showAudioNotice('decoded');return;}
    if(el.paused||el.muted||el.volume===0||el.currentTime<2||decoded!==0||audioProbeEpoch===g)return;
    audioProbeEpoch=g;
    const info=VP.isUrl(p)?null:await api.vpProbe(p).catch(()=>null);
    if(g!==generation||el!==video||handoff||parked)return;
    // A short file may finish while FFmpeg is probing. Preserve its diagnosis,
    // but never start a fallback for a paused/ended or muted source.
    const state=VP.audioDecodeState(el.webkitAudioDecodedByteCount,info);
    showAudioNotice(state,info);
    if(state==='missing-decode'&&autoNativeSuppressedEpoch!==g&&!el.paused&&!el.ended&&!el.muted&&el.volume>0&&$('vpNativeFallback').checked&&!$('vpNative').hidden)await nativeHandoff('libvlc',p,g);
  }
  async function toggleVideoFullscreen() {
    const stage=$('vpStage');
    if(handoff&&!handoff.embedded){if(handoff.engine==='libvlc'&&handoff.session)nativeCommand('fullscreen-toggle');else say(t('vpm.fullscreenNative'));return;}
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else await stage.requestFullscreen();
    }catch(error){say(fmt(t('vpm.fullscreenFailed'),{x:error?.name||t('vpm.unavailable')}));}
  }
  const chromiumOnlyControls=['vpBright','vpContrast','vpSat','vpRot','vpFlipH','vpFlipV','vpPicReset','vpCopyFrame','vpViewMode','vpZoom','vpPip','vpFx','vpFramePrev','vpFrameNext','vpAB','vpABExport','vpSnap'];
  function syncNativeTracks(marker,force=false){
    const select=$('vpNativeAudioTrack'),group=$('vpNativeTracks'),status=$('vpNativeTrackStatus');
    const active=!!marker?.session&&marker.engine==='libvlc';
    group.hidden=!active;
    if(!active){select.replaceChildren();select.disabled=true;delete select.dataset.signature;status.textContent='';return;}
    const rows=marker.status?.audioTracks||[];
    const signature=JSON.stringify(rows);
    if(select.dataset.signature!==signature){
      select.replaceChildren();
      for(const row of rows){const option=document.createElement('option');option.value=String(row.id);option.textContent=row.name;select.append(option);}
      select.dataset.signature=signature;
    }
    select.disabled=rows.length<2||!!marker.audioTrackRequest||!!marker.audioTrackConfirm||!!marker.restoreAudioTrack;
    if(force||(!marker.dispatching&&!marker.commands.some(c=>c.name==='audio-track'))){
      const selected=marker.status?.audioTrack;
      select.value=Number.isInteger(selected)?String(selected):'';
    }
    if(!rows.length)status.textContent=t('vpm.noAudioTracks');
    else if(marker.status?.audioTracksTruncated&&!status.textContent)status.textContent=t('vpm.tracks16');
  }
  function syncNativeSubtitleTracks(marker,force=false){
    const select=$('vpNativeSubtitleTrack'),group=$('vpNativeSubtitleGroup'),status=$('vpNativeSubtitleStatus');
    const active=!!marker?.session&&marker.engine==='libvlc';group.hidden=!active;
    if(!active){select.replaceChildren();select.disabled=true;delete select.dataset.signature;status.textContent='';return;}
    const rows=marker.status?.subtitleTracks||[],signature=JSON.stringify(rows);
    if(select.dataset.signature!==signature){
      select.replaceChildren();const off=document.createElement('option');off.value='-1';off.textContent=t('vp.subOff');select.append(off);
      for(const row of rows){const o=document.createElement('option');o.value=String(row.id);o.textContent=row.name;select.append(o);}
      select.dataset.signature=signature;
    }
    select.disabled=!rows.length||!!marker.directSubtitleRequest||!!marker.directSubtitleConfirm||!!marker.restoreSubtitle;
    if(force||(!marker.dispatching&&!marker.commands.some(c=>c.name==='subtitle-track')))select.value=Number.isInteger(marker.status?.subtitleTrack)?String(marker.status.subtitleTrack):'';
    $('vpNativeSubtitleText').disabled=!!marker.directSubtitleRequest||!!marker.directSubtitleConfirm||!!marker.restoreSubtitle||!marker.directSubtitle||!subSrc[subSel];
    if(marker.status?.subtitleTracksTruncated&&!status.textContent)status.textContent=t('vp.nativeSubTruncated');
  }
  function syncBackendControls(){
    const native=!!handoff,notice=$('vpBackendNotice');
    const unsupportedSub=['vpSubSize','vpSubColor','vpSubSecond'];
    for(const id of unsupportedSub){$(id).disabled=native;$(id).title=native?t('vpm.chromiumSubStyle'):'';}
    for(const id of chromiumOnlyControls){
      const control=$(id);if(!control)continue;
      const unsupported=native&&!(handoff.engine==='libvlc'&&handoff.session&&['vpBright','vpContrast','vpSat','vpPicReset','vpSnap','vpCopyFrame','vpFrameNext','vpViewMode'].includes(id));
      control.disabled=unsupported;
      if(unsupported){if(!control.hasAttribute('data-native-title'))control.setAttribute('data-native-title',control.title||'');control.title=t('vpm.chromiumOnly');}
      else if(control.hasAttribute('data-native-title')){control.title=control.getAttribute('data-native-title');control.removeAttribute('data-native-title');}
    }
    const nativeView=!!handoff?.session&&handoff.engine==='libvlc',view=$('vpViewMode');
    for(const o of view.querySelectorAll('[data-native-view]'))o.hidden=o.disabled=!nativeView;
    for(const o of view.querySelectorAll('[data-chromium-view]'))o.hidden=o.disabled=!!handoff;
    const wanted=nativeView?(handoff.nativeView||'contain'):(pic.view||'contain');
    if(view.value!==wanted)view.value=wanted;
    const deint=$('vpDeinterlace'),deintGroup=$('vpDeinterlaceGroup');
    deintGroup.hidden=!nativeView;deint.disabled=!nativeView;
    if(!nativeView){deint.value='0';$('vpDeinterlaceStatus').textContent='';}
    else if(!handoff.dispatching&&!handoff.commands.some(c=>c.name==='deinterlace'))deint.value=String(handoff.deinterlaceRequested??0);
    syncNativeTracks(handoff);syncNativeSubtitleTracks(handoff);
    const audioSync=$('vpAudioSync'),enabled=!!handoff?.session&&handoff.engine==='libvlc';
    audioSync.hidden=!enabled;
    const selectedAudio=enabled&&Number.isInteger(handoff.status?.audioTrack)&&handoff.status.audioTrack>=0;
    $('vpAudioDelay').disabled=!selectedAudio;$('vpAudioDelayReset').disabled=!selectedAudio;
    if(!enabled){$('vpAudioDelay').value='0';$('vpAudioDelayStatus').textContent='';}
    notice.hidden=!native;
    if(native)$('vpAudioTryNative').hidden=true;
    if(native)notice.textContent=fmt(t('vpm.nativeNotice'),{x:handoff.engine||'…'});
  }
  function bindVideoEvents() {
    eventController = new AbortController();
    const on = (name, handler) => video.addEventListener(name, handler, { signal: eventController.signal });
    on('volumechange', () => { $('vpVolume').value = String(Math.round((video.muted ? 0 : video.volume) * 100)); syncTransport(); });
    on('timeupdate', () => {syncTime();void checkVideoAudio();}); on('durationchange', syncTime);
    for (const ev of ['play', 'pause', 'ended', 'emptied']) on(ev,()=>{syncTransport();syncResumeTimer();syncVideoFxActivity();});
    on('click', () => { if(parked){playAt(idx);return;}if (video.paused) void resumeChromium(); else video.pause(); });
    on('dblclick', () => $('vpFull').click());
    on('auxclick', e=>{if(e.button!==1||!current()||parked||handoff)return;e.preventDefault();toggleVideoMute();});
    on('error', () => {say(t('vp.cantPlay'));if(playbackEngine)scheduleStreamRetry();});
    on('ended', onEnded);
    on('timeupdate', () => { if (ab.stage === 'loop' && video.currentTime >= ab.b) video.currentTime = ab.a; });
    on('pause', saveResume);
    on('play', () => window.dispatchEvent(new CustomEvent('waveframe:video-playing')));
    on('loadedmetadata', () => {
      ab = { stage: 'off', a: 0, b: 0 };syncTimeline();
      const it = current(); if (!it || !video.getAttribute('src')) return;
      resumePath = it;
      const pos = get(K.resume, {})[it];
      if (Number.isFinite(video.duration) && pos > 0 && pos / 1000 < video.duration - 10) { seekTo(pos / 1000); say(fmt(t('vp.resumed'), { time: VP.clock(pos) })); }
    });
  }
  function replaceVideo() {
    const old = video, volume = old.volume, muted = old.muted;
    showAudioNotice('idle');volumeGesture=false;
    if (eventController) eventController.abort();
    old.pause(); old.removeAttribute('src'); old.load(); $('vpFrame').classList.remove('has-media');
    if (fx) { releaseVideoFxBranch(fx);const closing=fx.ctx.close().catch(()=>{});fxClosing=closing;closing.finally(()=>{if(fxClosing===closing)fxClosing=null;});fx=null; }
    const fresh = old.cloneNode(false);
    fresh.removeAttribute('crossorigin');
    old.replaceWith(fresh); video = fresh; nativeSubtitleTrack = null; secondSubtitleTrack = null;
    video.volume = volume; video.muted = muted;
    $('vpFx').setAttribute('aria-pressed','false'); $('vpFx').classList.remove('active');
    bindVideoEvents(); applyPicture(); applySubStyle(); syncTime(); syncTransport();syncResumeTimer();
  }

  /* ---------------- build ---------------- */
  function build() {
    if (built) return; built = true;
    video = $('vpVideo');
    bindVideoEvents();
    for (const s of VP.SPEEDS) { const o = document.createElement('option'); o.value = String(s); o.textContent = `${s}×`; $('vpSpeed').append(o); }
    $('vpSpeed').value = String(get(K.speed, 1)); if (!$('vpSpeed').value) $('vpSpeed').value = '1';
    const subs = get(K.subs, {});
    $('vpSubPreferredLanguage').value=VP.subtitleLanguages(subs.languages)[0]||'el';
    if (subs.fontSize) $('vpSubSize').value = String(subs.fontSize);
    if (subs.color) $('vpSubColor').value = subs.color;
    applySubStyle();
    list = initialVideoSources();
    renderList(); fillRecent(); fillSubSelect();

    $('vpCloseMedia').addEventListener('click',closeMedia);
    $('vpReconnect').addEventListener('change',()=>{cancelStreamRetry();});
    $('vpReveal').addEventListener('click',async()=>{if(current()&&!await api.vpReveal(current()).catch(()=>false))say(t('vpm.fileUnavailable'));});
    $('vpCopyPath').addEventListener('click',async()=>{if(current()&&await api.vpCopyPath(current()).catch(()=>false))say(t('vpm.copied'));});
    $('vpChapters').addEventListener('click',async()=>{
      const path=current(),g=generation,btn=$('vpChapters'),owner=handoff;if(!path||VP.isUrl(path)||btn.disabled)return;
      const count=owner?.status?.chapterCount;
      if(owner?.engine==='libvlc'&&owner.session&&Number.isInteger(count)&&count>0&&count<=256){
        showChapters(Array.from({length:count},()=>({})),owner);syncChapterSelection(owner);return;
      }
      btn.disabled=true;
      try{
        const result=await api.vpChapters(path);
        if(g!==generation||path!==current()||owner!==handoff)return;
        if(!result?.ok){say(t('vpm.chaptersUnavailable'));return;}
        showChapters(result.chapters,null);
      }catch{say(t('vpm.chapterProbeFailed'));}finally{btn.disabled=false;window.dispatchEvent(new Event('waveframe:video-controls-changed'));}
    });
    $('vpChapterSelect').addEventListener('change',()=>{
      const sel=$('vpChapterSelect');if(sel.value===''||chapterGeneration!==generation||parked)return;
      const i=Number(sel.value),c=chapters[i];if(!c)return;
      if(chapterOwner){if(chapterOwner===handoff&&chapterOwner.session&&nativeCommand('chapter',i))say(t('vpm.chapterRequested'));return;}
      const duration=handoff?Number(handoff.status?.durationMs)/1000:video.duration;
      if(!Number.isFinite(duration)||c.start>duration)return;
      if(handoff)nativeCommand('seek',Math.round(c.start*1000));else seekTo(c.start);
    });
    $('vpPrev').addEventListener('click', () => next(-1));
    $('vpNext').addEventListener('click', () => next(1));
    $('vpPlay').addEventListener('click', () => { if(handoff){nativeCommand('toggle');return;} if (!current() && list.length) playAt(0); else if (session && playbackEngine) { if(video.paused)void resumeChromium();else session.pause().catch(()=>{}); } else if(current())playAt(idx); });
    $('vpStop').addEventListener('click', () => { cancelStreamRetry(); if(handoff){parkNative(handoff,true);return;} if(parked){parked.seconds=0;syncTime();syncTransport();return;} if(cancelPendingStart())return; video.pause(); seekTo(0); syncTime(); syncTransport(); });
    $('vpMute').addEventListener('click', () => { if(handoff){nativeCommand('audio-toggle',Math.max(1,Math.round(lastAudibleVolume*100)));return;} toggleVideoMute(); });
    const volumeSlider=$('vpVolume');
    volumeSlider.addEventListener('pointerdown',()=>{volumeGesture=true;});
    for(const ev of ['pointerup','pointercancel','lostpointercapture','blur'])volumeSlider.addEventListener(ev,()=>{volumeGesture=false;});
    volumeSlider.addEventListener('input', () => { if(handoff)return; setVideoVolume(Number(volumeSlider.value) / 100); });

    $('vpVolume').addEventListener('change',()=>{if(handoff){const value=Number($('vpVolume').value);if(value>0)lastAudibleVolume=value/100;nativeCommand('audio-level',value);}});
    $('vpSeek').addEventListener('input', () => { seeking = true;if(handoff)return; seekTo(Number($('vpSeek').value) / 1000 * video.duration); });
    $('vpSeek').addEventListener('change', () => { if(handoff)nativeCommand('seek',Math.round(Number($('vpSeek').value)/1000*(handoff.status?.durationMs||0)));seeking = false; });




    $('vpTime').addEventListener('click',()=>{remainingTime=!remainingTime;put('waveframe.video.remainingTime',remainingTime);syncTime();});
    $('vpGoTime').addEventListener('click',async()=>{
      const p=current(),g=generation,marker=handoff;
      if(!p||parked)return;
      const duration=marker?Number(marker.status?.durationMs)/1000:video.duration;
      if(!Number.isFinite(duration)||duration<=0){say(t('vpm.seekUnavailable'));return;}
      const value=await showInputDialog(t('vpm.timePrompt'));
      if(value==null||generation!==g||current()!==p||handoff!==marker)return;
      const seconds=VP.parseSeekTime(value);
      if(seconds===null||seconds>duration){say(t('vpm.invalidTime'));return;}
      if(marker)nativeCommand('seek',Math.round(seconds*1000));else seekTo(seconds);
    });
    $('vpPlaybackStats').addEventListener('click',async()=>{
      const lines=['Backend: '+(playbackEngine||'—')];
      if(handoff){
        const s=handoff.status?.playbackStats;
        if(s)lines.push(fmt(t('vpm.decodedVideo'),{x:s.decodedVideo}),fmt(t('vpm.displayedFrames'),{x:s.displayedPictures}),fmt(t('vpm.lostFrames'),{x:s.lostPictures}),fmt(t('vpm.decodedAudio'),{x:s.decodedAudio}),fmt(t('vpm.playedBuffers'),{x:s.playedAudioBuffers}),fmt(t('vpm.lostBuffers'),{x:s.lostAudioBuffers}),t('vpm.buffersNote'),t('vpm.pausedNote'));
        else lines.push(t('vpm.countersUnavailable'));
      }
      else if(video.getAttribute('src')&&typeof video.getVideoPlaybackQuality==='function'){
        const q=video.getVideoPlaybackQuality();lines.push(fmt(t('vpm.frameCounter'),{x:q.totalVideoFrames}),fmt(t('vpm.droppedFrames'),{x:q.droppedVideoFrames}),fmt(t('vpm.resolution'),{x:video.videoWidth+' × '+video.videoHeight}),fmt(t('vpm.audioBytes'),{x:video.webkitAudioDecodedByteCount??t('vpm.unavailable')}),fmt(t('vpm.volumeLine'),{x:Math.round(video.volume*100)+'%'}),fmt(t('vpm.mutedLine'),{x:video.muted?t('vpm.yes'):t('vpm.no')}),fmt(t('vpm.fxContext'),{x:fx?.ctx?.state||'direct'}));
      }else lines.push(t('vpm.noActiveVideo'));
      await showAlertDialog(t('vpm.statsTitle'),lines.join('\n'));
    });
    $('vpSpeed').addEventListener('change', () => { if(handoff){nativeCommand('rate',Number($('vpSpeed').value)||1);return;} video.playbackRate = Number($('vpSpeed').value) || 1; put(K.speed, video.playbackRate); });
    $('vpFx').addEventListener('click', toggleFx);
    $('vpNativeAudioTrack').addEventListener('change',()=>{
      const marker=handoff,raw=$('vpNativeAudioTrack').value,id=Number(raw);
      if(!raw||marker?.engine!=='libvlc'||!marker.status?.audioTracks?.some(t=>t.id===id))return;
      if(!marker.restoreAudioTrack)requestNativeAudioTrack(marker,id);
    });
    function requestAudioDelay(value){
      if(handoff?.engine!=='libvlc'||!handoff.session||!Number.isInteger(handoff.status?.audioTrack)||handoff.status.audioTrack<0)return;
      if(value===''||!Number.isInteger(Number(value))||Math.abs(Number(value))>10000){
        $('vpAudioDelayStatus').textContent=t('vpm.invalidDelay');
        $('vpAudioDelay').value=String(handoff.status?.audioDelayMs??0);return;
      }
      if(nativeCommand('audio-delay',Number(value)))$('vpAudioDelayStatus').textContent='…';
    }
    $('vpAudioDelay').addEventListener('change',()=>requestAudioDelay($('vpAudioDelay').value));
    $('vpAudioDelayReset').addEventListener('click',()=>{$('vpAudioDelay').value='0';requestAudioDelay(0);});
    $('vpAudioStatus').addEventListener('click',async()=>{
      const p=current(),g=generation,el=video;
      const lines=[fmt(t('vpm.backend'),{x:playbackEngine||'—'})];
      if(handoff){const s=handoff.status;lines.push(fmt(t('vpm.nativeVolume'),{x:s?.volume??'—'}),fmt(t('vpm.nativeMuted'),{x:s?.muted==null?'—':s.muted?t('vpm.yes'):t('vpm.no')}),fmt(t('vpm.initialState'),{x:s?.initialAudioState||'—'}),fmt(t('vpm.outputNotVerified'),{x:handoff.audioOutputRequested||'auto'}));}
      else {lines.push(fmt(t('vpm.volumeLine'),{x:Math.round(el.volume*100)+'%'}),fmt(t('vpm.mutedLine'),{x:el.muted?t('vpm.yes'):t('vpm.no')}),fmt(t('vpm.audioBytes'),{x:el.webkitAudioDecodedByteCount??t('vpm.unavailable')}),fmt(t('vpm.fxRoute'),{x:fx?.gate?.target||'direct'}),'AudioContext: '+(fx?.ctx?.state||'direct'));}
      if(p&&!VP.isUrl(p)){const info=await api.vpProbe(p).catch(()=>null);if(g!==generation||el!==video)return;lines.push(fmt(t('vpm.audioStreams'),{x:Array.isArray(info?.audio)?info.audio.map(a=>a.codec+(a.channels?' / '+a.channels+' ch':'')).join(', ')||'—':'—'}));}
      const endpoints=await api.audioEndpoints().catch(()=>null);if(g!==generation||el!==video)return;
      if(endpoints&&Array.isArray(endpoints.rows)){
        const active=endpoints.rows.filter(row=>row.state===1);
        lines.push(fmt(t('vpm.activeOutputs'),{n:active.length}));
        for(const row of active.slice(0,8))lines.push(row.name+(row.multimedia?' — '+t('vpm.defaultOutput'):''));
        if(endpoints.rolesKnown?.[1]&&!active.some(row=>row.multimedia))lines.push(t('vpm.noDefaultOutput'));
        if(endpoints.partial)lines.push(t('vpm.partialInventory'));
      }else lines.push(t('vpm.outputsUnavailable'));
      lines.push(t('vpm.decoderNote'));
      await showAlertDialog(t('vpm.audioStatusTitle'),lines.join('\n'));
    });
    $('vpFull').addEventListener('click', toggleVideoFullscreen);
    document.addEventListener('fullscreenchange',()=>{const active=document.fullscreenElement===$('vpStage');$('vpFull').setAttribute('aria-pressed',String(active));$('vpFull').classList.toggle('active',active);applyPicture();});
    $('vpNativeSubtitleTrack').addEventListener('change',()=>{
      const marker=handoff,raw=$('vpNativeSubtitleTrack').value,id=Number(raw);
      if(!raw||marker?.engine!=='libvlc'||(id!==-1&&!marker.status?.subtitleTracks?.some(t=>t.id===id)))return;
      requestDirectSubtitle(marker,id);
    });
    $('vpNativeSubtitleText').addEventListener('click',()=>{
      const marker=handoff;if(!marker?.directSubtitle||!subSrc[subSel])return;
      selectEditorSubtitle();syncNativeSubtitle();syncNativeSubtitleTracks(marker);
    });
    $('vpSubSecond').addEventListener('change', () => { secondSubtitle = subSrc[Number($('vpSubSecond').value)] || null; rebuildTrack(); });
    $('vpSubTrack').addEventListener('change', () => { clearAnchors();++subRevision; subSel = Number($('vpSubTrack').value);selectEditorSubtitle(); rebuildTrack(); });
    $('vpSubLoad').addEventListener('click', loadSubFile);
    $('vpSubPreferredLanguage').addEventListener('change',()=>{const lang=$('vpSubPreferredLanguage').value;put(K.subs,{...get(K.subs,{}),languages:VP.subtitleLanguages([lang,'el','en'])});});
    let searchGeneration=0,resultsProvider=null;
    $('vpSubProvider').addEventListener('change',()=>{
      ++searchGeneration;resultsProvider=null;
      for(const id of ['vpSubKey','vpSubUser','vpSubPassword','vpSubBothKey'])$(id).value='';
      $('vpSubBothKeyRow').hidden=$('vpSubProvider').value!=='both';
      $('vpSubBatchStart').disabled=$('vpSubProvider').value==='both';
      $('vpSubResults').textContent='';$('vpSubDownload').disabled=true;
      const subdl=$('vpSubProvider').value==='subdl';
      $('vpSubUser').disabled=subdl;$('vpSubPassword').disabled=subdl;$('vpSubHash').disabled=subdl;
    });
    let batchPoll=null,batchBusy=false,batchEpoch=0,batchPolling=false;
    const batchStatus=$('vpSubBatchStatus'),batchResults=$('vpSubBatchResults');
    function showBatch(state){
      if(!state)return;
      const selected=batchResults.value;batchResults.textContent='';
      for(const row of state.rows||[]){
        const o=document.createElement('option');o.value=row.file;o.textContent=row.status+' — '+VP.titleOf(row.file)+(row.count?' · '+row.count+' matches':'')+(row.name?' · '+row.name:'');batchResults.append(o);
      }
      if(Array.from(batchResults.options).some(o=>o.value===selected))batchResults.value=selected;
      $('vpSubBatchOpen').disabled=!batchResults.options.length||batchBusy;
      batchStatus.textContent=(state.done??state.rows?.length??0)+' / '+state.total+(state.running?' · '+t('vpm.searching'):'')+(state.stopped?' · '+state.stopped:'')+(Number.isInteger(state.offset)?' · '+fmt(t('vpm.items'),{a:state.offset+1,b:state.offset+state.total,n:state.seasonTotal}):'')+(state.nextOffset!=null?' · '+fmt(t('vpm.nextStarts'),{n:state.nextOffset+1}):'');
    }
    const batchVisible=()=>!document.hidden&&$('tab-subtitles').classList.contains('active');
    function syncBatchPolling(){
      clearTimeout(batchPoll);batchPoll=null;
      if(!batchBusy||batchPolling||!batchVisible())return;
      const epoch=batchEpoch;
      batchPoll=setTimeout(async()=>{
        batchPoll=null;if(!batchBusy||epoch!==batchEpoch||!batchVisible())return;
        batchPolling=true;
        try{const state=await api.vpSubBatchStatus();if(batchBusy&&epoch===batchEpoch&&batchVisible())showBatch(state);}
        catch{}finally{batchPolling=false;syncBatchPolling();}
      },750);
    }
    window.addEventListener('waveframe:tab-selected',syncBatchPolling);
    document.addEventListener('visibilitychange',syncBatchPolling);
    $('vpSubBatchStart').addEventListener('click',async()=>{
      const anchor=current();
      if(batchBusy||$('vpSubProvider').value==='both'||!anchor||VP.isUrl(anchor)||VP.releaseInfo(anchor).season===null){batchStatus.textContent=t('vpm.selectEpisode');return;}
      batchBusy=true;const epoch=++batchEpoch;
      for(const id of ['vpSubBatchStart','vpSubSearch','vpSubDownload','vpSubDisconnect','vpSubProvider','vpSubBatchOpen'])$(id).disabled=true;
      $('vpSubBatchCancel').disabled=false;
      ++searchGeneration;resultsProvider=null;$('vpSubResults').textContent='';
      batchResults.textContent='';batchStatus.textContent=t('vpm.preparing');
      const req={anchor,offset:Number($('vpSubBatchOffset').value)-1,videos:list.filter(p=>!VP.isUrl(p)&&VP.kindOf(p)==='video'),provider:$('vpSubProvider').value,apiKey:$('vpSubKey').value,username:$('vpSubUser').value,password:$('vpSubPassword').value,hashEnabled:$('vpSubHash').checked&&!$('vpSubHash').disabled,autoSave:$('vpSubBatchAuto').checked};
      for(const id of ['vpSubKey','vpSubUser','vpSubPassword'])$(id).value='';
      syncBatchPolling();
      try{const res=await api.vpSubBatchStart(req);if(res?.ok){showBatch(res);if(res.nextOffset!=null)$('vpSubBatchOffset').value=String(res.nextOffset+1);}else batchStatus.textContent=res?.code||t('vpm.batchFailed');}
      catch{batchStatus.textContent=t('vpm.batchFailed');}
      finally{++batchEpoch;clearTimeout(batchPoll);batchPoll=null;batchBusy=false;
        for(const id of ['vpSubBatchStart','vpSubSearch','vpSubDisconnect','vpSubProvider'])$(id).disabled=false;
        $('vpSubBatchCancel').disabled=true;$('vpSubBatchOpen').disabled=!batchResults.options.length;
      }
    });
    $('vpSubBatchCancel').addEventListener('click',async()=>{if(await api.vpSubBatchCancel().catch(()=>false))batchStatus.textContent=t('vpm.cancelRequested');});
    $('vpSubBatchOpen').addEventListener('click',()=>{
      const file=batchResults.value,i=list.findIndex(p=>p===file||p.toLowerCase()===file.toLowerCase());
      if(i<0){batchStatus.textContent=t('vpm.rescan');return;}
      playAt(i);
    });
    let embeddedGeneration=0;
    $('vpSubEmbeddedList').addEventListener('click',async()=>{
      const p=current(),g=generation,n=++embeddedGeneration,sel=$('vpSubEmbeddedTracks'),status=$('vpSubEmbeddedStatus');
      sel.textContent='';$('vpSubEmbeddedExtract').disabled=true;
      if(!p||!VP.embeddedSubtitleContainer(p)){status.textContent='MKV / WebM / MP4 / M4V / MOV';return;}
      $('vpSubEmbeddedList').disabled=true;
      try{const res=await api.vpSubEmbeddedList(p);if(g!==generation||n!==embeddedGeneration)return;
        if(!res?.ok){status.textContent=res?.code||t('vpm.probeFailed');return;}
        for(const track of res.tracks){const o=document.createElement('option');o.value=String(track.index);o.textContent=track.index+' · '+(track.language||'und')+' · '+track.codec+(track.title?' · '+track.title:'')+(track.default?' · '+t('vpm.flagDefault'):'')+(track.forced?' · '+t('vpm.flagForced'):'')+(track.hearingImpaired?' · SDH':'')+(track.extractable?'':' · '+t('vpm.flagImage'));o.disabled=!track.extractable;sel.append(o);}
        const preferred=res.tracks.find(t=>t.extractable&&t.default)||res.tracks.find(t=>t.extractable);
        const first=preferred?Array.from(sel.options).find(o=>o.value===String(preferred.index)):null;if(first)sel.value=first.value;
        $('vpSubEmbeddedExtract').disabled=!first;status.textContent=fmt(t('vpm.subTracks'),{n:res.tracks.length});
      }catch{if(g===generation)status.textContent=t('vpm.probeFailed');}finally{$('vpSubEmbeddedList').disabled=false;}
    });
    $('vpSubEmbeddedExtract').addEventListener('click',async()=>{
      const p=current(),g=generation,rev=++subRevision,sel=$('vpSubEmbeddedTracks'),status=$('vpSubEmbeddedStatus');
      if(!p||!sel.value||sel.selectedOptions[0]?.disabled||(handoff&&handoff.engine!=='libvlc'))return;
      $('vpSubEmbeddedExtract').disabled=true;
      try{const res=await api.vpSubEmbeddedExtract(p,Number(sel.value),$('vpSubSaveBeside').checked);if(g!==generation||rev!==subRevision)return;
        if(!res?.ok){status.textContent=res?.code||t('vpm.extractFailed');return;}
        attachSubtitle(res.subtitle);status.textContent=t('vpm.extracted')+(res.saved?.ok?' · '+res.saved.name:res.saved?' · '+res.saved.code:'');
      }catch{if(g===generation)status.textContent=t('vpm.extractFailed');}finally{if(g===generation)$('vpSubEmbeddedExtract').disabled=!sel.value||!!sel.selectedOptions[0]?.disabled;}
    });
    const onlineStatus=t=>{$('vpSubOnlineStatus').textContent=t;};
    $('vpSubAudit').addEventListener('click',async()=>{
      const snapshot=list.filter(p=>!VP.isUrl(p)&&VP.kindOf(p)==='video'),results=$('vpSubAuditResults'),status=$('vpSubAuditStatus');
      results.textContent='';$('vpSubAuditOpen').disabled=true;$('vpSubAudit').disabled=true;
      status.textContent=t('vpm.checking');
      try{
        const embedded=$('vpSubAuditEmbedded').checked,result=await api.vpSubAudit(snapshot,embedded);
        if(!result?.ok){status.textContent=t('vpm.auditUnavailable');return;}
        const counts={greek:0,'embedded-greek':0,missing:0,'other-language':0,unknown:0,'not-approved':0,incomplete:0};
        const labels={missing:t('vpm.labelMissing'),'other-language':t('vpm.labelOther'),unknown:t('vpm.labelUnknown'),'not-approved':t('vpm.labelNotApproved'),incomplete:t('vpm.labelIncomplete')};
        for(const row of result.rows){
          counts[row.status]=(counts[row.status]||0)+1;
          if(row.status==='greek'||row.status==='embedded-greek')continue;
          const o=document.createElement('option');o.value=row.path;o.textContent=(labels[row.status]||row.status)+' — '+VP.titleOf(row.path);results.append(o);
        }
        $('vpSubAuditOpen').disabled=!results.options.length;
        status.textContent=fmt(t('vpm.auditSummary'),{a:counts.greek,b:counts['embedded-greek'],c:counts.missing+counts['other-language'],d:counts.unknown,e:counts['not-approved']+counts.incomplete})+(result.truncated?' · '+t('vpm.first200'):'')+(embedded&&!result.probeAvailable?' · '+t('vpm.noFfprobe'):'')+' — '+t('vpm.auditNote');
      }catch{status.textContent=t('vpm.auditFailed');}finally{$('vpSubAudit').disabled=false;}
    });
    $('vpSubAuditOpen').addEventListener('click',()=>{
      const p=$('vpSubAuditResults').value,i=list.indexOf(p);
      if(i<0){$('vpSubAuditStatus').textContent=t('vpm.rescan');return;}
      playAt(i);
    });
    $('vpSubSaveBeside').checked=get('waveframe.video.subSaveBeside',true)!==false;
    $('vpSubSaveBeside').addEventListener('change',()=>put('waveframe.video.subSaveBeside',$('vpSubSaveBeside').checked));
    function providerStatus(result){const code=result?.code||'unavailable';return ['provider-blocked','provider-cooldown','quota','rate-limited'].includes(code)?t('vpm.providerPaused')+(result?.retryAfter?(' · '+result.retryAfter+' s'):'')+' — '+t('vpm.useBrowser'):code;}
    for(const [button,site] of [['vpSubs4Series','subs4series'],['vpSubs4Free','subs4free']]){
      $(button).addEventListener('click',async()=>{if(await api.vpSubWebsite(site).catch(()=>false))onlineStatus(t('vpm.downloadThenImport'));else onlineStatus(t('vpm.browserUnavailable'));});
    }
    $('vpSubImportBeside').addEventListener('click',async()=>{
      const p=current(),g=generation,rev=++subRevision;if(!p||VP.isUrl(p)||(handoff&&handoff.engine!=='libvlc')){onlineStatus(t('vpm.chooseLocalVideo'));return;}
      $('vpSubImportBeside').disabled=true;
      try{const result=await api.vpSubImportBeside(p,$('vpSubLanguage').value);
        if(g!==generation||rev!==subRevision)return;
        if(!result?.ok){if(result?.code!=='cancelled')onlineStatus(providerStatus(result));return;}
        attachSubtitle(result.subtitle);onlineStatus(fmt(t('vpm.importedSaved'),{x:result.saved.name}));
      }catch{onlineStatus(t('mu.importFailed'));}finally{$('vpSubImportBeside').disabled=false;}
    });
    $('vpSubOnlineToggle').addEventListener('click',()=>setSubtitleSearchOpen($('vpSubOnline').hidden));
    $('vpSubOnline').addEventListener('keydown',e=>{
      if(e.key==='Escape'&&!e.defaultPrevented&&e.target.tagName!=='SELECT'){
        e.preventDefault();e.stopPropagation();setSubtitleSearchOpen(false);
      }
    });
    setSubtitleSearchOpen(!$('vpSubOnline').hidden);
    $('vpSubSearch').addEventListener('click',async()=>{
      if(batchBusy)return;
      const g=generation,n=++searchGeneration;
      $('vpSubResults').textContent='';$('vpSubDownload').disabled=true;$('vpSubSearch').disabled=true;
      const req={provider:$('vpSubProvider').value,query:$('vpSubQuery').value,language:$('vpSubLanguage').value,apiKey:$('vpSubKey').value,subdlKey:$('vpSubBothKey').value,username:$('vpSubUser').value,password:$('vpSubPassword').value,hashPath:$('vpSubHash').checked&&current()&&!VP.isUrl(current())?current():null};
      $('vpSubKey').value='';$('vpSubBothKey').value='';$('vpSubPassword').value='';$('vpSubUser').value='';onlineStatus('Searching…');
      try{
        const r=await api.vpSubSearch(req);if(g!==generation||n!==searchGeneration)return;
        const providerNotes=r?.statuses?.map(s=>s.provider+': '+(s.ok?'OK':providerStatus(s))).join(' · ');
        if(!r?.ok){onlineStatus(providerNotes||providerStatus(r));return;}
        resultsProvider=req.provider;
        for(const row of r.items){const o=document.createElement('option');o.value=row.selection;o.textContent=(row.provider?row.provider+' · ':'')+row.name+' — '+row.release+' · '+row.downloads+(row.hearingImpaired?' · SDH':'')+(row.hashMatch?' · '+t('vpm.hashMatch'):row.matchScore>0?' · '+fmt(t('vpm.releaseMatch'),{n:row.matchScore}):'');$('vpSubResults').append(o);}
        $('vpSubDownload').disabled=!r.items.length;onlineStatus(fmt(t('vpm.results'),{n:r.items.length})+(providerNotes?' · '+providerNotes:''));
      }catch{onlineStatus(t('vpm.searchFailed'));}finally{$('vpSubSearch').disabled=batchBusy;}
    });
    $('vpSubDownload').addEventListener('click',async()=>{
      if(!current()||!resultsProvider||resultsProvider!==$('vpSubProvider').value||(handoff&&handoff.engine!=='libvlc'))return;const g=generation,n=searchGeneration,revision=++subRevision,id=$('vpSubResults').value;
      $('vpSubDownload').disabled=true;onlineStatus('Downloading…');
      try{const r=await api.vpSubDownload(id,current(),$('vpSubSaveBeside').checked&&!VP.isUrl(current()),resultsProvider);if(g!==generation||n!==searchGeneration||revision!==subRevision)return;
        if(!r?.ok){onlineStatus(providerStatus(r));return;}
        attachSubtitle(r.subtitle);onlineStatus(t('vpm.downloadedSelected')+(r.saved?.ok?' · '+fmt(r.saved.reused?t('vpm.alreadySaved'):t('vpm.savedAs'),{x:r.saved.name}):r.saved?' · '+fmt(t('vpm.notSaved'),{x:r.saved.code}):'')+(r.remaining===null?'':' · '+fmt(t('vpm.remaining'),{n:r.remaining})));
      }catch{onlineStatus(t('vpm.downloadFailed'));}finally{if(g===generation&&n===searchGeneration)$('vpSubDownload').disabled=!$('vpSubResults').options.length;}
    });
    $('vpSubDisconnect').addEventListener('click',async()=>{if(await api.vpSubDisconnect($('vpSubProvider').value)){++searchGeneration;$('vpSubResults').textContent='';$('vpSubDownload').disabled=true;onlineStatus('Disconnected');}});
    $('vpSubDelayExact').addEventListener('change',()=>setDelay(Number($('vpSubDelayExact').value)));
    function marker(){const pos=handoff?(handoff.engine==='libvlc'&&handoff.status?.playing===false?handoff.status.positionMs/1000:NaN):video.currentTime;return $('vpSubCue').options.length&&Number.isFinite(pos)?{subtitle:Number($('vpSubCue').value),video:pos}:null;}
    $('vpSubSyncHere').addEventListener('click',()=>{const a=marker();if(a)setDelay(a.video-a.subtitle*subScale);else if(handoff)say(t('vpm.pauseBeforeAlign'));});
    $('vpSubAnchorA').addEventListener('click',()=>{syncAnchor=marker();$('vpSubAnchorStatus').textContent=syncAnchor?'A: '+syncAnchor.subtitle.toFixed(2)+' → '+syncAnchor.video.toFixed(2)+' s':t('vpm.selectCueFirst');});
    $('vpSubAnchorB').addEventListener('click',()=>{const r=VP.twoPointSync(syncAnchor,marker());if(!r){$('vpSubAnchorStatus').textContent=t('vpm.selectTwoCues');return;}subScale=r.scale;$('vpSubFps').value='custom';setDelay(r.delay);$('vpSubAnchorStatus').textContent=fmt(t('vpm.scaleLine'),{a:r.scale.toFixed(6),b:subDelay.toFixed(3)});});
    $('vpSubAutoSync').addEventListener('click',async()=>{
      const s=subSrc[subSel],p=current();if(!s||!p||VP.isUrl(p)||(handoff&&handoff.engine!=='libvlc')){say(t('vpm.chooseVideoAndSub'));return;}
      const g=generation,rev=subRevision,selected=subSel,sourceFps=subFps,original=VP.subtitleToVtt(s.text,s.ext,0,1,subFps);
      clearSuggestion();$('vpSubAutoSync').disabled=true;$('vpSubAutoCancel').disabled=false;$('vpSubAutoStatus').textContent=t('vpm.analyzing');
      try{
        const audioIndex=Math.max(0,Math.min(63,Math.floor(Number($('vpSubAudioIndex').value)||1)-1));
        const r=await api.vpSubAutoSync({path:p,audioIndex,cues:original.entries.map(c=>({start:c.start,end:c.end}))});
        if(g!==generation||rev!==subRevision||selected!==subSel||sourceFps!==subFps)return;
        if(!r?.ok){$('vpSubAutoStatus').textContent=fmt(t('vpm.noSuggestion'),{x:r?.code||t('vpm.unavailable')});return;}
        autoSuggestion=r;$('vpSubApplySync').disabled=false;
        $('vpSubAutoStatus').textContent=fmt(t('vpm.suggested'),{a:r.delay.toFixed(3),b:r.scale.toFixed(6),c:r.score.toFixed(3)});
      }catch{$('vpSubAutoStatus').textContent=t('vpm.analysisUnavailable');}finally{$('vpSubAutoSync').disabled=false;$('vpSubAutoCancel').disabled=true;}
    });
    $('vpSubAutoCancel').addEventListener('click',()=>{++subRevision;clearSuggestion();api.vpSubAutoCancel().catch(()=>{});$('vpSubAutoCancel').disabled=true;});
    $('vpSubApplySync').addEventListener('click',()=>{if(!autoSuggestion)return;const r=autoSuggestion;clearAnchors();subScale=r.scale;$('vpSubFps').value='custom';setDelay(r.delay);$('vpSubAutoStatus').textContent=t('vpm.suggestionApplied');});
    $('vpSubCuePage').addEventListener('change',()=>fillCuePage(Number($('vpSubCuePage').value)*CUE_PAGE));
    $('vpSubCue').addEventListener('change',showCueEditor);
    $('vpSubPreviewCue').addEventListener('click',()=>{
      const duration=handoff?(handoff.status?.durationMs||0)/1000:video.duration;
      const target=VP.cuePreviewTime(rawCues[cueIndex()],subScale,subDelay,duration);
      if(parked||!current()||target===null||(handoff&&handoff.engine!=='libvlc')||!seekTo(target)){say(t('vp.previewCueUnavailable'));return;}
      // Seek through existing owner, do not toggle playback or alter timing.
    });
    $('vpSubEditApply').addEventListener('click',()=>{
      const original=subSrc[subSel],i=cueIndex();if(!original||(handoff&&handoff.engine!=='libvlc'))return;
      const start=$('vpSubEditStart').value,end=$('vpSubEditEnd').value;
      const next=start!==''&&end!==''?VP.editCue(rawCues,i,{start:Number(start),end:Number(end),text:$('vpSubEditText').value}):null;
      const text=next&&VP.exportSubtitles(next,'vtt');
      if(!text||new TextEncoder().encode(text).length>5*1024*1024){$('vpSubEditStatus').textContent=t('vpm.invalidCue');return;}
      let track=original;
      if(!track.edited){if(subSrc.length>=24){$('vpSubEditStatus').textContent=t('vpm.trackLimit');return;}track={name:original.name.replace(/\.[^.]+$/,'')+'-edited.vtt',ext:'vtt',text:original.text,edited:true};subSrc.push(track);subSel=subSrc.length-1;}
      editUndo={track,text:track.text,original:original===track?null:original};track.text=text;++subRevision;clearAnchors();fillSubSelect();rebuildTrack();$('vpSubEditStatus').textContent=t('vpm.copyUpdated');
    });
    $('vpSubEditUndo').addEventListener('click',()=>{
      if(!editUndo||editUndo.track!==subSrc[subSel])return;
      const u=editUndo;editUndo=null;
      if(u.original){subSrc.splice(subSel,1);subSel=subSrc.indexOf(u.original);}else u.track.text=u.text;
      ++subRevision;clearAnchors();fillSubSelect();rebuildTrack();$('vpSubEditStatus').textContent=t('vpm.undone');
    });
    $('vpSubAnchorReset').addEventListener('click',()=>{clearAnchors();subScale=1;$('vpSubFps').value='1';setDelay(0);});
    async function saveSubtitle(format){
      const s=subSrc[subSel];if(!s){say(t('vp.subEmpty'));return;}
      const r=VP.subtitleToVtt(s.text,s.ext,subDelay*1000,subScale,subFps),text=VP.exportSubtitles(r.entries,format);
      if(!text){say(t('vp.subEmpty'));return;}
      const result=await api.vpSaveSub({format,text,name:s.name}).catch(()=>null);
      if(!result?.canceled)say(result?.ok?t('vpm.syncedSaved'):t('vpm.subSaveFailed'));
    }
    $('vpSubSaveSyncedBeside').addEventListener('click',async()=>{
      const p=current(),s=subSrc[subSel],g=generation;
      if(!p||VP.isUrl(p)||!s){say(t('vpm.chooseVideoAndSub'));return;}
      const text=VP.exportSubtitles(VP.subtitleToVtt(s.text,s.ext,subDelay*1000,subScale,subFps).entries,'srt');
      if(!text){say(t('vp.subEmpty'));return;}
      const button=$('vpSubSaveSyncedBeside');button.disabled=true;
      try{
        const result=await api.vpSubSaveSynced(p,text,$('vpSubLanguage').value);
        if(g===generation)say(result?.ok?fmt(result.reused?t('vpm.alreadySaved'):t('vpm.savedAs'),{x:result.name}):fmt(t('vpm.saveFailedCode'),{x:result?.code||t('vpm.unavailable')}));
      }catch{if(g===generation)say(t('vpm.saveFailed'));}finally{button.disabled=false;}
    });
    $('vpSubSaveSrt').addEventListener('click',()=>saveSubtitle('srt'));
    $('vpSubSaveVtt').addEventListener('click',()=>saveSubtitle('vtt'));
    $('vpSubReset').addEventListener('click',()=>setDelay(0));
    $('vpSubFps').addEventListener('change',()=>{if($('vpSubFps').value==='custom')return;++subRevision;clearAnchors();subScale=Number($('vpSubFps').value)||1;rebuildTrack();});
    $('vpMicroFps').addEventListener('change',()=>{++subRevision;clearAnchors();subFps=Number($('vpMicroFps').value)||0;rebuildTrack();});
    $('vpSubMinus').addEventListener('click', () => setDelay(subDelay - 0.5));
    $('vpSubPlus').addEventListener('click', () => setDelay(subDelay + 0.5));
    $('vpSubSize').addEventListener('input', applySubStyle);
    $('vpSubColor').addEventListener('input', applySubStyle);
    $('vpBookmark').addEventListener('click', addBookmark);
    for(const [id,direction] of [['vpBookmarkPrev',-1],['vpBookmarkNext',1]])$(id).addEventListener('click',()=>{
      if(parked||!current())return;
      const pos=handoff?handoff.status?.positionMs:video.currentTime*1000;
      const duration=handoff?handoff.status?.durationMs:video.duration*1000;
      const b=VP.bookmarkNeighbor(get(K.bookmarks,[]),current(),pos,duration,direction);
      if(b)seekTo(b.ms/1000);
    });
    $('vpBookmarkClear').addEventListener('click',async()=>{
      const file=current(),epoch=generation;if(!file)return;
      const before=get(K.bookmarks,[]),rows=VP.sortedBookmarks(before,file);
      if(!rows.length||!await showConfirmDialog(t('vp.clear'),t('vp.bookmarks')+' · '+VP.titleOf(file)+' · '+rows.length))return;
      if(epoch!==generation||file!==current())return;
      const latest=get(K.bookmarks,[]);
      if(JSON.stringify(VP.sortedBookmarks(latest,file))!==JSON.stringify(rows))return;
      put(K.bookmarks,VP.clearFileBookmarks(latest,file));renderBookmarks();
    });
    $('vpClear').addEventListener('click', clearQueue);
    function reorder(mode,to){++mixedEpoch;applyQueuePermutation(VP.playlistPermutation(list,mode,idx,to));}
    $('vpSort').addEventListener('click',()=>reorder('title'));
    $('vpMoveUp').addEventListener('click',()=>reorder('move',idx-1));
    $('vpMoveDown').addEventListener('click',()=>reorder('move',idx+1));
    $('vpExportM3u').addEventListener('click',async()=>{
      if(!list.length)return;
      const snapshot=list.slice();if(!await showConfirmDialog(t('vpm.exportM3u'),t('vpm.exportM3uBody')))return;
      const r=await api.vpExportM3u(snapshot).catch(()=>null);
      if(r?.ok)say(t('vpm.playlistExported'));else if(!r?.canceled)say(r?.code==='exists'?t('ph.chooseNewName'):t('mu.exportFailed'));
    });
    $('vpRecent').addEventListener('change', () => { const p = $('vpRecent').value; if (p) addPaths([p], true); $('vpRecent').value = ''; });





    $('vpStopAfter').addEventListener('change', () => { stopAfter = $('vpStopAfter').checked; });
    $('vpFramePrev').addEventListener('click', () => stepFrame(-1));
    $('vpFrameNext').addEventListener('click', () => stepFrame(1));
    $('vpAB').addEventListener('click', toggleAB);
    for(const id of ['A','B']){
      $('vpTimeline'+id).addEventListener('input',syncTimeline);
      $('vpTimelineNow'+id).addEventListener('click',()=>{if(!timelineCanEdit())return;$('vpTimeline'+id).value=String(Math.round(video.currentTime*1000)/1000);syncTimeline();});
    }
    $('vpTimelineApply').addEventListener('click',()=>{
      if(!timelineCanEdit())return;
      const next=VP.timelineRange($('vpTimelineA').value,$('vpTimelineB').value,video.duration);if(!next)return;
      ab=next;seekTo(ab.a);syncTimeline();say(fmt(t('vp.abB'),{a:VP.clock(ab.a*1000),b:VP.clock(ab.b*1000)}));
    });
    $('vpTimelineClear').addEventListener('click',()=>{if(!timelineCanEdit())return;ab={stage:'off',a:0,b:0};$('vpTimelineA').value='';$('vpTimelineB').value='';syncTimeline();say(t('vp.abOff'));});
    $('vpTimeline').addEventListener('toggle',syncTimeline);
    $('vpABExport').addEventListener('click',async()=>{
      const path=current(),epoch=generation,range=VP.exportAB(ab,video.duration);
      if(!path||VP.isUrl(path)||handoff||parked||!range){say(t('vpm.abLocal'));return;}
      if(!await showConfirmDialog(t('vpm.abTitle'),t('vpm.abBody')))return;
      if(epoch!==generation||path!==current())return;
      try{await loadConverter();if(epoch!==generation||path!==current())return;
        if(!window.WaveframeVideoUi?.prepareAB(path,range)){say(t('vpm.converterBusy'));return;}
        showTab('converter');
      }catch{say(t('vpm.converterUnavailable'));}
    });
    $('vpSleepVideo').setAttribute('aria-pressed','false');
    $('vpSleepVideo').addEventListener('click',async()=>{
      const epoch=generation;
      const value=await showInputDialog(t('vpm.sleepPrompt'));
      if(epoch!==generation)return;
      if(value==null)return;const minutes=VP.videoSleepMinutes(value);if(minutes===null){say(t('vpm.invalidMinutes'));return;}
      cancelVideoSleep();
      if(!minutes){say(t('vpm.sleepCancelled'));return;}
      videoSleep=setTimeout(()=>{videoSleep=0;closeMedia();},minutes*60000);
      $('vpSleepVideo').setAttribute('aria-pressed','true');
      say(fmt(t('vpm.sleepSet'),{n:minutes}));
    });
    $('vpSnap').addEventListener('click',()=>snapshot(false));
    $('vpCopyFrame').addEventListener('click',()=>snapshot(true));
    $('vpDeinterlace').addEventListener('change',()=>{
      const marker=handoff,control=$('vpDeinterlace');
      if(marker?.engine!=='libvlc'||!marker.session||!nativeCommand('deinterlace',Number(control.value)))control.value=String(marker?.deinterlaceRequested??0);
      else $('vpDeinterlaceStatus').textContent=t('vpm.pending');
    });
    $('vpViewMode').addEventListener('change',()=>{const v=$('vpViewMode').value;if(handoff){if(!setNativeView(v))$('vpViewMode').value=handoff.nativeView||'contain';return;}if(['contain','cover','fill'].includes(v)){pic.view=v;applyPicture();}});
    $('vpZoom').addEventListener('input',()=>{pic.zoom=Number($('vpZoom').value)/100;applyPicture();});
    $('vpPip').addEventListener('click',async()=>{try{if(document.pictureInPictureElement)await document.exitPictureInPicture();else if(!handoff&&video.videoWidth&&document.pictureInPictureEnabled)await video.requestPictureInPicture();else say(t('vpm.pipUnavailable'));}catch{say(t('vpm.pipUnavailable'));}});
    $('vpInfo').addEventListener('click', fileInfo);
    api.vpNativeStatus().then(r=>{$('vpNative').hidden=!r?.available;$('vpNativeEmbed').hidden=!r?.available;$('vpDirectShow').hidden=!r?.available;$('vpMediaFoundation').hidden=!r?.available;$('vpNativeFallbackLabel').hidden=!r?.available;$('vpNativeAudioOutputLabel').hidden=!r?.available;}).catch(()=>{});
    $('vpDirectShow').addEventListener('click',()=>nativeHandoff('directshow',current(),generation));
    $('vpMediaFoundation').addEventListener('click',()=>nativeHandoff('media-foundation',current(),generation));
    $('vpNative').addEventListener('click',()=>nativeHandoff('libvlc',current(),generation));
    $('vpAudioTryNative').addEventListener('click',async()=>{const p=current(),g=generation;if(!p||VP.isUrl(p)||handoff)return;const ok=await nativeHandoff('libvlc',p,g);if(ok&&g===generation)showAudioNotice('native');});
    $('vpNativeEmbed').addEventListener('click',()=>nativeHandoff('libvlc',current(),generation,true));
    $('vpNativeStop').addEventListener('click',async()=>{
      const old=handoff;if(!old)return;
      const p=old.p,g=generation,index=idx,epoch=mixedEpoch,id=mixedVideoIdentity(list.length)[idx];
      const ok=await parkNative(old,false);
      if(!ok||g!==generation||epoch!==mixedEpoch||current()!==p||handoff||parked?.owner!=='video'||!VP.parkedOccurrence(parked,p,id)||mixedVideoIds[idx]!==id)return;
      // Preserve the intended native gain/mute, including silent sources.
      // No native/Chromium overlap before stop ACK, no stale audio fallback.
      // stopNative has already restored the confirmed gain on the media
      // element; also honor an explicit volume edit while waiting for ACK.
      await playAt(index,false,true,{volume:Math.round(video.volume*100),muted:video.muted});
    });
    const outputPref=get('waveframe.video.nativeAudioOutput','auto');
    $('vpNativeAudioOutput').value=['auto','mmdevice','directsound','waveout'].includes(outputPref)?outputPref:'auto';
    $('vpNativeAudioOutput').addEventListener('change',()=>{
      put('waveframe.video.nativeAudioOutput',$('vpNativeAudioOutput').value);
      say(t('vpm.outputNext'));
    });
    const decoderPref=get('waveframe.video.nativeDecoder','auto');
    $('vpNativeDecode').value=['auto','d3d11va','dxva2','none'].includes(decoderPref)?decoderPref:'auto';
    $('vpNativeDecode').addEventListener('change',()=>{put('waveframe.video.nativeDecoder',$('vpNativeDecode').value);say(t('vpm.decoderNext'));});
    $('vpResourceDiagnostics').addEventListener('click',async()=>{
      const button=$('vpResourceDiagnostics');button.disabled=true;
      try{const report=await api.vpResourceDiagnostics();if(!report){say(t('vpm.resourceUnavailable'));return;}
        const lines=[t('vpm.processSnapshot'),fmt(t('vpm.workingSet'),{x:report.workingSetKiB===null?t('vpm.unavailable'):(report.workingSetKiB/1024).toFixed(1)+' MiB'})];
        lines.push(fmt(t('vpm.privateBytes'),{x:Number.isFinite(report.privateBytesKiB)?(report.privateBytesKiB/1024).toFixed(1)+' MiB':t('vpm.unavailable')}));
        for(const row of report.rows)lines.push(row.type+' · PID '+row.pid+' · CPU '+(row.cpuPercent===null?'—':row.cpuPercent+'%')+' · RAM '+(row.workingSetKiB===null?'—':(row.workingSetKiB/1024).toFixed(1)+' MiB'));
        lines.push(t('vpm.sharedNote'));
        await showAlertDialog(t('vp.resourceDiagnostics'),lines.join('\n'));
      }catch{say(t('vpm.resourceUnavailable'));}finally{button.disabled=false;}
    });
    $('vpGpuDiagnostics').addEventListener('click',async()=>{
      const button=$('vpGpuDiagnostics');button.disabled=true;
      try{
        const report=await api.vpGpuDiagnostics();
        if(!report){say(t('vpm.gpuUnavailable'));return;}
        const lines=[t('vpm.gpuHeader')];
        for(const [key,value] of Object.entries(report.features||{}))lines.push(key+': '+value);
        for(const device of report.devices||[])lines.push((device.active?fmt(t('vpm.activeGpu'),{x:''}):'GPU: ')+(device.deviceString||'ID '+String(device.deviceId??'—'))+(device.driverVersion?' · '+fmt(t('vpm.driver'),{x:device.driverVersion}):''));
        lines.push(fmt(t('vpm.ffmpegMethods'),{x:report.ffmpegMethods?.join(', ')||t('vpm.noneReported')}));
        lines.push(fmt(t('vpm.libvlcDecoder'),{x:report.native?.decoderRequested||t('vpm.notStarted')}));
        lines.push(t('vpm.hwNotVerified'));
        await showAlertDialog(t('vp.gpuDiagnostics'),lines.join('\n'));
      }catch{say(t('vpm.gpuUnavailable'));}finally{button.disabled=false;}
    });
    $('vpCodecs').addEventListener('click', async () => {
      const button=$('vpCodecs'),g=generation,source=current();
      if(button.disabled)return;
      button.disabled=true;button.setAttribute('aria-busy','true');say(t('vp.codecScanning'));
      try{
      const report=await api.vpCodecInventory(true).catch(()=>null);
      // Do not open stale diagnostics over another source, tab or modal.
      if(g!==generation||source!==current()||!document.getElementById('tab-video').classList.contains('active')||document.getElementById('inputModalOverlay').classList.contains('open'))return;
      if(!report){await showAlertDialog(t('vp.codecManager'),t('vp.inventoryUnavailable'));return;}
      const lines=[fmt(t('vpm.activeEngine'),{x:playbackEngine||'—'}), fmt(t('vpm.architecture'),{x:report.arch}), t('vpm.inventoryOnly')];
      for(const row of report.packs)lines.push(row.name+' '+row.version+' ['+row.view+']');
      for(const row of report.filters)lines.push(row.name+' ['+row.view+']');
      for(const row of (report.lav||[]))lines.push(row.name+' ['+row.view+'] '+row.status+' ('+row.hive+')');
      for(const row of report.transforms)lines.push(row.name+' [Media Foundation '+row.view+']');
      if(report.status!=='ok')lines.push(fmt(t('vpm.scanStatus'),{x:report.status})+(report.reason?' · '+report.reason:''));
      await showAlertDialog(t('vp.codecManager'),lines.join('\n'));
      }finally{button.disabled=false;button.removeAttribute('aria-busy');}
    });
    const picIn = () => { pic.brightness = Number($('vpBright').value); pic.contrast = Number($('vpContrast').value); pic.saturation = Number($('vpSat').value); if(handoff)sendNativePicture();else applyPicture(); };
    for (const id of ['vpBright', 'vpContrast', 'vpSat']) $(id).addEventListener('input', picIn);
    $('vpRot').addEventListener('click', () => { pic.rotate = (pic.rotate + 90) % 360; applyPicture(); });
    $('vpFlipH').addEventListener('click', () => { pic.flipH = !pic.flipH; applyPicture(); });
    $('vpFlipV').addEventListener('click', () => { pic.flipV = !pic.flipV; applyPicture(); });
    $('vpPicReset').addEventListener('click', () => { pic = { brightness: 100, contrast: 100, saturation: 100, rotate: 0, flipH: false, flipV: false }; $('vpBright').value = $('vpContrast').value = $('vpSat').value = '100';$('vpZoom').value='100';$('vpViewMode').value='contain'; if(handoff){sendNativePicture();setNativeView('contain');if(handoff.engine==='libvlc'&&handoff.session)nativeCommand('deinterlace',0);}applyPicture(); });
    $('vpRepeat').value=mixedMode;$('vpRepeat').addEventListener('change',()=>setMixedMode($('vpRepeat').value));
    aria(); document.addEventListener('waveframe:language-changed', aria);


    syncResumeTimer();
    window.addEventListener('beforeunload', () => { window.WaveframeVideoPlayer.checkpointForBackup();clearInterval(saveTimer);cancelStreamRetry();cancelVideoSleep();stopNative();saveResume(); releaseTicket(); });
    window.addEventListener('waveframe:storage-changed', () => { fillRecent(); renderBookmarks(); const s = get(K.subs, {}); if (s.fontSize) $('vpSubSize').value = String(s.fontSize); if (s.color) $('vpSubColor').value = s.color; applySubStyle(); });
    document.addEventListener('waveframe:language-changed', () => { fillSubSelect(); fillRecent(); syncBackendControls(); if(!$('vpAudioNotice').hidden)showAudioNotice($('vpAudioNotice').dataset.state,audioNoticeInfo); });
    window.addEventListener('waveframe:dsp-route-changed',refreshFx);
    window.addEventListener('waveframe:video-fx-settings',refreshFx);

    const frame = $('vpFrame');
    frame.addEventListener('dragover', (e) => { e.preventDefault(); frame.classList.add('drag'); });
    frame.addEventListener('dragleave', () => frame.classList.remove('drag'));
    frame.addEventListener('drop', (e) => {
      e.preventDefault(); frame.classList.remove('drag');
      const paths = [...e.dataTransfer.files].map((f) => api.pathForFile(f)).filter(Boolean);
      const sub = paths.find((p) => /\.(srt|vtt|ass|ssa)$/i.test(p));
      const media = paths.filter((p) => !/\.(srt|vtt|ass|ssa)$/i.test(p));
      if (WaveframeVp.localSelection(media).first){e.stopPropagation();document.body.classList.remove('drag-over');void openSelectedMedia(media);}
      else if (sub && current()) say(t('vp.dropSubUseButton'));
    });
    document.addEventListener('keydown', (e) => {
      const interactive=!!e.target?.closest?.('input,textarea,select,button,a,[contenteditable="true"],[role="button"],[role="switch"],[role="slider"],summary');
      if(!window.OpsisFeatureGuide.shortcutAllowed({defaultPrevented:e.defaultPrevented,ctrlKey:e.ctrlKey,altKey:e.altKey,metaKey:e.metaKey,interactive,modal:!!document.querySelector('.tutorial-overlay.open')},mediaShortcutTab(),'video'))return;
      const k = e.key; let used = true;
      if(handoff){
        if(k.toLowerCase()==='f'){void toggleVideoFullscreen();e.preventDefault();return;}
        if(k.toLowerCase()==='s'&&handoff.engine==='libvlc'){void snapshot(false);e.preventDefault();return;}
        if(k==='.'&&handoff.engine==='libvlc'){stepFrame(1);e.preventDefault();return;}
        if(k.toLowerCase()==='b'){addBookmark();e.preventDefault();return;}
        if(k.toLowerCase()==='n'||k.toLowerCase()==='p'){next(k.toLowerCase()==='n'?1:-1);e.preventDefault();return;}
        const command=VP.nativeShortcut(k,{...handoff.status,...handoff.audioState},e.shiftKey);
        if(command){if(command.name==='mute')$('vpMute').click();else if(command.name==='volume'){const value=handoff.audioState?.muted?(k==='ArrowUp'?5:0):command.value;if(value>0)lastAudibleVolume=value/100;nativeCommand('audio-level',value);}else nativeCommand(command.name,command.value);e.preventDefault();}
        return;
      }
      if (k === ' ') { $('vpPlay').click(); }
      else if (k === 'ArrowRight') seekTo(video.currentTime + (e.shiftKey ? 30 : 5));
      else if (k === 'ArrowLeft') seekTo(video.currentTime - (e.shiftKey ? 30 : 5));
      else if (k === 'Home' && current() && !parked) seekTo(0);
      else if (k === 'End' && current() && !parked && Number.isFinite(video.duration)) seekTo(Math.max(0,video.duration-0.1));
      else if (k === 'ArrowUp') setVideoVolume(Math.min(1, (video.muted ? 0 : video.volume) + 0.05));
      else if (k === 'ArrowDown') setVideoVolume(Math.max(0, (video.muted ? 0 : video.volume) - 0.05));
      else if (k === 'm' || k === 'M') toggleVideoMute();
      else if (k === 'f' || k === 'F') $('vpFull').click();
      else if (k === 'n' || k === 'N') next(1);
      else if (k === 'p' || k === 'P') next(-1);
      else if (k === 'b' || k === 'B') addBookmark();
      else if (k === '.') stepFrame(1);
      else if (k === ',') stepFrame(-1);
      else if (k === 'l' || k === 'L') toggleAB();
      else if (k === 's' || k === 'S') snapshot();
      else used = false;
      if (used) e.preventDefault();
    });
  }

  // Reveal controls only; no provider call, credential lookup or download.
  function setSubtitleSearchOpen(open){
    if(!built)return false;
    const panel=$('vpSubOnline'),button=$('vpSubOnlineToggle');
    const expanded=Boolean(open);
    if(!expanded&&panel.contains(document.activeElement))button.focus({preventScroll:true});
    panel.hidden=!expanded;
    button.setAttribute('aria-expanded',String(expanded));
    if(expanded&&current()&&!$('vpSubQuery').value)$('vpSubQuery').value=VP.titleOf(current());
    return expanded;
  }

  window.WaveframeVideoPlayer = { setSubtitleSearchOpen, checkpointForBackup:()=>{if(!built)return;const m=handoff;if(m?.status?.durationMs>0)checkpoint(m.p,m.status.positionMs,m.status.durationMs,true);else saveResume();},
    mediaState,mediaCommand,mediaProgress,
    quickControlState:()=>({epoch:generation,ready:!!(built&&current()&&!parked&&mediaState()?.ready),native:!!handoff,local:!!current()&&!VP.isUrl(current())}),
    queueSnapshot:()=>({items:list.slice(),selected:idx,built}),
    reorderQueue:applyQueuePermutation,clearQueue,
    removeQueueIndex(i){if(!Number.isInteger(i)||i<0||i>=list.length)return false;removeAt(i);return true;},
    playQueueIndex(i,audioState=null){build();if(!Number.isInteger(i)||i<0||i>=list.length)return false;void playAt(i,false,false,audioState);return true;},
    show() { build(); },
    open(p) { build(); addPaths([p], true); },
    enqueue(paths, play=false) { build(); return addPaths(paths, play===true); },
    pause() {
      cancelStreamRetry();if(!built)return;
      if(handoff){parkNative(handoff,false);return;}
      // Cancel an unresolved video open or FX activation as well as playback.
      if(cancelPendingStart())return;
      if(current()&&!playbackEngine){++generation;releaseTicket();disposeSession();video.pause();return;}
      if(video&&!video.paused)video.pause();
    },
    parkForAudio,
    diagnostics(){return {streamRetry:!!retryTimer,streamRetryCount:retryCount,videoSleep:!!videoSleep,parked:!!parked,session:!!session,ticket:!!activeTicket,fx:!!fx,fxProcessors:fx?.nodes?.length||0,fxRoute:fx?.gate?.target||null,fxContext:fx?.ctx?.state||null,saveTimer:!!saveTimer,nativeActive:!!handoff?.session,subtitleEditorCues:rawCues.length,chromiumSubtitleTrack:!!nativeSubtitleTrack,nativeStopping:!!nativeStopping,nativeStopUnconfirmed,selected:idx};},
    get playing() { return !!(built&&(handoff?handoff.status?.playing===true:video&&!video.paused&&!video.ended)); },
  };
  build();
})();
