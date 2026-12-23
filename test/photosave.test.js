'use strict';
// photo:save IPC handler, run against a minimal in-process stub of the electron module (no real Electron, no user data: temp folder only).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Module = require('node:module');
const {pathToFileURL}=require('node:url');
const trustedPage=pathToFileURL(path.join(__dirname,'..','renderer','index.html')).href;
const makeSender=()=>({mainFrame:{url:trustedPage}});

const handlers = {};
let target = '',openTarget=null,printFixture=null;
class PrintWindowStub{
 constructor(){
  if(!printFixture)throw Error('No fake print fixture configured');
  const f=printFixture;this.closed=false;
  this.webContents={setWindowOpenHandler(){},on(){},session:{setPermissionRequestHandler(){},setPermissionCheckHandler(){}},
   executeJavaScript:async()=>[120,80],getPrintersAsync:async()=>f.printers.slice(),
   print:(options,callback)=>{f.submissions.push(options);callback(true);}
  };
 }
 async loadURL(){}
 isDestroyed(){return this.closed;}
 destroy(){this.closed=true;}
}
const stub = {
  BrowserWindow:PrintWindowStub,
  ipcMain: { handle: (ch, fn) => { handlers[ch] = fn; }, on() {} },
  dialog: { showMessageBox:async(_owner,options)=>{if(!printFixture)throw Error('No fake confirmation');printFixture.prompts.push(options);return printFixture.confirm();}, showSaveDialog: async () => ({ canceled: false, filePath: target }), showOpenDialog: async () => openTarget?({canceled:false,filePaths:Array.isArray(openTarget)?openTarget:[openTarget]}):({canceled:true}) },
  protocol: { handle() {}, registerSchemesAsPrivileged() {} },
  net: {},
  app: { getPath: () => os.tmpdir(), once() {} },
};
const origLoad = Module._load;
Module._load = function (request, ...rest) { return request === 'electron' ? stub : origLoad.call(this, request, ...rest); };
const M = require('../media-main.js');
Module._load = origLoad;

test('photo save writes only the supplied ArrayBuffer view', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wf-photo-'));
  const sender = makeSender(),e={sender,senderFrame:sender.mainFrame};
  M.init({ getMainWin: () => ({ isDestroyed: () => false, webContents: sender }), resolveFfmpegPath: () => null });
  const save = handlers['photo:save'];
  assert.equal(typeof save, 'function');
  const big = new Uint8Array([9, 9, 1, 2, 3, 9]);
  target = path.join(dir, 'a.png');
  assert.equal((await save(e, { format: 'png', name: 'x', bytes: big.subarray(2, 5) })).ok, true);
  assert.deepEqual([...fs.readFileSync(target)], [1, 2, 3]);
  target = path.join(dir, 'b.png');
  assert.equal((await save(e, { format: 'png', name: 'x', bytes: new DataView(big.buffer, 1, 2) })).ok, true);
  assert.deepEqual([...fs.readFileSync(target)], [9, 1]);
  target = path.join(dir, 'c.png');
  assert.equal((await save(e, { format: 'png', name: 'x', bytes: new Uint8Array([7, 8]).buffer })).ok, true);
  assert.deepEqual([...fs.readFileSync(target)], [7, 8]);
  target = path.join(dir, 'd.png');
  const request={format:'png',name:'x',bytes:new Uint8Array([1]).buffer};
  assert.equal((await save({sender},request)).ok,false);
  assert.equal((await save({sender,senderFrame:{url:trustedPage}},request)).ok,false);
  sender.mainFrame.url='https://example.invalid/index.html';
  assert.equal((await save(e,request)).ok,false);
  sender.mainFrame.url=trustedPage;
  assert.equal((await save({ sender: {} }, { format: 'png', name: 'x', bytes: new Uint8Array([1]).buffer })).ok, false);
  assert.equal(fs.existsSync(target), false);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('photo read requires a picker grant and does not expose a different local image',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'wf-photo-read-'));const sender=makeSender(),e={sender,senderFrame:sender.mainFrame};
 M.init({getMainWin:()=>({isDestroyed:()=>false,webContents:sender}),resolveFfmpegPath:()=>null});
 const a=path.join(dir,'a.png'),b=path.join(dir,'b.png');
 try{
  fs.writeFileSync(a,Buffer.from([1,2,3]));fs.writeFileSync(b,Buffer.from([4,5,6]));
  assert.equal(await handlers['photo:read'](e,a),null);
  openTarget=a;const picked=await handlers['photo:pick'](e);assert.ok(picked);
  assert.deepEqual([...new Uint8Array((await handlers['photo:read'](e,picked)).bytes)],[1,2,3]);
  assert.equal(await handlers['photo:read'](e,b),null);
  assert.equal(await handlers['photo:read']({sender,senderFrame:{}},picked),null);
 }finally{openTarget=null;fs.rmSync(dir,{recursive:true,force:true});}
});


