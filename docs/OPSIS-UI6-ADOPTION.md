# Optional Opsis.UI 6 design tokens

The renderer now imports `renderer/opsis-ui6.css`. **Existing Media Suite themes and layouts remain unchanged**: the imported file only defines `--opsis-*` variables and opt-in `.opsis-ui6-*` CSS classes. To use them in a new card:

```html
<section class="opsis-ui6-card">
  <button class="opsis-ui6-button opsis-ui6-button--primary">Open</button>
</section>
```

For an Opsis-specific theme preview, set `document.documentElement.dataset.opsisUiTheme = "midnight"` (or light, dark, forest, dawn, contrast) in that view only. Do not override the app's existing `data-theme` or its palette unless the user explicitly selects a unified theme.

**Canonical source for future updates:** `gs-applabs/Opsis.UI-public`, `design/opsis-ui6.css` (the deterministic `tools/export-ui6-tokens.py` output). The current vendored CSS is a historical offline snapshot, not an automatic download or a byte-identical copy of the development candidate. These styles introduce no runtime dependency.

## Canonical dependency transition

- Retain the current production resource unchanged; Git blob `1514558f1a96905cce7fa98765b9e2980b06b369`.
- Public development reference (not approved for production): [`design/opsis-ui6.css`](https://github.com/gs-applabs/Opsis.UI-public/blob/869577c3a0d588afa1337a0f75d4af28331d8ff5/design/opsis-ui6.css), Git blob `5ecf3afde973512d7ec0e99cab58b01b7df6f18c`.
- Adopt only an explicitly accepted public source revision, verify export consistency and record the actual resource hash before changing the vendored file. No private checkout is required for future refreshes. Do not mix this token-only integration with binary WPF or WinForms packages.
