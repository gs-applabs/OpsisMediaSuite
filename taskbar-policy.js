'use strict';
// What the Suite does on and around the Windows taskbar, as small pure rules so they can be tested without a desktop.
//
// Coexistence with the Opsis News Crawler (a strip drawn inside the empty part of the taskbar, between the running
// application buttons and the notification area) and with any other program that owns media keys:
//  * the Suite adds exactly one taskbar button (its main window); every other window it opens has no button,
//    so the free space the Crawler measures changes by one button and never by more;
//  * its thumbnail toolbar lives inside the preview of that button, outside the taskbar strip;
//  * its always-on-top windows (mini player, flyout) stay inside the display work area, which excludes the taskbar,
//    so they never cover the strip;
//  * on Windows the existing MediaSession owns media keys; no process-global media shortcut steals ownership.
//    Other platforms keep the old bounded shortcut behavior and release keys at close.

const MEDIA_KEYS = Object.freeze([
  Object.freeze({ accelerator: 'MediaPlayPause', action: 'playpause' }),
  Object.freeze({ accelerator: 'MediaNextTrack', action: 'next' }),
  Object.freeze({ accelerator: 'MediaPreviousTrack', action: 'prev' }),
  Object.freeze({ accelerator: 'MediaStop', action: 'stop' }),
]);

// Windows uses the existing renderer MediaSession as the only media-key owner.
// Electron's explicit internal-handling switch in GlobalShortcut::Register is macOS-only;
// on Windows this policy avoids competing global shortcut ownership, not a proven SMTC cure.
// On other platforms preserve the previous bounded shortcut behavior.
function registerMediaKeys(shortcuts, send, platform = process.platform) {
  const registered = [], refused = [];
  if (platform === 'win32') return { registered, refused, owner: 'system-media-session' };
  for (const { accelerator, action } of MEDIA_KEYS) {
    let ok = false;
    try { ok = shortcuts.register(accelerator, () => send(action)) === true; } catch { ok = false; }
    (ok ? registered : refused).push(accelerator);
  }
  return { registered, refused, owner: 'global-shortcut' };
}

// Releases only the keys this app holds; a key owned by another program is never touched.
function releaseMediaKeys(shortcuts, platform = process.platform) {
  // Windows never registered these keys; do not query or unregister them on close.
  if (platform === 'win32') return [];
  const released = [];
  for (const { accelerator } of MEDIA_KEYS) {
    let held = false;
    try { held = shortcuts.isRegistered(accelerator) === true; } catch { held = false; }
    if (!held) continue;
    try { shortcuts.unregister(accelerator); released.push(accelerator); } catch { /* already gone */ }
  }
  return released;
}

const FALLBACK_LABELS = Object.freeze({ prev: 'Previous', next: 'Next', play: 'Play', pause: 'Pause' });
const cleanLabel = (value, fallback) => (typeof value === 'string' && value.trim() && value.length <= 120 ? value.trim() : fallback);

// The three buttons of the taskbar thumbnail toolbar, in order. Windows allows at most seven.
function thumbbarButtons({ playing, labels, icons }) {
  if (!icons || !['prev', 'play', 'pause', 'next'].every((k) => icons[k])) return [];
  const text = { prev: cleanLabel(labels?.prev, FALLBACK_LABELS.prev), next: cleanLabel(labels?.next, FALLBACK_LABELS.next), play: cleanLabel(labels?.play, FALLBACK_LABELS.play), pause: cleanLabel(labels?.pause, FALLBACK_LABELS.pause) };
  return [
    { id: 'prev', action: 'prev', icon: icons.prev, tooltip: text.prev },
    { id: 'playpause', action: 'playpause', icon: playing ? icons.pause : icons.play, tooltip: playing ? text.pause : text.play },
    { id: 'next', action: 'next', icon: icons.next, tooltip: text.next },
  ];
}

const MINI_SIZE = Object.freeze({ width: 340, height: 130 });
// The mini-player test used by the rest of the app.
const isMiniWidth = (width) => Number.isFinite(width) && width < 700;

const finite = (v) => Number.isFinite(v);
function validRect(r) { return !!r && [r.x, r.y, r.width, r.height].every(finite) && r.width > 0 && r.height > 0; }

// True when the whole window is inside the work area (the screen minus the taskbar and docked bars).
function insideWorkArea(bounds, workArea) {
  return validRect(bounds) && validRect(workArea)
    && bounds.x >= workArea.x && bounds.y >= workArea.y
    && bounds.x + bounds.width <= workArea.x + workArea.width && bounds.y + bounds.height <= workArea.y + workArea.height;
}