test('photo export refuses existing destinations and removes only owned scratch',async()=>{
 const dir=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'opsis-photo-safe-'))),sender=makeSender(),e={sender,senderFrame:sender.mainFrame};
 M.init({getMainWin:()=>({isDestroyed:()=>false,webContents:sender}),resolveFfmpegPath:()=>null});
 try{
  target=path.join(dir,'original.png');fs.writeFileSync(target,Buffer.from([9,8,7]));
  const req={format:'png',name:'original',bytes:new Uint8Array([1,2,3])};
  assert.deepEqual(await handlers['photo:save'](e,req),{ok:false,code:'exists'});
  assert.deepEqual([...fs.readFileSync(target)],[9,8,7]);
  target=path.join(dir,'new.png');assert.equal((await handlers['photo:save'](e,req)).ok,true);
  assert.deepEqual([...fs.readFileSync(target)],[1,2,3]);assert.deepEqual(fs.readdirSync(dir).sort(),['new.png','original.png']);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});


test('dropped photo header uses the shared date token without granting arbitrary file reads',async()=>{
 const dir=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'opsis-photo-date-'))),sender=makeSender(),e={sender,senderFrame:sender.mainFrame};
 M.init({getMainWin:()=>({isDestroyed:()=>false,webContents:sender}),resolveFfmpegPath:()=>null});
 const P=require('../photo-metadata'),date='2024:07:18 09:14:30',jpeg=Buffer.from([0xff,0xd8,0xff,0xd9]);
 const original=P.attachCaptureDate(jpeg,'jpeg',date),source=path.join(dir,'source.jpg');
 try{
  fs.writeFileSync(source,original);
  const issue=handlers['photo:date-from-blob'],save=handlers['photo:save'];
  assert.equal(issue(e,source),null);
  assert.equal(issue(e,new Uint8Array(1024*1024+1)),null);
  assert.equal(issue({sender,senderFrame:{}},original),null);
  const padded=Buffer.concat([Buffer.alloc(9),original,Buffer.alloc(9)]);
  const result=issue(e,padded.subarray(9,9+original.length));
  assert.equal(result.captureDate,date);assert.match(result.captureToken,/^[a-f0-9]{32}$/);
  assert.equal(await handlers['photo:read'](e,source),null);
  target=path.join(dir,'edited.jpg');
  assert.equal((await save(e,{format:'jpeg',name:'source',bytes:jpeg,captureToken:result.captureToken})).ok,true);
  assert.equal(P.captureDate(fs.readFileSync(target)),date);
  assert.deepEqual(fs.readFileSync(source),original);
  target=path.join(dir,'denied.jpg');
  assert.equal((await save(e,{format:'jpeg',bytes:jpeg,captureToken:'0'.repeat(32)})).code,'capture-date-unavailable');
  assert.equal(fs.existsSync(target),false);
  openTarget=source;const picked=await handlers['photo:pick'](e);const read=await handlers['photo:read'](e,picked);
  assert.equal(read.captureDate,date);assert.match(read.captureToken,/^[a-f0-9]{32}$/);
 }finally{openTarget=null;fs.rmSync(dir,{recursive:true,force:true});}
});

