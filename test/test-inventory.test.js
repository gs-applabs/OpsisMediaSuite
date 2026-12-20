'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// Keep the intentionally serial explicit Node test manifest portable on Windows.
// Every checked-in *.test.js must participate; standalone smoke scripts are separate.
test('npm test includes every checked-in Node test suite exactly once', () => {
  const root = path.join(__dirname, '..');
  const command = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).scripts.test;
  const listed = command.split(/\s+/).filter(arg => /^test\/[^\s]+\.test\.js$/.test(arg));
  const actual = fs.readdirSync(__dirname, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile() && entry.name.endsWith('.test.js'))
    .map(entry => path.relative(root, path.join(entry.parentPath, entry.name)).split(path.sep).join('/'));
  assert.equal(listed.length, new Set(listed).size, 'duplicate suite in npm test');
  assert.deepEqual(listed.sort(), actual.sort(), 'missing or stale suite in npm test');
});
