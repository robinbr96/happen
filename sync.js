'use strict';
/* Automatische Sicherung in ein eigenes, privates GitHub-Repo.
   Grundregeln: nie in ein öffentliches Repo, nie einen leeren Stand hochladen und nie eine Sicherung
   überschreiben, die nicht von diesem Gerät stammt, ohne vorher zu fragen (hold). */
const Cloud = (() => {
  const KEY = 'happen.sync', FILE = 'happen-sicherung.json', API = 'https://api.github.com';
  const HARD = ['key', 'access', 'missing', 'public'];
  let s = {}, app, timer, busy = false, running, rev = 0;
  try { s = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { /* unlesbar: neu verbinden */ }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* Speicher voll */ } };
  const fail = code => Object.assign(new Error(code), { code });

  async function call(path, token, opt = {}, ok = []) {
    let r;
    try {
      r = await fetch(API + path, { cache: 'no-store', signal: AbortSignal.timeout(25000), ...opt,
        headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', Authorization: `Bearer ${token}`, ...opt.headers } });
    } catch { throw fail('offline'); }
    if (r.ok || ok.includes(r.status)) return r;
    if (r.status === 401) throw fail('key');
    if (r.status === 429 || r.status >= 500 || (r.status === 403 && (r.headers.get('X-RateLimit-Remaining') === '0' || r.headers.get('Retry-After')))) throw fail('later');
    throw fail(r.status === 403 ? 'access' : r.status === 404 ? 'missing' : 'later');
  }
  // Ein Repo kann auch nach dem Einrichten noch öffentlich werden, deshalb vor jedem Upload
  async function checkPrivate(c) { if ((await (await call(`/repos/${c.repo}`, c.token)).json()).private !== true) throw fail('public'); }
  const file = c => `/repos/${c.repo}/contents/${FILE}`;
  // Kennung der Datei im Repo, '' wenn es noch keine gibt. Ab 1 MB unterstützt GitHub nur die Medientypen object und raw.
  async function remote(c) { const r = await call(file(c), c.token, { headers: { Accept: 'application/vnd.github.object+json' } }, [404]); return r.status === 404 ? '' : (await r.json()).sha; }
  async function read(c) { return (await call(file(c), c.token, { headers: { Accept: 'application/vnd.github.raw+json' } })).text(); }

  // dieselbe Prüfsumme, die Git für die Datei berechnet
  async function blob(bytes) {
    const h = new TextEncoder().encode(`blob ${bytes.length}\0`), a = new Uint8Array(h.length + bytes.length); a.set(h); a.set(bytes, h.length);
    return [...new Uint8Array(await crypto.subtle.digest('SHA-1', a))].map(b => b.toString(16).padStart(2, '0')).join('');
  }
  function b64(bytes) { let t = ''; for (let i = 0; i < bytes.length; i += 8192) t += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(t); }

  // Uploads von hier, deren Bestätigung fehlt: Jeder davon kann angekommen sein (open) und gilt nicht als fremd
  const ours = (c, sha) => sha === c.sent || !!c.open?.includes(sha);
  async function write(c, text) {
    const bytes = new TextEncoder().encode(text), mine = await blob(bytes);
    c.open = [...new Set([...(c.open || []), c.sent, mine])].filter(Boolean).slice(-50); c.sent = mine; if (c === s) keep();
    const done = sha => { c.sha = sha; c.open = []; };
    const put = () => call(file(c), c.token, { method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: `Sicherung ${new Date().toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })}`, content: b64(bytes), ...(c.sha ? { sha: c.sha } : {}) }) }, [409, 422]);
    let r = await put();
    if (!r.ok) {
      // Stand im Repo ist anders als erwartet. Harmlos, wenn er doch von hier kam (Antwort ging verloren) oder die Datei fehlt.
      const now = await remote(c);
      if (now === mine) return done(now);
      if (now !== '' && !ours(c, now)) throw fail('conflict');
      c.sha = now; r = await put();
      if (!r.ok) throw fail('later');
    }
    done((await r.json()).content.sha);
  }

  const push = () => busy ? running : (running = upload());
  async function upload() {
    const c = s; clearTimeout(timer);
    if (!c.token || c.hold || app.empty()) return;
    busy = true;
    try {
      await checkPrivate(c);
      if (c === s && !c.hold && !app.empty()) { // kann sich während der Prüfung geändert haben
        const at = rev; await write(c, app.text()); c.last = Date.now(); c.err = ''; if (at === rev) c.dirty = 0;
      }
    }
    catch (e) { c.err = e.code || 'later'; if (c.err === 'conflict') { c.hold = true; c.err = ''; } }
    busy = false;
    if (c !== s) return;
    keep(); app.changed();
    if (c.dirty && !c.err && !c.hold) plan();
  }
  const plan = () => { clearTimeout(timer); timer = setTimeout(push, 15000); };

  return {
    init(a) {
      app = a;
      if (s.token && s.last && app.empty()) { s.hold = true; keep(); } // Daten weg, Schlüssel noch da: erst fragen
      const go = () => { if (s.dirty) push(); };
      addEventListener('online', go);
      document.addEventListener('visibilitychange', go); // beim Verlassen und beim Zurückkehren
      go();
    },
    touch() { if (!s.token) return; rev++; if (!s.dirty) { s.dirty = Date.now(); keep(); } plan(); },
    // Jetzt sichern: Läuft schon ein Upload, erst dessen Ergebnis abwarten und neuere Einträge nachreichen
    async push() { if (busy) { await running; if (s.err || !s.dirty) return; } await push(); },
    async connect(token, name) {
      const m = name.trim().replace(/^https:\/\/github\.com\//, '').replace(/\.git$|\/$/g, '').match(/^(?:([\w-]+)\/)?([\w.-]+)$/);
      if (!m) throw fail('name');
      if (!/^[\w-]{20,255}$/.test(token)) throw fail('key');
      const owner = m[1] || (await (await call('/user', token)).json()).login;
      const c = { token, repo: `${owner}/${m[2]}`, sha: '', last: 0 };
      await checkPrivate(c);
      const now = await remote(c), same = s.repo === c.repo && !s.hold && (now === s.sha || ours(s, now));
      c.sha = now; c.last = same ? s.last : 0;
      if (now && !same && now !== await blob(new TextEncoder().encode(app.text()))) c.hold = true;
      else if (!app.empty()) { await write(c, app.text()); c.last = Date.now(); }
      clearTimeout(timer); s = c; keep();
    },
    // Sicherung laden; take() übernimmt sie und meldet, ob sie gültig war
    async restore(take) {
      const c = s, now = await remote(c); if (!now) throw fail('none');
      const text = await read(c); if (c !== s) return;
      if (!take(text)) throw fail('broken');
      Object.assign(c, { sha: now, open: [], hold: false, dirty: 0, err: '', last: Date.now() }); clearTimeout(timer); keep();
    },
    // Stand dieses Geräts behalten und die Sicherung bewusst ersetzen
    async replace() { const c = s; c.sha = await remote(c); c.hold = false; c.dirty ||= Date.now(); keep(); await this.push(); },
    ask() { s.hold = true; clearTimeout(timer); keep(); },
    drop() { clearTimeout(timer); s = {}; try { localStorage.removeItem(KEY); } catch { /* egal */ } },
    get on() { return !!s.token; }, get repo() { return s.repo || ''; }, get last() { return s.last || 0; }, get dirty() { return !!s.dirty; },
    get hold() { return !!s.hold; }, get err() { return s.err || ''; }, get busy() { return busy; },
    get alert() { return !!s.token && (!!s.hold || HARD.includes(s.err) || (!!s.dirty && Date.now() - s.dirty > 3 * 864e5 && !app.empty())); },
  };
})();