test('PDF IPC rejects unauthorized, invalid and oversized inputs without a save dialog',async()=>{
 const sender=makeSender(),e={sender,senderFrame:sender.mainFrame};
 M.init({getMainWin:()=>({isDestroyed:()=>false,webContents:sender}),resolveFfmpegPath:()=>null});
 const pdf=handlers['photo:pdf'];
 assert.deepEqual(await pdf({sender,senderFrame:{}},{bytes:new Uint8Array([255,216,255,217])}),{ok:false});
 assert.deepEqual(await pdf(e,{bytes:new Uint8Array([1,2,3,4])}),{ok:false});
 assert.deepEqual(await pdf(e,{bytes:new Uint8Array(8*1024*1024+1)}),{ok:false});
 assert.deepEqual(await pdf(e,{bytes:'file:///etc/passwd'}),{ok:false});
});


test('collage project IPC requires gallery grants, new file and validated project',async()=>{
 const dir=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'opsis-collage-'))),sender=makeSender(),e={sender,senderFrame:sender.mainFrame};
 M.init({getMainWin:()=>({isDestroyed:()=>false,webContents:sender}),resolveFfmpegPath:()=>null});
 const C=require('../renderer/collage'),a=path.join(dir,'a.png'),b=path.join(dir,'b.png'),outside=path.join(dir,'outside.png');
 const save=handlers['photo:collage-project-save'],open=handlers['photo:collage-project-open'];
 try{
  for(const file of [a,b,outside])fs.writeFileSync(file,Buffer.from([1,2,3]));
  openTarget=[a,b];const picked=await handlers['photo:gallery-pick'](e,'files');assert.equal(picked.rows.length,2);
  const paths=picked.rows.map(r=>r.path);
  const project={version:1,config:{ratio:'1:1',layout:'grid',fit:'cover',background:'#ffffff',gap:12,margin:12,radius:0},output:{edge:4096,format:'webp',quality:92},cells:paths.map(C.newCell)};
  target=path.join(dir,'test.opsis-collage');
  assert.deepEqual(await save({sender,senderFrame:{}},project),{ok:false});
  assert.deepEqual(await save(e,{...project,cells:[C.newCell(outside),project.cells[0]]}),{ok:false});assert.equal(fs.existsSync(target),false);
  assert.equal((await save(e,project)).ok,true);const bytes=fs.readFileSync(target);
  assert.deepEqual(await save(e,project),{ok:false,code:'exists'});assert.deepEqual(fs.readFileSync(target),bytes);
  openTarget=target;assert.deepEqual((await open(e)).data,C.validateProject(project,paths));
  assert.deepEqual(await open({sender,senderFrame:{}}),{ok:false});
  assert.equal(await handlers['photo:read'](e,outside),null);
  await handlers['photo:gallery-clear'](e);assert.deepEqual(await open(e),{ok:false});
  assert.deepEqual(fs.readFileSync(a),Buffer.from([1,2,3]));assert.deepEqual(fs.readFileSync(b),Buffer.from([1,2,3]));
 }finally{openTarget=null;fs.rmSync(dir,{recursive:true,force:true});}
});


test('collage print IPC rejects wrong sender and malformed image before print dialog',async()=>{const sender=makeSender(),e={sender,senderFrame:sender.mainFrame};M.init({getMainWin:()=>({isDestroyed:()=>false,webContents:sender}),resolveFfmpegPath:()=>null});const print=handlers['photo:collage-print'];assert.deepEqual(await print({sender,senderFrame:{}},{bytes:new Uint8Array([255,216,255,217])}),{ok:false});assert.deepEqual(await print(e,{bytes:new Uint8Array([1,2,3])}),{ok:false});assert.deepEqual(await print(e,{bytes:new Uint8Array(8*1024*1024+1)}),{ok:false});});


test('collage font enumeration denies untrusted renderer',async()=>{const sender=makeSender(),e={sender,senderFrame:sender.mainFrame};M.init({getMainWin:()=>({isDestroyed:()=>false,webContents:sender}),resolveFfmpegPath:()=>null});assert.deepEqual(await handlers['photo:collage-fonts']({sender,senderFrame:{}}),[]);});

