# Changelog

## 3.1.1
- Fixed: updating from inside the app never worked. The download limit was smaller than the installer (reported as a checksum error), and the step that runs the installer after the app closes did not start.
- The custom sleep timer button sits next to Music list and tags instead of alone below it.

## 3.1.0
- Setup: explicit repair of the same version, including a damaged program package.
- Photos: before/after preview by holding the button, with keyboard support.
- Video: Stop and Pause cancel a playback that is still starting; snapshots belong to the video that is playing.
- The window title and welcome screen use the blue application icon.
- Collage: photo toolbar with thumbnails under the preview; add or replace photos from disk without losing the work.
- Collage: resize and rotate with handles, drag the lines between photos, mouse-wheel zoom, move-inside-frame and swap modes.
- Collage: automatic arrangement by creation date (default), least cropping, colour, similarity or lightness.
- Collage: shuffle, scattered layout, stickers, background blur, three more effects and five more aspect ratios.
- Taskbar button menu: entries are grouped under Music, Video and Photos headings (a plain list when Windows recent items are turned off).
- Video conversion: a quality check task writes a CSV report of black and frozen passages, silences, levels and decoding errors, without changing the file.
- Optional audio noise reduction when audio is re-encoded in the video converter.
- Full screen is available from both players: a button on the picture and one in the shared transport, for video and for the music visualization. The video picture leaves room for the controls at the default window size.
- Fixed: reopening the app while it sat in the notification area could leave a frozen picture.
- Fixed: the mini player entered from a maximized or full-screen window kept the wrong size.
- Notification area and taskbar button menus: open music, video or photo, playback controls and the main sections.
- Settings: choose where the window goes when minimized (taskbar or notification area).
- Taskbar player: drag it within the free taskbar space and dock it beside Start/Search, the app icons or the notification area; the place is remembered.
- Fixed: the taskbar player grip ignored clicks until the pointer had passed over another part of the player.

## 3.0.0
- Player inside the Windows taskbar (on by default, switch under Settings → System): title and previous, play/pause and next, placed in free space between Start/Search and the notification area; a click on the title brings the window forward. Ported from the unreleased 2.4.2 preview branch.
- A video opened from Windows no longer asks for consent a second time; the Help guide shows English instead of Greek for other languages.
- Restore the owner-approved blue play/sound-arcs application icon from 230164db (exact original SVG, PNG, ICO and wizard art). Use identical geometry in the title bar, welcome and family showcase with the legacy indigo/violet gradient; preserve the executable branding fix. Existing R5 introduction video/poster need replacement by OPSIS; do not claim regenerated media.
- Setup offers the Media Suite introduction (Spectrum V2 Footer R5, 15 s) as an optional, skippable step after installing: Esc, skip, mute, reduced-motion still, 22 s limit, no network, never in silent installs. The video is played unchanged; its captions are Greek in every installer language.
- Fix: candidate and 3.0.0 CI builds produced an executable with the default Electron icon, name and version; the installer test now checks the product name.
- WMA tags: missing title, artist, album, genre, year, composer, writer and album artist are added with a backup; protected, signed or unusual files are refused (no WMA cover writing).
- Music playlist: export to a new M3U8 file; view lyrics embedded in the current file.
- Loudness info also shows the true peak (dBTP, 4x oversampling, on the decoded 44.1 kHz signal).
- Photos: straighten slider (-15 to +15 degrees) with automatic trim, in preview and export.
- Windows high contrast: control borders and selected states stay visible.
- Undo tag change: the last tag or cover write of the session returns from its backup, only while the file and the backup are unchanged; backups are kept. Unit tests including a byte-for-byte real MP3 round trip.
- Playlist history collections: recent (30 days), most played (3+), never played; a listen counts after ten seconds or half of a short track; stored only on this computer, included in the settings backup, cleared with one button. Unit tests and two real renderer checks.
- First 3.0 release: music library and tag tools, video, subtitle and native playback work, photo tools, online metadata previews, the local media flyout, on-demand activation of audio processing, and the 3.0 changes listed in the entries below.
- Since the release candidate: the flyout identifies the playing item itself and not only its title; strict release trace scan with exact approvals; duplicate provider sanitiser and photo listener removed.
- **Known limits / Γνωστά όρια:** unsigned installer; no tests on physical audio, GPU or monitor hardware, on Windows 10 or with live provider accounts; no 8-hour mixed soak; no per-control acceptance evidence (docs/RC1-CONTROL-AUDIT.csv). The Windows desktop helper branches and the open roadmap groups are not part of this release.

## 3.0.0-rc.1 — Release candidate (test only)
- Freeze the 7ac8b212 development baseline (9/9 successful GitHub workflows) and expose the actual prerelease version throughout the application via package metadata. Existing product identity and plugin 1.0.0.0 retained.
- Includes local audio/video desktop controls, demand-driven core, bounded photo EXIF export, safer media text and playlist reads, library and metadata controls, subtitle and codec tests, provider and conversion work documented in the master roadmap.
- RC binaries are unsigned test artifacts, not a stable release. All new RC tests and physical/extended acceptance remain explicit gates.

## Unreleased — Ultra Mega Pass 20B.14
- EQ bank, bass shelf, presence and stereo-width matrix use independent on-demand live branches. Neutral values and bypass release their processing nodes after a short crossfade; selected settings are preserved. Keep neutral stereo speaker conversion, output limiter, offline render and video EQ unchanged. Six real renderer assertions cover selective activation, bypass, restore and release. New Windows verification pending; the EQ bank still uses all ten bands when any is nonzero.

