'use strict';
// Pure/testable logic for the welcome guide, the "Opsis family" showcase and the new-version check.
// No Electron imports here - main-process glue lives in suite-main.js, unit tests in test/suite.test.js.
// Shared spec: SUITE-SPEC.md of the Opsis family (catalogue schema in suite-apps.json).

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const OWNER = 'gs-applabs';
// The account was renamed giorstergiopoulos-design -> gs-applabs: old clients, old links and redirected URLs carry the old name, so trust checks accept BOTH.
const OWNERS = ['gs-applabs', 'giorstergiopoulos-design'];
const isOwner = (o) => OWNERS.includes(String(o || '').toLowerCase());
// The repository was renamed waveframe -> OpsisMediaSuite (GitHub redirects the old name, but every URL it returns carries the NEW name). Both names
// are the same repository for all trust checks, so old and new clients, old links and the embedded catalogue keep working.
const SELF_REPO = 'OpsisMediaSuite';
const REPO_ALIASES = [['opsismediasuite', 'waveframe']];
const repoKey = (r) => { const k = String(r || '').toLowerCase(); const g = REPO_ALIASES.find((a) => a.includes(k)); return g ? g[0] : k; };
const CATALOGUE_URL = 'https://raw.githubusercontent.com/gs-applabs/Opsis/main/suite/apps.json';
const CATALOGUE_MAX_BYTES = 256 * 1024;
const RELEASE_MAX_BYTES = 1024 * 1024;
const INSTALLER_MAX_BYTES = 600 * 1024 * 1024;
const API_HOSTS = ['github.com', 'raw.githubusercontent.com', 'api.github.com'];

/* ------------------------------ versions ------------------------------ */

function parseVersion(s) {
  const m = /^v?(\d{1,6})\.(\d{1,6})\.(\d{1,6})(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(String(s == null ? '' : s).trim());
  if (!m) return null;
  return { major: +m[1], minor: +m[2], patch: +m[3], pre: m[4] ? m[4].split('.') : [] };
}

// Semver 2.0 precedence. Returns -1/0/1, or null when either side is not a valid version.
function compareVersions(a, b) {
  const x = parseVersion(a), y = parseVersion(b);
  if (!x || !y) return null;
  for (const k of ['major', 'minor', 'patch']) if (x[k] !== y[k]) return x[k] < y[k] ? -1 : 1;
  if (!x.pre.length && !y.pre.length) return 0;
  if (!x.pre.length) return 1; // a release outranks its pre-releases
  if (!y.pre.length) return -1;
  for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) {
    const p = x.pre[i], q = y.pre[i];
    if (p === undefined) return -1;
    if (q === undefined) return 1;
    const pn = /^\d+$/.test(p), qn = /^\d+$/.test(q);
    if (pn && qn) { if (+p !== +q) return +p < +q ? -1 : 1; }
    else if (pn !== qn) return pn ? -1 : 1;
    else if (p !== q) return p < q ? -1 : 1;
  }
  return 0;
}

function isNewer(latest, current) {
  const l = parseVersion(latest);
  return !!l && l.pre.length === 0 && compareVersions(latest, current) === 1;
}

function majorMinor(v) {
  const p = parseVersion(v);
  return p ? `${p.major}.${p.minor}` : null;
}

/* ------------------------------ persistent state ------------------------------ */

const STATE_DEFAULTS = { welcomeSeen: '', welcomeOptOut: false, familyOffered: false, notifiedVersion: '', skippedVersion: '', notifyEnabled: true, lastCheck: 0, releases: {} };

function sanitizeState(raw) {
  const s = { ...STATE_DEFAULTS, releases: {} };
  if (!raw || typeof raw !== 'object') return s;
  if (typeof raw.welcomeSeen === 'string' && raw.welcomeSeen.length < 20) s.welcomeSeen = raw.welcomeSeen;
  if (typeof raw.notifiedVersion === 'string' && raw.notifiedVersion.length < 40) s.notifiedVersion = raw.notifiedVersion;
  if (typeof raw.skippedVersion === 'string' && raw.skippedVersion.length < 40) s.skippedVersion = raw.skippedVersion;
  for (const k of ['welcomeOptOut', 'familyOffered', 'notifyEnabled']) if (typeof raw[k] === 'boolean') s[k] = raw[k];
  if (Number.isFinite(raw.lastCheck)) s.lastCheck = raw.lastCheck;
  if (raw.releases && typeof raw.releases === 'object') {
    for (const [repo, v] of Object.entries(raw.releases).slice(0, 30)) {
      if (/^[A-Za-z0-9._-]{1,100}$/.test(repo) && v && typeof v === 'object') s.releases[repo] = { at: Number(v.at) || 0, etag: typeof v.etag === 'string' ? v.etag.slice(0, 200) : '', release: v.release || null };
    }
  }
  return s;
}

function createStore(file, defaults, sanitize, fsApi = fs) {
  let data;
  try { data = sanitize(JSON.parse(fsApi.readFileSync(file, 'utf8'))); } catch (_) { data = sanitize(defaults); }
  return {
    get: () => data,
    set(patch) {
      data = sanitize({ ...data, ...patch });
      try {
        fsApi.mkdirSync(path.dirname(file), { recursive: true });
        require('./atomic-write').atomicWrite(file,JSON.stringify(data),{io:fsApi});
      } catch (_) { /* best effort: losing the state only means a repeated hint */ }
      return data;
    },
  };
}

