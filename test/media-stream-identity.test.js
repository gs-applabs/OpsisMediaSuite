'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {serveFile,mediaIdentity,createMediaGrants}=require('../media-stream');
test('media ticket rejects changed file identity and limits request methods',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'opsis-ticket-')),file=path.join(dir,'sample.mp4');
 try{
  await fs.writeFile(file,'abcdef');const identity=await mediaIdentity(file);
  assert.ok(identity);
  const req=(method='GET',headers={})=>new Request('https://local.invalid/',{method,headers});
  const first=await serveFile(file,'mp4',req('GET',{range:'bytes=1-3'}),identity);
  assert.equal(first.status,206);assert.equal(await first.text(),'bcd');
  const head=await serveFile(file,'mp4',req('HEAD'),identity);
  assert.equal(head.status,200);assert.equal(head.headers.get('content-length'),'6');
  assert.equal((await serveFile(file,'mp4',req('POST'),identity)).status,405);
  await fs.writeFile(file,'replacement contents');
  assert.equal((await serveFile(file,'mp4',req(),identity)).status,404);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});

test('local grant expires on replacement and cannot authorize changed consent bytes',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'opsis-grant-')),file=path.join(dir,'sample.mp4');
 try{
  await fs.writeFile(file,'before');
  const grants=createMediaGrants(2),selected=await mediaIdentity(file);
  assert.equal(grants.remember(file,selected),true);
  assert.equal(grants.has(file),true);
  await fs.writeFile(file,'after replacement');
  assert.equal(grants.has(file),false);
  assert.equal(grants.remember(file,selected),false);
  assert.equal(grants.remember(file),true);
  assert.equal(grants.has(file),true);
 }finally{await fs.rm(dir,{recursive:true,force:true});}
});