## Unreleased — Ultra Mega Pass 20B.13
- Allocate real-time compressor, convolution and waveshaper processors only for selected nonzero effects in the active Web Audio route. Release disconnected processors after a short wet-path fade; cancel stale release on re-enable, preserve preferences during master/external/worklet bypass. Offline export and output safety limiter unchanged. Real renderer assertions for rapid toggles, bypass, restore, reset and zero mix. Prior demand-driven startup CI passed 282/282; startup idle CPU 0.13%. Latest results pending.

## Unreleased — Ultra Mega Pass 20B.12
- Music ownership parks video playback, releasing ticket/session/decoder and video DSP; retains selected item, subtitle edits, in-memory position and FX preference for explicit resume. Suspend unused music AudioContext after 1.5 s, resume when used. Video resume checkpoint timer runs only during playback; hidden photo preview and converter preview queue pause when leaving their tabs. Explicit conversion/export jobs continue. New renderer tests for video park/resume. CI pending.

## Unreleased — Ultra Mega Pass 20B.11 demand-driven activation
- Defer live AudioContext and DSP graph until audio playback/mic/test tone/explicit worklet use; preferences remain state-only while inactive, offline conversion stays independent. Defer dependency scan to settings and archive/codec/probe helpers to their respective operations. Add cold-renderer and first-activation assertions. Fix stale static crash-log assertion to track the bounded writer without weakening runtime limits. Hourly workflow changed to manual to avoid duplicate jobs on every PR update; three existing runs remain. New CI pending.

## Unreleased — Ultra Mega Pass 20B.10
- Converter shutdown closes admission to new work, cancels active FFmpeg/auxiliary jobs and allows up to four seconds for cleanup before exit. Cancellation is rechecked after preparation and before publication; audio/video probes and thumbnails have separate bounded admission. Per-job progress notifications limited to roughly 10/s plus terminal completion, with no pending-message buffer. Previous 20B.8 CI passed 278 tests and renderer release checks; hourly runs still executing. New shutdown behavior pending Windows CI.

## Unreleased — Ultra Mega Pass 20B.9
- Conversion WAV/predecode and two-pass statistics use isolated owned scratch directories with bounded cleanup retries; no broad deletion of user or legacy temp files. Bound crash log writes, suppress duplicate reports, stop appending on rotation failure. Debounce accent preference writes and skip unchanged appearance settings. Add scratch/log/preference regressions. Hour-long 20B.8 Windows soak is running; newest changes await CI.

## Unreleased — Ultra Mega Pass 20B.8
- Explicit close media controls: photo close confirms discarded edits and releases bitmap, canvas and history; video close disposes session, media element, ticket and DSP context without deleting playlist. Serialize video DSP context replacement. Add feature guide entries and renderer regressions. Dedicated hour-long Windows resource soak workflow (1,200 cycles), separate from normal CI. Previous 278/278 and 20/20 playback verified; new workflow not yet complete.

## Unreleased — Ultra Mega Pass 20B.7 anti-pile-up
- One metadata scan with revision coalescing, a bounded 64-key serial queue, deduplicated active requests and cancellation of removed tracks. Remember missing covers, bound returned tag text, prevent concurrent main metadata reads. Manual Windows CI soak choice 20/120/1200 cycles; bounded test stdout and failure diagnostics. Prior 20B.5 Windows CI 275/275 and 20/20 real playback advancement, idle CPU 0.29%; current changes and extended soak not yet verified.

## Unreleased — Ultra Mega Pass 20B.6 anti-pile-up
- Serialize video preview probes and thumbnails, coalesce refreshes and discard removed-item results. Bound transient music artwork and converter thumbnails to 16 MiB estimated string storage each; evicted artwork is re-read when playing a track. Allow completed converter rows to be removed independently. Prevent concurrent photo decode/read/export. Preserve user files and playlists; no forced memory purge. New CI pending.

## Unreleased — Ultra Mega Pass 20B.5 / 20C.4
- 20B.4 measured idle CPU 0.60% vs 8.56% on separate Windows runners; 275 unit/real-conversion tests passed, eight specialist workflows passed. Real soak playback time advanced 14/20 despite 20/20 source switches. Await direct play promise (including rejection and supersession), explicitly reload replacement media, and require confirmed current source in soak. Log per-cycle diagnostics for remaining stalls. Defer convolution impulse and exciter curve until first enable. New CI pending; do not treat playback failure as resolved.

## Unreleased — Ultra Mega Pass 20B.4 / 20C.3
- Event-driven audio visualizer and equalizer background: render a static idle frame, resume with audio; no recurring hue timer for idle equalizer, hidden or disabled backgrounds. Decorative backgrounds keep their animation. Cache theme colors, avoid unchanged canvas reallocations and duplicate now-playing IPC. Explicit audio resume on microphone/test tone. Add idle frame scheduling regression to resource soak. Measured improvement pending.

## Unreleased — Ultra Mega Pass 20C.2
- Add isolated opt-in 60-second audio/tab soak (20 real local generated media switches, five removals, final resource cleanup) and post-soak metrics; six repeat conversions verify decoded outputs and staging cleanup. Cancel pending crossfade before removing loaded items, preserve active selection. General and installer CI are keyed by commit to avoid cancellation across development passes. Soak and CI results pending.

