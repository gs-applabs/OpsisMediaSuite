'use strict';
// Editing timeline of the video converter (R45-MED-03): a waveform of the source, segments with chapter titles in any order
// and a reusable edit list file. It only describes the cut; the converter queue exports it and the source is never written.
(function () {
  const V = window.WaveframeVideo;
  const api = window.waveframe;
  const state = new Map(); // queue item ID -> { path, segments, info, loading }
  let box = null, current = null, changed = () => {}, resizeObserver = null, resizeFallback = null;
  let importEpoch = 0, renderEpoch = 0;
  const invalidateImport = () => { importEpoch++; };

  const fmt = (s, vars) => Object.entries(vars).reduce((acc, [k, v]) => acc.split(`{${k}}`).join(String(v)), s);
  const el = (tag, props = {}, kids = []) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) { if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k.startsWith('data-') || k.startsWith('aria-') || k === 'role') e.setAttribute(k, v); else e[k] = v; }
    for (const c of [].concat(kids)) if (c) e.append(c);
    return e;
  };
  const stamp = (sec) => {
    const ms = Math.max(0, Math.round(sec * 1000)), m = Math.floor(ms / 60000), s = Math.floor(ms / 1000) % 60;
    return m + ':' + String(s).padStart(2, '0') + '.' + String(ms % 1000).padStart(3, '0');
  };
  // Use the player time parser; retain the converter's short clock fields.
  const parse = text => window.WaveframeVp.parseSeekTime(text, true) ?? NaN;
  // A path may be reused by a different file after removal/re-addition.
  // Keep the existing per-item draft only while its queue identity matches.
  const sourceKey = source => source && typeof source.id === 'string' && source.id ? source.id : null;
  const sameSource = (a, b) => sourceKey(a) === sourceKey(b) && a?.path === b?.path;
  const dataFor = source => {
    const key = sourceKey(source), data = key && state.get(key);
    return data && data.path === source.path ? data : null;
  };
  const entry = () => dataFor(current);
  const $ = (id) => box.querySelector('#' + id);
  const fieldIds = ['vidTlStart', 'vidTlEnd', 'vidTlTitle'];
  function rememberFields(data) {
    if (data && data.info) data.draft = fieldIds.map(id => $(id).value);
  }
  function showFields(data) {
    const values = data && data.info ? (data.draft || [stamp(0), stamp(data.info.duration), '']) : ['', '', ''];
    fieldIds.forEach((id, i) => { $(id).value = values[i]; });
  }
  const say = (key) => { $('vidTlStatus').textContent = key ? t(key) : ''; };

  function draw() {
    const canvas = $('vidTlWave'), data = entry(), info = data && data.info;
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    const scale = Math.min(3, Math.max(1, Number(window.devicePixelRatio) || 1));
    const pixelsWide = Math.round(width * scale), pixelsHigh = Math.round(height * scale);
    if (canvas.width !== pixelsWide) canvas.width = pixelsWide;
    if (canvas.height !== pixelsHigh) canvas.height = pixelsHigh;
    const g = canvas.getContext('2d'), style = getComputedStyle(canvas);
    if (!g) return;
    g.setTransform(pixelsWide / width, 0, 0, pixelsHigh / height, 0, 0);
    g.clearRect(0, 0, width, height);
    if (!info || !Number.isFinite(info.duration) || info.duration <= 0) return;
    // chosen segments first, behind the wave
    g.fillStyle = style.getPropertyValue('--accent').trim() || style.color;
    g.globalAlpha = 0.22;
    for (const s of data.segments) g.fillRect(width * s.start / info.duration, 0, Math.max(1, width * (s.end - s.start) / info.duration), height);
    g.globalAlpha = 1;
    // Preview the draft interval independently of committed segments. A reversed
    // or out-of-range draft never paints a misleading selection.
    const start = parse($('vidTlStart').value), end = parse($('vidTlEnd').value);
    if (Number.isFinite(start) && Number.isFinite(end) && start >= 0 && end <= info.duration && end > start) {
      const left = width * start / info.duration, span = width * (end - start) / info.duration;
      g.globalAlpha = 0.12; g.fillRect(left, 0, span, height); g.globalAlpha = 1;
    }
    // Distinct edge bars convey the selected intervals without relying on tint alone.
    for (const s of data.segments) {
      const left = Math.max(0, Math.min(width - 1, width * s.start / info.duration));
      const right = Math.max(left, Math.min(width - 1, width * s.end / info.duration));
      g.fillRect(left, 0, Math.max(1, right - left), 3);
      g.fillRect(left, height - 3, Math.max(1, right - left), 3);
    }
    g.fillStyle = style.color;
    const peaks = info.peaks || [];
    for (let x = 0; x < width && peaks.length; x++) {
      const from = Math.floor(x * peaks.length / width), to = Math.max(from + 1, Math.floor((x + 1) * peaks.length / width));
      let top = 0; for (let i = from; i < to; i++) top = Math.max(top, peaks[i]);
      const h = Math.max(1, top * (height - 4));
      g.fillRect(x, (height - h) / 2, 1, h);
    }
    // Chapter positions use short ticks, not the full-height draft boundaries.
    // Collapse neighboring markers into one pixel at narrow viewport widths.
    g.fillStyle = style.color;
    g.globalAlpha = 0.65;
    const chapterPixels = new Set();
    for (const chapter of (info.chapters || [])) {
      if (!Number.isFinite(chapter.start) || chapter.start < 0 || chapter.start > info.duration) continue;
      const x = Math.max(0, Math.min(width - 1, Math.round(width * chapter.start / info.duration)));
      if (chapterPixels.has(x)) continue;
      chapterPixels.add(x); g.fillRect(x, 0, 1, Math.min(7, height));
    }
    g.globalAlpha = 1;
    g.fillStyle = g.strokeStyle = style.getPropertyValue('--accent').trim() || style.color;
    for (const [i, id] of ['vidTlStart', 'vidTlEnd'].entries()) {
      const at = parse($(id).value);
      if (!Number.isFinite(at) || at < 0 || at > info.duration) continue;
      const x = Math.max(0, Math.min(width - 2, width * at / info.duration));
      // Solid start, dashed end: still distinguishable in monochrome/high contrast.
      if (i === 0) g.fillRect(x, 0, 2, height);
      else for (let y = 0; y < height; y += 8) g.fillRect(x, y, 2, Math.min(4, height - y));
    }
  }

  function render(focusIndex = null, restoreFocus = true) {
    if (!box) return;
    const generation = ++renderEpoch;
    const owner = box, data = entry(), list = $('vidTlList'), info = data && data.info;
    const active = document.activeElement;
    const oldRows = Array.from(list.children);
    const oldIndex = oldRows.findIndex(row => Array.from(row.children).includes(active));
    const actionIndex = oldIndex < 0 ? -1 : Array.from(oldRows[oldIndex].children).indexOf(active);
    const scrollTop = list.scrollTop;
    list.textContent = '';
    for (const id of ['vidTlStart', 'vidTlEnd', 'vidTlTitle', 'vidTlAdd', 'vidTlLoad']) $(id).disabled = !info;
    $('vidTlChapters').disabled = !info || !info.chapters.length;
    $('vidTlSave').disabled = !info || !data.segments.length;
    const segments = data ? data.segments : [];
    segments.forEach((s, i) => {
      const name = s.title || fmt(t('vid.tl.segment'), { n: i + 1 });
      const live = () => generation === renderEpoch && box === owner && !owner.classList.contains('dep-hidden') && entry() === data && data.segments === segments;
      const move = (delta) => {
        if (!live() || i + delta < 0 || i + delta >= segments.length) return;
        const next = [...segments]; [next[i], next[i + delta]] = [next[i + delta], next[i]];
        invalidateImport(); data.segments = next; render(i + delta); changed();
      };
      const button = (text, label, action, disabled = false) => el('button', { type: 'button', class: 'small-btn', text, title: label, 'aria-label': label + ' — ' + name, disabled, onclick: () => { if (!disabled && live()) action(); } });
      const labels = OpsisFeatureGuide.conversionCenterUi(document.documentElement.lang);
      list.append(el('li', { class: 'vid-tl-row' }, [
        el('span', { class: 'vid-tl-name', text: name, title: name }),
        el('span', { class: 'vid-meta', text: stamp(s.start) + ' – ' + stamp(s.end) }),
        button('↑', labels.up, () => move(-1), i === 0),
        button('↓', labels.down, () => move(1), i === segments.length - 1),
        button(t('conv.remove'), t('conv.remove'), () => { invalidateImport(); data.segments = segments.filter((_, n) => n !== i); render(i); changed(); }),
      ]));
    });
    $('vidTlTotal').textContent = segments.length ? fmt(t('vid.tl.total'), { n: segments.length, time: stamp(V.timelineDuration(segments)) }) : t('vid.tl.empty');
    // Restore only focus that belonged to the old list. Never steal focus
    // from a search field, another panel or the file chooser.
    list.scrollTop = scrollTop;
    if (restoreFocus && oldIndex >= 0 && actionIndex >= 2) {
      const row = list.children[Math.min(focusIndex ?? oldIndex, segments.length - 1)];
      const target = row && (row.children[actionIndex].disabled
        ? Array.from(row.children).slice(2).find(b => !b.disabled)
        : row.children[actionIndex]);
      (target || $('vidTlAdd')).focus?.();
    }
    draw();
  }

  function add(rows, replace = false) {
    const data = entry();
    if (!data || !data.info) return false;
    const next = V.normalizeSegments(replace ? rows : [...data.segments, ...rows], data.info.duration);
    if (!next) { say('vid.tl.badRange'); return false; }
    invalidateImport(); data.segments = next; say(''); render(); changed();
    return true;
  }

  async function load() {
    const source = current, data = entry();
    if (!source || !data || data.info || data.loading) return;
    data.loading = true; say('conv.st.work');
    let info = null;
    try { info = await api.vidTimelineInfo(source.path); } catch {}
    data.loading = false;
    // Cache the result for its actual source, including when another file is selected.
    if (dataFor(source) !== data) return;
    if (info) data.info = info;
    if (entry() !== data || box.classList.contains('dep-hidden')) return;
    if (!info) { say('vid.tl.badRange'); return; }
    showFields(data);
    say(info.peaks ? '' : 'vid.tl.noAudio');
    render();
  }

  function build(onChange) {
    // Rebuilding the conversion surface must not retain old observers/listeners.
    if (box && !box.classList.contains('dep-hidden')) rememberFields(entry());
    invalidateImport();
    resizeObserver?.disconnect(); resizeObserver = null;
    if (resizeFallback) { window.removeEventListener('resize', resizeFallback); resizeFallback = null; }
    changed = onChange || (() => {});
    const field = (id, key, props) => el('div', { class: 'conv-field' }, [el('label', { class: 'field-label', htmlFor: id, text: t(key) }), el('input', { id, type: 'text', ...props })]);
    const button = (id, key) => el('button', { type: 'button', class: 'small-btn', id, text: t(key) });
    box = el('div', { class: 'opt-box vid-tl dep-hidden', id: 'vidTimelineBox' }, [
      el('h4', { class: 'opt-title', text: t('vid.op.timeline') }),
      el('p', { class: 'hint', text: t('vid.tl.waveform') }),
      el('canvas', { id: 'vidTlWave', class: 'vid-tl-wave', role: 'img', 'aria-label': t('vid.tl.waveform') }),
      el('div', { class: 'conv-grid' }, [field('vidTlStart', 'vid.tl.start', { inputMode: 'decimal', maxLength: 16 }), field('vidTlEnd', 'vid.tl.end', { inputMode: 'decimal', maxLength: 16 }), field('vidTlTitle', 'vid.tl.title', { maxLength: 120 })]),
      el('div', { class: 'settings-btn-row' }, [button('vidTlAdd', 'vid.tl.add'), button('vidTlChapters', 'vid.tl.chapters'), button('vidTlSave', 'vid.tl.save'), button('vidTlLoad', 'vid.tl.load'), el('input', { id: 'vidTlFile', type: 'file', accept: '.json', class: 'dep-hidden' })]),
      el('ol', { class: 'vid-tl-list', id: 'vidTlList' }),
      el('p', { class: 'hint', id: 'vidTlTotal' }),
      el('p', { class: 'hint', id: 'vidTlStatus', role: 'status' }),
    ]);
    const owner = box;
    const on = (id, type, fn) => owner.querySelector('#' + id).addEventListener(type, e => {
      if (box === owner && !owner.classList.contains('dep-hidden')) return fn(e);
    });
    on('vidTlWave', 'click', (e) => {
      const info = entry() && entry().info; if (!info) return;
      const r = e.currentTarget.getBoundingClientRect();
      if (!(r.width > 0) || !Number.isFinite(info.duration) || info.duration <= 0) return;
      const at = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * info.duration;
      invalidateImport(); $(e.shiftKey ? 'vidTlEnd' : 'vidTlStart').value = stamp(at); draw();
    });
    for (const id of fieldIds) on(id, 'input', () => { invalidateImport(); if (id !== 'vidTlTitle') draw(); });
    on('vidTlAdd', 'click', () => { if (add([{ start: parse($('vidTlStart').value), end: parse($('vidTlEnd').value), title: $('vidTlTitle').value }])) $('vidTlTitle').value = ''; });
    on('vidTlChapters', 'click', () => { const data = entry(); if (data && data.info) add(data.info.chapters, true); });
    on('vidTlSave', 'click', () => {
      const data = entry(); if (!data || !data.segments.length) return;
      downloadText(current.name.replace(/\.[^.]+$/, '') + '.edl.json', V.createEdl({ name: current.name, duration: data.info.duration }, data.segments));
    });
    // Bind the native chooser to the item and edit epoch at OPEN time, not
    // just when its asynchronous change event eventually arrives.
    let picker = null;
    on('vidTlLoad', 'click', () => {
      const data = entry(); if (!data || !data.info) return;
      picker = { data, request: ++importEpoch };
      const input = $('vidTlFile'); input.value = ''; input.click();
    });
    on('vidTlFile', 'cancel', () => { picker = null; });
    on('vidTlFile', 'change', async (e) => {
      const file = e.target.files[0]; e.target.value = '';
      const admission = picker; picker = null;
      if (!file || !admission || admission.request !== importEpoch || entry() !== admission.data) return;
      const { data, request } = admission;
      let edl = null;
      try { if (file.size <= 65536) edl = V.parseEdl(await file.text()); } catch { /* unreadable edit list */ }
      if (request !== importEpoch || box !== owner || owner.classList.contains('dep-hidden') || entry() !== data) return;
      const segments = edl && V.normalizeSegments(edl.segments, data.info.duration);
      if (!segments) { say('vid.tl.badList'); return; }
      invalidateImport(); data.segments = segments; say(''); render(); changed();
    });
    const resized = () => { if (box === owner && !owner.classList.contains('dep-hidden')) draw(); };
    // Parent panel resizing, sidebar changes and CSS reflow do not necessarily
    // emit window.resize. Observe the actual waveform content box.
    if (typeof window.ResizeObserver === 'function') {
      resizeObserver = new window.ResizeObserver(resized);
      resizeObserver.observe($('vidTlWave'));
    } else {
      resizeFallback = resized;
      window.addEventListener('resize', resizeFallback);
    }
    return box;
  }

  // source = the only queued file, or null; visible = the timeline operation is selected.
  function update(source, visible, count) {
    if (!box) return;
    const sourceChanged = !sameSource(current, source);
    const wasHidden = box.classList.contains('dep-hidden');
    if (!wasHidden && (sourceChanged || !visible)) rememberFields(entry());
    if (sourceChanged || wasHidden === visible) invalidateImport();
    box.classList.toggle('dep-hidden', !visible);
    current = source;
    const key = sourceKey(source);
    if (key && !dataFor(source)) {
      if (!state.has(key) && state.size >= 16) state.delete(state.keys().next().value);
      state.set(key, { path: source.path, segments: [], info: null, loading: false });
    }
    if (sourceChanged || wasHidden) showFields(entry());
    if (!visible) return;
    render(null, !sourceChanged);
    const data = entry();
    if (!data) { say(count > 1 ? 'vid.tl.oneFile' : ''); return; }
    if (sourceChanged || wasHidden) say(data.loading ? 'conv.st.work' : data.info && !data.info.peaks ? 'vid.tl.noAudio' : '');
    void load();
  }
  const segments = (source) => { const data = dataFor(source); return data ? data.segments.map((s) => ({ ...s })) : []; };

  window.OpsisTimeline = { build, update, segments, add, redraw: () => box && draw() };
})();
