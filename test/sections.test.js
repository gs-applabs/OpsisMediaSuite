'use strict';
// The category tabs must show exactly one group of settings, keep every control in the document,
// follow the keyboard, remember the choice and open the right group when a search asks for a control.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'sections.js'), 'utf8');

class Element {
  constructor(tag = 'div') {
    this.tagName = tag.toUpperCase(); this.children = []; this.parentNode = null; this.attributes = {}; this.dataset = {}; this.listeners = {}; this.open = false;
    const names = new Set();
    this.classList = { add: (n) => names.add(n), remove: (...ns) => ns.forEach((n) => names.delete(n)), contains: (n) => names.has(n), toggle: (n, on) => { if (on) names.add(n); else names.delete(n); } };
  }
  setAttribute(name, value) { this.attributes[name] = value; }
  removeAttribute(name) { delete this.attributes[name]; if(name==='id')this.id=''; }
  addEventListener(type, run) { this.listeners[type] = run; }
  append(...items) { for (const item of items) { item.parentNode = this; this.children.push(item); } }
  insertBefore(item, before) { item.parentNode = this; this.children.splice(this.children.indexOf(before), 0, item); }
  remove() { if (!this.parentNode) return; this.parentNode.children.splice(this.parentNode.children.indexOf(this), 1); this.parentNode = null; }
  contains(other) { return other === this || this.children.some((child) => child.contains(other)); }
  get isConnected() { return this.parentNode !== null; }
  focus() {}
}

function load(saved = {}) {
  const store = new Map(Object.entries(saved));
  const localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) };
  const window = {};
  new Function('window', 'document', 'localStorage', 't', source)(window, { createElement: (tag) => new Element(tag) }, localStorage, (k) => 'text:' + k);
  const host = new Element();
  const panels = [new Element(), new Element('details'), new Element()];
  const control = new Element('input'); panels[2].append(control);
  host.append(...panels);
  const items = () => panels.map((panel, i) => ({ key: 'k.' + i, elements: [panel] }));
  return { sections: window.OpsisSections, host, panels, control, store, items };
}
const shown = (panels) => panels.map((p) => !p.classList.contains('sec-off'));

test('one category is shown at a time and nothing leaves the document', () => {
  const x = load(), group = x.sections.mount('demo', x.items());
  assert.deepEqual(shown(x.panels), [true, false, false]);
  assert.equal(x.host.children[0], group.nav);
  assert.equal(x.host.children.length, 4);
  assert.equal(group.tabs[0].textContent, 'text:k.0');
  assert.equal(group.tabs[0].attributes['data-i18n'], 'k.0');
  group.tabs[1].listeners.click();
  assert.deepEqual(shown(x.panels), [false, true, false]);
  assert.equal(x.panels[1].open, true);
  assert.deepEqual(group.tabs.map((t) => t.attributes['aria-selected']), ['false', 'true', 'false']);
  assert.deepEqual(group.tabs.map((t) => t.tabIndex), [-1, 0, -1]);
});

test('arrow, Home and End keys move between categories', () => {
  const x = load(), group = x.sections.mount('demo', x.items());
  const press = (key) => group.nav.listeners.keydown({ key, preventDefault() {}, stopPropagation() {} });
  press('ArrowLeft'); assert.equal(group.selected, 2);
  press('ArrowRight'); assert.equal(group.selected, 0);
  press('End'); assert.equal(group.selected, 2);
  press('Home'); assert.equal(group.selected, 0);
});

test('the chosen category is remembered under the product prefix, and a stale value is ignored', () => {
  const x = load(), group = x.sections.mount('demo', x.items());
  group.tabs[2].listeners.click();
  assert.equal(x.store.get('waveframe.section.demo'), '2');
  const again = load({ 'waveframe.section.demo': '2' });
  again.sections.mount('demo', again.items());
  assert.deepEqual(shown(again.panels), [false, false, true]);
  const stale = load({ 'waveframe.section.demo': '9' });
  stale.sections.mount('demo', stale.items());
  assert.deepEqual(shown(stale.panels), [true, false, false]);
});

test('reveal opens the category that holds a control, and onShow runs when it appears', () => {
  const x = load(); let seen = 0;
  const items = x.items(); items[2].onShow = () => { seen += 1; };
  x.sections.mount('demo', items);
  assert.equal(seen, 0);
  assert.equal(x.sections.reveal(x.control), true);
  assert.deepEqual(shown(x.panels), [false, false, true]);
  assert.equal(seen, 1);
  assert.equal(x.sections.reveal(new Element()), false);
  assert.equal(x.sections.reveal(null), false);
});

test('mounting again does not add a second row of tabs', () => {
  const x = load(), first = x.sections.mount('demo', x.items());
  assert.equal(x.sections.mount('demo', x.items()), first);
  assert.equal(x.host.children.length, 4);
  const second = x.sections.mount('demo', x.items().slice(0, 2));
  assert.notEqual(second, first);
  assert.equal(first.nav.isConnected, false);
  assert.equal(x.host.children.filter((c) => c.attributes.role === 'tablist').length, 1);
});

// Source contract only: actual Windows popup/focus rendering still needs Electron QA.
test('R4.1 native dropdowns retain focus and theme/system colour contracts', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'renderer', 'styles.css'), 'utf8');
  assert.match(css, /button:focus-visible, select:focus-visible, textarea:focus-visible, input:focus-visible[^{]*\{[^}]*outline: 2px solid var\(--accent\)/);
  assert.match(css, /select option, select optgroup\s*\{[^}]*color:\s*var\(--text\);[^}]*background-color:\s*var\(--panel-solid\)/);
  assert.match(css, /@media \(forced-colors: active\)\s*\{\s*select, select option, select optgroup\s*\{[^}]*color:\s*FieldText;[^}]*background-color:\s*Field;/);
  assert.match(css, /select:disabled\s*\{\s*opacity:\s*1;\s*color:\s*GrayText;/);
});

