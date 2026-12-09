# Εκκρεμότητες της 3.0.0 και μετά — πραγματική κατάσταση (29/11/2026)

Πηγή: ενότητα 4 της παράδοσης RC1. «Έγινε» σημαίνει κώδικας και αυτόματο test σε αυτόν τον κλάδο, όχι δοκιμή σε πραγματικό υλικό. Το πλήρες σχέδιο μένει στο `MEDIA-SUITE-3.0-MASTER-ROADMAP-EL.md`.

## Έγιναν
- Δεύτερος υπότιτλος στο πάνω μέρος της εικόνας (ενσωματωμένος player).
- Φωτογραφία: υδατογράφημα κειμένου, μαζική εξαγωγή, εκτύπωση, απόχρωση/HSL και καμπύλη τριών σημείων.
- Σάρωση ιχνών και στα εγκατεστημένα αρχεία του installer (CI).
- Η αναπαραγωγή θυμάται τη θέση μετά το κλείσιμο: το τελευταίο μουσικό κομμάτι επιστρέφει σε παύση· ηχογραφήσεις από 10 λεπτά κρατούν θέση ανά αρχείο.
- Συλλογές ιστορικού (πρόσφατα, συχνά, δεν έχουν παιχτεί).
- Αναίρεση τελευταίας αλλαγής tags ή εξωφύλλου (μόνο στην τρέχουσα συνεδρία).
- Tags σε WMA, μόνο όσα λείπουν (χωρίς εξώφυλλο).
- Εξαγωγή λίστας μουσικής σε M3U8· προβολή ενσωματωμένων στίχων.
- True peak (dBTP) δίπλα στην ένταση LUFS.
- Ευθυγράμμιση φωτογραφίας ±15°.
- Υψηλή αντίθεση των Windows.

- Διόρθωση: το εκτελέσιμο των CI builds έχει πλέον το εικονίδιο και το όνομα της εφαρμογής.

Σημείωση δοκιμών: αν το παράθυρο του selftest καλύπτεται από άλλο, τα tests φωτογραφίας αποτυγχάνουν (η προεπισκόπηση σταματά). Με `--disable-features=CalculateNativeWinOcclusion` πέρασαν 194/194 δύο φορές.

## Ανοιχτά, γίνονται με κώδικα
- Branding: επαναφέρθηκε το αυθεντικό μπλε εικονίδιο play με δύο ηχητικά κύματα από 230164db. Εκκρεμεί νέα παραγωγή του intro/poster από το OPSIS και ανανέωση πραγματικών screenshots/demo με νέο build. Παλαιά snapshots μένουν ιστορικά, όχι ως αποδεικτικά νέας εμφάνισης.
- Μουσική: ευρύτερες διατάξεις του writer (μη τελικό ID3 σε WAV, M4A με moov στην αρχή), επεξεργασία υπαρχόντων tags με προεπισκόπηση. Αποθηκευμένα φίλτρα και τελικό ID3 WAV: νέος κώδικας R10, πιστοποίηση εκκρεμεί.
- Βίντεο: ακρίβεια καρέ, ισοτιμία native και Chromium, πληροφορίες ταινίας/σειράς με συγκατάθεση.
- Υπότιτλοι: bitmap (PGS/VobSub: αναγνωρίζονται, δεν αποδίδονται ούτε εξάγονται), RAR5 ισοτιμία. Δεύτερος υπότιτλος υπάρχει μόνο στον ενσωματωμένο player, με τον χρονισμό του αρχείου.
- Φωτογραφία: καμπύλες ελεύθερης μορφής (υπάρχουν τρία σημεία).
- DSP: 15/31 ζώνες ή παραμετρικός, de-esser, gate, προφίλ συσκευών.
- Επιφάνεια εργασίας: σύγκριση λειτουργία προς λειτουργία των κλάδων του βοηθού Windows (OV-01, OV-02).
- Μεταφράσεις: το περιβάλλον της εφαρμογής (καρτέλες, μηνύματα, διαγνωστικά video player/FxSound/DSP/LUFS, splash) είναι στις 20 γλώσσες (αυτόματη μετάφραση, χωρίς έλεγχο από φυσικούς ομιλητές). Οι κωδικοί σφαλμάτων των engines εμφανίζονται όπως έρχονται. Μένουν μόνο ελληνικά/αγγλικά: οι τίτλοι και περιγραφές της εύρεσης λειτουργιών (feature-guide.js) και το κείμενο του παραθύρου βοήθειας (help.html, ελληνικά).
- Απόδειξη ανά control (`RC1-CONTROL-AUDIT.csv`).

