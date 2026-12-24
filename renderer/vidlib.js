'use strict';
// Pure logic of the video encoder (2.1.0, Opsis Media Suite step 1): presets, option validation, ffmpeg argument building (always an
// ARRAY, never a shell string), encoder detection/selection, size prediction and probe parsing. UMD like convlib.js: loaded lazily by the
// renderer (window.WaveframeVideo), required by the main process and the unit tests.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./path-identity'), process.platform !== 'win32');
  else root.WaveframeVideo = factory(root.OpsisPathIdentity);
})(typeof self !== 'undefined' ? self : this, function (identity, allowPosix = false) {
  // software encoders first are NOT preferred: hardware (if listed) comes first, then software; the engine retries the next one on failure.
  const CODECS = {
    h264: { label: 'H.264', hw: ['h264_nvenc', 'h264_qsv', 'h264_amf'], sw: ['libx264', 'libopenh264'], containers: ['mp4', 'mkv'], crf: [0, 51], crfDefault: 21, webCodec: 'avc1.42001f' },
    h265: { label: 'H.265 / HEVC', hw: ['hevc_nvenc', 'hevc_qsv', 'hevc_amf'], sw: ['libx265'], containers: ['mp4', 'mkv'], crf: [0, 51], crfDefault: 24, webCodec: 'hvc1.1.6.L93.B0' },
    vp9: { label: 'VP9', hw: [], sw: ['libvpx-vp9'], containers: ['webm', 'mkv'], crf: [0, 63], crfDefault: 32, webCodec: 'vp09.00.10.08' },
    av1: { label: 'AV1', hw: ['av1_nvenc', 'av1_qsv', 'av1_amf'], sw: ['libsvtav1', 'libaom-av1'], containers: ['mp4', 'mkv', 'webm'], crf: [0, 63], crfDefault: 30, webCodec: 'av01.0.04M.08' },
  };
  const SPEEDS = ['veryfast', 'fast', 'medium', 'slow', 'veryslow'];
  const AUDIO_CODECS = ['copy', 'aac', 'opus', 'mp3', 'flac'];
  const AUDIO_ONLY = { m4a: { codec: 'aac', ext: 'm4a', muxer: 'ipod' }, mp3: { codec: 'libmp3lame', ext: 'mp3', muxer: 'mp3' }, opus: { codec: 'libopus', ext: 'opus', muxer: 'opus' }, flac: { codec: 'flac', ext: 'flac', muxer: 'flac' } };
  const MUXERS = { mp4: 'mp4', mkv: 'matroska', webm: 'webm' };
  const LIMITS = { maxHeight: 4320, maxFps: 240, minBitrate: 100, maxBitrate: 200000, maxFiles: 200, maxTrack: 31 };

  const OPERATIONS=['encode','remux','poster','contact','sequence','inspect','timeline'];

  /* ---------- editing timeline: a reusable list of source segments, never a change to the source ---------- */
  const MAX_SEGMENTS = 50;
  const chapterTitle = (s) => String(typeof s === 'string' ? s : '').replace(/[\x00-\x1f\x7f]/g, ' ').trim().slice(0, 120);
  // Segments keep the order of the list (they may be reordered or repeat a part). duration 0 = not known yet.
  function normalizeSegments(list, duration = 0) {
    if (!Array.isArray(list) || !list.length || list.length > MAX_SEGMENTS) return null;
    const out = [];
    for (const row of list) {
      const start = row && typeof row.start === 'number' ? row.start : NaN;
      let end = row && typeof row.end === 'number' ? row.end : NaN;
      if (!(start >= 0 && end > start && end <= 360000)) return null;
      if (duration > 0) { if (start >= duration) return null; end = Math.min(end, duration); }
      if (end - start < 0.04) return null;
      out.push({ start: Math.round(start * 1000) / 1000, end: Math.round(end * 1000) / 1000, title: chapterTitle(row.title) });
    }
    return out;
  }
  const timelineDuration = (segments) => segments.reduce((sum, s) => sum + (s.end - s.start), 0);
  // FFMETADATA1 chapter list of the joined file; = ; # backslash must be escaped.
  function chapterMetadata(segments) {
    let at = 0;
    const out = [';FFMETADATA1'];
    segments.forEach((s, i) => {
      const end = at + (s.end - s.start);
      out.push('[CHAPTER]', 'TIMEBASE=1/1000', 'START=' + Math.round(at * 1000), 'END=' + Math.round(end * 1000),
        'title=' + (s.title || String(i + 1)).replace(/([=;#\\])/g, '\\$1'));
      at = end;
    });
    return out.join('\n') + '\n';
  }
  // cues: [{start,end,text}] in seconds of the source. Returns SubRip text on the timeline of the joined file.
  function retimeCues(cues, segments) {
    const stamp = (sec) => {
      const ms = Math.round(sec * 1000), two = (n) => String(n).padStart(2, '0');
      return two(Math.floor(ms / 3600000)) + ':' + two(Math.floor(ms / 60000) % 60) + ':' + two(Math.floor(ms / 1000) % 60) + ',' + String(ms % 1000).padStart(3, '0');
    };
    const out = [];
    let at = 0, n = 0;
    for (const s of segments) {
      const part = cues.filter((c) => c.end > s.start && c.start < s.end).sort((a, b) => a.start - b.start);
      for (const c of part) {
        const a = at + Math.max(c.start, s.start) - s.start, b = at + Math.min(c.end, s.end) - s.start;
        if (b - a >= 0.001) out.push(++n + '\n' + stamp(a) + ' --> ' + stamp(b) + '\n' + c.text + '\n');
      }
      at += s.end - s.start;
    }
    return out.join('\n');
  }
  // The reusable edit decision list: segments plus the name and length of the source they were cut from (no paths).
  function createEdl(source, segments) {
    return JSON.stringify({ format: 'opsis-edl', version: 1, source: { name: chapterTitle(source && source.name), duration: Number(source && source.duration) || 0 }, segments }, null, 2);
  }
  function parseEdl(text) {
    if (typeof text !== 'string' || text.length > 65536) return null;
    let data;
    try { data = JSON.parse(text); } catch { return null; }
    if (!data || data.format !== 'opsis-edl' || data.version !== 1) return null;
    const segments = normalizeSegments(data.segments);
    return segments ? { source: { name: chapterTitle(data.source && data.source.name), duration: Number(data.source && data.source.duration) || 0 }, segments } : null;
  }
  // One input per segment (accurate seek when re-encoding), then concat: order is free and memory does not grow with gaps.
  function timelineArgs({ input, output, options: o, encoder, info, chapterFile }) {
    const segments = o.segments, audio = !o.removeAudio && info && info.audio && info.audio.length > o.audioTrack;
    const a = ['-hide_banner', '-nostdin', '-y'];
    for (const s of segments) a.push('-ss', String(s.start), '-t', String(Math.round((s.end - s.start) * 1000) / 1000), '-i', input);
    a.push('-f', 'ffmetadata', '-i', chapterFile);
    const graph = [], pads = [];
    segments.forEach((s, i) => {
      graph.push('[' + i + ':v:0]setpts=PTS-STARTPTS[v' + i + ']');
      if (audio) graph.push('[' + i + ':a:' + o.audioTrack + ']asetpts=PTS-STARTPTS[a' + i + ']');
      pads.push('[v' + i + ']' + (audio ? '[a' + i + ']' : ''));
    });
    graph.push(pads.join('') + 'concat=n=' + segments.length + ':v=1:a=' + (audio ? 1 : 0) + '[vc]' + (audio ? '[ac]' : ''));
    const vf = filterChain(o, input);
    graph.push('[vc]' + (vf.length ? vf.join(',') : 'null') + '[vout]');
    if (audio) graph.push('[ac]' + (o.denoise ? DENOISE : 'anull') + '[aout]');
    a.push('-filter_complex', graph.join(';'), '-map', '[vout]');
    a.push(...videoCodecArgs(encoder, o, 0, info && info.video));
    if (audio) {
      const codec = { aac: 'aac', opus: 'libopus', mp3: 'libmp3lame', flac: 'flac' }[o.audioCodec];
      a.push('-map', '[aout]', '-c:a', codec, ...(o.audioCodec === 'flac' ? [] : ['-b:a', o.audioBitrate + 'k']));
    } else a.push('-an');
    a.push('-map_metadata', o.sourceMetadata === false ? '-1' : '0', '-map_chapters', String(segments.length));
    if (o.container === 'mp4') a.push('-movflags', '+faststart');
    a.push('-f', MUXERS[o.container], output);
    return a;
  }
  const DEFAULTS = {
    operation:'encode',frameInterval:5,frameCount:30,sourceMetadata:true,
    preset: 'youtube1080', codec: 'h264', container: 'mp4', height: 1080, fps: 0, rateMode: 'crf', crf: 21, bitrate: 8000, passes: 1, speed: 'medium',encoderPolicy:'auto',gamma:1,sharpen:0,deinterlace:false,
    audioCodec: 'aac', audioBitrate: 192, audioTrack: 0, removeAudio: false, denoise: false, subtitle: 'none', subtitleFile: '', subtitleTrack: 0,
    trimStart: 0, trimEnd: 0, audioOnly: false, audioOnlyFormat: 'm4a', gif: false, suffix: '-video',
  };

  // The preset table of the UI (YouTube, web, archive, device, GIF/WebM, audio-only extraction). A preset only fills option fields.
  const CREATIVE_PRESETS=Object.freeze({"screenDetail":{"codec":"h264","container":"mp4","height":0,"fps":0,"rateMode":"crf","crf":16,"speed":"slow","audioCodec":"aac","audioBitrate":192},"lowBandwidth":{"codec":"h264","container":"mp4","height":360,"fps":24,"rateMode":"bitrate","bitrate":600,"passes":1,"speed":"medium","audioCodec":"aac","audioBitrate":64},"interlaced25":{"codec":"h264","container":"mp4","height":720,"fps":25,"rateMode":"crf","crf":20,"speed":"medium","audioCodec":"aac","audioBitrate":160,"deinterlace":true},"silentReview":{"codec":"h264","container":"mp4","height":480,"fps":25,"rateMode":"crf","crf":25,"speed":"fast","audioCodec":"aac","audioBitrate":128,"removeAudio":true}});
  const PRESETS = {
    ...CREATIVE_PRESETS,
    youtube1080: { codec: 'h264', container: 'mp4', height: 1080, rateMode: 'crf', crf: 18, speed: 'slow', audioCodec: 'aac', audioBitrate: 192 },
    youtube4k: { codec: 'h264', container: 'mp4', height: 2160, rateMode: 'crf', crf: 18, speed: 'slow', audioCodec: 'aac', audioBitrate: 256 },
    webSmall: { codec: 'h264', container: 'mp4', height: 720, rateMode: 'crf', crf: 26, speed: 'medium', audioCodec: 'aac', audioBitrate: 128 },
    archiveH265: { codec: 'h265', container: 'mkv', height: 0, rateMode: 'crf', crf: 22, speed: 'slow', audioCodec: 'copy', audioBitrate: 192 },
    device: { codec: 'h264', container: 'mp4', height: 720, fps: 30, rateMode: 'crf', crf: 23, speed: 'medium', audioCodec: 'aac', audioBitrate: 128 },
    webm: { codec: 'vp9', container: 'webm', height: 720, rateMode: 'crf', crf: 32, speed: 'medium', audioCodec: 'opus', audioBitrate: 96 },
    gif: { gif: true, codec: 'h264', container: 'mp4', height: 480, fps: 12, removeAudio: true },
    audioOnly: { audioOnly: true, audioOnlyFormat: 'm4a', audioBitrate: 192 },
  };

  const int = (v) => (typeof v === 'number' && Number.isInteger(v) ? v : NaN);
  const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : NaN);

  function sanitizeSuffix(s) { return String(s == null ? '' : s).replace(/[<>:"/\\|?*\x00-\x1F]/g, '').replace(/[. ]+$/, '').slice(0, 40); }

  // The sandboxed renderer and Windows keep drive-only paths. Node on POSIX
  // also needs native absolute paths. Reject characters that FFmpeg would
  // reinterpret or that escapeFilterPath would rewrite to another filename.
  function validSubtitlePath(p) {
    if (typeof p !== 'string' || p.length >= 260 || /['"\x00-\x1f\x7f%`$]/.test(p) ||
        !/\.(srt|ass|ssa|vtt|sub)$/i.test(p)) return false;
    if (/^[A-Za-z]:[\\/]/.test(p)) return true;
    return allowPosix && p.startsWith('/') && !/[\\:]/.test(p) &&
      p.slice(1).split('/').every(part => part && part !== '.' && part !== '..');
  }
  // The path goes into a filter option inside single quotes (validSubtitlePath already rejects quotes): inside quotes only the drive-letter colon
  // needs a backslash, and backslashes of Windows paths become forward slashes. Wrapped in quotes by quoteFilterPath.
  function escapeFilterPath(p) { return p.replace(/\\/g, '/').replace(/:/g, '\\:'); }
  const quoteFilterPath = (p) => `'${escapeFilterPath(p)}'`;

  // Returns { ok, options, errors:[code], warnings:[code] }. Never throws.
  function validateOptions(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const base = { ...DEFAULTS, ...(PRESETS[r.preset] || {}) };
    const o = { ...base, ...r };
    // Output tags are independently admitted by the main process, never raw options.
    delete o.outputTags;delete o.outputCover;
    const errors = [], warnings = [];
    if(typeof o.sourceMetadata!=='boolean')errors.push('sourceMetadata');
    if(!OPERATIONS.includes(o.operation))return {ok:false,options:o,errors:['operation'],warnings};
    if(o.operation==='timeline'){
      o.segments=normalizeSegments(o.segments);if(!o.segments)errors.push('segments');
      // The list replaces trimming; subtitles become a retimed file beside the output, never burned or copied streams.
      o.trimStart=0;o.trimEnd=0;o.subtitle='none';o.passes=1;o.gif=false;o.audioOnly=false;
      if(o.audioCodec==='copy')o.audioCodec='aac';
    }else delete o.segments;
    if(o.operation!=='encode'&&o.operation!=='timeline'){
      o.trimStart=num(o.trimStart);o.trimEnd=num(o.trimEnd);
      o.frameInterval=num(o.frameInterval);o.frameCount=int(o.frameCount);
      if(!(o.trimStart>=0&&o.trimStart<=360000&&o.trimEnd>=0&&o.trimEnd<=360000&&(o.trimEnd===0||o.trimEnd>o.trimStart)))errors.push('trim');
      if(!(o.frameInterval>=1&&o.frameInterval<=60))errors.push('frameInterval');
      if(!(o.frameCount>=1&&o.frameCount<=60))errors.push('frameCount');
      o.suffix=sanitizeSuffix(o.suffix)||'-'+o.operation;
      o.audioOnly=false;o.gif=false;o.subtitleFile='';o.passes=1;
      return {ok:errors.length===0,options:o,errors,warnings};
    }
    if (!CODECS[o.codec]) errors.push('codec');
    else if (!CODECS[o.codec].containers.includes(o.container)) { o.container = CODECS[o.codec].containers[0]; warnings.push('container-changed'); }
    for (const k of ['height', 'fps', 'crf', 'bitrate', 'passes', 'audioBitrate', 'audioTrack', 'subtitleTrack']) o[k] = int(o[k]);
    o.trimStart = num(o.trimStart); o.trimEnd = num(o.trimEnd);
    o.gamma=num(o.gamma);o.sharpen=num(o.sharpen);o.deinterlace=o.deinterlace===true;
    if(!(o.gamma>=.5&&o.gamma<=2))errors.push('gamma');if(!(o.sharpen>=0&&o.sharpen<=1.5))errors.push('sharpen');
    if (!(o.height === 0 || (o.height >= 144 && o.height <= LIMITS.maxHeight))) errors.push('height');
    if (!(o.fps === 0 || (o.fps >= 1 && o.fps <= LIMITS.maxFps))) errors.push('fps');
    if (!['crf', 'bitrate'].includes(o.rateMode)) errors.push('rateMode');
    if (CODECS[o.codec] && !(o.crf >= CODECS[o.codec].crf[0] && o.crf <= CODECS[o.codec].crf[1])) errors.push('crf');
    if (!(o.bitrate >= LIMITS.minBitrate && o.bitrate <= LIMITS.maxBitrate)) errors.push('bitrate');
    if (![1, 2].includes(o.passes)) errors.push('passes');
    if (!SPEEDS.includes(o.speed)) errors.push('speed');
    if(!['auto','software','hardware'].includes(o.encoderPolicy))errors.push('encoderPolicy');
    if (!AUDIO_CODECS.includes(o.audioCodec)) errors.push('audioCodec');
    if (!(o.audioBitrate >= 32 && o.audioBitrate <= 512)) errors.push('audioBitrate');
    if (!(o.audioTrack >= 0 && o.audioTrack <= LIMITS.maxTrack)) errors.push('audioTrack');
    if (!['none', 'embed', 'burn'].includes(o.subtitle)) errors.push('subtitle');
    if (!(o.subtitleTrack >= 0 && o.subtitleTrack <= LIMITS.maxTrack)) errors.push('subtitleTrack');
    if (o.subtitleFile && !validSubtitlePath(o.subtitleFile)) errors.push('subtitleFile');
    if (!(o.trimStart >= 0) || !(o.trimEnd >= 0) || (o.trimEnd > 0 && o.trimEnd <= o.trimStart) || o.trimStart > 360000 || o.trimEnd > 360000) errors.push('trim');
    o.denoise = o.denoise === true; o.removeAudio = o.removeAudio === true; o.audioOnly = o.audioOnly === true; o.gif = o.gif === true;
    if (!AUDIO_ONLY[o.audioOnlyFormat]) errors.push('audioOnlyFormat');
    o.suffix = sanitizeSuffix(o.suffix) || DEFAULTS.suffix;
    // two passes only make sense for a target bitrate and for encoders that support -pass (libx264, VP9, libaom)
    if (o.passes === 2 && o.rateMode !== 'bitrate') { o.passes = 1; warnings.push('passes-needs-bitrate'); }
    if (o.subtitle === 'embed' && o.container === 'mp4' && o.subtitleFile) { warnings.push('embed-uses-track'); }
    if (o.gif || o.audioOnly) o.passes = 1;
    return { ok: errors.length === 0, options: o, errors, warnings };
  }

  /* ---------- encoder detection and choice ---------- */

  // `ffmpeg -encoders` lists encoders as " V....D libx264   libx264 H.264 ..." -> Set of video encoder names
  function parseEncoders(text, kind='V') {
    const set = new Set();
    if(kind!=='V'&&kind!=='A')return set;
    for (const line of String(text).split(/\r?\n/)) {
      const m = /^\s*([VA])[.A-Z]{5}\s+([A-Za-z0-9_][A-Za-z0-9_.-]*)(?:\s|$)/.exec(line);
      if (m&&m[1]===kind) set.add(m[2]);
    }
    return set;
  }
  function requiredAudioEncoder(o){
    if(!o||(o.operation!=='encode'&&o.operation!=='timeline')||o.gif)return null;
    if(o.audioOnly)return AUDIO_ONLY[o.audioOnlyFormat]?.codec||null;
    if(o.removeAudio||o.audioCodec==='copy')return null;
    return ({aac:'aac',opus:'libopus',mp3:'libmp3lame',flac:'flac'})[o.audioCodec]||null;
  }
  // `ffmpeg -hwaccels` prints a header and one accelerator per line ("cuda", "qsv", "d3d11va", ...)
  function parseHwaccels(text) {
    const lines = String(text).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const i = lines.findIndex((l) => /^Hardware acceleration methods/i.test(l));
    return (i >= 0 ? lines.slice(i + 1) : []).filter((l) => /^[a-z0-9_]+$/i.test(l));
  }

  // Candidate encoders for a codec, best first: hardware (when listed) then software. `available` is a Set of encoder names.
  function encoderOrder(codec, available, { preferHardware = true,policy='auto',passes=1 } = {}) {
    const c = CODECS[codec];
    if (!c) return [];
    const hw = c.hw.filter((e) => available.has(e)), sw = c.sw.filter((e) => available.has(e));
    const order=policy==='software'?sw:policy==='hardware'?hw:preferHardware?[...hw,...sw]:[...sw,...hw];
    // Explicit two-pass means two-pass, not silently switching to one pass.
    return passes===2?order.filter(canTwoPass):order;
  }
  const isHardware = (enc) => /_(nvenc|qsv|amf)$/.test(enc);
  // For the UI: what exists per codec and which one is chosen automatically.
  function summarize(available) {
    const out = {};
    for (const k of Object.keys(CODECS)) {
      const order = encoderOrder(k, available);
      out[k] = { best: order[0] || null, hardware: order.filter(isHardware), software: order.filter((e) => !isHardware(e)), missing: [...CODECS[k].hw, ...CODECS[k].sw].filter((e) => !available.has(e)) };
    }
    return out;
  }

  /* ---------- ffmpeg arguments ---------- */

  // The LGPL ffmpeg that Waveframe downloads has NO libx264/libx265 (GPL): its software H.264 is libopenh264 (bitrate only), H.265 is hardware only.
  const NO_CRF = (enc) => enc === 'libopenh264';

  function speedFor(enc, speed) {
    if (enc === 'libopenh264') return [];
    const i = SPEEDS.indexOf(speed);
    if (/_nvenc$/.test(enc)) return ['-preset', ['p2', 'p3', 'p4', 'p5', 'p7'][i]];
    if (/_qsv$/.test(enc)) return ['-preset', speed];
    if (/_amf$/.test(enc)) return ['-quality', ['speed', 'speed', 'balanced', 'quality', 'quality'][i]];
    if (enc === 'libvpx-vp9') return ['-cpu-used', String([5, 4, 3, 2, 1][i]), '-row-mt', '1'];
    if (enc === 'libaom-av1') return ['-cpu-used', String([8, 6, 4, 3, 2][i]), '-row-mt', '1'];
    if (enc === 'libsvtav1') return ['-preset', String([10, 8, 6, 4, 2][i])];
    return ['-preset', speed]; // libx264 / libx265
  }

  function videoCodecArgs(enc, o, pass, info) {
    const crfMode = o.rateMode === 'crf' && !NO_CRF(enc);
    const a = ['-c:v', enc];
    if (NO_CRF(enc) && o.rateMode === 'crf') o = { ...o, bitrate: Math.max(LIMITS.minBitrate, Math.round(estimateVideoKbps(info || {}, o))) };
    a.push(...speedFor(enc, o.speed));
    if (/_nvenc$/.test(enc)) a.push(...(crfMode ? ['-rc', 'vbr', '-cq', String(o.crf), '-b:v', '0'] : ['-rc', 'vbr', '-b:v', `${o.bitrate}k`]));
    else if (/_qsv$/.test(enc)) a.push(...(crfMode ? ['-global_quality', String(o.crf)] : ['-b:v', `${o.bitrate}k`]));
    else if (/_amf$/.test(enc)) a.push(...(crfMode ? ['-rc', 'cqp', '-qp_i', String(o.crf), '-qp_p', String(o.crf)] : ['-rc', 'vbr_peak', '-b:v', `${o.bitrate}k`]));
    else if (enc === 'libvpx-vp9' || enc === 'libaom-av1') a.push(...(crfMode ? ['-crf', String(o.crf), '-b:v', '0'] : ['-b:v', `${o.bitrate}k`]));
    else if (enc === 'libopenh264') a.push('-b:v', `${o.bitrate}k`, '-allow_skip_frames', '1');
    else a.push(...(crfMode ? ['-crf', String(o.crf)] : ['-b:v', `${o.bitrate}k`])); // libx264 / libx265 / libsvtav1
    if (enc === 'libx264') a.push('-profile:v', 'high');
    if (/^(libx265|hevc_)/.test(enc) && o.container === 'mp4') a.push('-tag:v', 'hvc1');
    a.push('-pix_fmt', 'yuv420p');
    if (pass) a.push('-pass', String(pass));
    return a;
  }

  // Broadband noise reduction (FFmpeg FFT denoiser), 12 dB; measured: noise drops about 12 dB, a test tone is unchanged. It needs re-encoding, so never with copy.
  const DENOISE = 'afftdn=nr=12:nf=-30';
  function audioArgs(o) {
    if (o.removeAudio) return ['-an'];
    const a = ['-map', `0:a:${o.audioTrack}?`];
    if (o.audioCodec === 'copy') return [...a, '-c:a', 'copy'];
    const codec = { aac: 'aac', opus: 'libopus', mp3: 'libmp3lame', flac: 'flac' }[o.audioCodec];
    if (o.denoise) a.push('-af', DENOISE);
    return [...a, '-c:a', codec, ...(o.audioCodec === 'flac' ? [] : ['-b:a', `${o.audioBitrate}k`])];
  }

  function filterChain(o, input) {
    const f = [];
    if(o.deinterlace)f.push('yadif=mode=send_frame:parity=auto:deint=all');
    if(o.gamma!==1)f.push('eq=gamma='+o.gamma);
    if(o.sharpen>0)f.push('unsharp=5:5:'+o.sharpen+':5:5:0');
    if (o.height > 0) f.push(`scale=-2:min(${o.height}\\,ih):flags=lanczos`); // never upscales; '\,' keeps the comma inside the expression
    if (o.fps > 0 && !o.gif) f.push(`fps=${o.fps}`);
    if (o.subtitle === 'burn') {
      f.push(o.subtitleFile ? `subtitles=${quoteFilterPath(o.subtitleFile)}` : `subtitles=${quoteFilterPath(input)}:si=${o.subtitleTrack}`);
    }
    return f;
  }

  // Builds the argument ARRAY for one ffmpeg run. info = { duration } is optional.
  // pass: 0 = single pass, 1 = first pass of two (null output), 2 = second pass. passLog: base path for -passlogfile (a temp file, never user input).
  function needsVideoEncoder(o){return (!o.operation||o.operation==='encode'||o.operation==='timeline')&&!o.audioOnly&&!o.gif;}
  // Keep the historical default; explicit stripping disables automatic global,
  // stream and chapter metadata mapping. Not an anonymizer: media content,
  // attachments, codec data and muxer-generated fields may still identify it.
  function matchedAudioTags(row,provider){
    const value=x=>typeof x==='string'?x.replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,250):'';
    const result={};const title=value(row?.title);if(title)result.title=title;
    // Upload channel/creator is not necessarily a musical artist.
    if(provider==='Spotify'){const artist=value(row?.channel),album=value(row?.album);if(artist)result.artist=artist;if(album)result.album=album;}
    return result;
  }
  function outputTagArgs(tags){
    const args=[];for(const key of ['title','artist','album']){
      const value=tags?.[key];if(typeof value==='string'&&value.trim()&&value.length<=250&&!/[\x00-\x1f\x7f]/.test(value))args.push('-metadata',key+'='+value);
    }return args;
  }
  // Covers use the existing lossless tag writer; Opus comments must fit one page.
  function supportsOutputCover(options){
    return options?.operation==='encode'&&options.audioOnly===true&&Object.hasOwn(AUDIO_ONLY,options.audioOnlyFormat);
  }
  function outputCoverLimit(format){return format==='opus'?40*1024:2*1024*1024;}
  function coverForItem(item,batch){
    const value=item?.outputCover===undefined?batch:item.outputCover;
    return typeof value==='string'&&value?value:undefined;
  }
  function metadataArgs(o){
    return o.sourceMetadata===false?['-map_metadata','-1','-map_metadata:s','-1','-map_chapters','-1']:['-map_metadata','0','-map_chapters','0'];
  }
  function specialArgs({input,output,options:o,info}){
    const duration=Number(info?.duration),start=o.trimStart,end=o.trimEnd>0?Math.min(o.trimEnd,duration):duration;
    if(!Number.isFinite(duration)||duration<=0||start>=duration||end<=start)throw Object.assign(Error('Invalid media range'),{code:'bad-range'});
    const span=end-start,a=['-hide_banner','-nostdin','-y'];
    if(o.operation==='inspect'){
      // Read-only analysis: nothing is written by FFmpeg, the findings come from its log.
      a.push('-v','level+info');if(start>0)a.push('-ss',String(start));a.push('-t',String(span),'-i',input,'-sn','-dn');
      if(info.video)a.push('-map','0:V:0','-vf','blackdetect=d=0.5:pix_th=0.10,freezedetect=n=-60dB:d=2');
      if(info.audio?.length)a.push('-map','0:a:0','-af','silencedetect=noise=-50dB:d=2,volumedetect');
      return a.concat(['-f','null','-']);
    }
    if(start>0)a.push('-ss',String(start));
    if(o.operation!=='remux')a.push('-t',String(o.operation==='poster'?Math.min(span,2):o.operation==='sequence'?Math.min(span,o.frameInterval*o.frameCount):span));
    a.push('-i',input);
    if(o.operation==='remux'){
      if(o.trimEnd>0)a.push('-t',String(span));
      return a.concat(['-map','0','-c','copy',...metadataArgs(o),'-avoid_negative_ts','make_zero','-f','matroska',output]);
    }
    a.push('-map','0:V:0','-an','-sn','-dn');
    const scale='scale=640:360:force_original_aspect_ratio=decrease:force_divisible_by=2';
    if(o.operation==='poster')a.push('-vf','scale=1920:1080:force_original_aspect_ratio=decrease:force_divisible_by=2','-frames:v','1','-c:v','png','-f','image2',output);
    else if(o.operation==='contact'){
      const interval=Math.max(.001,span/12);
      a.push('-vf','fps=1/'+interval+','+scale+',pad=640:360:(ow-iw)/2:(oh-ih)/2,tile=4x3:nb_frames=12','-frames:v','1','-c:v','png','-f','image2',output);
    }else if(o.operation==='sequence'){
      a.push('-vf','fps=1/'+o.frameInterval+','+scale,'-frames:v',String(o.frameCount),'-start_number','1','-c:v','png','-f','image2',output);
    }else throw Error('unsupported operation');
    return a;
  }
  function buildArgs({ input, output, options, encoder, pass = 0, passLog = '', info = null }) {
    const o = options;
    if(o.operation&&o.operation!=='encode')return specialArgs({input,output,options:o,info});
    const a = ['-hide_banner', '-nostdin', '-y', '-i', input];
    if (o.trimStart > 0) a.push('-ss', String(o.trimStart));
    if (o.trimEnd > 0) a.push('-t', String(o.trimEnd - o.trimStart));
    if (o.audioOnly) {
      const f = AUDIO_ONLY[o.audioOnlyFormat];
      a.push('-vn', '-map', `0:a:${o.audioTrack}?`, '-c:a', f.codec, ...(o.audioOnlyFormat === 'flac' ? [] : ['-b:a', `${o.audioBitrate}k`]), ...(o.denoise?['-af',DENOISE]:[]), ...(o.sourceMetadata===false?metadataArgs(o):[]), ...outputTagArgs(o.outputTags), '-f', f.muxer, output);
      return a;
    }
    if (o.gif) {
      // two-step palette: far better colours than the default GIF palette
      const chain = `fps=${o.fps || 12},scale=-2:${o.height > 0 ? o.height : 480}:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse`;
      a.push('-map', '0:v:0', '-vf', chain, '-an', '-loop', '0', '-f', 'gif', output);
      return a;
    }
    a.push('-map', '0:v:0');
    const vf = filterChain(o, input);
    if (vf.length) a.push('-vf', vf.join(','));
    if (pass) a.push('-passlogfile', passLog);
    a.push(...videoCodecArgs(encoder, o, pass, info && info.video));
    if (pass === 1) { a.push('-an', '-f', 'null', process.platform === 'win32' ? 'NUL' : '/dev/null'); return a; }
    a.push(...audioArgs(o));
    if (o.subtitle === 'embed') {
      a.push('-map', `0:s:${o.subtitleTrack}?`, '-c:s', o.container === 'mp4' ? 'mov_text' : o.container === 'webm' ? 'webvtt' : 'copy');
    }
    if (o.container === 'mp4') a.push('-movflags', '+faststart');
    if(o.sourceMetadata===false)a.push(...metadataArgs(o));
    a.push('-f', MUXERS[o.container], output);
    return a;
  }

  function outputExt(o) { if(o.operation==='remux')return 'mkv';if(o.operation==='inspect')return 'csv';if(['poster','contact','sequence'].includes(o.operation))return 'png';return o.audioOnly ? AUDIO_ONLY[o.audioOnlyFormat].ext : o.gif ? 'gif' : o.container; }

  // Two passes are only used when the chosen encoder supports -pass (software H.264 / VP9 / AV1-aom).
  function canTwoPass(enc) { return enc === 'libx264' || enc === 'libvpx-vp9' || enc === 'libaom-av1'; }

  /* ---------- size prediction (an estimate, shown with "~") ---------- */

  // bits per pixel at CRF 23 (H.264 reference); other codecs are relative; every 6 CRF steps halves/doubles the rate
  const BPP = { h264: 0.075, h265: 0.045, vp9: 0.05, av1: 0.035 };
  function outputSize(src, o) {
    const height = src.height || 1080, width = src.width || 1920;
    const outH = o.height > 0 ? Math.min(o.height, height) : height;
    return { w: Math.round(width * outH / height), h: outH, fps: o.fps > 0 ? o.fps : (src.fps || 30) };
  }
  // video bitrate (kbps) implied by the options: the target bitrate, or an estimate from CRF (6 CRF steps = factor 2)
  function estimateVideoKbps(src, o) {
    const s = outputSize(src, o);
    if (o.gif) return s.w * s.h * (o.fps || 12) * 0.25 / 1000;
    if (o.rateMode === 'bitrate') return o.bitrate;
    const bpp = (BPP[o.codec] || BPP.h264) * Math.pow(2, (23 - o.crf) / 6);
    return s.w * s.h * s.fps * bpp / 1000;
  }
  function predictBytes({ duration, width = 1920, height = 1080, fps = 30 }, o) {
    if(o.operation&&o.operation!=='encode')return 0;
    if (!(duration > 0)) return 0;
    const span = (o.trimEnd > 0 ? Math.min(o.trimEnd, duration) : duration) - o.trimStart;
    if (!(span > 0)) return 0;
    if (o.audioOnly) return Math.round(span * (o.audioOnlyFormat === 'flac' ? 700 : o.audioBitrate) * 125);
    const audio = o.removeAudio ? 0 : o.audioCodec === 'copy' ? 160 : o.audioBitrate;
    return Math.round((estimateVideoKbps({ width, height, fps }, o) + audio) * span * 125);
  }

  /* ---------- probe parsing (from the banner of `ffmpeg -i file`) ---------- */

  function parseProbe(text) {
    const t = String(text);
    const d = /Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(t);
    const out = { duration: d ? +d[1] * 3600 + +d[2] * 60 + parseFloat(d[3]) : 0, video: null, audio: [], subtitles: [] };
    let chapter = null;
    for (const line of t.split(/\r?\n/)) {
      const c = /Chapter #\d+:\d+: start (\d+(?:\.\d+)?), end (\d+(?:\.\d+)?)/.exec(line);
      if (c) { chapter = { start: +c[1], end: +c[2], title: '' }; (out.chapters = out.chapters || []).push(chapter); continue; }
      if (chapter) {
        const title = /^\s+title\s*:\s*(.*)$/.exec(line);
        if (title) { chapter.title = chapterTitle(title[1]); continue; }
        if (/^\s*Stream #/.test(line)) chapter = null;
      }
      const m = /Stream #\d+:(\d+)(?:\((\w+)\))?[^:]*:\s*(Video|Audio|Subtitle):\s*(.*)$/.exec(line);
      if (!m) continue;
      const [, , lang, kind, rest] = m;
      if (kind === 'Video' && !out.video && !/attached pic/i.test(rest)) {
        const size = /(\d{2,5})x(\d{2,5})/.exec(rest), fps = /([\d.]+)\s*fps/.exec(rest);
        out.video = { codec: rest.split(/[ ,(]/)[0], width: size ? +size[1] : 0, height: size ? +size[2] : 0, fps: fps ? parseFloat(fps[1]) : 0 };
      } else if (kind === 'Audio') {
        const ch = /(mono|stereo|5\.1|7\.1|\d+ channels)/.exec(rest);
        out.audio.push({ index: out.audio.length, codec: rest.split(/[ ,(]/)[0], lang: lang || '', channels: ch ? ch[1] : '' });
      } else if (kind === 'Subtitle') {
        out.subtitles.push({ index: out.subtitles.length, codec: rest.split(/[ ,(]/)[0], lang: lang || '' });
      }
    }
    return out;
  }

  // Classification only: no network requests, credentials or implied download permission.
  function onlineSource(value){
    if(typeof value!=='string'||value.length>2048||/[\x00-\x1f\x7f]/.test(value.trim()))return null;
    let u;try{u=new URL(value.trim());}catch{return null;}
    if(!['http:','https:'].includes(u.protocol)||u.username||u.password||!u.hostname)return null;
    const host=u.hostname.toLowerCase(),path=u.pathname;
    const domain=d=>host===d||host.endsWith('.'+d);
    let provider='direct',kind='unknown',capability='unverified';
    if(domain('youtube.com')||host==='youtu.be'){
      provider=host==='music.youtube.com'?'youtube-music':'youtube';
      kind=u.searchParams.has('list')?'playlist':(host==='youtu.be'||u.searchParams.has('v')||/^\/(?:shorts|live|embed)\//.test(path))?'item':'unknown';
      capability='adapter-required';
    }else if(domain('spotify.com')){
      provider='spotify';kind=/\/playlist\//.test(path)?'playlist':/\/album\//.test(path)?'album':/\/(?:track|episode)\//.test(path)?'item':'unknown';capability='metadata-only';
    }else if(domain('vimeo.com')||domain('dailymotion.com')||host==='dai.ly'||domain('soundcloud.com')||domain('bandcamp.com')){
      provider=domain('vimeo.com')?'vimeo':domain('dailymotion.com')||host==='dai.ly'?'dailymotion':domain('soundcloud.com')?'soundcloud':'bandcamp';
      kind=/\/(?:sets|playlist|showcase)\//.test(path)?'playlist':/\/album\//.test(path)?'album':'item';capability='adapter-required';
    }else if(/\.(?:mp4|mkv|webm|mov|mp3|wav|flac|m4a|aac|ogg|opus|m3u8?)$/i.test(path)){
      kind=/\.m3u8?$/i.test(path)?'playlist':'item';capability='direct-candidate';
    }
    return {provider,kind,capability};
  }
  // Match by occurrence, not video ID; repeated tracks remain independently selectable.
  // Local paths must still come from the main-process picker and be revalidated at encode.
  function playlistQueuePlan(rows,selection,bindings,existing=[],capacity=LIMITS.maxFiles){
    if(!Array.isArray(rows)||rows.length>200||!Array.isArray(selection)||!(bindings instanceof Map)||!Array.isArray(existing)||!Number.isSafeInteger(capacity)||capacity<0)return {ok:false,code:'invalid-selection'};
    const chosen=new Set(selection);
    if(!chosen.size||[...chosen].some(i=>!Number.isInteger(i)||i<0||i>=rows.length))return {ok:false,code:'invalid-selection'};
    const paths=[],seen=new Set(existing.map(identity.key).filter(Boolean));
    for(let i=0;i<rows.length;i++){
      if(!chosen.has(i))continue;
      const p=bindings.get(i);
      if(typeof p!=='string'||!p||!(/^[A-Za-z]:[\\/]/.test(p))||/[\x00-\x1f]/.test(p))return {ok:false,code:'unmatched-item'};
      const key=identity.key(p);if(seen.has(key))return {ok:false,code:'duplicate-file'};
      seen.add(key);paths.push(p);
    }
    if(paths.length>capacity)return {ok:false,code:'queue-full'};
    return {ok:true,paths};
  }
  /* ---------- quality inspection ---------- */
  // Collects what the detectors logged, one line at a time, so memory does not grow with the length of the file.
  function createInspector({ start = 0, span = 0, limit = 2000 } = {}) {
    const rows = [], open = {}, counts = { black: 0, frozen: 0, silence: 0, errors: 0 };
    let peak = null, mean = null;
    const end = start + span;
    const add = (type, from, to, value = '') => { if (rows.length < limit) rows.push({ type, from, to, value }); };
    const range = (type, from, to) => { counts[type]++; add(type, start + from, Math.min(end || Infinity, start + to)); };
    return {
      line(text) {
        let m;
        if ((m = /black_start:\s*([\d.]+)\s+black_end:\s*([\d.]+)/.exec(text))) range('black', +m[1], +m[2]);
        else if ((m = /freeze_start:\s*([\d.]+)/.exec(text))) open.frozen = +m[1];
        else if ((m = /freeze_end:\s*([\d.]+)/.exec(text))) { if (open.frozen !== undefined) range('frozen', open.frozen, +m[1]); delete open.frozen; }
        else if ((m = /silence_start:\s*(-?[\d.]+)/.exec(text))) open.silence = Math.max(0, +m[1]);
        else if ((m = /silence_end:\s*([\d.]+)/.exec(text))) { if (open.silence !== undefined) range('silence', open.silence, +m[1]); delete open.silence; }
        else if ((m = /max_volume:\s*(-?[\d.]+) dB/.exec(text))) peak = +m[1];
        else if ((m = /mean_volume:\s*(-?[\d.]+) dB/.exec(text))) mean = +m[1];
        else if (/\[(error|fatal|panic)\]/.test(text)) { counts.errors++; add('decode_error', null, null, text.replace(/[\x00-\x1f]/g, ' ').replace(/^\s*(\[[^\]]*\]\s*)+/, '').slice(0, 200)); }
      },
      finish() {
        for (const type of ['frozen', 'silence']) if (open[type] !== undefined) range(type, open[type], span);
        if (peak !== null) add('peak_dbfs', null, null, String(peak));
        if (mean !== null) add('mean_dbfs', null, null, String(mean));
        return { summary: { ...counts, peak, mean }, rows };
      },
    };
  }
  const clock = (s) => { if (s === null) return ''; const ms = Math.round(s * 1000), p = (n, w = 2) => String(n).padStart(w, '0'); return p(Math.floor(ms / 3600000)) + ':' + p(Math.floor(ms / 60000) % 60) + ':' + p(Math.floor(ms / 1000) % 60) + '.' + p(ms % 1000, 3); };
  // Semicolon-separated, quoted: opens directly in a spreadsheet; a leading = + - @ in a message is neutralised.
  function inspectionCsv(result) {
    const cell = (v) => { let t = String(v); if (/^[=+@\t]|^-(?![\d.]+$)/.test(t)) t = "'" + t; return '"' + t.replace(/"/g, '""') + '"'; };
    return '\ufeff' + [['type', 'from', 'to', 'value'], ...result.rows.map((r) => [r.type, clock(r.from), clock(r.to), r.value])].map((r) => r.map(cell).join(';')).join('\r\n') + '\r\n';
  }

  return { MAX_SEGMENTS, normalizeSegments, timelineDuration, chapterMetadata, retimeCues, createEdl, parseEdl, timelineArgs, createInspector, inspectionCsv, supportsOutputCover,outputCoverLimit,coverForItem,matchedAudioTags,playlistQueuePlan, onlineSource, CODECS, SPEEDS, CREATIVE_PRESETS, PRESETS, DEFAULTS, LIMITS, AUDIO_ONLY,OPERATIONS,needsVideoEncoder, validateOptions, validSubtitlePath, escapeFilterPath, parseEncoders, requiredAudioEncoder, parseHwaccels, encoderOrder, summarize, isHardware, buildArgs, outputExt, canTwoPass, predictBytes, estimateVideoKbps, parseProbe, sanitizeSuffix };
});
