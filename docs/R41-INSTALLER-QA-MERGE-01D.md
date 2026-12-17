# R4.1 01D — Media Suite installer QA reconciliation

The older Codex branch adds a standalone installer-qa.yml. The current installer-lifecycle-ci.yml supersedes it: exact compiler SHA256/signature, native payload, install/upgrade/rollback/repair/uninstall, settings preservation, artifact manifests and separate security checks. Do not revive the duplicate older workflow. Integrate its explicit unsigned-installer and before/after byte integrity checks in test/installer-lifecycle.ps1, with equality check against the staged distribution candidate when present. Source only; no test or release executed.

The SMTC owner branch (1cf7bc3) is already an ancestor; no replay. The separate photo/FxSound branch and master remain outstanding. Native player net10.0-windows and CI SDK 10 are still observed: .NET 11 migration requires coordinated project/publish and runtime admission changes, not a false claim of completion.
