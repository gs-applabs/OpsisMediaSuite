'use strict';

document.getElementById('helpVersion').textContent = `v${window.waveframe?.version || '3.1.1'}`;
document.getElementById('licenseYear').textContent = String(new Date().getFullYear());

window.waveframe?.onThemeSync?.((theme) => {
  document.documentElement.dataset.theme = theme;
});

const navigation = {
 el:['Οδηγίες χρήσης','Ιστορικό εκδόσεων','Βοήθεια','Άδεια χρήσης'],
 en:['Guide','Changelog','Help','License'],
 fr:['Guide','Historique','Aide','Licence'],
 de:['Anleitung','Änderungen','Hilfe','Lizenz'],
 es:['Guía','Cambios','Ayuda','Licencia'],
 it:['Guida','Novità','Aiuto','Licenza'],
 pt:['Guia','Alterações','Ajuda','Licença'],
 ru:['Руководство','История версий','Помощь','Лицензия'],
 tr:['Kılavuz','Değişiklikler','Yardım','Lisans'],
 pl:['Poradnik','Historia zmian','Pomoc','Licencja'],
 nl:['Handleiding','Wijzigingen','Hulp','Licentie'],
 sv:['Guide','Ändringar','Hjälp','Licens'],
 da:['Vejledning','Ændringer','Hjælp','Licens'],
 no:['Veiledning','Endringer','Hjelp','Lisens'],
 fi:['Opas','Muutosloki','Ohje','Lisenssi'],
 cs:['Průvodce','Historie změn','Nápověda','Licence'],
 sk:['Príručka','Zmeny','Pomocník','Licencia'],
 hu:['Útmutató','Változások','Súgó','Licenc'],
 ro:['Ghid','Modificări','Ajutor','Licență'],
 uk:['Посібник','Історія змін','Допомога','Ліцензія']
};
const requested = new URLSearchParams(location.search).get('lang') || 'el';
const locale = Object.hasOwn(navigation,requested) ? requested : 'en';
const tabs = [...document.querySelectorAll('.help-tab')];
const body = document.querySelector('.help-body');
const labels = navigation[locale];
document.title = 'Opsis Media Suite — ' + labels[2];
const tabList = document.querySelector('.help-tabs');
tabList.lang = locale;
tabList.setAttribute('aria-label',labels[2]);
function activateTab(index,focus=true){
 tabs.forEach((tab,i)=>{
   const selected=i===index;
   tab.tabIndex=selected?0:-1;
   tab.setAttribute('aria-selected',String(selected));
   tab.classList.toggle('active',selected);
   document.getElementById(tab.getAttribute('aria-controls')).classList.toggle('active',selected);
 });
 body.scrollTop=0;
 if(focus) tabs[index].focus();
}
tabs.forEach((tab,i)=>{
 const panel=document.getElementById('help-'+tab.dataset.tab);
 tab.textContent=labels[i];
 tab.id='tab-'+tab.dataset.tab;
 tab.setAttribute('role','tab');
 tab.setAttribute('aria-controls',panel.id);
 panel.setAttribute('role','tabpanel');
 panel.setAttribute('aria-labelledby',tab.id);
 panel.tabIndex=0;
 tab.addEventListener('click',()=>activateTab(i));
 tab.addEventListener('keydown',e=>{
   const dest={Home:0,End:tabs.length-1,ArrowLeft:(i+tabs.length-1)%tabs.length,ArrowRight:(i+1)%tabs.length};
   if(!Object.hasOwn(dest,e.key)||e.ctrlKey||e.altKey||e.metaKey)return;
   e.preventDefault();activateTab(dest[e.key]);
 });
});
activateTab(0,false);
document.addEventListener('keydown',e=>{
 if(!(e.ctrlKey||e.metaKey)||e.altKey||e.shiftKey||e.key.toLowerCase()!=='f')return;
 e.preventDefault();activateTab(0,false);
 const input=document.getElementById('featureHelpSearch');
 input.focus();input.select();input.scrollIntoView({block:'center'});
});

document.getElementById('helpWelcome').addEventListener('click', () => window.waveframe?.openWelcome?.());
document.getElementById('helpFamily').addEventListener('click', () => window.waveframe?.openFamily?.());

// full license texts (renderer/licenses.js)
for (const [k, v] of Object.entries(window.WAVEFRAME_LICENSES || {})) { const el = document.getElementById(`lic-${k}`); if (el) el.textContent = v; }