## Unreleased — Ultra Mega Pass 20B.3 / 20C.1
- Test-only Windows process tree profiling alongside Electron samples, with cumulative I/O transfer counters and optional GPU engine maximum; unavailable measurements explicitly reported. Deduplicate concurrent encoder discovery, cap encoder cache and discovery output, terminate auxiliary FFmpeg subprocesses on quit. Real two-process FFmpeg cancellation regression test. These are not physical SSD write metrics or full GPU utilization; long soak and results pending.

## Unreleased — Ultra Mega Pass 20B.2
- Cancel tracked converter jobs and shared FFmpeg runs on app shutdown; request subtitle worker/batch cancellation. Release removed playlist media from paused slots; cancel renderer animation scheduling while hidden. Add opt-in five-sample startup/post-selftest Electron resource reporting and CI artifact. External child processes, disk writes, GPU usage and long-duration soak testing still need dedicated measurements.

## Unreleased — Ultra Mega Pass 20A.1 / 20B.1
- Serialized and cached metadata reads per playlist item, coalesced playlist renders and persisted changes after quiet time, bounded retained album art, deduplicated converter settings writes, skipped invisible meter and inactive seek updates. Live loudness analysis only when enabled, one active/latest pending, local files up to 32 MiB and 10 minutes; skips streams to avoid full download. Windows resource measurements and regression tests pending.

## Unreleased — Ultra Mega Pass 19E.2 / 19F.1
- Eight more finder/help/welcome strings in 20 languages; five music metadata feature entries translated into French, German, Spanish and Italian (20 complete localized entries). Mark fallback language in markup. Refined finder layout with clear search, themed cards and responsive toolbar; Help search styling and accurate installer history. OpsisUI repository unavailable, so existing theme tokens retained. Full translations and visual acceptance pending.

## Unreleased — Ultra Mega Pass 19D.3 / 19E.1
- Cancel pending video source opening when music takes over; stop native handoff instead of leaving external audio active; release microphone source connection; stop both audio slots and alternate sources on sleep/stop. Reuse existing translated control labels as searchable aliases in Help and feature finder. Correct Windows native realpath comparisons in conversion tests, and build the required DSP adapter in public subtitle CI. Full native process exit timing and complete guide translation remain pending.

## Unreleased — Ultra Mega Pass 19D.2
- Stop alternate audio sources when selecting a music track, pause Chromium video when selecting audio sources, prevent overlapping custom dialogs from losing the first resolver, update in-app history and welcome guide. Native arbitration and modal feedback for suppressed messages remain pending.

## Unreleased — Ultra Mega Pass 19C–19D.1
- Expanded guide to 90 routes and recorded source control inventory. Scoped shortcuts to owning playback tab; preserve native keyboard activation in controls and dialogs. Cancel stale microphone permission results and stop alternate sound sources when video begins, including successful native handoff. Full native/HTML source arbitration still pending.

## Unreleased — Ultra Mega Pass 19B.1
- Localized seven core finder labels in all 20 existing languages; grouped Help results, keyboard-accessible file chooser and wrapped metadata toolbar. Added two unit tests and three real-renderer finder checks. Full feature descriptions still Greek/English; CI pending.

## Unreleased — Ultra Mega Pass 19B
- Expanded feature catalog to 68 groups, including lazy converter controls, with shared Help search, existing translated tab labels, contextual opening of subtitle panels, stale-navigation guard and scrollable welcome pages. Full descriptions still Greek/English; visual tests pending.

## Unreleased — Ultra Mega Pass 19A.1
- Visible contextual feature finder with category selector and keyboard focus; no right-click interception. Converter accepts ArrayBuffer WAV payloads again. CI fixtures use canonical temporary directories on Windows to avoid short-path alias mismatches without weakening production file-path validation. Retest pending.

## Unreleased — Ultra Mega Pass 19A
- Shared searchable feature guide with 26 entries, direct navigation to existing tabs/controls, Help catalog and development history, and eight-page welcome guide updates. No media action runs when navigating. Greek/English text with English fallback; full 20-language and visual accessibility checks remain pending.

## Unreleased — Ultra Mega Pass 18H.1
- Optional acoustic identification via installed FFmpeg Chromaprint and AcoustID POST, requiring explicit consent, configured application key and review. No audio upload. Provider response fixture added; real provider and compatible FFmpeg validation pending.

## Unreleased — Ultra Mega Pass 18I (batch controls)
- Batch preview, bounded progress and cooperative cancellation between files; prevent overlapping metadata dialogs; optional remembered filename suggestions for display only, no silent writes on import; cap displayed embedded cover images.

## Unreleased — Ultra Mega Pass 18H (format foundation)
- Native lossless FLAC Vorbis comment completion, preserving STREAMINFO, pictures and encoded audio; MP3 and FLAC composer, lyricist and album artist fields; added fixture tests. No fingerprint recognition yet.

## Unreleased — Ultra Mega Pass 18G
- Explicit MusicBrainz search from existing tags or Artist - Title names; one-second request spacing, bounded response, native candidate review and separate write confirmation. Cover Art Archive link for chosen release, no automatic artwork embedding. No audio or path uploaded.

