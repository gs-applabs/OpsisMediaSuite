'use strict';
// Taskbar behaviour of the Suite and how it shares the taskbar with the Opsis News Crawler (a strip drawn in the empty
// part of the taskbar) and with other programs that own media keys. Pure rules plus source-level guarantees; the real
// Windows behaviour is checked by the self-test (media-key conflict with a real second owner, mini window position).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const T = require('../taskbar-policy');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

const icons = { prev: 'p', play: 'a', pause: 'b', next: 'n' };
const labels = { prev: 'Προηγούμενο', next: 'Επόμενο', play: 'Αναπαραγωγή', pause: 'Παύση' };

test('thumbnail toolbar: previous, play/pause, next in that order, icon and tooltip follow the playing state', () => {
  const idle = T.thumbbarButtons({ playing: false, labels, icons }), playing = T.thumbbarButtons({ playing: true, labels, icons });
  assert.deepEqual(idle.map((b) => b.id), ['prev', 'playpause', 'next']);
  assert.deepEqual(idle.map((b) => b.action), ['prev', 'playpause', 'next']);
  assert.equal(idle[1].icon, 'a'); assert.equal(idle[1].tooltip, 'Αναπαραγωγή');
  assert.equal(playing[1].icon, 'b'); assert.equal(playing[1].tooltip, 'Παύση');
  assert.ok(idle.length <= 7, 'Windows shows at most seven thumbnail buttons');
});

test('thumbnail toolbar: tooltips come from the interface language and fall back to English, never to a fixed language', () => {
  const de = T.thumbbarButtons({ playing: false, labels: { prev: 'Zurück', next: 'Weiter', play: 'Wiedergabe', pause: 'Pause' }, icons });
  assert.deepEqual(de.map((b) => b.tooltip), ['Zurück', 'Wiedergabe', 'Weiter']);
  const fallback = T.thumbbarButtons({ playing: true, labels: { prev: '', next: 5, play: null, pause: 'x'.repeat(500) }, icons });
  assert.deepEqual(fallback.map((b) => b.tooltip), ['Previous', 'Pause', 'Next']);
  assert.deepEqual(T.thumbbarButtons({ playing: false, labels, icons: null }), [], 'no buttons until the icons exist');
  assert.deepEqual(T.thumbbarButtons({ playing: false, labels, icons: { prev: 'p' } }), []);
});

function fakeShortcuts(taken = [], throwing = []) {
  const mine = new Map();
  return {
    mine,
    register(accelerator, run) { if (throwing.includes(accelerator)) throw new Error('invalid'); if (taken.includes(accelerator) || mine.has(accelerator)) return false; mine.set(accelerator, run); return true; },
    isRegistered: (accelerator) => mine.has(accelerator),
    unregister(accelerator) { mine.delete(accelerator); },
  };
}

test('Windows media keys never register a competing global shortcut', () => {
  let calls = 0;
  const shortcuts = { register() { calls++; throw Error('Must never register Windows media keys'); } };
  const report = T.registerMediaKeys(shortcuts, () => { throw Error('Unexpected duplicate command'); }, 'win32');
  assert.deepEqual(report, { registered: [], refused: [], owner: 'system-media-session' });
  assert.equal(calls, 0);
});

test('Windows media-key teardown never probes or unregisters global shortcuts', () => {
  let calls = 0;
  const fail = () => { calls++; throw Error('Windows must not touch global shortcuts on close'); };
  assert.deepEqual(T.releaseMediaKeys({ isRegistered: fail, unregister: fail }, 'win32'), []);
  assert.equal(calls, 0);
});

test('media keys: all four are taken when free and forward their actions', () => {
  const sent = [], shortcuts = fakeShortcuts(), report = T.registerMediaKeys(shortcuts, (a) => sent.push(a), 'linux');
  assert.deepEqual(report.registered, ['MediaPlayPause', 'MediaNextTrack', 'MediaPreviousTrack', 'MediaStop']);
  assert.deepEqual(report.refused, []);
  for (const run of shortcuts.mine.values()) run();
  assert.deepEqual(sent, ['playpause', 'next', 'prev', 'stop']);
});

