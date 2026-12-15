#!/usr/bin/env python3
"""Führt jede tools/check_*.py zweimal aus: aktueller Stand, dann --prove."""
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def run(cmd):
    print('+', ' '.join(cmd), flush=True)
    return subprocess.run(cmd, cwd=ROOT).returncode


def main():
    failed = 0
    scripts = sorted((ROOT / 'tools').glob('check_*.py'))
    if not scripts:
        print('Keine tools/check_*.py gefunden.')
        return 1
    for script in scripts:
        failed |= run([sys.executable, str(script)])
        failed |= run([sys.executable, str(script), '--prove'])
    for rel in ('tools/test_format.mjs', 'tools/test_assessment_roundtrip.mjs'):
        path = ROOT / rel
        if path.exists():
            failed |= run(['node', str(path)])
    failed |= run([sys.executable, 'tools/test_tagesbefund.py', '-v'])
    failed |= run([sys.executable, '-m', 'unittest', 'discover', '-s', 'export/tests', '-v'])
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main())
