'use strict';
// Unit tests for suite.js (welcome/showcase/update-check logic) - run with `npm test`.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const S = require('../suite.js');

const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'wf-suite-'));

test('version comparison follows semver (numeric, not lexical; pre-releases below releases)', () => {
  assert.equal(S.compareVersions('1.10.0', '1.9.9'), 1);
  assert.equal(S.compareVersions('v1.7.0', '1.7.0'), 0);
  assert.equal(S.compareVersions('1.6.0', '1.7.0'), -1);
  assert.equal(S.compareVersions('2.0.0-rc.1', '2.0.0'), -1);
  assert.equal(S.compareVersions('2.0.0-rc.2', '2.0.0-rc.10'), -1);
  assert.equal(S.compareVersions('1.0.0-alpha', '1.0.0-1'), 1);
  assert.equal(S.compareVersions('garbage', '1.0.0'), null);
  assert.equal(S.compareVersions('1.0', '1.0.0'), null);
});

test('isNewer ignores pre-releases and invalid tags', () => {
  assert.equal(S.isNewer('v1.7.1', '1.7.0'), true);
  assert.equal(S.isNewer('v1.7.0', '1.7.0'), false);
  assert.equal(S.isNewer('v1.6.9', '1.7.0'), false);
  assert.equal(S.isNewer('v2.0.0-beta.1', '1.7.0'), false);
  assert.equal(S.isNewer('nightly', '1.7.0'), false);
  assert.equal(S.majorMinor('v1.7.3'), '1.7');
});

test('welcome is shown once per major.minor and respects opt-out', () => {
  let st = S.sanitizeState({});
  assert.equal(S.shouldShowWelcome(st, '1.7.0'), true);
  st = { ...st, welcomeSeen: '1.7' };
  assert.equal(S.shouldShowWelcome(st, '1.7.5'), false, 'patch release does not re-show');
  assert.equal(S.shouldShowWelcome(st, '1.8.0'), true, 'new minor shows again');
  assert.equal(S.shouldShowWelcome({ ...st, welcomeOptOut: true }, '1.8.0'), false);
  assert.equal(S.shouldShowWelcome(st, 'junk'), false);
});

test('balloon is announced once per version and only when enabled', () => {
  let st = S.sanitizeState({});
  assert.equal(S.shouldNotify(st, 'v1.8.0', '1.7.0'), true);
  st = { ...st, notifiedVersion: '1.8.0' };
  assert.equal(S.shouldNotify(st, 'v1.8.0', '1.7.0'), false, 'already told');
  assert.equal(S.shouldNotify(st, 'v1.9.0', '1.7.0'), true, 'a newer one is announced again');
  assert.equal(S.shouldNotify({ ...st, notifiedVersion: '', notifyEnabled: false }, 'v1.8.0', '1.7.0'), false);
  assert.equal(S.shouldNotify(S.sanitizeState({}), 'v1.7.0', '1.7.0'), false);
});

test('state store persists, survives corrupt files and drops unknown/wrong-typed fields', () => {
  const dir = tmp(), file = path.join(dir, 'state.json');
  const store = S.createStore(file, S.STATE_DEFAULTS, S.sanitizeState);
  assert.equal(store.get().notifyEnabled, true);
  store.set({ notifiedVersion: '1.8.0', welcomeSeen: '1.7', evil: 'x', familyOffered: 'yes' });
  const again = S.createStore(file, S.STATE_DEFAULTS, S.sanitizeState).get();
  assert.equal(again.notifiedVersion, '1.8.0');
  assert.equal(again.welcomeSeen, '1.7');
  assert.equal(again.familyOffered, false, 'wrong type ignored');
  assert.equal(again.evil, undefined);
  fs.writeFileSync(file, '{not json');
  assert.equal(S.createStore(file, S.STATE_DEFAULTS, S.sanitizeState).get().welcomeSeen, '');
  fs.rmSync(dir, { recursive: true, force: true });
});

const embedded = fs.readFileSync(path.join(__dirname, '..', 'suite-apps.json'), 'utf8');

test('the embedded fallback catalogue validates and contains waveframe', () => {
  const r = S.validateCatalogue(embedded);
  assert.equal(r.ok, true);
  assert.deepEqual(r.apps.map((a) => a.id).sort(), ['chronikologio', 'gearwin', 'kombos', 'newscrawler', 'opsis', 'waveframe'], 'the embedded family includes Chronikologio');
  const wf = r.apps.find((a) => a.id === 'waveframe');
  assert.ok(wf.tagline.el && wf.tagline.en && wf.capabilities.en.length >= 3);
});

