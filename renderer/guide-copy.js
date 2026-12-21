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
  const helpMessages = {
  "el": [
    "Δεν ακούγεται ήχος;",
    "Έλεγξε την ένταση, τη σίγαση και την επιλεγμένη συσκευή εξόδου των Windows.",
    "Πώς εξάγω σε FLAC;",
    "Στην Εξαγωγή / Μετατροπή επίλεξε FLAC και φάκελο προορισμού και ξεκίνα την εξαγωγή.",
    "Γιατί αργεί η μετατροπή;",
    "Η επεξεργασία γίνεται τοπικά. Ο χρόνος εξαρτάται από τη διάρκεια, τη μορφή, τα εφέ και τον υπολογιστή.",
    "Πώς αλλάζω γλώσσα ή θέμα;",
    "Άνοιξε τις Ρυθμίσεις και επίλεξε γλώσσα και εμφάνιση.",
    "Τι γίνεται με τον τόνο όταν αλλάζω τέμπο;",
    "Η διατήρηση τόνου εξαρτάται από τη διαδρομή αναπαραγωγής ή εξαγωγής. Έλεγξε το αποτέλεσμα σε σύντομο δείγμα.",
    "Άδεια MIT",
    "Άδειες τρίτων",
    "Τα επίσημα κείμενα των αδειών παρατίθενται στα αγγλικά. Άνοιξε κάθε ενότητα για να τα διαβάσεις."
  ],
  "en": [
    "No sound?",
    "Check volume, mute and the selected Windows output device.",
    "How do I export FLAC?",
    "In Export / Convert, select FLAC and a destination folder, then start the export.",
    "Why is conversion slow?",
    "Processing is local. Duration, format, effects and your computer determine how long it takes.",
    "How do I change language or theme?",
    "Open Settings and select the language and appearance.",
    "What happens to pitch when I change tempo?",
    "Pitch preservation depends on the playback or export route. Check the result using a short sample.",
    "MIT license",
    "Third-party licenses",
    "The official license texts are in English. Open each section to read them."
  ],
  "fr": [
    "Pas de son ?",
    "Vérifiez le volume, la sourdine et le périphérique de sortie Windows sélectionné.",
    "Comment exporter en FLAC ?",
    "Dans Exporter / Convertir, sélectionnez FLAC et un dossier de destination, puis lancez l’export.",
    "Pourquoi la conversion est-elle lente ?",
    "Le traitement est local. La durée, le format, les effets et l’ordinateur influencent le temps nécessaire.",
    "Comment changer de langue ou de thème ?",
    "Ouvrez les paramètres et choisissez la langue et l’apparence.",
    "Que devient la hauteur quand je change le tempo ?",
    "La préservation de la hauteur dépend du mode de lecture ou d’export. Vérifiez le résultat sur un court extrait.",
    "Licence MIT",
    "Licences tierces",
    "Les textes officiels des licences sont en anglais. Ouvrez chaque section pour les lire."
  ],
  "de": [
    "Kein Ton?",
    "Prüfen Sie Lautstärke, Stummschaltung und das ausgewählte Windows-Ausgabegerät.",
    "Wie exportiere ich FLAC?",
    "Wählen Sie unter Exportieren / Konvertieren FLAC und einen Zielordner und starten Sie den Export.",
    "Warum dauert die Konvertierung so lange?",
    "Die Verarbeitung erfolgt lokal. Dauer, Format, Effekte und Rechner bestimmen die benötigte Zeit.",
    "Wie ändere ich Sprache oder Design?",
    "Öffnen Sie die Einstellungen und wählen Sie Sprache und Darstellung.",
    "Was passiert mit der Tonhöhe beim Ändern des Tempos?",
    "Die Tonhöhenerhaltung hängt vom Wiedergabe- oder Exportpfad ab. Prüfen Sie das Ergebnis mit einer kurzen Probe.",
    "MIT-Lizenz",
    "Lizenzen Dritter",
    "Die offiziellen Lizenztexte sind auf Englisch. Öffnen Sie die Abschnitte, um sie zu lesen."
  ],
  "es": [
    "¿No hay sonido?",
    "Comprueba el volumen, el silencio y el dispositivo de salida seleccionado en Windows.",
    "¿Cómo exporto FLAC?",
    "En Exportar / Convertir, selecciona FLAC y una carpeta de destino e inicia la exportación.",
    "¿Por qué tarda la conversión?",
    "El procesamiento es local. El tiempo depende de la duración, el formato, los efectos y el equipo.",
    "¿Cómo cambio el idioma o el tema?",
    "Abre Ajustes y elige el idioma y la apariencia.",
    "¿Qué ocurre con el tono al cambiar el tempo?",
    "La conservación del tono depende de la ruta de reproducción o exportación. Comprueba el resultado con una muestra breve.",
    "Licencia MIT",
    "Licencias de terceros",
    "Los textos oficiales de las licencias están en inglés. Abre cada sección para leerlos."
  ],
  "it": [
    "Nessun suono?",
    "Controlla volume, silenziamento e dispositivo di uscita Windows selezionato.",
    "Come esporto in FLAC?",
    "In Esporta / Converti seleziona FLAC e una cartella di destinazione, quindi avvia l’esportazione.",
    "Perché la conversione è lenta?",
    "L’elaborazione è locale. Il tempo dipende da durata, formato, effetti e computer.",
    "Come cambio lingua o tema?",
    "Apri le impostazioni e scegli lingua e aspetto.",
    "Cosa accade all’intonazione quando cambio il tempo?",
    "La conservazione dell’intonazione dipende dalla modalità di riproduzione o esportazione. Verifica con un breve campione.",
    "Licenza MIT",
    "Licenze di terze parti",
    "I testi ufficiali delle licenze sono in inglese. Apri ogni sezione per leggerli."
  ],
  "pt": [
    "Sem som?",
    "Verifique o volume, o silêncio e o dispositivo de saída selecionado no Windows.",
    "Como exporto FLAC?",
    "Em Exportar / Converter, selecione FLAC e uma pasta de destino e inicie a exportação.",
    "Porque demora a conversão?",
    "O processamento é local. A duração, o formato, os efeitos e o computador determinam o tempo necessário.",
    "Como altero o idioma ou tema?",
    "Abra as definições e escolha o idioma e o aspeto.",
    "O que acontece à altura tonal ao alterar o andamento?",
    "A preservação da altura tonal depende da reprodução ou exportação. Verifique o resultado com uma amostra curta.",
    "Licença MIT",
    "Licenças de terceiros",
    "Os textos oficiais das licenças estão em inglês. Abra cada secção para os ler."
  ],
  "ru": [
    "Нет звука?",
    "Проверьте громкость, отключение звука и выбранное устройство вывода Windows.",
    "Как экспортировать FLAC?",
    "В разделе экспорта и конвертации выберите FLAC и папку назначения, затем начните экспорт.",
    "Почему конвертация идёт долго?",
    "Обработка выполняется локально. Время зависит от длительности, формата, эффектов и компьютера.",
    "Как изменить язык или тему?",
    "Откройте настройки и выберите язык и оформление.",
    "Что происходит с высотой тона при изменении темпа?",
    "Сохранение высоты тона зависит от способа воспроизведения или экспорта. Проверьте результат на коротком фрагменте.",
    "Лицензия MIT",
    "Лицензии сторонних компонентов",
    "Официальные тексты лицензий приведены на английском. Откройте каждый раздел для чтения."
  ],
  "tr": [
    "Ses yok mu?",
    "Ses düzeyini, sessize alma durumunu ve seçili Windows çıkış aygıtını kontrol edin.",
    "FLAC nasıl dışa aktarılır?",
    "Dışa Aktar / Dönüştür bölümünde FLAC ve hedef klasörü seçip dışa aktarmayı başlatın.",
    "Dönüştürme neden yavaş?",
    "İşlem yereldir. Süre, biçim, efektler ve bilgisayar işlem süresini belirler.",
    "Dil veya tema nasıl değiştirilir?",
    "Ayarları açın ve dil ile görünümü seçin.",
    "Tempoyu değiştirince ses perdesi ne olur?",
    "Perdenin korunması oynatma veya dışa aktarma yoluna bağlıdır. Kısa bir örnekle sonucu kontrol edin.",
    "MIT lisansı",
    "Üçüncü taraf lisansları",
    "Resmî lisans metinleri İngilizcedir. Okumak için her bölümü açın."
  ],
  "pl": [
    "Brak dźwięku?",
    "Sprawdź głośność, wyciszenie i wybrane urządzenie wyjściowe Windows.",
    "Jak eksportować FLAC?",
    "W Eksport / Konwersja wybierz FLAC oraz folder docelowy i rozpocznij eksport.",
    "Dlaczego konwersja trwa długo?",
    "Przetwarzanie odbywa się lokalnie. Czas zależy od długości, formatu, efektów i komputera.",
    "Jak zmienić język lub motyw?",
    "Otwórz ustawienia i wybierz język oraz wygląd.",
    "Co dzieje się z wysokością dźwięku przy zmianie tempa?",
    "Zachowanie wysokości zależy od trybu odtwarzania lub eksportu. Sprawdź wynik na krótkiej próbce.",
    "Licencja MIT",
    "Licencje zewnętrzne",
    "Oficjalne teksty licencji są po angielsku. Otwórz każdą sekcję, aby je przeczytać."
  ],
  "nl": [
    "Geen geluid?",
    "Controleer het volume, dempen en het geselecteerde Windows-uitvoerapparaat.",
    "Hoe exporteer ik naar FLAC?",
    "Kies FLAC en een doelmap bij Exporteren / Converteren en start de export.",
    "Waarom duurt de conversie lang?",
    "De verwerking gebeurt lokaal. De duur, het formaat, de effecten en de computer bepalen de benodigde tijd.",
    "Hoe wijzig ik taal of thema?",
    "Open de instellingen en kies de taal en weergave.",
    "Wat gebeurt er met de toonhoogte als ik het tempo wijzig?",
    "Behoud van toonhoogte hangt af van de afspeel- of exportmethode. Controleer het resultaat met een kort fragment.",
    "MIT-licentie",
    "Licenties van derden",
    "De officiële licentieteksten zijn in het Engels. Open elke sectie om ze te lezen."
  ],
  "sv": [
    "Inget ljud?",
    "Kontrollera volym, ljudavstängning och vald utgångsenhet i Windows.",
    "Hur exporterar jag FLAC?",
    "Välj FLAC och målmapp under Exportera / Konvertera och starta exporten.",
    "Varför tar konverteringen lång tid?",
    "Bearbetningen sker lokalt. Längd, format, effekter och dator avgör tiden.",
    "Hur byter jag språk eller tema?",
    "Öppna inställningarna och välj språk och utseende.",
    "Vad händer med tonhöjden när jag ändrar tempot?",
    "Bevarad tonhöjd beror på uppspelnings- eller exportmetoden. Kontrollera resultatet med ett kort prov.",
    "MIT-licens",
    "Licenser från tredje part",
    "De officiella licenstexterna är på engelska. Öppna varje avsnitt för att läsa dem."
  ],
  "da": [
    "Ingen lyd?",
    "Kontrollér lydstyrke, lydløs tilstand og den valgte Windows-udgangsenhed.",
    "Hvordan eksporterer jeg FLAC?",
    "Vælg FLAC og en målmappe under Eksportér / Konvertér, og start eksporten.",
    "Hvorfor tager konverteringen lang tid?",
    "Behandlingen sker lokalt. Varighed, format, effekter og computer bestemmer tiden.",
    "Hvordan ændrer jeg sprog eller tema?",
    "Åbn indstillingerne, og vælg sprog og udseende.",
    "Hvad sker der med tonehøjden, når tempoet ændres?",
    "Bevarelse af tonehøjde afhænger af afspilnings- eller eksportmetoden. Kontrollér resultatet med en kort prøve.",
    "MIT-licens",
    "Tredjepartslicenser",
    "De officielle licenstekster er på engelsk. Åbn hvert afsnit for at læse dem."
  ],
  "no": [
    "Ingen lyd?",
    "Kontroller volum, demping og valgt Windows-utdataenhet.",
    "Hvordan eksporterer jeg FLAC?",
    "Velg FLAC og en målmappe under Eksporter / Konverter, og start eksporten.",
    "Hvorfor tar konverteringen lang tid?",
    "Behandlingen skjer lokalt. Varighet, format, effekter og datamaskin bestemmer tiden.",
    "Hvordan endrer jeg språk eller tema?",
    "Åpne innstillingene og velg språk og utseende.",
    "Hva skjer med tonehøyden når tempoet endres?",
    "Bevaring av tonehøyde avhenger av avspillings- eller eksportmetoden. Kontroller resultatet med en kort prøve.",
    "MIT-lisens",
    "Tredjepartslisenser",
    "De offisielle lisenstekstene er på engelsk. Åpne hver del for å lese dem."
  ],
  "fi": [
    "Ei ääntä?",
    "Tarkista äänenvoimakkuus, mykistys ja valittu Windowsin äänentoistolaite.",
    "Miten vien FLAC-muodossa?",
    "Valitse Vienti / Muunnos -kohdassa FLAC ja kohdekansio ja aloita vienti.",
    "Miksi muunnos kestää kauan?",
    "Käsittely tehdään paikallisesti. Kesto, muoto, tehosteet ja tietokone määräävät käsittelyajan.",
    "Miten vaihdan kieltä tai teemaa?",
    "Avaa asetukset ja valitse kieli ja ulkoasu.",
    "Mitä sävelkorkeudelle tapahtuu, kun tempo muuttuu?",
    "Sävelkorkeuden säilyminen riippuu toisto- tai vientitavasta. Tarkista tulos lyhyellä näytteellä.",
    "MIT-lisenssi",
    "Kolmannen osapuolen lisenssit",
    "Viralliset lisenssitekstit ovat englanniksi. Avaa kukin osio lukeaksesi ne."
  ],
  "cs": [
    "Žádný zvuk?",
    "Zkontrolujte hlasitost, ztlumení a vybrané výstupní zařízení Windows.",
    "Jak exportuji FLAC?",
    "V části Export / Převod vyberte FLAC a cílovou složku a spusťte export.",
    "Proč převod trvá dlouho?",
    "Zpracování probíhá místně. Čas závisí na délce, formátu, efektech a počítači.",
    "Jak změním jazyk nebo motiv?",
    "Otevřete nastavení a vyberte jazyk a vzhled.",
    "Co se stane s výškou tónu při změně tempa?",
    "Zachování výšky tónu závisí na způsobu přehrávání či exportu. Ověřte výsledek na krátké ukázce.",
    "Licence MIT",
    "Licence třetích stran",
    "Oficiální texty licencí jsou v angličtině. Otevřete jednotlivé části a přečtěte si je."
  ],
  "sk": [
    "Žiadny zvuk?",
    "Skontrolujte hlasitosť, stlmenie a vybrané výstupné zariadenie Windows.",
    "Ako exportujem FLAC?",
    "V časti Export / Konverzia vyberte FLAC a cieľový priečinok a spustite export.",
    "Prečo konverzia trvá dlho?",
    "Spracovanie prebieha lokálne. Čas závisí od dĺžky, formátu, efektov a počítača.",
    "Ako zmením jazyk alebo motív?",
    "Otvorte nastavenia a vyberte jazyk a vzhľad.",
    "Čo sa stane s výškou tónu pri zmene tempa?",
    "Zachovanie výšky tónu závisí od spôsobu prehrávania alebo exportu. Overte výsledok na krátkej ukážke.",
    "Licencia MIT",
    "Licencie tretích strán",
    "Oficiálne texty licencií sú v angličtine. Otvorte jednotlivé časti a prečítajte si ich."
  ],
  "hu": [
    "Nincs hang?",
    "Ellenőrizze a hangerőt, a némítást és a kiválasztott Windows-kimeneti eszközt.",
    "Hogyan exportálhatok FLAC formátumba?",
    "Az Exportálás / Konvertálás részen válassza a FLAC formátumot és a célmappát, majd indítsa az exportálást.",
    "Miért tart sokáig a konvertálás?",
    "A feldolgozás helyben történik. Az időt a hossz, a formátum, az effektek és a számítógép határozza meg.",
    "Hogyan módosíthatom a nyelvet vagy a témát?",
    "Nyissa meg a beállításokat, és válassza ki a nyelvet és a megjelenést.",
    "Mi történik a hangmagassággal tempóváltáskor?",
    "A hangmagasság megőrzése a lejátszás vagy exportálás módjától függ. Ellenőrizze rövid mintán.",
    "MIT-licenc",
    "Harmadik felek licencei",
    "A hivatalos licencszövegek angolul olvashatók. Nyissa meg az egyes részeket."
  ],
  "ro": [
    "Nu se aude sunetul?",
    "Verifică volumul, dezactivarea sunetului și dispozitivul de ieșire ales în Windows.",
    "Cum export în FLAC?",
    "În Export / Conversie selectează FLAC și un dosar de destinație, apoi pornește exportul.",
    "De ce durează conversia?",
    "Procesarea este locală. Durata, formatul, efectele și calculatorul determină timpul necesar.",
    "Cum schimb limba sau tema?",
    "Deschide setările și selectează limba și aspectul.",
    "Ce se întâmplă cu înălțimea sunetului când schimb tempoul?",
    "Păstrarea înălțimii depinde de modul de redare sau export. Verifică rezultatul pe un fragment scurt.",
    "Licență MIT",
    "Licențe ale terților",
    "Textele oficiale ale licențelor sunt în engleză. Deschide fiecare secțiune pentru a le citi."
  ],
  "uk": [
    "Немає звуку?",
    "Перевірте гучність, вимкнення звуку й вибраний пристрій виведення Windows.",
    "Як експортувати FLAC?",
    "У розділі експорту й конвертації виберіть FLAC і папку призначення, потім почніть експорт.",
    "Чому конвертація триває довго?",
    "Обробка відбувається локально. Час залежить від тривалості, формату, ефектів і комп’ютера.",
    "Як змінити мову або тему?",
    "Відкрийте налаштування й виберіть мову та вигляд.",
    "Що відбувається з висотою тону при зміні темпу?",
    "Збереження висоти тону залежить від способу відтворення або експорту. Перевірте результат на короткому фрагменті.",
    "Ліцензія MIT",
    "Ліцензії сторонніх компонентів",
    "Офіційні тексти ліцензій наведено англійською. Відкрийте кожен розділ для читання."
  ]
};
  function helpCopy(locale) {
    const m=helpMessages[locale]||helpMessages.en;
    return {faq:Array.from({length:5},(_,i)=>({question:m[i*2],answer:m[i*2+1]})),license:{title:m[10],thirdParty:m[11],originalNote:m[12]}};
  }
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
  const api={page,forLocale,helpCopy};
  if(typeof module==='object'&&module.exports)module.exports=api;else root.OpsisGuideCopy=api;
})(typeof globalThis==='object'?globalThis:this);