// The newest changelog entry is shown in the app's language (all 20); older entries stay in the static (Greek) text.
{
  const lang = locale;
  const ul = document.getElementById('changelogV200');
  if (ul && typeof I18N !== 'undefined') {
    const pick = (k) => (I18N[lang] && I18N[lang][k]) || I18N.en[k] || I18N.el[k];
    for (let i = 1; i <= 4; i++) { const li = document.createElement('li'); li.textContent = pick(`help.v200.${i}`); ul.appendChild(li); }
  }
}

{
  const lang = locale;
  const ul = document.getElementById('changelogV210');
  if (ul && typeof I18N !== 'undefined') {
    const pick = (k) => (I18N[lang] && I18N[lang][k]) || I18N.en[k] || I18N.el[k];
    for (let i = 1; i <= 3; i++) { const li = document.createElement('li'); li.textContent = pick(`help.v210.${i}`); ul.appendChild(li); }
  }
}


{
  const lang = locale;
  const ul = document.getElementById('changelogV230');
  if (ul && typeof I18N !== 'undefined') {
    const pick = (k) => (I18N[lang] && I18N[lang][k]) || I18N.en[k] || I18N.el[k];
    for (let i = 1; i <= 2; i++) { const li = document.createElement('li'); li.textContent = pick(`help.v230.${i}`); ul.appendChild(li); }
  }
}


{
  const lang = locale;
  const ul = document.getElementById('changelogV232');
  if (ul && typeof I18N !== 'undefined') {
    const pick = (k) => (I18N[lang] && I18N[lang][k]) || I18N.en[k] || I18N.el[k];
    const li = document.createElement('li'); li.textContent = pick('help.v232.1'); ul.appendChild(li);
  }
}

{
  const lang = locale;
  const ul = document.getElementById('changelogV240');
  if (ul && typeof I18N !== 'undefined') {
    const pick = (k) => (I18N[lang] && I18N[lang][k]) || I18N.en[k] || I18N.el[k];
    const li = document.createElement('li'); li.textContent = pick('help.v240.1'); ul.appendChild(li);
  }
}

{
  const lang = locale;
  const ul = document.getElementById('changelogV241');
  if (ul && typeof I18N !== 'undefined') {
    const pick = (k) => (I18N[lang] && I18N[lang][k]) || I18N.en[k] || I18N.el[k];
    const li = document.createElement('li'); li.textContent = pick('help.v241.1'); ul.appendChild(li);
  }
}

{
  const lang = locale;
  const ul = document.getElementById('changelogV242');
  if (ul && typeof I18N !== 'undefined') {
    const pick = (k) => (I18N[lang] && I18N[lang][k]) || I18N.en[k] || I18N.el[k];
    const li = document.createElement('li'); li.textContent = pick('help.v242.1'); ul.appendChild(li);
  }
}

{
const lang=locale,gr=lang==='el';
document.querySelectorAll('[data-i18n^="collage."]').forEach(el=>{el.textContent=(I18N[lang]||I18N.en)[el.dataset.i18n]||el.textContent;});
const target=document.getElementById('featureHelpList');document.getElementById('featureHelpTitle').textContent=OpsisFeatureGuide.ui(lang).helpTitle;const guideUi=OpsisFeatureGuide.ui(lang);document.getElementById('featureHelpIntro').textContent=guideUi.welcome+' '+guideUi.experimental;
const search=document.getElementById('featureHelpSearch');document.getElementById('featureHelpSearchLabel').textContent=OpsisFeatureGuide.ui(lang).helpSearch;
function renderGuide(){const rows=OpsisFeatureGuide.list(lang,search.value,I18N[lang]||I18N.en);target.replaceChildren();let last='';for(const r of rows){if(r.tab!==last){const h=document.createElement('h3');h.textContent=r.category;target.append(h);last=r.tab;}const p=document.createElement('p'),b=document.createElement('strong');b.textContent=r.title;b.lang=r.descriptionLang;const d=document.createElement('span');d.lang=r.descriptionLang;d.textContent=': '+r.description;p.append(b);if(r.controlLabel&&r.controlLabel!==r.title)p.append(document.createTextNode(' ('+r.controlLabel+')'));p.append(d);target.append(p);}document.getElementById('featureHelpStatus').textContent=rows.length?guideUi.results+': '+rows.length:guideUi.empty;}
search.addEventListener('input',renderGuide);renderGuide();
for(const line of gr?['18E.1/18F: Inno Setup: επιτυχείς δοκιμές εγκατάστασης, αναβάθμισης και αφαίρεσης δοκιμαστικών εκδόσεων· τελική αποδοχή εκκρεμεί.','18G–18I: MP3/FLAC metadata, MusicBrainz, προεπισκόπηση και ακύρωση. AcoustID πειραματικό, απαιτεί κλειδί.','19A–19B: Αναζήτηση 68 ομάδων, Βοήθεια και οδηγός εκκίνησης. Οι βασικές ενδείξεις αναζήτησης διατίθενται σε 20 γλώσσες.','19C–19D.2: 90 ομάδες, περιορισμός συντομεύσεων στην ενεργή καρτέλα και διορθώσεις εναλλαγής πηγής ήχου. Ο πλήρης έλεγχος native player εκκρεμεί.']:['18E.1/18F: Inno Setup test fixtures: install, upgrade and removal passed; final release acceptance pending.','18G–18I: MP3/FLAC tags, MusicBrainz, preview and cancel. AcoustID experimental; requires a key.','19A–19B: Search 68 feature groups, Help and welcome guide. Core search labels in 20 languages.','19C–19D.2: 90 groups, tab-scoped shortcuts and audio source switching fixes. Full native player validation pending.']){const li=document.createElement('li');li.textContent=line;document.getElementById('featureHistory').append(li);}
}

