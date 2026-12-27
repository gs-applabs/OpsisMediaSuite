# Optional Opsis.UI 0.7.0 design tokens

The renderer now imports `renderer/opsis-ui6.css`. **Existing Media Suite themes and layouts remain unchanged**: the imported file only defines `--opsis-*` variables and opt-in `.opsis-ui6-*` CSS classes. To use them in a new card:

```html
<section class="opsis-ui6-card">
  <button class="opsis-ui6-button opsis-ui6-button--primary">Open</button>
</section>
```

For an Opsis-specific theme preview, set `document.documentElement.dataset.opsisUiTheme = "midnight"` (or light, dark, forest, dawn, contrast) in that view only. Do not override the app's existing `data-theme` or its palette unless the user explicitly selects a unified theme.

**Canonical source:** [Opsis.UI 0.7.0 development candidate](https://github.com/gs-applabs/Opsis.UI-public/blob/55f4dbe8ac73c6ad146045353cccbfaa7fac6604/design/opsis-ui6.css). Vendored CSS is copied exactly, Git blob `8dc9f8b04cc0a6d5df0f1f3a48a45577141fa965`, SHA-256 `1a7b018b755b97a540d8835b1a1e2d969e914968631ab5cdaa0b576a57126b30`. Preserved opt-in selectors and existing Media Suite theme variables. Development integration only; Electron visual acceptance pending.

## Roadmap 5.0 — host treatment and producer verification (2026-12-21)

The active producer candidate `71b99b5e4cdab0fd5bd8091f9e75e1795e966418` was re-read; its `design/opsis-ui6.css` is exactly the same Git blob `8dc9f8b04cc0a6d5df0f1f3a48a45577141fa965` as the existing pinned vendor file. No vendor rewrite or downgrade to the producer's historical main branch was made.

The Settings treatment selector is opt-in and separate from the 20 host palettes, three layouts, and Windows Mica/Acrylic. It uses the producer radius and host semantic color mapping. Reduced transparency, forced colors, missing backdrop support, and restricted native material produce an opaque fallback with an explicit effective status. The selected R7 intro and root/renderer product mark are unchanged. This is source-level integration, not real desktop visual acceptance.

## Exact-byte checkout gate (2026-12-27)

Serial run 52054238085 passed the canonical provider payload check but failed at `Media adapter differs`. Both the pinned Media source and the provider source contain Git blob `8dc9f8b04cc0a6d5df0f1f3a48a45577141fa965`. Windows checkout line-ending conversion is the likely cause; the log did not record the checkout hash. `.gitattributes` now pins the vendor CSS to LF, and the existing Node appearance suite asserts its exact SHA-256 and stylesheet import. No CSS contents, skins, or renderer architecture were changed. Confirm on the next serial Windows run.

## Official stable 0.7.0 adoption

The existing stylesheet is byte-identical to the official v0.7.0 release. `renderer/opsis-ui6.manifest.json` records its stable source, Git blob and SHA-256. No CLR dependency, host theme change or CSS rewrite. Run 52057591603 verified the CSS and 16 Node tests; Electron runtime-version validation stopped before capture. Native renderer acceptance remains separate.
