#!/usr/bin/env python3
"""Verschlüsselt eine Coach-Beurteilung ins Umschlagformat gesundheit-v1.

Die Klartext-JSON bleibt nur lokal. Das Passwort kommt aus der Umgebungsvariable
GESUNDHEIT_APP_PASSWORT (dieselbe Zeichenkette wie für data.enc.json) und wird
weder ausgegeben noch als Argument entgegengenommen.

Jedes Siegel bekommt ein eigenes Salt und einen neuen IV. Die App leitet den
Schlüssel nach dem normalen Entsperren aus dem gemerkten PBKDF2-Basisschlüssel
ab und fragt nicht noch einmal nach dem Passwort.

Aufruf:
  GESUNDHEIT_APP_PASSWORT='…' python3 tools/seal_assessment.py beurteilung.json -o assessment.enc.json
  GESUNDHEIT_APP_PASSWORT='…' python3 tools/seal_assessment.py beurteilung.json
  GESUNDHEIT_APP_PASSWORT='…' python3 tools/seal_assessment.py - < beurteilung.json
"""
import argparse
import base64
import json
import os
import secrets
import sys
from pathlib import Path

from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC

ITERATIONS = 600_000
AAD = b'gesundheit-assessment-v1'
SCHEMA = 'gesundheit-assessment-v1'
CONTENT_KEYS = ('verdict', 'tables', 'plan', 'hints', 'notes', 'series', 'charts', 'assessments', 'items', 'history')


def seal(data, password):
    salt, iv = secrets.token_bytes(16), secrets.token_bytes(12)
    key = PBKDF2HMAC(algorithm=hashes.SHA256(), length=32, salt=salt, iterations=ITERATIONS).derive(password.encode('utf-8'))
    payload = json.dumps(data, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    ct = AESGCM(key).encrypt(iv, payload, AAD)
    b64 = lambda b: base64.b64encode(b).decode('ascii')
    return {
        'format': 'gesundheit-v1',
        'algorithm': 'AES-GCM-256',
        'kdf': 'PBKDF2-SHA256',
        'iterations': ITERATIONS,
        'salt': b64(salt),
        'iv': b64(iv),
        'ciphertext': b64(ct),
    }


def load_json(path):
    raw = sys.stdin.read() if path == '-' else Path(path).read_text(encoding='utf-8')
    try:
        data = json.loads(raw)
    except json.JSONDecodeError:
        print('Die Eingabe ist kein gültiges JSON.', file=sys.stderr)
        return None
    if not isinstance(data, dict):
        print('Die Eingabe muss ein JSON-Objekt sein.', file=sys.stderr)
        return None
    if data.get('schema') != SCHEMA:
        print(f'Feld schema muss „{SCHEMA}“ sein.', file=sys.stderr)
        return None
    if not any(k in data for k in CONTENT_KEYS):
        print('Inhalt fehlt: verdict, tables, plan, hints, series, assessments oder history.', file=sys.stderr)
        return None
    return data


def write_out(path, text):
    if not path:
        sys.stdout.write(text)
        return
    dest = Path(path)
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(dest.suffix + '.tmp')
    tmp.write_text(text, encoding='utf-8')
    tmp.replace(dest)


def main(argv=None):
    p = argparse.ArgumentParser(description='Verschlüsselt eine Coach-Beurteilung (Umschlag gesundheit-v1).')
    p.add_argument('input', help='Klartext-JSON. „-“ liest von der Standardeingabe.')
    p.add_argument('-o', '--output', help='Zieldatei, z. B. assessment.enc.json. Ohne Angabe: Standardausgabe.')
    args = p.parse_args(argv)
    password = os.environ.get('GESUNDHEIT_APP_PASSWORT', '')
    if not password:
        print('GESUNDHEIT_APP_PASSWORT fehlt.', file=sys.stderr)
        return 1
    try:
        data = load_json(args.input)
    except OSError:
        print('Die Eingabedatei lässt sich nicht lesen.', file=sys.stderr)
        return 1
    if data is None:
        return 2
    try:
        text = json.dumps(seal(data, password), ensure_ascii=True, separators=(',', ':')) + '\n'
    except Exception:
        print('Verschlüsseln fehlgeschlagen.', file=sys.stderr)
        return 1
    try:
        write_out(args.output, text)
    except OSError:
        print('Die Ausgabedatei lässt sich nicht schreiben.', file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