test('remount releases removed categories and restores details summaries', () => {
  const x = load(), first = x.sections.mount('demo', x.items());
  assert.equal(x.panels[2].classList.contains('sec-off'), true);
  x.sections.mount('demo', x.items().slice(0, 2));
  assert.equal(first.nav.isConnected, false);
  assert.equal(x.panels[2].classList.contains('sec-off'), false);
  assert.equal(x.panels[2].classList.contains('sec-panel'), false);
  assert.equal(x.panels[2].dataset.section, undefined);
  assert.equal(x.sections.reveal(x.control), false);
});

test('one remaining category retires navigation and releases all panels', () => {
  const x = load(), first = x.sections.mount('demo', x.items());
  assert.equal(x.sections.mount('demo', x.items().slice(0, 1)), null);
  assert.equal(first.nav.isConnected, false);
  assert.deepEqual(shown(x.panels), [true, true, true]);
  assert.equal(x.host.children.length, 3);
  assert.equal(x.panels.every(p => !p.classList.contains('sec-panel')), true);
});

test('reordered or regrouped categories preserve selection by key rather than flat element order', () => {
  const x = load(), first = x.sections.mount('demo', x.items());
  first.select(2);
  const second = x.sections.mount('demo', [x.items()[2], x.items()[0], x.items()[1]]);
  assert.notEqual(first, second);
  assert.equal(second.selected, 0);
  assert.deepEqual(shown(x.panels), [false, false, true]);
  const third = x.sections.mount('demo', [{key:'k.2',elements:[x.panels[2], x.panels[0]]}, x.items()[1]]);
  assert.notEqual(second, third);
  assert.deepEqual(shown(x.panels), [true, false, true]);
  assert.equal(x.store.get('waveframe.section.demo'), '0');
});

test('invalid selection and detached navigation cannot hide or overwrite current category', () => {
  const x = load(), first = x.sections.mount('demo', x.items());
  for (const invalid of [-1, 3, 0.5, '2', NaN]) first.select(invalid);
  assert.deepEqual(shown(x.panels), [true, false, false]);
  const next = x.sections.mount('demo', x.items().slice(1));
  first.select(2);
  assert.equal(next.selected, 0);
  assert.equal(x.store.get('waveframe.section.demo'), '0');
  assert.deepEqual(shown(x.panels), [true, true, false]);
});

test('onShow runs after every sibling panel and tab state is updated', () => {
  const x = load(), items = x.items(); let seen = [];
  items[2].onShow = () => { seen = shown(x.panels); };
  const group = x.sections.mount('demo', items);
  group.select(2);
  assert.deepEqual(seen, [false, false, true]);
});

test('Glass follows OS accessibility, fullscreen and supported builds without repeated native writes', () => {
  const { EventEmitter } = require('node:events');
  const { bindMaterial } = require('../window-material');
  for (const [platform,build,supported] of [['linux','6.8.0',false],['win32','10.0.22000',false],['win32','10.0.22621',true]]) {
    const theme = new EventEmitter(), win = new EventEmitter();
    let full = false, calls = [], last;
    Object.assign(win, {
      isFullScreen:()=>full, isDestroyed:()=>false,
      setBackgroundMaterial:value=>calls.push(value), setBackgroundColor:()=>{},
      webContents:Object.assign(new EventEmitter(),{isDestroyed:()=>false,send:(_,value)=>{last=value;}})
    });
    const set = bindMaterial(win,theme,platform,build);
    set('mica'); set('mica');
    assert.deepEqual(calls,supported?['mica']:[]);
    for (const key of ['prefersReducedTransparency','shouldUseHighContrastColors','shouldUseInvertedColorScheme']) {
      theme[key]=true; theme.emit('updated'); assert.equal(last,'none');
      theme[key]=false; theme.emit('updated'); assert.equal(last,supported?'mica':'none');
    }
    full=true; win.emit('enter-full-screen'); assert.equal(last,'none');
    full=false; win.emit('leave-full-screen'); assert.equal(last,supported?'mica':'none');
    set('acrylic'); assert.equal(last,supported?'acrylic':'none');
    set('unknown'); assert.equal(last,'none');
    win.setBackgroundMaterial=()=>{throw Error('unsupported')};
    set('mica'); assert.equal(last,'none');
    win.emit('closed'); assert.equal(theme.listenerCount('updated'),0);
  }
});
test('Appearance backups only restore supported material preferences', () => {
  const backup=require('../renderer/backup');
  for(const value of ['mica','acrylic','none']) {
    const data={'waveframe.material':value};
    assert.deepEqual(backup.sanitize(data),data);
  }
  assert.equal(backup.sanitize({'waveframe.material':'unsupported'}),null);
});

test('category tabs point to their original or temporary panel IDs and release temporary IDs on remount',()=>{
 const x=load();x.panels[0].id='originalPanel';
 const group=x.sections.mount('demo',[{key:'k.0',elements:[x.panels[0],x.panels[2]]},x.items()[1]]);
 assert.equal(group.tabs[0].attributes['aria-controls'],'originalPanel '+x.panels[2].id);
 assert.equal(group.tabs[1].attributes['aria-controls'],x.panels[1].id);
 assert.ok(x.panels[2].id);
 x.sections.mount('demo',x.items().slice(0,1));
 assert.equal(x.panels[0].id,'originalPanel');
 assert.equal(x.panels[2].id,'');
 assert.equal(x.panels[1].dataset.sectionGeneratedId,undefined);
});