test('media keys: a key owned by another program (for example the Crawler or the Opsis host) is skipped and reported, the rest still work', () => {
  const sent = [], shortcuts = fakeShortcuts(['MediaPlayPause']), report = T.registerMediaKeys(shortcuts, (a) => sent.push(a), 'linux');
  assert.deepEqual(report.refused, ['MediaPlayPause']);
  assert.deepEqual(report.registered, ['MediaNextTrack', 'MediaPreviousTrack', 'MediaStop']);
  shortcuts.mine.get('MediaNextTrack')();
  assert.deepEqual(sent, ['next']);
  const all = T.registerMediaKeys(fakeShortcuts(T.MEDIA_KEYS.map((k) => k.accelerator)), () => {}, 'linux');
  assert.deepEqual(all.registered, []);
  assert.equal(all.refused.length, 4, 'everything refused still leaves the app working without media keys');
  assert.deepEqual(T.registerMediaKeys(fakeShortcuts([], ['MediaStop']), () => {}, 'linux').refused, ['MediaStop'], 'a throwing registration counts as refused');
});

test('media keys: only the keys this app holds are released', () => {
  const shortcuts = fakeShortcuts(['MediaStop']);
  T.registerMediaKeys(shortcuts, () => {}, 'linux');
  assert.deepEqual(T.releaseMediaKeys(shortcuts, 'linux'), ['MediaPlayPause', 'MediaNextTrack', 'MediaPreviousTrack']);
  assert.equal(shortcuts.mine.size, 0);
  assert.deepEqual(T.releaseMediaKeys(shortcuts, 'linux'), [], 'releasing twice does nothing');
});

test('media keys never collide with the Crawler hot key, which always has Ctrl or Alt', () => {
  for (const { accelerator } of T.MEDIA_KEYS) assert.match(accelerator, /^Media[A-Za-z]+$/, accelerator + ' is a bare media key without modifiers');
});

const screen = { x: 0, y: 0, width: 1920, height: 1080 };
const bottom = { x: 0, y: 0, width: 1920, height: 1032 }, top = { x: 0, y: 48, width: 1920, height: 1032 };
const left = { x: 64, y: 0, width: 1856, height: 1080 }, right = { x: 0, y: 0, width: 1856, height: 1080 };

test('taskbar edge is read from the work area, including a hidden one', () => {
  assert.equal(T.taskbarEdge(screen, bottom), 'bottom');
  assert.equal(T.taskbarEdge(screen, top), 'top');
  assert.equal(T.taskbarEdge(screen, left), 'left');
  assert.equal(T.taskbarEdge(screen, right), 'right');
  assert.equal(T.taskbarEdge(screen, screen), null, 'auto-hide leaves the whole screen');
  assert.equal(T.taskbarEdge(null, screen), null);
});

