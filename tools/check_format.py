#!/usr/bin/env python3
"""Zahlenformat und Tagesabstand stehen in lib.js (GesundheitLib.parts, GesundheitLib.nf, GesundheitLib.dayDiff)."""
import re
import subprocess
import sys
import tarfile
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PROVE = 'eb2fa23'
NAME = re.compile(r'^[A-Za-z0-9_./-]+$')


def violations(files):
    found = []
    for path, text in files:
        if path == 'lib.js':
            continue
        for i, line in enumerate(text.splitlines(), 1):
            for kind in ('parts', 'dayDiff'):
                if re.search(rf'\bfunction\s+{kind}\b', line) or (
                    re.search(rf'\b{kind}\s*=', line) and f'.{kind}' not in line
                ):
                    found.append(
                        f'{path}:{i}: {line.strip()} — {kind} kommt aus lib.js '
                        f'(GesundheitLib.{kind}). Hier nicht noch einmal hinschreiben.'
                    )
            if re.search(r'\bDIGITS\s*=', line):
                found.append(
                    f'{path}:{i}: {line.strip()} — die Einheiten-Tabelle DIGITS steht in lib.js, neben GesundheitLib.parts.'
                )
    return found


def tracked_js(root):
    out = subprocess.check_output(['git', 'ls-files', '*.js'], cwd=root, text=True)
    files = []
    for rel in out.splitlines():
        files.append((rel, (root / rel).read_text(encoding='utf-8')))
    return files


def at_rev(rev):
    if not NAME.fullmatch(rev):
        raise SystemExit('Ungültiger Commit')
    raw = subprocess.check_output(['git', 'archive', rev], cwd=ROOT)
    buf = tempfile.SpooledTemporaryFile(max_size=8_000_000)
    buf.write(raw)
    buf.seek(0)
    files = []
    with tarfile.open(fileobj=buf, mode='r|') as tar:
        for member in tar:
            if not member.isfile() or not member.name.endswith('.js'):
                continue
            files.append((member.name, tar.extractfile(member).read().decode('utf-8')))
    return files


def main():
    if '--prove' in sys.argv:
        found = violations(at_rev(PROVE))
        if not found:
            print(f'Die Prüfung erkennt {PROVE} nicht.')
            return 1
        print(f'Beweis {PROVE}: {len(found)} Treffer. {found[0]}')
        return 0
    found = violations(tracked_js(ROOT))
    if found:
        print('\n'.join(found))
        return 1
    print('ok Format')
    return 0


if __name__ == '__main__':
    sys.exit(main())