test('TIFF drop accepts only bounded bytes from the trusted frame and never grants a path',async()=>{
 const sender=makeSender(),e={sender,senderFrame:sender.mainFrame};
 M.init({getMainWin:()=>({isDestroyed:()=>false,webContents:sender}),resolveFfmpegPath:()=>null});
 const decode=handlers['photo:decode-tiff-blob'];
 assert.equal(await decode(e,'C:\\private.tiff'),null);
 assert.equal(await decode({sender,senderFrame:{}},new Uint8Array([1,2])),null);
 assert.deepEqual(await decode(e,new Uint8Array([1,2])),{error:'unsupported'});
 assert.deepEqual(await decode(e,new Uint8Array(64*1024*1024+1)),{error:'too-large'});
 const fixture=Buffer.alloc(86);fixture.write('II');fixture.writeUInt16LE(42,2);fixture.writeUInt32LE(8,4);fixture.writeUInt16LE(6,8);
 [[256,4,64],[257,4,48],[258,3,8],[262,3,1],[274,3,1],[277,3,1]].forEach(([tag,type,value],j)=>{const i=10+j*12;fixture.writeUInt16LE(tag,i);fixture.writeUInt16LE(type,i+2);fixture.writeUInt32LE(1,i+4);if(type===3)fixture.writeUInt16LE(value,i+8);else fixture.writeUInt32LE(value,i+8);});
 assert.deepEqual(await decode(e,fixture),{error:'no-ffmpeg'});
 const padded=Buffer.concat([Buffer.alloc(8),fixture,Buffer.alloc(4)]);
 assert.deepEqual(await decode(e,padded.subarray(8,8+fixture.length)),{error:'no-ffmpeg'});
});

test('installed printers enumeration is frame-bound, minimal and fresh',async()=>{
 const sender=makeSender(),e={sender,senderFrame:sender.mainFrame};
 let calls=0;sender.getPrintersAsync=async()=>{calls++;return [{name:'Office',displayName:'HP Office',isDefault:true,options:{private:'not exposed'}},{name:'Microsoft Print to PDF'},{name:'Office'},{name:'bad\nname'}];};
 M.init({getMainWin:()=>({isDestroyed:()=>false,webContents:sender}),resolveFfmpegPath:()=>null,getSystemDefaultPrinter:async()=>null});
 const list=handlers['photo:printers'];
 assert.deepEqual(await list({sender,senderFrame:{}}),{ok:false,printers:[]});assert.equal(calls,0);
 const result=await list(e);assert.equal(result.ok,true);assert.equal(result.printers.length,2);
 assert.deepEqual(result.printers[0],{name:'Office',displayName:'HP Office',isDefault:true});assert.equal('options' in result.printers[0],false);
 sender.getPrintersAsync=async()=>[];assert.deepEqual(await list(e),{ok:true,printers:[]});
 sender.getPrintersAsync=async()=>{throw Error('spooler');};assert.deepEqual(await list(e),{ok:false,printers:[]});
 sender.getPrintersAsync=async()=>{sender.mainFrame.url='https://invalid.example';return [{name:'hidden'}];};
 assert.deepEqual(await list(e),{ok:false,printers:[]});
});
test('printer model matches exact system name and rejects malformed or missing devices',()=>{
 const P=require('../renderer/print-devices');
 const rows=P.normalizePrinters([{name:'\\\\server\\Office',displayName:'Office printer',isDefault:true,options:{ignored:'secret'}},{name:'PDF'}, {name:'PDF'}, {name:'\u0000'}, {name:'x'.repeat(513)}]);
 assert.equal(rows.length,2);assert.equal(rows[0].isDefault,true);assert.equal(rows[0].displayName,'Office printer');
 assert.deepEqual(P.selection(rows[0].name,rows),{ok:true,device:rows[0].name});
 assert.deepEqual(P.selection('Office printer',rows),{ok:false,device:null});
 assert.deepEqual(P.selection('',rows),{ok:true,device:null});assert.equal(P.selection('missing',rows).ok,false);
 assert.equal(P.normalizePrinters(Array.from({length:300},(_,i)=>({name:'Printer '+i}))).length,256);
});
test('print IPC rejects unbounded copies and invalid explicit devices before decoding',async()=>{
 const sender=makeSender(),e={sender,senderFrame:sender.mainFrame};M.init({getMainWin:()=>({isDestroyed:()=>false,webContents:sender}),resolveFfmpegPath:()=>null});
 for(const req of [{device:'bad\nname',copies:1},{device:'Printer',copies:0},{device:'Printer',copies:21},{device:null,copies:2},{device:123,copies:1}]){
  assert.deepEqual(await handlers['photo:collage-print'](e,{...req,bytes:new Uint8Array([255,216,255,217])}),{ok:false});
 }
});

