'use strict';
// Both installer fixtures are built from the same checkout with different versions.
const fs = require('node:fs');
const path = require('node:path');
function verifyRenderer(read) {
  const root = path.resolve(__dirname, '../renderer');
  const files = fs.readdirSync(root).filter(name =>
    /\.(css|js|html)$/i.test(name) && name !== 'index-dsp-dev.html');
  for (const name of files) {
    const expected = fs.readFileSync(path.join(root, name));
    if (!expected.equals(read('renderer/' + name))) throw Error('Installed renderer mismatch: ' + name);
  }
  return files.length;
}
if (require.main === module) {
  const asar = require('@electron/asar');
  const count = verifyRenderer(file => asar.extractFile(process.env.OPSIS_ASAR, file));
  console.log('PASS installed renderer files:', count);
}
module.exports = verifyRenderer;