## Έλεγχος εμφάνισης (5/12/2026, κλάδος A3, Electron 45.5.0)
Αυτόματη επίσκεψη όλων των καρτελών σε ελληνικά και γερμανικά, σε 1180×760 και 1920×1040, με κλειστές και ανοιχτές ενότητες, χωρίς φορτωμένα αρχεία.

Διορθώθηκαν: αόρατοι τίτλοι στις προεπιλογές ήχου (αντίθεση 1,1:1)· 24 χειριστήρια χωρίς προσβάσιμο όνομα και διακόπτες χωρίς δηλωμένη κατάσταση· 15 κείμενα υποτίτλων και περικοπής που υπήρχαν μόνο στα αγγλικά.

### Επανασχεδίαση διάταξης (6/12/2026)
Κανόνας: κάθε μεγάλη ομάδα ρυθμίσεων δείχνει μία κατηγορία τη φορά (καρτέλες, `renderer/sections.js`), με πλαίσιο ανά είδος και στοίχιση σε πλέγμα. Τα χειριστήρια μένουν στο έγγραφο με τα ίδια id· η αναζήτηση λειτουργιών ανοίγει τη σωστή κατηγορία και η επιλογή θυμάται (`waveframe.section.*`).

Ορατά χειριστήρια σε 1180×760, με όλες τις αναδιπλούμενες ενότητες ανοιχτές, στην προεπιλεγμένη κατηγορία:

| Καρτέλα | Πριν | Μετά |
|---|---|---|
| Βίντεο | 112 | 61 |
| Φωτογραφίες | 276 | 98 |
| Μετατροπή | 86 | 35 |
| Ρυθμίσεις | 91 | 39 |
| Ενισχυτής ήχου | 61 | 32 |

Διορθώθηκαν επίσης: τίτλος και εικονίδιο της μπάρας στην προβολή βίντεο· διπλά κουμπιά πλήρους οθόνης· πεδία και λίστες χωρίς το θέμα· συγχρονισμός υποτίτλων χωρισμένος σε πέντε μεθόδους· ίδια ονόματα σε διακόπτη και χρώμα στην τυπογραφία του κολάζ· λάθος τίτλος πλαισίου στη μετατροπή ήχου.

Έλεγχοι: unit 529/531 (2 παραλείπονται), selftest 464/464 σε Electron 45.5.0, οπτικός έλεγχος με στιγμιότυπα στα ελληνικά.

Ελεύθερη καμπύλη τόνων (κλάδος feat/free-curve-ui): έως 16 σημεία, σύρσιμο, πληκτρολόγιο, πεδία Είσοδος/Έξοδος, αναίρεση/επανάληψη, αποθήκευση σε συνταγή· δοκιμασμένη σε πραγματικά pixel με selftest. Δεν υπάρχει RAW/ICC, ούτε καμπύλες ανά κανάλι.

Ανοιχτά (παρατήρηση από στιγμιότυπα, όχι δοκιμή με χρήστες):
- Η οθόνη αναπαραγωγής μένει με περίπου 51 χειριστήρια.
- Σε πλάτος κάτω από 1300 pixel το κολάζ θέλει κύλιση από την προεπισκόπηση προς τις ρυθμίσεις· στο βίντεο οι ρυθμίσεις είναι κάτω από την εικόνα.
- Οι ομάδες ρυθμιστικών της φωτογραφίας ανοίγουν μία τη φορά· η στήλη μένει μακριά όταν ανοίξει η ομάδα «Χρώμα».
- Η οπτικοποίηση του φόντου φαίνεται ακόμη γύρω από τα πλαίσια (επιλογή του φόντου από τον χρήστη)· τα κουμπιά λίστας έχουν πλέον συμπαγές φόντο.
- Δεν έγινε δοκιμή με πραγματικούς χρήστες, ούτε οπτικός έλεγχος με το μάτι στις άλλες 19 γλώσσες (ο αυτόματος έλεγχος και των 20 γλωσσών δεν βρήκε κομμένα κείμενα, χειριστήρια εκτός οθόνης ή χωρίς όνομα).

Απόδειξη αποτελέσματος ανά χειριστήριο: το `RC1-CONTROL-AUDIT.csv` έχει 515 γραμμές, όλες σε `REQUIRES_CONTROL_LEVEL_EVIDENCE`. Από τα 501 σταθερά χειριστήρια με id στο index.html, ο κώδικας του selftest αναφέρει τα 162· τα 339 δεν αναφέρονται πουθενά. Η αναφορά δεν αποτελεί από μόνη της απόδειξη σωστού αποτελέσματος.