test('two trusted print pickers coalesce only in-flight OS enumeration',async()=>{
 const sender=makeSender(),e={sender,senderFrame:sender.mainFrame};let resolve,calls=0;
 sender.getPrintersAsync=()=>{calls++;return new Promise(r=>resolve=r);};
 M.init({getMainWin:()=>({isDestroyed:()=>false,webContents:sender}),resolveFfmpegPath:()=>null,getSystemDefaultPrinter:async()=>null});
 const list=handlers['photo:printers'],a=list(e),b=list(e);
 await Promise.resolve();assert.equal(calls,1);resolve([{name:'Installed'}]);
 assert.deepEqual(await a,await b);
 sender.getPrintersAsync=async()=>[{name:'New'}];assert.equal((await list(e)).printers[0].name,'New');
});

test('direct print targets exact freshly installed printer only after native confirmation',async()=>{
 const sender=makeSender(),e={sender,senderFrame:sender.mainFrame};
 M.init({getMainWin:()=>({isDestroyed:()=>false,webContents:sender}),resolveFfmpegPath:()=>null});
 const print=handlers['photo:collage-print'];
 // Header-only mock fixture: fake decoder returns dimensions; no physical output.
 const bytes=new Uint8Array([255,216,255,192,0,7,8,0,80,0,120,255,217]);
 const req={bytes,device:'Office queue',copies:3,options:{paper:'A3',orientation:'landscape',margin:12,fit:'contain'},lang:'en'};
 const fixture=()=>({printers:[{name:'Office queue',displayName:'HP Office',isDefault:false},{name:'Default queue',isDefault:true}],prompts:[],submissions:[],confirm:async()=>({response:1})});
 try{
  printFixture=fixture();assert.equal((await print(e,req)).ok,true);
  assert.equal(printFixture.prompts.length,1);assert.match(printFixture.prompts[0].detail,/Office queue/);assert.match(printFixture.prompts[0].detail,/Copies: 3/);
  assert.equal(printFixture.prompts[0].defaultId,0);assert.equal(printFixture.prompts[0].cancelId,0);
  assert.deepEqual(printFixture.submissions,[{silent:true,deviceName:'Office queue',copies:3,printBackground:true,landscape:true,pageSize:'A3',margins:{marginType:'none'}}]);
  printFixture=fixture();printFixture.confirm=async()=>({response:0});
  assert.equal((await print(e,req)).canceled,true);assert.equal(printFixture.submissions.length,0);
  printFixture=fixture();printFixture.confirm=async()=>{printFixture.printers=[{name:'Default queue'}];return {response:1};};
  assert.deepEqual(await print(e,req),{ok:false,code:'no-printer'});assert.equal(printFixture.submissions.length,0);
  printFixture=fixture();assert.deepEqual(await print(e,{...req,device:'HP Office'}),{ok:false,code:'no-printer'});assert.equal(printFixture.prompts.length,0);
  printFixture=fixture();printFixture.confirm=async()=>{sender.mainFrame.url='https://invalid.example';return {response:1};};
  assert.equal((await print(e,req)).canceled,true);assert.equal(printFixture.submissions.length,0);
  sender.mainFrame.url=trustedPage;
  printFixture=fixture();assert.equal((await print(e,{...req,device:null,copies:1})).ok,true);
  assert.equal(printFixture.prompts.length,0);assert.equal(printFixture.submissions[0].silent,false);assert.equal('deviceName' in printFixture.submissions[0],false);
 }finally{printFixture=null;}
});

