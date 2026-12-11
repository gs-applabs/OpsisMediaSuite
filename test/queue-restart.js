'use strict';
// A separate Electron process for each stage; never use the installed user profile.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync}=require('node:child_process');
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'opsis-queue-restart-'));
try{
  for(const phase of ['seed','migrate','restore']){
    execFileSync(require('electron'),['.'],{cwd:path.join(__dirname,'..'),timeout:60000,stdio:'inherit',
      env:{...process.env,WAVEFRAME_SELFTEST:'0',WAVEFRAME_NO_SPLASH:'1',WAVEFRAME_USER_DATA:profile,OPSIS_QUEUE_RESTART_TEST:phase}});
  }
  console.log('PASS three-process queue migration and restart');
}catch(e){console.error('FAIL queue restart: '+e.message);process.exitCode=1;}
finally{try{fs.rmSync(profile,{recursive:true,force:true});}catch{}}