## Χρειάζονται τον ιδιοκτήτη
- Πραγματικός ήχος, GPU, οθόνες, Windows 10, δεύτερο VM, soak 8 ωρών.
- Κλειδιά OpenSubtitles, SubDL, AcoustID, λογαριασμοί OAuth (καταχωρούνται από τον ίδιο στην εφαρμογή).
- Πιστοποιητικό υπογραφής ή απόφαση για μη υπογεγραμμένο installer.

## P9 — αξιολόγηση (πρόταση, εκκρεμεί απόφαση)
| Θέμα | Τι χρειάζεται | Πρόταση |
|---|---|---|
| Casting / DLNA | ανακάλυψη στο τοπικό δίκτυο, διακομιστής αρχείων, δοκιμή σε συσκευές | μετά την 3.x, με ρητή ενεργοποίηση |
| DSP/APO σε όλο το σύστημα | υπογεγραμμένος οδηγός ήχου | αποκλείεται χωρίς πιστοποιητικό· μένει η εξαγωγή σε Equalizer APO |
| VST3 | native host, άδειες SDK, απομόνωση προσθέτων | ξεχωριστό έργο |
| RAW / προχωρημένη φωτογραφία | αποκωδικοποιητής RAW, έλεγχος άδειας | μελέτη βιβλιοθηκών πρώτα |
| HDR | έξοδος 10-bit και πραγματική οθόνη HDR | χρειάζεται υλικό |
| Κυματομορφή / φασματογράφημα / ABX | μόνο κώδικας renderer | εφικτό, επόμενο υποψήφιο |
| OCR / STT | μοντέλα εκατοντάδων MB ή υπηρεσία νέφους | μόνο προαιρετική λήψη με συγκατάθεση |
| x86 / ARM64 | builds όλων των native μερών, συσκευή ARM | ARM64 μόνο αν υπάρχει συσκευή· x86 όχι |
| Οπτικοί δίσκοι χωρίς προστασία | οδηγός και φυσική μονάδα | χαμηλή προτεραιότητα |
| Απομονωμένο SDK, διαλειτουργικότητα βιβλιοθήκης | ορισμός συμβολαίου | μετά την απόφαση για plugins |


### R9 — Branding, playback gesture and history follow-up (29/11/2026)
- Actual general CI failure on b39892a (46291295893, job 141435276856): approved SVG SHA-256 changes solely from LF to CRLF on Windows (actual 5286ae86... matches exact CRLF transformation of 74ec5933...). Added narrow .gitattributes to pin LF for both product SVG variants and protect binary media from text normalization. Hash assertions remain strict. Purple in-app and blue external geometry unchanged. New verification pending.
- Flyout: seek/volume gestures capture the item identity at start and reject late events after item switch, including same-title tracks; cancellation/blur invalidates captured gesture; close clears cached progress and prevents sending to destroyed owner contents. Added VM renderer event regression; physical input acceptance remains open. OS media session avoids JSON serialization of full artwork during transport updates.
- Recent music collection excludes future timestamps and invalid clock values; inclusive 30-day boundary verified by regression. Existing history collection, WMA, undo, lyrics, straighten, true peak, high contrast and M3U8 are preserved.
- Intro R6 bytes and poster verified and delivered as local integration ZIP, still not transferred to GitHub. Existing R5 test remains strict; no fake binary replacement. Remaining full scope in master and PENDING-3.1, all open acceptance gates unchanged.

### R10 — GIGA PASS (29/11/2026)
- WAV completion: extend a single conventional terminal ID3v2.3/v2.4 chunk (including one written by Media Suite), preserve all preceding RIFF chunks and existing frames/cover, verify new metadata, keep original backup, reject nonterminal/duplicate/malformed ID3. Real WAV fixture now exercises repeated writes, skip and rejection. Broader WAV layout and faststart M4A remain open.
- Saved music views: 24 named bounded rules over search, artist/album/genre/history and duplicate-path filter; dynamic matching, no playlist reordering, no filesystem grants, explicit save/delete, backup/reload validation and guard, feature finder, pure tests and renderer functional assertions. History write/clear respects restored backup lock. Translation beyond existing bilingual convention and independent per-control evidence remain open.
- Intro R6 local replacement package is ready but binary transfer remains blocked; no hash test weakened. All 16 roadmap groups and hardware/live-provider gates remain open. R9 CI was still running when this pass started. New exact-SHA certification pending.