## Unreleased — Ultra Mega Pass 18F
- Installer lifecycle CI uses existing Inno Setup 7 script instead of synthetic NSIS; same AppId and legacy migration, no release publication. Synthetic upgrade 2.4.2 to 3.0.0 remains a test, not a released upgrade.
- MP3 missing-tag completion: on-demand fields or batch filename inference, original backups, lossless frame insertion, refuses unsupported ID3 layouts; no internet lookup or writes during playback by default. Windows CI and real-file validation pending.

## 2.4.2 — Opsis family: plugin bridge, documentation
- **`opsis-plugin/`** (new, 1.0.0): a small .NET plugin (net11.0-windows, plugin contract `OpsisNewsCrawler.Plugin.Abstractions` 1.0.0.0, SHA-256 `514f2a3e…`, requires Opsis 2.8) that shows the Media Suite as a page, a widget and a tray entry inside Opsis and launches the installed app; shown only when the Suite is installed. Opsis keeps enabling its own "Audio management" tab by itself. There is no "now playing" link: the Suite exposes none. The launcher only starts the real `Opsis Media Suite.exe` under Program Files or LocalAppDataPrograms (a registry path elsewhere is ignored). 12 unit tests; loading checked with Opsis against a temporary `OPSIS_APPDATA` (a real Opsis release was not tested).
- **Family status** (documentation only): Opsis 2.8.0, Opsis News Crawler 0.28.x, Chronikologio 1.1.0, Opsis.UI 0.6.0. The News Crawler exports M3U playlists; the Suite's Video tab imports M3U, and plays only the files and web addresses its player supports (it does not play every source).
- The player and the Suite's own features are unchanged. History entry in 20 languages.

## 2.4.1 — Safer playlists and photo save
- **M3U hardening**: Windows paths are read correctly, a limit per track, no UNC network paths, control characters removed.
- **Photo save** writes only the bytes of the view you see.
- CI workflows use a read-only token; the GitHub account was renamed to `gs-applabs` (links, package homepage `https://github.com/gs-applabs/OpsisMediaSuite`).

## 2.4.0 — Video tab redesign, dark installer
- **Video tab**: icon buttons like the music player (previous, play / pause, next, stop, snapshot, mute, full screen) with tooltips and ARIA labels in 20 languages, its own position and volume bar, click to play / pause, double click for full screen; the settings moved into cards: Playback, Picture, Sound, Subtitles, Advanced (with a keyboard cheat sheet). Open files / folder / URL sit above the video.
- **Installer**: follows the Windows light / dark theme (Inno Setup 7 `WizardStyle=modern dynamic`, a deeper dark picture and transparent small pictures); generated by `installer/make-wizard-art.js`.
- 13 new texts in 20 languages.

## 2.3.2 — update fix, cleanup
- **Update fix:** the Suite finds and installs new versions again after its repository was renamed (old and new repository names are treated as the same repository; a release whose URLs carry the new name used to be refused by earlier builds, so the update was never installed). The installer also replaces an unpublished pre-release local build that had its own AppId; settings are kept.
- The family window lists only the apps of the catalogue (retired entries are dropped even from a cached catalogue).
- Removed the data importer of a retired app and every mention of it in the texts, the help, the history and the documentation.

## 2.3.0 — Video and Photos
- **Video tab**: playlist, resume where you stopped, bookmarks, recent files, saved playlists and M3U import, speed up to 4×, full screen, keyboard shortcuts, repeat list / file / shuffle, stop after current, frame step, A-B loop, PNG snapshot, brightness / contrast / saturation, rotate and flip, file info, subtitles (SRT / VTT / ASS next to the video or chosen by hand, Windows-1253 too, delay, size and colour) and the Suite's equaliser on the video's sound. Local files stream through a read-only `wfmedia:` protocol (only media and subtitle extensions); URLs play directly. "Open with" for video files.
- **Photos tab**: exposure, contrast, highlights, shadows, saturation, temperature, tint, levels, sharpening, noise reduction, rotate, flip, crop presets, auto enhance, histogram, before/after; live preview and export at the original resolution (JPEG / PNG / WebP, up to 80 MP). The original is never changed.
- **Installer**: Program Files, optional "Open with" for video, autostart kept; 20 languages; unit tests and an Electron self-test with a real clip, a real image and a layout audit.

## 2.1.0 — Waveframe, part of the Opsis Media Suite (first step)
- **Video converter** in its own card beside the audio card of the Export / Convert tab, with the same queue/progress/cancel/cleanup engine: presets (YouTube 1080p/4K, small web, H.265 archive, phone/device, WebM VP9, GIF, extract audio), codec (H.264, H.265, VP9, AV1), container, resolution (never upscales), fps, CRF or target bitrate, 1-/2-pass, encoder speed, trim, remove audio, audio track and codec, embedded or burned-in subtitles (own track or external file), size estimate, thumbnail and probe info, output to Videos\Opsis Media Suite (or next to the original / a folder you pick, remembered).
- **Encoders:** detected with ffmpeg -encoders / -hwaccels; hardware (NVENC, QuickSync, AMF) first, software as automatic fallback; the UI shows what was found and what is missing. The LGPL ffmpeg that Waveframe downloads has no libx264/libx265 (GPL): software H.264 is OpenH264 (bitrate only), H.265 needs a GPU encoder; a user's own ffmpeg on PATH is used as is.
- Browser capabilities (WebCodecs VideoEncoder.isConfigSupported, MediaRecorder) are detected and shown, not used as the engine yet.
- Safe command building (argument arrays only), path and range validation, subtitle-path escaping, half-written files removed on error/cancel; IPC validated like every other channel.
- docs/MEDIA-SUITE.md: architecture and what is NOT done yet. About shows "Part of the Opsis Media Suite". 20 languages, ARIA, layout self-test over 20 languages x 100 % / 150 %, unit + real transcode tests (PATH ffmpeg and the LGPL build).
- Not done / for 2.1.1: transcoding with Web APIs only (no ffmpeg), real GPU encoding verified on more machines, audio chain (EQ/LUFS) for the audio of a video, Media Player Pro merge, photo tab, product renaming.

