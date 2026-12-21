'use strict';
// Reuse the same translated guide in Help and Welcome.
(function(root){
  const messages = {
  "el": [
    "Συντομεύσεις πληκτρολογίου",
    "Οι συντομεύσεις ισχύουν στην καρτέλα μουσικής, εκτός πεδίων εισαγωγής και διαλόγων.",
    "Παλαιότερο ιστορικό (ελληνικό πρωτότυπο)"
  ],
  "en": [
    "Keyboard shortcuts",
    "Shortcuts apply on the music tab outside input fields and dialogs.",
    "Earlier history (Greek original)"
  ],
  "fr": [
    "Raccourcis clavier",
    "Les raccourcis fonctionnent dans l’onglet musique, hors saisie et dialogue.",
    "Ancien historique (original grec)"
  ],
  "de": [
    "Tastenkürzel",
    "Die Kürzel gelten im Musikbereich außerhalb von Eingabefeldern und Dialogen.",
    "Frühere Versionshistorie (griechisches Original)"
  ],
  "es": [
    "Atajos de teclado",
    "Los atajos funcionan en la pestaña de música, fuera de campos y diálogos.",
    "Historial anterior (original griego)"
  ],
  "it": [
    "Scorciatoie da tastiera",
    "Le scorciatoie valgono nella scheda musica, fuori dai campi di input e dalle finestre di dialogo.",
    "Cronologia precedente (originale greco)"
  ],
  "pt": [
    "Atalhos de teclado",
    "Os atalhos funcionam no separador de música, fora de campos e caixas de diálogo.",
    "Histórico anterior (original grego)"
  ],
  "ru": [
    "Клавиатурные сочетания",
    "Сочетания действуют на вкладке музыки вне полей ввода и диалогов.",
    "Прежняя история версий (греческий оригинал)"
  ],
  "tr": [
    "Klavye kısayolları",
    "Kısayollar müzik sekmesinde, giriş alanları ve iletişim kutuları dışında çalışır.",
    "Önceki sürüm geçmişi (Yunanca özgün metin)"
  ],
  "pl": [
    "Skróty klawiaturowe",
    "Skróty działają na karcie muzyki poza polami tekstowymi i oknami dialogowymi.",
    "Starsza historia wersji (grecki oryginał)"
  ],
  "nl": [
    "Sneltoetsen",
    "Sneltoetsen werken op het muziektabblad buiten invoervelden en dialoogvensters.",
    "Eerdere versiegeschiedenis (Grieks origineel)"
  ],
  "sv": [
    "Tangentbordsgenvägar",
    "Genvägarna gäller på musikfliken utanför inmatningsfält och dialogrutor.",
    "Tidigare versionshistorik (grekiskt original)"
  ],
  "da": [
    "Tastaturgenveje",
    "Genvejene gælder på musikfanen uden for indtastningsfelter og dialogbokse.",
    "Tidligere versionshistorik (græsk original)"
  ],
  "no": [
    "Hurtigtaster",
    "Hurtigtastene gjelder i musikkfanen utenfor inndatafelt og dialogbokser.",
    "Tidligere versjonshistorikk (gresk original)"
  ],
  "fi": [
    "Pikanäppäimet",
    "Pikanäppäimet toimivat musiikkivälilehdellä syöttökenttien ja valintaikkunoiden ulkopuolella.",
    "Aiempi versiohistoria (kreikankielinen alkuperäisteksti)"
  ],
  "cs": [
    "Klávesové zkratky",
    "Zkratky platí na kartě hudby mimo vstupní pole a dialogy.",
    "Starší historie verzí (řecký originál)"
  ],
  "sk": [
    "Klávesové skratky",
    "Skratky platia na karte hudby mimo vstupných polí a dialógov.",
    "Staršia história verzií (grécky originál)"
  ],
  "hu": [
    "Billentyűparancsok",
    "A parancsok a zene lapon, a beviteli mezőkön és párbeszédablakokon kívül működnek.",
    "Korábbi verziótörténet (görög eredeti)"
  ],
  "ro": [
    "Comenzi rapide de la tastatură",
    "Comenzile funcționează în fila de muzică, în afara câmpurilor și dialogurilor.",
    "Istoric anterior al versiunilor (original grecesc)"
  ],
  "uk": [
    "Клавіатурні скорочення",
    "Скорочення діють на вкладці музики поза полями введення та діалогами.",
    "Попередня історія версій (грецький оригінал)"
  ]
};
  function page(dict, number, featureHint) {
    if (!Number.isInteger(number) || number < 1 || number > 8) throw new RangeError('guide page');
    const key = 'splash.p' + number;
    let intro = dict[key + '.intro'];
    const bullets = dict[key + '.l'].split('\n');
    if(number===5) { intro=dict['splash.x5p']; bullets[bullets.length-1]=dict['splash.x5l']; }
    // Since 3.1.1 the timer is no longer beside the volume control.
    if(number===6) {
      bullets[1]=dict['player.sleep'] + ' — ' + dict['player.sleepEnd'];
      if(featureHint) bullets.push(featureHint);
    }
    const extra={2:'splash.x2',3:'splash.x3',7:'splash.x7'}[number];
    if(extra) bullets.push(dict[extra]);
    return {title:dict[key+'.title'],intro,bullets};
  }
  function forLocale(dict, locale, featureHint) {
    const m=messages[locale]||messages.en;
    return {
      pages:Array.from({length:8},(_,i)=>page(dict,i+1,featureHint)),
      shortcutsTitle:m[0],shortcutsHint:m[1],archiveLabel:m[2],
      shortcuts:[dict['player.playPause'],dict['vp.seek']+' ±5 s',dict['vp.volume']+' +/−',dict['vp.mute'],dict['vp.next'],dict['vp.prev']]
    };
  }
  const api={page,forLocale};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.OpsisGuideCopy=api;
})(typeof globalThis==='object'?globalThis:this);
