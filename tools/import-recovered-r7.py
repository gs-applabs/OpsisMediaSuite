#!/usr/bin/env python3
"""Verify the recovered R7 ZIP and optionally create an isolated Git candidate.

Run from a checkout containing this tool:
  python tools/import-recovered-r7.py /path/to/Spectrum-R7-Recovered.zip
  python tools/import-recovered-r7.py /path/to/Spectrum-R7-Recovered.zip --create-candidate
The second command prints a detached commit SHA. Review it, test it, and
cherry-pick it explicitly. Neither command changes HEAD, the normal index,
working-tree files, the approved R6 blobs, or a remote ref.
"""
import argparse
import hashlib
import os
from pathlib import Path
import subprocess
import tempfile
import zipfile

ARCHIVE = '31c3439cf6040eadb147818cd1600f61294ccc3db6f9ec366f18e3919b5fbd99'
ICON = '1d7e0639bc33b8c5cc45fc62825571fb694c115fc20cd62c0747c03a3ca7ada7'
R6 = '248b4d5c282f57f25a47b768d4fe4edf62be6f22d2fc99f20a5dfbf690089e20'
MEDIA = {
    'Media-Suite.mp4': ('renderer/intro/intro-r7.mp4', 6423632,
        'cb0377c56cab8c0bf358e11e8b6994d701203d6ad0deefc3b80ebeaf2e0465a2'),
    'posters/Media-Suite.png': ('renderer/intro/poster-r7.png', 588636,
        '4de731a43ab9df8779f7d43809ef2e41e3ce1462315ecfebfed62ce8eedcf7af'),
}


def require(condition, message):
    if not condition:
        raise ValueError(message)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def file_digest(path):
    h = hashlib.sha256()
    with path.open('rb') as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b''):
            h.update(chunk)
    return h.hexdigest()


def read_assets(archive):
    require(archive.stat().st_size == 76961007, 'unexpected ZIP size')
    require(file_digest(archive) == ARCHIVE, 'unexpected ZIP SHA-256')
    result = {}
    with zipfile.ZipFile(archive) as z:
        for member, (target, size, sha) in MEDIA.items():
            entries = [i for i in z.infolist() if i.filename == member]
            require(len(entries) == 1 and entries[0].file_size == size, 'invalid member: ' + member)
            data = z.read(entries[0])
            require(digest(data) == sha, 'member digest mismatch: ' + member)
            result[target] = data
    return result


def git(*args, data=None, env=None):
    return subprocess.run(['git', *args], input=data, stdout=subprocess.PIPE,
                          check=True, env=env).stdout


def current(head, path):
    return git('show', head + ':' + path)


def replace_once(data, old, new, path):
    require(data.count(old) == 1, 'source contract changed: ' + path)
    return data.replace(old, new, 1)


def candidate_changes(head, assets):
    require(digest(current(head, 'icon.ico')) == ICON, 'active icon does not match R7')
    require(digest(current(head, 'renderer/intro/intro.webm')) == R6, 'approved R6 changed')
    for target in assets:
        require(not git('ls-tree', head, '--', target).strip(), 'R7 target already exists: ' + target)
    changes = dict(assets)
    path = 'renderer/intro/index.html'
    changes[path] = replace_once(current(head, path),
        b'src="intro.webm" poster="poster.png"',
        b'src="intro-r7.mp4" poster="poster-r7.png"', path)
    path = 'intro-main.js'
    changes[path] = replace_once(current(head, path),
        b"if(!fs.existsSync(path.join(folder,'intro.webm')))",
        b"if(!fs.existsSync(path.join(folder,'intro-r7.mp4'))||!fs.existsSync(path.join(folder,'poster-r7.png')))", path)
    path = 'test/intro.test.js'
    old = current(head, path)
    require(R6.encode() in old and b'R7 recovered candidate' not in old, 'intro test contract changed')
    extra = "\n// R6 remains independently hash-pinned above. R7 is the selected recovered candidate.\n"
    extra += "test('R7 recovered candidate is exact and selected by the isolated player',()=>{\n"
    for _, (target, _, sha) in MEDIA.items():
        extra += " assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(root,'" + target + "'))).digest('hex'),'" + sha + "');\n"
    extra += """ assert.ok(read('renderer/intro/index.html').includes('src="intro-r7.mp4" poster="poster-r7.png"'));
 assert.ok(read('intro-main.js').includes("path.join(folder,'intro-r7.mp4')"));
 assert.ok(read('intro-main.js').includes("path.join(folder,'poster-r7.png')"));
});
"""
    changes[path] = old.rstrip(b'\n') + b'\n' + extra.encode()
    return changes


def detached_commit(head, changes):
    # All objects are created in a disposable index. No worktree/index/ref update.
    with tempfile.TemporaryDirectory(prefix='opsis-r7-index-') as tmp:
        env = dict(os.environ, GIT_INDEX_FILE=str(Path(tmp) / 'index'))
        git('read-tree', head, env=env)
        for path, data in changes.items():
            sha = git('hash-object', '-w', '--stdin', data=data, env=env).decode().strip()
            git('update-index', '--add', '--cacheinfo', '100644,' + sha + ',' + path, env=env)
        tree = git('write-tree', env=env).decode().strip()
        require(git('rev-parse', 'HEAD').decode().strip() == head, 'HEAD advanced during import')
        return git('commit-tree', tree, '-p', head, '-m',
                   'R4.1: admit exact recovered Spectrum R7 Media Suite candidate',
                   env=env).decode().strip()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive', type=Path)
    parser.add_argument('--create-candidate', action='store_true')
    args = parser.parse_args()
    assets = read_assets(args.archive.resolve())
    head = git('rev-parse', 'HEAD').decode().strip()
    changes = candidate_changes(head, assets)
    print('Verified exact ZIP, both assets, active icon, approved R6 and source contracts.')
    print('Candidate paths:', ', '.join(sorted(changes)))
    if args.create_candidate:
        print('Detached candidate commit:', detached_commit(head, changes))
        print('No ref moved. Review, run node --test test/intro.test.js in a candidate worktree, then runtime/installer QA.')


if __name__ == '__main__':
    main()