test('trusted-URL checks accept both the new and the old account name, nothing else', () => {
  assert.equal(S.OWNER, 'gs-applabs');
  for (const o of ['gs-applabs', 'giorstergiopoulos-design']) {
    assert.equal(S.isRepoPageUrl(`https://github.com/${o}/waveframe/releases/tag/v1.7.0`, 'waveframe'), true, o);
    assert.equal(S.isTrustedReleaseDownload(`https://github.com/${o}/waveframe/releases/download/v2.0.0/Waveframe.Setup.2.0.0.exe`, 'waveframe'), true, o);
    assert.equal(S.validateCatalogue({ schema: 1, owner: o, apps: [] }).error, 'empty', o);
  }
  assert.equal(S.isTrustedReleaseDownload('https://github.com/someone-else/waveframe/releases/download/v2.0.0/x.exe', 'waveframe'), false);
});

test('catalogue validation rejects oversize, malformed, wrong schema/owner, empty', () => {
  assert.equal(S.validateCatalogue('x'.repeat(300 * 1024)).error, 'oversize');
  assert.equal(S.validateCatalogue('{nope').error, 'malformed');
  assert.equal(S.validateCatalogue('[]').error, 'malformed');
  assert.equal(S.validateCatalogue({ schema: 2, owner: S.OWNER, apps: [] }).error, 'schema');
  assert.equal(S.validateCatalogue({ schema: 1, owner: 'someone-else', apps: [{ id: 'a', name: 'A', repo: 'A' }] }).error, 'owner');
  assert.equal(S.validateCatalogue({ schema: 1, owner: S.OWNER, apps: [] }).error, 'empty');
});

test('catalogue validation skips bad apps, bad regexes and drops unknown fields', () => {
  const r = S.validateCatalogue({
    schema: 1, owner: S.OWNER, extra: 1,
    apps: [
      { id: 'ok', name: 'Ok', repo: 'Ok', installerAsset: '^a$', hack: '<script>', tagline: { en: 'x', xx: 'no', 'en-US': 'bad key' }, paths: ['%LocalAppData%\\a.exe'] },
      { id: 'BAD ID', name: 'x', repo: 'x' },
      { id: 'badrepo', name: 'x', repo: '../../etc' },
      { id: 'badre', name: 'x', repo: 'x', installerAsset: '(' },
      { id: 'ok', name: 'dup', repo: 'dup' },
      null,
    ],
  });
  assert.equal(r.ok, true);
  assert.deepEqual(r.apps.map((a) => a.id), ['ok', 'badre']);
  assert.equal(r.apps[0].hack, undefined);
  assert.deepEqual(Object.keys(r.apps[0].tagline).sort(), ['en', 'xx']);
  assert.equal(r.apps[1].installerAsset, null);
});

test('URL allow-list: https only, GitHub hosts only, no credentials, no odd ports', () => {
  assert.equal(S.isAllowedUrl(S.CATALOGUE_URL), true);
  assert.equal(S.isAllowedUrl('http://api.github.com/x'), false);
  assert.equal(S.isAllowedUrl('https://evil.example/x'), false);
  assert.equal(S.isAllowedUrl('https://github.com.evil.example/x'), false);
  assert.equal(S.isAllowedUrl('https://user:pw@github.com/x'), false);
  assert.equal(S.isAllowedUrl('https://github.com:8443/x'), false);
  assert.equal(S.isAllowedUrl('https://objects.githubusercontent.com/x'), false, 'asset CDN is only valid for downloads');
  assert.equal(S.isAllowedUrl('https://objects.githubusercontent.com/x', S.DOWNLOAD_OPTS), true);
  assert.equal(S.isAllowedUrl('https://githubusercontent.com/x', S.DOWNLOAD_OPTS), false);
  assert.equal(S.isAllowedUrl('not a url'), false);
  assert.equal(S.isRepoPageUrl(`https://github.com/${S.OWNER}/waveframe/releases/tag/v1.7.0`, 'waveframe'), true);
  assert.equal(S.isRepoPageUrl('https://github.com/attacker/waveframe/releases/tag/v1.7.0', 'waveframe'), false);
});

