'use strict';
// Button labels per language. The captions are part of the video (Greek), which is played unchanged.
const strings={greek:'Παράλειψη',english:'Skip',german:'Überspringen',french:'Passer',spanish:'Omitir',korean:'건너뛰기',chinese:'跳过',italian:'Salta',russian:'Пропустить',japanese:'スキップ',portuguese:'Ignorar',turkish:'Atla',arabic:'تخطٍّ',hindi:'छोड़ें'};
const requested=new URLSearchParams(location.search).get('lang');const lang=Object.hasOwn(strings,requested)?requested:'english';
const locale={greek:'el',english:'en',german:'de',french:'fr',spanish:'es',korean:'ko',chinese:'zh',italian:'it',russian:'ru',japanese:'ja',portuguese:'pt',turkish:'tr',arabic:'ar',hindi:'hi'};
document.documentElement.lang=locale[lang];
document.documentElement.dir=lang==='arabic'?'rtl':'ltr';
const skip=strings[lang];const video=document.getElementById('intro'),button=document.getElementById('skip');
const sound=document.getElementById('sound'),volume=document.getElementById('volume'),audioControls=document.getElementById('audio-controls');
const volumeLabels={greek:'Ένταση ήχου',english:'Volume',german:'Lautstärke',french:'Volume',spanish:'Volumen',korean:'음량',chinese:'音量',italian:'Volume',russian:'Громкость',japanese:'音量',portuguese:'Volume',turkish:'Ses düzeyi',arabic:'مستوى الصوت',hindi:'ध्वनि स्तर'};
volume.setAttribute('aria-label',volumeLabels[lang]);volume.title=volumeLabels[lang];
const soundLabels={greek:['Σίγαση','Ενεργοποίηση ήχου'],english:['Mute','Unmute'],german:['Stummschalten','Ton einschalten'],french:['Couper le son','Activer le son'],spanish:['Silenciar','Activar sonido'],korean:['음소거','음소거 해제'],chinese:['静音','取消静音'],italian:['Disattiva audio','Attiva audio'],russian:['Выключить звук','Включить звук'],japanese:['ミュート','ミュート解除'],portuguese:['Silenciar','Ativar som'],turkish:['Sesi kapat','Sesi aç'],arabic:['كتم الصوت','تشغيل الصوت'],hindi:['ध्वनि बंद करें','ध्वनि चालू करें']};
function updateSound(){const label=soundLabels[lang][video.muted?1:0];sound.textContent=video.muted?'🔇':'🔊';sound.title=label;sound.setAttribute('aria-label',label);sound.setAttribute('aria-pressed',String(video.muted));}
video.volume=.72;updateSound();
function syncVolume(){volume.value=String(Math.round(video.volume*100));updateSound();}
sound.addEventListener('click',()=>{if(video.volume===0){video.volume=.72;video.muted=false;}else video.muted=!video.muted;syncVolume();});
volume.addEventListener('input',()=>{const n=Number(volume.value);if(!Number.isFinite(n))return;video.volume=Math.max(0,Math.min(100,n))/100;video.muted=video.volume===0;syncVolume();});
video.addEventListener('volumechange',syncVolume);
button.textContent=skip+' ⏵';button.setAttribute('aria-label',skip);
let finished=false;
function done(reason){if(finished)return;finished=true;video.pause();document.body.dataset.done=reason;window.close();}
button.addEventListener('click',()=>done('skip'));document.addEventListener('keydown',e=>{if(e.key==='Escape')done('skip');});video.addEventListener('ended',()=>done('ended'));video.addEventListener('error',()=>done('error'));
const motion=matchMedia('(prefers-reduced-motion: reduce)');
let still=false;
function showStill(){if(finished||still)return;still=true;video.muted=true;audioControls.hidden=true;if(audioControls.contains(document.activeElement))button.focus();video.pause();document.getElementById('stage').classList.add('still');setTimeout(()=>done('ended'),3000);}
if(motion.matches)showStill();else{
 motion.addEventListener('change',e=>{if(e.matches)showStill();});
 video.play().catch(()=>{if(finished||still)return;video.muted=true;updateSound();video.play().catch(()=>{if(!still)done('error');});});
}