// Welcome guide: shown automatically once per major.minor version, unless the user opted out of automatic display.
function shouldShowWelcome(state, version) {
  const mm = majorMinor(version);
  return !!mm && !state.welcomeOptOut && state.welcomeSeen !== mm;
}

// Balloon: only for a stable release that is newer than the running version and was not announced before.
// "Skip this version" silences exactly that version; a newer one is announced again.
function shouldNotify(state, latestTag, currentVersion) {
  const v = String(latestTag).replace(/^v/, '');
  return state.notifyEnabled !== false && isNewer(latestTag, currentVersion) && state.notifiedVersion !== v && state.skippedVersion !== v;
}

/* ------------------------------ URL / host rules ------------------------------ */

function isAllowedUrl(url, { hosts = API_HOSTS, suffixes = [] } = {}) {
  let u;
  try { u = new URL(url); } catch (_) { return false; }
  if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443')) return false;
  const h = u.hostname.toLowerCase();
  return hosts.includes(h) || suffixes.some((s) => h.endsWith(s) && h.length > s.length);
}
// Release assets are served by GitHub from these hosts after a redirect.
const DOWNLOAD_OPTS = { hosts: API_HOSTS, suffixes: ['.githubusercontent.com'] };

function isRepoPageUrl(url, repo) {
  if (!isAllowedUrl(url, { hosts: ['github.com'] })) return false;
  const m = /^\/([^/]+)\/([^/]+)(\/|$)/.exec(new URL(url).pathname);
  return !!m && isOwner(m[1]) && repoKey(m[2]) === repoKey(repo);
}

/* ------------------------------ catalogue ------------------------------ */

const ID_RE = /^[a-z0-9_-]{1,32}$/;
const REPO_RE = /^[A-Za-z0-9._-]{1,100}$/;
const str = (v, max) => (typeof v === 'string' && v.length > 0 && v.length <= max ? v : null);

function cleanLocalised(obj, maxLen) {
  const out = {};
  if (obj && typeof obj === 'object') {
    for (const [lang, v] of Object.entries(obj)) if (/^[a-z]{2}$/.test(lang) && str(v, maxLen)) out[lang] = v;
  }
  return out;
}
function cleanLocalisedList(obj) {
  const out = {};
  if (obj && typeof obj === 'object') {
    for (const [lang, arr] of Object.entries(obj)) {
      if (!/^[a-z]{2}$/.test(lang) || !Array.isArray(arr)) continue;
      const list = arr.slice(0, 8).filter((x) => str(x, 200));
      if (list.length) out[lang] = list;
    }
  }
  return out;
}

