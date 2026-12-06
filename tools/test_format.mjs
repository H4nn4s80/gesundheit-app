#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const context = { window: {}, Intl, Math, Date, JSON, Array, String, Number, Object, Set };
context.window = context;
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(root, 'lib.js'), 'utf8'), context);
const Lib = context.window.GesundheitLib;
let failed = 0;
const check = (cond, msg) => {
  if (!cond) { failed += 1; console.error('FAIL ' + msg); }
};

const hours = Lib.parts(1.5, 'h');
check(hours.v === '1:30' && hours.u === 'h', '1,5 Stunden');
const mins = Lib.parts(0.5, 'h');
check(mins.v === '30' && mins.u === 'min', 'halbe Stunde');
const kg = Lib.parts(82.6, 'kg');
check(kg.v === '82,6' && kg.u === 'kg', 'Kilogramm mit einer Nachkommastelle');
const bpm = Lib.parts(54, 'bpm');
check(bpm.v === '54' && bpm.u === 'bpm', 'Puls ohne Nachkommastelle');
const missing = Lib.parts(Number.NaN, 'kg');
check(missing.v === '–' && missing.u === '', 'fehlender Wert');
const negative = Lib.parts(-1.2, 'kg');
check(negative.v === '−1,2' && negative.u === 'kg', 'Minuszeichen und eine Nachkommastelle');
check(Lib.dayDiff('2026-12-05', '2026-12-01') === 4, 'vier Tage Abstand');
check(Lib.nf(1200, 0, 0) === '1.200', 'Tausenderpunkt');

const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const assessment = fs.readFileSync(path.join(root, 'assessment.js'), 'utf8');
check(app.includes('const parts = Lib.parts') && app.includes('const dayDiff = Lib.dayDiff'), 'App benutzt lib.js');
check(assessment.includes('Lib().parts') && assessment.includes('Lib().dayDiff'), 'Befund benutzt lib.js');
check(!app.includes('function parts') && !assessment.includes('function parts'), 'keine zweite parts-Funktion');

if (failed) {
  console.error(failed + ' Prüfung(en) fehlgeschlagen');
  process.exit(1);
}
console.log('ok');