### R10.1 — Photo colour and tonal curves
- Global hue rotation ±180° preserving HSL lightness/saturation at that stage and exact alpha; three bounded monotone tonal curve points (shadow, midpoint, highlight). Uses existing shared preview/export worker pipeline, existing undo/redo/reset/look and no extra service. All four labels in 20 locales; pure pixel/monotonicity fixtures plus actual renderer slider/undo and export worker checks. Advanced per-colour HSL, free-form curves, text/watermark, batch and print remain open. No claims of Windows CI success until exact SHA evidence.

### R10.2 — M4A and saved-view localisation
- Conventional nonfragmented early-moov M4A now supports missing-tag completion: replace original moov extent with same-size free atom, append modified moov, keep all media offsets unchanged, preserve backup. Deliberate trade-off: output becomes moov-last (not fast-start); fragmented, duplicate moov, oversized prefix and ambiguous layouts remain rejected. Real FFmpeg fixture checks decoded PCM equality, mdat offset and bytes, backup, repeat write, skipped existing tags and duplicate refusal. New Windows evidence pending.
- Saved music view controls and dialogs translated into all 20 locales, same persisted rule engine; added translation check. Other older bilingual controls remain open. R10.1 had 8/11 successful and three running when pass started. Intro R6 binary still not transferred. All 16 groups remain open where not proven.

### R10.3 — Selective HSL and actual saved-view controls
- Six colour ranges (red/yellow/green/cyan/blue/magenta), independent hue/saturation/lightness (18 parameters, three shared sliders and a range selector). Smooth neighbouring hue weights, grayscale and alpha preserved; stage after global colour/hue. No extra engine or permanent worker. Existing preview/export, undo/redo/reset/look use shared parameters. Labels in 20 locales, guide destination, pure pixel/continuity tests and actual preview/worker assertions. Free-form tone curves, text/watermark, batch and print remain open.
- Saved music view acceptance now clicks actual save/delete buttons and modal confirm/cancel; verifies persistence, filtering, playlist order and no deletion of tracks. R10.1 General CI 46293207238: 417/417 tests PASS, actual saved view filtering and hue/curve/undo/export PASS; 9/11 workflow PASS, installer/soak still running when checked. New SHA tests pending.

### Collage Studio — session 1/5 (2026-12-05)
- See [COLLAGE-STUDIO-5-PASSES.md](COLLAGE-STUDIO-5-PASSES.md) for user-requested scope and independent acceptance. Initial local grid UI implemented; full collage acceptance remains open. Existing roadmap and prior work retained.

### Collage Studio — session 2/5
- Seven layouts, nine ratios, configurable spacing, background, rounded corners, fit and automatic committed-control preview refresh. Stale gallery selection blocks save. Fixed staggered columns rather than source-adaptive masonry. Real renderer regression added; security audit remains blocking (see collage roadmap). No previous requirements removed.

### Collage Studio — session 3/5
- Independent per-cell zoom and pan, swapping by drag or buttons, approved Gallery replacement, bounded cell undo/redo, cancel and tab-hide abort. Existing editor and file grants retained. Security audit gate unresolved; no release.

### Collage Studio — session 4/5
- High-resolution original-source export to PNG/JPEG/WebP/PDF, title and cell captions, colored frames, validated project save/load with existing Gallery grants only. P0 reviewed lock integrated, full gates pending. No scope removed.

### Collage Studio — session 5/5
- CSP inline-style failure fixed, 20 locales, responsive Opsis UI styling, help and feature guide, production encoder actual 4096 PNG/JPEG/WebP/PDF regressions. Final exact-SHA certification pending. 11 moderate npm findings remain documented; P0 high gate passed in previous session. No prior requirements removed.

### Collage Advanced A1
- Shapes, rotation, individual colors, themed backgrounds, two text layers with independent styling, paper preview and native print. New exact-head CI and printer acceptance pending; freeform layers and further advanced features tracked in collage roadmap.

### Collage Advanced A2
- Templates, Gallery photo background, extra text layers, individual photo effects and shadows, pointer manipulation and global scene history. Exact-head tests pending.

### Collage Advanced A3
- A2 certification all three gates PASS (524/524); A3 precise hit testing, keyboard, gallery source invalidation, UI/accessibility, font and paper tests. Integrated candidate must pass same-head CI; physical print acceptance and moderate build-tool advisory resolution remain outstanding.
