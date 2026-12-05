#!/usr/bin/env node
/* Prüft Schema-Normalisierung und dass ein vom Skript gesiegelter Umschlag
   mit derselben WebCrypto-Ableitung wie app.js wieder aufgeht.
   Passwort und Umschlag bleiben in einem temporären Verzeichnis. */
import { spawnSync } from 'node:child_process';
import { webcrypto, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const AAD = 'gesundheit-assessment-v1';
let failed = 0;
const check = (cond, msg) => {
  if (!cond) { failed += 1; console.error('FAIL ' + msg); }
};

const py = fs.readFileSync(path.join(root, 'tools/seal_assessment.py'), 'utf8');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const wf = fs.readFileSync(path.join(root, '.github/workflows/daten-export.yml'), 'utf8');
const update = fs.readFileSync(path.join(root, 'export/update.py'), 'utf8');
check(py.includes("AAD = b'gesundheit-assessment-v1'"), 'Skript-AAD');
check(app.includes("const AAD_ASSESSMENT = 'gesundheit-assessment-v1'"), 'App-AAD');
check(app.includes('sessionBase'), 'App merkt sich den PBKDF2-Basisschlüssel');
check(!wf.includes('assessment.enc.json'), 'Workflow nennt die Beurteilungsdatei nicht');
check(wf.includes('git add data.enc.json'), 'Workflow sichert weiter data.enc.json');
check(!/git add(?:\s+-A|\s+\.)/.test(wf), 'Workflow macht kein git add -A');
check(!update.includes('assessment.enc.json'), 'Export-Skript kennt die Beurteilungsdatei nicht');

const context = { window: {}, console, Date, Intl, Math, JSON, Array, String, Number, Object, Set };
context.window = context;
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(root, 'lib.js'), 'utf8'), context);
vm.runInContext(fs.readFileSync(path.join(root, 'assessment.js'), 'utf8'), context);
const A = context.window.GesundheitAssessment;

const sample = {
  schema: 'gesundheit-assessment-v1',
  assessedAt: '2026-12-01T08:00:00+01:00',
  verdict: { level: 'mid', label: 'Mittel', text: 'Beispieltext mit Umlaut: völlig erfunden.' },
  tables: [{ title: 'Frei', columns: ['Alpha', 'Beta'], rows: [['nur <Beispiel>', '1']] }],
  history: [
    { assessedAt: '2026-11-01T08:00:00Z', level: 'good', label: 'Erholt', text: 'Älter.' },
    { assessedAt: '2026-12-04T08:00:00+01:00', level: 'bad', label: 'Nicht erholt', text: 'Neuer.' }
  ]
};
const report = A.normalize(sample);
check(report && report.items.length === 3, 'Einzelobjekt plus history');
check(report.items[0].verdict.label === 'Nicht erholt', 'Neueste Beurteilung zuerst');
check(report.items[0].assessedAt.startsWith('2026-12-04'), 'Sortierung nach Zeitpunkt');
const html = A.render(report);
check(html.includes('Alpha') && html.includes('Beta'), 'Beliebige Spalten');
check(html.includes('&lt;Beispiel&gt;') && !html.includes('<Beispiel>'), 'Zellen werden maskiert');
check(html.includes('völlig erfunden'), 'UTF-8-Text bleibt erhalten');
check(A.normalize({ schema: 'other', verdict: { label: 'x', text: 'y' } }) === null, 'Fremdes Schema fällt weg');

const many = {
  schema: 'gesundheit-assessment-v1',
  assessments: Array.from({ length: 35 }, (_, i) => ({
    assessedAt: `2026-01-${String((i % 28) + 1).padStart(2, '0')}T08:00:00Z`,
    verdict: { level: 'mid', label: 'Mittel ' + i, text: 'Zeile ' + i }
  }))
};
check(A.normalize(many).items.length === 30, 'Höchstens 30 Beurteilungen');