## 2.0.0
- Update mechanism, same as the Opsis News Crawler: check 30 s after start and every 24 h with ETag; one balloon per version, none while a game / full-screen app / presentation is in front (retry after 15 min); the balloon opens a window with Download and install, Later, Skip this version and What's new; the setup is downloaded from this repository's releases only, verified with SHA-256 (GitHub digest or the .sha256 asset), re-checked by a helper and installed silently, then the app restarts. Nothing unverified is ever run; portable copies and versions without a digest open the release page. All texts in 20 languages (balloon, window, dialogs, FFmpeg download confirmation).
- Export / Convert layout: every group of controls has its own spacing; layout self-test over 20 languages x 100 % / 150 % with files listed and while converting.
- Security: IPC channels answer only the main window and validate types/sizes; stricter CSP (object-src, base-uri, form-action); bounded and rotated crash log; tags read only from absolute audio-file paths; Help window navigation lock; static security tests; GitHub Actions CI (npm test + Electron self-test).
- Installer: machine-wide in Program Files (administrator rights); an earlier per-user install (Inno or NSIS) and its autostart entry are removed first, settings are kept.
- Verified afterwards: the real PowerShell update helper runs end to end with a fake setup (waits for the app, re-checks SHA-256, silent switches, restarts from Program Files; a tampered file is refused with exit 2) - test/update-helper.test.js; a real Windows toast is shown (Notification 'show' event); the Help changelog entry is localised in 20 languages.
- Open: the elevated Inno install over an older version (needs a UAC click on a real PC), clicking the toast, and native-speaker / spell-checker review of the 18 machine-translated languages.

## 1.9.1
- Translations: the Export/Convert, welcome guide, Opsis-family, notification and mini-player texts now exist in all 20 languages (were Greek/English only for 1.8-1.9). Coverage test: same keys and placeholders in every language, no English leftovers, no raw keys (test/i18n.test.js).
- Repo hygiene: removed make_icon.js (unused, not referenced anywhere).
- Bugs found and still open in 1.9.0 audit: 150 % DPI and RTL still not run on real hardware; spelling review of the 18 machine-translated languages still needs a native reviewer.

## 1.9.0
- Export and Converter merged into one tab "Export / Convert" (playlist tracks + files, quality presets, all formats).
- Encodes are saved to Music\WaveFrame by default (created automatically); another folder or "next to the original" can be chosen and is remembered.
- Mini player shows the live visualization instead of the animated background, with a new visualization button next to the controls; the mini window can now actually shrink.
- MIT licence for Waveframe; full texts of third-party licences (MIT, LGPL v3, GPL v3) in Help → License and the installer's `licenses` folder.
- Correct app icons in "The Opsis family"; Inno Setup wizard artwork with the Waveframe icon; SHA-256 file for every release asset.
- Fixes: switches expose role=switch/aria-checked and read their initial state from the engine; "Reset effects" also switches compressor, reverb and exciter off; names of tracks/presets are never interpreted as HTML; backup import validates its data; unhandled AbortError on quick pause; old tutorial no longer opens together with the welcome guide.
- Bug audit: 7 found / 7 fixed; open: new strings only in Greek and English, no spelling check of the other 18 languages, real 150 % DPI and RTL not tested, light/150 % screenshots partially obscured by dialogs during the automated run, the "Save to" selector is slightly narrow.

## 1.8.0
- Audio converter tab (lazy-loaded): audio and video audio tracks to WAV, FLAC, MP3, AAC, OGG, Opus, AIFF, ALAC, WMA; trim, rate, channels, LUFS target, effects, batch with cancel. FFmpeg (LGPL) downloaded only after confirmation and verified with SHA-256.

## 1.7.0
- Welcome guide, "The Opsis family" showcase, new-version notification, Inno Setup installer.

## 1.6.0
- BS.1770 loudness (LUFS), sleep timer, Equalizer APO export, AudioContext leak fix, renderer self-test.

<!-- R5-CONTINUITY {"id":"R5-GOV-CONTINUITY-V2-DEV","baseline":"02559ca67a7c0956d624535ad8413391fa3c0e0d","requirements":["R45-GOV-01","R45-GOV-04"],"existing":"V1 reusable check 9ea53a9ea823db4dfe0fdef574ff30402bc99c8e; validated V2 c29935ac59491fa303cf9ad36843440a22bdcaed, central run 50835892359 (30 regression cases, both jobs PASS).","delta":"Change only the existing reusable workflow pin to V2; record this exact governance delta in the existing journal.","paths":[".github/workflows/r5-continuity.yml"],"preserve":["Existing application source and branch history","All prior approved requirements, assets and local journals","Native CI, editorial, design and release gates"],"design":"Nonvisual governance-only change; no application or artwork modifications.","tests":"Central V2 30/30 PASS; exact repository invocation pending.","limitations":"Structural validation only; no branch protection or application certification."} -->