// raw: JSON text or parsed object. Unknown fields are dropped; apps that fail validation are skipped.
// Returns { ok, apps, updated, error }. The whole file is rejected when it is oversize, malformed or not from our owner.
function validateCatalogue(raw, { maxBytes = CATALOGUE_MAX_BYTES } = {}) {
  let obj = raw;
  if (typeof raw === 'string' || Buffer.isBuffer(raw)) {
    if (Buffer.byteLength(raw) > maxBytes) return { ok: false, error: 'oversize' };
    try { obj = JSON.parse(String(raw)); } catch (_) { return { ok: false, error: 'malformed' }; }
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { ok: false, error: 'malformed' };
  if (obj.schema !== 1) return { ok: false, error: 'schema' };
  if (!isOwner(obj.owner)) return { ok: false, error: 'owner' };
  if (!Array.isArray(obj.apps)) return { ok: false, error: 'malformed' };
  const apps = [];
  const seen = new Set();
  for (const a of obj.apps.slice(0, 30)) {
    if (!a || typeof a !== 'object') continue;
    const rawId=str(a.id,32), name=str(a.name,80), repo=str(a.repo,100);
    // The central catalogue calls this product mediasuite; retain the internal
    // waveframe key for existing UI, preferences and self-update contracts.
    const id=rawId==='mediasuite'&&repoKey(repo)===repoKey(SELF_REPO)?'waveframe':rawId;
    if((id==='waveframe'||id==='mediasuite')&&repoKey(repo)!==repoKey(SELF_REPO))continue;
    if (!id || !ID_RE.test(id) || !name || !repo || !REPO_RE.test(repo) || seen.has(id)) continue;
    const installerAsset=installerPattern(a.installerAsset)?a.installerAsset:null;
    seen.add(id);
    apps.push({
      id, name, repo, installerAsset,
      checksumAsset: str(a.checksumAsset, 200),
      uninstallDisplayName: str(a.uninstallDisplayName, 120) || name,
      paths: Array.isArray(a.paths) ? a.paths.slice(0, 6).filter((p) => str(p, 260)&&/\.exe$/i.test(p)) : [],
      // Older and current catalogues both list the crawler DLL in paths;
      // accept it as detection only, never as an executable launch target.
      detectPaths:[...(Array.isArray(a.detectPaths)?a.detectPaths.slice(0,6):[]),...(Array.isArray(a.paths)?a.paths.slice(0,6):[])].filter(p=>str(p,260)&&/\.dll$/i.test(p)).slice(0,6),
      tagline: cleanLocalised(a.tagline, 160),
      capabilities: cleanLocalisedList(a.capabilities),
    });
  }
  if (!apps.length) return { ok: false, error: 'empty' };
  return { ok: true, apps, updated: str(obj.updated, 20) || '' };
}

/* ------------------------------ install detection (read-only) ------------------------------ */

const ENV_ALLOWED = ['LOCALAPPDATA', 'PROGRAMFILES', 'PROGRAMFILES(X86)', 'APPDATA'];

// Expands only whitelisted %VARS%; returns null for anything else, for relative paths, "..", or non-.exe targets.
function expandInstallPath(p, env, detectionOnly=false) {
  if (typeof p !== 'string' || p.length>260 || p.includes('..') || /[\x00-\x1f\x7f]/.test(p)) return null;
  let bad = false;
  const out = p.replace(/%([^%]+)%/g, (_, name) => {
    const key = name.toUpperCase();
    if (!ENV_ALLOWED.includes(key) || !env[Object.keys(env).find((k) => k.toUpperCase() === key)]) { bad = true; return ''; }
    return env[Object.keys(env).find((k) => k.toUpperCase() === key)];
  });
  if (bad || !/^[A-Za-z]:\\/.test(out) || out.length>32767 || out.includes('..') || /[\x00-\x1f\x7f<>:"|?*%]/.test(out.slice(2)) || !(detectionOnly?/\.dll$/i:/\.exe$/i).test(out)) return null;
  return out;
}

// Parses `reg query <Uninstall key> /s` output into [{ displayName, displayVersion }].
function parseUninstallOutput(text) {
  const entries = [];
  let cur = null;
  for (const line of String(text).split(/\r?\n/)) {
    if (/^HKEY_/i.test(line)) { cur = { displayName: '', displayVersion: '' }; entries.push(cur); continue; }
    const m = /^\s+(DisplayName|DisplayVersion)\s+REG_(?:EXPAND_)?SZ\s+(.*)$/.exec(line);
    if (m && cur) cur[m[1] === 'DisplayName' ? 'displayName' : 'displayVersion'] = m[2].trim();
  }
  return entries.filter((e) => e.displayName);
}

function findInstalled(app, { entries = [], exists = () => false, env = {} }) {
  const want = app.uninstallDisplayName.toLowerCase();
  const hit = entries.find((e) => {
    const n = e.displayName.toLowerCase();
    // "Waveframe 1.6.0" (electron-builder appends the version); require a word boundary so "Opsis" does not match "Opsis Media Suite".
    return n === want || (n.startsWith(want + ' ') && /^v?\d/.test(n.slice(want.length + 1)));
  });
  let exePath = null;
  for (const p of app.paths) {
    const x = expandInstallPath(p, env);
    if (x && exists(x)) { exePath = x; break; }
  }
  const detectedPlugin=(app.detectPaths||[]).some(p=>{const file=expandInstallPath(p,env,true);return !!file&&exists(file);});
  if (!hit && !exePath && !detectedPlugin) return { installed: false, version: '', exePath: null };
  return { installed: true, version: hit && parseVersion(hit.displayVersion) ? hit.displayVersion : '', exePath };
}

/* ------------------------------ releases / checksums ------------------------------ */

// Reduces a GitHub release JSON to what we use; returns null for drafts, pre-releases or hosts we do not trust.
function trimRelease(r, repo) {
  if (!r || typeof r !== 'object' || r.draft || r.prerelease) return null;
  if (!parseVersion(r.tag_name) || !isRepoPageUrl(r.html_url, repo)) return null;
  const assets = (Array.isArray(r.assets) ? r.assets : []).slice(0, 60).map((a) => ({
    name: str(a && a.name, 200), size: Number.isFinite(a && a.size) ? a.size : 0,
    digest: typeof (a && a.digest) === 'string' ? a.digest : '', url: a && a.browser_download_url,
  })).filter((a) => a.name && isAllowedUrl(a.url, DOWNLOAD_OPTS));
  return { tag: r.tag_name, version: r.tag_name.replace(/^v/, ''), url: r.html_url, assets, notes: typeof r.body === 'string' ? r.body.slice(0, 4000) : '' };
}

// Catalogue asset selectors are data, not executable regular expressions.
function installerPattern(value){
  if(typeof value!=='string'||value.length>120||!value.startsWith('^')||!value.endsWith('
  // Preserve the published rename compatibility contract; prefer the
  // current product installer over the legacy Waveframe alias.
  if (app.id === 'waveframe' && matches.length > 1) {
    const current = matches.filter(a => /^OpsisMediaSuite-Setup-/i.test(a.name));
    if (current.length === 1) return current[0];
    if (current.length > 1) return null;
  }
  return matches.length === 1 ? matches[0] : null;
}

// Only files of THIS repository's own releases are ever downloaded as an update.
function isTrustedReleaseDownload(url, repo) {
  if (!isAllowedUrl(url, { hosts: ['github.com'] })) return false;
  const m = /^\/([^/]+)\/([^/]+)\/releases\/download\//.exec(new URL(url).pathname);
  return !!m && isOwner(m[1]) && repoKey(m[2]) === repoKey(repo);
}
function isExactReleaseAsset(asset, tag, repo) {
  if (!asset || !isTrustedReleaseDownload(asset.url, repo) || !/^[A-Za-z0-9._+-]{1,128}$/.test(tag) ||
      !/^[A-Za-z0-9._+-]{1,200}$/.test(asset.name) || tag === '.' || tag === '..') return false;
  const u = new URL(asset.url);
  return !u.search && !u.hash && u.pathname.endsWith('/releases/download/' + encodeURIComponent(tag) + '/' + encodeURIComponent(asset.name));
}
function findChecksumAsset(release, installerName) {
  const matches = (release && release.assets || []).filter((a) => a.name === installerName + '.sha256');
  return matches.length === 1 ? matches[0] : null;
}

function digestSha256(asset) {
  const m = /^sha256:([0-9a-f]{64})$/i.exec(asset && asset.digest || '');
  return m ? m[1].toLowerCase() : null;
}

// Accepts "<hex>", "<hex>  file.exe" or "<hex> *file.exe" (sha256sum / certutil style, first matching line wins).
function parseChecksumText(text, fileName) {
  for (const line of String(text).split(/\r?\n/)) {
    const m = /^\s*([0-9a-fA-F]{64})(?:\s+\*?(.+?))?\s*$/.exec(line);
    if (m && (!m[2] || !fileName || m[2] === fileName)) return m[1].toLowerCase();
  }
  return null;
}

function sha256Matches(actual, expected) {
  return typeof actual === 'string' && typeof expected === 'string' && /^[0-9a-f]{64}$/i.test(expected) && actual.toLowerCase() === expected.toLowerCase();
}

/* ------------------------------ update helpers ------------------------------ */

// SHQueryUserNotificationState: 2 = busy (full-screen app), 3 = D3D full screen (game), 4 = presentation mode.
const isBusyNotificationState = (n) => n === 2 || n === 3 || n === 4;
const FULLSCREEN_PS = "Add-Type -TypeDefinition 'using System.Runtime.InteropServices; public static class Q { [DllImport(\"shell32.dll\")] public static extern int SHQueryUserNotificationState(out int s); }'; $s = 0; [void][Q]::SHQueryUserNotificationState([ref]$s); $s";

const psQuote = (x) => "'" + String(x).replace(/'/g, "''") + "'";

// The helper that outlives the app: waits for the app to end, re-checks the hash of the downloaded setup, runs it silently
// (the setup elevates itself for Program Files), and opens the app again when it succeeded.
// exePaths: where the app may be after the setup ran (the first that exists is started - a per-user install moves to Program Files).
// Windows PowerShell 5.1 started from a PowerShell 7 session (CI runners, some user shells) inherits a PSModulePath that points at the 7.x modules,
// which 5.1 cannot load (Get-FileHash, Start-Process ... fail with exit 1). The helper must always use its own default module path.
function powershellEnv(env) {
  const out = { ...env };
  for (const k of Object.keys(out)) if (k.toLowerCase() === 'psmodulepath') delete out[k];
  return out;
}

function buildUpdateScript({ pid, setupPath, sha256, exePaths }) {
  if (!/^\d+$/.test(String(pid)) || !/^[0-9a-f]{64}$/i.test(sha256)) throw new Error('bad update parameters');
  return [
    "$ErrorActionPreference = 'Stop'",
    `try { Wait-Process -Id ${pid} -Timeout 120 -ErrorAction SilentlyContinue } catch { }`,
    `if ((Get-FileHash -LiteralPath ${psQuote(setupPath)} -Algorithm SHA256).Hash.ToLowerInvariant() -ne ${psQuote(sha256.toLowerCase())}) { exit 2 }`,
    `$p = Start-Process -FilePath ${psQuote(setupPath)} -ArgumentList '/SILENT','/SUPPRESSMSGBOXES','/NORESTART','/CLOSEAPPLICATIONS' -Wait -PassThru`,
    `$exe = @(${exePaths.map(psQuote).join(',')}) | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1`,
    'if ($p.ExitCode -eq 0 -and $exe) { Start-Process -FilePath $exe }',
  ].join('\r\n');
}

/* ------------------------------ network (allow-list, size cap, timeout) ------------------------------ */

// Resolves { status, headers, body } for 200/304; rejects with Error.code in: bad-host, too-large, timeout, http-<n>, too-many-redirects.
function httpGet(url, { lib = require('https'), timeout = 8000, maxBytes = RELEASE_MAX_BYTES, headers = {}, hostOpts = DOWNLOAD_OPTS, hostOk, redirects = 0, signal } = {}) {
  const allowed = hostOk || ((u) => isAllowedUrl(u, hostOpts));
  return new Promise((resolve, reject) => {
    const fail = (code) => reject(Object.assign(new Error(code), { code }));
    if (signal?.aborted) return fail('cancelled');
    if (!allowed(url)) return fail('bad-host');
    const req = lib.get(url, { signal, headers: { 'User-Agent': 'OpsisMediaSuite', Accept: 'application/vnd.github+json, */*', ...headers }, timeout }, (res) => {
      const sc = res.statusCode;
      if (sc >= 300 && sc < 400 && sc !== 304 && res.headers.location) {
        res.resume();
        if (redirects >= 5) return fail('too-many-redirects');
        let next;
        try { next = new URL(res.headers.location, url).toString(); } catch (_) { return fail('bad-host'); }
        return httpGet(next, { lib, timeout, maxBytes, headers, hostOpts, hostOk, redirects: redirects + 1, signal }).then(resolve, reject);
      }
      if (sc === 304) { res.resume(); return resolve({ status: 304, headers: res.headers, body: Buffer.alloc(0) }); }
      if (sc !== 200) { res.resume(); return fail(`http-${sc}`); }
      if (Number(res.headers['content-length']) > maxBytes) { fail('too-large'); res.destroy(); return; }
      const chunks = []; let n = 0;
      res.on('data', (c) => { n += c.length; if (n > maxBytes) { fail('too-large'); res.destroy(); } else chunks.push(c); });
      res.on('end', () => resolve({ status: 200, headers: res.headers, body: Buffer.concat(chunks) }));
      res.on('error', () => fail(signal?.aborted ? 'cancelled' : 'network'));
      res.on('aborted', () => fail(signal?.aborted ? 'cancelled' : 'network'));
    });
    req.on('timeout', () => { fail('timeout'); req.destroy(); });
    req.on('error', () => fail(signal?.aborted ? 'cancelled' : 'network'));
  });
}

// Streams an installer to destPath while hashing; refuses (and deletes the file) when size or SHA-256 differ.
async function downloadVerified(url, destPath, { expectedSha256, expectedSize = 0, maxBytes = INSTALLER_MAX_BYTES, lib = require('https'), hostOk, onProgress, timeout = 30000, redirects = 0, signal } = {}) {
  const allowed = hostOk || ((u) => isAllowedUrl(u, DOWNLOAD_OPTS));
  const error = code => Object.assign(new Error(code), { code });
  if (signal?.aborted) throw error('cancelled');
  if (!/^[0-9a-f]{64}$/i.test(expectedSha256 || '')) throw error('no-checksum');
  if (!allowed(url)) throw error('bad-host');
  let timedOut = false;
  const res = await new Promise((resolve, reject) => {
    const req = lib.get(url, { headers: { 'User-Agent': 'OpsisMediaSuite' }, timeout, signal }, response => {
      // An abort can arrive before the asynchronous exclusive file open completes.
      // Keep that early response error handled; pipeline still observes stream state.
      response.on('error', () => {});
      resolve(response);
    });
    req.on('timeout', () => { timedOut = true; req.destroy(error('timeout')); });
    req.on('error', () => reject(error(signal?.aborted ? 'cancelled' : timedOut ? 'timeout' : 'network')));
  });
  const sc = res.statusCode;
  if (sc >= 300 && sc < 400 && res.headers.location) {
    res.resume();
    if (redirects >= 5) throw error('too-many-redirects');
    let next;
    try { next = new URL(res.headers.location, url).toString(); } catch (_) { throw error('bad-host'); }
    return downloadVerified(next, destPath, { expectedSha256, expectedSize, maxBytes, lib, hostOk, onProgress, timeout, redirects: redirects + 1, signal });
  }
  if (sc !== 200) { res.resume(); throw error('http-' + sc); }
  const total = Number(res.headers['content-length']) || expectedSize;
  if (total > maxBytes || (expectedSize && total && total !== expectedSize)) { res.destroy(); throw error('size-mismatch'); }
  const { Transform } = require('node:stream');
  const { pipeline } = require('node:stream/promises');
  const hash = crypto.createHash('sha256');
  let n = 0, handle, created = false, verified = false;
  try {
    if (signal?.aborted) throw error('cancelled');
    if (res.destroyed || res.aborted) throw error(timedOut ? 'timeout' : 'network');
    // Exclusive create: a failed request must never truncate or delete somebody else's file.
    try { handle = await fs.promises.open(destPath, 'wx'); created = true; }
    catch (e) { throw error(e.code === 'EEXIST' ? 'destination-exists' : 'write'); }
    const meter = new Transform({ transform(chunk, _encoding, done) {
      n += chunk.length;
      if (n > maxBytes) return done(error('too-large'));
      hash.update(chunk);
      try { if (onProgress && total && !signal?.aborted) onProgress(Math.min(1, n / total)); }
      catch (_) { /* progress UI is not part of download integrity */ }
      done(null, chunk);
    } });
    // A cancel raised while the last chunk is being handled can leave pipeline() unsettled
    // (the response never emits 'close', seen on Node 24/26), which would hang shutdown.
    let onAbort;
    const cancelled = new Promise((_, reject) => {
      onAbort = () => setImmediate(() => reject(error('cancelled')));
      signal?.addEventListener('abort', onAbort, { once: true });
    });
    try { await Promise.race([pipeline(res, meter, handle.createWriteStream(), { signal }), cancelled]); }
    finally { signal?.removeEventListener('abort', onAbort); }
    if (signal?.aborted) throw error('cancelled');
    if (expectedSize && n !== expectedSize) throw error('size-mismatch');
    const actual = hash.digest('hex');
    if (!sha256Matches(actual, expectedSha256)) throw error('sha-mismatch');
    verified = true;
    return { path: destPath, sha256: actual, bytes: n };
  } catch (e) {
    res.destroy();
    if (signal?.aborted) throw error('cancelled');
    if (timedOut) throw error('timeout');
    if (['destination-exists','write','too-large','size-mismatch','sha-mismatch'].includes(e.code)) throw e;
    throw error(e.code === 'ENOSPC' || e.code === 'EACCES' ? 'write' : 'network');
  } finally {
    if (handle) await handle.close().catch(() => {});
    if (created && !verified) await fs.promises.unlink(destPath).catch(() => {});
  }
}

module.exports = {
  powershellEnv,
  OWNER, OWNERS, SELF_REPO, repoKey, CATALOGUE_URL, CATALOGUE_MAX_BYTES, API_HOSTS, DOWNLOAD_OPTS,
  parseVersion, compareVersions, isNewer, majorMinor,
  STATE_DEFAULTS, sanitizeState, createStore, shouldShowWelcome, shouldNotify,
  isAllowedUrl, isRepoPageUrl, validateCatalogue,
  expandInstallPath, parseUninstallOutput, findInstalled,
  trimRelease, pickInstaller, digestSha256, parseChecksumText, sha256Matches, isTrustedReleaseDownload, isExactReleaseAsset, findChecksumAsset,
  isBusyNotificationState, FULLSCREEN_PS, psQuote, buildUpdateScript,
  httpGet, downloadVerified,
};
))return null;
  let body=value.slice(1,-1).replace(/\[\.\]/g,'\\.');
  const wildcard=body.endsWith('.*\\.exe');
  if(wildcard)body=body.slice(0,-7);
  const variants=body.startsWith('(')&&body.endsWith(')')?body.slice(1,-1).split('|'):[body];
  if(variants.length>4||variants.some(v=>! /^(?:[a-z0-9_-]|\\\.)+$/i.test(v)))return null;
  return {names:variants.map(v=>v.replace(/\\\./g,'.')),wildcard};
}
function pickInstaller(release, app) {
  const pattern=installerPattern(app?.installerAsset);
  if(!pattern||!Array.isArray(release?.assets))return null;
  const matches=release.assets.filter(a=>typeof a?.name==='string'&&a.name.length<=200&&
    (pattern.wildcard?pattern.names.some(prefix=>a.name.startsWith(prefix)&&a.name.endsWith('.exe')&&a.name.length>=prefix.length+4):pattern.names.includes(a.name)));
  // Preserve the published rename compatibility contract; prefer the
  // current product installer over the legacy Waveframe alias.
  if (app.id === 'waveframe' && matches.length > 1) {
    const current = matches.filter(a => /^OpsisMediaSuite-Setup-/i.test(a.name));
    if (current.length === 1) return current[0];
    if (current.length > 1) return null;
  }
  return matches.length === 1 ? matches[0] : null;
}

// Only files of THIS repository's own releases are ever downloaded as an update.
function isTrustedReleaseDownload(url, repo) {
  if (!isAllowedUrl(url, { hosts: ['github.com'] })) return false;
  const m = /^\/([^/]+)\/([^/]+)\/releases\/download\//.exec(new URL(url).pathname);
  return !!m && isOwner(m[1]) && repoKey(m[2]) === repoKey(repo);
}
function isExactReleaseAsset(asset, tag, repo) {
  if (!asset || !isTrustedReleaseDownload(asset.url, repo) || !/^[A-Za-z0-9._+-]{1,128}$/.test(tag) ||
      !/^[A-Za-z0-9._+-]{1,200}$/.test(asset.name) || tag === '.' || tag === '..') return false;
  const u = new URL(asset.url);
  return !u.search && !u.hash && u.pathname.endsWith('/releases/download/' + encodeURIComponent(tag) + '/' + encodeURIComponent(asset.name));
}
function findChecksumAsset(release, installerName) {
  const matches = (release && release.assets || []).filter((a) => a.name === installerName + '.sha256');
  return matches.length === 1 ? matches[0] : null;
}

function digestSha256(asset) {
  const m = /^sha256:([0-9a-f]{64})$/i.exec(asset && asset.digest || '');
  return m ? m[1].toLowerCase() : null;
}

// Accepts "<hex>", "<hex>  file.exe" or "<hex> *file.exe" (sha256sum / certutil style, first matching line wins).
function parseChecksumText(text, fileName) {
  for (const line of String(text).split(/\r?\n/)) {
    const m = /^\s*([0-9a-fA-F]{64})(?:\s+\*?(.+?))?\s*$/.exec(line);
    if (m && (!m[2] || !fileName || m[2] === fileName)) return m[1].toLowerCase();
  }
  return null;
}

function sha256Matches(actual, expected) {
  return typeof actual === 'string' && typeof expected === 'string' && /^[0-9a-f]{64}$/i.test(expected) && actual.toLowerCase() === expected.toLowerCase();
}

/* ------------------------------ update helpers ------------------------------ */

// SHQueryUserNotificationState: 2 = busy (full-screen app), 3 = D3D full screen (game), 4 = presentation mode.
const isBusyNotificationState = (n) => n === 2 || n === 3 || n === 4;
const FULLSCREEN_PS = "Add-Type -TypeDefinition 'using System.Runtime.InteropServices; public static class Q { [DllImport(\"shell32.dll\")] public static extern int SHQueryUserNotificationState(out int s); }'; $s = 0; [void][Q]::SHQueryUserNotificationState([ref]$s); $s";

const psQuote = (x) => "'" + String(x).replace(/'/g, "''") + "'";

// The helper that outlives the app: waits for the app to end, re-checks the hash of the downloaded setup, runs it silently
// (the setup elevates itself for Program Files), and opens the app again when it succeeded.
// exePaths: where the app may be after the setup ran (the first that exists is started - a per-user install moves to Program Files).
// Windows PowerShell 5.1 started from a PowerShell 7 session (CI runners, some user shells) inherits a PSModulePath that points at the 7.x modules,
// which 5.1 cannot load (Get-FileHash, Start-Process ... fail with exit 1). The helper must always use its own default module path.
function powershellEnv(env) {
  const out = { ...env };
  for (const k of Object.keys(out)) if (k.toLowerCase() === 'psmodulepath') delete out[k];
  return out;
}

function buildUpdateScript({ pid, setupPath, sha256, exePaths }) {
  if (!/^\d+$/.test(String(pid)) || !/^[0-9a-f]{64}$/i.test(sha256)) throw new Error('bad update parameters');
  return [
    "$ErrorActionPreference = 'Stop'",
    `try { Wait-Process -Id ${pid} -Timeout 120 -ErrorAction SilentlyContinue } catch { }`,
    `if ((Get-FileHash -LiteralPath ${psQuote(setupPath)} -Algorithm SHA256).Hash.ToLowerInvariant() -ne ${psQuote(sha256.toLowerCase())}) { exit 2 }`,
    `$p = Start-Process -FilePath ${psQuote(setupPath)} -ArgumentList '/SILENT','/SUPPRESSMSGBOXES','/NORESTART','/CLOSEAPPLICATIONS' -Wait -PassThru`,
    `$exe = @(${exePaths.map(psQuote).join(',')}) | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1`,
    'if ($p.ExitCode -eq 0 -and $exe) { Start-Process -FilePath $exe }',
  ].join('\r\n');
}

/* ------------------------------ network (allow-list, size cap, timeout) ------------------------------ */

// Resolves { status, headers, body } for 200/304; rejects with Error.code in: bad-host, too-large, timeout, http-<n>, too-many-redirects.
function httpGet(url, { lib = require('https'), timeout = 8000, maxBytes = RELEASE_MAX_BYTES, headers = {}, hostOpts = DOWNLOAD_OPTS, hostOk, redirects = 0, signal } = {}) {
  const allowed = hostOk || ((u) => isAllowedUrl(u, hostOpts));
  return new Promise((resolve, reject) => {
    const fail = (code) => reject(Object.assign(new Error(code), { code }));
    if (signal?.aborted) return fail('cancelled');
    if (!allowed(url)) return fail('bad-host');
    const req = lib.get(url, { signal, headers: { 'User-Agent': 'OpsisMediaSuite', Accept: 'application/vnd.github+json, */*', ...headers }, timeout }, (res) => {
      const sc = res.statusCode;
      if (sc >= 300 && sc < 400 && sc !== 304 && res.headers.location) {
        res.resume();
        if (redirects >= 5) return fail('too-many-redirects');
        let next;
        try { next = new URL(res.headers.location, url).toString(); } catch (_) { return fail('bad-host'); }
        return httpGet(next, { lib, timeout, maxBytes, headers, hostOpts, hostOk, redirects: redirects + 1, signal }).then(resolve, reject);
      }
      if (sc === 304) { res.resume(); return resolve({ status: 304, headers: res.headers, body: Buffer.alloc(0) }); }
      if (sc !== 200) { res.resume(); return fail(`http-${sc}`); }
      if (Number(res.headers['content-length']) > maxBytes) { fail('too-large'); res.destroy(); return; }
      const chunks = []; let n = 0;
      res.on('data', (c) => { n += c.length; if (n > maxBytes) { fail('too-large'); res.destroy(); } else chunks.push(c); });
      res.on('end', () => resolve({ status: 200, headers: res.headers, body: Buffer.concat(chunks) }));
      res.on('error', () => fail(signal?.aborted ? 'cancelled' : 'network'));
      res.on('aborted', () => fail(signal?.aborted ? 'cancelled' : 'network'));
    });
    req.on('timeout', () => { fail('timeout'); req.destroy(); });
    req.on('error', () => fail(signal?.aborted ? 'cancelled' : 'network'));
  });
}

// Streams an installer to destPath while hashing; refuses (and deletes the file) when size or SHA-256 differ.
async function downloadVerified(url, destPath, { expectedSha256, expectedSize = 0, maxBytes = INSTALLER_MAX_BYTES, lib = require('https'), hostOk, onProgress, timeout = 30000, redirects = 0, signal } = {}) {
  const allowed = hostOk || ((u) => isAllowedUrl(u, DOWNLOAD_OPTS));
  const error = code => Object.assign(new Error(code), { code });
  if (signal?.aborted) throw error('cancelled');
  if (!/^[0-9a-f]{64}$/i.test(expectedSha256 || '')) throw error('no-checksum');
  if (!allowed(url)) throw error('bad-host');
  let timedOut = false;
  const res = await new Promise((resolve, reject) => {
    const req = lib.get(url, { headers: { 'User-Agent': 'OpsisMediaSuite' }, timeout, signal }, response => {
      // An abort can arrive before the asynchronous exclusive file open completes.
      // Keep that early response error handled; pipeline still observes stream state.
      response.on('error', () => {});
      resolve(response);
    });
    req.on('timeout', () => { timedOut = true; req.destroy(error('timeout')); });
    req.on('error', () => reject(error(signal?.aborted ? 'cancelled' : timedOut ? 'timeout' : 'network')));
  });
  const sc = res.statusCode;
  if (sc >= 300 && sc < 400 && res.headers.location) {
    res.resume();
    if (redirects >= 5) throw error('too-many-redirects');
    let next;
    try { next = new URL(res.headers.location, url).toString(); } catch (_) { throw error('bad-host'); }
    return downloadVerified(next, destPath, { expectedSha256, expectedSize, maxBytes, lib, hostOk, onProgress, timeout, redirects: redirects + 1, signal });
  }
  if (sc !== 200) { res.resume(); throw error('http-' + sc); }
  const total = Number(res.headers['content-length']) || expectedSize;
  if (total > maxBytes || (expectedSize && total && total !== expectedSize)) { res.destroy(); throw error('size-mismatch'); }
  const { Transform } = require('node:stream');
  const { pipeline } = require('node:stream/promises');
  const hash = crypto.createHash('sha256');
  let n = 0, handle, created = false, verified = false;
  try {
    if (signal?.aborted) throw error('cancelled');
    if (res.destroyed || res.aborted) throw error(timedOut ? 'timeout' : 'network');
    // Exclusive create: a failed request must never truncate or delete somebody else's file.
    try { handle = await fs.promises.open(destPath, 'wx'); created = true; }
    catch (e) { throw error(e.code === 'EEXIST' ? 'destination-exists' : 'write'); }
    const meter = new Transform({ transform(chunk, _encoding, done) {
      n += chunk.length;
      if (n > maxBytes) return done(error('too-large'));
      hash.update(chunk);
      try { if (onProgress && total && !signal?.aborted) onProgress(Math.min(1, n / total)); }
      catch (_) { /* progress UI is not part of download integrity */ }
      done(null, chunk);
    } });
    // A cancel raised while the last chunk is being handled can leave pipeline() unsettled
    // (the response never emits 'close', seen on Node 24/26), which would hang shutdown.
    let onAbort;
    const cancelled = new Promise((_, reject) => {
      onAbort = () => setImmediate(() => reject(error('cancelled')));
      signal?.addEventListener('abort', onAbort, { once: true });
    });
    try { await Promise.race([pipeline(res, meter, handle.createWriteStream(), { signal }), cancelled]); }
    finally { signal?.removeEventListener('abort', onAbort); }
    if (signal?.aborted) throw error('cancelled');
    if (expectedSize && n !== expectedSize) throw error('size-mismatch');
    const actual = hash.digest('hex');
    if (!sha256Matches(actual, expectedSha256)) throw error('sha-mismatch');
    verified = true;
    return { path: destPath, sha256: actual, bytes: n };
  } catch (e) {
    res.destroy();
    if (signal?.aborted) throw error('cancelled');
    if (timedOut) throw error('timeout');
    if (['destination-exists','write','too-large','size-mismatch','sha-mismatch'].includes(e.code)) throw e;
    throw error(e.code === 'ENOSPC' || e.code === 'EACCES' ? 'write' : 'network');
  } finally {
    if (handle) await handle.close().catch(() => {});
    if (created && !verified) await fs.promises.unlink(destPath).catch(() => {});
  }
}

module.exports = {
  powershellEnv,
  OWNER, OWNERS, SELF_REPO, repoKey, CATALOGUE_URL, CATALOGUE_MAX_BYTES, API_HOSTS, DOWNLOAD_OPTS,
  parseVersion, compareVersions, isNewer, majorMinor,
  STATE_DEFAULTS, sanitizeState, createStore, shouldShowWelcome, shouldNotify,
  isAllowedUrl, isRepoPageUrl, validateCatalogue,
  expandInstallPath, parseUninstallOutput, findInstalled,
  trimRelease, pickInstaller, digestSha256, parseChecksumText, sha256Matches, isTrustedReleaseDownload, isExactReleaseAsset, findChecksumAsset,
  isBusyNotificationState, FULLSCREEN_PS, psQuote, buildUpdateScript,
  httpGet, downloadVerified,
};
