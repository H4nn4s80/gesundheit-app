'use strict';
/* Gemeinsame Helfer für app.js und coach.js (ohne Build-Schritt). */
window.GesundheitLib = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const D = s => { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d, 12); };
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const shift = (s, n) => { const d = D(s); d.setDate(d.getDate() + n); return iso(d); };
  const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

  function idb(dbName, storeName, action, key, value) {
    return new Promise((resolve, reject) => {
      const r = indexedDB.open(dbName, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(storeName);
      r.onerror = () => reject(r.error);
      r.onsuccess = () => {
        const db = r.result, tx = db.transaction(storeName, action === 'get' ? 'readonly' : 'readwrite'), s = tx.objectStore(storeName);
        const q = action === 'get' ? s.get(key) : action === 'put' ? s.put(value, key) : action === 'clear' ? s.clear() : s.delete(key);
        tx.oncomplete = () => { db.close(); resolve(q.result); };
        tx.onerror = tx.onabort = () => { db.close(); reject(tx.error); };
      };
    });
  }

  async function sealSecret(plain, cryptoKey) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, tagLength: 128 }, cryptoKey, new TextEncoder().encode(plain));
    return { v: 1, iv: b64(iv), ct: b64(ct) };
  }
  async function openSecret(sealed, cryptoKey) {
    const bytes = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(sealed.iv), tagLength: 128 }, cryptoKey, unb64(sealed.ct));
    return new TextDecoder().decode(bytes);
  }

  function pageScroller() {
    const pane = document.getElementById('pane');
    return document.body.classList.contains('app-open') && pane ? pane : null;
  }
  function scrollTop() {
    const pane = pageScroller();
    return pane ? pane.scrollTop : window.scrollY;
  }
  function scrollToPos(y, behavior) {
    const pane = pageScroller();
    if (pane) {
      if (behavior) pane.scrollTo({ top: y, behavior });
      else pane.scrollTop = y;
      return;
    }
    if (behavior) window.scrollTo({ top: y, behavior });
    else window.scrollTo(0, y);
  }
  function nearPageEnd(slack = 160) {
    const pane = pageScroller();
    if (pane) return pane.scrollTop + pane.clientHeight >= pane.scrollHeight - slack;
    return window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - slack;
  }
  function scrollToEnd() {
    const pane = pageScroller();
    if (pane) { pane.scrollTop = pane.scrollHeight; return; }
    window.scrollTo(0, document.documentElement.scrollHeight);
  }

  return { esc, D, iso, shift, unb64, idb, sealSecret, openSecret, scrollTop, scrollToPos, nearPageEnd, scrollToEnd };
})();