// Moves a window the least possible distance so that it is inside the work area; shrinks it only when it cannot fit.
function clampToWorkArea(bounds, workArea) {
  if (!validRect(bounds) || !validRect(workArea)) return bounds;
  const width = Math.min(bounds.width, workArea.width), height = Math.min(bounds.height, workArea.height);
  return {
    x: Math.min(Math.max(bounds.x, workArea.x), workArea.x + workArea.width - width),
    y: Math.min(Math.max(bounds.y, workArea.y), workArea.y + workArea.height - height),
    width, height,
  };
}

// Where the taskbar sits, from the difference between a display's bounds and its work area.
function taskbarEdge(bounds, workArea) {
  if (!validRect(bounds) || !validRect(workArea)) return null;
  if (workArea.y > bounds.y) return 'top';
  if (workArea.y + workArea.height < bounds.y + bounds.height) return 'bottom';
  if (workArea.x > bounds.x) return 'left';
  if (workArea.x + workArea.width < bounds.x + bounds.width) return 'right';
  return null; // hidden automatically, or none
}

// Place the local flyout near the current taskbar edge, never in the strip.
// Use physical screen work-area coordinates, including negative monitor origins.
function flyoutBounds(display) {
  const work=display?.workArea;
  if(!validRect(work))return null;
  const edge=taskbarEdge(display.bounds,work),width=Math.min(360,work.width),height=Math.min(300,work.height);
  const gapX=Math.min(12,work.width-width),gapY=Math.min(12,work.height-height);
  return {x:edge==='left'?work.x+gapX:work.x+work.width-width-gapX,
    y:edge==='top'?work.y+gapY:work.y+work.height-height-gapY,width,height};
}

// A single subscription per live surface. Display changes include DPI, docked
// taskbars, work-area changes and monitor removal. No desktop hooks or polling.
function watchDisplayChanges(screen, update) {
  const events=['display-added','display-removed','display-metrics-changed'];
  let active=true;
  const changed=()=>{if(active)update();};
  for(const name of events)screen.on(name,changed);
  return ()=>{if(!active)return;active=false;for(const name of events)screen.removeListener(name,changed);};
}
function miniBounds(bounds,workArea){
  if(!validRect(bounds)||!validRect(workArea))return null;
  return clampToWorkArea({...bounds,...MINI_SIZE},workArea);
}

// The commands of the notification-area menu and of the taskbar jump list. One list, so the two stay alike.
const MENU_LABELS = Object.freeze({
  show: 'Show Opsis Media Suite', quit: 'Quit', audio: 'Music', video: 'Video', photo: 'Photos',
  openAudio: 'Open music…', openVideo: 'Open video…', openPhoto: 'Open photo…', player: 'Go to music',
  videoView: 'Go to video', photoView: 'Photo editing', collage: 'Photo collage', enhance: 'Audio enhancer',
  converter: 'Convert', mini: 'Mini player', play: 'Play', pause: 'Pause', next: 'Next', prev: 'Previous',
});
// Playback commands act on what is already loaded and never bring the window forward.
const TRANSPORT_ACTIONS = Object.freeze(['playpause', 'prev', 'next']);
const VIEW_ACTIONS = Object.freeze(['open-audio', 'open-video', 'open-photo', 'player', 'video', 'photo', 'collage', 'enhance', 'converter', 'mini']);
const ACTION_LABELS = Object.freeze({ 'open-audio': 'openAudio', 'open-video': 'openVideo', 'open-photo': 'openPhoto', video: 'videoView', photo: 'photoView' });

function menuLabels(labels) {
  return Object.fromEntries(Object.entries(MENU_LABELS).map(([key, fallback]) => [key, cleanLabel(labels?.[key], fallback)]));
}
const actionLabel = (text, action) => action === 'playpause' ? `${text.play} / ${text.pause}` : text[ACTION_LABELS[action] || action];

// The entries between "Show" and "Quit" of the notification-area menu.
function trayItems(labels, run) {
  const text = menuLabels(labels);
  const item = (action) => ({ label: actionLabel(text, action), click: () => run(action) });
  return [
    { label: text.audio, submenu: [item('open-audio'), item('player'), { type: 'separator' }, ...TRANSPORT_ACTIONS.map(item)] },
    { label: text.video, submenu: [item('open-video'), item('video')] },
    { label: text.photo, submenu: [item('open-photo'), item('photo'), item('collage')] },
    item('mini'),
  ];
}

