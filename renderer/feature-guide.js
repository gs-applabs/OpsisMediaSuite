'use strict';
// Shared feature map: navigation only; never executes a media operation.
(function(root){
const entries=[["player","btnTogglePlaylist","Λίστα και οργάνωση μουσικής","Playlist and music organisation","Άνοιξε τη λίστα για προσθήκη, αφαίρεση και συμπλήρωση στοιχείων.","Open the playlist to add, remove and complete track information."],["player","metadataAuto","Μαζική συμπλήρωση metadata","Batch metadata completion","MP3/FLAC και συμβατές διατάξεις WAV/M4A/OGG/OPUS: έλεγξε τις προτάσεις πριν την εγγραφή.","MP3/FLAC and supported WAV/M4A/OGG/OPUS layouts: review filename suggestions before writing."],["player","metadataManual","Χειροκίνητα metadata","Manual metadata","Συμπλήρωσε κενά πεδία, χωρίς αντικατάσταση υπαρχόντων. Δημιουργείται αντίγραφο.","Fill missing fields without replacing existing tags. A backup is created."],["player","metadataOnline","Αναζήτηση MusicBrainz","MusicBrainz lookup","Απαιτεί σύνδεση και συγκατάθεση. Επίλεξε τη σωστή έκδοση πριν την εγγραφή.","Requires internet and consent. Choose the correct release before writing."],["player","metadataFingerprint","Ακουστικό αποτύπωμα (πειραματικό)","Acoustic fingerprint (experimental)","Απαιτεί συμβατό FFmpeg και ρυθμισμένο κλειδί AcoustID. Δεν ανεβαίνει ο ήχος.","Requires compatible FFmpeg and a configured AcoustID key. Audio is not uploaded."],["player","playlistFolder","Εισαγωγή φακέλου μουσικής","Import music folder","Επίλεξε τοπικό φάκελο. Προσθέτει έως 2000 αρχεία χωρίς διπλότυπες διαδρομές ή αυτόματη αναπαραγωγή. Ακύρωσε τη σάρωση πριν από την εισαγωγή.","Choose a local folder. Adds up to 2000 files without duplicate paths or autoplay. Cancel the scan before importing."],["player","playlistDuplicates","Έλεγχος διπλών διαδρομών","Duplicate path review","Εμφανίζει κομμάτια με ίδια διαδρομή. Δεν διαγράφει αρχεία ή εγγραφές.","Show tracks with the same path. Does not delete files or entries."],["player","playlistSearch","Αναζήτηση στη λίστα μουσικής","Music playlist search","Φίλτρο τίτλου, καλλιτέχνη, άλμπουμ και ονόματος αρχείου, χωρίς αλλαγή της σειράς ή της λίστας.","Filter title, artist, album and filename without changing the queue or playback order."],["player","metadataCover","Προσθήκη τοπικού εξωφύλλου","Add local cover art","JPEG/PNG μόνο αν λείπει εικόνα. MP3/FLAC και συμβατές διατάξεις WAV/M4A/OGG/OPUS, με όριο μίας σελίδας Ogg. Διατηρείται αντίγραφο.","JPEG/PNG only if missing. MP3/FLAC and supported WAV/M4A/OGG/OPUS layouts; Ogg single-page metadata size limit. Backup retained."],["player","metadataInferDisplay","Προτάσεις τίτλων χωρίς εγγραφή","Display-only title suggestions","Προαιρετική αποθηκευμένη ρύθμιση: προτάσεις από ονόματα, χωρίς αλλαγή αρχείου.","Optional remembered preference: filename suggestions without file changes."],["player","btnVisPicker","Οπτικοποιήσεις μουσικής","Music visualizations","Επίλεξε απεικόνιση του ήχου που παίζει.","Choose a visualization for the playing audio."],["player","btnSleep","Χρονοδιακόπτης ύπνου","Sleep timer","Όρισε πότε θα σταματήσει η αναπαραγωγή.","Choose when playback should stop."],["enhance","swMasterEnable","Ενίσχυση, ισοσταθμιστής και εφέ","Enhancer, equalizer and effects","Ο γενικός διακόπτης παρακάμπτει τα εφέ χωρίς να σβήνει τις ρυθμίσεις.","The master switch bypasses effects without deleting settings."],["enhance","fxSoundNotice","Συνύπαρξη DSP / FxSound","DSP / FxSound coexistence","Οι επιλογές δρομολόγησης εμφανίζονται όταν ο μηχανισμός τις διαθέτει. Απόφυγε διπλή επεξεργασία.","Routing options appear when available. Avoid double processing."],["enhance","btnExportApo","Εξαγωγή Equalizer APO","Equalizer APO export","Εξαγωγή ρυθμίσεων ισοσταθμιστή για συμβατό εξωτερικό εργαλείο.","Export equalizer settings for a compatible external tool."],["converter",null,"Μετατροπή ήχου και βίντεο","Audio and video conversion","Επίλεξε μορφή, ποιότητα, προορισμό και ουρά. Ορισμένες μορφές απαιτούν FFmpeg.","Choose format, quality, destination and queue. Some formats require FFmpeg."],["video","vpChapters","Κεφάλαια MKV","MKV chapters","Ανάγνωση κεφαλαίων εγκεκριμένου MKV κατόπιν επιλογής.","Read chapters from an approved MKV on demand."],["player","vpPasteUrl","URL από πρόχειρο","Paste URL","Επιβεβαίωση πριν από άνοιγμα HTTP(S).","Confirm before opening HTTP(S)."],["video","vpCopyFrame","Αντιγραφή καρέ","Copy frame","Αντιγραφή αποκωδικοποιημένου καρέ Chromium στο πρόχειρο.","Copy a decoded Chromium frame to the clipboard."],["video","vpViewMode","Προβολή και zoom","View and zoom","Προσαρμογή, περικοπή, τέντωμα και zoom για Chromium.","Fit, crop, stretch and zoom for Chromium."],["video","vpPip","Εικόνα μέσα σε εικόνα","Picture-in-picture","Μικρό παράθυρο όπου υποστηρίζεται από Chromium.","Small floating window when Chromium supports it."],["video","vpReveal","Εμφάνιση αρχείου και αντιγραφή","Reveal and copy path","Για εγκεκριμένο τοπικό αρχείο, χωρίς νέα πρόσβαση.","For approved local files without new access."],["video","vpExportM3u","Εξαγωγή λίστας M3U","Export M3U playlist","Αποθηκεύει τις διαδρομές και URL σε νέο αρχείο UTF-8.","Save paths and URLs to a new UTF-8 file."],["video","vpSort","Ταξινόμηση και μετακίνηση λίστας","Sort and reorder playlist","Ταξινόμηση τίτλων ή μετακίνηση ενεργού στοιχείου χωρίς επανεκκίνηση.","Sort titles or move the active entry without restarting playback."],["video","vpGoTime","Μετάβαση σε χρόνο","Go to time","Εισάγετε δευτερόλεπτα ή χρόνο M:SS/H:MM:SS σε ενεργό αρχείο.","Enter seconds or M:SS/H:MM:SS for active seekable media."],["video","vpPlaybackStats","Στατιστικά αναπαραγωγής","Playback statistics","Προβολή διαθέσιμων μετρητών καρέ Chromium κατόπιν επιλογής.","Inspect available Chromium frame counters on demand."],["video","vpSubPreferredLanguage","Προτιμώμενη γλώσσα τοπικών υποτίτλων","Preferred sidecar language","Ορίζει προτεραιότητα στο επόμενο άνοιγμα, ανεξάρτητα από την online αναζήτηση.","Sets next-open priority independently of online search."],["video","vpGPlay","Έλεγχοι βίντεο","Video playback controls","Ταχύτητα, επανάληψη, καρέ και A–B στην ομάδα Αναπαραγωγή.","Speed, repeat, frame stepping and A–B in Playback."],["video","vpSubTrack","Ενσωματωμένοι και εξωτερικοί υπότιτλοι","Embedded and external subtitles","Επίλεξε διαθέσιμο κομμάτι ή φόρτωσε υπότιτλο. Η υποστήριξη εξαρτάται από τον player.","Select an available track or load a subtitle. Support depends on the player."],["video","vpSubOnlineToggle","Αναζήτηση και λήψη υποτίτλων","Subtitle search and download","Άνοιξε την online ομάδα και ρύθμισε πάροχο/διαπιστευτήρια όταν απαιτούνται.","Open the online group and configure provider credentials when required."],["video","vpSubAudit","Έλεγχος και μαζική αναζήτηση υποτίτλων","Subtitle audit and batch search","Έλεγξε λίστα βίντεο, ελλείψεις και αποτελέσματα πριν την αποθήκευση.","Audit video lists, missing subtitles and results before saving."],["video","vpSubAutoSync","Συγχρονισμός και διόρθωση υποτίτλων","Subtitle sync and editing","Δοκίμασε καθυστέρηση, σημεία αναφοράς ή αυτόματο συγχρονισμό. Επιβεβαίωσε το αποτέλεσμα.","Try delay, anchors or auto-sync. Verify the result."],["video","vpCodecs","Codec packs και συμβατότητα","Codec packs and compatibility","Δες τι έχει εντοπιστεί στα Windows. Η εγκατάσταση codec δεν εγγυάται συμβατή αναπαραγωγή.","Inspect detected Windows codecs. Installation alone does not guarantee playback."],["video","vpGpuDiagnostics","GPU και πόροι","GPU and resource diagnostics","Έλεγξε διαθέσιμες δυνατότητες και διαγνωστικά. Μην αλλάζεις ρυθμίσεις χωρίς λόγο.","Inspect capabilities and diagnostics. Change settings only when necessary."],["video","vpNative","Εναλλακτικός native player","Alternative native player","Εξαρτάται από διαθέσιμο backend· οι πειραματικές διαδρομές δεν είναι εγγυημένες.","Depends on the available backend; experimental routes are not guaranteed."],["photo","phLook","Δημιουργικά φίλτρα φωτογραφίας","Creative photo filters","Επίλεξε εμφάνιση, ένταση και εφαρμογή. Χρησιμοποίησε πριν/μετά και αναίρεση.","Choose look, strength and apply. Use before/after and undo."],["photo","phCancelExport","Ακύρωση εξαγωγής φωτογραφίας","Cancel photo export","Σταματά την επεξεργασία πριν από την επιλογή αρχείου εξαγωγής. Δεν αλλάζει το πρωτότυπο.","Cancel processing before the save dialog. The original remains unchanged."],["photo","phSave","Εξαγωγή φωτογραφίας","Photo export","Επίλεξε μορφή, ποιότητα και διαστάσεις. Αποθήκευσε νέο αρχείο.","Choose format, quality and dimensions. Save a new file."],["settings","depsPanel","Πρόσθετα και FFmpeg","Dependencies and FFmpeg","Έλεγξε διαθεσιμότητα και εγκατάστησε μόνο μετά από επιβεβαίωση.","Check availability and install only after confirmation."],["settings","btnBackupExport","Αντίγραφα ρυθμίσεων","Settings backup","Εξαγωγή και επαναφορά ρυθμίσεων και λίστας.","Export and restore settings and playlist."],["settings","btnShowTutorial","Οδηγός και ιστορικό","Welcome guide and history","Ξανάνοιξε τον οδηγό, τη Βοήθεια ή την οικογένεια Opsis.","Reopen the guide, Help or the Opsis family."],["settings","swNotifyUpdates","Ενημερώσεις εφαρμογής","Application updates","Έλεγχος για νέες εκδόσεις, χωρίς αυτόματη εγκατάσταση.","Check for releases without automatic installation."],["player","btnUrl","Κοινή ροή από URL","Open media URL","Άνοιξε συμβατή άμεση διεύθυνση HTTP(S) μουσικής ή βίντεο.","Open a compatible direct HTTP(S) music or video URL."],["player","btnMic","Μικρόφωνο","Microphone","Επίλεξε μικρόφωνο για ζωντανή επεξεργασία με άδεια πρόσβασης.","Use a microphone for live processing with permission."],["player","crossfade","Ομαλή μετάβαση","Crossfade","Άνοιξε τη λίστα και όρισε χρόνο μετάβασης μεταξύ κομματιών.","Open the playlist and set transition duration."],["enhance","eqRack","Ισοσταθμιστής 10 ζωνών","10-band equalizer","Ρύθμισε επιμέρους συχνότητες· χρησιμοποίησε προεπιλογές ή επαναφορά.","Adjust individual frequencies; use presets or reset."],["enhance","btnSavePreset","Προσωπικές προεπιλογές","Custom presets","Αποθήκευσε τις τρέχουσες ρυθμίσεις ως προεπιλογή.","Save current settings as a preset."],["enhance","swNormalize","Κανονικοποίηση LUFS","LUFS normalization","Εξισορρόπησε την αντιληπτή ένταση· η ζωντανή ανάλυση περιορίζεται σε τοπικά αρχεία έως 32 MiB και 10 λεπτά.","Balance perceived loudness between tracks; live analysis is limited to local files up to 32 MiB and 10 minutes."],["enhance","fxPresence","Παρουσία και ισορροπία ήχου","Presence and balance","Ρύθμισε παρουσία και ισορροπία καναλιών.","Adjust presence and channel balance."],["enhance","swCompressor","Συμπιεστής, αντήχηση, αρμονικές","Compressor, reverb, exciter","Ενεργοποίησε κάθε εφέ χωριστά και ρύθμισε την έντασή του.","Enable each effect separately and set its amount."],["enhance","tempo","Ταχύτητα και τονικό ύψος","Tempo and pitch","Ρύθμισε το τέμπο και την επιλογή διατήρησης τονικού ύψους.","Adjust tempo and pitch preservation."],["enhance","audioEndpointInventory","Συσκευές εξόδου ήχου Windows","Windows audio endpoints","Προβάλλει την απογραφή συσκευών όπου υποστηρίζεται.","Displays device inventory where supported."],["converter","convFormat","Μορφή και ποιότητα ήχου","Audio format and quality","Επίλεξε μορφή, bitrate ή βάθος, ρυθμό δειγματοληψίας και κανάλια.","Choose format, bitrate or depth, sample rate and channels."],["converter","convFromPlaylist","Μετατροπή από playlist","Convert playlist tracks","Πρόσθεσε κομμάτια της μουσικής λίστας στην ουρά.","Add music playlist tracks to the conversion queue."],["converter","convTrimStart","Περικοπή και επιλογή χρονικού τμήματος","Audio trimming","Όρισε αρχή και τέλος του επιθυμητού τμήματος.","Set start and end of the desired segment."],["converter","convNorm","Κανονικοποίηση και ενσωμάτωση εφέ","Normalize and apply effects","Επίλεξε κανονικοποίηση ή εφέ στην εξαγωγή· το πρωτότυπο μένει άθικτο.","Select normalization or effects for export; the original is preserved."],["converter","convOut","Προορισμός αρχείων ήχου","Audio output location","Επίλεξε φάκελο και κατάληξη ονόματος. Η εφαρμογή αποφεύγει αντικατάσταση.","Choose folder and filename suffix. Existing outputs are not overwritten."],["converter","vidPresets","Προεπιλογές μετατροπής βίντεο","Video conversion presets","Επίλεξε προεπιλογή για συσκευή, web, αρχειοθέτηση, GIF ή ήχο.","Choose a device, web, archive, GIF or audio preset."],["converter","vidOperation","Εξαγωγή καρέ και remux","Frame exports and remux","Επίλεξε MKV χωρίς επανακωδικοποίηση, poster PNG, φύλλο καρέ ή ακολουθία PNG. Η κοπή remux εξαρτάται από τα καρέ-κλειδιά.","Choose MKV stream copy, poster PNG, contact sheet or PNG sequence. Remux trimming is keyframe-based."],["converter","vidGamma","Φίλτρα μετατροπής βίντεο","Video conversion filters","Ρύθμισε gamma, όξυνση ή αποπλέξη στην κανονική κωδικοποίηση βίντεο.","Adjust gamma, sharpening or deinterlacing for normal video encoding."],["converter","vidCodec","Κωδικοποιητής και ανάλυση βίντεο","Video codec and resolution","Επίλεξε διαθέσιμο codec, ανάλυση, FPS, ποιότητα και ταχύτητα.","Choose available codec, resolution, FPS, quality and speed."],["converter","vidSubtitle","Ενσωμάτωση υποτίτλων στην εξαγωγή","Export subtitles","Επίλεξε ενσωμάτωση ή μόνιμη αποτύπωση σε συμβατή μορφή.","Choose embedding or burn-in in a compatible format."],["converter","vidAudioCodec","Κομμάτια ήχου βίντεο","Video audio tracks","Επίλεξε κομμάτι, κωδικοποιητή ή αφαίρεση ήχου.","Choose audio track, codec or removal."],["converter","vidOut","Φάκελος εξαγωγής βίντεο","Video output location","Επίλεξε φάκελο και έλεγξε την εκτίμηση μεγέθους πριν τη μετατροπή.","Choose a folder and review estimated size before conversion."],["player","vpImportM3u","Εισαγωγή λίστας M3U","M3U playlist import","Εισήγαγε συμβατές τοπικές και δικτυακές πηγές.","Import supported local and network sources."],["player","vpSavePl","Αποθήκευση μικτών λιστών","Saved mixed playlists","Αποθήκευσε, φόρτωσε ή διέγραψε αποθηκευμένες λίστες.","Save, load or remove saved playlists."],["video","vpBookmark","Σελιδοδείκτες βίντεο","Video bookmarks","Αποθήκευσε θέση σε βίντεο για γρήγορη επιστροφή.","Save a video position for quick return."],["video","vpGPic","Ρυθμίσεις εικόνας βίντεο","Video picture settings","Φωτεινότητα, αντίθεση, κορεσμός, περιστροφή και αναστροφή.","Brightness, contrast, saturation, rotation and flip."],["video","vpFx","Εφέ ενισχυτή στο βίντεο","Enhancer effects on video","Ενεργοποίησε τα συμβατά εφέ του ενισχυτή στην αναπαραγωγή βίντεο.","Enable compatible enhancer effects in video playback."],["video","vpSubEmbeddedList","Εξαγωγή ενσωματωμένου υποτίτλου","Embedded subtitle extraction","Εντόπισε διαθέσιμα κομμάτια και εξήγαγε υποστηριζόμενο κείμενο.","Inspect available tracks and extract supported text."],["video","vpSubEditor","Επεξεργαστής υποτίτλων","Subtitle editor","Διόρθωσε κείμενο ή χρονισμό και έλεγξε πριν από αποθήκευση.","Edit text or timing and review before saving."],["video","vpSubImportBeside","Εισαγωγή αρχείου ή αρχείου RAR υποτίτλων","Subtitle file or RAR import","Χρησιμοποίησε την εισαγωγή δίπλα στο βίντεο· RAR απαιτεί συμβατό 7-Zip όπου χρειάζεται.","Import beside the video; RAR requires compatible 7-Zip where needed."],["video","vpResourceDiagnostics","Διαγνωστικά CPU και RAM","CPU and RAM diagnostics","Έλεγξε στιγμιότυπο χρήσης πόρων.","Inspect a resource-use snapshot."],["photo","phAuto","Αυτόματη βελτίωση φωτογραφίας","Automatic photo enhancement","Δοκίμασε αυτόματη βελτίωση και σύγκρινε με το πρωτότυπο.","Try automatic enhancement and compare with the original."],["photo","phSliders","Επεξεργασία χρώματος και λεπτομέρειας","Color and detail editing","Ρύθμισε έκθεση, αντίθεση, χρώμα, οξύτητα και θόρυβο.","Adjust exposure, contrast, color, sharpness and noise."],["photo","phCrop","Περικοπή και γεωμετρία","Crop and geometry","Επίλεξε περικοπή, περιστροφή ή αναστροφή.","Choose crop, rotation or flip."],["photo","phHistMode","Ιστόγραμμα και υπερέκθεση","Histogram and clipping","Έλεγξε την κατανομή φωτεινότητας και τις κομμένες περιοχές.","Inspect brightness distribution and clipped areas."],["photo","phUndo","Αναίρεση και επαναφορά","Undo and reset","Χρησιμοποίησε αναίρεση, επανάληψη ή επαναφορά.","Use undo, redo or reset."],["settings","langTrack","Γλώσσα εφαρμογής","Application language","Επίλεξε ανάμεσα στις διαθέσιμες γλώσσες.","Choose from the available languages."],["settings","skinGrid","Θέματα εμφάνισης","Appearance themes","Επίλεξε θέμα, διάταξη, στυλ κουμπιών και χρώμα έμφασης.","Choose theme, layout, button style and accent color."],["settings","bgGrid","Κινούμενα φόντα","Animated backgrounds","Επίλεξε φόντο, απόχρωση ή απενεργοποίηση.","Choose background, hue or disable it."],["settings","swAutostart","Εκκίνηση με Windows","Windows startup","Επίλεξε αν η εφαρμογή θα ξεκινά με τα Windows.","Choose whether the app starts with Windows."],["settings","swTrackNotif","Ειδοποιήσεις τραγουδιού","Track notifications","Επίλεξε αν θα εμφανίζεται ειδοποίηση κατά την αλλαγή κομματιού.","Choose whether to show notifications on track changes."],["settings","btnOpenHelp","Βοήθεια και ιστορικό εκδόσεων","Help and version history","Άνοιξε οδηγίες, ιστορικό και άδειες.","Open instructions, version history and licenses."],["settings","btnOpenFamily","Οικογένεια OPSIS","OPSIS family","Δες τις συμβατές εφαρμογές της οικογένειας.","View the compatible family applications."],["player","btnTestTone","Δοκιμαστικός τόνος","Test tone","Έλεγξε τον ήχο με συνθετικό τόνο.","Check sound with a synthetic tone."],["player","mixedQueueMode","Τυχαία σειρά και επανάληψη","Shuffle and repeat","Ρύθμισε τη σειρά και την επανάληψη.","Set playback order and repeat."],["player","mixedVolume","Ένταση και σίγαση","Volume and mute","Ρύθμισε την ένταση της ενεργής πηγής.","Adjust active media volume."],["enhance","bassBoost","Μπάσα, 3D και ενίσχυση έντασης","Bass, surround and boost","Ρύθμισε τα τρία εφέ με προσοχή στην ένταση.","Adjust the three effects while monitoring volume."],["enhance","btnResetFx","Επαναφορά εφέ","Reset effects","Επαναφέρει τις ρυθμίσεις ενισχυτή.","Reset enhancer settings."],["enhance","experimentalWorklet","Πειραματικός AudioWorklet DSP","Experimental AudioWorklet DSP","Εμφανίζεται μόνο όταν η διαδρομή διατίθεται.","Visible only when the experimental route is available."],["converter","convNativeDsp","Πειραματική εξαγωγή native DSP","Experimental native DSP export","Απαιτεί συμβατό adapter· ισχύουν όρια μορφής και διάρκειας.","Requires compatible adapter; format and duration limits apply."],["converter","convStart","Ουρά μετατροπής ήχου","Audio conversion queue","Έλεγξε επιλογές πριν την έναρξη και χρησιμοποίησε ακύρωση αν χρειάζεται.","Review settings before starting; cancel if necessary."],["converter","vidStart","Ουρά μετατροπής βίντεο","Video conversion queue","Ελέγχεις πρόοδο και ακυρώνεις από την ίδια καρτέλα.","Monitor progress and cancel from the same tab."],["video","vpOpen","Κοινό άνοιγμα μουσικής και βίντεο","Open music and video files","Επίλεξε τοπικά αρχεία μουσικής και βίντεο από τον κοινό επιλογέα.","Choose local music and video files with the shared picker."],["video","vpSnap","Στιγμιότυπο βίντεο","Video snapshot","Αποθήκευσε στιγμιότυπο όταν το backend το επιτρέπει.","Save a snapshot when supported by the backend."],["video","vpSubBatchStart","Μαζική επεξεργασία υποτίτλων","Subtitle batch processing","Επίλεξε αρχεία και έλεγξε αποτελέσματα πριν την αποθήκευση.","Select files and review results before saving."],["video","vpSubSaveSrt","Αποθήκευση SRT και VTT","Save SRT and VTT","Αποθήκευσε συγχρονισμένο αντίγραφο με νέο όνομα.","Save a synchronized copy under a new name."],["video","vpSubSize","Μέγεθος και χρώμα υποτίτλων","Subtitle size and color","Ρύθμισε εμφάνιση όταν υποστηρίζεται.","Adjust appearance when supported."],["video","vpNativeDecode","Επιλογή αποκωδικοποίησης","Decoder selection","Επίλεξε λειτουργία LibVLC όπου διατίθεται.","Choose LibVLC mode when available."],["video","vpAudioDelay","Συγχρονισμός ήχου και εικόνας","Audio/video synchronization","Ρύθμισε καθυστέρηση σε ενεργή συνεδρία LibVLC και μηδένισε αν χρειάζεται.","Set audio delay in an active LibVLC session and reset as needed."],["video","vpNativeAudioTrack","Επιλογή ηχητικής ροής","Audio track selection","Επίλεξε πραγματική ροή σε ενεργό LibVLC.","Choose a real audio track in an active LibVLC session."],["photo","phOpen","Άνοιγμα φωτογραφίας","Open photo","Επίλεξε αρχείο για επεξεργασία.","Select a file for editing."],["photo","phResize","Αλλαγή διαστάσεων εξαγωγής","Export dimensions","Επίλεξε διαστάσεις πριν την εξαγωγή.","Choose output dimensions before export."],["settings","layoutSeg","Διάταξη παραθύρου","Window layout","Επίλεξε προεπιλεγμένη ή κλασική διάταξη.","Choose default or classic layout."],["settings","btnStyleSeg","Στυλ κουμπιών","Button style","Επίλεξε την εμφάνιση των κουμπιών αναπαραγωγής.","Choose playback button appearance."],["settings","accentColorPicker","Χρώμα έμφασης","Accent color","Προσάρμοσε το χρώμα ή επανάφερε το θέμα.","Customize the accent or reset the theme."],["settings","hueModeSeg","Απόχρωση κινούμενου φόντου","Animated background hue","Επίλεξε αυτόματη ή χειροκίνητη απόχρωση.","Choose automatic or manual hue."],["settings","btnBackupImport","Επαναφορά ρυθμίσεων","Restore settings","Επίλεξε αντίγραφο ρυθμίσεων. Η εφαρμογή επαναφορτώνεται.","Select a settings backup. The app reloads."]];
entries.push(["photo","phCloseMedia","Κλείσιμο φωτογραφίας","Close photo","Αποδεσμεύει την εικόνα μετά από επιβεβαίωση. Δεν διαγράφει το αρχείο.","Release the image after confirmation. The original file is not deleted."],["video","vpCloseMedia","Κλείσιμο βίντεο","Close video","Αποδεσμεύει το βίντεο χωρίς εκκαθάριση της λίστας.","Release video resources without clearing the playlist."]);
entries.push(['video','vpABExport','Μεταφορά A–B','A–B transfer','Προετοίμασε κοπή MKV σε καρέ-κλειδί χωρίς εκκίνηση μετατροπής.','Prepare a keyframe-based MKV cut without starting conversion.'],['video','vpSleepVideo','Χρονοδιακόπτης βίντεο','Video sleep timer','Κλείνει μόνο το βίντεο, όχι την εφαρμογή ή τις μετατροπές.','Close video only, not the application or conversion jobs.']);
entries.push(['video','vpReconnect','Επανασύνδεση ροής','Stream reconnect','Προαιρετικά έως 3 προσπάθειες HTTP(S) μετά από σφάλμα.','Optional HTTP(S) retry after error, at most three attempts.']);
entries.push(['converter','vidOnlineAnalyze','Αναγνώριση online πολυμέσων','Online media identification','Αναγνώριση URL και playlist τοπικά, χωρίς λήψη.','Identify URL and playlist locally, without downloads.']);
entries.push(["converter","vidOnlineDownload","Λήψη άμεσου αρχείου HTTPS","Direct HTTPS media download","Μόνο επιτρεπόμενο άμεσο αρχείο, επιλογή φακέλου και επιβεβαίωση. Δεν ξεκινά αυτόματα μετατροπή.","Authorized direct file only; confirm and choose a folder. Conversion does not auto-start."],["converter","vidYoutubePreview","Προεπισκόπηση YouTube","YouTube metadata preview","Δημόσια στοιχεία και λίστες με προσωρινό API key· όχι λήψη ήχου/βίντεο.","Public metadata and playlists with a temporary API key; no media extraction."],["converter","vidSpotifyPreview","Προεπισκόπηση Spotify","Spotify metadata preview","Προσωρινό access token, πρόσβαση ανά δικαιώματα· όχι λήψη προστατευμένου ήχου.","Temporary access token and permitted access; no protected audio download."],["converter","vidOtherPreview","Προεπισκόπηση Vimeo, Dailymotion, SoundCloud","Vimeo, Dailymotion, SoundCloud preview","Δημόσια μεταδεδομένα· συλλογές SoundCloud μόνο ως σύνοψη.","Public metadata; SoundCloud collections are summary only."],["converter","vidYoutubeMatch","Αντιστοίχιση τοπικού αρχείου","Match a local file","Αντιστοίχισε επιλεγμένο στοιχείο με αρχείο που επιτρέπεται να χρησιμοποιήσεις.","Match one selected item to a local file you are authorized to use."],["converter","vidYoutubeQueue","Εισαγωγή επιλεγμένων στην ουρά","Queue selected matched files","Εισάγει μόνο αντιστοιχισμένα αρχεία στη σειρά της λίστας, χωρίς αυτόματη μετατροπή.","Queue matched files in playlist order, without starting conversion."],["converter","vidYoutubeCancel","Ακύρωση online προεπισκόπησης","Cancel online preview","Ακυρώνει την ανάκτηση μεταδεδομένων, όχι ανεξάρτητες μετατροπές.","Cancel metadata retrieval, not independent conversion jobs."]);
entries.push(['photo','phClipOverlay','Προειδοποίηση αποκοπής τόνων','Clipping warning','Κόκκινο: τουλάχιστον ένα κανάλι κοντά στο 255. Μπλε: όλα κοντά στο 0. Μόνο προεπισκόπηση, όχι εξαγωγή.','Red: any channel near 255. Blue: all channels near 0. Preview only, never exported.']);
entries.push(['photo','phRecipeCopy','Αντιγραφή και επικόλληση ρυθμίσεων','Copy and paste photo adjustments','Αντιγράφει μόνο ρυθμίσεις εμφάνισης για αυτή τη συνεδρία. Επίλεξε ομάδες τόνων, χρώματος ή λεπτομέρειας για επικόλληση με αναίρεση. Δεν μεταφέρει γεωμετρία, αρχεία ή metadata.','Copy appearance adjustments for this session only. Select tone, color or detail groups for undoable paste. No geometry, files or metadata are transferred.']);
entries.push(['photo','phRecipeSaveNamed','Αποθηκευμένα πρότυπα φωτογραφίας','Saved photo recipes','Αποθήκευσε έως 24 επώνυμα πρότυπα εμφάνισης, χωρίς μεταφορά γεωμετρίας. Εφαρμόζονται με αναίρεση.','Save up to 24 named appearance recipes, without transferring geometry. Apply with undo.']);
entries.push(['photo','phGalleryPick','Gallery φωτογραφιών','Photo gallery','TIFF/TIF μέσω Άνοιγμα ή Gallery, μικρογραφίες και μαζική εξαγωγή με FFmpeg (μονοσέλιδο 8-bit RGB/gray, έως 16 MP / 64 MiB, κανονικός προσανατολισμός· μικρογραφίες έως 8 MP / 8 MiB· όχι RAW/ICC). Αριθμημένα TIFF αντίγραφα διατηρούν τα αρχικά bytes. Επίλεξε έως 96 τοπικές εικόνες ή έναν φάκελο, φίλτραρε, ταξινόμησε και άνοιξε προηγούμενη/επόμενη φωτογραφία και βάλε τοπικά αποθηκευμένη αξιολόγηση 0–5 με φίλτρο χωρίς αλλαγές στα αρχεία. Σύγκρινε πριν/μετά δίπλα-δίπλα στην ίδια φωτογραφία και διόρθωσε οριζόντια/κάθετη προοπτική από τα sliders. Για κόκκινα μάτια επίλεξε σημείο και ακτίνα μετά τη γεωμετρία. Χρησιμοποίησε έως οκτώ κυκλικές μάσκες έκθεσης και κορεσμού με ομαλά άκρα μετά τη γεωμετρία. Για τοπικό ρετούς επίλεξε πηγή και στόχο μετά τη γεωμετρία, με κλωνοποίηση ή προσαρμογή τόνου. Πρόσθεσε ένα κείμενο ή υδατογράφημα με θέση, χρώμα, μέγεθος και αδιαφάνεια, με αναίρεση και εξαγωγή σε νέο αρχείο. Η παρουσίαση προχωρά ανά 3 δευτερόλεπτα στα φιλτραρισμένα αρχεία χωρίς επανάληψη, σταματά σε αλληλεπίδραση ή αλλαγή καρτέλας και δεν ξεκινά με μη αποθηκευμένες αλλαγές. Μικρογραφίες JPEG/PNG και στατικών WebP/BMP/GIF και απλών AVIF με όρια μνήμης. Εξαγωγή ενεργής επεξεργασμένης φωτογραφίας σε PDF μίας σελίδας A4/A5/Letter/4×6, με προσανατολισμό, περιθώρια και εφαρμογή ή γέμισμα. Εξαγωγή φιλτραρισμένων με επώνυμο πρότυπο σε νέα αρχεία ή αριθμημένα αντίγραφα ίδιων bytes, με πρόθεμα και χωρίς αλλαγή πρωτοτύπων.','TIFF/TIF Open, gallery thumbnails and batch export use FFmpeg (single-page 8-bit RGB/gray, up to 16 MP / 64 MiB, normal orientation; thumbnails up to 8 MP / 8 MiB; not RAW/ICC). Numbered TIFF copies keep original bytes. Select up to 96 local images or a folder, filter, sort and navigate previous/next photos and assign locally saved 0–5 ratings with a minimum-rating filter without changing files. Compare before/after side by side on the same photo and adjust horizontal/vertical perspective with the sliders. For red-eye, select a point and radius after geometry. Use up to eight radial exposure and saturation masks with feathered edges after geometry. For spot retouch, select source and target after geometry, with clone or tone matching. Add a text watermark with position, color, size and opacity, undo and export to a new file. Slideshow advances through filtered images every 3 seconds without looping, stops on interaction or leaving the tab, and cannot start with unsaved edits. Bounded JPEG/PNG and static WebP/BMP/GIF and simple AVIF thumbnails. Export the current edited photo to a single A4/A5/Letter/4×6 PDF page with orientation, margins and fit/crop controls. Select a named recipe and export the filtered collection as new files, or create numbered byte-identical copies with a prefix (up to 16 MP / 64 MiB per static input, subject to resource limits). Originals remain unchanged.']);
entries.push(['photo','ph_dehaze','Αφαίρεση αχλύος','Dehaze','Θετική τιμή μειώνει το εκτιμώμενο ουδέτερο πέπλο, αρνητική προσθέτει αχλύ. Καθολική διόρθωση, όχι χάρτης βάθους.','Positive values reduce estimated neutral veil; negative values add haze. Global adjustment, not a depth map.']);
entries.push(['photo','ph_grain','Κόκκος φιλμ','Film grain','Ρύθμισε ένταση και μέγεθος κόκκου. Μηδενική ένταση δεν αλλάζει την εικόνα. Η προεπισκόπηση και η εξαγωγή χρησιμοποιούν τον ίδιο μηχανισμό.','Adjust grain amount and size. Zero amount leaves pixels unchanged. Preview and export share the same processing.']);
entries.push(['photo','phHslBand','Επιλεκτικό HSL','Selective HSL','Ρύθμισε απόχρωση, κορεσμό και φωτεινότητα σε έξι χρωματικές περιοχές με ομαλές μεταβάσεις. Η προεπισκόπηση και η εξαγωγή χρησιμοποιούν τον ίδιο μηχανισμό.','Adjust hue, saturation and lightness in six smoothly blended colour ranges. Preview and export share the same processing.']);
entries.push(['photo','phKeepDate','Διατήρηση ημερομηνίας λήψης EXIF','Keep EXIF capture date','Προαιρετικά μόνο ημερομηνία λήψης από JPEG/PNG/WebP σε εξαγωγή JPEG/PNG/WebP, χωρίς GPS ή άλλα tags. Στο drag-and-drop αναζητείται μόνο στο πρώτο MiB.','Opt in to retain only capture date from JPEG/PNG/WebP in JPEG/PNG/WebP exports, not GPS or other tags. Drag-and-drop checks only the first MiB.']);
entries.push(['player','playlistGroupField','Ομαδοποίηση μουσικής','Music collections','Φίλτρο καλλιτέχνη, άλμπουμ, είδους ή ιστορικού (πρόσφατα, συχνά, όσα δεν έχουν παιχτεί) χωρίς αλλαγή σειράς αναπαραγωγής. Το ιστορικό μένει μόνο σε αυτόν τον υπολογιστή και καθαρίζεται με ένα κουμπί.','Filter by artist, album, genre or history (recent, most played, never played) without changing playback order. The history stays on this computer and one button clears it.'],['photo','phZoom','Μεγέθυνση φωτογραφίας','Photo preview zoom','Μεγέθυνση και μετακίνηση μόνο της προεπισκόπησης· η εξαγωγή δεν επηρεάζεται.','Zoom and pan the preview only; export is unchanged.']);
entries.push(['player','playlistSaveView','Αποθηκευμένα φίλτρα μουσικής','Saved music views','Αποθήκευσε επώνυμο φίλτρο αναζήτησης, συλλογής ή διπλοτύπων· επανυπολογίζεται χωρίς αλλαγή της σειράς αναπαραγωγής.','Save a named search, collection or duplicate filter; recalculated without changing playback order.']);
entries.push(['player','metadataUndo','Αναίρεση αλλαγής tags','Undo tag change','Επαναφέρει την τελευταία εγγραφή tags ή εξωφύλλου αυτής της συνεδρίας από το αντίγραφο ασφαλείας, μόνο αν το αρχείο δεν άλλαξε στο μεταξύ. Τα αντίγραφα διατηρούνται.','Restores the last tag or cover write of this session from its backup, only if the file has not changed since. Backups are kept.']);
entries.push(['player','vpOpenFolder','Κοινό άνοιγμα φακέλου','Open media folder','Πρόσθεσε συμβατά αρχεία μουσικής και βίντεο από τον υπάρχοντα επιλογέα φακέλου.','Add supported music and video from the existing folder picker.']);
entries.push(['player','mixedQueuePanel','Κοινή λίστα μουσικής και βίντεο','Unified music and video queue','Αναπαραγωγή, μετακίνηση, αφαίρεση και εξαγωγή μικτής σειράς.','Play, move, remove and export the mixed sequence.']);
entries.push(['player','playlistExport','Εξαγωγή λίστας μουσικής','Export music playlist','Αποθηκεύει τις διαδρομές και διευθύνσεις της λίστας ως M3U8 σε νέο αρχείο· δεν αντικαθιστά υπάρχον.','Saves the playlist paths and addresses as a new M3U8 file; never overwrites.']);
entries.push(['player','playlistLyrics','Ενσωματωμένοι στίχοι','Embedded lyrics','Δείχνει τους στίχους που υπάρχουν ήδη μέσα στο τρέχον αρχείο· τίποτα δεν κατεβαίνει.','Shows lyrics already stored inside the current file; nothing is downloaded.']);
entries.push(['photo',null,'Ελεύθερη περικοπή','Free crop','Ρύθμισε πλάτος και ύψος στην επιλογή Ελεύθερη, με X/Y για θέση· η εξαγωγή χρησιμοποιεί την ίδια περικοπή.','Choose Free crop, set width and height and use X/Y to position; export uses the same crop.']);
entries.push(['converter','vidSourceMetadata','Μεταδεδομένα και κεφάλαια εξαγωγής','Export metadata and chapters','Διατήρησε την προεπιλεγμένη αντιγραφή tags ή απενεργοποίησέ την για ήχο/βίντεο/MKV. Δεν αποτελεί ανωνυμοποίηση.','Keep default tag copying or disable it for audio/video/MKV. Not anonymization.']);
entries.push(['converter','vidUseOnlineTags','Εφαρμογή αντιστοιχισμένων tags','Apply matched audio tags','Στην εξαγωγή ήχου, προαιρετική εγγραφή τίτλου και διαθέσιμου καλλιτέχνη/άλμπουμ μόνο στο νέο αρχείο. Ελέγξτε την αντιστοίχιση.','For audio extraction, optionally write matched title and available artist/album only to the new output. Review the match.']);
entries.push(['converter','vidCoverPick','Εξώφυλλο νέου αρχείου ήχου','Cover for new audio output','Επίλεξε τοπικό JPEG/PNG για MP3/FLAC/M4A/Opus. Κοινό, διαφορετικό ή κανένα ανά κομμάτι, μόνο αν λείπει. Opus έως 40 KiB, υποστηριζόμενη διάταξη M4A.','Choose local JPEG/PNG for MP3/FLAC/M4A/Opus. Batch, individual or none per item, missing artwork only. Opus up to 40 KiB; supported M4A layout only.']);
entries.push(['settings','btnMediaFlyout','Πλωτός έλεγχος πολυμέσων','Local media flyout','Άνοιξε πλωτό χειριστήριο μουσικής ή βίντεο με μετακίνηση χρόνου, ένταση και σίγαση. Προαιρετική αυτόματη εμφάνιση σε νέο τίτλο· όχι έλεγχος άλλων εφαρμογών.','Open floating music/video controls with seek, volume and mute. Optional automatic display on new title; does not control other applications.']);
// Subtitle tools retain their stable target IDs while moving to a dedicated workspace.
for(const entry of entries)if(entry[0]==='video'&&entry[1]?.startsWith('vpSub'))entry[0]='subtitles';
// R5 additions are registered before finder identity validation. No existing route removed.
const r5Entries=[["home","homeNowTitle","Τρέχουσα αναπαραγωγή","Now playing","Πληροφορίες ενεργού πολυμέσου και χειριστήρια, χωρίς αυτόματη αναπαραγωγή.","Current media information and controls; navigation does not start playback."],["home","homeQueueTitle","Ουρά πολυμέσων","Media queue","Μετρητές των πραγματικών λιστών μουσικής και βίντεο.","Counts of actual music and video queue entries."],["home","homeWorkspacesTitle","Χώροι εργασίας","Workspaces","Κάρτες μετάβασης στους χώρους της εφαρμογής.","Navigation cards for application workspaces."],["player","playlistLibraryView","Προβολή βιβλιοθήκης","Library view","Εναλλαγή λίστας, πλέγματος εξωφύλλων και άλμπουμ, χωρίς αλλαγή της ουράς.","Choose list, cover grid or album view without changing queue order."],["player","playlistResizeHandle","Ύψος λίστας αναπαραγωγής","Playlist height","Αλλαγή ύψους ανά διάταξη με σύρσιμο ή πληκτρολόγιο.","Resize the playlist per layout with dragging or keyboard."],["enhance","enhancerViewMode","Προβολή ενισχυτή","Enhancer view","Επιλογή Basic ή Advanced χωρίς αλλαγή των ρυθμίσεων DSP.","Choose Basic or Advanced without changing DSP settings."],["enhance","enhancerABTitle","Σύγκριση A/B","A/B comparison","Δύο προσωρινές καταστάσεις εφέ για σύγκριση, όχι αυτόματη αλλαγή ήχου.","Two temporary effect snapshots for comparison; navigation does not apply either."],["enhance","enhancerSignalTitle","Παρακολούθηση σήματος","Signal monitor","Κορυφή δείγματος και RMS από τη μονοφωνική μίξη μετά τον limiter, όχι true peak.","Post-limiter mono sample peak and RMS, not true peak."],["video","videoQuickTitle","Εργαλεία βίντεο","Video tools","Γρήγορη πρόσβαση σε κεφάλαια, διαθέσιμες ροές και προβολή.","Quick access to chapters, available tracks and view controls."],["subtitles","subtitleCenterHeading","Κέντρο υποτίτλων","Subtitles Center","Χώρος υποτίτλων της τρέχουσας πηγής βίντεο.","Subtitle workspace for the current video source."],["photo","phGalleryView","Προβολή συλλογής","Gallery view","Εναλλαγή πλέγματος και λίστας της επιλεγμένης συλλογής.","Choose grid or list for the selected collection."],["photo","phGalleryRatingDistribution","Κατανομή αξιολογήσεων","Rating distribution","Στατιστικά αξιολογήσεων μόνο της επιλεγμένης συλλογής.","Rating statistics for the selected collection only."],["converter","conversionCenterTitle","Κέντρο μετατροπών","Conversion center","Συνολική κατάσταση των δύο υπαρχουσών ουρών, χωρίς εκκίνηση εργασιών.","Combined status of the two existing queues without starting jobs."],["settings","visualTreatmentSeg","Οπτική επένδυση Signature Glass","Signature Glass visual treatment","Επιλογή οπτικής επένδυσης ανεξάρτητα από skin, διάταξη και υλικό παραθύρου.","Choose visual treatment independently of skin, layout and window material."],["settings","workspaceContextToggle","Συντομεύσεις χώρου εργασίας","Workspace shortcuts","Σύμπτυξη ή ανάπτυξη της γραμμής συντομεύσεων ανά διάταξη.","Collapse or expand the shortcut bar per layout."]];
r5Entries.push(...[["enhance","btnResetEq","Επαναφορά EQ","Reset EQ","Μηδενίζει μόνο τις 10 ζώνες EQ, όχι τα εφέ ή τη δρομολόγηση.","Reset only the ten EQ bands, not effects or routing."],["enhance","btnResetBasicFx","Επαναφορά βασικών εφέ","Reset basic effects","Μηδενίζει μόνο μπάσα, περιβάλλοντα ήχο και ενίσχυση έντασης.","Reset only bass, surround and volume boost."],["enhance","btnResetAdvancedFx","Επαναφορά προηγμένων εφέ","Reset advanced effects","Επαναφέρει παρουσία, ισορροπία, συμπιεστή, αντήχηση και αρμονικές. Δεν αλλάζει τέμπο, κανονικοποίηση ή τονικό ύψος.","Reset presence, balance, compressor, reverb and exciter. Leave tempo, normalization and pitch unchanged."]]);
r5Entries.push(['subtitles','subtitleDraftHeading','Αυτόνομος επεξεργαστής υποτίτλων','Standalone subtitle editor','Εισαγωγή, προσθήκη, αλλαγή και διαγραφή φράσεων χωρίς βίντεο. Εξαγωγή αντιγράφου SRT/VTT.','Import, add, edit and delete cues without video. Export a separate SRT/VTT copy.']);
r5Entries.push(['player','playlistDockMode','Θέση λίστας','Playlist dock','Θέση κάτω, αριστερά ή δεξιά και πλάτος ανά διάταξη.','Bottom, left or right placement and width per layout.']);
r5Entries.push(['photo','phPhotoPrinter','Εκτυπωτές φωτογραφιών','Photo printers','Επιλογή εγκατεστημένου εκτυπωτή ή του διαλόγου συστήματος για την επεξεργασμένη φωτογραφία.','Choose an installed printer or the system print dialog for the edited photograph.'],['photo','phCollagePrinter','Εκτυπωτές κολάζ','Collage printers','Εντοπισμός εγκατεστημένων εκτυπωτών και εκτύπωση κολάζ με επιβεβαίωση.','Discover installed printers and print collages with confirmation.']);
r5Entries.push(['photo','phPhotoPrintPreview','Προεπισκόπηση εκτύπωσης φωτογραφίας','Photo print preview','Εμφάνιση της επεξεργασμένης εικόνας στο επιλεγμένο χαρτί χωρίς εκτύπωση ή αποθήκευση.','Preview the edited photo on selected paper without printing or saving.']);
r5Entries.push(['photo','phVirtualCopies','Εικονικά αντίγραφα','Virtual copies','Τοπικές εκδόσεις επεξεργασίας της ίδιας φωτογραφίας χωρίς αλλαγή πρωτοτύπου.','Local editing versions of the same photo without changing the original.']);
r5Entries.push(['home','homeCatalogTitle','Βιβλιοθήκη πολυμέσων','Media library','Ευρετήριο επιλεγμένου τοπικού φακέλου, χωρίς μεταβολές αρχείων.','Index a selected local folder without modifying files.']);
r5Entries.push(['video','vpTimeline','Γραμμή χρόνου','Timeline','Ακριβή σημεία A–B, τρέχουσα θέση και κεφάλαια.','Precise A–B markers, current position and chapters.']);
r5Entries.push(['photo','phCollageLayout','Φύλλο επαφών και διατάξεις κολάζ','Contact sheet and collage layouts','Επίλεξε φύλλο επαφών για λεζάντες κάτω από τις εικόνες.','Select contact sheet for captions below the photos.']);
r5Entries.push(['enhance','enhancerDeviceProfiles','Προφίλ συσκευών ήχου','Audio device profiles','Τοπικές ρυθμίσεις DSP ανά επιλεγμένη συσκευή, χωρίς αλλαγή εξόδου.','Local DSP settings per selected device, without output switching.']);
r5Entries.push(['photo','phColorProfile','Χρωματικό προφίλ πηγής','Source color profile','Έλεγχος μεταδεδομένων ICC, όχι soft proof.','ICC metadata inspection, not soft proof.']);
entries.push(...r5Entries);
const r5Titles=Object.freeze({
 phColorProfile:lang=>photoProfileUi(lang).title,
 enhancerDeviceProfiles:lang=>deviceProfileUi(lang).title,
 phCollageLayout:lang=>contactSheetUi(lang).title,
 vpTimeline:lang=>timelineUi(lang).title,
 homeCatalogTitle:lang=>catalogUi(lang).title,
 phVirtualCopies:lang=>virtualCopyUi(lang).title,
 phPhotoPrinter:lang=>printerUi(lang).title+' · Photo Studio',
 phCollagePrinter:lang=>printerUi(lang).title+' · Collage Studio',
 playlistDockMode:lang=>playlistDockUi(lang).title,
 subtitleDraftHeading:lang=>subtitleDraftUi(lang).title,
 btnResetEq:lang=>enhancerResetUi(lang).eq,
 btnResetBasicFx:lang=>enhancerResetUi(lang).basic,
 btnResetAdvancedFx:lang=>enhancerResetUi(lang).advanced,
 "homeNowTitle":lang=>homeUi(lang).now,
 "homeQueueTitle":lang=>homeUi(lang).queue,
 "homeWorkspacesTitle":lang=>homeUi(lang).workspaces,
 "playlistLibraryView":lang=>libraryUi(lang).view,
 "playlistResizeHandle":lang=>layoutUi(lang).playlistHeight,
 "enhancerViewMode":lang=>enhancerViewUi(lang).view,
 "enhancerABTitle":lang=>enhancerUi(lang).ab,
 "enhancerSignalTitle":lang=>enhancerUi(lang).meter,
 "videoQuickTitle":lang=>videoToolsUi(lang).title,
 "subtitleCenterHeading":lang=>subtitleCenterUi(lang).title,
 "phGalleryView":lang=>photoGalleryUi(lang).view,
 "phGalleryRatingDistribution":lang=>photoGalleryUi(lang).distribution,
 "conversionCenterTitle":lang=>conversionCenterUi(lang).title,
 "visualTreatmentSeg":lang=>glassUi(lang).title,
 "workspaceContextToggle":lang=>layoutUi(lang).shortcuts
});
const tabs={home:['Αρχική','Home'],player:['Αναπαραγωγή','Playback'],enhance:['Ενισχυτής','Enhancer'],converter:['Μετατροπή','Convert'],video:['Βίντεο','Video'],subtitles:['Υπότιτλοι','Subtitles'],photo:['Φωτογραφίες','Photos'],settings:['Ρυθμίσεις','Settings']};
const labelKeys={"phPhotoPrintPreview":"collage.printPreview","btnTogglePlaylist":"player.playlist","btnSleep":"player.sleep","btnExportApo":"enhance.exportApo","vpGPlay":"vp.groupPlayback","vpSubOnlineToggle":"vp.onlineSubs","vpSubAudit":"vp.checkPlaylist","vpSubAutoSync":"vp.suggestSync","vpCodecs":"vp.codecManager","vpGpuDiagnostics":"vp.gpuDiagnostics","phSave":"ph.save","btnBackupExport":"settings.backupExport","btnShowTutorial":"settings.openWelcome","btnMic":"player.mic","btnSavePreset":"enhance.save","audioEndpointInventory":"enhance.audioDevices","vpImportM3u":"vp.importM3u","vpSavePl":"vp.savePl","vpBookmark":"vp.addBookmark","vpGPic":"vp.picture","vpFx":"vp.fx","vpSubEmbeddedList":"vp.listMkv","vpSubImportBeside":"vp.importDownloaded","vpResourceDiagnostics":"vp.resourceDiagnostics","phAuto":"ph.auto","phUndo":"ph.undo","btnOpenHelp":"settings.helpBtn","btnOpenFamily":"settings.openFamily","btnTestTone":"player.testTone","btnResetFx":"enhance.reset","vpOpen":"vp.openFiles","vpSubBatchStart":"vp.searchSeason","vpSubSaveSrt":"vp.saveSrt","phOpen":"ph.open","btnBackupImport":"settings.backupImport","convFormat":"conv.format","convTrimStart":"conv.trimStart","convOut":"conv.out","vidCodec":"vid.codec","vidSubtitle":"vid.subtitle","vidAudioCodec":"vid.audio","vidOut":"conv.out","layoutSeg":"settings.layout","btnStyleSeg":"settings.btnStyle","accentColorPicker":"settings.accentColor","hueModeSeg":"settings.hueMode","langTrack":"settings.language","skinGrid":"settings.skin","bgGrid":"settings.background","swAutostart":"settings.autostart","swTrackNotif":"settings.trackNotif","swNotifyUpdates":"settings.notifyUpdates","depsPanel":"settings.deps"};
const metadataIds=["metadataAuto","metadataManual","metadataOnline","metadataFingerprint","metadataInferDisplay","metadataCover","metadataUndo"];
const metadataLocales={
"fr":[["Compléter les métadonnées par lots","MP3/FLAC et structures WAV/M4A/OGG/OPUS prises en charge : vérifiez les suggestions de noms avant l’écriture."],["Métadonnées manuelles","Complétez les champs vides sans remplacer les tags existants. Une sauvegarde est créée."],["Recherche MusicBrainz","Connexion et consentement nécessaires. Choisissez la bonne édition avant l’écriture."],["Empreinte acoustique (expérimental)","FFmpeg compatible et clé AcoustID configurée nécessaires. Aucun son n’est envoyé."],["Suggestions de titres sans écriture","Option mémorisée : suggestions à partir des noms de fichiers, sans les modifier."],["Ajouter une pochette locale","JPEG/PNG uniquement si la pochette manque. MP3/FLAC et structures WAV/M4A/OGG/OPUS compatibles ; métadonnées Ogg limitées à une page. Sauvegarde conservée."],["Annuler une modification de tags","Restaure la dernière écriture de tags ou de pochette de la session depuis sa sauvegarde, seulement si le fichier n’a pas changé depuis. Sauvegardes conservées."]],
"de":[["Metadaten stapelweise ergänzen","MP3/FLAC und unterstützte WAV/M4A/OGG/OPUS-Strukturen: Dateinamenvorschläge vor dem Schreiben prüfen."],["Metadaten manuell ergänzen","Fehlende Felder ergänzen, vorhandene Tags bleiben erhalten. Eine Sicherung wird erstellt."],["MusicBrainz-Suche","Internet und Zustimmung erforderlich. Richtige Veröffentlichung vor dem Schreiben wählen."],["Akustischer Fingerabdruck (experimentell)","Kompatibles FFmpeg und konfigurierter AcoustID-Schlüssel erforderlich. Kein Audio-Upload."],["Titelvorschläge ohne Schreibzugriff","Optionale gespeicherte Einstellung: Vorschläge aus Dateinamen ohne Dateiänderung."],["Lokales Cover hinzufügen","JPEG/PNG nur bei fehlendem Cover. MP3/FLAC und unterstützte WAV/M4A/OGG/OPUS-Strukturen; Ogg-Metadaten auf eine Seite begrenzt. Sicherung bleibt erhalten."],["Tag-Änderung rückgängig machen","Letzten Tag- oder Cover-Schreibvorgang der Sitzung aus der Sicherung wiederherstellen, nur wenn die Datei seither unverändert ist. Sicherungen bleiben erhalten."]],
"es":[["Completar metadatos por lotes","MP3/FLAC y estructuras WAV/M4A/OGG/OPUS compatibles: revisa las sugerencias de nombres antes de escribir."],["Metadatos manuales","Rellena campos vacíos sin sustituir etiquetas existentes. Se crea una copia de seguridad."],["Búsqueda en MusicBrainz","Requiere conexión y consentimiento. Elige la edición correcta antes de escribir."],["Huella acústica (experimental)","Requiere FFmpeg compatible y clave AcoustID configurada. No se sube el audio."],["Sugerencias de títulos sin escritura","Opción guardada: sugerencias a partir del nombre sin modificar el archivo."],["Añadir portada local","JPEG/PNG solo si falta la portada. MP3/FLAC y estructuras WAV/M4A/OGG/OPUS compatibles; metadatos Ogg limitados a una página. Se conserva la copia."],["Deshacer cambios de etiquetas","Restaura la última escritura de etiquetas o portada de la sesión desde su copia, solo si el archivo no ha cambiado desde entonces. Se conservan las copias."]],
"it":[["Completamento metadati in blocco","MP3/FLAC e strutture WAV/M4A/OGG/OPUS supportate: verifica i suggerimenti dai nomi prima della scrittura."],["Metadati manuali","Completa i campi mancanti senza sostituire i tag esistenti. Viene creato un backup."],["Ricerca MusicBrainz","Richiede connessione e consenso. Scegli la pubblicazione corretta prima della scrittura."],["Impronta acustica (sperimentale)","Richiede FFmpeg compatibile e chiave AcoustID configurata. L’audio non viene caricato."],["Suggerimenti titoli senza scrittura","Opzione memorizzata: suggerimenti dai nomi senza modificare i file."],["Aggiungi copertina locale","JPEG/PNG solo se manca la copertina. MP3/FLAC e strutture WAV/M4A/OGG/OPUS supportate; metadati Ogg limitati a una pagina. Backup conservato."],["Annulla modifica dei tag","Ripristina l’ultima scrittura di tag o copertina della sessione dal backup, solo se il file non è cambiato da allora. I backup sono conservati."]],
"pt":[["Completar metadados em lote","MP3/FLAC e estruturas WAV/M4A/OGG/OPUS suportadas: reveja as sugestões dos nomes antes de gravar."],["Metadados manuais","Preencha campos vazios sem substituir etiquetas existentes. É criada uma cópia de segurança."],["Pesquisa MusicBrainz","Requer Internet e consentimento. Escolha a edição correta antes de gravar."],["Impressão acústica (experimental)","Requer FFmpeg compatível e chave AcoustID configurada. O áudio não é enviado."],["Sugestões de títulos sem gravação","Preferência opcional guardada: sugestões pelos nomes, sem alterar ficheiros."],["Adicionar capa local","JPEG/PNG apenas se faltar a capa. MP3/FLAC e estruturas WAV/M4A/OGG/OPUS suportadas; metadados Ogg limitados a uma página. Cópia conservada."],["Anular alteração de etiquetas","Restaura a última gravação de etiquetas ou capa da sessão pela cópia, apenas se o ficheiro não mudou desde então. As cópias são mantidas."]],
"ru":[["Пакетное заполнение метаданных","MP3/FLAC и поддерживаемые структуры WAV/M4A/OGG/OPUS: проверьте предложения по именам файлов перед записью."],["Ручное заполнение метаданных","Заполните пустые поля без замены существующих тегов. Создаётся резервная копия."],["Поиск MusicBrainz","Нужны интернет и согласие. Выберите правильное издание перед записью."],["Акустический отпечаток (экспериментально)","Нужны совместимый FFmpeg и настроенный ключ AcoustID. Аудио не отправляется."],["Подсказки названий без записи","Сохраняемая необязательная настройка: подсказки по именам файлов без изменения файлов."],["Добавить локальную обложку","JPEG/PNG только при отсутствии обложки. MP3/FLAC и поддерживаемые структуры WAV/M4A/OGG/OPUS; метаданные Ogg ограничены одной страницей. Копия сохраняется."],["Отменить изменение тегов","Восстанавливает последнюю запись тегов или обложки в сеансе из копии, только если файл с тех пор не изменился. Копии сохраняются."]],
"tr":[["Toplu meta veri tamamlama","MP3/FLAC ve desteklenen WAV/M4A/OGG/OPUS yapıları: yazmadan önce dosya adı önerilerini inceleyin."],["Elle meta veri düzenleme","Mevcut etiketleri değiştirmeden boş alanları doldurun. Yedek oluşturulur."],["MusicBrainz araması","İnternet ve onay gerekir. Yazmadan önce doğru yayını seçin."],["Akustik parmak izi (deneysel)","Uyumlu FFmpeg ve yapılandırılmış AcoustID anahtarı gerekir. Ses yüklenmez."],["Yazmadan başlık önerileri","Kaydedilen isteğe bağlı tercih: dosyaları değiştirmeden adlarından öneriler."],["Yerel kapak ekleme","Yalnızca kapak eksikse JPEG/PNG. MP3/FLAC ve desteklenen WAV/M4A/OGG/OPUS yapıları; Ogg meta verileri tek sayfayla sınırlı. Yedek korunur."],["Etiket değişikliğini geri al","Dosya o zamandan beri değişmediyse oturumdaki son etiket veya kapak yazımını yedekten geri yükler. Yedekler korunur."]],
"pl":[["Zbiorcze uzupełnianie metadanych","MP3/FLAC i obsługiwane struktury WAV/M4A/OGG/OPUS: sprawdź sugestie nazw przed zapisem."],["Ręczne uzupełnianie metadanych","Uzupełnij puste pola bez zastępowania istniejących tagów. Tworzona jest kopia zapasowa."],["Wyszukiwanie MusicBrainz","Wymaga internetu i zgody. Wybierz właściwe wydanie przed zapisem."],["Odcisk akustyczny (eksperymentalny)","Wymaga zgodnego FFmpeg i skonfigurowanego klucza AcoustID. Dźwięk nie jest przesyłany."],["Sugestie tytułów bez zapisu","Opcjonalne zapamiętywane ustawienie: sugestie z nazw plików bez ich modyfikacji."],["Dodaj lokalną okładkę","JPEG/PNG tylko przy braku okładki. MP3/FLAC i obsługiwane struktury WAV/M4A/OGG/OPUS; metadane Ogg ograniczone do jednej strony. Kopia zachowana."],["Cofnij zmianę tagów","Przywraca ostatni zapis tagów lub okładki w sesji z kopii, tylko jeśli plik od tego czasu się nie zmienił. Kopie są zachowywane."]],
"nl":[["Metadata in bulk aanvullen","MP3/FLAC en ondersteunde WAV/M4A/OGG/OPUS-structuren: controleer bestandsnaamsuggesties vóór het schrijven."],["Handmatige metadata","Vul lege velden in zonder bestaande tags te vervangen. Er wordt een back-up gemaakt."],["MusicBrainz zoeken","Internet en toestemming vereist. Kies de juiste uitgave vóór het schrijven."],["Akoestische vingerafdruk (experimenteel)","Compatibele FFmpeg en ingestelde AcoustID-sleutel vereist. Audio wordt niet geüpload."],["Titelsuggesties zonder schrijven","Optionele onthouden voorkeur: suggesties uit bestandsnamen zonder bestanden te wijzigen."],["Lokale hoes toevoegen","JPEG/PNG alleen bij ontbrekende hoes. MP3/FLAC en ondersteunde WAV/M4A/OGG/OPUS-structuren; Ogg-metadata beperkt tot één pagina. Back-up blijft behouden."],["Tagwijziging ongedaan maken","Herstelt de laatste tag- of hoesbewerking van de sessie uit de back-up, alleen als het bestand sindsdien niet is gewijzigd. Back-ups blijven behouden."]],
"sv":[["Komplettera metadata i grupp","MP3/FLAC och stödda WAV/M4A/OGG/OPUS-strukturer: granska filnamnsförslag innan skrivning."],["Manuella metadata","Fyll tomma fält utan att ersätta befintliga taggar. En säkerhetskopia skapas."],["MusicBrainz-sökning","Internet och samtycke krävs. Välj rätt utgåva innan skrivning."],["Akustiskt fingeravtryck (experimentellt)","Kompatibel FFmpeg och konfigurerad AcoustID-nyckel krävs. Inget ljud laddas upp."],["Titelförslag utan skrivning","Valfri sparad inställning: förslag från filnamn utan filändringar."],["Lägg till lokalt omslag","JPEG/PNG endast om omslag saknas. MP3/FLAC och stödda WAV/M4A/OGG/OPUS-strukturer; Ogg-metadata begränsas till en sida. Säkerhetskopian behålls."],["Ångra taggändring","Återställer sessionens senaste tagg- eller omslagsskrivning från säkerhetskopian, endast om filen inte ändrats sedan dess. Kopior behålls."]],
"da":[["Udfyld metadata samlet","MP3/FLAC og understøttede WAV/M4A/OGG/OPUS-strukturer: gennemgå filnavneforslag før skrivning."],["Manuelle metadata","Udfyld tomme felter uden at erstatte eksisterende tags. En sikkerhedskopi oprettes."],["MusicBrainz-søgning","Kræver internet og samtykke. Vælg den rigtige udgivelse før skrivning."],["Akustisk fingeraftryk (eksperimentelt)","Kræver kompatibel FFmpeg og konfigureret AcoustID-nøgle. Lyd uploades ikke."],["Titelforslag uden skrivning","Valgfri gemt indstilling: forslag fra filnavne uden filændringer."],["Tilføj lokalt cover","JPEG/PNG kun hvis cover mangler. MP3/FLAC og understøttede WAV/M4A/OGG/OPUS-strukturer; Ogg-metadata begrænset til én side. Sikkerhedskopi beholdes."],["Fortryd tagændring","Gendanner sessionens seneste tag- eller coverændring fra sikkerhedskopien, kun hvis filen ikke er ændret siden. Kopier beholdes."]],
"no":[["Fyll ut metadata i grupper","MP3/FLAC og støttede WAV/M4A/OGG/OPUS-strukturer: se gjennom filnavnforslag før skriving."],["Manuelle metadata","Fyll tomme felt uten å erstatte eksisterende tagger. En sikkerhetskopi opprettes."],["MusicBrainz-søk","Krever internett og samtykke. Velg riktig utgivelse før skriving."],["Akustisk fingeravtrykk (eksperimentelt)","Krever kompatibel FFmpeg og konfigurert AcoustID-nøkkel. Lyd lastes ikke opp."],["Tittelforslag uten skriving","Valgfri lagret innstilling: forslag fra filnavn uten filendringer."],["Legg til lokalt omslag","JPEG/PNG bare hvis omslag mangler. MP3/FLAC og støttede WAV/M4A/OGG/OPUS-strukturer; Ogg-metadata begrenset til én side. Sikkerhetskopi beholdes."],["Angre taggendring","Gjenoppretter siste tagg- eller omslagsskriving i økten fra sikkerhetskopien, bare hvis filen ikke er endret siden. Kopiene beholdes."]],
"fi":[["Metatietojen erätäydennys","MP3/FLAC ja tuetut WAV/M4A/OGG/OPUS-rakenteet: tarkista tiedostonimiehdotukset ennen tallennusta."],["Manuaaliset metatiedot","Täytä tyhjät kentät korvaamatta nykyisiä tunnisteita. Varmuuskopio luodaan."],["MusicBrainz-haku","Vaatii internetyhteyden ja suostumuksen. Valitse oikea julkaisu ennen tallennusta."],["Akustinen sormenjälki (kokeellinen)","Vaatii yhteensopivan FFmpeg:n ja määritetyn AcoustID-avaimen. Ääntä ei lähetetä."],["Nimiehdotukset ilman tallennusta","Valinnainen tallennettava asetus: ehdotuksia tiedostonimistä muuttamatta tiedostoja."],["Lisää paikallinen kansikuva","JPEG/PNG vain puuttuvalle kansikuvalle. MP3/FLAC ja tuetut WAV/M4A/OGG/OPUS-rakenteet; Ogg-metatiedot enintään yksi sivu. Varmuuskopio säilytetään."],["Kumoa tunnisteen muutos","Palauttaa istunnon viimeisen tunniste- tai kansikuvamuutoksen varmuuskopiosta vain, jos tiedosto ei ole muuttunut sen jälkeen. Kopiot säilytetään."]],
"cs":[["Hromadné doplnění metadat","MP3/FLAC a podporované struktury WAV/M4A/OGG/OPUS: před zápisem zkontrolujte návrhy z názvů souborů."],["Ruční doplnění metadat","Vyplňte prázdná pole bez nahrazení stávajících tagů. Vytvoří se záloha."],["Vyhledávání MusicBrainz","Vyžaduje internet a souhlas. Před zápisem vyberte správné vydání."],["Akustický otisk (experimentální)","Vyžaduje kompatibilní FFmpeg a nastavený klíč AcoustID. Zvuk se neodesílá."],["Návrhy názvů bez zápisu","Volitelné uložené nastavení: návrhy z názvů souborů bez jejich změny."],["Přidat místní obal","JPEG/PNG pouze při chybějícím obalu. MP3/FLAC a podporované struktury WAV/M4A/OGG/OPUS; metadata Ogg omezena na jednu stránku. Záloha se zachová."],["Vrátit změnu tagů","Obnoví poslední zápis tagů nebo obalu v relaci ze zálohy, jen pokud se soubor od té doby nezměnil. Zálohy zůstávají."]],
"sk":[["Hromadné doplnenie metadát","MP3/FLAC a podporované štruktúry WAV/M4A/OGG/OPUS: pred zápisom skontrolujte návrhy z názvov súborov."],["Ručné doplnenie metadát","Vyplňte prázdne polia bez nahradenia existujúcich tagov. Vytvorí sa záloha."],["Vyhľadávanie MusicBrainz","Vyžaduje internet a súhlas. Pred zápisom vyberte správne vydanie."],["Akustický odtlačok (experimentálny)","Vyžaduje kompatibilný FFmpeg a nastavený kľúč AcoustID. Zvuk sa neodosiela."],["Návrhy názvov bez zápisu","Voliteľné uložené nastavenie: návrhy z názvov súborov bez ich zmeny."],["Pridať miestny obal","JPEG/PNG iba pri chýbajúcom obale. MP3/FLAC a podporované štruktúry WAV/M4A/OGG/OPUS; metadáta Ogg obmedzené na jednu stránku. Záloha sa zachová."],["Vrátiť zmenu tagov","Obnoví posledný zápis tagov alebo obalu v relácii zo zálohy, iba ak sa súbor odvtedy nezmenil. Zálohy zostávajú."]],
"hu":[["Metaadatok kötegelt kiegészítése","MP3/FLAC és támogatott WAV/M4A/OGG/OPUS-szerkezetek: írás előtt ellenőrizze a fájlnévjavaslatokat."],["Kézi metaadatok","Töltse ki az üres mezőket a meglévő címkék felülírása nélkül. Biztonsági másolat készül."],["MusicBrainz-keresés","Internet és hozzájárulás szükséges. Írás előtt válassza ki a megfelelő kiadást."],["Akusztikus ujjlenyomat (kísérleti)","Kompatibilis FFmpeg és beállított AcoustID-kulcs szükséges. Hangfeltöltés nincs."],["Címjavaslatok írás nélkül","Opcionális mentett beállítás: javaslatok fájlnevekből, fájlmódosítás nélkül."],["Helyi borító hozzáadása","JPEG/PNG csak hiányzó borító esetén. MP3/FLAC és támogatott WAV/M4A/OGG/OPUS-szerkezetek; Ogg-metaadatok egy oldalra korlátozva. A másolat megmarad."],["Címkemódosítás visszavonása","A munkamenet utolsó címke- vagy borítóírását állítja vissza a másolatból, csak ha a fájl azóta nem változott. A másolatok megmaradnak."]],
"ro":[["Completarea metadatelor în lot","MP3/FLAC și structuri WAV/M4A/OGG/OPUS acceptate: verificați sugestiile din numele fișierelor înainte de scriere."],["Metadate manuale","Completați câmpurile goale fără a înlocui etichetele existente. Se creează o copie de siguranță."],["Căutare MusicBrainz","Necesită internet și consimțământ. Alegeți ediția corectă înainte de scriere."],["Amprentă acustică (experimentală)","Necesită FFmpeg compatibil și cheie AcoustID configurată. Sunetul nu este încărcat."],["Sugestii de titluri fără scriere","Preferință opțională salvată: sugestii din numele fișierelor, fără modificarea lor."],["Adăugare copertă locală","JPEG/PNG numai dacă lipsește coperta. MP3/FLAC și structuri WAV/M4A/OGG/OPUS acceptate; metadatele Ogg sunt limitate la o pagină. Copia se păstrează."],["Anulare modificare etichete","Restaurează ultima scriere de etichete sau copertă a sesiunii din copie, numai dacă fișierul nu s-a modificat de atunci. Copiile se păstrează."]],
"uk":[["Пакетне заповнення метаданих","MP3/FLAC і підтримувані структури WAV/M4A/OGG/OPUS: перевірте пропозиції за назвами файлів перед записом."],["Ручне заповнення метаданих","Заповніть порожні поля без заміни наявних тегів. Створюється резервна копія."],["Пошук MusicBrainz","Потрібні інтернет і згода. Виберіть правильне видання перед записом."],["Акустичний відбиток (експериментальний)","Потрібні сумісний FFmpeg і налаштований ключ AcoustID. Аудіо не завантажується."],["Пропозиції назв без запису","Необов’язкове збережене налаштування: пропозиції за назвами файлів без їх змін."],["Додати локальну обкладинку","JPEG/PNG лише за відсутності обкладинки. MP3/FLAC і підтримувані структури WAV/M4A/OGG/OPUS; метадані Ogg обмежені однією сторінкою. Копія зберігається."],["Скасувати зміну тегів","Відновлює останній запис тегів або обкладинки сеансу з копії, лише якщо файл відтоді не змінювався. Копії зберігаються."]]
};
const enhancerIds=["swMasterEnable","fxSoundNotice","btnExportApo","eqRack","btnSavePreset","swNormalize","fxPresence","swCompressor","tempo","audioEndpointInventory","bassBoost","btnResetFx","experimentalWorklet"];
const enhancerLocales={
"fr":[["Amélioration audio, égaliseur et effets","Le commutateur général contourne les effets sans effacer les réglages."],["Coexistence DSP / FxSound","Options de routage selon disponibilité. Évitez le double traitement."],["Export Equalizer APO","Exportez les réglages de l’égaliseur pour un outil externe compatible."],["Égaliseur 10 bandes","Réglez les fréquences, utilisez les préréglages ou réinitialisez."],["Préréglages personnalisés","Enregistrez les réglages actuels comme préréglage."],["Normalisation LUFS","Équilibrez le volume perçu entre pistes ; analyse en direct limitée aux fichiers locaux de 32 Mio et 10 minutes au maximum."],["Présence et balance","Réglez la présence et la balance des canaux."],["Compresseur, réverbération, exciteur","Activez les effets séparément et réglez leur intensité."],["Tempo et hauteur","Réglez le tempo et la conservation de la hauteur."],["Périphériques audio Windows","Affiche la liste des périphériques si prise en charge."],["Graves, surround et gain","Réglez les trois effets en surveillant le volume."],["Réinitialiser les effets","Rétablissez les réglages d’amélioration audio."],["DSP AudioWorklet expérimental","Visible uniquement si le chemin expérimental est disponible."]],
"de":[["Klangverbesserung, Equalizer und Effekte","Der Hauptschalter umgeht Effekte, ohne Einstellungen zu löschen."],["DSP / FxSound gemeinsam nutzen","Routingoptionen erscheinen, sofern verfügbar. Doppelte Verarbeitung vermeiden."],["Equalizer-APO-Export","Equalizereinstellungen für ein kompatibles externes Werkzeug exportieren."],["10-Band-Equalizer","Frequenzen einstellen, Presets nutzen oder zurücksetzen."],["Eigene Presets","Aktuelle Einstellungen als Preset speichern."],["LUFS-Normalisierung","Wahrgenommene Lautstärke zwischen Titeln angleichen; Live-Analyse nur für lokale Dateien bis 32 MiB und 10 Minuten."],["Präsenz und Balance","Präsenz und Kanalbalance einstellen."],["Kompressor, Hall, Exciter","Effekte einzeln aktivieren und Stärke einstellen."],["Tempo und Tonhöhe","Tempo und Beibehaltung der Tonhöhe einstellen."],["Windows-Audiogeräte","Zeigt die Geräteübersicht, sofern unterstützt."],["Bass, Surround und Verstärkung","Die drei Effekte unter Beobachtung der Lautstärke einstellen."],["Effekte zurücksetzen","Einstellungen der Klangverbesserung zurücksetzen."],["Experimenteller AudioWorklet-DSP","Nur sichtbar, wenn der experimentelle Signalweg verfügbar ist."]],
"es":[["Mejora de sonido, ecualizador y efectos","El interruptor general omite efectos sin borrar ajustes."],["Coexistencia DSP / FxSound","Opciones de enrutamiento según disponibilidad. Evita el procesamiento doble."],["Exportar a Equalizer APO","Exporta ajustes del ecualizador para una herramienta externa compatible."],["Ecualizador de 10 bandas","Ajusta frecuencias, usa preajustes o restablece."],["Preajustes personalizados","Guarda los ajustes actuales como preajuste."],["Normalización LUFS","Equilibra el volumen percibido entre pistas; análisis en directo limitado a archivos locales de hasta 32 MiB y 10 minutos."],["Presencia y balance","Ajusta presencia y balance de canales."],["Compresor, reverberación, excitador","Activa cada efecto por separado y ajusta su intensidad."],["Tempo y tono","Ajusta el tempo y la conservación del tono."],["Dispositivos de audio de Windows","Muestra la lista de dispositivos cuando es compatible."],["Graves, sonido envolvente y ganancia","Ajusta los tres efectos vigilando el volumen."],["Restablecer efectos","Restablece los ajustes de mejora de sonido."],["DSP AudioWorklet experimental","Visible solo cuando la ruta experimental está disponible."]],
"it":[["Miglioramento audio, equalizzatore ed effetti","L’interruttore generale esclude gli effetti senza cancellare le impostazioni."],["Coesistenza DSP / FxSound","Opzioni di instradamento se disponibili. Evita la doppia elaborazione."],["Esportazione Equalizer APO","Esporta le impostazioni dell’equalizzatore per uno strumento esterno compatibile."],["Equalizzatore a 10 bande","Regola le frequenze, usa i preset o ripristina."],["Preset personalizzati","Salva le impostazioni correnti come preset."],["Normalizzazione LUFS","Bilancia il volume percepito tra brani; analisi in tempo reale limitata a file locali fino a 32 MiB e 10 minuti."],["Presenza e bilanciamento","Regola presenza e bilanciamento dei canali."],["Compressore, riverbero, exciter","Attiva ogni effetto separatamente e regolane l’intensità."],["Tempo e intonazione","Regola il tempo e il mantenimento dell’intonazione."],["Dispositivi audio Windows","Mostra l’elenco dei dispositivi se supportato."],["Bassi, surround e guadagno","Regola i tre effetti controllando il volume."],["Ripristina effetti","Ripristina le impostazioni di miglioramento audio."],["DSP AudioWorklet sperimentale","Visibile solo quando il percorso sperimentale è disponibile."]],
"pt":[["Melhoria de som, equalizador e efeitos","O interruptor geral contorna efeitos sem apagar definições."],["Coexistência DSP / FxSound","Opções de encaminhamento quando disponíveis. Evite processamento duplo."],["Exportação Equalizer APO","Exporte definições do equalizador para uma ferramenta externa compatível."],["Equalizador de 10 bandas","Ajuste frequências, use predefinições ou reponha os valores."],["Predefinições personalizadas","Guarde definições atuais como predefinição."],["Normalização LUFS","Equilibre o volume percebido entre faixas; análise em tempo real limitada a ficheiros locais até 32 MiB e 10 minutos."],["Presença e balanço","Ajuste presença e balanço dos canais."],["Compressor, reverberação, excitador","Ative cada efeito separadamente e ajuste a intensidade."],["Tempo e altura tonal","Ajuste tempo e preservação da altura tonal."],["Dispositivos de áudio do Windows","Mostra a lista de dispositivos quando suportada."],["Graves, surround e ganho","Ajuste os três efeitos monitorizando o volume."],["Repor efeitos","Reponha as definições de melhoria de som."],["DSP AudioWorklet experimental","Visível apenas quando o percurso experimental está disponível."]],
"ru":[["Улучшение звука, эквалайзер и эффекты","Общий переключатель отключает обработку без удаления настроек."],["Совместная работа DSP / FxSound","Параметры маршрутизации при наличии поддержки. Избегайте двойной обработки."],["Экспорт Equalizer APO","Экспортируйте настройки эквалайзера для совместимой внешней программы."],["10-полосный эквалайзер","Регулируйте частоты, применяйте пресеты или сбрасывайте настройки."],["Пользовательские пресеты","Сохраните текущие настройки как пресет."],["Нормализация LUFS","Выравнивайте воспринимаемую громкость треков; анализ в реальном времени только для локальных файлов до 32 MiB и 10 минут."],["Присутствие и баланс","Настройте присутствие и баланс каналов."],["Компрессор, реверберация, эксайтер","Включайте эффекты по отдельности и регулируйте интенсивность."],["Темп и высота тона","Настройте темп и сохранение высоты тона."],["Аудиоустройства Windows","Показывает список устройств при наличии поддержки."],["Басы, объёмный звук и усиление","Настройте три эффекта, следя за громкостью."],["Сброс эффектов","Сбросьте настройки улучшения звука."],["Экспериментальный DSP AudioWorklet","Отображается только при доступности экспериментального пути."]],
"tr":[["Ses iyileştirme, ekolayzır ve efektler","Ana anahtar ayarları silmeden efektleri devre dışı bırakır."],["DSP / FxSound birlikte kullanım","Yönlendirme seçenekleri mevcutsa görünür. Çift işlemden kaçının."],["Equalizer APO dışa aktarımı","Ekolayzır ayarlarını uyumlu harici araç için dışa aktarın."],["10 bantlı ekolayzır","Frekansları ayarlayın; hazır ayarları kullanın veya sıfırlayın."],["Özel hazır ayarlar","Geçerli ayarları hazır ayar olarak kaydedin."],["LUFS normalizasyonu","Parçalar arasında algılanan ses yüksekliğini dengeleyin; canlı analiz en çok 32 MiB ve 10 dakikalık yerel dosyalarla sınırlıdır."],["Presence ve denge","Presence düzeyini ve kanal dengesini ayarlayın."],["Kompresör, yankı, exciter","Her efekti ayrı etkinleştirin ve miktarını ayarlayın."],["Tempo ve perde","Tempoyu ve perde korumasını ayarlayın."],["Windows ses aygıtları","Desteklendiğinde aygıt listesini gösterir."],["Bas, çevresel ses ve kazanç","Ses düzeyini izleyerek üç efekti ayarlayın."],["Efektleri sıfırla","Ses iyileştirme ayarlarını sıfırlayın."],["Deneysel AudioWorklet DSP","Yalnızca deneysel yol kullanılabilir olduğunda görünür."]],
"pl":[["Ulepszanie dźwięku, korektor i efekty","Główny przełącznik omija efekty bez kasowania ustawień."],["Współpraca DSP / FxSound","Opcje routingu pojawiają się, gdy są dostępne. Unikaj podwójnego przetwarzania."],["Eksport Equalizer APO","Eksportuj ustawienia korektora do zgodnego narzędzia zewnętrznego."],["Korektor 10-pasmowy","Reguluj częstotliwości, używaj presetów lub resetuj."],["Własne presety","Zapisz bieżące ustawienia jako preset."],["Normalizacja LUFS","Wyrównuj odczuwaną głośność utworów; analiza na żywo tylko dla plików lokalnych do 32 MiB i 10 minut."],["Obecność i balans","Reguluj obecność i balans kanałów."],["Kompresor, pogłos, exciter","Włączaj efekty oddzielnie i reguluj ich intensywność."],["Tempo i wysokość dźwięku","Reguluj tempo oraz zachowanie wysokości dźwięku."],["Urządzenia audio Windows","Wyświetla listę urządzeń, jeśli funkcja jest obsługiwana."],["Basy, dźwięk przestrzenny i wzmocnienie","Reguluj trzy efekty, kontrolując głośność."],["Resetuj efekty","Zresetuj ustawienia ulepszania dźwięku."],["Eksperymentalny DSP AudioWorklet","Widoczny tylko przy dostępnej ścieżce eksperymentalnej."]],
"nl":[["Geluidsverbetering, equalizer en effecten","De hoofdschakelaar omzeilt effecten zonder instellingen te wissen."],["DSP / FxSound naast elkaar","Routeringsopties indien beschikbaar. Vermijd dubbele verwerking."],["Equalizer APO-export","Exporteer equalizerinstellingen voor een compatibel extern programma."],["10-bands equalizer","Pas frequenties aan, gebruik presets of herstel standaardwaarden."],["Eigen presets","Sla huidige instellingen op als preset."],["LUFS-normalisatie","Breng ervaren luidheid van nummers in balans; liveanalyse alleen voor lokale bestanden tot 32 MiB en 10 minuten."],["Presence en balans","Pas presence en kanaalbalans aan."],["Compressor, galm, exciter","Schakel effecten afzonderlijk in en stel de sterkte in."],["Tempo en toonhoogte","Pas tempo en behoud van toonhoogte aan."],["Windows-audioapparaten","Toont apparatenlijst indien ondersteund."],["Bas, surround en versterking","Pas de drie effecten aan en bewaak het volume."],["Effecten herstellen","Herstel de instellingen voor geluidsverbetering."],["Experimentele AudioWorklet-DSP","Alleen zichtbaar als het experimentele pad beschikbaar is."]],
"sv":[["Ljudförbättring, equalizer och effekter","Huvudreglaget förbikopplar effekter utan att radera inställningarna."],["DSP / FxSound tillsammans","Routningsalternativ när tillgängliga. Undvik dubbel bearbetning."],["Equalizer APO-export","Exportera equalizerinställningar till ett kompatibelt externt verktyg."],["10-bands equalizer","Justera frekvenser, använd förinställningar eller återställ."],["Egna förinställningar","Spara aktuella inställningar som en förinställning."],["LUFS-normalisering","Jämna ut upplevd ljudstyrka mellan spår; liveanalys begränsas till lokala filer på högst 32 MiB och 10 minuter."],["Närvaro och balans","Justera närvaro och kanalbalans."],["Kompressor, efterklang, exciter","Aktivera effekter separat och ställ in styrkan."],["Tempo och tonhöjd","Justera tempo och bevarande av tonhöjd."],["Windows-ljudenheter","Visar enhetslistan när funktionen stöds."],["Bas, surround och förstärkning","Justera de tre effekterna medan du övervakar volymen."],["Återställ effekter","Återställ ljudförbättringens inställningar."],["Experimentell AudioWorklet-DSP","Visas endast när den experimentella signalvägen är tillgänglig."]],
"da":[["Lydforbedring, equalizer og effekter","Hovedkontakten omgår effekter uden at slette indstillinger."],["DSP / FxSound sammen","Routingsmuligheder når tilgængelige. Undgå dobbelt behandling."],["Equalizer APO-eksport","Eksportér equalizerindstillinger til et kompatibelt eksternt værktøj."],["10-bånds equalizer","Justér frekvenser, brug forudindstillinger eller nulstil."],["Egne forudindstillinger","Gem aktuelle indstillinger som en forudindstilling."],["LUFS-normalisering","Udjævn oplevet lydstyrke mellem spor; liveanalyse kun for lokale filer på op til 32 MiB og 10 minutter."],["Presence og balance","Justér presence og kanalbalance."],["Kompressor, rumklang, exciter","Aktivér effekter separat og justér styrken."],["Tempo og tonehøjde","Justér tempo og bevarelse af tonehøjde."],["Windows-lydenheder","Viser enhedslisten, når funktionen understøttes."],["Bas, surround og forstærkning","Justér de tre effekter, mens du holder øje med lydstyrken."],["Nulstil effekter","Nulstil lydforbedringens indstillinger."],["Eksperimentel AudioWorklet-DSP","Vises kun, når den eksperimentelle signalvej er tilgængelig."]],
"no":[["Lydforbedring, equalizer og effekter","Hovedbryteren omgår effektene uten å slette innstillingene."],["DSP / FxSound sammen","Rutingsvalg når tilgjengelige. Unngå dobbel behandling."],["Equalizer APO-eksport","Eksporter equalizerinnstillinger til et kompatibelt eksternt verktøy."],["10-bånds equalizer","Juster frekvenser, bruk forhåndsinnstillinger eller tilbakestill."],["Egne forhåndsinnstillinger","Lagre gjeldende innstillinger som en forhåndsinnstilling."],["LUFS-normalisering","Jevn ut opplevd lydstyrke mellom spor; sanntidsanalyse bare for lokale filer på opptil 32 MiB og 10 minutter."],["Presence og balanse","Juster presence og kanalbalanse."],["Kompressor, romklang, exciter","Aktiver effekter separat og juster styrken."],["Tempo og tonehøyde","Juster tempo og bevaring av tonehøyde."],["Windows-lydenheter","Viser enhetslisten når funksjonen støttes."],["Bass, surround og forsterkning","Juster de tre effektene mens du følger med på lydstyrken."],["Tilbakestill effekter","Tilbakestill lydforbedringens innstillinger."],["Eksperimentell AudioWorklet-DSP","Vises bare når den eksperimentelle signalveien er tilgjengelig."]],
"fi":[["Äänenparannus, taajuuskorjain ja tehosteet","Pääkytkin ohittaa tehosteet poistamatta asetuksia."],["DSP / FxSound rinnakkain","Reititysvalinnat käytettävyyden mukaan. Vältä kaksinkertaista käsittelyä."],["Equalizer APO -vienti","Vie taajuuskorjaimen asetukset yhteensopivaan ulkoiseen työkaluun."],["10-kaistainen taajuuskorjain","Säädä taajuuksia, käytä esiasetuksia tai palauta oletukset."],["Omat esiasetukset","Tallenna nykyiset asetukset esiasetukseksi."],["LUFS-normalisointi","Tasaa kappaleiden koettua äänekkyyttä; reaaliaikainen analyysi vain enintään 32 MiB:n ja 10 minuutin paikallisille tiedostoille."],["Presence ja tasapaino","Säädä presence-tehostetta ja kanavatasapainoa."],["Kompressori, kaiku, exciter","Ota tehosteet käyttöön erikseen ja säädä voimakkuutta."],["Tempo ja sävelkorkeus","Säädä tempoa ja sävelkorkeuden säilyttämistä."],["Windowsin äänilaitteet","Näyttää laiteluettelon, jos toimintoa tuetaan."],["Basso, tilaääni ja vahvistus","Säädä kolmea tehostetta äänenvoimakkuutta seuraten."],["Palauta tehosteet","Palauta äänenparannuksen asetukset."],["Kokeellinen AudioWorklet-DSP","Näkyy vain, kun kokeellinen reitti on käytettävissä."]],
"cs":[["Vylepšení zvuku, ekvalizér a efekty","Hlavní přepínač obchází efekty bez smazání nastavení."],["Současné použití DSP / FxSound","Možnosti směrování podle dostupnosti. Zabraňte dvojímu zpracování."],["Export Equalizer APO","Exportujte nastavení ekvalizéru pro kompatibilní externí nástroj."],["10pásmový ekvalizér","Upravte frekvence, použijte předvolby nebo obnovte výchozí hodnoty."],["Vlastní předvolby","Uložte aktuální nastavení jako předvolbu."],["Normalizace LUFS","Vyrovnávejte vnímanou hlasitost skladeb; živá analýza jen pro místní soubory do 32 MiB a 10 minut."],["Presence a vyvážení","Upravte presence a vyvážení kanálů."],["Kompresor, dozvuk, exciter","Zapněte efekty zvlášť a nastavte intenzitu."],["Tempo a výška tónu","Nastavte tempo a zachování výšky tónu."],["Zvuková zařízení Windows","Zobrazí seznam zařízení, pokud je podporován."],["Basy, prostorový zvuk a zesílení","Upravte tři efekty a sledujte hlasitost."],["Obnovit efekty","Obnovte nastavení vylepšení zvuku."],["Experimentální DSP AudioWorklet","Viditelné pouze při dostupnosti experimentální cesty."]],
"sk":[["Vylepšenie zvuku, ekvalizér a efekty","Hlavný prepínač obchádza efekty bez odstránenia nastavení."],["Súčasné použitie DSP / FxSound","Možnosti smerovania podľa dostupnosti. Vyhnite sa dvojitému spracovaniu."],["Export Equalizer APO","Exportujte nastavenia ekvalizéra pre kompatibilný externý nástroj."],["10-pásmový ekvalizér","Upravte frekvencie, použite predvoľby alebo obnovte predvolené hodnoty."],["Vlastné predvoľby","Uložte aktuálne nastavenia ako predvoľbu."],["Normalizácia LUFS","Vyrovnávajte vnímanú hlasitosť skladieb; živá analýza len pre lokálne súbory do 32 MiB a 10 minút."],["Presence a vyváženie","Upravte presence a vyváženie kanálov."],["Kompresor, dozvuk, exciter","Zapnite efekty samostatne a nastavte intenzitu."],["Tempo a výška tónu","Nastavte tempo a zachovanie výšky tónu."],["Zvukové zariadenia Windows","Zobrazuje zoznam zariadení, ak je podporovaný."],["Basy, priestorový zvuk a zosilnenie","Upravte tri efekty a sledujte hlasitosť."],["Obnoviť efekty","Obnovte nastavenia vylepšenia zvuku."],["Experimentálny DSP AudioWorklet","Viditeľné len pri dostupnosti experimentálnej cesty."]],
"hu":[["Hangjavítás, hangszínszabályzó és effektek","A főkapcsoló megkerüli az effekteket a beállítások törlése nélkül."],["DSP / FxSound együttes használata","Útválasztási lehetőségek elérhetőség esetén. Kerülje a kettős feldolgozást."],["Equalizer APO-exportálás","Exportálja a hangszínszabályzó beállításait kompatibilis külső eszközhöz."],["10 sávos hangszínszabályzó","Állítsa be a frekvenciákat, használjon előbeállításokat vagy állítsa vissza az értékeket."],["Saját előbeállítások","Mentse a jelenlegi beállításokat előbeállításként."],["LUFS-normalizálás","Egyenlítse ki a számok érzékelt hangosságát; élő elemzés csak legfeljebb 32 MiB-os és 10 perces helyi fájlokra."],["Presence és balansz","Állítsa be a presence effektet és a csatornák balanszát."],["Kompresszor, zengetés, exciter","Kapcsolja be külön az effekteket és állítsa be az erősségüket."],["Tempó és hangmagasság","Állítsa be a tempót és a hangmagasság megőrzését."],["Windows hangeszközök","Megjeleníti az eszközlistát, ha támogatott."],["Basszus, térhangzás és erősítés","Állítsa be a három effektet a hangerő figyelése mellett."],["Effektek visszaállítása","Állítsa vissza a hangjavítás beállításait."],["Kísérleti AudioWorklet DSP","Csak a kísérleti útvonal elérhetősége esetén látható."]],
"ro":[["Îmbunătățire audio, egalizator și efecte","Comutatorul general ocolește efectele fără a șterge setările."],["Coexistență DSP / FxSound","Opțiuni de rutare când sunt disponibile. Evitați procesarea dublă."],["Export Equalizer APO","Exportați setările egalizatorului pentru un instrument extern compatibil."],["Egalizator cu 10 benzi","Reglați frecvențele, folosiți presetări sau resetați."],["Presetări personalizate","Salvați setările actuale ca presetare."],["Normalizare LUFS","Echilibrați volumul perceput între piese; analiza în timp real doar pentru fișiere locale de până la 32 MiB și 10 minute."],["Prezență și balans","Reglați prezența și balansul canalelor."],["Compresor, reverberație, exciter","Activați separat efectele și reglați intensitatea."],["Tempo și înălțime tonală","Reglați tempoul și păstrarea înălțimii tonale."],["Dispozitive audio Windows","Afișează lista dispozitivelor dacă este acceptată."],["Bas, sunet surround și amplificare","Reglați cele trei efecte monitorizând volumul."],["Resetare efecte","Resetați setările de îmbunătățire audio."],["DSP AudioWorklet experimental","Vizibil numai când traseul experimental este disponibil."]],
"uk":[["Покращення звуку, еквалайзер та ефекти","Головний перемикач обходить ефекти без видалення налаштувань."],["Спільна робота DSP / FxSound","Параметри маршрутизації за наявності підтримки. Уникайте подвійної обробки."],["Експорт Equalizer APO","Експортуйте налаштування еквалайзера для сумісного зовнішнього інструмента."],["10-смуговий еквалайзер","Регулюйте частоти, використовуйте пресети або скидайте налаштування."],["Власні пресети","Збережіть поточні налаштування як пресет."],["Нормалізація LUFS","Вирівнюйте сприйману гучність композицій; аналіз у реальному часі лише для локальних файлів до 32 MiB і 10 хвилин."],["Присутність і баланс","Регулюйте присутність і баланс каналів."],["Компресор, реверберація, ексайтер","Увімкніть ефекти окремо та налаштуйте інтенсивність."],["Темп і висота тону","Налаштуйте темп і збереження висоти тону."],["Аудіопристрої Windows","Показує список пристроїв за наявності підтримки."],["Баси, об’ємний звук і підсилення","Регулюйте три ефекти, стежачи за гучністю."],["Скинути ефекти","Скиньте налаштування покращення звуку."],["Експериментальний DSP AudioWorklet","Видимий лише за доступності експериментального шляху."]]
};
// R5: complete actual Home and core playlist guide rows in every supported locale.
const homeMusicGuideIds=["homeNowTitle","homeQueueTitle","homeWorkspacesTitle","homeCatalogTitle","btnTogglePlaylist","playlistFolder","playlistDuplicates","playlistSearch","btnVisPicker","btnSleep"];
const homeMusicGuideLocales={
  "fr": [
    [
      "Lecture en cours",
      "Informations et commandes du média actuel ; la navigation ne lance pas la lecture."
    ],
    [
      "File d’attente",
      "Nombre réel d’éléments dans les files de musique et de vidéo."
    ],
    [
      "Espaces de travail",
      "Cartes de navigation vers les espaces de travail de l’application."
    ],
    [
      "Catalogue multimédia",
      "Indexer un dossier local sélectionné sans modifier les fichiers."
    ],
    [
      "Liste de lecture et organisation musicale",
      "Ouvrez la liste pour ajouter, retirer et compléter les informations des morceaux."
    ],
    [
      "Importer un dossier musical",
      "Choisissez un dossier local. Ajoute jusqu’à 2 000 fichiers sans chemins en double ni lecture automatique. Annulez l’analyse avant l’importation."
    ],
    [
      "Vérifier les chemins en double",
      "Affiche les morceaux ayant le même chemin. Ne supprime ni fichiers ni entrées."
    ],
    [
      "Rechercher dans la liste musicale",
      "Filtrez par titre, artiste, album et nom de fichier sans modifier la file ni l’ordre de lecture."
    ],
    [
      "Visualisations musicales",
      "Choisissez une visualisation du son en cours de lecture."
    ],
    [
      "Minuteur de veille",
      "Choisissez quand arrêter la lecture."
    ]
  ],
  "de": [
    [
      "Aktuelle Wiedergabe",
      "Informationen und Bedienelemente zum aktuellen Medium; die Navigation startet keine Wiedergabe."
    ],
    [
      "Medienwarteschlange",
      "Anzahl der tatsächlich vorhandenen Musik- und Videoeinträge in den Warteschlangen."
    ],
    [
      "Arbeitsbereiche",
      "Navigationskarten für die Arbeitsbereiche der Anwendung."
    ],
    [
      "Medienbibliothek",
      "Einen ausgewählten lokalen Ordner indizieren, ohne Dateien zu verändern."
    ],
    [
      "Wiedergabeliste und Musikverwaltung",
      "Öffnen Sie die Liste, um Titel hinzuzufügen, zu entfernen und Titelinformationen zu ergänzen."
    ],
    [
      "Musikordner importieren",
      "Wählen Sie einen lokalen Ordner. Fügt bis zu 2.000 Dateien ohne doppelte Pfade oder automatische Wiedergabe hinzu. Brechen Sie den Scan vor dem Import ab."
    ],
    [
      "Doppelte Dateipfade prüfen",
      "Zeigt Titel mit demselben Pfad. Löscht weder Dateien noch Einträge."
    ],
    [
      "Musikwiedergabeliste durchsuchen",
      "Nach Titel, Interpret, Album und Dateiname filtern, ohne Warteschlange oder Wiedergabereihenfolge zu ändern."
    ],
    [
      "Musikvisualisierungen",
      "Wählen Sie eine Visualisierung für den wiedergegebenen Ton."
    ],
    [
      "Einschlaftimer",
      "Legen Sie fest, wann die Wiedergabe endet."
    ]
  ],
  "es": [
    [
      "Reproducción actual",
      "Información y controles del medio actual; navegar no inicia la reproducción."
    ],
    [
      "Cola multimedia",
      "Recuento de las entradas reales en las colas de música y vídeo."
    ],
    [
      "Espacios de trabajo",
      "Tarjetas de navegación a los espacios de trabajo de la aplicación."
    ],
    [
      "Catálogo multimedia",
      "Indexa una carpeta local seleccionada sin modificar los archivos."
    ],
    [
      "Lista y organización musical",
      "Abre la lista para añadir, quitar y completar los datos de las pistas."
    ],
    [
      "Importar carpeta de música",
      "Selecciona una carpeta local. Añade hasta 2000 archivos sin rutas duplicadas ni reproducción automática. Cancela el análisis antes de importar."
    ],
    [
      "Revisar rutas duplicadas",
      "Muestra las pistas con la misma ruta. No elimina archivos ni entradas."
    ],
    [
      "Buscar en la lista musical",
      "Filtra por título, artista, álbum y nombre de archivo sin cambiar la cola ni el orden de reproducción."
    ],
    [
      "Visualizaciones musicales",
      "Elige una visualización para el audio que se está reproduciendo."
    ],
    [
      "Temporizador de apagado",
      "Elige cuándo debe detenerse la reproducción."
    ]
  ],
  "it": [
    [
      "In riproduzione",
      "Informazioni e comandi del contenuto corrente; la navigazione non avvia la riproduzione."
    ],
    [
      "Coda multimediale",
      "Conteggio delle voci effettive nelle code musicali e video."
    ],
    [
      "Aree di lavoro",
      "Schede di navigazione verso le aree di lavoro dell’applicazione."
    ],
    [
      "Catalogo multimediale",
      "Indicizza una cartella locale selezionata senza modificare i file."
    ],
    [
      "Playlist e organizzazione musicale",
      "Apri la playlist per aggiungere, rimuovere e completare le informazioni dei brani."
    ],
    [
      "Importa cartella musicale",
      "Scegli una cartella locale. Aggiunge fino a 2000 file senza percorsi duplicati né riproduzione automatica. Annulla la scansione prima dell’importazione."
    ],
    [
      "Controlla percorsi duplicati",
      "Mostra i brani con lo stesso percorso. Non elimina file né voci."
    ],
    [
      "Cerca nella playlist musicale",
      "Filtra titolo, artista, album e nome del file senza cambiare coda o ordine di riproduzione."
    ],
    [
      "Visualizzazioni musicali",
      "Scegli una visualizzazione per l’audio in riproduzione."
    ],
    [
      "Timer di sospensione",
      "Scegli quando interrompere la riproduzione."
    ]
  ],
  "pt": [
    [
      "Em reprodução",
      "Informações e controlos do conteúdo atual; a navegação não inicia a reprodução."
    ],
    [
      "Fila multimédia",
      "Contagem das entradas reais nas filas de música e vídeo."
    ],
    [
      "Áreas de trabalho",
      "Cartões de navegação para as áreas de trabalho da aplicação."
    ],
    [
      "Catálogo multimédia",
      "Indexa uma pasta local selecionada sem modificar ficheiros."
    ],
    [
      "Lista de reprodução e organização musical",
      "Abra a lista para adicionar, remover e completar informações das faixas."
    ],
    [
      "Importar pasta de música",
      "Escolha uma pasta local. Adiciona até 2000 ficheiros sem caminhos duplicados nem reprodução automática. Cancele a análise antes de importar."
    ],
    [
      "Rever caminhos duplicados",
      "Mostra faixas com o mesmo caminho. Não elimina ficheiros nem entradas."
    ],
    [
      "Pesquisar na lista de música",
      "Filtre por título, artista, álbum e nome de ficheiro sem alterar a fila ou a ordem de reprodução."
    ],
    [
      "Visualizações musicais",
      "Escolha uma visualização para o áudio em reprodução."
    ],
    [
      "Temporizador de suspensão",
      "Escolha quando parar a reprodução."
    ]
  ],
  "ru": [
    [
      "Сейчас воспроизводится",
      "Сведения и элементы управления текущим медиафайлом; переход по разделам не запускает воспроизведение."
    ],
    [
      "Очередь медиа",
      "Фактическое число элементов в очередях музыки и видео."
    ],
    [
      "Рабочие области",
      "Карточки перехода в рабочие области приложения."
    ],
    [
      "Медиакаталог",
      "Индексирование выбранной локальной папки без изменения файлов."
    ],
    [
      "Плейлист и организация музыки",
      "Откройте список для добавления и удаления композиций и дополнения сведений о них."
    ],
    [
      "Импорт папки с музыкой",
      "Выберите локальную папку. Добавляет до 2000 файлов без повторяющихся путей и автоматического воспроизведения. Отмените сканирование перед импортом."
    ],
    [
      "Проверка повторяющихся путей",
      "Показывает композиции с одинаковым путём. Не удаляет файлы или записи."
    ],
    [
      "Поиск в музыкальном плейлисте",
      "Фильтр по названию, исполнителю, альбому и имени файла без изменения очереди или порядка воспроизведения."
    ],
    [
      "Музыкальные визуализации",
      "Выберите визуализацию воспроизводимого звука."
    ],
    [
      "Таймер сна",
      "Укажите время остановки воспроизведения."
    ]
  ],
  "tr": [
    [
      "Şimdi oynatılıyor",
      "Geçerli medyanın bilgileri ve denetimleri; gezinme oynatmayı başlatmaz."
    ],
    [
      "Medya kuyruğu",
      "Müzik ve video kuyruklarındaki gerçek öğe sayıları."
    ],
    [
      "Çalışma alanları",
      "Uygulamanın çalışma alanlarına geçiş kartları."
    ],
    [
      "Medya kataloğu",
      "Seçilen yerel klasörü dosyaları değiştirmeden dizine ekler."
    ],
    [
      "Çalma listesi ve müzik düzenleme",
      "Parça eklemek, kaldırmak ve bilgilerini tamamlamak için listeyi açın."
    ],
    [
      "Müzik klasörünü içe aktar",
      "Yerel bir klasör seçin. Yinelenen yollar veya otomatik oynatma olmadan en fazla 2000 dosya ekler. İçe aktarmadan önce taramayı iptal edin."
    ],
    [
      "Yinelenen yolları incele",
      "Aynı yola sahip parçaları gösterir. Dosyaları veya kayıtları silmez."
    ],
    [
      "Müzik listesinde ara",
      "Kuyruğu veya oynatma sırasını değiştirmeden başlığa, sanatçıya, albüme ve dosya adına göre filtreleyin."
    ],
    [
      "Müzik görselleştirmeleri",
      "Çalan ses için bir görselleştirme seçin."
    ],
    [
      "Uyku zamanlayıcısı",
      "Oynatmanın ne zaman duracağını seçin."
    ]
  ],
  "pl": [
    [
      "Teraz odtwarzane",
      "Informacje i sterowanie bieżącym medium; nawigacja nie uruchamia odtwarzania."
    ],
    [
      "Kolejka multimediów",
      "Rzeczywista liczba pozycji w kolejkach muzyki i wideo."
    ],
    [
      "Obszary robocze",
      "Karty nawigacyjne do obszarów roboczych aplikacji."
    ],
    [
      "Katalog multimediów",
      "Indeksuje wybrany folder lokalny bez modyfikowania plików."
    ],
    [
      "Lista odtwarzania i organizacja muzyki",
      "Otwórz listę, aby dodawać i usuwać utwory oraz uzupełniać ich informacje."
    ],
    [
      "Importuj folder muzyki",
      "Wybierz folder lokalny. Dodaje do 2000 plików bez powtarzających się ścieżek i automatycznego odtwarzania. Anuluj skanowanie przed importem."
    ],
    [
      "Sprawdź powtarzające się ścieżki",
      "Wyświetla utwory o tej samej ścieżce. Nie usuwa plików ani wpisów."
    ],
    [
      "Szukaj na liście muzyki",
      "Filtruj według tytułu, wykonawcy, albumu i nazwy pliku bez zmiany kolejki ani kolejności odtwarzania."
    ],
    [
      "Wizualizacje muzyczne",
      "Wybierz wizualizację odtwarzanego dźwięku."
    ],
    [
      "Wyłącznik czasowy",
      "Wybierz, kiedy odtwarzanie ma się zatrzymać."
    ]
  ],
  "nl": [
    [
      "Nu aan het afspelen",
      "Informatie en bediening van de huidige media; navigeren start het afspelen niet."
    ],
    [
      "Mediawachtrij",
      "Werkelijke aantallen items in de muziek- en videowachtrijen."
    ],
    [
      "Werkruimten",
      "Navigatiekaarten naar de werkruimten van de toepassing."
    ],
    [
      "Mediacatalogus",
      "Indexeer een geselecteerde lokale map zonder bestanden te wijzigen."
    ],
    [
      "Afspeellijst en muziekbeheer",
      "Open de lijst om nummers toe te voegen, te verwijderen en informatie aan te vullen."
    ],
    [
      "Muziekmap importeren",
      "Kies een lokale map. Voegt maximaal 2000 bestanden toe zonder dubbele paden of automatisch afspelen. Annuleer de scan vóór het importeren."
    ],
    [
      "Dubbele paden controleren",
      "Toont nummers met hetzelfde pad. Verwijdert geen bestanden of vermeldingen."
    ],
    [
      "Muziekafspeellijst doorzoeken",
      "Filter op titel, artiest, album en bestandsnaam zonder de wachtrij of afspeelvolgorde te wijzigen."
    ],
    [
      "Muziekvisualisaties",
      "Kies een visualisatie voor het geluid dat wordt afgespeeld."
    ],
    [
      "Slaaptimer",
      "Kies wanneer het afspelen stopt."
    ]
  ],
  "sv": [
    [
      "Spelas nu",
      "Information och kontroller för aktuellt medium; navigering startar inte uppspelning."
    ],
    [
      "Mediekö",
      "Faktiskt antal objekt i musik- och videoköerna."
    ],
    [
      "Arbetsytor",
      "Navigeringskort till programmets arbetsytor."
    ],
    [
      "Mediekatalog",
      "Indexera en vald lokal mapp utan att ändra filerna."
    ],
    [
      "Spellista och musikhantering",
      "Öppna listan för att lägga till, ta bort och komplettera låtinformation."
    ],
    [
      "Importera musikmapp",
      "Välj en lokal mapp. Lägger till högst 2000 filer utan dubbla sökvägar eller automatisk uppspelning. Avbryt skanningen före importen."
    ],
    [
      "Granska dubbla sökvägar",
      "Visar låtar med samma sökväg. Tar inte bort filer eller poster."
    ],
    [
      "Sök i musikspellistan",
      "Filtrera titel, artist, album och filnamn utan att ändra kön eller uppspelningsordningen."
    ],
    [
      "Musikvisualiseringar",
      "Välj en visualisering för ljudet som spelas upp."
    ],
    [
      "Insomningstimer",
      "Välj när uppspelningen ska stanna."
    ]
  ],
  "da": [
    [
      "Afspilles nu",
      "Oplysninger og betjening for det aktuelle medie; navigation starter ikke afspilning."
    ],
    [
      "Mediekø",
      "Det faktiske antal elementer i musik- og videokøerne."
    ],
    [
      "Arbejdsområder",
      "Navigationskort til programmets arbejdsområder."
    ],
    [
      "Mediekatalog",
      "Indeksér en valgt lokal mappe uden at ændre filerne."
    ],
    [
      "Afspilningsliste og musikstyring",
      "Åbn listen for at tilføje, fjerne og supplere oplysninger om numre."
    ],
    [
      "Importér musikmappe",
      "Vælg en lokal mappe. Tilføjer op til 2000 filer uden dublerede stier eller automatisk afspilning. Annuller scanningen inden importen."
    ],
    [
      "Gennemgå dublerede stier",
      "Viser numre med samme sti. Sletter hverken filer eller poster."
    ],
    [
      "Søg i musiklisten",
      "Filtrér titel, kunstner, album og filnavn uden at ændre køen eller afspilningsrækkefølgen."
    ],
    [
      "Musikvisualiseringer",
      "Vælg en visualisering af den lyd, der afspilles."
    ],
    [
      "Dvaletimer",
      "Vælg, hvornår afspilningen skal stoppe."
    ]
  ],
  "no": [
    [
      "Spilles nå",
      "Informasjon og kontroller for gjeldende medium; navigering starter ikke avspilling."
    ],
    [
      "Mediekø",
      "Faktisk antall elementer i musikk- og videokøene."
    ],
    [
      "Arbeidsområder",
      "Navigasjonskort til programmets arbeidsområder."
    ],
    [
      "Mediekatalog",
      "Indekser en valgt lokal mappe uten å endre filene."
    ],
    [
      "Spilleliste og musikkorganisering",
      "Åpne listen for å legge til, fjerne og utfylle informasjon om spor."
    ],
    [
      "Importer musikkmappe",
      "Velg en lokal mappe. Legger til opptil 2000 filer uten dupliserte stier eller automatisk avspilling. Avbryt skanningen før import."
    ],
    [
      "Kontroller dupliserte stier",
      "Viser spor med samme sti. Sletter verken filer eller oppføringer."
    ],
    [
      "Søk i musikklisten",
      "Filtrer på tittel, artist, album og filnavn uten å endre køen eller avspillingsrekkefølgen."
    ],
    [
      "Musikkvisualiseringer",
      "Velg en visualisering for lyden som spilles av."
    ],
    [
      "Innsovningstimer",
      "Velg når avspillingen skal stoppe."
    ]
  ],
  "fi": [
    [
      "Nyt toistetaan",
      "Nykyisen median tiedot ja ohjaimet; siirtyminen ei käynnistä toistoa."
    ],
    [
      "Mediajono",
      "Musiikki- ja videojonojen kohteiden todelliset määrät."
    ],
    [
      "Työtilat",
      "Sovelluksen työtiloihin johtavat navigointikortit."
    ],
    [
      "Mediakatalogi",
      "Indeksoi valittu paikallinen kansio muuttamatta tiedostoja."
    ],
    [
      "Soittolista ja musiikin järjestely",
      "Avaa lista kappaleiden lisäämistä, poistamista ja tietojen täydentämistä varten."
    ],
    [
      "Tuo musiikkikansio",
      "Valitse paikallinen kansio. Lisää enintään 2000 tiedostoa ilman päällekkäisiä polkuja tai automaattista toistoa. Peruuta skannaus ennen tuontia."
    ],
    [
      "Tarkista päällekkäiset polut",
      "Näyttää kappaleet, joilla on sama polku. Ei poista tiedostoja eikä merkintöjä."
    ],
    [
      "Hae musiikin soittolistalta",
      "Suodata nimen, esittäjän, albumin ja tiedostonimen mukaan muuttamatta jonoa tai toistojärjestystä."
    ],
    [
      "Musiikkivisualisoinnit",
      "Valitse toistettavan äänen visualisointi."
    ],
    [
      "Uniajastin",
      "Valitse, milloin toisto pysäytetään."
    ]
  ],
  "cs": [
    [
      "Právě se přehrává",
      "Informace a ovládání aktuálního média; navigace nespouští přehrávání."
    ],
    [
      "Fronta médií",
      "Skutečné počty položek ve frontách hudby a videa."
    ],
    [
      "Pracovní prostory",
      "Navigační karty do pracovních prostorů aplikace."
    ],
    [
      "Katalog médií",
      "Indexuje vybranou místní složku bez změny souborů."
    ],
    [
      "Seznam skladeb a organizace hudby",
      "Otevřete seznam pro přidávání, odebírání a doplnění údajů o skladbách."
    ],
    [
      "Importovat složku hudby",
      "Vyberte místní složku. Přidá až 2000 souborů bez duplicitních cest a automatického přehrávání. Před importem zrušte skenování."
    ],
    [
      "Kontrola duplicitních cest",
      "Zobrazí skladby se stejnou cestou. Neodstraňuje soubory ani položky."
    ],
    [
      "Hledat v seznamu hudby",
      "Filtrujte podle názvu, interpreta, alba a názvu souboru bez změny fronty či pořadí přehrávání."
    ],
    [
      "Hudební vizualizace",
      "Vyberte vizualizaci přehrávaného zvuku."
    ],
    [
      "Časovač vypnutí",
      "Zvolte, kdy se má přehrávání zastavit."
    ]
  ],
  "sk": [
    [
      "Práve sa prehráva",
      "Informácie a ovládanie aktuálneho média; navigácia nespúšťa prehrávanie."
    ],
    [
      "Front médií",
      "Skutočné počty položiek vo frontoch hudby a videa."
    ],
    [
      "Pracovné priestory",
      "Navigačné karty do pracovných priestorov aplikácie."
    ],
    [
      "Katalóg médií",
      "Indexuje vybraný miestny priečinok bez zmeny súborov."
    ],
    [
      "Zoznam skladieb a organizácia hudby",
      "Otvorte zoznam na pridávanie, odoberanie a dopĺňanie údajov o skladbách."
    ],
    [
      "Importovať priečinok hudby",
      "Vyberte miestny priečinok. Pridá až 2000 súborov bez duplicitných ciest alebo automatického prehrávania. Pred importom zrušte skenovanie."
    ],
    [
      "Kontrola duplicitných ciest",
      "Zobrazí skladby s rovnakou cestou. Neodstraňuje súbory ani položky."
    ],
    [
      "Hľadať v zozname hudby",
      "Filtrujte podľa názvu, interpreta, albumu a názvu súboru bez zmeny frontu alebo poradia prehrávania."
    ],
    [
      "Hudobné vizualizácie",
      "Vyberte vizualizáciu prehrávaného zvuku."
    ],
    [
      "Časovač vypnutia",
      "Zvoľte, kedy sa má prehrávanie zastaviť."
    ]
  ],
  "hu": [
    [
      "Most játszott",
      "Az aktuális média adatai és vezérlői; a navigáció nem indítja el a lejátszást."
    ],
    [
      "Médiasor",
      "A zene- és videóvárólista elemeinek tényleges száma."
    ],
    [
      "Munkaterületek",
      "Navigációs kártyák az alkalmazás munkaterületeihez."
    ],
    [
      "Médiakatalógus",
      "A kiválasztott helyi mappa indexelése a fájlok módosítása nélkül."
    ],
    [
      "Lejátszási lista és zenerendezés",
      "Nyissa meg a listát számok hozzáadásához, eltávolításához és adatainak kiegészítéséhez."
    ],
    [
      "Zenei mappa importálása",
      "Válasszon helyi mappát. Legfeljebb 2000 fájlt ad hozzá ismétlődő elérési utak és automatikus lejátszás nélkül. Importálás előtt szakítsa meg a keresést."
    ],
    [
      "Ismétlődő elérési utak ellenőrzése",
      "Azonos elérési útvonalú számokat mutat. Nem töröl fájlokat vagy bejegyzéseket."
    ],
    [
      "Keresés a zenei listában",
      "Szűrés cím, előadó, album és fájlnév alapján a várólista vagy lejátszási sorrend módosítása nélkül."
    ],
    [
      "Zenei vizualizációk",
      "Válasszon vizualizációt a lejátszott hanghoz."
    ],
    [
      "Elalvásidőzítő",
      "Válassza ki, mikor álljon le a lejátszás."
    ]
  ],
  "ro": [
    [
      "În redare",
      "Informații și comenzi pentru conținutul curent; navigarea nu pornește redarea."
    ],
    [
      "Coadă media",
      "Numărul real de elemente din cozile de muzică și video."
    ],
    [
      "Spații de lucru",
      "Carduri de navigare către spațiile de lucru ale aplicației."
    ],
    [
      "Catalog media",
      "Indexează un dosar local selectat fără a modifica fișierele."
    ],
    [
      "Listă de redare și organizarea muzicii",
      "Deschideți lista pentru a adăuga, elimina și completa informațiile pieselor."
    ],
    [
      "Importă dosarul de muzică",
      "Alegeți un dosar local. Adaugă până la 2000 de fișiere fără căi duplicate sau redare automată. Anulați scanarea înainte de import."
    ],
    [
      "Verifică traseele duplicate",
      "Afișează piesele cu aceeași cale. Nu șterge fișiere sau intrări."
    ],
    [
      "Caută în lista de muzică",
      "Filtrați după titlu, artist, album și numele fișierului fără a modifica ordinea de redare sau coada."
    ],
    [
      "Vizualizări muzicale",
      "Alegeți o vizualizare pentru sunetul redat."
    ],
    [
      "Temporizator de oprire",
      "Alegeți când să se oprească redarea."
    ]
  ],
  "uk": [
    [
      "Зараз відтворюється",
      "Відомості й елементи керування поточним медіа; навігація не запускає відтворення."
    ],
    [
      "Черга медіа",
      "Фактична кількість елементів у чергах музики та відео."
    ],
    [
      "Робочі області",
      "Навігаційні картки для робочих областей програми."
    ],
    [
      "Медіакаталог",
      "Індексує вибрану локальну папку без зміни файлів."
    ],
    [
      "Список відтворення та впорядкування музики",
      "Відкрийте список для додавання, вилучення й доповнення відомостей про композиції."
    ],
    [
      "Імпортувати папку з музикою",
      "Виберіть локальну папку. Додає до 2000 файлів без повторюваних шляхів і автоматичного відтворення. Скасуйте сканування перед імпортом."
    ],
    [
      "Перевірка повторюваних шляхів",
      "Показує композиції з однаковим шляхом. Не видаляє файли або записи."
    ],
    [
      "Пошук у музичному списку",
      "Фільтруйте за назвою, виконавцем, альбомом та іменем файлу без зміни черги чи порядку відтворення."
    ],
    [
      "Музичні візуалізації",
      "Виберіть візуалізацію звуку, що відтворюється."
    ],
    [
      "Таймер сну",
      "Виберіть, коли зупинити відтворення."
    ]
  ]
};
// R5: remaining Music workspace guide routes, explicit per-locale copy.
const musicWorkspaceGuideIds=["vpPasteUrl","btnUrl","btnMic","crossfade","vpImportM3u","vpSavePl","btnTestTone","mixedQueueMode","mixedVolume","playlistGroupField","playlistSaveView","vpOpenFolder","mixedQueuePanel","playlistExport","playlistLyrics","playlistLibraryView","playlistResizeHandle","playlistDockMode"];
const musicWorkspaceGuideLocales={
  "fr": [
    [
      "Coller une URL",
      "Confirmez avant d’ouvrir une adresse HTTP(S)."
    ],
    [
      "Ouvrir une URL multimédia",
      "Ouvrez une URL HTTP(S) directe compatible de musique ou de vidéo."
    ],
    [
      "Microphone",
      "Utilisez un microphone pour le traitement en direct avec autorisation."
    ],
    [
      "Fondu enchaîné",
      "Ouvrez la liste et réglez la durée de transition."
    ],
    [
      "Importer une liste M3U",
      "Importez les sources locales et réseau compatibles."
    ],
    [
      "Listes mixtes enregistrées",
      "Enregistrez, chargez ou retirez les listes sauvegardées."
    ],
    [
      "Tonalité de test",
      "Vérifiez le son avec une tonalité synthétique."
    ],
    [
      "Aléatoire et répétition",
      "Réglez l’ordre de lecture et la répétition."
    ],
    [
      "Volume et sourdine",
      "Réglez le volume du média actif."
    ],
    [
      "Collections musicales",
      "Filtrez par artiste, album, genre ou historique (récents, les plus écoutés, jamais lus), sans changer l’ordre de lecture. L’historique reste sur cet ordinateur et un bouton permet de l’effacer."
    ],
    [
      "Vues musicales enregistrées",
      "Enregistrez une recherche, une collection ou un filtre de doublons nommé ; il est recalculé sans changer l’ordre de lecture."
    ],
    [
      "Ouvrir un dossier multimédia",
      "Ajoutez les musiques et vidéos compatibles avec le sélecteur de dossiers existant."
    ],
    [
      "File unique musique et vidéo",
      "Lisez, déplacez, retirez et exportez les éléments de la séquence mixte."
    ],
    [
      "Exporter la liste musicale",
      "Enregistre les chemins et adresses dans un nouveau fichier M3U8 ; ne remplace jamais un fichier."
    ],
    [
      "Paroles intégrées",
      "Affiche les paroles déjà stockées dans le fichier actuel ; aucun téléchargement."
    ],
    [
      "Vue de la bibliothèque",
      "Choisissez la liste, la grille de pochettes ou la vue par album sans modifier l’ordre de la file."
    ],
    [
      "Hauteur de la liste",
      "Redimensionnez la liste par disposition, par glissement ou au clavier."
    ],
    [
      "Ancrage de la liste",
      "Placement en bas, à gauche ou à droite et largeur propre à chaque disposition."
    ]
  ],
  "de": [
    [
      "URL einfügen",
      "Bestätigen Sie vor dem Öffnen einer HTTP(S)-Adresse."
    ],
    [
      "Medien-URL öffnen",
      "Öffnen Sie eine kompatible direkte HTTP(S)-URL für Musik oder Video."
    ],
    [
      "Mikrofon",
      "Verwenden Sie mit Erlaubnis ein Mikrofon zur Live-Verarbeitung."
    ],
    [
      "Überblenden",
      "Öffnen Sie die Wiedergabeliste und stellen Sie die Übergangsdauer ein."
    ],
    [
      "M3U-Liste importieren",
      "Importieren Sie unterstützte lokale und Netzwerkquellen."
    ],
    [
      "Gespeicherte gemischte Listen",
      "Speichern, laden oder entfernen Sie gespeicherte Wiedergabelisten."
    ],
    [
      "Testton",
      "Prüfen Sie den Ton mit einem synthetischen Signal."
    ],
    [
      "Zufall und Wiederholung",
      "Stellen Sie Wiedergabereihenfolge und Wiederholung ein."
    ],
    [
      "Lautstärke und Stummschaltung",
      "Regeln Sie die Lautstärke des aktiven Mediums."
    ],
    [
      "Musiksammlungen",
      "Filtern Sie nach Interpret, Album, Genre oder Verlauf (zuletzt, am häufigsten, nie gespielt), ohne die Wiedergabereihenfolge zu ändern. Der Verlauf bleibt auf diesem Computer und lässt sich per Schaltfläche löschen."
    ],
    [
      "Gespeicherte Musikansichten",
      "Speichern Sie eine benannte Suche, Sammlung oder Dublettenfilterung; sie wird ohne Änderung der Wiedergabereihenfolge neu berechnet."
    ],
    [
      "Medienordner öffnen",
      "Fügen Sie unterstützte Musik und Videos über die vorhandene Ordnerauswahl hinzu."
    ],
    [
      "Gemeinsame Musik- und Videowarteschlange",
      "Gemischte Einträge abspielen, verschieben, entfernen und exportieren."
    ],
    [
      "Musikwiedergabeliste exportieren",
      "Speichert Pfade und Adressen in einer neuen M3U8-Datei; überschreibt nie eine Datei."
    ],
    [
      "Eingebettete Liedtexte",
      "Zeigt im aktuellen Medium gespeicherte Liedtexte an; lädt nichts herunter."
    ],
    [
      "Bibliotheksansicht",
      "Wählen Sie Liste, Coverraster oder Albumansicht, ohne die Warteschlangenreihenfolge zu ändern."
    ],
    [
      "Höhe der Wiedergabeliste",
      "Ändern Sie die Listengröße je Layout durch Ziehen oder per Tastatur."
    ],
    [
      "Wiedergabeliste andocken",
      "Position unten, links oder rechts und Breite je Layout."
    ]
  ],
  "es": [
    [
      "Pegar URL",
      "Confirma antes de abrir una dirección HTTP(S)."
    ],
    [
      "Abrir URL multimedia",
      "Abre una URL HTTP(S) directa compatible de música o vídeo."
    ],
    [
      "Micrófono",
      "Usa un micrófono para procesamiento en directo con permiso."
    ],
    [
      "Fundido cruzado",
      "Abre la lista y ajusta la duración de la transición."
    ],
    [
      "Importar lista M3U",
      "Importa fuentes locales y de red compatibles."
    ],
    [
      "Listas mixtas guardadas",
      "Guarda, carga o elimina listas de reproducción guardadas."
    ],
    [
      "Tono de prueba",
      "Comprueba el sonido con un tono sintético."
    ],
    [
      "Aleatorio y repetición",
      "Configura el orden de reproducción y la repetición."
    ],
    [
      "Volumen y silencio",
      "Ajusta el volumen del medio activo."
    ],
    [
      "Colecciones musicales",
      "Filtra por artista, álbum, género o historial (recientes, más reproducidos, nunca reproducidos) sin cambiar el orden de reproducción. El historial permanece en este equipo y se borra con un botón."
    ],
    [
      "Vistas musicales guardadas",
      "Guarda una búsqueda, colección o filtro de duplicados con nombre; se recalcula sin alterar el orden de reproducción."
    ],
    [
      "Abrir carpeta multimedia",
      "Añade música y vídeos compatibles desde el selector de carpetas existente."
    ],
    [
      "Cola unificada de música y vídeo",
      "Reproduce, mueve, elimina y exporta la secuencia mixta."
    ],
    [
      "Exportar lista musical",
      "Guarda las rutas y direcciones en un nuevo archivo M3U8; nunca sobrescribe."
    ],
    [
      "Letras integradas",
      "Muestra las letras almacenadas en el archivo actual; no descarga nada."
    ],
    [
      "Vista de biblioteca",
      "Elige lista, cuadrícula de portadas o vista por álbum sin modificar el orden de la cola."
    ],
    [
      "Altura de la lista",
      "Cambia la altura por diseño arrastrando o usando el teclado."
    ],
    [
      "Anclaje de la lista",
      "Posición inferior, izquierda o derecha y anchura por diseño."
    ]
  ],
  "it": [
    [
      "Incolla URL",
      "Conferma prima di aprire un indirizzo HTTP(S)."
    ],
    [
      "Apri URL multimediale",
      "Apri un URL HTTP(S) diretto compatibile di musica o video."
    ],
    [
      "Microfono",
      "Usa un microfono per l’elaborazione in tempo reale con autorizzazione."
    ],
    [
      "Dissolvenza incrociata",
      "Apri la playlist e imposta la durata della transizione."
    ],
    [
      "Importa playlist M3U",
      "Importa sorgenti locali e di rete compatibili."
    ],
    [
      "Playlist miste salvate",
      "Salva, carica o rimuovi le playlist salvate."
    ],
    [
      "Tono di prova",
      "Verifica il suono con un tono sintetico."
    ],
    [
      "Casuale e ripetizione",
      "Imposta l’ordine di riproduzione e la ripetizione."
    ],
    [
      "Volume e silenziamento",
      "Regola il volume del contenuto attivo."
    ],
    [
      "Raccolte musicali",
      "Filtra per artista, album, genere o cronologia (recenti, più ascoltati, mai ascoltati) senza cambiare l’ordine di riproduzione. La cronologia resta sul computer e si cancella con un pulsante."
    ],
    [
      "Viste musicali salvate",
      "Salva una ricerca, raccolta o filtro dei duplicati con nome; viene ricalcolato senza cambiare l’ordine di riproduzione."
    ],
    [
      "Apri cartella multimediale",
      "Aggiungi musica e video compatibili dal selettore di cartelle esistente."
    ],
    [
      "Coda unificata musica e video",
      "Riproduci, sposta, rimuovi ed esporta la sequenza mista."
    ],
    [
      "Esporta playlist musicale",
      "Salva percorsi e indirizzi in un nuovo file M3U8; non sovrascrive mai."
    ],
    [
      "Testi incorporati",
      "Mostra i testi già presenti nel file corrente; non scarica nulla."
    ],
    [
      "Vista libreria",
      "Scegli elenco, griglia di copertine o vista album senza modificare l’ordine della coda."
    ],
    [
      "Altezza playlist",
      "Ridimensiona la playlist per layout trascinando o usando la tastiera."
    ],
    [
      "Ancoraggio playlist",
      "Posizione in basso, a sinistra o a destra e larghezza per layout."
    ]
  ],
  "pt": [
    [
      "Colar URL",
      "Confirme antes de abrir um endereço HTTP(S)."
    ],
    [
      "Abrir URL multimédia",
      "Abra um URL HTTP(S) direto compatível de música ou vídeo."
    ],
    [
      "Microfone",
      "Utilize um microfone para processamento em direto com autorização."
    ],
    [
      "Transição cruzada",
      "Abra a lista e defina a duração da transição."
    ],
    [
      "Importar lista M3U",
      "Importe fontes locais e de rede compatíveis."
    ],
    [
      "Listas mistas guardadas",
      "Guarde, carregue ou remova listas de reprodução guardadas."
    ],
    [
      "Tom de teste",
      "Verifique o som com um tom sintético."
    ],
    [
      "Aleatório e repetição",
      "Defina a ordem de reprodução e a repetição."
    ],
    [
      "Volume e silenciamento",
      "Ajuste o volume do conteúdo ativo."
    ],
    [
      "Coleções musicais",
      "Filtre por artista, álbum, género ou histórico (recentes, mais reproduzidos, nunca reproduzidos) sem alterar a ordem. O histórico fica neste computador e pode ser apagado com um botão."
    ],
    [
      "Vistas musicais guardadas",
      "Guarde uma pesquisa, coleção ou filtro de duplicados com nome; é recalculado sem alterar a ordem de reprodução."
    ],
    [
      "Abrir pasta multimédia",
      "Adicione música e vídeos compatíveis pelo seletor de pastas existente."
    ],
    [
      "Fila unificada de música e vídeo",
      "Reproduza, mova, remova e exporte a sequência mista."
    ],
    [
      "Exportar lista musical",
      "Guarda os caminhos e endereços num novo ficheiro M3U8; nunca substitui ficheiros."
    ],
    [
      "Letras incorporadas",
      "Mostra as letras existentes no ficheiro atual; nada é descarregado."
    ],
    [
      "Vista da biblioteca",
      "Escolha lista, grelha de capas ou vista por álbum sem alterar a ordem da fila."
    ],
    [
      "Altura da lista",
      "Redimensione a lista por disposição, arrastando ou usando o teclado."
    ],
    [
      "Ancoragem da lista",
      "Posição inferior, esquerda ou direita e largura por disposição."
    ]
  ],
  "ru": [
    [
      "Вставить URL",
      "Подтвердите открытие адреса HTTP(S)."
    ],
    [
      "Открыть URL медиа",
      "Откройте совместимый прямой HTTP(S)-адрес музыки или видео."
    ],
    [
      "Микрофон",
      "Используйте микрофон для обработки в реальном времени с разрешения."
    ],
    [
      "Плавный переход",
      "Откройте плейлист и задайте длительность перехода."
    ],
    [
      "Импорт списка M3U",
      "Импортируйте поддерживаемые локальные и сетевые источники."
    ],
    [
      "Сохранённые смешанные списки",
      "Сохраняйте, загружайте или удаляйте сохранённые плейлисты."
    ],
    [
      "Тестовый тон",
      "Проверьте звук с помощью синтетического тона."
    ],
    [
      "Перемешивание и повтор",
      "Задайте порядок воспроизведения и повтор."
    ],
    [
      "Громкость и отключение звука",
      "Регулируйте громкость активного медиа."
    ],
    [
      "Музыкальные коллекции",
      "Фильтруйте по исполнителю, альбому, жанру или истории (недавние, частые, ни разу не сыгранные), не меняя порядок воспроизведения. История остаётся на компьютере и очищается кнопкой."
    ],
    [
      "Сохранённые представления музыки",
      "Сохраните именованный поиск, коллекцию или фильтр дубликатов; результат пересчитывается без изменения порядка воспроизведения."
    ],
    [
      "Открыть папку медиа",
      "Добавьте поддерживаемую музыку и видео через имеющийся диалог выбора папки."
    ],
    [
      "Общая очередь музыки и видео",
      "Воспроизводите, перемещайте, удаляйте и экспортируйте смешанную последовательность."
    ],
    [
      "Экспорт музыкального плейлиста",
      "Сохраняет пути и адреса в новый файл M3U8; никогда не перезаписывает файл."
    ],
    [
      "Встроенные тексты песен",
      "Показывает тексты, уже содержащиеся в текущем файле; ничего не загружает."
    ],
    [
      "Вид библиотеки",
      "Выберите список, сетку обложек или вид альбомов без изменения очереди."
    ],
    [
      "Высота плейлиста",
      "Меняйте размер списка для каждой компоновки перетаскиванием или клавиатурой."
    ],
    [
      "Закрепление плейлиста",
      "Положение снизу, слева или справа и ширина для каждой компоновки."
    ]
  ],
  "tr": [
    [
      "URL yapıştır",
      "HTTP(S) adresini açmadan önce onaylayın."
    ],
    [
      "Medya URL’si aç",
      "Uyumlu doğrudan HTTP(S) müzik veya video URL’sini açın."
    ],
    [
      "Mikrofon",
      "İzin vererek canlı işleme için mikrofon kullanın."
    ],
    [
      "Çapraz geçiş",
      "Çalma listesini açıp geçiş süresini ayarlayın."
    ],
    [
      "M3U listesi içe aktar",
      "Desteklenen yerel ve ağ kaynaklarını içe aktarın."
    ],
    [
      "Kayıtlı karma listeler",
      "Kayıtlı çalma listelerini kaydedin, yükleyin veya kaldırın."
    ],
    [
      "Test tonu",
      "Sentetik bir tonla sesi kontrol edin."
    ],
    [
      "Karıştır ve tekrarla",
      "Oynatma sırasını ve tekrarı ayarlayın."
    ],
    [
      "Ses düzeyi ve sessiz",
      "Etkin medyanın ses düzeyini ayarlayın."
    ],
    [
      "Müzik koleksiyonları",
      "Oynatma sırasını değiştirmeden sanatçı, albüm, tür veya geçmişe (son, en çok, hiç çalınmayan) göre filtreleyin. Geçmiş bu bilgisayarda kalır ve tek düğmeyle silinir."
    ],
    [
      "Kayıtlı müzik görünümleri",
      "Adlandırılmış arama, koleksiyon veya yinelenen öğe filtresi kaydedin; oynatma sırası değişmeden yeniden hesaplanır."
    ],
    [
      "Medya klasörü aç",
      "Mevcut klasör seçiciyle desteklenen müzik ve videoları ekleyin."
    ],
    [
      "Birleşik müzik ve video kuyruğu",
      "Karma diziyi oynatın, taşıyın, kaldırın ve dışa aktarın."
    ],
    [
      "Müzik listesini dışa aktar",
      "Yolları ve adresleri yeni M3U8 dosyasına kaydeder; üzerine yazmaz."
    ],
    [
      "Gömülü şarkı sözleri",
      "Geçerli dosyada bulunan sözleri gösterir; hiçbir şey indirmez."
    ],
    [
      "Kitaplık görünümü",
      "Kuyruk sırasını değiştirmeden liste, kapak ızgarası veya albüm görünümü seçin."
    ],
    [
      "Çalma listesi yüksekliği",
      "Her düzen için listeyi sürükleyerek veya klavyeyle boyutlandırın."
    ],
    [
      "Çalma listesini yerleştir",
      "Her düzen için alt, sol veya sağ konum ve genişlik."
    ]
  ],
  "pl": [
    [
      "Wklej URL",
      "Potwierdź przed otwarciem adresu HTTP(S)."
    ],
    [
      "Otwórz URL multimediów",
      "Otwórz zgodny bezpośredni adres HTTP(S) muzyki lub wideo."
    ],
    [
      "Mikrofon",
      "Użyj mikrofonu do przetwarzania na żywo za zgodą."
    ],
    [
      "Płynne przejście",
      "Otwórz listę i ustaw czas przejścia."
    ],
    [
      "Import listy M3U",
      "Importuj obsługiwane źródła lokalne i sieciowe."
    ],
    [
      "Zapisane listy mieszane",
      "Zapisuj, wczytuj lub usuwaj zapisane listy odtwarzania."
    ],
    [
      "Sygnał testowy",
      "Sprawdź dźwięk za pomocą syntetycznego tonu."
    ],
    [
      "Losowanie i powtarzanie",
      "Ustaw kolejność odtwarzania i powtarzanie."
    ],
    [
      "Głośność i wyciszenie",
      "Dostosuj głośność aktywnego medium."
    ],
    [
      "Kolekcje muzyczne",
      "Filtruj według wykonawcy, albumu, gatunku lub historii (ostatnie, najczęstsze, nigdy nieodtwarzane) bez zmiany kolejności. Historia pozostaje na komputerze i można ją wyczyścić przyciskiem."
    ],
    [
      "Zapisane widoki muzyki",
      "Zapisz nazwaną wyszukiwarkę, kolekcję lub filtr duplikatów; wynik jest przeliczany bez zmiany kolejności odtwarzania."
    ],
    [
      "Otwórz folder multimediów",
      "Dodaj obsługiwaną muzykę i wideo za pomocą istniejącego wyboru folderu."
    ],
    [
      "Wspólna kolejka muzyki i wideo",
      "Odtwarzaj, przenoś, usuwaj i eksportuj mieszaną sekwencję."
    ],
    [
      "Eksport listy muzycznej",
      "Zapisuje ścieżki i adresy w nowym pliku M3U8; nigdy nie nadpisuje pliku."
    ],
    [
      "Osadzone teksty piosenek",
      "Wyświetla teksty zapisane w bieżącym pliku; niczego nie pobiera."
    ],
    [
      "Widok biblioteki",
      "Wybierz listę, siatkę okładek lub widok albumów bez zmiany kolejności kolejki."
    ],
    [
      "Wysokość listy odtwarzania",
      "Zmieniaj rozmiar listy dla układu przeciągając lub używając klawiatury."
    ],
    [
      "Dokowanie listy",
      "Położenie na dole, z lewej lub prawej strony oraz szerokość dla układu."
    ]
  ],
  "nl": [
    [
      "URL plakken",
      "Bevestig voordat u een HTTP(S)-adres opent."
    ],
    [
      "Media-URL openen",
      "Open een compatibele directe HTTP(S)-URL voor muziek of video."
    ],
    [
      "Microfoon",
      "Gebruik met toestemming een microfoon voor liveverwerking."
    ],
    [
      "Crossfade",
      "Open de afspeellijst en stel de overgangsduur in."
    ],
    [
      "M3U-afspeellijst importeren",
      "Importeer ondersteunde lokale en netwerkbronnen."
    ],
    [
      "Opgeslagen gemengde lijsten",
      "Sla afspeellijsten op, laad ze of verwijder ze."
    ],
    [
      "Testtoon",
      "Controleer het geluid met een synthetische toon."
    ],
    [
      "Willekeurig en herhalen",
      "Stel de afspeelvolgorde en herhaling in."
    ],
    [
      "Volume en dempen",
      "Pas het volume van de actieve media aan."
    ],
    [
      "Muziekcollecties",
      "Filter op artiest, album, genre of geschiedenis (recent, vaakst, nooit afgespeeld) zonder de afspeelvolgorde te wijzigen. De geschiedenis blijft op deze computer en kan met één knop worden gewist."
    ],
    [
      "Opgeslagen muziekweergaven",
      "Sla een benoemde zoekopdracht, collectie of duplicatenfilter op; wordt opnieuw berekend zonder de afspeelvolgorde te wijzigen."
    ],
    [
      "Mediamap openen",
      "Voeg ondersteunde muziek en video's toe via de bestaande mapkiezer."
    ],
    [
      "Gecombineerde muziek- en videowachtrij",
      "Speel de gemengde reeks af, verplaats, verwijder en exporteer deze."
    ],
    [
      "Muziekafspeellijst exporteren",
      "Slaat paden en adressen op in een nieuw M3U8-bestand; overschrijft nooit."
    ],
    [
      "Ingesloten songteksten",
      "Toont teksten die al in het huidige bestand staan; downloadt niets."
    ],
    [
      "Bibliotheekweergave",
      "Kies lijst, omslagraster of albumweergave zonder de wachtrijvolgorde te wijzigen."
    ],
    [
      "Hoogte afspeellijst",
      "Pas de lijsthoogte per indeling aan door te slepen of via het toetsenbord."
    ],
    [
      "Afspeellijst vastzetten",
      "Plaats onder, links of rechts en breedte per indeling."
    ]
  ],
  "sv": [
    [
      "Klistra in URL",
      "Bekräfta innan en HTTP(S)-adress öppnas."
    ],
    [
      "Öppna medie-URL",
      "Öppna en kompatibel direkt HTTP(S)-adress för musik eller video."
    ],
    [
      "Mikrofon",
      "Använd en mikrofon för livebearbetning med tillstånd."
    ],
    [
      "Övertoning",
      "Öppna spellistan och ange övergångens längd."
    ],
    [
      "Importera M3U-lista",
      "Importera lokala källor och nätverkskällor som stöds."
    ],
    [
      "Sparade blandade spellistor",
      "Spara, läs in eller ta bort sparade spellistor."
    ],
    [
      "Testton",
      "Kontrollera ljudet med en syntetisk ton."
    ],
    [
      "Blanda och upprepa",
      "Ange uppspelningsordning och upprepning."
    ],
    [
      "Volym och ljud av",
      "Justera volymen för aktuellt medium."
    ],
    [
      "Musiksamlingar",
      "Filtrera efter artist, album, genre eller historik (senaste, mest spelade, aldrig spelade) utan att ändra uppspelningsordningen. Historiken finns kvar på datorn och kan rensas med en knapp."
    ],
    [
      "Sparade musikvyer",
      "Spara en namngiven sökning, samling eller dubblettfilter; räknas om utan att ändra uppspelningsordningen."
    ],
    [
      "Öppna mediemapp",
      "Lägg till musik och video som stöds via den befintliga mappväljaren."
    ],
    [
      "Gemensam musik- och videokö",
      "Spela upp, flytta, ta bort och exportera den blandade sekvensen."
    ],
    [
      "Exportera musikspellista",
      "Sparar sökvägar och adresser i en ny M3U8-fil; skriver aldrig över."
    ],
    [
      "Inbäddade låttexter",
      "Visar texter som redan finns i den aktuella filen; laddar inte ned något."
    ],
    [
      "Biblioteksvy",
      "Välj lista, omslagsrutnät eller albumvy utan att ändra köordningen."
    ],
    [
      "Spellistans höjd",
      "Ändra spellistans storlek per layout genom att dra eller använda tangentbordet."
    ],
    [
      "Docka spellista",
      "Placering nederst, till vänster eller höger och bredd per layout."
    ]
  ],
  "da": [
    [
      "Indsæt URL",
      "Bekræft, før en HTTP(S)-adresse åbnes."
    ],
    [
      "Åbn medie-URL",
      "Åbn en kompatibel direkte HTTP(S)-adresse til musik eller video."
    ],
    [
      "Mikrofon",
      "Brug en mikrofon til livebehandling med tilladelse."
    ],
    [
      "Krydsfade",
      "Åbn afspilningslisten, og indstil overgangens varighed."
    ],
    [
      "Importér M3U-liste",
      "Importér understøttede lokale kilder og netværkskilder."
    ],
    [
      "Gemte blandede lister",
      "Gem, indlæs eller fjern gemte afspilningslister."
    ],
    [
      "Testtone",
      "Kontrollér lyden med en syntetisk tone."
    ],
    [
      "Bland og gentag",
      "Indstil afspilningsrækkefølge og gentagelse."
    ],
    [
      "Lydstyrke og lyd fra",
      "Juster lydstyrken for det aktive medie."
    ],
    [
      "Musiksamlinger",
      "Filtrér efter kunstner, album, genre eller historik (seneste, mest afspillede, aldrig afspillede) uden at ændre rækkefølgen. Historikken bliver på computeren og kan ryddes med én knap."
    ],
    [
      "Gemte musikvisninger",
      "Gem en navngiven søgning, samling eller dubletfilter; genberegnes uden at ændre afspilningsrækkefølgen."
    ],
    [
      "Åbn mediemappe",
      "Tilføj understøttet musik og video med den eksisterende mappevælger."
    ],
    [
      "Fælles musik- og videokø",
      "Afspil, flyt, fjern og eksportér den blandede rækkefølge."
    ],
    [
      "Eksportér musikliste",
      "Gemmer stier og adresser i en ny M3U8-fil; overskriver aldrig."
    ],
    [
      "Indlejrede sangtekster",
      "Viser tekster, som allerede er gemt i den aktuelle fil; henter intet."
    ],
    [
      "Biblioteksvisning",
      "Vælg liste, omslagsgitter eller albumvisning uden at ændre køens rækkefølge."
    ],
    [
      "Afspilningslistens højde",
      "Tilpas listens størrelse pr. layout ved at trække eller bruge tastaturet."
    ],
    [
      "Fastgør afspilningsliste",
      "Placering nederst, til venstre eller højre og bredde pr. layout."
    ]
  ],
  "no": [
    [
      "Lim inn URL",
      "Bekreft før en HTTP(S)-adresse åpnes."
    ],
    [
      "Åpne medie-URL",
      "Åpne en kompatibel direkte HTTP(S)-adresse for musikk eller video."
    ],
    [
      "Mikrofon",
      "Bruk mikrofon til sanntidsbehandling med tillatelse."
    ],
    [
      "Kryssfade",
      "Åpne spillelisten og still inn overgangens varighet."
    ],
    [
      "Importer M3U-liste",
      "Importer støttede lokale kilder og nettverkskilder."
    ],
    [
      "Lagrede blandede spillelister",
      "Lagre, last inn eller fjern lagrede spillelister."
    ],
    [
      "Testtone",
      "Kontroller lyden med en syntetisk tone."
    ],
    [
      "Tilfeldig rekkefølge og gjentakelse",
      "Still inn avspillingsrekkefølge og gjentakelse."
    ],
    [
      "Volum og demping",
      "Juster volumet for det aktive mediet."
    ],
    [
      "Musikksamlinger",
      "Filtrer etter artist, album, sjanger eller historikk (siste, mest spilte, aldri spilt) uten å endre avspillingsrekkefølgen. Historikken blir på denne datamaskinen og kan tømmes med én knapp."
    ],
    [
      "Lagrede musikkvisninger",
      "Lagre et navngitt søk, en samling eller et duplikatfilter; beregnes på nytt uten å endre avspillingsrekkefølgen."
    ],
    [
      "Åpne mediemappe",
      "Legg til støttet musikk og video med eksisterende mappevelger."
    ],
    [
      "Felles musikk- og videokø",
      "Spill av, flytt, fjern og eksporter den blandede sekvensen."
    ],
    [
      "Eksporter musikkspilleliste",
      "Lagrer stier og adresser i en ny M3U8-fil; overskriver aldri."
    ],
    [
      "Innebygde sangtekster",
      "Viser tekster som allerede finnes i gjeldende fil; laster ikke ned noe."
    ],
    [
      "Bibliotekvisning",
      "Velg liste, omslagsrutenett eller albumvisning uten å endre køens rekkefølge."
    ],
    [
      "Spillelistens høyde",
      "Endre listens størrelse per oppsett ved å dra eller bruke tastaturet."
    ],
    [
      "Fest spillelisten",
      "Plassering nederst, til venstre eller høyre og bredde per oppsett."
    ]
  ],
  "fi": [
    [
      "Liitä URL",
      "Vahvista ennen HTTP(S)-osoitteen avaamista."
    ],
    [
      "Avaa median URL",
      "Avaa yhteensopiva suora musiikin tai videon HTTP(S)-osoite."
    ],
    [
      "Mikrofoni",
      "Käytä mikrofonia reaaliaikaiseen käsittelyyn luvalla."
    ],
    [
      "Ristihäivytys",
      "Avaa soittolista ja aseta siirtymän kesto."
    ],
    [
      "Tuo M3U-lista",
      "Tuo tuetut paikalliset ja verkkolähteet."
    ],
    [
      "Tallennetut yhdistelmälistat",
      "Tallenna, lataa tai poista tallennettuja soittolistoja."
    ],
    [
      "Testiääni",
      "Tarkista ääni synteettisellä testiäänellä."
    ],
    [
      "Satunnaistoisto ja toisto",
      "Aseta toistojärjestys ja toistotapa."
    ],
    [
      "Äänenvoimakkuus ja mykistys",
      "Säädä aktiivisen median äänenvoimakkuutta."
    ],
    [
      "Musiikkikokoelmat",
      "Suodata esittäjän, albumin, tyylilajin tai historian (viimeksi, eniten, ei koskaan toistettu) mukaan muuttamatta toistojärjestystä. Historia säilyy tietokoneella ja sen voi tyhjentää painikkeella."
    ],
    [
      "Tallennetut musiikkinäkymät",
      "Tallenna nimetty haku, kokoelma tai duplikaattisuodatin; tulos lasketaan uudelleen toistojärjestystä muuttamatta."
    ],
    [
      "Avaa mediakansio",
      "Lisää tuettua musiikkia ja videoita nykyisellä kansiovalitsimella."
    ],
    [
      "Yhdistetty musiikki- ja videojono",
      "Toista, siirrä, poista ja vie yhdistetty jono."
    ],
    [
      "Vie musiikkisoittolista",
      "Tallentaa polut ja osoitteet uuteen M3U8-tiedostoon; ei koskaan korvaa tiedostoa."
    ],
    [
      "Upotetut sanoitukset",
      "Näyttää nykyiseen tiedostoon tallennetut sanoitukset; ei lataa mitään."
    ],
    [
      "Kirjastonäkymä",
      "Valitse lista, kansikuvaverkko tai albuminäkymä muuttamatta jonojärjestystä."
    ],
    [
      "Soittolistan korkeus",
      "Muuta listan kokoa asettelukohtaisesti vetämällä tai näppäimistöllä."
    ],
    [
      "Soittolistan telakointi",
      "Sijainti alhaalla, vasemmalla tai oikealla ja leveys asettelukohtaisesti."
    ]
  ],
  "cs": [
    [
      "Vložit URL",
      "Před otevřením adresy HTTP(S) potvrďte akci."
    ],
    [
      "Otevřít URL média",
      "Otevřete kompatibilní přímou adresu HTTP(S) hudby nebo videa."
    ],
    [
      "Mikrofon",
      "Použijte mikrofon pro živé zpracování s povolením."
    ],
    [
      "Plynulý přechod",
      "Otevřete seznam a nastavte délku přechodu."
    ],
    [
      "Import seznamu M3U",
      "Importujte podporované místní a síťové zdroje."
    ],
    [
      "Uložené smíšené seznamy",
      "Ukládejte, načítejte nebo odstraňujte uložené seznamy."
    ],
    [
      "Testovací tón",
      "Ověřte zvuk syntetickým tónem."
    ],
    [
      "Náhodné přehrávání a opakování",
      "Nastavte pořadí přehrávání a opakování."
    ],
    [
      "Hlasitost a ztlumení",
      "Upravte hlasitost aktivního média."
    ],
    [
      "Hudební kolekce",
      "Filtrujte podle interpreta, alba, žánru nebo historie (nedávné, nejhranější, nikdy nehrané) bez změny pořadí přehrávání. Historie zůstává v počítači a lze ji vymazat tlačítkem."
    ],
    [
      "Uložená hudební zobrazení",
      "Uložte pojmenované hledání, kolekci nebo filtr duplicit; přepočítá se bez změny pořadí přehrávání."
    ],
    [
      "Otevřít složku médií",
      "Přidejte podporovanou hudbu a videa pomocí stávajícího výběru složky."
    ],
    [
      "Společná fronta hudby a videa",
      "Přehrávejte, přesouvejte, odstraňujte a exportujte smíšenou posloupnost."
    ],
    [
      "Export hudebního seznamu",
      "Uloží cesty a adresy do nového souboru M3U8; nikdy nepřepisuje."
    ],
    [
      "Vložené texty písní",
      "Zobrazí texty již uložené v aktuálním souboru; nic nestahuje."
    ],
    [
      "Zobrazení knihovny",
      "Vyberte seznam, mřížku obalů nebo zobrazení alb bez změny pořadí fronty."
    ],
    [
      "Výška seznamu skladeb",
      "Změňte velikost seznamu pro dané rozložení tažením nebo klávesnicí."
    ],
    [
      "Ukotvení seznamu",
      "Umístění dole, vlevo nebo vpravo a šířka pro každé rozložení."
    ]
  ],
  "sk": [
    [
      "Vložiť URL",
      "Pred otvorením adresy HTTP(S) potvrďte akciu."
    ],
    [
      "Otvoriť URL média",
      "Otvorte kompatibilnú priamu adresu HTTP(S) hudby alebo videa."
    ],
    [
      "Mikrofón",
      "Použite mikrofón na živé spracovanie s povolením."
    ],
    [
      "Plynulý prechod",
      "Otvorte zoznam a nastavte trvanie prechodu."
    ],
    [
      "Import zoznamu M3U",
      "Importujte podporované miestne a sieťové zdroje."
    ],
    [
      "Uložené zmiešané zoznamy",
      "Ukladajte, načítavajte alebo odstraňujte uložené zoznamy."
    ],
    [
      "Testovací tón",
      "Overte zvuk syntetickým tónom."
    ],
    [
      "Náhodné prehrávanie a opakovanie",
      "Nastavte poradie prehrávania a opakovanie."
    ],
    [
      "Hlasitosť a stlmenie",
      "Upravte hlasitosť aktívneho média."
    ],
    [
      "Hudobné kolekcie",
      "Filtrujte podľa interpreta, albumu, žánru alebo histórie (nedávne, najhranejšie, nikdy nehrané) bez zmeny poradia prehrávania. História zostáva v počítači a dá sa vymazať tlačidlom."
    ],
    [
      "Uložené hudobné zobrazenia",
      "Uložte pomenované hľadanie, kolekciu alebo filter duplicít; prepočíta sa bez zmeny poradia prehrávania."
    ],
    [
      "Otvoriť priečinok médií",
      "Pridajte podporovanú hudbu a videá pomocou existujúceho výberu priečinka."
    ],
    [
      "Spoločný rad hudby a videa",
      "Prehrávajte, presúvajte, odstraňujte a exportujte zmiešanú postupnosť."
    ],
    [
      "Export hudobného zoznamu",
      "Uloží cesty a adresy do nového súboru M3U8; nikdy neprepisuje."
    ],
    [
      "Vložené texty piesní",
      "Zobrazí texty uložené v aktuálnom súbore; nič nesťahuje."
    ],
    [
      "Zobrazenie knižnice",
      "Vyberte zoznam, mriežku obalov alebo zobrazenie albumov bez zmeny poradia radu."
    ],
    [
      "Výška zoznamu skladieb",
      "Zmeňte veľkosť zoznamu pre rozloženie ťahaním alebo klávesnicou."
    ],
    [
      "Ukotvenie zoznamu",
      "Umiestnenie dole, vľavo alebo vpravo a šírka pre každé rozloženie."
    ]
  ],
  "hu": [
    [
      "URL beillesztése",
      "Erősítse meg a HTTP(S)-cím megnyitását."
    ],
    [
      "Média-URL megnyitása",
      "Nyisson meg kompatibilis közvetlen zenei vagy videós HTTP(S)-címet."
    ],
    [
      "Mikrofon",
      "Engedéllyel használjon mikrofont élő feldolgozáshoz."
    ],
    [
      "Átkeverés",
      "Nyissa meg a lejátszási listát és állítsa be az átmenet hosszát."
    ],
    [
      "M3U-lista importálása",
      "Importáljon támogatott helyi és hálózati forrásokat."
    ],
    [
      "Mentett vegyes listák",
      "Mentse, töltse be vagy távolítsa el a mentett listákat."
    ],
    [
      "Tesztjel",
      "Ellenőrizze a hangot szintetikus teszthanggal."
    ],
    [
      "Véletlen sorrend és ismétlés",
      "Állítsa be a lejátszási sorrendet és az ismétlést."
    ],
    [
      "Hangerő és némítás",
      "Állítsa be az aktív média hangerejét."
    ],
    [
      "Zenei gyűjtemények",
      "Szűrjön előadó, album, műfaj vagy előzmények szerint (legutóbbi, legtöbbször, soha le nem játszott) a sorrend módosítása nélkül. Az előzmények a gépen maradnak és egy gombbal törölhetők."
    ],
    [
      "Mentett zenei nézetek",
      "Mentsen elnevezett keresést, gyűjteményt vagy ismétlődési szűrőt; a lejátszási sorrend változtatása nélkül újraszámolódik."
    ],
    [
      "Médiamappa megnyitása",
      "Adjon hozzá támogatott zenét és videót a meglévő mappaválasztóval."
    ],
    [
      "Közös zenei és videólista",
      "Játssza le, helyezze át, távolítsa el és exportálja a vegyes sorrendet."
    ],
    [
      "Zenei lista exportálása",
      "Új M3U8-fájlba menti az elérési utakat és címeket; nem ír felül."
    ],
    [
      "Beágyazott dalszövegek",
      "Az aktuális fájlban tárolt dalszövegeket mutatja; nem tölt le semmit."
    ],
    [
      "Könyvtárnézet",
      "Válasszon listát, borítórácsot vagy albumnézetet a sorrend módosítása nélkül."
    ],
    [
      "Lejátszási lista magassága",
      "Méretezze át a listát elrendezésenként húzással vagy billentyűzettel."
    ],
    [
      "Lista dokkolása",
      "Alsó, bal vagy jobb elhelyezés és szélesség elrendezésenként."
    ]
  ],
  "ro": [
    [
      "Lipește URL",
      "Confirmați înainte de a deschide o adresă HTTP(S)."
    ],
    [
      "Deschide URL media",
      "Deschideți un URL HTTP(S) direct compatibil de muzică sau video."
    ],
    [
      "Microfon",
      "Utilizați un microfon cu permisiune pentru procesare în timp real."
    ],
    [
      "Tranziție graduală",
      "Deschideți lista și setați durata tranziției."
    ],
    [
      "Importă lista M3U",
      "Importați sursele locale și de rețea acceptate."
    ],
    [
      "Liste mixte salvate",
      "Salvați, încărcați sau eliminați listele de redare salvate."
    ],
    [
      "Ton de test",
      "Verificați sunetul cu un ton sintetic."
    ],
    [
      "Redare aleatorie și repetare",
      "Setați ordinea de redare și repetarea."
    ],
    [
      "Volum și dezactivare sunet",
      "Reglați volumul conținutului activ."
    ],
    [
      "Colecții muzicale",
      "Filtrați după artist, album, gen sau istoric (recente, cele mai redate, niciodată redate) fără a modifica ordinea. Istoricul rămâne pe computer și se șterge cu un buton."
    ],
    [
      "Vizualizări muzicale salvate",
      "Salvați o căutare, colecție sau un filtru de duplicate cu nume; se recalculează fără modificarea ordinii de redare."
    ],
    [
      "Deschide dosarul media",
      "Adăugați muzica și videoclipurile acceptate prin selectorul de dosare existent."
    ],
    [
      "Coadă comună de muzică și video",
      "Redați, mutați, eliminați și exportați secvența mixtă."
    ],
    [
      "Exportă lista muzicală",
      "Salvează căile și adresele într-un fișier M3U8 nou; nu suprascrie."
    ],
    [
      "Versuri încorporate",
      "Afișează versurile deja stocate în fișierul curent; nu descarcă nimic."
    ],
    [
      "Vizualizarea bibliotecii",
      "Alegeți lista, grila de coperte sau vizualizarea pe albume fără a modifica ordinea cozii."
    ],
    [
      "Înălțimea listei de redare",
      "Redimensionați lista pentru fiecare aspect prin tragere sau cu tastatura."
    ],
    [
      "Ancorarea listei",
      "Poziție jos, la stânga sau la dreapta și lățime pentru fiecare aspect."
    ]
  ],
  "uk": [
    [
      "Вставити URL",
      "Підтвердьте відкриття адреси HTTP(S)."
    ],
    [
      "Відкрити URL медіа",
      "Відкрийте сумісну пряму HTTP(S)-адресу музики або відео."
    ],
    [
      "Мікрофон",
      "Використовуйте мікрофон для обробки наживо з дозволу."
    ],
    [
      "Плавний перехід",
      "Відкрийте список відтворення та задайте тривалість переходу."
    ],
    [
      "Імпорт списку M3U",
      "Імпортуйте підтримувані локальні й мережеві джерела."
    ],
    [
      "Збережені змішані списки",
      "Зберігайте, завантажуйте або вилучайте збережені списки відтворення."
    ],
    [
      "Тестовий тон",
      "Перевірте звук за допомогою синтетичного тону."
    ],
    [
      "Випадковий порядок і повтор",
      "Задайте порядок відтворення та повтор."
    ],
    [
      "Гучність і вимкнення звуку",
      "Регулюйте гучність активного медіа."
    ],
    [
      "Музичні колекції",
      "Фільтруйте за виконавцем, альбомом, жанром або історією (останні, найчастіші, жодного разу не відтворені) без зміни порядку. Історія залишається на комп’ютері й очищається кнопкою."
    ],
    [
      "Збережені музичні подання",
      "Збережіть іменований пошук, колекцію або фільтр дублікатів; результат перераховується без зміни порядку відтворення."
    ],
    [
      "Відкрити папку медіа",
      "Додайте підтримувану музику й відео наявним засобом вибору папок."
    ],
    [
      "Спільна черга музики й відео",
      "Відтворюйте, переміщуйте, вилучайте та експортуйте змішану послідовність."
    ],
    [
      "Експорт музичного списку",
      "Зберігає шляхи й адреси в новий файл M3U8; ніколи не перезаписує."
    ],
    [
      "Вбудовані тексти пісень",
      "Показує тексти, які вже є в поточному файлі; нічого не завантажує."
    ],
    [
      "Подання бібліотеки",
      "Виберіть список, сітку обкладинок або подання альбомів без зміни порядку черги."
    ],
    [
      "Висота списку відтворення",
      "Змінюйте розмір списку для кожного компонування перетягуванням або клавіатурою."
    ],
    [
      "Закріплення списку",
      "Розташування знизу, ліворуч або праворуч і ширина для кожного компонування."
    ]
  ]
};
// R5: complete Enhancer guide routes.
const enhancerGuideIds=["enhancerViewMode","enhancerABTitle","enhancerSignalTitle","btnResetEq","btnResetBasicFx","btnResetAdvancedFx"];
const enhancerGuideLocales={
  "fr": [
    [
      "Vue de l’amplificateur",
      "Choisissez la vue de base ou avancée sans modifier les réglages DSP."
    ],
    [
      "Comparaison A/B",
      "Deux instantanés temporaires des effets pour comparaison ; la navigation n’applique aucun des deux."
    ],
    [
      "Signal après limiteur (mixage mono)",
      "Crête des échantillons et RMS du mixage mono après limiteur, pas la crête vraie."
    ],
    [
      "Réinitialiser l’égaliseur",
      "Réinitialise uniquement les dix bandes, pas les effets ni le routage."
    ],
    [
      "Réinitialiser les effets de base",
      "Réinitialise uniquement les basses, le surround et l’amplification du volume."
    ],
    [
      "Réinitialiser les effets avancés",
      "Réinitialise présence, balance, compresseur, réverbération et exciteur. Conserve tempo, normalisation et hauteur tonale."
    ]
  ],
  "de": [
    [
      "Enhancer-Ansicht",
      "Wählen Sie die Basis- oder erweiterte Ansicht, ohne DSP-Einstellungen zu ändern."
    ],
    [
      "A/B-Vergleich",
      "Zwei vorübergehende Effektzustände zum Vergleich; die Navigation wendet keinen davon an."
    ],
    [
      "Signal nach Limiter (Monomischung)",
      "Sample-Spitzenwert und RMS der Monomischung nach dem Limiter, kein True Peak."
    ],
    [
      "EQ zurücksetzen",
      "Setzt nur die zehn EQ-Bänder zurück, nicht Effekte oder Routing."
    ],
    [
      "Basiseffekte zurücksetzen",
      "Setzt nur Bass, Surround und Lautstärkeverstärkung zurück."
    ],
    [
      "Erweiterte Effekte zurücksetzen",
      "Setzt Präsenz, Balance, Kompressor, Hall und Exciter zurück. Tempo, Normalisierung und Tonhöhe bleiben unverändert."
    ]
  ],
  "es": [
    [
      "Vista del mejorador de audio",
      "Elige Básica o Avanzada sin cambiar los ajustes DSP."
    ],
    [
      "Comparación A/B",
      "Dos estados temporales de efectos para comparar; navegar no aplica ninguno."
    ],
    [
      "Señal posterior al limitador (mezcla mono)",
      "Pico de muestras y RMS de la mezcla mono tras el limitador, no pico verdadero."
    ],
    [
      "Restablecer EQ",
      "Restablece solo las diez bandas del EQ, no los efectos ni el enrutamiento."
    ],
    [
      "Restablecer efectos básicos",
      "Restablece solo graves, sonido envolvente y refuerzo de volumen."
    ],
    [
      "Restablecer efectos avanzados",
      "Restablece presencia, balance, compresor, reverberación y excitador. Conserva tempo, normalización y tono."
    ]
  ],
  "it": [
    [
      "Vista potenziatore audio",
      "Scegli Base o Avanzata senza modificare le impostazioni DSP."
    ],
    [
      "Confronto A/B",
      "Due istantanee temporanee degli effetti per il confronto; la navigazione non applica nessuna delle due."
    ],
    [
      "Segnale dopo il limiter (mix mono)",
      "Picco dei campioni e RMS del mix mono dopo il limiter, non true peak."
    ],
    [
      "Ripristina EQ",
      "Ripristina solo le dieci bande EQ, non gli effetti o l’instradamento."
    ],
    [
      "Ripristina effetti di base",
      "Ripristina solo bassi, surround e aumento del volume."
    ],
    [
      "Ripristina effetti avanzati",
      "Ripristina presenza, bilanciamento, compressore, riverbero ed exciter. Mantiene tempo, normalizzazione e altezza tonale."
    ]
  ],
  "pt": [
    [
      "Vista do melhorador de áudio",
      "Escolha Básica ou Avançada sem alterar as definições DSP."
    ],
    [
      "Comparação A/B",
      "Dois estados temporários de efeitos para comparação; a navegação não aplica nenhum."
    ],
    [
      "Sinal após limitador (mistura mono)",
      "Pico das amostras e RMS da mistura mono após o limitador, não pico verdadeiro."
    ],
    [
      "Repor equalizador",
      "Repõe apenas as dez bandas EQ, não os efeitos ou encaminhamento."
    ],
    [
      "Repor efeitos básicos",
      "Repõe apenas graves, surround e reforço de volume."
    ],
    [
      "Repor efeitos avançados",
      "Repõe presença, balanço, compressor, reverberação e excitador. Mantém tempo, normalização e altura tonal."
    ]
  ],
  "ru": [
    [
      "Вид улучшения звука",
      "Выберите базовый или расширенный вид без изменения параметров DSP."
    ],
    [
      "Сравнение A/B",
      "Два временных состояния эффектов для сравнения; переход по разделам не применяет ни одно из них."
    ],
    [
      "Сигнал после лимитера (моно)",
      "Пик отсчётов и RMS моносмеси после лимитера, не истинный пик."
    ],
    [
      "Сброс эквалайзера",
      "Сбрасывает только десять полос EQ, не эффекты и не маршрутизацию."
    ],
    [
      "Сброс базовых эффектов",
      "Сбрасывает только бас, объёмный звук и усиление громкости."
    ],
    [
      "Сброс расширенных эффектов",
      "Сбрасывает присутствие, баланс, компрессор, реверберацию и эксайтер. Темп, нормализация и высота тона не меняются."
    ]
  ],
  "tr": [
    [
      "Ses iyileştirici görünümü",
      "DSP ayarlarını değiştirmeden Temel veya Gelişmiş görünümü seçin."
    ],
    [
      "A/B karşılaştırması",
      "Karşılaştırma için iki geçici efekt durumu; gezinme hiçbirini uygulamaz."
    ],
    [
      "Sınırlayıcı sonrası sinyal (mono karışım)",
      "Sınırlayıcı sonrası mono karışımın örnek tepe ve RMS değerleri; gerçek tepe değildir."
    ],
    [
      "EQ'yu sıfırla",
      "Yalnızca on EQ bandını sıfırlar, efektleri veya yönlendirmeyi değil."
    ],
    [
      "Temel efektleri sıfırla",
      "Yalnızca bas, çevresel ses ve ses yükseltmeyi sıfırlar."
    ],
    [
      "Gelişmiş efektleri sıfırla",
      "Presence, denge, kompresör, yankı ve exciter ayarlarını sıfırlar. Tempo, normalizasyon ve perde değişmez."
    ]
  ],
  "pl": [
    [
      "Widok wzmacniacza dźwięku",
      "Wybierz Podstawowy lub Zaawansowany bez zmiany ustawień DSP."
    ],
    [
      "Porównanie A/B",
      "Dwa tymczasowe stany efektów do porównania; nawigacja nie stosuje żadnego z nich."
    ],
    [
      "Sygnał za limiterem (miks mono)",
      "Szczyt próbek i RMS miksu mono za limiterem, nie true peak."
    ],
    [
      "Reset korektora",
      "Resetuje tylko dziesięć pasm EQ, nie efekty ani routing."
    ],
    [
      "Reset efektów podstawowych",
      "Resetuje tylko bas, dźwięk przestrzenny i wzmocnienie głośności."
    ],
    [
      "Reset efektów zaawansowanych",
      "Resetuje prezencję, balans, kompresor, pogłos i exciter. Tempo, normalizacja i wysokość tonu bez zmian."
    ]
  ],
  "nl": [
    [
      "Weergave audioverbetering",
      "Kies Basis of Geavanceerd zonder DSP-instellingen te wijzigen."
    ],
    [
      "A/B-vergelijking",
      "Twee tijdelijke effectinstellingen ter vergelijking; navigeren past geen van beide toe."
    ],
    [
      "Signaal na limiter (monomix)",
      "Samplepiek en RMS van de monomix na de limiter, geen true peak."
    ],
    [
      "EQ herstellen",
      "Herstelt alleen de tien EQ-banden, niet effecten of routering."
    ],
    [
      "Basiseffecten herstellen",
      "Herstelt alleen bas, surround en volumeversterking."
    ],
    [
      "Geavanceerde effecten herstellen",
      "Herstelt presence, balans, compressor, galm en exciter. Tempo, normalisatie en toonhoogte blijven gelijk."
    ]
  ],
  "sv": [
    [
      "Ljudförbättrarens vy",
      "Välj grundläggande eller avancerad vy utan att ändra DSP-inställningarna."
    ],
    [
      "A/B-jämförelse",
      "Två tillfälliga effektlägen för jämförelse; navigering tillämpar inget av dem."
    ],
    [
      "Signal efter limiter (monomix)",
      "Sampeltopp och RMS för monomixen efter limitern, inte true peak."
    ],
    [
      "Återställ EQ",
      "Återställer endast de tio EQ-banden, inte effekter eller routning."
    ],
    [
      "Återställ grundeffekter",
      "Återställer endast bas, surround och volymförstärkning."
    ],
    [
      "Återställ avancerade effekter",
      "Återställer presence, balans, kompressor, reverb och exciter. Tempo, normalisering och tonhöjd ändras inte."
    ]
  ],
  "da": [
    [
      "Lydforbedrerens visning",
      "Vælg grundlæggende eller avanceret visning uden at ændre DSP-indstillingerne."
    ],
    [
      "A/B-sammenligning",
      "To midlertidige effekttilstande til sammenligning; navigation anvender ingen af dem."
    ],
    [
      "Signal efter limiter (monomiks)",
      "Sampletop og RMS for monomikset efter limiteren, ikke true peak."
    ],
    [
      "Nulstil EQ",
      "Nulstiller kun de ti EQ-bånd, ikke effekter eller routing."
    ],
    [
      "Nulstil grundeffekter",
      "Nulstiller kun bas, surround og lydstyrkeforstærkning."
    ],
    [
      "Nulstil avancerede effekter",
      "Nulstiller presence, balance, kompressor, rumklang og exciter. Tempo, normalisering og tonehøjde ændres ikke."
    ]
  ],
  "no": [
    [
      "Visning for lydforbedring",
      "Velg grunnleggende eller avansert visning uten å endre DSP-innstillingene."
    ],
    [
      "A/B-sammenligning",
      "To midlertidige effekttilstander til sammenligning; navigering bruker ingen av dem."
    ],
    [
      "Signal etter limiter (monomiks)",
      "Sampletopp og RMS for monomiksen etter limiteren, ikke true peak."
    ],
    [
      "Tilbakestill EQ",
      "Tilbakestiller bare de ti EQ-båndene, ikke effekter eller ruting."
    ],
    [
      "Tilbakestill grunneffekter",
      "Tilbakestiller bare bass, surround og volumforsterkning."
    ],
    [
      "Tilbakestill avanserte effekter",
      "Tilbakestiller presence, balanse, kompressor, romklang og exciter. Tempo, normalisering og tonehøyde beholdes."
    ]
  ],
  "fi": [
    [
      "Äänenparannuksen näkymä",
      "Valitse perus- tai edistynyt näkymä muuttamatta DSP-asetuksia."
    ],
    [
      "A/B-vertailu",
      "Kaksi tilapäistä tehostetilaa vertailuun; siirtyminen ei ota kumpaakaan käyttöön."
    ],
    [
      "Signaali rajoittimen jälkeen (monomiksaus)",
      "Monomiksauksen näytehuippu ja RMS rajoittimen jälkeen, ei todellinen huippu."
    ],
    [
      "Palauta taajuuskorjain",
      "Palauttaa vain kymmenen EQ-kaistaa, ei tehosteita tai reititystä."
    ],
    [
      "Palauta perustehosteet",
      "Palauttaa vain basson, tilaäänen ja äänenvoimakkuuden vahvistuksen."
    ],
    [
      "Palauta edistyneet tehosteet",
      "Palauttaa presence-, balanssi-, kompressori-, kaiku- ja exciter-asetukset. Tempo, normalisointi ja sävelkorkeus säilyvät."
    ]
  ],
  "cs": [
    [
      "Zobrazení vylepšení zvuku",
      "Vyberte základní nebo pokročilé zobrazení bez změny nastavení DSP."
    ],
    [
      "Porovnání A/B",
      "Dva dočasné stavy efektů pro porovnání; navigace žádný z nich nepoužije."
    ],
    [
      "Signál za limiterem (mono mix)",
      "Špička vzorků a RMS mono mixu za limiterem, nikoli true peak."
    ],
    [
      "Reset ekvalizéru",
      "Resetuje pouze deset pásem EQ, nikoli efekty či směrování."
    ],
    [
      "Reset základních efektů",
      "Resetuje pouze basy, prostorový zvuk a zesílení hlasitosti."
    ],
    [
      "Reset pokročilých efektů",
      "Resetuje presence, vyvážení, kompresor, dozvuk a exciter. Tempo, normalizace a výška tónu zůstávají."
    ]
  ],
  "sk": [
    [
      "Zobrazenie vylepšenia zvuku",
      "Vyberte základné alebo pokročilé zobrazenie bez zmeny nastavení DSP."
    ],
    [
      "Porovnanie A/B",
      "Dva dočasné stavy efektov na porovnanie; navigácia nepoužije ani jeden."
    ],
    [
      "Signál za limiterom (mono mix)",
      "Špička vzoriek a RMS mono mixu za limiterom, nie true peak."
    ],
    [
      "Obnoviť ekvalizér",
      "Obnoví iba desať pásiem EQ, nie efekty ani smerovanie."
    ],
    [
      "Obnoviť základné efekty",
      "Obnoví iba basy, priestorový zvuk a zosilnenie hlasitosti."
    ],
    [
      "Obnoviť pokročilé efekty",
      "Obnoví presence, vyváženie, kompresor, dozvuk a exciter. Tempo, normalizácia a výška tónu zostanú."
    ]
  ],
  "hu": [
    [
      "Hangjavító nézet",
      "Válasszon alap vagy speciális nézetet a DSP-beállítások módosítása nélkül."
    ],
    [
      "A/B összehasonlítás",
      "Két ideiglenes effektállapot összehasonlításra; a navigáció egyiket sem alkalmazza."
    ],
    [
      "Limiter utáni jel (mono keverék)",
      "A mono keverék mintacsúcsa és RMS-értéke a limiter után, nem valódi csúcsérték."
    ],
    [
      "EQ visszaállítása",
      "Csak a tíz EQ-sávot állítja vissza, nem az effekteket vagy a jelirányítást."
    ],
    [
      "Alap effektek visszaállítása",
      "Csak a basszust, térhatást és hangerő-erősítést állítja vissza."
    ],
    [
      "Speciális effektek visszaállítása",
      "Visszaállítja a presence, balansz, kompresszor, zengetés és exciter beállításait. A tempó, normalizálás és hangmagasság változatlan."
    ]
  ],
  "ro": [
    [
      "Vizualizarea îmbunătățirii audio",
      "Alegeți modul de bază sau avansat fără a modifica setările DSP."
    ],
    [
      "Comparație A/B",
      "Două stări temporare ale efectelor pentru comparație; navigarea nu aplică niciuna."
    ],
    [
      "Semnal după limitator (mix mono)",
      "Vârful eșantioanelor și RMS al mixului mono după limitator, nu vârf real."
    ],
    [
      "Resetare egalizator",
      "Resetează doar cele zece benzi EQ, nu efectele sau rutarea."
    ],
    [
      "Resetare efecte de bază",
      "Resetează doar basul, sunetul surround și amplificarea volumului."
    ],
    [
      "Resetare efecte avansate",
      "Resetează prezența, balansul, compresorul, reverberația și excitatorul. Tempo-ul, normalizarea și înălțimea sunetului rămân neschimbate."
    ]
  ],
  "uk": [
    [
      "Подання покращення звуку",
      "Виберіть базове або розширене подання без зміни налаштувань DSP."
    ],
    [
      "Порівняння A/B",
      "Два тимчасові стани ефектів для порівняння; навігація не застосовує жодного."
    ],
    [
      "Сигнал після лімітера (моносуміш)",
      "Пік відліків і RMS моносуміші після лімітера, не справжній пік."
    ],
    [
      "Скинути еквалайзер",
      "Скидає лише десять смуг EQ, а не ефекти чи маршрутизацію."
    ],
    [
      "Скинути базові ефекти",
      "Скидає лише баси, об’ємний звук і підсилення гучності."
    ],
    [
      "Скинути розширені ефекти",
      "Скидає presence, баланс, компресор, реверберацію й ексайтер. Темп, нормалізація та висота тону не змінюються."
    ]
  ]
};
// R5: complete Subtitle Center guide routes.
const subtitleGuideIds=["vpSubPreferredLanguage","vpSubTrack","vpSubOnlineToggle","vpSubAudit","vpSubAutoSync","vpSubEmbeddedList","vpSubEditor","vpSubImportBeside","vpSubBatchStart","vpSubSaveSrt","vpSubSize","subtitleCenterHeading","subtitleDraftHeading"];
const subtitleGuideLocales={
  "fr": [
    [
      "Langue préférée des sous-titres associés",
      "Définit la priorité à la prochaine ouverture, indépendamment de la recherche en ligne."
    ],
    [
      "Sous-titres intégrés et externes",
      "Sélectionnez une piste disponible ou chargez des sous-titres. La prise en charge dépend du lecteur."
    ],
    [
      "Rechercher et télécharger des sous-titres",
      "Ouvrez la section en ligne et configurez les identifiants du fournisseur si nécessaire."
    ],
    [
      "Vérification et recherche groupée de sous-titres",
      "Vérifiez les listes de vidéos, les sous-titres manquants et les résultats avant l’enregistrement."
    ],
    [
      "Synchronisation et édition des sous-titres",
      "Essayez le décalage, les points de repère ou la synchronisation automatique. Vérifiez le résultat."
    ],
    [
      "Extraire les sous-titres intégrés",
      "Examinez les pistes disponibles et extrayez le texte pris en charge."
    ],
    [
      "Éditeur de sous-titres",
      "Modifiez le texte ou le minutage et vérifiez avant d’enregistrer."
    ],
    [
      "Importer des sous-titres ou une archive RAR",
      "Importez à côté de la vidéo ; RAR nécessite une version compatible de 7-Zip si nécessaire."
    ],
    [
      "Traitement groupé des sous-titres",
      "Sélectionnez les fichiers et vérifiez les résultats avant l’enregistrement."
    ],
    [
      "Enregistrer SRT et VTT",
      "Enregistrez une copie synchronisée sous un nouveau nom."
    ],
    [
      "Taille et couleur des sous-titres",
      "Ajustez l’apparence lorsque cela est pris en charge."
    ],
    [
      "Centre de sous-titres",
      "Espace de travail des sous-titres pour la source vidéo actuelle."
    ],
    [
      "Éditeur autonome de sous-titres",
      "Importez, ajoutez, modifiez et supprimez des répliques sans vidéo. Exportez une copie SRT/VTT distincte."
    ]
  ],
  "de": [
    [
      "Bevorzugte Sprache externer Untertitel",
      "Legt die Priorität beim nächsten Öffnen unabhängig von der Onlinesuche fest."
    ],
    [
      "Eingebettete und externe Untertitel",
      "Wählen Sie eine verfügbare Spur oder laden Sie Untertitel. Die Unterstützung hängt vom Player ab."
    ],
    [
      "Untertitel suchen und herunterladen",
      "Öffnen Sie den Onlinebereich und konfigurieren Sie bei Bedarf die Zugangsdaten des Anbieters."
    ],
    [
      "Untertitelprüfung und Stapelsuche",
      "Prüfen Sie Videolisten, fehlende Untertitel und Ergebnisse vor dem Speichern."
    ],
    [
      "Untertitel synchronisieren und bearbeiten",
      "Probieren Sie Verzögerung, Referenzpunkte oder automatische Synchronisierung aus. Prüfen Sie das Ergebnis."
    ],
    [
      "Eingebettete Untertitel extrahieren",
      "Prüfen Sie verfügbare Spuren und extrahieren Sie unterstützten Text."
    ],
    [
      "Untertiteleditor",
      "Bearbeiten Sie Text oder Zeitangaben und prüfen Sie diese vor dem Speichern."
    ],
    [
      "Untertiteldatei oder RAR importieren",
      "Importieren Sie neben dem Video; RAR benötigt bei Bedarf ein kompatibles 7-Zip."
    ],
    [
      "Untertitel-Stapelverarbeitung",
      "Wählen Sie Dateien und prüfen Sie Ergebnisse vor dem Speichern."
    ],
    [
      "SRT und VTT speichern",
      "Speichern Sie eine synchronisierte Kopie unter einem neuen Namen."
    ],
    [
      "Untertitelgröße und -farbe",
      "Passen Sie die Darstellung an, sofern unterstützt."
    ],
    [
      "Untertitelzentrum",
      "Untertitel-Arbeitsbereich für die aktuelle Videoquelle."
    ],
    [
      "Eigenständiger Untertiteleditor",
      "Importieren, ergänzen, bearbeiten und löschen Sie Untertiteleinträge ohne Video. Exportieren Sie eine separate SRT/VTT-Kopie."
    ]
  ],
  "es": [
    [
      "Idioma preferido de subtítulos asociados",
      "Establece la prioridad al volver a abrir, independientemente de la búsqueda en línea."
    ],
    [
      "Subtítulos integrados y externos",
      "Selecciona una pista disponible o carga subtítulos. La compatibilidad depende del reproductor."
    ],
    [
      "Buscar y descargar subtítulos",
      "Abre la sección en línea y configura las credenciales del proveedor cuando sean necesarias."
    ],
    [
      "Revisión y búsqueda por lotes de subtítulos",
      "Revisa las listas de vídeos, subtítulos ausentes y resultados antes de guardar."
    ],
    [
      "Sincronizar y editar subtítulos",
      "Prueba el retardo, los puntos de referencia o la sincronización automática. Verifica el resultado."
    ],
    [
      "Extraer subtítulos integrados",
      "Examina las pistas disponibles y extrae el texto compatible."
    ],
    [
      "Editor de subtítulos",
      "Edita el texto o los tiempos y revisa antes de guardar."
    ],
    [
      "Importar archivo de subtítulos o RAR",
      "Importa junto al vídeo; RAR requiere un 7-Zip compatible cuando sea necesario."
    ],
    [
      "Procesamiento de subtítulos por lotes",
      "Selecciona los archivos y revisa los resultados antes de guardar."
    ],
    [
      "Guardar SRT y VTT",
      "Guarda una copia sincronizada con otro nombre."
    ],
    [
      "Tamaño y color de subtítulos",
      "Ajusta el aspecto cuando se admita."
    ],
    [
      "Centro de subtítulos",
      "Espacio de trabajo de subtítulos para la fuente de vídeo actual."
    ],
    [
      "Editor independiente de subtítulos",
      "Importa, añade, edita y elimina entradas sin vídeo. Exporta una copia SRT/VTT aparte."
    ]
  ],
  "it": [
    [
      "Lingua preferita dei sottotitoli associati",
      "Imposta la priorità alla prossima apertura, indipendentemente dalla ricerca online."
    ],
    [
      "Sottotitoli incorporati ed esterni",
      "Seleziona una traccia disponibile o carica i sottotitoli. Il supporto dipende dal lettore."
    ],
    [
      "Cerca e scarica sottotitoli",
      "Apri la sezione online e configura le credenziali del fornitore se richieste."
    ],
    [
      "Verifica e ricerca in serie dei sottotitoli",
      "Controlla gli elenchi video, i sottotitoli mancanti e i risultati prima del salvataggio."
    ],
    [
      "Sincronizza e modifica sottotitoli",
      "Prova ritardo, punti di riferimento o sincronizzazione automatica. Verifica il risultato."
    ],
    [
      "Estrai sottotitoli incorporati",
      "Esamina le tracce disponibili ed estrai il testo supportato."
    ],
    [
      "Editor sottotitoli",
      "Modifica testo o tempi e verifica prima di salvare."
    ],
    [
      "Importa file sottotitoli o RAR",
      "Importa accanto al video; RAR richiede 7-Zip compatibile se necessario."
    ],
    [
      "Elaborazione in serie dei sottotitoli",
      "Seleziona i file e verifica i risultati prima del salvataggio."
    ],
    [
      "Salva SRT e VTT",
      "Salva una copia sincronizzata con un nuovo nome."
    ],
    [
      "Dimensione e colore dei sottotitoli",
      "Regola l’aspetto quando supportato."
    ],
    [
      "Centro sottotitoli",
      "Area sottotitoli per la sorgente video corrente."
    ],
    [
      "Editor sottotitoli autonomo",
      "Importa, aggiungi, modifica ed elimina voci senza video. Esporta una copia SRT/VTT separata."
    ]
  ],
  "pt": [
    [
      "Idioma preferido das legendas associadas",
      "Define a prioridade na próxima abertura, independentemente da pesquisa online."
    ],
    [
      "Legendas incorporadas e externas",
      "Selecione uma faixa disponível ou carregue legendas. O suporte depende do leitor."
    ],
    [
      "Pesquisar e descarregar legendas",
      "Abra a secção online e configure as credenciais do fornecedor quando necessário."
    ],
    [
      "Verificação e pesquisa em lote de legendas",
      "Verifique listas de vídeos, legendas em falta e resultados antes de guardar."
    ],
    [
      "Sincronização e edição de legendas",
      "Experimente atraso, pontos de referência ou sincronização automática. Verifique o resultado."
    ],
    [
      "Extrair legendas incorporadas",
      "Examine as faixas disponíveis e extraia texto suportado."
    ],
    [
      "Editor de legendas",
      "Edite texto ou tempos e reveja antes de guardar."
    ],
    [
      "Importar ficheiro de legendas ou RAR",
      "Importe junto ao vídeo; RAR requer 7-Zip compatível quando necessário."
    ],
    [
      "Processamento em lote de legendas",
      "Selecione ficheiros e reveja os resultados antes de guardar."
    ],
    [
      "Guardar SRT e VTT",
      "Guarde uma cópia sincronizada com um novo nome."
    ],
    [
      "Tamanho e cor das legendas",
      "Ajuste o aspeto quando suportado."
    ],
    [
      "Centro de legendas",
      "Área de trabalho de legendas para a fonte de vídeo atual."
    ],
    [
      "Editor autónomo de legendas",
      "Importe, adicione, edite e elimine entradas sem vídeo. Exporte uma cópia SRT/VTT separada."
    ]
  ],
  "ru": [
    [
      "Предпочитаемый язык внешних субтитров",
      "Задаёт приоритет при следующем открытии независимо от онлайн-поиска."
    ],
    [
      "Встроенные и внешние субтитры",
      "Выберите доступную дорожку или загрузите субтитры. Поддержка зависит от проигрывателя."
    ],
    [
      "Поиск и загрузка субтитров",
      "Откройте онлайн-раздел и настройте учётные данные поставщика при необходимости."
    ],
    [
      "Проверка и пакетный поиск субтитров",
      "Проверьте списки видео, отсутствующие субтитры и результаты перед сохранением."
    ],
    [
      "Синхронизация и правка субтитров",
      "Попробуйте задержку, опорные точки или автосинхронизацию. Проверьте результат."
    ],
    [
      "Извлечение встроенных субтитров",
      "Проверьте доступные дорожки и извлеките поддерживаемый текст."
    ],
    [
      "Редактор субтитров",
      "Измените текст или время и проверьте перед сохранением."
    ],
    [
      "Импорт субтитров или RAR",
      "Импортируйте рядом с видео; для RAR при необходимости нужен совместимый 7-Zip."
    ],
    [
      "Пакетная обработка субтитров",
      "Выберите файлы и проверьте результаты перед сохранением."
    ],
    [
      "Сохранить SRT и VTT",
      "Сохраните синхронизированную копию под новым именем."
    ],
    [
      "Размер и цвет субтитров",
      "Настройте внешний вид при наличии поддержки."
    ],
    [
      "Центр субтитров",
      "Рабочая область субтитров для текущего источника видео."
    ],
    [
      "Автономный редактор субтитров",
      "Импортируйте, добавляйте, редактируйте и удаляйте реплики без видео. Экспортируйте отдельную копию SRT/VTT."
    ]
  ],
  "tr": [
    [
      "Tercih edilen harici altyazı dili",
      "Çevrimiçi aramadan bağımsız olarak sonraki açılış önceliğini belirler."
    ],
    [
      "Gömülü ve harici altyazılar",
      "Kullanılabilir parçayı seçin veya altyazı yükleyin. Destek oynatıcıya bağlıdır."
    ],
    [
      "Altyazı ara ve indir",
      "Çevrimiçi bölümü açın ve gerektiğinde sağlayıcı kimlik bilgilerini yapılandırın."
    ],
    [
      "Altyazı denetimi ve toplu arama",
      "Kaydetmeden önce video listelerini, eksik altyazıları ve sonuçları denetleyin."
    ],
    [
      "Altyazı eşitleme ve düzenleme",
      "Gecikme, referans noktaları veya otomatik eşitlemeyi deneyin. Sonucu doğrulayın."
    ],
    [
      "Gömülü altyazıyı çıkar",
      "Kullanılabilir parçaları inceleyip desteklenen metni çıkarın."
    ],
    [
      "Altyazı düzenleyici",
      "Metni veya zamanlamayı düzenleyin ve kaydetmeden önce inceleyin."
    ],
    [
      "Altyazı dosyası veya RAR içe aktar",
      "Videonun yanına içe aktarın; RAR gerektiğinde uyumlu 7-Zip gerektirir."
    ],
    [
      "Toplu altyazı işleme",
      "Dosyaları seçin ve kaydetmeden önce sonuçları inceleyin."
    ],
    [
      "SRT ve VTT kaydet",
      "Eşitlenmiş kopyayı yeni adla kaydedin."
    ],
    [
      "Altyazı boyutu ve rengi",
      "Desteklendiğinde görünümü ayarlayın."
    ],
    [
      "Altyazı merkezi",
      "Geçerli video kaynağı için altyazı çalışma alanı."
    ],
    [
      "Bağımsız altyazı düzenleyici",
      "Video olmadan altyazı satırlarını içe aktarın, ekleyin, düzenleyin veya silin. Ayrı SRT/VTT kopyası dışa aktarın."
    ]
  ],
  "pl": [
    [
      "Preferowany język napisów zewnętrznych",
      "Ustawia priorytet przy następnym otwarciu niezależnie od wyszukiwania online."
    ],
    [
      "Napisy osadzone i zewnętrzne",
      "Wybierz dostępną ścieżkę lub wczytaj napisy. Obsługa zależy od odtwarzacza."
    ],
    [
      "Wyszukaj i pobierz napisy",
      "Otwórz sekcję online i skonfiguruj dane dostawcy, gdy są wymagane."
    ],
    [
      "Kontrola i wyszukiwanie wsadowe napisów",
      "Sprawdź listy wideo, brakujące napisy i wyniki przed zapisem."
    ],
    [
      "Synchronizacja i edycja napisów",
      "Wypróbuj opóźnienie, punkty odniesienia lub automatyczną synchronizację. Sprawdź wynik."
    ],
    [
      "Wyodrębnij osadzone napisy",
      "Sprawdź dostępne ścieżki i wyodrębnij obsługiwany tekst."
    ],
    [
      "Edytor napisów",
      "Edytuj tekst lub czasy i sprawdź przed zapisem."
    ],
    [
      "Import pliku napisów lub RAR",
      "Importuj obok wideo; RAR wymaga zgodnego 7-Zip w razie potrzeby."
    ],
    [
      "Wsadowe przetwarzanie napisów",
      "Wybierz pliki i sprawdź wyniki przed zapisem."
    ],
    [
      "Zapisz SRT i VTT",
      "Zapisz zsynchronizowaną kopię pod nową nazwą."
    ],
    [
      "Rozmiar i kolor napisów",
      "Dostosuj wygląd, jeśli jest obsługiwany."
    ],
    [
      "Centrum napisów",
      "Obszar napisów dla bieżącego źródła wideo."
    ],
    [
      "Samodzielny edytor napisów",
      "Importuj, dodawaj, edytuj i usuwaj wpisy bez wideo. Eksportuj osobną kopię SRT/VTT."
    ]
  ],
  "nl": [
    [
      "Voorkeurstaal externe ondertitels",
      "Stelt de prioriteit bij de volgende opening in, onafhankelijk van online zoeken."
    ],
    [
      "Ingesloten en externe ondertitels",
      "Selecteer een beschikbare track of laad ondertitels. Ondersteuning hangt af van de speler."
    ],
    [
      "Ondertitels zoeken en downloaden",
      "Open het onlinegedeelte en stel indien nodig de toegangsgegevens van de aanbieder in."
    ],
    [
      "Ondertitels controleren en batchgewijs zoeken",
      "Controleer videolijsten, ontbrekende ondertitels en resultaten vóór het opslaan."
    ],
    [
      "Ondertitels synchroniseren en bewerken",
      "Probeer vertraging, referentiepunten of automatische synchronisatie. Controleer het resultaat."
    ],
    [
      "Ingesloten ondertitels extraheren",
      "Bekijk beschikbare tracks en extraheer ondersteunde tekst."
    ],
    [
      "Ondertiteleditor",
      "Bewerk tekst of timing en controleer vóór het opslaan."
    ],
    [
      "Ondertitelbestand of RAR importeren",
      "Importeer naast de video; RAR vereist indien nodig een compatibele 7-Zip."
    ],
    [
      "Batchverwerking ondertitels",
      "Selecteer bestanden en controleer de resultaten vóór het opslaan."
    ],
    [
      "SRT en VTT opslaan",
      "Sla een gesynchroniseerde kopie onder een nieuwe naam op."
    ],
    [
      "Ondertitelgrootte en -kleur",
      "Pas de weergave aan indien ondersteund."
    ],
    [
      "Ondertitelcentrum",
      "Werkruimte voor ondertitels van de huidige videobron."
    ],
    [
      "Zelfstandige ondertiteleditor",
      "Importeer, voeg toe, bewerk en verwijder regels zonder video. Exporteer een aparte SRT/VTT-kopie."
    ]
  ],
  "sv": [
    [
      "Önskat språk för externa undertexter",
      "Anger prioritet vid nästa öppning oberoende av onlinesökning."
    ],
    [
      "Inbäddade och externa undertexter",
      "Välj ett tillgängligt spår eller läs in undertexter. Stödet beror på spelaren."
    ],
    [
      "Sök och hämta undertexter",
      "Öppna onlinedelen och konfigurera leverantörens inloggningsuppgifter vid behov."
    ],
    [
      "Kontroll och gruppsökning av undertexter",
      "Granska videolistor, saknade undertexter och resultat före sparning."
    ],
    [
      "Synkronisera och redigera undertexter",
      "Prova fördröjning, referenspunkter eller automatisk synkronisering. Kontrollera resultatet."
    ],
    [
      "Extrahera inbäddade undertexter",
      "Granska tillgängliga spår och extrahera text som stöds."
    ],
    [
      "Undertextredigerare",
      "Redigera text eller tider och granska före sparning."
    ],
    [
      "Importera undertextfil eller RAR",
      "Importera bredvid videon; RAR kräver kompatibelt 7-Zip vid behov."
    ],
    [
      "Gruppbearbetning av undertexter",
      "Välj filer och granska resultaten före sparning."
    ],
    [
      "Spara SRT och VTT",
      "Spara en synkroniserad kopia under nytt namn."
    ],
    [
      "Storlek och färg på undertexter",
      "Justera utseendet där det stöds."
    ],
    [
      "Undertextcenter",
      "Arbetsyta för undertexter till den aktuella videokällan."
    ],
    [
      "Fristående undertextredigerare",
      "Importera, lägg till, redigera och ta bort poster utan video. Exportera en separat SRT/VTT-kopia."
    ]
  ],
  "da": [
    [
      "Foretrukket sprog for eksterne undertekster",
      "Angiver prioritet ved næste åbning uafhængigt af onlinesøgning."
    ],
    [
      "Indlejrede og eksterne undertekster",
      "Vælg et tilgængeligt spor eller indlæs undertekster. Understøttelse afhænger af afspilleren."
    ],
    [
      "Søg og hent undertekster",
      "Åbn onlinedelen, og konfigurér udbyderens loginoplysninger ved behov."
    ],
    [
      "Kontrol og batchsøgning af undertekster",
      "Gennemgå videolister, manglende undertekster og resultater, før du gemmer."
    ],
    [
      "Synkronisering og redigering af undertekster",
      "Prøv forsinkelse, referencepunkter eller automatisk synkronisering. Kontrollér resultatet."
    ],
    [
      "Udtræk indlejrede undertekster",
      "Undersøg tilgængelige spor, og udtræk understøttet tekst."
    ],
    [
      "Underteksteditor",
      "Redigér tekst eller tidsangivelser, og gennemgå før lagring."
    ],
    [
      "Importér undertekstfil eller RAR",
      "Importér ved siden af videoen; RAR kræver kompatibelt 7-Zip ved behov."
    ],
    [
      "Batchbehandling af undertekster",
      "Vælg filer, og gennemgå resultaterne før lagring."
    ],
    [
      "Gem SRT og VTT",
      "Gem en synkroniseret kopi under et nyt navn."
    ],
    [
      "Undertekststørrelse og -farve",
      "Tilpas udseendet, hvor det understøttes."
    ],
    [
      "Undertekstcenter",
      "Arbejdsområde til undertekster for den aktuelle videokilde."
    ],
    [
      "Selvstændig underteksteditor",
      "Importér, tilføj, redigér og fjern poster uden video. Eksportér en separat SRT/VTT-kopi."
    ]
  ],
  "no": [
    [
      "Foretrukket språk for eksterne undertekster",
      "Angir prioritet ved neste åpning uavhengig av nettsøk."
    ],
    [
      "Innebygde og eksterne undertekster",
      "Velg et tilgjengelig spor eller last inn undertekster. Støtten avhenger av spilleren."
    ],
    [
      "Søk og last ned undertekster",
      "Åpne nettdelen og konfigurer leverandørens påloggingsopplysninger ved behov."
    ],
    [
      "Kontroll og gruppesøk etter undertekster",
      "Kontroller videolister, manglende undertekster og resultater før lagring."
    ],
    [
      "Synkronisering og redigering av undertekster",
      "Prøv forsinkelse, referansepunkter eller automatisk synkronisering. Kontroller resultatet."
    ],
    [
      "Trekk ut innebygde undertekster",
      "Undersøk tilgjengelige spor og trekk ut støttet tekst."
    ],
    [
      "Undertekstredigering",
      "Rediger tekst eller tider og kontroller før lagring."
    ],
    [
      "Importer undertekstfil eller RAR",
      "Importer ved siden av videoen; RAR krever kompatibelt 7-Zip ved behov."
    ],
    [
      "Gruppebehandling av undertekster",
      "Velg filer og kontroller resultatene før lagring."
    ],
    [
      "Lagre SRT og VTT",
      "Lagre en synkronisert kopi med nytt navn."
    ],
    [
      "Undertekststørrelse og farge",
      "Juster utseendet der det støttes."
    ],
    [
      "Undertekstsenter",
      "Arbeidsområde for undertekster til gjeldende videokilde."
    ],
    [
      "Frittstående undertekstredigering",
      "Importer, legg til, rediger og slett poster uten video. Eksporter en separat SRT/VTT-kopi."
    ]
  ],
  "fi": [
    [
      "Ulkoisten tekstitysten ensisijainen kieli",
      "Määrittää etusijan seuraavalla avauskerralla verkkhausta riippumatta."
    ],
    [
      "Upotetut ja ulkoiset tekstitykset",
      "Valitse käytettävissä oleva raita tai lataa tekstitys. Tuki riippuu soittimesta."
    ],
    [
      "Hae ja lataa tekstityksiä",
      "Avaa verkko-osio ja määritä tarvittaessa palveluntarjoajan tunnukset."
    ],
    [
      "Tekstitysten tarkistus ja erähaku",
      "Tarkista videolistat, puuttuvat tekstitykset ja tulokset ennen tallennusta."
    ],
    [
      "Tekstitysten synkronointi ja muokkaus",
      "Kokeile viivettä, vertailupisteitä tai automaattista synkronointia. Tarkista tulos."
    ],
    [
      "Poimi upotetut tekstitykset",
      "Tarkista käytettävissä olevat raidat ja poimi tuettu teksti."
    ],
    [
      "Tekstityseditori",
      "Muokkaa tekstiä tai ajoitusta ja tarkista ennen tallennusta."
    ],
    [
      "Tuo tekstitystiedosto tai RAR",
      "Tuo videotiedoston viereen; RAR vaatii tarvittaessa yhteensopivan 7-Zipin."
    ],
    [
      "Tekstitysten eräkäsittely",
      "Valitse tiedostot ja tarkista tulokset ennen tallennusta."
    ],
    [
      "Tallenna SRT ja VTT",
      "Tallenna synkronoitu kopio uudella nimellä."
    ],
    [
      "Tekstityksen koko ja väri",
      "Säädä ulkoasua, jos toiminto on tuettu."
    ],
    [
      "Tekstityskeskus",
      "Nykyisen videolähteen tekstitysten työtila."
    ],
    [
      "Itsenäinen tekstityseditori",
      "Tuo, lisää, muokkaa ja poista tekstitysrivejä ilman videota. Vie erillinen SRT/VTT-kopio."
    ]
  ],
  "cs": [
    [
      "Preferovaný jazyk externích titulků",
      "Nastaví prioritu při příštím otevření nezávisle na online hledání."
    ],
    [
      "Vložené a externí titulky",
      "Vyberte dostupnou stopu nebo načtěte titulky. Podpora závisí na přehrávači."
    ],
    [
      "Hledat a stáhnout titulky",
      "Otevřete online sekci a v případě potřeby nastavte přihlašovací údaje poskytovatele."
    ],
    [
      "Kontrola a dávkové hledání titulků",
      "Zkontrolujte seznamy videí, chybějící titulky a výsledky před uložením."
    ],
    [
      "Synchronizace a úprava titulků",
      "Vyzkoušejte zpoždění, referenční body nebo automatickou synchronizaci. Ověřte výsledek."
    ],
    [
      "Extrahovat vložené titulky",
      "Prohlédněte dostupné stopy a extrahujte podporovaný text."
    ],
    [
      "Editor titulků",
      "Upravte text nebo časy a zkontrolujte před uložením."
    ],
    [
      "Import souboru titulků nebo RAR",
      "Importujte vedle videa; RAR podle potřeby vyžaduje kompatibilní 7-Zip."
    ],
    [
      "Dávkové zpracování titulků",
      "Vyberte soubory a zkontrolujte výsledky před uložením."
    ],
    [
      "Uložit SRT a VTT",
      "Uložte synchronizovanou kopii pod novým názvem."
    ],
    [
      "Velikost a barva titulků",
      "Upravte vzhled, pokud je podporován."
    ],
    [
      "Centrum titulků",
      "Pracovní prostor titulků pro aktuální zdroj videa."
    ],
    [
      "Samostatný editor titulků",
      "Importujte, přidávejte, upravujte a odstraňujte položky bez videa. Exportujte samostatnou kopii SRT/VTT."
    ]
  ],
  "sk": [
    [
      "Preferovaný jazyk externých titulkov",
      "Nastaví prioritu pri ďalšom otvorení nezávisle od online hľadania."
    ],
    [
      "Vložené a externé titulky",
      "Vyberte dostupnú stopu alebo načítajte titulky. Podpora závisí od prehrávača."
    ],
    [
      "Hľadať a stiahnuť titulky",
      "Otvorte online sekciu a podľa potreby nastavte prihlasovacie údaje poskytovateľa."
    ],
    [
      "Kontrola a dávkové hľadanie titulkov",
      "Skontrolujte zoznamy videí, chýbajúce titulky a výsledky pred uložením."
    ],
    [
      "Synchronizácia a úprava titulkov",
      "Vyskúšajte oneskorenie, referenčné body alebo automatickú synchronizáciu. Overte výsledok."
    ],
    [
      "Extrahovať vložené titulky",
      "Preskúmajte dostupné stopy a extrahujte podporovaný text."
    ],
    [
      "Editor titulkov",
      "Upravte text alebo časy a skontrolujte pred uložením."
    ],
    [
      "Import súboru titulkov alebo RAR",
      "Importujte vedľa videa; RAR podľa potreby vyžaduje kompatibilný 7-Zip."
    ],
    [
      "Dávkové spracovanie titulkov",
      "Vyberte súbory a skontrolujte výsledky pred uložením."
    ],
    [
      "Uložiť SRT a VTT",
      "Uložte synchronizovanú kópiu pod novým názvom."
    ],
    [
      "Veľkosť a farba titulkov",
      "Upravte vzhľad, ak je podporovaný."
    ],
    [
      "Centrum titulkov",
      "Pracovný priestor titulkov pre aktuálny zdroj videa."
    ],
    [
      "Samostatný editor titulkov",
      "Importujte, pridávajte, upravujte a odstraňujte položky bez videa. Exportujte samostatnú kópiu SRT/VTT."
    ]
  ],
  "hu": [
    [
      "Külső felirat előnyben részesített nyelve",
      "A következő megnyitás prioritását állítja be az online kereséstől függetlenül."
    ],
    [
      "Beágyazott és külső feliratok",
      "Válasszon elérhető sávot vagy töltsön be feliratot. A támogatás a lejátszótól függ."
    ],
    [
      "Feliratkeresés és letöltés",
      "Nyissa meg az online részt, és szükség esetén állítsa be a szolgáltatói hitelesítő adatokat."
    ],
    [
      "Feliratellenőrzés és kötegelt keresés",
      "Mentés előtt ellenőrizze a videólistákat, hiányzó feliratokat és eredményeket."
    ],
    [
      "Feliratok szinkronizálása és szerkesztése",
      "Próbálja ki a késleltetést, referenciapontokat vagy automatikus szinkronizálást. Ellenőrizze az eredményt."
    ],
    [
      "Beágyazott feliratok kinyerése",
      "Vizsgálja meg az elérhető sávokat, és nyerje ki a támogatott szöveget."
    ],
    [
      "Feliratszerkesztő",
      "Szerkessze a szöveget vagy időzítést, és ellenőrizze mentés előtt."
    ],
    [
      "Feliratfájl vagy RAR importálása",
      "Importáljon a videó mellé; RAR esetén szükség szerint kompatibilis 7-Zip kell."
    ],
    [
      "Feliratok kötegelt feldolgozása",
      "Válasszon fájlokat, és mentés előtt ellenőrizze az eredményeket."
    ],
    [
      "SRT és VTT mentése",
      "Mentse a szinkronizált másolatot új néven."
    ],
    [
      "Felirat mérete és színe",
      "Állítsa be a megjelenést, ha támogatott."
    ],
    [
      "Feliratközpont",
      "Felirat-munkaterület az aktuális videóforráshoz."
    ],
    [
      "Önálló feliratszerkesztő",
      "Importáljon, adjon hozzá, szerkesszen és töröljön bejegyzéseket videó nélkül. Exportáljon külön SRT/VTT-másolatot."
    ]
  ],
  "ro": [
    [
      "Limba preferată a subtitrărilor externe",
      "Stabilește prioritatea la următoarea deschidere independent de căutarea online."
    ],
    [
      "Subtitrări integrate și externe",
      "Selectați o pistă disponibilă sau încărcați subtitrări. Suportul depinde de player."
    ],
    [
      "Caută și descarcă subtitrări",
      "Deschideți secțiunea online și configurați datele de acces ale furnizorului când este necesar."
    ],
    [
      "Verificare și căutare în lot a subtitrărilor",
      "Verificați listele video, subtitrările lipsă și rezultatele înainte de salvare."
    ],
    [
      "Sincronizare și editare subtitrări",
      "Încercați întârzierea, punctele de referință sau sincronizarea automată. Verificați rezultatul."
    ],
    [
      "Extragere subtitrări integrate",
      "Examinați pistele disponibile și extrageți textul acceptat."
    ],
    [
      "Editor de subtitrări",
      "Editați textul sau timpii și verificați înainte de salvare."
    ],
    [
      "Import fișier de subtitrări sau RAR",
      "Importați lângă video; RAR necesită 7-Zip compatibil dacă este cazul."
    ],
    [
      "Procesare în lot de subtitrări",
      "Selectați fișierele și verificați rezultatele înainte de salvare."
    ],
    [
      "Salvează SRT și VTT",
      "Salvați o copie sincronizată cu un nume nou."
    ],
    [
      "Dimensiunea și culoarea subtitrărilor",
      "Ajustați aspectul când este acceptat."
    ],
    [
      "Centru de subtitrări",
      "Spațiu de lucru pentru subtitrările sursei video curente."
    ],
    [
      "Editor autonom de subtitrări",
      "Importați, adăugați, editați și ștergeți intrări fără video. Exportați o copie SRT/VTT separată."
    ]
  ],
  "uk": [
    [
      "Бажана мова зовнішніх субтитрів",
      "Задає пріоритет при наступному відкритті незалежно від онлайн-пошуку."
    ],
    [
      "Вбудовані й зовнішні субтитри",
      "Виберіть доступну доріжку або завантажте субтитри. Підтримка залежить від програвача."
    ],
    [
      "Пошук і завантаження субтитрів",
      "Відкрийте онлайн-розділ і налаштуйте облікові дані постачальника за потреби."
    ],
    [
      "Перевірка й пакетний пошук субтитрів",
      "Перевірте списки відео, відсутні субтитри й результати перед збереженням."
    ],
    [
      "Синхронізація та редагування субтитрів",
      "Спробуйте затримку, опорні точки або автоматичну синхронізацію. Перевірте результат."
    ],
    [
      "Видобування вбудованих субтитрів",
      "Перегляньте доступні доріжки й видобудьте підтримуваний текст."
    ],
    [
      "Редактор субтитрів",
      "Відредагуйте текст або час і перевірте перед збереженням."
    ],
    [
      "Імпорт файлу субтитрів або RAR",
      "Імпортуйте поруч із відео; для RAR за потреби потрібен сумісний 7-Zip."
    ],
    [
      "Пакетна обробка субтитрів",
      "Виберіть файли й перевірте результати перед збереженням."
    ],
    [
      "Зберегти SRT і VTT",
      "Збережіть синхронізовану копію під новою назвою."
    ],
    [
      "Розмір і колір субтитрів",
      "Налаштуйте вигляд за наявності підтримки."
    ],
    [
      "Центр субтитрів",
      "Робоча область субтитрів для поточного джерела відео."
    ],
    [
      "Автономний редактор субтитрів",
      "Імпортуйте, додавайте, редагуйте й вилучайте записи без відео. Експортуйте окрему копію SRT/VTT."
    ]
  ]
};
// R5: complete Video workspace guide routes.
const videoGuideIds=["vpChapters","vpCopyFrame","vpViewMode","vpPip","vpReveal","vpExportM3u","vpSort","vpGoTime","vpPlaybackStats","vpGPlay","vpCodecs","vpGpuDiagnostics","vpNative","vpBookmark","vpGPic","vpFx","vpResourceDiagnostics","vpOpen","vpSnap","vpNativeDecode","vpAudioDelay","vpNativeAudioTrack","vpCloseMedia","vpABExport","vpSleepVideo","vpReconnect","videoQuickTitle","vpTimeline"];
const videoGuideLocales={
  "fr": [
    [
      "Chapitres MKV",
      "Lisez à la demande les chapitres d’un MKV autorisé."
    ],
    [
      "Copier une image",
      "Copiez une image décodée par Chromium dans le presse-papiers."
    ],
    [
      "Affichage et zoom",
      "Ajustement, recadrage, étirement et zoom avec Chromium."
    ],
    [
      "Image dans l’image",
      "Petite fenêtre lorsque Chromium le permet."
    ],
    [
      "Afficher et copier le chemin",
      "Pour les fichiers locaux autorisés, sans nouvel accès."
    ],
    [
      "Exporter la liste M3U",
      "Enregistrez chemins et URL dans un nouveau fichier UTF-8."
    ],
    [
      "Trier et réorganiser la liste",
      "Triez les titres ou déplacez l’élément actif sans relancer la lecture."
    ],
    [
      "Aller à un instant",
      "Saisissez des secondes ou M:SS/H:MM:SS pour un média actif avec recherche temporelle."
    ],
    [
      "Statistiques de lecture",
      "Consultez à la demande les compteurs d’images disponibles de Chromium."
    ],
    [
      "Commandes vidéo",
      "Vitesse, répétition, image par image et A–B dans Lecture."
    ],
    [
      "Packs de codecs et compatibilité",
      "Consultez les codecs Windows détectés. Leur installation ne garantit pas la lecture."
    ],
    [
      "Diagnostic GPU et ressources",
      "Vérifiez capacités et diagnostics. Ne modifiez les réglages qu’en cas de besoin."
    ],
    [
      "Lecteur natif alternatif",
      "Dépend du moteur disponible ; les voies expérimentales ne sont pas garanties."
    ],
    [
      "Signets vidéo",
      "Enregistrez une position pour y revenir rapidement."
    ],
    [
      "Réglages d’image vidéo",
      "Luminosité, contraste, saturation, rotation et retournement."
    ],
    [
      "Effets audio sur la vidéo",
      "Activez les effets compatibles pendant la lecture vidéo."
    ],
    [
      "Diagnostic CPU et RAM",
      "Consultez un instantané de l’utilisation des ressources."
    ],
    [
      "Ouvrir des fichiers audio et vidéo",
      "Choisissez les fichiers locaux avec le sélecteur commun."
    ],
    [
      "Capture vidéo",
      "Enregistrez une capture si le moteur le permet."
    ],
    [
      "Choix du décodeur",
      "Choisissez le mode LibVLC s’il est disponible."
    ],
    [
      "Synchronisation audio/vidéo",
      "Réglez le décalage audio dans une session LibVLC active et réinitialisez-le au besoin."
    ],
    [
      "Choix de la piste audio",
      "Choisissez une piste audio réelle dans une session LibVLC active."
    ],
    [
      "Fermer la vidéo",
      "Libérez les ressources vidéo sans vider la liste."
    ],
    [
      "Transfert A–B",
      "Préparez une découpe MKV basée sur les images clés sans lancer la conversion."
    ],
    [
      "Minuteur vidéo",
      "Ferme seulement la vidéo, pas l’application ni les conversions."
    ],
    [
      "Reconnexion du flux",
      "Nouvelle tentative HTTP(S) facultative après erreur, trois essais au maximum."
    ],
    [
      "Outils vidéo",
      "Accès rapide aux chapitres, pistes disponibles et commandes d’affichage."
    ],
    [
      "Chronologie",
      "Repères A–B précis, position actuelle et chapitres."
    ]
  ],
  "de": [
    [
      "MKV-Kapitel",
      "Lesen Sie bei Bedarf Kapitel einer freigegebenen MKV-Datei."
    ],
    [
      "Einzelbild kopieren",
      "Kopieren Sie ein von Chromium dekodiertes Bild in die Zwischenablage."
    ],
    [
      "Ansicht und Zoom",
      "Einpassen, Zuschneiden, Strecken und Zoomen mit Chromium."
    ],
    [
      "Bild im Bild",
      "Kleines Fenster, sofern Chromium es unterstützt."
    ],
    [
      "Pfad anzeigen und kopieren",
      "Für freigegebene lokale Dateien ohne neuen Zugriff."
    ],
    [
      "M3U-Liste exportieren",
      "Speichern Sie Pfade und URLs in einer neuen UTF-8-Datei."
    ],
    [
      "Wiedergabeliste sortieren und umordnen",
      "Sortieren Sie Titel oder verschieben Sie den aktiven Eintrag ohne Neustart der Wiedergabe."
    ],
    [
      "Zu Zeitposition springen",
      "Geben Sie Sekunden oder M:SS/H:MM:SS für das aktive Medium mit Suchfunktion ein."
    ],
    [
      "Wiedergabestatistik",
      "Prüfen Sie bei Bedarf verfügbare Chromium-Bildzähler."
    ],
    [
      "Videowiedergabesteuerung",
      "Geschwindigkeit, Wiederholung, Einzelbildschritte und A–B unter Wiedergabe."
    ],
    [
      "Codec-Pakete und Kompatibilität",
      "Prüfen Sie erkannte Windows-Codecs. Installation allein garantiert keine Wiedergabe."
    ],
    [
      "GPU- und Ressourcendiagnose",
      "Prüfen Sie Fähigkeiten und Diagnosen. Ändern Sie Einstellungen nur bei Bedarf."
    ],
    [
      "Alternativer nativer Player",
      "Abhängig vom verfügbaren Backend; experimentelle Wege sind nicht garantiert."
    ],
    [
      "Video-Lesezeichen",
      "Speichern Sie eine Position für die schnelle Rückkehr."
    ],
    [
      "Videobildeinstellungen",
      "Helligkeit, Kontrast, Sättigung, Drehen und Spiegeln."
    ],
    [
      "Enhancer-Effekte für Video",
      "Aktivieren Sie kompatible Effekte bei der Videowiedergabe."
    ],
    [
      "CPU- und RAM-Diagnose",
      "Prüfen Sie eine Momentaufnahme der Ressourcennutzung."
    ],
    [
      "Musik- und Videodateien öffnen",
      "Wählen Sie lokale Dateien über die gemeinsame Dateiauswahl."
    ],
    [
      "Video-Schnappschuss",
      "Speichern Sie eine Aufnahme, sofern das Backend dies unterstützt."
    ],
    [
      "Decoder auswählen",
      "Wählen Sie den LibVLC-Modus, falls verfügbar."
    ],
    [
      "Audio-/Videosynchronisierung",
      "Stellen Sie die Audioverzögerung in einer aktiven LibVLC-Sitzung ein und setzen Sie sie bei Bedarf zurück."
    ],
    [
      "Audiospur auswählen",
      "Wählen Sie eine tatsächliche Audiospur in einer aktiven LibVLC-Sitzung."
    ],
    [
      "Video schließen",
      "Geben Sie Videoressourcen frei, ohne die Wiedergabeliste zu leeren."
    ],
    [
      "A–B-Übertragung",
      "Bereiten Sie einen MKV-Schnitt anhand von Schlüsselbildern vor, ohne die Konvertierung zu starten."
    ],
    [
      "Video-Einschlaftimer",
      "Schließt nur das Video, nicht die Anwendung oder Konvertierungsaufträge."
    ],
    [
      "Stream erneut verbinden",
      "Optionaler HTTP(S)-Neuversuch nach Fehlern, höchstens drei Versuche."
    ],
    [
      "Videowerkzeuge",
      "Schnellzugriff auf Kapitel, verfügbare Spuren und Ansichtssteuerung."
    ],
    [
      "Zeitleiste",
      "Präzise A–B-Marken, aktuelle Position und Kapitel."
    ]
  ],
  "es": [
    [
      "Capítulos MKV",
      "Lee los capítulos de un MKV autorizado cuando se solicite."
    ],
    [
      "Copiar fotograma",
      "Copia al portapapeles un fotograma decodificado por Chromium."
    ],
    [
      "Vista y zoom",
      "Ajuste, recorte, estiramiento y zoom con Chromium."
    ],
    [
      "Imagen en imagen",
      "Ventana pequeña cuando Chromium lo permita."
    ],
    [
      "Mostrar y copiar ruta",
      "Para archivos locales autorizados, sin acceso nuevo."
    ],
    [
      "Exportar lista M3U",
      "Guarda rutas y URL en un nuevo archivo UTF-8."
    ],
    [
      "Ordenar y reorganizar lista",
      "Ordena títulos o mueve la entrada activa sin reiniciar la reproducción."
    ],
    [
      "Ir a un instante",
      "Introduce segundos o M:SS/H:MM:SS para un medio activo que permita desplazarse."
    ],
    [
      "Estadísticas de reproducción",
      "Consulta los contadores de fotogramas disponibles de Chromium."
    ],
    [
      "Controles de vídeo",
      "Velocidad, repetición, avance por fotogramas y A–B en Reproducción."
    ],
    [
      "Paquetes de códecs y compatibilidad",
      "Revisa los códecs de Windows detectados. Instalarlos no garantiza la reproducción."
    ],
    [
      "Diagnóstico de GPU y recursos",
      "Revisa capacidades y diagnóstico. Cambia ajustes solo si es necesario."
    ],
    [
      "Reproductor nativo alternativo",
      "Depende del motor disponible; las vías experimentales no están garantizadas."
    ],
    [
      "Marcadores de vídeo",
      "Guarda una posición para regresar rápidamente."
    ],
    [
      "Ajustes de imagen de vídeo",
      "Brillo, contraste, saturación, rotación y volteo."
    ],
    [
      "Efectos de audio en vídeo",
      "Activa efectos compatibles durante la reproducción de vídeo."
    ],
    [
      "Diagnóstico de CPU y RAM",
      "Consulta una instantánea del uso de recursos."
    ],
    [
      "Abrir archivos de música y vídeo",
      "Selecciona archivos locales con el selector común."
    ],
    [
      "Captura de vídeo",
      "Guarda una captura si el motor lo admite."
    ],
    [
      "Selección de decodificador",
      "Elige el modo LibVLC cuando esté disponible."
    ],
    [
      "Sincronización audio/vídeo",
      "Ajusta el retardo de audio en una sesión LibVLC activa y restablécelo si es necesario."
    ],
    [
      "Selección de pista de audio",
      "Elige una pista de audio real en una sesión LibVLC activa."
    ],
    [
      "Cerrar vídeo",
      "Libera recursos de vídeo sin vaciar la lista."
    ],
    [
      "Transferencia A–B",
      "Prepara un corte MKV basado en fotogramas clave sin iniciar la conversión."
    ],
    [
      "Temporizador de vídeo",
      "Cierra solo el vídeo, no la aplicación ni las conversiones."
    ],
    [
      "Reconectar flujo",
      "Reintento HTTP(S) opcional tras error, hasta tres intentos."
    ],
    [
      "Herramientas de vídeo",
      "Acceso rápido a capítulos, pistas disponibles y controles de vista."
    ],
    [
      "Línea de tiempo",
      "Marcadores A–B precisos, posición actual y capítulos."
    ]
  ],
  "it": [
    [
      "Capitoli MKV",
      "Leggi su richiesta i capitoli di un MKV autorizzato."
    ],
    [
      "Copia fotogramma",
      "Copia negli appunti un fotogramma decodificato da Chromium."
    ],
    [
      "Vista e zoom",
      "Adatta, ritaglia, estendi e ingrandisci con Chromium."
    ],
    [
      "Picture-in-picture",
      "Piccola finestra quando Chromium lo consente."
    ],
    [
      "Mostra e copia percorso",
      "Per file locali autorizzati, senza nuovo accesso."
    ],
    [
      "Esporta playlist M3U",
      "Salva percorsi e URL in un nuovo file UTF-8."
    ],
    [
      "Ordina e riordina playlist",
      "Ordina i titoli o sposta la voce attiva senza riavviare la riproduzione."
    ],
    [
      "Vai a un istante",
      "Inserisci secondi o M:SS/H:MM:SS per il contenuto attivo con ricerca temporale."
    ],
    [
      "Statistiche di riproduzione",
      "Controlla su richiesta i contatori di fotogrammi disponibili di Chromium."
    ],
    [
      "Controlli video",
      "Velocità, ripetizione, avanzamento per fotogrammi e A–B in Riproduzione."
    ],
    [
      "Pacchetti codec e compatibilità",
      "Controlla i codec Windows rilevati. L’installazione non garantisce la riproduzione."
    ],
    [
      "Diagnostica GPU e risorse",
      "Verifica capacità e diagnostica. Modifica le impostazioni solo se necessario."
    ],
    [
      "Lettore nativo alternativo",
      "Dipende dal motore disponibile; i percorsi sperimentali non sono garantiti."
    ],
    [
      "Segnalibri video",
      "Salva una posizione per ritornarvi rapidamente."
    ],
    [
      "Impostazioni immagine video",
      "Luminosità, contrasto, saturazione, rotazione e ribaltamento."
    ],
    [
      "Effetti audio sul video",
      "Attiva gli effetti compatibili durante la riproduzione video."
    ],
    [
      "Diagnostica CPU e RAM",
      "Esamina un’istantanea dell’uso delle risorse."
    ],
    [
      "Apri file musicali e video",
      "Scegli file locali con il selettore comune."
    ],
    [
      "Istantanea video",
      "Salva un’istantanea se supportata dal motore."
    ],
    [
      "Selezione decoder",
      "Scegli la modalità LibVLC quando disponibile."
    ],
    [
      "Sincronizzazione audio/video",
      "Imposta il ritardo audio in una sessione LibVLC attiva e ripristinalo se necessario."
    ],
    [
      "Selezione traccia audio",
      "Scegli una traccia audio reale in una sessione LibVLC attiva."
    ],
    [
      "Chiudi video",
      "Libera le risorse video senza svuotare la playlist."
    ],
    [
      "Trasferimento A–B",
      "Prepara un taglio MKV basato sui fotogrammi chiave senza avviare la conversione."
    ],
    [
      "Timer video",
      "Chiude solo il video, non l’applicazione o le conversioni."
    ],
    [
      "Riconnessione flusso",
      "Tentativo HTTP(S) facoltativo dopo errore, massimo tre tentativi."
    ],
    [
      "Strumenti video",
      "Accesso rapido a capitoli, tracce disponibili e comandi di visualizzazione."
    ],
    [
      "Timeline",
      "Marcatori A–B precisi, posizione attuale e capitoli."
    ]
  ],
  "pt": [
    [
      "Capítulos MKV",
      "Leia a pedido os capítulos de um MKV autorizado."
    ],
    [
      "Copiar fotograma",
      "Copie um fotograma descodificado pelo Chromium para a área de transferência."
    ],
    [
      "Vista e zoom",
      "Ajustar, recortar, esticar e ampliar com Chromium."
    ],
    [
      "Imagem na imagem",
      "Pequena janela quando o Chromium o permite."
    ],
    [
      "Mostrar e copiar caminho",
      "Para ficheiros locais autorizados, sem novo acesso."
    ],
    [
      "Exportar lista M3U",
      "Guarde caminhos e URL num novo ficheiro UTF-8."
    ],
    [
      "Ordenar e reorganizar lista",
      "Ordene títulos ou mova a entrada ativa sem reiniciar a reprodução."
    ],
    [
      "Ir para um instante",
      "Introduza segundos ou M:SS/H:MM:SS para conteúdo ativo que permita pesquisa temporal."
    ],
    [
      "Estatísticas de reprodução",
      "Consulte a pedido os contadores de fotogramas disponíveis do Chromium."
    ],
    [
      "Controlos de vídeo",
      "Velocidade, repetição, avanço por fotogramas e A–B em Reprodução."
    ],
    [
      "Pacotes de codecs e compatibilidade",
      "Verifique os codecs Windows detetados. A instalação não garante a reprodução."
    ],
    [
      "Diagnóstico de GPU e recursos",
      "Verifique capacidades e diagnósticos. Altere definições só quando necessário."
    ],
    [
      "Leitor nativo alternativo",
      "Depende do motor disponível; vias experimentais não são garantidas."
    ],
    [
      "Marcadores de vídeo",
      "Guarde uma posição para regressar rapidamente."
    ],
    [
      "Definições de imagem de vídeo",
      "Brilho, contraste, saturação, rotação e inversão."
    ],
    [
      "Efeitos de áudio no vídeo",
      "Ative efeitos compatíveis durante a reprodução de vídeo."
    ],
    [
      "Diagnóstico de CPU e RAM",
      "Consulte um instantâneo da utilização de recursos."
    ],
    [
      "Abrir ficheiros de música e vídeo",
      "Escolha ficheiros locais com o seletor comum."
    ],
    [
      "Captura de vídeo",
      "Guarde uma captura quando suportada pelo motor."
    ],
    [
      "Seleção de descodificador",
      "Escolha o modo LibVLC quando disponível."
    ],
    [
      "Sincronização áudio/vídeo",
      "Defina o atraso de áudio numa sessão LibVLC ativa e reponha quando necessário."
    ],
    [
      "Seleção da faixa de áudio",
      "Escolha uma faixa de áudio real numa sessão LibVLC ativa."
    ],
    [
      "Fechar vídeo",
      "Liberte recursos de vídeo sem limpar a lista."
    ],
    [
      "Transferência A–B",
      "Prepare um corte MKV baseado em fotogramas-chave sem iniciar a conversão."
    ],
    [
      "Temporizador de vídeo",
      "Fecha apenas o vídeo, não a aplicação nem conversões."
    ],
    [
      "Reconexão do fluxo",
      "Nova tentativa HTTP(S) opcional após erro, no máximo três tentativas."
    ],
    [
      "Ferramentas de vídeo",
      "Acesso rápido a capítulos, faixas disponíveis e controlos de vista."
    ],
    [
      "Linha temporal",
      "Marcadores A–B precisos, posição atual e capítulos."
    ]
  ],
  "ru": [
    [
      "Главы MKV",
      "Читайте по запросу главы разрешённого MKV."
    ],
    [
      "Копировать кадр",
      "Скопируйте декодированный Chromium кадр в буфер обмена."
    ],
    [
      "Вид и масштаб",
      "Вписывание, обрезка, растяжение и масштабирование в Chromium."
    ],
    [
      "Картинка в картинке",
      "Небольшое окно при поддержке Chromium."
    ],
    [
      "Показать и скопировать путь",
      "Для разрешённых локальных файлов без нового доступа."
    ],
    [
      "Экспорт списка M3U",
      "Сохраните пути и URL в новом файле UTF-8."
    ],
    [
      "Сортировка и порядок списка",
      "Сортируйте названия или перемещайте активный элемент без перезапуска воспроизведения."
    ],
    [
      "Переход ко времени",
      "Введите секунды или M:SS/H:MM:SS для активного медиа с перемоткой."
    ],
    [
      "Статистика воспроизведения",
      "Просматривайте доступные счётчики кадров Chromium по запросу."
    ],
    [
      "Управление видео",
      "Скорость, повтор, покадровый переход и A–B в разделе воспроизведения."
    ],
    [
      "Пакеты кодеков и совместимость",
      "Проверьте обнаруженные кодеки Windows. Установка не гарантирует воспроизведение."
    ],
    [
      "Диагностика GPU и ресурсов",
      "Проверьте возможности и диагностику. Меняйте настройки только при необходимости."
    ],
    [
      "Альтернативный нативный проигрыватель",
      "Зависит от доступного движка; экспериментальные режимы не гарантированы."
    ],
    [
      "Видеозакладки",
      "Сохраните позицию для быстрого возврата."
    ],
    [
      "Настройки изображения видео",
      "Яркость, контраст, насыщенность, поворот и отражение."
    ],
    [
      "Звуковые эффекты для видео",
      "Включите совместимые эффекты при воспроизведении видео."
    ],
    [
      "Диагностика CPU и RAM",
      "Просмотрите снимок использования ресурсов."
    ],
    [
      "Открыть музыку и видео",
      "Выберите локальные файлы общим диалогом выбора."
    ],
    [
      "Снимок видео",
      "Сохраните снимок, если движок поддерживает это."
    ],
    [
      "Выбор декодера",
      "Выберите режим LibVLC при наличии."
    ],
    [
      "Синхронизация аудио и видео",
      "Настройте задержку звука в активной сессии LibVLC и при необходимости сбросьте её."
    ],
    [
      "Выбор звуковой дорожки",
      "Выберите реальную звуковую дорожку в активной сессии LibVLC."
    ],
    [
      "Закрыть видео",
      "Освободите видеоресурсы без очистки списка."
    ],
    [
      "Перенос A–B",
      "Подготовьте обрезку MKV по ключевым кадрам без запуска конвертации."
    ],
    [
      "Таймер видео",
      "Закрывает только видео, не приложение и не задания конвертации."
    ],
    [
      "Переподключение потока",
      "Необязательный повтор HTTP(S) после ошибки, не более трёх попыток."
    ],
    [
      "Инструменты видео",
      "Быстрый доступ к главам, доступным дорожкам и настройкам вида."
    ],
    [
      "Шкала времени",
      "Точные метки A–B, текущая позиция и главы."
    ]
  ],
  "tr": [
    [
      "MKV bölümleri",
      "Onaylı MKV dosyasının bölümlerini istek üzerine okuyun."
    ],
    [
      "Kareyi kopyala",
      "Chromium'un çözdüğü kareyi panoya kopyalayın."
    ],
    [
      "Görünüm ve yakınlaştırma",
      "Chromium ile sığdırma, kırpma, esnetme ve yakınlaştırma."
    ],
    [
      "Resim içinde resim",
      "Chromium desteklediğinde küçük pencere."
    ],
    [
      "Yolu göster ve kopyala",
      "Onaylı yerel dosyalar için yeni erişim olmadan."
    ],
    [
      "M3U listesi dışa aktar",
      "Yolları ve URL'leri yeni UTF-8 dosyasına kaydedin."
    ],
    [
      "Listeyi sırala ve düzenle",
      "Oynatmayı yeniden başlatmadan başlıkları sıralayın veya etkin öğeyi taşıyın."
    ],
    [
      "Zamana git",
      "İleri geri sarılabilen etkin medya için saniye veya M:SS/H:MM:SS girin."
    ],
    [
      "Oynatma istatistikleri",
      "İstek üzerine kullanılabilir Chromium kare sayaçlarını inceleyin."
    ],
    [
      "Video oynatma denetimleri",
      "Oynatma bölümünde hız, tekrar, kare adımlama ve A–B."
    ],
    [
      "Codec paketleri ve uyumluluk",
      "Algılanan Windows codec'lerini inceleyin. Kurulum tek başına oynatmayı garanti etmez."
    ],
    [
      "GPU ve kaynak tanılama",
      "Yetenekleri ve tanılamayı inceleyin. Yalnızca gerektiğinde ayarları değiştirin."
    ],
    [
      "Alternatif yerel oynatıcı",
      "Kullanılabilir altyapıya bağlıdır; deneysel yollar garanti edilmez."
    ],
    [
      "Video yer işaretleri",
      "Hızlı dönüş için video konumunu kaydedin."
    ],
    [
      "Video görüntü ayarları",
      "Parlaklık, kontrast, doygunluk, döndürme ve çevirme."
    ],
    [
      "Videoda ses iyileştirme efektleri",
      "Video oynatırken uyumlu efektleri etkinleştirin."
    ],
    [
      "CPU ve RAM tanılama",
      "Kaynak kullanımının anlık durumunu inceleyin."
    ],
    [
      "Müzik ve video dosyalarını aç",
      "Ortak seçici ile yerel dosyaları seçin."
    ],
    [
      "Video anlık görüntüsü",
      "Altyapı destekliyorsa anlık görüntü kaydedin."
    ],
    [
      "Kod çözücü seçimi",
      "Kullanılabiliyorsa LibVLC modunu seçin."
    ],
    [
      "Ses/video eşitleme",
      "Etkin LibVLC oturumunda ses gecikmesini ayarlayın ve gerektiğinde sıfırlayın."
    ],
    [
      "Ses parçası seçimi",
      "Etkin LibVLC oturumunda gerçek bir ses parçası seçin."
    ],
    [
      "Videoyu kapat",
      "Listeyi temizlemeden video kaynaklarını serbest bırakın."
    ],
    [
      "A–B aktarımı",
      "Dönüştürmeyi başlatmadan ana kare tabanlı MKV kesimi hazırlayın."
    ],
    [
      "Video uyku zamanlayıcısı",
      "Yalnızca videoyu kapatır; uygulama veya dönüştürme işleri kapanmaz."
    ],
    [
      "Akışa yeniden bağlan",
      "Hata sonrası isteğe bağlı HTTP(S) yeniden denemesi, en fazla üç deneme."
    ],
    [
      "Video araçları",
      "Bölümlere, kullanılabilir parçalara ve görünüm denetimlerine hızlı erişim."
    ],
    [
      "Zaman çizelgesi",
      "Hassas A–B işaretleri, geçerli konum ve bölümler."
    ]
  ],
  "pl": [
    [
      "Rozdziały MKV",
      "Odczytaj na żądanie rozdziały zatwierdzonego MKV."
    ],
    [
      "Kopiuj klatkę",
      "Skopiuj klatkę zdekodowaną przez Chromium do schowka."
    ],
    [
      "Widok i powiększenie",
      "Dopasowanie, kadrowanie, rozciąganie i zoom w Chromium."
    ],
    [
      "Obraz w obrazie",
      "Małe okno, jeśli Chromium je obsługuje."
    ],
    [
      "Pokaż i skopiuj ścieżkę",
      "Dla zatwierdzonych plików lokalnych bez nowego dostępu."
    ],
    [
      "Eksport listy M3U",
      "Zapisz ścieżki i URL w nowym pliku UTF-8."
    ],
    [
      "Sortuj i zmieniaj kolejność listy",
      "Sortuj tytuły lub przenoś aktywną pozycję bez restartu odtwarzania."
    ],
    [
      "Przejdź do czasu",
      "Wprowadź sekundy lub M:SS/H:MM:SS dla aktywnego medium z przewijaniem."
    ],
    [
      "Statystyki odtwarzania",
      "Sprawdź na żądanie dostępne liczniki klatek Chromium."
    ],
    [
      "Sterowanie wideo",
      "Prędkość, powtarzanie, przejście klatkowe i A–B w Odtwarzaniu."
    ],
    [
      "Pakiety kodeków i zgodność",
      "Sprawdź wykryte kodeki Windows. Sama instalacja nie gwarantuje odtwarzania."
    ],
    [
      "Diagnostyka GPU i zasobów",
      "Sprawdź możliwości i diagnostykę. Zmieniaj ustawienia tylko w razie potrzeby."
    ],
    [
      "Alternatywny odtwarzacz natywny",
      "Zależy od dostępnego silnika; tryby eksperymentalne nie są gwarantowane."
    ],
    [
      "Zakładki wideo",
      "Zapisz pozycję, aby szybko do niej wrócić."
    ],
    [
      "Ustawienia obrazu wideo",
      "Jasność, kontrast, nasycenie, obrót i odbicie."
    ],
    [
      "Efekty audio w wideo",
      "Włącz zgodne efekty podczas odtwarzania wideo."
    ],
    [
      "Diagnostyka CPU i RAM",
      "Sprawdź migawkę użycia zasobów."
    ],
    [
      "Otwórz pliki muzyczne i wideo",
      "Wybierz lokalne pliki wspólnym selektorem."
    ],
    [
      "Zrzut wideo",
      "Zapisz zrzut, jeśli silnik go obsługuje."
    ],
    [
      "Wybór dekodera",
      "Wybierz tryb LibVLC, jeśli jest dostępny."
    ],
    [
      "Synchronizacja audio/wideo",
      "Ustaw opóźnienie audio w aktywnej sesji LibVLC i zresetuj je w razie potrzeby."
    ],
    [
      "Wybór ścieżki audio",
      "Wybierz rzeczywistą ścieżkę audio w aktywnej sesji LibVLC."
    ],
    [
      "Zamknij wideo",
      "Zwolnij zasoby wideo bez czyszczenia listy."
    ],
    [
      "Transfer A–B",
      "Przygotuj cięcie MKV według klatek kluczowych bez rozpoczynania konwersji."
    ],
    [
      "Wyłącznik czasowy wideo",
      "Zamyka tylko wideo, nie aplikację ani zadania konwersji."
    ],
    [
      "Ponowne połączenie strumienia",
      "Opcjonalna ponowna próba HTTP(S) po błędzie, maksymalnie trzy próby."
    ],
    [
      "Narzędzia wideo",
      "Szybki dostęp do rozdziałów, dostępnych ścieżek i widoku."
    ],
    [
      "Oś czasu",
      "Precyzyjne znaczniki A–B, bieżąca pozycja i rozdziały."
    ]
  ],
  "nl": [
    [
      "MKV-hoofdstukken",
      "Lees op verzoek hoofdstukken van een goedgekeurd MKV-bestand."
    ],
    [
      "Frame kopiëren",
      "Kopieer een door Chromium gedecodeerd frame naar het klembord."
    ],
    [
      "Weergave en zoom",
      "Passend maken, bijsnijden, uitrekken en zoomen met Chromium."
    ],
    [
      "Beeld-in-beeld",
      "Klein venster wanneer Chromium dit ondersteunt."
    ],
    [
      "Pad tonen en kopiëren",
      "Voor goedgekeurde lokale bestanden, zonder nieuwe toegang."
    ],
    [
      "M3U-lijst exporteren",
      "Sla paden en URL's op in een nieuw UTF-8-bestand."
    ],
    [
      "Afspeellijst sorteren en herschikken",
      "Sorteer titels of verplaats het actieve item zonder opnieuw af te spelen."
    ],
    [
      "Naar tijdstip gaan",
      "Voer seconden of M:SS/H:MM:SS in voor actieve media waarin zoeken mogelijk is."
    ],
    [
      "Afspeelstatistieken",
      "Bekijk op verzoek beschikbare Chromium-frametellers."
    ],
    [
      "Videobediening",
      "Snelheid, herhalen, frame voor frame en A–B onder Afspelen."
    ],
    [
      "Codecpakketten en compatibiliteit",
      "Controleer gedetecteerde Windows-codecs. Installatie alleen garandeert geen afspelen."
    ],
    [
      "GPU- en bronnendiagnose",
      "Controleer mogelijkheden en diagnostiek. Wijzig instellingen alleen indien nodig."
    ],
    [
      "Alternatieve native speler",
      "Afhankelijk van de beschikbare backend; experimentele routes zijn niet gegarandeerd."
    ],
    [
      "Videobladwijzers",
      "Sla een positie op om snel terug te keren."
    ],
    [
      "Videobeeldinstellingen",
      "Helderheid, contrast, verzadiging, draaien en spiegelen."
    ],
    [
      "Audio-effecten bij video",
      "Schakel compatibele effecten in tijdens video."
    ],
    [
      "CPU- en RAM-diagnose",
      "Bekijk een momentopname van het bronnengebruik."
    ],
    [
      "Muziek- en videobestanden openen",
      "Kies lokale bestanden met de gedeelde bestandskiezer."
    ],
    [
      "Videosnapshot",
      "Sla een snapshot op wanneer de backend dit ondersteunt."
    ],
    [
      "Decoderselectie",
      "Kies de LibVLC-modus indien beschikbaar."
    ],
    [
      "Audio/video-synchronisatie",
      "Stel audiovertraging in een actieve LibVLC-sessie in en herstel zo nodig."
    ],
    [
      "Audiotrack selecteren",
      "Kies een echte audiotrack in een actieve LibVLC-sessie."
    ],
    [
      "Video sluiten",
      "Geef videobronnen vrij zonder de afspeellijst te wissen."
    ],
    [
      "A–B-overdracht",
      "Bereid een MKV-knip op basis van sleutelframes voor zonder conversie te starten."
    ],
    [
      "Videoslaaptimer",
      "Sluit alleen video, niet de toepassing of conversietaken."
    ],
    [
      "Stream opnieuw verbinden",
      "Optionele HTTP(S)-herpoging na fout, maximaal drie pogingen."
    ],
    [
      "Videogereedschap",
      "Snelle toegang tot hoofdstukken, beschikbare tracks en weergavebediening."
    ],
    [
      "Tijdlijn",
      "Nauwkeurige A–B-markeringen, huidige positie en hoofdstukken."
    ]
  ],
  "sv": [
    [
      "MKV-kapitel",
      "Läs kapitel från en godkänd MKV på begäran."
    ],
    [
      "Kopiera bildruta",
      "Kopiera en av Chromium avkodad bildruta till urklipp."
    ],
    [
      "Vy och zoom",
      "Anpassa, beskär, sträck och zooma i Chromium."
    ],
    [
      "Bild-i-bild",
      "Litet fönster när Chromium stöder det."
    ],
    [
      "Visa och kopiera sökväg",
      "För godkända lokala filer utan ny åtkomst."
    ],
    [
      "Exportera M3U-lista",
      "Spara sökvägar och URL:er i en ny UTF-8-fil."
    ],
    [
      "Sortera och ordna spellista",
      "Sortera titlar eller flytta aktiv post utan omstart av uppspelning."
    ],
    [
      "Gå till tid",
      "Ange sekunder eller M:SS/H:MM:SS för aktivt sökbart medium."
    ],
    [
      "Uppspelningsstatistik",
      "Granska tillgängliga bildruteräknare i Chromium på begäran."
    ],
    [
      "Videokontroller",
      "Hastighet, upprepning, bildrutesteg och A–B under Uppspelning."
    ],
    [
      "Codec-paket och kompatibilitet",
      "Granska upptäckta Windows-codecs. Installation garanterar inte uppspelning."
    ],
    [
      "GPU- och resursdiagnostik",
      "Granska kapacitet och diagnostik. Ändra bara inställningar vid behov."
    ],
    [
      "Alternativ inbyggd spelare",
      "Beror på tillgänglig motor; experimentella vägar garanteras inte."
    ],
    [
      "Videobokmärken",
      "Spara en position för snabb återgång."
    ],
    [
      "Videobildinställningar",
      "Ljusstyrka, kontrast, mättnad, rotation och spegling."
    ],
    [
      "Ljudeffekter för video",
      "Aktivera kompatibla effekter vid videouppspelning."
    ],
    [
      "CPU- och RAM-diagnostik",
      "Granska en ögonblicksbild av resursanvändningen."
    ],
    [
      "Öppna musik- och videofiler",
      "Välj lokala filer med gemensam filväljare."
    ],
    [
      "Videoögonblicksbild",
      "Spara en bild när motorn stöder det."
    ],
    [
      "Välj avkodare",
      "Välj LibVLC-läge när det finns tillgängligt."
    ],
    [
      "Ljud/video-synkronisering",
      "Ställ in ljudfördröjning i en aktiv LibVLC-session och återställ vid behov."
    ],
    [
      "Välj ljudspår",
      "Välj ett verkligt ljudspår i en aktiv LibVLC-session."
    ],
    [
      "Stäng video",
      "Frigör videoresurser utan att tömma spellistan."
    ],
    [
      "A–B-överföring",
      "Förbered MKV-klippning baserad på nyckelbildrutor utan att starta konvertering."
    ],
    [
      "Videosömntimer",
      "Stänger bara videon, inte programmet eller konverteringsjobb."
    ],
    [
      "Återanslut ström",
      "Valfritt HTTP(S)-omförsök efter fel, högst tre försök."
    ],
    [
      "Videoverktyg",
      "Snabb åtkomst till kapitel, tillgängliga spår och vykontroller."
    ],
    [
      "Tidslinje",
      "Exakta A–B-markörer, aktuell position och kapitel."
    ]
  ],
  "da": [
    [
      "MKV-kapitler",
      "Læs kapitler fra en godkendt MKV efter behov."
    ],
    [
      "Kopiér videobillede",
      "Kopiér et af Chromium afkodet billede til udklipsholderen."
    ],
    [
      "Visning og zoom",
      "Tilpas, beskær, stræk og zoom i Chromium."
    ],
    [
      "Billede-i-billede",
      "Lille vindue, når Chromium understøtter det."
    ],
    [
      "Vis og kopiér sti",
      "For godkendte lokale filer uden ny adgang."
    ],
    [
      "Eksportér M3U-liste",
      "Gem stier og URL'er i en ny UTF-8-fil."
    ],
    [
      "Sortér og omarrangér liste",
      "Sortér titler eller flyt aktiv post uden genstart af afspilning."
    ],
    [
      "Gå til tidspunkt",
      "Angiv sekunder eller M:SS/H:MM:SS for aktivt medie med søgning."
    ],
    [
      "Afspilningsstatistik",
      "Undersøg tilgængelige Chromium-billedtællere efter behov."
    ],
    [
      "Videobetjening",
      "Hastighed, gentagelse, billedtrin og A–B under Afspilning."
    ],
    [
      "Codec-pakker og kompatibilitet",
      "Undersøg fundne Windows-codecs. Installation alene garanterer ikke afspilning."
    ],
    [
      "GPU- og ressourcediagnostik",
      "Undersøg muligheder og diagnostik. Ændr kun indstillinger ved behov."
    ],
    [
      "Alternativ indbygget afspiller",
      "Afhænger af tilgængelig motor; eksperimentelle veje er ikke garanteret."
    ],
    [
      "Videobogmærker",
      "Gem en position for hurtigt at vende tilbage."
    ],
    [
      "Videobilledindstillinger",
      "Lysstyrke, kontrast, mætning, rotation og spejling."
    ],
    [
      "Lydeffekter på video",
      "Aktivér kompatible effekter under videoafspilning."
    ],
    [
      "CPU- og RAM-diagnostik",
      "Undersøg et øjebliksbillede af ressourceforbruget."
    ],
    [
      "Åbn musik- og videofiler",
      "Vælg lokale filer med fælles filvælger."
    ],
    [
      "Videoøjebliksbillede",
      "Gem et billede, når motoren understøtter det."
    ],
    [
      "Vælg dekoder",
      "Vælg LibVLC-tilstand, når den er tilgængelig."
    ],
    [
      "Lyd/video-synkronisering",
      "Indstil lydforsinkelse i en aktiv LibVLC-session og nulstil efter behov."
    ],
    [
      "Vælg lydspor",
      "Vælg et faktisk lydspor i en aktiv LibVLC-session."
    ],
    [
      "Luk video",
      "Frigør videoressourcer uden at rydde afspilningslisten."
    ],
    [
      "A–B-overførsel",
      "Forbered MKV-klip baseret på nøglebilleder uden at starte konvertering."
    ],
    [
      "Videodvaletimer",
      "Lukker kun videoen, ikke programmet eller konverteringsjob."
    ],
    [
      "Genforbind stream",
      "Valgfrit HTTP(S)-forsøg efter fejl, højst tre forsøg."
    ],
    [
      "Videoværktøjer",
      "Hurtig adgang til kapitler, tilgængelige spor og visningskontroller."
    ],
    [
      "Tidslinje",
      "Præcise A–B-markører, aktuel position og kapitler."
    ]
  ],
  "no": [
    [
      "MKV-kapitler",
      "Les kapitler fra en godkjent MKV ved behov."
    ],
    [
      "Kopier videobilde",
      "Kopier et bilde dekodet av Chromium til utklippstavlen."
    ],
    [
      "Visning og zoom",
      "Tilpass, beskjær, strekk og zoom i Chromium."
    ],
    [
      "Bilde-i-bilde",
      "Lite vindu når Chromium støtter det."
    ],
    [
      "Vis og kopier sti",
      "For godkjente lokale filer uten ny tilgang."
    ],
    [
      "Eksporter M3U-liste",
      "Lagre stier og URL-er i en ny UTF-8-fil."
    ],
    [
      "Sorter og omorganiser spilleliste",
      "Sorter titler eller flytt aktiv oppføring uten å starte avspillingen på nytt."
    ],
    [
      "Gå til tidspunkt",
      "Angi sekunder eller M:SS/H:MM:SS for aktivt medium som kan spoles."
    ],
    [
      "Avspillingsstatistikk",
      "Undersøk tilgjengelige Chromium-bildetellere ved behov."
    ],
    [
      "Videokontroller",
      "Hastighet, gjentakelse, bildetrinn og A–B under Avspilling."
    ],
    [
      "Kodekpakker og kompatibilitet",
      "Undersøk oppdagede Windows-kodeker. Installasjon alene garanterer ikke avspilling."
    ],
    [
      "GPU- og ressursdiagnostikk",
      "Undersøk funksjoner og diagnostikk. Endre innstillinger bare ved behov."
    ],
    [
      "Alternativ innebygd spiller",
      "Avhenger av tilgjengelig motor; eksperimentelle veier garanteres ikke."
    ],
    [
      "Videobokmerker",
      "Lagre en posisjon for rask retur."
    ],
    [
      "Videobildeinnstillinger",
      "Lysstyrke, kontrast, metning, rotasjon og speiling."
    ],
    [
      "Lydeffekter på video",
      "Aktiver kompatible effekter ved videoavspilling."
    ],
    [
      "CPU- og RAM-diagnostikk",
      "Undersøk et øyeblikksbilde av ressursbruken."
    ],
    [
      "Åpne musikk- og videofiler",
      "Velg lokale filer med felles filvelger."
    ],
    [
      "Videoøyeblikksbilde",
      "Lagre et bilde når motoren støtter det."
    ],
    [
      "Velg dekoder",
      "Velg LibVLC-modus når den er tilgjengelig."
    ],
    [
      "Lyd/video-synkronisering",
      "Still inn lydforsinkelse i en aktiv LibVLC-økt og tilbakestill ved behov."
    ],
    [
      "Velg lydspor",
      "Velg et faktisk lydspor i en aktiv LibVLC-økt."
    ],
    [
      "Lukk video",
      "Frigjør videoressurser uten å tømme spillelisten."
    ],
    [
      "A–B-overføring",
      "Forbered MKV-klipp basert på nøkkelbilder uten å starte konvertering."
    ],
    [
      "Videotimer",
      "Lukker bare videoen, ikke programmet eller konverteringsjobber."
    ],
    [
      "Koble til strømmen på nytt",
      "Valgfritt HTTP(S)-forsøk etter feil, høyst tre forsøk."
    ],
    [
      "Videoverktøy",
      "Rask tilgang til kapitler, tilgjengelige spor og visningskontroller."
    ],
    [
      "Tidslinje",
      "Nøyaktige A–B-markører, gjeldende posisjon og kapitler."
    ]
  ],
  "fi": [
    [
      "MKV-luvut",
      "Lue hyväksytyn MKV-tiedoston luvut pyydettäessä."
    ],
    [
      "Kopioi ruutu",
      "Kopioi Chromiumin dekoodaama ruutu leikepöydälle."
    ],
    [
      "Näkymä ja zoomaus",
      "Sovitus, rajaus, venytys ja zoomaus Chromiumissa."
    ],
    [
      "Kuva kuvassa",
      "Pieni ikkuna, jos Chromium tukee sitä."
    ],
    [
      "Näytä ja kopioi polku",
      "Hyväksytyille paikallisille tiedostoille ilman uutta käyttöoikeutta."
    ],
    [
      "Vie M3U-soittolista",
      "Tallenna polut ja URL-osoitteet uuteen UTF-8-tiedostoon."
    ],
    [
      "Lajittele ja järjestä lista",
      "Lajittele nimet tai siirrä aktiivista kohdetta käynnistämättä toistoa uudelleen."
    ],
    [
      "Siirry aikaan",
      "Anna sekunnit tai M:SS/H:MM:SS aktiiviselle medialle, jossa siirtyminen on mahdollista."
    ],
    [
      "Toistotilastot",
      "Tarkista käytettävissä olevat Chromiumin ruutulaskurit pyydettäessä."
    ],
    [
      "Videon ohjaus",
      "Nopeus, toisto, ruutuaskel ja A–B Toisto-osiossa."
    ],
    [
      "Koodekkipaketit ja yhteensopivuus",
      "Tarkista havaitut Windows-koodekit. Asennus ei takaa toistoa."
    ],
    [
      "GPU- ja resurssidiagnostiikka",
      "Tarkista ominaisuudet ja diagnostiikka. Muuta asetuksia vain tarvittaessa."
    ],
    [
      "Vaihtoehtoinen natiivisoitin",
      "Riippuu käytettävissä olevasta taustajärjestelmästä; kokeellisia reittejä ei taata."
    ],
    [
      "Videokirjanmerkit",
      "Tallenna sijainti nopeaa paluuta varten."
    ],
    [
      "Videokuvan asetukset",
      "Kirkkaus, kontrasti, kylläisyys, kierto ja peilaus."
    ],
    [
      "Äänitehosteet videolle",
      "Ota yhteensopivat tehosteet käyttöön videotoistossa."
    ],
    [
      "CPU- ja RAM-diagnostiikka",
      "Tarkista resurssikäytön tilannekuva."
    ],
    [
      "Avaa musiikki- ja videotiedostot",
      "Valitse paikalliset tiedostot yhteisellä valitsimella."
    ],
    [
      "Videon kuvakaappaus",
      "Tallenna kuva, jos taustajärjestelmä tukee sitä."
    ],
    [
      "Valitse dekooderi",
      "Valitse LibVLC-tila, jos se on saatavilla."
    ],
    [
      "Äänen ja videon synkronointi",
      "Aseta äänen viive aktiivisessa LibVLC-istunnossa ja nollaa tarvittaessa."
    ],
    [
      "Valitse ääniraita",
      "Valitse todellinen ääniraita aktiivisessa LibVLC-istunnossa."
    ],
    [
      "Sulje video",
      "Vapauta videoresurssit tyhjentämättä soittolistaa."
    ],
    [
      "A–B-siirto",
      "Valmistele avainruutuihin perustuva MKV-leikkaus aloittamatta muunnosta."
    ],
    [
      "Videon uniajastin",
      "Sulkee vain videon, ei sovellusta tai muunnostöitä."
    ],
    [
      "Yhdistä suoratoisto uudelleen",
      "Valinnainen HTTP(S)-uudelleenyritys virheen jälkeen, enintään kolme kertaa."
    ],
    [
      "Videotyökalut",
      "Nopea pääsy lukuihin, saatavilla oleviin raitoihin ja näkymäohjaimiin."
    ],
    [
      "Aikajana",
      "Tarkat A–B-merkit, nykyinen sijainti ja luvut."
    ]
  ],
  "cs": [
    [
      "Kapitoly MKV",
      "Na požádání načtěte kapitoly schváleného MKV."
    ],
    [
      "Kopírovat snímek",
      "Zkopírujte snímek dekódovaný Chromium do schránky."
    ],
    [
      "Zobrazení a zoom",
      "Přizpůsobení, ořez, roztažení a zoom v Chromium."
    ],
    [
      "Obraz v obraze",
      "Malé okno, pokud jej Chromium podporuje."
    ],
    [
      "Zobrazit a kopírovat cestu",
      "Pro schválené místní soubory bez nového přístupu."
    ],
    [
      "Export seznamu M3U",
      "Uložte cesty a URL do nového souboru UTF-8."
    ],
    [
      "Seřadit a přeskupit seznam",
      "Seřaďte názvy nebo přesuňte aktivní položku bez restartu přehrávání."
    ],
    [
      "Přejít na čas",
      "Zadejte sekundy nebo M:SS/H:MM:SS pro aktivní médium s posunem."
    ],
    [
      "Statistiky přehrávání",
      "Na požádání zkontrolujte dostupná počítadla snímků Chromium."
    ],
    [
      "Ovládání videa",
      "Rychlost, opakování, krok po snímcích a A–B v Přehrávání."
    ],
    [
      "Balíčky kodeků a kompatibilita",
      "Zkontrolujte zjištěné kodeky Windows. Instalace sama nezaručuje přehrávání."
    ],
    [
      "Diagnostika GPU a prostředků",
      "Zkontrolujte možnosti a diagnostiku. Nastavení měňte pouze v případě potřeby."
    ],
    [
      "Alternativní nativní přehrávač",
      "Závisí na dostupném backendu; experimentální režimy nejsou zaručeny."
    ],
    [
      "Záložky videa",
      "Uložte pozici pro rychlý návrat."
    ],
    [
      "Nastavení obrazu videa",
      "Jas, kontrast, sytost, otočení a převrácení."
    ],
    [
      "Zvukové efekty ve videu",
      "Zapněte kompatibilní efekty při přehrávání videa."
    ],
    [
      "Diagnostika CPU a RAM",
      "Zkontrolujte okamžitý stav využití prostředků."
    ],
    [
      "Otevřít hudební a video soubory",
      "Vyberte místní soubory společným výběrem."
    ],
    [
      "Snímek videa",
      "Uložte snímek, pokud to backend podporuje."
    ],
    [
      "Výběr dekodéru",
      "Zvolte režim LibVLC, je-li dostupný."
    ],
    [
      "Synchronizace zvuku a videa",
      "Nastavte zpoždění zvuku v aktivní relaci LibVLC a podle potřeby je resetujte."
    ],
    [
      "Výběr zvukové stopy",
      "Vyberte skutečnou zvukovou stopu v aktivní relaci LibVLC."
    ],
    [
      "Zavřít video",
      "Uvolněte prostředky videa bez vymazání seznamu."
    ],
    [
      "Přenos A–B",
      "Připravte střih MKV podle klíčových snímků bez spuštění konverze."
    ],
    [
      "Časovač videa",
      "Zavře pouze video, nikoli aplikaci nebo úlohy konverze."
    ],
    [
      "Obnovit připojení streamu",
      "Volitelný pokus HTTP(S) po chybě, nejvýše tři pokusy."
    ],
    [
      "Nástroje videa",
      "Rychlý přístup ke kapitolám, dostupným stopám a zobrazení."
    ],
    [
      "Časová osa",
      "Přesné značky A–B, aktuální pozice a kapitoly."
    ]
  ],
  "sk": [
    [
      "Kapitoly MKV",
      "Na požiadanie načítajte kapitoly schváleného MKV."
    ],
    [
      "Kopírovať snímku",
      "Skopírujte snímku dekódovanú Chromium do schránky."
    ],
    [
      "Zobrazenie a zoom",
      "Prispôsobenie, orezanie, roztiahnutie a zoom v Chromium."
    ],
    [
      "Obraz v obraze",
      "Malé okno, ak ho Chromium podporuje."
    ],
    [
      "Zobraziť a kopírovať cestu",
      "Pre schválené miestne súbory bez nového prístupu."
    ],
    [
      "Export zoznamu M3U",
      "Uložte cesty a URL do nového súboru UTF-8."
    ],
    [
      "Zoradiť a preskupiť zoznam",
      "Zoraďte názvy alebo presuňte aktívnu položku bez reštartu prehrávania."
    ],
    [
      "Prejsť na čas",
      "Zadajte sekundy alebo M:SS/H:MM:SS pre aktívne médium s posunom."
    ],
    [
      "Štatistiky prehrávania",
      "Na požiadanie skontrolujte dostupné počítadlá snímok Chromium."
    ],
    [
      "Ovládanie videa",
      "Rýchlosť, opakovanie, krok po snímkach a A–B v Prehrávaní."
    ],
    [
      "Balíky kodekov a kompatibilita",
      "Skontrolujte zistené kodeky Windows. Inštalácia sama nezaručuje prehrávanie."
    ],
    [
      "Diagnostika GPU a prostriedkov",
      "Skontrolujte možnosti a diagnostiku. Nastavenia meňte iba podľa potreby."
    ],
    [
      "Alternatívny natívny prehrávač",
      "Závisí od dostupného backendu; experimentálne režimy nie sú zaručené."
    ],
    [
      "Záložky videa",
      "Uložte pozíciu na rýchly návrat."
    ],
    [
      "Nastavenia obrazu videa",
      "Jas, kontrast, sýtosť, otočenie a prevrátenie."
    ],
    [
      "Zvukové efekty vo videu",
      "Zapnite kompatibilné efekty pri prehrávaní videa."
    ],
    [
      "Diagnostika CPU a RAM",
      "Skontrolujte okamžitý stav využitia prostriedkov."
    ],
    [
      "Otvoriť hudobné a video súbory",
      "Vyberte miestne súbory spoločným výberom."
    ],
    [
      "Snímka videa",
      "Uložte snímku, ak to backend podporuje."
    ],
    [
      "Výber dekodéra",
      "Zvoľte režim LibVLC, ak je dostupný."
    ],
    [
      "Synchronizácia zvuku a videa",
      "Nastavte oneskorenie zvuku v aktívnej relácii LibVLC a podľa potreby ho obnovte."
    ],
    [
      "Výber zvukovej stopy",
      "Vyberte skutočnú zvukovú stopu v aktívnej relácii LibVLC."
    ],
    [
      "Zavrieť video",
      "Uvoľnite zdroje videa bez vymazania zoznamu."
    ],
    [
      "Prenos A–B",
      "Pripravte strih MKV podľa kľúčových snímok bez spustenia konverzie."
    ],
    [
      "Časovač videa",
      "Zavrie iba video, nie aplikáciu alebo úlohy konverzie."
    ],
    [
      "Obnoviť pripojenie streamu",
      "Voliteľný pokus HTTP(S) po chybe, najviac tri pokusy."
    ],
    [
      "Nástroje videa",
      "Rýchly prístup ku kapitolám, dostupným stopám a zobrazeniu."
    ],
    [
      "Časová os",
      "Presné značky A–B, aktuálna pozícia a kapitoly."
    ]
  ],
  "hu": [
    [
      "MKV-fejezetek",
      "Igény szerint olvassa be a jóváhagyott MKV fejezeteit."
    ],
    [
      "Képkocka másolása",
      "Másolja a Chromium által dekódolt képkockát a vágólapra."
    ],
    [
      "Nézet és nagyítás",
      "Illesztés, vágás, nyújtás és nagyítás Chromiumban."
    ],
    [
      "Kép a képben",
      "Kis ablak, ha a Chromium támogatja."
    ],
    [
      "Elérési út megjelenítése és másolása",
      "Jóváhagyott helyi fájlokhoz új hozzáférés nélkül."
    ],
    [
      "M3U-lista exportálása",
      "Mentse az elérési utakat és URL-eket új UTF-8-fájlba."
    ],
    [
      "Lista rendezése és átrendezése",
      "Rendezze a címeket vagy mozgassa az aktív elemet a lejátszás újraindítása nélkül."
    ],
    [
      "Ugrás időpontra",
      "Adjon meg másodpercet vagy M:SS/H:MM:SS értéket a tekerhető aktív médiához."
    ],
    [
      "Lejátszási statisztika",
      "Igény szerint ellenőrizze a Chromium elérhető képkockaszámlálóit."
    ],
    [
      "Videólejátszás vezérlése",
      "Sebesség, ismétlés, képkockalépés és A–B a Lejátszás részen."
    ],
    [
      "Kodekcsomagok és kompatibilitás",
      "Ellenőrizze az észlelt Windows-kodekeket. A telepítés nem garantálja a lejátszást."
    ],
    [
      "GPU- és erőforrás-diagnosztika",
      "Ellenőrizze a képességeket és diagnosztikát. Csak szükség esetén módosítson beállításokat."
    ],
    [
      "Alternatív natív lejátszó",
      "Az elérhető motortól függ; a kísérleti utak nem garantáltak."
    ],
    [
      "Videókönyvjelzők",
      "Mentsen pozíciót a gyors visszatéréshez."
    ],
    [
      "Videókép-beállítások",
      "Fényerő, kontraszt, telítettség, forgatás és tükrözés."
    ],
    [
      "Hangeffektek videóhoz",
      "Kapcsolja be a kompatibilis effekteket videólejátszáskor."
    ],
    [
      "CPU- és RAM-diagnosztika",
      "Ellenőrizze az erőforrás-használat pillanatképét."
    ],
    [
      "Zenei és videófájlok megnyitása",
      "Válasszon helyi fájlokat a közös fájlválasztóval."
    ],
    [
      "Videópillanatkép",
      "Mentsen képet, ha a motor támogatja."
    ],
    [
      "Dekóder kiválasztása",
      "Válassza a LibVLC módot, ha elérhető."
    ],
    [
      "Hang/videó szinkronizálása",
      "Állítsa be a hangkésleltetést aktív LibVLC-munkamenetben, és szükség szerint állítsa vissza."
    ],
    [
      "Hangsáv kiválasztása",
      "Válasszon valódi hangsávot aktív LibVLC-munkamenetben."
    ],
    [
      "Videó bezárása",
      "Szabadítsa fel a videó erőforrásait a lista törlése nélkül."
    ],
    [
      "A–B átvitel",
      "Készítsen elő kulcsképkockákon alapuló MKV-vágást a konvertálás indítása nélkül."
    ],
    [
      "Videóelalvás-időzítő",
      "Csak a videót zárja be, nem az alkalmazást vagy konvertálási feladatokat."
    ],
    [
      "Stream újracsatlakoztatása",
      "Opcionális HTTP(S)-újrapróbálkozás hiba után, legfeljebb három kísérlet."
    ],
    [
      "Videóeszközök",
      "Gyors hozzáférés fejezetekhez, elérhető sávokhoz és nézetvezérlőkhöz."
    ],
    [
      "Idővonal",
      "Pontos A–B jelölők, aktuális pozíció és fejezetek."
    ]
  ],
  "ro": [
    [
      "Capitole MKV",
      "Citiți la cerere capitolele unui MKV autorizat."
    ],
    [
      "Copiază cadrul",
      "Copiați în clipboard un cadru decodat de Chromium."
    ],
    [
      "Vizualizare și zoom",
      "Încadrare, decupare, întindere și zoom în Chromium."
    ],
    [
      "Imagine în imagine",
      "Fereastră mică atunci când Chromium o acceptă."
    ],
    [
      "Afișează și copiază calea",
      "Pentru fișiere locale autorizate, fără acces nou."
    ],
    [
      "Exportă lista M3U",
      "Salvați căile și URL-urile într-un fișier UTF-8 nou."
    ],
    [
      "Sortează și reordonează lista",
      "Sortați titlurile sau mutați intrarea activă fără repornirea redării."
    ],
    [
      "Mergi la moment",
      "Introduceți secunde sau M:SS/H:MM:SS pentru conținutul activ care permite deplasarea."
    ],
    [
      "Statistici de redare",
      "Consultați la cerere contoarele de cadre disponibile în Chromium."
    ],
    [
      "Comenzi video",
      "Viteză, repetare, avans pe cadre și A–B în Redare."
    ],
    [
      "Pachete de codecuri și compatibilitate",
      "Verificați codecurile Windows detectate. Instalarea nu garantează redarea."
    ],
    [
      "Diagnostic GPU și resurse",
      "Verificați capacitățile și diagnosticul. Modificați setările doar dacă este necesar."
    ],
    [
      "Player nativ alternativ",
      "Depinde de motorul disponibil; rutele experimentale nu sunt garantate."
    ],
    [
      "Marcaje video",
      "Salvați o poziție pentru revenire rapidă."
    ],
    [
      "Setări imagine video",
      "Luminozitate, contrast, saturație, rotire și răsturnare."
    ],
    [
      "Efecte audio pentru video",
      "Activați efectele compatibile în timpul redării video."
    ],
    [
      "Diagnostic CPU și RAM",
      "Consultați o imagine instantanee a utilizării resurselor."
    ],
    [
      "Deschide fișiere muzicale și video",
      "Alegeți fișiere locale cu selectorul comun."
    ],
    [
      "Captură video",
      "Salvați o captură dacă motorul o acceptă."
    ],
    [
      "Selectare decodor",
      "Alegeți modul LibVLC când este disponibil."
    ],
    [
      "Sincronizare audio/video",
      "Setați întârzierea audio într-o sesiune LibVLC activă și resetați-o la nevoie."
    ],
    [
      "Selectare pistă audio",
      "Alegeți o pistă audio reală într-o sesiune LibVLC activă."
    ],
    [
      "Închide videoclipul",
      "Eliberați resursele video fără a goli lista."
    ],
    [
      "Transfer A–B",
      "Pregătiți o tăiere MKV pe baza cadrelor-cheie fără a porni conversia."
    ],
    [
      "Temporizator video",
      "Închide doar videoclipul, nu aplicația sau sarcinile de conversie."
    ],
    [
      "Reconectare flux",
      "Reîncercare HTTP(S) opțională după eroare, maximum trei încercări."
    ],
    [
      "Instrumente video",
      "Acces rapid la capitole, piste disponibile și comenzi de vizualizare."
    ],
    [
      "Cronologie",
      "Marcaje A–B precise, poziție curentă și capitole."
    ]
  ],
  "uk": [
    [
      "Розділи MKV",
      "Читайте на вимогу розділи дозволеного MKV."
    ],
    [
      "Копіювати кадр",
      "Скопіюйте декодований Chromium кадр до буфера обміну."
    ],
    [
      "Подання та масштабування",
      "Вписування, обрізання, розтягування й масштабування в Chromium."
    ],
    [
      "Картинка в картинці",
      "Мале вікно, якщо Chromium підтримує його."
    ],
    [
      "Показати й копіювати шлях",
      "Для дозволених локальних файлів без нового доступу."
    ],
    [
      "Експорт списку M3U",
      "Збережіть шляхи й URL у новому файлі UTF-8."
    ],
    [
      "Сортувати й упорядкувати список",
      "Сортуйте назви або переміщуйте активний запис без перезапуску відтворення."
    ],
    [
      "Перейти до часу",
      "Введіть секунди або M:SS/H:MM:SS для активного медіа з можливістю перемотування."
    ],
    [
      "Статистика відтворення",
      "Переглядайте доступні лічильники кадрів Chromium на вимогу."
    ],
    [
      "Керування відео",
      "Швидкість, повтор, покадровий перехід і A–B у розділі відтворення."
    ],
    [
      "Пакети кодеків і сумісність",
      "Перевірте виявлені кодеки Windows. Встановлення не гарантує відтворення."
    ],
    [
      "Діагностика GPU й ресурсів",
      "Перевірте можливості й діагностику. Змінюйте налаштування лише за потреби."
    ],
    [
      "Альтернативний нативний програвач",
      "Залежить від доступного рушія; експериментальні режими не гарантовані."
    ],
    [
      "Відеозакладки",
      "Збережіть позицію для швидкого повернення."
    ],
    [
      "Налаштування зображення відео",
      "Яскравість, контраст, насиченість, обертання й віддзеркалення."
    ],
    [
      "Звукові ефекти для відео",
      "Увімкніть сумісні ефекти під час відтворення відео."
    ],
    [
      "Діагностика CPU й RAM",
      "Перегляньте знімок використання ресурсів."
    ],
    [
      "Відкрити музичні та відеофайли",
      "Виберіть локальні файли спільним засобом вибору."
    ],
    [
      "Знімок відео",
      "Збережіть знімок, якщо рушій підтримує це."
    ],
    [
      "Вибір декодера",
      "Виберіть режим LibVLC за наявності."
    ],
    [
      "Синхронізація аудіо й відео",
      "Налаштуйте затримку звуку в активному сеансі LibVLC і скиньте за потреби."
    ],
    [
      "Вибір звукової доріжки",
      "Виберіть справжню звукову доріжку в активному сеансі LibVLC."
    ],
    [
      "Закрити відео",
      "Звільніть ресурси відео без очищення списку."
    ],
    [
      "Передавання A–B",
      "Підготуйте обрізання MKV за ключовими кадрами без запуску перетворення."
    ],
    [
      "Таймер відео",
      "Закриває лише відео, а не програму чи завдання перетворення."
    ],
    [
      "Повторне підключення потоку",
      "Необов’язкова повторна спроба HTTP(S) після помилки, не більше трьох спроб."
    ],
    [
      "Інструменти відео",
      "Швидкий доступ до розділів, доступних доріжок і керування поданням."
    ],
    [
      "Шкала часу",
      "Точні мітки A–B, поточна позиція й розділи."
    ]
  ]
};
// R5: complete Settings workspace guide routes.
const settingsGuideIds=["depsPanel","btnBackupExport","btnShowTutorial","swNotifyUpdates","langTrack","skinGrid","bgGrid","swAutostart","swTrackNotif","btnOpenHelp","btnOpenFamily","layoutSeg","btnStyleSeg","accentColorPicker","hueModeSeg","btnBackupImport","btnMediaFlyout","visualTreatmentSeg","workspaceContextToggle"];
const settingsGuideLocales={
  "fr": [
    [
      "Dépendances et FFmpeg",
      "Vérifiez la disponibilité et installez seulement après confirmation."
    ],
    [
      "Sauvegarde des paramètres",
      "Exportez et restaurez les paramètres et la liste de lecture."
    ],
    [
      "Guide de bienvenue et historique",
      "Rouvrez le guide, l’aide ou la famille Opsis."
    ],
    [
      "Mises à jour de l’application",
      "Recherchez les nouvelles versions sans installation automatique."
    ],
    [
      "Langue de l’application",
      "Choisissez parmi les langues disponibles."
    ],
    [
      "Thèmes d’apparence",
      "Choisissez thème, disposition, style des boutons et couleur d’accent."
    ],
    [
      "Arrière-plans animés",
      "Choisissez l’arrière-plan, la teinte ou désactivez-le."
    ],
    [
      "Démarrage Windows",
      "Choisissez si l’application démarre avec Windows."
    ],
    [
      "Notifications de piste",
      "Choisissez d’afficher ou non une notification lors du changement de piste."
    ],
    [
      "Aide et historique des versions",
      "Ouvrez les instructions, l’historique des versions et les licences."
    ],
    [
      "Famille OPSIS",
      "Consultez les applications compatibles de la famille."
    ],
    [
      "Disposition de fenêtre",
      "Choisissez la disposition par défaut ou classique."
    ],
    [
      "Style des boutons",
      "Choisissez l’apparence des boutons de lecture."
    ],
    [
      "Couleur d’accent",
      "Personnalisez l’accent ou réinitialisez le thème."
    ],
    [
      "Teinte de l’arrière-plan animé",
      "Choisissez une teinte automatique ou manuelle."
    ],
    [
      "Restaurer les paramètres",
      "Sélectionnez une sauvegarde des paramètres. L’application se recharge."
    ],
    [
      "Commandes multimédias flottantes locales",
      "Ouvrez les commandes flottantes audio/vidéo avec déplacement temporel, volume et sourdine. Affichage automatique facultatif au changement de titre ; ne commande pas les autres applications."
    ],
    [
      "Traitement visuel",
      "Choisissez le traitement visuel indépendamment du thème, de la disposition et du matériau de fenêtre."
    ],
    [
      "Raccourcis",
      "Réduisez ou développez la barre de raccourcis pour chaque disposition."
    ]
  ],
  "de": [
    [
      "Abhängigkeiten und FFmpeg",
      "Prüfen Sie die Verfügbarkeit und installieren Sie erst nach Bestätigung."
    ],
    [
      "Einstellungssicherung",
      "Exportieren und restaurieren Sie Einstellungen und Wiedergabeliste."
    ],
    [
      "Willkommensanleitung und Verlauf",
      "Öffnen Sie die Anleitung, Hilfe oder Opsis-Familie erneut."
    ],
    [
      "Anwendungsupdates",
      "Suchen Sie nach Versionen ohne automatische Installation."
    ],
    [
      "Anwendungssprache",
      "Wählen Sie eine der verfügbaren Sprachen."
    ],
    [
      "Darstellungsthemen",
      "Wählen Sie Thema, Layout, Schaltflächenstil und Akzentfarbe."
    ],
    [
      "Animierte Hintergründe",
      "Wählen Sie Hintergrund und Farbton oder deaktivieren Sie ihn."
    ],
    [
      "Windows-Start",
      "Wählen Sie, ob die Anwendung mit Windows startet."
    ],
    [
      "Titelbenachrichtigungen",
      "Wählen Sie, ob beim Titelwechsel Benachrichtigungen erscheinen."
    ],
    [
      "Hilfe und Versionsverlauf",
      "Öffnen Sie Anleitungen, Versionsverlauf und Lizenzen."
    ],
    [
      "OPSIS-Familie",
      "Sehen Sie die kompatiblen Familienanwendungen an."
    ],
    [
      "Fensterlayout",
      "Wählen Sie Standard- oder klassisches Layout."
    ],
    [
      "Schaltflächenstil",
      "Wählen Sie das Aussehen der Wiedergabeschaltflächen."
    ],
    [
      "Akzentfarbe",
      "Passen Sie die Akzentfarbe an oder setzen Sie das Thema zurück."
    ],
    [
      "Farbton animierter Hintergründe",
      "Wählen Sie automatischen oder manuellen Farbton."
    ],
    [
      "Einstellungen wiederherstellen",
      "Wählen Sie eine Einstellungssicherung. Die Anwendung wird neu geladen."
    ],
    [
      "Lokale schwebende Mediensteuerung",
      "Öffnen Sie schwebende Musik-/Videosteuerung mit Zeitsuche, Lautstärke und Stummschaltung. Optionale automatische Anzeige bei neuem Titel; steuert keine anderen Anwendungen."
    ],
    [
      "Visuelle Gestaltung",
      "Wählen Sie die visuelle Gestaltung unabhängig von Skin, Layout und Fenstermaterial."
    ],
    [
      "Verknüpfungen",
      "Klappen Sie die Verknüpfungsleiste pro Layout ein oder aus."
    ]
  ],
  "es": [
    [
      "Dependencias y FFmpeg",
      "Comprueba la disponibilidad e instala solo tras confirmar."
    ],
    [
      "Copia de seguridad de ajustes",
      "Exporta y restaura ajustes y lista de reproducción."
    ],
    [
      "Guía de bienvenida e historial",
      "Vuelve a abrir la guía, la ayuda o la familia Opsis."
    ],
    [
      "Actualizaciones de la aplicación",
      "Busca versiones sin instalación automática."
    ],
    [
      "Idioma de la aplicación",
      "Elige entre los idiomas disponibles."
    ],
    [
      "Temas de apariencia",
      "Elige tema, diseño, estilo de botones y color de acento."
    ],
    [
      "Fondos animados",
      "Elige el fondo, el matiz o desactívalo."
    ],
    [
      "Inicio con Windows",
      "Elige si la aplicación se inicia con Windows."
    ],
    [
      "Notificaciones de pista",
      "Elige si se muestran notificaciones al cambiar de pista."
    ],
    [
      "Ayuda e historial de versiones",
      "Abre instrucciones, historial de versiones y licencias."
    ],
    [
      "Familia OPSIS",
      "Consulta las aplicaciones compatibles de la familia."
    ],
    [
      "Diseño de ventana",
      "Elige el diseño predeterminado o clásico."
    ],
    [
      "Estilo de botones",
      "Elige el aspecto de los botones de reproducción."
    ],
    [
      "Color de acento",
      "Personaliza el acento o restablece el tema."
    ],
    [
      "Matiz del fondo animado",
      "Elige matiz automático o manual."
    ],
    [
      "Restaurar ajustes",
      "Selecciona una copia de ajustes. La aplicación se recarga."
    ],
    [
      "Controles multimedia flotantes locales",
      "Abre controles flotantes de música/vídeo con desplazamiento temporal, volumen y silencio. Aparición automática opcional al cambiar el título; no controla otras aplicaciones."
    ],
    [
      "Tratamiento visual",
      "Elige el tratamiento visual independientemente del tema, diseño y material de ventana."
    ],
    [
      "Atajos",
      "Contrae o expande la barra de atajos por diseño."
    ]
  ],
  "it": [
    [
      "Dipendenze e FFmpeg",
      "Verifica la disponibilità e installa solo dopo conferma."
    ],
    [
      "Backup delle impostazioni",
      "Esporta e ripristina impostazioni e playlist."
    ],
    [
      "Guida introduttiva e cronologia",
      "Riapri la guida, la Guida in linea o la famiglia Opsis."
    ],
    [
      "Aggiornamenti applicazione",
      "Verifica le versioni senza installazione automatica."
    ],
    [
      "Lingua applicazione",
      "Scegli tra le lingue disponibili."
    ],
    [
      "Temi di aspetto",
      "Scegli tema, layout, stile dei pulsanti e colore di accento."
    ],
    [
      "Sfondi animati",
      "Scegli sfondo e tonalità oppure disattivalo."
    ],
    [
      "Avvio con Windows",
      "Scegli se avviare l’applicazione con Windows."
    ],
    [
      "Notifiche brani",
      "Scegli se mostrare notifiche al cambio del brano."
    ],
    [
      "Guida e cronologia versioni",
      "Apri istruzioni, cronologia versioni e licenze."
    ],
    [
      "Famiglia OPSIS",
      "Visualizza le applicazioni compatibili della famiglia."
    ],
    [
      "Layout finestra",
      "Scegli il layout predefinito o classico."
    ],
    [
      "Stile dei pulsanti",
      "Scegli l’aspetto dei pulsanti di riproduzione."
    ],
    [
      "Colore di accento",
      "Personalizza l’accento o ripristina il tema."
    ],
    [
      "Tonalità sfondo animato",
      "Scegli tonalità automatica o manuale."
    ],
    [
      "Ripristina impostazioni",
      "Seleziona un backup delle impostazioni. L’applicazione si ricarica."
    ],
    [
      "Controlli multimediali mobili locali",
      "Apri controlli mobili musica/video con ricerca temporale, volume e silenziamento. Visualizzazione automatica facoltativa al nuovo titolo; non controlla altre applicazioni."
    ],
    [
      "Trattamento visivo",
      "Scegli il trattamento visivo indipendentemente da tema, layout e materiale della finestra."
    ],
    [
      "Scorciatoie",
      "Comprimi o espandi la barra delle scorciatoie per layout."
    ]
  ],
  "pt": [
    [
      "Dependências e FFmpeg",
      "Verifique a disponibilidade e instale apenas após confirmação."
    ],
    [
      "Cópia de segurança das definições",
      "Exporte e restaure definições e lista de reprodução."
    ],
    [
      "Guia de boas-vindas e histórico",
      "Reabra o guia, a Ajuda ou a família Opsis."
    ],
    [
      "Atualizações da aplicação",
      "Procure versões sem instalação automática."
    ],
    [
      "Idioma da aplicação",
      "Escolha entre os idiomas disponíveis."
    ],
    [
      "Temas de aparência",
      "Escolha tema, disposição, estilo dos botões e cor de destaque."
    ],
    [
      "Fundos animados",
      "Escolha fundo e tonalidade ou desative-o."
    ],
    [
      "Arranque com Windows",
      "Escolha se a aplicação inicia com o Windows."
    ],
    [
      "Notificações de faixa",
      "Escolha se pretende mostrar notificações ao mudar de faixa."
    ],
    [
      "Ajuda e histórico de versões",
      "Abra instruções, histórico de versões e licenças."
    ],
    [
      "Família OPSIS",
      "Veja as aplicações compatíveis da família."
    ],
    [
      "Disposição da janela",
      "Escolha a disposição predefinida ou clássica."
    ],
    [
      "Estilo dos botões",
      "Escolha o aspeto dos botões de reprodução."
    ],
    [
      "Cor de destaque",
      "Personalize o destaque ou reponha o tema."
    ],
    [
      "Tonalidade do fundo animado",
      "Escolha tonalidade automática ou manual."
    ],
    [
      "Restaurar definições",
      "Selecione uma cópia das definições. A aplicação é recarregada."
    ],
    [
      "Controlos multimédia flutuantes locais",
      "Abra controlos flutuantes de música/vídeo com pesquisa temporal, volume e silenciamento. Apresentação automática opcional ao mudar de título; não controla outras aplicações."
    ],
    [
      "Tratamento visual",
      "Escolha o tratamento visual independentemente do tema, disposição e material da janela."
    ],
    [
      "Atalhos",
      "Recolha ou expanda a barra de atalhos por disposição."
    ]
  ],
  "ru": [
    [
      "Зависимости и FFmpeg",
      "Проверьте доступность и устанавливайте только после подтверждения."
    ],
    [
      "Резервная копия настроек",
      "Экспортируйте и восстанавливайте настройки и плейлист."
    ],
    [
      "Вводное руководство и история",
      "Снова откройте руководство, справку или семейство Opsis."
    ],
    [
      "Обновления приложения",
      "Проверяйте версии без автоматической установки."
    ],
    [
      "Язык приложения",
      "Выберите из доступных языков."
    ],
    [
      "Темы оформления",
      "Выберите тему, компоновку, стиль кнопок и акцентный цвет."
    ],
    [
      "Анимированные фоны",
      "Выберите фон, оттенок или отключите его."
    ],
    [
      "Запуск с Windows",
      "Выберите, запускать ли приложение вместе с Windows."
    ],
    [
      "Уведомления о композициях",
      "Выберите, показывать ли уведомления при смене композиции."
    ],
    [
      "Справка и история версий",
      "Откройте инструкции, историю версий и лицензии."
    ],
    [
      "Семейство OPSIS",
      "Просмотрите совместимые приложения семейства."
    ],
    [
      "Компоновка окна",
      "Выберите стандартную или классическую компоновку."
    ],
    [
      "Стиль кнопок",
      "Выберите внешний вид кнопок воспроизведения."
    ],
    [
      "Акцентный цвет",
      "Настройте акцент или сбросьте тему."
    ],
    [
      "Оттенок анимированного фона",
      "Выберите автоматический или ручной оттенок."
    ],
    [
      "Восстановить настройки",
      "Выберите резервную копию настроек. Приложение перезагрузится."
    ],
    [
      "Локальная плавающая панель медиа",
      "Откройте плавающее управление музыкой и видео с перемоткой, громкостью и отключением звука. Возможен автоматический показ при смене названия; другие приложения не управляются."
    ],
    [
      "Визуальная обработка",
      "Выберите визуальную обработку независимо от темы, компоновки и материала окна."
    ],
    [
      "Ярлыки",
      "Сверните или разверните панель ярлыков для каждой компоновки."
    ]
  ],
  "tr": [
    [
      "Bağımlılıklar ve FFmpeg",
      "Kullanılabilirliği kontrol edin ve yalnızca onaydan sonra yükleyin."
    ],
    [
      "Ayar yedeği",
      "Ayarları ve çalma listesini dışa aktarın ve geri yükleyin."
    ],
    [
      "Karşılama kılavuzu ve geçmiş",
      "Kılavuzu, Yardım'ı veya Opsis ailesini yeniden açın."
    ],
    [
      "Uygulama güncellemeleri",
      "Otomatik kurulum olmadan sürümleri kontrol edin."
    ],
    [
      "Uygulama dili",
      "Kullanılabilir dillerden birini seçin."
    ],
    [
      "Görünüm temaları",
      "Tema, düzen, düğme stili ve vurgu rengini seçin."
    ],
    [
      "Hareketli arka planlar",
      "Arka planı, renk tonunu seçin veya devre dışı bırakın."
    ],
    [
      "Windows başlangıcı",
      "Uygulamanın Windows ile başlatılıp başlatılmayacağını seçin."
    ],
    [
      "Parça bildirimleri",
      "Parça değiştiğinde bildirim gösterilip gösterilmeyeceğini seçin."
    ],
    [
      "Yardım ve sürüm geçmişi",
      "Talimatları, sürüm geçmişini ve lisansları açın."
    ],
    [
      "OPSIS ailesi",
      "Uyumlu aile uygulamalarını görüntüleyin."
    ],
    [
      "Pencere düzeni",
      "Varsayılan veya klasik düzeni seçin."
    ],
    [
      "Düğme stili",
      "Oynatma düğmelerinin görünümünü seçin."
    ],
    [
      "Vurgu rengi",
      "Vurgu rengini özelleştirin veya temayı sıfırlayın."
    ],
    [
      "Hareketli arka plan tonu",
      "Otomatik veya manuel renk tonunu seçin."
    ],
    [
      "Ayarları geri yükle",
      "Bir ayar yedeği seçin. Uygulama yeniden yüklenir."
    ],
    [
      "Yerel kayan medya denetimleri",
      "Zaman konumu, ses düzeyi ve sessiz denetimli kayan müzik/video panelini açın. Yeni başlıkta isteğe bağlı otomatik gösterim; diğer uygulamaları denetlemez."
    ],
    [
      "Görsel işleme",
      "Görsel işlemeyi tema, düzen ve pencere malzemesinden bağımsız seçin."
    ],
    [
      "Kısayollar",
      "Her düzen için kısayol çubuğunu daraltın veya genişletin."
    ]
  ],
  "pl": [
    [
      "Zależności i FFmpeg",
      "Sprawdź dostępność i instaluj dopiero po potwierdzeniu."
    ],
    [
      "Kopia zapasowa ustawień",
      "Eksportuj i przywracaj ustawienia i listę odtwarzania."
    ],
    [
      "Przewodnik powitalny i historia",
      "Otwórz ponownie przewodnik, Pomoc lub rodzinę Opsis."
    ],
    [
      "Aktualizacje aplikacji",
      "Sprawdzaj wersje bez automatycznej instalacji."
    ],
    [
      "Język aplikacji",
      "Wybierz spośród dostępnych języków."
    ],
    [
      "Motywy wyglądu",
      "Wybierz motyw, układ, styl przycisków i kolor akcentu."
    ],
    [
      "Animowane tła",
      "Wybierz tło, odcień lub wyłącz je."
    ],
    [
      "Uruchamianie z Windows",
      "Wybierz, czy aplikacja uruchamia się wraz z Windows."
    ],
    [
      "Powiadomienia o utworach",
      "Wybierz, czy wyświetlać powiadomienia przy zmianie utworu."
    ],
    [
      "Pomoc i historia wersji",
      "Otwórz instrukcje, historię wersji i licencje."
    ],
    [
      "Rodzina OPSIS",
      "Zobacz zgodne aplikacje rodziny."
    ],
    [
      "Układ okna",
      "Wybierz układ domyślny lub klasyczny."
    ],
    [
      "Styl przycisków",
      "Wybierz wygląd przycisków odtwarzania."
    ],
    [
      "Kolor akcentu",
      "Dostosuj akcent lub zresetuj motyw."
    ],
    [
      "Odcień animowanego tła",
      "Wybierz odcień automatyczny lub ręczny."
    ],
    [
      "Przywróć ustawienia",
      "Wybierz kopię ustawień. Aplikacja przeładuje się."
    ],
    [
      "Lokalny pływający panel multimediów",
      "Otwórz pływające sterowanie muzyką i wideo z przewijaniem, głośnością i wyciszeniem. Opcjonalne automatyczne wyświetlanie przy nowym tytule; nie steruje innymi aplikacjami."
    ],
    [
      "Efekt wizualny",
      "Wybierz efekt wizualny niezależnie od motywu, układu i materiału okna."
    ],
    [
      "Skróty",
      "Zwiń lub rozwiń pasek skrótów dla układu."
    ]
  ],
  "nl": [
    [
      "Afhankelijkheden en FFmpeg",
      "Controleer beschikbaarheid en installeer pas na bevestiging."
    ],
    [
      "Instellingenback-up",
      "Exporteer en herstel instellingen en afspeellijst."
    ],
    [
      "Welkomstgids en geschiedenis",
      "Open de gids, Help of de Opsis-familie opnieuw."
    ],
    [
      "Toepassingsupdates",
      "Controleer versies zonder automatische installatie."
    ],
    [
      "Toepassingstaal",
      "Kies uit de beschikbare talen."
    ],
    [
      "Uiterlijkthema's",
      "Kies thema, indeling, knopstijl en accentkleur."
    ],
    [
      "Geanimeerde achtergronden",
      "Kies achtergrond, tint of schakel deze uit."
    ],
    [
      "Starten met Windows",
      "Kies of de toepassing met Windows start."
    ],
    [
      "Trackmeldingen",
      "Kies of meldingen bij trackwisselingen worden getoond."
    ],
    [
      "Help en versiegeschiedenis",
      "Open instructies, versiegeschiedenis en licenties."
    ],
    [
      "OPSIS-familie",
      "Bekijk de compatibele familietoepassingen."
    ],
    [
      "Vensterindeling",
      "Kies de standaard- of klassieke indeling."
    ],
    [
      "Knopstijl",
      "Kies het uiterlijk van afspeelknoppen."
    ],
    [
      "Accentkleur",
      "Pas het accent aan of herstel het thema."
    ],
    [
      "Tint geanimeerde achtergrond",
      "Kies automatische of handmatige tint."
    ],
    [
      "Instellingen herstellen",
      "Selecteer een instellingenback-up. De toepassing wordt opnieuw geladen."
    ],
    [
      "Lokale zwevende mediabediening",
      "Open zwevende muziek-/videobediening met tijdpositie, volume en dempen. Optionele automatische weergave bij nieuwe titel; bedient geen andere toepassingen."
    ],
    [
      "Visuele behandeling",
      "Kies de visuele behandeling onafhankelijk van skin, indeling en venstermateriaal."
    ],
    [
      "Snelkoppelingen",
      "Klap de snelkoppelingsbalk per indeling in of uit."
    ]
  ],
  "sv": [
    [
      "Beroenden och FFmpeg",
      "Kontrollera tillgänglighet och installera först efter bekräftelse."
    ],
    [
      "Säkerhetskopia av inställningar",
      "Exportera och återställ inställningar och spellista."
    ],
    [
      "Välkomstguide och historik",
      "Öppna guiden, Hjälp eller Opsis-familjen igen."
    ],
    [
      "Programuppdateringar",
      "Sök efter versioner utan automatisk installation."
    ],
    [
      "Programspråk",
      "Välj bland tillgängliga språk."
    ],
    [
      "Utseendeteman",
      "Välj tema, layout, knappstil och accentfärg."
    ],
    [
      "Animerade bakgrunder",
      "Välj bakgrund, nyans eller inaktivera den."
    ],
    [
      "Start med Windows",
      "Välj om programmet ska starta med Windows."
    ],
    [
      "Spåraviseringar",
      "Välj om aviseringar ska visas vid spårbyte."
    ],
    [
      "Hjälp och versionshistorik",
      "Öppna instruktioner, versionshistorik och licenser."
    ],
    [
      "OPSIS-familjen",
      "Visa kompatibla familjeprogram."
    ],
    [
      "Fönsterlayout",
      "Välj standardlayout eller klassisk layout."
    ],
    [
      "Knappstil",
      "Välj uppspelningsknapparnas utseende."
    ],
    [
      "Accentfärg",
      "Anpassa accentfärgen eller återställ temat."
    ],
    [
      "Nyans för animerad bakgrund",
      "Välj automatisk eller manuell nyans."
    ],
    [
      "Återställ inställningar",
      "Välj en säkerhetskopia av inställningarna. Programmet läses in på nytt."
    ],
    [
      "Lokala flytande mediekontroller",
      "Öppna flytande musik-/videokontroller med tidsposition, volym och ljud av. Valfri automatisk visning vid ny titel; styr inte andra program."
    ],
    [
      "Visuell behandling",
      "Välj visuell behandling oberoende av tema, layout och fönstermaterial."
    ],
    [
      "Genvägar",
      "Fäll ihop eller expandera genvägsfältet per layout."
    ]
  ],
  "da": [
    [
      "Afhængigheder og FFmpeg",
      "Kontrollér tilgængelighed, og installér først efter bekræftelse."
    ],
    [
      "Sikkerhedskopi af indstillinger",
      "Eksportér og gendan indstillinger og afspilningsliste."
    ],
    [
      "Velkomstguide og historik",
      "Åbn guiden, Hjælp eller Opsis-familien igen."
    ],
    [
      "Programopdateringer",
      "Søg efter versioner uden automatisk installation."
    ],
    [
      "Programsprog",
      "Vælg blandt tilgængelige sprog."
    ],
    [
      "Udseendetemaer",
      "Vælg tema, layout, knapstil og accentfarve."
    ],
    [
      "Animerede baggrunde",
      "Vælg baggrund, farvetone eller deaktivér den."
    ],
    [
      "Start med Windows",
      "Vælg, om programmet starter med Windows."
    ],
    [
      "Nummernotifikationer",
      "Vælg, om notifikationer skal vises ved nummerskift."
    ],
    [
      "Hjælp og versionshistorik",
      "Åbn instruktioner, versionshistorik og licenser."
    ],
    [
      "OPSIS-familien",
      "Se kompatible familieprogrammer."
    ],
    [
      "Vindueslayout",
      "Vælg standardlayout eller klassisk layout."
    ],
    [
      "Knapstil",
      "Vælg afspilningsknappernes udseende."
    ],
    [
      "Accentfarve",
      "Tilpas accentfarven eller nulstil temaet."
    ],
    [
      "Farvetone for animeret baggrund",
      "Vælg automatisk eller manuel farvetone."
    ],
    [
      "Gendan indstillinger",
      "Vælg en sikkerhedskopi af indstillinger. Programmet indlæses igen."
    ],
    [
      "Lokale flydende mediekontroller",
      "Åbn flydende musik-/videokontroller med tidsposition, lydstyrke og lyd fra. Valgfri automatisk visning ved ny titel; styrer ikke andre programmer."
    ],
    [
      "Visuel behandling",
      "Vælg visuel behandling uafhængigt af tema, layout og vinduesmateriale."
    ],
    [
      "Genveje",
      "Skjul eller udvid genvejslinjen pr. layout."
    ]
  ],
  "no": [
    [
      "Avhengigheter og FFmpeg",
      "Kontroller tilgjengelighet og installer først etter bekreftelse."
    ],
    [
      "Sikkerhetskopi av innstillinger",
      "Eksporter og gjenopprett innstillinger og spilleliste."
    ],
    [
      "Velkomstveiledning og historikk",
      "Åpne veiledningen, Hjelp eller Opsis-familien på nytt."
    ],
    [
      "Programoppdateringer",
      "Søk etter versjoner uten automatisk installasjon."
    ],
    [
      "Programspråk",
      "Velg blant tilgjengelige språk."
    ],
    [
      "Utseendetemaer",
      "Velg tema, oppsett, knappestil og aksentfarge."
    ],
    [
      "Animerte bakgrunner",
      "Velg bakgrunn, fargetone eller deaktiver den."
    ],
    [
      "Start med Windows",
      "Velg om programmet starter med Windows."
    ],
    [
      "Sporvarsler",
      "Velg om varsler skal vises ved sporbytte."
    ],
    [
      "Hjelp og versjonshistorikk",
      "Åpne instruksjoner, versjonshistorikk og lisenser."
    ],
    [
      "OPSIS-familien",
      "Vis kompatible familieprogrammer."
    ],
    [
      "Vindusoppsett",
      "Velg standardoppsett eller klassisk oppsett."
    ],
    [
      "Knappestil",
      "Velg utseendet til avspillingsknappene."
    ],
    [
      "Aksentfarge",
      "Tilpass aksentfargen eller tilbakestill temaet."
    ],
    [
      "Fargetone for animert bakgrunn",
      "Velg automatisk eller manuell fargetone."
    ],
    [
      "Gjenopprett innstillinger",
      "Velg en sikkerhetskopi av innstillingene. Programmet lastes på nytt."
    ],
    [
      "Lokale flytende mediekontroller",
      "Åpne flytende musikk-/videokontroller med tidsposisjon, volum og demping. Valgfri automatisk visning ved ny tittel; styrer ikke andre programmer."
    ],
    [
      "Visuell behandling",
      "Velg visuell behandling uavhengig av tema, oppsett og vindusmateriale."
    ],
    [
      "Snarveier",
      "Skjul eller utvid snarveilinjen per oppsett."
    ]
  ],
  "fi": [
    [
      "Riippuvuudet ja FFmpeg",
      "Tarkista saatavuus ja asenna vasta vahvistuksen jälkeen."
    ],
    [
      "Asetusten varmuuskopio",
      "Vie ja palauta asetukset ja soittolista."
    ],
    [
      "Tervetulo-opas ja historia",
      "Avaa opas, Ohje tai Opsis-perhe uudelleen."
    ],
    [
      "Sovelluspäivitykset",
      "Tarkista julkaisut ilman automaattista asennusta."
    ],
    [
      "Sovelluksen kieli",
      "Valitse käytettävissä olevista kielistä."
    ],
    [
      "Ulkoasuteemat",
      "Valitse teema, asettelu, painiketyyli ja korostusväri."
    ],
    [
      "Animoidut taustat",
      "Valitse tausta, sävy tai poista se käytöstä."
    ],
    [
      "Käynnistys Windowsin mukana",
      "Valitse, käynnistyykö sovellus Windowsin mukana."
    ],
    [
      "Kappaleilmoitukset",
      "Valitse, näytetäänkö ilmoituksia kappaleen vaihtuessa."
    ],
    [
      "Ohje ja versiohistoria",
      "Avaa ohjeet, versiohistoria ja lisenssit."
    ],
    [
      "OPSIS-perhe",
      "Näytä yhteensopivat perheen sovellukset."
    ],
    [
      "Ikkunan asettelu",
      "Valitse oletus- tai perinteinen asettelu."
    ],
    [
      "Painiketyyli",
      "Valitse toistopainikkeiden ulkoasu."
    ],
    [
      "Korostusväri",
      "Mukauta korostusta tai palauta teema."
    ],
    [
      "Animoidun taustan sävy",
      "Valitse automaattinen tai manuaalinen sävy."
    ],
    [
      "Palauta asetukset",
      "Valitse asetusten varmuuskopio. Sovellus ladataan uudelleen."
    ],
    [
      "Paikalliset kelluvat mediaohjaimet",
      "Avaa kelluvat musiikki- ja video-ohjaimet, joissa on aikasiirtymä, äänenvoimakkuus ja mykistys. Valinnainen automaattinen näyttö nimen vaihtuessa; ei ohjaa muita sovelluksia."
    ],
    [
      "Visuaalinen käsittely",
      "Valitse visuaalinen käsittely teemasta, asettelusta ja ikkunamateriaalista riippumatta."
    ],
    [
      "Pikavalinnat",
      "Supista tai laajenna pikavalintapalkki asettelukohtaisesti."
    ]
  ],
  "cs": [
    [
      "Závislosti a FFmpeg",
      "Zkontrolujte dostupnost a instalujte až po potvrzení."
    ],
    [
      "Záloha nastavení",
      "Exportujte a obnovujte nastavení a seznam skladeb."
    ],
    [
      "Úvodní průvodce a historie",
      "Znovu otevřete průvodce, Nápovědu nebo rodinu Opsis."
    ],
    [
      "Aktualizace aplikace",
      "Kontrolujte vydání bez automatické instalace."
    ],
    [
      "Jazyk aplikace",
      "Vyberte z dostupných jazyků."
    ],
    [
      "Motivy vzhledu",
      "Zvolte motiv, rozložení, styl tlačítek a barvu zvýraznění."
    ],
    [
      "Animovaná pozadí",
      "Zvolte pozadí, odstín nebo je vypněte."
    ],
    [
      "Spuštění s Windows",
      "Zvolte, zda se aplikace spouští s Windows."
    ],
    [
      "Oznámení o skladbách",
      "Zvolte, zda zobrazovat oznámení při změně skladby."
    ],
    [
      "Nápověda a historie verzí",
      "Otevřete pokyny, historii verzí a licence."
    ],
    [
      "Rodina OPSIS",
      "Zobrazte kompatibilní aplikace rodiny."
    ],
    [
      "Rozložení okna",
      "Zvolte výchozí nebo klasické rozložení."
    ],
    [
      "Styl tlačítek",
      "Zvolte vzhled tlačítek přehrávání."
    ],
    [
      "Barva zvýraznění",
      "Přizpůsobte zvýraznění nebo obnovte motiv."
    ],
    [
      "Odstín animovaného pozadí",
      "Zvolte automatický nebo ruční odstín."
    ],
    [
      "Obnovit nastavení",
      "Vyberte zálohu nastavení. Aplikace se znovu načte."
    ],
    [
      "Místní plovoucí ovládání médií",
      "Otevřete plovoucí ovládání hudby a videa s posunem, hlasitostí a ztlumením. Volitelné automatické zobrazení při novém názvu; neovládá jiné aplikace."
    ],
    [
      "Vizuální úprava",
      "Zvolte vizuální úpravu nezávisle na motivu, rozložení a materiálu okna."
    ],
    [
      "Zkratky",
      "Sbalte nebo rozbalte panel zkratek pro rozložení."
    ]
  ],
  "sk": [
    [
      "Závislosti a FFmpeg",
      "Skontrolujte dostupnosť a inštalujte až po potvrdení."
    ],
    [
      "Záloha nastavení",
      "Exportujte a obnovujte nastavenia a zoznam skladieb."
    ],
    [
      "Úvodný sprievodca a história",
      "Znova otvorte sprievodcu, Pomocníka alebo rodinu Opsis."
    ],
    [
      "Aktualizácie aplikácie",
      "Kontrolujte vydania bez automatickej inštalácie."
    ],
    [
      "Jazyk aplikácie",
      "Vyberte z dostupných jazykov."
    ],
    [
      "Motívy vzhľadu",
      "Zvoľte motív, rozloženie, štýl tlačidiel a farbu zvýraznenia."
    ],
    [
      "Animované pozadia",
      "Zvoľte pozadie, odtieň alebo ho vypnite."
    ],
    [
      "Spustenie s Windows",
      "Zvoľte, či sa aplikácia spúšťa s Windows."
    ],
    [
      "Oznámenia o skladbách",
      "Zvoľte, či sa majú zobrazovať oznámenia pri zmene skladby."
    ],
    [
      "Pomocník a história verzií",
      "Otvorte pokyny, históriu verzií a licencie."
    ],
    [
      "Rodina OPSIS",
      "Zobrazte kompatibilné aplikácie rodiny."
    ],
    [
      "Rozloženie okna",
      "Zvoľte predvolené alebo klasické rozloženie."
    ],
    [
      "Štýl tlačidiel",
      "Zvoľte vzhľad tlačidiel prehrávania."
    ],
    [
      "Farba zvýraznenia",
      "Prispôsobte zvýraznenie alebo obnovte motív."
    ],
    [
      "Odtieň animovaného pozadia",
      "Zvoľte automatický alebo ručný odtieň."
    ],
    [
      "Obnoviť nastavenia",
      "Vyberte zálohu nastavení. Aplikácia sa znova načíta."
    ],
    [
      "Miestne plávajúce ovládanie médií",
      "Otvorte plávajúce ovládanie hudby a videa s posunom, hlasitosťou a stlmením. Voliteľné automatické zobrazenie pri novom názve; neovláda iné aplikácie."
    ],
    [
      "Vizuálna úprava",
      "Zvoľte vizuálnu úpravu nezávisle od motívu, rozloženia a materiálu okna."
    ],
    [
      "Skratky",
      "Zbaľte alebo rozbaľte panel skratiek pre rozloženie."
    ]
  ],
  "hu": [
    [
      "Függőségek és FFmpeg",
      "Ellenőrizze az elérhetőséget, és csak megerősítés után telepítsen."
    ],
    [
      "Beállítások biztonsági mentése",
      "Exportálja és állítsa vissza a beállításokat és a lejátszási listát."
    ],
    [
      "Üdvözlő útmutató és előzmények",
      "Nyissa meg újra az útmutatót, a Súgót vagy az Opsis családot."
    ],
    [
      "Alkalmazásfrissítések",
      "Ellenőrizze a kiadásokat automatikus telepítés nélkül."
    ],
    [
      "Alkalmazás nyelve",
      "Válasszon az elérhető nyelvek közül."
    ],
    [
      "Megjelenési témák",
      "Válasszon témát, elrendezést, gombstílust és kiemelőszínt."
    ],
    [
      "Animált hátterek",
      "Válasszon hátteret, színárnyalatot vagy kapcsolja ki."
    ],
    [
      "Indítás Windowszal",
      "Válassza ki, hogy az alkalmazás a Windowszal induljon-e."
    ],
    [
      "Számértesítések",
      "Válassza ki, hogy számváltáskor legyen-e értesítés."
    ],
    [
      "Súgó és verzióelőzmények",
      "Nyissa meg az útmutatókat, verzióelőzményeket és licenceket."
    ],
    [
      "OPSIS család",
      "Tekintse meg a kompatibilis családi alkalmazásokat."
    ],
    [
      "Ablakelrendezés",
      "Válasszon alapértelmezett vagy klasszikus elrendezést."
    ],
    [
      "Gombstílus",
      "Válassza ki a lejátszógombok megjelenését."
    ],
    [
      "Kiemelőszín",
      "Szabja testre a kiemelést vagy állítsa vissza a témát."
    ],
    [
      "Animált háttér színárnyalata",
      "Válasszon automatikus vagy kézi színárnyalatot."
    ],
    [
      "Beállítások visszaállítása",
      "Válasszon biztonsági mentést a beállításokhoz. Az alkalmazás újratöltődik."
    ],
    [
      "Helyi lebegő médiavezérlő",
      "Nyissa meg a lebegő zenei és videóvezérlőket időpozícióval, hangerővel és némítással. Új címnél opcionális automatikus megjelenítés; más alkalmazásokat nem vezérel."
    ],
    [
      "Vizuális kezelés",
      "Válassza ki a vizuális kezelést a témától, elrendezéstől és ablakanyagtól függetlenül."
    ],
    [
      "Parancsikonok",
      "Csukja össze vagy bontsa ki a parancsikonsávot elrendezésenként."
    ]
  ],
  "ro": [
    [
      "Dependențe și FFmpeg",
      "Verificați disponibilitatea și instalați doar după confirmare."
    ],
    [
      "Copie de siguranță a setărilor",
      "Exportați și restaurați setările și lista de redare."
    ],
    [
      "Ghid introductiv și istoric",
      "Redeschideți ghidul, Ajutorul sau familia Opsis."
    ],
    [
      "Actualizări aplicație",
      "Verificați versiunile fără instalare automată."
    ],
    [
      "Limba aplicației",
      "Alegeți dintre limbile disponibile."
    ],
    [
      "Teme de aspect",
      "Alegeți tema, aspectul, stilul butoanelor și culoarea de accent."
    ],
    [
      "Fundaluri animate",
      "Alegeți fundalul, nuanța sau dezactivați-l."
    ],
    [
      "Pornire cu Windows",
      "Alegeți dacă aplicația pornește odată cu Windows."
    ],
    [
      "Notificări de pistă",
      "Alegeți dacă se afișează notificări la schimbarea piesei."
    ],
    [
      "Ajutor și istoricul versiunilor",
      "Deschideți instrucțiunile, istoricul versiunilor și licențele."
    ],
    [
      "Familia OPSIS",
      "Vizualizați aplicațiile compatibile ale familiei."
    ],
    [
      "Aspectul ferestrei",
      "Alegeți aspectul implicit sau clasic."
    ],
    [
      "Stilul butoanelor",
      "Alegeți aspectul butoanelor de redare."
    ],
    [
      "Culoare de accent",
      "Personalizați accentul sau resetați tema."
    ],
    [
      "Nuanța fundalului animat",
      "Alegeți nuanța automată sau manuală."
    ],
    [
      "Restaurează setările",
      "Selectați o copie a setărilor. Aplicația se reîncarcă."
    ],
    [
      "Comenzi media flotante locale",
      "Deschideți comenzi flotante de muzică/video cu poziție temporală, volum și dezactivarea sunetului. Afișare automată opțională la un titlu nou; nu controlează alte aplicații."
    ],
    [
      "Tratament vizual",
      "Alegeți tratamentul vizual independent de temă, aspect și materialul ferestrei."
    ],
    [
      "Comenzi rapide",
      "Restrângeți sau extindeți bara de comenzi rapide pentru fiecare aspect."
    ]
  ],
  "uk": [
    [
      "Залежності й FFmpeg",
      "Перевірте доступність та встановлюйте лише після підтвердження."
    ],
    [
      "Резервна копія налаштувань",
      "Експортуйте й відновлюйте налаштування та список відтворення."
    ],
    [
      "Вступний посібник та історія",
      "Знову відкрийте посібник, Довідку або сімейство Opsis."
    ],
    [
      "Оновлення програми",
      "Перевіряйте випуски без автоматичного встановлення."
    ],
    [
      "Мова програми",
      "Виберіть з доступних мов."
    ],
    [
      "Теми оформлення",
      "Виберіть тему, компонування, стиль кнопок і акцентний колір."
    ],
    [
      "Анімовані фони",
      "Виберіть фон, відтінок або вимкніть його."
    ],
    [
      "Запуск із Windows",
      "Виберіть, чи запускати програму разом із Windows."
    ],
    [
      "Сповіщення про композиції",
      "Виберіть, чи показувати сповіщення при зміні композиції."
    ],
    [
      "Довідка та історія версій",
      "Відкрийте інструкції, історію версій і ліцензії."
    ],
    [
      "Сімейство OPSIS",
      "Перегляньте сумісні програми сімейства."
    ],
    [
      "Компонування вікна",
      "Виберіть типове або класичне компонування."
    ],
    [
      "Стиль кнопок",
      "Виберіть вигляд кнопок відтворення."
    ],
    [
      "Акцентний колір",
      "Налаштуйте акцент або скиньте тему."
    ],
    [
      "Відтінок анімованого фону",
      "Виберіть автоматичний або ручний відтінок."
    ],
    [
      "Відновити налаштування",
      "Виберіть резервну копію налаштувань. Програма перезавантажиться."
    ],
    [
      "Локальна плаваюча панель медіа",
      "Відкрийте плаваюче керування музикою та відео з перемотуванням, гучністю й вимкненням звуку. Необов’язковий автоматичний показ при новій назві; не керує іншими програмами."
    ],
    [
      "Візуальна обробка",
      "Виберіть візуальну обробку незалежно від теми, компонування й матеріалу вікна."
    ],
    [
      "Ярлики",
      "Згорніть або розгорніть панель ярликів для кожного компонування."
    ]
  ]
};
// R5: core converter guide. Tab-only entries use a stable internal lookup key; navigation targets remain unchanged.
const converterCoreGuideIds=["tab:converter","convFormat","convFromPlaylist","convTrimStart","convNorm","convOut","vidPresets","vidOperation","vidGamma","vidCodec","vidSubtitle","vidAudioCodec","vidOut","convNativeDsp","convStart","vidStart"];
const converterCoreGuideLocales={
  "fr": [
    [
      "Conversion audio et vidéo",
      "Choisissez format, qualité, destination et file. Certains formats nécessitent FFmpeg."
    ],
    [
      "Format et qualité audio",
      "Choisissez format, débit ou profondeur, fréquence d’échantillonnage et canaux."
    ],
    [
      "Convertir les pistes de la liste",
      "Ajoutez les pistes musicales à la file de conversion."
    ],
    [
      "Découpage audio",
      "Définissez le début et la fin du segment."
    ],
    [
      "Normalisation et effets",
      "Choisissez normalisation ou effets pour l’export ; l’original est préservé."
    ],
    [
      "Destination audio",
      "Choisissez dossier et suffixe. Les fichiers existants ne sont pas écrasés."
    ],
    [
      "Préréglages vidéo",
      "Choisissez un préréglage appareil, web, archive, GIF ou audio."
    ],
    [
      "Export d’images et remux",
      "Choisissez copie MKV, affiche PNG, planche-contact ou séquence PNG. Le découpage remux suit les images clés."
    ],
    [
      "Filtres de conversion vidéo",
      "Réglez gamma, netteté ou désentrelacement pour l’encodage vidéo normal."
    ],
    [
      "Codec et résolution vidéo",
      "Choisissez codec disponible, résolution, FPS, qualité et vitesse."
    ],
    [
      "Exporter les sous-titres",
      "Choisissez intégration ou incrustation dans un format compatible."
    ],
    [
      "Pistes audio vidéo",
      "Choisissez piste, codec ou suppression de l’audio."
    ],
    [
      "Destination vidéo",
      "Choisissez un dossier et vérifiez la taille estimée avant conversion."
    ],
    [
      "Export DSP natif expérimental",
      "Nécessite un adaptateur compatible ; limites de format et durée."
    ],
    [
      "File de conversion audio",
      "Vérifiez les réglages avant de démarrer ; annulez si nécessaire."
    ],
    [
      "File de conversion vidéo",
      "Suivez la progression et annulez depuis le même onglet."
    ]
  ],
  "de": [
    [
      "Audio- und Videokonvertierung",
      "Wählen Sie Format, Qualität, Ziel und Warteschlange. Einige Formate benötigen FFmpeg."
    ],
    [
      "Audioformat und Qualität",
      "Wählen Sie Format, Bitrate oder Bittiefe, Abtastrate und Kanäle."
    ],
    [
      "Titel der Wiedergabeliste konvertieren",
      "Fügen Sie Musiktitel der Konvertierungswarteschlange hinzu."
    ],
    [
      "Audio zuschneiden",
      "Legen Sie Anfang und Ende des Abschnitts fest."
    ],
    [
      "Normalisieren und Effekte anwenden",
      "Wählen Sie Normalisierung oder Effekte für den Export; das Original bleibt erhalten."
    ],
    [
      "Audio-Ausgabeort",
      "Wählen Sie Ordner und Dateinamensuffix. Vorhandene Ausgaben werden nicht überschrieben."
    ],
    [
      "Videovorgaben",
      "Wählen Sie eine Geräte-, Web-, Archiv-, GIF- oder Audiovorgabe."
    ],
    [
      "Einzelbildexport und Remux",
      "Wählen Sie MKV-Streamkopie, PNG-Poster, Kontaktbogen oder PNG-Sequenz. Remux-Schnitt erfolgt an Schlüsselbildern."
    ],
    [
      "Videokonvertierungsfilter",
      "Stellen Sie Gamma, Schärfung oder Deinterlacing für normale Videokodierung ein."
    ],
    [
      "Videocodec und Auflösung",
      "Wählen Sie verfügbaren Codec, Auflösung, FPS, Qualität und Geschwindigkeit."
    ],
    [
      "Untertitel exportieren",
      "Wählen Sie Einbetten oder Einbrennen in einem kompatiblen Format."
    ],
    [
      "Videotonspuren",
      "Wählen Sie Audiospur, Codec oder Entfernen."
    ],
    [
      "Video-Ausgabeort",
      "Wählen Sie einen Ordner und prüfen Sie die geschätzte Größe vor der Konvertierung."
    ],
    [
      "Experimenteller nativer DSP-Export",
      "Erfordert kompatiblen Adapter; Format- und Dauergrenzen gelten."
    ],
    [
      "Audiokonvertierungswarteschlange",
      "Prüfen Sie die Einstellungen vor dem Start; bei Bedarf abbrechen."
    ],
    [
      "Videokonvertierungswarteschlange",
      "Verfolgen Sie den Fortschritt und brechen Sie im selben Tab ab."
    ]
  ],
  "es": [
    [
      "Conversión de audio y vídeo",
      "Elige formato, calidad, destino y cola. Algunos formatos requieren FFmpeg."
    ],
    [
      "Formato y calidad de audio",
      "Elige formato, tasa de bits o profundidad, frecuencia de muestreo y canales."
    ],
    [
      "Convertir pistas de la lista",
      "Añade pistas musicales a la cola de conversión."
    ],
    [
      "Recorte de audio",
      "Define inicio y final del segmento."
    ],
    [
      "Normalizar y aplicar efectos",
      "Elige normalización o efectos para exportar; se conserva el original."
    ],
    [
      "Destino de audio",
      "Elige carpeta y sufijo. No se sobrescriben archivos existentes."
    ],
    [
      "Preajustes de vídeo",
      "Elige un preajuste de dispositivo, web, archivo, GIF o audio."
    ],
    [
      "Exportar fotogramas y remux",
      "Elige copia MKV, póster PNG, hoja de contactos o secuencia PNG. El corte remux usa fotogramas clave."
    ],
    [
      "Filtros de conversión de vídeo",
      "Ajusta gamma, nitidez o desentrelazado para la codificación normal."
    ],
    [
      "Códec y resolución de vídeo",
      "Elige códec disponible, resolución, FPS, calidad y velocidad."
    ],
    [
      "Exportar subtítulos",
      "Elige incrustación como pista o en la imagen en un formato compatible."
    ],
    [
      "Pistas de audio de vídeo",
      "Elige pista, códec o eliminación de audio."
    ],
    [
      "Destino de vídeo",
      "Elige una carpeta y revisa el tamaño estimado antes de convertir."
    ],
    [
      "Exportación DSP nativa experimental",
      "Requiere adaptador compatible; se aplican límites de formato y duración."
    ],
    [
      "Cola de conversión de audio",
      "Revisa los ajustes antes de iniciar; cancela si es necesario."
    ],
    [
      "Cola de conversión de vídeo",
      "Supervisa el progreso y cancela desde la misma pestaña."
    ]
  ],
  "it": [
    [
      "Conversione audio e video",
      "Scegli formato, qualità, destinazione e coda. Alcuni formati richiedono FFmpeg."
    ],
    [
      "Formato e qualità audio",
      "Scegli formato, bitrate o profondità, frequenza di campionamento e canali."
    ],
    [
      "Converti brani della playlist",
      "Aggiungi i brani alla coda di conversione."
    ],
    [
      "Taglio audio",
      "Imposta inizio e fine del segmento."
    ],
    [
      "Normalizza e applica effetti",
      "Scegli normalizzazione o effetti per l’esportazione; l’originale è preservato."
    ],
    [
      "Destinazione audio",
      "Scegli cartella e suffisso. I file esistenti non vengono sovrascritti."
    ],
    [
      "Preset video",
      "Scegli un preset dispositivo, web, archivio, GIF o audio."
    ],
    [
      "Esporta fotogrammi e remux",
      "Scegli copia MKV, poster PNG, provini o sequenza PNG. Il taglio remux usa fotogrammi chiave."
    ],
    [
      "Filtri di conversione video",
      "Regola gamma, nitidezza o deinterlacciamento per la codifica normale."
    ],
    [
      "Codec e risoluzione video",
      "Scegli codec disponibile, risoluzione, FPS, qualità e velocità."
    ],
    [
      "Esporta sottotitoli",
      "Scegli incorporazione come traccia o impressa nell’immagine in un formato compatibile."
    ],
    [
      "Tracce audio video",
      "Scegli traccia, codec o rimozione dell’audio."
    ],
    [
      "Destinazione video",
      "Scegli cartella e verifica la dimensione stimata prima della conversione."
    ],
    [
      "Esportazione DSP nativa sperimentale",
      "Richiede adattatore compatibile; limiti di formato e durata."
    ],
    [
      "Coda conversione audio",
      "Verifica le impostazioni prima di avviare; annulla se necessario."
    ],
    [
      "Coda conversione video",
      "Controlla l’avanzamento e annulla dalla stessa scheda."
    ]
  ],
  "pt": [
    [
      "Conversão de áudio e vídeo",
      "Escolha formato, qualidade, destino e fila. Alguns formatos requerem FFmpeg."
    ],
    [
      "Formato e qualidade de áudio",
      "Escolha formato, taxa de bits ou profundidade, frequência de amostragem e canais."
    ],
    [
      "Converter faixas da lista",
      "Adicione faixas musicais à fila de conversão."
    ],
    [
      "Corte de áudio",
      "Defina início e fim do segmento."
    ],
    [
      "Normalizar e aplicar efeitos",
      "Escolha normalização ou efeitos para exportação; o original é preservado."
    ],
    [
      "Destino de áudio",
      "Escolha pasta e sufixo. Ficheiros existentes não são substituídos."
    ],
    [
      "Predefinições de vídeo",
      "Escolha uma predefinição de dispositivo, web, arquivo, GIF ou áudio."
    ],
    [
      "Exportação de fotogramas e remux",
      "Escolha cópia MKV, cartaz PNG, folha de contactos ou sequência PNG. O corte remux usa fotogramas-chave."
    ],
    [
      "Filtros de conversão de vídeo",
      "Ajuste gama, nitidez ou desentrelaçamento para codificação normal."
    ],
    [
      "Codec e resolução de vídeo",
      "Escolha codec disponível, resolução, FPS, qualidade e velocidade."
    ],
    [
      "Exportar legendas",
      "Escolha inclusão como faixa ou gravação na imagem num formato compatível."
    ],
    [
      "Faixas de áudio do vídeo",
      "Escolha faixa, codec ou remoção do áudio."
    ],
    [
      "Destino de vídeo",
      "Escolha pasta e verifique o tamanho estimado antes de converter."
    ],
    [
      "Exportação DSP nativa experimental",
      "Requer adaptador compatível; aplicam-se limites de formato e duração."
    ],
    [
      "Fila de conversão de áudio",
      "Verifique as definições antes de iniciar; cancele se necessário."
    ],
    [
      "Fila de conversão de vídeo",
      "Acompanhe o progresso e cancele no mesmo separador."
    ]
  ],
  "ru": [
    [
      "Конвертация аудио и видео",
      "Выберите формат, качество, папку назначения и очередь. Для некоторых форматов нужен FFmpeg."
    ],
    [
      "Формат и качество аудио",
      "Выберите формат, битрейт или разрядность, частоту дискретизации и каналы."
    ],
    [
      "Конвертация композиций плейлиста",
      "Добавьте композиции в очередь конвертации."
    ],
    [
      "Обрезка аудио",
      "Задайте начало и конец отрезка."
    ],
    [
      "Нормализация и эффекты",
      "Выберите нормализацию или эффекты для экспорта; оригинал сохраняется."
    ],
    [
      "Папка вывода аудио",
      "Выберите папку и суффикс имени. Существующие файлы не перезаписываются."
    ],
    [
      "Предустановки видео",
      "Выберите профиль устройства, веб, архива, GIF или аудио."
    ],
    [
      "Экспорт кадров и ремультиплексирование",
      "Выберите копирование потока MKV, постер PNG, лист кадров или последовательность PNG. Обрезка remux выполняется по ключевым кадрам."
    ],
    [
      "Фильтры конвертации видео",
      "Настройте гамму, резкость или деинтерлейсинг для обычного кодирования."
    ],
    [
      "Видеокодек и разрешение",
      "Выберите доступный кодек, разрешение, FPS, качество и скорость."
    ],
    [
      "Экспорт субтитров",
      "Выберите отдельную встроенную дорожку или наложение на изображение в совместимом формате."
    ],
    [
      "Звуковые дорожки видео",
      "Выберите дорожку, кодек или удаление звука."
    ],
    [
      "Папка вывода видео",
      "Выберите папку и проверьте оценку размера перед конвертацией."
    ],
    [
      "Экспериментальный нативный экспорт DSP",
      "Требуется совместимый адаптер; действуют ограничения формата и длительности."
    ],
    [
      "Очередь конвертации аудио",
      "Проверьте настройки перед запуском; при необходимости отмените."
    ],
    [
      "Очередь конвертации видео",
      "Следите за ходом и отменяйте задания в той же вкладке."
    ]
  ],
  "tr": [
    [
      "Ses ve video dönüştürme",
      "Biçim, kalite, hedef ve kuyruk seçin. Bazı biçimler FFmpeg gerektirir."
    ],
    [
      "Ses biçimi ve kalitesi",
      "Biçim, bit hızı veya bit derinliği, örnekleme hızı ve kanalları seçin."
    ],
    [
      "Çalma listesi parçalarını dönüştür",
      "Müzik parçalarını dönüştürme kuyruğuna ekleyin."
    ],
    [
      "Ses kırpma",
      "Bölümün başlangıcını ve sonunu ayarlayın."
    ],
    [
      "Normalizasyon ve efektler",
      "Dışa aktarma için normalizasyon veya efekt seçin; orijinal korunur."
    ],
    [
      "Ses çıktı konumu",
      "Klasör ve dosya adı son ekini seçin. Mevcut çıktılar üzerine yazılmaz."
    ],
    [
      "Video ön ayarları",
      "Cihaz, web, arşiv, GIF veya ses ön ayarı seçin."
    ],
    [
      "Kare dışa aktarma ve remux",
      "MKV akış kopyası, PNG poster, temas sayfası veya PNG dizisi seçin. Remux kırpma ana karelere dayanır."
    ],
    [
      "Video dönüştürme filtreleri",
      "Normal video kodlaması için gama, keskinlik veya tarama düzeltmesini ayarlayın."
    ],
    [
      "Video codec ve çözünürlük",
      "Kullanılabilir codec, çözünürlük, FPS, kalite ve hız seçin."
    ],
    [
      "Altyazıları dışa aktar",
      "Uyumlu biçimde altyazıyı parça olarak ekleme veya görüntüye gömme seçin."
    ],
    [
      "Video ses parçaları",
      "Ses parçası, codec veya sesi kaldırma seçin."
    ],
    [
      "Video çıktı konumu",
      "Klasör seçin ve dönüştürmeden önce tahmini boyutu inceleyin."
    ],
    [
      "Deneysel yerel DSP dışa aktarma",
      "Uyumlu adaptör gerektirir; biçim ve süre sınırları geçerlidir."
    ],
    [
      "Ses dönüştürme kuyruğu",
      "Başlatmadan önce ayarları inceleyin; gerekirse iptal edin."
    ],
    [
      "Video dönüştürme kuyruğu",
      "İlerlemeyi izleyin ve aynı sekmeden iptal edin."
    ]
  ],
  "pl": [
    [
      "Konwersja audio i wideo",
      "Wybierz format, jakość, miejsce docelowe i kolejkę. Niektóre formaty wymagają FFmpeg."
    ],
    [
      "Format i jakość audio",
      "Wybierz format, bitrate lub głębię bitową, częstotliwość próbkowania i kanały."
    ],
    [
      "Konwertuj utwory z listy",
      "Dodaj utwory do kolejki konwersji."
    ],
    [
      "Przycinanie audio",
      "Ustaw początek i koniec fragmentu."
    ],
    [
      "Normalizacja i efekty",
      "Wybierz normalizację lub efekty do eksportu; oryginał pozostaje bez zmian."
    ],
    [
      "Miejsce zapisu audio",
      "Wybierz folder i przyrostek nazwy. Istniejące pliki nie są nadpisywane."
    ],
    [
      "Ustawienia wstępne wideo",
      "Wybierz profil urządzenia, sieci, archiwum, GIF lub audio."
    ],
    [
      "Eksport klatek i remux",
      "Wybierz kopiowanie strumienia MKV, plakat PNG, arkusz kontaktowy lub sekwencję PNG. Cięcie remux opiera się na klatkach kluczowych."
    ],
    [
      "Filtry konwersji wideo",
      "Dostosuj gammę, ostrość lub usuwanie przeplotu dla zwykłego kodowania."
    ],
    [
      "Kodek i rozdzielczość wideo",
      "Wybierz dostępny kodek, rozdzielczość, FPS, jakość i szybkość."
    ],
    [
      "Eksport napisów",
      "Wybierz osadzenie jako ścieżki lub wtopienie w obraz w zgodnym formacie."
    ],
    [
      "Ścieżki audio wideo",
      "Wybierz ścieżkę audio, kodek lub usunięcie dźwięku."
    ],
    [
      "Miejsce zapisu wideo",
      "Wybierz folder i sprawdź szacowany rozmiar przed konwersją."
    ],
    [
      "Eksperymentalny natywny eksport DSP",
      "Wymaga zgodnego adaptera; obowiązują limity formatu i czasu."
    ],
    [
      "Kolejka konwersji audio",
      "Sprawdź ustawienia przed rozpoczęciem; anuluj w razie potrzeby."
    ],
    [
      "Kolejka konwersji wideo",
      "Monitoruj postęp i anuluj w tej samej karcie."
    ]
  ],
  "nl": [
    [
      "Audio- en videoconversie",
      "Kies formaat, kwaliteit, bestemming en wachtrij. Sommige formaten vereisen FFmpeg."
    ],
    [
      "Audioformaat en kwaliteit",
      "Kies formaat, bitrate of bitdiepte, samplefrequentie en kanalen."
    ],
    [
      "Afspeellijsttracks converteren",
      "Voeg muzieknummers toe aan de conversiewachtrij."
    ],
    [
      "Audio bijsnijden",
      "Stel begin en einde van het segment in."
    ],
    [
      "Normaliseren en effecten toepassen",
      "Kies normalisatie of effecten voor export; het origineel blijft behouden."
    ],
    [
      "Audio-uitvoerlocatie",
      "Kies map en achtervoegsel. Bestaande bestanden worden niet overschreven."
    ],
    [
      "Videovoorinstellingen",
      "Kies een apparaat-, web-, archief-, GIF- of audioprofiel."
    ],
    [
      "Frames exporteren en remux",
      "Kies MKV-streamkopie, PNG-poster, contactblad of PNG-reeks. Remux-knippen gebruikt sleutelframes."
    ],
    [
      "Videoconversiefilters",
      "Pas gamma, verscherping of de-interlacing aan voor normale videocodering."
    ],
    [
      "Videocodec en resolutie",
      "Kies beschikbare codec, resolutie, FPS, kwaliteit en snelheid."
    ],
    [
      "Ondertitels exporteren",
      "Kies insluiten als spoor of inbranden in een compatibel formaat."
    ],
    [
      "Audio bij video",
      "Kies audiotrack, codec of verwijderen van geluid."
    ],
    [
      "Video-uitvoerlocatie",
      "Kies een map en controleer geschatte grootte vóór conversie."
    ],
    [
      "Experimentele native DSP-export",
      "Vereist compatibele adapter; formaat- en duurlimieten gelden."
    ],
    [
      "Audioconversiewachtrij",
      "Controleer instellingen vóór start; annuleer indien nodig."
    ],
    [
      "Videoconversiewachtrij",
      "Volg de voortgang en annuleer vanuit hetzelfde tabblad."
    ]
  ],
  "sv": [
    [
      "Ljud- och videokonvertering",
      "Välj format, kvalitet, mål och kö. Vissa format kräver FFmpeg."
    ],
    [
      "Ljudformat och kvalitet",
      "Välj format, bithastighet eller bitdjup, samplingsfrekvens och kanaler."
    ],
    [
      "Konvertera låtar i spellistan",
      "Lägg till musikspår i konverteringskön."
    ],
    [
      "Trimma ljud",
      "Ange början och slutet av segmentet."
    ],
    [
      "Normalisera och använd effekter",
      "Välj normalisering eller effekter för export; originalet bevaras."
    ],
    [
      "Ljudets målplats",
      "Välj mapp och filnamnssuffix. Befintliga filer skrivs inte över."
    ],
    [
      "Videoförinställningar",
      "Välj förinställning för enhet, webb, arkiv, GIF eller ljud."
    ],
    [
      "Bildruteexport och remux",
      "Välj MKV-strömkopia, PNG-affisch, kontaktkarta eller PNG-sekvens. Remux-klippning använder nyckelbildrutor."
    ],
    [
      "Videokonverteringsfilter",
      "Justera gamma, skärpa eller avflätning för vanlig videokodning."
    ],
    [
      "Videocodec och upplösning",
      "Välj tillgänglig codec, upplösning, FPS, kvalitet och hastighet."
    ],
    [
      "Exportera undertexter",
      "Välj inbäddning som spår eller inbränning i kompatibelt format."
    ],
    [
      "Videons ljudspår",
      "Välj ljudspår, codec eller borttagning av ljud."
    ],
    [
      "Videons målplats",
      "Välj mapp och kontrollera uppskattad storlek före konvertering."
    ],
    [
      "Experimentell inbyggd DSP-export",
      "Kräver kompatibel adapter; format- och tidsgränser gäller."
    ],
    [
      "Ljudkonverteringskö",
      "Granska inställningar före start; avbryt vid behov."
    ],
    [
      "Videokonverteringskö",
      "Följ förloppet och avbryt från samma flik."
    ]
  ],
  "da": [
    [
      "Lyd- og videokonvertering",
      "Vælg format, kvalitet, destination og kø. Nogle formater kræver FFmpeg."
    ],
    [
      "Lydformat og kvalitet",
      "Vælg format, bithastighed eller bitdybde, samplingsfrekvens og kanaler."
    ],
    [
      "Konvertér numre fra afspilningslisten",
      "Tilføj musiknumre til konverteringskøen."
    ],
    [
      "Beskær lyd",
      "Angiv start og slut på segmentet."
    ],
    [
      "Normalisér og anvend effekter",
      "Vælg normalisering eller effekter til eksport; originalen bevares."
    ],
    [
      "Lydens outputplacering",
      "Vælg mappe og filnavnssuffiks. Eksisterende filer overskrives ikke."
    ],
    [
      "Videoforudindstillinger",
      "Vælg profil til enhed, web, arkiv, GIF eller lyd."
    ],
    [
      "Eksport af billeder og remux",
      "Vælg MKV-strømkopi, PNG-plakat, kontaktark eller PNG-sekvens. Remux-klipning bruger nøglebilleder."
    ],
    [
      "Videokonverteringsfiltre",
      "Justér gamma, skarphed eller deinterlacing til normal videokodning."
    ],
    [
      "Videocodec og opløsning",
      "Vælg tilgængelig codec, opløsning, FPS, kvalitet og hastighed."
    ],
    [
      "Eksportér undertekster",
      "Vælg indlejring som spor eller indbrænding i et kompatibelt format."
    ],
    [
      "Videolydspor",
      "Vælg lydspor, codec eller fjernelse af lyd."
    ],
    [
      "Videoens outputplacering",
      "Vælg mappe og kontrollér anslået størrelse før konvertering."
    ],
    [
      "Eksperimentel indbygget DSP-eksport",
      "Kræver kompatibel adapter; format- og tidsgrænser gælder."
    ],
    [
      "Lydkonverteringskø",
      "Gennemgå indstillinger før start; annullér ved behov."
    ],
    [
      "Videokonverteringskø",
      "Følg fremdriften og annullér fra samme fane."
    ]
  ],
  "no": [
    [
      "Lyd- og videokonvertering",
      "Velg format, kvalitet, mål og kø. Noen formater krever FFmpeg."
    ],
    [
      "Lydformat og kvalitet",
      "Velg format, bithastighet eller bitdybde, samplingsfrekvens og kanaler."
    ],
    [
      "Konverter spor fra spillelisten",
      "Legg musikkspor til konverteringskøen."
    ],
    [
      "Klipp lyd",
      "Angi start og slutt på segmentet."
    ],
    [
      "Normaliser og bruk effekter",
      "Velg normalisering eller effekter for eksport; originalen bevares."
    ],
    [
      "Lydens målplassering",
      "Velg mappe og filnavnsuffiks. Eksisterende filer overskrives ikke."
    ],
    [
      "Videoforhåndsinnstillinger",
      "Velg profil for enhet, nett, arkiv, GIF eller lyd."
    ],
    [
      "Bildeeksport og remux",
      "Velg MKV-strømkopi, PNG-plakat, kontaktark eller PNG-sekvens. Remux-klipping bruker nøkkelbilder."
    ],
    [
      "Videokonverteringsfiltre",
      "Juster gamma, skarphet eller deinterlacing for vanlig videokoding."
    ],
    [
      "Videokodek og oppløsning",
      "Velg tilgjengelig kodek, oppløsning, FPS, kvalitet og hastighet."
    ],
    [
      "Eksporter undertekster",
      "Velg innebygging som spor eller innbrenning i kompatibelt format."
    ],
    [
      "Videoens lydspor",
      "Velg lydspor, kodek eller fjerning av lyd."
    ],
    [
      "Videoens målplassering",
      "Velg mappe og sjekk estimert størrelse før konvertering."
    ],
    [
      "Eksperimentell innebygd DSP-eksport",
      "Krever kompatibel adapter; format- og tidsgrenser gjelder."
    ],
    [
      "Lydkonverteringskø",
      "Kontroller innstillinger før start; avbryt ved behov."
    ],
    [
      "Videokonverteringskø",
      "Følg fremdriften og avbryt fra samme fane."
    ]
  ],
  "fi": [
    [
      "Äänen ja videon muunnos",
      "Valitse muoto, laatu, kohde ja jono. Jotkin muodot vaativat FFmpeg:n."
    ],
    [
      "Äänimuoto ja laatu",
      "Valitse muoto, bittinopeus tai bittisyvyys, näytteenottotaajuus ja kanavat."
    ],
    [
      "Muunna soittolistan kappaleet",
      "Lisää musiikkikappaleet muunnosjonoon."
    ],
    [
      "Äänen leikkaus",
      "Aseta jakson alku ja loppu."
    ],
    [
      "Normalisointi ja tehosteet",
      "Valitse vientiin normalisointi tai tehosteet; alkuperäinen säilyy."
    ],
    [
      "Äänen tallennuskohde",
      "Valitse kansio ja tiedostonimen jälkiliite. Olemassa olevia tiedostoja ei korvata."
    ],
    [
      "Videon esiasetukset",
      "Valitse laite-, verkko-, arkisto-, GIF- tai ääniprofiili."
    ],
    [
      "Ruutujen vienti ja remux",
      "Valitse MKV-virtakopio, PNG-juliste, kontaktivedos tai PNG-sarja. Remux-leikkaus käyttää avainruutuja."
    ],
    [
      "Videomuunnoksen suodattimet",
      "Säädä gammaa, terävöitystä tai lomituksen poistoa tavallisessa videokoodauksessa."
    ],
    [
      "Videokoodekki ja tarkkuus",
      "Valitse saatavilla oleva koodekki, tarkkuus, FPS, laatu ja nopeus."
    ],
    [
      "Vie tekstitykset",
      "Valitse upotus raitana tai poltto kuvaan yhteensopivassa muodossa."
    ],
    [
      "Videon ääniraidat",
      "Valitse ääniraita, koodekki tai äänen poisto."
    ],
    [
      "Videon tallennuskohde",
      "Valitse kansio ja tarkista arvioitu koko ennen muunnosta."
    ],
    [
      "Kokeellinen natiivi DSP-vienti",
      "Vaatii yhteensopivan sovittimen; muoto- ja kestorajoitukset pätevät."
    ],
    [
      "Äänen muunnosjono",
      "Tarkista asetukset ennen aloittamista; peruuta tarvittaessa."
    ],
    [
      "Videon muunnosjono",
      "Seuraa etenemistä ja peruuta samalta välilehdeltä."
    ]
  ],
  "cs": [
    [
      "Konverze zvuku a videa",
      "Vyberte formát, kvalitu, cíl a frontu. Některé formáty vyžadují FFmpeg."
    ],
    [
      "Formát a kvalita zvuku",
      "Vyberte formát, datový tok nebo bitovou hloubku, vzorkovací frekvenci a kanály."
    ],
    [
      "Konvertovat skladby ze seznamu",
      "Přidejte skladby do fronty konverze."
    ],
    [
      "Střih zvuku",
      "Nastavte začátek a konec úseku."
    ],
    [
      "Normalizace a efekty",
      "Vyberte normalizaci nebo efekty pro export; originál zůstává zachován."
    ],
    [
      "Cílové umístění zvuku",
      "Vyberte složku a příponu názvu. Existující soubory se nepřepisují."
    ],
    [
      "Předvolby videa",
      "Vyberte profil zařízení, webu, archivu, GIF nebo zvuku."
    ],
    [
      "Export snímků a remux",
      "Vyberte kopii toku MKV, plakát PNG, kontaktní arch nebo sekvenci PNG. Střih remux používá klíčové snímky."
    ],
    [
      "Filtry konverze videa",
      "Upravte gamu, ostrost nebo odstranění prokládání pro běžné kódování videa."
    ],
    [
      "Kodek a rozlišení videa",
      "Vyberte dostupný kodek, rozlišení, FPS, kvalitu a rychlost."
    ],
    [
      "Export titulků",
      "Vyberte vložení jako stopu nebo vypálení do obrazu v kompatibilním formátu."
    ],
    [
      "Zvukové stopy videa",
      "Vyberte zvukovou stopu, kodek nebo odstranění zvuku."
    ],
    [
      "Cílové umístění videa",
      "Vyberte složku a zkontrolujte odhad velikosti před konverzí."
    ],
    [
      "Experimentální nativní export DSP",
      "Vyžaduje kompatibilní adaptér; platí omezení formátu a délky."
    ],
    [
      "Fronta konverze zvuku",
      "Zkontrolujte nastavení před spuštěním; podle potřeby zrušte."
    ],
    [
      "Fronta konverze videa",
      "Sledujte průběh a rušte úlohy ze stejné karty."
    ]
  ],
  "sk": [
    [
      "Konverzia zvuku a videa",
      "Vyberte formát, kvalitu, cieľ a front. Niektoré formáty vyžadujú FFmpeg."
    ],
    [
      "Formát a kvalita zvuku",
      "Vyberte formát, dátový tok alebo bitovú hĺbku, vzorkovaciu frekvenciu a kanály."
    ],
    [
      "Konvertovať skladby zo zoznamu",
      "Pridajte skladby do frontu konverzie."
    ],
    [
      "Strih zvuku",
      "Nastavte začiatok a koniec úseku."
    ],
    [
      "Normalizácia a efekty",
      "Vyberte normalizáciu alebo efekty na export; originál zostáva zachovaný."
    ],
    [
      "Cieľové umiestnenie zvuku",
      "Vyberte priečinok a príponu názvu. Existujúce súbory sa neprepisujú."
    ],
    [
      "Predvoľby videa",
      "Vyberte profil zariadenia, webu, archívu, GIF alebo zvuku."
    ],
    [
      "Export snímok a remux",
      "Vyberte kópiu toku MKV, plagát PNG, kontaktný hárok alebo sekvenciu PNG. Strih remux používa kľúčové snímky."
    ],
    [
      "Filtre konverzie videa",
      "Upravte gamu, ostrosť alebo odstránenie prekladania pre bežné kódovanie."
    ],
    [
      "Kodek a rozlíšenie videa",
      "Vyberte dostupný kodek, rozlíšenie, FPS, kvalitu a rýchlosť."
    ],
    [
      "Export titulkov",
      "Vyberte vloženie ako stopu alebo vypálenie do obrazu v kompatibilnom formáte."
    ],
    [
      "Zvukové stopy videa",
      "Vyberte zvukovú stopu, kodek alebo odstránenie zvuku."
    ],
    [
      "Cieľové umiestnenie videa",
      "Vyberte priečinok a skontrolujte odhad veľkosti pred konverziou."
    ],
    [
      "Experimentálny natívny export DSP",
      "Vyžaduje kompatibilný adaptér; platia obmedzenia formátu a dĺžky."
    ],
    [
      "Front konverzie zvuku",
      "Skontrolujte nastavenia pred spustením; podľa potreby zrušte."
    ],
    [
      "Front konverzie videa",
      "Sledujte priebeh a rušte úlohy z rovnakej karty."
    ]
  ],
  "hu": [
    [
      "Hang- és videókonvertálás",
      "Válasszon formátumot, minőséget, célt és várólistát. Egyes formátumokhoz FFmpeg kell."
    ],
    [
      "Hangformátum és minőség",
      "Válasszon formátumot, bitrátát vagy bitmélységet, mintavételi frekvenciát és csatornákat."
    ],
    [
      "Lejátszási lista számainak konvertálása",
      "Adja hozzá a zeneszámokat a konvertálási várólistához."
    ],
    [
      "Hangvágás",
      "Állítsa be a szakasz elejét és végét."
    ],
    [
      "Normalizálás és effektek",
      "Válasszon normalizálást vagy effekteket az exporthoz; az eredeti megmarad."
    ],
    [
      "Hangkimenet helye",
      "Válasszon mappát és fájlnév-utótagot. A meglévő fájlokat nem írja felül."
    ],
    [
      "Videó-előbeállítások",
      "Válasszon eszköz-, web-, archívum-, GIF- vagy hangprofilt."
    ],
    [
      "Képkockaexport és remux",
      "Válasszon MKV-adatfolyam-másolást, PNG-posztert, kontaktlapot vagy PNG-sorozatot. A remux-vágás kulcsképkockák alapján történik."
    ],
    [
      "Videókonvertálási szűrők",
      "Állítsa be a gammát, élesítést vagy váltottsorosság megszüntetését normál videókódoláshoz."
    ],
    [
      "Videókodek és felbontás",
      "Válasszon elérhető kodeket, felbontást, FPS-t, minőséget és sebességet."
    ],
    [
      "Feliratok exportálása",
      "Válasszon beágyazott sávot vagy képbe égetést kompatibilis formátumban."
    ],
    [
      "Videó hangsávjai",
      "Válasszon hangsávot, kodeket vagy hangtörlést."
    ],
    [
      "Videókimenet helye",
      "Válasszon mappát és ellenőrizze a becsült méretet a konvertálás előtt."
    ],
    [
      "Kísérleti natív DSP-export",
      "Kompatibilis adapter kell; formátum- és időtartamkorlátok érvényesek."
    ],
    [
      "Hangkonvertálási várólista",
      "Ellenőrizze a beállításokat indítás előtt; szükség esetén szakítsa meg."
    ],
    [
      "Videókonvertálási várólista",
      "Kövesse a folyamatot és szakítsa meg ugyanazon a lapon."
    ]
  ],
  "ro": [
    [
      "Conversie audio și video",
      "Alegeți formatul, calitatea, destinația și coada. Unele formate necesită FFmpeg."
    ],
    [
      "Format și calitate audio",
      "Alegeți format, rată de biți sau adâncime, frecvență de eșantionare și canale."
    ],
    [
      "Convertește piesele listei",
      "Adăugați piesele muzicale în coada de conversie."
    ],
    [
      "Decupare audio",
      "Stabiliți începutul și sfârșitul segmentului."
    ],
    [
      "Normalizare și efecte",
      "Alegeți normalizare sau efecte pentru export; originalul este păstrat."
    ],
    [
      "Locație ieșire audio",
      "Alegeți dosarul și sufixul numelui. Fișierele existente nu sunt suprascrise."
    ],
    [
      "Presetări video",
      "Alegeți un profil pentru dispozitiv, web, arhivă, GIF sau audio."
    ],
    [
      "Export de cadre și remux",
      "Alegeți copiere flux MKV, poster PNG, foaie de contact sau secvență PNG. Tăierea remux folosește cadre-cheie."
    ],
    [
      "Filtre de conversie video",
      "Reglați gama, claritatea sau dezîntrețeserea pentru codare video normală."
    ],
    [
      "Codec și rezoluție video",
      "Alegeți codec disponibil, rezoluție, FPS, calitate și viteză."
    ],
    [
      "Exportă subtitrări",
      "Alegeți includere ca pistă sau imprimare pe imagine într-un format compatibil."
    ],
    [
      "Piste audio video",
      "Alegeți pista audio, codecul sau eliminarea sunetului."
    ],
    [
      "Locație ieșire video",
      "Alegeți dosarul și verificați dimensiunea estimată înainte de conversie."
    ],
    [
      "Export DSP nativ experimental",
      "Necesită adaptor compatibil; se aplică limite de format și durată."
    ],
    [
      "Coadă conversie audio",
      "Verificați setările înainte de pornire; anulați la nevoie."
    ],
    [
      "Coadă conversie video",
      "Urmăriți progresul și anulați din aceeași filă."
    ]
  ],
  "uk": [
    [
      "Перетворення аудіо й відео",
      "Виберіть формат, якість, призначення й чергу. Деякі формати потребують FFmpeg."
    ],
    [
      "Формат і якість аудіо",
      "Виберіть формат, бітрейт або бітову глибину, частоту дискретизації та канали."
    ],
    [
      "Перетворити композиції зі списку",
      "Додайте музичні композиції до черги перетворення."
    ],
    [
      "Обрізання аудіо",
      "Задайте початок і кінець відрізка."
    ],
    [
      "Нормалізація та ефекти",
      "Виберіть нормалізацію чи ефекти для експорту; оригінал зберігається."
    ],
    [
      "Місце виводу аудіо",
      "Виберіть папку й суфікс назви. Наявні файли не перезаписуються."
    ],
    [
      "Передустановки відео",
      "Виберіть профіль пристрою, веб, архіву, GIF або аудіо."
    ],
    [
      "Експорт кадрів і remux",
      "Виберіть копію потоку MKV, постер PNG, контактний аркуш або послідовність PNG. Обрізання remux виконується за ключовими кадрами."
    ],
    [
      "Фільтри перетворення відео",
      "Налаштуйте гаму, різкість або усунення черезрядковості для звичайного кодування."
    ],
    [
      "Відеокодек і роздільна здатність",
      "Виберіть доступний кодек, роздільну здатність, FPS, якість і швидкість."
    ],
    [
      "Експорт субтитрів",
      "Виберіть вбудовування доріжкою або накладання на зображення в сумісному форматі."
    ],
    [
      "Звукові доріжки відео",
      "Виберіть аудіодоріжку, кодек або видалення звуку."
    ],
    [
      "Місце виводу відео",
      "Виберіть папку й перевірте оцінений розмір перед перетворенням."
    ],
    [
      "Експериментальний нативний експорт DSP",
      "Потрібен сумісний адаптер; діють обмеження формату й тривалості."
    ],
    [
      "Черга перетворення аудіо",
      "Перевірте налаштування перед запуском; за потреби скасуйте."
    ],
    [
      "Черга перетворення відео",
      "Слідкуйте за перебігом і скасовуйте з тієї самої вкладки."
    ]
  ]
};
// R5: online metadata and conversion guide, preserve authorized access and format limits.
const converterOnlineGuideIds=["vidOnlineAnalyze","vidOnlineDownload","vidYoutubePreview","vidSpotifyPreview","vidOtherPreview","vidYoutubeMatch","vidYoutubeQueue","vidYoutubeCancel","vidSourceMetadata","vidUseOnlineTags","vidCoverPick","conversionCenterTitle"];
const converterOnlineGuideLocales={
  "fr": [
    [
      "Identification de média en ligne",
      "Identifiez localement URL et liste de lecture, sans téléchargement."
    ],
    [
      "Téléchargement direct HTTPS",
      "Fichier direct autorisé uniquement ; confirmez et choisissez un dossier. La conversion ne démarre pas automatiquement."
    ],
    [
      "Aperçu des métadonnées YouTube",
      "Métadonnées publiques et listes avec clé API temporaire ; aucune extraction de média."
    ],
    [
      "Aperçu des métadonnées Spotify",
      "Jeton temporaire et accès autorisé ; aucun téléchargement audio protégé."
    ],
    [
      "Aperçu Vimeo, Dailymotion, SoundCloud",
      "Métadonnées publiques ; collections SoundCloud résumées uniquement."
    ],
    [
      "Associer un fichier local",
      "Associez un élément sélectionné à un fichier local que vous êtes autorisé à utiliser."
    ],
    [
      "Mettre en file les fichiers associés",
      "Ajoutez les fichiers associés dans l’ordre de la liste sans démarrer la conversion."
    ],
    [
      "Annuler l’aperçu en ligne",
      "Annule la récupération des métadonnées, pas les conversions indépendantes."
    ],
    [
      "Exporter métadonnées et chapitres",
      "Conservez la copie des tags par défaut ou désactivez-la pour audio/vidéo/MKV. Ce n’est pas une anonymisation."
    ],
    [
      "Appliquer les tags audio associés",
      "Lors de l’extraction audio, écrivez si souhaité titre et artiste/album disponibles uniquement dans la nouvelle sortie. Vérifiez la correspondance."
    ],
    [
      "Pochette du nouveau fichier audio",
      "Choisissez JPEG/PNG local pour MP3/FLAC/M4A/Opus. Par lot, individuellement ou aucune par élément, uniquement si pochette absente. Opus jusqu’à 40 Kio ; structure M4A compatible seulement."
    ],
    [
      "Centre de conversion",
      "État combiné des deux files existantes sans lancer de tâche."
    ]
  ],
  "de": [
    [
      "Onlinemedien identifizieren",
      "Identifizieren Sie URL und Wiedergabeliste lokal, ohne Downloads."
    ],
    [
      "Direkter HTTPS-Mediendownload",
      "Nur autorisierte direkte Datei; bestätigen und Ordner wählen. Konvertierung startet nicht automatisch."
    ],
    [
      "YouTube-Metadatenvorschau",
      "Öffentliche Metadaten und Listen mit temporärem API-Schlüssel; keine Medienextraktion."
    ],
    [
      "Spotify-Metadatenvorschau",
      "Temporärer Zugriffstoken und erlaubter Zugriff; kein Download geschützter Audiodaten."
    ],
    [
      "Vorschau Vimeo, Dailymotion, SoundCloud",
      "Öffentliche Metadaten; SoundCloud-Sammlungen nur als Zusammenfassung."
    ],
    [
      "Lokale Datei zuordnen",
      "Ordnen Sie einem ausgewählten Eintrag eine lokale Datei zu, die Sie verwenden dürfen."
    ],
    [
      "Zugeordnete Dateien einreihen",
      "Fügen Sie zugeordnete Dateien in Listenreihenfolge ein, ohne Konvertierung zu starten."
    ],
    [
      "Onlinevorschau abbrechen",
      "Bricht den Metadatenabruf ab, nicht unabhängige Konvertierungsaufträge."
    ],
    [
      "Metadaten und Kapitel exportieren",
      "Standardmäßiges Tag-Kopieren beibehalten oder für Audio/Video/MKV deaktivieren. Keine Anonymisierung."
    ],
    [
      "Zugeordnete Audio-Tags anwenden",
      "Bei Audioextraktion optional Titel und verfügbare Interpret-/Albumdaten nur in die neue Ausgabe schreiben. Zuordnung prüfen."
    ],
    [
      "Cover für neue Audioausgabe",
      "Lokales JPEG/PNG für MP3/FLAC/M4A/Opus wählen. Stapelweise, einzeln oder keines je Eintrag, nur bei fehlendem Cover. Opus bis 40 KiB; nur unterstützte M4A-Struktur."
    ],
    [
      "Konvertierungszentrum",
      "Gemeinsamer Status beider vorhandener Warteschlangen, ohne Aufträge zu starten."
    ]
  ],
  "es": [
    [
      "Identificación de medios en línea",
      "Identifica URL y lista localmente, sin descargas."
    ],
    [
      "Descarga directa HTTPS",
      "Solo archivo directo autorizado; confirma y elige una carpeta. La conversión no se inicia automáticamente."
    ],
    [
      "Vista previa de metadatos de YouTube",
      "Metadatos públicos y listas con clave API temporal; sin extracción de medios."
    ],
    [
      "Vista previa de metadatos de Spotify",
      "Token temporal y acceso permitido; sin descarga de audio protegido."
    ],
    [
      "Vista previa de Vimeo, Dailymotion y SoundCloud",
      "Metadatos públicos; colecciones de SoundCloud solo resumidas."
    ],
    [
      "Asociar un archivo local",
      "Asocia un elemento seleccionado a un archivo local que tengas autorización para usar."
    ],
    [
      "Poner en cola archivos asociados",
      "Añade archivos asociados en orden de lista sin iniciar la conversión."
    ],
    [
      "Cancelar vista previa en línea",
      "Cancela la obtención de metadatos, no conversiones independientes."
    ],
    [
      "Exportar metadatos y capítulos",
      "Mantén la copia predeterminada de etiquetas o desactívala para audio/vídeo/MKV. No es anonimización."
    ],
    [
      "Aplicar etiquetas de audio asociadas",
      "Al extraer audio, escribe opcionalmente título y artista/álbum disponibles solo en la nueva salida. Revisa la coincidencia."
    ],
    [
      "Portada para nueva salida de audio",
      "Elige JPEG/PNG local para MP3/FLAC/M4A/Opus. Por lotes, individual o ninguna por elemento, solo si falta portada. Opus hasta 40 KiB; solo estructura M4A compatible."
    ],
    [
      "Centro de conversión",
      "Estado combinado de las dos colas existentes sin iniciar tareas."
    ]
  ],
  "it": [
    [
      "Identificazione media online",
      "Identifica URL e playlist localmente, senza download."
    ],
    [
      "Download diretto HTTPS",
      "Solo file diretto autorizzato; conferma e scegli una cartella. La conversione non parte automaticamente."
    ],
    [
      "Anteprima metadata YouTube",
      "Metadata pubblici e playlist con chiave API temporanea; nessuna estrazione multimediale."
    ],
    [
      "Anteprima metadata Spotify",
      "Token temporaneo e accesso consentito; nessun download di audio protetto."
    ],
    [
      "Anteprima Vimeo, Dailymotion, SoundCloud",
      "Metadata pubblici; raccolte SoundCloud solo in forma riassuntiva."
    ],
    [
      "Associa file locale",
      "Associa un elemento selezionato a un file locale che sei autorizzato a usare."
    ],
    [
      "Accoda file associati",
      "Accoda i file associati nell’ordine della playlist senza avviare la conversione."
    ],
    [
      "Annulla anteprima online",
      "Annulla il recupero dei metadata, non le conversioni indipendenti."
    ],
    [
      "Esporta metadata e capitoli",
      "Mantieni la copia predefinita dei tag o disattivala per audio/video/MKV. Non è anonimizzazione."
    ],
    [
      "Applica tag audio associati",
      "Nell’estrazione audio, scrivi facoltativamente titolo e artista/album disponibili solo nel nuovo output. Verifica l’associazione."
    ],
    [
      "Copertina del nuovo output audio",
      "Scegli JPEG/PNG locale per MP3/FLAC/M4A/Opus. In serie, singolo o nessuno per elemento, solo copertine mancanti. Opus fino a 40 KiB; solo struttura M4A supportata."
    ],
    [
      "Centro conversioni",
      "Stato combinato delle due code esistenti senza avviare attività."
    ]
  ],
  "pt": [
    [
      "Identificação de media online",
      "Identifique URL e lista localmente, sem descarregamentos."
    ],
    [
      "Descarregamento direto HTTPS",
      "Apenas ficheiro direto autorizado; confirme e escolha pasta. A conversão não inicia automaticamente."
    ],
    [
      "Pré-visualização de metadados YouTube",
      "Metadados públicos e listas com chave API temporária; sem extração de media."
    ],
    [
      "Pré-visualização de metadados Spotify",
      "Token temporário e acesso permitido; sem descarregamento de áudio protegido."
    ],
    [
      "Pré-visualização Vimeo, Dailymotion, SoundCloud",
      "Metadados públicos; coleções SoundCloud apenas resumidas."
    ],
    [
      "Associar ficheiro local",
      "Associe um elemento selecionado a um ficheiro local que tenha autorização para usar."
    ],
    [
      "Colocar ficheiros associados na fila",
      "Adicione ficheiros associados pela ordem da lista sem iniciar conversão."
    ],
    [
      "Cancelar pré-visualização online",
      "Cancela a obtenção de metadados, não conversões independentes."
    ],
    [
      "Exportar metadados e capítulos",
      "Mantenha a cópia predefinida de etiquetas ou desative-a para áudio/vídeo/MKV. Não é anonimização."
    ],
    [
      "Aplicar etiquetas de áudio associadas",
      "Na extração de áudio, escreva opcionalmente título e artista/álbum disponíveis apenas no novo resultado. Reveja a associação."
    ],
    [
      "Capa para novo resultado de áudio",
      "Escolha JPEG/PNG local para MP3/FLAC/M4A/Opus. Em lote, individual ou nenhuma por elemento, só capas em falta. Opus até 40 KiB; apenas estrutura M4A suportada."
    ],
    [
      "Centro de conversão",
      "Estado combinado das duas filas existentes sem iniciar tarefas."
    ]
  ],
  "ru": [
    [
      "Определение онлайн-медиа",
      "Определяйте URL и плейлист локально, без загрузок."
    ],
    [
      "Прямая загрузка HTTPS",
      "Только разрешённый прямой файл; подтвердите и выберите папку. Конвертация не запускается автоматически."
    ],
    [
      "Предпросмотр метаданных YouTube",
      "Общедоступные метаданные и списки с временным API-ключом; без извлечения медиа."
    ],
    [
      "Предпросмотр метаданных Spotify",
      "Временный токен и разрешённый доступ; без загрузки защищённого аудио."
    ],
    [
      "Предпросмотр Vimeo, Dailymotion, SoundCloud",
      "Общедоступные метаданные; коллекции SoundCloud только в виде сводки."
    ],
    [
      "Сопоставить локальный файл",
      "Сопоставьте выбранный элемент с локальным файлом, который вам разрешено использовать."
    ],
    [
      "Поставить сопоставленные файлы в очередь",
      "Добавьте файлы в порядке плейлиста без запуска конвертации."
    ],
    [
      "Отменить онлайн-предпросмотр",
      "Отменяет получение метаданных, а не независимые задания конвертации."
    ],
    [
      "Экспорт метаданных и глав",
      "Сохраните копирование тегов по умолчанию или отключите для аудио/видео/MKV. Это не анонимизация."
    ],
    [
      "Применить сопоставленные аудиотеги",
      "При извлечении аудио по желанию запишите название и доступные данные исполнителя/альбома только в новый файл. Проверьте соответствие."
    ],
    [
      "Обложка нового аудиофайла",
      "Выберите локальный JPEG/PNG для MP3/FLAC/M4A/Opus. Пакетно, отдельно или без обложки для элемента, только если она отсутствует. Opus до 40 КиБ; только поддерживаемая структура M4A."
    ],
    [
      "Центр конвертации",
      "Общий статус двух существующих очередей без запуска заданий."
    ]
  ],
  "tr": [
    [
      "Çevrimiçi medya tanımlama",
      "URL ve listeyi indirme yapmadan yerel olarak tanımlayın."
    ],
    [
      "Doğrudan HTTPS medya indirme",
      "Yalnızca izinli doğrudan dosya; onaylayın ve klasör seçin. Dönüştürme otomatik başlamaz."
    ],
    [
      "YouTube meta veri önizlemesi",
      "Geçici API anahtarıyla herkese açık meta veriler ve listeler; medya çıkarma yok."
    ],
    [
      "Spotify meta veri önizlemesi",
      "Geçici erişim belirteci ve izinli erişim; korumalı ses indirme yok."
    ],
    [
      "Vimeo, Dailymotion, SoundCloud önizleme",
      "Herkese açık meta veriler; SoundCloud koleksiyonları yalnızca özet."
    ],
    [
      "Yerel dosya eşleştir",
      "Seçilen öğeyi kullanma izniniz olan yerel dosyayla eşleştirin."
    ],
    [
      "Eşleşen dosyaları kuyruğa ekle",
      "Eşleşen dosyaları liste sırasıyla ekleyin; dönüştürmeyi başlatmayın."
    ],
    [
      "Çevrimiçi önizlemeyi iptal et",
      "Meta veri alımını iptal eder, bağımsız dönüştürme işlerini değil."
    ],
    [
      "Meta veri ve bölümleri dışa aktar",
      "Varsayılan etiket kopyalamayı koruyun veya ses/video/MKV için kapatın. Anonimleştirme değildir."
    ],
    [
      "Eşleşen ses etiketlerini uygula",
      "Ses çıkarırken başlık ve varsa sanatçı/albüm bilgilerini isteğe bağlı yalnızca yeni çıktıya yazın. Eşleşmeyi inceleyin."
    ],
    [
      "Yeni ses çıktısı kapağı",
      "MP3/FLAC/M4A/Opus için yerel JPEG/PNG seçin. Toplu, ayrı veya öğe başına yok; yalnızca eksik kapak. Opus en fazla 40 KiB; yalnızca desteklenen M4A yapısı."
    ],
    [
      "Dönüştürme merkezi",
      "İş başlatmadan mevcut iki kuyruğun birleşik durumu."
    ]
  ],
  "pl": [
    [
      "Identyfikacja multimediów online",
      "Rozpoznaj URL i listę lokalnie, bez pobierania."
    ],
    [
      "Bezpośrednie pobieranie HTTPS",
      "Tylko autoryzowany plik bezpośredni; potwierdź i wybierz folder. Konwersja nie uruchamia się automatycznie."
    ],
    [
      "Podgląd metadanych YouTube",
      "Publiczne metadane i listy z tymczasowym kluczem API; bez ekstrakcji multimediów."
    ],
    [
      "Podgląd metadanych Spotify",
      "Tymczasowy token i dozwolony dostęp; bez pobierania chronionego audio."
    ],
    [
      "Podgląd Vimeo, Dailymotion, SoundCloud",
      "Publiczne metadane; kolekcje SoundCloud tylko w formie podsumowania."
    ],
    [
      "Dopasuj lokalny plik",
      "Dopasuj wybraną pozycję do pliku lokalnego, którego możesz użyć."
    ],
    [
      "Dodaj dopasowane pliki do kolejki",
      "Dodaj dopasowane pliki w kolejności listy, bez uruchamiania konwersji."
    ],
    [
      "Anuluj podgląd online",
      "Anuluje pobieranie metadanych, nie niezależne zadania konwersji."
    ],
    [
      "Eksport metadanych i rozdziałów",
      "Zachowaj domyślne kopiowanie tagów lub wyłącz je dla audio/wideo/MKV. To nie anonimizacja."
    ],
    [
      "Zastosuj dopasowane tagi audio",
      "Przy ekstrakcji audio opcjonalnie zapisz tytuł i dostępne dane wykonawcy/albumu tylko w nowym pliku. Sprawdź dopasowanie."
    ],
    [
      "Okładka nowego pliku audio",
      "Wybierz lokalny JPEG/PNG dla MP3/FLAC/M4A/Opus. Zbiorczo, osobno lub brak dla pozycji, tylko brakujące okładki. Opus do 40 KiB; tylko obsługiwana struktura M4A."
    ],
    [
      "Centrum konwersji",
      "Wspólny stan dwóch istniejących kolejek bez uruchamiania zadań."
    ]
  ],
  "nl": [
    [
      "Online media identificeren",
      "Identificeer URL en afspeellijst lokaal, zonder downloads."
    ],
    [
      "Directe HTTPS-mediadownload",
      "Alleen toegestaan direct bestand; bevestig en kies een map. Conversie start niet automatisch."
    ],
    [
      "YouTube-metadatavoorbeeld",
      "Openbare metadata en afspeellijsten met tijdelijke API-sleutel; geen media-extractie."
    ],
    [
      "Spotify-metadatavoorbeeld",
      "Tijdelijk toegangstoken en toegestane toegang; geen download van beschermde audio."
    ],
    [
      "Voorbeeld Vimeo, Dailymotion, SoundCloud",
      "Openbare metadata; SoundCloud-collecties alleen als samenvatting."
    ],
    [
      "Lokaal bestand koppelen",
      "Koppel een geselecteerd item aan een lokaal bestand dat u mag gebruiken."
    ],
    [
      "Gekoppelde bestanden in wachtrij",
      "Voeg gekoppelde bestanden toe in afspeellijstvolgorde zonder conversie te starten."
    ],
    [
      "Online voorbeeld annuleren",
      "Annuleert het ophalen van metadata, niet onafhankelijke conversietaken."
    ],
    [
      "Metadata en hoofdstukken exporteren",
      "Behoud standaard kopiëren van tags of schakel uit voor audio/video/MKV. Geen anonimisering."
    ],
    [
      "Gekoppelde audiotags toepassen",
      "Schrijf bij audio-extractie optioneel titel en beschikbare artiest-/albumgegevens alleen naar de nieuwe uitvoer. Controleer de koppeling."
    ],
    [
      "Omslag voor nieuwe audio-uitvoer",
      "Kies lokale JPEG/PNG voor MP3/FLAC/M4A/Opus. Batchgewijs, apart of geen per item, alleen ontbrekende omslagen. Opus tot 40 KiB; alleen ondersteunde M4A-structuur."
    ],
    [
      "Conversiecentrum",
      "Gecombineerde status van beide bestaande wachtrijen zonder taken te starten."
    ]
  ],
  "sv": [
    [
      "Identifiera nätmedia",
      "Identifiera URL och spellista lokalt, utan nedladdningar."
    ],
    [
      "Direkt HTTPS-nedladdning",
      "Endast behörig direktfil; bekräfta och välj mapp. Konvertering startar inte automatiskt."
    ],
    [
      "YouTube-metadataförhandsvisning",
      "Offentliga metadata och spellistor med tillfällig API-nyckel; ingen medieextraktion."
    ],
    [
      "Spotify-metadataförhandsvisning",
      "Tillfällig åtkomsttoken och tillåten åtkomst; ingen nedladdning av skyddat ljud."
    ],
    [
      "Förhandsvisning Vimeo, Dailymotion, SoundCloud",
      "Offentliga metadata; SoundCloud-samlingar endast som sammanfattning."
    ],
    [
      "Matcha lokal fil",
      "Matcha en vald post till en lokal fil du har rätt att använda."
    ],
    [
      "Köa matchade filer",
      "Köa matchade filer i spellistans ordning utan att starta konvertering."
    ],
    [
      "Avbryt förhandsvisning online",
      "Avbryter metadatahämtning, inte oberoende konverteringsjobb."
    ],
    [
      "Exportera metadata och kapitel",
      "Behåll standardkopiering av taggar eller inaktivera för ljud/video/MKV. Inte anonymisering."
    ],
    [
      "Använd matchade ljudtaggar",
      "Vid ljudextraktion, skriv valfritt titel och tillgänglig artist/album endast till ny utdata. Kontrollera matchningen."
    ],
    [
      "Omslag för ny ljudfil",
      "Välj lokal JPEG/PNG för MP3/FLAC/M4A/Opus. Gruppvis, enskilt eller inget per post, endast saknat omslag. Opus upp till 40 KiB; endast stödd M4A-struktur."
    ],
    [
      "Konverteringscenter",
      "Samlad status för de två befintliga köerna utan att starta jobb."
    ]
  ],
  "da": [
    [
      "Identifikation af onlinemedier",
      "Identificér URL og afspilningsliste lokalt uden downloads."
    ],
    [
      "Direkte HTTPS-download",
      "Kun godkendt direkte fil; bekræft og vælg mappe. Konvertering starter ikke automatisk."
    ],
    [
      "YouTube-metadataforhåndsvisning",
      "Offentlige metadata og lister med midlertidig API-nøgle; ingen medieudtrækning."
    ],
    [
      "Spotify-metadataforhåndsvisning",
      "Midlertidig adgangstoken og tilladt adgang; ingen download af beskyttet lyd."
    ],
    [
      "Forhåndsvisning Vimeo, Dailymotion, SoundCloud",
      "Offentlige metadata; SoundCloud-samlinger kun som oversigt."
    ],
    [
      "Match lokal fil",
      "Match en valgt post med en lokal fil, du må bruge."
    ],
    [
      "Sæt matchede filer i kø",
      "Tilføj matchede filer i listeorden uden at starte konvertering."
    ],
    [
      "Annullér onlineforhåndsvisning",
      "Annullerer hentning af metadata, ikke uafhængige konverteringsjob."
    ],
    [
      "Eksportér metadata og kapitler",
      "Behold standardkopiering af tags eller deaktivér for lyd/video/MKV. Ikke anonymisering."
    ],
    [
      "Anvend matchede lydtags",
      "Ved lydudtrækning kan titel og tilgængelig kunstner/album skrives kun til den nye fil. Kontrollér matchet."
    ],
    [
      "Omslag til ny lydfil",
      "Vælg lokal JPEG/PNG til MP3/FLAC/M4A/Opus. Samlet, enkeltvis eller intet pr. post, kun manglende omslag. Opus op til 40 KiB; kun understøttet M4A-struktur."
    ],
    [
      "Konverteringscenter",
      "Samlet status for de to eksisterende køer uden at starte job."
    ]
  ],
  "no": [
    [
      "Identifikasjon av nettmedier",
      "Identifiser URL og spilleliste lokalt, uten nedlastinger."
    ],
    [
      "Direkte HTTPS-nedlasting",
      "Kun godkjent direkte fil; bekreft og velg mappe. Konvertering starter ikke automatisk."
    ],
    [
      "YouTube-metadataforhåndsvisning",
      "Offentlige metadata og spillelister med midlertidig API-nøkkel; ingen medieuttrekking."
    ],
    [
      "Spotify-metadataforhåndsvisning",
      "Midlertidig tilgangstoken og tillatt tilgang; ingen nedlasting av beskyttet lyd."
    ],
    [
      "Forhåndsvisning Vimeo, Dailymotion, SoundCloud",
      "Offentlige metadata; SoundCloud-samlinger kun som sammendrag."
    ],
    [
      "Koble til lokal fil",
      "Koble en valgt oppføring til en lokal fil du har rett til å bruke."
    ],
    [
      "Legg tilknyttede filer i kø",
      "Legg filene i kø i spillelistens rekkefølge uten å starte konvertering."
    ],
    [
      "Avbryt nettforhåndsvisning",
      "Avbryter henting av metadata, ikke uavhengige konverteringsjobber."
    ],
    [
      "Eksporter metadata og kapitler",
      "Behold standard kopiering av tagger eller deaktiver for lyd/video/MKV. Ikke anonymisering."
    ],
    [
      "Bruk tilknyttede lydtagger",
      "Ved lyduttrekking kan tittel og tilgjengelig artist/album skrives bare til ny utdata. Kontroller koblingen."
    ],
    [
      "Omslag til ny lydfil",
      "Velg lokal JPEG/PNG til MP3/FLAC/M4A/Opus. Gruppevis, enkeltvis eller ingen per oppføring, bare manglende omslag. Opus opptil 40 KiB; kun støttet M4A-struktur."
    ],
    [
      "Konverteringssenter",
      "Samlet status for de to eksisterende køene uten å starte jobber."
    ]
  ],
  "fi": [
    [
      "Verkkomedian tunnistus",
      "Tunnista URL ja soittolista paikallisesti ilman latauksia."
    ],
    [
      "Suora HTTPS-lataus",
      "Vain luvallinen suora tiedosto; vahvista ja valitse kansio. Muunnos ei käynnisty automaattisesti."
    ],
    [
      "YouTube-metatietojen esikatselu",
      "Julkiset metatiedot ja soittolistat tilapäisellä API-avaimella; ei median poimintaa."
    ],
    [
      "Spotify-metatietojen esikatselu",
      "Tilapäinen käyttöoikeustunnus ja sallittu käyttö; ei suojatun äänen latausta."
    ],
    [
      "Vimeo-, Dailymotion- ja SoundCloud-esikatselu",
      "Julkiset metatiedot; SoundCloud-kokoelmat vain yhteenvetona."
    ],
    [
      "Yhdistä paikallinen tiedosto",
      "Yhdistä valittu kohde paikalliseen tiedostoon, jonka käyttöön sinulla on lupa."
    ],
    [
      "Lisää yhdistetyt tiedostot jonoon",
      "Lisää tiedostot soittolistan järjestyksessä käynnistämättä muunnosta."
    ],
    [
      "Peruuta verkkoesikatselu",
      "Peruuttaa metatietojen haun, ei erillisiä muunnostöitä."
    ],
    [
      "Vie metatiedot ja luvut",
      "Säilytä tunnisteiden oletuskopiointi tai poista käytöstä äänelle/videolle/MKV:lle. Ei anonymisointia."
    ],
    [
      "Käytä yhdistettyjä äänitunnisteita",
      "Ääntä poimittaessa kirjoita halutessasi nimi ja saatavilla oleva esittäjä/albumi vain uuteen tulokseen. Tarkista vastaavuus."
    ],
    [
      "Uuden äänitiedoston kansikuva",
      "Valitse paikallinen JPEG/PNG MP3/FLAC/M4A/Opus-muotoon. Eränä, erikseen tai ei kuvaa kohteelle, vain puuttuva kansikuva. Opus enintään 40 KiB; vain tuettu M4A-rakenne."
    ],
    [
      "Muunnoskeskus",
      "Kahden nykyisen jonon yhteinen tila käynnistämättä töitä."
    ]
  ],
  "cs": [
    [
      "Identifikace online médií",
      "Určete URL a seznam místně, bez stahování."
    ],
    [
      "Přímé stahování HTTPS",
      "Pouze povolený přímý soubor; potvrďte a vyberte složku. Konverze se nespustí automaticky."
    ],
    [
      "Náhled metadat YouTube",
      "Veřejná metadata a seznamy s dočasným API klíčem; bez extrakce médií."
    ],
    [
      "Náhled metadat Spotify",
      "Dočasný přístupový token a povolený přístup; bez stahování chráněného zvuku."
    ],
    [
      "Náhled Vimeo, Dailymotion, SoundCloud",
      "Veřejná metadata; kolekce SoundCloud pouze souhrnně."
    ],
    [
      "Přiřadit místní soubor",
      "Přiřaďte vybranou položku k místnímu souboru, který smíte použít."
    ],
    [
      "Zařadit přiřazené soubory do fronty",
      "Přidejte soubory v pořadí seznamu bez spuštění konverze."
    ],
    [
      "Zrušit online náhled",
      "Zruší načítání metadat, nikoli nezávislé úlohy konverze."
    ],
    [
      "Export metadat a kapitol",
      "Zachovejte výchozí kopírování tagů nebo je vypněte pro zvuk/video/MKV. Nejde o anonymizaci."
    ],
    [
      "Použít přiřazené zvukové tagy",
      "Při extrakci zvuku volitelně zapište název a dostupného interpreta/album pouze do nového výstupu. Zkontrolujte přiřazení."
    ],
    [
      "Obal nového zvukového výstupu",
      "Vyberte místní JPEG/PNG pro MP3/FLAC/M4A/Opus. Dávkově, jednotlivě nebo žádný pro položku, pouze chybějící obal. Opus do 40 KiB; jen podporovaná struktura M4A."
    ],
    [
      "Centrum konverze",
      "Společný stav dvou stávajících front bez spuštění úloh."
    ]
  ],
  "sk": [
    [
      "Identifikácia online médií",
      "Určte URL a zoznam miestne, bez sťahovania."
    ],
    [
      "Priame sťahovanie HTTPS",
      "Len povolený priamy súbor; potvrďte a vyberte priečinok. Konverzia sa nespustí automaticky."
    ],
    [
      "Náhľad metadát YouTube",
      "Verejné metadáta a zoznamy s dočasným API kľúčom; bez extrakcie médií."
    ],
    [
      "Náhľad metadát Spotify",
      "Dočasný prístupový token a povolený prístup; bez sťahovania chráneného zvuku."
    ],
    [
      "Náhľad Vimeo, Dailymotion, SoundCloud",
      "Verejné metadáta; kolekcie SoundCloud iba súhrnne."
    ],
    [
      "Priradiť miestny súbor",
      "Priraďte vybranú položku k miestnemu súboru, ktorý smiete použiť."
    ],
    [
      "Zaradiť priradené súbory do frontu",
      "Pridajte súbory v poradí zoznamu bez spustenia konverzie."
    ],
    [
      "Zrušiť online náhľad",
      "Zruší načítanie metadát, nie nezávislé úlohy konverzie."
    ],
    [
      "Export metadát a kapitol",
      "Zachovajte predvolené kopírovanie tagov alebo ho vypnite pre zvuk/video/MKV. Nejde o anonymizáciu."
    ],
    [
      "Použiť priradené zvukové tagy",
      "Pri extrakcii zvuku voliteľne zapíšte názov a dostupného interpreta/album iba do nového výstupu. Skontrolujte priradenie."
    ],
    [
      "Obal nového zvukového výstupu",
      "Vyberte miestny JPEG/PNG pre MP3/FLAC/M4A/Opus. Dávkovo, jednotlivo alebo žiadny pre položku, iba chýbajúci obal. Opus do 40 KiB; len podporovaná štruktúra M4A."
    ],
    [
      "Centrum konverzie",
      "Spoločný stav dvoch existujúcich frontov bez spustenia úloh."
    ]
  ],
  "hu": [
    [
      "Online média azonosítása",
      "Azonosítsa az URL-t és a listát helyben, letöltés nélkül."
    ],
    [
      "Közvetlen HTTPS-letöltés",
      "Csak engedélyezett közvetlen fájl; erősítse meg, és válasszon mappát. A konvertálás nem indul automatikusan."
    ],
    [
      "YouTube-metaadatok előnézete",
      "Nyilvános metaadatok és listák ideiglenes API-kulccsal; nincs médiakinyerés."
    ],
    [
      "Spotify-metaadatok előnézete",
      "Ideiglenes hozzáférési token és engedélyezett hozzáférés; nincs védett hang letöltése."
    ],
    [
      "Vimeo, Dailymotion, SoundCloud előnézet",
      "Nyilvános metaadatok; SoundCloud-gyűjtemények csak összefoglalóként."
    ],
    [
      "Helyi fájl párosítása",
      "Párosítsa a kiválasztott elemet egy használatra engedélyezett helyi fájllal."
    ],
    [
      "Párosított fájlok sorba állítása",
      "Adja hozzá a fájlokat a lista sorrendjében, konvertálás indítása nélkül."
    ],
    [
      "Online előnézet megszakítása",
      "A metaadatok lekérését szakítja meg, nem a független konvertálási feladatokat."
    ],
    [
      "Metaadatok és fejezetek exportálása",
      "Tartsa meg az alapértelmezett címkemásolást, vagy kapcsolja ki hang/videó/MKV esetén. Nem anonimizálás."
    ],
    [
      "Párosított hangcímkék alkalmazása",
      "Hangkinyeréskor opcionálisan írja a címet és az elérhető előadó-/albumadatokat csak az új kimenetbe. Ellenőrizze a párosítást."
    ],
    [
      "Új hangkimenet borítója",
      "Válasszon helyi JPEG/PNG-t MP3/FLAC/M4A/Opus formátumhoz. Kötegelve, egyenként vagy nincs elemenként, csak hiányzó borítóhoz. Opus legfeljebb 40 KiB; csak támogatott M4A-szerkezet."
    ],
    [
      "Konvertálási központ",
      "A két meglévő várólista együttes állapota feladatok indítása nélkül."
    ]
  ],
  "ro": [
    [
      "Identificare media online",
      "Identificați URL și lista local, fără descărcări."
    ],
    [
      "Descărcare directă HTTPS",
      "Doar fișier direct autorizat; confirmați și alegeți dosarul. Conversia nu pornește automat."
    ],
    [
      "Previzualizare metadate YouTube",
      "Metadate publice și liste cu cheie API temporară; fără extragere media."
    ],
    [
      "Previzualizare metadate Spotify",
      "Token temporar și acces permis; fără descărcarea sunetului protejat."
    ],
    [
      "Previzualizare Vimeo, Dailymotion, SoundCloud",
      "Metadate publice; colecțiile SoundCloud doar ca rezumat."
    ],
    [
      "Asociază fișier local",
      "Asociați elementul selectat cu un fișier local pe care aveți dreptul să îl folosiți."
    ],
    [
      "Adaugă fișierele asociate în coadă",
      "Adăugați fișierele în ordinea listei fără pornirea conversiei."
    ],
    [
      "Anulează previzualizarea online",
      "Anulează obținerea metadatelor, nu sarcinile de conversie independente."
    ],
    [
      "Exportă metadate și capitole",
      "Păstrați copierea implicită a etichetelor sau dezactivați-o pentru audio/video/MKV. Nu este anonimizare."
    ],
    [
      "Aplică etichetele audio asociate",
      "La extragerea audio, scrieți opțional titlul și artistul/albumul disponibile doar în fișierul nou. Verificați asocierea."
    ],
    [
      "Copertă pentru fișierul audio nou",
      "Alegeți JPEG/PNG local pentru MP3/FLAC/M4A/Opus. În lot, individual sau fără per element, doar coperte lipsă. Opus până la 40 KiB; doar structură M4A acceptată."
    ],
    [
      "Centru de conversie",
      "Starea combinată a celor două cozi existente fără pornirea sarcinilor."
    ]
  ],
  "uk": [
    [
      "Ідентифікація онлайн-медіа",
      "Визначайте URL і список локально, без завантажень."
    ],
    [
      "Пряме завантаження HTTPS",
      "Лише дозволений прямий файл; підтвердьте й виберіть папку. Перетворення не починається автоматично."
    ],
    [
      "Попередній перегляд метаданих YouTube",
      "Публічні метадані й списки з тимчасовим API-ключем; без видобування медіа."
    ],
    [
      "Попередній перегляд метаданих Spotify",
      "Тимчасовий токен і дозволений доступ; без завантаження захищеного звуку."
    ],
    [
      "Попередній перегляд Vimeo, Dailymotion, SoundCloud",
      "Публічні метадані; колекції SoundCloud лише як зведення."
    ],
    [
      "Зіставити локальний файл",
      "Зіставте вибраний елемент із локальним файлом, який вам дозволено використовувати."
    ],
    [
      "Додати зіставлені файли до черги",
      "Додайте файли в порядку списку без запуску перетворення."
    ],
    [
      "Скасувати онлайн-перегляд",
      "Скасовує отримання метаданих, а не незалежні завдання перетворення."
    ],
    [
      "Експорт метаданих і розділів",
      "Збережіть типове копіювання тегів або вимкніть для аудіо/відео/MKV. Це не анонімізація."
    ],
    [
      "Застосувати зіставлені аудіотеги",
      "Під час видобування аудіо за бажанням записуйте назву й доступні дані виконавця/альбому лише в новий файл. Перевірте відповідність."
    ],
    [
      "Обкладинка нового аудіофайлу",
      "Виберіть локальний JPEG/PNG для MP3/FLAC/M4A/Opus. Пакетно, окремо або без для елемента, лише відсутні обкладинки. Opus до 40 КіБ; лише підтримувана структура M4A."
    ],
    [
      "Центр перетворення",
      "Спільний стан двох наявних черг без запуску завдань."
    ]
  ]
};
// R5: core non-destructive photo guide.
const photoCoreGuideIds=["phLook","phCancelExport","phSave","phAuto","phSliders","phCrop","phHistMode","phUndo","phOpen","phResize","phCloseMedia","phClipOverlay","phRecipeCopy","phRecipeSaveNamed"];
const photoCoreGuideLocales={
  "fr": [
    [
      "Filtres photo créatifs",
      "Choisissez effet, intensité et application. Utilisez avant/après et annulation."
    ],
    [
      "Annuler l’export photo",
      "Annulez le traitement avant la boîte d’enregistrement. L’original reste inchangé."
    ],
    [
      "Export photo",
      "Choisissez format, qualité et dimensions. Enregistrez un nouveau fichier."
    ],
    [
      "Amélioration photo automatique",
      "Essayez l’amélioration automatique et comparez à l’original."
    ],
    [
      "Réglages couleur et détails",
      "Réglez exposition, contraste, couleur, netteté et bruit."
    ],
    [
      "Recadrage et géométrie",
      "Choisissez recadrage, rotation ou retournement."
    ],
    [
      "Histogramme et écrêtage",
      "Examinez la répartition lumineuse et les zones écrêtées."
    ],
    [
      "Annuler et réinitialiser",
      "Utilisez annuler, rétablir ou réinitialiser."
    ],
    [
      "Ouvrir une photo",
      "Sélectionnez un fichier à modifier."
    ],
    [
      "Dimensions d’export",
      "Choisissez les dimensions de sortie avant l’export."
    ],
    [
      "Fermer la photo",
      "Libérez l’image après confirmation. Le fichier original n’est pas supprimé."
    ],
    [
      "Avertissement d’écrêtage",
      "Rouge : un canal proche de 255. Bleu : tous proches de 0. Aperçu uniquement, jamais exporté."
    ],
    [
      "Copier et coller les réglages photo",
      "Copiez les réglages d’apparence pour cette session seulement. Choisissez les groupes tonalité, couleur ou détails pour un collage annulable. Aucun transfert de géométrie, fichiers ou métadonnées."
    ],
    [
      "Recettes photo enregistrées",
      "Enregistrez jusqu’à 24 recettes d’apparence nommées, sans transférer la géométrie. Appliquez avec annulation."
    ]
  ],
  "de": [
    [
      "Kreative Fotofilter",
      "Wählen Sie Look, Stärke und Anwenden. Nutzen Sie Vorher/Nachher und Rückgängig."
    ],
    [
      "Fotoexport abbrechen",
      "Brechen Sie die Verarbeitung vor dem Speicherdialog ab. Das Original bleibt unverändert."
    ],
    [
      "Fotoexport",
      "Wählen Sie Format, Qualität und Abmessungen. Speichern Sie eine neue Datei."
    ],
    [
      "Automatische Fotoverbesserung",
      "Probieren Sie die automatische Verbesserung aus und vergleichen Sie mit dem Original."
    ],
    [
      "Farb- und Detailbearbeitung",
      "Stellen Sie Belichtung, Kontrast, Farbe, Schärfe und Rauschen ein."
    ],
    [
      "Zuschnitt und Geometrie",
      "Wählen Sie Zuschneiden, Drehen oder Spiegeln."
    ],
    [
      "Histogramm und Clipping",
      "Prüfen Sie Helligkeitsverteilung und abgeschnittene Bereiche."
    ],
    [
      "Rückgängig und Zurücksetzen",
      "Nutzen Sie Rückgängig, Wiederholen oder Zurücksetzen."
    ],
    [
      "Foto öffnen",
      "Wählen Sie eine Datei zur Bearbeitung."
    ],
    [
      "Exportabmessungen",
      "Wählen Sie die Ausgabeabmessungen vor dem Export."
    ],
    [
      "Foto schließen",
      "Geben Sie das Bild nach Bestätigung frei. Die Originaldatei wird nicht gelöscht."
    ],
    [
      "Clipping-Warnung",
      "Rot: ein Kanal nahe 255. Blau: alle Kanäle nahe 0. Nur Vorschau, nie exportiert."
    ],
    [
      "Fotoeinstellungen kopieren und einfügen",
      "Kopieren Sie Darstellungseinstellungen nur für diese Sitzung. Wählen Sie Ton-, Farb- oder Detailgruppen für rückgängig machbares Einfügen. Keine Geometrie, Dateien oder Metadaten werden übertragen."
    ],
    [
      "Gespeicherte Fotorezepte",
      "Speichern Sie bis zu 24 benannte Darstellungsrezepte ohne Geometrieübertragung. Anwenden mit Rückgängig-Funktion."
    ]
  ],
  "es": [
    [
      "Filtros fotográficos creativos",
      "Elige aspecto, intensidad y aplicar. Usa antes/después y deshacer."
    ],
    [
      "Cancelar exportación de foto",
      "Cancela el procesamiento antes del diálogo de guardado. El original no cambia."
    ],
    [
      "Exportación de foto",
      "Elige formato, calidad y dimensiones. Guarda un archivo nuevo."
    ],
    [
      "Mejora automática de foto",
      "Prueba la mejora automática y compara con el original."
    ],
    [
      "Edición de color y detalle",
      "Ajusta exposición, contraste, color, nitidez y ruido."
    ],
    [
      "Recorte y geometría",
      "Elige recorte, rotación o volteo."
    ],
    [
      "Histograma y recorte tonal",
      "Revisa la distribución de luminosidad y las zonas recortadas."
    ],
    [
      "Deshacer y restablecer",
      "Usa deshacer, rehacer o restablecer."
    ],
    [
      "Abrir foto",
      "Selecciona un archivo para editar."
    ],
    [
      "Dimensiones de exportación",
      "Elige las dimensiones de salida antes de exportar."
    ],
    [
      "Cerrar foto",
      "Libera la imagen tras confirmar. No elimina el archivo original."
    ],
    [
      "Aviso de recorte tonal",
      "Rojo: algún canal cerca de 255. Azul: todos cerca de 0. Solo vista previa, nunca se exporta."
    ],
    [
      "Copiar y pegar ajustes de foto",
      "Copia ajustes de aspecto solo para esta sesión. Elige grupos de tono, color o detalle para pegar con opción de deshacer. No se transfieren geometría, archivos ni metadatos."
    ],
    [
      "Recetas de foto guardadas",
      "Guarda hasta 24 recetas de aspecto con nombre sin transferir geometría. Aplica con opción de deshacer."
    ]
  ],
  "it": [
    [
      "Filtri fotografici creativi",
      "Scegli aspetto, intensità e applica. Usa prima/dopo e annulla."
    ],
    [
      "Annulla esportazione foto",
      "Annulla l’elaborazione prima della finestra di salvataggio. L’originale resta invariato."
    ],
    [
      "Esportazione foto",
      "Scegli formato, qualità e dimensioni. Salva un nuovo file."
    ],
    [
      "Miglioramento automatico foto",
      "Prova il miglioramento automatico e confronta con l’originale."
    ],
    [
      "Modifica colore e dettagli",
      "Regola esposizione, contrasto, colore, nitidezza e rumore."
    ],
    [
      "Ritaglio e geometria",
      "Scegli ritaglio, rotazione o ribaltamento."
    ],
    [
      "Istogramma e clipping",
      "Esamina la distribuzione della luminosità e le zone tagliate."
    ],
    [
      "Annulla e ripristina",
      "Usa annulla, ripeti o ripristina."
    ],
    [
      "Apri foto",
      "Seleziona un file da modificare."
    ],
    [
      "Dimensioni di esportazione",
      "Scegli le dimensioni di output prima dell’esportazione."
    ],
    [
      "Chiudi foto",
      "Libera l’immagine dopo conferma. Il file originale non viene eliminato."
    ],
    [
      "Avviso clipping",
      "Rosso: un canale vicino a 255. Blu: tutti i canali vicino a 0. Solo anteprima, mai esportato."
    ],
    [
      "Copia e incolla regolazioni foto",
      "Copia regolazioni di aspetto solo per questa sessione. Scegli gruppi tono, colore o dettagli per incollare con annullamento. Nessun trasferimento di geometria, file o metadata."
    ],
    [
      "Ricette foto salvate",
      "Salva fino a 24 ricette di aspetto con nome, senza trasferire geometria. Applica con annullamento."
    ]
  ],
  "pt": [
    [
      "Filtros fotográficos criativos",
      "Escolha aspeto, intensidade e aplique. Use antes/depois e anular."
    ],
    [
      "Cancelar exportação de foto",
      "Cancele o processamento antes do diálogo de gravação. O original permanece inalterado."
    ],
    [
      "Exportação de foto",
      "Escolha formato, qualidade e dimensões. Guarde um novo ficheiro."
    ],
    [
      "Melhoria automática da foto",
      "Experimente a melhoria automática e compare com o original."
    ],
    [
      "Edição de cor e detalhe",
      "Ajuste exposição, contraste, cor, nitidez e ruído."
    ],
    [
      "Recorte e geometria",
      "Escolha recorte, rotação ou inversão."
    ],
    [
      "Histograma e recorte tonal",
      "Inspecione a distribuição da luminosidade e as áreas recortadas."
    ],
    [
      "Anular e repor",
      "Use anular, refazer ou repor."
    ],
    [
      "Abrir foto",
      "Selecione um ficheiro para editar."
    ],
    [
      "Dimensões de exportação",
      "Escolha as dimensões de saída antes de exportar."
    ],
    [
      "Fechar foto",
      "Liberte a imagem após confirmação. O ficheiro original não é eliminado."
    ],
    [
      "Aviso de recorte tonal",
      "Vermelho: um canal perto de 255. Azul: todos perto de 0. Apenas pré-visualização, nunca exportado."
    ],
    [
      "Copiar e colar ajustes de foto",
      "Copie ajustes de aspeto apenas nesta sessão. Escolha grupos de tom, cor ou detalhe para colar com anulação. Não transfere geometria, ficheiros ou metadados."
    ],
    [
      "Receitas fotográficas guardadas",
      "Guarde até 24 receitas de aspeto com nome, sem transferir geometria. Aplique com anulação."
    ]
  ],
  "ru": [
    [
      "Творческие фотофильтры",
      "Выберите вид, интенсивность и применение. Используйте сравнение до/после и отмену."
    ],
    [
      "Отменить экспорт фото",
      "Отмените обработку до диалога сохранения. Оригинал не изменится."
    ],
    [
      "Экспорт фото",
      "Выберите формат, качество и размеры. Сохраните новый файл."
    ],
    [
      "Автоматическое улучшение фото",
      "Попробуйте автоулучшение и сравните с оригиналом."
    ],
    [
      "Редактирование цвета и деталей",
      "Настройте экспозицию, контраст, цвет, резкость и шум."
    ],
    [
      "Кадрирование и геометрия",
      "Выберите кадрирование, поворот или отражение."
    ],
    [
      "Гистограмма и клиппинг",
      "Проверьте распределение яркости и обрезанные области."
    ],
    [
      "Отмена и сброс",
      "Используйте отмену, повтор или сброс."
    ],
    [
      "Открыть фото",
      "Выберите файл для редактирования."
    ],
    [
      "Размеры экспорта",
      "Выберите выходные размеры до экспорта."
    ],
    [
      "Закрыть фото",
      "Освободите изображение после подтверждения. Исходный файл не удаляется."
    ],
    [
      "Предупреждение о клиппинге",
      "Красный: любой канал близок к 255. Синий: все каналы близки к 0. Только предпросмотр, не экспортируется."
    ],
    [
      "Копировать и вставить настройки фото",
      "Копируйте настройки внешнего вида только для текущей сессии. Выбирайте группы тона, цвета или деталей для вставки с отменой. Геометрия, файлы и метаданные не переносятся."
    ],
    [
      "Сохранённые рецепты фото",
      "Сохраняйте до 24 именованных рецептов внешнего вида без переноса геометрии. Применяйте с возможностью отмены."
    ]
  ],
  "tr": [
    [
      "Yaratıcı fotoğraf filtreleri",
      "Görünüm ve yoğunluğu seçip uygulayın. Önce/sonra ve geri almayı kullanın."
    ],
    [
      "Fotoğraf dışa aktarmayı iptal et",
      "Kaydetme iletişim kutusundan önce işlemi iptal edin. Orijinal değişmez."
    ],
    [
      "Fotoğraf dışa aktarma",
      "Biçim, kalite ve boyutları seçin. Yeni dosya kaydedin."
    ],
    [
      "Otomatik fotoğraf iyileştirme",
      "Otomatik iyileştirmeyi deneyin ve orijinalle karşılaştırın."
    ],
    [
      "Renk ve ayrıntı düzenleme",
      "Pozlama, kontrast, renk, keskinlik ve gürültüyü ayarlayın."
    ],
    [
      "Kırpma ve geometri",
      "Kırpma, döndürme veya çevirme seçin."
    ],
    [
      "Histogram ve kırpılma",
      "Parlaklık dağılımını ve kırpılan alanları inceleyin."
    ],
    [
      "Geri al ve sıfırla",
      "Geri al, yinele veya sıfırla seçeneklerini kullanın."
    ],
    [
      "Fotoğraf aç",
      "Düzenlemek için dosya seçin."
    ],
    [
      "Dışa aktarma boyutları",
      "Dışa aktarmadan önce çıktı boyutlarını seçin."
    ],
    [
      "Fotoğrafı kapat",
      "Onaydan sonra görüntüyü serbest bırakın. Orijinal dosya silinmez."
    ],
    [
      "Kırpılma uyarısı",
      "Kırmızı: herhangi bir kanal 255'e yakın. Mavi: tüm kanallar 0'a yakın. Yalnızca önizleme, dışa aktarılmaz."
    ],
    [
      "Fotoğraf ayarlarını kopyala ve yapıştır",
      "Görünüm ayarlarını yalnızca bu oturum için kopyalayın. Geri alınabilir yapıştırma için ton, renk veya ayrıntı grupları seçin. Geometri, dosya veya meta veri aktarılmaz."
    ],
    [
      "Kayıtlı fotoğraf tarifleri",
      "Geometri aktarmadan en fazla 24 adlandırılmış görünüm tarifi kaydedin. Geri alma ile uygulayın."
    ]
  ],
  "pl": [
    [
      "Kreatywne filtry zdjęć",
      "Wybierz wygląd, intensywność i zastosuj. Użyj przed/po i cofania."
    ],
    [
      "Anuluj eksport zdjęcia",
      "Anuluj przetwarzanie przed oknem zapisu. Oryginał pozostaje bez zmian."
    ],
    [
      "Eksport zdjęcia",
      "Wybierz format, jakość i wymiary. Zapisz nowy plik."
    ],
    [
      "Automatyczne ulepszanie zdjęcia",
      "Wypróbuj automatyczne ulepszanie i porównaj z oryginałem."
    ],
    [
      "Edycja koloru i szczegółów",
      "Dostosuj ekspozycję, kontrast, kolor, ostrość i szum."
    ],
    [
      "Kadrowanie i geometria",
      "Wybierz kadrowanie, obrót lub odbicie."
    ],
    [
      "Histogram i obcięcie tonalne",
      "Sprawdź rozkład jasności i obcięte obszary."
    ],
    [
      "Cofnij i resetuj",
      "Użyj cofania, ponawiania lub resetu."
    ],
    [
      "Otwórz zdjęcie",
      "Wybierz plik do edycji."
    ],
    [
      "Wymiary eksportu",
      "Wybierz wymiary wyjściowe przed eksportem."
    ],
    [
      "Zamknij zdjęcie",
      "Zwolnij obraz po potwierdzeniu. Oryginalny plik nie jest usuwany."
    ],
    [
      "Ostrzeżenie o obcięciu",
      "Czerwony: dowolny kanał blisko 255. Niebieski: wszystkie blisko 0. Tylko podgląd, nigdy eksport."
    ],
    [
      "Kopiuj i wklej ustawienia zdjęcia",
      "Kopiuj ustawienia wyglądu tylko w tej sesji. Wybierz grupy tonu, koloru lub szczegółów do wklejenia z cofaniem. Geometria, pliki i metadane nie są przenoszone."
    ],
    [
      "Zapisane receptury zdjęć",
      "Zapisz do 24 nazwanych receptur wyglądu bez przenoszenia geometrii. Zastosuj z możliwością cofnięcia."
    ]
  ],
  "nl": [
    [
      "Creatieve fotofilters",
      "Kies uiterlijk, sterkte en toepassen. Gebruik voor/na en ongedaan maken."
    ],
    [
      "Foto-export annuleren",
      "Annuleer verwerking vóór het opslagdialoogvenster. Het origineel blijft ongewijzigd."
    ],
    [
      "Foto-export",
      "Kies formaat, kwaliteit en afmetingen. Sla een nieuw bestand op."
    ],
    [
      "Automatische fotoverbetering",
      "Probeer automatische verbetering en vergelijk met het origineel."
    ],
    [
      "Kleur- en detailbewerking",
      "Pas belichting, contrast, kleur, scherpte en ruis aan."
    ],
    [
      "Bijsnijden en geometrie",
      "Kies bijsnijden, draaien of spiegelen."
    ],
    [
      "Histogram en clipping",
      "Bekijk helderheidsverdeling en afgekapte gebieden."
    ],
    [
      "Ongedaan maken en herstellen",
      "Gebruik ongedaan maken, opnieuw of herstellen."
    ],
    [
      "Foto openen",
      "Selecteer een bestand om te bewerken."
    ],
    [
      "Exportafmetingen",
      "Kies uitvoerafmetingen vóór export."
    ],
    [
      "Foto sluiten",
      "Geef de afbeelding vrij na bevestiging. Het originele bestand wordt niet verwijderd."
    ],
    [
      "Clippingwaarschuwing",
      "Rood: een kanaal nabij 255. Blauw: alle kanalen nabij 0. Alleen voorbeeld, nooit geëxporteerd."
    ],
    [
      "Fotoaanpassingen kopiëren en plakken",
      "Kopieer uiterlijkaanpassingen alleen voor deze sessie. Kies toon-, kleur- of detailgroepen voor plakken met ongedaan maken. Geen geometrie, bestanden of metadata worden overgedragen."
    ],
    [
      "Opgeslagen fotorecepten",
      "Sla maximaal 24 benoemde uiterlijke recepten op zonder geometrie over te dragen. Pas toe met ongedaan maken."
    ]
  ],
  "sv": [
    [
      "Kreativa fotofilter",
      "Välj utseende, styrka och tillämpa. Använd före/efter och ångra."
    ],
    [
      "Avbryt fotoexport",
      "Avbryt bearbetning före dialogen för att spara. Originalet förblir oförändrat."
    ],
    [
      "Fotoexport",
      "Välj format, kvalitet och mått. Spara en ny fil."
    ],
    [
      "Automatisk fotoförbättring",
      "Prova automatisk förbättring och jämför med originalet."
    ],
    [
      "Färg- och detaljredigering",
      "Justera exponering, kontrast, färg, skärpa och brus."
    ],
    [
      "Beskärning och geometri",
      "Välj beskärning, rotation eller spegling."
    ],
    [
      "Histogram och klippning",
      "Granska ljushetsfördelning och klippta områden."
    ],
    [
      "Ångra och återställ",
      "Använd ångra, gör om eller återställ."
    ],
    [
      "Öppna foto",
      "Välj en fil att redigera."
    ],
    [
      "Exportmått",
      "Välj utdatamått före export."
    ],
    [
      "Stäng foto",
      "Frigör bilden efter bekräftelse. Originalfilen raderas inte."
    ],
    [
      "Klippningsvarning",
      "Rött: någon kanal nära 255. Blått: alla kanaler nära 0. Endast förhandsvisning, aldrig exporterad."
    ],
    [
      "Kopiera och klistra in fotojusteringar",
      "Kopiera utseendejusteringar bara för denna session. Välj ton-, färg- eller detaljgrupper för inklistring som kan ångras. Ingen geometri, filer eller metadata överförs."
    ],
    [
      "Sparade fotorecept",
      "Spara upp till 24 namngivna utseenderecept utan geometriöverföring. Tillämpa med ångra."
    ]
  ],
  "da": [
    [
      "Kreative fotofiltre",
      "Vælg udseende, styrke og anvend. Brug før/efter og fortryd."
    ],
    [
      "Annullér fotoeksport",
      "Annullér behandling før gemmedialogen. Originalen forbliver uændret."
    ],
    [
      "Fotoeksport",
      "Vælg format, kvalitet og mål. Gem en ny fil."
    ],
    [
      "Automatisk fotoforbedring",
      "Prøv automatisk forbedring og sammenlign med originalen."
    ],
    [
      "Farve- og detaljeredigering",
      "Justér eksponering, kontrast, farve, skarphed og støj."
    ],
    [
      "Beskæring og geometri",
      "Vælg beskæring, rotation eller spejling."
    ],
    [
      "Histogram og klipning",
      "Undersøg lysstyrkefordeling og klippede områder."
    ],
    [
      "Fortryd og nulstil",
      "Brug fortryd, gentag eller nulstil."
    ],
    [
      "Åbn foto",
      "Vælg en fil til redigering."
    ],
    [
      "Eksportmål",
      "Vælg outputmål før eksport."
    ],
    [
      "Luk foto",
      "Frigør billedet efter bekræftelse. Originalfilen slettes ikke."
    ],
    [
      "Klipningsadvarsel",
      "Rød: en kanal nær 255. Blå: alle kanaler nær 0. Kun forhåndsvisning, aldrig eksporteret."
    ],
    [
      "Kopiér og indsæt fotojusteringer",
      "Kopiér udseendejusteringer kun for denne session. Vælg tone-, farve- eller detaljegrupper til indsætning med fortrydelse. Ingen geometri, filer eller metadata overføres."
    ],
    [
      "Gemte fotoopskrifter",
      "Gem op til 24 navngivne udseendeopskrifter uden geometrioverførsel. Anvend med fortrydelse."
    ]
  ],
  "no": [
    [
      "Kreative fotofiltre",
      "Velg utseende, styrke og bruk. Bruk før/etter og angre."
    ],
    [
      "Avbryt fotoeksport",
      "Avbryt behandling før lagringsdialogen. Originalen forblir uendret."
    ],
    [
      "Fotoeksport",
      "Velg format, kvalitet og mål. Lagre en ny fil."
    ],
    [
      "Automatisk fotoforbedring",
      "Prøv automatisk forbedring og sammenlign med originalen."
    ],
    [
      "Farge- og detaljredigering",
      "Juster eksponering, kontrast, farge, skarphet og støy."
    ],
    [
      "Beskjæring og geometri",
      "Velg beskjæring, rotasjon eller speiling."
    ],
    [
      "Histogram og klipping",
      "Undersøk lysstyrkefordeling og klippede områder."
    ],
    [
      "Angre og tilbakestill",
      "Bruk angre, gjør om eller tilbakestill."
    ],
    [
      "Åpne foto",
      "Velg en fil for redigering."
    ],
    [
      "Eksportmål",
      "Velg utdatamål før eksport."
    ],
    [
      "Lukk foto",
      "Frigjør bildet etter bekreftelse. Originalfilen slettes ikke."
    ],
    [
      "Klippingsvarsel",
      "Rød: en kanal nær 255. Blå: alle kanaler nær 0. Bare forhåndsvisning, aldri eksportert."
    ],
    [
      "Kopier og lim inn fotojusteringer",
      "Kopier utseendejusteringer bare for denne økten. Velg tone-, farge- eller detaljgrupper for innliming som kan angres. Ingen geometri, filer eller metadata overføres."
    ],
    [
      "Lagrede fotooppskrifter",
      "Lagre opptil 24 navngitte utseendeoppskrifter uten geometrioverføring. Bruk med angremulighet."
    ]
  ],
  "fi": [
    [
      "Luovat kuvasuodattimet",
      "Valitse ulkoasu ja voimakkuus, ja käytä. Hyödynnä ennen/jälkeen ja kumoaminen."
    ],
    [
      "Peruuta kuvan vienti",
      "Peruuta käsittely ennen tallennusikkunaa. Alkuperäinen säilyy muuttumattomana."
    ],
    [
      "Kuvan vienti",
      "Valitse muoto, laatu ja mitat. Tallenna uusi tiedosto."
    ],
    [
      "Automaattinen kuvanparannus",
      "Kokeile automaattista parannusta ja vertaa alkuperäiseen."
    ],
    [
      "Värien ja yksityiskohtien muokkaus",
      "Säädä valotusta, kontrastia, väriä, terävyyttä ja kohinaa."
    ],
    [
      "Rajaus ja geometria",
      "Valitse rajaus, kierto tai peilaus."
    ],
    [
      "Histogrammi ja leikkautuminen",
      "Tarkastele kirkkausjakaumaa ja leikkautuneita alueita."
    ],
    [
      "Kumoa ja palauta",
      "Käytä kumoa, tee uudelleen tai palauta."
    ],
    [
      "Avaa kuva",
      "Valitse muokattava tiedosto."
    ],
    [
      "Viennin mitat",
      "Valitse tulosteen mitat ennen vientiä."
    ],
    [
      "Sulje kuva",
      "Vapauta kuva vahvistuksen jälkeen. Alkuperäistä tiedostoa ei poisteta."
    ],
    [
      "Leikkautumisvaroitus",
      "Punainen: jokin kanava lähellä arvoa 255. Sininen: kaikki lähellä nollaa. Vain esikatselu, ei vientiin."
    ],
    [
      "Kopioi ja liitä kuvasäädöt",
      "Kopioi ulkoasusäädöt vain tähän istuntoon. Valitse sävy-, väri- tai yksityiskohtaryhmät kumottavaan liittämiseen. Geometriaa, tiedostoja tai metatietoja ei siirretä."
    ],
    [
      "Tallennetut kuvareseptit",
      "Tallenna enintään 24 nimettyä ulkoasureseptiä siirtämättä geometriaa. Käytä kumoamismahdollisuudella."
    ]
  ],
  "cs": [
    [
      "Kreativní fotografické filtry",
      "Vyberte vzhled, intenzitu a použijte. Využijte před/po a krok zpět."
    ],
    [
      "Zrušit export fotografie",
      "Zrušte zpracování před dialogem uložení. Originál zůstane nezměněn."
    ],
    [
      "Export fotografie",
      "Vyberte formát, kvalitu a rozměry. Uložte nový soubor."
    ],
    [
      "Automatické vylepšení fotografie",
      "Vyzkoušejte automatické vylepšení a porovnejte s originálem."
    ],
    [
      "Úprava barev a detailů",
      "Upravte expozici, kontrast, barvy, ostrost a šum."
    ],
    [
      "Ořez a geometrie",
      "Vyberte ořez, otočení nebo převrácení."
    ],
    [
      "Histogram a ořez jasů",
      "Prohlédněte rozložení jasu a oříznuté oblasti."
    ],
    [
      "Zpět a reset",
      "Použijte krok zpět, znovu nebo reset."
    ],
    [
      "Otevřít fotografii",
      "Vyberte soubor k úpravě."
    ],
    [
      "Rozměry exportu",
      "Vyberte výstupní rozměry před exportem."
    ],
    [
      "Zavřít fotografii",
      "Uvolněte obraz po potvrzení. Původní soubor není odstraněn."
    ],
    [
      "Varování o ořezu jasů",
      "Červená: některý kanál blízko 255. Modrá: všechny blízko 0. Jen náhled, nikdy export."
    ],
    [
      "Kopírovat a vložit úpravy fotografie",
      "Kopírujte úpravy vzhledu pouze pro tuto relaci. Vyberte skupiny tónu, barev nebo detailů pro vratné vložení. Geometrie, soubory ani metadata se nepřenášejí."
    ],
    [
      "Uložené fotografické recepty",
      "Uložte až 24 pojmenovaných receptů vzhledu bez přenosu geometrie. Použijte s možností vrácení."
    ]
  ],
  "sk": [
    [
      "Kreatívne fotografické filtre",
      "Vyberte vzhľad, intenzitu a použite. Využite pred/po a krok späť."
    ],
    [
      "Zrušiť export fotografie",
      "Zrušte spracovanie pred dialógom uloženia. Originál zostane nezmenený."
    ],
    [
      "Export fotografie",
      "Vyberte formát, kvalitu a rozmery. Uložte nový súbor."
    ],
    [
      "Automatické vylepšenie fotografie",
      "Vyskúšajte automatické vylepšenie a porovnajte s originálom."
    ],
    [
      "Úprava farieb a detailov",
      "Upravte expozíciu, kontrast, farby, ostrosť a šum."
    ],
    [
      "Orez a geometria",
      "Vyberte orez, otočenie alebo prevrátenie."
    ],
    [
      "Histogram a orez jasov",
      "Prezrite rozloženie jasu a orezané oblasti."
    ],
    [
      "Späť a reset",
      "Použite krok späť, znova alebo reset."
    ],
    [
      "Otvoriť fotografiu",
      "Vyberte súbor na úpravu."
    ],
    [
      "Rozmery exportu",
      "Vyberte výstupné rozmery pred exportom."
    ],
    [
      "Zavrieť fotografiu",
      "Uvoľnite obraz po potvrdení. Pôvodný súbor sa neodstráni."
    ],
    [
      "Varovanie o oreze jasov",
      "Červená: niektorý kanál blízko 255. Modrá: všetky blízko 0. Len náhľad, nikdy export."
    ],
    [
      "Kopírovať a vložiť úpravy fotografie",
      "Kopírujte úpravy vzhľadu iba pre túto reláciu. Vyberte skupiny tónu, farieb alebo detailov na vratné vloženie. Geometria, súbory ani metadáta sa neprenášajú."
    ],
    [
      "Uložené fotografické recepty",
      "Uložte až 24 pomenovaných receptov vzhľadu bez prenosu geometrie. Použite s možnosťou vrátenia."
    ]
  ],
  "hu": [
    [
      "Kreatív fotószűrők",
      "Válasszon megjelenést és erősséget, majd alkalmazza. Használja az előtte/utána és visszavonás funkciót."
    ],
    [
      "Fotóexport megszakítása",
      "Szakítsa meg a feldolgozást a mentési ablak előtt. Az eredeti változatlan marad."
    ],
    [
      "Fotóexport",
      "Válasszon formátumot, minőséget és méreteket. Mentsen új fájlt."
    ],
    [
      "Automatikus fotójavítás",
      "Próbálja ki az automatikus javítást és hasonlítsa össze az eredetivel."
    ],
    [
      "Szín- és részletszerkesztés",
      "Állítsa be az expozíciót, kontrasztot, színt, élességet és zajt."
    ],
    [
      "Vágás és geometria",
      "Válasszon vágást, forgatást vagy tükrözést."
    ],
    [
      "Hisztogram és levágás",
      "Ellenőrizze a fényességeloszlást és levágott területeket."
    ],
    [
      "Visszavonás és visszaállítás",
      "Használja a visszavonást, ismétlést vagy visszaállítást."
    ],
    [
      "Fotó megnyitása",
      "Válasszon szerkesztendő fájlt."
    ],
    [
      "Exportméretek",
      "Válassza ki a kimeneti méreteket exportálás előtt."
    ],
    [
      "Fotó bezárása",
      "Megerősítés után szabadítsa fel a képet. Az eredeti fájl nem törlődik."
    ],
    [
      "Levágási figyelmeztetés",
      "Piros: bármely csatorna 255 közelében. Kék: mindegyik 0 közelében. Csak előnézet, nem exportálódik."
    ],
    [
      "Fotóbeállítások másolása és beillesztése",
      "Csak ebben a munkamenetben másolja a megjelenési beállításokat. Válasszon tónus-, szín- vagy részletcsoportokat visszavonható beillesztéshez. Geometria, fájl és metaadat nem kerül át."
    ],
    [
      "Mentett fotóreceptek",
      "Mentsen legfeljebb 24 elnevezett megjelenési receptet geometriaátvitel nélkül. Alkalmazza visszavonási lehetőséggel."
    ]
  ],
  "ro": [
    [
      "Filtre foto creative",
      "Alegeți aspectul, intensitatea și aplicați. Folosiți înainte/după și anulare."
    ],
    [
      "Anulează exportul foto",
      "Anulați procesarea înainte de dialogul de salvare. Originalul rămâne neschimbat."
    ],
    [
      "Export foto",
      "Alegeți formatul, calitatea și dimensiunile. Salvați un fișier nou."
    ],
    [
      "Îmbunătățire automată foto",
      "Încercați îmbunătățirea automată și comparați cu originalul."
    ],
    [
      "Editare culoare și detalii",
      "Reglați expunerea, contrastul, culoarea, claritatea și zgomotul."
    ],
    [
      "Decupare și geometrie",
      "Alegeți decupare, rotire sau răsturnare."
    ],
    [
      "Histogramă și tăiere tonală",
      "Inspectați distribuția luminozității și zonele tăiate."
    ],
    [
      "Anulare și resetare",
      "Folosiți anulare, refacere sau resetare."
    ],
    [
      "Deschide fotografie",
      "Selectați un fișier pentru editare."
    ],
    [
      "Dimensiuni export",
      "Alegeți dimensiunile de ieșire înainte de export."
    ],
    [
      "Închide fotografia",
      "Eliberați imaginea după confirmare. Fișierul original nu este șters."
    ],
    [
      "Avertizare tăiere tonală",
      "Roșu: orice canal aproape de 255. Albastru: toate canalele aproape de 0. Doar previzualizare, nu se exportă."
    ],
    [
      "Copiază și lipește ajustări foto",
      "Copiați ajustări de aspect doar în această sesiune. Alegeți grupuri de ton, culoare sau detalii pentru lipire cu anulare. Nu se transferă geometrie, fișiere sau metadate."
    ],
    [
      "Rețete foto salvate",
      "Salvați până la 24 de rețete de aspect denumite fără transfer de geometrie. Aplicați cu posibilitate de anulare."
    ]
  ],
  "uk": [
    [
      "Творчі фотофільтри",
      "Виберіть вигляд, силу й застосуйте. Використовуйте до/після та скасування."
    ],
    [
      "Скасувати експорт фото",
      "Скасуйте обробку до діалогу збереження. Оригінал не змінюється."
    ],
    [
      "Експорт фото",
      "Виберіть формат, якість і розміри. Збережіть новий файл."
    ],
    [
      "Автоматичне покращення фото",
      "Спробуйте автоматичне покращення й порівняйте з оригіналом."
    ],
    [
      "Редагування кольору й деталей",
      "Налаштуйте експозицію, контраст, колір, різкість і шум."
    ],
    [
      "Обрізання й геометрія",
      "Виберіть обрізання, обертання чи віддзеркалення."
    ],
    [
      "Гістограма й відсікання",
      "Перегляньте розподіл яскравості та відсічені області."
    ],
    [
      "Скасування й скидання",
      "Використовуйте скасування, повтор або скидання."
    ],
    [
      "Відкрити фото",
      "Виберіть файл для редагування."
    ],
    [
      "Розміри експорту",
      "Виберіть розміри виходу перед експортом."
    ],
    [
      "Закрити фото",
      "Звільніть зображення після підтвердження. Початковий файл не видаляється."
    ],
    [
      "Попередження про відсікання",
      "Червоний: будь-який канал близько 255. Синій: усі канали близько 0. Лише перегляд, ніколи не експортується."
    ],
    [
      "Копіювати й вставити налаштування фото",
      "Копіюйте налаштування вигляду лише для цього сеансу. Виберіть групи тону, кольору чи деталей для вставлення зі скасуванням. Геометрія, файли й метадані не переносяться."
    ],
    [
      "Збережені фоторецепти",
      "Зберігайте до 24 іменованих рецептів вигляду без перенесення геометрії. Застосовуйте зі скасуванням."
    ]
  ]
};
// R5: advanced photo, print and collage guide.
const photoAdvancedGuideIds=["ph_dehaze","ph_grain","phHslBand","phKeepDate","phZoom","tab:photo","phGalleryView","phGalleryRatingDistribution","phPhotoPrinter","phCollagePrinter","phPhotoPrintPreview","phVirtualCopies","phCollageLayout","phCollageHeading"];
const photoAdvancedGuideLocales={
  "fr": [
    [
      "Réduction du voile",
      "Valeurs positives : réduisent le voile neutre estimé ; négatives : ajoutent du voile. Réglage global, pas de carte de profondeur."
    ],
    [
      "Grain argentique",
      "Réglez quantité et taille du grain. À zéro, les pixels restent inchangés. Aperçu et export partagent le traitement."
    ],
    [
      "TSL sélectif",
      "Réglez teinte, saturation et luminosité dans six plages chromatiques à transitions douces. Même traitement pour aperçu et export."
    ],
    [
      "Conserver la date EXIF",
      "Activez la conservation de la seule date de prise de vue JPEG/PNG/WebP dans les exports JPEG/PNG/WebP, sans GPS ni autres tags. Glisser-déposer : vérification du premier Mio uniquement."
    ],
    [
      "Zoom d’aperçu photo",
      "Zoomez et déplacez uniquement l’aperçu ; l’export ne change pas."
    ],
    [
      "Recadrage libre",
      "Choisissez le recadrage libre, réglez largeur, hauteur et position X/Y ; même recadrage à l’export."
    ],
    [
      "Vue de galerie",
      "Choisissez grille ou liste pour la collection sélectionnée."
    ],
    [
      "Répartition des notes",
      "Statistiques de notes de la collection sélectionnée seulement."
    ],
    [
      "Imprimantes installées · Photo Studio",
      "Choisissez une imprimante installée ou le dialogue système pour la photo modifiée."
    ],
    [
      "Imprimantes installées · Collage Studio",
      "Détectez les imprimantes installées et imprimez les collages après confirmation."
    ],
    [
      "Aperçu avant impression photo",
      "Prévisualisez la photo modifiée sur le papier choisi sans imprimer ni enregistrer."
    ],
    [
      "Copies virtuelles",
      "Versions de retouche locales d’une même photo sans modification de l’original."
    ],
    [
      "Planche-contact",
      "Choisissez la planche-contact pour des légendes sous les photos."
    ],
    [
      "Collage photo",
      "2–12 photos, dispositions, légendes, export et projets."
    ]
  ],
  "de": [
    [
      "Dunst entfernen",
      "Positive Werte reduzieren den geschätzten neutralen Schleier; negative fügen Dunst hinzu. Global, keine Tiefenkarte."
    ],
    [
      "Filmkorn",
      "Stellen Sie Kornstärke und -größe ein. Bei Null bleiben Pixel unverändert. Vorschau und Export nutzen dieselbe Verarbeitung."
    ],
    [
      "Selektives HSL",
      "Stellen Sie Farbton, Sättigung und Helligkeit in sechs weich überblendeten Farbbereichen ein. Gleiche Verarbeitung für Vorschau und Export."
    ],
    [
      "EXIF-Aufnahmedatum behalten",
      "Optional nur Aufnahmedatum aus JPEG/PNG/WebP in JPEG/PNG/WebP-Exporten behalten, keine GPS- oder sonstigen Tags. Ziehen und Ablegen prüft nur das erste MiB."
    ],
    [
      "Foto-Vorschauzoom",
      "Zoomen und verschieben Sie nur die Vorschau; Export bleibt unverändert."
    ],
    [
      "Freier Zuschnitt",
      "Wählen Sie freien Zuschnitt, Breite, Höhe und X/Y-Position; derselbe Zuschnitt gilt beim Export."
    ],
    [
      "Galerieansicht",
      "Wählen Sie Raster oder Liste für die ausgewählte Sammlung."
    ],
    [
      "Bewertungsverteilung",
      "Bewertungsstatistik nur für die ausgewählte Sammlung."
    ],
    [
      "Installierte Drucker · Photo Studio",
      "Wählen Sie einen installierten Drucker oder den Systemdruckdialog für das bearbeitete Foto."
    ],
    [
      "Installierte Drucker · Collage Studio",
      "Ermitteln Sie installierte Drucker und drucken Sie Collagen nach Bestätigung."
    ],
    [
      "Fotodruckvorschau",
      "Zeigen Sie das bearbeitete Foto auf gewähltem Papier an, ohne zu drucken oder zu speichern."
    ],
    [
      "Virtuelle Kopien",
      "Lokale Bearbeitungsversionen desselben Fotos ohne Änderung des Originals."
    ],
    [
      "Kontaktbogen",
      "Wählen Sie Kontaktbogen für Beschriftungen unter den Fotos."
    ],
    [
      "Fotocollage",
      "2–12 Fotos, Layouts, Beschriftungen, Export und Projekte."
    ]
  ],
  "es": [
    [
      "Eliminar neblina",
      "Valores positivos reducen el velo neutro estimado; negativos añaden neblina. Ajuste global, no mapa de profundidad."
    ],
    [
      "Grano de película",
      "Ajusta cantidad y tamaño del grano. Cero conserva los píxeles. Vista previa y exportación comparten procesamiento."
    ],
    [
      "HSL selectivo",
      "Ajusta tono, saturación y luminosidad en seis rangos cromáticos suavemente mezclados. Mismo procesamiento en vista previa y exportación."
    ],
    [
      "Conservar fecha EXIF de captura",
      "Activa conservar solo la fecha de captura de JPEG/PNG/WebP en exportaciones JPEG/PNG/WebP, sin GPS ni otras etiquetas. Arrastrar y soltar comprueba solo el primer MiB."
    ],
    [
      "Zoom de vista previa",
      "Amplía y desplaza solo la vista previa; la exportación no cambia."
    ],
    [
      "Recorte libre",
      "Elige recorte libre, ancho, alto y posición X/Y; la exportación usa el mismo recorte."
    ],
    [
      "Vista de galería",
      "Elige cuadrícula o lista para la colección seleccionada."
    ],
    [
      "Distribución de valoraciones",
      "Estadísticas de valoración solo de la colección seleccionada."
    ],
    [
      "Impresoras instaladas · Photo Studio",
      "Elige una impresora instalada o el diálogo de impresión del sistema para la foto editada."
    ],
    [
      "Impresoras instaladas · Collage Studio",
      "Detecta impresoras instaladas e imprime collages tras confirmar."
    ],
    [
      "Vista previa de impresión de foto",
      "Previsualiza la foto editada en el papel elegido sin imprimir ni guardar."
    ],
    [
      "Copias virtuales",
      "Versiones locales de edición de la misma foto sin modificar el original."
    ],
    [
      "Hoja de contactos",
      "Elige hoja de contactos para pies de foto debajo de las imágenes."
    ],
    [
      "Collage fotográfico",
      "2–12 fotos, diseños, pies de foto, exportación y proyectos."
    ]
  ],
  "it": [
    [
      "Rimozione foschia",
      "Valori positivi riducono il velo neutro stimato; negativi aggiungono foschia. Regolazione globale, non mappa di profondità."
    ],
    [
      "Grana pellicola",
      "Regola quantità e dimensione della grana. A zero i pixel restano invariati. Anteprima ed esportazione condividono l’elaborazione."
    ],
    [
      "HSL selettivo",
      "Regola tonalità, saturazione e luminosità in sei intervalli cromatici sfumati. Stessa elaborazione per anteprima ed esportazione."
    ],
    [
      "Mantieni data di scatto EXIF",
      "Attiva la conservazione della sola data di scatto da JPEG/PNG/WebP negli export JPEG/PNG/WebP, non GPS o altri tag. Il trascinamento controlla solo il primo MiB."
    ],
    [
      "Zoom anteprima foto",
      "Ingrandisci e sposta solo l’anteprima; l’esportazione non cambia."
    ],
    [
      "Ritaglio libero",
      "Scegli ritaglio libero, larghezza, altezza e posizione X/Y; l’export usa lo stesso ritaglio."
    ],
    [
      "Vista galleria",
      "Scegli griglia o elenco per la raccolta selezionata."
    ],
    [
      "Distribuzione valutazioni",
      "Statistiche delle valutazioni solo per la raccolta selezionata."
    ],
    [
      "Stampanti installate · Photo Studio",
      "Scegli una stampante installata o la finestra di stampa di sistema per la foto modificata."
    ],
    [
      "Stampanti installate · Collage Studio",
      "Rileva stampanti installate e stampa collage dopo conferma."
    ],
    [
      "Anteprima stampa foto",
      "Visualizza la foto modificata sulla carta scelta senza stampare o salvare."
    ],
    [
      "Copie virtuali",
      "Versioni locali di modifica della stessa foto senza cambiare l’originale."
    ],
    [
      "Foglio di provini",
      "Scegli il foglio di provini per didascalie sotto le foto."
    ],
    [
      "Collage fotografico",
      "2–12 foto, layout, didascalie, esportazione e progetti."
    ]
  ],
  "pt": [
    [
      "Reduzir neblina",
      "Valores positivos reduzem o véu neutro estimado; negativos acrescentam neblina. Ajuste global, não mapa de profundidade."
    ],
    [
      "Grão de película",
      "Ajuste quantidade e tamanho do grão. Zero mantém os píxeis. Pré-visualização e exportação partilham processamento."
    ],
    [
      "HSL seletivo",
      "Ajuste matiz, saturação e luminosidade em seis intervalos cromáticos suavemente misturados. Mesmo processamento na pré-visualização e exportação."
    ],
    [
      "Manter data EXIF de captura",
      "Ative a conservação apenas da data de captura JPEG/PNG/WebP nas exportações JPEG/PNG/WebP, sem GPS nem outras etiquetas. Arrastar e largar verifica só o primeiro MiB."
    ],
    [
      "Zoom da pré-visualização",
      "Amplie e desloque apenas a pré-visualização; a exportação não muda."
    ],
    [
      "Recorte livre",
      "Escolha recorte livre, largura, altura e posição X/Y; a exportação usa o mesmo recorte."
    ],
    [
      "Vista de galeria",
      "Escolha grelha ou lista para a coleção selecionada."
    ],
    [
      "Distribuição de classificações",
      "Estatísticas de classificação apenas da coleção selecionada."
    ],
    [
      "Impressoras instaladas · Photo Studio",
      "Escolha uma impressora instalada ou o diálogo de impressão do sistema para a foto editada."
    ],
    [
      "Impressoras instaladas · Collage Studio",
      "Detete impressoras instaladas e imprima colagens após confirmação."
    ],
    [
      "Pré-visualização de impressão",
      "Pré-visualize a foto editada no papel escolhido sem imprimir nem guardar."
    ],
    [
      "Cópias virtuais",
      "Versões de edição locais da mesma foto sem alterar o original."
    ],
    [
      "Folha de contactos",
      "Escolha folha de contactos para legendas por baixo das fotos."
    ],
    [
      "Colagem fotográfica",
      "2–12 fotos, disposições, legendas, exportação e projetos."
    ]
  ],
  "ru": [
    [
      "Удаление дымки",
      "Положительные значения уменьшают оценённую нейтральную пелену; отрицательные добавляют дымку. Общая коррекция, не карта глубины."
    ],
    [
      "Плёночное зерно",
      "Настройте количество и размер зерна. Ноль оставляет пиксели без изменений. Предпросмотр и экспорт используют общую обработку."
    ],
    [
      "Выборочный HSL",
      "Настройте оттенок, насыщенность и светлоту в шести плавно смешиваемых цветовых диапазонах. Общая обработка предпросмотра и экспорта."
    ],
    [
      "Сохранить дату съёмки EXIF",
      "Включите сохранение только даты съёмки JPEG/PNG/WebP при экспорте JPEG/PNG/WebP, без GPS и других тегов. Перетаскивание проверяет только первый МиБ."
    ],
    [
      "Масштаб предпросмотра",
      "Масштабируйте и перемещайте только предпросмотр; экспорт не меняется."
    ],
    [
      "Свободное кадрирование",
      "Выберите свободное кадрирование, ширину, высоту и позицию X/Y; экспорт использует тот же кадр."
    ],
    [
      "Вид галереи",
      "Выберите сетку или список для выбранной коллекции."
    ],
    [
      "Распределение оценок",
      "Статистика оценок только выбранной коллекции."
    ],
    [
      "Установленные принтеры · Photo Studio",
      "Выберите установленный принтер или системный диалог печати для отредактированного фото."
    ],
    [
      "Установленные принтеры · Collage Studio",
      "Обнаружьте установленные принтеры и печатайте коллажи после подтверждения."
    ],
    [
      "Предпросмотр печати фото",
      "Просмотрите фото на выбранной бумаге без печати и сохранения."
    ],
    [
      "Виртуальные копии",
      "Локальные версии редактирования одного фото без изменения оригинала."
    ],
    [
      "Контактный лист",
      "Выберите контактный лист для подписей под фотографиями."
    ],
    [
      "Фотоколлаж",
      "2–12 фото, макеты, подписи, экспорт и проекты."
    ]
  ],
  "tr": [
    [
      "Pus giderme",
      "Pozitif değerler tahmini nötr perdeyi azaltır; negatif değerler pus ekler. Genel ayar, derinlik haritası değil."
    ],
    [
      "Film greni",
      "Gren miktarını ve boyutunu ayarlayın. Sıfır miktar pikselleri değiştirmez. Önizleme ve dışa aktarma aynı işlemi kullanır."
    ],
    [
      "Seçici HSL",
      "Altı yumuşak geçişli renk aralığında ton, doygunluk ve açıklığı ayarlayın. Önizleme ve dışa aktarma aynı işlemi kullanır."
    ],
    [
      "EXIF çekim tarihini koru",
      "JPEG/PNG/WebP dışa aktarmalarında yalnızca JPEG/PNG/WebP çekim tarihini korumayı seçin; GPS veya diğer etiketler yok. Sürükle bırak yalnızca ilk MiB'yi kontrol eder."
    ],
    [
      "Fotoğraf önizleme yakınlaştırması",
      "Yalnızca önizlemeyi yakınlaştırın ve kaydırın; çıktı değişmez."
    ],
    [
      "Serbest kırpma",
      "Serbest kırpma, genişlik, yükseklik ve X/Y konumunu seçin; çıktı aynı kırpmayı kullanır."
    ],
    [
      "Galeri görünümü",
      "Seçilen koleksiyon için ızgara veya liste seçin."
    ],
    [
      "Puan dağılımı",
      "Yalnızca seçilen koleksiyonun puan istatistikleri."
    ],
    [
      "Kurulu yazıcılar · Photo Studio",
      "Düzenlenen fotoğraf için kurulu yazıcıyı veya sistem yazdırma iletişim kutusunu seçin."
    ],
    [
      "Kurulu yazıcılar · Collage Studio",
      "Kurulu yazıcıları bulun ve onaydan sonra kolajları yazdırın."
    ],
    [
      "Fotoğraf yazdırma önizlemesi",
      "Düzenlenen fotoğrafı seçilen kâğıtta yazdırmadan veya kaydetmeden önizleyin."
    ],
    [
      "Sanal kopyalar",
      "Orijinali değiştirmeden aynı fotoğrafın yerel düzenleme sürümleri."
    ],
    [
      "Temas sayfası",
      "Fotoğrafların altında açıklamalar için temas sayfasını seçin."
    ],
    [
      "Fotoğraf kolajı",
      "2–12 fotoğraf, düzenler, açıklamalar, dışa aktarma ve projeler."
    ]
  ],
  "pl": [
    [
      "Usuwanie zamglenia",
      "Wartości dodatnie zmniejszają szacowaną neutralną zasłonę; ujemne dodają mgłę. Korekta globalna, nie mapa głębi."
    ],
    [
      "Ziarno filmowe",
      "Ustaw ilość i rozmiar ziarna. Zero nie zmienia pikseli. Podgląd i eksport korzystają z tego samego przetwarzania."
    ],
    [
      "Selektywne HSL",
      "Ustaw odcień, nasycenie i jasność w sześciu płynnie mieszanych zakresach barw. To samo przetwarzanie podglądu i eksportu."
    ],
    [
      "Zachowaj datę zdjęcia EXIF",
      "Włącz zachowanie tylko daty zdjęcia z JPEG/PNG/WebP przy eksporcie JPEG/PNG/WebP, bez GPS i innych tagów. Przeciąganie sprawdza tylko pierwszy MiB."
    ],
    [
      "Powiększenie podglądu",
      "Powiększaj i przesuwaj tylko podgląd; eksport się nie zmienia."
    ],
    [
      "Swobodne kadrowanie",
      "Wybierz swobodne kadrowanie, szerokość, wysokość i położenie X/Y; eksport używa tego samego kadru."
    ],
    [
      "Widok galerii",
      "Wybierz siatkę lub listę dla wybranej kolekcji."
    ],
    [
      "Rozkład ocen",
      "Statystyki ocen tylko wybranej kolekcji."
    ],
    [
      "Zainstalowane drukarki · Photo Studio",
      "Wybierz zainstalowaną drukarkę lub systemowe okno drukowania edytowanego zdjęcia."
    ],
    [
      "Zainstalowane drukarki · Collage Studio",
      "Wykryj zainstalowane drukarki i drukuj kolaże po potwierdzeniu."
    ],
    [
      "Podgląd wydruku zdjęcia",
      "Zobacz edytowane zdjęcie na wybranym papierze bez drukowania i zapisywania."
    ],
    [
      "Kopie wirtualne",
      "Lokalne wersje edycji tego samego zdjęcia bez zmiany oryginału."
    ],
    [
      "Arkusz kontaktowy",
      "Wybierz arkusz kontaktowy dla podpisów pod zdjęciami."
    ],
    [
      "Kolaż zdjęć",
      "2–12 zdjęć, układy, podpisy, eksport i projekty."
    ]
  ],
  "nl": [
    [
      "Nevel verwijderen",
      "Positieve waarden verminderen de geschatte neutrale sluier; negatieve voegen nevel toe. Globale aanpassing, geen dieptekaart."
    ],
    [
      "Filmkorrel",
      "Pas hoeveelheid en grootte van korrel aan. Nul laat pixels onveranderd. Voorbeeld en export delen verwerking."
    ],
    [
      "Selectieve HSL",
      "Pas tint, verzadiging en lichtheid aan in zes vloeiend gemengde kleurbereiken. Dezelfde verwerking voor voorbeeld en export."
    ],
    [
      "EXIF-opnamedatum behouden",
      "Kies behoud van alleen opnamedatum uit JPEG/PNG/WebP bij JPEG/PNG/WebP-export, geen GPS of andere tags. Slepen controleert alleen de eerste MiB."
    ],
    [
      "Zoom fotovoorbeeld",
      "Zoom en verschuif alleen het voorbeeld; export blijft onveranderd."
    ],
    [
      "Vrij bijsnijden",
      "Kies vrij bijsnijden, breedte, hoogte en X/Y-positie; export gebruikt dezelfde uitsnede."
    ],
    [
      "Galerijweergave",
      "Kies raster of lijst voor de geselecteerde collectie."
    ],
    [
      "Beoordelingsverdeling",
      "Beoordelingsstatistieken alleen voor de geselecteerde collectie."
    ],
    [
      "Geïnstalleerde printers · Photo Studio",
      "Kies een geïnstalleerde printer of het systeemafdrukvenster voor de bewerkte foto."
    ],
    [
      "Geïnstalleerde printers · Collage Studio",
      "Detecteer printers en druk collages na bevestiging af."
    ],
    [
      "Fotoafdrukvoorbeeld",
      "Bekijk de bewerkte foto op gekozen papier zonder afdrukken of opslaan."
    ],
    [
      "Virtuele kopieën",
      "Lokale bewerkingsversies van dezelfde foto zonder het origineel te wijzigen."
    ],
    [
      "Contactblad",
      "Kies contactblad voor bijschriften onder de foto's."
    ],
    [
      "Fotocollage",
      "2–12 foto's, indelingen, bijschriften, export en projecten."
    ]
  ],
  "sv": [
    [
      "Ta bort dis",
      "Positiva värden minskar uppskattad neutral slöja; negativa lägger till dis. Global justering, inte djupkarta."
    ],
    [
      "Filmkorn",
      "Justera kornmängd och storlek. Noll lämnar pixlar oförändrade. Förhandsvisning och export delar bearbetning."
    ],
    [
      "Selektiv HSL",
      "Justera nyans, mättnad och ljushet i sex mjukt blandade färgområden. Samma bearbetning för förhandsvisning och export."
    ],
    [
      "Behåll EXIF-fotodatum",
      "Välj att endast behålla fotodatum från JPEG/PNG/WebP i JPEG/PNG/WebP-exporter, inte GPS eller andra taggar. Dra och släpp kontrollerar bara första MiB."
    ],
    [
      "Zoom i fotoförhandsvisning",
      "Zooma och panorera endast förhandsvisningen; exporten ändras inte."
    ],
    [
      "Fri beskärning",
      "Välj fri beskärning, bredd, höjd och X/Y-position; export använder samma beskärning."
    ],
    [
      "Gallerivy",
      "Välj rutnät eller lista för vald samling."
    ],
    [
      "Betygsfördelning",
      "Betygsstatistik endast för vald samling."
    ],
    [
      "Installerade skrivare · Photo Studio",
      "Välj installerad skrivare eller systemets utskriftsdialog för redigerat foto."
    ],
    [
      "Installerade skrivare · Collage Studio",
      "Hitta installerade skrivare och skriv ut collage efter bekräftelse."
    ],
    [
      "Förhandsvisa fotoutskrift",
      "Förhandsvisa redigerat foto på valt papper utan utskrift eller sparning."
    ],
    [
      "Virtuella kopior",
      "Lokala redigeringsversioner av samma foto utan att ändra originalet."
    ],
    [
      "Kontaktkarta",
      "Välj kontaktkarta för bildtexter under fotona."
    ],
    [
      "Fotocollage",
      "2–12 foton, layouter, bildtexter, export och projekt."
    ]
  ],
  "da": [
    [
      "Fjern dis",
      "Positive værdier mindsker anslået neutralt slør; negative tilføjer dis. Global justering, ikke dybdekort."
    ],
    [
      "Filmkorn",
      "Justér mængde og størrelse af korn. Nul ændrer ikke pixels. Forhåndsvisning og eksport deler behandling."
    ],
    [
      "Selektiv HSL",
      "Justér nuance, mætning og lyshed i seks blødt blandede farveområder. Samme behandling ved forhåndsvisning og eksport."
    ],
    [
      "Bevar EXIF-optagedato",
      "Vælg kun at bevare optagedato fra JPEG/PNG/WebP i JPEG/PNG/WebP-eksport, ikke GPS eller andre tags. Træk og slip kontrollerer kun første MiB."
    ],
    [
      "Zoom i fotoforhåndsvisning",
      "Zoom og flyt kun forhåndsvisningen; eksport ændres ikke."
    ],
    [
      "Fri beskæring",
      "Vælg fri beskæring, bredde, højde og X/Y-position; eksport bruger samme beskæring."
    ],
    [
      "Gallerivisning",
      "Vælg gitter eller liste for valgt samling."
    ],
    [
      "Bedømmelsesfordeling",
      "Bedømmelsesstatistik kun for valgt samling."
    ],
    [
      "Installerede printere · Photo Studio",
      "Vælg installeret printer eller systemets udskriftsdialog til redigeret foto."
    ],
    [
      "Installerede printere · Collage Studio",
      "Find installerede printere og udskriv collager efter bekræftelse."
    ],
    [
      "Forhåndsvis fotoudskrift",
      "Se redigeret foto på valgt papir uden udskrivning eller lagring."
    ],
    [
      "Virtuelle kopier",
      "Lokale redigeringsversioner af samme foto uden at ændre originalen."
    ],
    [
      "Kontaktark",
      "Vælg kontaktark til billedtekster under fotos."
    ],
    [
      "Fotocollage",
      "2–12 fotos, layouts, billedtekster, eksport og projekter."
    ]
  ],
  "no": [
    [
      "Fjern dis",
      "Positive verdier reduserer anslått nøytralt slør; negative tilfører dis. Global justering, ikke dybdekart."
    ],
    [
      "Filmkorn",
      "Juster mengde og størrelse på korn. Null lar pikslene være uendret. Forhåndsvisning og eksport deler behandling."
    ],
    [
      "Selektiv HSL",
      "Juster fargetone, metning og lyshet i seks mykt blandede fargeområder. Samme behandling i forhåndsvisning og eksport."
    ],
    [
      "Behold EXIF-opptaksdato",
      "Velg å beholde kun opptaksdato fra JPEG/PNG/WebP i JPEG/PNG/WebP-eksport, ikke GPS eller andre tagger. Dra og slipp sjekker kun første MiB."
    ],
    [
      "Zoom i fotoforhåndsvisning",
      "Zoom og panorer bare forhåndsvisningen; eksporten endres ikke."
    ],
    [
      "Fri beskjæring",
      "Velg fri beskjæring, bredde, høyde og X/Y-posisjon; eksport bruker samme beskjæring."
    ],
    [
      "Gallerivisning",
      "Velg rutenett eller liste for valgt samling."
    ],
    [
      "Vurderingsfordeling",
      "Vurderingsstatistikk bare for valgt samling."
    ],
    [
      "Installerte skrivere · Photo Studio",
      "Velg installert skriver eller systemets utskriftsdialog for redigert foto."
    ],
    [
      "Installerte skrivere · Collage Studio",
      "Finn installerte skrivere og skriv ut kollasjer etter bekreftelse."
    ],
    [
      "Forhåndsvis fotoutskrift",
      "Se redigert foto på valgt papir uten utskrift eller lagring."
    ],
    [
      "Virtuelle kopier",
      "Lokale redigeringsversjoner av samme foto uten å endre originalen."
    ],
    [
      "Kontaktark",
      "Velg kontaktark for bildetekster under fotoene."
    ],
    [
      "Fotokollasj",
      "2–12 foto, oppsett, bildetekster, eksport og prosjekter."
    ]
  ],
  "fi": [
    [
      "Utuisuuden poisto",
      "Positiiviset arvot vähentävät arvioitua neutraalia huntua; negatiiviset lisäävät utua. Yleissäätö, ei syvyyskarttaa."
    ],
    [
      "Filmirakeisuus",
      "Säädä rakeen määrää ja kokoa. Nolla säilyttää pikselit. Esikatselu ja vienti käyttävät samaa käsittelyä."
    ],
    [
      "Valikoiva HSL",
      "Säädä sävyä, kylläisyyttä ja vaaleutta kuudessa pehmeästi yhdistetyssä värialueessa. Sama käsittely esikatselussa ja viennissä."
    ],
    [
      "Säilytä EXIF-kuvauspäivä",
      "Säilytä halutessasi vain JPEG/PNG/WebP-kuvauspäivä JPEG/PNG/WebP-vienneissä, ei GPS- tai muita tunnisteita. Vedä ja pudota tarkistaa vain ensimmäisen MiB:n."
    ],
    [
      "Kuvan esikatselun zoomaus",
      "Zoomaa ja siirrä vain esikatselua; vienti ei muutu."
    ],
    [
      "Vapaa rajaus",
      "Valitse vapaa rajaus, leveys, korkeus ja X/Y-sijainti; viennissä sama rajaus."
    ],
    [
      "Gallerianäkymä",
      "Valitse ruudukko tai lista valitulle kokoelmalle."
    ],
    [
      "Arvosanajakauma",
      "Vain valitun kokoelman arvosanatilastot."
    ],
    [
      "Asennetut tulostimet · Photo Studio",
      "Valitse asennettu tulostin tai järjestelmän tulostusikkuna muokatulle kuvalle."
    ],
    [
      "Asennetut tulostimet · Collage Studio",
      "Etsi asennetut tulostimet ja tulosta kollaasit vahvistuksen jälkeen."
    ],
    [
      "Kuvatulostuksen esikatselu",
      "Esikatsele muokattua kuvaa valitulla paperilla tulostamatta tai tallentamatta."
    ],
    [
      "Virtuaalikopiot",
      "Saman kuvan paikalliset muokkausversiot muuttamatta alkuperäistä."
    ],
    [
      "Kontaktivedos",
      "Valitse kontaktivedos kuvateksteille kuvien alla."
    ],
    [
      "Kuvakollaasi",
      "2–12 kuvaa, asettelut, kuvatekstit, vienti ja projektit."
    ]
  ],
  "cs": [
    [
      "Odstranění závoje",
      "Kladné hodnoty snižují odhadovaný neutrální závoj; záporné přidávají opar. Globální úprava, ne hloubková mapa."
    ],
    [
      "Filmové zrno",
      "Upravte množství a velikost zrna. Nula nemění pixely. Náhled a export sdílejí zpracování."
    ],
    [
      "Selektivní HSL",
      "Upravte odstín, sytost a světlost v šesti plynule míchaných barevných oblastech. Stejné zpracování náhledu a exportu."
    ],
    [
      "Zachovat datum pořízení EXIF",
      "Volitelně zachovejte pouze datum pořízení JPEG/PNG/WebP v exportech JPEG/PNG/WebP, nikoli GPS či jiné tagy. Přetažení kontroluje jen první MiB."
    ],
    [
      "Zoom náhledu fotografie",
      "Přibližujte a posouvejte pouze náhled; export zůstává stejný."
    ],
    [
      "Volný ořez",
      "Vyberte volný ořez, šířku, výšku a polohu X/Y; export používá stejný ořez."
    ],
    [
      "Zobrazení galerie",
      "Vyberte mřížku nebo seznam pro vybranou kolekci."
    ],
    [
      "Rozložení hodnocení",
      "Statistika hodnocení pouze vybrané kolekce."
    ],
    [
      "Nainstalované tiskárny · Photo Studio",
      "Vyberte nainstalovanou tiskárnu nebo systémový tiskový dialog pro upravenou fotografii."
    ],
    [
      "Nainstalované tiskárny · Collage Studio",
      "Vyhledejte tiskárny a tiskněte koláže po potvrzení."
    ],
    [
      "Náhled tisku fotografie",
      "Prohlédněte upravenou fotografii na vybraném papíru bez tisku či ukládání."
    ],
    [
      "Virtuální kopie",
      "Místní verze úprav stejné fotografie bez změny originálu."
    ],
    [
      "Kontaktní arch",
      "Vyberte kontaktní arch pro popisky pod fotografiemi."
    ],
    [
      "Fotografická koláž",
      "2–12 fotografií, rozložení, popisky, export a projekty."
    ]
  ],
  "sk": [
    [
      "Odstránenie závoja",
      "Kladné hodnoty znižujú odhadovaný neutrálny závoj; záporné pridávajú opar. Globálna úprava, nie hĺbková mapa."
    ],
    [
      "Filmové zrno",
      "Upravte množstvo a veľkosť zrna. Nula nemení pixely. Náhľad a export zdieľajú spracovanie."
    ],
    [
      "Selektívne HSL",
      "Upravte odtieň, sýtosť a svetlosť v šiestich plynule miešaných farebných oblastiach. Rovnaké spracovanie náhľadu a exportu."
    ],
    [
      "Zachovať dátum zhotovenia EXIF",
      "Voliteľne zachovajte iba dátum zhotovenia JPEG/PNG/WebP v exportoch JPEG/PNG/WebP, nie GPS či iné tagy. Pretiahnutie kontroluje len prvý MiB."
    ],
    [
      "Zoom náhľadu fotografie",
      "Približujte a posúvajte iba náhľad; export zostáva rovnaký."
    ],
    [
      "Voľný orez",
      "Vyberte voľný orez, šírku, výšku a polohu X/Y; export používa rovnaký orez."
    ],
    [
      "Zobrazenie galérie",
      "Vyberte mriežku alebo zoznam pre vybranú kolekciu."
    ],
    [
      "Rozloženie hodnotení",
      "Štatistika hodnotení iba vybranej kolekcie."
    ],
    [
      "Nainštalované tlačiarne · Photo Studio",
      "Vyberte nainštalovanú tlačiareň alebo systémový dialóg tlače pre upravenú fotografiu."
    ],
    [
      "Nainštalované tlačiarne · Collage Studio",
      "Vyhľadajte tlačiarne a tlačte koláže po potvrdení."
    ],
    [
      "Náhľad tlače fotografie",
      "Prezrite upravenú fotografiu na vybranom papieri bez tlače či ukladania."
    ],
    [
      "Virtuálne kópie",
      "Miestne verzie úprav rovnakej fotografie bez zmeny originálu."
    ],
    [
      "Kontaktný hárok",
      "Vyberte kontaktný hárok pre popisy pod fotografiami."
    ],
    [
      "Fotografická koláž",
      "2–12 fotografií, rozloženia, popisy, export a projekty."
    ]
  ],
  "hu": [
    [
      "Páramentesítés",
      "Pozitív értékek csökkentik a becsült semleges fátylat; negatívak párát adnak. Globális beállítás, nem mélységtérkép."
    ],
    [
      "Filmszemcse",
      "Állítsa be a szemcse mennyiségét és méretét. Nulla esetén a képpontok változatlanok. Az előnézet és export azonos feldolgozást használ."
    ],
    [
      "Szelektív HSL",
      "Állítsa be a színárnyalatot, telítettséget és világosságot hat finoman kevert színtartományban. Azonos előnézeti és exportfeldolgozás."
    ],
    [
      "EXIF-felvételi dátum megtartása",
      "Opcionálisan csak a JPEG/PNG/WebP felvételi dátumát tartsa meg JPEG/PNG/WebP-exportban, GPS vagy más címke nélkül. A húzás csak az első MiB-t ellenőrzi."
    ],
    [
      "Fotóelőnézet nagyítása",
      "Csak az előnézetet nagyítsa és mozgassa; az export változatlan."
    ],
    [
      "Szabad vágás",
      "Válasszon szabad vágást, szélességet, magasságot és X/Y-helyzetet; az export ugyanazt a vágást használja."
    ],
    [
      "Galérianézet",
      "Válasszon rácsot vagy listát a kijelölt gyűjteményhez."
    ],
    [
      "Értékeléseloszlás",
      "Csak a kiválasztott gyűjtemény értékelési statisztikái."
    ],
    [
      "Telepített nyomtatók · Photo Studio",
      "Válasszon telepített nyomtatót vagy rendszer-nyomtatási párbeszédablakot a szerkesztett fotóhoz."
    ],
    [
      "Telepített nyomtatók · Collage Studio",
      "Keresse meg a telepített nyomtatókat, és megerősítés után nyomtasson kollázsokat."
    ],
    [
      "Fotónyomtatási előnézet",
      "Tekintse meg a szerkesztett fotót a kiválasztott papíron nyomtatás vagy mentés nélkül."
    ],
    [
      "Virtuális másolatok",
      "Ugyanazon fotó helyi szerkesztési verziói az eredeti módosítása nélkül."
    ],
    [
      "Kontaktlap",
      "Válasszon kontaktlapot a fotók alatti képaláírásokhoz."
    ],
    [
      "Fotókollázs",
      "2–12 fotó, elrendezések, képaláírások, export és projektek."
    ]
  ],
  "ro": [
    [
      "Reducere ceață",
      "Valorile pozitive reduc voalul neutru estimat; cele negative adaugă ceață. Ajustare globală, nu hartă de adâncime."
    ],
    [
      "Granulație de film",
      "Reglați cantitatea și dimensiunea granulației. Zero păstrează pixelii. Previzualizarea și exportul folosesc aceeași procesare."
    ],
    [
      "HSL selectiv",
      "Reglați nuanța, saturația și luminozitatea în șase intervale cromatice amestecate gradual. Aceeași procesare la previzualizare și export."
    ],
    [
      "Păstrează data capturii EXIF",
      "Activați păstrarea doar a datei capturii JPEG/PNG/WebP în exporturi JPEG/PNG/WebP, fără GPS sau alte etichete. Tragerea verifică doar primul MiB."
    ],
    [
      "Zoom previzualizare foto",
      "Măriți și deplasați doar previzualizarea; exportul rămâne neschimbat."
    ],
    [
      "Decupare liberă",
      "Alegeți decupare liberă, lățime, înălțime și poziție X/Y; exportul folosește aceeași decupare."
    ],
    [
      "Vizualizare galerie",
      "Alegeți grilă sau listă pentru colecția selectată."
    ],
    [
      "Distribuția evaluărilor",
      "Statistici de evaluare doar pentru colecția selectată."
    ],
    [
      "Imprimante instalate · Photo Studio",
      "Alegeți o imprimantă instalată sau dialogul de imprimare al sistemului pentru fotografia editată."
    ],
    [
      "Imprimante instalate · Collage Studio",
      "Detectați imprimantele instalate și imprimați colaje după confirmare."
    ],
    [
      "Previzualizare imprimare foto",
      "Previzualizați fotografia editată pe hârtia aleasă fără imprimare sau salvare."
    ],
    [
      "Copii virtuale",
      "Versiuni locale de editare ale aceleiași fotografii fără modificarea originalului."
    ],
    [
      "Foaie de contact",
      "Alegeți foaia de contact pentru legende sub fotografii."
    ],
    [
      "Colaj foto",
      "2–12 fotografii, aspecte, legende, export și proiecte."
    ]
  ],
  "uk": [
    [
      "Усунення серпанку",
      "Додатні значення зменшують оцінену нейтральну пелену; від’ємні додають серпанок. Глобальне коригування, не карта глибини."
    ],
    [
      "Плівкове зерно",
      "Налаштуйте кількість і розмір зерна. Нуль залишає пікселі незмінними. Перегляд і експорт використовують однакову обробку."
    ],
    [
      "Вибіркове HSL",
      "Налаштуйте відтінок, насиченість і світлість у шести плавно змішаних діапазонах кольорів. Однакова обробка перегляду й експорту."
    ],
    [
      "Зберегти дату знімання EXIF",
      "За бажанням зберігайте лише дату знімання JPEG/PNG/WebP в експорті JPEG/PNG/WebP, без GPS чи інших тегів. Перетягування перевіряє лише перший МіБ."
    ],
    [
      "Масштаб попереднього перегляду",
      "Масштабуйте й переміщуйте лише перегляд; експорт незмінний."
    ],
    [
      "Вільне обрізання",
      "Виберіть вільне обрізання, ширину, висоту й позицію X/Y; експорт використовує те саме обрізання."
    ],
    [
      "Подання галереї",
      "Виберіть сітку або список для вибраної колекції."
    ],
    [
      "Розподіл оцінок",
      "Статистика оцінок лише вибраної колекції."
    ],
    [
      "Встановлені принтери · Photo Studio",
      "Виберіть встановлений принтер або системне вікно друку відредагованого фото."
    ],
    [
      "Встановлені принтери · Collage Studio",
      "Знайдіть встановлені принтери й друкуйте колажі після підтвердження."
    ],
    [
      "Попередній перегляд фотодруку",
      "Перегляньте відредаговане фото на вибраному папері без друку чи збереження."
    ],
    [
      "Віртуальні копії",
      "Локальні версії редагування того самого фото без зміни оригіналу."
    ],
    [
      "Контактний аркуш",
      "Виберіть контактний аркуш для підписів під фотографіями."
    ],
    [
      "Фотоколаж",
      "2–12 фото, макети, підписи, експорт і проєкти."
    ]
  ]
};
// R5: final detailed gallery guidance, including resource and privacy boundaries.
const photoGalleryGuideLocales={
  "fr": [
    "Galerie de photos",
    "L’ouverture TIFF/TIF, les miniatures et l’export par lot utilisent FFmpeg (une page, RVB/gris 8 bits, jusqu’à 16 MP / 64 MiB, orientation normale ; miniatures jusqu’à 8 MP / 8 MiB ; pas de RAW/ICC). Les copies TIFF numérotées conservent les octets originaux. Sélectionnez jusqu’à 96 images locales ou un dossier ; filtrez, triez, passez à la photo précédente/suivante et attribuez des notes locales de 0–5 avec filtre de note minimale sans modifier les fichiers. Comparez avant/après côte à côte sur la même photo et réglez la perspective horizontale/verticale avec les curseurs. Pour les yeux rouges, sélectionnez un point et un rayon après la géométrie. Utilisez jusqu’à huit masques radiaux d’exposition et de saturation à contours progressifs après la géométrie. Pour la retouche locale, sélectionnez source et cible après la géométrie, avec clonage ou correspondance de ton. Ajoutez un filigrane textuel avec position, couleur, taille et opacité, annulez et exportez dans un nouveau fichier. Le diaporama avance dans les images filtrées toutes les 3 secondes sans boucle, s’arrête à l’interaction ou en quittant l’onglet, et ne démarre pas avec des modifications non enregistrées. Miniatures limitées JPEG/PNG, WebP/BMP/GIF statiques et AVIF simple. Exportez la photo modifiée en PDF sur une page A4/A5/Letter/4×6 avec orientation, marges et ajustement/recadrage. Choisissez une recette nommée et exportez la collection filtrée dans de nouveaux fichiers, ou créez des copies numérotées identiques octet par octet avec un préfixe (jusqu’à 16 MP / 64 MiB par entrée statique, selon les limites de ressources). Les originaux restent inchangés."
  ],
  "de": [
    "Fotogalerie",
    "TIFF/TIF-Öffnen, Galerieminiaturen und Stapelexport nutzen FFmpeg (einseitig, 8-Bit-RGB/Grau, bis 16 MP / 64 MiB, normale Ausrichtung; Miniaturen bis 8 MP / 8 MiB; kein RAW/ICC). Nummerierte TIFF-Kopien behalten die Originalbytes. Wählen Sie bis zu 96 lokale Bilder oder einen Ordner, filtern und sortieren Sie, wechseln Sie zum vorherigen/nächsten Foto und vergeben Sie lokal gespeicherte Bewertungen von 0–5 mit Mindestbewertungsfilter, ohne Dateien zu ändern. Vergleichen Sie Vorher/Nachher nebeneinander am selben Foto und stellen Sie horizontale/vertikale Perspektive per Schieberegler ein. Für rote Augen wählen Sie nach der Geometrie Punkt und Radius. Verwenden Sie danach bis zu acht radiale Belichtungs- und Sättigungsmasken mit weichen Rändern. Wählen Sie für die lokale Retusche Quelle und Ziel nach der Geometrie, mit Klonen oder Tonabgleich. Fügen Sie ein Textwasserzeichen mit Position, Farbe, Größe und Deckkraft hinzu, nutzen Sie Rückgängig und exportieren Sie in eine neue Datei. Die Diashow zeigt gefilterte Bilder alle 3 Sekunden ohne Schleife, stoppt bei Interaktion oder Verlassen des Tabs und startet nicht bei ungespeicherten Änderungen. Begrenzte Miniaturen für JPEG/PNG, statisches WebP/BMP/GIF und einfaches AVIF. Exportieren Sie das bearbeitete Foto auf eine einzelne PDF-Seite A4/A5/Letter/4×6 mit Ausrichtung, Rändern und Einpassen/Zuschneiden. Wählen Sie ein benanntes Rezept und exportieren Sie die gefilterte Sammlung als neue Dateien oder erstellen Sie nummerierte byteidentische Kopien mit Präfix (bis 16 MP / 64 MiB pro statischer Eingabe, abhängig von Ressourcengrenzen). Originale bleiben unverändert."
  ],
  "es": [
    "Galería de fotos",
    "La apertura TIFF/TIF, las miniaturas y la exportación por lotes usan FFmpeg (una página, RGB/gris de 8 bits, hasta 16 MP / 64 MiB, orientación normal; miniaturas hasta 8 MP / 8 MiB; no RAW/ICC). Las copias TIFF numeradas conservan los bytes originales. Selecciona hasta 96 imágenes locales o una carpeta, filtra, ordena, navega a la foto anterior/siguiente y asigna valoraciones locales de 0–5 con filtro mínimo sin modificar archivos. Compara antes/después en paralelo en la misma foto y ajusta perspectiva horizontal/vertical con los deslizadores. Para ojos rojos, selecciona punto y radio después de la geometría. Usa hasta ocho máscaras radiales de exposición y saturación con bordes difuminados después de la geometría. Para retoque puntual, elige origen y destino después de la geometría, con clonación o igualación tonal. Añade marca de agua de texto con posición, color, tamaño y opacidad, deshaz y exporta un archivo nuevo. La presentación avanza por imágenes filtradas cada 3 segundos sin bucle, se detiene al interactuar o salir de la pestaña y no empieza con cambios sin guardar. Miniaturas limitadas JPEG/PNG, WebP/BMP/GIF estáticos y AVIF simple. Exporta la foto editada a una sola página PDF A4/A5/Letter/4×6 con orientación, márgenes y ajuste/recorte. Elige receta con nombre y exporta la colección filtrada como archivos nuevos o crea copias numeradas idénticas byte a byte con prefijo (hasta 16 MP / 64 MiB por entrada estática, según límites de recursos). Los originales no cambian."
  ],
  "it": [
    "Galleria fotografica",
    "Apertura TIFF/TIF, miniature ed esportazione in serie usano FFmpeg (pagina singola, RGB/grigio 8 bit, fino a 16 MP / 64 MiB, orientamento normale; miniature fino a 8 MP / 8 MiB; non RAW/ICC). Le copie TIFF numerate conservano i byte originali. Seleziona fino a 96 immagini locali o una cartella, filtra, ordina, passa alla foto precedente/successiva e assegna valutazioni locali 0–5 con filtro minimo senza modificare i file. Confronta prima/dopo affiancati sulla stessa foto e regola prospettiva orizzontale/verticale con i cursori. Per occhi rossi, seleziona punto e raggio dopo la geometria. Usa fino a otto maschere radiali di esposizione e saturazione con bordi sfumati dopo la geometria. Per ritocco puntuale, scegli origine e destinazione dopo la geometria, con clonazione o corrispondenza tonale. Aggiungi filigrana testuale con posizione, colore, dimensione e opacità, annulla ed esporta in un nuovo file. La presentazione avanza tra le immagini filtrate ogni 3 secondi senza ripetizione, si ferma all’interazione o uscendo dalla scheda e non parte con modifiche non salvate. Miniature limitate JPEG/PNG, WebP/BMP/GIF statici e AVIF semplice. Esporta la foto modificata su una singola pagina PDF A4/A5/Letter/4×6 con orientamento, margini e adattamento/ritaglio. Scegli una ricetta con nome ed esporta la raccolta filtrata in nuovi file o crea copie numerate identiche byte per byte con prefisso (fino a 16 MP / 64 MiB per input statico, secondo i limiti delle risorse). Gli originali restano invariati."
  ],
  "pt": [
    "Galeria de fotografias",
    "A abertura TIFF/TIF, miniaturas e exportação em lote utilizam FFmpeg (página única, RGB/cinzento 8 bits, até 16 MP / 64 MiB, orientação normal; miniaturas até 8 MP / 8 MiB; não RAW/ICC). Cópias TIFF numeradas preservam os bytes originais. Selecione até 96 imagens locais ou uma pasta, filtre, ordene, navegue para a foto anterior/seguinte e atribua classificações locais de 0–5 com filtro mínimo sem alterar ficheiros. Compare antes/depois lado a lado na mesma foto e ajuste a perspetiva horizontal/vertical com os cursores. Para olhos vermelhos, selecione ponto e raio após geometria. Utilize até oito máscaras radiais de exposição e saturação com bordas suavizadas após geometria. Para retoque pontual, escolha origem e destino após geometria, com clonagem ou correspondência tonal. Adicione marca de água de texto com posição, cor, tamanho e opacidade, anule e exporte para novo ficheiro. A apresentação avança nas imagens filtradas a cada 3 segundos sem repetição, para ao interagir ou sair do separador e não inicia com alterações não guardadas. Miniaturas limitadas JPEG/PNG, WebP/BMP/GIF estáticos e AVIF simples. Exporte a foto editada para uma página PDF A4/A5/Letter/4×6 com orientação, margens e ajuste/recorte. Escolha receita nomeada e exporte a coleção filtrada como novos ficheiros ou crie cópias numeradas idênticas byte a byte com prefixo (até 16 MP / 64 MiB por entrada estática, sujeito a limites de recursos). Os originais não são alterados."
  ],
  "ru": [
    "Фотогалерея",
    "Открытие TIFF/TIF, миниатюры и пакетный экспорт используют FFmpeg (одна страница, 8-бит RGB/серый, до 16 MP / 64 MiB, нормальная ориентация; миниатюры до 8 MP / 8 MiB; не RAW/ICC). Нумерованные TIFF-копии сохраняют исходные байты. Выберите до 96 локальных изображений или папку, фильтруйте, сортируйте, переходите к предыдущему/следующему фото и задавайте локальные оценки 0–5 с фильтром минимальной оценки без изменения файлов. Сравнивайте до/после рядом на одном фото и регулируйте горизонтальную/вертикальную перспективу ползунками. Для красных глаз выберите точку и радиус после геометрии. После геометрии используйте до восьми радиальных масок экспозиции и насыщенности с мягкими краями. Для точечной ретуши выберите источник и цель после геометрии, с клонированием или согласованием тона. Добавьте текстовый водяной знак с позицией, цветом, размером и непрозрачностью, отменяйте и экспортируйте в новый файл. Слайд-шоу листает отфильтрованные изображения каждые 3 секунды без повтора, останавливается при взаимодействии или выходе из вкладки и не запускается при несохранённых изменениях. Ограниченные миниатюры JPEG/PNG, статических WebP/BMP/GIF и простых AVIF. Экспортируйте отредактированное фото на одну PDF-страницу A4/A5/Letter/4×6 с ориентацией, полями и вписыванием/обрезкой. Выберите именованный рецепт и экспортируйте отфильтрованную коллекцию в новые файлы или создайте нумерованные побайтово идентичные копии с префиксом (до 16 MP / 64 MiB на статический вход с учётом ресурсов). Оригиналы остаются неизменными."
  ],
  "tr": [
    "Fotoğraf galerisi",
    "TIFF/TIF açma, galeri küçük resimleri ve toplu dışa aktarma FFmpeg kullanır (tek sayfa, 8 bit RGB/gri, 16 MP / 64 MiB'ye kadar, normal yön; küçük resimler 8 MP / 8 MiB'ye kadar; RAW/ICC değil). Numaralı TIFF kopyaları orijinal baytları korur. En fazla 96 yerel görüntü veya klasör seçin; filtreleyin, sıralayın, önceki/sonraki fotoğrafa geçin ve dosyaları değiştirmeden en düşük puan filtresiyle yerel 0–5 puanlar verin. Aynı fotoğrafı önce/sonra yan yana karşılaştırın, yatay/dikey perspektifi kaydırıcılarla ayarlayın. Kırmızı göz için geometriden sonra nokta ve yarıçap seçin. Geometriden sonra yumuşak kenarlı en fazla sekiz radyal pozlama ve doygunluk maskesi kullanın. Noktasal rötuş için geometriden sonra kaynak ve hedef seçin; klonlama veya ton eşleştirme kullanın. Konum, renk, boyut ve opaklıkla metin filigranı ekleyin, geri alın ve yeni dosyaya aktarın. Slayt gösterisi filtrelenmiş görüntülerde 3 saniyede bir döngüsüz ilerler, etkileşimde veya sekmeden ayrılınca durur ve kaydedilmemiş değişikliklerle başlamaz. Sınırlı JPEG/PNG, statik WebP/BMP/GIF ve basit AVIF küçük resimleri. Düzenlenen fotoğrafı yön, kenar boşlukları ve sığdırma/kırpma ayarlarıyla tek A4/A5/Letter/4×6 PDF sayfasına aktarın. Adlandırılmış tarif seçip filtreli koleksiyonu yeni dosyalar olarak aktarın veya ön ekli numaralı bayt özdeş kopyalar oluşturun (statik girdi başına 16 MP / 64 MiB'ye kadar, kaynak sınırlarına bağlı). Orijinaller değişmez."
  ],
  "pl": [
    "Galeria zdjęć",
    "Otwieranie TIFF/TIF, miniatury i eksport wsadowy używają FFmpeg (jedna strona, RGB/szarość 8 bitów, do 16 MP / 64 MiB, normalna orientacja; miniatury do 8 MP / 8 MiB; nie RAW/ICC). Numerowane kopie TIFF zachowują oryginalne bajty. Wybierz do 96 lokalnych obrazów lub folder, filtruj, sortuj, przechodź do poprzedniego/następnego zdjęcia i zapisuj lokalne oceny 0–5 z filtrem oceny minimalnej bez zmiany plików. Porównuj przed/po obok siebie na tym samym zdjęciu i reguluj perspektywę poziomą/pionową suwakami. Przy czerwonych oczach wybierz punkt i promień po geometrii. Użyj do ośmiu radialnych masek ekspozycji i nasycenia o miękkich krawędziach po geometrii. Do retuszu punktowego wybierz źródło i cel po geometrii, z klonowaniem lub dopasowaniem tonu. Dodaj tekstowy znak wodny z położeniem, kolorem, rozmiarem i kryciem, cofaj i eksportuj do nowego pliku. Pokaz slajdów przechodzi przez filtrowane obrazy co 3 sekundy bez pętli, zatrzymuje się przy interakcji lub opuszczeniu karty i nie startuje przy niezapisanych zmianach. Ograniczone miniatury JPEG/PNG, statycznych WebP/BMP/GIF i prostych AVIF. Eksportuj edytowane zdjęcie do jednej strony PDF A4/A5/Letter/4×6 z orientacją, marginesami i dopasowaniem/kadrowaniem. Wybierz nazwaną recepturę i eksportuj filtrowaną kolekcję jako nowe pliki lub twórz numerowane kopie identyczne bajtowo z prefiksem (do 16 MP / 64 MiB na statyczne wejście, w granicach zasobów). Oryginały pozostają bez zmian."
  ],
  "nl": [
    "Fotogalerij",
    "TIFF/TIF openen, miniaturen en batch-export gebruiken FFmpeg (één pagina, 8-bit RGB/grijs, tot 16 MP / 64 MiB, normale oriëntatie; miniaturen tot 8 MP / 8 MiB; geen RAW/ICC). Genummerde TIFF-kopieën behouden originele bytes. Selecteer maximaal 96 lokale afbeeldingen of een map, filter, sorteer, ga naar vorige/volgende foto en geef lokaal opgeslagen beoordelingen 0–5 met minimumfilter zonder bestanden te wijzigen. Vergelijk voor/na naast elkaar op dezelfde foto en stel horizontaal/verticaal perspectief in met schuifregelaars. Kies voor rode ogen een punt en straal na geometrie. Gebruik maximaal acht radiale belichtings- en verzadigingsmaskers met zachte randen na geometrie. Kies voor plaatselijke retouche bron en doel na geometrie, met klonen of toonafstemming. Voeg een tekstwatermerk toe met positie, kleur, grootte en dekking, maak ongedaan en exporteer naar nieuw bestand. Diavoorstelling gaat elke 3 seconden door gefilterde afbeeldingen zonder lus, stopt bij interactie of verlaten van tabblad en start niet met onopgeslagen wijzigingen. Begrensde JPEG/PNG-, statische WebP/BMP/GIF- en eenvoudige AVIF-miniaturen. Exporteer bewerkte foto naar één PDF-pagina A4/A5/Letter/4×6 met oriëntatie, marges en passend maken/bijsnijden. Kies benoemd recept en exporteer gefilterde collectie als nieuwe bestanden of maak genummerde byte-identieke kopieën met voorvoegsel (tot 16 MP / 64 MiB per statische invoer, afhankelijk van bronlimieten). Originelen blijven ongewijzigd."
  ],
  "sv": [
    "Fotogalleri",
    "Öppning av TIFF/TIF, miniatyrer och gruppexport använder FFmpeg (en sida, 8-bit RGB/gråskala, upp till 16 MP / 64 MiB, normal orientering; miniatyrer upp till 8 MP / 8 MiB; inte RAW/ICC). Numrerade TIFF-kopior behåller originalets byte. Välj upp till 96 lokala bilder eller en mapp, filtrera, sortera, gå till föregående/nästa foto och ge lokalt sparade betyg 0–5 med minimibetygsfilter utan att ändra filer. Jämför före/efter sida vid sida på samma foto och justera horisontellt/vertikalt perspektiv med reglagen. Välj punkt och radie efter geometri för röda ögon. Använd upp till åtta radiella exponerings- och mättnadsmasker med mjuka kanter efter geometri. Välj källa och mål efter geometri för punktretusch, med kloning eller tonmatchning. Lägg till textvattenstämpel med position, färg, storlek och opacitet, ångra och exportera till ny fil. Bildspelet går genom filtrerade bilder var 3:e sekund utan loop, stannar vid interaktion eller när fliken lämnas och startar inte med osparade ändringar. Begränsade JPEG/PNG-, statiska WebP/BMP/GIF- och enkla AVIF-miniatyrer. Exportera redigerat foto till en PDF-sida A4/A5/Letter/4×6 med orientering, marginaler och anpassning/beskärning. Välj namngivet recept och exportera filtrerad samling som nya filer eller skapa numrerade byteidentiska kopior med prefix (upp till 16 MP / 64 MiB per statisk indata, med resursgränser). Originalen förblir oförändrade."
  ],
  "da": [
    "Fotogalleri",
    "Åbning af TIFF/TIF, miniaturer og batcheksport bruger FFmpeg (én side, 8-bit RGB/grå, op til 16 MP / 64 MiB, normal orientering; miniaturer op til 8 MP / 8 MiB; ikke RAW/ICC). Nummererede TIFF-kopier bevarer de originale bytes. Vælg op til 96 lokale billeder eller en mappe, filtrér, sortér, gå til forrige/næste foto, og giv lokalt gemte bedømmelser 0–5 med minimumsfilter uden at ændre filer. Sammenlign før/efter side om side på samme foto og justér vandret/lodret perspektiv med skyderne. Vælg punkt og radius efter geometri til røde øjne. Brug op til otte radiale eksponerings- og mætningsmasker med bløde kanter efter geometri. Vælg kilde og mål efter geometri til punktretouchering med kloning eller tonetilpasning. Tilføj tekstvandmærke med placering, farve, størrelse og opacitet, fortryd og eksportér til ny fil. Diasshow går gennem filtrerede billeder hvert 3. sekund uden løkke, stopper ved interaktion eller når fanen forlades og starter ikke med ugemte ændringer. Begrænsede JPEG/PNG-, statiske WebP/BMP/GIF- og simple AVIF-miniaturer. Eksportér redigeret foto til én PDF-side A4/A5/Letter/4×6 med orientering, margener og tilpasning/beskæring. Vælg navngiven opskrift og eksportér filtreret samling som nye filer eller opret nummererede byteidentiske kopier med præfiks (op til 16 MP / 64 MiB pr. statisk input, afhængigt af ressourcegrænser). Originalerne forbliver uændrede."
  ],
  "no": [
    "Fotogalleri",
    "Åpning av TIFF/TIF, miniatyrbilder og gruppeeksport bruker FFmpeg (én side, 8-bit RGB/grå, opptil 16 MP / 64 MiB, normal orientering; miniatyrer opptil 8 MP / 8 MiB; ikke RAW/ICC). Nummererte TIFF-kopier bevarer originalens byte. Velg opptil 96 lokale bilder eller en mappe, filtrer, sorter, gå til forrige/neste foto og gi lokalt lagrede vurderinger 0–5 med minimumsfilter uten å endre filer. Sammenlign før/etter side om side på samme foto og juster horisontalt/vertikalt perspektiv med glidebryterne. Velg punkt og radius etter geometri for røde øyne. Bruk opptil åtte radiale eksponerings- og metningsmasker med myke kanter etter geometri. Velg kilde og mål etter geometri for punktretusj med kloning eller tonetilpasning. Legg til tekstvannmerke med posisjon, farge, størrelse og opasitet, angre og eksporter til ny fil. Lysbildefremvisningen går gjennom filtrerte bilder hvert 3. sekund uten løkke, stopper ved samhandling eller når fanen forlates og starter ikke med ulagrede endringer. Begrensede JPEG/PNG-, statiske WebP/BMP/GIF- og enkle AVIF-miniatyrer. Eksporter redigert foto til én PDF-side A4/A5/Letter/4×6 med orientering, marger og tilpasning/beskjæring. Velg navngitt oppskrift og eksporter filtrert samling som nye filer eller opprett nummererte byteidentiske kopier med prefiks (opptil 16 MP / 64 MiB per statisk inndata, underlagt ressursgrenser). Originalene forblir uendret."
  ],
  "fi": [
    "Kuvagalleria",
    "TIFF/TIF-avaus, pikkukuvat ja erävienti käyttävät FFmpeg:tä (yksi sivu, 8-bittinen RGB/harmaa, enintään 16 MP / 64 MiB, normaali suunta; pikkukuvat enintään 8 MP / 8 MiB; ei RAW/ICC). Numeroiduissa TIFF-kopioissa alkuperäiset tavut säilyvät. Valitse enintään 96 paikallista kuvaa tai kansio, suodata, lajittele, siirry edelliseen/seuraavaan kuvaan ja anna paikallisesti tallennetut 0–5 arvosanat vähimmäisarvosanasuodattimella muuttamatta tiedostoja. Vertaa saman kuvan ennen/jälkeen rinnakkain ja säädä vaaka-/pystyperspektiiviä liukusäätimillä. Punasilmäisyyttä varten valitse piste ja säde geometrian jälkeen. Käytä enintään kahdeksaa säteittäistä valotus- ja kylläisyysmaskia pehmeillä reunoilla geometrian jälkeen. Paikkakorjaukseen valitse lähde ja kohde geometrian jälkeen kloonauksella tai sävysovituksella. Lisää tekstivesileima sijainnilla, värillä, koolla ja peittävyydellä, kumoa ja vie uuteen tiedostoon. Diaesitys etenee suodatetuissa kuvissa 3 sekunnin välein ilman silmukkaa, pysähtyy vuorovaikutuksessa tai välilehdeltä poistuttaessa eikä käynnisty tallentamattomilla muutoksilla. Rajatut JPEG/PNG-, staattiset WebP/BMP/GIF- ja yksinkertaiset AVIF-pikkukuvat. Vie muokattu kuva yhdelle A4/A5/Letter/4×6-PDF-sivulle suunta-, marginaali- ja sovitus/rajaussäädöillä. Valitse nimetty resepti ja vie suodatettu kokoelma uusina tiedostoina tai luo numeroituja tavuntarkkoja kopioita etuliitteellä (enintään 16 MP / 64 MiB staattista syötettä kohti resurssirajoitusten mukaan). Alkuperäiset säilyvät muuttumattomina."
  ],
  "cs": [
    "Fotogalerie",
    "Otevírání TIFF/TIF, miniatury a dávkový export používají FFmpeg (jedna stránka, 8bit RGB/šedá, až 16 MP / 64 MiB, normální orientace; miniatury až 8 MP / 8 MiB; ne RAW/ICC). Číslované kopie TIFF zachovávají původní bajty. Vyberte až 96 místních obrázků nebo složku, filtrujte, řaďte, přecházejte na předchozí/další fotografii a přiřazujte místně uložená hodnocení 0–5 s filtrem minima bez změny souborů. Porovnejte před/po vedle sebe na stejné fotografii a upravte vodorovnou/svislou perspektivu posuvníky. Pro červené oči vyberte po geometrii bod a poloměr. Použijte po geometrii až osm radiálních masek expozice a sytosti s měkkými okraji. Pro bodovou retuš vyberte zdroj a cíl po geometrii s klonováním nebo sladěním tónu. Přidejte textový vodoznak s polohou, barvou, velikostí a krytím, použijte krok zpět a exportujte do nového souboru. Prezentace prochází filtrované obrázky každé 3 sekundy bez smyčky, zastaví se při interakci nebo opuštění karty a nespustí se s neuloženými změnami. Omezené miniatury JPEG/PNG, statických WebP/BMP/GIF a jednoduchých AVIF. Exportujte upravenou fotografii na jedinou PDF stránku A4/A5/Letter/4×6 s orientací, okraji a přizpůsobením/ořezem. Vyberte pojmenovaný recept a exportujte filtrovanou kolekci jako nové soubory nebo vytvořte číslované bajtově identické kopie s předponou (až 16 MP / 64 MiB na statický vstup, podle omezení prostředků). Originály zůstávají nezměněny."
  ],
  "sk": [
    "Fotogaléria",
    "Otváranie TIFF/TIF, miniatúry a dávkový export používajú FFmpeg (jedna strana, 8-bit RGB/sivá, až 16 MP / 64 MiB, normálna orientácia; miniatúry až 8 MP / 8 MiB; nie RAW/ICC). Číslované kópie TIFF zachovávajú pôvodné bajty. Vyberte až 96 miestnych obrázkov alebo priečinok, filtrujte, raďte, prechádzajte na predchádzajúcu/ďalšiu fotografiu a priraďujte miestne uložené hodnotenia 0–5 s filtrom minima bez zmeny súborov. Porovnajte pred/po vedľa seba na rovnakej fotografii a upravte vodorovnú/zvislú perspektívu posuvníkmi. Pre červené oči vyberte po geometrii bod a polomer. Použite po geometrii až osem radiálnych masiek expozície a sýtosti s mäkkými okrajmi. Pre bodovú retuš vyberte zdroj a cieľ po geometrii s klonovaním alebo zladením tónu. Pridajte textovú vodotlač s polohou, farbou, veľkosťou a krytím, použite krok späť a exportujte do nového súboru. Prezentácia prechádza filtrované obrázky každé 3 sekundy bez slučky, zastaví sa pri interakcii alebo opustení karty a nespustí sa s neuloženými zmenami. Obmedzené miniatúry JPEG/PNG, statických WebP/BMP/GIF a jednoduchých AVIF. Exportujte upravenú fotografiu na jedinú PDF stranu A4/A5/Letter/4×6 s orientáciou, okrajmi a prispôsobením/orezom. Vyberte pomenovaný recept a exportujte filtrovanú kolekciu ako nové súbory alebo vytvorte číslované bajtovo identické kópie s predponou (až 16 MP / 64 MiB na statický vstup podľa obmedzení prostriedkov). Originály zostávajú nezmenené."
  ],
  "hu": [
    "Fotógaléria",
    "A TIFF/TIF megnyitása, a bélyegképek és a kötegelt export FFmpeg-et használ (egy oldal, 8 bites RGB/szürke, legfeljebb 16 MP / 64 MiB, normál tájolás; bélyegképek legfeljebb 8 MP / 8 MiB; nem RAW/ICC). A számozott TIFF-másolatok megőrzik az eredeti bájtokat. Válasszon legfeljebb 96 helyi képet vagy mappát, szűrjön, rendezzen, lépjen az előző/következő fotóra, és adjon helyben tárolt 0–5 értékeléseket minimumértékelés-szűrővel a fájlok módosítása nélkül. Hasonlítsa össze ugyanazon fotó előtte/utána nézetét egymás mellett, és állítsa be a vízszintes/függőleges perspektívát csúszkákkal. Vörösszemhez válasszon pontot és sugarat a geometria után. Használjon legfeljebb nyolc radiális expozíciós és telítettségi maszkot lágy szélekkel a geometria után. Pontretushoz válasszon forrást és célt a geometria után, klónozással vagy tónusillesztéssel. Adjon szöveges vízjelet pozícióval, színnel, mérettel és átlátszatlansággal, vonja vissza és exportálja új fájlba. A diavetítés 3 másodpercenként halad a szűrt képeken ismétlés nélkül, interakcióra vagy lapváltásra megáll, és mentetlen változtatásokkal nem indul. Korlátozott JPEG/PNG-, statikus WebP/BMP/GIF- és egyszerű AVIF-bélyegképek. Exportálja a szerkesztett képet egyetlen A4/A5/Letter/4×6 PDF-oldalra tájolás-, margó- és illesztés/vágás-beállításokkal. Válasszon elnevezett receptet, és exportálja a szűrt gyűjteményt új fájlokként, vagy hozzon létre számozott bájtpontos másolatokat előtaggal (statikus bemenetenként legfeljebb 16 MP / 64 MiB, az erőforráskorlátok szerint). Az eredetik változatlanok maradnak."
  ],
  "ro": [
    "Galerie foto",
    "Deschiderea TIFF/TIF, miniaturile și exportul în lot folosesc FFmpeg (o singură pagină, RGB/gri pe 8 biți, până la 16 MP / 64 MiB, orientare normală; miniaturi până la 8 MP / 8 MiB; nu RAW/ICC). Copiile TIFF numerotate păstrează octeții originali. Selectați până la 96 de imagini locale sau un dosar, filtrați, sortați, navigați la fotografia anterioară/următoare și atribuiți evaluări locale 0–5 cu filtru minim fără modificarea fișierelor. Comparați înainte/după alăturat pe aceeași fotografie și reglați perspectiva orizontală/verticală cu cursoarele. Pentru ochi roșii, selectați punctul și raza după geometrie. Utilizați până la opt măști radiale de expunere și saturație cu margini estompate după geometrie. Pentru retuș punctual, alegeți sursa și ținta după geometrie, cu clonare sau potrivire tonală. Adăugați filigran text cu poziție, culoare, dimensiune și opacitate, anulați și exportați într-un fișier nou. Prezentarea avansează prin imaginile filtrate la fiecare 3 secunde fără buclă, se oprește la interacțiune sau părăsirea filei și nu pornește cu modificări nesalvate. Miniaturi limitate JPEG/PNG, WebP/BMP/GIF statice și AVIF simplu. Exportați fotografia editată pe o singură pagină PDF A4/A5/Letter/4×6 cu orientare, margini și încadrare/decupare. Alegeți o rețetă denumită și exportați colecția filtrată ca fișiere noi sau creați copii numerotate identice octet cu octet, cu prefix (până la 16 MP / 64 MiB per intrare statică, conform limitelor de resurse). Originalele rămân neschimbate."
  ],
  "uk": [
    "Фотогалерея",
    "Відкриття TIFF/TIF, мініатюри й пакетний експорт використовують FFmpeg (одна сторінка, 8-біт RGB/сірий, до 16 MP / 64 MiB, нормальна орієнтація; мініатюри до 8 MP / 8 MiB; не RAW/ICC). Нумеровані копії TIFF зберігають початкові байти. Виберіть до 96 локальних зображень або папку, фільтруйте, сортуйте, переходьте до попереднього/наступного фото й призначайте локальні оцінки 0–5 із фільтром мінімальної оцінки без зміни файлів. Порівнюйте до/після поруч на тому самому фото й налаштовуйте горизонтальну/вертикальну перспективу повзунками. Для червоних очей виберіть точку й радіус після геометрії. Після геометрії використовуйте до восьми радіальних масок експозиції й насиченості з м’якими краями. Для точкової ретуші виберіть джерело й ціль після геометрії з клонуванням або узгодженням тону. Додайте текстовий водяний знак із позицією, кольором, розміром і непрозорістю, скасовуйте й експортуйте в новий файл. Показ слайдів переходить між відфільтрованими зображеннями кожні 3 секунди без циклу, зупиняється при взаємодії або виході з вкладки й не запускається з незбереженими змінами. Обмежені мініатюри JPEG/PNG, статичних WebP/BMP/GIF і простих AVIF. Експортуйте відредаговане фото на одну PDF-сторінку A4/A5/Letter/4×6 з орієнтацією, полями й вписуванням/обрізанням. Виберіть іменований рецепт і експортуйте відфільтровану колекцію в нові файли або створіть нумеровані побайтово однакові копії з префіксом (до 16 MP / 64 MiB на статичний вхід з урахуванням обмежень ресурсів). Оригінали залишаються незмінними."
  ]
};
function localEntry(lang,target){if(target==='phGalleryPick'&&photoGalleryGuideLocales[lang])return photoGalleryGuideLocales[lang];const photoAdvanced=photoAdvancedGuideLocales[lang]?.[photoAdvancedGuideIds.indexOf(target)];if(photoAdvanced)return photoAdvanced;const photoCore=photoCoreGuideLocales[lang]?.[photoCoreGuideIds.indexOf(target)];if(photoCore)return photoCore;const converterOnline=converterOnlineGuideLocales[lang]?.[converterOnlineGuideIds.indexOf(target)];if(converterOnline)return converterOnline;const converterCore=converterCoreGuideLocales[lang]?.[converterCoreGuideIds.indexOf(target)];if(converterCore)return converterCore;const settingsGuide=settingsGuideLocales[lang]?.[settingsGuideIds.indexOf(target)];if(settingsGuide)return settingsGuide;const videoGuide=videoGuideLocales[lang]?.[videoGuideIds.indexOf(target)];if(videoGuide)return videoGuide;const subtitleGuide=subtitleGuideLocales[lang]?.[subtitleGuideIds.indexOf(target)];if(subtitleGuide)return subtitleGuide;const enhancerGuide=enhancerGuideLocales[lang]?.[enhancerGuideIds.indexOf(target)];if(enhancerGuide)return enhancerGuide;const musicWorkspace=musicWorkspaceGuideLocales[lang]?.[musicWorkspaceGuideIds.indexOf(target)];if(musicWorkspace)return musicWorkspace;const homeMusic=homeMusicGuideLocales[lang]?.[homeMusicGuideIds.indexOf(target)];if(homeMusic)return homeMusic;if(target==='phColorProfile'){const ui=photoProfileUi(lang);return [ui.title,ui.note];}if(target==='enhancerDeviceProfiles'){const ui=deviceProfileUi(lang);return [ui.title,ui.notice];}return metadataLocales[lang]?.[metadataIds.indexOf(target)]||enhancerLocales[lang]?.[enhancerIds.indexOf(target)]||null;}
entries.push(['photo','phCollageHeading','Κολάζ φωτογραφιών','Photo collage','2–12 φωτογραφίες, διάταξη, λεζάντες, εξαγωγή και έργα.','2–12 photos, layouts, captions, export and projects.']);
labelKeys.phCollageHeading='collage.name';
// Search-only, independent of OS locale. Preserve original display text and stable IDs.
const searchLetterFold=Object.freeze({'ı':'i','ß':'ss','ł':'l','ø':'o','æ':'ae','œ':'oe','đ':'d'});
function normalizeGuideText(value){return String(value??'').toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/ς/g,'σ').replace(/[ıßłøæœđ]/g,c=>searchLetterFold[c]);}
function categoryLabel(tab,lang,dictionary={}){
 return tab==='home'?homeUi(lang).title:tab==='subtitles'?subtitleCenterUi(lang).title:dictionary['tab.'+tab]||tabs[tab]?.[lang==='el'?0:1]||'';
}
function list(lang,query='',dictionary={}){
 const el=lang==='el',q=normalizeGuideText(query).trim();
 return entries.map(([tab,target,gr,en,gdesc,edesc])=>{
  const local=localEntry(lang,target||'tab:'+tab),r5=Object.hasOwn(r5Titles,target)?r5Titles[target](lang):null;
  const category=categoryLabel(tab,lang,dictionary),controlLabel=dictionary[labelKeys[target]]||'';
  const collage=target==='phCollageHeading',title=collage&&dictionary['collage.name']||r5||local?.[0]||(el?gr:en);
  const description=collage&&dictionary['collage.hint']||local?.[1]||(el?gdesc:edesc);
  const descriptionLang=collage&&dictionary['collage.hint']?lang:local?lang:el?'el':'en';
  const titleLang=r5&&Object.hasOwn(homeStrings,lang)?lang:collage&&dictionary['collage.name']?lang:descriptionLang;
  return {tab,target,category,title,controlLabel,description,descriptionLang,titleLang,
   search:normalizeGuideText([...tabs[tab],category,controlLabel,title,...(collage?[dictionary['collage.hint']||'']:[]),...(local||[]),...(target==='metadataInferDisplay'?[metadataCacheUi(lang).title,metadataCacheUi('en').title,metadataCacheUi('el').title]:[]),...(target==='layoutSeg'?[mediaShortcutUi(lang).title,mediaShortcutUi('en').title,mediaShortcutUi('el').title]:[]),...(target==='playlistGroupField'?[musicViewEditLabel(lang),musicViewEditLabel('en'),musicViewEditLabel('el'),musicRuleUi(lang).title,musicRuleUi('en').title,musicRuleUi('el').title]:[]),...(r5?[r5Titles[target]('en'),r5Titles[target]('el')]:[]),gr,en,gdesc,edesc].join(' '))};
 }).filter(r=>q.split(/\s+/).every(word=>r.search.includes(word))).sort((a,b)=>Object.keys(tabs).indexOf(a.tab)-Object.keys(tabs).indexOf(b.tab));
}
const guideTitleAliases=new Map(entries.map(([tab,target,gr,en])=>[target||'tab:'+tab,[gr,en]]));
// The document guide stays in tab order; only interactive finder results use relevance.
// Prefer a named destination to incidental mentions in descriptive prose.
function rankedList(lang,query='',dictionary={}){
 const rows=list(lang,query,dictionary),terms=normalizeGuideText(query).trim().split(/\s+/).filter(Boolean);
 if(!terms.length)return rows;
 const phrase=terms.join(' ');
 const score=row=>{
  const names=[row.title,row.controlLabel,...(guideTitleAliases.get(row.target||'tab:'+row.tab)||[]),...(row.target==='metadataInferDisplay'?[metadataCacheUi(lang).title,metadataCacheUi('en').title,metadataCacheUi('el').title]:[]),...(row.target==='layoutSeg'?[mediaShortcutUi(lang).title,mediaShortcutUi('en').title,mediaShortcutUi('el').title]:[]),...(row.target==='playlistGroupField'?[musicViewEditLabel(lang),musicViewEditLabel('en'),musicViewEditLabel('el'),musicRuleUi(lang).title,musicRuleUi('en').title,musicRuleUi('el').title]:[])].map(normalizeGuideText).filter(Boolean);
  const titleWords=names.flatMap(name=>name.split(/[^\p{L}\p{N}]+/u).filter(Boolean));
  const exact=names.some(name=>name===phrase)?10000:0;
  const prefix=names.some(name=>name.startsWith(phrase))?1000:0;
  const contains=names.some(name=>name.includes(phrase))?100:0;
  return exact+prefix+contains+terms.reduce((n,term)=>n+
   (titleWords.includes(term)?12:titleWords.some(word=>word.startsWith(term))?8:names.some(name=>name.includes(term))?4:0),0);
 };
 return rows.map((row,index)=>({row,index,score:score(row)})).sort((a,b)=>b.score-a.score||a.index-b.index).map(x=>x.row);
}
// Map normalized matches back onto complete graphemes so accents and emoji are
// never split. Output plain text parts; the renderer never interprets markup.
function highlightParts(value,query){
 const source=String(value??''),terms=[...new Set(normalizeGuideText(query).trim().split(/\s+/).filter(Boolean))];
 if(!source||!terms.length)return [{text:source,match:false}];
 let normalized='';const starts=[],ends=[];
 for(const {segment,index} of new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(source)){
  const part=normalizeGuideText(segment);normalized+=part;
  for(let i=0;i<part.length;i++){starts.push(index);ends.push(index+segment.length);}
 }
 const ranges=[];
 for(const term of terms){
  for(let at=normalized.indexOf(term);at!==-1;at=normalized.indexOf(term,at+term.length)){
   ranges.push([starts[at],ends[at+term.length-1]]);
  }
 }
 if(!ranges.length)return [{text:source,match:false}];
 ranges.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 const merged=[];
 for(const [start,end] of ranges){const last=merged[merged.length-1];if(last&&start<=last[1])last[1]=Math.max(last[1],end);else merged.push([start,end]);}
 const result=[];let cursor=0;
 for(const [start,end] of merged){if(start>cursor)result.push({text:source.slice(cursor,start),match:false});result.push({text:source.slice(start,end),match:true});cursor=end;}
 if(cursor<source.length)result.push({text:source.slice(cursor),match:false});
 return result;
}

const uiStrings={"el":["Εύρεση λειτουργιών και ρυθμίσεων","Εύρεση","Όλες οι καρτέλες","Καρτέλα","Αναζήτηση οδηγιών","Κατάλογος δυνατοτήτων","Δεν βρέθηκε λειτουργία."],"en":["Find features and settings","Find","All tabs","Tab","Search guide","Feature guide","No features found."],"fr":["Rechercher fonctions et réglages","Rechercher","Tous les onglets","Onglet","Rechercher dans le guide","Guide des fonctions","Aucune fonction trouvée."],"de":["Funktionen und Einstellungen finden","Suchen","Alle Registerkarten","Registerkarte","Anleitung durchsuchen","Funktionsübersicht","Keine Funktion gefunden."],"es":["Buscar funciones y ajustes","Buscar","Todas las pestañas","Pestaña","Buscar en la guía","Guía de funciones","No se encontraron funciones."],"it":["Trova funzioni e impostazioni","Cerca","Tutte le schede","Scheda","Cerca nella guida","Guida alle funzioni","Nessuna funzione trovata."],"pt":["Encontrar funções e definições","Pesquisar","Todos os separadores","Separador","Pesquisar no guia","Guia de funções","Nenhuma função encontrada."],"ru":["Поиск функций и настроек","Поиск","Все вкладки","Вкладка","Поиск в руководстве","Руководство по функциям","Функции не найдены."],"tr":["Özellikleri ve ayarları bul","Ara","Tüm sekmeler","Sekme","Kılavuzda ara","Özellik kılavuzu","Özellik bulunamadı."],"pl":["Znajdź funkcje i ustawienia","Szukaj","Wszystkie karty","Karta","Szukaj w przewodniku","Przewodnik po funkcjach","Nie znaleziono funkcji."],"nl":["Functies en instellingen zoeken","Zoeken","Alle tabbladen","Tabblad","Zoeken in de gids","Functiegids","Geen functies gevonden."],"sv":["Hitta funktioner och inställningar","Sök","Alla flikar","Flik","Sök i guiden","Funktionsguide","Inga funktioner hittades."],"da":["Find funktioner og indstillinger","Søg","Alle faner","Fane","Søg i guiden","Funktionsguide","Ingen funktioner fundet."],"no":["Finn funksjoner og innstillinger","Søk","Alle faner","Fane","Søk i veiledningen","Funksjonsveiledning","Ingen funksjoner funnet."],"fi":["Etsi toimintoja ja asetuksia","Hae","Kaikki välilehdet","Välilehti","Hae oppaasta","Toiminto-opas","Toimintoja ei löytynyt."],"cs":["Najít funkce a nastavení","Hledat","Všechny karty","Karta","Hledat v příručce","Přehled funkcí","Nenalezeny žádné funkce."],"sk":["Nájsť funkcie a nastavenia","Hľadať","Všetky karty","Karta","Hľadať v príručke","Prehľad funkcií","Nenašli sa žiadne funkcie."],"hu":["Funkciók és beállítások keresése","Keresés","Minden lap","Lap","Keresés az útmutatóban","Funkcióútmutató","Nincs találat."],"ro":["Caută funcții și setări","Caută","Toate filele","Filă","Caută în ghid","Ghidul funcțiilor","Nu s-au găsit funcții."],"uk":["Пошук функцій і налаштувань","Пошук","Усі вкладки","Вкладка","Пошук у посібнику","Посібник із функцій","Функцій не знайдено."]};
const extraStrings={"el":["Η επιλογή ανοίγει το εργαλείο χωρίς να εκτελεί ενέργεια.","π.χ. υπότιτλοι, metadata, GPU","Αποτελέσματα","Η καρτέλα δεν φορτώθηκε.","Διαθεσιμότητα λειτουργίας","Οι πειραματικές λειτουργίες έχουν προϋποθέσεις.","Διαγραφή αναζήτησης","Ρυθμίσεις → Εύρεση λειτουργιών: αναζήτηση και μετάβαση στο εργαλείο."],"en":["Selecting a result opens the tool without running an action.","e.g. subtitles, metadata, GPU","Results","Tab failed to load.","Feature availability","Experimental features have prerequisites.","Clear search","Settings → Find features: search and jump to a tool."],"fr":["La sélection ouvre l’outil sans lancer d’action.","p. ex. sous-titres, métadonnées, GPU","Résultats","Impossible de charger l’onglet.","Disponibilité de la fonction","Les fonctions expérimentales ont des prérequis.","Effacer la recherche","Paramètres → Rechercher les fonctions : accéder directement à un outil."],"de":["Die Auswahl öffnet das Werkzeug, ohne eine Aktion auszuführen.","z. B. Untertitel, Metadaten, GPU","Ergebnisse","Registerkarte konnte nicht geladen werden.","Funktionsverfügbarkeit","Experimentelle Funktionen haben Voraussetzungen.","Suche löschen","Einstellungen → Funktionen suchen: direkt zum Werkzeug wechseln."],"es":["La selección abre la herramienta sin ejecutar una acción.","p. ej., subtítulos, metadatos, GPU","Resultados","No se pudo cargar la pestaña.","Disponibilidad de la función","Las funciones experimentales tienen requisitos.","Borrar búsqueda","Ajustes → Buscar funciones: acceder directamente a una herramienta."],"it":["La selezione apre lo strumento senza eseguire azioni.","ad es. sottotitoli, metadati, GPU","Risultati","Impossibile caricare la scheda.","Disponibilità della funzione","Le funzioni sperimentali hanno requisiti.","Cancella ricerca","Impostazioni → Trova funzioni: vai direttamente allo strumento."],"pt":["A seleção abre a ferramenta sem executar uma ação.","ex.: legendas, metadados, GPU","Resultados","Não foi possível carregar o separador.","Disponibilidade da função","As funções experimentais têm requisitos.","Limpar pesquisa","Definições → Encontrar funções: aceder diretamente à ferramenta."],"ru":["Выбор открывает инструмент без выполнения действия.","например, субтитры, метаданные, GPU","Результаты","Не удалось загрузить вкладку.","Доступность функции","У экспериментальных функций есть требования.","Очистить поиск","Настройки → Поиск функций: переход к инструменту."],"tr":["Seçim, işlem yapmadan aracı açar.","ör. altyazı, meta veri, GPU","Sonuçlar","Sekme yüklenemedi.","Özellik kullanılabilirliği","Deneysel özelliklerin ön koşulları vardır.","Aramayı temizle","Ayarlar → Özellikleri bul: doğrudan araca git."],"pl":["Wybór otwiera narzędzie bez wykonywania działania.","np. napisy, metadane, GPU","Wyniki","Nie udało się załadować karty.","Dostępność funkcji","Funkcje eksperymentalne mają wymagania.","Wyczyść wyszukiwanie","Ustawienia → Znajdź funkcje: przejdź do narzędzia."],"nl":["Selectie opent het hulpmiddel zonder een actie uit te voeren.","bijv. ondertitels, metadata, GPU","Resultaten","Tabblad kon niet worden geladen.","Beschikbaarheid van functie","Experimentele functies hebben vereisten.","Zoekopdracht wissen","Instellingen → Functies zoeken: ga direct naar het hulpmiddel."],"sv":["Valet öppnar verktyget utan att utföra en åtgärd.","t.ex. undertexter, metadata, GPU","Resultat","Fliken kunde inte laddas.","Funktionens tillgänglighet","Experimentella funktioner har förutsättningar.","Rensa sökning","Inställningar → Hitta funktioner: gå direkt till verktyget."],"da":["Valget åbner værktøjet uden at udføre en handling.","f.eks. undertekster, metadata, GPU","Resultater","Fanen kunne ikke indlæses.","Funktionens tilgængelighed","Eksperimentelle funktioner har forudsætninger.","Ryd søgning","Indstillinger → Find funktioner: gå direkte til værktøjet."],"no":["Valget åpner verktøyet uten å utføre en handling.","f.eks. undertekster, metadata, GPU","Resultater","Fanen kunne ikke lastes.","Funksjonens tilgjengelighet","Eksperimentelle funksjoner har forutsetninger.","Tøm søk","Innstillinger → Finn funksjoner: gå direkte til verktøyet."],"fi":["Valinta avaa työkalun suorittamatta toimintoa.","esim. tekstitys, metatiedot, GPU","Tulokset","Välilehteä ei voitu ladata.","Toiminnon saatavuus","Kokeellisilla toiminnoilla on edellytyksiä.","Tyhjennä haku","Asetukset → Etsi toimintoja: siirry suoraan työkaluun."],"cs":["Výběr otevře nástroj bez provedení akce.","např. titulky, metadata, GPU","Výsledky","Kartu se nepodařilo načíst.","Dostupnost funkce","Experimentální funkce mají požadavky.","Vymazat hledání","Nastavení → Najít funkce: přejít přímo k nástroji."],"sk":["Výber otvorí nástroj bez vykonania akcie.","napr. titulky, metadáta, GPU","Výsledky","Kartu sa nepodarilo načítať.","Dostupnosť funkcie","Experimentálne funkcie majú požiadavky.","Vymazať hľadanie","Nastavenia → Nájsť funkcie: prejsť priamo k nástroju."],"hu":["A kiválasztás művelet nélkül nyitja meg az eszközt.","pl. feliratok, metaadatok, GPU","Találatok","A lap betöltése sikertelen.","Funkció elérhetősége","A kísérleti funkcióknak előfeltételeik vannak.","Keresés törlése","Beállítások → Funkciók keresése: ugrás az eszközhöz."],"ro":["Selectarea deschide instrumentul fără a executa o acțiune.","de ex. subtitrări, metadate, GPU","Rezultate","Fila nu a putut fi încărcată.","Disponibilitatea funcției","Funcțiile experimentale au cerințe prealabile.","Șterge căutarea","Setări → Caută funcții: acces direct la instrument."],"uk":["Вибір відкриває інструмент без виконання дії.","наприклад, субтитри, метадані, GPU","Результати","Не вдалося завантажити вкладку.","Доступність функції","Експериментальні функції мають передумови.","Очистити пошук","Налаштування → Пошук функцій: перехід до інструмента."]};
function ui(lang){const [title,find,all,tab,helpSearch,helpTitle,empty]=uiStrings[lang]||uiStrings.en;const [hint,placeholder,results,loadFailed,availability,experimental,clear,welcome]=extraStrings[lang]||extraStrings.en;return {title,find,all,tab,helpSearch,helpTitle,empty,hint,placeholder,results,loadFailed,availability,experimental,clear,welcome};}
function shortcutAllowed(e,active,owner){return active===owner&&!e.defaultPrevented&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.interactive&&!e.modal&&!e.isComposing&&e.keyCode!==229;}
// In-app transport keyboard policy; each host still owns its existing actions.
// Only seek and volume arrows are continuously repeatable.
const mediaShortcutKeys=Object.freeze({player:Object.freeze([' ','arrowleft','arrowright','arrowup','arrowdown','m','n','p']),video:Object.freeze([' ','arrowleft','arrowright','arrowup','arrowdown','home','end','m','f','n','p','b','.',',','l','s'])});
const repeatableMediaKeys=Object.freeze(['arrowleft','arrowright','arrowup','arrowdown']);
// Canonical action keys are the existing transport handler inputs, not new action owners.
const mediaShortcutActions=Object.freeze({
 playpause:' ',seekBack:'ArrowLeft',seekForward:'ArrowRight',volumeUp:'ArrowUp',volumeDown:'ArrowDown',mute:'m',next:'n',previous:'p',start:'Home',end:'End',fullscreen:'f',bookmark:'b',frameNext:'.',framePrevious:',',ab:'l',snapshot:'s'
});
const mediaShortcutChoices=Object.freeze([' ',...Array.from('abcdefghijklmnopqrstuvwxyz'),'ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End','.',',']);
function defaultMediaShortcuts(){return {...mediaShortcutActions};}
function validMediaShortcuts(value){
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==Object.keys(mediaShortcutActions).length)return false;
 return Object.keys(mediaShortcutActions).every(id=>Object.hasOwn(value,id)&&mediaShortcutChoices.includes(value[id]))&&new Set(Object.values(value)).size===Object.keys(mediaShortcutActions).length;
}
function mediaShortcutsKey(layout){return ['default','classic','compact'].includes(layout)?'waveframe.mediaShortcuts.'+layout:null;}
function updateMediaShortcut(value,id,key){
 if(!validMediaShortcuts(value)||!Object.hasOwn(mediaShortcutActions,id)||!mediaShortcutChoices.includes(key))return null;
 const next={...value,[id]:key};return validMediaShortcuts(next)?next:null;
}
function mediaShortcutKey(event,owner,bindings){
 const input=typeof event?.key==='string'?event.key.toLowerCase():'';
 const map=validMediaShortcuts(bindings)?bindings:mediaShortcutActions;
 const id=Object.keys(mediaShortcutActions).find(id=>map[id].toLowerCase()===input);
 const key=mediaShortcutActions[id];
 return key&&mediaShortcutKeys[owner]?.includes(key.toLowerCase())?key:null;
}
const mediaShortcutStrings={"el":["Συντομεύσεις πληκτρολογίου","Αλλαγές μόνο στην ενεργή διάταξη και μέσα στην εφαρμογή. Κάθε πλήκτρο αντιστοιχεί σε μία εντολή. Τα δεσμευμένα πλήκτρα δεν είναι διαθέσιμα.","Επαναφορά προεπιλογών","Οι συντομεύσεις δεν αποθηκεύτηκαν.","Αποθηκεύτηκαν."],"en":["Keyboard shortcuts","Changes apply only to the active layout inside the app. Each key belongs to one command. Assigned keys are unavailable.","Restore defaults","Shortcuts could not be saved.","Saved."],"fr":["Raccourcis clavier","Les modifications concernent uniquement la disposition active dans l’application. Une commande par touche. Les touches attribuées sont indisponibles.","Rétablir les valeurs par défaut","Impossible d’enregistrer les raccourcis.","Enregistré."],"de":["Tastenkürzel","Änderungen gelten nur im aktiven Layout innerhalb der App. Eine Aktion pro Taste. Belegte Tasten sind nicht verfügbar.","Standardwerte wiederherstellen","Tastenkürzel konnten nicht gespeichert werden.","Gespeichert."],"es":["Atajos de teclado","Los cambios solo se aplican al diseño activo dentro de la aplicación. Una acción por tecla. Las teclas asignadas no están disponibles.","Restaurar valores predeterminados","No se pudieron guardar los atajos.","Guardado."],"it":["Scorciatoie da tastiera","Le modifiche valgono solo per il layout attivo nell’app. Un comando per tasto. I tasti assegnati non sono disponibili.","Ripristina predefiniti","Impossibile salvare le scorciatoie.","Salvato."],"pt":["Atalhos de teclado","As alterações aplicam-se apenas à disposição ativa na aplicação. Um comando por tecla. As teclas atribuídas estão indisponíveis.","Repor predefinições","Não foi possível guardar os atalhos.","Guardado."],"ru":["Клавиатурные сокращения","Изменения действуют только в активной компоновке внутри приложения. Одна команда на клавишу. Назначенные клавиши недоступны.","Восстановить значения по умолчанию","Не удалось сохранить сокращения.","Сохранено."],"tr":["Klavye kısayolları","Değişiklikler yalnızca uygulamadaki etkin düzende geçerlidir. Her tuşa bir komut. Atanmış tuşlar kullanılamaz.","Varsayılanları geri yükle","Kısayollar kaydedilemedi.","Kaydedildi."],"pl":["Skróty klawiaturowe","Zmiany dotyczą tylko aktywnego układu w aplikacji. Jedno polecenie na klawisz. Przypisane klawisze są niedostępne.","Przywróć ustawienia domyślne","Nie udało się zapisać skrótów.","Zapisano."],"nl":["Sneltoetsen","Wijzigingen gelden alleen voor de actieve indeling binnen de app. Eén opdracht per toets. Toegewezen toetsen zijn niet beschikbaar.","Standaardwaarden herstellen","Sneltoetsen konden niet worden opgeslagen.","Opgeslagen."],"sv":["Kortkommandon","Ändringar gäller bara den aktiva layouten i appen. Ett kommando per tangent. Tilldelade tangenter är inte tillgängliga.","Återställ standardvärden","Kortkommandon kunde inte sparas.","Sparat."],"da":["Tastaturgenveje","Ændringer gælder kun det aktive layout i appen. Én kommando pr. tast. Tildelte taster er ikke tilgængelige.","Gendan standardindstillinger","Genveje kunne ikke gemmes.","Gemt."],"no":["Hurtigtaster","Endringer gjelder bare aktivt oppsett i appen. Én kommando per tast. Tilordnede taster er utilgjengelige.","Gjenopprett standardverdier","Hurtigtastene kunne ikke lagres.","Lagret."],"fi":["Pikanäppäimet","Muutokset koskevat vain sovelluksen aktiivista asettelua. Yksi komento näppäintä kohti. Varatut näppäimet eivät ole käytettävissä.","Palauta oletukset","Pikanäppäimiä ei voitu tallentaa.","Tallennettu."],"cs":["Klávesové zkratky","Změny platí jen pro aktivní rozložení v aplikaci. Jeden příkaz na klávesu. Přiřazené klávesy nejsou dostupné.","Obnovit výchozí hodnoty","Zkratky se nepodařilo uložit.","Uloženo."],"sk":["Klávesové skratky","Zmeny platia len pre aktívne rozloženie v aplikácii. Jeden príkaz na kláves. Priradené klávesy nie sú dostupné.","Obnoviť predvolené hodnoty","Skratky sa nepodarilo uložiť.","Uložené."],"hu":["Billentyűparancsok","A módosítások csak az alkalmazás aktív elrendezésére érvényesek. Billentyűnként egy parancs. A hozzárendelt billentyűk nem választhatók.","Alapértékek visszaállítása","A billentyűparancsok mentése sikertelen.","Mentve."],"ro":["Comenzi rapide de la tastatură","Modificările se aplică numai aspectului activ din aplicație. O comandă pe tastă. Tastele atribuite nu sunt disponibile.","Restabilește valorile implicite","Comenzile rapide nu au putut fi salvate.","Salvat."],"uk":["Клавіатурні скорочення","Зміни діють лише в активному компонуванні програми. Одна команда на клавішу. Призначені клавіші недоступні.","Відновити типові значення","Не вдалося зберегти скорочення.","Збережено."]};
function mediaShortcutUi(lang){const [title,hint,reset,failed,saved]=mediaShortcutStrings[lang]||mediaShortcutStrings.en;return {title,hint,reset,failed,saved};}
function mediaShortcutIntent(event,active,owner,modal=false,bindings){
 const target=event?.target;
 const interactive=!!(target?.isContentEditable||target?.closest?.('input,textarea,select,button,a,[contenteditable]:not([contenteditable="false"]),[role="button"],[role="switch"],[role="slider"],[role="textbox"],[role="combobox"],[role="spinbutton"],[role="listbox"],[role="menu"],[role="menuitem"],[role="tab"],[role="checkbox"],[role="radio"],summary'));
 if(!event||!shortcutAllowed({defaultPrevented:event.defaultPrevented,ctrlKey:event.ctrlKey,altKey:event.altKey,metaKey:event.metaKey,isComposing:event.isComposing,keyCode:event.keyCode,interactive,modal},active,owner))return 'ignore';
 const key=mediaShortcutKey(event,owner,bindings);
 if(key===null)return 'ignore';
 return event.repeat&&!repeatableMediaKeys.includes(key.toLowerCase())?'suppress':'dispatch';
}
function loudnessEligibility({local,size,duration}){if(!local)return 'local-only';if(Number.isFinite(size)&&size>32*1024*1024)return 'size-limit';if(!Number.isFinite(duration)||duration<=0)return 'wait';if(duration>600)return 'duration-limit';return 'ok';}
// Bounded cache of transient images; never evict a user's source or queue entry.
function retainImage(cache,key,value,maxBytes=16*1024*1024,maxItems=96){
 if(typeof value!=='string'||value.length>maxBytes/2)return false;
 cache.delete(key);cache.set(key,value);
 let bytes=0;for(const image of cache.values())bytes+=image.length*2;
 while(cache.size>maxItems||bytes>maxBytes){const oldest=cache.keys().next().value;bytes-=cache.get(oldest).length*2;cache.delete(oldest);}
 return cache.has(key);
}
// One running job, bounded pending keys, coalesce duplicate requests.
function createSerialQueue(work,maxPending=64){
 const pending=new Map();let active=null,peak=0;
 function drain(){
  if(active||!pending.size)return;
  const [key,job]=pending.entries().next().value;pending.delete(key);active={key,job};
  Promise.resolve().then(()=>work(key)).catch(()=>null).then(value=>{active=null;job.resolve(value);drain();});
 }
 function request(key,priority=false,fresh=false){
  if(active?.key===key&&!fresh)return active.job.promise;
  if(pending.has(key)){const job=pending.get(key);if(priority){pending.delete(key);const rest=[...pending];pending.clear();pending.set(key,job);for(const row of rest)pending.set(...row);}return job.promise;}
  if(pending.size>=maxPending){if(!priority)return Promise.resolve(null);const oldest=pending.keys().next().value;pending.get(oldest).resolve(null);pending.delete(oldest);}
  let resolve;const promise=new Promise(r=>resolve=r),job={promise,resolve};
  if(priority){const rest=[...pending];pending.clear();pending.set(key,job);for(const row of rest)pending.set(...row);}else pending.set(key,job);
  peak=Math.max(peak,pending.size);drain();return promise;
 }
 return {request,remove(key){const job=pending.get(key);if(job){pending.delete(key);job.resolve(null);}},diagnostics(){return {pending:pending.size,active:active?1:0,peak};}};
}
function setIfChanged(storage,key,value){try{const next=String(value);if(storage.getItem(key)===next)return false;storage.setItem(key,next);return true;}catch{return false;}}
function trackMatches(item,query){const words=normalizeGuideText(query).trim().split(/\s+/).filter(Boolean);if(!words.length)return true;const filename=typeof item?.path==='string'?item.path.split(/[\\/]/).pop():'';const value=normalizeGuideText([item?.name,item?.title,item?.artist,item?.album,item?.genre,item?.year,item?.albumartist,item?.composer,item?.lyricist,filename].join(' '));return words.every(w=>value.includes(w));}
const musicPathKey=(typeof module!=='undefined'&&module.exports?require('./path-identity'):root.OpsisPathIdentity).key;
const musicFields=['artist','album','genre','folder','year','albumartist','composer','lyricist'];
function musicFolder(item){
 const path=item?.path;
 // Local, absolute paths only; never infer a folder from a streaming URL.
 if(typeof path!=='string'||/[\x00-\x1f\x7f]/.test(path)||!(/^[a-z]:[\\/]/i.test(path)||path.startsWith('/'))||/^[\\/]{2}/.test(path))return '';
 const windows=/^[a-z]:[\\/]/i.test(path),value=windows?path.replace(/\\/g,'/'):path;
 const end=value.lastIndexOf('/');
 if(end<0||end===value.length-1)return '';
 const parent=value.slice(0,end+1);
 // Retain root slash; don't truncate long paths into ambiguous identities.
 const folder=parent.length===1||windows&&parent.length===3?parent:parent.slice(0,-1);
 return folder.length<=512?folder:'';
}
function musicGroupValue(item,field){
 const raw=item?.[field];
 if(field==='year'){
  const value=typeof raw==='string'?raw.trim():Number.isInteger(raw)?String(raw):'';
  return /^[0-9]{4}$/.test(value)&&value!=='0000'?value:'';
 }
 return typeof raw==='string'?raw.trim().slice(0,512):'';
}
function musicGroupKey(item,field){
 if(!musicFields.includes(field))return '';
 if(field==='folder'){const folder=musicFolder(item);return folder?'g:'+musicPathKey(folder):'unknown';}
 const value=musicGroupValue(item,field);
 return value?'g:'+value.toLocaleLowerCase().normalize('NFC'):'unknown';
}
function musicGroups(items,field){
 if(!musicFields.includes(field))return [];
 const groups=new Map();
 for(const item of items){const key=musicGroupKey(item,field);if(groups.has(key)){groups.get(key).count++;continue;}if(groups.size>=1000)continue;groups.set(key,{key,label:key==='unknown'?'':field==='folder'?musicFolder(item):musicGroupValue(item,field),count:1});}
 return [...groups.values()].sort((a,b)=>a.key==='unknown'?1:b.key==='unknown'?-1:a.label.localeCompare(b.label));
}
// Saved views contain only bounded filter rules, never tracks or filesystem grants.
const MAX_MUSIC_VIEWS=24,MAX_MUSIC_RULES=6;
const musicRuleFields=Object.freeze(['query',...musicFields,'history','duplicates']);
function validMusicRule(rule){
 if(!rule||typeof rule!=='object'||Array.isArray(rule)||Object.keys(rule).length!==2||!Object.hasOwn(rule,'field')||!Object.hasOwn(rule,'value'))return false;
 const {field,value}=rule;
 if(!musicRuleFields.includes(field)||typeof value!=='string'||/[\u0000-\u001f\u007f]/.test(value)||!value.trim())return false;
 if(field==='query')return value.length<=160;
 if(field==='duplicates')return ['yes','no'].includes(value);
 if(field==='history')return ['recent','most','never'].includes(value);
 if(field==='year')return value==='unknown'||(/^g:[0-9]{4}$/.test(value)&&value!=='g:0000');
 return value==='unknown'||(value.startsWith('g:')&&value.length>=3&&value.length<=514);
}
function validMusicRuleSet(value){
 return !!value&&['all','any'].includes(value.mode)&&Array.isArray(value.rules)&&value.rules.length>=1&&value.rules.length<=MAX_MUSIC_RULES&&value.rules.every(validMusicRule)&&new Set(value.rules.map(r=>JSON.stringify([r.field,r.value]))).size===value.rules.length;
}
function musicViewRuleSet(row){
 if(Array.isArray(row?.rules))return {mode:row.mode,rules:row.rules.map(r=>({...r}))};
 const rules=[];
 if(row?.query?.trim())rules.push({field:'query',value:row.query});
 if(row?.group)rules.push({field:row.field,value:row.group});
 if(row?.duplicates)rules.push({field:'duplicates',value:'yes'});
 return {mode:'all',rules:rules.length?rules:[{field:'query',value:''}]};
}
function musicViewNeedsDuplicates(row){return !!(row?.duplicates||(Array.isArray(row?.rules)&&row.rules.some(r=>r?.field==='duplicates')));}
function matchMusicRule(rule,item,duplicates,history,now){
 const {field,value}=rule;
 if(field==='query')return trackMatches(item,value);
 const key=musicPathKey(item?.path);
 if(field==='duplicates')return !!duplicates&&(value==='yes'?duplicates.has(key):!duplicates.has(key));
 if(field==='history'){
  const H=typeof module!=='undefined'&&module.exports?require('./play-history'):root.OpsisPlayHistory;
  return !!history&&H.matches(history,key,value,now);
 }
 return musicGroupKey(item,field)===value;
}
function validMusicViews(rows){
 if(!Array.isArray(rows)||rows.length>MAX_MUSIC_VIEWS)return false;
 const seen=new Set();
 return rows.every(row=>{
  if(!row||typeof row!=='object'||Array.isArray(row))return false;
  if(Object.keys(row).length===3&&Object.hasOwn(row,'name')&&Object.hasOwn(row,'mode')&&Object.hasOwn(row,'rules')){
   const name=row.name;
   if(typeof name!=='string'||!name.trim()||name!==name.trim()||name.length>80||/[\u0000-\u001f\u007f]/.test(name)||!validMusicRuleSet(row))return false;
   const key=name.toLocaleLowerCase().normalize('NFC');if(seen.has(key))return false;seen.add(key);return true;
  }
  if(Object.keys(row).length!==5)return false;
  const {name,query,field,group,duplicates}=row;
  if(typeof name!=='string'||!name.trim()||name!==name.trim()||name.length>80||/[\u0000-\u001f\u007f]/.test(name)||typeof query!=='string'||query.length>160||/[\u0000-\u001f\u007f]/.test(query)||!['',...musicFields,'history'].includes(field)||typeof group!=='string'||typeof duplicates!=='boolean')return false;
  if(field==='history'?group&&!['recent','most','never'].includes(group):field?group&&group!=='unknown'&&(!group.startsWith('g:')||group.length>514||group.length<3):group!=='')return false;
  if(field==='year'&&group&&group!=='unknown'&&(!/^g:[0-9]{4}$/.test(group)||group==='g:0000'))return false;
  if(!query.trim()&&!group&&!duplicates)return false;
  const key=name.toLocaleLowerCase().normalize('NFC');if(seen.has(key))return false;seen.add(key);return true;
 });
}
// Update the original rule by reference; a stale dialog cannot replace a different rule.
function replaceMusicView(rows,original,next){
 if(!validMusicViews(rows)||!original||!rows.includes(original))return null;
 const updated=rows.map(row=>row===original?next:row);
 return validMusicViews(updated)?updated:null;
}
const musicViewEditLabels=Object.freeze({"el":"Επεξεργασία φίλτρου","en":"Edit collection","fr":"Modifier la collection","de":"Sammlung bearbeiten","es":"Editar colección","it":"Modifica raccolta","pt":"Editar coleção","ru":"Редактировать коллекцию","tr":"Koleksiyonu düzenle","pl":"Edytuj kolekcję","nl":"Collectie bewerken","sv":"Redigera samling","da":"Redigér samling","no":"Rediger samling","fi":"Muokkaa kokoelmaa","cs":"Upravit kolekci","sk":"Upraviť kolekciu","hu":"Gyűjtemény szerkesztése","ro":"Editează colecția","uk":"Редагувати колекцію"});
function musicViewEditLabel(lang){return musicViewEditLabels[lang]||musicViewEditLabels.en;}
const musicRuleLabels={"el":["Σύνθετη συλλογή","Όλα (ΚΑΙ)","Οποιοδήποτε (Ή)","Προσθήκη κανόνα","Αφαίρεση κανόνα","Διπλότυπα","Μη διπλότυπα","Επίλεξε τιμή"],"en":["Advanced collection","All (AND)","Any (OR)","Add rule","Remove rule","Duplicates","Not duplicates","Choose value"],"fr":["Collection avancée","Tous (ET)","Au moins un (OU)","Ajouter une règle","Supprimer la règle","Doublons","Sans doublons","Choisir une valeur"],"de":["Erweiterte Sammlung","Alle (UND)","Beliebige (ODER)","Regel hinzufügen","Regel entfernen","Duplikate","Keine Duplikate","Wert wählen"],"es":["Colección avanzada","Todos (Y)","Cualquiera (O)","Añadir regla","Eliminar regla","Duplicados","Sin duplicados","Elegir valor"],"it":["Raccolta avanzata","Tutte (E)","Una qualsiasi (O)","Aggiungi regola","Rimuovi regola","Duplicati","Non duplicati","Scegli valore"],"pt":["Coleção avançada","Todas (E)","Qualquer (OU)","Adicionar regra","Remover regra","Duplicados","Sem duplicados","Escolher valor"],"ru":["Расширенная коллекция","Все (И)","Любое (ИЛИ)","Добавить правило","Удалить правило","Дубликаты","Без дубликатов","Выбрать значение"],"tr":["Gelişmiş koleksiyon","Tümü (VE)","Herhangi biri (VEYA)","Kural ekle","Kuralı kaldır","Yinelenenler","Yinelenmeyenler","Değer seç"],"pl":["Kolekcja zaawansowana","Wszystkie (I)","Dowolny (LUB)","Dodaj regułę","Usuń regułę","Duplikaty","Bez duplikatów","Wybierz wartość"],"nl":["Geavanceerde collectie","Alle (EN)","Een van (OF)","Regel toevoegen","Regel verwijderen","Duplicaten","Geen duplicaten","Waarde kiezen"],"sv":["Avancerad samling","Alla (OCH)","Något (ELLER)","Lägg till regel","Ta bort regel","Dubbletter","Ej dubbletter","Välj värde"],"da":["Avanceret samling","Alle (OG)","Mindst én (ELLER)","Tilføj regel","Fjern regel","Dubletter","Ingen dubletter","Vælg værdi"],"no":["Avansert samling","Alle (OG)","Minst én (ELLER)","Legg til regel","Fjern regel","Duplikater","Ikke duplikater","Velg verdi"],"fi":["Edistynyt kokoelma","Kaikki (JA)","Mikä tahansa (TAI)","Lisää sääntö","Poista sääntö","Kaksoiskappaleet","Ei kaksoiskappaleita","Valitse arvo"],"cs":["Rozšířená kolekce","Vše (A)","Libovolné (NEBO)","Přidat pravidlo","Odebrat pravidlo","Duplicity","Bez duplicit","Vybrat hodnotu"],"sk":["Rozšírená kolekcia","Všetky (A)","Ľubovoľné (ALEBO)","Pridať pravidlo","Odstrániť pravidlo","Duplicity","Bez duplicít","Vybrať hodnotu"],"hu":["Speciális gyűjtemény","Mind (ÉS)","Bármelyik (VAGY)","Szabály hozzáadása","Szabály eltávolítása","Ismétlődések","Nem ismétlődő","Érték választása"],"ro":["Colecție avansată","Toate (ȘI)","Oricare (SAU)","Adaugă regulă","Elimină regula","Duplicate","Fără duplicate","Alege valoarea"],"uk":["Розширена колекція","Усі (І)","Будь-яке (АБО)","Додати правило","Видалити правило","Дублікати","Без дублікатів","Вибрати значення"]};
function musicRuleUi(lang){const [title,all,any,add,remove,duplicates,unique,choose]=musicRuleLabels[lang]||musicRuleLabels.en;return {title,all,any,add,remove,duplicates,unique,choose};}
// Validate and snapshot each compound rule set once per render, not per track.
function musicViewMatcher(row,duplicateKeys,history,now){
 if(row&&(Object.hasOwn(row,'rules')||Object.hasOwn(row,'mode'))){
  if(!validMusicRuleSet(row))return ()=>false;
  const {mode,rules}=musicViewRuleSet(row);
  return item=>rules[mode==='all'?'every':'some'](rule=>matchMusicRule(rule,item,duplicateKeys,history,now));
 }
 return item=>legacyMusicViewMatches(row,item,duplicateKeys,history,now);
}
function musicViewMatches(row,item,duplicateKeys,history,now){return musicViewMatcher(row,duplicateKeys,history,now)(item);}
function legacyMusicViewMatches(row,item,duplicateKeys,history,now){
 if(!row||!trackMatches(item,row.query))return false;
 const key=musicPathKey(item?.path);
 if(row.duplicates&&!duplicateKeys?.has(key))return false;
 if(!row.group)return true;
 if(row.field==='history'){
  const H=typeof module!=='undefined'&&module.exports?require('./play-history'):root.OpsisPlayHistory;
  return H.matches(history,key,row.group,now);
 }
 return musicGroupKey(item,row.field)===row.group;
}
function duplicateMusicPaths(items){const seen=new Set(),duplicates=new Set();for(const item of items){const key=musicPathKey(item?.path);if(!key)continue;if(seen.has(key))duplicates.add(key);seen.add(key);}return duplicates;}
// Prefer actual live audio over video in a transient handover; paused video
// remains the owner until parked/closed. No tab-based switching or polling.
function mediaOwner(video,audio){
 const a=audio||{};
 return video&&typeof video.title==='string'&&video.title&&!a.playing&&!a.active?{...video,owner:'video'}:{...a,owner:'audio',title:a.title||'',playing:a.playing===true};
}
// A stable number per media item: two items that share a title are still different playback targets.
function createMediaIdentity(){
 const objects=new WeakMap(),names=new Map();let last=0;
 return key=>{
  if(key===null||key===undefined||key==='')return 0;
  const store=typeof key==='object'?objects:names;
  if(!store.has(key))store.set(key,++last);
  return store.get(key);
 };
}
// Keep seek/volume events attached to the occurrence and engine that started them.
function bindMediaRange(control,snapshot,send){
 let started;
 const same=(a,b)=>a&&b&&a.owner===b.owner&&a.id===b.id&&a.title===b.title&&a.native===b.native;
 const begin=()=>{started=control.disabled?null:snapshot();};
 control.addEventListener('pointerdown',begin);
 control.addEventListener('keydown',e=>{if(!e.repeat&&['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End','PageUp','PageDown'].includes(e.key))begin();});
 for(const event of ['pointercancel','blur'])control.addEventListener(event,()=>{started=null;});
 for(const event of ['input','change'])control.addEventListener(event,()=>{
  const current=snapshot(),target=started===undefined?current:started;
  if(control.disabled||!same(target,current)){started=null;return;}
  if((event==='change')!==target.native)return;
  const value=Number(control.value);
  if(Number.isFinite(value))send(value,target);
 });
}
// Match the canonical OPSIS.UI luminance threshold for text on an accent.
function onAccent(hex){
 if(typeof hex!=='string'||!/^#[0-9a-f]{6}$/i.test(hex))return null;
 const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
 const l=rgb.map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
 return l[0]*.2126+l[1]*.7152+l[2]*.0722>.179?'#000000':'#ffffff';
}

const finderId=row=>row.target||'tab:'+row.tab;
const finderIds=new Set(entries.map(([tab,target])=>finderId({tab,target})));
const defaultFinderPreferences=()=>({favorites:[],rememberRecent:false,recent:[]});
function validFinderPreferences(value){
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==3||
  !['favorites','recent','rememberRecent'].every(key=>Object.hasOwn(value,key))||typeof value.rememberRecent!=='boolean')return false;
 const validIds=(ids,limit)=>Array.isArray(ids)&&ids.length<=limit&&new Set(ids).size===ids.length&&Array.from(ids).every(id=>typeof id==='string'&&finderIds.has(id));
 return validIds(value.favorites,finderIds.size)&&validIds(value.recent,20)&&(value.rememberRecent||value.recent.length===0);
}
function changeFinderPreferences(value,action,arg){
 if(!validFinderPreferences(value))return null;
 switch(action){
  case 'favorite':
   if(!finderIds.has(arg))return null;
   return {...value,favorites:value.favorites.includes(arg)?value.favorites.filter(id=>id!==arg):[...value.favorites,arg]};
  case 'remember':
   if(typeof arg!=='boolean')return null;
   return {...value,rememberRecent:arg,recent:arg?value.recent:[]};
  case 'clearRecent':return {...value,recent:[]};
  case 'visit':
   if(!finderIds.has(arg))return null;
   return value.rememberRecent?{...value,recent:[arg,...value.recent.filter(id=>id!==arg)].slice(0,20)}:value;
  default:return null;
 }
}
function filterFinderResults(rows,mode,value,query=''){
 if(mode==='all')return rows;
 if(!validFinderPreferences(value))return [];
 const ids=mode==='favorites'?value.favorites:mode==='recent'&&value.rememberRecent?value.recent:[];
 const order=new Map(ids.map((id,index)=>[id,index]));
 const filtered=rows.filter(row=>order.has(finderId(row)));
 return String(query).trim()?filtered:filtered.sort((a,b)=>order.get(finderId(a))-order.get(finderId(b)));
}
const finderPreferenceStrings={"el":["Όλα","Αγαπημένα","Πρόσφατα","Προσθήκη στα αγαπημένα","Αφαίρεση από τα αγαπημένα","Απομνημόνευση πρόσφατων εργαλείων σε αυτή τη συσκευή","Εκκαθάριση πρόσφατων εργαλείων","Αποτυχία αποθήκευσης ρυθμίσεων.","Τα πρόσφατα εργαλεία είναι απενεργοποιημένα."],"en":["All","Favorites","Recent","Add to favorites","Remove from favorites","Remember recent tools on this device","Clear recent tools","Could not save preferences.","Recent tools are disabled."],"fr":["Tout","Favoris","Récents","Ajouter aux favoris","Retirer des favoris","Mémoriser les outils récents sur cet appareil","Effacer les outils récents","Impossible d’enregistrer les préférences.","Les outils récents sont désactivés."],"de":["Alle","Favoriten","Zuletzt verwendet","Zu Favoriten hinzufügen","Aus Favoriten entfernen","Zuletzt verwendete Werkzeuge auf diesem Gerät speichern","Zuletzt verwendete Werkzeuge löschen","Einstellungen konnten nicht gespeichert werden.","Zuletzt verwendete Werkzeuge sind deaktiviert."],"es":["Todo","Favoritos","Recientes","Añadir a favoritos","Quitar de favoritos","Recordar herramientas recientes en este dispositivo","Borrar herramientas recientes","No se pudieron guardar las preferencias.","Las herramientas recientes están desactivadas."],"it":["Tutti","Preferiti","Recenti","Aggiungi ai preferiti","Rimuovi dai preferiti","Ricorda gli strumenti recenti su questo dispositivo","Cancella gli strumenti recenti","Impossibile salvare le preferenze.","Gli strumenti recenti sono disattivati."],"pt":["Tudo","Favoritos","Recentes","Adicionar aos favoritos","Remover dos favoritos","Memorizar ferramentas recentes neste dispositivo","Limpar ferramentas recentes","Não foi possível guardar as preferências.","As ferramentas recentes estão desativadas."],"ru":["Все","Избранное","Недавние","Добавить в избранное","Удалить из избранного","Запоминать недавние инструменты на этом устройстве","Очистить недавние инструменты","Не удалось сохранить настройки.","Недавние инструменты отключены."],"tr":["Tümü","Favoriler","Son kullanılanlar","Favorilere ekle","Favorilerden çıkar","Son kullanılan araçları bu cihazda hatırla","Son kullanılan araçları temizle","Tercihler kaydedilemedi.","Son kullanılan araçlar kapalı."],"pl":["Wszystkie","Ulubione","Ostatnie","Dodaj do ulubionych","Usuń z ulubionych","Zapamiętuj ostatnie narzędzia na tym urządzeniu","Wyczyść ostatnie narzędzia","Nie można zapisać ustawień.","Ostatnie narzędzia są wyłączone."],"nl":["Alles","Favorieten","Recent","Toevoegen aan favorieten","Verwijderen uit favorieten","Recente hulpmiddelen op dit apparaat onthouden","Recente hulpmiddelen wissen","Voorkeuren konden niet worden opgeslagen.","Recente hulpmiddelen zijn uitgeschakeld."],"sv":["Alla","Favoriter","Senaste","Lägg till i favoriter","Ta bort från favoriter","Kom ihåg senaste verktyg på den här enheten","Rensa senaste verktyg","Det gick inte att spara inställningarna.","Senaste verktyg är inaktiverade."],"da":["Alle","Favoritter","Seneste","Føj til favoritter","Fjern fra favoritter","Husk seneste værktøjer på denne enhed","Ryd seneste værktøjer","Indstillingerne kunne ikke gemmes.","Seneste værktøjer er slået fra."],"no":["Alle","Favoritter","Nylig brukt","Legg til i favoritter","Fjern fra favoritter","Husk nylig brukte verktøy på denne enheten","Fjern nylig brukte verktøy","Kunne ikke lagre innstillingene.","Nylig brukte verktøy er deaktivert."],"fi":["Kaikki","Suosikit","Viimeisimmät","Lisää suosikkeihin","Poista suosikeista","Muista viimeisimmät työkalut tällä laitteella","Tyhjennä viimeisimmät työkalut","Asetuksia ei voitu tallentaa.","Viimeisimmät työkalut on poistettu käytöstä."],"cs":["Vše","Oblíbené","Nedávné","Přidat do oblíbených","Odebrat z oblíbených","Pamatovat nedávné nástroje v tomto zařízení","Vymazat nedávné nástroje","Nastavení se nepodařilo uložit.","Nedávné nástroje jsou vypnuté."],"sk":["Všetky","Obľúbené","Nedávne","Pridať medzi obľúbené","Odstrániť z obľúbených","Zapamätať nedávne nástroje v tomto zariadení","Vymazať nedávne nástroje","Nastavenia sa nepodarilo uložiť.","Nedávne nástroje sú vypnuté."],"hu":["Mind","Kedvencek","Legutóbbiak","Hozzáadás a kedvencekhez","Eltávolítás a kedvencekből","Legutóbbi eszközök megjegyzése ezen az eszközön","Legutóbbi eszközök törlése","A beállításokat nem sikerült menteni.","A legutóbbi eszközök ki vannak kapcsolva."],"ro":["Toate","Favorite","Recente","Adaugă la favorite","Elimină din favorite","Memorează instrumentele recente pe acest dispozitiv","Șterge instrumentele recente","Preferințele nu au putut fi salvate.","Instrumentele recente sunt dezactivate."],"uk":["Усі","Вибране","Нещодавні","Додати до вибраного","Видалити з вибраного","Запам’ятовувати нещодавні інструменти на цьому пристрої","Очистити нещодавні інструменти","Не вдалося зберегти налаштування.","Нещодавні інструменти вимкнено."]};
function finderUi(lang){
 const [all,favorites,recent,addFavorite,removeFavorite,remember,clearRecent,saveFailed,recentOff]=finderPreferenceStrings[lang]||finderPreferenceStrings.en;
 return {all,favorites,recent,addFavorite,removeFavorite,remember,clearRecent,saveFailed,recentOff};
}


const workspaceTargets=Object.freeze({
 home:Object.freeze(['btnTogglePlaylist','vpChapters','convStart']),
 player:Object.freeze(['playlistGroupField','playlistSearch','btnVisPicker']),
 video:Object.freeze(['vpChapters','vpViewMode','vpPip']),
 subtitles:Object.freeze(['vpSubTrack','vpSubAutoSync','vpSubEditor']),
 enhance:Object.freeze(['eqRack','btnSavePreset','swNormalize']),
 converter:Object.freeze(['convFormat','vidPresets','convStart']),
 photo:Object.freeze(['phGalleryPick','phSliders','phCollageHeading']),
 settings:Object.freeze(['skinGrid','layoutSeg','langTrack'])
});
const defaultWorkspace=()=>({tab:'player',media:'player'});
function validWorkspace(value){
 return !!value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===2&&
  Object.hasOwn(value,'tab')&&Object.hasOwn(value,'media')&&Object.hasOwn(workspaceTargets,value.tab)&&
  (value.media==='player'||value.media==='video')&&
  (!['player','video'].includes(value.tab)||value.tab===value.media);
}
function selectWorkspace(value,tab){
 if(!Object.hasOwn(workspaceTargets,tab))return null;
 const previous=validWorkspace(value)?value:defaultWorkspace();
 return {tab,media:['player','video'].includes(tab)?tab:previous.media};
}
function workspaceLinks(tab,lang,dictionary={}){
 const ids=Object.hasOwn(workspaceTargets,tab)?workspaceTargets[tab]:[];
 const rows=new Map(list(lang,'',dictionary).filter(r=>tab==='home'||r.tab===tab).map(r=>[r.target,r]));
 return ids.map(id=>rows.get(id)).filter(Boolean);
}

const libraryStrings={"el":["Λίστα","Εξώφυλλα","Αναπαραγωγή","Αφαίρεση από τη λίστα","Δεν βρέθηκαν τραγούδια","Προβολή βιβλιοθήκης"],"en":["List","Cover grid","Play","Remove from playlist","No matching tracks","Library view"],"fr":["Liste","Grille de pochettes","Lire","Retirer de la liste","Aucun titre correspondant","Affichage de la bibliothèque"],"de":["Liste","Cover-Raster","Abspielen","Aus Wiedergabeliste entfernen","Keine passenden Titel","Bibliotheksansicht"],"es":["Lista","Cuadrícula de portadas","Reproducir","Quitar de la lista","No hay pistas coincidentes","Vista de biblioteca"],"it":["Elenco","Griglia copertine","Riproduci","Rimuovi dalla playlist","Nessun brano corrispondente","Vista libreria"],"pt":["Lista","Grelha de capas","Reproduzir","Remover da lista","Sem faixas correspondentes","Vista da biblioteca"],"ru":["Список","Сетка обложек","Воспроизвести","Удалить из списка","Нет подходящих треков","Вид библиотеки"],"tr":["Liste","Kapak ızgarası","Oynat","Çalma listesinden kaldır","Eşleşen parça yok","Kitaplık görünümü"],"pl":["Lista","Siatka okładek","Odtwórz","Usuń z playlisty","Brak pasujących utworów","Widok biblioteki"],"nl":["Lijst","Coverraster","Afspelen","Uit afspeellijst verwijderen","Geen overeenkomende nummers","Bibliotheekweergave"],"sv":["Lista","Omslagsrutnät","Spela upp","Ta bort från spellistan","Inga matchande spår","Biblioteksvy"],"da":["Liste","Omslagsgitter","Afspil","Fjern fra afspilningslisten","Ingen matchende numre","Biblioteksvisning"],"no":["Liste","Omslagsrutenett","Spill av","Fjern fra spillelisten","Ingen samsvarende spor","Bibliotekvisning"],"fi":["Luettelo","Kansiruudukko","Toista","Poista soittolistalta","Ei vastaavia kappaleita","Kirjastonäkymä"],"cs":["Seznam","Mřížka obalů","Přehrát","Odebrat ze seznamu","Žádné odpovídající skladby","Zobrazení knihovny"],"sk":["Zoznam","Mriežka obalov","Prehrať","Odstrániť zo zoznamu","Žiadne zodpovedajúce skladby","Zobrazenie knižnice"],"hu":["Lista","Borítórács","Lejátszás","Eltávolítás a lejátszási listáról","Nincs találat","Könyvtárnézet"],"ro":["Listă","Grilă de coperte","Redă","Elimină din lista de redare","Nicio piesă potrivită","Vizualizare bibliotecă"],"uk":["Список","Сітка обкладинок","Відтворити","Видалити зі списку","Немає відповідних композицій","Вигляд бібліотеки"]};
function libraryUi(lang){
 const [list,grid,play,remove,empty,view]=libraryStrings[lang]||libraryStrings.en;
 return {list,grid,play,remove,empty,view};
}

const albumStrings={"el":["Άλμπουμ","Πληροφορίες τραγουδιού","Όλα τα άλμπουμ","Χωρίς άλμπουμ","Κλείσιμο πληροφοριών"],"en":["Albums","Track information","All albums","Unknown album","Close information"],"fr":["Albums","Informations du titre","Tous les albums","Album inconnu","Fermer les informations"],"de":["Alben","Titelinformationen","Alle Alben","Unbekanntes Album","Informationen schließen"],"es":["Álbumes","Información de pista","Todos los álbumes","Álbum desconocido","Cerrar información"],"it":["Album","Informazioni brano","Tutti gli album","Album sconosciuto","Chiudi informazioni"],"pt":["Álbuns","Informações da faixa","Todos os álbuns","Álbum desconhecido","Fechar informações"],"ru":["Альбомы","Информация о треке","Все альбомы","Неизвестный альбом","Закрыть информацию"],"tr":["Albümler","Parça bilgileri","Tüm albümler","Bilinmeyen albüm","Bilgileri kapat"],"pl":["Albumy","Informacje o utworze","Wszystkie albumy","Nieznany album","Zamknij informacje"],"nl":["Albums","Nummerinformatie","Alle albums","Onbekend album","Informatie sluiten"],"sv":["Album","Spårinformation","Alla album","Okänt album","Stäng information"],"da":["Album","Nummeroplysninger","Alle album","Ukendt album","Luk oplysninger"],"no":["Album","Sporinformasjon","Alle album","Ukjent album","Lukk informasjon"],"fi":["Albumit","Kappaleen tiedot","Kaikki albumit","Tuntematon albumi","Sulje tiedot"],"cs":["Alba","Informace o skladbě","Všechna alba","Neznámé album","Zavřít informace"],"sk":["Albumy","Informácie o skladbe","Všetky albumy","Neznámy album","Zavrieť informácie"],"hu":["Albumok","Száminformációk","Összes album","Ismeretlen album","Információ bezárása"],"ro":["Albume","Informații despre piesă","Toate albumele","Album necunoscut","Închide informațiile"],"uk":["Альбоми","Інформація про композицію","Усі альбоми","Невідомий альбом","Закрити інформацію"]};
function albumUi(lang){
 const [albums,details,all,unknown,close]=albumStrings[lang]||albumStrings.en;
 return {albums,details,all,unknown,close};
}
function albumIdentity(item){
 const title=typeof item?.album==='string'?item.album.trim():'';
 const artist=typeof item?.albumartist==='string'&&item.albumartist.trim()?item.albumartist.trim():typeof item?.artist==='string'?item.artist.trim():'';
 const norm=s=>s.toLocaleLowerCase().normalize('NFC');
 return title?JSON.stringify([norm(title),norm(artist)]):'unknown';
}
function albumCards(rows){
 const groups=new Map();
 for(const row of rows){
  const item=row.item,key=albumIdentity(item);
  let group=groups.get(key);
  if(!group){
   group={key,title:key==='unknown'?'':item.album.trim(),artist:key==='unknown'?'':(typeof item.albumartist==='string'&&item.albumartist.trim()?item.albumartist.trim():typeof item.artist==='string'?item.artist.trim():''),count:0,picture:null};
   groups.set(key,group);
  }
  group.count++;
  if(!group.picture&&typeof item.picture==='string'&&/^data:image\//.test(item.picture))group.picture=item.picture;
 }
 return [...groups.values()].sort((a,b)=>a.key==='unknown'?1:b.key==='unknown'?-1:a.title.localeCompare(b.title)||a.artist.localeCompare(b.artist));
}


const enhancerStrings={"el":["Σύγκριση A/B","Λήψη ρυθμίσεων","Εφαρμογή","Κενή θέση","Αποθηκεύτηκε","Εφαρμόστηκε","Σήμα μετά τον limiter (μονοφωνική μίξη)","Κορυφή δείγματος","RMS","Μείωση limiter","Κορυφή ≥ 0 dBFS","Ανενεργό σήμα","Οι ρυθμίσεις A/B διατηρούνται μόνο στη συνεδρία. Δεν αλλάζουν την ένταση αναπαραγωγής, το τέμπο ή τη δρομολόγηση."],"en":["A/B comparison","Capture settings","Apply","Empty slot","Captured","Applied","Post-limiter signal (mono mix)","Sample peak","RMS","Limiter reduction","Peak ≥ 0 dBFS","Inactive signal","A/B settings last for this session only. Playback volume, tempo and routing are unchanged."],"fr":["Comparaison A/B","Capturer les réglages","Appliquer","Emplacement vide","Capturé","Appliqué","Signal après limiteur (mixage mono)","Crête d’échantillon","RMS","Réduction du limiteur","Crête ≥ 0 dBFS","Signal inactif","Réglages A/B pour cette session seulement. Volume de lecture, tempo et routage inchangés."],"de":["A/B-Vergleich","Einstellungen erfassen","Anwenden","Leerer Speicherplatz","Erfasst","Angewendet","Signal nach Limiter (Monomix)","Sample-Spitze","RMS","Limiter-Absenkung","Spitze ≥ 0 dBFS","Inaktives Signal","A/B-Einstellungen nur für diese Sitzung. Wiedergabelautstärke, Tempo und Routing bleiben unverändert."],"es":["Comparación A/B","Capturar ajustes","Aplicar","Ranura vacía","Capturado","Aplicado","Señal tras el limitador (mezcla mono)","Pico de muestra","RMS","Reducción del limitador","Pico ≥ 0 dBFS","Señal inactiva","Ajustes A/B solo para esta sesión. El volumen de reproducción, el tempo y el enrutamiento no cambian."],"it":["Confronto A/B","Cattura impostazioni","Applica","Slot vuoto","Acquisito","Applicato","Segnale dopo il limiter (mix mono)","Picco campione","RMS","Riduzione limiter","Picco ≥ 0 dBFS","Segnale inattivo","Impostazioni A/B solo per questa sessione. Volume di riproduzione, tempo e routing invariati."],"pt":["Comparação A/B","Capturar definições","Aplicar","Posição vazia","Capturado","Aplicado","Sinal após limitador (mistura mono)","Pico de amostra","RMS","Redução do limitador","Pico ≥ 0 dBFS","Sinal inativo","Definições A/B apenas nesta sessão. Volume de reprodução, tempo e encaminhamento não mudam."],"ru":["Сравнение A/B","Сохранить настройки","Применить","Пустой слот","Сохранено","Применено","Сигнал после лимитера (моно)","Пик отсчёта","RMS","Ослабление лимитера","Пик ≥ 0 dBFS","Сигнал неактивен","Настройки A/B только для текущего сеанса. Громкость воспроизведения, темп и маршрутизация не меняются."],"tr":["A/B karşılaştırması","Ayarları yakala","Uygula","Boş yuva","Kaydedildi","Uygulandı","Sınırlayıcı sonrası sinyal (mono karışım)","Örnek tepe","RMS","Sınırlayıcı azaltması","Tepe ≥ 0 dBFS","Sinyal etkin değil","A/B ayarları yalnızca bu oturum içindir. Oynatma ses düzeyi, tempo ve yönlendirme değişmez."],"pl":["Porównanie A/B","Zapisz ustawienia","Zastosuj","Puste miejsce","Zapisano","Zastosowano","Sygnał za limiterem (miks mono)","Szczyt próbki","RMS","Redukcja limitera","Szczyt ≥ 0 dBFS","Sygnał nieaktywny","Ustawienia A/B tylko w tej sesji. Głośność odtwarzania, tempo i routing bez zmian."],"nl":["A/B-vergelijking","Instellingen vastleggen","Toepassen","Lege plek","Vastgelegd","Toegepast","Signaal na limiter (monomix)","Samplepiek","RMS","Limiterreductie","Piek ≥ 0 dBFS","Inactief signaal","A/B-instellingen gelden alleen voor deze sessie. Afspeelvolume, tempo en routering blijven gelijk."],"sv":["A/B-jämförelse","Spara inställningar","Tillämpa","Tom plats","Sparat","Tillämpat","Signal efter limiter (monomix)","Sampletopp","RMS","Limiterreduktion","Topp ≥ 0 dBFS","Inaktiv signal","A/B-inställningar gäller bara denna session. Uppspelningsvolym, tempo och routning ändras inte."],"da":["A/B-sammenligning","Gem indstillinger","Anvend","Tom plads","Gemt","Anvendt","Signal efter limiter (monomiks)","Sampletop","RMS","Limiterreduktion","Top ≥ 0 dBFS","Inaktivt signal","A/B-indstillinger gælder kun denne session. Afspilningslydstyrke, tempo og routing ændres ikke."],"no":["A/B-sammenligning","Lagre innstillinger","Bruk","Tom plass","Lagret","Brukt","Signal etter limiter (monomiks)","Sampletopp","RMS","Limiterreduksjon","Topp ≥ 0 dBFS","Inaktivt signal","A/B-innstillinger gjelder bare denne økten. Avspillingsvolum, tempo og ruting endres ikke."],"fi":["A/B-vertailu","Tallenna asetukset","Käytä","Tyhjä paikka","Tallennettu","Käytössä","Signaali rajoittimen jälkeen (mono)","Näytehuippu","RMS","Rajoittimen vaimennus","Huippu ≥ 0 dBFS","Signaali ei aktiivinen","A/B-asetukset vain tässä istunnossa. Toiston äänenvoimakkuus, tempo ja reititys eivät muutu."],"cs":["Porovnání A/B","Zachytit nastavení","Použít","Prázdná pozice","Zachyceno","Použito","Signál za limiterem (mono mix)","Špička vzorku","RMS","Útlum limiteru","Špička ≥ 0 dBFS","Neaktivní signál","Nastavení A/B pouze pro tuto relaci. Hlasitost přehrávání, tempo a směrování se nemění."],"sk":["Porovnanie A/B","Zachytiť nastavenia","Použiť","Prázdna pozícia","Zachytené","Použité","Signál za limiterom (mono mix)","Špička vzorky","RMS","Útlm limitera","Špička ≥ 0 dBFS","Neaktívny signál","Nastavenia A/B len v tejto relácii. Hlasitosť prehrávania, tempo a smerovanie sa nemenia."],"hu":["A/B összehasonlítás","Beállítások rögzítése","Alkalmazás","Üres hely","Rögzítve","Alkalmazva","Jel a limiter után (monó mix)","Mintacsúcs","RMS","Limiter csillapítása","Csúcs ≥ 0 dBFS","Inaktív jel","A/B beállítások csak ebben a munkamenetben. A lejátszási hangerő, tempó és útvonal nem változik."],"ro":["Comparație A/B","Capturează setările","Aplică","Slot gol","Capturat","Aplicat","Semnal după limitator (mix mono)","Vârf de eșantion","RMS","Reducerea limitatorului","Vârf ≥ 0 dBFS","Semnal inactiv","Setări A/B doar în această sesiune. Volumul de redare, tempoul și rutarea nu se schimbă."],"uk":["Порівняння A/B","Зберегти налаштування","Застосувати","Порожній слот","Збережено","Застосовано","Сигнал після лімітера (моно)","Пік відліку","RMS","Зниження лімітера","Пік ≥ 0 dBFS","Неактивний сигнал","Налаштування A/B лише для цього сеансу. Гучність відтворення, темп і маршрутизація не змінюються."]};
function enhancerUi(lang){
 const [ab,capture,apply,empty,captured,applied,meter,peak,rms,reduction,over,idle,notice]=enhancerStrings[lang]||enhancerStrings.en;
 return {ab,capture,apply,empty,captured,applied,meter,peak,rms,reduction,over,idle,notice};
}
// A/B captures processing settings only, never playback state or routing.
function captureEffects(state){
 if(!state||!Array.isArray(state.eqBands)||state.eqBands.length!==10)return null;
 const p={name:'A/B',bands:[...state.eqBands]};
 for(const key of ['bassBoost','presence','balance','compressorMode','reverbAmount','exciterAmount','volumeBoost','surround','compressor','reverb','exciter'])p[key]=state[key];
 const within=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max;
 if(!p.bands.every(n=>within(n,-12,12))||!['bassBoost','volumeBoost'].every(k=>within(p[k],0,12))||
 !['presence','surround','reverbAmount','exciterAmount'].every(k=>within(p[k],0,100))||!within(p.balance,-100,100)||
 !['gentle','standard','night'].includes(p.compressorMode)||!['compressor','reverb','exciter'].every(k=>typeof p[k]==='boolean'))return null;
 return Object.freeze({...p,bands:Object.freeze(p.bands)});
}
// Web Audio's analyser reports a mono downmix. These are sample peaks,
// not oversampled true peak, nor independent left/right clipping readings.
function sampleMeter(samples){
 let peak=0,sum=0,count=0;
 for(const value of samples||[]){if(!Number.isFinite(value))continue;peak=Math.max(peak,Math.abs(value));sum+=value*value;count++;}
 const rms=count?Math.sqrt(sum/count):0,db=value=>value>0?20*Math.log10(value):-Infinity;
 return {peakDb:db(peak),rmsDb:db(rms),over:peak>=1,level:Math.max(0,Math.min(1,(db(peak)+60)/60))};
}

// Session-local observed maxima; not continuous clipping surveillance.
// Overlapping analyser blocks are not counted as independent events.
function createObservedPeakHold(){
 let state;
 function reset(){state={left:null,right:null,reduction:null,over:false};}
 reset();
 function observe(readings,estimates,reduction){
  for(const [i,key] of ['left','right'].entries()){
   const value=readings?.[i]?.peakDb;
   if(Number.isFinite(value)||value===-Infinity){
    state[key]=state[key]===null?value:Math.max(state[key],value);
    if(value>=0)state.over=true;
   }
   if(estimates?.[i]?.interpolated===true&&Number.isFinite(estimates[i].db)&&estimates[i].db>=0)state.over=true;
  }
  if(Number.isFinite(reduction)&&reduction<=0)state.reduction=state.reduction===null?reduction:Math.min(state.reduction,reduction);
 }
 return {observe,reset,read:()=>({...state})};
}
// Profiles are intentionally local and never authorize or switch an endpoint.
// Only uniquely identifiable, currently named concrete audio outputs qualify.
function outputProfileCandidates(devices){
 const rows=[],ids=new Set();
 for(const d of Array.from(devices||[]).slice(0,256)){
  if(d?.kind!=='audiooutput'||typeof d.deviceId!=='string'||!d.deviceId||d.deviceId.length>512||['default','communications'].includes(d.deviceId)||ids.has(d.deviceId)||typeof d.label!=='string')continue;
  const label=d.label.trim();if(!label||label.length>240||/[\u0000-\u001f\u007f]/.test(label))continue;
  ids.add(d.deviceId);rows.push({id:d.deviceId,label});if(rows.length>=64)break;
 }
 return rows.sort((a,b)=>a.label.localeCompare(b.label)||a.id.localeCompare(b.id));
}
function validOutputProfiles(rows){
 if(!Array.isArray(rows)||rows.length>32)return false;
 const seen=new Set();
 return rows.every(row=>{
  if(!row||Object.keys(row).length!==2||typeof row.key!=='string'||! /^[0-9a-f]{64}$/.test(row.key)||seen.has(row.key)||!row.snapshot)return false;
  const expected=captureEffects({...row.snapshot,eqBands:row.snapshot.bands});
  if(!expected||Object.keys(expected).length!==Object.keys(row.snapshot).length||!Object.keys(expected).every(k=>JSON.stringify(expected[k])===JSON.stringify(row.snapshot[k])))return false;
  seen.add(row.key);return true;
 });
}
function storeOutputProfile(rows,key,state){
 if(!validOutputProfiles(rows)||typeof key!=='string'||! /^[0-9a-f]{64}$/.test(key))return null;
 const snapshot=captureEffects(state);if(!snapshot)return null;
 const next=[...rows.filter(r=>r.key!==key),{key,snapshot}];return validOutputProfiles(next)?next:null;
}
// Equal-level diagnostic comparison can only attenuate, never amplify.
// The target also respects the measured estimated -1 dBTP ceiling.
function abAttenuationPlan(a,b){
 if(![a?.lufs,b?.lufs,a?.peak,b?.peak].every(Number.isFinite))return null;
 const target=Math.min(a.lufs,b.lufs,a.lufs-Math.max(0,a.peak+1),b.lufs-Math.max(0,b.peak+1));
 return {target,A:Math.min(0,target-a.lufs),B:Math.min(0,target-b.lufs)};
}
// Passive measurement branch: no connection back to the audible destination.
function attachStereoMeter(ctx,source){
 const tap=ctx.createGain();tap.gain.value=1;tap.channelCount=2;tap.channelCountMode='explicit';tap.channelInterpretation='speakers';
 const split=ctx.createChannelSplitter(2),left=ctx.createAnalyser(),right=ctx.createAnalyser();
 left.fftSize=right.fftSize=2048;source.connect(tap);tap.connect(split);split.connect(left,0);split.connect(right,1);
 return {tap,split,left,right};
}
// Normalized 16-tap windowed sinc, three fractional phases: bounded 4x
// recent-block estimate, not continuous BS.1770 true-peak certification.
const interSampleKernels=Object.freeze([.25,.5,.75].map(phase=>{
 const weights=Array.from({length:16},(_,j)=>{
  const x=phase-(j-7),sinc=Math.abs(x)<1e-12?1:Math.sin(Math.PI*x)/(Math.PI*x);
  return Math.abs(x)<8?sinc*(.5+.5*Math.cos(Math.PI*x/8)):0;
 });
 const sum=weights.reduce((a,b)=>a+b,0);return Object.freeze(weights.map(w=>w/sum));
}));
function interSampleEstimate(samples){
 if(!samples||!Number.isSafeInteger(samples.length)||samples.length<1||samples.length>4096)return null;
 let peak=0;for(let i=0;i<samples.length;i++){const x=samples[i];if(!Number.isFinite(x))return null;peak=Math.max(peak,Math.abs(x));}
 for(let i=7;i+8<samples.length;i++)for(const weights of interSampleKernels){
  let x=0;for(let j=0;j<16;j++)x+=samples[i+j-7]*weights[j];peak=Math.max(peak,Math.abs(x));
 }
 return {db:peak>0?20*Math.log10(peak):-Infinity,over:peak>=1,interpolated:samples.length>=16};
}
const enhancerViewStrings={"el":["Βασική","Προηγμένη","Προβολή ενισχυτή","Προεπιλογές και βασικά εφέ. Οι προηγμένες ρυθμίσεις διατηρούνται."],"en":["Basic","Advanced","Enhancer view","Presets and basic effects. Advanced settings are retained."],"fr":["Simple","Avancé","Vue de l’amélioration audio","Préréglages et effets de base. Les réglages avancés sont conservés."],"de":["Einfach","Erweitert","Enhancer-Ansicht","Voreinstellungen und Basiseffekte. Erweiterte Einstellungen bleiben erhalten."],"es":["Básica","Avanzada","Vista del mejorador","Preajustes y efectos básicos. Se conservan los ajustes avanzados."],"it":["Base","Avanzata","Vista del miglioratore","Preset ed effetti di base. Le impostazioni avanzate restano invariate."],"pt":["Básica","Avançada","Vista do melhorador","Predefinições e efeitos básicos. As definições avançadas são mantidas."],"ru":["Базовый","Расширенный","Вид улучшения звука","Пресеты и основные эффекты. Расширенные настройки сохраняются."],"tr":["Temel","Gelişmiş","Ses geliştirme görünümü","Ön ayarlar ve temel efektler. Gelişmiş ayarlar korunur."],"pl":["Podstawowy","Zaawansowany","Widok ulepszania dźwięku","Presety i podstawowe efekty. Ustawienia zaawansowane pozostają bez zmian."],"nl":["Basis","Geavanceerd","Geluidsverbeteringsweergave","Voorinstellingen en basiseffecten. Geavanceerde instellingen blijven behouden."],"sv":["Grundläggande","Avancerad","Ljudförbättringsvy","Förinställningar och grundläggande effekter. Avancerade inställningar bevaras."],"da":["Grundlæggende","Avanceret","Lydforbedringsvisning","Forudindstillinger og basiseffekter. Avancerede indstillinger bevares."],"no":["Grunnleggende","Avansert","Lydforbedringsvisning","Forhåndsinnstillinger og grunnleggende effekter. Avanserte innstillinger beholdes."],"fi":["Perus","Edistynyt","Äänenparannusnäkymä","Esiasetukset ja perustehosteet. Lisäasetukset säilyvät."],"cs":["Základní","Pokročilé","Zobrazení vylepšení zvuku","Předvolby a základní efekty. Pokročilá nastavení zůstávají zachována."],"sk":["Základné","Pokročilé","Zobrazenie vylepšenia zvuku","Predvoľby a základné efekty. Pokročilé nastavenia zostávajú zachované."],"hu":["Alap","Haladó","Hangjavító nézet","Előbeállítások és alapvető effektek. A haladó beállítások megmaradnak."],"ro":["De bază","Avansată","Vizualizare îmbunătățire audio","Presetări și efecte de bază. Setările avansate sunt păstrate."],"uk":["Базовий","Розширений","Вигляд покращення звуку","Пресети й основні ефекти. Розширені налаштування зберігаються."]};
function enhancerViewUi(lang){
 const [basic,advanced,view,hint]=enhancerViewStrings[lang]||enhancerViewStrings.en;
 return {basic,advanced,view,hint};
}
const videoToolsStrings={"el":["Εργαλεία βίντεο","Δεν υπάρχει ενεργό βίντεο","Επιλογή κεφαλαίου","Ηχητική ροή","Ροή υποτίτλων","Η πηγή άλλαξε. Επίλεξε ξανά."],"en":["Video tools","No active video","Choose chapter","Audio track","Subtitle track","Source changed. Choose again."],"fr":["Outils vidéo","Aucune vidéo active","Choisir un chapitre","Piste audio","Piste de sous-titres","La source a changé. Choisissez à nouveau."],"de":["Videowerkzeuge","Kein aktives Video","Kapitel wählen","Audiospur","Untertitelspur","Quelle geändert. Erneut wählen."],"es":["Herramientas de vídeo","Sin vídeo activo","Elegir capítulo","Pista de audio","Pista de subtítulos","La fuente cambió. Elige de nuevo."],"it":["Strumenti video","Nessun video attivo","Scegli capitolo","Traccia audio","Traccia sottotitoli","La sorgente è cambiata. Seleziona di nuovo."],"pt":["Ferramentas de vídeo","Sem vídeo ativo","Escolher capítulo","Faixa de áudio","Faixa de legendas","A fonte mudou. Escolha novamente."],"ru":["Инструменты видео","Нет активного видео","Выбрать главу","Аудиодорожка","Дорожка субтитров","Источник изменился. Выберите снова."],"tr":["Video araçları","Etkin video yok","Bölüm seç","Ses parçası","Altyazı parçası","Kaynak değişti. Yeniden seçin."],"pl":["Narzędzia wideo","Brak aktywnego wideo","Wybierz rozdział","Ścieżka audio","Ścieżka napisów","Źródło się zmieniło. Wybierz ponownie."],"nl":["Videogereedschap","Geen actieve video","Kies hoofdstuk","Audiospoor","Ondertitelspoor","Bron gewijzigd. Kies opnieuw."],"sv":["Videoverktyg","Ingen aktiv video","Välj kapitel","Ljudspår","Textningsspår","Källan har ändrats. Välj igen."],"da":["Videoværktøjer","Ingen aktiv video","Vælg kapitel","Lydspor","Undertekstspor","Kilden er ændret. Vælg igen."],"no":["Videoverktøy","Ingen aktiv video","Velg kapittel","Lydspor","Undertekstspor","Kilden er endret. Velg på nytt."],"fi":["Videotyökalut","Ei aktiivista videota","Valitse luku","Ääniraita","Tekstitysraita","Lähde muuttui. Valitse uudelleen."],"cs":["Nástroje videa","Žádné aktivní video","Vybrat kapitolu","Zvuková stopa","Stopa titulků","Zdroj se změnil. Vyberte znovu."],"sk":["Nástroje videa","Žiadne aktívne video","Vybrať kapitolu","Zvuková stopa","Stopa titulkov","Zdroj sa zmenil. Vyberte znova."],"hu":["Videóeszközök","Nincs aktív videó","Fejezet választása","Hangsáv","Feliratsáv","A forrás megváltozott. Válasszon újra."],"ro":["Instrumente video","Niciun videoclip activ","Alege capitolul","Pistă audio","Pistă de subtitrare","Sursa s-a schimbat. Alege din nou."],"uk":["Відеоінструменти","Немає активного відео","Вибрати розділ","Аудіодоріжка","Доріжка субтитрів","Джерело змінилося. Виберіть знову."]};
function videoToolsUi(lang){
 const [title,inactive,chapter,audio,subtitle,changed]=videoToolsStrings[lang]||videoToolsStrings.en;
 return {title,inactive,chapter,audio,subtitle,changed};
}
function videoControlSignature(options){
 return JSON.stringify(Array.from(options||[],o=>[String(o.value),String(o.textContent),!!o.disabled,!!o.hidden]));
}
function validVideoControlChange(captured,current,option,options){
 return !!captured&&!!current&&captured.epoch===current.epoch&&captured.signature===current.signature&&
  current.ready===true&&typeof option==='string'&&Array.from(options||[]).some(o=>o.value===option&&!o.disabled&&!o.hidden);
}
const subtitleCenterStrings={"el":["Κέντρο υποτίτλων","Επιστροφή στο βίντεο","Ενεργή πηγή βίντεο","Δεν έχει επιλεγεί ενεργό βίντεο"],"en":["Subtitles Center","Back to video","Active video source","No active video selected"],"fr":["Centre de sous-titres","Retour à la vidéo","Source vidéo active","Aucune vidéo active sélectionnée"],"de":["Untertitelzentrum","Zurück zum Video","Aktive Videoquelle","Kein aktives Video ausgewählt"],"es":["Centro de subtítulos","Volver al vídeo","Fuente de vídeo activa","No hay vídeo activo seleccionado"],"it":["Centro sottotitoli","Torna al video","Sorgente video attiva","Nessun video attivo selezionato"],"pt":["Centro de legendas","Voltar ao vídeo","Fonte de vídeo ativa","Nenhum vídeo ativo selecionado"],"ru":["Центр субтитров","Вернуться к видео","Активный источник видео","Активное видео не выбрано"],"tr":["Altyazı merkezi","Videoya dön","Etkin video kaynağı","Etkin video seçilmedi"],"pl":["Centrum napisów","Wróć do wideo","Aktywne źródło wideo","Nie wybrano aktywnego wideo"],"nl":["Ondertitelcentrum","Terug naar video","Actieve videobron","Geen actieve video geselecteerd"],"sv":["Textningscenter","Tillbaka till video","Aktiv videokälla","Ingen aktiv video vald"],"da":["Undertekstcenter","Tilbage til video","Aktiv videokilde","Ingen aktiv video valgt"],"no":["Undertekstsenter","Tilbake til video","Aktiv videokilde","Ingen aktiv video valgt"],"fi":["Tekstityskeskus","Takaisin videoon","Aktiivinen videolähde","Ei aktiivista videota valittuna"],"cs":["Centrum titulků","Zpět na video","Aktivní zdroj videa","Není vybráno aktivní video"],"sk":["Centrum titulkov","Späť na video","Aktívny zdroj videa","Nie je vybrané aktívne video"],"hu":["Feliratközpont","Vissza a videóhoz","Aktív videóforrás","Nincs aktív videó kiválasztva"],"ro":["Centru de subtitrări","Înapoi la videoclip","Sursă video activă","Niciun videoclip activ selectat"],"uk":["Центр субтитрів","Назад до відео","Активне джерело відео","Активне відео не вибрано"]};
function subtitleCenterUi(lang){
 const [title,back,source,empty]=subtitleCenterStrings[lang]||subtitleCenterStrings.en;
 return {title,back,source,empty};
}
const photoGalleryStrings={"el":["Πλέγμα","Λίστα","Προβολή συλλογής","Φωτογραφίες","Αποτελέσματα","Αξιολογημένες","Χωρίς αξιολόγηση","Κατανομή αξιολογήσεων","Δεν υπάρχουν αποτελέσματα"],"en":["Grid","List","Gallery view","Photos","Results","Rated","Unrated","Rating distribution","No matching photos"],"fr":["Grille","Liste","Vue de la galerie","Photos","Résultats","Notées","Non notées","Répartition des notes","Aucune photo correspondante"],"de":["Raster","Liste","Galerieansicht","Fotos","Ergebnisse","Bewertet","Unbewertet","Bewertungsverteilung","Keine passenden Fotos"],"es":["Cuadrícula","Lista","Vista de galería","Fotos","Resultados","Valoradas","Sin valorar","Distribución de valoraciones","Sin fotos coincidentes"],"it":["Griglia","Elenco","Vista galleria","Foto","Risultati","Valutate","Non valutate","Distribuzione valutazioni","Nessuna foto corrispondente"],"pt":["Grelha","Lista","Vista da galeria","Fotos","Resultados","Avaliadas","Sem avaliação","Distribuição de avaliações","Sem fotos correspondentes"],"ru":["Сетка","Список","Вид галереи","Фото","Результаты","С оценкой","Без оценки","Распределение оценок","Нет подходящих фото"],"tr":["Izgara","Liste","Galeri görünümü","Fotoğraflar","Sonuçlar","Puanlanan","Puansız","Puan dağılımı","Eşleşen fotoğraf yok"],"pl":["Siatka","Lista","Widok galerii","Zdjęcia","Wyniki","Ocenione","Bez oceny","Rozkład ocen","Brak pasujących zdjęć"],"nl":["Raster","Lijst","Galerijweergave","Foto’s","Resultaten","Beoordeeld","Onbeoordeeld","Verdeling beoordelingen","Geen overeenkomende foto’s"],"sv":["Rutnät","Lista","Gallerivy","Foton","Resultat","Betygsatta","Ej betygsatta","Betygsfördelning","Inga matchande foton"],"da":["Gitter","Liste","Gallerivisning","Fotos","Resultater","Bedømte","Ikke bedømte","Bedømmelsesfordeling","Ingen matchende fotos"],"no":["Rutenett","Liste","Gallerivisning","Bilder","Resultater","Vurderte","Uvurderte","Vurderingsfordeling","Ingen samsvarende bilder"],"fi":["Ruudukko","Luettelo","Gallerianäkymä","Kuvat","Tulokset","Arvioidut","Arvioimattomat","Arviojakauma","Ei vastaavia kuvia"],"cs":["Mřížka","Seznam","Zobrazení galerie","Fotografie","Výsledky","Hodnocené","Nehodnocené","Rozložení hodnocení","Žádné odpovídající fotografie"],"sk":["Mriežka","Zoznam","Zobrazenie galérie","Fotografie","Výsledky","Hodnotené","Nehodnotené","Rozdelenie hodnotení","Žiadne zodpovedajúce fotografie"],"hu":["Rács","Lista","Galérianézet","Fotók","Találatok","Értékelt","Nem értékelt","Értékelések eloszlása","Nincs megfelelő fotó"],"ro":["Grilă","Listă","Vizualizare galerie","Fotografii","Rezultate","Evaluate","Neevaluate","Distribuția evaluărilor","Nicio fotografie potrivită"],"uk":["Сітка","Список","Вигляд галереї","Фотографії","Результати","Оцінені","Без оцінки","Розподіл оцінок","Немає відповідних фотографій"]};
function photoGalleryUi(lang){
 const [grid,list,view,photos,results,rated,unrated,distribution,empty]=photoGalleryStrings[lang]||photoGalleryStrings.en;
 return {grid,list,view,photos,results,rated,unrated,distribution,empty};
}
const conversionCenterStrings={"el":["Κέντρο μετατροπών","Σύνολο","Αναμονή","Ενεργές","Ολοκληρωμένες","Αποτυχίες","Ακυρωμένες","Μετακίνηση πάνω","Μετακίνηση κάτω","Άνοιγμα ουράς","Προετοιμασία"],"en":["Conversion center","Total","Waiting","Active","Completed","Failed","Cancelled","Move up","Move down","Open queue","Preparing"],"fr":["Centre de conversion","Total","En attente","Actives","Terminées","Échecs","Annulées","Monter","Descendre","Ouvrir la file","Préparation"],"de":["Konvertierungszentrale","Gesamt","Wartend","Aktiv","Abgeschlossen","Fehlgeschlagen","Abgebrochen","Nach oben","Nach unten","Warteschlange öffnen","Vorbereitung"],"es":["Centro de conversión","Total","En espera","Activas","Completadas","Fallidas","Canceladas","Subir","Bajar","Abrir cola","Preparando"],"it":["Centro conversioni","Totale","In attesa","Attive","Completate","Fallite","Annullate","Sposta su","Sposta giù","Apri coda","Preparazione"],"pt":["Centro de conversão","Total","Em espera","Ativas","Concluídas","Falhas","Canceladas","Mover para cima","Mover para baixo","Abrir fila","A preparar"],"ru":["Центр преобразования","Всего","Ожидание","Активные","Завершённые","Ошибки","Отменённые","Вверх","Вниз","Открыть очередь","Подготовка"],"tr":["Dönüştürme merkezi","Toplam","Bekleyen","Etkin","Tamamlanan","Başarısız","İptal edilen","Yukarı taşı","Aşağı taşı","Kuyruğu aç","Hazırlanıyor"],"pl":["Centrum konwersji","Razem","Oczekujące","Aktywne","Ukończone","Nieudane","Anulowane","Przenieś w górę","Przenieś w dół","Otwórz kolejkę","Przygotowanie"],"nl":["Conversiecentrum","Totaal","Wachtend","Actief","Voltooid","Mislukt","Geannuleerd","Omhoog","Omlaag","Wachtrij openen","Voorbereiden"],"sv":["Konverteringscenter","Totalt","Väntar","Aktiva","Slutförda","Misslyckade","Avbrutna","Flytta upp","Flytta ned","Öppna kö","Förbereder"],"da":["Konverteringscenter","I alt","Venter","Aktive","Fuldførte","Mislykkede","Annullerede","Flyt op","Flyt ned","Åbn kø","Forbereder"],"no":["Konverteringssenter","Totalt","Venter","Aktive","Fullførte","Mislykkede","Avbrutte","Flytt opp","Flytt ned","Åpne kø","Forbereder"],"fi":["Muunnoskeskus","Yhteensä","Odottaa","Aktiiviset","Valmiit","Epäonnistuneet","Peruutetut","Siirrä ylös","Siirrä alas","Avaa jono","Valmistellaan"],"cs":["Centrum převodu","Celkem","Čekající","Aktivní","Dokončené","Neúspěšné","Zrušené","Posunout nahoru","Posunout dolů","Otevřít frontu","Příprava"],"sk":["Centrum prevodu","Spolu","Čakajúce","Aktívne","Dokončené","Neúspešné","Zrušené","Posunúť nahor","Posunúť nadol","Otvoriť front","Príprava"],"hu":["Konverziós központ","Összesen","Várakozó","Aktív","Befejezett","Sikertelen","Megszakított","Mozgatás fel","Mozgatás le","Sor megnyitása","Előkészítés"],"ro":["Centru de conversie","Total","În așteptare","Active","Finalizate","Eșuate","Anulate","Mută în sus","Mută în jos","Deschide coada","Pregătire"],"uk":["Центр конвертації","Усього","Очікують","Активні","Завершені","Невдалі","Скасовані","Перемістити вгору","Перемістити вниз","Відкрити чергу","Підготовка"]};
function conversionCenterUi(lang){
 const [title,total,wait,work,done,failed,cancelled,up,down,open,preparing]=conversionCenterStrings[lang]||conversionCenterStrings.en;
 return {title,total,wait,work,done,failed,cancelled,up,down,open,preparing};
}
const layoutStrings={"el":["Σύγχρονη","Κλασική","Συμπαγής","Συντομεύσεις","Ύψος λίστας αναπαραγωγής"],"en":["Modern","Classic","Compact","Shortcuts","Playlist height"],"fr":["Moderne","Classique","Compacte","Raccourcis","Hauteur de la liste de lecture"],"de":["Modern","Klassisch","Kompakt","Kurzbefehle","Höhe der Wiedergabeliste"],"es":["Moderna","Clásica","Compacta","Accesos directos","Altura de la lista"],"it":["Moderna","Classica","Compatta","Scorciatoie","Altezza playlist"],"pt":["Moderna","Clássica","Compacta","Atalhos","Altura da lista"],"ru":["Современная","Классическая","Компактная","Ярлыки","Высота списка"],"tr":["Modern","Klasik","Kompakt","Kısayollar","Çalma listesi yüksekliği"],"pl":["Nowoczesny","Klasyczny","Kompaktowy","Skróty","Wysokość playlisty"],"nl":["Modern","Klassiek","Compact","Snelkoppelingen","Hoogte afspeellijst"],"sv":["Modern","Klassisk","Kompakt","Genvägar","Spellistans höjd"],"da":["Moderne","Klassisk","Kompakt","Genveje","Afspilningslistens højde"],"no":["Moderne","Klassisk","Kompakt","Snarveier","Spillelistens høyde"],"fi":["Moderni","Klassinen","Tiivis","Pikavalinnat","Soittolistan korkeus"],"cs":["Moderní","Klasické","Kompaktní","Zkratky","Výška seznamu skladeb"],"sk":["Moderné","Klasické","Kompaktné","Skratky","Výška zoznamu skladieb"],"hu":["Modern","Klasszikus","Kompakt","Gyorselérések","Lejátszási lista magassága"],"ro":["Modern","Clasic","Compact","Comenzi rapide","Înălțimea listei de redare"],"uk":["Сучасний","Класичний","Компактний","Ярлики","Висота списку відтворення"]};
function layoutUi(lang){
 const [modern,classic,compact,shortcuts,playlistHeight]=layoutStrings[lang]||layoutStrings.en;
 return {default:modern,classic,compact,shortcuts,playlistHeight};
}
function validLayout(value){return ['default','classic','compact'].includes(value);}
function layoutHeightKey(layout){return validLayout(layout)?layout==='default'?'waveframe.playlistHeight':'waveframe.layoutHeight.'+layout:null;}
function layoutContextKey(layout){return validLayout(layout)?'waveframe.layoutContext.'+layout:null;}
function validLayoutHeight(value){return typeof value==='string'&&/^\d{3}$/.test(value)&&Number(value)>=120&&Number(value)<=500;}
function defaultLayoutHeight(layout){return layout==='compact'?160:220;}
const glassStrings={"el":["Οπτική επένδυση","Τυπική","Signature Glass","Υλικό παραθύρου","Ενεργή επένδυση γυαλιού","Συμπαγής εναλλακτική εμφάνιση","Η παλέτα και η διάταξη παραμένουν ανεξάρτητες."],"en":["Visual treatment","Standard","Signature Glass","Window material","Glass treatment active","Solid fallback active","Skin and layout remain independent."],"fr":["Traitement visuel","Standard","Signature Glass","Matériau de fenêtre","Verre actif","Alternative opaque active","Le thème et la disposition restent indépendants."],"de":["Oberflächenstil","Standard","Signature Glass","Fenstermaterial","Glasstil aktiv","Undurchsichtige Alternative aktiv","Farbschema und Layout bleiben unabhängig."],"es":["Tratamiento visual","Estándar","Signature Glass","Material de ventana","Efecto de cristal activo","Alternativa opaca activa","El tema y el diseño son independientes."],"it":["Trattamento visivo","Standard","Signature Glass","Materiale finestra","Effetto vetro attivo","Alternativa opaca attiva","Tema e layout restano indipendenti."],"pt":["Tratamento visual","Padrão","Signature Glass","Material da janela","Efeito de vidro ativo","Alternativa opaca ativa","O tema e a disposição são independentes."],"ru":["Оформление","Стандартное","Signature Glass","Материал окна","Стеклянное оформление активно","Непрозрачный вариант активен","Палитра и компоновка независимы."],"tr":["Görsel kaplama","Standart","Signature Glass","Pencere malzemesi","Cam kaplama etkin","Opak alternatif etkin","Tema ve düzen bağımsızdır."],"pl":["Wykończenie wizualne","Standardowe","Signature Glass","Materiał okna","Efekt szkła aktywny","Aktywny wariant nieprzezroczysty","Motyw i układ pozostają niezależne."],"nl":["Visuele afwerking","Standaard","Signature Glass","Venstermateriaal","Glasafwerking actief","Dekkend alternatief actief","Thema en indeling blijven onafhankelijk."],"sv":["Visuell utformning","Standard","Signature Glass","Fönstermaterial","Glaseffekt aktiv","Ogenomskinligt alternativ aktivt","Tema och layout är oberoende."],"da":["Visuel udformning","Standard","Signature Glass","Vinduesmateriale","Glaseffekt aktiv","Uigennemsigtigt alternativ aktivt","Tema og layout er uafhængige."],"no":["Visuell utforming","Standard","Signature Glass","Vindusmateriale","Glasseffekt aktiv","Ugjennomsiktig alternativ aktivt","Tema og oppsett er uavhengige."],"fi":["Visuaalinen tyyli","Vakio","Signature Glass","Ikkunamateriaali","Lasityyli käytössä","Peittävä vaihtoehto käytössä","Teema ja asettelu ovat erillisiä."],"cs":["Vizuální úprava","Standardní","Signature Glass","Materiál okna","Skleněný efekt aktivní","Neprůhledná alternativa aktivní","Motiv a rozložení jsou nezávislé."],"sk":["Vizuálna úprava","Štandardná","Signature Glass","Materiál okna","Sklenený efekt aktívny","Nepriehľadná alternatíva aktívna","Motív a rozloženie sú nezávislé."],"hu":["Vizuális megjelenés","Alapértelmezett","Signature Glass","Ablak anyaga","Üveghatás aktív","Átlátszatlan alternatíva aktív","A téma és az elrendezés független."],"ro":["Tratament vizual","Standard","Signature Glass","Materialul ferestrei","Efect de sticlă activ","Alternativă opacă activă","Tema și aspectul rămân independente."],"uk":["Візуальне оформлення","Стандартне","Signature Glass","Матеріал вікна","Скляне оформлення активне","Непрозора альтернатива активна","Тема та компонування незалежні."]};
function glassUi(lang){
 const [title,standard,signatureglass,material,active,solid,hint]=glassStrings[lang]||glassStrings.en;
 return {title,standard,signatureglass,material,active,solid,hint};
}
function visualTreatmentState(preference,environment={}){
 if(preference!=='signatureglass')return 'standard';
 return environment.backdrop===true&&environment.transparency===true&&environment.restricted!==true&&environment.forcedColors!==true?'glass':'solid';
}
const homeStrings={"el":["Αρχική","Τρέχουσα αναπαραγωγή","Δεν έχει επιλεγεί πολυμέσο","Ζωντανή πηγή ήχου","Χώροι εργασίας","Ουρά πολυμέσων","Άνοιγμα αναπαραγωγής","Σε παύση","Σε αναπαραγωγή"],"en":["Home","Now playing","No media selected","Live audio source","Workspaces","Media queue","Open playback","Paused","Playing"],"fr":["Accueil","Lecture en cours","Aucun média sélectionné","Source audio en direct","Espaces de travail","File multimédia","Ouvrir la lecture","En pause","En lecture"],"de":["Startseite","Aktuelle Wiedergabe","Kein Medium ausgewählt","Live-Audioquelle","Arbeitsbereiche","Medienwarteschlange","Wiedergabe öffnen","Pausiert","Wiedergabe läuft"],"es":["Inicio","Reproduciendo","Sin medios seleccionados","Fuente de audio en directo","Espacios de trabajo","Cola multimedia","Abrir reproducción","En pausa","Reproduciendo"],"it":["Home","In riproduzione","Nessun contenuto selezionato","Sorgente audio dal vivo","Spazi di lavoro","Coda multimediale","Apri riproduzione","In pausa","In riproduzione"],"pt":["Início","A reproduzir","Nenhum conteúdo selecionado","Fonte de áudio em direto","Espaços de trabalho","Fila multimédia","Abrir reprodução","Em pausa","A reproduzir"],"ru":["Главная","Сейчас играет","Медиа не выбрано","Источник звука в реальном времени","Рабочие пространства","Очередь медиа","Открыть проигрыватель","Пауза","Воспроизведение"],"tr":["Ana sayfa","Şimdi oynatılıyor","Medya seçilmedi","Canlı ses kaynağı","Çalışma alanları","Medya kuyruğu","Oynatmayı aç","Duraklatıldı","Oynatılıyor"],"pl":["Strona główna","Teraz odtwarzane","Nie wybrano multimediów","Źródło dźwięku na żywo","Obszary robocze","Kolejka multimediów","Otwórz odtwarzanie","Wstrzymano","Odtwarzanie"],"nl":["Start","Nu aan het afspelen","Geen media geselecteerd","Live audiobron","Werkruimten","Mediawachtrij","Afspelen openen","Gepauzeerd","Speelt"],"sv":["Hem","Spelas nu","Inga medier valda","Ljudkälla i realtid","Arbetsytor","Mediekö","Öppna uppspelning","Pausad","Spelar"],"da":["Hjem","Afspilles nu","Ingen medier valgt","Live lydkilde","Arbejdsområder","Mediekø","Åbn afspilning","På pause","Afspiller"],"no":["Hjem","Spilles nå","Ingen medier valgt","Direkte lydkilde","Arbeidsområder","Mediekø","Åpne avspilling","På pause","Spiller"],"fi":["Koti","Nyt toistetaan","Ei valittua mediaa","Reaaliaikainen äänilähde","Työtilat","Mediajono","Avaa toisto","Tauolla","Toistetaan"],"cs":["Domů","Právě se přehrává","Není vybráno médium","Živý zdroj zvuku","Pracovní prostory","Fronta médií","Otevřít přehrávání","Pozastaveno","Přehrává se"],"sk":["Domov","Práve sa prehráva","Nie je vybrané médium","Živý zdroj zvuku","Pracovné priestory","Front médií","Otvoriť prehrávanie","Pozastavené","Prehráva sa"],"hu":["Kezdőlap","Most játszott","Nincs kiválasztott média","Élő hangforrás","Munkaterületek","Médiasor","Lejátszás megnyitása","Szünetel","Lejátszás"],"ro":["Acasă","În redare","Niciun fișier media selectat","Sursă audio live","Spații de lucru","Coadă media","Deschide redarea","În pauză","În redare"],"uk":["Головна","Зараз відтворюється","Медіа не вибрано","Джерело звуку наживо","Робочі простори","Черга медіа","Відкрити відтворення","Призупинено","Відтворюється"]};
function homeUi(lang){
 const [title,now,empty,live,workspaces,queue,open,paused,playing]=homeStrings[lang]||homeStrings.en;
 return {title,now,empty,live,workspaces,queue,open,paused,playing};
}
function homeMediaModel(media,progress){
 const title=typeof media?.title==='string'?media.title.slice(0,512):'';
 const live=media?.active===true;
 const owner=media?.owner==='video'?'video':'audio';
 const duration=title&&Number.isFinite(progress?.duration)&&progress.duration>0?progress.duration:0;
 const position=duration&&Number.isFinite(progress?.position)?Math.max(0,Math.min(duration,progress.position)):0;
 const picture=title&&owner==='audio'&&typeof media.picture==='string'&&/^data:image\/(?:png|jpeg|webp|gif);base64,/.test(media.picture)?media.picture:'';
 return {title,owner,live,playing:media?.playing===true,duration,position,percent:duration?Math.round(position/duration*1000):0,
  artist:owner==='audio'&&typeof media?.artist==='string'?media.artist.slice(0,512):'',album:owner==='audio'&&typeof media?.album==='string'?media.album.slice(0,512):'',picture};
}
const resetStrings={"el":["Επαναφορά","Εφέ"],"en":["Reset","effects"],"fr":["Réinitialiser","effets"],"de":["Zurücksetzen","Effekte"],"es":["Restablecer","efectos"],"it":["Ripristina","effetti"],"pt":["Repor","efeitos"],"ru":["Сброс","эффекты"],"tr":["Sıfırla","efektler"],"pl":["Resetuj","efekty"],"nl":["Herstellen","effecten"],"sv":["Återställ","effekter"],"da":["Nulstil","effekter"],"no":["Tilbakestill","effekter"],"fi":["Palauta","tehosteet"],"cs":["Obnovit","efekty"],"sk":["Obnoviť","efekty"],"hu":["Visszaállítás","effektek"],"ro":["Resetare","efecte"],"uk":["Скинути","ефекти"]};
function enhancerResetUi(lang){
 const [reset,effects]=resetStrings[lang]||resetStrings.en,view=enhancerViewUi(lang);
 return {reset,eq:reset+' EQ',basic:reset+' — '+view.basic+' / '+effects,advanced:reset+' — '+view.advanced+' / '+effects,all:reset+' — '+view.basic+' + '+view.advanced+' / '+effects};
}
const enhancerResetDefaults=Object.freeze({bassBoost:0,surround:0,volBoost:0,fxPresence:0,fxBalance:0,fxCompressorMode:'standard',swCompressor:false,swReverb:false,fx_reverbAmount:100,swExciter:false,fx_exciterAmount:100,tempo:1,swPreservePitch:true,swNormalize:true});
const enhancerResetScopes=Object.freeze({basic:Object.freeze(['bassBoost','surround','volBoost']),advanced:Object.freeze(['fxPresence','fxBalance','swCompressor','fxCompressorMode','swReverb','fx_reverbAmount','swExciter','fx_exciterAmount'])});
function enhancerResetPlan(scope){
 if(Object.hasOwn(enhancerResetScopes,scope))return enhancerResetScopes[scope].map(id=>[id,enhancerResetDefaults[id]]);
 return Object.hasOwn(enhancerResetDefaults,scope)?[[scope,enhancerResetDefaults[scope]]]:[];
}
const trackEditorStrings={"el":["Επίλεξε το ίδιο αρχείο για επιβεβαίωση. Συμπληρώνονται μόνο κενές ετικέτες.","Προεπισκόπηση και αποθήκευση"],"en":["Select the same file to confirm. Only missing tags are added.","Review and save"],"fr":["Sélectionnez le même fichier pour confirmer. Seules les balises manquantes sont ajoutées.","Vérifier et enregistrer"],"de":["Wählen Sie zur Bestätigung dieselbe Datei. Nur fehlende Tags werden ergänzt.","Prüfen und speichern"],"es":["Selecciona el mismo archivo para confirmar. Solo se añaden etiquetas que faltan.","Revisar y guardar"],"it":["Seleziona lo stesso file per confermare. Si aggiungono solo i tag mancanti.","Rivedi e salva"],"pt":["Selecione o mesmo ficheiro para confirmar. Só são adicionadas etiquetas em falta.","Rever e guardar"],"ru":["Выберите тот же файл для подтверждения. Добавляются только отсутствующие теги.","Проверить и сохранить"],"tr":["Onaylamak için aynı dosyayı seçin. Yalnızca eksik etiketler eklenir.","İncele ve kaydet"],"pl":["Wybierz ten sam plik, aby potwierdzić. Dodawane są tylko brakujące tagi.","Sprawdź i zapisz"],"nl":["Selecteer hetzelfde bestand ter bevestiging. Alleen ontbrekende tags worden toegevoegd.","Controleren en opslaan"],"sv":["Välj samma fil för att bekräfta. Endast saknade taggar läggs till.","Granska och spara"],"da":["Vælg samme fil for at bekræfte. Kun manglende tags tilføjes.","Gennemse og gem"],"no":["Velg samme fil for å bekrefte. Bare manglende tagger legges til.","Se gjennom og lagre"],"fi":["Vahvista valitsemalla sama tiedosto. Vain puuttuvat tunnisteet lisätään.","Tarkista ja tallenna"],"cs":["Pro potvrzení vyberte stejný soubor. Doplní se pouze chybějící tagy.","Zkontrolovat a uložit"],"sk":["Na potvrdenie vyberte rovnaký súbor. Doplnia sa iba chýbajúce značky.","Skontrolovať a uložiť"],"hu":["A megerősítéshez ugyanazt a fájlt válassza. Csak a hiányzó címkék kerülnek be.","Ellenőrzés és mentés"],"ro":["Selectează același fișier pentru confirmare. Se adaugă doar etichetele lipsă.","Verifică și salvează"],"uk":["Виберіть той самий файл для підтвердження. Додаються лише відсутні теги.","Перевірити та зберегти"]};
function trackEditorUi(lang){
 const [hint,review]=trackEditorStrings[lang]||trackEditorStrings.en;return {hint,review};
}
function trackEditorEligible(item){
 return !!musicFolder(item)&&/\.(?:mp3|flac|wav|m4a|ogg|opus|wma)$/i.test(item.path);
}
const subtitleDraftStrings={"el":["Αυτόνομος επεξεργαστής υποτίτλων","Νέο έγγραφο","Προσθήκη φράσης","Διαγραφή φράσης","Μη αποθηκευμένες αλλαγές. Αντικατάσταση εγγράφου;","Ανεξάρτητο από το βίντεο. Εισαγωγή κειμένου SRT/VTT/ASS/SSA/TTML και εξαγωγή νέου SRT ή VTT. Η αρχική μορφοποίηση μπορεί να χαθεί.","Αποθήκευση αντιγράφου","Μη αποθηκευμένες αλλαγές"],"en":["Standalone subtitle editor","New document","Add cue","Delete cue","Unsaved changes. Replace document?","Independent of video. Import SRT/VTT/ASS/SSA/TTML text and export a new SRT or VTT. Original styling may be lost.","Save a copy","Unsaved changes"],"fr":["Éditeur de sous-titres autonome","Nouveau document","Ajouter une réplique","Supprimer la réplique","Modifications non enregistrées. Remplacer le document ?","Indépendant de la vidéo. Importer SRT/VTT/ASS/SSA/TTML et exporter un nouveau SRT ou VTT. Le style original peut être perdu.","Enregistrer une copie","Modifications non enregistrées"],"de":["Eigenständiger Untertitel-Editor","Neues Dokument","Untertitel hinzufügen","Untertitel löschen","Ungespeicherte Änderungen. Dokument ersetzen?","Unabhängig vom Video. SRT/VTT/ASS/SSA/TTML importieren und neues SRT oder VTT exportieren. Ursprüngliche Formatierung kann verloren gehen.","Kopie speichern","Ungespeicherte Änderungen"],"es":["Editor de subtítulos independiente","Nuevo documento","Añadir subtítulo","Eliminar subtítulo","Cambios sin guardar. ¿Reemplazar documento?","Independiente del vídeo. Importa SRT/VTT/ASS/SSA/TTML y exporta un nuevo SRT o VTT. El estilo original puede perderse.","Guardar una copia","Cambios sin guardar"],"it":["Editor sottotitoli autonomo","Nuovo documento","Aggiungi battuta","Elimina battuta","Modifiche non salvate. Sostituire il documento?","Indipendente dal video. Importa SRT/VTT/ASS/SSA/TTML ed esporta un nuovo SRT o VTT. Lo stile originale può andare perso.","Salva una copia","Modifiche non salvate"],"pt":["Editor de legendas independente","Novo documento","Adicionar legenda","Eliminar legenda","Alterações não guardadas. Substituir documento?","Independente do vídeo. Importa SRT/VTT/ASS/SSA/TTML e exporta um novo SRT ou VTT. O estilo original pode perder-se.","Guardar uma cópia","Alterações não guardadas"],"ru":["Автономный редактор субтитров","Новый документ","Добавить реплику","Удалить реплику","Несохранённые изменения. Заменить документ?","Не зависит от видео. Импорт SRT/VTT/ASS/SSA/TTML и экспорт нового SRT или VTT. Исходное оформление может быть потеряно.","Сохранить копию","Несохранённые изменения"],"tr":["Bağımsız altyazı düzenleyici","Yeni belge","Altyazı ekle","Altyazıyı sil","Kaydedilmemiş değişiklikler. Belge değiştirilsin mi?","Videodan bağımsızdır. SRT/VTT/ASS/SSA/TTML içe aktarır ve yeni SRT veya VTT dışa aktarır. Özgün biçim kaybolabilir.","Kopya kaydet","Kaydedilmemiş değişiklikler"],"pl":["Samodzielny edytor napisów","Nowy dokument","Dodaj napis","Usuń napis","Niezapisane zmiany. Zastąpić dokument?","Niezależny od filmu. Import SRT/VTT/ASS/SSA/TTML i eksport nowego SRT lub VTT. Oryginalny styl może zostać utracony.","Zapisz kopię","Niezapisane zmiany"],"nl":["Zelfstandige ondertiteleditor","Nieuw document","Ondertitel toevoegen","Ondertitel verwijderen","Niet-opgeslagen wijzigingen. Document vervangen?","Onafhankelijk van video. Importeer SRT/VTT/ASS/SSA/TTML en exporteer een nieuwe SRT of VTT. Oorspronkelijke opmaak kan verloren gaan.","Kopie opslaan","Niet-opgeslagen wijzigingen"],"sv":["Fristående undertextredigerare","Nytt dokument","Lägg till replik","Ta bort replik","Osparade ändringar. Ersätta dokumentet?","Oberoende av video. Importera SRT/VTT/ASS/SSA/TTML och exportera ny SRT eller VTT. Ursprunglig formatering kan försvinna.","Spara en kopia","Osparade ändringar"],"da":["Selvstændig underteksteditor","Nyt dokument","Tilføj replik","Slet replik","Ikke-gemte ændringer. Erstat dokumentet?","Uafhængig af video. Importer SRT/VTT/ASS/SSA/TTML og eksporter ny SRT eller VTT. Oprindelig formatering kan gå tabt.","Gem en kopi","Ikke-gemte ændringer"],"no":["Frittstående undertekstredigering","Nytt dokument","Legg til replikk","Slett replikk","Ulagrede endringer. Erstatte dokumentet?","Uavhengig av video. Importer SRT/VTT/ASS/SSA/TTML og eksporter ny SRT eller VTT. Opprinnelig formatering kan gå tapt.","Lagre en kopi","Ulagrede endringer"],"fi":["Itsenäinen tekstityseditori","Uusi asiakirja","Lisää tekstitys","Poista tekstitys","Tallentamattomia muutoksia. Korvataanko asiakirja?","Videosta riippumaton. Tuo SRT/VTT/ASS/SSA/TTML ja vie uusi SRT tai VTT. Alkuperäinen muotoilu voi kadota.","Tallenna kopio","Tallentamattomia muutoksia"],"cs":["Samostatný editor titulků","Nový dokument","Přidat titulek","Odstranit titulek","Neuložené změny. Nahradit dokument?","Nezávislý na videu. Import SRT/VTT/ASS/SSA/TTML a export nového SRT nebo VTT. Původní styl může být ztracen.","Uložit kopii","Neuložené změny"],"sk":["Samostatný editor titulkov","Nový dokument","Pridať titulok","Odstrániť titulok","Neuložené zmeny. Nahradiť dokument?","Nezávislý od videa. Import SRT/VTT/ASS/SSA/TTML a export nového SRT alebo VTT. Pôvodný štýl sa môže stratiť.","Uložiť kópiu","Neuložené zmeny"],"hu":["Önálló feliratszerkesztő","Új dokumentum","Felirat hozzáadása","Felirat törlése","Nem mentett módosítások. Dokumentum cseréje?","A videótól független. SRT/VTT/ASS/SSA/TTML importálása és új SRT vagy VTT exportálása. Az eredeti formázás elveszhet.","Másolat mentése","Nem mentett módosítások"],"ro":["Editor de subtitrări independent","Document nou","Adaugă replică","Șterge replica","Modificări nesalvate. Înlocuiești documentul?","Independent de video. Importă SRT/VTT/ASS/SSA/TTML și exportă un SRT sau VTT nou. Stilul original se poate pierde.","Salvează o copie","Modificări nesalvate"],"uk":["Автономний редактор субтитрів","Новий документ","Додати репліку","Видалити репліку","Незбережені зміни. Замінити документ?","Незалежний від відео. Імпорт SRT/VTT/ASS/SSA/TTML та експорт нового SRT або VTT. Початкове оформлення може бути втрачено.","Зберегти копію","Незбережені зміни"]};
function subtitleDraftUi(lang){
 const [title,newDoc,add,remove,discard,hint,save,dirty]=subtitleDraftStrings[lang]||subtitleDraftStrings.en;
 return {title,newDoc,add,remove,discard,hint,save,dirty};
}
const collagePrintStrings={"el":["Σχεδιαζόμενη εκτύπωση","Raster εξαγωγής","Χαρτί","Ωφέλιμη περιοχή","Τοποθετημένη εικόνα","Ονομαστική πυκνότητα","Περικοπή raster","Η πυκνότητα αφορά το τελικό raster, όχι την πραγματική λεπτομέρεια των αρχικών φωτογραφιών ή του εκτυπωτή."],"en":["Planned print","Export raster","Paper","Content area","Placed image","Nominal density","Raster crop","Density describes the output raster, not the actual detail of source photos or printer."],"fr":["Impression prévue","Image exportée","Papier","Zone utile","Image placée","Densité nominale","Recadrage","La densité décrit l’image exportée, pas le détail réel des photos sources ni de l’imprimante."],"de":["Geplanter Druck","Exportraster","Papier","Nutzfläche","Platziertes Bild","Nominale Dichte","Beschnitt","Die Dichte beschreibt das Ausgaberaster, nicht den tatsächlichen Detailgrad der Fotos oder des Druckers."],"es":["Impresión prevista","Raster de salida","Papel","Área útil","Imagen colocada","Densidad nominal","Recorte","La densidad describe el raster de salida, no el detalle real de las fotos ni de la impresora."],"it":["Stampa prevista","Raster esportato","Carta","Area utile","Immagine posizionata","Densità nominale","Ritaglio","La densità descrive il raster di uscita, non il dettaglio reale delle foto o della stampante."],"pt":["Impressão prevista","Raster exportado","Papel","Área útil","Imagem colocada","Densidade nominal","Recorte","A densidade descreve o raster final, não o detalhe real das fotos ou da impressora."],"ru":["План печати","Выходной растр","Бумага","Полезная область","Размещённое изображение","Номинальная плотность","Обрезка","Плотность описывает выходной растр, а не реальные детали фотографий или принтера."],"tr":["Planlanan baskı","Çıkış rasteri","Kağıt","İçerik alanı","Yerleştirilen görüntü","Nominal yoğunluk","Kırpma","Yoğunluk çıktı rasterini gösterir, kaynak fotoğrafların veya yazıcının gerçek ayrıntısını değil."],"pl":["Planowany wydruk","Raster eksportu","Papier","Obszar użytkowy","Umieszczony obraz","Gęstość nominalna","Kadrowanie","Gęstość dotyczy rastra wyjściowego, nie rzeczywistej szczegółowości zdjęć lub drukarki."],"nl":["Geplande afdruk","Uitvoerraster","Papier","Inhoudsgebied","Geplaatste afbeelding","Nominale dichtheid","Uitsnede","De dichtheid beschrijft het uitvoerraster, niet het werkelijke detail van bronfoto’s of printer."],"sv":["Planerad utskrift","Exportbild","Papper","Innehållsyta","Placerad bild","Nominell täthet","Beskärning","Tätheten avser utdatabilden, inte faktisk detalj i källfoton eller skrivare."],"da":["Planlagt udskrift","Eksportraster","Papir","Indholdsområde","Placeret billede","Nominel tæthed","Beskæring","Tætheden beskriver uddata, ikke det faktiske detaljeniveau i fotos eller printer."],"no":["Planlagt utskrift","Eksportraster","Papir","Innholdsområde","Plassert bilde","Nominell tetthet","Beskjæring","Tettheten beskriver utdata, ikke faktiske detaljer i bilder eller skriver."],"fi":["Suunniteltu tuloste","Vientirasteri","Paperi","Sisältöalue","Sijoitettu kuva","Nimellinen tiheys","Rajaus","Tiheys kuvaa tulosrasteria, ei lähdekuvien tai tulostimen todellista tarkkuutta."],"cs":["Plánovaný tisk","Výstupní rastr","Papír","Užitná plocha","Umístěný obrázek","Nominální hustota","Ořez","Hustota popisuje výstupní rastr, nikoli skutečné detaily fotografií nebo tiskárny."],"sk":["Plánovaná tlač","Výstupný raster","Papier","Úžitková plocha","Umiestnený obrázok","Nominálna hustota","Orez","Hustota opisuje výstupný raster, nie skutočné detaily fotografií alebo tlačiarne."],"hu":["Tervezett nyomtatás","Export raszter","Papír","Hasznos terület","Elhelyezett kép","Névleges sűrűség","Vágás","A sűrűség a kimeneti raszterre vonatkozik, nem a fotók vagy a nyomtató tényleges részletességére."],"ro":["Imprimare planificată","Raster exportat","Hârtie","Zonă utilă","Imagine plasată","Densitate nominală","Decupare","Densitatea descrie rasterul de ieșire, nu detaliile reale ale fotografiilor sau imprimantei."],"uk":["План друку","Вихідний растр","Папір","Корисна область","Розміщене зображення","Номінальна щільність","Обрізання","Щільність описує вихідний растр, а не реальну деталізацію фотографій або принтера."]};
function collagePrintUi(lang){
 const [title,pixels,paper,content,placed,ppi,crop,hint]=collagePrintStrings[lang]||collagePrintStrings.en;
 return {title,pixels,paper,content,placed,ppi,crop,hint};
}
const playlistDockStrings={"el":["Θέση λίστας","Κάτω","Αριστερά","Δεξιά","Πλάτος λίστας","Οι πλαϊνές θέσεις εμφανίζονται σε ευρύ παράθυρο."],"en":["Playlist dock","Bottom","Left","Right","Playlist width","Side docking is shown in a wide window."],"fr":["Ancrage de la liste","Bas","Gauche","Droite","Largeur de la liste","L’ancrage latéral apparaît dans une fenêtre large."],"de":["Wiedergabeliste andocken","Unten","Links","Rechts","Breite der Liste","Seitliches Andocken wird in einem breiten Fenster angezeigt."],"es":["Anclaje de la lista","Abajo","Izquierda","Derecha","Ancho de la lista","El anclaje lateral aparece en una ventana amplia."],"it":["Posizione playlist","In basso","Sinistra","Destra","Larghezza playlist","L’ancoraggio laterale appare in una finestra ampia."],"pt":["Posição da lista","Em baixo","Esquerda","Direita","Largura da lista","O encaixe lateral aparece numa janela larga."],"ru":["Размещение списка","Снизу","Слева","Справа","Ширина списка","Боковое размещение доступно в широком окне."],"tr":["Liste yerleşimi","Alt","Sol","Sağ","Liste genişliği","Yan yerleşim geniş pencerede görünür."],"pl":["Położenie listy","Dół","Lewo","Prawo","Szerokość listy","Boczne dokowanie jest widoczne w szerokim oknie."],"nl":["Afspeellijstpositie","Onder","Links","Rechts","Breedte afspeellijst","Zijdokken verschijnt in een breed venster."],"sv":["Spellistans placering","Nederst","Vänster","Höger","Spellistans bredd","Sidodockning visas i ett brett fönster."],"da":["Afspilningslistens placering","Nederst","Venstre","Højre","Listens bredde","Sidedokning vises i et bredt vindue."],"no":["Spillelistens plassering","Nederst","Venstre","Høyre","Listens bredde","Sidedokking vises i et bredt vindu."],"fi":["Soittolistan kiinnitys","Alhaalla","Vasen","Oikea","Soittolistan leveys","Sivukiinnitys näkyy leveässä ikkunassa."],"cs":["Ukotvení seznamu","Dole","Vlevo","Vpravo","Šířka seznamu","Boční ukotvení se zobrazí v širokém okně."],"sk":["Ukotvenie zoznamu","Dole","Vľavo","Vpravo","Šírka zoznamu","Bočné ukotvenie sa zobrazí v širokom okne."],"hu":["Lejátszási lista dokkolása","Alul","Balra","Jobbra","Lista szélessége","Oldalsó dokkolás széles ablakban jelenik meg."],"ro":["Ancorarea listei","Jos","Stânga","Dreapta","Lățimea listei","Ancorarea laterală apare într-o fereastră lată."],"uk":["Розташування списку","Знизу","Ліворуч","Праворуч","Ширина списку","Бічне розташування відображається у широкому вікні."]};
function playlistDockUi(lang){
 const [title,bottom,left,right,width,hint]=playlistDockStrings[lang]||playlistDockStrings.en;return {title,bottom,left,right,width,hint};
}
function validPlaylistDock(value){return ['bottom','left','right'].includes(value);}
function playlistDockKey(layout){return validLayout(layout)?'waveframe.playlistDock.'+layout:null;}
function playlistDockWidthKey(layout){return validLayout(layout)?'waveframe.playlistDockWidth.'+layout:null;}
function validPlaylistDockWidth(value){return typeof value==='string'&&/^\d{3}$/.test(value)&&Number(value)>=260&&Number(value)<=560;}
const queuePauseStrings={"el":["Παύση μετά το τρέχον","Συνέχιση ουράς","Παύση σε αναμονή","Η ουρά έχει παύσει"],"en":["Pause after current","Continue queue","Pause requested","Queue paused"],"fr":["Pause après le fichier actuel","Continuer la file","Pause demandée","File en pause"],"de":["Nach aktueller Datei pausieren","Warteschlange fortsetzen","Pause angefordert","Warteschlange pausiert"],"es":["Pausar tras el archivo actual","Continuar cola","Pausa solicitada","Cola pausada"],"it":["Pausa dopo il file corrente","Continua coda","Pausa richiesta","Coda in pausa"],"pt":["Pausar após o ficheiro atual","Continuar fila","Pausa solicitada","Fila em pausa"],"ru":["Пауза после текущего","Продолжить очередь","Пауза запрошена","Очередь приостановлена"],"tr":["Geçerli dosyadan sonra duraklat","Kuyruğa devam et","Duraklatma istendi","Kuyruk duraklatıldı"],"pl":["Wstrzymaj po bieżącym","Wznów kolejkę","Żądanie wstrzymania","Kolejka wstrzymana"],"nl":["Pauzeer na huidig bestand","Wachtrij voortzetten","Pauze aangevraagd","Wachtrij gepauzeerd"],"sv":["Pausa efter aktuell fil","Fortsätt kö","Paus begärd","Kön pausad"],"da":["Pause efter aktuel fil","Fortsæt kø","Pause anmodet","Kø sat på pause"],"no":["Pause etter gjeldende fil","Fortsett kø","Pause forespurt","Kø satt på pause"],"fi":["Tauko nykyisen tiedoston jälkeen","Jatka jonoa","Taukoa pyydetty","Jono tauolla"],"cs":["Pozastavit po aktuálním souboru","Pokračovat ve frontě","Pozastavení vyžádáno","Fronta pozastavena"],"sk":["Pozastaviť po aktuálnom súbore","Pokračovať vo fronte","Pozastavenie vyžiadané","Front pozastavený"],"hu":["Szünet az aktuális fájl után","Sor folytatása","Szünet kérése","Sor szünetel"],"ro":["Pauză după fișierul curent","Continuă coada","Pauză solicitată","Coada este în pauză"],"uk":["Пауза після поточного файла","Продовжити чергу","Запит паузи","Чергу призупинено"]};
function queuePauseUi(lang){
 const [pause,resume,requested,paused]=queuePauseStrings[lang]||queuePauseStrings.en;return {pause,resume,requested,paused};
}
const printerStrings={"el":["Εγκατεστημένοι εκτυπωτές","Διάλογος συστήματος","Ανανέωση","Προεπιλογή","Αναζήτηση εκτυπωτών…","Δεν βρέθηκαν εγκατεστημένοι εκτυπωτές.","Αποτυχία αναζήτησης εκτυπωτών.","Ο εκτυπωτής δεν είναι πλέον διαθέσιμος. Επιλέξτε ξανά.","Επιλέξτε εκτυπωτή ή τον διάλογο συστήματος για ειδικές ρυθμίσεις οδηγού. Η απευθείας εκτύπωση απαιτεί επιβεβαίωση.","Η εργασία στάλθηκε στην ουρά εκτύπωσης.","Επιβεβαίωση εκτύπωσης","Εκτύπωση","Ακύρωση","Αντίγραφα"],"en":["Installed printers","System print dialog","Refresh","Default","Finding printers…","No installed printers found.","Printer discovery failed.","The printer is no longer available. Select again.","Select a printer or the system dialog for driver-specific settings. Direct printing requires confirmation.","Job submitted to the print queue.","Confirm printing","Print","Cancel","Copies"],"fr":["Imprimantes installées","Dialogue d’impression système","Actualiser","Par défaut","Recherche d’imprimantes…","Aucune imprimante installée.","Échec de la recherche d’imprimantes.","L’imprimante n’est plus disponible. Sélectionnez à nouveau.","Choisissez une imprimante ou le dialogue système pour les réglages du pilote. L’impression directe exige une confirmation.","Travail envoyé à la file d’impression.","Confirmer l’impression","Imprimer","Annuler","Copies"],"de":["Installierte Drucker","Systemdruckdialog","Aktualisieren","Standard","Drucker werden gesucht…","Keine installierten Drucker gefunden.","Druckersuche fehlgeschlagen.","Drucker nicht mehr verfügbar. Erneut auswählen.","Drucker oder Systemdialog für Treibereinstellungen wählen. Direktdruck erfordert Bestätigung.","Auftrag an die Druckwarteschlange gesendet.","Druck bestätigen","Drucken","Abbrechen","Kopien"],"es":["Impresoras instaladas","Diálogo de impresión del sistema","Actualizar","Predeterminada","Buscando impresoras…","No hay impresoras instaladas.","Error al buscar impresoras.","La impresora ya no está disponible. Seleccione de nuevo.","Seleccione una impresora o el diálogo del sistema para configurar el controlador. La impresión directa requiere confirmación.","Trabajo enviado a la cola de impresión.","Confirmar impresión","Imprimir","Cancelar","Copias"],"it":["Stampanti installate","Finestra di stampa di sistema","Aggiorna","Predefinita","Ricerca stampanti…","Nessuna stampante installata.","Ricerca stampanti non riuscita.","Stampante non più disponibile. Selezionare di nuovo.","Scegli una stampante o la finestra di sistema per le impostazioni del driver. La stampa diretta richiede conferma.","Lavoro inviato alla coda di stampa.","Conferma stampa","Stampa","Annulla","Copie"],"pt":["Impressoras instaladas","Diálogo de impressão do sistema","Atualizar","Predefinida","A procurar impressoras…","Nenhuma impressora instalada.","Falha na procura de impressoras.","A impressora já não está disponível. Selecione novamente.","Escolha uma impressora ou o diálogo do sistema para as opções do controlador. A impressão direta requer confirmação.","Trabalho enviado para a fila de impressão.","Confirmar impressão","Imprimir","Cancelar","Cópias"],"ru":["Установленные принтеры","Системный диалог печати","Обновить","По умолчанию","Поиск принтеров…","Установленные принтеры не найдены.","Не удалось найти принтеры.","Принтер больше недоступен. Выберите снова.","Выберите принтер или системный диалог для настроек драйвера. Прямая печать требует подтверждения.","Задание отправлено в очередь печати.","Подтверждение печати","Печать","Отмена","Копии"],"tr":["Yüklü yazıcılar","Sistem yazdırma penceresi","Yenile","Varsayılan","Yazıcılar aranıyor…","Yüklü yazıcı bulunamadı.","Yazıcı araması başarısız.","Yazıcı artık kullanılamıyor. Yeniden seçin.","Sürücü ayarları için yazıcıyı veya sistem penceresini seçin. Doğrudan yazdırma onay gerektirir.","İş yazdırma kuyruğuna gönderildi.","Yazdırmayı onayla","Yazdır","İptal","Kopya"],"pl":["Zainstalowane drukarki","Systemowe okno drukowania","Odśwież","Domyślna","Wyszukiwanie drukarek…","Nie znaleziono drukarek.","Nie udało się wyszukać drukarek.","Drukarka niedostępna. Wybierz ponownie.","Wybierz drukarkę lub okno systemowe do ustawień sterownika. Druk bezpośredni wymaga potwierdzenia.","Zadanie wysłano do kolejki drukowania.","Potwierdź drukowanie","Drukuj","Anuluj","Kopie"],"nl":["Geïnstalleerde printers","Systeemafdrukvenster","Vernieuwen","Standaard","Printers zoeken…","Geen printers gevonden.","Zoeken naar printers mislukt.","Printer niet meer beschikbaar. Kies opnieuw.","Kies een printer of het systeemvenster voor stuurprogramma-instellingen. Direct afdrukken vereist bevestiging.","Taak naar de afdrukwachtrij gestuurd.","Afdrukken bevestigen","Afdrukken","Annuleren","Kopieën"],"sv":["Installerade skrivare","Systemets utskriftsdialog","Uppdatera","Standard","Söker skrivare…","Inga installerade skrivare hittades.","Sökning efter skrivare misslyckades.","Skrivaren är inte längre tillgänglig. Välj igen.","Välj skrivare eller systemdialog för drivrutinsinställningar. Direktutskrift kräver bekräftelse.","Jobbet skickades till utskriftskön.","Bekräfta utskrift","Skriv ut","Avbryt","Kopior"],"da":["Installerede printere","Systemets udskriftsdialog","Opdater","Standard","Søger efter printere…","Ingen installerede printere fundet.","Printersøgning mislykkedes.","Printeren er ikke længere tilgængelig. Vælg igen.","Vælg printer eller systemdialog til driverindstillinger. Direkte udskrivning kræver bekræftelse.","Job sendt til udskriftskøen.","Bekræft udskrivning","Udskriv","Annuller","Kopier"],"no":["Installerte skrivere","Systemets utskriftsdialog","Oppdater","Standard","Søker etter skrivere…","Ingen installerte skrivere funnet.","Skriversøk mislyktes.","Skriveren er ikke lenger tilgjengelig. Velg på nytt.","Velg skriver eller systemdialog for driverinnstillinger. Direkte utskrift krever bekreftelse.","Jobben er sendt til utskriftskøen.","Bekreft utskrift","Skriv ut","Avbryt","Kopier"],"fi":["Asennetut tulostimet","Järjestelmän tulostusikkuna","Päivitä","Oletus","Etsitään tulostimia…","Asennettuja tulostimia ei löytynyt.","Tulostinhaku epäonnistui.","Tulostin ei ole enää käytettävissä. Valitse uudelleen.","Valitse tulostin tai järjestelmäikkuna ajuriasetuksiin. Suora tulostus vaatii vahvistuksen.","Työ lähetettiin tulostusjonoon.","Vahvista tulostus","Tulosta","Peruuta","Kopiot"],"cs":["Nainstalované tiskárny","Systémový dialog tisku","Obnovit","Výchozí","Hledání tiskáren…","Nebyly nalezeny tiskárny.","Hledání tiskáren selhalo.","Tiskárna již není dostupná. Vyberte znovu.","Vyberte tiskárnu nebo systémový dialog pro nastavení ovladače. Přímý tisk vyžaduje potvrzení.","Úloha odeslána do tiskové fronty.","Potvrdit tisk","Tisk","Zrušit","Kopie"],"sk":["Nainštalované tlačiarne","Systémové dialógové okno tlače","Obnoviť","Predvolená","Hľadanie tlačiarní…","Nenašli sa tlačiarne.","Hľadanie tlačiarní zlyhalo.","Tlačiareň už nie je dostupná. Vyberte znova.","Vyberte tlačiareň alebo systémové okno na nastavenie ovládača. Priama tlač vyžaduje potvrdenie.","Úloha bola odoslaná do tlačového radu.","Potvrdiť tlač","Tlačiť","Zrušiť","Kópie"],"hu":["Telepített nyomtatók","Rendszer nyomtatási párbeszédablaka","Frissítés","Alapértelmezett","Nyomtatók keresése…","Nincs telepített nyomtató.","A nyomtatókeresés sikertelen.","A nyomtató már nem elérhető. Válasszon újra.","Válasszon nyomtatót vagy a rendszerablakot az illesztőprogram beállításaihoz. A közvetlen nyomtatás megerősítést igényel.","Feladat elküldve a nyomtatási sorba.","Nyomtatás megerősítése","Nyomtatás","Mégse","Példányok"],"ro":["Imprimante instalate","Dialogul de imprimare al sistemului","Reîmprospătează","Implicită","Se caută imprimante…","Nu s-au găsit imprimante.","Căutarea imprimantelor a eșuat.","Imprimanta nu mai este disponibilă. Selectați din nou.","Alegeți imprimanta sau dialogul sistemului pentru setările driverului. Imprimarea directă necesită confirmare.","Lucrarea a fost trimisă în coada de imprimare.","Confirmă imprimarea","Imprimă","Anulează","Copii"],"uk":["Установлені принтери","Системне вікно друку","Оновити","Типовий","Пошук принтерів…","Установлених принтерів не знайдено.","Не вдалося знайти принтери.","Принтер більше недоступний. Виберіть знову.","Виберіть принтер або системне вікно для налаштувань драйвера. Прямий друк потребує підтвердження.","Завдання надіслано в чергу друку.","Підтвердити друк","Друк","Скасувати","Копії"]};
function printerUi(lang){
 const [title,system,refresh,defaultLabel,loading,empty,error,removed,hint,submitted,confirm,print,cancel,copies]=printerStrings[lang]||printerStrings.en;
 return {title,system,refresh,defaultLabel,loading,empty,error,removed,hint,submitted,confirm,print,cancel,copies};
}
const virtualCopyStrings={"el":["Εικονικά αντίγραφα","Όνομα","Αποθήκευση","Εφαρμογή","Διαγραφή","Επιλέξτε αντίγραφο","Αποθηκεύονται μόνο ρυθμίσεις για αυτό το αρχείο. Το πρωτότυπο δεν αλλάζει.","Ανοίξτε αρχείο από τον επιλογέα ή τη συλλογή.","Μη έγκυρο ή διπλό όνομα.","Αποθηκεύτηκε.","Εφαρμόστηκε.","Η τοπική αποθήκευση δεν είναι διαθέσιμη."],"en":["Virtual copies","Name","Save","Apply","Delete","Choose copy","Only edit settings for this file are stored. The original is unchanged.","Open a file from the picker or gallery.","Invalid or duplicate name.","Saved.","Applied.","Local storage unavailable."],"fr":["Copies virtuelles","Nom","Enregistrer","Appliquer","Supprimer","Choisir une copie","Seuls les réglages de ce fichier sont stockés. L’original reste intact.","Ouvrez un fichier depuis la galerie ou le sélecteur.","Nom invalide ou en double.","Enregistré.","Appliqué.","Stockage local indisponible."],"de":["Virtuelle Kopien","Name","Speichern","Anwenden","Löschen","Kopie wählen","Nur Einstellungen dieser Datei werden gespeichert. Das Original bleibt unverändert.","Datei über Auswahl oder Galerie öffnen.","Ungültiger oder doppelter Name.","Gespeichert.","Angewendet.","Lokaler Speicher nicht verfügbar."],"es":["Copias virtuales","Nombre","Guardar","Aplicar","Eliminar","Elegir copia","Solo se guardan los ajustes de este archivo. El original no cambia.","Abre un archivo desde el selector o la galería.","Nombre inválido o duplicado.","Guardado.","Aplicado.","Almacenamiento local no disponible."],"it":["Copie virtuali","Nome","Salva","Applica","Elimina","Scegli copia","Si salvano solo le modifiche di questo file. L’originale resta intatto.","Apri un file dal selettore o dalla galleria.","Nome non valido o duplicato.","Salvato.","Applicato.","Archivio locale non disponibile."],"pt":["Cópias virtuais","Nome","Guardar","Aplicar","Eliminar","Escolher cópia","Só são guardadas as definições deste ficheiro. O original não muda.","Abra um ficheiro no seletor ou na galeria.","Nome inválido ou duplicado.","Guardado.","Aplicado.","Armazenamento local indisponível."],"ru":["Виртуальные копии","Имя","Сохранить","Применить","Удалить","Выбрать копию","Сохраняются только настройки файла. Оригинал не изменяется.","Откройте файл через выбор или галерею.","Неверное или повторное имя.","Сохранено.","Применено.","Локальное хранилище недоступно."],"tr":["Sanal kopyalar","Ad","Kaydet","Uygula","Sil","Kopya seç","Yalnızca dosyanın düzenleme ayarları saklanır. Orijinal değişmez.","Seçiciden veya galeriden dosya açın.","Geçersiz veya yinelenen ad.","Kaydedildi.","Uygulandı.","Yerel depolama kullanılamıyor."],"pl":["Kopie wirtualne","Nazwa","Zapisz","Zastosuj","Usuń","Wybierz kopię","Zapisywane są tylko ustawienia pliku. Oryginał pozostaje bez zmian.","Otwórz plik z galerii lub selektora.","Nieprawidłowa lub powtórzona nazwa.","Zapisano.","Zastosowano.","Pamięć lokalna niedostępna."],"nl":["Virtuele kopieën","Naam","Opslaan","Toepassen","Verwijderen","Kopie kiezen","Alleen de bewerkingen worden opgeslagen. Het origineel blijft intact.","Open een bestand uit de kiezer of galerij.","Ongeldige of dubbele naam.","Opgeslagen.","Toegepast.","Lokale opslag niet beschikbaar."],"sv":["Virtuella kopior","Namn","Spara","Använd","Ta bort","Välj kopia","Endast filens redigeringsinställningar sparas. Originalet ändras inte.","Öppna en fil från väljaren eller galleriet.","Ogiltigt eller dubblerat namn.","Sparat.","Tillämpat.","Lokal lagring saknas."],"da":["Virtuelle kopier","Navn","Gem","Anvend","Slet","Vælg kopi","Kun filens redigeringsindstillinger gemmes. Originalen ændres ikke.","Åbn en fil fra vælgeren eller galleriet.","Ugyldigt eller dubleret navn.","Gemt.","Anvendt.","Lokalt lager utilgængeligt."],"no":["Virtuelle kopier","Navn","Lagre","Bruk","Slett","Velg kopi","Bare filens redigeringsinnstillinger lagres. Originalen endres ikke.","Åpne en fil fra velgeren eller galleriet.","Ugyldig eller duplisert navn.","Lagret.","Brukt.","Lokal lagring utilgjengelig."],"fi":["Virtuaaliset kopiot","Nimi","Tallenna","Käytä","Poista","Valitse kopio","Vain tiedoston muokkausasetukset tallennetaan. Alkuperäinen ei muutu.","Avaa tiedosto valitsimesta tai galleriasta.","Virheellinen tai toistuva nimi.","Tallennettu.","Käytetty.","Paikallinen tallennus ei ole käytettävissä."],"cs":["Virtuální kopie","Název","Uložit","Použít","Odstranit","Vyberte kopii","Uloží se pouze nastavení souboru. Originál se nemění.","Otevřete soubor z výběru nebo galerie.","Neplatný nebo duplicitní název.","Uloženo.","Použito.","Místní úložiště není dostupné."],"sk":["Virtuálne kópie","Názov","Uložiť","Použiť","Odstrániť","Vyberte kópiu","Uložia sa len nastavenia súboru. Originál sa nemení.","Otvorte súbor z výberu alebo galérie.","Neplatný alebo duplicitný názov.","Uložené.","Použité.","Miestne úložisko nie je dostupné."],"hu":["Virtuális másolatok","Név","Mentés","Alkalmazás","Törlés","Másolat kiválasztása","Csak a fájl szerkesztési beállításai tárolódnak. Az eredeti változatlan.","Nyisson meg egy fájlt a választóból vagy galériából.","Érvénytelen vagy ismétlődő név.","Mentve.","Alkalmazva.","Helyi tárhely nem érhető el."],"ro":["Copii virtuale","Nume","Salvează","Aplică","Șterge","Alege copia","Se salvează doar setările fișierului. Originalul rămâne neschimbat.","Deschide un fișier din selector sau galerie.","Nume nevalid sau duplicat.","Salvat.","Aplicat.","Stocare locală indisponibilă."],"uk":["Віртуальні копії","Назва","Зберегти","Застосувати","Видалити","Вибрати копію","Зберігаються лише налаштування файла. Оригінал не змінюється.","Відкрийте файл із вибору або галереї.","Неправильна або повторна назва.","Збережено.","Застосовано.","Локальне сховище недоступне."]};
function virtualCopyUi(lang){const [title,name,save,apply,remove,choose,hint,open,invalid,saved,applied,error]=virtualCopyStrings[lang]||virtualCopyStrings.en;return {title,name,save,apply,remove,choose,hint,open,invalid,saved,applied,error};}
const catalogStrings={"el":["Βιβλιοθήκη πολυμέσων","Επιλογή φακέλου","Ανανέωση","Παρακολούθηση αλλαγών","Εκκαθάριση ευρετηρίου","Αναζήτηση","Όλα","Επιλέξτε τοπικό φάκελο.","Αποθηκευμένο ευρετήριο: επιλέξτε ξανά φάκελο για πρόσβαση.","Μερικά αποτελέσματα: όρια ή μη προσβάσιμα αρχεία.","Σάρωση…","Η ενέργεια δεν ολοκληρώθηκε.","Τύπος πολυμέσων"],"en":["Media library","Choose folder","Refresh","Watch changes","Clear index","Search","All","Choose a local folder.","Cached index: select the folder again to access files.","Partial results: limits or inaccessible files.","Scanning…","Operation did not complete.","Media type"],"fr":["Médiathèque","Choisir un dossier","Actualiser","Surveiller","Effacer l’index","Rechercher","Tout","Choisissez un dossier local.","Index en cache : sélectionnez de nouveau le dossier.","Résultats partiels : limites ou fichiers inaccessibles.","Analyse…","L’opération a échoué.","Type de média"],"de":["Medienbibliothek","Ordner wählen","Aktualisieren","Änderungen überwachen","Index leeren","Suchen","Alle","Lokalen Ordner wählen.","Cache-Index: Ordner erneut auswählen.","Teilergebnisse: Grenzen oder nicht lesbare Dateien.","Scan läuft…","Vorgang nicht abgeschlossen.","Medientyp"],"es":["Biblioteca multimedia","Elegir carpeta","Actualizar","Vigilar cambios","Borrar índice","Buscar","Todo","Elige una carpeta local.","Índice en caché: elige de nuevo la carpeta.","Resultados parciales: límites o archivos inaccesibles.","Escaneando…","Operación incompleta.","Tipo multimedia"],"it":["Libreria multimediale","Scegli cartella","Aggiorna","Monitora modifiche","Cancella indice","Cerca","Tutti","Scegli una cartella locale.","Indice salvato: seleziona di nuovo la cartella.","Risultati parziali: limiti o file inaccessibili.","Scansione…","Operazione non completata.","Tipo di media"],"pt":["Biblioteca multimédia","Escolher pasta","Atualizar","Monitorizar alterações","Limpar índice","Pesquisar","Todos","Escolha uma pasta local.","Índice em cache: selecione novamente a pasta.","Resultados parciais: limites ou ficheiros inacessíveis.","A analisar…","Operação incompleta.","Tipo de média"],"ru":["Медиатека","Выбрать папку","Обновить","Следить за изменениями","Очистить индекс","Поиск","Все","Выберите локальную папку.","Кэш индекса: выберите папку заново.","Частичные результаты: ограничения или недоступные файлы.","Сканирование…","Операция не завершена.","Тип медиа"],"tr":["Medya kitaplığı","Klasör seç","Yenile","Değişiklikleri izle","Dizini temizle","Ara","Tümü","Yerel klasör seçin.","Önbellek: klasörü yeniden seçin.","Kısmi sonuçlar: sınırlar veya erişilemeyen dosyalar.","Taranıyor…","İşlem tamamlanmadı.","Medya türü"],"pl":["Biblioteka multimediów","Wybierz folder","Odśwież","Obserwuj zmiany","Wyczyść indeks","Szukaj","Wszystko","Wybierz lokalny folder.","Indeks w pamięci: wybierz folder ponownie.","Częściowe wyniki: limity lub niedostępne pliki.","Skanowanie…","Operacja nieukończona.","Typ multimediów"],"nl":["Mediabibliotheek","Map kiezen","Vernieuwen","Wijzigingen volgen","Index wissen","Zoeken","Alles","Kies een lokale map.","Cache-index: selecteer de map opnieuw.","Gedeeltelijke resultaten: limieten of ontoegankelijke bestanden.","Scannen…","Bewerking niet voltooid.","Mediatype"],"sv":["Mediebibliotek","Välj mapp","Uppdatera","Bevaka ändringar","Rensa index","Sök","Alla","Välj en lokal mapp.","Cacheindex: välj mappen igen.","Delresultat: gränser eller otillgängliga filer.","Skannar…","Åtgärden slutfördes inte.","Medietyp"],"da":["Mediebibliotek","Vælg mappe","Opdater","Overvåg ændringer","Ryd indeks","Søg","Alle","Vælg en lokal mappe.","Cacheindeks: vælg mappen igen.","Delvise resultater: grænser eller utilgængelige filer.","Scanner…","Handlingen blev ikke fuldført.","Medietype"],"no":["Mediebibliotek","Velg mappe","Oppdater","Overvåk endringer","Tøm indeks","Søk","Alle","Velg en lokal mappe.","Bufret indeks: velg mappen på nytt.","Delvise resultater: grenser eller utilgjengelige filer.","Skanner…","Handlingen ble ikke fullført.","Medietype"],"fi":["Mediakirjasto","Valitse kansio","Päivitä","Seuraa muutoksia","Tyhjennä indeksi","Haku","Kaikki","Valitse paikallinen kansio.","Välimuisti: valitse kansio uudelleen.","Osittaiset tulokset: rajat tai tiedostot eivät ole saatavilla.","Skannataan…","Toiminto ei valmistunut.","Mediatyyppi"],"cs":["Knihovna médií","Vybrat složku","Obnovit","Sledovat změny","Vymazat index","Hledat","Vše","Vyberte místní složku.","Index v mezipaměti: vyberte složku znovu.","Částečné výsledky: limity nebo nedostupné soubory.","Skenování…","Operace nebyla dokončena.","Typ média"],"sk":["Knižnica médií","Vybrať priečinok","Obnoviť","Sledovať zmeny","Vymazať index","Hľadať","Všetko","Vyberte miestny priečinok.","Index v pamäti: vyberte priečinok znova.","Čiastočné výsledky: limity alebo nedostupné súbory.","Skenovanie…","Operácia nebola dokončená.","Typ média"],"hu":["Médiatár","Mappa kiválasztása","Frissítés","Változások figyelése","Index törlése","Keresés","Mind","Válasszon helyi mappát.","Gyorsítótár: válassza ki újra a mappát.","Részleges eredmények: korlátok vagy elérhetetlen fájlok.","Vizsgálat…","A művelet nem fejeződött be.","Médiatípus"],"ro":["Bibliotecă media","Alege dosarul","Actualizează","Urmărește modificările","Șterge indexul","Caută","Toate","Alege un dosar local.","Index salvat: selectează din nou dosarul.","Rezultate parțiale: limite sau fișiere inaccesibile.","Scanare…","Operațiune nefinalizată.","Tip media"],"uk":["Медіатека","Вибрати папку","Оновити","Стежити за змінами","Очистити індекс","Пошук","Усі","Виберіть локальну папку.","Кеш індексу: виберіть папку знову.","Часткові результати: обмеження або недоступні файли.","Сканування…","Операцію не завершено.","Тип медіа"]};
function catalogUi(lang){const [title,pick,refresh,watch,clear,query,all,empty,cached,partial,scanning,error,kind]=catalogStrings[lang]||catalogStrings.en;return {title,pick,refresh,watch,clear,query,all,empty,cached,partial,scanning,error,kind};}
function validCatalogSnapshot(value){
 if(!value||Object.keys(value).some(k=>!['root','checked','complete','rows','delta'].includes(k))||typeof value.root!=='string'||!value.root||value.root.length>1024||/[\u0000-\u001f\u007f]/.test(value.root)||!Number.isSafeInteger(value.checked)||value.checked<0||typeof value.complete!=='boolean'||!Array.isArray(value.rows)||value.rows.length>2000)return false;
 if(value.delta!==undefined&&(!value.delta||Object.keys(value.delta).length!==3||!['added','changed'].every(k=>Number.isSafeInteger(value.delta[k])&&value.delta[k]>=0&&value.delta[k]<=2000)||!(value.delta.removed===null||Number.isSafeInteger(value.delta.removed)&&value.delta.removed>=0&&value.delta.removed<=2000)))return false;
 const seen=new Set();let chars=0;
 return value.rows.every(r=>{
  if(!r||Object.keys(r).length!==5||typeof r.relative!=='string'||!r.relative||r.relative.length>1024||/[\u0000-\u001f\u007f\\]/.test(r.relative)||r.relative.split('/').some(s=>!s||s==='.'||s==='..')||/^[a-z]:/i.test(r.relative)||seen.has(r.relative)||typeof r.name!=='string'||r.name!==r.relative.split('/').at(-1)||!['audio','video','photo'].includes(r.kind)||!Number.isSafeInteger(r.size)||r.size<0||!Number.isFinite(r.modified))return false;
  seen.add(r.relative);chars+=r.relative.length;return chars<=1024*1024;
 });
}
// Reuse the authorized catalogue watcher and per-file admission. No second watcher,
// no stored permission and no automatic playback or deletion.
const catalogMusicLabels={"el":["Αυτόματη προσθήκη μουσικής","Μόνο για την τρέχουσα συνεδρία. Προσθέτει υπάρχοντα και νέα τραγούδια χωρίς αναπαραγωγή ή διαγραφή.","Προστέθηκαν: {n} · Αρχεία σε εκκρεμότητα: {p}","Αναμονή πλήρους σάρωσης","Έγινε μερική προσθήκη"],"en":["Automatically add music","This session only. Adds existing and new tracks without playback or deletion.","Added: {n} · Pending files: {p}","Waiting for a complete scan","Some files could not be added"],"fr":["Ajouter automatiquement la musique","Cette session uniquement. Ajoute les titres présents et nouveaux sans lecture ni suppression.","Ajoutés : {n} · Fichiers en attente : {p}","En attente d’une analyse complète","Certains fichiers n’ont pas pu être ajoutés"],"de":["Musik automatisch hinzufügen","Nur diese Sitzung. Fügt vorhandene und neue Titel ohne Wiedergabe oder Löschung hinzu.","Hinzugefügt: {n} · Ausstehende Dateien: {p}","Warte auf vollständigen Scan","Einige Dateien konnten nicht hinzugefügt werden"],"es":["Añadir música automáticamente","Solo esta sesión. Añade pistas existentes y nuevas sin reproducir ni eliminar.","Añadidas: {n} · Archivos pendientes: {p}","Esperando un análisis completo","No se pudieron añadir algunos archivos"],"it":["Aggiungi musica automaticamente","Solo questa sessione. Aggiunge brani esistenti e nuovi senza riproduzione o eliminazione.","Aggiunti: {n} · File in attesa: {p}","In attesa di una scansione completa","Impossibile aggiungere alcuni file"],"pt":["Adicionar música automaticamente","Apenas nesta sessão. Adiciona faixas existentes e novas sem reprodução ou eliminação.","Adicionadas: {n} · Ficheiros pendentes: {p}","A aguardar análise completa","Não foi possível adicionar alguns ficheiros"],"ru":["Автоматически добавлять музыку","Только в этой сессии. Добавляет существующие и новые треки без воспроизведения или удаления.","Добавлено: {n} · Файлов в ожидании: {p}","Ожидание полного сканирования","Не удалось добавить некоторые файлы"],"tr":["Müziği otomatik ekle","Yalnızca bu oturum. Mevcut ve yeni parçaları oynatmadan veya silmeden ekler.","Eklenen: {n} · Bekleyen dosya: {p}","Tam tarama bekleniyor","Bazı dosyalar eklenemedi"],"pl":["Automatycznie dodawaj muzykę","Tylko w tej sesji. Dodaje istniejące i nowe utwory bez odtwarzania lub usuwania.","Dodano: {n} · Oczekujące pliki: {p}","Oczekiwanie na pełne skanowanie","Nie udało się dodać niektórych plików"],"nl":["Muziek automatisch toevoegen","Alleen deze sessie. Voegt bestaande en nieuwe nummers toe zonder afspelen of verwijderen.","Toegevoegd: {n} · Wachtende bestanden: {p}","Wachten op volledige scan","Sommige bestanden konden niet worden toegevoegd"],"sv":["Lägg till musik automatiskt","Bara denna session. Lägger till befintliga och nya spår utan uppspelning eller borttagning.","Tillagda: {n} · Väntande filer: {p}","Väntar på fullständig skanning","Vissa filer kunde inte läggas till"],"da":["Tilføj musik automatisk","Kun denne session. Tilføjer eksisterende og nye numre uden afspilning eller sletning.","Tilføjet: {n} · Ventende filer: {p}","Venter på fuld scanning","Nogle filer kunne ikke tilføjes"],"no":["Legg til musikk automatisk","Bare denne økten. Legger til eksisterende og nye spor uten avspilling eller sletting.","Lagt til: {n} · Ventende filer: {p}","Venter på full skanning","Noen filer kunne ikke legges til"],"fi":["Lisää musiikkia automaattisesti","Vain tämä istunto. Lisää nykyiset ja uudet kappaleet toistamatta tai poistamatta.","Lisätty: {n} · Odottavat tiedostot: {p}","Odotetaan täydellistä tarkistusta","Joitakin tiedostoja ei voitu lisätä"],"cs":["Automaticky přidávat hudbu","Pouze tato relace. Přidává stávající a nové skladby bez přehrávání či mazání.","Přidáno: {n} · Čekající soubory: {p}","Čeká se na úplné skenování","Některé soubory se nepodařilo přidat"],"sk":["Automaticky pridávať hudbu","Iba táto relácia. Pridáva existujúce a nové skladby bez prehrávania či mazania.","Pridané: {n} · Čakajúce súbory: {p}","Čaká sa na úplné skenovanie","Niektoré súbory sa nepodarilo pridať"],"hu":["Zene automatikus hozzáadása","Csak ebben a munkamenetben. A meglévő és új számokat lejátszás vagy törlés nélkül adja hozzá.","Hozzáadva: {n} · Várakozó fájlok: {p}","Teljes vizsgálatra vár","Néhány fájl nem adható hozzá"],"ro":["Adaugă automat muzică","Doar în această sesiune. Adaugă piesele existente și noi fără redare sau ștergere.","Adăugate: {n} · Fișiere în așteptare: {p}","Se așteaptă scanarea completă","Unele fișiere nu au putut fi adăugate"],"uk":["Автоматично додавати музику","Лише в цьому сеансі. Додає наявні й нові треки без відтворення чи видалення.","Додано: {n} · Файлів в очікуванні: {p}","Очікування повного сканування","Деякі файли не вдалося додати"]};
const metadataCacheLabels={"el":["Εκκαθάριση cache μεταδεδομένων","Η τοπική cache εκκαθαρίστηκε. Θα δημιουργηθεί ξανά κατά την ανάγνωση.","Δεν ήταν δυνατή η εκκαθάριση της cache."],"en":["Clear metadata cache","Local cache cleared. It will rebuild when files are read.","The cache could not be cleared."],"fr":["Vider le cache des métadonnées","Cache local vidé. Il sera reconstruit lors de la lecture.","Impossible de vider le cache."],"de":["Metadaten-Cache leeren","Lokaler Cache geleert. Er wird beim Lesen neu aufgebaut.","Der Cache konnte nicht geleert werden."],"es":["Borrar caché de metadatos","Caché local borrada. Se reconstruirá al leer los archivos.","No se pudo borrar la caché."],"it":["Svuota cache metadati","Cache locale svuotata. Verrà ricreata alla lettura.","Impossibile svuotare la cache."],"pt":["Limpar cache de metadados","Cache local limpa. Será reconstruída durante a leitura.","Não foi possível limpar a cache."],"ru":["Очистить кэш метаданных","Локальный кэш очищен. Он будет восстановлен при чтении.","Не удалось очистить кэш."],"tr":["Meta veri önbelleğini temizle","Yerel önbellek temizlendi. Dosyalar okunurken yeniden oluşturulur.","Önbellek temizlenemedi."],"pl":["Wyczyść pamięć podręczną metadanych","Wyczyszczono pamięć lokalną. Zostanie odbudowana przy odczycie.","Nie udało się wyczyścić pamięci."],"nl":["Metadatacache wissen","Lokale cache gewist. Deze wordt bij het lezen opnieuw opgebouwd.","De cache kon niet worden gewist."],"sv":["Rensa metadatacache","Lokal cache rensad. Den byggs upp igen vid läsning.","Cachen kunde inte rensas."],"da":["Ryd metadatacache","Lokal cache ryddet. Den gendannes ved læsning.","Cachen kunne ikke ryddes."],"no":["Tøm metadatabuffer","Lokal buffer tømt. Den bygges opp igjen ved lesing.","Kunne ikke tømme bufferen."],"fi":["Tyhjennä metatietovälimuisti","Paikallinen välimuisti tyhjennetty. Se luodaan uudelleen luettaessa.","Välimuistia ei voitu tyhjentää."],"cs":["Vymazat mezipaměť metadat","Místní mezipaměť vymazána. Obnoví se při čtení.","Mezipaměť se nepodařilo vymazat."],"sk":["Vymazať vyrovnávaciu pamäť metadát","Miestna pamäť vymazaná. Obnoví sa pri čítaní.","Pamäť sa nepodarilo vymazať."],"hu":["Metaadat-gyorsítótár törlése","A helyi gyorsítótár törölve. Olvasáskor újraépül.","A gyorsítótár nem törölhető."],"ro":["Golește memoria cache a metadatelor","Memoria locală a fost golită. Se va reconstrui la citire.","Memoria cache nu a putut fi golită."],"uk":["Очистити кеш метаданих","Локальний кеш очищено. Його буде відновлено під час читання.","Не вдалося очистити кеш."]};
function metadataCacheUi(lang){const [title,cleared,failed]=metadataCacheLabels[lang]||metadataCacheLabels.en;return {title,cleared,failed};}
function catalogMusicUi(lang){const [title,hint,counts,waiting,partial]=catalogMusicLabels[lang]||catalogMusicLabels.en;return {title,hint,counts,waiting,partial};}
function createCatalogMusicSync({open,append,refresh=()=>0,onChange=()=>{},limit=10000}){
 // Only successfully admitted relative paths are retained for this root session.
 const seen=new Map(),extensions=/\.(?:mp3|wav|flac|ogg|m4a|opus|wma)$/i;
 let state=null,stable=false,enabled=false,running=null,attempted=null,generation=0,added=0,refreshed=0,failed=0,limited=false;
 const eligible=()=>stable;
 const stamp=r=>JSON.stringify([r.size,r.modified]);
 const candidates=()=>eligible()?state.snapshot.rows.filter(r=>r.kind==='audio'&&extensions.test(r.name)&&(!seen.has(r.relative)||seen.get(r.relative)!==stamp(r))):[];
 const status=()=>({enabled,running:!!running,added,refreshed,failed,limited,waiting:enabled&&!eligible(),pending:candidates().length});
 const notify=()=>onChange(status());
 const same=(g,rev,root)=>enabled&&eligible()&&generation===g&&state.revision===rev&&state.rootEpoch===root;
 async function run(){
  while(enabled&&eligible()&&attempted!==state.revision){
   const g=generation,rev=state.revision,root=state.rootEpoch,rows=candidates();
   failed=0;
   for(let i=0;i<rows.length;){
    const paths=[],updates=[],accepted=[],changed=[];
    for(let j=0;j<24&&i<rows.length;j++,i++){
     if(!same(g,rev,root))break;
     const row=rows[i],known=seen.has(row.relative);
     if(!known&&seen.size+accepted.length>=limit){limited=true;break;}
     let selected=null;
     try{selected=await open(rev,row.relative);}catch{}
     if(!same(g,rev,root))break;
     if(selected?.kind==='audio'&&typeof selected.path==='string'&&extensions.test(selected.path)){
      if(known){updates.push(selected.path);changed.push(row);}
      else{paths.push(selected.path);accepted.push(row);}
     }else failed++;
    }
    if(!same(g,rev,root))break;
    // Refresh existing occurrences (including manually imported tracks); never
    // append a previously admitted path again, even if it was removed by the user.
    if(updates.length){
     try{const n=refresh(updates);if(!Number.isSafeInteger(n)||n<0)throw Error('invalid refresh count');refreshed+=n;for(const row of changed)seen.set(row.relative,stamp(row));}
     catch{failed+=updates.length;}
    }
    if(paths.length){
     try{const n=append(paths);if(!Number.isSafeInteger(n)||n<0||n>paths.length)throw Error('invalid append count');added+=n;for(const row of accepted)seen.set(row.relative,stamp(row));}
     catch{failed+=paths.length;}
    }
    if(limited){enabled=false;generation++;break;}
   }
   if(same(g,rev,root))attempted=rev;
  }
 }
 function pump(){
  if(!running&&enabled&&eligible()&&attempted!==state.revision){
   running=Promise.resolve().then(run).finally(()=>{running=null;notify();pump();});notify();
  }
 }
 function receive(next){
  const rootChanged=state?.rootEpoch!==next?.rootEpoch;
  if(rootChanged){enabled=false;generation++;seen.clear();attempted=null;added=refreshed=failed=0;limited=false;}
  state=next;
  // Validate a complete snapshot once, not once per asynchronous admission.
  stable=!!state?.attached&&state.watching===true&&!state.busy&&Number.isSafeInteger(state.rootEpoch)&&Number.isSafeInteger(state.revision)&&state.snapshot?.complete===true&&validCatalogSnapshot(state.snapshot);
  if(stable){
   const present=new Set(state.snapshot.rows.map(r=>r.relative));
   for(const relative of seen.keys())if(!present.has(relative))seen.set(relative,null);
  }
  if(!state?.attached||state.watching!==true){if(enabled){enabled=false;generation++;}}
  notify();pump();
 }
 function setEnabled(on){
  if(on!==true){enabled=false;generation++;notify();return false;}
  if(!eligible()||limited)return false;
  enabled=true;generation++;attempted=null;notify();pump();return true;
 }
 return {receive,setEnabled,status,whenIdle:async()=>{while(running)await running;}};
}
// Display-only browsing over the existing authorized catalogue; no extra index or file access.
const catalogBrowseStrings={"el":["Φάκελος","Όλοι οι φάκελοι","Κύριος φάκελος","Ταξινόμηση","Διαδρομή","Νεότερη τροποποίηση","Μεγαλύτερο μέγεθος","Δεν βρέθηκαν αποτελέσματα"],"en":["Folder","All folders","Root folder","Sort by","Path","Recently modified","Largest files","No matching files"],"fr":["Dossier","Tous les dossiers","Dossier racine","Trier par","Chemin","Modifiés récemment","Fichiers les plus volumineux","Aucun fichier correspondant"],"de":["Ordner","Alle Ordner","Stammordner","Sortieren nach","Pfad","Zuletzt geändert","Größte Dateien","Keine passenden Dateien"],"es":["Carpeta","Todas las carpetas","Carpeta raíz","Ordenar por","Ruta","Modificados recientemente","Archivos más grandes","No hay archivos coincidentes"],"it":["Cartella","Tutte le cartelle","Cartella principale","Ordina per","Percorso","Modificati di recente","File più grandi","Nessun file corrispondente"],"pt":["Pasta","Todas as pastas","Pasta raiz","Ordenar por","Caminho","Modificados recentemente","Ficheiros maiores","Nenhum ficheiro correspondente"],"ru":["Папка","Все папки","Корневая папка","Сортировка","Путь","Недавно изменённые","Самые большие файлы","Нет подходящих файлов"],"tr":["Klasör","Tüm klasörler","Kök klasör","Sıralama","Yol","Son değiştirilenler","En büyük dosyalar","Eşleşen dosya yok"],"pl":["Folder","Wszystkie foldery","Folder główny","Sortuj według","Ścieżka","Ostatnio zmienione","Największe pliki","Brak pasujących plików"],"nl":["Map","Alle mappen","Hoofdmap","Sorteren op","Pad","Recent gewijzigd","Grootste bestanden","Geen passende bestanden"],"sv":["Mapp","Alla mappar","Rotmapp","Sortera efter","Sökväg","Senast ändrade","Största filer","Inga matchande filer"],"da":["Mappe","Alle mapper","Rodmappe","Sortér efter","Sti","Senest ændrede","Største filer","Ingen matchende filer"],"no":["Mappe","Alle mapper","Rotmappe","Sorter etter","Sti","Sist endret","Største filer","Ingen samsvarende filer"],"fi":["Kansio","Kaikki kansiot","Juurikansio","Lajitteluperuste","Polku","Viimeksi muokatut","Suurimmat tiedostot","Ei vastaavia tiedostoja"],"cs":["Složka","Všechny složky","Kořenová složka","Seřadit podle","Cesta","Naposledy změněné","Největší soubory","Žádné odpovídající soubory"],"sk":["Priečinok","Všetky priečinky","Koreňový priečinok","Zoradiť podľa","Cesta","Naposledy zmenené","Najväčšie súbory","Žiadne zodpovedajúce súbory"],"hu":["Mappa","Minden mappa","Gyökérmappa","Rendezés","Elérési út","Legutóbb módosított","Legnagyobb fájlok","Nincs találat"],"ro":["Dosar","Toate dosarele","Dosar rădăcină","Sortare după","Cale","Modificate recent","Cele mai mari fișiere","Niciun fișier potrivit"],"uk":["Папка","Усі папки","Коренева папка","Сортувати за","Шлях","Нещодавно змінені","Найбільші файли","Немає відповідних файлів"]};
function catalogBrowseUi(lang){const [folder,allFolders,rootFolder,sort,pathOrder,recent,largest,empty]=catalogBrowseStrings[lang]||catalogBrowseStrings.en;return {folder,allFolders,rootFolder,sort,pathOrder,recent,largest,empty};}
const catalogCollectionStrings={"el":["Έξυπνη συλλογή","Όλα τα αρχεία","Τροποποιήθηκαν τις τελευταίες 7 ημέρες","Τροποποιήθηκαν τις τελευταίες 30 ημέρες","Αρχεία ≥ 100 MiB"],"en":["Smart collection","All files","Modified in the last 7 days","Modified in the last 30 days","Files ≥ 100 MiB"],"fr":["Collection intelligente","Tous les fichiers","Modifiés ces 7 derniers jours","Modifiés ces 30 derniers jours","Fichiers ≥ 100 Mio"],"de":["Intelligente Sammlung","Alle Dateien","In den letzten 7 Tagen geändert","In den letzten 30 Tagen geändert","Dateien ≥ 100 MiB"],"es":["Colección inteligente","Todos los archivos","Modificados en los últimos 7 días","Modificados en los últimos 30 días","Archivos ≥ 100 MiB"],"it":["Raccolta intelligente","Tutti i file","Modificati negli ultimi 7 giorni","Modificati negli ultimi 30 giorni","File ≥ 100 MiB"],"pt":["Coleção inteligente","Todos os ficheiros","Alterados nos últimos 7 dias","Alterados nos últimos 30 dias","Ficheiros ≥ 100 MiB"],"ru":["Умная коллекция","Все файлы","Изменены за последние 7 дней","Изменены за последние 30 дней","Файлы ≥ 100 МиБ"],"tr":["Akıllı koleksiyon","Tüm dosyalar","Son 7 günde değiştirilenler","Son 30 günde değiştirilenler","Dosyalar ≥ 100 MiB"],"pl":["Kolekcja inteligentna","Wszystkie pliki","Zmienione w ostatnich 7 dniach","Zmienione w ostatnich 30 dniach","Pliki ≥ 100 MiB"],"nl":["Slimme collectie","Alle bestanden","Gewijzigd in de afgelopen 7 dagen","Gewijzigd in de afgelopen 30 dagen","Bestanden ≥ 100 MiB"],"sv":["Smart samling","Alla filer","Ändrade de senaste 7 dagarna","Ändrade de senaste 30 dagarna","Filer ≥ 100 MiB"],"da":["Smart samling","Alle filer","Ændret de seneste 7 dage","Ændret de seneste 30 dage","Filer ≥ 100 MiB"],"no":["Smart samling","Alle filer","Endret de siste 7 dagene","Endret de siste 30 dagene","Filer ≥ 100 MiB"],"fi":["Älykäs kokoelma","Kaikki tiedostot","Muokattu viimeisen 7 päivän aikana","Muokattu viimeisen 30 päivän aikana","Tiedostot ≥ 100 MiB"],"cs":["Chytrá kolekce","Všechny soubory","Změněno za posledních 7 dní","Změněno za posledních 30 dní","Soubory ≥ 100 MiB"],"sk":["Inteligentná kolekcia","Všetky súbory","Zmenené za posledných 7 dní","Zmenené za posledných 30 dní","Súbory ≥ 100 MiB"],"hu":["Intelligens gyűjtemény","Minden fájl","Az elmúlt 7 napban módosítva","Az elmúlt 30 napban módosítva","Fájlok ≥ 100 MiB"],"ro":["Colecție inteligentă","Toate fișierele","Modificate în ultimele 7 zile","Modificate în ultimele 30 de zile","Fișiere ≥ 100 MiB"],"uk":["Розумна колекція","Усі файли","Змінені за останні 7 днів","Змінені за останні 30 днів","Файли ≥ 100 МіБ"]};
function catalogCollectionUi(lang){const [title,all,week,month,large]=catalogCollectionStrings[lang]||catalogCollectionStrings.en;return {title,all,week,month,large};}
function catalogCollectionMatches(row,collection,now){
 if(collection==='large')return row.size>=100*1024*1024;
 if(collection==='week'||collection==='month'){const days=collection==='week'?7:30;return Number.isFinite(now)&&row.modified<=now&&row.modified>=now-days*86400000;}
 return true;
}
function catalogParent(relative){const i=relative.lastIndexOf('/');return i<0?'.':relative.slice(0,i);}
function catalogFolders(snapshot){
 if(!validCatalogSnapshot(snapshot))return [];
 return [...new Set(snapshot.rows.map(r=>catalogParent(r.relative)))].sort((a,b)=>a==='.'?-1:b==='.'?1:a.localeCompare(b,'en',{numeric:true,sensitivity:'base'})||(a<b?-1:a>b?1:0));
}
function catalogPage(snapshot,query,kind,page,options={}){
 const rows=validCatalogSnapshot(snapshot)?snapshot.rows:[],needle=normalizeGuideText(String(query||'')).trim();
 const folder=typeof options?.folder==='string'?options.folder:'',order=options?.order,now=options?.now??Date.now();
 const filtered=rows.filter(r=>(kind==='all'||r.kind===kind)&&(!folder||catalogParent(r.relative)===folder)&&catalogCollectionMatches(r,options?.collection,now)&&(!needle||normalizeGuideText(r.relative).includes(needle)));
 // Stable tie order preserves the scanner's path order and never mutates cached rows.
 if(order==='recent')filtered.sort((a,b)=>b.modified-a.modified);
 else if(order==='largest')filtered.sort((a,b)=>b.size-a.size);
 const pages=Math.max(1,Math.ceil(filtered.length/40)),index=Math.max(0,Math.min(pages-1,Number.isInteger(page)?page:0));
 return {rows:filtered.slice(index*40,index*40+40),index,pages,total:filtered.length};
}
const timelineStrings={"el":["Γραμμή χρόνου","Τρέχουσα θέση","Όρισε δύο σημεία σε δευτερόλεπτα ή χ:λλ.χχχ."],"en":["Timeline","Current position","Enter two times in seconds or mm:ss.sss."],"fr":["Chronologie","Position actuelle","Saisissez deux temps en secondes ou mm:ss.sss."],"de":["Zeitleiste","Aktuelle Position","Zwei Zeiten in Sekunden oder mm:ss.sss eingeben."],"es":["Línea de tiempo","Posición actual","Introduce dos tiempos en segundos o mm:ss.sss."],"it":["Linea temporale","Posizione attuale","Inserisci due tempi in secondi o mm:ss.sss."],"pt":["Linha temporal","Posição atual","Introduza dois tempos em segundos ou mm:ss.sss."],"ru":["Шкала времени","Текущая позиция","Введите два времени в секундах или мм:сс.ссс."],"tr":["Zaman çizelgesi","Mevcut konum","İki zamanı saniye veya dd:ss.sss olarak girin."],"pl":["Oś czasu","Bieżąca pozycja","Wprowadź dwa czasy w sekundach lub mm:ss.sss."],"nl":["Tijdlijn","Huidige positie","Voer twee tijden in seconden of mm:ss.sss in."],"sv":["Tidslinje","Aktuell position","Ange två tider i sekunder eller mm:ss.sss."],"da":["Tidslinje","Aktuel position","Indtast to tider i sekunder eller mm:ss.sss."],"no":["Tidslinje","Gjeldende posisjon","Angi to tider i sekunder eller mm:ss.sss."],"fi":["Aikajana","Nykyinen kohta","Anna kaksi aikaa sekunteina tai mm:ss.sss."],"cs":["Časová osa","Aktuální pozice","Zadejte dva časy v sekundách nebo mm:ss.sss."],"sk":["Časová os","Aktuálna pozícia","Zadajte dva časy v sekundách alebo mm:ss.sss."],"hu":["Idővonal","Aktuális pozíció","Adjon meg két időt másodpercben vagy pp:mm.mmm formában."],"ro":["Cronologie","Poziția curentă","Introdu două momente în secunde sau mm:ss.sss."],"uk":["Шкала часу","Поточна позиція","Введіть два часи в секундах або мм:сс.ссс."]};
function timelineUi(lang){const [title,current,hint]=timelineStrings[lang]||timelineStrings.en;return {title,current,hint};}
const contactSheetStrings={"el":["Φύλλο επαφών","Οι λεζάντες εμφανίζονται κάτω από τις φωτογραφίες. Κενή λεζάντα: όνομα αρχείου."],"en":["Contact sheet","Captions appear below photos. Blank caption: filename."],"fr":["Planche-contact","Les légendes apparaissent sous les photos. Légende vide : nom du fichier."],"de":["Kontaktbogen","Beschriftungen stehen unter den Fotos. Leere Beschriftung: Dateiname."],"es":["Hoja de contactos","Los pies aparecen bajo las fotos. Sin pie: nombre de archivo."],"it":["Provino a contatto","Le didascalie sono sotto le foto. Didascalia vuota: nome file."],"pt":["Folha de contacto","As legendas aparecem sob as fotos. Legenda vazia: nome do ficheiro."],"ru":["Контактный лист","Подписи под фотографиями. Пустая подпись: имя файла."],"tr":["Kontak baskı","Altyazılar fotoğrafların altında görünür. Boşsa dosya adı kullanılır."],"pl":["Arkusz kontaktowy","Podpisy pod zdjęciami. Pusty podpis: nazwa pliku."],"nl":["Contactvel","Bijschriften staan onder foto's. Leeg bijschrift: bestandsnaam."],"sv":["Kontaktkarta","Bildtexter visas under foton. Tom bildtext: filnamn."],"da":["Kontaktark","Billedtekster vises under billeder. Tom tekst: filnavn."],"no":["Kontaktark","Bildetekster vises under bilder. Tom tekst: filnavn."],"fi":["Kontaktiarkki","Kuvatekstit näkyvät kuvien alla. Tyhjä teksti: tiedostonimi."],"cs":["Kontaktní arch","Popisky jsou pod fotografiemi. Prázdný popisek: název souboru."],"sk":["Kontaktný hárok","Popisy sú pod fotografiami. Prázdny popis: názov súboru."],"hu":["Kontaktmásolat","A feliratok a képek alatt jelennek meg. Üres felirat: fájlnév."],"ro":["Foaie de contact","Legendele apar sub fotografii. Legendă goală: numele fișierului."],"uk":["Контактний аркуш","Підписи під фотографіями. Порожній підпис: назва файла."]};
function contactSheetUi(lang){const [title,hint]=contactSheetStrings[lang]||contactSheetStrings.en;return {title,hint};}
const stereoMeterStrings={"el":["Στερεοφωνικό σήμα μετά τον limiter","Εκτίμηση κορυφής μεταξύ δειγμάτων 4×","Εκτίμηση ανά παράθυρο, όχι πιστοποιημένο true peak ή μέτρηση φυσικής εξόδου."],"en":["Post-limiter stereo signal","4× estimated intersample peak","Windowed estimate, not certified true peak or physical output measurement."],"fr":["Signal stéréo après limiteur","Estimation crête inter-échantillons 4×","Estimation par fenêtre, non certifiée true peak ni mesure de sortie physique."],"de":["Stereosignal nach Limiter","4× geschätzter Zwischenabtastwert","Fensterschätzung, keine zertifizierte True-Peak- oder physische Ausgangsmessung."],"es":["Señal estéreo tras el limitador","Pico entre muestras estimado 4×","Estimación por ventana, no true peak certificado ni medición física."],"it":["Segnale stereo dopo il limiter","Picco intercampione stimato 4×","Stima per finestra, non true peak certificato né misura fisica."],"pt":["Sinal estéreo após o limitador","Pico entre amostras estimado 4×","Estimativa por janela, não true peak certificado nem medição física."],"ru":["Стереосигнал после лимитера","Оценка межсемплового пика 4×","Оконная оценка, не сертифицированный true peak и не измерение физического выхода."],"tr":["Limiter sonrası stereo sinyal","4× tahmini örnekler arası tepe","Pencere tahmini; sertifikalı true peak veya fiziksel çıkış ölçümü değildir."],"pl":["Sygnał stereo za limiterem","Szacowany szczyt międzypróbkowy 4×","Estymacja okna, nie certyfikowany true peak ani pomiar wyjścia fizycznego."],"nl":["Stereosignaal na limiter","4× geschatte tussensamplepiek","Vensterschatting, geen gecertificeerde true peak of fysieke uitgangsmeting."],"sv":["Stereosignal efter limiter","4× uppskattad mellansampeltopp","Fönsteruppskattning, inte certifierad true peak eller fysisk utgångsmätning."],"da":["Stereosignal efter limiter","4× estimeret mellemsampletop","Vinduesestimat, ikke certificeret true peak eller fysisk udgangsmåling."],"no":["Stereosignal etter limiter","4× estimert topp mellom samplene","Vindusestimat, ikke sertifisert true peak eller fysisk utgangsmåling."],"fi":["Stereosignaali rajoittimen jälkeen","4× arvioitu näytteiden välinen huippu","Ikkuna-arvio, ei sertifioitu true peak tai fyysisen lähdön mittaus."],"cs":["Stereo signál za limiterem","4× odhad mezivzorkové špičky","Odhad v okně, nikoli certifikovaný true peak ani fyzické měření výstupu."],"sk":["Stereo signál za limiterom","4× odhad medzivzorkovej špičky","Odhad v okne, nie certifikovaný true peak ani meranie fyzického výstupu."],"hu":["Sztereó jel a limiter után","4× becsült mintaközi csúcs","Ablakos becslés, nem tanúsított true peak vagy fizikai kimeneti mérés."],"ro":["Semnal stereo după limitator","Vârf între eșantioane estimat 4×","Estimare pe fereastră, nu true peak certificat sau măsurare fizică."],"uk":["Стереосигнал після лімітера","Оцінка міжсемплового піка 4×","Віконна оцінка, не сертифікований true peak і не вимірювання фізичного виходу."]};
const observedPeakStrings={"el":["Παρατηρηθέντα μέγιστα","Μόνο κατά την ορατή μέτρηση. Διατηρούνται έως την επαναφορά. Όχι συνεχής καταγραφή clipping."],"en":["Observed maxima","Only while the meter is visible and sampling. Held until reset. Not continuous clipping monitoring."],"fr":["Maxima observés","Uniquement pendant la mesure visible. Conservés jusqu’à la réinitialisation. Pas de surveillance continue de l’écrêtage."],"de":["Beobachtete Maxima","Nur bei sichtbarer Messung. Bis zum Zurücksetzen gehalten. Keine kontinuierliche Clipping-Überwachung."],"es":["Máximos observados","Solo durante la medición visible. Se mantienen hasta el reinicio. No es vigilancia continua de recorte."],"it":["Massimi osservati","Solo durante la misurazione visibile. Mantenuti fino al ripristino. Nessun monitoraggio continuo del clipping."],"pt":["Máximos observados","Apenas durante a medição visível. Mantidos até à reposição. Não é monitorização contínua de clipping."],"ru":["Наблюдаемые максимумы","Только при видимом измерении. Сохраняются до сброса. Не непрерывный контроль клиппинга."],"tr":["Gözlenen maksimumlar","Yalnızca ölçüm görünürken. Sıfırlanana kadar tutulur. Sürekli kırpılma izlemesi değildir."],"pl":["Zaobserwowane maksima","Tylko podczas widocznego pomiaru. Zachowane do resetu. Nie jest to ciągłe monitorowanie przesterowania."],"nl":["Waargenomen maxima","Alleen tijdens zichtbare meting. Vastgehouden tot reset. Geen continue clippingbewaking."],"sv":["Observerade maxvärden","Endast under synlig mätning. Behålls till återställning. Ingen kontinuerlig klippövervakning."],"da":["Observerede maksimumværdier","Kun under synlig måling. Bevares indtil nulstilling. Ikke kontinuerlig klipovervågning."],"no":["Observerte maksimumsverdier","Bare under synlig måling. Beholdes til nullstilling. Ikke kontinuerlig klippeovervåking."],"fi":["Havaitut huippuarvot","Vain näkyvän mittauksen aikana. Säilyvät nollaukseen asti. Ei jatkuvaa leikkautumisen valvontaa."],"cs":["Pozorovaná maxima","Pouze při viditelném měření. Uchovávají se do resetu. Nejde o nepřetržité sledování ořezu."],"sk":["Pozorované maximá","Len pri viditeľnom meraní. Uchovávajú sa do resetu. Nie je to nepretržité sledovanie orezania."],"hu":["Megfigyelt maximumok","Csak látható mérés közben. Visszaállításig megmaradnak. Nem folyamatos túlvezérlés-figyelés."],"ro":["Maxime observate","Doar în timpul măsurării vizibile. Păstrate până la resetare. Nu este monitorizare continuă a distorsiunii."],"uk":["Спостережені максимуми","Лише під час видимого вимірювання. Зберігаються до скидання. Не безперервний контроль кліпінгу."]};
function observedPeakUi(lang){const [title,note]=observedPeakStrings[lang]||observedPeakStrings.en;return {title,note};}
function stereoMeterUi(lang){const [title,estimate,note]=stereoMeterStrings[lang]||stereoMeterStrings.en;return {title,estimate,note,over:'L/R ≥ 0 dBFS / ≈ 0 dBTP'};}
const deviceProfileStrings={"el":["Προφίλ συσκευών ήχου","Συσκευή","Επίλεξε συσκευή","Αποθηκεύονται μόνο ρυθμίσεις DSP για την επιλεγμένη συσκευή. Δεν αλλάζει η έξοδος του συστήματος· δεν πρόκειται για μέτρηση ή αυτόματη βαθμονόμηση.","Δεν βρέθηκε μοναδικά αναγνωρίσιμη συσκευή εξόδου.","Αποθηκεύτηκε.","Εφαρμόστηκε.","Διαγράφηκε.","Η συσκευή άλλαξε. Ανανέωσε τη λίστα."],"en":["Audio device profiles","Device","Choose device","Only DSP settings for the selected device are stored. No system output switching, measurement or automatic calibration.","No uniquely identifiable output device found.","Saved.","Applied.","Removed.","Device changed. Refresh the list."],"fr":["Profils de périphériques audio","Périphérique","Choisir un périphérique","Seuls les réglages DSP du périphérique choisi sont stockés. Aucun changement de sortie, mesure ou étalonnage automatique.","Aucune sortie identifiable de façon unique.","Enregistré.","Appliqué.","Supprimé.","Périphérique modifié. Actualisez la liste."],"de":["Audiogeräteprofile","Gerät","Gerät wählen","Nur DSP-Einstellungen des gewählten Geräts werden gespeichert. Kein Ausgangswechsel, keine Messung oder automatische Kalibrierung.","Kein eindeutig identifizierbares Ausgabegerät.","Gespeichert.","Angewendet.","Entfernt.","Gerät geändert. Liste aktualisieren."],"es":["Perfiles de dispositivos de audio","Dispositivo","Elegir dispositivo","Solo se guardan ajustes DSP del dispositivo elegido. Sin cambio de salida, medición ni calibración automática.","No hay salida identificable de forma única.","Guardado.","Aplicado.","Eliminado.","El dispositivo cambió. Actualiza la lista."],"it":["Profili dispositivi audio","Dispositivo","Scegli dispositivo","Si salvano solo le impostazioni DSP del dispositivo scelto. Nessun cambio di uscita, misura o calibrazione automatica.","Nessuna uscita identificabile univocamente.","Salvato.","Applicato.","Rimosso.","Dispositivo cambiato. Aggiorna l’elenco."],"pt":["Perfis de dispositivos de áudio","Dispositivo","Escolher dispositivo","Só são guardadas as definições DSP do dispositivo escolhido. Sem mudança de saída, medição ou calibração automática.","Nenhuma saída identificável de forma única.","Guardado.","Aplicado.","Removido.","Dispositivo alterado. Atualize a lista."],"ru":["Профили аудиоустройств","Устройство","Выбрать устройство","Сохраняются только настройки DSP выбранного устройства. Без смены выхода, измерения или автокалибровки.","Нет однозначно определяемого выхода.","Сохранено.","Применено.","Удалено.","Устройство изменилось. Обновите список."],"tr":["Ses aygıtı profilleri","Aygıt","Aygıt seç","Yalnızca seçilen aygıtın DSP ayarları saklanır. Çıkış değiştirme, ölçüm veya otomatik kalibrasyon yoktur.","Benzersiz tanımlanabilir çıkış bulunamadı.","Kaydedildi.","Uygulandı.","Kaldırıldı.","Aygıt değişti. Listeyi yenileyin."],"pl":["Profile urządzeń audio","Urządzenie","Wybierz urządzenie","Zapisywane są tylko ustawienia DSP wybranego urządzenia. Bez zmiany wyjścia, pomiaru lub automatycznej kalibracji.","Brak jednoznacznie rozpoznawalnego wyjścia.","Zapisano.","Zastosowano.","Usunięto.","Urządzenie zmienione. Odśwież listę."],"nl":["Audioapparaatprofielen","Apparaat","Kies apparaat","Alleen DSP-instellingen van het gekozen apparaat worden opgeslagen. Geen uitvoerwisseling, meting of automatische kalibratie.","Geen uniek herkenbare uitvoer.","Opgeslagen.","Toegepast.","Verwijderd.","Apparaat gewijzigd. Vernieuw de lijst."],"sv":["Ljudenhetsprofiler","Enhet","Välj enhet","Endast DSP-inställningar för vald enhet sparas. Inget utgångsbyte, mätning eller automatisk kalibrering.","Ingen entydigt identifierbar utgång.","Sparat.","Tillämpat.","Borttaget.","Enheten ändrades. Uppdatera listan."],"da":["Lydenhedsprofiler","Enhed","Vælg enhed","Kun DSP-indstillinger for valgt enhed gemmes. Ingen udgangsskift, måling eller automatisk kalibrering.","Ingen entydigt identificerbar udgang.","Gemt.","Anvendt.","Fjernet.","Enheden er ændret. Opdater listen."],"no":["Lydenhetsprofiler","Enhet","Velg enhet","Bare DSP-innstillinger for valgt enhet lagres. Ingen utgangsbytte, måling eller automatisk kalibrering.","Ingen entydig identifiserbar utgang.","Lagret.","Brukt.","Fjernet.","Enheten er endret. Oppdater listen."],"fi":["Äänilaiteprofiilit","Laite","Valitse laite","Vain valitun laitteen DSP-asetukset tallennetaan. Ei lähdön vaihtoa, mittausta tai automaattista kalibrointia.","Ei yksilöllisesti tunnistettavaa lähtöä.","Tallennettu.","Käytetty.","Poistettu.","Laite vaihtui. Päivitä lista."],"cs":["Profily zvukových zařízení","Zařízení","Vyberte zařízení","Ukládá se pouze nastavení DSP vybraného zařízení. Bez změny výstupu, měření nebo automatické kalibrace.","Žádný jednoznačně identifikovatelný výstup.","Uloženo.","Použito.","Odstraněno.","Zařízení se změnilo. Obnovte seznam."],"sk":["Profily zvukových zariadení","Zariadenie","Vyberte zariadenie","Ukladá sa len nastavenie DSP vybraného zariadenia. Bez zmeny výstupu, merania alebo automatickej kalibrácie.","Žiadny jednoznačne identifikovateľný výstup.","Uložené.","Použité.","Odstránené.","Zariadenie sa zmenilo. Obnovte zoznam."],"hu":["Hangeszközprofilok","Eszköz","Eszköz kiválasztása","Csak a kiválasztott eszköz DSP-beállításai tárolódnak. Nincs kimenetváltás, mérés vagy automatikus kalibrálás.","Nincs egyértelműen azonosítható kimenet.","Mentve.","Alkalmazva.","Eltávolítva.","Az eszköz megváltozott. Frissítse a listát."],"ro":["Profiluri dispozitive audio","Dispozitiv","Alege dispozitivul","Se salvează doar setările DSP ale dispozitivului ales. Fără comutare a ieșirii, măsurare sau calibrare automată.","Nicio ieșire identificabilă în mod unic.","Salvat.","Aplicat.","Eliminat.","Dispozitiv schimbat. Actualizează lista."],"uk":["Профілі аудіопристроїв","Пристрій","Виберіть пристрій","Зберігаються лише налаштування DSP вибраного пристрою. Без зміни виходу, вимірювання або автокалібрування.","Немає однозначно визначеного виходу.","Збережено.","Застосовано.","Видалено.","Пристрій змінився. Оновіть список."]};
function deviceProfileUi(lang){const [title,device,choose,notice,empty,saved,applied,removed,changed]=deviceProfileStrings[lang]||deviceProfileStrings.en;const common=catalogUi(lang);return {title,device,choose,notice,empty,saved,applied,removed,changed,scanning:common.scanning,error:common.error};}
const abReferenceStrings={"el":["Μέτρηση αναφοράς A/B","Ίδιο συνθετικό σήμα 3 s, offline DSP. Το Δ dB είναι εξασθένηση για κοινή στάθμη· LUFS ↓ μετράται ξανά μετά την εξασθένηση. Χωρίς αναπαραγωγή, αλλαγή ρυθμίσεων ή φυσική βαθμονόμηση."],"en":["A/B reference measurement","Same synthetic 3 s signal, offline DSP. Δ dB is attenuation to a common level; LUFS ↓ is remeasured after attenuation. No playback, settings change or physical calibration."],"fr":["Mesure de référence A/B","Même signal synthétique de 3 s, DSP hors ligne. Δ dB : atténuation commune ; LUFS ↓ remesuré. Sans lecture, modification des réglages ni étalonnage physique."],"de":["A/B-Referenzmessung","Gleiches synthetisches 3-s-Signal, Offline-DSP. Δ dB: Absenkung auf gemeinsamen Pegel; LUFS ↓ erneut gemessen. Keine Wiedergabe, Einstellungsänderung oder physische Kalibrierung."],"es":["Medición de referencia A/B","Misma señal sintética de 3 s, DSP sin conexión. Δ dB: atenuación al nivel común; LUFS ↓ medido de nuevo. Sin reproducción, cambios ni calibración física."],"it":["Misura di riferimento A/B","Stesso segnale sintetico di 3 s, DSP offline. Δ dB: attenuazione al livello comune; LUFS ↓ rimisurato. Nessuna riproduzione, modifica o calibrazione fisica."],"pt":["Medição de referência A/B","Mesmo sinal sintético de 3 s, DSP offline. Δ dB: atenuação para nível comum; LUFS ↓ medido novamente. Sem reprodução, alterações ou calibração física."],"ru":["Эталонное измерение A/B","Один синтетический сигнал 3 с, офлайн DSP. Δ dB — ослабление до общего уровня; LUFS ↓ измеряется повторно. Без воспроизведения, изменения настроек или физической калибровки."],"tr":["A/B referans ölçümü","Aynı 3 sn sentetik sinyal, çevrimdışı DSP. Δ dB: ortak seviyeye azaltma; LUFS ↓ yeniden ölçülür. Oynatma, ayar değişikliği veya fiziksel kalibrasyon yok."],"pl":["Pomiar referencyjny A/B","Ten sam syntetyczny sygnał 3 s, DSP offline. Δ dB: tłumienie do wspólnego poziomu; LUFS ↓ ponownie zmierzone. Bez odtwarzania, zmiany ustawień i kalibracji fizycznej."],"nl":["A/B-referentiemeting","Hetzelfde synthetische signaal van 3 s, offline DSP. Δ dB: verzwakking tot gelijk niveau; LUFS ↓ opnieuw gemeten. Geen afspelen, wijzigingen of fysieke kalibratie."],"sv":["A/B-referensmätning","Samma syntetiska 3 s-signal, offline DSP. Δ dB: dämpning till gemensam nivå; LUFS ↓ mäts igen. Ingen uppspelning, ändring eller fysisk kalibrering."],"da":["A/B-referencemåling","Samme syntetiske 3 s-signal, offline DSP. Δ dB: dæmpning til fælles niveau; LUFS ↓ måles igen. Ingen afspilning, ændring eller fysisk kalibrering."],"no":["A/B-referansemåling","Samme syntetiske 3 s-signal, offline DSP. Δ dB: demping til felles nivå; LUFS ↓ måles på nytt. Ingen avspilling, endring eller fysisk kalibrering."],"fi":["A/B-vertailumittaus","Sama synteettinen 3 s signaali, offline DSP. Δ dB: vaimennus yhteiselle tasolle; LUFS ↓ mitataan uudelleen. Ei toistoa, asetusmuutoksia tai fyysistä kalibrointia."],"cs":["Referenční měření A/B","Stejný syntetický signál 3 s, offline DSP. Δ dB: útlum na společnou úroveň; LUFS ↓ změřeno znovu. Bez přehrávání, změn nebo fyzické kalibrace."],"sk":["Referenčné meranie A/B","Rovnaký syntetický signál 3 s, offline DSP. Δ dB: útlm na spoločnú úroveň; LUFS ↓ opäť zmerané. Bez prehrávania, zmien alebo fyzickej kalibrácie."],"hu":["A/B referenciamérés","Azonos 3 s szintetikus jel, offline DSP. Δ dB: csillapítás közös szintre; LUFS ↓ újramérve. Nincs lejátszás, beállításmódosítás vagy fizikai kalibráció."],"ro":["Măsurare de referință A/B","Același semnal sintetic de 3 s, DSP offline. Δ dB: atenuare la nivel comun; LUFS ↓ măsurat din nou. Fără redare, modificări sau calibrare fizică."],"uk":["Еталонне вимірювання A/B","Однаковий синтетичний сигнал 3 с, офлайн DSP. Δ dB — ослаблення до спільного рівня; LUFS ↓ виміряно повторно. Без відтворення, зміни налаштувань чи фізичного калібрування."]};
function abReferenceUi(lang){const [title,note]=abReferenceStrings[lang]||abReferenceStrings.en;return {title,note};}
const abSourceStrings={"el":["Προαιρετικό αρχείο WAV αναφοράς","Ίδιο απόσπασμα έως 3 s για A/B. Τοπικό PCM 16 bit, 1–2 κανάλια, 0,5–30 s, έως 8 MiB. Χωρίς αναπαραγωγή, αλλαγή εξόδου ή αποθήκευση του αρχείου.","Επαναφορά συνθετικού σήματος","Μη υποστηριζόμενο WAV ή μη μετρήσιμο σήμα.","Επιλογή WAV…","Συνθετικό σήμα (προεπιλογή)"],"en":["Optional WAV reference file","Same excerpt up to 3 s for A/B. Local 16-bit PCM, 1–2 channels, 0.5–30 s, up to 8 MiB. No playback, output change or file retention.","Restore synthetic reference","Unsupported WAV or unmeasurable signal.","Choose WAV…","Synthetic reference (default)"],"fr":["Fichier WAV de référence facultatif","Même extrait de 3 s au maximum pour A/B. PCM local 16 bits, 1–2 canaux, 0,5–30 s, jusqu’à 8 MiB. Sans lecture, changement de sortie ni conservation du fichier.","Rétablir le signal synthétique","WAV non pris en charge ou signal non mesurable.","Choisir un WAV…","Signal synthétique (par défaut)"],"de":["Optionale WAV-Referenzdatei","Gleicher Ausschnitt bis 3 s für A/B. Lokales 16-Bit-PCM, 1–2 Kanäle, 0,5–30 s, bis 8 MiB. Keine Wiedergabe, Ausgabeänderung oder Dateispeicherung.","Synthetische Referenz wiederherstellen","Nicht unterstützte WAV-Datei oder nicht messbares Signal.","WAV auswählen…","Synthetische Referenz (Standard)"],"es":["Archivo WAV de referencia opcional","Mismo fragmento de hasta 3 s para A/B. PCM local de 16 bits, 1–2 canales, 0,5–30 s, hasta 8 MiB. Sin reproducción, cambio de salida ni conservación del archivo.","Restaurar referencia sintética","WAV no compatible o señal no medible.","Elegir WAV…","Referencia sintética (predeterminada)"],"it":["File WAV di riferimento facoltativo","Stesso estratto fino a 3 s per A/B. PCM locale a 16 bit, 1–2 canali, 0,5–30 s, fino a 8 MiB. Nessuna riproduzione, modifica dell’uscita o conservazione del file.","Ripristina riferimento sintetico","WAV non supportato o segnale non misurabile.","Scegli WAV…","Riferimento sintetico (predefinito)"],"pt":["Ficheiro WAV de referência opcional","Mesmo excerto até 3 s para A/B. PCM local de 16 bits, 1–2 canais, 0,5–30 s, até 8 MiB. Sem reprodução, alteração de saída ou retenção do ficheiro.","Repor referência sintética","WAV não suportado ou sinal não mensurável.","Escolher WAV…","Referência sintética (predefinição)"],"ru":["Необязательный эталонный WAV-файл","Один фрагмент до 3 с для A/B. Локальный PCM 16 бит, 1–2 канала, 0,5–30 с, до 8 MiB. Без воспроизведения, смены выхода или сохранения файла.","Восстановить синтетический сигнал","Неподдерживаемый WAV или неизмеримый сигнал.","Выбрать WAV…","Синтетический сигнал (по умолчанию)"],"tr":["İsteğe bağlı WAV referans dosyası","A/B için aynı en fazla 3 s kesit. Yerel 16 bit PCM, 1–2 kanal, 0,5–30 s, en fazla 8 MiB. Oynatma, çıkış değişikliği veya dosya saklama yok.","Sentetik referansı geri yükle","Desteklenmeyen WAV veya ölçülemeyen sinyal.","WAV seç…","Sentetik referans (varsayılan)"],"pl":["Opcjonalny plik referencyjny WAV","Ten sam fragment do 3 s dla A/B. Lokalny PCM 16 bitów, 1–2 kanały, 0,5–30 s, do 8 MiB. Bez odtwarzania, zmiany wyjścia i przechowywania pliku.","Przywróć sygnał syntetyczny","Nieobsługiwany WAV lub niemierzalny sygnał.","Wybierz WAV…","Sygnał syntetyczny (domyślny)"],"nl":["Optioneel WAV-referentiebestand","Hetzelfde fragment tot 3 s voor A/B. Lokale 16-bits PCM, 1–2 kanalen, 0,5–30 s, tot 8 MiB. Geen afspelen, uitvoerwijziging of bestandsopslag.","Synthetische referentie herstellen","Niet-ondersteunde WAV of onmeetbaar signaal.","WAV kiezen…","Synthetische referentie (standaard)"],"sv":["Valfri WAV-referensfil","Samma utdrag upp till 3 s för A/B. Lokal 16-bitars PCM, 1–2 kanaler, 0,5–30 s, upp till 8 MiB. Ingen uppspelning, utgångsändring eller fillagring.","Återställ syntetisk referens","WAV som inte stöds eller omätbar signal.","Välj WAV…","Syntetisk referens (standard)"],"da":["Valgfri WAV-referencefil","Samme uddrag op til 3 s for A/B. Lokal 16-bit PCM, 1–2 kanaler, 0,5–30 s, op til 8 MiB. Ingen afspilning, udgangsændring eller fillagring.","Gendan syntetisk reference","WAV understøttes ikke, eller signalet kan ikke måles.","Vælg WAV…","Syntetisk reference (standard)"],"no":["Valgfri WAV-referansefil","Samme utdrag opptil 3 s for A/B. Lokal 16-bits PCM, 1–2 kanaler, 0,5–30 s, opptil 8 MiB. Ingen avspilling, utgangsendring eller fillagring.","Gjenopprett syntetisk referanse","WAV støttes ikke, eller signalet kan ikke måles.","Velg WAV…","Syntetisk referanse (standard)"],"fi":["Valinnainen WAV-vertailutiedosto","Sama enintään 3 s näyte A/B:lle. Paikallinen 16-bittinen PCM, 1–2 kanavaa, 0,5–30 s, enintään 8 MiB. Ei toistoa, lähdön muutosta tai tiedoston tallennusta.","Palauta synteettinen vertailusignaali","WAV ei ole tuettu tai signaalia ei voi mitata.","Valitse WAV…","Synteettinen vertailusignaali (oletus)"],"cs":["Volitelný referenční soubor WAV","Stejný úsek do 3 s pro A/B. Místní PCM 16 bitů, 1–2 kanály, 0,5–30 s, do 8 MiB. Bez přehrávání, změny výstupu či uchování souboru.","Obnovit syntetickou referenci","Nepodporovaný WAV nebo neměřitelný signál.","Vybrat WAV…","Syntetická reference (výchozí)"],"sk":["Voliteľný referenčný súbor WAV","Rovnaký úsek do 3 s pre A/B. Miestne PCM 16 bitov, 1–2 kanály, 0,5–30 s, do 8 MiB. Bez prehrávania, zmeny výstupu či uloženia súboru.","Obnoviť syntetickú referenciu","Nepodporovaný WAV alebo nemerateľný signál.","Vybrať WAV…","Syntetická referencia (predvolená)"],"hu":["Opcionális WAV-referenciafájl","Azonos, legfeljebb 3 s részlet A/B-hez. Helyi 16 bites PCM, 1–2 csatorna, 0,5–30 s, legfeljebb 8 MiB. Nincs lejátszás, kimenetváltás vagy fájlmegőrzés.","Szintetikus referencia visszaállítása","Nem támogatott WAV vagy nem mérhető jel.","WAV kiválasztása…","Szintetikus referencia (alapértelmezett)"],"ro":["Fișier WAV de referință opțional","Același fragment de până la 3 s pentru A/B. PCM local de 16 biți, 1–2 canale, 0,5–30 s, până la 8 MiB. Fără redare, schimbare a ieșirii sau păstrarea fișierului.","Restabilește referința sintetică","WAV neacceptat sau semnal nemăsurabil.","Alege WAV…","Referință sintetică (implicită)"],"uk":["Необов’язковий еталонний WAV-файл","Однаковий фрагмент до 3 с для A/B. Локальний PCM 16 біт, 1–2 канали, 0,5–30 с, до 8 MiB. Без відтворення, зміни виходу чи збереження файлу.","Відновити синтетичний еталон","Непідтримуваний WAV або невимірюваний сигнал.","Вибрати WAV…","Синтетичний еталон (типово)"]};
const abTemporalStrings={"el":["Χρονική σύγκριση A/B","Αρχική στάθμη","Εξισωμένη στάθμη","Κορυφές δείγματος","RMS","Χρόνος","Μετρημένα παράθυρα του offline σήματος, μαζί με την ουρά εφέ. RMS χωρίς στάθμιση, όχι LUFS."],"en":["A/B time comparison","Original level","Matched level","Sample peaks","RMS","Time","Measured offline signal windows, including the effects tail. Unweighted RMS, not LUFS."],"fr":["Comparaison temporelle A/B","Niveau original","Niveau égalisé","Pics d’échantillons","RMS","Temps","Fenêtres du signal hors ligne mesuré, avec la fin des effets. RMS non pondéré, pas LUFS."],"de":["A/B-Zeitvergleich","Originalpegel","Angeglichener Pegel","Sample-Spitzen","RMS","Zeit","Gemessene Offline-Signalfenster einschließlich Effektnachlauf. Ungewichteter RMS, nicht LUFS."],"es":["Comparación temporal A/B","Nivel original","Nivel igualado","Picos de muestra","RMS","Tiempo","Ventanas medidas de señal sin conexión, incluida la cola de efectos. RMS sin ponderar, no LUFS."],"it":["Confronto temporale A/B","Livello originale","Livello abbinato","Picchi campione","RMS","Tempo","Finestre del segnale offline misurato, inclusa la coda degli effetti. RMS non ponderato, non LUFS."],"pt":["Comparação temporal A/B","Nível original","Nível igualado","Picos de amostra","RMS","Tempo","Janelas medidas do sinal offline, incluindo a cauda dos efeitos. RMS não ponderado, não LUFS."],"ru":["Временное сравнение A/B","Исходный уровень","Выровненный уровень","Пики отсчётов","RMS","Время","Измеренные окна автономного сигнала, включая хвост эффектов. RMS без взвешивания, не LUFS."],"tr":["A/B zaman karşılaştırması","Özgün seviye","Eşitlenmiş seviye","Örnek tepe değerleri","RMS","Zaman","Efekt kuyruğu dahil çevrimdışı ölçüm pencereleri. Ağırlıksız RMS, LUFS değil."],"pl":["Porównanie czasowe A/B","Poziom oryginalny","Poziom wyrównany","Szczyty próbek","RMS","Czas","Zmierzone okna sygnału offline wraz z ogonem efektów. RMS nieważony, nie LUFS."],"nl":["A/B-tijdvergelijking","Oorspronkelijk niveau","Gelijkgesteld niveau","Samplepieken","RMS","Tijd","Gemeten offline signaalvensters, inclusief effectstaart. Ongewogen RMS, geen LUFS."],"sv":["A/B-tidsjämförelse","Ursprunglig nivå","Matchad nivå","Sampeltoppar","RMS","Tid","Uppmätta offline-signalfönster inklusive effektsvansen. Oviktad RMS, inte LUFS."],"da":["A/B-tidssammenligning","Oprindeligt niveau","Matchet niveau","Sampletoppe","RMS","Tid","Målte offline-signalvinduer inklusive effekthalen. Uvægtet RMS, ikke LUFS."],"no":["A/B-tidssammenligning","Opprinnelig nivå","Matchet nivå","Sampletopper","RMS","Tid","Målte offline-signalvinduer, inkludert effekthalen. Uvektet RMS, ikke LUFS."],"fi":["A/B-aikavertailu","Alkuperäinen taso","Tasattu taso","Näytehuiput","RMS","Aika","Mitatut offline-signaali-ikkunat, myös efektin häntä. Painottamaton RMS, ei LUFS."],"cs":["Časové porovnání A/B","Původní úroveň","Vyrovnaná úroveň","Špičky vzorků","RMS","Čas","Změřená okna offline signálu včetně dozvuku efektů. Nevážené RMS, ne LUFS."],"sk":["Časové porovnanie A/B","Pôvodná úroveň","Vyrovnaná úroveň","Špičky vzoriek","RMS","Čas","Zmerané okná offline signálu vrátane dozvuku efektov. Nevážené RMS, nie LUFS."],"hu":["A/B időbeli összehasonlítás","Eredeti szint","Illesztett szint","Mintacsúcsok","RMS","Idő","Mért offline jelablakok az effektek lecsengésével együtt. Súlyozatlan RMS, nem LUFS."],"ro":["Comparație temporală A/B","Nivel original","Nivel egalizat","Vârfuri de eșantion","RMS","Timp","Ferestre măsurate ale semnalului offline, inclusiv coada efectelor. RMS neponderat, nu LUFS."],"uk":["Часове порівняння A/B","Початковий рівень","Вирівняний рівень","Піки відліків","RMS","Час","Виміряні вікна автономного сигналу, включно з хвостом ефектів. Незважений RMS, не LUFS."]};
function abTemporalUi(lang){const [title,original,matched,peak,rms,time,note]=abTemporalStrings[lang]||abTemporalStrings.en;return {title,original,matched,peak,rms,time,note};}
function abSourceUi(lang){const [title,note,reset,error,pick,synthetic]=abSourceStrings[lang]||abSourceStrings.en;return {title,note,reset,error,pick,synthetic};}
const photoProfileStrings={"el":["Χρωματικό προφίλ πηγής","Ενσωματωμένο ICC","Δηλωμένο sRGB (PNG)","Δεν εντοπίστηκε ενσωματωμένο προφίλ","Μη έγκυρο ή μη υποστηριζόμενο προφίλ","Άγνωστο ή μη ελεγμένο","Έλεγχος κεφαλίδας/μεταδεδομένων JPEG, PNG, WebP. Όχι πιστοποίηση μετατροπής, soft proof ή διατήρησης ICC στην εξαγωγή."],"en":["Source color profile","Embedded ICC","Declared sRGB (PNG)","No embedded profile detected","Invalid or unsupported profile","Unknown or not inspected","JPEG, PNG and WebP header/metadata inspection only. Not certification of conversion, soft proof or ICC preservation on export."],"fr":["Profil couleur source","ICC intégré","sRGB déclaré (PNG)","Aucun profil intégré détecté","Profil invalide ou non pris en charge","Inconnu ou non inspecté","Inspection des métadonnées JPEG, PNG, WebP. Ni conversion, épreuvage écran ni conservation ICC à l’export certifiés."],"de":["Quellfarbprofil","Eingebettetes ICC","Deklariertes sRGB (PNG)","Kein eingebettetes Profil erkannt","Ungültiges oder nicht unterstütztes Profil","Unbekannt oder ungeprüft","Nur JPEG-, PNG-, WebP-Metadatenprüfung. Keine zertifizierte Konvertierung, Softproof oder ICC-Erhaltung beim Export."],"es":["Perfil de color de origen","ICC incrustado","sRGB declarado (PNG)","Sin perfil incrustado detectado","Perfil inválido o no compatible","Desconocido o sin inspeccionar","Inspección de metadatos JPEG, PNG y WebP. No certifica conversión, prueba en pantalla ni conservación ICC."],"it":["Profilo colore sorgente","ICC incorporato","sRGB dichiarato (PNG)","Nessun profilo incorporato rilevato","Profilo non valido o non supportato","Sconosciuto o non esaminato","Solo metadati JPEG, PNG e WebP. Nessuna certificazione di conversione, soft proof o conservazione ICC."],"pt":["Perfil de cor da origem","ICC incorporado","sRGB declarado (PNG)","Nenhum perfil incorporado detetado","Perfil inválido ou não suportado","Desconhecido ou não inspecionado","Inspeção de metadados JPEG, PNG e WebP. Não certifica conversão, prova de cor ou preservação ICC."],"ru":["Цветовой профиль источника","Встроенный ICC","Объявленный sRGB (PNG)","Встроенный профиль не обнаружен","Недействительный или неподдерживаемый профиль","Неизвестно или не проверено","Только метаданные JPEG, PNG, WebP. Без сертификации преобразования, экранной пробы и сохранения ICC."],"tr":["Kaynak renk profili","Gömülü ICC","Bildirilen sRGB (PNG)","Gömülü profil bulunamadı","Geçersiz veya desteklenmeyen profil","Bilinmiyor veya incelenmedi","Yalnız JPEG, PNG ve WebP meta verisi. Dönüşüm, prova veya ICC koruma sertifikası değildir."],"pl":["Profil kolorów źródła","Osadzony ICC","Zadeklarowany sRGB (PNG)","Nie wykryto osadzonego profilu","Nieprawidłowy lub nieobsługiwany profil","Nieznany lub niesprawdzony","Tylko metadane JPEG, PNG, WebP. Bez certyfikacji konwersji, soft proof lub zachowania ICC."],"nl":["Bronkleurprofiel","Ingesloten ICC","Opgegeven sRGB (PNG)","Geen ingesloten profiel gevonden","Ongeldig of niet-ondersteund profiel","Onbekend of niet geïnspecteerd","Alleen JPEG-, PNG-, WebP-metagegevens. Geen gecertificeerde conversie, softproof of ICC-behoud."],"sv":["Källans färgprofil","Inbäddad ICC","Deklarerad sRGB (PNG)","Ingen inbäddad profil upptäckt","Ogiltig eller ej stödd profil","Okänd eller ej granskad","Endast JPEG-, PNG-, WebP-metadata. Ingen certifierad konvertering, softproof eller ICC-bevaring."],"da":["Kildens farveprofil","Indlejret ICC","Angivet sRGB (PNG)","Ingen indlejret profil fundet","Ugyldig eller ikke-understøttet profil","Ukendt eller ikke undersøgt","Kun JPEG-, PNG-, WebP-metadata. Ingen certificeret konvertering, softproof eller ICC-bevarelse."],"no":["Kildens fargeprofil","Innebygd ICC","Angitt sRGB (PNG)","Ingen innebygd profil funnet","Ugyldig eller ikke støttet profil","Ukjent eller ikke undersøkt","Bare JPEG-, PNG-, WebP-metadata. Ingen sertifisert konvertering, softproof eller ICC-bevaring."],"fi":["Lähteen väriprofiili","Upotettu ICC","Ilmoitettu sRGB (PNG)","Upotettua profiilia ei havaittu","Virheellinen tai ei-tuettu profiili","Tuntematon tai tarkastamaton","Vain JPEG-, PNG-, WebP-metatiedot. Ei sertifioitua muunnosta, vedostusta tai ICC-säilytystä."],"cs":["Barevný profil zdroje","Vložený ICC","Deklarované sRGB (PNG)","Vložený profil nebyl nalezen","Neplatný nebo nepodporovaný profil","Neznámý nebo nezkontrolovaný","Pouze metadata JPEG, PNG, WebP. Bez certifikace převodu, soft proof a zachování ICC."],"sk":["Farebný profil zdroja","Vložený ICC","Deklarované sRGB (PNG)","Vložený profil sa nenašiel","Neplatný alebo nepodporovaný profil","Neznámy alebo nekontrolovaný","Len metadáta JPEG, PNG, WebP. Bez certifikácie prevodu, soft proof a zachovania ICC."],"hu":["Forrás színprofilja","Beágyazott ICC","Deklarált sRGB (PNG)","Nem található beágyazott profil","Érvénytelen vagy nem támogatott profil","Ismeretlen vagy nem vizsgált","Csak JPEG-, PNG-, WebP-metaadatok. Nincs tanúsított konverzió, soft proof vagy ICC-megőrzés."],"ro":["Profil de culoare sursă","ICC încorporat","sRGB declarat (PNG)","Niciun profil încorporat detectat","Profil invalid sau neacceptat","Necunoscut sau neverificat","Doar metadate JPEG, PNG, WebP. Nu certifică conversia, soft proof sau păstrarea ICC."],"uk":["Колірний профіль джерела","Вбудований ICC","Заявлений sRGB (PNG)","Вбудований профіль не знайдено","Недійсний або непідтримуваний профіль","Невідомий або не перевірений","Лише метадані JPEG, PNG, WebP. Без сертифікації перетворення, екранної проби чи збереження ICC."]};
function photoProfileUi(lang){const [title,embedded,srgb,none,invalid,unknown,note]=photoProfileStrings[lang]||photoProfileStrings.en;return {title,embedded,srgb,none,invalid,unknown,note};}
function validPhotoProfile(p){
 if(!p||typeof p!=='object'||Array.isArray(p))return false;
 if(['srgb','none','invalid','unknown'].includes(p.status))return Object.keys(p).length===1;
 return p.status==='embedded'&&Object.keys(p).length===7&&typeof p.space==='string'&&/^[A-Za-z0-9 ]{2,4}$/.test(p.space)&&['XYZ','Lab'].includes(p.pcs)&&['scnr','mntr','prtr','link','spac','abst','nmcl'].includes(p.deviceClass)&&/^[24]\.[0-9]$/.test(p.version)&&Number.isSafeInteger(p.bytes)&&p.bytes>=132&&p.bytes<=1048576&&Number.isSafeInteger(p.tags)&&p.tags>=1&&p.tags<=4096;
}
const rgbProofStrings={"el":["Προεπισκόπηση gamut RGB","Επίλεξε τοπικό ICC/ICM","Προβολή","Εκκαθάριση","Ανενεργή","Εκτός gamut (ματζέντα)","Προσομοίωση","Μη υποστηριζόμενο RGB matrix προφίλ","Εκτός gamut","Μόνο RGB matrix προφίλ οθόνης, D50. Προεπισκόπηση των επεξεργασμένων sRGB pixel· όχι CMYK/LUT, προσομοίωση χαρτιού ή εξαγωγή."],"en":["RGB gamut preview","Choose local ICC/ICM","View","Clear","Off","Out of gamut (magenta)","Simulate","Unsupported RGB matrix profile","Out of gamut","D50 RGB matrix display profiles only. Preview of edited sRGB pixels; no CMYK/LUT, paper simulation or export."],"fr":["Aperçu du gamut RVB","Choisir ICC/ICM local","Vue","Effacer","Arrêt","Hors gamut (magenta)","Simuler","Profil matriciel RVB non pris en charge","Hors gamut","Profils écran RVB matriciels D50 uniquement. Aperçu des pixels sRGB modifiés ; ni CMJN/LUT, papier ni export."],"de":["RGB-Farbumfangsvorschau","Lokales ICC/ICM wählen","Ansicht","Löschen","Aus","Außerhalb Farbumfang (Magenta)","Simulieren","Nicht unterstütztes RGB-Matrixprofil","Außerhalb Farbumfang","Nur D50-RGB-Matrix-Monitorprofile. Vorschau bearbeiteter sRGB-Pixel; kein CMYK/LUT, Papier oder Export."],"es":["Vista de gama RGB","Elegir ICC/ICM local","Vista","Borrar","Desactivada","Fuera de gama (magenta)","Simular","Perfil matricial RGB no admitido","Fuera de gama","Solo perfiles de pantalla matriciales RGB D50. Vista de píxeles sRGB editados; sin CMYK/LUT, papel ni exportación."],"it":["Anteprima gamut RGB","Scegli ICC/ICM locale","Vista","Cancella","Disattiva","Fuori gamut (magenta)","Simula","Profilo matrice RGB non supportato","Fuori gamut","Solo profili monitor RGB a matrice D50. Anteprima pixel sRGB modificati; niente CMYK/LUT, carta o esportazione."],"pt":["Pré-visualização gama RGB","Escolher ICC/ICM local","Vista","Limpar","Desligado","Fora da gama (magenta)","Simular","Perfil matricial RGB não suportado","Fora da gama","Só perfis de ecrã RGB matriciais D50. Pré-visualização de píxeis sRGB editados; sem CMYK/LUT, papel ou exportação."],"ru":["Предпросмотр охвата RGB","Выбрать локальный ICC/ICM","Вид","Очистить","Выкл.","Вне охвата (пурпурный)","Имитация","Неподдерживаемый матричный профиль RGB","Вне охвата","Только матричные профили дисплеев RGB D50. Предпросмотр пикселей sRGB; без CMYK/LUT, бумаги и экспорта."],"tr":["RGB gamut önizleme","Yerel ICC/ICM seç","Görünüm","Temizle","Kapalı","Gamut dışı (macenta)","Benzet","Desteklenmeyen RGB matris profili","Gamut dışı","Yalnız D50 RGB matris ekran profilleri. Düzenlenmiş sRGB piksel önizlemesi; CMYK/LUT, kağıt veya dışa aktarım yok."],"pl":["Podgląd gamutu RGB","Wybierz lokalny ICC/ICM","Widok","Wyczyść","Wył.","Poza gamutem (magenta)","Symuluj","Nieobsługiwany profil macierzowy RGB","Poza gamutem","Tylko matrycowe profile ekranów RGB D50. Podgląd pikseli sRGB; bez CMYK/LUT, papieru i eksportu."],"nl":["RGB-gamutvoorbeeld","Kies lokale ICC/ICM","Weergave","Wissen","Uit","Buiten gamut (magenta)","Simuleren","Niet-ondersteund RGB-matrixprofiel","Buiten gamut","Alleen D50 RGB-matrixschermprofielen. Voorbeeld bewerkte sRGB-pixels; geen CMYK/LUT, papier of export."],"sv":["RGB-gamutförhandsvisning","Välj lokal ICC/ICM","Vy","Rensa","Av","Utanför gamut (magenta)","Simulera","RGB-matrisprofil stöds inte","Utanför gamut","Endast D50 RGB-matrisskärmprofiler. Förhandsvisning redigerade sRGB-pixlar; inte CMYK/LUT, papper eller export."],"da":["RGB-gamutforhåndsvisning","Vælg lokal ICC/ICM","Visning","Ryd","Fra","Uden for gamut (magenta)","Simulér","RGB-matrixprofil understøttes ikke","Uden for gamut","Kun D50 RGB-matrixskærmprofiler. Visning redigerede sRGB-pixels; ingen CMYK/LUT, papir eller eksport."],"no":["RGB-gamutforhåndsvisning","Velg lokal ICC/ICM","Visning","Tøm","Av","Utenfor gamut (magenta)","Simuler","RGB-matriseprofil støttes ikke","Utenfor gamut","Bare D50 RGB-matriseskjermprofiler. Visning redigerte sRGB-piksler; ingen CMYK/LUT, papir eller eksport."],"fi":["RGB-väriavaruuden esikatselu","Valitse paikallinen ICC/ICM","Näkymä","Tyhjennä","Pois","Väriavaruuden ulkopuolella (magenta)","Simuloi","RGB-matriisiprofiilia ei tueta","Väriavaruuden ulkopuolella","Vain D50 RGB-matriisinäyttöprofiilit. Muokattujen sRGB-pikselien esikatselu; ei CMYK/LUT, paperia tai vientiä."],"cs":["Náhled gamutu RGB","Vyberte místní ICC/ICM","Zobrazení","Vymazat","Vypnuto","Mimo gamut (purpurová)","Simulovat","Nepodporovaný maticový profil RGB","Mimo gamut","Pouze maticové profily displeje RGB D50. Náhled upravených sRGB pixelů; bez CMYK/LUT, papíru a exportu."],"sk":["Náhľad gamutu RGB","Vyberte miestne ICC/ICM","Zobrazenie","Vymazať","Vypnuté","Mimo gamut (purpurová)","Simulovať","Nepodporovaný maticový profil RGB","Mimo gamut","Len maticové profily displeja RGB D50. Náhľad upravených sRGB pixelov; bez CMYK/LUT, papiera a exportu."],"hu":["RGB színtartomány előnézet","Helyi ICC/ICM kiválasztása","Nézet","Törlés","Ki","Színtartományon kívül (bíbor)","Szimuláció","Nem támogatott RGB mátrixprofil","Színtartományon kívül","Csak D50 RGB mátrix kijelzőprofilok. Szerkesztett sRGB képpontok előnézete; nincs CMYK/LUT, papír vagy export."],"ro":["Previzualizare gamut RGB","Alege ICC/ICM local","Vizualizare","Șterge","Oprit","În afara gamutului (magenta)","Simulează","Profil matricial RGB neacceptat","În afara gamutului","Numai profiluri monitor RGB matriciale D50. Previzualizare pixeli sRGB editați; fără CMYK/LUT, hârtie sau export."],"uk":["Перегляд охоплення RGB","Вибрати локальний ICC/ICM","Вигляд","Очистити","Вимкнено","Поза охопленням (пурпуровий)","Імітувати","Непідтримуваний матричний профіль RGB","Поза охопленням","Лише матричні профілі дисплея RGB D50. Перегляд змінених пікселів sRGB; без CMYK/LUT, паперу та експорту."]};
function rgbProofUi(lang){const [title,pick,mode,clear,off,warning,simulate,invalid,outside,note]=rgbProofStrings[lang]||rgbProofStrings.en;return {title,pick,mode,clear,off,warning,simulate,invalid,outside,note};}
const creativeRecipeIds=Object.freeze(["goldenHour","blueHour","productClean","matteFilm","nightRecovery","botanicalColor","editorial","filmstrip","portfolioContact","geometricGallery","screenDetail","lowBandwidth","interlaced25","silentReview"]);
const creativeRecipeLabelKeys=Object.freeze(["goldenHour","blueHour","productClean","matteFilm","nightRecovery","botanicalColor","editorial","filmstrip","portfolioContact","geometricGallery","screenDetail","lowBandwidth","interlaced25","silentReview","lookPreview","originalColor","selectedLook","lookNote"]);
const creativeRecipeStrings={"el":["Χρυσή ώρα","Μπλε ώρα","Καθαρή φωτογραφία προϊόντος","Ματ κινηματογραφικό φιλμ","Ανάκτηση νυχτερινής λήψης","Βοτανικά χρώματα","Editorial σελίδα","Λωρίδα φιλμ","Φύλλο επαφών portfolio","Γεωμετρική συλλογή","Λεπτομέρεια οθόνης","Χαμηλό εύρος ζώνης","Αποπλέξη 25 fps","Σιωπηλή προεπισκόπηση","Προεπισκόπηση φίλτρου","Αρχικό χρώμα","Επιλεγμένο φίλτρο","Χρωματική προεπισκόπηση μόνο — χωρίς μεταβολή των επεξεργασιών."],"en":["Golden Hour","Blue Hour","Clean Product","Matte Film","Night Recovery","Botanical Color","Editorial Page","Filmstrip","Portfolio Contact Sheet","Geometric Gallery","Screen Detail","Low Bandwidth","Deinterlace 25 fps","Silent Review","Look preview","Original color","Selected look","Color preview only — does not change edits."],"fr":["Heure dorée","Heure bleue","Produit net","Film mat","Récupération nocturne","Couleurs botaniques","Page éditoriale","Bande de film","Planche-contact portfolio","Galerie géométrique","Détails écran","Faible débit","Désentrelacement 25 i/s","Révision silencieuse","Aperçu du filtre","Couleurs originales","Filtre choisi","Aperçu couleur uniquement — sans modifier les réglages."],"de":["Goldene Stunde","Blaue Stunde","Klares Produktfoto","Matter Film","Nachtaufhellung","Botanische Farben","Editorial-Seite","Filmstreifen","Portfolio-Kontaktbogen","Geometrische Galerie","Bildschirmdetails","Geringe Bandbreite","Deinterlacing 25 fps","Stumme Vorschau","Filtervorschau","Originalfarben","Gewählter Filter","Nur Farbvorschau — keine Änderung der Bearbeitung."],"es":["Hora dorada","Hora azul","Producto limpio","Película mate","Recuperación nocturna","Color botánico","Página editorial","Tira de película","Hoja de contactos","Galería geométrica","Detalle de pantalla","Ancho de banda bajo","Desentrelazar 25 fps","Revisión sin audio","Vista del filtro","Color original","Filtro elegido","Solo vista de color — no cambia la edición."],"it":["Ora dorata","Ora blu","Prodotto nitido","Pellicola opaca","Recupero notturno","Colore botanico","Pagina editoriale","Striscia di pellicola","Provini portfolio","Galleria geometrica","Dettaglio schermo","Banda ridotta","Deinterlacciamento 25 fps","Revisione muta","Anteprima filtro","Colore originale","Filtro scelto","Solo anteprima colore — nessuna modifica."],"pt":["Hora dourada","Hora azul","Produto nítido","Filme mate","Recuperação noturna","Cor botânica","Página editorial","Tira de filme","Folha de contactos","Galeria geométrica","Detalhe do ecrã","Baixa largura de banda","Desentrelaçar 25 fps","Revisão sem som","Pré-visualização do filtro","Cor original","Filtro escolhido","Só pré-visualização de cor — não altera edições."],"ru":["Золотой час","Синий час","Чистый предметный кадр","Матовая плёнка","Ночное восстановление","Ботанические цвета","Редакционная страница","Кинолента","Контактный лист портфолио","Геометрическая галерея","Детали экрана","Низкая скорость передачи","Деинтерлейсинг 25 кадр/с","Просмотр без звука","Предпросмотр фильтра","Исходный цвет","Выбранный фильтр","Только предпросмотр цвета — правки не меняются."],"tr":["Altın saat","Mavi saat","Temiz ürün fotoğrafı","Mat film","Gece kurtarma","Botanik renkler","Editoryal sayfa","Film şeridi","Portfolyo kontak sayfası","Geometrik galeri","Ekran ayrıntısı","Düşük bant genişliği","25 fps tarama düzeltme","Sessiz inceleme","Filtre önizleme","Orijinal renk","Seçili filtre","Yalnız renk önizlemesi — düzenlemeleri değiştirmez."],"pl":["Złota godzina","Błękitna godzina","Czyste zdjęcie produktu","Matowy film","Odzyskiwanie nocne","Kolory botaniczne","Strona redakcyjna","Taśma filmowa","Stykówka portfolio","Galeria geometryczna","Szczegóły ekranu","Niska przepustowość","Usuwanie przeplotu 25 fps","Podgląd bez dźwięku","Podgląd filtra","Kolor oryginalny","Wybrany filtr","Tylko podgląd koloru — bez zmiany edycji."],"nl":["Gouden uur","Blauwe uur","Helder productbeeld","Matte film","Nachtherstel","Botanische kleuren","Redactionele pagina","Filmstrook","Portfolio-contactblad","Geometrische galerie","Schermdetail","Lage bandbreedte","De-interlace 25 fps","Stille review","Filtervoorbeeld","Oorspronkelijke kleur","Gekozen filter","Alleen kleurvoorbeeld — bewerkingen blijven intact."],"sv":["Gyllene timmen","Blå timmen","Ren produktbild","Matt film","Nattåterställning","Botaniska färger","Redaktionell sida","Filmremsa","Kontaktkarta för portfolio","Geometriskt galleri","Skärmdetaljer","Låg bandbredd","Avflätning 25 fps","Tyst granskning","Filterförhandsvisning","Originalfärg","Valt filter","Endast färgförhandsvisning — inga ändringar."],"da":["Gylden time","Blå time","Rent produktfoto","Mat film","Natgendannelse","Botaniske farver","Redaktionel side","Filmstrimmel","Kontaktark til portfolio","Geometrisk galleri","Skærmdetaljer","Lav båndbredde","Deinterlacing 25 fps","Lydløs gennemgang","Filtervisning","Original farve","Valgt filter","Kun farvevisning — ingen ændringer."],"no":["Gyllen time","Blå time","Rent produktfoto","Matt film","Nattgjenoppretting","Botaniske farger","Redaksjonell side","Filmstripe","Kontaktark for portefølje","Geometrisk galleri","Skjermdetaljer","Lav båndbredde","Avfletting 25 fps","Stille gjennomgang","Filtervisning","Originalfarge","Valgt filter","Kun fargeforhåndsvisning — ingen endring."],"fi":["Kultainen tunti","Sininen tunti","Selkeä tuotekuva","Matta filmi","Yökuvan palautus","Kasvivärit","Toimituksellinen sivu","Filminauha","Portfolion vedosarkki","Geometrinen galleria","Näytön yksityiskohdat","Pieni kaistanleveys","Lomituksen poisto 25 fps","Äänetön katselu","Suotimen esikatselu","Alkuperäinen väri","Valittu suodin","Vain väriesikatselu — muokkaukset säilyvät."],"cs":["Zlatá hodina","Modrá hodina","Čistá produktová fotografie","Matný film","Obnova nočního snímku","Botanické barvy","Redakční stránka","Filmový pás","Kontaktní list portfolia","Geometrická galerie","Detail obrazovky","Nízká šířka pásma","Odstranění prokládání 25 fps","Náhled bez zvuku","Náhled filtru","Původní barva","Vybraný filtr","Pouze náhled barev — úpravy se nemění."],"sk":["Zlatá hodina","Modrá hodina","Čistá produktová fotografia","Matný film","Obnova nočnej snímky","Botanické farby","Redakčná strana","Filmový pás","Kontaktný hárok portfólia","Geometrická galéria","Detail obrazovky","Nízka šírka pásma","Odstránenie prekladania 25 fps","Náhľad bez zvuku","Náhľad filtra","Pôvodná farba","Vybraný filter","Iba náhľad farieb — úpravy sa nemenia."],"hu":["Aranyóra","Kék óra","Tiszta termékfotó","Matt film","Éjszakai helyreállítás","Botanikai színek","Szerkesztőségi oldal","Filmszalag","Portfólió kontaktlap","Geometrikus galéria","Képernyőrészletek","Kis sávszélesség","Váltottsorosság-mentesítés 25 fps","Néma ellenőrzés","Szűrő előnézete","Eredeti szín","Kiválasztott szűrő","Csak színelőnézet — a szerkesztés változatlan."],"ro":["Ora aurie","Ora albastră","Produs clar","Film mat","Recuperare nocturnă","Culori botanice","Pagină editorială","Bandă de film","Foaie de contact portofoliu","Galerie geometrică","Detaliu ecran","Lățime de bandă redusă","Dezintercalare 25 fps","Revizuire fără sunet","Previzualizare filtru","Culoare originală","Filtru ales","Doar previzualizare cromatică — fără schimbarea editărilor."],"uk":["Золота година","Синя година","Чисте фото товару","Матова плівка","Відновлення нічного кадру","Ботанічні кольори","Редакційна сторінка","Кінострічка","Контактний аркуш портфоліо","Геометрична галерея","Деталі екрана","Низька пропускна здатність","Деінтерлейсинг 25 кадр/с","Перегляд без звуку","Перегляд фільтра","Початковий колір","Вибраний фільтр","Лише перегляд кольорів — без зміни редагувань."]};
function creativeRecipeLabel(id,lang){const i=creativeRecipeLabelKeys.indexOf(id);return i<0?null:(creativeRecipeStrings[lang]||creativeRecipeStrings.en)[i];}
const api={creativeRecipeIds,creativeRecipeLabel,rgbProofUi,photoProfileUi,validPhotoProfile,abAttenuationPlan,abReferenceUi,abSourceUi,abTemporalUi,outputProfileCandidates,validOutputProfiles,storeOutputProfile,deviceProfileUi,attachStereoMeter,interSampleEstimate,stereoMeterUi,createObservedPeakHold,observedPeakUi,contactSheetUi,timelineUi,catalogUi,catalogBrowseUi,catalogCollectionUi,catalogFolders,catalogMusicUi,metadataCacheUi,createCatalogMusicSync,validCatalogSnapshot,catalogPage,virtualCopyUi,printerUi,queuePauseUi,playlistDockUi,validPlaylistDock,playlistDockKey,playlistDockWidthKey,validPlaylistDockWidth,collagePrintUi,subtitleDraftUi,trackEditorUi,trackEditorEligible,enhancerResetUi,enhancerResetPlan,categoryLabel,homeUi,homeMediaModel,glassUi,visualTreatmentState,layoutUi,validLayout,layoutHeightKey,layoutContextKey,validLayoutHeight,defaultLayoutHeight,conversionCenterUi,photoGalleryUi,subtitleCenterUi,videoToolsUi,videoControlSignature,validVideoControlChange,enhancerViewUi,enhancerUi,captureEffects,sampleMeter,albumUi,albumIdentity,albumCards,libraryUi,musicFolder,defaultWorkspace,validWorkspace,selectWorkspace,workspaceLinks,finderId,defaultFinderPreferences,validFinderPreferences,changeFinderPreferences,filterFinderResults,finderUi,onAccent,bindMediaRange,MAX_MUSIC_VIEWS,MAX_MUSIC_RULES,musicRuleFields,validMusicRuleSet,musicViewRuleSet,musicViewNeedsDuplicates,musicRuleUi,validMusicViews,replaceMusicView,musicViewEditLabel,musicViewMatcher,musicViewMatches,createMediaIdentity,mediaOwner,musicPathKey,duplicateMusicPaths,trackMatches,musicGroups,musicGroupKey,list,rankedList,highlightParts,tabs,ui,shortcutAllowed,mediaShortcutIntent,mediaShortcutKey,mediaShortcutActions,mediaShortcutChoices,defaultMediaShortcuts,validMediaShortcuts,mediaShortcutsKey,updateMediaShortcut,mediaShortcutUi,loudnessEligibility,retainImage,createSerialQueue,setIfChanged};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.OpsisFeatureGuide=api;
})(typeof window!=='undefined'?window:globalThis);
