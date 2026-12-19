# Optional Opsis.UI 0.7.0 design tokens

The renderer now imports `renderer/opsis-ui6.css`. **Existing Media Suite themes and layouts remain unchanged**: the imported file only defines `--opsis-*` variables and opt-in `.opsis-ui6-*` CSS classes. To use them in a new card:

```html
<section class="opsis-ui6-card">
  <button class="opsis-ui6-button opsis-ui6-button--primary">Open</button>
</section>
```

For an Opsis-specific theme preview, set `document.documentElement.dataset.opsisUiTheme = "midnight"` (or light, dark, forest, dawn, contrast) in that view only. Do not override the app's existing `data-theme` or its palette unless the user explicitly selects a unified theme.

**Canonical source:** [Opsis.UI 0.7.0 development candidate](https://github.com/gs-applabs/Opsis.UI-public/blob/55f4dbe8ac73c6ad146045353cccbfaa7fac6604/design/opsis-ui6.css). Vendored CSS is copied exactly, Git blob `8dc9f8b04cc0a6d5df0f1f3a48a45577141fa965`, SHA-256 `1a7b018b755b97a540d8835b1a1e2d969e914968631ab5cdaa0b576a57126b30`. Preserved opt-in selectors and existing Media Suite theme variables. Development integration only; Electron visual acceptance pending.