### 2026-12-21 — R5 UX-07: existing finder relevance and match visibility
- Exact-title/control-label relevance, Greek accent/final-sigma normalization, safe visible match underlining and Home/End on focused result buttons. All 144 existing destinations and grouped Help retained.
- 13 isolated checks, 160 locale/query membership cases and app syntax parse passed; full Node/Electron and actual screenshot acceptance pending.
<!-- R5-CONTINUITY {"id":"MED-R5-UX07-FINDER-RELEVANCE-20261221","baseline":"f1fab622c87f0343856ab7b1da3de00ec4a346af","requirements":["UX-07"],"existing":"144 exact existing feature destinations; R4.1 PASS 75/76 finder/drawer and PASS 77 converter keyboard source; current guide list retains category order. Exact candidate f1fab62, master and two historical visual candidates are ancestors; 73 live branch names and open PR list inspected. Local titlebar finder currently orders description-only and exact matches by category, without match emphasis.","delta":"Improve existing titlebar finder with deterministic title/control-name relevance, accent and final-sigma normalization, grapheme-safe visible query emphasis, and Home/End navigation on result buttons. Preserve grouped Help and destination membership. No second finder or new data source.","paths":["renderer/feature-guide.js","renderer/app.js","renderer/styles.css","test/feature-guide.test.js"],"preserve":["All 144 existing destinations and grouped Help","Existing 20 locales, 20 skins, Glass, logo and intro","Search routes only, never runs tool actions; no global keyboard handling","Existing category persistence and lazy navigation cancellation","Existing application and codec ownership"],"design":"Use the actual current titlebar result card and existing text color, underline matches only in title/control label without markup injection. No asset change. Real native before/after screenshots, narrow/DPI/forced-color and screen-reader acceptance pending.","tests":"13 isolated checks and 160 locale/query membership cases executed against amended actual source; renderer app syntax parse passed. Three Node test cases added to existing suite; exact full Node/Electron execution pending.","limitations":"Existing localized descriptions remain partial. No favorites/recent history, full UX-07 admission or final certification claimed. No physical screenshot, installer or release."} -->


### 2026-12-21 — R5 UX-07: favorites and optional recent tools
- Added local favorites and opt-in recent destinations (20 unique IDs), clear history and automatic removal when disabled, navigation-only favorite controls and search modes; preserve all 144 stable routes. Device-only preference is validated and excluded from backup transfer.
- 27 focused isolated checks, including 180 localized UI labels and backup exclusion; native/Electron and actual screenshot acceptance pending.
<!-- R5-CONTINUITY {"id":"MED-R5-UX07-FAVORITES-RECENT-20261221","baseline":"54bc0aa345103b8a7081dcad9a4b3ad923b679e5","requirements":["UX-07"],"existing":"144 existing finder routes including two tab-level routes; current titlebar and Settings search controls, validated WaveframeBackup; prior 54bc0aa relevance delta continuity 50848005203 PASS. Separate media history owners retained.","delta":"Add stable local destination IDs, favorites, opt-in recent-tool history (20 unique IDs, newest first), clear/disable, search within saved destinations, validated device-only settings explicitly excluded from backup export/import; independent accessible favorite control and mode buttons. Only successful finder navigation records visit.","paths":["renderer/feature-guide.js","renderer/app.js","renderer/index.html","renderer/styles.css","renderer/backup.js","test/feature-guide.test.js"],"preserve":["All 144 destinations and existing routing/category filter","20 locales and 20 skins, brand/Glass/R7 unchanged","No action execution on search or pin, no global hooks","No raw query, media path, timestamp or provider transmission","Existing playback/converter/Help ownership"],"design":"Implemented in existing titlebar card and Settings panel with separate favorite button, responsive wrapping, semantic token colors, forced-colors selection and scoped keyboard. Actual source layout consulted; native screenshots pending.","tests":"27 focused model/storage/source checks passed in JS isolate; app and test syntax passed; UTF-8 byte-length shim only for isolated storage assertions. Four Node tests and native self-test checks authored; exact Electron execution pending.","limitations":"Favorites and history deliberately device-local, not included in exported backups. Recents only record finder navigation. Independent native screenshots, DPI/skin/locales/physical acceptance and full UX-07 inventory remain open. No release."} -->


