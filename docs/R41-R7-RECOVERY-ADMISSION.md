# R4.1 — Media Suite R7 recovery / admission (2026-12-18)

The three recovered archives contain 10, 20 and 20 hash-verified members respectively. All 10 MP4s in the latest recovered package were locally probed: H.264/AAC, 1920x1080, 30 fps, 450 video frames, 15.000 seconds. This is technical metadata/byte validation, not Windows playback or visual approval of all logos.

| Recovered asset | SHA-256 |
| --- | --- |
| Spectrum-R7-Recovered.zip (76,961,007 bytes) | 31c3439cf6040eadb147818cd1600f61294ccc3db6f9ec366f18e3919b5fbd99 |
| Spectrum-R7-Recovered-Source.zip | 00d9865c778e74a4656106dc38882af0bfdc50efc9fafc65725fa31e40124e23 |
| Media-Suite.mp4 | cb0377c56cab8c0bf358e11e8b6994d701203d6ad0deefc3b80ebeaf2e0465a2 |
| posters/Media-Suite.png | 4de731a43ab9df8779f7d43809ef2e41e3ce1462315ecfebfed62ce8eedcf7af |

The recovered source Media.ico Git blob is fc93d91e2a35d9290019461106875e1c95c50215, exactly matching icon.ico on candidate 31e315712275c6cbd9e7c48da61bcd19f3645559 and the collage closure branch. The recovered package is a December 17 reconstruction, not proven byte-identical to the original December 15 R7. Do not treat other products' logos as certified. The approved R6 WebM remains active until the actual recovered binaries are transferred and a new candidate accepted.

The archive is available in the user's ChatGPT Library under its exact name. The binary transfer into GitHub is not yet complete; the container cannot reach GitHub directly and the connector cannot read its local bytes. This commit preserves a hash-pinned import mechanism, not the binaries.

Run `python tools/import-recovered-r7.py /path/to/Spectrum-R7-Recovered.zip` from the current checkout to verify all inputs. Add `--create-candidate` to produce a detached commit containing the exact MP4, PNG and coordinated isolated player/test changes. It does not update a branch or replace the R6 asset. Review the detached commit in a temporary worktree, execute the intro regression test, full central CI and actual packaged Electron/installer playback (including H.264/AAC support, skip, mute, reduced motion, error, silent setup). Only after review should the candidate be promoted. Existing first-run/always/never and preview requirements are separate outstanding scope; this importer changes no runtime policy. No release or certification claim.
