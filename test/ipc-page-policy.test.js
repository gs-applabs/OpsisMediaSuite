'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {isUiPage,isMainPage}=require('../ipc-page-policy');
const page=name=>pathToFileURL(path.join(__dirname,'..','renderer',name)).href;
test('IPC accepts only the expected bundled file page, including legitimate query and hash',()=>{
 for(const name of ['index.html','help.html','splash.html','flyout.html']){
  assert.equal(isUiPage(page(name),name),true);
  assert.equal(isUiPage(page(name)+'?lang=el#panel',name),true);
  assert.equal(isUiPage(page(name)+'.bak',name),false);
  assert.equal(isUiPage('https://app.example/'+name,name),false);
  assert.equal(isUiPage('file://remote/share/'+name,name),false);
  assert.equal(isUiPage('about:blank',name),false);
  assert.equal(isUiPage(undefined,name),false);
 }
 assert.equal(isUiPage(page('help.html'),'index.html'),false);
 assert.equal(isUiPage(pathToFileURL(path.join(__dirname,'index.html')).href,'index.html'),false);
 assert.equal(isUiPage(page('index.html'),'unknown.html'),false);
});
test('experimental main page is never trusted in packaged production',()=>{
 const old=process.env.OPSIS_EXPERIMENTAL_DSP;
 try {
  delete process.env.OPSIS_EXPERIMENTAL_DSP;
  assert.equal(isMainPage(page('index.html')),true);
  assert.equal(isMainPage(page('index-dsp-dev.html'),false),false);
  process.env.OPSIS_EXPERIMENTAL_DSP='1';
  assert.equal(isMainPage(page('index-dsp-dev.html'),true),false);
  assert.equal(isMainPage(page('index-dsp-dev.html'),false),true);
  assert.equal(isMainPage(page('flyout.html'),false),false);
 } finally {
  if(old===undefined)delete process.env.OPSIS_EXPERIMENTAL_DSP;else process.env.OPSIS_EXPERIMENTAL_DSP=old;
 }
});
test('packaged IPC guard is included and all privileged UI surfaces use it',()=>{
 const fs=require('node:fs'),root=path.join(__dirname,'..');
 assert.ok(require('../package.json').build.files.includes('ipc-page-policy.js'));
 for(const name of ['main.js','conv-main.js','media-main.js','suite-main.js','flyout-main.js']){
  const source=fs.readFileSync(path.join(root,name),'utf8');
  assert.match(source,/require\('\.\/ipc-page-policy'\)/);
  assert.match(source,/is(?:Main|Ui)Page\(/);
 }
});
