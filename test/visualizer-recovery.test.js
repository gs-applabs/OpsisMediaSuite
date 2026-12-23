'use strict';
// A graphics reset must not leave the WebGL visualizers disabled until restart. Fake GL only.
const test=require('node:test'),assert=require('node:assert/strict');
const V=require('../renderer/shared-visualizers');

function fakeGl(surface){
 const state={lost:false};
 const results={getParameter:name=>name==='MAX_VIEWPORT_DIMS'?[8192,8192]:8192,getShaderParameter:()=>true,getProgramParameter:()=>true,
  getError:()=>'NO_ERROR',checkFramebufferStatus:()=>'FRAMEBUFFER_COMPLETE',isContextLost:()=>state.lost,getExtension:()=>null};
 state.gl=new Proxy({},{get:(_,key)=>{
  if(key==='drawingBufferWidth')return surface.width;
  if(key==='drawingBufferHeight')return surface.height;
  if(/^[A-Z0-9_]+$/.test(key))return key;
  return results[key]||(()=>({}));
 }});
 return state;
}

test('a lost graphics context is rebuilt a bounded number of times',t=>{
 const contexts=[];
 globalThis.document={createElement:()=>{const surface={width:0,height:0};surface.getContext=()=>{contexts.push(fakeGl(surface));return contexts.at(-1).gl;};return surface;}};
 t.after(()=>{delete globalThis.document;});
 const renderer=V.create(),mode=V.cinematicModes[0];
 const ctx=new Proxy({},{get:(_,key)=>key==='getTransform'?undefined:/^create/.test(key)?()=>({addColorStop(){}}):()=>{},set:()=>true});
 const frame=()=>{renderer.draw(mode,ctx,640,360,new Uint8Array(1024),new Uint8Array(1024).fill(128));return renderer.status().backend;};
 assert.equal(frame(),'webgl2');
 for(let loss=1;loss<=3;loss++){
  contexts.at(-1).lost=true;
  assert.equal(frame(),'legacy-canvas');
  assert.equal(frame(),'webgl2','recovered after loss '+loss);
 }
 contexts.at(-1).lost=true;
 assert.equal(frame(),'legacy-canvas');
 assert.equal(frame(),'legacy-canvas','a GPU that keeps failing is left alone');
 assert.equal(contexts.length,4);
});
