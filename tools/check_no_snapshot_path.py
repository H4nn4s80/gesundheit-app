#!/usr/bin/env python3
"""Der laufende Export liest keine lokalen Snapshot-Ordner. Neue Werte kommen aus sources.py."""
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
NEEDLE = '/' + 'workspace' + '/'
PROVE = '6c1d1bc'


def hits(rev=None):
    cmd = ['git', 'grep', '-n', '-I', '-F', NEEDLE]
    if rev:
        cmd.append(rev)
    cmd += ['--', ':!tools/check_no_snapshot_path.py']
    result = subprocess.run(cmd, cwd=ROOT, text=True, capture_output=True)
    if result.returncode == 1:
        return []
    if result.returncode != 0:
        raise SystemExit(result.stderr.strip() or 'git grep fehlgeschlagen')
    return [line for line in result.stdout.splitlines() if line.strip()]


def main():
    if '--prove' in sys.argv:
        found = hits(PROVE)
        if not found:
            print(f'Die Prüfung erkennt {PROVE} nicht.')
            return 1
        print(f'Beweis {PROVE}: {len(found)} Treffer. {found[0][:200]}')
        return 0
    found = hits()
    if found:
        print('Lokale Snapshot-Ordner gehören nicht ins Repo. Der laufende Export holt die Werte in sources.py.')
        print('\n'.join(found))
        return 1
    print('ok keine Snapshot-Pfade')
    return 0


if __name__ == '__main__':
    sys.exit(main())
