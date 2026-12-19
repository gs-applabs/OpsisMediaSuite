# Opsis Media Suite — Opsis plugin (bridge)

Small .NET plugin (contract `OpsisNewsCrawler.Plugin.Abstractions` **1.0.0.0**, SHA-256 `514f2a3e…`, requires **Opsis 2.8** (plugin mechanism 1.0.0.0), which runs on **.NET 11**: the plugin targets net11.0-windows and needs the .NET 11 Desktop Runtime; a net11 plugin does not load in a net10 host) that lets the Electron-based Opsis Media Suite appear in Opsis:
a card/page ("Media Suite"), a widget with the same card, and a tray entry that launches the installed app (path from `suite-apps.json` known paths, then the uninstall registry key; existence checked at click time).

- Implements `IOpsisNewsCrawlerPlugin`, `IPluginWidgetProvider`, `IPluginUpdateSource` (`gs-applabs/OpsisMediaSuite`, asset `MediaSuite-Plugin.zip`), `IPluginHostSettingsAware` (language).
- On Windows 10 build 19041 or newer the visible page and widget poll Windows GSMTC every two seconds for exactly one installed Media Suite session (com.example.waveframe). Controls follow reported capabilities. Missing access, missing or ambiguous identity and disconnected sessions leave launch available. No global shortcuts, local server or persisted track history. Requires the Windows SDK projection at runtime. Validate dependencies in the real host and verify AUMID, session identity, two players, process restart and disposal before release.
- `libs\OpsisNewsCrawler.Plugin.Abstractions.dll` is the canonical contract copy (SHA-256 in `libs\contract.sha256`), referenced `Private=false`.
- Build + zip: `powershell -File opsis-plugin\build.ps1`. Tests: `dotnet test opsis-plugin\tests\MediaSuite.OpsisPlugin.Tests`.
- Install for testing: copy `dist\plugin` to `<OPSIS_APPDATA>\plugins\MediaSuite` (use a temp `OPSIS_APPDATA`, never the real one); Opsis asks to approve the SHA-256.
- Release asset needs a PUBLIC releases page on `gs-applabs/OpsisMediaSuite` (checked by Opsis without a token).

Host menu, page and widget availability now share the same live resolver, and launch rechecks availability instead of keeping a stale path. Registry lookup skips inaccessible or duplicate candidates. Tests use an injected resolver/launcher without starting an external executable; real host UI and SMTC acceptance remain separate.