test('current Electron printer list uses an exact independently resolved OS default',async()=>{
 const sender=makeSender(),e={sender,senderFrame:sender.mainFrame};
 sender.getPrintersAsync=async()=>[{name:'PDF',displayName:'Virtual'},{name:'Office',displayName:'HP printer'}];
 M.init({getMainWin:()=>({isDestroyed:()=>false,webContents:sender}),resolveFfmpegPath:()=>null,getSystemDefaultPrinter:async()=>'Office'});
 const r=await handlers['photo:printers'](e);
 assert.equal(r.ok,true);assert.equal(r.printers[0].name,'Office');assert.equal(r.printers[0].isDefault,true);assert.equal(r.printers[1].isDefault,false);
 const P=require('../renderer/print-devices');
 assert.equal(P.parseDefaultPrinter('Office\r\n','win32'),'Office');
 assert.equal(P.parseDefaultPrinter('system default destination: Office\n','linux'),'Office');
 assert.equal(P.parseDefaultPrinter('no system default destination','linux'),null);
 assert.equal(P.parseDefaultPrinter('Office\nOther','win32'),null);
 assert.equal(P.normalizePrinters([{name:'PDF'},{name:'Office'}],'missing').some(p=>p.isDefault),false);
});

function printerPickerFixture(source){
 const controls=Object.create(null),windowEvents={},documentEvents={};
 const node=()=>({value:'',options:[],dataset:{},attrs:{},events:{},textContent:'',disabled:false,addEventListener(k,f){this.events[k]=f;},setAttribute(k,v){this.attrs[k]=v;},replaceChildren(...args){this.options=args;this.value=args[0]?.value||'';},getClientRects(){return [1];}});
 const details={open:false,events:{},addEventListener(k,f){this.events[k]=f;}};
 for(const id of ['Printer','PrintersRefresh','PrinterStatus','PrintCopies','PrinterLabel','PrinterHint','PrintCopiesLabel'])controls[id]=node();
 controls.Printer.options=[{value:'',textContent:''}];controls.Printer.closest=()=>details;controls.PrintCopies.value='1';
 const labels={title:'Installed printers',hint:'Choose',refresh:'Refresh',copies:'Copies',system:'System dialog',defaultLabel:'Default',removed:'Printer removed',loading:'Loading',error:'Discovery failed',empty:'No printers'};
 let reply={ok:true,printers:[{name:'Office',displayName:'HP Office',isDefault:true},{name:'PDF'}]},calls=0,locked=false;
 const sandbox={module:{exports:{}},document:{getElementById:id=>controls[id],addEventListener:(k,f)=>{documentEvents[k]=f;}},Option:class{constructor(t,v){this.textContent=t;this.value=v;this.disabled=false;}},addEventListener:(k,f)=>{windowEvents[k]=f;}};
 require('node:vm').runInNewContext(source,sandbox);
 const picker=sandbox.module.exports.mount({prefix:'',api:{photoPrinters:async()=>{calls++;return reply;}},labels:()=>labels,locked:()=>locked});
 return {controls,details,windowEvents,picker,respond:r=>{reply=r;},lock:v=>{locked=v;},calls:()=>calls,select:v=>{controls.Printer.value=v;controls.Printer.events.change();}};
}
test('shared printer picker keeps exact destination on failure and removal; explicit fallback only',async()=>{
 const source=fs.readFileSync(path.join(__dirname,'..','renderer','print-devices.js'),'utf8'),f=printerPickerFixture(source),{picker,controls}=f;
 await picker.reload();assert.match(controls.Printer.options[0].textContent,/Default: HP Office/);assert.equal(controls.PrinterStatus.textContent,'Installed printers: 2');
 f.select('Office');controls.PrintCopies.value='3';controls.PrintCopies.events.input();assert.equal(picker.available(),true);
 f.respond({ok:false});await picker.reload();assert.equal(picker.available(),false);assert.equal(picker.request().device,'Office');assert.equal(picker.request().copies,3);assert.equal(controls.PrinterStatus.dataset.state,'error');assert.equal(controls.Printer.options.find(o=>o.value==='Office').disabled,true);
 f.respond({ok:true,printers:[{name:'PDF'}]});await picker.reload();assert.equal(picker.available(),false);assert.equal(controls.Printer.value,'Office');assert.equal(controls.PrinterStatus.dataset.state,'removed');assert.equal(controls.Printer.attrs['aria-invalid'],'true');
 await picker.reload();assert.equal(picker.available(),false);
 f.select('');assert.equal(picker.available(),true);assert.equal(picker.request().device,null);assert.equal(picker.request().copies,1);
 f.respond({ok:true,printers:[]});await picker.reload();assert.equal(picker.available(),false);assert.equal(controls.PrinterStatus.textContent,'No printers');
});
test('shared printer picker restores only exact reinstalled queue and refreshes visible open panels',async()=>{
 const f=printerPickerFixture(fs.readFileSync(path.join(__dirname,'..','renderer','print-devices.js'),'utf8')),p=f.picker;
 await p.reload();f.select('Office');f.lock(true);p.removed();assert.equal(p.available(),false);
 f.lock(false);f.respond({ok:true,printers:[{name:'Office 2',displayName:'HP Office'}]});await p.reload();assert.equal(p.available(),false);assert.equal(p.request().device,'Office');
 f.respond({ok:true,printers:[{name:'Office',displayName:'HP Office'}]});await p.reload();assert.equal(p.available(),true);assert.equal(p.request().device,'Office');
 const n=f.calls();f.windowEvents.focus();assert.equal(f.calls(),n);f.details.open=true;f.windowEvents.focus();await Promise.resolve();assert.equal(f.calls(),n+1);
});

