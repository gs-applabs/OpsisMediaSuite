# Collage Studio — five sessions
Base 51ef97f805da4567eb1a06d0902c0681e322fc5a (PR #37). Existing four CI runs passed on base only. Preserve all prior work and master roadmap.

1. Initial local gallery-based grid: 2–12 filtered images, 1600 square, centered cover, fixed margins, PNG export through guarded existing save. Serial approved photoRead, header and memory checks, temporary canvas and bitmap cleanup, no new permissions/IPC/dependencies. Geometry checks executed in JS isolate; Windows UI and CI pending. No source overwrite. Only explicit build; no live refresh. Bilingual interim controls.
2. Layouts (grid, strips, hero, mosaic, masonry), aspect ratios, gap/margins/background/radius, fit modes and live preview with bounded decode.
3. Per-cell pan/zoom/crop, ordering/swap via drag and keyboard, replacement, undo/redo, cancel and lifecycle; preserve editor dirty state.
4. High-res bounded export PNG/JPEG/WebP/PDF using existing safe writers, captions/text/frames, save and reopen versioned projects with explicit source reapproval; no unrestricted path grants.
5. 20 locales, Opsis UI tokens, Help and feature search, keyboard/DPI/accessibility, real renderer fixture and pixel/readback, installed/packaged CI, security and resource tests. All tests must refer to exact SHA. No release or merge without acceptance.

Behavior references only (no proprietary code copied): PhotoScape X https://apps.apple.com/gr/app/photoscape-x-photo-editor/id929507092?mt=12 ; Fotor https://www.fotor.com/features/collage ; Pixlr https://pixlr.com/photo-collage/ ; OptiPix https://optipix.art/photo-collage ; ProMedia https://pro-media.io/photo-grid/ . Offline, no accounts/API keys/uploads. Use existing Opsis UI design and photo engine; no new dependencies unless justified.
