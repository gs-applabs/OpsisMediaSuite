'use strict';
// Preserve the existing file:// storage origin and require the precise bundled
// entry page as well as the window/main-frame identity at every IPC boundary.
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const pages = new Map(['index.html','index-dsp-dev.html','help.html','splash.html','flyout.html'].map(name =>
  [name,pathToFileURL(path.join(__dirname,'renderer',name)).href]));
function isUiPage(value,name) {
  if(typeof value!=='string'||!pages.has(name))return false;
  try {
    const url=new URL(value);
    if(url.protocol!=='file:'||url.host||url.username||url.password)return false;
    url.search='';url.hash='';
    return url.href===pages.get(name);
  } catch { return false; }
}
function isMainPage(value,isPackaged=true) {
  return isUiPage(value,'index.html') ||
    (!isPackaged && process.env.OPSIS_EXPERIMENTAL_DSP==='1' && isUiPage(value,'index-dsp-dev.html'));
}
module.exports={isUiPage,isMainPage};
