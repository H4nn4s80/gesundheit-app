'use strict';
/* Beurteilung eines externen Coachs: nur Anzeige. Das JSON-Schema ist generisch
   (beliebige Tabellen und Zahlenreihen). Entschlüsselt wird in app.js. */
window.GesundheitAssessment = (() => {
  const Lib = () => window.GesundheitLib;
  const esc = s => Lib().esc(s);
  const SCHEMA = 'gesundheit-assessment-v1';
  const MAX_ITEMS = 30, MAX_TABLES = 12, MAX_ROWS = 40, MAX_COLS = 8, MAX_SERIES = 8, MAX_POINTS = 400, MAX_HINTS = 12;
  const COLORS = new Set(['red', 'pink', 'orange', 'amber', 'green', 'teal', 'cyan', 'blue', 'indigo', 'violet']);
  const LEVELS = {
    good: 'good', green: 'good', erholt: 'good', ok: 'good',
    mid: 'mid', amber: 'mid', yellow: 'mid', mittel: 'mid', medium: 'mid',
    bad: 'bad', red: 'bad', poor: 'bad', low: 'bad'
  };
  const LEVEL_LABEL = { good: 'Erholt', mid: 'Mittel', bad: 'Nicht erholt' };
  const LEVEL_COLOR = { good: 'green', mid: 'amber', bad: 'red' };

  const clip = (s, n) => {
    const t = String(s ?? '').replace(/\s+/g, ' ').trim();
    return t.length > n ? t.slice(0, n - 1) + '…' : t;
  };
  const levelOf = v => LEVELS[String(v ?? '').trim().toLowerCase()] || '';
  const cellText = c => {
    if (typeof c === 'number' && Number.isFinite(c)) return new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 }).format(c);
    return clip(c, 240);
  };
  const dayDiff = (a, b) => Math.round((Lib().D(a) - Lib().D(b)) / 864e5);
  const shortDate = s => Lib().D(s).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });

  function when(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    const hasTime = /T\d{2}:\d{2}/.test(iso);
    return d.toLocaleString('de-DE', hasTime ? { dateStyle: 'full', timeStyle: 'short' } : { dateStyle: 'full' });
  }
  function parts(v, unit) {
    if (!Number.isFinite(v)) return { v: '–', u: '' };
    if (unit === 'h') {
      const t = Math.round(Math.abs(v) * 60);
      return t < 60 ? { v: String(t), u: 'min' } : { v: `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`, u: 'h' };
    }
    const whole = new Set(['bpm', 'ms', 'min', 'Punkte', 'Schritte', 'kcal']);
    const digits = whole.has(unit) ? 0 : Math.abs(v) >= 100 ? 0 : 2;
    return { v: new Intl.NumberFormat('de-DE', { maximumFractionDigits: digits }).format(v).replace('-', '−'), u: unit || '' };
  }
  const valHTML = (v, unit) => { const p = parts(v, unit); return `<b>${esc(p.v)}${p.u ? `<small>${esc(p.u)}</small>` : ''}</b>`; };

  function columnsOf(raw) {
    if (!Array.isArray(raw)) return [];
    return raw.slice(0, MAX_COLS).map((c, i) => {
      if (c && typeof c === 'object') return { key: clip(c.key || c.id || '', 40), label: clip(c.label || c.title || c.key || '', 80) || `Spalte ${i + 1}` };
      return { key: '', label: clip(c, 80) || `Spalte ${i + 1}` };
    }).filter(c => c.label);
  }
  function cellsOf(row, columns) {
    if (Array.isArray(row)) return row.slice(0, columns.length).map(cellText);
    if (row && Array.isArray(row.cells)) return row.cells.slice(0, columns.length).map(cellText);
    if (row && typeof row === 'object' && columns.some(c => c.key)) return columns.map(c => cellText(c.key ? row[c.key] : ''));
    return null;
  }
  function tableOf(raw, fallbackTitle) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    let columns = columnsOf(raw.columns);
    const src = Array.isArray(raw.rows) ? raw.rows : [];
    if (!columns.length && Array.isArray(src[0])) columns = src[0].slice(0, MAX_COLS).map((_, i) => ({ key: '', label: `Spalte ${i + 1}` }));
    if (columns.length < 1) return null;
    const rows = [];
    for (const row of src.slice(0, MAX_ROWS)) {
      const cells = cellsOf(row, columns);
      if (!cells) continue;
      while (cells.length < columns.length) cells.push('');
      const tone = row && typeof row === 'object' && !Array.isArray(row) ? levelOf(row.tone || row.level) : '';
      rows.push({ cells: cells.slice(0, columns.length), tone });
    }
    if (!rows.length) return null;
    return { title: clip(raw.title || fallbackTitle, 120), note: clip(raw.note || '', 500), columns, rows };
  }
  function pointsOf(raw) {
    const out = [];
    for (const p of (Array.isArray(raw) ? raw : []).slice(0, MAX_POINTS)) {
      if (!p || typeof p !== 'object') continue;
      const date = String(p.date || p.t || '').slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
      const value = Number(p.value ?? p.v);
      if (!Number.isFinite(value)) continue;
      out.push({ date, value });
    }
    out.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
    return out;
  }
  function seriesOf(raw) {
    const list = [];
    for (const s of (Array.isArray(raw) ? raw : []).slice(0, MAX_SERIES)) {
      if (!s || typeof s !== 'object') continue;
      const points = pointsOf(s.points);
      if (points.length < 2) continue;
      list.push({
        name: clip(s.name || s.title || 'Verlauf', 80),
        unit: clip(s.unit || '', 24),
        color: COLORS.has(s.color) ? s.color : 'blue',
        chart: s.chart === 'bar' ? 'bar' : 'line',
        points
      });
    }
    return list;
  }
  function verdictOf(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const level = levelOf(raw.level || raw.tone || raw.status) || 'mid';
    const label = clip(raw.label || raw.title || LEVEL_LABEL[level], 40) || LEVEL_LABEL[level];
    const text = clip(raw.text || raw.summary || '', 2000);
    if (!label && !text) return null;
    return { level, label, text };
  }
  function hintsOf(raw) {
    const src = Array.isArray(raw?.hints) ? raw.hints : Array.isArray(raw?.notes) ? raw.notes : [];
    return src.slice(0, MAX_HINTS).map(h => clip(typeof h === 'string' ? h : h && (h.text || h.hint), 600)).filter(Boolean);
  }
  function itemOf(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const tables = [];
    for (const t of (Array.isArray(raw.tables) ? raw.tables : []).slice(0, MAX_TABLES)) {
      const table = tableOf(t, 'Tabelle');
      if (table) tables.push(table);
    }
    const plan = tableOf(raw.plan, 'Trainingsplan');
    const hints = hintsOf(raw);
    const series = seriesOf(raw.series || raw.charts);
    const verdict = verdictOf(raw.verdict) || verdictOf(raw.summary);
    if (!verdict && !tables.length && !plan && !hints.length && !series.length) return null;
    return {
      assessedAt: clip(raw.assessedAt || raw.generatedAt || raw.date || '', 40),
      source: clip(raw.source || '', 80),
      verdict, tables, plan, hints, series
    };
  }
  function stampOf(item) {
    const t = Date.parse(item.assessedAt);
    return Number.isFinite(t) ? t : 0;
  }

  function normalize(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    if (raw.schema && raw.schema !== SCHEMA) return null;
    const list = Array.isArray(raw.assessments) ? raw.assessments : Array.isArray(raw.items) ? raw.items : [raw];
    const items = [];
    const push = entry => {
      if (items.length >= MAX_ITEMS) return;
      const item = itemOf(entry);
      if (item) items.push(item);
    };
    for (const entry of list) push(entry);
    if (!Array.isArray(raw.assessments) && !Array.isArray(raw.items) && Array.isArray(raw.history)) {
      for (const h of raw.history) {
        if (items.length >= MAX_ITEMS) break;
        const full = itemOf(h);
        if (full) { items.push(full); continue; }
        if (!h || typeof h !== 'object') continue;
        const verdict = verdictOf({ level: h.level || h.tone, label: h.label || h.title, text: h.text || h.summary });
        if (!verdict) continue;
        items.push({ assessedAt: clip(h.assessedAt || h.generatedAt || h.date || '', 40), source: '', verdict, tables: [], plan: null, hints: [], series: [] });
      }
    }
    if (!items.length) return null;
    const seen = new Set();
    const uniq = [];
    for (const item of items) {
      const k = `${item.assessedAt}|${item.verdict?.label || ''}|${item.verdict?.text || ''}`;
      if (seen.has(k)) continue;
      seen.add(k);
      uniq.push(item);
    }
    uniq.sort((a, b) => stampOf(b) - stampOf(a));
    return { items: uniq.slice(0, MAX_ITEMS) };
  }

  function chartSvg(s, n) {
    const P = s.points;
    const W = 340, H = 200, L = 6, R = 48, T = 12, B = 24, pw = W - L - R, ph = H - T - B;
    const vals = P.map(p => p.value);
    let lo = Math.min(...vals), hi = Math.max(...vals);
    const spread = (hi - lo) || Math.abs(hi) * 0.1 || 1;
    const bar = s.chart === 'bar';
    // Balken nur bei null beginnen, wenn die Reihe nah daran liegt (Schritte, Minuten).
    // Schlaf und ähnliche Reihen bleiben im eigenen Bereich, sonst sind alle Balken gleich hoch.
    if (bar && lo >= 0 && lo <= hi * 0.45) lo = 0;
    else lo -= spread * 0.25;
    hi += spread * 0.18;
    if (!(hi > lo)) hi = lo + 1;
    const from = P[0].date, to = P[P.length - 1].date;
    const days = Math.max(1, dayDiff(to, from) + 1);
    const span = Math.max(1, days - 1);
    const X = p => L + (bar ? (dayDiff(p.date, from) + 0.5) / days : dayDiff(p.date, from) / span) * pw;
    const Y = v => T + (1 - (v - lo) / (hi - lo)) * ph;
    const gidA = `asArea${n}`, gidB = `asBar${n}`;
    let svg = `<defs><linearGradient id="${gidA}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--c);stop-opacity:.38"/><stop offset="1" style="stop-color:var(--c);stop-opacity:0"/></linearGradient><linearGradient id="${gidB}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--c2)"/><stop offset="1" style="stop-color:var(--c)"/></linearGradient></defs>`;
    for (const t of [0, 0.5, 1]) {
      const v = hi - t * (hi - lo), y = T + t * ph;
      svg += `<line class="grid" x1="${L}" x2="${L + pw}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}"/><text x="${L + pw + 6}" y="${(y + 4).toFixed(1)}">${esc(parts(v, s.unit).v)}</text>`;
    }
    if (bar) {
      const bw = Math.max(2, Math.min(20, pw / days * 0.68));
      svg += `<g class="bars" style="fill:url(#${gidB})">` + P.map(p => {
        const x = X(p), y = Y(p.value);
        return `<rect x="${(x - bw / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1, T + ph - y).toFixed(1)}" rx="${Math.min(3, bw / 2).toFixed(1)}"/>`;
      }).join('') + '</g>';
    } else {
      const d = P.map((p, i) => `${i ? 'L' : 'M'}${X(p).toFixed(1)} ${Y(p.value).toFixed(1)}`).join('');
      const last = P[P.length - 1];
      svg += `<path class="area" style="fill:url(#${gidA})" d="${d}L${X(last).toFixed(1)} ${(T + ph).toFixed(1)}L${X(P[0]).toFixed(1)} ${(T + ph).toFixed(1)}Z"/><path class="ln" d="${d}"/><circle class="end" cx="${X(last).toFixed(1)}" cy="${Y(last.value).toFixed(1)}" r="4.5"/>`;
    }
    svg += `<text x="${L}" y="${H - 5}">${esc(shortDate(from))}</text><text x="${L + pw}" y="${H - 5}" text-anchor="end">${esc(shortDate(to))}</text>`;
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Verlauf ${esc(s.name)}">${svg}</svg>`;
  }

  let chartSeq = 0;
  function tableHTML(table) {
    const head = table.columns.map(c => `<th scope="col">${esc(c.label)}</th>`).join('');
    const body = table.rows.map(r => `<tr${r.tone ? ` class="tone-${r.tone}"` : ''}>${r.cells.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('');
    const note = table.note ? `<p class="note sheetNote">${esc(table.note)}</p>` : '';
    return `<section class="sec"><div class="secHead"><h2>${esc(table.title)}</h2></div><div class="card sheet"><table><caption class="sr">${esc(table.title)}</caption><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>${note}</div></section>`;
  }
  function seriesHTML(list) {
    if (!list.length) return '';
    let h = '<section class="sec"><div class="secHead"><h2>Verläufe</h2></div>';
    for (const s of list) {
      const n = chartSeq++;
      const last = s.points[s.points.length - 1];
      h += `<div class="card seriesCard c-${s.color}"><div class="seriesHead"><span>${esc(s.name)}</span>${valHTML(last.value, s.unit)}</div>${chartSvg(s, n)}</div>`;
    }
    return h + '</section>';
  }
  function verdictCard(item) {
    const v = item.verdict;
    if (!v) return '';
    const date = when(item.assessedAt);
    return `<section class="card verdict c-${LEVEL_COLOR[v.level] || 'amber'}"><div class="ampel" role="img" aria-label="Ampel: ${esc(v.label)}">${['good', 'mid', 'bad'].map(id => `<span class="lamp ${id}${id === v.level ? ' on' : ''}"></span>`).join('')}</div>${date ? `<p class="when">${esc(date)}</p>` : ''}<h2 class="tint">${esc(v.label)}</h2>${v.text ? `<p>${esc(v.text)}</p>` : ''}${item.source ? `<p class="note">Quelle: ${esc(item.source)}</p>` : ''}</section>`;
  }
  function renderBody(item, compact) {
    let h = '';
    if (!compact) h += verdictCard(item);
    else if (item.verdict?.text) h += `<p class="priorText">${esc(item.verdict.text)}</p>`;
    for (const table of item.tables) h += tableHTML(table);
    if (item.plan) h += tableHTML(item.plan);
    h += seriesHTML(item.series);
    if (item.hints.length) {
      h += `<section class="sec"><div class="secHead"><h2>Hinweise</h2></div><div class="card"><ul class="hints">${item.hints.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div></section>`;
    }
    return h;
  }
  function hasDetail(item) {
    return !!(item.verdict?.text || item.tables.length || item.plan || item.hints.length || item.series.length);
  }
  function priorHead(item) {
    const v = item.verdict;
    const label = v?.label || 'Beurteilung';
    const date = when(item.assessedAt) || 'Ohne Datum';
    return `<span class="lamp ${v?.level || 'mid'} on" aria-hidden="true"></span><span class="main"><span class="name">${esc(label)}</span><span class="meta">${esc(date)}</span></span>`;
  }
  function render(model, opt = {}) {
    chartSeq = 0;
    const cur = model.items[0], rest = model.items.slice(1);
    let h = '<header class="head"><p class="eyebrow">Externer Coach</p><h1>Beurteilung</h1></header>';
    h += renderBody(cur, false);
    if (rest.length) {
      h += `<section class="sec"><div class="secHead"><h2>Frühere Beurteilungen</h2><small>${rest.length}</small></div><div class="card priors">`;
      for (const item of rest) {
        const head = priorHead(item);
        if (!hasDetail(item)) h += `<div class="prior static">${head}</div>`;
        else h += `<details class="prior"><summary>${head}</summary><div class="priorBody">${renderBody(item, true)}</div></details>`;
      }
      h += '</div></section>';
    }
    h += `<p class="note">${opt.demo ? 'Beispielansicht mit erfundenen Werten. In der echten App liegt die Beurteilung verschlüsselt in assessment.enc.json.' : 'Erstellt außerhalb der App und hier nur angezeigt. Die Datei heißt assessment.enc.json und bleibt verschlüsselt.'}</p>`;
    return h;
  }
  const frame = inner => `<header class="head"><p class="eyebrow">Externer Coach</p><h1>Beurteilung</h1></header><section class="card stack">${inner}</section>`;
  const pending = () => frame('<p class="note" role="status">Die Beurteilung wird geöffnet …</p>');
  const quiet = text => frame(`<p class="note">${esc(text)}</p>`);

  /* Erfundene Werte, nur für den Beispielmodus. Keine Messreihe einer Person. */
  function example() {
    const today = Lib().iso(new Date());
    const day = n => Lib().shift(today, n);
    const stamp = (n, hh, mm) => {
      const d = Lib().D(day(n));
      d.setHours(hh, mm, 0, 0);
      const off = -d.getTimezoneOffset(), sign = off >= 0 ? '+' : '-';
      const p = x => String(Math.abs(x)).padStart(2, '0');
      return `${day(n)}T${p(hh)}:${p(mm)}:00${sign}${p(Math.floor(Math.abs(off) / 60))}:${p(Math.abs(off) % 60)}`;
    };
    const wave = (i, base, amp, turn) => +(base + Math.sin(i / turn) * amp).toFixed(2);
    const points = (n, fn) => Array.from({ length: n }, (_, i) => ({ date: day(i - (n - 1)), value: fn(i) }));
    return {
      schema: SCHEMA,
      assessments: [
        {
          assessedAt: stamp(0, 7, 30),
          source: 'Beispiel-Coach',
          verdict: {
            level: 'mid',
            label: 'Mittel',
            text: 'Beispiel, keine echten Werte: Die erfundene Woche wirkt ausgeglichen. Der Schlaf liegt etwas unter dem Vergleich, Ruhepuls und HRV sehen ruhig aus.'
          },
          tables: [
            {
              title: 'Kennzahlen (Beispiel)',
              columns: ['Kennzahl', 'Aktuell', 'Vergleich', 'Einordnung'],
              rows: [
                { cells: ['Schlafdauer (Beispiel)', '6,8 h', '7,4 h', 'knapp'], tone: 'mid' },
                { cells: ['Ruhepuls (Beispiel)', '54 bpm', '56 bpm', 'ruhig'], tone: 'good' },
                { cells: ['HRV (Beispiel)', '62 ms', '55 ms', 'über Schnitt'], tone: 'good' },
                { cells: ['Intensität (Beispiel)', '128 min', '150 min', 'etwas unter Ziel'], tone: 'mid' }
              ]
            },
            {
              title: 'Belastung (Beispiel)',
              note: 'Beispiel: erfundene Belastung, kein echtes Maß. Die Spalten kommen frei aus der Datei.',
              columns: ['Bereich', 'Stand', 'Zielbereich', 'Hinweis'],
              rows: [
                ['Trainingsbelastung (Beispiel)', '420 Punkte', '350–450', 'im Rahmen'],
                ['Verhältnis akut/chronisch (Beispiel)', '1,08', '0,8–1,3', 'unauffällig']
              ]
            }
          ],
          plan: {
            title: 'Trainingsplan (Beispiel)',
            columns: ['Tag', 'Einheit', 'Dauer', 'Intensität'],
            rows: [
              ['Montag', 'Lockeres Laufen (Beispiel)', '40 min', 'niedrig'],
              ['Dienstag', 'Kraft, Ganzkörper (Beispiel)', '45 min', 'mittel'],
              ['Mittwoch', 'Spaziergang (Beispiel)', '30 min', 'sehr niedrig'],
              ['Donnerstag', 'Intervalle (Beispiel)', '35 min', 'hoch'],
              ['Freitag', 'Mobilität (Beispiel)', '20 min', 'niedrig'],
              ['Samstag', 'Lange Einheit (Beispiel)', '75 min', 'mittel'],
              ['Sonntag', 'Ruhe (Beispiel)', '—', '—']
            ]
          },
          series: [
            { name: 'Schlaf (Beispiel)', unit: 'h', color: 'indigo', chart: 'bar', points: points(14, i => wave(i, 7.1, 0.55, 2.4)) },
            { name: 'Ruhepuls (Beispiel)', unit: 'bpm', color: 'red', chart: 'line', points: points(14, i => Math.round(wave(i, 55, 3.2, 3))) },
            { name: 'HRV (Beispiel)', unit: 'ms', color: 'blue', chart: 'line', points: points(14, i => Math.round(wave(i, 58, 7, 2.6))) }
          ],
          hints: [
            'Beispielhinweis: Das sind erfundene Sätze zum Ansehen der Seite, keine Trainingsempfehlung.',
            'Beispielhinweis: Eine neue Kennzahl braucht keine Änderung an der App. Sie steht als weitere Zeile in einer Tabelle.'
          ]
        },
        {
          assessedAt: stamp(-7, 8, 5),
          source: 'Beispiel-Coach',
          verdict: { level: 'good', label: 'Erholt', text: 'Beispiel vor einer Woche: Die erfundenen Werte wirkten erholt, mit ausreichend Schlaf und ruhigem Ruhepuls.' },
          tables: [{
            title: 'Kurzüberblick (Beispiel)',
            columns: ['Kennzahl', 'Aktuell', 'Vergleich', 'Einordnung'],
            rows: [['Schlaf (Beispiel)', '7,6 h', '7,3 h', 'im Ziel']]
          }]
        },
        {
          assessedAt: stamp(-14, 7, 50),
          source: 'Beispiel-Coach',
          verdict: { level: 'bad', label: 'Nicht erholt', text: 'Beispiel vor zwei Wochen: Kurzer Schlaf und ein erhöhter Ruhepuls in den erfundenen Zahlen.' }
        }
      ]
    };
  }

  return { SCHEMA, normalize, render, pending, quiet, example };
})();