{
  const ul = document.getElementById('changelogV311');
  if (ul && typeof I18N !== 'undefined') {
    const li = document.createElement('li'); li.textContent = (I18N[locale] && I18N[locale]['help.v311.1']) || I18N.en['help.v311.1'] || I18N.el['help.v311.1']; ul.appendChild(li);
  }
}

{
  const ul = document.getElementById('changelogV310');
  if (ul && typeof I18N !== 'undefined') {
    const li = document.createElement('li'); li.textContent = (I18N[locale] && I18N[locale]['help.v310.1']) || I18N.en['help.v310.1'] || I18N.el['help.v310.1']; ul.appendChild(li);
  }
}

{
  const lang = locale;
  const ul = document.getElementById('changelogV300');
  if (ul && typeof I18N !== 'undefined') {
    const pick = (k) => (I18N[lang] && I18N[lang][k]) || I18N.en[k] || I18N.el[k];
    const li = document.createElement('li'); li.textContent = pick('help.v300.1'); ul.appendChild(li);
  }
}

// The long guide text is written in Greek. Every other language reads it in English until it is translated.
if (locale !== 'el') {
  const guide = document.getElementById('help-guide');
  const headings = ['Welcome to Opsis Media Suite', 'Playback', 'Audio Enhancer', 'Export', 'Backup & cloud sync', 'Settings', 'Keyboard shortcuts'];
  const paragraphs = [
    'A professional audio enhancer with a real Web Audio engine. This guide covers every tab of the app; you can see the short illustrated welcome guide again at any time from Settings → About.',
    'The Playback tab is the main starting point. Load a file, a URL, the microphone or a test tone and use the play, previous and next buttons. The same commands work from your keyboard media keys and from the taskbar preview in Windows, which also shows the current track. Press “Playlist” at the top right of the visualizer to open or close the track list; album art and artist/album details appear when available. Crossfade sets how one track flows into the next.',
    'The master switch at the top turns all enhancement effects on or off at once without losing your settings, with a live level meter beside it. Pick a preset or adjust the 10-band equalizer by hand. Bass boost, volume boost and 3D surround add more character through rotary controls. Compressor, reverb and harmonic exciter are studio effects with their own switches. Tempo changes the playback speed and can keep the pitch.',
    'Tick the tracks you want to export, choose a format (WAV, MP3, FLAC, OGG, AAC/M4A, Opus, WMA) and a quality (up to 320 kbps or lossless), optionally a fixed destination folder, then press Export. A progress bar follows each file and all active effects are applied.',
    'From Settings you can save all settings, presets and your playlist to one file and restore it later or on another computer. Put it in a OneDrive, Google Drive or Dropbox folder to keep devices in step.',
    'Change the interface language, choose a skin, a button style and an animated background. The short welcome guide can be shown again whenever you like.',
  ];
  const keys = ['Play / Pause', 'Back / forward 5 seconds', 'Volume up / down', 'Mute', 'Next track', 'Previous track'];
  const fill = (nodes, texts) => nodes.length === texts.length && nodes.forEach((el, i) => { el.textContent = texts[i]; el.lang = 'en'; });
  const plain = ':not([data-i18n]):not([id])';
  fill([...guide.querySelectorAll(`:scope > h2${plain}`)], headings);
  fill([...guide.querySelectorAll(`:scope > p${plain}:not(.help-actions):not(.hint)`)], paragraphs);
  fill([...guide.querySelectorAll('.shortcut-table td:nth-child(2)')], keys);
  fill([...guide.querySelectorAll(':scope > p.hint')], ['Your keyboard media keys (Play/Pause/Next/Previous/Stop) also work when Opsis Media Suite is not the active window.']);
  document.getElementById('helpWelcome').textContent = '▶ Welcome guide';
  document.getElementById('helpFamily').textContent = 'The Opsis family';
}