test('mini player and flyout stay clear of the taskbar strip on every edge', () => {
  const mini = T.MINI_SIZE;
  assert.deepEqual([mini.width, mini.height], [340, 130]);
  for (const work of [bottom, top, left, right]) {
    // dragged so that it covers the taskbar in each of the four positions, and well outside the screen
    for (const wanted of [{ x: 1500, y: 1000 }, { x: 0, y: 0 }, { x: 1700, y: 20 }, { x: -400, y: 500 }, { x: 5000, y: 5000 }]) {
      const placed = T.clampToWorkArea({ ...wanted, ...mini }, work);
      assert.ok(T.insideWorkArea(placed, work), JSON.stringify({ wanted, work }));
      assert.deepEqual([placed.width, placed.height], [340, 130], 'size is kept when it fits');
    }
  }
  const covering = { x: 1500, y: 960, width: 340, height: 130 };
  assert.equal(T.insideWorkArea(covering, bottom), false);
  assert.equal(T.clampToWorkArea(covering, bottom).y + 130, 1032, 'it rests on the strip, it does not cover it');
  const fine = { x: 100, y: 100, width: 340, height: 130 };
  assert.deepEqual(T.clampToWorkArea(fine, bottom), fine, 'a window already inside is not moved');
  assert.deepEqual(T.clampToWorkArea({ x: 0, y: 0, width: 5000, height: 5000 }, bottom), { x: 0, y: 0, width: 1920, height: 1032 }, 'shrinks only when it cannot fit');
  assert.deepEqual(T.clampToWorkArea(null, bottom), null);
  assert.equal(T.insideWorkArea({ x: NaN, y: 0, width: 1, height: 1 }, bottom), false);
});

test('mini-player width test', () => {
  assert.equal(T.isMiniWidth(340), true); assert.equal(T.isMiniWidth(699), true); assert.equal(T.isMiniWidth(700), false); assert.equal(T.isMiniWidth(1180), false); assert.equal(T.isMiniWidth(NaN), false);
});

test('jump list: interface-language labels and only allowed actions', () => {
  const tasks = T.jumpListTasks({ prev: 'Zurück', next: 'Weiter', play: 'Wiedergabe', pause: 'Pause' }, 'C:\\App\\app.exe').filter((t) => t.type === 'task');
  const titles = tasks.map((t) => t.title);
  for (const title of ['Wiedergabe / Pause', 'Weiter', 'Zurück']) assert.ok(titles.includes(title), title);
  assert.ok(tasks.every((t) => t.program === 'C:\\App\\app.exe'));
  assert.equal(new Set(tasks.map((t) => t.args)).size, T.JUMPLIST_ACTIONS.length);
  for (const t of tasks) assert.equal(T.jumpListAction(['app.exe', t.args]), t.args.split('=')[1]);
  for (const bad of [['--jumplist-action=quit'], ['--jumplist-action=../x'], ['--jumplist-action='], ['x'], null, [5]]) assert.equal(T.jumpListAction(bad), null);
});

test('only the main window has a taskbar button: every other window is a child or has none', () => {
  assert.match(read('flyout-main.js'), /skipTaskbar:true/, 'flyout');
  assert.match(read('suite-main.js'), /parent: main[^}]*skipTaskbar: true/s, 'desktop overlay');
  const main = read('main.js'), help = main.slice(main.indexOf('helpWindow = new BrowserWindow('), main.indexOf('helpWindow = new BrowserWindow(') + 400);
  assert.match(help, /parent,/, 'help window is owned by the main window');
  assert.equal((main.match(/new BrowserWindow\(/g) || []).length, 2, 'main.js opens exactly the main window and the help window');
});

test('one instance, shared media keys, localized taskbar texts and a bounded mini player are wired in main.js', () => {
  const main = read('main.js');
  assert.match(main, /requestSingleInstanceLock\(\)/);
  assert.match(main, /taskbar\.registerMediaKeys\(globalShortcut/);
  assert.match(main, /taskbar\.releaseMediaKeys\(globalShortcut\)/);
  assert.doesNotMatch(main, /globalShortcut\.unregisterAll/, 'it never releases keys it does not own');
  assert.doesNotMatch(main, /tooltip:\s*'[^']*[Α-Ωα-ωά-ώ]/, 'no fixed-language tooltip');
  assert.doesNotMatch(main, /title:\s*'(Επόμενο|Προηγούμενο|Play \/ Pause)'/, 'no fixed-language jump list title');
  assert.match(main, /win\.on\('moved', keepMiniInWorkArea\)/);
  assert.match(main, /taskbar\.jumpListAction\(argv\)/);
  assert.ok(JSON.parse(read('package.json')).build.files.includes('taskbar-policy.js'), 'the module is packaged');
});

