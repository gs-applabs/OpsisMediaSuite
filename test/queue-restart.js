'use strict';
// A separate Electron process for each stage; never use the installed user profile.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync}=require('node:child_process');
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'opsis-queue-restart-'));
try{
  for(const phase of ['seed','migrate','restore']){
    const output=execFileSync(require('electron'),['.'],{cwd:path.join(__dirname,'..'),timeout:60000,encoding:'utf8',stdio:['ignore','pipe','inherit'],
      env:{...process.env,WAVEFRAME_SELFTEST:'0',WAVEFRAME_NO_SPLASH:'1',WAVEFRAME_USER_DATA:profile,OPSIS_QUEUE_RESTART_TEST:phase}});
    process.stdout.write(output);
    const lines=output.split(/\r?\n/);
    if(lines.some(line=>line.startsWith('FAIL'))||!lines.includes('PASS queue restart '+phase))throw Error('missing queue acceptance: '+phase);
    const prefix='PASS queue normal shutdown '+phase+' ';
    const evidence=lines.filter(line=>line.startsWith(prefix));
    if(evidence.length!==1||JSON.parse(evidence[0].slice(prefix.length)).drained!==true)throw Error('missing coordinated shutdown: '+phase);
    if(phase==='restore'&&(!lines.includes('PASS active FFmpeg before normal shutdown')||!lines.includes('PASS active FFmpeg cancelled and drained cancelled')))throw Error('missing live FFmpeg shutdown evidence');
  }
  console.log('PASS three-process queue migration and restart');
}catch(e){console.error('FAIL queue restart: '+e.message);process.exitCode=1;}
finally{try{fs.rmSync(profile,{recursive:true,force:true});}catch{}}