test('install detection: registry entries, word-boundary names, whitelisted env paths, fakes', () => {
  const reg = [
    'HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\abc',
    '    DisplayName    REG_SZ    Opsis Media Suite 1.6.0',
    '    DisplayVersion    REG_SZ    1.6.0',
  ].join('\r\n');
  const entries = S.parseUninstallOutput(reg);
  assert.equal(entries.length, 1);
  const apps = S.validateCatalogue(embedded).apps;
  const env = { LocalAppData: 'C:\\Users\\u\\AppData\\Local', ProgramFiles: 'C:\\Program Files' };
  const wf = S.findInstalled(apps.find((a) => a.id === 'waveframe'), { entries, exists: () => false, env });
  assert.deepEqual([wf.installed, wf.version], [true, '1.6.0']);
  const opsisVsSuite = S.findInstalled(apps.find((a) => a.id === 'opsis'), { entries: [entries[0]], exists: () => false, env });
  assert.equal(opsisVsSuite.installed, false, '"Opsis" must not match "Opsis Media Suite"');
  const opsis = S.findInstalled(apps.find((a) => a.id === 'opsis'), { entries, exists: () => false, env });
  assert.equal(opsis.installed, false, '"Opsis" must not match "Opsis Media Suite"');
  const exe = 'C:\\Users\\u\\AppData\\Local\\Programs\\Kombos\\Kombos.exe';
  const byPath = S.findInstalled(apps.find((a) => a.id === 'kombos'), { entries: [], exists: (p) => p === exe, env });
  assert.deepEqual([byPath.installed, byPath.version, byPath.exePath], [true, '', exe]);
  assert.equal(S.expandInstallPath('%USERPROFILE%\\x.exe', { USERPROFILE: 'C:\\u' }), null, 'non-whitelisted variable');
  assert.equal(S.expandInstallPath('%LocalAppData%\\..\\..\\Windows\\x.exe', env), null, 'path traversal');
  assert.equal(S.expandInstallPath('%LocalAppData%\\x.bat', env), null, 'only .exe');
  assert.equal(S.expandInstallPath('\\\\server\\share\\x.exe', env), null, 'UNC / relative');
});

const release = (over = {}) => ({
  tag_name: 'v1.7.0', html_url: `https://github.com/${S.OWNER}/waveframe/releases/tag/v1.7.0`, draft: false, prerelease: false,
  assets: [
    { name: 'Waveframe.Setup.1.7.0.exe', size: 5, digest: 'sha256:' + 'a'.repeat(64), browser_download_url: `https://github.com/${S.OWNER}/waveframe/releases/download/v1.7.0/Waveframe.Setup.1.7.0.exe` },
    { name: 'evil.exe', size: 5, browser_download_url: 'https://evil.example/evil.exe' },
  ], ...over,
});

test('release trimming ignores drafts/pre-releases/foreign hosts and picks the installer by regex', () => {
  assert.equal(S.trimRelease(release({ draft: true }), 'waveframe'), null);
  assert.equal(S.trimRelease(release({ prerelease: true }), 'waveframe'), null);
  assert.equal(S.trimRelease(release({ html_url: 'https://evil.example/r' }), 'waveframe'), null);
  const r = S.trimRelease(release(), 'waveframe');
  assert.equal(r.version, '1.7.0');
  assert.equal(r.assets.length, 1, 'asset on a foreign host is dropped');
  const app = S.validateCatalogue(embedded).apps.find((a) => a.id === 'waveframe');
  assert.equal(S.pickInstaller(r, app).name, 'Waveframe.Setup.1.7.0.exe');
  assert.equal(S.digestSha256(S.pickInstaller(r, app)), 'a'.repeat(64));
  assert.equal(S.digestSha256({ digest: 'md5:abc' }), null);
});

test('checksum text parsing and comparison', () => {
  const h = 'ab'.repeat(32);
  assert.equal(S.parseChecksumText(`${h}\n`, 'x.exe'), h);
  assert.equal(S.parseChecksumText(`${h.toUpperCase()}  x.exe`, 'x.exe'), h);
  assert.equal(S.parseChecksumText(`${h} *other.exe`, 'x.exe'), null);
  assert.equal(S.parseChecksumText('nothing here', 'x.exe'), null);
  assert.equal(S.sha256Matches(h, h.toUpperCase()), true);
  assert.equal(S.sha256Matches(h, 'cd'.repeat(32)), false);
  assert.equal(S.sha256Matches(h, 'short'), false);
});

function server(handler) {
  return new Promise((resolve) => {
    const srv = http.createServer(handler).listen(0, '127.0.0.1', () => resolve({ srv, base: `http://127.0.0.1:${srv.address().port}` }));
  });
}

