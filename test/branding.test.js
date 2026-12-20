'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
test('window and splash use exact canonical Media Suite development SVG',()=>{
 const root=path.join(__dirname,'..');
 assert.deepEqual(fs.readFileSync(path.join(root,'renderer/app-icon.svg')),fs.readFileSync(path.join(root,'icon.svg')));
 for(const page of ['index.html','splash.html'])
  assert.match(fs.readFileSync(path.join(root,'renderer',page),'utf8'),/class="product-mark" src="app-icon\.svg"/);
});