// The taskbar button menu: everything the tray offers, grouped the same way, plus the other sections of the app.
// Windows 11 draws only the first thirteen tasks of a jump list, so there are never more than that.
const JUMP_GROUPS = Object.freeze([
  Object.freeze(['open-audio', 'player', ...TRANSPORT_ACTIONS]),
  Object.freeze(['open-video', 'video']),
  Object.freeze(['open-photo', 'photo', 'collage']),
  Object.freeze(['enhance', 'converter', 'mini']),
]);
const jumpTask = (text, execPath) => (action) => ({ type: 'task', title: actionLabel(text, action), program: execPath, args: `--jumplist-action=${action}`, iconPath: execPath, iconIndex: 0 });
function jumpListTasks(labels, execPath) {
  const task = jumpTask(menuLabels(labels), execPath);
  return JUMP_GROUPS.flatMap((group, index) => [...(index ? [{ type: 'separator' }] : []), ...group.map(task)]);
}
// The same commands under headings for music, video and photo; the rest stay under the Windows "Tasks" heading.
// Windows refuses headed groups when the user has turned recent items off: the caller then falls back to the plain list.
function jumpListCategories(labels, execPath) {
  const text = menuLabels(labels), task = jumpTask(text, execPath);
  const [music, video, photo, rest] = JUMP_GROUPS;
  return [
    ...[[text.audio, music], [text.video, video], [text.photo, photo]].map(([name, group]) => ({ type: 'custom', name, items: group.map(task) })),
    { type: 'tasks', items: rest.map(task) },
  ];
}

// Only these actions may arrive from a jump list task or a second launch.
const JUMPLIST_ACTIONS = Object.freeze([...TRANSPORT_ACTIONS, ...VIEW_ACTIONS]);
function jumpListAction(argv) {
  const arg = Array.isArray(argv) ? argv.find((a) => typeof a === 'string' && a.startsWith('--jumplist-action=')) : null;
  const action = arg ? arg.slice('--jumplist-action='.length) : '';
  return JUMPLIST_ACTIONS.includes(action) ? action : null;
}

// The only tray owner is the existing main window. Never hide unless a usable
// restore surface exists, and never close the player when merely minimizing.
function createTrayLifecycle({window,createTray,menu,run=()=>{},platform=process.platform}) {
  let tray=null,enabled=false,labels={show:'Show Opsis Media Suite',quit:'Quit'},entries={};
  const live=()=>!window.isDestroyed();
  const destroy=()=>{const old=tray;tray=null;if(old){try{old.destroy();}catch{}}};
  function restore(){
    if(!live()){destroy();return false;}
    if(window.isMinimized())window.restore();
    window.show();window.focus();destroy();return true;
  }
  function refresh(){
    if(!tray)return;
    tray.setContextMenu(menu([
      {label:labels.show,click:restore},
      {type:'separator'},
      ...trayItems(entries,run),
      {type:'separator'},
      {label:labels.quit,click:()=>{if(restore())window.close();}}
    ]));
  }
  function configure(value){
    if(!value||typeof value.enabled!=='boolean'||typeof value.show!=='string'||typeof value.quit!=='string'||
      !value.show.trim()||!value.quit.trim()||value.show.length>120||value.quit.length>120)return false;
    enabled=platform==='win32'&&value.enabled;
    labels={show:value.show.trim(),quit:value.quit.trim()};
    entries=menuLabels(value.menu);
    if(!enabled&&tray)restore();
    else if(tray){try{refresh();}catch{restore();}}
    return true;
  }
  function minimize(){
    if(!enabled||!live())return false;
    if(tray)return true;
    try{
      tray=createTray();
      tray.setToolTip('Opsis Media Suite');
      tray.on('click',restore);
      refresh();
      window.hide();
      return true;
    }catch{destroy();return false;}
  }
  return {configure,minimize,restore,destroy,active:()=>!!tray};
}

function windowsMixerUri(platform){return platform==='win32'?'ms-settings:apps-volume':null;}

// The normal window floor, limited to the work area: on a 1080p screen at 150 % or a 1440p screen at 200 % the work area
// is lower than the floor and the bottom of the window (transport and status) would sit behind the taskbar.
function windowFloor(width,height,workArea){
  if(!validRect(workArea))return {width,height};
  return {width:Math.min(width,Math.floor(workArea.width)),height:Math.min(height,Math.floor(workArea.height))};
}
module.exports = { windowFloor, windowsMixerUri, createTrayLifecycle, flyoutBounds, miniBounds, watchDisplayChanges, MEDIA_KEYS, registerMediaKeys, releaseMediaKeys, thumbbarButtons, MINI_SIZE, isMiniWidth, insideWorkArea, clampToWorkArea, taskbarEdge, jumpListTasks, jumpListCategories, jumpListAction, JUMPLIST_ACTIONS, TRANSPORT_ACTIONS, MENU_LABELS, menuLabels, trayItems };
