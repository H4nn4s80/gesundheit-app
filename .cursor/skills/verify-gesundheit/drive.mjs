#!/usr/bin/env node
// Drives the static Gesundheit app in demo mode. Never types a password.
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright-core');

const args = process.argv.slice(2);
const get = (flag, fallback) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : fallback;
};
const feature = get('--feature', 'heute');
const url = get('--url');
const out = get('--out');
if (!url || !out) {
  console.error('usage: node drive.mjs --url http://127.0.0.1:PORT --feature heute|befund|koerper --out DIR');
  process.exit(2);
}
fs.mkdirSync(out, { recursive: true });

const chrome = ['/usr/local/bin/google-chrome', '/usr/bin/google-chrome', 'google-chrome']
  .find(p => p.includes('/') ? fs.existsSync(p) : spawnSync('bash', ['-lc', `command -v ${p}`]).status === 0);
if (!chrome) {
  console.error('google-chrome fehlt');
  process.exit(1);
}

const browser = await chromium.launch({
  executablePath: chrome.includes('/') ? chrome : undefined,
  channel: chrome.includes('/') ? undefined : 'chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage']
});
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
page.on('pageerror', err => errors.push(String(err)));
await page.goto(url, { waitUntil: 'domcontentloaded' });
const demo = page.getByRole('button', { name: 'Mit Beispieldaten ansehen' });
if (await demo.count() !== 1) {
  console.error('doctor: Demo-Schaltfläche fehlt');
  await browser.close();
  process.exit(1);
}
await demo.click();
await page.getByRole('heading', { name: 'Heute', exact: true }).waitFor();

if (feature === 'befund') {
  await page.getByRole('link', { name: 'Befund' }).click();
  await page.getByRole('heading', { name: 'Beurteilung', exact: true }).waitFor();
} else if (feature === 'koerper') {
  await page.getByRole('link', { name: 'Körper' }).click();
  await page.getByRole('heading', { name: 'Körper', exact: true }).waitFor();
} else if (feature !== 'heute') {
  console.error('unbekanntes feature: ' + feature);
  await browser.close();
  process.exit(2);
}

const view = page.locator('#view');
const text = await view.innerText();
const aria = await view.ariaSnapshot();
fs.writeFileSync(path.join(out, feature + '.txt'), text);
fs.writeFileSync(path.join(out, feature + '.aria.txt'), aria);
await page.screenshot({ path: path.join(out, feature + '.png') });
const expect = {
  heute: text.includes('Schritte') && text.includes('Heute'),
  befund: text.includes('Mittel') && text.includes('Beispiel') && await page.locator('svg.chart').count() >= 1,
  koerper: text.includes('kg') && text.includes('Körper')
}[feature];
const report = { feature, url, errors, ok: expect && errors.length === 0 };
fs.writeFileSync(path.join(out, feature + '.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report));
await browser.close();
process.exit(report.ok ? 0 : 1);
