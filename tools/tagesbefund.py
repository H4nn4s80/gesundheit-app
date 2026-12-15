"""Verschlüsselter Tagesvergleich. Keine Netzaufrufe und keine Klartextdateien."""
import base64
import json
import math
import os
import statistics
import sys
from datetime import date, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
from seal_assessment import AAD, ITERATIONS, SCHEMA, seal, write_out

ROOT = Path(__file__).resolve().parents[1]
TZ = ZoneInfo('Europe/Berlin')
DAY = timedelta(days=1)
RECOVERY = (
    ('sleep', 'Schlaf', 'h', 'indigo'),
    ('rest', 'Ruhepuls', 'bpm', 'red'),
    ('hrv', 'HRV nachts', 'ms', 'blue'),
    ('score', 'Schlafscore', '', 'violet'),
    ('bbhigh', 'Body Battery max.', '', 'teal'),
)
ACTIVITY = (
    ('steps', 'Schritte', '', 'green'),
    ('distance', 'Distanz', 'km', 'cyan'),
    ('intensity', 'Intensitätsminuten', 'min', 'orange'),
    ('stress', 'Stressmittel', '', 'amber'),
    ('weight', 'Gewicht', 'kg', 'teal'),
)


def unseal(envelope, password, aad):
    if (envelope.get('format') != 'gesundheit-v1' or
            envelope.get('algorithm') != 'AES-GCM-256' or
            envelope.get('kdf') != 'PBKDF2-SHA256' or
            envelope.get('iterations') != ITERATIONS):
        raise ValueError('format')
    salt, iv, ct = (base64.b64decode(envelope[k], validate=True)
                    for k in ('salt', 'iv', 'ciphertext'))
    key = PBKDF2HMAC(algorithm=hashes.SHA256(), length=32, salt=salt,
                     iterations=ITERATIONS).derive(password.encode())
    return json.loads(AESGCM(key).decrypt(iv, ct, aad))


def day_of(item):
    stamp = item.get('assessedAt') or item.get('generatedAt') or item.get('date')
    moment = datetime.fromisoformat(stamp)
    return moment.astimezone(TZ).date() if moment.tzinfo else moment.date()


def history(raw):
    if raw.get('schema') != SCHEMA:
        raise ValueError('schema')
    rows = raw.get('assessments', raw.get('items'))
    if rows is None:
        single = dict(raw)
        older = single.pop('history', [])
        rows = [single]
        for item in older:
            if not any(k in item for k in ('verdict', 'tables', 'plan', 'series', 'hints')):
                item = dict(item, verdict={'level': item.get('level') or item.get('tone'),
                            'label': item.get('label') or item.get('title'),
                            'text': item.get('text') or item.get('summary')})
            rows.append(item)
    if not isinstance(rows, list) or not all(isinstance(row, dict) for row in rows):
        raise ValueError('history')
    return sorted(rows, key=day_of, reverse=True)


def formatted(x, unit, signed=False):
    if unit == 'h':
        value = round(abs(x) * 60)
        body = f'{value // 60} h {value % 60:02d} min'
    else:
        digits = 2 if unit in ('km', 'kg') else 0
        body = f'{abs(x):,.{digits}f}'.translate(str.maketrans(',.', '.,'))
        if unit:
            body += ' ' + unit
    sign = ('+' if x > 0 else '−') if signed and x else ''
    return sign + body


def samples(data, today):
    result = {}
    for metric in data['metrics']:
        key = metric['id']
        series = result.setdefault(key, {})
        for point in metric['points']:
            value = point.get('value')
            if type(value) not in (int, float) or not math.isfinite(value) or value < 0:
                continue
            if not value and key in ('sleep', 'rest', 'hrv', 'weight'):
                continue
            d = date.fromisoformat(point['date'][:10])
            if today - 29 * DAY <= d <= today:
                series[d] = value
    return result


