'use strict';
// Engine-neutral session contract for P1. Adapters are supplied by the host;
// this module never loads external filters or launches untrusted processes.
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.OpsisPlayback=factory();})(typeof self!=='undefined'?self:this,function(){
const ENGINES=Object.freeze(['libvlc','directshow','media-foundation','chromium']);
const METHODS=['open','play','pause','seek','stop','dispose'];
function candidates({available=[],preferred='auto',local=true}={}) {
  const order=local?ENGINES:['libvlc','chromium','media-foundation'];
  const ids=new Set(available.filter(x=>ENGINES.includes(x)));
  return [...new Set([...(ENGINES.includes(preferred)?[preferred]:[]),...order])].filter(x=>ids.has(x) && (local||x!=='directshow'));
}
class PlaybackSession {
  constructor(adapters={}) { this.adapters=adapters;this.generation=0;this.active=null;this.opening=null;this.state='idle';this.attempts=[];this.disposed=new WeakMap();this.cleanup=new Set();this.commandTail=Promise.resolve(); }
  async open(source,options={}) {
    const g=++this.generation,old=this.active,pending=this.opening;this.active=null;this.opening=null;this.state='opening';this.attempts=[];
    this.commandTail=Promise.resolve();
    if(old)this._dispose(old);
    if(pending&&pending!==old)this._dispose(pending);
    await Promise.all([...this.cleanup]);
    if(g!==this.generation)return {ok:false,code:'superseded'};
    for(const id of candidates({...options,available:Object.keys(this.adapters)})) {
      let adapter;
      try {
        adapter=await this.adapters[id]();
        if(!METHODS.every(k=>typeof adapter[k]==='function'))throw Error('invalid-adapter');
        if(g!==this.generation){await this._dispose(adapter);return {ok:false,code:'superseded'};}
        this.opening=adapter;
        const result=await adapter.open(source);
        if(this.opening===adapter)this.opening=null;
        if(g!==this.generation){await this._dispose(adapter);return {ok:false,code:'superseded'};}
        if(!result||result.ok!==true)throw Error('open-failed');
        this.active=adapter;this.state='ready';this.attempts.push({id,ok:true});return {ok:true,engine:id,attempts:[...this.attempts]};
      } catch(e) {
        if(this.opening===adapter)this.opening=null;
        if(adapter)await this._dispose(adapter);
        if(g!==this.generation)return {ok:false,code:'superseded'};
        this.attempts.push({id,ok:false,code:String(e?.message||'failed').slice(0,160)});
        if(options.fallback===false)break;
      }
    }
    if(g!==this.generation)return {ok:false,code:'superseded'};
    this.state='error';return {ok:false,code:'no-engine',attempts:[...this.attempts]};
  }
  _track(task){this.cleanup.add(task);task.then(()=>this.cleanup.delete(task),()=>this.cleanup.delete(task));return task;}
  _dispose(adapter){
    if((typeof adapter!=='object'&&typeof adapter!=='function')||adapter===null)return Promise.resolve();
    if(this.disposed.has(adapter))return this.disposed.get(adapter);
    const task=Promise.resolve().then(()=>adapter.dispose()).catch(()=>{});
    this.disposed.set(adapter,task);return this._track(task);
  }
  _command(method,args=[],state){
    const a=this.active,g=this.generation;if(!a)return Promise.resolve(false);
    const current=()=>g===this.generation&&a===this.active;
    const run=async()=>{if(!current())return false;await a[method](...args);if(!current())return false;if(state)this.state=state;return true;};
    const task=this.commandTail.then(run);this.commandTail=task.catch(()=>{});return task;
  }
  play(){return this._command('play',[],'playing');}
  pause(){return this._command('pause',[],'paused');}
  seek(seconds){return Number.isFinite(seconds)&&seconds>=0?this._command('seek',[seconds]):Promise.resolve(false);}
  async stop(){
    ++this.generation;const a=this.active,p=this.opening;this.active=null;this.opening=null;this.state='idle';this.commandTail=Promise.resolve();
    if(p&&p!==a)this._dispose(p);
    if(a){const task=Promise.resolve().then(()=>a.stop()).finally(()=>this._dispose(a));this._track(task);await task;}
    await Promise.all([...this.cleanup]);
  }
}
return {ENGINES,candidates,PlaybackSession};
});