const demo = A.normalize(A.example());
check(demo && demo.items.length >= 2, 'Beispielbeurteilung');
const demoHtml = A.render(demo, { demo: true });
check(demoHtml.includes('Beispiel') && demoHtml.includes('Mittel') && demoHtml.includes('<table'), 'Beispielansicht');
check(demoHtml.includes('class="chart"'), 'Beispieldiagramm');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'asmt-'));
const password = randomBytes(24).toString('hex');
const plainPath = path.join(dir, 'plain.json');
const outPath = path.join(dir, 'assessment.enc.json');
const plain = {
  schema: 'gesundheit-assessment-v1',
  assessedAt: '2026-12-05T07:30:00+01:00',
  source: 'Beispiel-Coach',
  verdict: { level: 'good', label: 'Erholt', text: 'Wegwerftext: Beurteilung völlig erfunden, Schlüsselwort Beispielschlaf.' },
  tables: [{ title: 'Kennzahlen (Beispiel)', columns: ['Kennzahl', 'Aktuell', 'Vergleich', 'Einordnung'], rows: [['Schlaf', '8 h', '7 h', 'im Ziel']] }]
};
fs.writeFileSync(plainPath, JSON.stringify(plain));

function runSeal(extraEnv, args) {
  return spawnSync('python3', [path.join(root, 'tools/seal_assessment.py'), ...args], {
    env: { ...process.env, ...extraEnv, PYTHONDONTWRITEBYTECODE: '1' },
    encoding: 'utf8'
  });
}
const missing = runSeal({ GESUNDHEIT_APP_PASSWORT: '' }, [plainPath]);
check(missing.status === 1 && !missing.stdout, 'Ohne Passwort keine Ausgabe');

const sealed = runSeal({ GESUNDHEIT_APP_PASSWORT: password }, [plainPath, '-o', outPath]);
check(sealed.status === 0, 'Siegel-Skript endet mit 0: ' + sealed.stderr);
const raw = fs.readFileSync(outPath, 'utf8');
check(!raw.includes(password) && !raw.includes('Beispielschlaf'), 'Umschlag enthält weder Passwort noch Klartext');
const envelope = JSON.parse(raw);
check(envelope.format === 'gesundheit-v1' && envelope.algorithm === 'AES-GCM-256' && envelope.kdf === 'PBKDF2-SHA256', 'Umschlagfelder');
check(envelope.iterations === 600000, 'Iterationen');
check(Buffer.from(envelope.salt, 'base64').length === 16, 'Salt 16 Bytes');
check(Buffer.from(envelope.iv, 'base64').length === 12, 'IV 12 Bytes');

async function openWith(env, pass, aad) {
  const subtle = webcrypto.subtle;
  const base = await subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
  const key = await subtle.deriveKey(
    { name: 'PBKDF2', salt: Buffer.from(env.salt, 'base64'), iterations: env.iterations, hash: 'SHA-256' },
    base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']
  );
  const bytes = await subtle.decrypt(
    { name: 'AES-GCM', iv: Buffer.from(env.iv, 'base64'), additionalData: new TextEncoder().encode(aad), tagLength: 128 },
    key, Buffer.from(env.ciphertext, 'base64')
  );
  return JSON.parse(new TextDecoder().decode(bytes));
}
try {
  const back = await openWith(envelope, password, AAD);
  check(JSON.stringify(back) === JSON.stringify(plain), 'WebCrypto öffnet denselben Inhalt');
} catch (err) {
  check(false, 'WebCrypto-Entschlüsselung: ' + err.message);
}
let wrongPass = false;
try { await openWith(envelope, password + 'x', AAD); } catch { wrongPass = true; }
check(wrongPass, 'Falsches Passwort scheitert');
let wrongAad = false;
try { await openWith(envelope, password, 'gesundheit-v1'); } catch { wrongAad = true; }
check(wrongAad, 'Daten-AAD öffnet die Beurteilung nicht');

const again = runSeal({ GESUNDHEIT_APP_PASSWORT: password }, [plainPath]);
check(again.status === 0, 'Ausgabe auf stdout');
const second = JSON.parse(again.stdout);
check(second.salt !== envelope.salt && second.iv !== envelope.iv, 'Jedes Siegel hat eigenes Salt und eigenen IV');
const fromStd = await openWith(second, password, AAD);
check(fromStd.verdict.text === plain.verdict.text, 'Stdout-Umschlag lässt sich öffnen');

fs.rmSync(dir, { recursive: true, force: true });
if (failed) {
  console.error(failed + ' Prüfung(en) fehlgeschlagen');
  process.exit(1);
}
console.log('ok');