def report(data, now):
    today = now.date()
    points = samples(data, today)
    if not any(today in series for series in points.values()):
        return None
    tables, charts, remarks = [], [], []
    for reference, metrics, title in (
        (today, RECOVERY, 'Nacht und Tagesbeginn'),
        (today - DAY, ACTIVITY, 'Vortag'),
    ):
        rows = []
        for key, name, unit, color in metrics:
            values = points.get(key, {})
            value = values.get(reference)
            if value is None:
                continue
            previous = [v for d, v in values.items() if reference - 28 * DAY <= d < reference]
            avg = statistics.mean(previous) if len(previous) >= 7 else None
            current = formatted(value, unit)
            compare, diff = '–', '–'
            if avg is not None:
                compare = formatted(avg, unit)
                scale = 60 if unit == 'h' else 100 if unit in ('kg', 'km') else 1
                delta = (round(value * scale) - round(avg * scale)) / scale
                diff = formatted(delta, unit, True) if delta else 'gleich'
                if key in ('sleep', 'rest', 'hrv'):
                    if not delta:
                        remarks.append(f'{name} liegt mit {current} im eigenen Mittel.')
                    else:
                        direction = 'über' if delta > 0 else 'unter'
                        remarks.append(f'{name} liegt mit {current} um {formatted(abs(delta), unit)} {direction} dem eigenen Mittel.')
            rows.append([name, current, compare, diff, str(len(previous))])
            if key in ('sleep', 'rest', 'hrv', 'steps', 'weight'):
                series = [{'date': d.isoformat(), 'value': v} for d, v in sorted(values.items())
                          if reference - 13 * DAY <= d <= reference]
                if len(series) >= 2:
                    charts.append({'name': name + ' · 14 Tage', 'unit': unit, 'color': color,
                                   'chart': 'bar' if key in ('sleep', 'steps') else 'line', 'points': series})
        if rows:
            tables.append({'title': title + reference.strftime(' · %d.%m.%Y'),
                           'columns': ['Kennzahl', 'Wert', 'Ø vorher', 'Differenz', 'Tage'],
                           'rows': rows,
                           'note': 'Vergleich mit den 28 Tagen davor. Mindestens sieben Messtage sind nötig. Fehlende Tage zählen nicht als null.'})
    if not tables or (not any(today in points.get(k, {}) for k, *_ in RECOVERY)
                      and now.hour < 14):
        return None
    hints = ['Der Vergleich beschreibt deine eigenen Messwerte. Er ist keine medizinische Diagnose.']
    if not remarks:
        remarks.append('Für den Vergleich von Schlaf, Ruhepuls oder HRV fehlen aktuelle Werte oder genügend frühere Messtage.')
    if not any(today in points.get(k, {}) for k, *_ in RECOVERY):
        hints.insert(0, 'Heute fehlen die Nachtwerte. Die Tabelle zeigt den Vortag.')
    stamp = data.get('fetched_at') or data.get('built')
    if stamp:
        try:
            dt = datetime.fromisoformat(stamp)
            if dt.tzinfo:
                hints.append(dt.astimezone(TZ).strftime('Datenpaket vom %d.%m.%Y um %H:%M Uhr.'))
        except (ValueError, TypeError):
            pass
    return {'assessedAt': now.isoformat(timespec='seconds'), 'source': 'Automatischer Tagesvergleich',
            'verdict': {'level': 'neutral', 'label': 'Tagesvergleich', 'text': ' '.join(remarks)},
            'tables': tables, 'series': charts, 'hints': hints}


def update(root, password, now):
    now = now.astimezone(TZ)
    if now.hour < 10:
        return 'Zu früh.'
    if not password:
        raise ValueError('password')
    target = root / 'assessment.enc.json'
    old = history(unseal(json.loads(target.read_bytes()), password, AAD)) if target.exists() else []
    if old and day_of(old[0]) >= now.date():
        return 'Tagesbefund bereits vorhanden.'
    data = unseal(json.loads((root / 'data.enc.json').read_bytes()), password, b'gesundheit-v1')
    fresh = report(data, now)
    if fresh is None:
        return 'Noch kein neuer Bericht. Nächsten Lauf abwarten.'
    result = {'schema': SCHEMA, 'assessments': [fresh, *old[:29]]}
    envelope = seal(result, password)
    if unseal(envelope, password, AAD) != result:
        raise ValueError('roundtrip')
    write_out(target, json.dumps(envelope, separators=(',', ':')) + '\n')
    return 'Tagesbefund verschlüsselt.'


if __name__ == '__main__':
    try:
        print(update(ROOT, os.getenv('HEALTH_APP_PASSWORD'), datetime.now(TZ)))
    except Exception:
        # Keine Daten, Ausnahmen oder Schlüssel in öffentliche Workflow-Logs schreiben.
        print('Tagesbefund konnte nicht sicher erstellt werden. Bestand bleibt erhalten.', file=sys.stderr)
        sys.exit(1)
