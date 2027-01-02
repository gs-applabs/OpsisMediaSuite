'use strict';
// Video player helpers (2.3.0): subtitle conversion to WebVTT (the browser shows it natively, with a delay), resume / recent / bookmark rules,
// file-kind detection and the wfmedia: URL. Pure functions, unit-tested in Node.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WaveframeVp = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const VIDEO = ['mp4', 'm4v', 'mkv', 'webm', 'mov', 'avi', 'wmv', 'flv', 'mpg', 'mpeg', 'ts', 'm2ts', 'ogv', '3gp'];
  const embeddedSubtitleContainer=p=>!isUrl(p)&&['mkv','webm','mp4','m4v','mov'].includes(extOf(p));
  const AUDIO = ['mp3', 'wav', 'flac', 'ogg', 'oga', 'opus', 'm4a', 'aac', 'wma', 'aiff', 'aif'];
  const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2, 4];
  const LIMITS = { recent: 30, playlist: 2000, mixed: 4000, bookmarks: 2000, resume: 2000, cues: 20000 };

  const extOf = (p) => { const m = /\.([A-Za-z0-9]{1,5})$/.exec(String(p || '')); return m ? m[1].toLowerCase() : ''; };
  const kindOf = (p) => (VIDEO.includes(extOf(p)) ? 'video' : AUDIO.includes(extOf(p)) ? 'audio' : /^https?:\/\//i.test(String(p || '')) ? 'video' : '');
  const titleOf = (p) => { const s = String(p || ''); const n = s.split(/[\\/]/).pop().replace(/\?.*$/, ''); return n.replace(/\.[A-Za-z0-9]{1,5}$/, '') || s; };
  const isUrl = (p) => /^https?:\/\//i.test(String(p || ''));
  // An asynchronous media operation is tied to an exact playback occurrence,
  // not merely its path. Reordering the queue preserves the occurrence ID.
  function samePlaybackScope(expected,actual){
    return !!expected&&!!actual&&!!expected.source&&expected.source===actual.source&&
      expected.generation===actual.generation&&expected.occurrence===actual.occurrence&&
      expected.owner===actual.owner&&expected.element===actual.element;
  }

  // Local playback requires an opaque main-process ticket, never a path in a URL.
  function mediaUrl(p) { return isUrl(p) ? String(p) : null; }

  function clock(ms) {
    const s = Number.isFinite(Number(ms)) ? Math.max(0, Math.floor(Number(ms) / 1000)) : 0, h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : String(m)) + ':' + String(r).padStart(2, '0');
  }

  // Track the original index, not the path: duplicate playlist entries
  // must retain the exact active occurrence when sorting or moving.
  function playlistPermutation(items,mode,from,to){
    const rows=items.map((value,index)=>({value,index}));
    if(mode==='title')rows.sort((a,b)=>titleOf(a.value).localeCompare(titleOf(b.value),undefined,{numeric:true,sensitivity:'base'})||a.index-b.index);
    else if(mode==='move'&&Number.isInteger(from)&&Number.isInteger(to)&&from>=0&&to>=0&&from<rows.length&&to<rows.length){rows.splice(to,0,rows.splice(from,1)[0]);}
    return rows.map(r=>r.index);
  }
  function reorderPlaylist(items,selected,mode,from=selected,to=selected){
    return queuePermutation(items,selected,playlistPermutation(items,mode,from,to));
  }
  function clipboardUrl(value){
    if(typeof value!=='string'||value.length>2048||/[\x00-\x1f\x7f]/.test(value.trim()))return null;
    try{const u=new URL(value.trim());return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password?u.href:null;}catch{return null;}
  }
  function streamRetryDelay(attempt){return Number.isInteger(attempt)&&attempt>=0&&attempt<3?[2000,5000,10000][attempt]:null;}
  // Translate only supported native commands, without starting a second player.
  function nativeShortcut(key,status={},shift=false){
    if(key===' ')return {name:'toggle'};
    if(typeof key!=='string')return null;
    if(key.toLowerCase()==='m')return {name:'mute'};
    if(['ArrowUp','ArrowDown'].includes(key)){
      if(!Number.isFinite(status.volume))return null;
      return {name:'volume',value:Math.round(Math.max(0,Math.min(100,status.volume+(key==='ArrowUp'?5:-5))))};
    }
    const duration=Math.min(360000000,status.durationMs),position=status.positionMs;
    if(!Number.isFinite(duration)||duration<=0)return null;
    let target;
    if(key==='Home')target=0;
    else if(key==='End')target=Math.max(0,duration-100);
    else if(['ArrowLeft','ArrowRight'].includes(key)&&Number.isFinite(position))target=position+(key==='ArrowRight'?1:-1)*(shift?30000:5000);
    else return null;
    return {name:'seek',value:Math.round(Math.max(0,Math.min(duration,target)))};
  }
  function parseSeekTime(value, allowShortFields=false){
    let s=typeof value==='string'?value.trim():'';
    // Converter clock fields historically accept e.g. 1:2. The player
    // retains its strict format by default; both use the same bounds.
    if(allowShortFields) s=s.replace(/:(\d)(?=[:.,]|$)/g,':0$1');
    if(!/^\d{1,6}(?::[0-5]\d){0,2}(?:[.,]\d{1,3})?$/.test(s))return null;
    const n=s.replace(',','.').split(':').reduce((a,b)=>a*60+Number(b),0);
    return Number.isFinite(n)&&n>=0&&n<=360000?n:null;
  }
  function displayTime(position,duration,remaining=false){
    const pos=Number.isFinite(position)?Math.max(0,position):0,finite=Number.isFinite(duration)&&duration>0;
    return (remaining&&finite?'-'+clock(Math.max(0,duration-pos)*1000):clock(pos*1000))+' / '+(duration===Infinity?'LIVE':clock(duration*1000));
  }
  const TS = /^\s*(?:(\d{1,3}):)?([0-5]?\d):([0-5]\d)[,.](\d{1,3})(?=\s|$)/;
  function toMs(h, m, s, f) { return ((+h * 60 + +m) * 60 + +s) * 1000 + +String(f).padEnd(3, '0'); }
  function vttTime(ms) {
    ms = Math.max(0, Math.round(ms));
    const h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, s = Math.floor(ms / 1000) % 60, f = ms % 1000;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(f).padStart(3, '0')}`;
  }
  const cleanText = (t) => t.replace(/\{\\[^}]*\}/g, '').replace(/\\N/g, '\n').replace(/\\n/g, '\n').replace(/\0/g, '').replace(/\n(?:[\t ]*\n)+/g, '\n').trim();

  // Some SRT writers omit the blank line between numbered cues. Recover only
  // consecutive indexes with a real timestamp pair, never split WebVTT comments.
  function* subtitleBlocks(src, webVtt) {
    for (const block of src.split(/\n[\t ]*\n+/)) {
      if (webVtt || !/^\s*\d{1,9}[ \t]*\n/.test(block)) { yield block; continue; }
      const lines = block.trimStart().split('\n');
      let start = 0;
      for (let i = 3; i + 1 < lines.length; i++) {
        if (!/^\d{1,9}$/.test(lines[i].trim()) || +lines[i] !== +lines[start] + 1) continue;
        const pair = lines[i + 1].split('-->');
        if (pair.length !== 2 || !TS.test(pair[0]) || !TS.test(pair[1])) continue;
        yield lines.slice(start, i).join('\n');
        start = i;
        i += 2;
      }
      yield start ? lines.slice(start).join('\n') : block;
    }
  }

  // SubRip (.srt) or WebVTT text -> WebVTT text, every cue moved by shiftMs (negative = earlier). Cues that would start before 0 are clamped.
  function srtToVtt(text, shiftMs, scale=1) {
    scale=Number.isFinite(Number(scale))?Math.max(.5,Math.min(2,Number(scale))):1;
    const shift = Number.isFinite(Number(shiftMs)) ? Math.max(-3600000, Math.min(3600000, Number(shiftMs))) : 0;
    const src = String(text || '').replace(/^﻿/, '').replace(/\r\n?/g, '\n').replace(/^WEBVTT[^\n]*\n/, '');
    const out = ['WEBVTT', ''];
    let cues = 0; const entries = [];
    for (const block of subtitleBlocks(src, /^\uFEFF?WEBVTT(?:\s|$)/.test(text))) {
      if (/^(NOTE(?:\s|$)|STYLE(?:\s|$)|REGION(?:\s|$))/.test(block.trimStart())) continue;
      const lines = block.split('\n').filter((l, i, a) => !(i === 0 && /^\d+$/.test(l.trim()) && a.length > 1 && /-->/.test(a[1])));
      const k = lines.findIndex((l) => l.includes('-->'));
      if (k < 0) continue;
      const parts = lines[k].split('-->');
      const a = TS.exec(parts[0]), b = TS.exec(parts[1] || '');
      if (!a || !b) continue;
      // Compare on the same millisecond grid used by WebVTT and SRT.
      const s = Math.round(toMs(a[1] || 0, a[2], a[3], a[4])*scale + shift);
      const e = Math.round(toMs(b[1] || 0, b[2], b[3], b[4])*scale + shift);
      if (e <= 0 || e <= s) continue;
      const body = cleanText(lines.slice(k + 1).join('\n'));
      if (!body) continue;
      const settings = parts[1].slice(b[0].length).trim().split(/\s+/).filter(x => /^(?:align|line|position|size|vertical):[-a-z0-9.,%]+$/i.test(x)).join(' ');
      out.push(`${vttTime(s)} --> ${vttTime(e)}${settings ? ' ' + settings : ''}`, body, '');
      entries.push({start: Math.max(0,s)/1000, end:e/1000, text:body, settings});
      if (++cues >= LIMITS.cues) break;
    }
    return { vtt: out.join('\n') + '\n', cues, entries };
  }

  // Advanced SubStation (.ass / .ssa): dialogue lines only, styling is dropped.
  function assToSrt(text) {
    const lines = String(text || '').replace(/^﻿/, '').split(/\r?\n/);
    let fmt = null, inEvents = false; const out = []; let n = 0;
    const t = (v) => { const m = /(\d+):(\d{2}):(\d{2})[.](\d{1,2})/.exec(v); return m ? `${String(m[1]).padStart(2, '0')}:${m[2]}:${m[3]},${String(m[4]).padEnd(3, '0')}` : null; };
    for (const l of lines) {
      if (/^\[events\]/i.test(l)) { inEvents = true; continue; }
      if (/^\[/.test(l)) inEvents = false;
      if (!inEvents) continue;
      if (/^format:/i.test(l)) { fmt = l.slice(7).split(',').map((x) => x.trim().toLowerCase()); continue; }
      if (!/^dialogue:/i.test(l) || !fmt) continue;
      const cols = l.slice(9).split(','), iS = fmt.indexOf('start'), iE = fmt.indexOf('end'), iT = fmt.indexOf('text');
      if (iS < 0 || iE < 0 || iT < 0) continue;
      const a = t(cols[iS]), b = t(cols[iE]), body = cleanText(cols.slice(iT).join(','));
      if (a && b && body) out.push(`${++n}\n${a} --> ${b}\n${body}\n`);
      if (n >= LIMITS.cues) break;
    }
    return out.join('\n');
  }

  // MicroDVD text uses frame numbers; optional {1}{1} header supplies FPS.
  // Never treat image-based VobSub .sub as text.
  function microDvdToVtt(text,shiftMs,scale=1,fps=0) {
    const lines=String(text||'').replace(/^\uFEFF/,'').split(/\r?\n/);
    let rate=Number(fps),start=0;
    const header=/^\{(?:0|1)\}\{(?:0|1)\}(\d+(?:\.\d+)?)\s*$/.exec(lines[0]||'');
    if(header){if(!(rate>0))rate=Number(header[1]);start=1;}
    if(!Number.isFinite(rate)||rate<10||rate>120)return {vtt:'WEBVTT\n\n',cues:0,entries:[],needsFps:true};
    const out=[];
    for(let i=start;i<lines.length&&out.length<LIMITS.cues;i++){
      const match=/^\{(\d{1,9})\}\{(\d{1,9})\}(.*)$/.exec(lines[i]);
      if(!match)continue;
      const a=Number(match[1]),b=Number(match[2]);if(b<=a||b/rate>3600000)continue;
      const body=match[3].replace(/\{[a-zA-Z]:[^}]{0,80}\}/g,'').replace(/\|/g,'\n').trim();
      if(body)out.push(vttTime(a*1000/rate)+' --> '+vttTime(b*1000/rate)+'\n'+body+'\n');
    }
    return srtToVtt(out.join('\n'),shiftMs,scale);
  }
  function ttmlSeconds(value){
    const s=String(value||'').trim();
    let m=/^(\d{1,3}):([0-5]\d):([0-5]\d)(?:\.(\d{1,6}))?$/.exec(s);
    if(m)return +m[1]*3600+ +m[2]*60+ +m[3]+Number('0.'+(m[4]||0));
    m=/^(\d+(?:\.\d+)?)(ms|h|m|s)$/.exec(s);
    if(!m)return null;const t=Number(m[1])*({ms:.001,h:3600,m:60,s:1}[m[2]]);return Number.isFinite(t)&&t<=3600000?t:null;
  }
  // Simple absolute media-time TTML profile. No DTD/external entities,
  // frame/tick units, sequential containers, ancestor timing or timed spans.
  function ttmlToVtt(text,shiftMs,scale){
    const empty=()=>({vtt:'WEBVTT\n\n',cues:0,entries:[]});
    if(typeof DOMParser==='undefined'||typeof text!=='string'||text.length>5*1024*1024||/<!DOCTYPE|<!ENTITY/i.test(text))return empty();
    const doc=new DOMParser().parseFromString(text,'application/xml'),root=doc.documentElement;
    if(!root||root.localName!=='tt'||!['http://www.w3.org/ns/ttml','http://www.w3.org/2006/10/ttaf1',''].includes(root.namespaceURI||'')||doc.getElementsByTagName('parsererror').length)return empty();
    const nodes=Array.from(root.getElementsByTagName('*'));if(nodes.length>80000)return empty();
    const out=[],timing=n=>n.hasAttribute('begin')||n.hasAttribute('end')||n.hasAttribute('dur')||n.getAttribute('timeContainer')==='seq';
    function body(p){
      const parts=[],stack=[...p.childNodes].reverse();let count=0;
      while(stack.length){const n=stack.pop();if(++count>10000)return null;
        if(n.nodeType===3||n.nodeType===4)parts.push(n.nodeValue||'');
        else if(n.nodeType===1){if(timing(n)||!['span','br'].includes(n.localName))return null;if(n.localName==='br')parts.push('\n');else for(let i=n.childNodes.length-1;i>=0;i--)stack.push(n.childNodes[i]);}
      }
      return parts.join('').split('\n').map(s=>s.replace(/[\t\r ]+/g,' ').trim()).filter(Boolean).join('\n').replace(/[<>&]/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;'}[c]));
    }
    for(const p of nodes){if(p.localName!=='p')continue;
      let parent=p.parentElement,unsupported=false,depth=0;while(parent){if(timing(parent)||++depth>64){unsupported=true;break;}parent=parent.parentElement;}
      if(unsupported||p.getAttribute('timeContainer')==='seq')continue;
      const start=ttmlSeconds(p.getAttribute('begin')),end=ttmlSeconds(p.getAttribute('end')),dur=ttmlSeconds(p.getAttribute('dur'));
      const finish=end??(start!==null&&dur!==null?start+dur:null);
      if(start===null||finish===null||finish<=start||finish>3600000)continue;
      const value=body(p);if(!value)continue;
      out.push(vttTime(start*1000)+' --> '+vttTime(finish*1000)+'\n'+value+'\n');if(out.length>=LIMITS.cues)break;
    }
    return srtToVtt(out.join('\n'),shiftMs,scale);
  }
  function subtitleToVtt(text, ext, shiftMs, scale=1, fps=0) {
    const e = String(ext || '').toLowerCase();
    if(e==='sub')return microDvdToVtt(text,shiftMs,scale,fps);
    if(e==='ttml'||e==='dfxp')return ttmlToVtt(text,shiftMs,scale);
    return srtToVtt(e === 'ass' || e === 'ssa' ? assToSrt(text) : text, shiftMs, scale);
  }

  // Two correspondences map original subtitle time to actual video time.
  // Reject implausible drift and ambiguous or reversed markers.
  function twoPointSync(a,b){
    if(!a||!b||![a.subtitle,a.video,b.subtitle,b.video].every(Number.isFinite)||Math.min(a.subtitle,a.video,b.subtitle,b.video)<0)return null;
    const ds=b.subtitle-a.subtitle,dv=b.video-a.video;
    if(ds<2||dv<=0)return null;
    const scale=dv/ds,delay=a.video-a.subtitle*scale;
    if(scale<.5||scale>2||Math.abs(delay)>3600)return null;
    return {scale,delay};
  }
  // Preview an actual visible instant of the transformed cue, never seek
  // a clipped/out-of-range cue or a nonseekable stream.
  function cuePreviewTime(cue,scale,delay,duration){
    if(!cue||![cue.start,cue.end,scale,delay,duration].every(Number.isFinite)||scale<.5||scale>2||Math.abs(delay)>3600||cue.start<0||cue.end<=cue.start||duration<=0)return null;
    const start=Math.max(0,cue.start*scale+delay),end=Math.min(duration,cue.end*scale+delay);
    if(end<=start)return null;
    return start+(end-start)/2;
  }
  function editCue(entries,index,patch){
    if(!Array.isArray(entries)||!Number.isInteger(index)||index<0||index>=entries.length||!patch)return null;
    const {start,end}=patch;
    if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end<=start||end>3599999||end-start<.05||typeof patch.text!=='string'||patch.text.length>4000)return null;
    const text=patch.text.replace(/\r\n?/g,'\n').replace(/\0/g,'').replace(/\n(?:[\t ]*\n)+/g,'\n').trim();
    if(!text||text.includes('-->'))return null;
    return entries.map((c,i)=>i===index?{...c,start:Math.round(start*1000)/1000,end:Math.round(end*1000)/1000,text}:c);
  }
  // Independent subtitle document: no media owner, no native track mutation.
  // Immutable revisions allow a bounded one-step undo without a second parser.
  function subtitleDraftChange(entries,action,index,patch){
    if(!Array.isArray(entries)||entries.length>LIMITS.cues)return null;
    if(action==='edit'){
      const next=editCue(entries,index,patch);
      return next?{entries:next,index}:null;
    }
    if(action==='delete'){
      if(!Number.isInteger(index)||index<0||index>=entries.length)return null;
      const next=entries.slice();next.splice(index,1);
      return {entries:next,index:Math.min(index,next.length-1)};
    }
    if(action==='add'&&entries.length<LIMITS.cues){
      const validated=editCue([{start:0,end:1,text:'',settings:''}],0,patch);
      if(!validated)return null;
      const cue=validated[0],next=entries.slice();
      const position=next.findIndex(c=>c.start>cue.start);
      const at=position<0?next.length:position;next.splice(at,0,cue);
      return {entries:next,index:at};
    }
    return null;
  }
  function exportSubtitles(entries,format='srt'){
    if(!['srt','vtt'].includes(format)||!Array.isArray(entries))return '';
    const out=format==='vtt'?['WEBVTT','']:[];
    let count=0;
    for(const cue of entries.slice(0,LIMITS.cues)){
      if(!cue||!Number.isFinite(cue.start)||!Number.isFinite(cue.end)||cue.start<0||typeof cue.text!=='string')continue;
      if(Math.round(cue.end*1000)<=Math.round(cue.start*1000)||Math.round(cue.end*1000)>=3600000000)continue;
      const body=cue.text.replace(/\0/g,'').replace(/\r\n?/g,'\n').replace(/\n(?:[\t ]*\n)+/g,'\n').trim();if(!body)continue;
      const ts=n=>format==='srt'?vttTime(n*1000).replace('.',','):vttTime(n*1000);
      if(format==='srt')out.push(String(++count));else count++;
      const settings=format==='vtt'&&typeof cue.settings==='string'?cue.settings.split(/\s+/).filter(x=>/^(?:align|line|position|size|vertical):[-a-z0-9.,%]+$/i.test(x)).join(' '):'';
      out.push(ts(cue.start)+' --> '+ts(cue.end)+(settings?' '+settings:''),body,'');
    }
    return count?out.join('\n')+'\n':'';
  }
  // Conservative single-episode recognition; do not guess multi-episode ranges.
  function releaseInfo(value){
    const raw=String(value||'').split(/[\\/]/).pop().slice(0,400).replace(/\.(mkv|mp4|avi|mov|wmv|webm|m4v|srt|vtt|ass|ssa)$/i,'');
    const ep=/(?:^|[ ._-])(?:s(\d{1,2})e(\d{1,3})|(\d{1,2})x(\d{1,3}))(?=$|[ ._-]|e\d)/i.exec(raw);
    const rest=ep?raw.slice(ep.index+ep[0].length):'';
    const multiple=!!ep&&/^(?:e\d|[ ._-]+(?:e\d|s\d{1,2}e\d|\d{1,2}x\d)|-\d)/i.test(rest);
    const words=raw.replace(/_/g,' ');
    const source=/\bweb[ .-]?dl\b/i.test(words)?'WEB-DL':/\bweb[ .-]?rip\b/i.test(words)?'WEBRip':/\bblu[ .-]?ray\b|\bbdrip\b|\bbrrip\b/i.test(words)?'BluRay':/\bhdtv\b/i.test(words)?'HDTV':'';
    const resolution=/\b(2160p|1080p|720p|480p|4k)\b/i.exec(words)?.[1]?.toLowerCase()||'';
    const group=/-([a-z0-9]{2,20})$/i.exec(raw)?.[1]?.toLowerCase()||'';
    const cut=ep?ep.index:raw.search(/(?:[ ._-]+)(?:2160p|1080p|720p|480p|4k|web[ ._-]?dl|web[ ._-]?rip|blu[ ._-]?ray|hdtv)(?=$|[ ._-])/i);
    const title=(cut>=0?raw.slice(0,cut):raw).replace(/[._]+/g,' ').replace(/\s+/g,' ').trim();
    return {title,season:ep&&!multiple?Number(ep[1]||ep[3]):null,episode:ep&&!multiple?Number(ep[2]||ep[4]):null,multiple,source,resolution,group};
  }
  function releaseScore(video,candidate){
    const a=releaseInfo(video),b=releaseInfo(candidate);
    // A season pack or multi-episode subtitle is not an exact single-episode candidate.
    if(a.season!==null&&(b.multiple||(b.season!==null&&(a.season!==b.season||a.episode!==b.episode))))return -1000;
    let score=0;
    if(a.season!==null&&b.season===a.season&&b.episode===a.episode)score+=50;
    if(a.source&&b.source)score+=a.source===b.source?20:-15;
    if(a.resolution&&b.resolution)score+=a.resolution===b.resolution?5:-3;
    if(a.group&&b.group&&a.group===b.group)score+=25;
    return score;
  }
  function subtitleLanguages(value){const supported=['el','en','fr','de','it','es'];return Array.isArray(value)?[...new Set(value.filter(x=>supported.includes(x)))].slice(0,6):['el','en'];}
  function preferredSubtitle(sources,languages=['el','en']) {
    const aliases={el:['el','ell','gre','gr','greek'],en:['en','eng','english'],fr:['fr','fra','fre','french'],de:['de','deu','ger','german'],it:['it','ita','italian'],es:['es','spa','spanish']};
    const rows=Array.isArray(sources)?sources:[];
    for(const l of subtitleLanguages(languages)){if(typeof l!=='string')continue;const tokens=aliases[l.toLowerCase()]||[l.toLowerCase()];const i=rows.findIndex(s=>typeof s?.name==='string'&&s.name.replace(/\.[^.]+$/,'').toLowerCase().split(/[. _-]/).some(x=>tokens.includes(x)));if(i>=0)return i;}
    return rows.length?0:-1;
  }
  // Resume position: remembered after the first 5 s, forgotten when the end is near (last 10 s or 95 %).
  function resumeAction(posMs, durMs) {
    if (!Number.isFinite(durMs) || !Number.isFinite(posMs) || !(durMs > 0) || posMs < 0) return 'keep';
    if (posMs < 5000) return 'clear';
    if (durMs - posMs < 10000 || posMs / durMs > 0.95) return 'clear';
    return 'save';
  }

  // Periodic checkpoints skip small advances; explicit pause/close checkpoints
  // save exact position. Return null if no persistent change is needed.
  function resumeUpdate(map,file,pos,dur,force=false){
    if(typeof file!=='string'||!file||!map||typeof map!=='object'||Array.isArray(map))return null;
    const act=resumeAction(pos,dur),old=Object.hasOwn(map,file)?map[file]:null;
    if(act==='keep')return null;
    if(act==='clear'){if(old===null)return null;const next={...map};delete next[file];return next;}
    const value=Math.round(pos);
    if(old===value||(!force&&Number.isFinite(old)&&Math.abs(value-old)<15000))return null;
    const next={...map};delete next[file];Object.defineProperty(next,file,{value,enumerable:true,writable:true,configurable:true});return limitResume(next);
  }
  // Music: the track that was playing when the app closed comes back where it was. A short song that is
  // skipped starts over next time; long recordings (10 minutes or more) keep their place per file.
  const LONG_AUDIO_MS=600000;
  function musicResumeState(value){
    const ok=value&&typeof value==='object'&&!Array.isArray(value);
    const positions={};
    if(ok&&value.positions&&typeof value.positions==='object'&&!Array.isArray(value.positions))
      for(const [file,pos] of Object.entries(value.positions))if(Number.isFinite(pos)&&pos>0)Object.defineProperty(positions,file,{value:pos,enumerable:true,writable:true,configurable:true});
    return {last:ok&&typeof value.last==='string'?value.last:'',positions};
  }
  function musicResumeSave(state,file,pos,dur){
    if(typeof file!=='string'||!file)return null;
    const map=resumeUpdate(state.positions,file,pos,dur,true);
    if(!map&&state.last===file)return null;
    return {last:file,positions:map||state.positions};
  }
  function musicResumeLeave(state,file,dur){
    if(dur>=LONG_AUDIO_MS||typeof file!=='string'||!Object.hasOwn(state.positions,file))return null;
    const positions={...state.positions};delete positions[file];
    return {last:state.last,positions};
  }
  function pushRecent(list, p, max) {
    const l = (Array.isArray(list) ? list : []).filter((x) => x !== p);
    l.unshift(p);
    return l.slice(0, max || LIMITS.recent);
  }
  function addBookmark(list, p, ms) {
    const l = Array.isArray(list) ? list.slice() : [];
    const t = Math.round(ms);
    if (!l.some((b) => b.path === p && Math.abs(b.ms - t) < 1000)) l.push({ path: p, ms: t });
    return l.slice(-LIMITS.bookmarks);
  }
  // Optional labels remain compatible with older path/ms-only bookmarks.
  function normalizeBookmarkLabel(value){
    if(typeof value!=='string'||value.length>120||/[\u0000-\u001f\u007f]/.test(value))return null;
    return value.trim();
  }
  function renameBookmark(list,p,ms,expected,label){
    const value=normalizeBookmarkLabel(label);
    if(value===null||!Array.isArray(list)||typeof p!=='string'||!Number.isFinite(ms))return null;
    const matches=list.filter(b=>b&&b.path===p&&b.ms===ms);
    if(matches.length!==1||(normalizeBookmarkLabel(matches[0].label)||'')!==expected)return null;
    return list.map(b=>{
      if(b!==matches[0])return b;
      const next={...b};
      if(value)next.label=value;else delete next.label;
      return next;
    });
  }
  function sortedBookmarks(list, p) { return (Array.isArray(list) ? list : []).filter(b=>b&&b.path===p&&Number.isFinite(b.ms)&&b.ms>=0&&b.ms<=360000000).sort((a,b)=>a.ms-b.ms); }
  function bookmarkNeighbor(list,p,position,duration,direction){
    if(![-1,1].includes(direction)||playbackPositionMs(position,duration)===null)return null;
    const rows=sortedBookmarks(list,p).filter(b=>b.ms<=duration);
    return (direction===1?rows.find(b=>b.ms>position+500):rows.reverse().find(b=>b.ms<position-500))||null;
  }
  function clearFileBookmarks(list,p){
    return Array.isArray(list)&&typeof p==='string'&&p?list.filter(b=>!b||b.path!==p):list;
  }
  function limitResume(map) {
    const e = Object.entries(map || {});
    return Object.fromEntries(e.slice(Math.max(0, e.length - LIMITS.resume)));
  }
  // A path from storage is only offered for playback when it looks like something the main process would serve.
  const playable = (p) => typeof p === 'string' && ((isUrl(p)&&clipboardUrl(p)!==null) || (/^[A-Za-z]:[\\/]/.test(p) && !p.slice(2).includes(':') && kindOf(p) !== '')) && p.length < 2048 && !/[\0\r\n]/.test(p);
  // Classification/routing only, never a permission grant or decoded-stream proof.
  // Preserve intentional repeats and order within each legacy queue.
  function localSelection(paths){
    const audio=[],video=[];let first='';
    for(const p of Array.isArray(paths)?paths.slice(0,LIMITS.playlist):[]){
      if(!playable(p)||isUrl(p))continue;
      const kind=kindOf(p);if(!kind)continue;
      if(!first)first=kind;
      (kind==='audio'?audio:video).push(p);
    }
    return {first,audio,video};
  }

  // Stream inventory, not successful decoding evidence. Only browser-compatible
  // ambiguous containers can be routed to music; retain native fallback otherwise.
  const ambiguousLocal=p=>!isUrl(p)&&['mp4','m4v','mov','webm','ogg','oga','opus','m4a'].includes(extOf(p));
  function streamKind(p,info){
    const hint=kindOf(p);
    if(!ambiguousLocal(p)||!info||!Array.isArray(info.audio))return hint;
    if(info.video&&typeof info.video.codec==='string'&&info.video.codec)return 'video';
    if(info.video===null&&info.audio.some(a=>a&&typeof a.codec==='string'&&a.codec))return 'audio';
    return hint;
  }
  function sourceSelection(paths,overrides=new Map(),allowUrls=false,urlFallback='video'){
    const rows=[];
    for(const raw of Array.isArray(paths)?paths.slice(0,LIMITS.mixed):[]){
      if(!playable(raw))continue;
      if(isUrl(raw)){
        if(!allowUrls)continue;
        const p=clipboardUrl(raw);if(!p)continue;
        const ext=extOf(new URL(p).pathname);
        const kind=AUDIO.includes(ext)?'audio':VIDEO.includes(ext)?'video':urlFallback==='audio'?'audio':'video';
        rows.push({kind,path:p});
      }else{
        const kind=overrides.get(raw)||kindOf(raw);
        if(['audio','video'].includes(kind))rows.push({kind,path:raw});
      }
    }
    return {rows,first:rows[0]?.kind||'',audio:rows.filter(r=>r.kind==='audio').map(r=>r.path),video:rows.filter(r=>r.kind==='video').map(r=>r.path)};
  }
  // Preserve order and repetitions across selected playlists, with a single
  // batch limit. Admission still goes through sourceSelection and the player.
  function mixedPlaylistPaths(lists){
    const paths=[];
    for(const list of Array.isArray(lists)?lists.slice(0,20):[]){
      if(!Array.isArray(list?.items))continue;
      for(const p of list.items.slice(0,5000)){
        if(!playable(p)||isUrl(p)&&!clipboardUrl(p)||!isUrl(p)&&!['audio','video'].includes(kindOf(p)))continue;
        paths.push(p);
        if(paths.length===LIMITS.mixed)return paths;
      }
    }
    return paths;
  }
  function admittedOrder(rows,audioCount,videoCount){
    const left={audio:audioCount,video:videoCount},order=[];
    for(const row of rows){if(left[row.kind]>0){left[row.kind]--;order.push(row.kind);}}
    return order;
  }
  // Type slots reference the two existing source stores by occurrence index.
  // They never deduplicate paths, nor duplicate source data or grant access.
  function mixedOrder(order,audioCount,videoCount){
    const left={audio:audioCount,video:videoCount},out=[];
    for(const kind of Array.isArray(order)?order:[]){
      if((kind==='audio'||kind==='video')&&left[kind]>0){out.push(kind);left[kind]--;}
    }
    for(const kind of ['audio','video'])for(let i=0;i<left[kind];i++)out.push(kind);
    return out;
  }
  function mixedRows(order,audio,video){
    const lists={audio,video},index={audio:0,video:0};
    return mixedOrder(order,audio.length,video.length).map(kind=>{const i=index[kind]++;return {kind,index:i,source:lists[kind][i]};});
  }
  // Reorder occurrences, not source strings: identical paths remain distinct.
  function mixedReorder(rows,mode,from,to,filter='all'){
    if(filter==='audio'||filter==='video'){
      const slots=rows.map((r,i)=>r.kind===filter?i:-1).filter(i=>i>=0);
      if(mode==='move'&&(!slots.includes(from)||!slots.includes(to)))return null;
      const ordered=mixedReorder(slots.map(i=>rows[i]),mode,slots.indexOf(from),slots.indexOf(to));
      if(!ordered)return null;
      const out=rows.slice();slots.forEach((slot,i)=>out[slot]=ordered[i]);return out;
    }
    const out=rows.slice();
    if(mode==='title')return out.sort((a,b)=>String(a.kind==='audio'?a.source.name:titleOf(a.source)).localeCompare(String(b.kind==='audio'?b.source.name:titleOf(b.source)),undefined,{numeric:true,sensitivity:'base'}));
    if(mode!=='move'||!Number.isInteger(from)||!Number.isInteger(to)||from<0||to<0||from>=out.length||to>=out.length)return null;
    out.splice(to,0,out.splice(from,1)[0]);return out;
  }
  function queuePermutation(items,selected,indices){
    if(!Array.isArray(indices)||indices.length!==items.length||new Set(indices).size!==items.length||indices.some(i=>!Number.isInteger(i)||i<0||i>=items.length))return null;
    return {items:indices.map(i=>items[i]),selected:indices.indexOf(selected)};
  }
  function removeMixedSlot(order,kind,index){
    let n=0;return order.filter(k=>k!==kind||n++!==index);
  }
  function mixedBatchOrder(paths,audioCount,videoCount){
    const left={audio:audioCount,video:videoCount},order=[];
    for(const p of Array.isArray(paths)?paths.slice(0,LIMITS.playlist):[]){
      if(!playable(p)||isUrl(p))continue;
      const k=kindOf(p);if(left[k]>0){order.push(k);left[k]--;}
    }
    return order;
  }
  // V2 stores the ordered source records together in one localStorage value.
  // Never serialize File objects, object URLs, artwork, or native tickets.
  const mixedModes=['off','list','file','shuffle'];
  const validMixedId=id=>typeof id==='string'&&/^[0-9a-f]{32}$/.test(id);
  // A file's persisted resume position is path-based; live parked state
  // (unsaved subtitles, position, FX) belongs to one queue occurrence.
  function parkedOccurrence(state,path,id){
    return !!state&&validMixedId(id)&&state.id===id&&state.path===path;
  }
  function validMixedSnapshot(value){
    if(!value||value.version!==2||!mixedModes.includes(value.mode)||!Array.isArray(value.rows)||value.rows.length>100000)return false;
    let videos=0,identified=0;const ids=new Set();
    for(const row of value.rows){
      if(!row||typeof row!=='object')return false;
      if(Object.hasOwn(row,'id')){
        if(!validMixedId(row.id)||ids.has(row.id))return false;
        ids.add(row.id);identified++;
      }
      if(row.kind==='video'){if(++videos>LIMITS.playlist||!playable(row.source))return false;}
      else if(row.kind==='audio'){
        const s=row.source;if(!s||typeof s.name!=='string')return false;
        if(typeof s.path==='string'&&s.path){
          if(s.url!==null||/[\x00-\x1f\x7f]/.test(s.path)||/^[\\/]{2}/.test(s.path)||!(/^[a-z]:[\\/]/i.test(s.path)&&!s.path.slice(2).includes(':')||s.path.startsWith('/')))return false;
        }else if(s.path!==null||typeof s.url!=='string'||!s.url||/[\x00-\x1f\x7f]/.test(s.url)||!clipboardUrl(s.url))return false;
      }else return false;
    }
    // Old V2 snapshots have no IDs. New snapshots must identify every row.
    return identified===0||identified===value.rows.length;
  }
  function mixedSnapshot(rows,mode){
    const value={version:2,mode,rows:[]};
    for(const row of rows){
      const identity=row.id===undefined?{}:{id:row.id};
      if(row.kind==='video')value.rows.push({...identity,kind:'video',source:row.source});
      else if(row.kind==='audio'&&(row.source.path||row.source.url))value.rows.push({...identity,kind:'audio',source:{path:row.source.path||null,url:row.source.path?null:row.source.url,name:row.source.name}});
    }
    return validMixedSnapshot(value)?value:null;
  }
  function mixedProjection(value){
    if(!validMixedSnapshot(value))return null;
    const audio=[],video=[],order=[],audioIds=[],videoIds=[];
    for(const row of value.rows){
      order.push(row.kind);
      (row.kind==='audio'?audio:video).push(row.source);
      (row.kind==='audio'?audioIds:videoIds).push(row.id||null);
    }
    return {audio,video,order,audioIds,videoIds,mode:value.mode};
  }
  // Named lists reuse the old storage key. Legacy arrays remain readable;
  // typed snapshots preserve the decoded kind of ambiguous containers.
  function validSavedLists(value){
    return !!value&&typeof value==='object'&&!Array.isArray(value)&&Object.values(value).every(row=>
      Array.isArray(row)?row.every(p=>typeof p==='string'):validMixedSnapshot(row)&&row.rows.length<=2*LIMITS.playlist);
  }
  function savedListPlan(value){
    let rows;
    if(Array.isArray(value)){
      if(value.length>LIMITS.playlist||!value.every(playable))return null;
      rows=value.map(path=>({kind:'video',path}));
    }
    else if(validMixedSnapshot(value)&&value.rows.length<=2*LIMITS.playlist){
      rows=value.rows.map(row=>({kind:row.kind,path:row.kind==='video'?row.source:row.source.path||row.source.url}));
      if(rows.some(row=>!playable(row.path)))return null;
    }else return null;
    return {rows,first:rows[0]?.kind||'',audio:rows.filter(r=>r.kind==='audio').map(r=>r.path),video:rows.filter(r=>r.kind==='video').map(r=>r.path),mode:Array.isArray(value)?null:value.mode};
  }
  // What plays after the current item. mode: off | list | file | shuffle. rnd: a number in [0,1) (injected for tests).
  function nextIndex(mode, idx, len, rnd) {
    if (len <= 0) return -1;
    if (mode === 'file') return idx;
    if (mode === 'shuffle') { if (len === 1) return 0; let k = Math.floor((rnd == null ? Math.random() : rnd) * (len - 1)); if (k >= idx) k++; return Math.min(k, len - 1); }
    if (idx < len - 1) return idx + 1;
    return mode === 'list' ? 0 : -1;
  }
  // Share completion policy across native and Chromium; manual stop is not EOF.
  function playbackEndDecision(mode,idx,len,stopAfter,rnd){
    if(stopAfter)return {action:'stop',consumeStopAfter:true};
    if(!Number.isInteger(idx)||idx<0||idx>=len)return {action:'stop',consumeStopAfter:false};
    const next=nextIndex(mode,idx,len,rnd);
    return next<0?{action:'stop',consumeStopAfter:false}:next===idx?{action:'replay',consumeStopAfter:false}:{action:'advance',index:next,consumeStopAfter:false};
  }
  // Picture controls: values are percentages (100 = unchanged); rotate in degrees; flips are booleans. Returns the CSS filter / transform strings.
  function pictureCss(p, boxW, boxH) {
    const c = (v, lo, hi) => Math.min(hi, Math.max(lo, Number.isFinite(Number(v)) ? Number(v) : 100));
    const filter = (c(p.brightness, 50, 150) === 100 && c(p.contrast, 50, 150) === 100 && c(p.saturation, 0, 200) === 100) ? ''
      : `brightness(${c(p.brightness, 50, 150)}%) contrast(${c(p.contrast, 50, 150)}%) saturate(${c(p.saturation, 0, 200)}%)`;
    const rot = [0, 90, 180, 270].includes(Number(p.rotate)) ? Number(p.rotate) : 0;
    const k = rot === 90 || rot === 270 ? (boxW > 0 && boxH > 0 ? Math.min(boxW / boxH, boxH / boxW) : 0.56) : 1;
    const parts = [];
    const zoom=Number.isFinite(p.zoom)?Math.max(1,Math.min(2,p.zoom)):1;
    if(zoom!==1)parts.push(`scale(${zoom})`);
    if (rot) parts.push(`rotate(${rot}deg)`);
    if (k !== 1) parts.push(`scale(${Math.round(k * 1000) / 1000})`);
    if (p.flipH) parts.push('scaleX(-1)');
    if (p.flipV) parts.push('scaleY(-1)');
    return { filter, transform: parts.join(' ') };
  }
  // A-B loop state machine: none -> A set -> loop A..B -> none.
  function videoSleepMinutes(value){
    if(typeof value!=='string')return null;
    const s=value.trim();
    return /^\d{1,3}$/.test(s)&&Number(s)<=480?Number(s):null;
  }
  function exportAB(state,duration){
    if(state?.stage!=='loop'||!Number.isFinite(duration)||duration<=0||!Number.isFinite(state.a)||!Number.isFinite(state.b)||state.a<0||state.b>duration||state.b>360000||state.b-state.a<=0.2)return null;
    const start=Math.round(state.a*1000)/1000,end=Math.round(state.b*1000)/1000;
    return end>start?{start,end}:null;
  }
  // One model for the existing loop engine and the visual timeline.
  function timelineModel(duration,position,state,chapterRows=[]){
    if(!Number.isFinite(duration)||duration<=0)return null;
    const percent=n=>Math.max(0,Math.min(100,n/duration*100));
    const a=state?.stage!=='off'&&Number.isFinite(state?.a)&&state.a>=0&&state.a<=duration?state.a:null;
    const range=exportAB(state,duration);
    const markers=Array.isArray(chapterRows)?chapterRows.slice(0,256).filter(r=>Number.isFinite(r?.start)&&r.start>=0&&r.start<=duration).map(r=>({time:r.start,percent:percent(r.start)})):[];
    return {duration,position:Math.max(0,Math.min(duration,Number.isFinite(position)?position:0)),percent:percent(Number.isFinite(position)?position:0),a:a===null?null:percent(a),b:range?percent(range.end):null,range,markers};
  }
  function timelineRange(start,end,duration){
    const a=parseSeekTime(start),b=parseSeekTime(end);
    if(a===null||b===null)return null;
    const state={stage:'loop',a,b};
    return exportAB(state,duration)?state:null;
  }
  function abStep(state, nowSec) {
    if (!state || state.stage === 'off') return { stage: 'a', a: nowSec, b: 0 };
    if (state.stage === 'a') return nowSec > state.a + 0.2 ? { stage: 'loop', a: state.a, b: nowSec } : state;
    return { stage: 'off', a: 0, b: 0 };
  }

  function audioDecodeState(decoded,probe){
    if(Number.isFinite(decoded)&&decoded>0)return 'decoded';
    if(decoded!==0)return 'unknown';
    if(!Array.isArray(probe?.audio))return 'unknown';
    if(probe.audio.length)return 'missing-decode';
    // Empty probe results alone do not prove an audio-free container.
    return probe.video&&probe.video.codec?'no-stream':'unknown';
  }
  // Three percentage values encoded in a single bounded integer so a
  // slider update/reset travels atomically through the existing native pipe.
  // The shared view control offers fixed VLC-specific choices. Scale is
  // source-pixel-relative in VLC, not Chromium's fit-relative CSS zoom.
  const nativeViews=Object.freeze(['contain','aspect-4-3','aspect-16-9','aspect-21-9','crop-4-3','crop-16-9','crop-21-9','scale-100','scale-150','scale-200']);
  function nativeViewCode(value){const i=nativeViews.indexOf(value);return i<0?null:i;}
  // One selected editor source only; never cache the whole subtitle library.
  function subtitleEditorSource(previous,track,fps){
    if(!track)return null;
    if(previous&&previous.track===track&&previous.text===track.text&&previous.ext===track.ext&&previous.fps===fps)return previous;
    const parsed=subtitleToVtt(track.text,track.ext,0,1,fps);
    return {track,text:track.text,ext:track.ext,fps,entries:parsed.entries,needsFps:parsed.needsFps===true};
  }
  // A video-only VLC graph can report volume zero without an audio output.
  // Never import that value or an unconfirmed initial state into the next
  // player. Keep the last known user/player settings, not physical proof.
  function nativeAudioState(engine,status,previous){
    if(!status||!Number.isInteger(status.volume)||status.volume<0||status.volume>100||typeof status.muted!=='boolean')return previous;
    if(!['verified','user-override'].includes(status.initialAudioState))return previous;
    if(engine==='libvlc'&&!(Number.isInteger(status.audioTrack)&&status.audioTrack>=0))return previous;
    return {volume:status.volume,muted:status.muted||status.volume===0};
  }
  // Common bounded position contract for native bookmarks and seek.
  function playbackPositionMs(position,duration){
    if(!Number.isFinite(position)||!Number.isFinite(duration)||duration<=0||position<0||duration>360000000)return null;
    return Math.round(Math.min(position,duration));
  }
  // Prefer an explicit zero (stop/rewind) over an older resume checkpoint.
  function handoffResumeMs(parkedSeconds,activeSeconds,savedMs){
    for(const n of [parkedSeconds===null||parkedSeconds===undefined?null:parkedSeconds*1000,activeSeconds===null||activeSeconds===undefined?null:activeSeconds*1000,savedMs]){
      if(Number.isFinite(n)&&n>=0&&n<=360000000)return Math.round(n);
    }
    return 0;
  }
  // A selected but unaccepted subtitle must not be treated as installed.
  function sameNativeSubtitle(a,b){
    return !!a&&!!b&&a.track===b.track&&a.text===b.text&&a.scale===b.scale&&a.fps===b.fps;
  }
  function nativeSubtitlePlan(base,next){
    const same=sameNativeSubtitle(base,next),delta=Math.round((next.delay-base.delay)*1000);
    if(same&&(!next.track||base.accepted&&(base.transferred||base.clipped))&&delta===base.requested)return {kind:'unchanged'};
    // Negative absolute shifts can clip or remove cues. Re-export rather
    // than ask VLC to interpret negative timestamps differently from Chromium.
    // Resetting plain-text fallback to original timing must restore styles.
    const styled=['ass','ssa'].includes(next.track?.ext);
    if(same&&next.track&&base.transferred&&base.accepted&&base.delay>=0&&next.delay>=0&&Number.isFinite(delta)&&Math.abs(delta)<=7200000&&(!styled||base.format==='ass'||base.format==='ssa'||next.delay!==0))return {kind:'offset',delta};
    return {kind:'replace'};
  }
  // Preserve native ASS/SSA styling for bounded, ordinary scripts only.
  // Never pass attached fonts/graphics or arbitrary sections to the host.
  function styledSubtitle(text,format){
    if(!['ass','ssa'].includes(format)||typeof text!=='string'||text.length>5*1024*1024||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(text))return null;
    const sections=new Set(['script info','v4+ styles','v4 styles','events']);
    const info=/^(?:Title|Original Script|Original Translation|Original Editing|Original Timing|ScriptType|Collisions|PlayResX|PlayResY|PlayDepth|Timer|WrapStyle|ScaledBorderAndShadow|YCbCr Matrix|Script Updated By|Update Details|Synch Point|ScriptType|LayoutResX|LayoutResY):/i;
    let section='',styles=0,events=0,seen=new Set(),out=[];
    for(const line of text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').split('\n')){
      const s=line.trim();if(!s||s.startsWith(';'))continue;
      if(s.length>16384)return null;
      const header=/^\[([^\]]+)\]$/.exec(s);
      if(header){section=header[1].toLowerCase();if(!sections.has(section)||seen.has(section))return null;seen.add(section);out.push(s);continue;}
      if(section==='script info'){if(!info.test(s))return null;}
      else if(section==='v4+ styles'||section==='v4 styles'){if(/^Style:/i.test(s)){if(++styles>256)return null;}else if(!/^Format:/i.test(s))return null;}
      else if(section==='events'){if(/^Dialogue:/i.test(s)){if(++events>LIMITS.cues)return null;}else if(!/^Format:/i.test(s)&&!/^Comment:/i.test(s))return null;}
      else return null;
      out.push(s);
    }
    const body=out.join('\n')+'\n';
    return seen.has('script info')&&seen.has('events')&&styles>0&&events>0&&subtitleToVtt(body,format,0).cues===events?body:null;
  }
  // Session-specific VLC IDs must never be copied into a new session.
  // Restore only an unambiguous name in an identical, complete inventory.
  function nativeTrackPreference(status){
    if(status?.subtitleTrack===-1)return {kind:'off'};
    const rows=status?.subtitleTracks;
    if(!Array.isArray(rows)||!rows.length||status.subtitleTracksTruncated)return {kind:'unavailable'};
    const name=rows.find(r=>r.id===status.subtitleTrack)?.name;
    if(typeof name!=='string'||!name||rows.filter(r=>r.name===name).length!==1)return {kind:'unavailable'};
    return {kind:'track',name,names:rows.map(r=>r.name).sort()};
  }
  function restoreNativeTrack(pref,status){
    if(!pref||pref.kind==='off')return {id:-1,matched:pref?.kind==='off'};
    const rows=status?.subtitleTracks;
    if(pref.kind!=='track'||!Array.isArray(rows)||status.subtitleTracksTruncated||!Array.isArray(pref.names)||JSON.stringify(rows.map(r=>r.name).sort())!==JSON.stringify(pref.names))return {id:-1,matched:false};
    const matches=rows.filter(r=>r.name===pref.name);
    return matches.length===1&&Number.isInteger(matches[0].id)&&matches[0].id>=0?{id:matches[0].id,matched:true}:{id:-1,matched:false};
  }
  // Track enumeration can arrive incrementally after opening a new native session.
  // Never guess a session ID from a partial inventory. Wait a bounded number
  // of existing status polls before requesting the explicit off fallback.
  function nativeTrackRestoreStep(pref,status,polls,maxPolls=5){
    const choice=restoreNativeTrack(pref,status);
    if(pref?.kind==='track'&&!choice.matched&&polls<maxPolls)return null;
    return choice;
  }
  // Reuse the complete-inventory matching contract for audio; unlike
  // subtitles, an unavailable audio choice must never request track -1.
  function nativeAudioTrackPreference(status){
    const pref=nativeTrackPreference({subtitleTrack:status?.audioTrack,subtitleTracks:status?.audioTracks,subtitleTracksTruncated:status?.audioTracksTruncated});
    return pref.kind==='track'?pref:{kind:'unavailable'};
  }
  function nativeAudioTrackRestoreStep(pref,status,polls,maxPolls=5){
    const choice=nativeTrackRestoreStep(pref,{subtitleTracks:status?.audioTracks,subtitleTracksTruncated:status?.audioTracksTruncated},polls,maxPolls);
    return choice===null?null:choice.matched&&choice.id>=0?choice:{id:null,matched:false};
  }
  function nativeSubtitlePayload(next){
    if(!next.track)return {kind:'off',body:null};
    const format=next.track.ext;
    if(next.delay===0&&next.scale===1&&['ass','ssa'].includes(format)){
      const body=styledSubtitle(next.text,format);
      if(body)return {kind:'replace',body:{format,text:body}};
    }
    const shifted=subtitleToVtt(next.text,next.track.ext,next.delay*1000,next.scale,next.fps);
    const body=exportSubtitles(shifted.entries,'srt');
    if(body)return {kind:'replace',body};
    // A valid source with every cue clipped is not an invalid subtitle.
    const original=subtitleToVtt(next.text,next.track.ext,0,1,next.fps);
    return original.cues>0?{kind:'clipped',body:null}:{kind:'invalid',body:null};
  }
  function nativeQueueLost(marker){
    marker.commands.length=0;
    marker.subtitleDesired=null;
    // A timed-out command may have executed. Do not trust cached subtitle
    // acceptance; the next explicit edit uses a complete sidecar.
    if(marker.subtitle)marker.subtitle.accepted=false;
    marker.nativeView=marker.nativeViewAccepted||'contain';
    return marker.nativeView;
  }
  function packPictureAdjust(p){
    const b=p?.brightness,c=p?.contrast,s=p?.saturation;
    if(![b,c,s].every(Number.isInteger)||b<50||b>150||c<50||c>150||s<0||s>200)return null;
    return b*65536+c*256+s;
  }
  function unpackPictureAdjust(value){
    if(!Number.isInteger(value)||value<0||value>0xffffff)return null;
    const p={brightness:Math.floor(value/65536),contrast:(value>>8)&255,saturation:value&255};
    return packPictureAdjust(p)===value?p:null;
  }
  return { subtitleDraftChange, samePlaybackScope,normalizeBookmarkLabel,renameBookmark,bookmarkNeighbor,clearFileBookmarks,nativeTrackPreference,restoreNativeTrack,nativeTrackRestoreStep,nativeAudioTrackPreference,nativeAudioTrackRestoreStep,styledSubtitle,embeddedSubtitleContainer,cuePreviewTime,parkedOccurrence,validSavedLists,savedListPlan,validMixedId,playlistPermutation,ambiguousLocal,streamKind,sourceSelection,mixedPlaylistPaths,admittedOrder,mixedReorder,queuePermutation,validMixedSnapshot,mixedSnapshot,mixedProjection,mixedOrder,mixedRows,removeMixedSlot,mixedBatchOrder,localSelection,nativeAudioState,playbackPositionMs,handoffResumeMs,subtitleEditorSource,playbackEndDecision,nativeViews,nativeViewCode,sameNativeSubtitle,nativeSubtitlePlan,nativeSubtitlePayload,nativeQueueLost,packPictureAdjust,unpackPictureAdjust,audioDecodeState,nativeShortcut,releaseInfo,releaseScore,ttmlSeconds,editCue, twoPointSync, exportSubtitles, subtitleLanguages, preferredSubtitle, nextIndex, pictureCss, abStep, exportAB, timelineModel, timelineRange, videoSleepMinutes, VIDEO, AUDIO, SPEEDS, LIMITS, extOf, kindOf, titleOf, isUrl, mediaUrl, clock, clipboardUrl, streamRetryDelay, reorderPlaylist, parseSeekTime, displayTime, vttTime, srtToVtt, assToSrt, subtitleToVtt, resumeAction, resumeUpdate, musicResumeState, musicResumeSave, musicResumeLeave, pushRecent, addBookmark, sortedBookmarks, limitResume, playable };
});