### 2026-12-21 — R5 UX-01: contextual workspace navigation and restoration
- Added six contextual headers and 18 existing-route shortcuts, including direct access to subtitle controls and editor; validated device-local workspace restoration preserves the last media mode without autoplay. Fixed the two tab-level search alias keys.
- 32 isolated assertions and 360 locale/route memberships passed; native Electron, screenshots and full UX-01/UX-07 acceptance pending.
<!-- R5-CONTINUITY {"id":"MED-R5-UX01-CONTEXT-WORKSPACE-20261221","baseline":"ff4f4e07cc2af2ae1875e917e3300561a5968827","requirements":["UX-01","UX-07"],"existing":"Existing single playback rail, two media modes, stationary common stage and 144-route finder. Prior ff4f4e0 continuity 50849914016 PASS.","delta":"Six contextual workspace headings with 18 registry-backed navigation shortcuts including direct subtitle editor/track access; validated local last-workspace and last-media mode restore on startup; aria-pressed for every rail destination; correct aliases for distinct targetless photo/converter routes.","paths":["renderer/feature-guide.js","renderer/app.js","renderer/index.html","renderer/styles.css","renderer/backup.js","test/feature-guide.test.js"],"preserve":["Current rail and stationary shared stage, existing DSP/decoder/queue owners","No automatic playback or action execution","All 144 routes, 20 locales, existing skins/layouts and branding","Device-only workspace state excluded from backup; no media paths stored"],"design":"Responsive contextual bar using existing semantic skin tokens, original labels and routes, no duplicated media controls, classic/forced-colors variants. Subtitle access currently routes into existing video workspace.","tests":"32 isolated model/storage/source assertions and 360 locale-to-route memberships passed; app/test syntax passed; three Node tests and native self-test checks authored, actual Electron execution pending. UTF-8 byte shim used only in isolate.","limitations":"No new standalone subtitle workspace, Home/Now Playing destination, compact layout or full basic/advanced contract yet. Shortcut label locale fallback follows existing registry; full localization and native screenshots pending. No release."} -->


### 2026-12-21 — R5 UX-02: library list, cover grid and folder collections
- Same playlist owner, new responsive cover grid and richer track rows; keyboard play/remove, focus continuity, local display preference, and folder collections with saved rules. 20 locales, 120 new labels.
- 28 isolated checks passed; native Electron, screenshots and full Music Studio acceptance pending.
<!-- R5-CONTINUITY {"id":"MED-R5-UX02-LIBRARY-GRID-FOLDERS-20261221","baseline":"8a32c052fc255618a921b417601fe38bda274b5a","requirements":["UX-02"],"existing":"Existing playlist drawer, capped embedded artwork cache, collection filters artist/album/genre/history/saved, duplicate review, canonical shared queue; UX01 continuity 50852189182 PASS.","delta":"Add list/cover-grid toggle with validated local preference; artist/album subtitles, native keyboard-play buttons and localized removal labels, current-track state and focus restoration by occurrence, empty-result/count state, folder collections including saved filters with Windows/POSIX identity; no separate queue or external artwork retrieval.","paths":["renderer/feature-guide.js","renderer/app.js","renderer/index.html","renderer/styles.css","renderer/backup.js","test/feature-guide.test.js"],"preserve":["Original playTrackAt and removeMusicOccurrence, mixed queue and crossfade ownership","Existing artwork cache, metadata and user playlist order","144 finder destinations and 20 locales, existing skins/layouts/brand","Device-local display mode excluded from backups; explicit saved folder filters use existing saved-view backup"],"design":"Responsive grid with original cover art or fallback, skin tokens, keyboard focus, forced-color borders; list remains default. Folder group labels show the real parent path; UNC and relative paths are intentionally unknown.","tests":"28 isolated model/storage/source checks passed including 120 localized labels; app and test syntax passed; two Node tests authored. Native/Electron and screenshots not executed; UTF-8 byte shim only in isolate.","limitations":"Cover grid is per-track, not deduplicated album cards; no independent detail inspector or full library virtualization. Folder keys limited to 512 characters; unsupported path types grouped unknown. Existing 144-route finder not expanded for new view toggle. No native screenshots or release."} -->


### 2026-12-21 — R5 UX-02: album browser and track inspector
- Added album cards and non-destructive drilldown using existing playlist occurrences, separate track information controls and read-only metadata inspector, 100 localized labels. 24 isolated checks passed; native Electron and screenshots pending.
<!-- R5-CONTINUITY {"id":"MED-R5-UX02-ALBUM-INSPECTOR-20261221","baseline":"12442969efa474a3c5e8b1f765f53b22b55c84d2","requirements":["UX-02"],"existing":"Canonical list and track cover grid, folder collections and local view preference. Previous 1244296 continuity 50857032294 PASS.","delta":"Third album browsing mode with album/artist identity, counts and existing embedded artwork; filter to matching original playlist occurrences, no queue mutation; read-only track inspector for title/artist/album/genre with independent accessible details control and close/focus return; 20 locales.","paths":["renderer/feature-guide.js","renderer/app.js","renderer/index.html","renderer/styles.css","renderer/backup.js","test/feature-guide.test.js"],"preserve":["Original queue playback and removal owners","Existing metadata completion workflow and capped artwork cache","All 144 finder entries, skins, layouts, brand, current view preferences","No remote cover retrieval or metadata writes"],"design":"Responsive album cards, distinct unknown album group, semantic colors, selection and focus; inspector is independent of playback, data built as text nodes. Album mode retains track list beneath cards.","tests":"24 isolated model/storage/source checks; 100 locale labels; app/test syntax passed. Two Node tests authored. Native desktop and actual screenshots pending.","limitations":"Album grouping uses albumartist when present, artist otherwise; existing imported metadata may not provide albumartist, so compilations can split. Track inspector is read-only, not a single-track tag editor. No virtualization or final visual acceptance. No release."} -->