test('SHA-256 verified download: match is kept, mismatch is refused and deleted', async () => {
  const payload = crypto.randomBytes(200000);
  const { srv, base } = await server((req, res) => { res.writeHead(200, { 'content-length': payload.length }); res.end(payload); });
  const hostOk = (u) => u.startsWith(base);
  const dir = tmp();
  try {
    const good = await S.downloadVerified(base + '/a', path.join(dir, 'a.exe'), { expectedSha256: sha(payload), expectedSize: payload.length, lib: http, hostOk });
    assert.equal(good.sha256, sha(payload));
    assert.equal(fs.existsSync(path.join(dir, 'a.exe')), true);
    await assert.rejects(S.downloadVerified(base + '/a', path.join(dir, 'b.exe'), { expectedSha256: 'f'.repeat(64), lib: http, hostOk }), { code: 'sha-mismatch' });
    assert.equal(fs.existsSync(path.join(dir, 'b.exe')), false, 'corrupt file removed');
    await assert.rejects(S.downloadVerified(base + '/a', path.join(dir, 'c.exe'), { expectedSha256: sha(payload), expectedSize: 123, lib: http, hostOk }), { code: 'size-mismatch' });
    await assert.rejects(S.downloadVerified(base + '/a', path.join(dir, 'd.exe'), { expectedSha256: '', lib: http, hostOk }), { code: 'no-checksum' });
    await assert.rejects(S.downloadVerified(base + '/a', path.join(dir, 'e.exe'), { expectedSha256: sha(payload), maxBytes: 1000, lib: http, hostOk }), { code: 'size-mismatch' });
    await assert.rejects(S.downloadVerified('https://evil.example/a', path.join(dir, 'f.exe'), { expectedSha256: sha(payload) }), { code: 'bad-host' });
  } finally { srv.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('httpGet: size cap (declared and streamed), 304, errors, redirect to a bad host', async () => {
  const big = Buffer.alloc(5000, 1);
  const { srv, base } = await server((req, res) => {
    if (req.url === '/big') { res.writeHead(200, { 'content-length': big.length }); return res.end(big); }
    if (req.url === '/chunked') { res.writeHead(200); res.write(big); return res.end(big); }
    if (req.url === '/304') { res.writeHead(304); return res.end(); }
    if (req.url === '/redir') { res.writeHead(302, { location: 'http://evil.example/x' }); return res.end(); }
    if (req.url === '/ok') { res.writeHead(200, { etag: '"e1"' }); return res.end('{"a":1}'); }
    res.writeHead(404); res.end();
  });
  const hostOk = (u) => u.startsWith(base);
  try {
    await assert.rejects(S.httpGet(base + '/big', { lib: http, hostOk, maxBytes: 1000 }), { code: 'too-large' });
    await assert.rejects(S.httpGet(base + '/chunked', { lib: http, hostOk, maxBytes: 1000 }), { code: 'too-large' });
    assert.equal((await S.httpGet(base + '/304', { lib: http, hostOk })).status, 304);
    await assert.rejects(S.httpGet(base + '/nope', { lib: http, hostOk }), { code: 'http-404' });
    await assert.rejects(S.httpGet(base + '/redir', { lib: http, hostOk }), { code: 'bad-host' });
    const ok = await S.httpGet(base + '/ok', { lib: http, hostOk });
    assert.equal(ok.headers.etag, '"e1"');
    assert.equal(JSON.parse(ok.body).a, 1);
    await assert.rejects(S.httpGet('https://evil.example/', {}), { code: 'bad-host' });
  } finally { srv.close(); }
});

test('every app of the catalogue resolves to an embedded icon (waveframe draws its own); icons are real PNGs', () => {
  const apps = S.validateCatalogue(embedded).apps;
  for (const a of apps) {
    if (a.id === 'waveframe') continue;
    const f = path.join(__dirname, '..', 'renderer', 'appicons', `${a.id}.png`);
    assert.ok(fs.existsSync(f), `missing icon for ${a.id}`);
    const b = fs.readFileSync(f);
    assert.equal(b.slice(1, 4).toString(), 'PNG', `${a.id} is not a PNG`);
    assert.ok(b.readUInt32BE(16) >= 96 && b.readUInt32BE(20) >= 96, `${a.id} icon too small for 200 % DPI`);
  }
});

test('install detection uses the uninstall names and paths of the catalogue (Opsis = "Opsis - Desktop Customization")', () => {
  const apps = S.validateCatalogue(embedded).apps;
  const opsis = apps.find((a) => a.id === 'opsis');
  assert.equal(opsis.uninstallDisplayName, 'Opsis - Desktop Customization');
  const env = { LocalAppData: 'C:\\Users\\u\\AppData\\Local', ProgramFiles: 'C:\\Program Files' };
  const entries = [{ displayName: 'Opsis - Desktop Customization', displayVersion: '2.1.3' }];
  assert.deepEqual(S.findInstalled(opsis, { entries, exists: () => false, env }).version, '2.1.3');
  const byPath = S.findInstalled(opsis, { entries: [], exists: (p) => p === 'C:\\Program Files\\Opsis - Desktop Customization\\Opsis.exe', env });
  assert.equal(byPath.installed, true);
});

// ---- update mechanism (same flow as the Opsis News Crawler: balloon once per version, skip version, SHA-256, silent install) ----

test('"Skip this version" silences exactly that version; a newer one is announced again', () => {
  const st = S.sanitizeState({ skippedVersion: '2.0.0' });
  assert.equal(S.shouldNotify(st, 'v2.0.0', '1.9.1'), false);
  assert.equal(S.shouldNotify(st, 'v2.0.1', '1.9.1'), true);
  assert.equal(S.sanitizeState({ skippedVersion: 5 }).skippedVersion, '', 'wrong type is dropped');
});

test('only files of this repository\'s own releases may be downloaded as an update', () => {
  const ok = 'https://github.com/' + S.OWNER + '/waveframe/releases/download/v2.0.0/Waveframe.Setup.2.0.0.exe';
  assert.equal(S.isTrustedReleaseDownload(ok, 'waveframe'), true);
  assert.equal(S.isTrustedReleaseDownload(ok.replace('waveframe/releases', 'other/releases'), 'waveframe'), false);
  assert.equal(S.isTrustedReleaseDownload('https://evil.example/' + S.OWNER + '/waveframe/releases/download/x.exe', 'waveframe'), false);
  assert.equal(S.isTrustedReleaseDownload(ok.replace('https', 'http'), 'waveframe'), false);
  assert.equal(S.isTrustedReleaseDownload('https://github.com/' + S.OWNER + '/waveframe/archive/main.zip', 'waveframe'), false);
});

test('release notes are kept (capped) and the .sha256 asset next to the installer is found', () => {
  const rel = S.trimRelease({
    tag_name: 'v2.0.0', html_url: 'https://github.com/' + S.OWNER + '/waveframe/releases/tag/v2.0.0', draft: false, prerelease: false, body: 'x'.repeat(9000),
    assets: [
      { name: 'Waveframe.Setup.2.0.0.exe', size: 5, browser_download_url: 'https://github.com/' + S.OWNER + '/waveframe/releases/download/v2.0.0/Waveframe.Setup.2.0.0.exe' },
      { name: 'Waveframe.Setup.2.0.0.exe.sha256', size: 90, browser_download_url: 'https://github.com/' + S.OWNER + '/waveframe/releases/download/v2.0.0/Waveframe.Setup.2.0.0.exe.sha256' },
    ],
  }, 'waveframe');
  assert.equal(rel.notes.length, 4000);
  assert.equal(S.findChecksumAsset(rel, 'Waveframe.Setup.2.0.0.exe').name, 'Waveframe.Setup.2.0.0.exe.sha256');
  assert.equal(S.findChecksumAsset(rel, 'nope.exe'), null);
});

test('no balloon while a game / full-screen app / presentation is in front (SHQueryUserNotificationState 2, 3, 4)', () => {
  for (const n of [2, 3, 4]) assert.equal(S.isBusyNotificationState(n), true);
  for (const n of [0, 1, 5, 6, 7, NaN]) assert.equal(S.isBusyNotificationState(n), false);
  assert.match(S.FULLSCREEN_PS, /SHQueryUserNotificationState/);
});

test('update helper script: waits for the app, re-checks the SHA-256, runs the setup silently, restarts the app; quotes safely', () => {
  const script = S.buildUpdateScript({ pid: 4242, setupPath: "C:\\Users\\o'brien\\update\\Waveframe.Setup.exe", sha256: 'AB'.repeat(32), exePaths: ['C:\\Program Files\\Waveframe\\Waveframe.exe', 'C:\\old\\Waveframe.exe'] });
  assert.match(script, /Wait-Process -Id 4242/);
  assert.match(script, /Get-FileHash -LiteralPath 'C:\\Users\\o''brien\\update\\Waveframe\.Setup\.exe' -Algorithm SHA256/);
  assert.ok(script.includes("'" + 'ab'.repeat(32) + "'"), 'expected hash is lower-cased');
  assert.match(script, /'\/SILENT','\/SUPPRESSMSGBOXES','\/NORESTART','\/CLOSEAPPLICATIONS'/);
  assert.match(script, /exit 2/, 'a hash mismatch aborts');
  assert.match(script, /if \(\$p\.ExitCode -eq 0 -and \$exe\)/, 'the app is only restarted after a successful install');
  assert.match(script, /@\('C:\\Program Files\\Waveframe\\Waveframe\.exe','C:\\old\\Waveframe\.exe'\)/, 'the new Program Files location is tried first');
  assert.throws(() => S.buildUpdateScript({ pid: '1; calc', setupPath: 'x', sha256: 'a'.repeat(64), exePaths: ['y'] }));
  assert.throws(() => S.buildUpdateScript({ pid: 1, setupPath: 'x', sha256: 'zz', exePaths: ['y'] }));
  assert.equal(S.psQuote("a'b"), "'a''b'");
});


test('repository rename: waveframe and OpsisMediaSuite are the same repository for release pages and update downloads (2.3.2)', () => {
  const dl = (repo, tag = 'v2.3.1') => `https://github.com/${S.OWNER}/${repo}/releases/download/${tag}/OpsisMediaSuite-Setup-2.3.1.exe`;
  for (const self of ['OpsisMediaSuite', 'waveframe']) {
    for (const url of [dl('OpsisMediaSuite'), dl('waveframe'), dl('opsismediasuite')]) assert.equal(S.isTrustedReleaseDownload(url, self), true, url + ' vs ' + self);
    assert.equal(S.isRepoPageUrl(`https://github.com/${S.OWNER}/OpsisMediaSuite/releases/tag/v2.3.1`, self), true);
    assert.equal(S.isRepoPageUrl(`https://github.com/${S.OWNER}/waveframe/releases/tag/v2.3.1`, self), true);
  }
  assert.equal(S.SELF_REPO, 'OpsisMediaSuite');
  assert.equal(S.isTrustedReleaseDownload(dl('OpsisMediaSuiteX'), 'OpsisMediaSuite'), false, 'a longer name is another repository');
  assert.equal(S.isTrustedReleaseDownload(dl('Opsis'), 'OpsisMediaSuite'), false);
  assert.equal(S.isTrustedReleaseDownload(dl('OpsisMediaSuite').replace(S.OWNER, 'attacker'), 'OpsisMediaSuite'), false);
  assert.equal(S.isRepoPageUrl(`https://github.com/${S.OWNER}/OpsisMediaPlayerPro/releases`, 'OpsisMediaSuite'), false);
  const rel = { tag_name: 'v2.3.1', html_url: `https://github.com/${S.OWNER}/OpsisMediaSuite/releases/tag/v2.3.1`, draft: false, prerelease: false, body: '', assets: [
    { name: 'OpsisMediaSuite-2.3.1.exe', size: 1, browser_download_url: dl('OpsisMediaSuite').replace('Setup-', '') },
    { name: 'OpsisMediaSuite-Setup-2.3.1.exe', size: 1, digest: 'sha256:' + 'b'.repeat(64), browser_download_url: dl('OpsisMediaSuite') },
    { name: 'Waveframe.Setup.2.3.1.exe', size: 1, digest: 'sha256:' + 'b'.repeat(64), browser_download_url: dl('OpsisMediaSuite').replace('OpsisMediaSuite-Setup', 'Waveframe.Setup') } ] };
  const tr = S.trimRelease(rel, 'waveframe');     // what the 2.2.0 / 2.3.1 clients ask for
  assert.ok(tr, 'a release whose URLs carry the new repository name is accepted when asked for by the old name');
  assert.equal(S.pickInstaller(tr, S.validateCatalogue(embedded).apps.find((a) => a.id === 'waveframe')).name, 'OpsisMediaSuite-Setup-2.3.1.exe', 'the portable exe is never picked');
});

test('shared state writer preserves previous bytes and cleans only owned scratch on failure',()=>{
 const {atomicWrite}=require('../atomic-write'),dir=tmp(),file=path.join(dir,'state.json');
 try{
  fs.writeFileSync(file,'old');fs.writeFileSync(file+'.tmp','unrelated');
  const io=Object.create(fs);io.renameSync=()=>{throw Error('simulated publish failure');};
  assert.throws(()=>atomicWrite(file,'new',{io}),/publish failure/);
  assert.equal(fs.readFileSync(file,'utf8'),'old');
  assert.deepEqual(fs.readdirSync(dir).sort(),['state.json','state.json.tmp']);
  atomicWrite(file,'new');assert.equal(fs.readFileSync(file,'utf8'),'new');
  const link=path.join(dir,'linked.json');fs.linkSync(file,link);
  assert.throws(()=>atomicWrite(file,'bad'),/unsafe-state-destination/);
  assert.equal(fs.readFileSync(link,'utf8'),'new');
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});


test('exact self-update asset and checksum identity rejects duplicate or mismatched release', () => {
  const tag = 'v9.1.2';
  const asset = {name: 'OpsisMediaSuite-Setup-9.1.2.exe', url: 'https://github.com/'+S.OWNER+'/OpsisMediaSuite/releases/download/'+tag+'/OpsisMediaSuite-Setup-9.1.2.exe'};
  assert.equal(S.isExactReleaseAsset(asset, tag, 'OpsisMediaSuite'), true);
  assert.equal(S.isExactReleaseAsset({...asset,url:asset.url+'?x=1'},tag,'OpsisMediaSuite'),false);
  assert.equal(S.isExactReleaseAsset(asset,'v9.1.3','OpsisMediaSuite'),false);
  assert.equal(S.isExactReleaseAsset({...asset,name:'other.exe'},tag,'OpsisMediaSuite'),false);
  const app = {id:'waveframe',installerAsset:'^OpsisMediaSuite-Setup-.*[.]exe$'};
  assert.equal(S.pickInstaller({assets:[asset,asset]},app),null);
  const ck = {name:asset.name+'.sha256'};
  assert.equal(S.findChecksumAsset({assets:[ck,ck]},asset.name),null);
});


test('suite download cancellation drains the stream and removes only its own partial file', async () => {
  const payload = Buffer.alloc(32768, 7);
  const { srv, base } = await server((req, res) => {
    res.writeHead(200, { 'content-length': payload.length * 2 });
    res.write(payload);
    const timer = setTimeout(() => res.end(payload), 2000);
    res.on('close', () => clearTimeout(timer));
  });
  const dir = tmp(), dest = path.join(dir, 'cancel.exe'), existing = path.join(dir, 'existing.exe');
  const hostOk = u => u.startsWith(base), ctl = new AbortController();
  const opts = { expectedSha256: sha(Buffer.concat([payload,payload])), expectedSize: payload.length * 2, lib: http, hostOk };
  try {
    fs.writeFileSync(existing, 'preserve');
    await assert.rejects(S.downloadVerified(base + '/a', existing, opts), { code: 'destination-exists' });
    assert.equal(fs.readFileSync(existing, 'utf8'), 'preserve');
    await assert.rejects(S.downloadVerified(base + '/a', dest, { ...opts, signal: ctl.signal, onProgress: () => ctl.abort() }), { code: 'cancelled' });
    assert.equal(fs.existsSync(dest), false);
    await assert.rejects(S.httpGet(base + '/a', { lib: http, hostOk, signal: ctl.signal }), { code: 'cancelled' });
    await assert.rejects(S.downloadVerified(base + '/a', existing, { ...opts, signal: ctl.signal }), { code: 'cancelled' });
    assert.equal(fs.readFileSync(existing, 'utf8'), 'preserve');
  } finally { srv.closeAllConnections(); srv.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('central main catalogue aliases Media Suite and detects DLLs without launching them',()=>{
 const env={AppData:'C:\\Users\\u\\AppData\\Roaming'};
 const plugin=env.AppData+'\\Opsis\\plugins\\Crawler.dll';
 const raw={schema:1,owner:'gs-applabs',apps:[
  {id:'mediasuite',repo:'OpsisMediaSuite',name:'OPSIS Media Suite',installerAsset:'^OpsisMediaSuite-Setup-.*\\.exe$'},
  {id:'waveframe',repo:'OpsisMediaSuite',name:'Duplicate'},
  {id:'newscrawler',repo:'OpsisNewsCrawler',name:'Crawler',paths:['%AppData%\\Opsis\\plugins\\Crawler.dll']},
  {id:'mediasuite',repo:'GearWin',name:'Invalid alias'}]};
 const parsed=S.validateCatalogue(raw);assert.equal(parsed.ok,true);assert.deepEqual(parsed.apps.map(a=>a.id),['waveframe','newscrawler']);
 const crawler=parsed.apps[1];assert.deepEqual(crawler.paths,[]);assert.equal(S.findInstalled(crawler,{env,exists:p=>p===plugin}).installed,true);
 assert.equal(S.findInstalled(crawler,{env,exists:p=>p===plugin}).exePath,null);
 assert.equal(S.expandInstallPath(plugin,env),null);assert.equal(S.expandInstallPath(plugin,env,true),plugin);
 assert.equal(S.expandInstallPath('%AppData%\\file.exe:stream.exe',env),null);
 assert.match(S.CATALOGUE_URL,/\/main\/suite\/apps\.json$/);
});
test('installer selectors accept bounded literal forms and reject executable regex syntax',()=>{
 const assets=[{name:'OpsisMediaSuite-Setup-3.0.0.exe'},{name:'Waveframe.Setup.2.4.2.exe'},{name:'portable.exe'}];
 const app=installerAsset=>({id:'waveframe',installerAsset});
 assert.equal(S.pickInstaller({assets},app('^(OpsisMediaSuite-Setup-|Waveframe\\.Setup\\.).*\\.exe$')).name,assets[0].name);
 assert.equal(S.pickInstaller({assets},app('^OpsisMediaSuite-Setup-.*[.]exe$')).name,assets[0].name);
 for(const pattern of ['^(a+)+$','^.*\\.exe$','^(.+|.+)\\.exe$','^a{1,100}$','^foo(?=bar)$'])assert.equal(S.pickInstaller({assets},app(pattern)),null);
 assert.equal(S.pickInstaller({assets:[assets[0],assets[0]]},app('^OpsisMediaSuite-Setup-.*\\.exe$')),null);
});

// 3.0.0 capped the self-update at 200 MiB while its own installer is 290 MiB, so no update could ever be installed.
test('the installer download limit is the shared one and leaves room above the real installer size', () => {
  const main = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'suite-main.js'), 'utf8');
  for (const call of main.split('S.downloadVerified(').slice(1)) assert.doesNotMatch(call.slice(0, 300), /maxBytes/);
  const lifecycle = require('node:fs').readFileSync(require('node:path').join(__dirname, 'installer-lifecycle.ps1'), 'utf8');
  assert.match(lifecycle, /INSTALLER_MAX_BYTES/);
});

test('all six embedded family cards have descriptions in the 20 supported languages',()=>{
 const apps=S.validateCatalogue(embedded).apps;
 assert.equal(apps.length,6);
 const languages=['el','en','fr','de','es','it','pt','ru','tr','pl','nl','sv','da','no','fi','cs','sk','hu','ro','uk'];
 for(const a of apps)for(const lang of languages){
   const text=S.selectCatalogueText(a,lang);
   assert.equal(text.taglineLang,lang,a.id);
   assert.equal(text.bulletsLang,lang,a.id);
   assert.ok(text.tagline&&text.bullets.length>=2,a.id+':'+lang);
 }
 const chron=apps.find(a=>a.id==='chronikologio');
 assert.equal(chron.repo,'san-shmera');
 assert.ok(chron.paths.every(x=>x.endsWith('Chronikologio.exe')));
});
test('remote family translations are preferred; bundled copy only fills unchanged source text',()=>{
 const bundled=S.validateCatalogue(embedded).apps.find(a=>a.id==='gearwin');
 const remote={...bundled,tagline:{en:bundled.tagline.en},capabilities:{en:bundled.capabilities.en}};
 assert.equal(S.selectCatalogueText(remote,'de',bundled).taglineLang,'de');
 assert.equal(S.selectCatalogueText(remote,'de',bundled).bulletsLang,'de');
 const changed={...remote,tagline:{en:'New English text'},capabilities:{en:['New capability']}};
 assert.deepEqual(S.selectCatalogueText(changed,'de',bundled),{tagline:'New English text',taglineLang:'en',bullets:['New capability'],bulletsLang:'en'});
 const supplied={...changed,tagline:{en:'New English text',de:'Neue Beschreibung'}};
 assert.equal(S.selectCatalogueText(supplied,'de',bundled).tagline,'Neue Beschreibung');
 assert.equal(S.selectCatalogueText({...remote,repo:'Other'},'de',bundled).taglineLang,'en');
});
