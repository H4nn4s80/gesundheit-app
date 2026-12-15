import json
import tempfile
import unittest
from datetime import datetime
from pathlib import Path

from cryptography.exceptions import InvalidTag

from tagesbefund import AAD, DAY, SCHEMA, TZ, day_of, history, report, seal, unseal, update
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'export'))
from crypto import seal_package, _key, _b64


NOW = datetime(2026, 12, 15, 10, 5, tzinfo=TZ)
PASSWORD = 'nur-Testdaten'


def example():
    def metric(name, value, count):
        return {'id': name, 'points': [
            {'date': (NOW.date() - i * DAY).isoformat(), 'value': value if i else value + 1}
            for i in range(count)]}
    return {'metrics': [metric('sleep', 7, 31), metric('rest', 55, 6), metric('steps', 3000, 30)]}


class DailyTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)
        self.out = self.root / 'assessment.enc.json'

    def put_data(self, data):
        salt = b'1234567890123456'
        envelope = seal_package(data, _key(PASSWORD, salt), _b64(salt))
        (self.root / 'data.enc.json').write_text(json.dumps(envelope))

    def test_calendar_and_baseline(self):
        r = report(example(), NOW)
        self.assertEqual(r['tables'][0]['rows'][0], ['Schlaf', '8 h 00 min', '7 h 00 min', '+1 h 00 min', '28'])
        self.assertEqual(r['tables'][0]['rows'][1][2], '–')
        self.assertEqual(r['tables'][1]['rows'][0][1], '3.000')
        self.assertEqual(len(r['series'][0]['points']), 14)
        self.assertEqual(day_of({'assessedAt': '2026-12-14T23:10:00Z'}), NOW.date())
        self.assertEqual(day_of({'date': '2026-06-02T22:15:00Z'}).isoformat(), '2026-06-03')

    def test_not_due_or_stale(self):
        update(self.root, PASSWORD, NOW.replace(hour=9))
        self.put_data(example())
        update(self.root, PASSWORD, NOW + DAY)
        self.assertFalse(self.out.exists())

    def test_roundtrip_previous_history_and_duplicate(self):
        self.put_data(example())
        old = {'schema': SCHEMA, 'assessedAt': '2026-12-14', 'verdict': {'label': 'Vorher'},
               'history': [{'date': '2026-12-13', 'text': 'Testnotiz'}]}
        self.out.write_text(json.dumps(seal(old, PASSWORD)))
        update(self.root, PASSWORD, NOW)
        saved = self.out.read_bytes()
        self.assertNotIn(b'Testnotiz', saved)
        items = history(unseal(json.loads(saved), PASSWORD, AAD))
        self.assertEqual(len(items), 3)
        self.assertEqual(items[2]['verdict']['text'], 'Testnotiz')
        update(self.root, PASSWORD, NOW.replace(hour=17))
        self.assertEqual(self.out.read_bytes(), saved)

    def test_external_report_and_wrong_key(self):
        old = {'schema': SCHEMA, 'assessments': [{'assessedAt': '2026-12-14T23:10:00Z', 'hints': ['Test']}]}
        self.out.write_text(json.dumps(seal(old, PASSWORD)))
        saved = self.out.read_bytes()
        update(self.root, PASSWORD, NOW)
        with self.assertRaises(InvalidTag):
            update(self.root, 'falsch', NOW)
        self.assertEqual(self.out.read_bytes(), saved)

    def test_invalid_history(self):
        with self.assertRaises(ValueError):
            history({'schema': 'fremd', 'assessments': []})


if __name__ == '__main__':
    unittest.main()
