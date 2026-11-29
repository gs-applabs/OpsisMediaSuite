'use strict';
// Guards against silent duplicates: a second registration or a repeated key replaces the first one without an error.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
const list = (dir, ext) => fs.readdirSync(path.join(root, dir)).filter(f => f.endsWith(ext)).map(f => (dir === '.' ? f : `${dir}/${f}`));
const repeated = values => [...new Set(values.filter((v, i) => values.indexOf(v) !== i))];

test('installer builds keep the application icon and name on the executable', () => {
  for (const file of list('test', '.js').filter(f => /build-.*\.js$/.test(f)).concat('package.json')) assert.doesNotMatch(read(file), /signAndEditExecutable\s*["']?\s*:\s*false/, file);
});

test('every IPC channel is registered once', () => {
  const channels = list('.', '.js').flatMap(file => [...read(file).matchAll(/ipcMain\.(handle|handleOnce)\(\s*'([^']+)'/g)].map(m => m[2]));
  assert.ok(channels.length > 20);
  assert.deepEqual(repeated(channels), []);
  const listeners = ['main.js', 'media-main.js', 'conv-main.js', 'suite-main.js'].flatMap(file => [...read(file).matchAll(/ipcMain\.on\(\s*'([^']+)'/g)].map(m => m[1]));
  assert.deepEqual(repeated(listeners), []);
});

test('no page repeats an element id, script or stylesheet', () => {
  for (const file of list('renderer', '.html')) {
    const html = read(file);
    for (const re of [/\sid="([^"]+)"/g, /<script[^>]+src="([^"]+)"/g, /<link[^>]+href="([^"]+\.css)"/g]) {
      assert.deepEqual(repeated([...html.matchAll(re)].map(m => m[1])), [], file);
    }
  }
});

test('no language block defines the same text twice', () => {
  let block = '';
  let seen = new Set();
  let keys = 0;
  const twice = [];
  for (const line of read('renderer/i18n.js').split('\n')) {
    const start = /^ {2}([a-z]{2}): \{$/.exec(line);
    if (start) { block = start[1]; seen = new Set(); continue; }
    for (const m of line.matchAll(/(?:^\s+|,\s*)'(\w+\.[\w.]+)'\s*:/g)) {
      keys++;
      if (seen.has(m[1])) twice.push(`${block} ${m[1]}`);
      seen.add(m[1]);
    }
  }
  assert.ok(keys > 1000);
  assert.deepEqual(twice, []);
});
