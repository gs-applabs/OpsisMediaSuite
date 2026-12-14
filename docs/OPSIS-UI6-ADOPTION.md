# Optional Opsis.UI 6 design tokens

The renderer now imports `renderer/opsis-ui6.css`. **Existing Media Suite themes and layouts remain unchanged**: the imported file only defines `--opsis-*` variables and opt-in `.opsis-ui6-*` CSS classes. To use them in a new card:

```html
<section class="opsis-ui6-card">
  <button class="opsis-ui6-button opsis-ui6-button--primary">Open</button>
</section>
```

For an Opsis-specific theme preview, set `document.documentElement.dataset.opsisUiTheme = "midnight"` (or light, dark, forest, dawn, contrast) in that view only. Do not override the app's existing `data-theme` or its palette unless the user explicitly selects a unified theme.

**Canonical source for future updates:** `gs-applabs/Opsis.UI-public`, `design/opsis-ui6.css` (deterministic export). The current vendored CSS remains unchanged (Git blob `87f7c246dfb650560bed0922b6c15bf6c1eaf923`). The public accepted development source is [`86e34e3`](https://github.com/gs-applabs/Opsis.UI-public/blob/86e34e326175d818b8e9de756c2bc2a84fe741b6/design/opsis-ui6.css), Git blob `5ecf3afde973512d7ec0e99cab58b01b7df6f18c`. Refresh only after explicit production acceptance; record the approved revision and resource hash. No private checkout or runtime UI DLL is required for this token-only integration.
