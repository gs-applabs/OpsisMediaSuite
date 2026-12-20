'use strict';
// Build the actual Inno Setup script, using disposable synthetic version fixtures.
const fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const {build,Platform,Arch}=require('electron-builder');
const pkg=require('../package.json');
const version=process.argv[2];
if(version!=='2.4.2'&&!(version===pkg.version&&/^3\.\d+\.\d+(-rc\.[1-9][0-9]{0,3})?$/.test(version)))throw Error('fixture/candidate version');
const binaryVersion=version.includes('-rc.')?version.split('-')[0]+'.'+version.split('.').pop():version+(version==='2.4.2'?'.0':'.100');
const from=path.resolve('native-player/publish');
if(!fs.existsSync(path.join(from,'Opsis.NativePlayer.exe')))throw Error('missing native publish');
const desktop=path.resolve('windows-desktop/out');
if(!fs.existsSync(path.join(desktop,'Opsis.WindowsDesktop.exe')))throw Error('missing taskbar player publish (npm run build:windows-desktop)');
if(!process.env.OPSIS_ISCC)throw Error('Inno Setup 7 compiler required');
(async()=>{
 await build({targets:Platform.WINDOWS.createTarget('dir',Arch.x64),publish:'never',
 config:{...pkg.build,extraMetadata:{version},directories:{...pkg.build.directories,output:'release'},
 extraResources:[{from,to:'native-player',filter:['**/*']},{from:desktop,to:'windows-desktop',filter:['**/*']}]}});
 // The executable must keep our icon and product name (nothing is signed: no certificate is configured).
 const output=path.resolve('release-installer-ci',version);fs.mkdirSync(output,{recursive:true});
 const args=['/Qp','/DMyAppVersion='+version,'/DMyBinaryVersion='+binaryVersion];
 const iss=path.resolve('installer/OpsisMediaSuite.iss');
 execFileSync(process.env.OPSIS_ISCC,[...args,'/O'+output,'/FOpsisMediaSuite-CI-'+version,iss],{stdio:'inherit'});
 if(process.env.GITHUB_ACTIONS==='true'&&version!=='2.4.2'){
   const fault=path.resolve('release-installer-ci','fault');fs.mkdirSync(fault,{recursive:true});
   execFileSync(process.env.OPSIS_ISCC,[...args,'/DOpsisCiRollbackFault=1','/O'+fault,'/FOpsisMediaSuite-CI-fault',iss],{stdio:'inherit'});
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