test('Windows process and window identity match the existing Media Suite contract', () => {
  const main = read('main.js'), manifest = JSON.parse(read('package.json'));
  assert.equal(manifest.build.appId, 'com.example.waveframe');
  assert.match(main, /const appId = app\.isPackaged \? 'com\.example\.waveframe' : 'gs-applabs\.opsis-media-suite\.dev'/);
  assert.match(main, /app\.setAppUserModelId\(appId\)/);
  assert.match(main, /window\.setAppDetails\(\{ appId,/);
});

test('tray is opt-in, keeps the same window and restores before ordinary close',()=>{
 let hidden=false,closed=0,destroyed=0,click,items,created=0;
 const window={isDestroyed:()=>false,isMinimized:()=>hidden,restore:()=>{hidden=false;},show:()=>{hidden=false;},focus:()=>{},hide:()=>{hidden=true;},close:()=>{closed++;}};
 const lifecycle=T.createTrayLifecycle({window,platform:'win32',menu:x=>x,createTray:()=>{created++;return {setToolTip(){},on(_name,fn){click=fn;},setContextMenu(v){items=v;},destroy(){destroyed++;}};}});
 assert.equal(lifecycle.minimize(),false);assert.equal(created,0);
 assert.equal(lifecycle.configure({enabled:true,show:'Εμφάνιση',quit:'Έξοδος'}),true);
 assert.equal(lifecycle.minimize(),true);assert.equal(lifecycle.minimize(),true);assert.equal(created,1);assert.equal(hidden,true);
 click();assert.equal(hidden,false);assert.equal(destroyed,1);assert.equal(closed,0);
 lifecycle.minimize();items.at(-1).click();assert.equal(hidden,false);assert.equal(closed,1);assert.equal(destroyed,2);
 lifecycle.minimize();lifecycle.configure({enabled:false,show:'Show',quit:'Quit'});assert.equal(hidden,false);assert.equal(lifecycle.active(),false);
});
test('failed tray initialization never hides the only recoverable window',()=>{
 let hides=0,destroys=0;
 const window={isDestroyed:()=>false,hide(){hides++;}};
 const options={window,menu:x=>x,createTray:()=>({setToolTip(){},on(){},setContextMenu(){throw Error('not available');},destroy(){destroys++;}})};
 const life=T.createTrayLifecycle({...options,platform:'win32'});
 assert.equal(life.configure({enabled:'true',show:'Show',quit:'Quit'}),false);
 life.configure({enabled:true,show:'Show',quit:'Quit'});
 assert.equal(life.minimize(),false);assert.equal(hides,0);assert.equal(destroys,1);
 const other=T.createTrayLifecycle({...options,platform:'linux'});
 other.configure({enabled:true,show:'Show',quit:'Quit'});assert.equal(other.minimize(),false);
});

test('flyout follows all taskbar edges without covering the Crawler strip',()=>{
 const rect={x:0,y:0,width:1920,height:1080};
 for(const workArea of [bottom,top,left,right,rect]){
   const b=T.flyoutBounds({bounds:rect,workArea});
   assert.equal(T.insideWorkArea(b,workArea),true);
   assert.equal(b.width,360);assert.equal(b.height,300);
 }
 assert.equal(T.flyoutBounds({bounds:rect,workArea:top}).y,top.y+12);
 assert.equal(T.flyoutBounds({bounds:rect,workArea:left}).x,left.x+12);
 assert.equal(T.flyoutBounds({bounds:rect,workArea:right}).x+360,right.x+right.width-12);
 const small={x:-240,y:-200,width:240,height:200};
 assert.deepEqual(T.flyoutBounds({bounds:small,workArea:small}),small);
 assert.equal(T.flyoutBounds(null),null);
});

test('mini player shrinks on a tiny work area and restores its preferred size on a larger monitor',()=>{
 const small={x:-240,y:0,width:240,height:100};
 assert.deepEqual(T.miniBounds({x:20,y:20,width:340,height:130},small),small);
 const large={x:-1000,y:0,width:1000,height:700};
 const restored=T.miniBounds(small,large);
 assert.deepEqual([restored.width,restored.height],[340,130]);
 assert.ok(T.insideWorkArea(restored,large));
 assert.equal(T.miniBounds(small,null),null);
});
test('display observer handles topology and DPI changes and releases each listener once',()=>{
 const {EventEmitter}=require('node:events'),screen=new EventEmitter();
 let calls=0;const stop=T.watchDisplayChanges(screen,()=>calls++);
 for(const event of ['display-added','display-removed','display-metrics-changed'])screen.emit(event);
 assert.equal(calls,3);
 stop();stop();
 for(const event of ['display-added','display-removed','display-metrics-changed']){
  assert.equal(screen.listenerCount(event),0);screen.emit(event);
 }
 assert.equal(calls,3);
});

test('tray menu and jump list offer music, video and photo from one command list', () => {
  const ran = [];
  const tray = T.trayItems({ audio: 'Μουσική', openPhoto: 'Άνοιγμα φωτογραφίας…' }, (action) => ran.push(action));
  assert.deepEqual(tray.filter((i) => i.submenu).map((i) => i.label), ['Μουσική', 'Video', 'Photos']);
  const clicks = tray.flatMap((i) => i.submenu || [i]).filter((i) => i.click);
  for (const item of clicks) item.click();
  assert.ok(['open-audio', 'open-video', 'open-photo'].every((a) => ran.includes(a)));
  const tasks = T.jumpListTasks({}, 'C:\\App\\app.exe').filter((t) => t.type === 'task');
  const listed = tasks.map((t) => T.jumpListAction(['app.exe', t.args]));
  // the taskbar menu is the richer one: everything the tray offers, and more
  assert.ok(ran.every((action) => listed.includes(action)));
  assert.ok(listed.length > ran.length);
  // Windows 11 cuts a jump list after thirteen tasks
  assert.ok(tasks.length <= 13, String(tasks.length));
});

test('the taskbar menu is grouped under music, video and photo headings', () => {
  const groups = T.jumpListCategories({ audio: 'Μουσική', video: 'Βίντεο', photo: 'Φωτογραφίες' }, 'C:\\App\\app.exe');
  assert.deepEqual(groups.map((g) => g.name || g.type), ['Μουσική', 'Βίντεο', 'Φωτογραφίες', 'tasks']);
  const actions = groups.map((g) => g.items.map((i) => T.jumpListAction(['app.exe', i.args])));
  assert.deepEqual(actions, [['open-audio', 'player', 'playpause', 'prev', 'next'], ['open-video', 'video'], ['open-photo', 'photo', 'collage'], ['enhance', 'converter', 'mini']]);
  // headed groups refuse separators, and the plain fallback keeps the same order
  assert.ok(groups.every((g) => g.items.every((i) => i.type === 'task')));
  assert.deepEqual(T.jumpListTasks({}, 'x').filter((t) => t.type === 'task').map((t) => T.jumpListAction(['x', t.args])), actions.flat());
});

test('window floor: the normal minimum on large screens, the work area on screens lower than the floor', () => {
  assert.deepEqual(T.windowFloor(1180, 760, { x: 0, y: 0, width: 2560, height: 1358 }), { width: 1180, height: 760 });
  assert.deepEqual(T.windowFloor(1180, 760, { x: 0, y: 0, width: 1280, height: 679 }), { width: 1180, height: 679 });
  assert.deepEqual(T.windowFloor(1180, 760, { x: 0, y: 0, width: 1097, height: 577 }), { width: 1097, height: 577 });
  assert.deepEqual(T.windowFloor(1180, 760, null), { width: 1180, height: 760 });
});
