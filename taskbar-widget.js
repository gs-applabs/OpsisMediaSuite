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
  // A retiring process still owns its taskbar surfaces until it actually exits.
  let child = null;
  let stopping = false, ready = false, blocked = false, failed = false;
  let lastConfigure = '', lastView = '', reader = null, forceTimer = null;
  let closed = false;
  let enabled = false;
  let settings = { lang: 'el', labels: {} };
  let media = { title: '', artist: '', artwork: '', playing: false };
  const starts = [];
  // Where the user docked or dropped the player; kept across restarts.
  const valid = value => ANCHORS.has(value?.anchor) && Number.isFinite(value.offset) && value.offset >= 0 && value.offset <= 1;
  let place = { anchor: 'end', offset: 0 };
  try { const saved = loadPosition?.(); if (valid(saved)) place = { anchor: saved.anchor, offset: saved.offset }; } catch { /* first run */ }

  const text = value => (typeof value === 'string' ? value.slice(0, 300) : '');

  function configMessage() {
    const { lang, labels } = settings;
    return { type: 'configure', widget: enabled, light: false, lang, widgetPosition: place.anchor, widgetOffset: place.offset, dragLabel: text(labels.drag),
      openLabel: 'Opsis Media Suite', prevLabel: text(labels.prev), playLabel: text(media.playing ? labels.pause : labels.play),
      nextLabel: text(labels.next) };
  }
  function viewMessage() {
    const loaded = !!media.title;
    const artwork = typeof media.artwork === 'string' && media.artwork.length <= 12000 ? media.artwork : '';
    return { type: 'widget', title: text(media.title), artist: text(media.artist), artwork, playing: media.playing === true,
      canPlay: loaded, canPrev: loaded, canNext: loaded };
  }

  // At most the latest configure and view snapshots are retained in JS. Once
  // the pipe signals backpressure, never append repeated metadata or artwork.
  function flush() {
    if (!child || stopping || !enabled || !ready || blocked || !child.stdin.writable) return;
    const config=JSON.stringify(configMessage()), view=JSON.stringify(viewMessage());
    try {
      if(config!==lastConfigure) {
        lastConfigure=config;
        blocked=!child.stdin.write(config+'\n');
      }
      if(!blocked&&view!==lastView) {
        lastView=view;
        blocked=!child.stdin.write(view+'\n');
      }
    } catch { fail(); }
  }

  function ended(process) {
    if (child !== process) return;
    // Only a stop that we asked for restarts by itself; a broken helper is reported.
    const restart=stopping&&!failed;
    failed=false;
    if(forceTimer)clearTimeout(forceTimer);
    forceTimer=null;
    reader?.close(); reader=null;
    child=null; stopping=ready=blocked=false;
    lastConfigure=lastView='';
    if(!closed&&enabled) {
      if(restart)start();
      else onStatus('HELPER-EXIT');
    }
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
    stopping=ready=blocked=false; lastConfigure=lastView='';
    reader=readline.createInterface({ input: process.stdout });
    reader.on('line', line => {
      if (child !== process || stopping || closed || !enabled || line.length > 4096) return;
      let message;
      try { message = JSON.parse(line); } catch { return; }
      if (message?.type === 'ready') { ready=true; flush(); }
      else if (!ready) return;
      else if (message?.type === 'widget' && (ACTIONS.has(message.action) || message.action === 'open')) onAction(message.action);
      else if (message?.type === 'taskbar-position') {
        const next = { anchor: message.anchor, offset: message.position };
        if (!valid(next)) return;
        place = next;
        try { savePosition?.(next); } catch { /* the position still applies until exit */ }
      }
      else if (message?.type === 'taskbar-status' && typeof message.status === 'string' && STATUS.test(message.status)) onStatus(message.status);
    });
    process.stdin.on('drain',()=>{if(child===process&&!stopping){blocked=false;flush();}});
    process.stdin.on('error', () => { if(child===process)fail(); });
    // Spawn errors have no process to retire. Errors on an existing child do
    // not prove that Explorer surfaces were released; wait for exit/close.
    process.once('error', () => { if(!process.pid)ended(process);else if(child===process)fail(); });
    process.once('exit', () => ended(process));
    process.once('close', () => ended(process));
  }

  function fail() {
    if(!child||stopping)return;
    failed=true; stop();
  }

  function stop() {
    const active=child;
    if(!active||stopping)return;
    stopping=true; ready=false; blocked=false;
    try { active.stdin.end(); } catch {}
    forceTimer=setTimeout(()=>{
      if(child===active&&active.exitCode===null)try{active.kill();}catch{}
    },1500);
    forceTimer.unref?.();
  }

  return {
    available,
    get running() { return !!child && !stopping; },
    setEnabled(on, next) {
      if (next) settings = next;
      enabled = on === true && !closed;
      if (!enabled) { stop(); onStatus(''); return; }
      if (child) flush(); else start();
    },
    update(next) {
      media = { title: next.title, artist: next.artist, artwork: next.artwork, playing: next.playing };
      // A new title is also the moment to retry a helper that ended.
      if (!child) { start(); return; }
      flush();
    },
    close() { closed = true; enabled = false; stop(); },
  };
}

module.exports = { createTaskbarWidget, helperPath };