### 2026-12-21 — R5 UX-03: A/B comparison and measured signal workbench
- Two session-only effect snapshots with existing preset application, post-limiter mono sample peak/RMS and limiter reduction, semantic responsive controls and 260 localized labels. 33 isolated checks passed; native audio and screenshots pending.
<!-- R5-CONTINUITY {"id":"MED-R5-UX03-AB-SIGNAL-20261221","baseline":"5c65d640bb0766fd6f45a601022696fe1596e05d","requirements":["UX-03"],"existing":"Existing EQ/preset pipeline, live optional DSP and FxSound route gate, post-limiter analyser and visual frame loop. Previous 5c65d64 continuity 50857818387 PASS.","delta":"Add independent session A/B capture and recall of bounded EQ/effects settings, reuse preset application; replace frequency-averaged mini meter with real mono post-limiter sample peak/RMS, sample over-range and limiter reduction readouts, inactive-state handling and throttled text updates. 20 locales.","paths":["renderer/feature-guide.js","renderer/app.js","renderer/index.html","renderer/styles.css","test/feature-guide.test.js"],"preserve":["Original AudioEngine graph/route gate, output limiter, export ownership and preset workflow","Playback volume/mute/tempo/master/routing and normalization not part of A/B","No additional audio graph or frame scheduler; idle/hidden visual behavior retained","144 finder destinations, skins, layouts, brand"],"design":"Responsive workbench with signal bar and numeric readouts, side-by-side A/B snapshot cards using semantic tokens and native controls; sample over-range is explicitly mono sample peak, not true peak or stereo clip detection.","tests":"33 isolated model/source assertions and 260 labels passed; app/test syntax passed; three Node tests authored. No physical audio/Electron execution or screenshot acceptance.","limitations":"A/B is explicit session capture/recall, not loudness-matched blind comparison; master/routing bypass can make recall inaudible. Meter is post-limiter mono sample peak, not pre-limiter, stereo or true peak. Basic/Advanced presentation and native visual/audio acceptance remain open. No release."} -->


### 2026-12-21 — R5 UX-03: basic and advanced enhancer workspace
- Basic overview and advanced categories reuse original controls and preserve all processing state; local view preference, finder-aware advanced expansion and 80 localized labels. 29 isolated checks passed; native Electron and screenshots pending.
<!-- R5-CONTINUITY {"id":"MED-R5-UX03-BASIC-ADVANCED-20261221","baseline":"996e9770e62fb8c8462b4725b181da86fee836ba","requirements":["UX-03","UX-01"],"existing":"Existing four enhancer section categories, preset and effects panels, A/B workbench and measured signal; previous 996e977 continuity 50859115590 PASS.","delta":"Basic/Advanced presentation selector with local validated preference; basic exposes original presets/basic effects together and retains routing/signal/A-B controls; advanced preserves original category selection; finder automatically exposes advanced target without changing saved preference. Generic section overview mode tested against actual controller in in-memory DOM.","paths":["renderer/feature-guide.js","renderer/app.js","renderer/index.html","renderer/styles.css","renderer/sections.js","renderer/backup.js","test/feature-guide.test.js"],"preserve":["Single AudioEngine, original DSP values/route, original controls and event owners","Existing category selection and section key values","All 144 finder entries, 20 locales, existing skins/layouts/branding","Advanced default for backward compatibility; no new dependencies"],"design":"Responsive basic overview, accessible pressed buttons, localized guidance, semantic skin tokens and forced-colors. Existing advanced categories retained; no duplicated DSP controls.","tests":"29 isolated model/storage/section-controller/source checks, 80 locale labels, app/test/sections syntax passed. Two Node tests and native self-test checks authored. In-memory DOM contract not actual Electron.","limitations":"Basic is an opt-in presentation of existing profiles and knobs, not new DSP algorithms. Automatic finder expansion is session-only. Native screenshots, physical audio, stereo true peak, and full UX03 acceptance remain pending. No release."} -->


### 2026-12-21 — R5 UX-04: contextual Video Studio controls
- Added responsive video tools for chapter selection, supported native tracks, picture view, PiP and statistics; all operations route to existing owner and reject stale selections. 28 isolated checks passed; 120 localized labels. Native testing/screenshots pending.
<!-- R5-CONTINUITY {"id":"MED-R5-UX04-VIDEO-QUICK-TOOLS-20261221","baseline":"3cbf27bfeb7ad3753c96b6772f4317af8a474373","requirements":["UX-04"],"existing":"Stationary common stage, canonical video player and mixed transport, generation-guarded chapter and native track controls. Prior 3cbf27b continuity 50860655323 PASS.","delta":"Dedicated video contextual control strip for chapters, native audio/subtitle tracks, view mode, PiP and playback statistics. Mirrors original options and availability; rejects stale generation/options and disabled selections; updates on existing transport and chapter completion events, no additional scheduler.","paths":["renderer/feature-guide.js","renderer/app.js","renderer/index.html","renderer/styles.css","renderer/videoplayer.js","test/feature-guide.test.js"],"preserve":["One original decoder and stationary common stage","Existing chapter, LibVLC track, picture and PiP command owners","No implicit media open/play or new decoder/IPC","144 finder destinations, 20 locales, skins and approved brand"],"design":"Responsive video-only control strip next to transport, existing translated action labels and 120 new locale labels, hidden unsupported native tracks, keyboard/focus handling and semantic styles.","tests":"28 isolated model/source checks, 120 locale labels, JS syntax passed; two Node tests authored. No actual Electron, playback or screenshot testing.","limitations":"Native track mirrors only when the original LibVLC controls expose them. No independent subtitle workspace yet. Actual backend behavior, native fullscreen/PiP and physical visual acceptance remain open. No release."} -->
