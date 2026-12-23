'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), { EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');
const { createTaskbarWidget } = require('../taskbar-widget');

function harness(options = {}) {
  const sent = [], actions = [], statuses = [], children = [];
  const run = () => {
    const child = new EventEmitter();
    child.stdin = new PassThrough(); child.stdout = new PassThrough(); child.exitCode = null;
    child.kill = () => {};
    child.stdin.on('data', d => String(d).trim().split('\n').forEach(l => sent.push(JSON.parse(l))));
    children.push(child);
    return child;
  };
  const widget = createTaskbarWidget({ onAction: a => actions.push(a), onStatus: s => statuses.push(s),
    executable: __filename, platform: 'win32', run, ...options });
  const say = message => children.at(-1).stdout.write(JSON.stringify(message) + '\n');
  const tick = () => new Promise(r => setImmediate(r));
  return { widget, sent, actions, statuses, children, say, tick };
}
const labels = { prev: 'Previous', next: 'Next', play: 'Play', pause: 'Pause' };

test('nothing runs while the taskbar player is off', () => {
  const h = harness();
  h.widget.update({ title: 'a', playing: true });
  assert.equal(h.children.length, 0);
});

test('configures, shows the current title and forwards only known actions', async () => {
  const h = harness();
  h.widget.setEnabled(true, { lang: 'en', labels });
  h.widget.update({ title: 'Song', playing: true });
  h.say({ type: 'ready' }); await h.tick();
  const configure = h.sent.findLast(m => m.type === 'configure'), view = h.sent.findLast(m => m.type === 'widget');
  assert.equal(configure.playLabel, 'Pause');
  assert.deepEqual([view.title, view.playing, view.canPlay], ['Song', true, true]);
  for (const action of ['playpause', 'next', 'prev', 'open', 'seek', 'shutdown']) h.say({ type: 'widget', action });
  h.say({ type: 'taskbar-status', status: 'NO-SPACE' }); h.say({ type: 'taskbar-status', status: '<b>' });
  await h.tick();
  assert.deepEqual(h.actions, ['playpause', 'next', 'prev', 'open']);
  assert.deepEqual(h.statuses, ['NO-SPACE']);
});

test('switching off closes the helper input; a helper that keeps ending is not restarted forever', () => {
  const h = harness();
  h.widget.setEnabled(true, { lang: 'en', labels });
  h.widget.setEnabled(false);
  assert.equal(h.children[0].stdin.writableEnded, true);
  h.widget.setEnabled(true);
  for (let i = 0; i < 10; i++) { h.children.at(-1).emit('exit'); h.widget.update({ title: 't' + i, playing: false }); }
  assert.equal(h.children.length, 4);
  h.widget.close(); h.widget.setEnabled(true);
  assert.equal(h.children.length, 4);
});

test('the docked or dropped position is remembered and sent back to the helper', async () => {
  const saved = [];
  const h = harness({ loadPosition: () => ({ anchor: 'start', offset: 0.25 }), savePosition: v => saved.push(v) });
  h.widget.setEnabled(true, { lang: 'en', labels });
  h.say({ type: 'ready' }); await h.tick();
  let configure = h.sent.findLast(m => m.type === 'configure');
  assert.deepEqual([configure.widgetPosition, configure.widgetOffset], ['start', 0.25]);
  h.say({ type: 'taskbar-position', anchor: 'manual', position: 0.5 });
  h.say({ type: 'taskbar-position', anchor: '../x', position: 0.5 });
  h.say({ type: 'taskbar-position', anchor: 'apps', position: 7 });
  await h.tick();
  h.widget.update({ title: 'x', playing: true });
  configure = h.sent.findLast(m => m.type === 'configure');
  assert.deepEqual(saved, [{ anchor: 'manual', offset: 0.5 }]);
  assert.deepEqual([configure.widgetPosition, configure.widgetOffset], ['manual', 0.5]);
});

test('unavailable without the helper or outside Windows', () => {
  assert.equal(harness({ executable: __filename + '.missing' }).widget.available, false);
  assert.equal(harness({ platform: 'linux' }).widget.available, false);
});

test('rapid disable and enable never starts a second helper until the first exits', async () => {
  const h=harness();
  h.widget.setEnabled(true,{lang:'en',labels});h.say({type:'ready'});await h.tick();
  const first=h.children[0];
  h.widget.setEnabled(false);h.widget.setEnabled(true);
  assert.equal(h.children.length,1);
  first.stdout.write(JSON.stringify({type:'widget',action:'next'})+'\n');
  await h.tick();assert.deepEqual(h.actions,[]);
  first.emit('exit');
  assert.equal(h.children.length,2);
  h.say({type:'ready'});h.widget.update({title:'New',playing:true});
  await h.tick();assert.equal(h.sent.findLast(m=>m.type==='widget').title,'New');
  h.widget.close();h.children[1].emit('exit');
  assert.equal(h.children.length,2);
});
test('pipe backpressure retains only the latest snapshots and suppresses duplicate writes',async()=>{
  const h=harness();
  h.widget.setEnabled(true,{lang:'en',labels});
  const stdin=h.children[0].stdin,write=stdin.write.bind(stdin);
  let hold=true;
  stdin.write=(...args)=>{const ok=write(...args);return hold?false:ok;};
  h.say({type:'ready'});await h.tick();
  assert.equal(h.sent.length,1);
  for(let i=0;i<1000;i++)h.widget.update({title:'Track '+i,playing:true});
  assert.equal(h.sent.length,1);
  hold=false;stdin.emit('drain');await h.tick();
  assert.equal(h.sent.length,3);
  assert.equal(h.sent.findLast(m=>m.type==='widget').title,'Track 999');
  for(let i=0;i<1000;i++)h.widget.update({title:'Track 999',playing:true});
  assert.equal(h.sent.length,3);
  h.widget.close();h.children[0].emit('exit');
});
test('a helper whose pipe breaks is reported as ended and is not respawned until there is something new to show',async()=>{
  const h=harness();
  h.widget.setEnabled(true,{lang:'en',labels});h.say({type:'ready'});await h.tick();
  h.children[0].stdin.emit('error',Object.assign(new Error('EPIPE'),{code:'EPIPE'}));
  h.children[0].emit('exit');
  assert.equal(h.children.length,1);
  assert.equal(h.statuses.at(-1),'HELPER-EXIT');
  h.widget.update({title:'Next song',playing:true});
  assert.equal(h.children.length,2);
  h.widget.close();h.children[1].emit('exit');
});
