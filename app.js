'use strict';
{
/* ---------- Daten ---------- */
const KEY = 'happen.v1';
const MEALS = { f: 'Frühstück', m: 'Mittagessen', a: 'Abendessen', s: 'Snacks' };
const DEFAULTS = {
  v: 1, days: {}, custom: [], favs: {}, used: {}, fix: {}, draft: null, redraft: null,
  goals: { train: { kcal: 2900, p: 160, f: 85 }, rest: { kcal: 2600, p: 160, f: 85 } },
  goalsSet: false, week: [1, 3, 5],
  body: { kg: '', cm: '', age: '', sex: 'm', act: '1.55' },
};
const fresh = () => JSON.parse(JSON.stringify(DEFAULTS));
let db = fresh();
try { db = { ...db, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* unlesbar: leer starten */ }
const save = () => {
  try { localStorage.setItem(KEY, JSON.stringify(db)); }
  catch { toast('Speichern fehlgeschlagen. Ist der Speicher voll?'); }
  Cloud.touch();
};

/* ---------- Helfer ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const n0 = x => Math.round(x || 0).toLocaleString('de-DE');
const n1 = x => (Math.round((x || 0) * 10) / 10).toLocaleString('de-DE');
const num = s => { const x = parseFloat(String(s).trim().replace(',', '.')); return isFinite(x) && x >= 0 ? x : NaN; };
const inp = x => Number.isFinite(x) ? String(Math.round(x * 10) / 10).replace('.', ',') : '';
const inp2 = x => Number.isFinite(x) ? String(Math.round(x * 100) / 100).replace('.', ',') : '';
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const dkey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dparse = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const shift = (k, n) => { const d = dparse(k); d.setDate(d.getDate() + n); return dkey(d); };
const today = () => dkey(new Date());
const dayName = k => k === today() ? 'Heute' : k === shift(today(), -1) ? 'Gestern' : k === shift(today(), 1) ? 'Morgen'
  : dparse(k).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'long' });
const icon = (d, s = 22) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const I = { pen: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4', pot: 'M4 10h16v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4zM2 10h20M9 6V3M15 6V3', l: 'M15 5l-7 7 7 7', r: 'M9 5l7 7-7 7', plus: 'M12 5v14M5 12h14', x: 'M6 6l12 12M18 6L6 18', s: 'M16.5 16.5L21 21M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0z',
  star: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.500 9.700l5.900-.8z', copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  scan: 'M3 8V4h4M17 4h4v4M21 16v4h-4M7 20H3v-4M8 8v8M12 8v8M16 8v8' };

const getDay = k => db.days[k] || { items: [] };
const mutDay = k => (db.days[k] ||= { items: [] });
const isTrain = k => { const t = getDay(k).train; return t === undefined ? db.week.includes(dparse(k).getDay()) : t; };
const carbs = g => Math.max(0, Math.round((g.kcal - g.p * 4 - g.f * 9) / 4));
const goalOf = k => { const g = db.goals[isTrain(k) ? 'train' : 'rest']; return { ...g, c: carbs(g) }; };
const calc = (food, g) => ({ kcal: food.kcal * g / 100, p: food.p * g / 100, c: food.c * g / 100, f: food.f * g / 100 });
const sum = items => items.reduce((t, e) => { const x = calc(e.food, e.g); for (const k in t) t[k] += x[k]; return t; }, { kcal: 0, p: 0, c: 0, f: 0 });
const mealItems = (k, m) => getDay(k).items.filter(e => e.meal === m);
const mealNow = () => { const h = new Date().getHours(); return h < 11 ? 'f' : h < 15 ? 'm' : h < 18 ? 's' : 'a'; };

/* ---------- Rezepte ----------
   Ein Rezept ist ein eigenes Lebensmittel mit Zutaten (items), Portionen (n) und optional dem Gewicht nach
   dem Kochen (cooked). Einträge merken sich nur die fertigen Werte (snap), nicht jedes Mal alle Zutaten. */
const per = food => Object.values(food.portions || {})[0] || 100; // Gramm pro Portion
const snap = ({ items, n, cooked, ...food }) => food;
function build({ id, name, items, n, cooked }) {
  const t = sum(items), g = cooked || items.reduce((a, i) => a + i.g, 0), h = 100 / g;
  return { id, name, brand: '', rec: true, unit: 'g', kcal: t.kcal * h, p: t.p * h, c: t.c * h, f: t.f * h, portions: { '1 Portion': g / n }, items, n, cooked };
}
// Manueller Eintrag: food.quick, Werte gelten für g = 100. Nicht angegebene Makros sind null, nicht 0.
const noMac = food => food.p === null && food.c === null && food.f === null;
const open4 = e => e.food.quick ? Math.max(0, e.food.kcal - e.food.p * 4 - e.food.c * 4 - e.food.f * 9) : 0; // kcal ohne bekannte Makros
const amt = (food, g, po) => food.quick ? (noMac(food) ? 'Nur Kalorien' : 'Manuell eingetragen') : po ? `${n2(po)} ${po === 1 ? 'Portion' : 'Portionen'}` : `${n1(g)} ${esc(food.unit)}`;
const n2 = x => x.toLocaleString('de-DE', { maximumFractionDigits: 2 });
const firstPo = food => food.rec ? db.used[food.id] ? db.used[food.id].po || 0 : 1 : 0;
const firstAmount = food => firstPo(food) * per(food) || db.used[food.id]?.g || per(food);
// Geänderte Lebensmittel auch in Rezepten nachziehen, die sie enthalten
function syncRecipes(food, seen = new Set()) {
  if (seen.has(food.id)) return; seen.add(food.id);
  const fresh = i => i.food.id !== food.id ? i : { ...i, food: snap(food), g: i.po ? i.po * per(food) : i.g };
  for (const d of [db.draft, db.redraft]) if (d) d.items = d.items.map(fresh);
  for (const x of db.custom.filter(x => x.items?.some(i => i.food.id === food.id))) { const y = build({ ...x, items: x.items.map(fresh) }); setFood(y, seen); }
}
// Entwurf im Editor. Er wird laufend gespeichert, damit nichts verloren geht, wenn iOS die App schließt.
const blank = id => ({ id, name: '', n: '1', cooked: '', items: [] });
function draft() {
  if (!route.rid) return db.draft ||= blank('r:' + uid());
  if (db.redraft?.id === route.rid) return db.redraft;
  const x = db.custom.find(x => x.id === route.rid);
  return db.redraft = x ? { id: x.id, name: x.name, n: inp2(x.n), cooked: x.cooked ? inp(x.cooked) : '', items: [...x.items] } : blank(route.rid);
}
function addIng(food, g, po) { const d = draft(), i = { id: uid(), food: snap(food), g, po }; d.items.push(i); save(); toast(`${food.name} hinzugefügt`, () => { d.items = d.items.filter(x => x.id !== i.id); }); }

function addItem(day, meal, full, g, po) {
  const food = snap(full), e = { id: uid(), meal, food, g, ...(po ? { po } : {}) };
  mutDay(day).items.push(e);
  if (!food.quick) db.used[food.id] = { food, g, po, n: (db.used[food.id]?.n || 0) + 1, t: Date.now() };
  save();
  return e;
}

/* ---------- Suche ---------- */
const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss');
function localSearch(q) {
  const words = norm(q).split(/\s+/).filter(Boolean);
  const pool = new Map();
  for (const x of [...db.custom, ...Object.values(db.fix)]) pool.set(x.id, x);
  for (const u of Object.values(db.used)) if (!pool.has(u.food.id)) pool.set(u.food.id, u.food);
  for (const x of BASE_FOODS) if (!pool.has(x.id)) pool.set(x.id, x);
  const score = x => (db.used[x.id]?.n || 0) * 2 + (db.favs[x.id] ? 5 : 0) + (norm(x.name).startsWith(words[0]) ? 4 : 0);
  return [...pool.values()].filter(x => { if (route.rid === x.id) return false; const t = norm(x.name + ' ' + x.brand); return words.every(w => t.includes(w)); })
    .sort((a, b) => score(b) - score(a)).slice(0, 12);
}
const OFF_FIELDS = 'code,product_name,product_name_de,brands,nutriments,quantity,serving_quantity';
function fromOFF(h) {
  const x = h.nutriments || {}, v = k => { const y = x[k + '_100g']; return y === null || y === undefined || y === '' ? NaN : Number(y); };
  const kcal = v('energy-kcal'), p = v('proteins'), c = v('carbohydrates'), f = v('fat');
  const name = h.product_name_de || h.product_name;
  if (!name || ![kcal, p, c, f].every(y => Number.isFinite(y) && y >= 0) || kcal > 950) return null;
  const brand = (Array.isArray(h.brands) ? h.brands[0] : String(h.brands || '').split(',')[0] || '') || '';
  const est = p * 4 + c * 4 + f * 9, sv = Number(h.serving_quantity);
  return { id: 'o:' + h.code, name: String(name).trim(), brand: brand.replace(/^xx:/, '').replace(/-/g, ' ').replace(/(^|\s)\p{L}/gu, m => m.toUpperCase()),
    kcal, p, c, f, unit: /\d\s*(ml|cl|l)\b/i.test(h.quantity || '') ? 'ml' : 'g',
    portions: sv > 0 && sv < 1500 && sv !== 100 ? { '1 Portion': sv } : {},
    odd: Math.abs(est - kcal) > 30 && Math.abs(est - kcal) > kcal * 0.25 };
}
async function onlineSearch(q, signal) {
  const get = async u => { const r = await fetch(u, { signal }); if (!r.ok && r.status !== 404) throw new Error(r.status); return r.json(); };
  if (/^\d{8,14}$/.test(q)) {
    const r = await get(`https://world.openfoodfacts.org/api/v2/product/${q}?fields=${OFF_FIELDS}`);
    return [r.product && fromOFF(r.product)].filter(Boolean);
  }
  const clean = q.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
  if (!clean) return [];
  const url = s => `https://search.openfoodfacts.org/search?q=${encodeURIComponent(s)}&langs=de&page_size=40&fields=${OFF_FIELDS}`;
  let hits = (await get(url(clean + ' countries:"en:germany"'))).hits || [];
  if (!hits.length) hits = (await get(url(clean))).hits || [];
  const seen = new Set();
  return hits.map(fromOFF).filter(x => { if (!x) return false; const k = norm(x.name + x.brand) + Math.round(x.kcal); return !seen.has(k) && seen.add(k); }).slice(0, 20);
}

// Barcodes ohne führende Nullen vergleichen (UPC-A und EAN-13 sind sonst verschieden lang)
const bare = c => String(c || '').replace(/^0+/, '');
const codeOf = x => x.code || (x.id.startsWith('o:') ? x.id.slice(2) : '');
function knownCode(c) {
  const all = [...Object.values(db.fix), ...db.custom, ...Object.values(db.used).map(u => u.food), ...Object.values(db.favs)];
  return all.find(x => codeOf(x) && bare(codeOf(x)) === bare(c));
}
async function lookup(code, signal) {
  const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}?fields=${OFF_FIELDS}`, { signal });
  if (!r.ok && r.status !== 404) throw new Error(r.status);
  const p = (await r.json()).product;
  return { food: p ? fromOFF(p) : null, name: p ? String(p.product_name_de || p.product_name || '') : '' };
}

/* ---------- Scannen ---------- */
let torch = null;
const smsg = (text, btns = []) => { const el = $('#smsg'); if (el) el.innerHTML = `<p>${esc(text)}</p>` + btns.map(([a, l]) => `<button class="cta" data-a="${a}">${l}</button>`).join(''); };
async function startScan() {
  const my = route;
  try {
    const cam = await Scanner.start($('#cam'), $('#frame'), c => { if (route === my) found(c); });
    if (cam && route === my) { torch = cam.torch; $('#torch').hidden = !torch; }
  } catch (e) {
    if (route !== my) return;
    $('.scan').classList.add('off');
    smsg(e.name === 'NotAllowedError' ? 'Die App darf die Kamera nicht benutzen. Erlaube den Zugriff und versuch es nochmal, oder tipp die Nummer in die Suche.'
      : 'Die Kamera ist gerade nicht verfügbar. Du kannst die Nummer unter dem Barcode auch in die Suche tippen.', [['rescan', 'Nochmal versuchen']]);
  }
}
async function found(code) {
  const my = route, use = food => swap(toAmount(food));
  my.code = code; my.name = ''; torch = null; $('#torch').hidden = true;
  $('.scan').classList.add('hit');
  const own = knownCode(code); if (own) return use(own);
  smsg('Barcode erkannt, suche Produkt …');
  const c = new AbortController(), to = setTimeout(() => c.abort(), 12000);
  try {
    const r = await lookup(code, c.signal); if (route !== my) return;
    if (r.food) return use(r.food);
    my.name = r.name;
    smsg(r.name ? `Für „${r.name}“ fehlen die Nährwerte. Trag sie einmal ein, dann kennt die App das Produkt.` : `Das Produkt ${code} ist noch nicht in der Datenbank. Leg es einmal an, dann kennt es die App.`, [['scannew', 'Selbst anlegen'], ['rescan', 'Anderes scannen']]);
  } catch {
    if (route === my) smsg('Die Produktdatenbank ist gerade nicht erreichbar.', [['refind', 'Nochmal versuchen'], ['scannew', 'Selbst anlegen']]);
  } finally { clearTimeout(to); }
}

/* ---------- Nährwerte anpassen ---------- */
// Passen Kalorien und Makros zusammen? Ballaststoffe und Rundung erlauben etwas Spielraum.
const fits = v => { const d = v.p * 4 + v.c * 4 + v.f * 9 - v.kcal; return d > 0 ? d <= Math.max(6, v.kcal * 0.05) : -d <= Math.max(7, v.kcal * 0.09); };
const readVals = () => Object.fromEntries(['kcal', 'p', 'c', 'f'].map(k => [k, num($('#v-' + k).value)]));
function checkVals() {
  const v = readVals(), old = route.food, miss = Object.values(v).some(x => !Number.isFinite(x));
  for (const k in v) { const el = $('#o-' + k), same = Number.isFinite(v[k]) && Math.abs(v[k] - old[k]) < 0.05; el.textContent = !Number.isFinite(v[k]) ? `fehlt, bisher ${n1(old[k])}` : same ? '' : `bisher ${n1(old[k])}`; el.classList.toggle('neu', !same); }
  const bad = miss ? 'Ergänze bitte die fehlenden Werte.' : v.p + v.c + v.f > 101 ? 'Protein, Kohlenhydrate und Fett ergeben zusammen mehr als 100 g.' : v.kcal > 950 ? 'Mehr als 950 kcal pro 100 g ist nicht möglich.' : '';
  const el = $('#fit'); el.className = bad || !fits(v) ? 'warn' : 'mut';
  el.textContent = bad || (fits(v) ? 'Kalorien und Makros passen zusammen.' : 'Kalorien und Makros passen nicht ganz zusammen. Schau nochmal genau hin. Bei vielen Ballaststoffen, Süßstoffen oder Alkohol kann das aber stimmen.');
  $('#take').disabled = !!bad;
  return bad ? null : v;
}
function setFood(food, seen) { // überall ersetzen, frühere Tage bleiben unverändert
  if (db.custom.some(x => x.id === food.id)) db.custom = db.custom.map(x => x.id === food.id ? food : x); else db.fix[food.id] = food;
  keepRefs(food, seen);
}
function keepRefs(food, seen) {
  if (db.used[food.id]) db.used[food.id].food = snap(food);
  if (db.favs[food.id]) db.favs[food.id] = snap(food);
  syncRecipes(food, seen);
}
let nextFood = null;

/* ---------- Navigation: history, damit die Zurück-Geste funktioniert ---------- */
let route = history.state?.v ? history.state : { v: 'day', day: today() };
history.replaceState(route, '');
let shown = {}; // Lebensmittel der aktuellen Liste: id -> food
const hush = () => $('#toast').classList.remove('on');
function go(r) { hush(); route = r; history.pushState(r, ''); render(); }
function swap(r) { hush(); route = r; history.replaceState(r, ''); render(); }
const back = () => history.back();
const ctx = () => ({ day: route.day, meal: route.meal, rec: route.rec, rid: route.rid }); // rec: gerade wird eine Zutat gewählt
const toAmount = food => ({ v: 'amount', ...ctx(), food: snap(food), g: firstAmount(food), by: firstPo(food) ? 'po' : '' });
const place = () => route.rec ? 'Zutat hinzufügen' : MEALS[route.meal];
addEventListener('popstate', e => { route = e.state?.v ? e.state : { v: 'day', day: today() }; render(); });

/* ---------- Ansichten ---------- */
// Die Leiste ist ein eigenes, festes Element und wird beim Seitenwechsel nicht neu gebaut
function setNav() {
  const el = $('#nav'); el.hidden = route.v !== 'day' && route.v !== 'goals';
  if (!el.firstChild) el.innerHTML = `<div><button data-a="tab" data-v="day">Tagebuch</button><button class="add" data-a="open" aria-label="Essen hinzufügen">${icon(I.plus, 24)}</button><button data-a="tab" data-v="goals">Ziele</button></div>`;
  el.querySelectorAll('[data-v]').forEach(b => b.dataset.v === route.v ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
}
const head = (title, right = '') => `<div class="head"><button class="ic" data-a="back" aria-label="Zurück">${icon(I.l)}</button><div><h1>${title}</h1></div>${right}</div>`;
const macs = x => `<span class="pr">${n0(x.p)} g P</span> · ${n0(x.c)} g K · ${n0(x.f)} g F`;

// Jede Ansicht liefert [feste Kopfzeile, scrollender Inhalt]
const V = {
  day() {
    const k = route.day, g = goalOf(k), items = getDay(k).items, t = sum(items), left = g.kcal - t.kcal;
    const kc = { P: t.p * 4, C: t.c * 4, F: t.f * 9, U: items.reduce((a, e) => a + open4(e), 0) }, tot = Math.max(g.kcal, kc.P + kc.C + kc.F + kc.U, 1);
    const mac = (c, name, have, goal) => `<div class="${c}"><b>${n0(have)}</b><span class="lab">${name}</span><span class="of">von ${n0(goal)} g</span></div>`;
    return [`<div class="day"><button class="ic" data-a="shift" data-n="-1" aria-label="Vorheriger Tag">${icon(I.l)}</button>
        <button data-a="today"><h1>${dayName(k)}</h1></button>
        <button class="ic" data-a="shift" data-n="1" aria-label="Nächster Tag">${icon(I.r)}</button></div>`, `<div class="view">
      <section class="hero">
        <div class="herotop"><div class="big">${n0(Math.abs(left))}</div>
          <button class="kind" data-a="kind" aria-label="${isTrain(k) ? 'Trainingstag' : 'Ruhetag'}, tippen zum Wechseln">${isTrain(k) ? 'Training' : 'Ruhetag'}</button></div>
        <p class="sub">kcal ${left >= 0 ? 'übrig' : 'über dem Ziel'} <span class="mut">· ${n0(t.kcal)} von ${n0(g.kcal)}</span></p>
        <div class="stack" aria-hidden="true">${['P', 'C', 'F', 'U'].map(m => `<i class="${m}" style="width:${kc[m] / tot * 100}%"></i>`).join('')}</div>
        <div class="mac">${mac('P', 'Protein', t.p, g.p)}${mac('C', 'Kohlenh.', t.c, g.c)}${mac('F', 'Fett', t.f, g.f)}</div>
        ${kc.U >= 1 ? `<p class="lab U mut" style="margin-top:14px">${n0(kc.U)} kcal ohne Angabe der Makros</p>` : ''}
        ${db.goalsSet ? '' : `<button class="link" data-a="tab" data-v="goals" style="margin-top:14px">Das sind Beispielziele. Eigene festlegen</button>`}
        ${Cloud.alert ? '<button class="link warn" data-a="backup">Die automatische Sicherung braucht dich kurz</button>' : ''}
      </section>
      ${Object.entries(MEALS).map(([m, name]) => { const es = mealItems(k, m); return `<section class="meal">
        <div class="mh"><h2>${name}</h2>${es.length ? `<span class="mut">${n0(sum(es).kcal)} kcal</span>` : ''}
          <button class="ic" data-a="open" data-m="${m}" aria-label="Zu ${name} hinzufügen"><span class="plus">${icon(I.plus, 18)}</span></button></div>
        ${es.map(e => { const x = calc(e.food, e.g); return `<button class="row" data-a="edit" data-id="${esc(e.id)}"><span class="t"><span>${esc(e.food.name)}</span><span class="mut sm">${e.food.brand ? esc(e.food.brand) + ' · ' : ''}${amt(e.food, e.g, e.po)}</span></span>
          <span class="r"><span>${n0(x.kcal)}</span>${e.food.p === null ? '' : `<span class="sm pr">${n0(x.p)} g P</span>`}</span></button>`; }).join('')}
      </section>`; }).join('')}</div>`];
  },

  add() {
    return [`<div class="head"><button class="ic" data-a="back" aria-label="Zurück">${icon(I.l)}</button><div><h1>${place()}</h1><p class="mut sm" id="msum"></p></div><button class="done" data-a="back">Fertig</button></div>
      ${route.rec ? '<div style="height:8px"></div>' : `<div class="seg" role="group" aria-label="Mahlzeit wechseln">${Object.entries({ f: 'Frühstück', m: 'Mittag', a: 'Abend', s: 'Snacks' }).map(([m, l]) => `<button data-a="meal" data-m="${m}" aria-pressed="${m === route.meal}">${l}</button>`).join('')}</div>`}
      <div class="search"><span class="mut">${icon(I.s, 20)}</span><input id="q" type="search" enterkeyhint="search" autocomplete="off" autocorrect="off" placeholder="Suche oder Barcode-Nr." aria-label="Lebensmittel suchen" value="${esc(route.q || '')}"><button class="ic" data-a="clear" aria-label="Suche leeren">${icon(I.x, 18)}</button><button class="ic" data-a="scan" aria-label="Barcode scannen">${icon(I.scan, 26)}</button></div>`, `<div class="view"><div id="res"></div></div>`];
  },

  scan() {
    return ["", `<div class="scan"><video id="cam" playsinline muted autoplay></video><div class="frame" id="frame"></div>
      <div class="stop"><button class="ic" data-a="back" aria-label="Zurück">${icon(I.l)}</button><h1>${place()}</h1><button id="torch" data-a="torch" aria-pressed="false" hidden>Licht</button></div>
      <div class="sbot" id="smsg" role="status"><p>Halte den Barcode in den Rahmen, etwa eine Handlänge entfernt.</p></div></div>`];
  },

  check() {
    const { food } = route;
    const row = (k, l, c, un) => `<label class="f ${c}"><span><span ${c ? 'class="lab" style="font-size:16px"' : ''}>${l}</span><span class="mut sm old" id="o-${k}"></span></span><input data-val="${k}" id="v-${k}" inputmode="decimal" autocomplete="off" value="${esc(inp(food[k]))}"><u>${un}</u></label>`;
    return [head('Nährwerte anpassen'), `<div class="view">
      <p class="mut" style="margin:6px 0 12px">${esc(food.name)}, pro 100 ${esc(food.unit)}</p>
      <div class="box fs">${row('kcal', 'Kalorien', '', 'kcal')}${row('f', 'Fett', 'F', 'g')}${row('c', 'Kohlenhydrate', 'C', 'g')}${row('p', 'Protein', 'P', 'g')}</div>
      <p id="fit" role="status" style="margin-top:14px"></p>
      <button class="cta" id="take" data-a="take">Werte übernehmen</button></div>`];
  },

  amount() {
    const { food, g, entry, ing, rec, by } = route, own = db.custom.some(x => x.id === food.id), unit = by ? 'Portionen' : food.unit;
    const chips = by ? [['½', 0.5], ['1', 1], ['1½', 1.5], ['2', 2]].map(([l, k]) => [l, k * per(food)]) : Object.entries({ [`100 ${food.unit}`]: 100, ...food.portions });
    return [head(esc(food.name), `<button class="ic" data-a="fav" aria-label="Favorit" aria-pressed="${!!db.favs[food.id]}"><span ${db.favs[food.id] ? 'class="fav"' : 'class="mut"'}>${icon(I.star)}</span></button>`), `<div class="view">
      <div class="per"><p class="mut sm">${food.rec ? `Rezept, eine Portion hat ${n0(per(food))} g` : `${food.brand ? esc(food.brand) + ', ' : ''}pro 100 ${esc(food.unit)}${food.fixed ? ', von dir geprüft' : ''}`}<br><span class="vals">${(x => `${n0(x.kcal)} kcal · ${n1(x.p)} g P · ${n1(x.c)} g K · ${n1(x.f)} g F`)(food.rec ? calc(food, per(food)) : food)}</span></p>
      ${!food.rec ? '<button data-a="adjust">Nährwerte anpassen</button>' : own && !rec ? '<button data-a="editrec">Rezept bearbeiten</button>' : ''}</div>
      ${food.odd ? '<p class="warn sm" style="margin-top:8px">Kalorien und Makros passen hier nicht zusammen. Vergleich sie kurz mit der Packung.</p>' : ''}
      ${food.rec ? `<div class="seg two2" role="group" aria-label="Einheit">${[['po', 'Portionen'], ['', 'Gramm']].map(([k, l]) => `<button data-a="by" data-by="${k}" aria-pressed="${k === (by || '')}">${l}</button>`).join('')}</div>` : ''}
      <div class="amt"><input id="g" inputmode="decimal" autocomplete="off" maxlength="6" value="${esc(shownG(g))}" aria-label="Menge in ${esc(unit)}"><span>${by ? 'Port.' : esc(unit)}</span></div>
      <div class="chips">${chips.map(([l, v]) => `<button data-a="chip" data-g="${Number(v)}" aria-pressed="false">${esc(l)}${by || l.startsWith('100 ') ? '' : ` <span class="sm">(${n0(v)} ${esc(food.unit)})</span>`}</button>`).join('')}</div>
      <div class="four" id="four"></div><p class="mut" id="after"></p>
      <button class="cta" id="ok" data-a="save">${entry || ing ? 'Speichern' : rec ? 'Zum Rezept hinzufügen' : `Zu ${MEALS[route.meal]} hinzufügen`}</button>
      ${ing ? '<button class="ghost" data-a="deling">Zutat entfernen</button>' : ''}
      ${entry ? '<button class="ghost" data-a="del">Eintrag löschen</button>' : ''}
      ${own && !food.rec ? '<button class="ghost mut" data-a="editfood">Lebensmittel bearbeiten</button>' : ''}</div>`];
  },

  kcal() {
    const { entry, food: x = { name: route.name || '', p: null, c: null, f: null } } = route;
    const f = (k, c, l) => `<label class="f ${c}"><span class="lab" style="font-size:16px">${l}</span><input data-kc="${k}" inputmode="decimal" autocomplete="off" maxlength="5" value="${esc(x[k] === null ? '' : inp(x[k]))}"><u>g</u></label>`;
    return [head('Nur Kalorien'), `<div class="view">
      <div class="amt kc"><input id="kc" inputmode="numeric" autocomplete="off" maxlength="4" value="${esc(x.kcal ?? '')}" aria-label="Kalorien"><span>kcal</span></div>
      <p class="mut" id="after" role="status" style="text-align:center;min-height:24px"></p>
      <button class="cta" id="ok" data-a="savekcal">${entry ? 'Speichern' : `Zu ${MEALS[route.meal]} hinzufügen`}</button>
      <p class="sec" style="margin-top:26px">Wenn du magst</p>
      <div class="box fs"><label class="f"><span>Name</span><input id="kn" class="w" maxlength="80" autocomplete="off" placeholder="z. B. Kantine" value="${esc(x.name)}"></label>
      ${f('p', 'P', 'Protein')}${f('c', 'C', 'Kohlenhydrate')}${f('f', 'F', 'Fett')}</div>
      <p class="warn sm" id="err" role="status" style="margin-top:10px"></p>
      ${entry ? '<button class="ghost" data-a="del">Eintrag löschen</button>' : ''}</div>`];
  },

  recipes() {
    shown = {}; const all = db.custom.filter(x => x.rec).sort((a, b) => (db.used[b.id]?.t || 0) - (db.used[a.id]?.t || 0) || a.name.localeCompare(b.name, 'de')), d = db.draft;
    return [head('Rezepte'), `<div class="view">${all.map(foodRow).join('')}
      ${all.length || d ? '' : '<p class="mut" style="margin-top:10px">Leg ein Gericht einmal mit allen Zutaten an. Danach trägst du nur noch ein, wie viele Portionen du gegessen hast.</p>'}
      <button class="cta" data-a="newrec">${d ? `Entwurf fortsetzen${d.name.trim() ? `: ${esc(d.name)}` : ''}` : 'Neues Rezept'}</button></div>`];
  },

  recipe() {
    const d = draft(), { rid } = route;
    const f = (k, l, v, un) => `<label class="f"><span>${l}</span><input data-rec="${k}" inputmode="decimal" autocomplete="off" maxlength="6" value="${esc(v)}"><u>${un}</u></label>`;
    return [head(rid ? 'Rezept bearbeiten' : 'Neues Rezept'), `<div class="view">
      <div class="box fs"><label class="f"><span>Name</span><input data-rec="name" class="w" maxlength="80" autocomplete="off" value="${esc(d.name)}"></label>${f('n', 'Ergibt', d.n, 'Port.')}</div>
      <p class="sec">Zutaten</p>
      ${d.items.map(i => { const x = calc(i.food, i.g); return `<button class="row" data-a="ing" data-id="${esc(i.id)}"><span class="t"><span>${esc(i.food.name)}</span><span class="mut sm">${i.food.brand ? esc(i.food.brand) + ' · ' : ''}${amt(i.food, i.g, i.po)}</span></span><span class="r"><span>${n0(x.kcal)}</span><span class="sm pr">${n0(x.p)} g P</span></span></button>`; }).join('')}
      <button class="box copy" data-a="adding" style="margin-top:8px"><span class="plus">${icon(I.plus, 18)}</span><b class="t">Zutat hinzufügen</b></button>
      <p class="sec" style="margin-top:26px">Eine Portion hat</p><div class="four" id="four" style="margin-top:6px"></div>
      <p class="sec">Wenn du magst</p><div class="box fs">${f('cooked', 'Gewicht nach dem Kochen', d.cooked, 'g')}</div>
      <p class="mut sm" style="margin-top:8px">Nur nötig, wenn du deine Portion später in Gramm abwiegst.</p>
      <p class="warn" id="err" role="alert" style="margin-top:12px"></p>
      <button class="cta" data-a="saverec">Rezept speichern</button>
      ${rid ? '<button class="ghost" data-a="delfood">Rezept löschen</button>' : '<button class="ghost" data-a="drop">Entwurf verwerfen</button>'}</div>`];
  },

  food() {
    const x = route.food || { name: route.name || '' }, u = x.unit || 'g', por = Object.values(x.portions || {})[0];
    const f = (id, l, v, un) => `<label class="f"><span>${l}</span><input id="${id}" inputmode="decimal" autocomplete="off" value="${esc(inp(v))}"><u>${un}</u></label>`;
    return [head(route.food ? 'Lebensmittel bearbeiten' : 'Eigenes Lebensmittel'), `<div class="view">
      <div class="box fs"><label class="f"><span>Name</span><input id="fn" class="w" maxlength="80" autocomplete="off" value="${esc(x.name)}"></label>
      <label class="f"><span>Einheit</span><select id="fu"><option value="g" ${u === 'g' ? 'selected' : ''}>Gramm</option><option value="ml" ${u === 'ml' ? 'selected' : ''}>Milliliter</option></select></label></div>
      <p class="sec">Nährwerte pro 100 g oder 100 ml</p>
      <div class="box fs">${f('fk', 'Kalorien', x.kcal, 'kcal')}${f('fp', 'Protein', x.p, 'g')}${f('fc', 'Kohlenhydrate', x.c, 'g')}${f('ff', 'Fett', x.f, 'g')}</div>
      <p class="sec">Wenn du magst</p><div class="box fs">${f('fs', 'Eine Portion hat', por, 'g/ml')}</div>
      <p class="warn" id="err" role="alert" style="margin-top:12px"></p>
      <button class="cta" data-a="savefood">Speichern</button>
      ${route.food ? '<button class="ghost" data-a="delfood">Lebensmittel löschen</button>' : ''}</div>`];
  },

  backup() {
    const two = (a, b) => `<div class="two" style="margin-top:12px">${a}${b}</div>`, b = (a, l) => `<button class="on" data-a="${a}">${l}</button>`;
    const auto = !Cloud.on ? `<p class="mut sm">Sichert von selbst in dein eigenes privates GitHub-Repo. Einmal einrichten, danach musst du an nichts mehr denken.</p><button class="cta" data-a="setup" style="margin-top:12px">Einrichten</button>`
      : Cloud.hold ? `<p>${blankDb() ? 'Auf diesem Gerät ist noch nichts eingetragen, in deinem Repo liegt aber eine Sicherung.' : 'In deinem Repo liegt eine Sicherung, die nicht zum Stand auf diesem Gerät passt. Welche Daten möchtest du behalten?'}</p>
        <button class="cta" data-a="cloudget">${blankDb() ? 'Sicherung holen' : 'Die aus der Sicherung'}</button>${blankDb() ? '' : '<button class="ghost" data-a="cloudput">Die auf diesem Gerät</button>'}`
      : `<p><b class="${Cloud.alert ? 'warn' : ''}">${cloudState()}</b><br><span class="mut sm">${esc(Cloud.repo)}</span></p>
        ${['key', 'access', 'missing', 'public'].includes(Cloud.err) ? `<p class="warn sm" style="margin-top:8px">${CLOUD_ERR[Cloud.err]}</p><button class="cta" data-a="setup" style="margin-top:12px">Neu verbinden</button>` : ''}
        ${two(b('cloudnow', 'Jetzt sichern'), b('cloudget', 'Wiederherstellen'))}`;
    return [head('Daten sichern'), `<div class="view">
      <p class="sec" style="margin-top:8px">Automatisch</p><div class="box">${auto}</div>
      ${Cloud.on ? '<button class="ghost mut" data-a="clouddrop">Verbindung trennen</button>' : ''}
      <p class="sec" style="margin-top:26px">Als Datei</p><div class="box"><p class="mut sm">Ohne Konto. Du legst die Datei selbst ab, zum Beispiel in iCloud Drive.</p>
      ${two(b('export', 'Datei sichern'), b('import', 'Wiederherstellen'))}</div>
      <input type="file" id="file" accept=".json,application/json" hidden></div>`];
  },

  setup() {
    const link = (u, l) => `<a class="cta" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${l}</a>`;
    return [head('Automatisch sichern'), `<div class="view">
      <p class="mut" style="margin-top:6px">Du brauchst ein kostenloses GitHub-Konto. Das Repo gehört dir und nur du kannst es sehen.</p>
      <p class="sec">1. Privates Repo anlegen</p><div class="box"><p class="sm">Name und „Private“ sind schon ausgefüllt. Tippe unten auf „Create repository“.</p>
      ${link('https://github.com/new?name=happen-daten&description=Sicherung+meiner+Happen-Daten&visibility=private', 'Repo anlegen')}</div>
      <p class="sec">2. Schlüssel erstellen</p><div class="box"><p class="sm">Wähle bei „Repository access“ den Punkt <b>„Only select repositories“</b> und dort nur <b>happen-daten</b>. Tippe unten auf „Generate token“ und kopiere den Schlüssel.</p>
      ${link('https://github.com/settings/personal-access-tokens/new?name=Happen-Sicherung&description=Sichert+die+Happen-Daten&expires_in=366&contents=write', 'Schlüssel erstellen')}</div>
      <p class="sec">3. Schlüssel hier einfügen</p>
      <div class="box fs"><label class="f"><span>Schlüssel</span><input id="ct" class="w" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="github_pat_…"></label>
      <label class="f"><span>Repo</span><input id="cr" class="w" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" value="${esc(Cloud.repo || 'happen-daten')}"></label></div>
      <p class="warn" id="err" role="alert" style="margin-top:12px"></p>
      <button class="cta" id="ok" data-a="cloudon">Verbinden</button>
      <p class="mut sm" style="margin-top:12px">Der Schlüssel bleibt auf diesem Gerät und geht nur an GitHub. Gib ihn niemandem. Er gilt ein Jahr, danach sagt dir die App Bescheid.</p></div>`];
  },

  goals() {
    const f = (t, id, l, v, un) => `<label class="f ${{ p: 'P', f: 'F' }[id] || ''}"><span ${id === 'kcal' ? '' : 'class="lab" style="font-size:16px"'}>${l}</span><input data-goal="${t}.${id}" inputmode="numeric" value="${esc(inp(v))}"><u>${un}</u></label>`;
    const block = (t, title) => { const g = db.goals[t]; return `<p class="sec">${title}</p><div class="box fs">${f(t, 'kcal', 'Kalorien', g.kcal, 'kcal')}${f(t, 'p', 'Protein', g.p, 'g')}${f(t, 'f', 'Fett', g.f, 'g')}
      <label class="f C"><span class="lab" style="font-size:16px">Kohlenhydrate</span><span class="mut">Rest: <b id="c-${t}">${n0(carbs(g))}</b> g</span></label></div>`; };
    return [`<div class="day solo"><h1>Ziele</h1></div>`, `<div class="view">
      <button class="box copy" data-a="calc" style="margin-top:0"><span class="t"><b>Ziele berechnen lassen</b><span class="mut sm">Für Muskelaufbau, aus Gewicht und Aktivität</span></span>${icon(I.r)}</button>
      ${block('train', 'Trainingstag')}${block('rest', 'Ruhetag')}
      <p class="sec">Wann trainierst du?</p>
      <div class="wk">${[1, 2, 3, 4, 5, 6, 0].map(d => `<button data-a="week" data-d="${d}" aria-pressed="${db.week.includes(d)}">${['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'][d]}</button>`).join('')}</div>
      <p class="sec">Sicherung</p>
      <button class="box copy" data-a="backup" style="margin-top:6px"><span class="t"><b>Daten sichern</b><span class="mut sm" id="bst">${cloudState()}</span></span>${icon(I.r)}</button>
      <p class="mut sm" style="margin-top:22px">Produktdaten: Open Food Facts (ODbL). Grundnahrungsmittel sind Durchschnittswerte.</p></div>`];
  },

  calc() {
    const b = db.body, f = (id, l, un) => `<label class="f"><span>${l}</span><input id="b-${id}" data-body="${id}" inputmode="decimal" value="${esc(b[id])}"><u>${un}</u></label>`;
    const opt = (v, l, c) => `<option value="${v}" ${v === c ? 'selected' : ''}>${l}</option>`;
    return [head('Ziele berechnen'), `<div class="view">
      <div class="box fs">${f('kg', 'Gewicht', 'kg')}${f('cm', 'Größe', 'cm')}${f('age', 'Alter', 'J.')}
      <label class="f"><span>Formel für</span><select data-body="sex" id="b-sex">${opt('m', 'Männer', b.sex)}${opt('w', 'Frauen', b.sex)}</select></label>
      <label class="f"><span>Alltag</span><select data-body="act" id="b-act">${opt('1.4', 'Wenig Bewegung', b.act)}${opt('1.55', 'Sitzen + Gym', b.act)}${opt('1.7', 'Aktiv + Gym', b.act)}${opt('1.85', 'Sehr aktiv + Gym', b.act)}</select></label></div>
      <div id="cres"></div></div>`];
  },
};

/* ---------- Teil-Aktualisierungen ---------- */
const foodRow = y0 => { const x = db.fix[y0.id] || db.custom.find(c => c.id === y0.id) || y0; shown[x.id] = x; const g = firstAmount(x), y = calc(x, g);
  return `<div class="line"><button class="row" data-a="pick" data-id="${esc(x.id)}"><span class="t"><span>${esc(x.name)}</span><span class="mut sm">${x.brand ? esc(x.brand) + ' · ' : ''}${amt(x, g, firstPo(x))}${x.odd ? ' · <span class="warn">Werte prüfen</span>' : ''}</span></span>
    <span class="r"><span>${n0(y.kcal)}</span><span class="sm pr">${n0(y.p)} g P</span></span></button>
    <button class="ic" data-a="quick" data-id="${esc(x.id)}" aria-label="${esc(x.name)} direkt hinzufügen" style="margin-right:-8px"><span class="plus">${icon(I.plus, 18)}</span></button></div>`; };

/* ---------- Sicherung ---------- */
const CLOUD_ERR = {
  key: 'GitHub nimmt den Schlüssel nicht an. Vielleicht ist er abgelaufen oder nicht vollständig kopiert.',
  access: 'Der Schlüssel darf in diesem Repo nichts speichern. Er braucht bei „Contents“ das Recht „Read and write“.',
  missing: 'Dieses Repo gibt es nicht, oder der Schlüssel hat keinen Zugriff darauf.',
  public: 'Dieses Repo ist öffentlich, jeder könnte deine Daten lesen. Stell es auf privat oder nimm ein anderes.',
  name: 'Der Name des Repos stimmt so nicht. Erwartet wird zum Beispiel happen-daten.',
  offline: 'GitHub ist gerade nicht erreichbar. Prüf deine Internetverbindung.', later: 'GitHub hat gerade ein Problem. Versuch es später nochmal.',
  none: 'In deinem Repo liegt noch keine Sicherung.', broken: 'Die Sicherung im Repo ist beschädigt. Deine Daten hier wurden nicht verändert.',
};
const cloudMsg = e => CLOUD_ERR[e.code] || CLOUD_ERR.later;
const when = t => { const d = new Date(t); return `${dkey(d) === today() ? 'heute' : d.toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })}, ${d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}`; };
const cloudState = () => !Cloud.on ? 'Automatisch oder als Datei' : Cloud.hold ? 'Automatik pausiert, bitte prüfen' : Cloud.alert ? 'Automatik klappt gerade nicht'
  : Cloud.last ? `Automatisch gesichert: ${when(Cloud.last)}` : 'Automatik ist an';
const blankDb = () => !db.goalsSet && !db.custom.length && !Object.keys(db.used).length && !db.draft?.items.length && !Object.values(db.days).some(d => d.items.length);
// Gültige Sicherung übernehmen, sonst nichts verändern
function restore(text, undone) {
  let x; try { x = JSON.parse(text); } catch { return false; }
  if (x?.v !== 1 || !x.days || !x.goals?.train || !x.goals?.rest) return false;
  const old = db; db = { ...fresh(), ...x }; save(); render(); toast('Daten wiederhergestellt', () => { db = old; undone?.(); });
  return true;
}
const sofar = items => items.length ? `${items.length} ${items.length === 1 ? 'Zutat' : 'Zutaten'} · ${n0(sum(items).kcal)} kcal` : 'Noch keine Zutaten';
const four = x => `<div><b>${n0(x.kcal)}</b><span class="mut sm">kcal</span></div>` + [['P', 'Protein', x.p], ['C', 'Kohlenh.', x.c], ['F', 'Fett', x.f]].map(([c, l, v]) => `<div class="${c}"><b>${n0(v)} g</b><span class="lab">${l}</span></div>`).join('');
const readKcal = () => ({ kcal: Number($('#kc').value.replace(/\D/g, '')), ...Object.fromEntries(['p', 'c', 'f'].map(k => { const x = num($(`[data-kc=${k}]`).value); return [k, Number.isFinite(x) ? x : null]; })) });
function kcalInfo() {
  const v = readKcal(), k = goalOf(route.day).kcal - sum(getDay(route.day).items.filter(e => e.id !== route.entry)).kcal - v.kcal, m = v.p * 4 + v.c * 4 + v.f * 9;
  $('#ok').disabled = !v.kcal;
  $('#after').textContent = v.kcal ? `Danach ${n0(Math.abs(k))} kcal ${k >= 0 ? 'übrig' : 'über dem Ziel'}` : '';
  $('#err').textContent = v.kcal && m > v.kcal * 1.1 + 5 ? `Die Makros ergeben zusammen schon ${n0(m)} kcal. Schau nochmal kurz drüber.` : '';
}
function recSum() {
  const d = draft(), n = num(d.n), t = sum(d.items);
  $('#four').innerHTML = four(calc(t, n > 0 ? 100 / n : 0)); $('#err').textContent = '';
}

let timer, ctrl;
function results() {
  const el = $('#res'); if (!el) return;
  clearTimeout(timer); ctrl?.abort(); shown = {};
  const { day, meal } = route, q = (route.q || '').trim();
  const own = `<button class="link" data-a="newfood" style="margin-top:14px">Eigenes Lebensmittel anlegen</button>${q && !route.rec ? '<br><button class="link" data-a="kcal">Nur Kalorien eintragen</button>' : ''}`;
  const s = sum(route.rec ? draft().items : mealItems(day, meal));
  $('#msum').innerHTML = route.rec ? sofar(draft().items) : s.kcal ? `${n0(s.kcal)} kcal · ${macs(s)}` : 'Noch nichts eingetragen';
  if (!q) {
    const y = route.rec ? [] : mealItems(shift(day, -1), meal);
    const used = Object.values(db.used).sort((a, b) => b.t - a.t).map(u => u.food).filter(x => x.id !== route.rid);
    const favs = Object.values(db.favs).filter(x => x.id !== route.rid), rest = used.filter(x => !db.favs[x.id]).slice(0, 25);
    const start = ['Haferflocken', 'Magerquark', 'Skyr, natur', 'Ei', 'Hähnchenbrust, roh', 'Reis, roh', 'Whey-Proteinpulver', 'Banane'].map(n => BASE_FOODS.find(x => x.name === n)).filter(x => !db.used[x.id] && !db.favs[x.id]);
    el.innerHTML = (y.length ? `<button class="box copy" data-a="copy">${icon(I.copy)}<span class="t"><b>Vom Vortag übernehmen</b><span class="mut sm">${esc(y.map(e => e.food.name).join(', '))}</span></span><span>${n0(sum(y).kcal)} kcal</span></button>` : '')
      + (route.rec ? '' : `<div class="two tiles"><button class="box" data-a="recipes">${icon(I.pot)}Rezepte</button><button class="box" data-a="kcal">${icon(I.pen)}Nur Kalorien</button></div>`)
      + (favs.length ? `<p class="sec">Favoriten</p><div>${favs.map(foodRow).join('')}</div>` : '')
      + (rest.length ? `<p class="sec">Zuletzt gegessen</p><div>${rest.map(foodRow).join('')}</div>` : '')
      + (start.length && favs.length + rest.length < 8 ? `<p class="sec">Vorschläge</p><div>${start.map(foodRow).join('')}</div>` : '') + own;
    return;
  }
  const code = /^\d{8,14}$/.test(q), loc = code ? [knownCode(q)].filter(Boolean) : localSearch(q);
  el.innerHTML = `<div style="margin-top:8px">${loc.map(foodRow).join('')}</div><div id="on">${q.length > 2 ? '<p class="sec">Suche Produkte …</p>' : ''}</div>${own}`;
  if (q.length < 3) return;
  timer = setTimeout(async () => {
    const c = ctrl = new AbortController(); let late = false;
    const to = setTimeout(() => { late = true; c.abort(); }, 12000);
    try {
      const have = new Set(loc.map(x => x.id)), r = (await onlineSearch(q, c.signal)).filter(x => !have.has(x.id));
      if (c === ctrl && $('#on')) $('#on').innerHTML = r.length ? `<p class="sec">Produkte</p><div>${r.map(foodRow).join('')}</div>` : `<p class="sec">${loc.length ? 'Keine weiteren Produkte gefunden.' : 'Nichts gefunden. Du kannst es selbst anlegen.'}</p>`;
    } catch (e) {
      if ((e.name !== 'AbortError' || late) && c === ctrl && $('#on')) $('#on').innerHTML = `<p class="sec">Die Produktsuche ist gerade nicht erreichbar.</p><button class="link" data-a="retry">Nochmal versuchen</button>`;
    } finally { clearTimeout(to); }
  }, 500);
}

function preview() {
  const g = amtG(), ok = g > 0 && g <= 9999, x = calc(route.food, ok ? g : 0);
  $('#four').innerHTML = four(x); $('#ok').disabled = !ok;
  document.querySelectorAll('[data-a=chip]').forEach(b => b.setAttribute('aria-pressed', Math.abs(Number(b.dataset.g) - g) < 0.01));
  if (route.rec) return;
  const goal = goalOf(route.day), t = sum(getDay(route.day).items.filter(e => e.id !== route.entry));
  const k = goal.kcal - t.kcal - x.kcal, p = goal.p - t.p - x.p;
  $('#after').textContent = `Danach ${k >= 0 ? `${n0(k)} kcal übrig` : `${n0(-k)} kcal über dem Ziel`}, ${p > 0.5 ? `noch ${n0(p)} g Protein` : 'Proteinziel erreicht'}.`;
}

// Mifflin-St-Jeor × Aktivität, plus moderater Überschuss für Muskelaufbau
function suggest() {
  const b = db.body, kg = num(b.kg), cm = num(b.cm), age = num(b.age);
  if (!(kg >= 35 && kg <= 250 && cm >= 130 && cm <= 230 && age >= 18 && age <= 90)) return null;
  const need = (10 * kg + 6.25 * cm - 5 * age + (b.sex === 'm' ? 5 : -161)) * Number(b.act), r = x => Math.round(x / 10) * 10;
  const p = Math.round(kg * 2), f = Math.round(kg);
  return { need: r(need), train: { kcal: r(need + 350), p, f }, rest: { kcal: r(need + 100), p, f } };
}
function calcResult() {
  const s = suggest(), col = (l, g) => `<div class="box"><p class="mut sm">${l}</p><p style="font-size:30px;font-weight:700;letter-spacing:-.03em">${n0(g.kcal)}</p><p class="mut sm">kcal</p><p class="sm" style="margin-top:8px">${g.p} g Protein<br>${carbs(g)} g Kohlenh.<br>${g.f} g Fett</p></div>`;
  $('#cres').innerHTML = s ? `<p class="sec">Vorschlag für Muskelaufbau</p><div class="two">${col('Trainingstag', s.train)}${col('Ruhetag', s.rest)}</div>
    <p class="mut sm" style="margin-top:12px">Dein Verbrauch liegt geschätzt bei ${n0(s.need)} kcal am Tag. Dazu kommen 350 kcal an Trainingstagen und 100 an Ruhetagen. Beobachte dein Gewicht zwei bis drei Wochen und passe dann an.</p>
    <button class="cta" data-a="usecalc">Diese Ziele übernehmen</button>` : '<p class="mut" style="margin-top:16px">Trag Gewicht, Größe und Alter ein (ab 18 Jahren), dann siehst du hier deinen Vorschlag.</p>';
}

let tt;
function toast(msg, undo) {
  const el = $('#toast'); el.textContent = msg; clearTimeout(tt);
  if (undo) { const b = document.createElement('button'); b.textContent = 'Rückgängig'; b.onclick = () => { undo(); save(); el.classList.remove('on'); render(true); }; el.append(b); }
  el.classList.add('on'); tt = setTimeout(() => el.classList.remove('on'), undo ? 5000 : Math.max(2200, msg.length * 65));
}

// feine Linie unter der Kopfzeile, sobald Inhalt darunter verschwindet
const edge = () => $('#top').classList.toggle('scrolled', $('#app').scrollTop > 2);
function render(keep) {
  Scanner.stop();
  const box = $('#app'), y = box.scrollTop;
  const [top, body] = (V[route.v] || V.day)();
  $('#top').innerHTML = top; $('#top').hidden = !top; box.innerHTML = body;
  setNav();
  if (route.v === 'add') results();
  if (route.v === 'amount') preview();
  if (route.v === 'recipe') recSum();
  if (route.v === 'kcal') kcalInfo();
  if (route.v === 'calc') calcResult();
  if (route.v === 'scan') startScan();
  if (route.v === 'check') checkVals();
  box.scrollTop = keep === true ? y : 0; edge();
}

/* ---------- Aktionen ---------- */
const A = {
  back, retry: results,
  tab: d => swap(d.v === 'day' ? { v: 'day', day: today() } : { v: d.v }),
  shift: d => swap({ v: 'day', day: shift(route.day, Number(d.n)) }),
  today: () => swap({ v: 'day', day: today() }),
  kind() { const t = isTrain(route.day); mutDay(route.day).train = !t; save(); render(true); },
  open(d) { go({ v: 'add', day: route.day || today(), meal: d.m || mealNow(), q: '' }); },
  meal(d) { if (d.m !== route.meal) swap({ ...route, meal: d.m }); }, // Suchtext bleibt stehen
  scan() { go({ v: 'scan', ...ctx() }); },
  adjust() { go({ v: 'check', ...ctx(), entry: route.entry, food: route.food }); },
  take() {
    const v = checkVals(); if (!v) return;
    const food = { ...route.food, ...v, odd: false, fixed: today() }, { day, entry } = route;
    setFood(food);
    const e = entry && getDay(day).items.find(x => x.id === entry); if (e) e.food = food;
    save(); nextFood = food; back(); toast('Nährwerte angepasst');
  },
  rescan: () => swap({ v: 'scan', ...ctx() }),
  refind: () => found(route.code),
  scannew: () => swap({ v: 'food', ...ctx(), name: route.name, code: route.code }),
  torch() { const b = $('#torch'), on = b.getAttribute('aria-pressed') !== 'true'; torch?.(on).then(() => b.setAttribute('aria-pressed', on)).catch(() => toast('Das Licht lässt sich nicht einschalten')); },
  clear() { route.q = ''; history.replaceState(route, ''); $('#q').value = ''; $('#q').focus(); results(); },
  pick(d) { go(toAmount(shown[d.id])); },
  quick(d) { const x = shown[d.id]; if (route.rec) { addIng(x, firstAmount(x), firstPo(x)); return results(); } const day = route.day, e = addItem(day, route.meal, x, firstAmount(x), firstPo(x)); results(); added(day, [e], `${x.name} hinzugefügt`); },
  copy() { const { day, meal } = route, es = mealItems(shift(day, -1), meal).map(e => addItem(day, meal, e.food, e.g, e.po)); back(); added(day, es, `${MEALS[meal]} übernommen`); },
  edit(d) { const e = getDay(route.day).items.find(x => x.id === d.id); if (e?.food.quick) go({ v: 'kcal', day: route.day, meal: e.meal, food: e.food, entry: e.id }); else if (e) go({ v: 'amount', day: route.day, meal: e.meal, food: e.food, g: e.g, by: e.po ? 'po' : '', entry: e.id }); },
  chip(d) { $('#g').value = shownG(Number(d.g)); keepG(); preview(); },
  by(d) { keepG(); swap({ ...route, by: d.by }); },
  save() {
    const g = amtG(), { day, meal, food, entry, ing, rec } = route, po = route.by ? Math.round(g / per(food) * 100) / 100 : 0; if (!(g > 0 && g <= 9999)) return;
    if (rec) {
      if (ing) { const d = draft(); d.items = d.items.map(i => i.id === ing ? { ...i, food, g, po } : i); save(); } else addIng(food, g, po);
    } else if (entry) { const e = getDay(day).items.find(x => x.id === entry); if (e) { e.g = g; e.po = po; if (db.used[food.id]) Object.assign(db.used[food.id], { g, po }); save(); } toast('Gespeichert'); }
    else added(day, [addItem(day, meal, food, g, po)], `${food.name} hinzugefügt`);
    clearQ = true; back();
  },
  del() { const { day, entry } = route, a = mutDay(day).items, i = a.findIndex(x => x.id === entry); if (i < 0) return back(); const [e] = a.splice(i, 1); save(); back(); toast('Eintrag gelöscht', () => mutDay(day).items.splice(i, 0, e)); },
  fav() { const x = route.food; if (db.favs[x.id]) delete db.favs[x.id]; else db.favs[x.id] = snap(x); save(); route.g = amtG() || route.g; render(true); },
  kcal() { const q = (route.q || '').trim(); go({ v: 'kcal', day: route.day, meal: route.meal, name: /^\d+$/.test(q) ? '' : q }); $('#kc').focus(); },
  savekcal() {
    const v = readKcal(), { day, meal, entry } = route; if (!v.kcal) return;
    const food = { id: route.food?.id || 'k:' + uid(), name: $('#kn').value.trim() || 'Manueller Eintrag', brand: '', quick: true, unit: 'g', portions: {}, ...v };
    if (entry) { const e = getDay(day).items.find(x => x.id === entry); if (e) e.food = food; save(); toast('Gespeichert'); }
    else added(day, [addItem(day, meal, food, 100)], `${n0(v.kcal)} kcal hinzugefügt`);
    clearQ = true; back();
  },
  recipes() { go({ v: 'recipes', day: route.day, meal: route.meal }); },
  newrec() { go({ v: 'recipe', day: route.day, meal: route.meal }); },
  editrec() { db.redraft = null; swap({ v: 'recipe', day: route.day, meal: route.meal, rid: route.food.id, entry: route.entry, g: route.g, by: route.by }); },
  adding() { go({ v: 'add', ...ctx(), rec: true, q: '' }); },
  ing(d) { const i = draft().items.find(x => x.id === d.id); if (i) go({ v: 'amount', ...ctx(), rec: true, ing: i.id, food: i.food, g: i.g, by: i.po ? 'po' : '' }); },
  deling() { const d = draft(), k = d.items.findIndex(x => x.id === route.ing); if (k < 0) return back(); const [i] = d.items.splice(k, 1); save(); back(); toast('Zutat entfernt', () => d.items.splice(k, 0, i)); },
  drop() { const d = db.draft; db.draft = null; save(); back(); toast('Entwurf verworfen', () => { db.draft = d; }); },
  saverec() {
    const d = draft(), name = d.name.trim(), n = num(d.n), cooked = String(d.cooked).trim() ? num(d.cooked) : 0;
    const bad = !name ? 'Gib dem Rezept einen Namen.' : !d.items.length ? 'Füge mindestens eine Zutat hinzu.' : !(n > 0 && n <= 100) ? 'Trag ein, wie viele Portionen das Rezept ergibt.' : !Number.isFinite(cooked) ? 'Das Gewicht nach dem Kochen ist keine gültige Zahl.' : '';
    const food = bad ? null : build({ id: d.id, name, items: d.items, n, cooked }), err = bad || (food.kcal > 950 ? 'Das Gewicht nach dem Kochen ist zu klein für diese Zutaten.' : '');
    if (err) { $('#err').textContent = err; return; }
    const { rid, entry, by } = route, is = db.custom.some(x => x.id === food.id), old = db.custom.find(x => x.id === food.id);
    if (rid) db.redraft = null; else db.draft = null;
    db.custom = is ? db.custom.map(x => x.id === food.id ? food : x) : [...db.custom, food];
    keepRefs(food);
    // Portionen bleiben Portionen, auch wenn eine jetzt mehr oder weniger wiegt
    const g = !rid ? firstAmount(food) : by && old ? route.g / per(old) * per(food) : route.g;
    const e = entry && getDay(route.day).items.find(x => x.id === entry); if (e) { e.food = snap(food); if (e.po) e.g = e.po * per(food); }
    save(); swap({ v: 'amount', day: route.day, meal: route.meal, entry, food: snap(food), g, by: rid ? by : 'po' }); toast('Rezept gespeichert');
  },
  newfood() { const q = (route.q || '').trim(); go({ v: 'food', ...ctx(), name: /^\d+$/.test(q) ? '' : q, code: /^\d{8,14}$/.test(q) ? q : '' }); },
  editfood() { swap({ ...route, v: 'food', back: route }); },
  savefood() {
    const name = $('#fn').value.trim(), [kcal, p, c, f] = ['fk', 'fp', 'fc', 'ff'].map(i => num($('#' + i).value)), s = num($('#fs').value);
    const err = !name ? 'Gib dem Lebensmittel einen Namen.' : ![kcal, p, c, f].every(Number.isFinite) ? 'Trag alle vier Nährwerte ein, notfalls 0.' : p + c + f > 101 ? 'Protein, Kohlenhydrate und Fett ergeben zusammen mehr als 100 g.' : kcal > 950 ? 'Mehr als 950 kcal pro 100 g ist nicht möglich.' : '';
    if (err) { $('#err').textContent = err; return; }
    const food = { id: route.food?.id || 'c:' + uid(), name, brand: '', kcal, p, c, f, unit: $('#fu').value, portions: s > 0 ? { '1 Portion': s } : {}, code: route.food?.code || route.code || '' };
    db.custom = [...db.custom.filter(x => x.id !== food.id), food];
    keepRefs(food);
    // Ein geöffneter Eintrag bekommt die korrigierten Werte, ältere Tage bleiben unverändert.
    const e = route.entry && getDay(route.day).items.find(x => x.id === route.entry); if (e) e.food = food;
    save(); swap({ v: 'amount', ...ctx(), entry: route.entry, ing: route.ing, food, g: route.g || firstAmount(food) });
  },
  delfood() { const id = route.v === 'recipe' ? route.rid : route.food.id, o = db.custom.find(x => x.id === id), u = db.used[id], v = db.favs[id]; db.custom = db.custom.filter(x => x.id !== id); delete db.used[id]; delete db.favs[id]; delete db.fix[id]; save(); back(); toast(o?.rec ? 'Rezept gelöscht' : 'Lebensmittel gelöscht', () => { db.custom.push(o); if (u) db.used[id] = u; if (v) db.favs[id] = v; }); },
  week(d) { const n = Number(d.d); db.week = db.week.includes(n) ? db.week.filter(x => x !== n) : [...db.week, n]; save(); render(true); },
  calc: () => go({ v: 'calc' }),
  usecalc() { const s = suggest(); if (!s) return; db.goals = { train: s.train, rest: s.rest }; db.goalsSet = true; save(); back(); toast('Ziele übernommen'); },
  export() {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(db)], { type: 'application/json' }));
    a.download = 'happen-sicherung.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  },
  import: () => { $('#file').value = ''; $('#file').click(); },
  backup: () => go({ v: 'backup' }),
  setup: () => go({ v: 'setup' }),
  async cloudon() {
    const b = $('#ok'), my = route; b.disabled = true; b.textContent = 'Verbinde …'; $('#err').textContent = '';
    try { await Cloud.connect($('#ct').value.trim(), $('#cr').value); if (route !== my) return; back(); toast(Cloud.hold ? 'Sicherung gefunden' : 'Automatische Sicherung ist an'); }
    catch (e) { if (route === my) { $('#err').textContent = cloudMsg(e); b.disabled = false; b.textContent = 'Verbinden'; } }
  },
  async cloudnow() {
    if (blankDb()) return toast('Es gibt noch nichts zu sichern');
    toast('Sichere …'); await Cloud.push(); if (Cloud.on) toast(Cloud.hold ? 'Bitte erst auswählen' : Cloud.err ? cloudMsg({ code: Cloud.err }) : 'Gesichert');
  },
  async cloudget() {
    if (!blankDb() && !confirm('Die Daten auf diesem Gerät werden durch die Sicherung ersetzt. Fortfahren?')) return;
    toast('Lade Sicherung …');
    // Rückgängig: Automatik anhalten, damit der alte Stand die Sicherung nicht ungefragt überschreibt
    try { await Cloud.restore(t => restore(t, Cloud.ask)); if (route.v === 'backup') render(true); } catch (e) { toast(cloudMsg(e)); }
  },
  async cloudput() { try { await Cloud.replace(); toast(Cloud.err ? cloudMsg({ code: Cloud.err }) : 'Gesichert'); } catch (e) { toast(cloudMsg(e)); } },
  clouddrop() { Cloud.drop(); render(true); toast('Verbindung getrennt. Deine Sicherung bleibt im Repo.'); },
};
let clearQ = false;
const amtG = () => num($('#g').value) * (route.by ? per(route.food) : 1);
const shownG = g => route.by ? inp2(g / per(route.food)) : inp(g);
const keepG = () => { route.g = amtG() || 0; history.replaceState(route, ''); };
const added = (day, es, msg) => toast(msg, () => { const ids = new Set(es.map(e => e.id)); db.days[day].items = db.days[day].items.filter(e => !ids.has(e.id)); });
addEventListener('popstate', () => { if (nextFood && route.v === 'amount' && route.food.id === nextFood.id) { route.food = nextFood; history.replaceState(route, ''); render(); } nextFood = null; });
addEventListener('popstate', () => { if (clearQ && route.v === 'add') { route.q = ''; history.replaceState(route, ''); render(); } clearQ = false; });

document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) A[b.dataset.a]?.(b.dataset); });
document.addEventListener('focusin', e => { if (e.target.id === 'g' || e.target.id === 'kc' || e.target.dataset.kc || e.target.dataset.goal || e.target.dataset.val || (e.target.dataset.rec && e.target.dataset.rec !== 'name')) e.target.select(); });
// iOS schiebt die Seite für die Tastatur hoch; danach wieder bündig an den Rand setzen
$('#app').addEventListener('scroll', edge, { passive: true });
// Beim Wischen durch die Trefferliste die Tastatur schließen, sonst verschiebt iOS die ganze Seite
$('#app').addEventListener('touchmove', () => { if (document.activeElement?.id === 'q') document.activeElement.blur(); }, { passive: true });
document.addEventListener('focusout', () => setTimeout(() => { if (!/INPUT|SELECT/.test(document.activeElement?.tagName)) scrollTo(0, 0); }, 50));
document.addEventListener('keydown', e => { if (e.key !== 'Enter') return; if (e.target.id === 'g') A.save(); else if (e.target.id === 'kc') A.savekcal(); else if (e.target.id === 'q') e.target.blur(); });
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'q') { route.q = t.value; history.replaceState(route, ''); results(); }
  else if (t.id === 'g') { keepG(); preview(); }
  else if (t.id === 'kc' || t.dataset.kc) kcalInfo();
  else if (t.dataset.val) checkVals();
  else if (t.dataset.rec) { draft()[t.dataset.rec] = t.value; save(); recSum(); }
  else if (t.dataset.goal) { const [d, k] = t.dataset.goal.split('.'), v = num(t.value); if (Number.isFinite(v)) { db.goals[d][k] = v; db.goalsSet = true; save(); $('#c-' + d).textContent = n0(carbs(db.goals[d])); } }
  else if (t.dataset.body) { db.body[t.dataset.body] = t.value; save(); calcResult(); }
});
document.addEventListener('change', async e => {
  if (e.target.id !== 'file' || !e.target.files[0]) return;
  try {
    if (!restore(await e.target.files[0].text())) throw 0;
  } catch { toast('Diese Datei ist keine Happen-Sicherung.'); }
});
// App lag über Nacht offen: beim Zurückkehren auf den neuen Tag springen
let seen = today();
document.addEventListener('visibilitychange', () => {
  // Kamera im Hintergrund aus, beim Zurückkehren wieder an
  if (route.v === 'scan' && !route.code) { if (document.hidden) Scanner.stop(); else render(); }
});
document.addEventListener('visibilitychange', () => { if (!document.hidden && today() !== seen) { if (route.v === 'day' && route.day === seen) swap({ v: 'day', day: today() }); seen = today(); } });

Cloud.init({ text: () => JSON.stringify(db), empty: blankDb, changed() { if (route.v === 'backup' || (route.v === 'day' && Cloud.alert !== !!$('.link.warn'))) render(true); else if ($('#bst')) $('#bst').textContent = cloudState(); } });
render();
navigator.storage?.persist?.();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}
