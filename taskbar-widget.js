'use strict';
// The player inside the Windows taskbar. Electron cannot draw there, so a small helper (windows-desktop/)
// does; this module only tells it what is playing and turns its buttons into the existing media actions.
// Nothing is started while the option is off, and the helper ends with its input pipe.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');

const EXECUTABLE = 'Opsis.WindowsDesktop.exe';
const ACTIONS = new Set(['prev', 'playpause', 'next']);
const STATUS = /^(?:CHECKING|NO-TASKBAR|NO-BOUNDS|NO-SPACE|NOT-VISIBLE|ATTACH-FAILED|HELPER-EXIT|(?:WIN32|ATTACHED|PARTIAL)-[0-9]{1,10})?$/;
const ANCHORS = new Set(['start', 'apps', 'left', 'end', 'manual']);
const MAX_STARTS = 4;
const START_WINDOW_MS = 120000;

function helperPath() {
  const packaged = process.resourcesPath && path.join(process.resourcesPath, 'windows-desktop', EXECUTABLE);
  return packaged && fs.existsSync(packaged) ? packaged : path.join(__dirname, 'windows-desktop', 'out', EXECUTABLE);
}

function createTaskbarWidget({ onAction, onStatus, executable = helperPath(), run = spawn, platform = process.platform, loadPosition, savePosition }) {
  const available = platform === 'win32' && fs.existsSync(executable);
  let child = null;
  let closed = false;
  let enabled = false;
  let settings = { lang: 'el', labels: {} };
  let media = { title: '', artist: '', artwork: '', playing: false };
  const starts = [];
  // Where the user docked or dropped the player; kept across restarts.
  const valid = value => ANCHORS.has(value?.anchor) && Number.isFinite(value.offset) && value.offset >= 0 && value.offset <= 1;
  let place = { anchor: 'end', offset: 0 };
  try { const saved = loadPosition?.(); if (valid(saved)) place = { anchor: saved.anchor, offset: saved.offset }; } catch { /* first run */ }

  const write = message => { if (child?.stdin.writable) child.stdin.write(JSON.stringify(message) + '\n'); };
  const text = value => (typeof value === 'string' ? value.slice(0, 300) : '');

  function configure() {
    const { lang, labels } = settings;
    write({ type: 'configure', widget: enabled, light: false, lang, widgetPosition: place.anchor, widgetOffset: place.offset, dragLabel: text(labels.drag),
      openLabel: 'Opsis Media Suite', prevLabel: text(labels.prev), playLabel: text(media.playing ? labels.pause : labels.play),
      nextLabel: text(labels.next) });
  }
  function paint() {
    const loaded = !!media.title;
    const artwork = typeof media.artwork === 'string' && media.artwork.length <= 12000 ? media.artwork : '';
    write({ type: 'widget', title: text(media.title), artist: text(media.artist), artwork, playing: media.playing === true,
      canPlay: loaded, canPrev: loaded, canNext: loaded });
  }

  function ended(process) {
    if (child !== process) return;
    child = null;
    if (!closed && enabled) onStatus('HELPER-EXIT');
  }

  function start() {
    if (closed || !available || child || !enabled) return;
    const now = Date.now();
    while (starts.length && now - starts[0] >= START_WINDOW_MS) starts.shift();
    if (starts.length >= MAX_STARTS) return;
    starts.push(now);
    let process;
    try { process = run(executable, [], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] }); }
    catch { onStatus('HELPER-EXIT'); return; }
    child = process;
    readline.createInterface({ input: process.stdout }).on('line', line => {
      if (child !== process || closed || line.length > 4096) return;
      let message;
      try { message = JSON.parse(line); } catch { return; }
      if (message?.type === 'ready') { configure(); paint(); }
      else if (message?.type === 'widget' && (ACTIONS.has(message.action) || message.action === 'open')) onAction(message.action);
      else if (message?.type === 'taskbar-position') {
        const next = { anchor: message.anchor, offset: message.position };
        if (!valid(next)) return;
        place = next;
        try { savePosition?.(next); } catch { /* the position still applies until exit */ }
      }
      else if (message?.type === 'taskbar-status' && typeof message.status === 'string' && STATUS.test(message.status)) onStatus(message.status);
    });
    process.stdin.on('error', () => { /* helper ended before consuming the write */ });
    process.once('error', () => ended(process));
    process.once('exit', () => ended(process));
  }

  function stop() {
    const active = child;
    child = null;
    if (!active) return;
    active.stdin.end();
    const force = setTimeout(() => { if (active.exitCode === null) active.kill(); }, 1500);
    force.unref?.();
    active.once('exit', () => clearTimeout(force));
  }

  return {
    available,
    get running() { return !!child; },
    setEnabled(on, next) {
      if (next) settings = next;
      enabled = on === true && !closed;
      if (!enabled) { stop(); onStatus(''); return; }
      if (child) { configure(); paint(); } else start();
    },
    update(next) {
      const playingChanged = media.playing !== next.playing;
      media = { title: next.title, artist: next.artist, artwork: next.artwork, playing: next.playing };
      // A new title is also the moment to retry a helper that ended.
      if (!child) { start(); return; }
      if (playingChanged) configure();
      paint();
    },
    close() { closed = true; enabled = false; stop(); },
  };
}

module.exports = { createTaskbarWidget, helperPath };