test('printer removal during export lock performs one deferred discovery after owner unlock',async()=>{
 const f=printerPickerFixture(fs.readFileSync(path.join(__dirname,'..','renderer','print-devices.js'),'utf8')),p=f.picker;
 await p.reload();f.select('Office');f.lock(true);const before=f.calls();
 p.removed();assert.equal(f.calls(),before);assert.equal(p.available(),false);assert.equal(p.request().device,'Office');
 f.respond({ok:true,printers:[{name:'PDF'}]});f.lock(false);p.sync();p.sync();p.sync();
 await new Promise(setImmediate);
 assert.equal(f.calls(),before+1);assert.equal(p.available(),false);assert.equal(p.request().device,'Office');
 assert.equal(f.controls.PrinterStatus.dataset.state,'removed');
 f.select('unknown');assert.equal(p.request().device,'Office');assert.equal(p.available(),false);
 f.select('PDF');assert.equal(p.request().device,'PDF');assert.equal(p.available(),true);
});
test('focus refresh during export waits for unlock without redirecting destination',async()=>{
 const f=printerPickerFixture(fs.readFileSync(path.join(__dirname,'..','renderer','print-devices.js'),'utf8')),p=f.picker;
 await p.reload();f.select('Office');f.details.open=true;f.lock(true);const n=f.calls();
 f.windowEvents.focus();f.windowEvents.focus();assert.equal(f.calls(),n);assert.equal(p.available(),false);
 f.lock(false);p.sync();await new Promise(setImmediate);
 assert.equal(f.calls(),n+1);assert.equal(p.request().device,'Office');assert.equal(p.available(),true);
});

test('time spent reading the print confirmation does not expire the print job',async t=>{
 const sender=makeSender(),e={sender,senderFrame:sender.mainFrame};
 M.init({getMainWin:()=>({isDestroyed:()=>false,webContents:sender}),resolveFfmpegPath:()=>null});
 const bytes=new Uint8Array([255,216,255,192,0,7,8,0,80,0,120,255,217]);
 t.mock.timers.enable({apis:['setTimeout']});
 printFixture={printers:[{name:'Office queue'}],prompts:[],submissions:[],confirm:async()=>{t.mock.timers.tick(10*60*1000);await new Promise(setImmediate);return {response:1};}};
 try{
  assert.equal((await handlers['photo:collage-print'](e,{bytes,device:'Office queue',copies:1,options:{paper:'A4',orientation:'portrait',margin:10,fit:'contain'},lang:'en'})).ok,true);
  assert.equal(printFixture.submissions.length,1);
 }finally{printFixture=null;}
});
