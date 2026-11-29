'use strict';
// Slogan and skip label per language. The master carries a subtitle of another product (desktop customisation);
// for this app the strip is covered and left empty during that segment, until the owner chooses a text.
const strings={
 greek:['Ένα οικοσύστημα, αμέτρητες δυνατότητες','Παράλειψη'],
 english:['One ecosystem, endless possibilities','Skip'],
 german:['Ein Ökosystem, unendliche Möglichkeiten','Überspringen'],
 french:['Un écosystème, des possibilités infinies','Passer'],
 spanish:['Un ecosistema, infinitas posibilidades','Omitir'],
 korean:['하나의 생태계, 무한한 가능성','건너뛰기'],
 chinese:['一个生态系统，无限可能','跳过'],
 italian:['Un ecosistema, infinite possibilità','Salta'],
 russian:['Одна экосистема, безграничные возможности','Пропустить'],
 japanese:['ひとつのエコシステム、無限の可能性','スキップ'],
 portuguese:['Um ecossistema, infinitas possibilidades','Ignorar'],
 turkish:['Tek bir ekosistem, sonsuz olanaklar','Atla'],
 arabic:['منظومة واحدة، إمكانيات لا حصر لها','تخطٍّ'],
 hindi:['एक इकोसिस्टम, अनंत संभावनाएँ','छोड़ें'],
};
const requested=new URLSearchParams(location.search).get('lang');const lang=Object.hasOwn(strings,requested)?requested:'english';
const [slogan,skip]=strings[lang];const subtitle='';const video=document.getElementById('intro'),plate=document.getElementById('plate'),caption=document.getElementById('caption'),button=document.getElementById('skip');
const sound=document.getElementById('sound');
const soundLabels={greek:['Σίγαση','Ενεργοποίηση ήχου'],english:['Mute','Unmute'],german:['Stummschalten','Ton einschalten'],french:['Couper le son','Activer le son'],spanish:['Silenciar','Activar sonido'],korean:['음소거','음소거 해제'],chinese:['静音','取消静音'],italian:['Disattiva audio','Attiva audio'],russian:['Выключить звук','Включить звук'],japanese:['ミュート','ミュート解除'],portuguese:['Silenciar','Ativar som'],turkish:['Sesi kapat','Sesi aç'],arabic:['كتم الصوت','تشغيل الصوت'],hindi:['ध्वनि बंद करें','ध्वनि चालू करें']};
function updateSound(){const label=soundLabels[lang][video.muted?1:0];sound.textContent=video.muted?'🔇':'🔊';sound.title=label;sound.setAttribute('aria-label',label);sound.setAttribute('aria-pressed',String(video.muted));}
video.volume=.72;updateSound();sound.addEventListener('click',()=>{video.muted=!video.muted;updateSound();});
button.textContent=skip+' ⏵';caption.dir=lang==='arabic'?'rtl':'ltr';
const smooth=(a,b,t)=>{const u=Math.max(0,Math.min(1,(t-a)/(b-a)));return u*u*(3-2*u);};
let frame=0,finished=false;
function done(reason){if(finished)return;finished=true;cancelAnimationFrame(frame);video.pause();document.body.dataset.done=reason;window.close();}
function tick(){if(finished)return;const t=video.currentTime;
 // The video itself is unchanged. The strip is covered for the product subtitle in every language and for the
 // translated slogan; the Greek slogan stays as baked into the master.
 plate.hidden=t<10.25||(lang==='greek'&&t>=12.5);
 plate.classList.toggle('subtitle',t<12.5);
 if(!plate.hidden){if(t<12.5){caption.textContent=subtitle;caption.style.opacity=String(smooth(10.3,11,t)*(1-smooth(11.9,12.85,t)));}else{caption.textContent=slogan;caption.style.opacity=String(smooth(12.55,13.55,t));}}
 frame=requestAnimationFrame(tick);
}
button.addEventListener('click',()=>done('skip'));document.addEventListener('keydown',e=>{if(e.key==='Escape')done('skip');});video.addEventListener('ended',()=>done('ended'));video.addEventListener('error',()=>done('error'));
if(matchMedia('(prefers-reduced-motion: reduce)').matches){video.muted=true;sound.hidden=true;video.pause();document.getElementById('stage').classList.add('still');plate.hidden=false;caption.textContent=slogan;caption.style.opacity='1';setTimeout(()=>done('ended'),3000);}else{frame=requestAnimationFrame(tick);video.play().catch(()=>{if(finished)return;video.muted=true;updateSound();video.play().catch(()=>done('error'));});}
