'use strict';
{
/* ---------- Daten ---------- */
const KEY = 'happen.v1';
const MEALS = { f: 'Frühstück', m: 'Mittagessen', a: 'Abendessen', s: 'Snacks' };
const DEFAULTS = {
  v: 1, days: {}, custom: [], favs: {}, used: {}, fix: {},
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
};

/* ---------- Helfer ---------- */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const n0 = x => Math.round(x || 0).toLocaleString('de-DE');
const n1 = x => (Math.round((x || 0) * 10) / 10).toLocaleString('de-DE');
const num = s => { const x = parseFloat(String(s).trim().replace(',', '.')); return isFinite(x) && x >= 0 ? x : NaN; };
const inp = x => Number.isFinite(x) ? String(Math.round(x * 10) / 10).replace('.', ',') : '';
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const dkey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dparse = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const shift = (k, n) => { const d = dparse(k); d.setDate(d.getDate() + n); return dkey(d); };
const today = () => dkey(new Date());
const dayName = k => k === today() ? 'Heute' : k === shift(today(), -1) ? 'Gestern' : k === shift(today(), 1) ? 'Morgen'
  : dparse(k).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'long' });
const icon = (d, s = 22) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const I = { l: 'M15 5l-7 7 7 7', r: 'M9 5l7 7-7 7', plus: 'M12 5v14M5 12h14', x: 'M6 6l12 12M18 6L6 18', s: 'M16.5 16.5L21 21M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0z',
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
const firstAmount = food => db.used[food.id]?.g || Object.values(food.portions || {})[0] || 100;

function addItem(day, meal, food, g) {
  const e = { id: uid(), meal, food, g };
  mutDay(day).items.push(e);
  db.used[food.id] = { food, g, n: (db.used[food.id]?.n || 0) + 1, t: Date.now() };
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
  return [...pool.values()].filter(x => { const t = norm(x.name + ' ' + x.brand); return words.every(w => t.includes(w)); })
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
  const my = route, use = food => swap({ v: 'amount', day: my.day, meal: my.meal, food, g: firstAmount(food) });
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

/* ---------- Nährwerttabelle fotografieren ---------- */
let shot = '';
const setShot = u => { if (shot) URL.revokeObjectURL(shot); shot = u; };
async function startTable() {
  const my = route;
  Ocr.load().catch(() => {}); // schon mal vorbereiten, während du zielst
  try {
    const cam = await Scanner.open($('#cam'), { width: 3840, height: 2160, zoom: 1.5 });
    if (cam && route === my) { torch = cam.torch; $('#torch').hidden = !torch; $('#shut').disabled = false; }
  } catch (e) {
    if (route !== my) return;
    $('.scan').classList.add('off');
    smsg(e.name === 'NotAllowedError' ? 'Die App darf die Kamera nicht benutzen. Erlaube den Zugriff oder gib die Werte von Hand ein.' : 'Die Kamera ist gerade nicht verfügbar. Du kannst die Werte von Hand eingeben.', [['byhand', 'Von Hand eingeben'], ['reshoot', 'Nochmal versuchen']]);
  }
}
async function shoot() {
  const my = route, cv = Scanner.grab($('#cam'), $('#frame'), 6, 2400); if (!cv) return;
  my.busy = true; Scanner.stop(); torch = null; $('#torch').hidden = true;
  const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.9)); if (route !== my) return;
  setShot(URL.createObjectURL(blob));
  const im = document.createElement('img'); im.src = shot; im.alt = ''; im.className = 'still'; $('#frame').append(im);
  $('.scan').classList.add('hit');
  smsg('Lese die Tabelle …');
  try {
    const v = await Ocr.read(cv, n => { if (n && route === my) smsg('Schaue noch genauer hin …'); }); if (route !== my) return;
    // Passt das Ergebnis nicht zusammen, stark abweichende Zahlen lieber leer lassen als Unsinn eintragen
    if (!v.ok) for (const k of ['kcal', 'p', 'c', 'f']) if (v[k] !== null && Math.abs(v[k] - my.food[k]) > Math.max(k === 'kcal' ? 30 : 4, my.food[k] * 0.35)) v[k] = null;
    if (['kcal', 'p', 'c', 'f'].filter(k => v[k] !== null).length < 1) return smsg('Auf dem Foto konnte ich die Nährwerte nicht sicher lesen. Mit mehr Licht und ohne Spiegelung klappt es oft besser.', [['reshoot', 'Neues Foto machen'], ['byhand', 'Von Hand eingeben']]);
    swap({ ...my, v: 'check', busy: undefined, vals: { kcal: v.kcal, p: v.p, c: v.c, f: v.f } });
  } catch (e) {
    if (route === my) smsg(e.message === 'load' || e instanceof TypeError ? 'Die Texterkennung muss einmal mit Internet geladen werden.' : 'Das Auslesen hat nicht geklappt.', [['reshoot', 'Nochmal versuchen'], ['byhand', 'Von Hand eingeben']]);
  }
}
const readVals = () => Object.fromEntries(['kcal', 'p', 'c', 'f'].map(k => [k, num($('#v-' + k).value)]));
function checkVals() {
  const v = readVals(), old = route.food, miss = Object.values(v).some(x => !Number.isFinite(x));
  for (const k in v) { const el = $('#o-' + k), same = Number.isFinite(v[k]) && Math.abs(v[k] - old[k]) < 0.05; el.textContent = !Number.isFinite(v[k]) ? `${route.hand ? 'fehlt' : 'nicht sicher erkannt'}, bisher ${n1(old[k])}` : same ? 'unverändert' : `bisher ${n1(old[k])}`; el.classList.toggle('neu', !same); }
  const bad = miss ? 'Ergänze bitte die fehlenden Werte.' : v.p + v.c + v.f > 101 ? 'Protein, Kohlenhydrate und Fett ergeben zusammen mehr als 100 g.' : v.kcal > 950 ? 'Mehr als 950 kcal pro 100 g ist nicht möglich.' : '';
  const el = $('#fit'); el.className = bad || !Ocr.fits(v) ? 'warn' : 'mut';
  el.textContent = bad || (Ocr.fits(v) ? 'Kalorien und Makros passen zusammen. Vergleich trotzdem kurz mit deinem Foto.' : 'Kalorien und Makros passen nicht ganz zusammen. Schau nochmal genau hin. Bei vielen Ballaststoffen, Süßstoffen oder Alkohol kann das aber stimmen.');
  $('#take').disabled = !!bad;
  return bad ? null : v;
}
function setFood(food) { // überall ersetzen, frühere Tage bleiben unverändert
  if (db.custom.some(x => x.id === food.id)) db.custom = db.custom.map(x => x.id === food.id ? food : x); else db.fix[food.id] = food;
  if (db.used[food.id]) db.used[food.id].food = food;
  if (db.favs[food.id]) db.favs[food.id] = food;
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
addEventListener('popstate', e => { route = e.state?.v ? e.state : { v: 'day', day: today() }; render(); });

/* ---------- Ansichten ---------- */
const nav = on => `<nav><div>
  <button data-a="tab" data-v="day" ${on === 'day' ? 'aria-current="page"' : ''}>Tagebuch</button>
  <button class="add" data-a="open" data-m="${mealNow()}" aria-label="Essen hinzufügen">${icon(I.plus, 28)}</button>
  <button data-a="tab" data-v="goals" ${on === 'goals' ? 'aria-current="page"' : ''}>Ziele</button></div></nav>`;
const head = (title, right = '') => `<div class="head"><button class="ic" data-a="back" aria-label="Zurück">${icon(I.l)}</button><div><h1>${title}</h1></div>${right}</div>`;
const macs = x => `<span class="pr">${n0(x.p)} g P</span> · ${n0(x.c)} g K · ${n0(x.f)} g F`;

const camView = (title, msg, cls = '') => `<div class="scan ${cls}"><video id="cam" playsinline muted autoplay></video><div class="frame" id="frame"></div>
      <div class="stop"><button class="ic" data-a="back" aria-label="Zurück">${icon(I.l)}</button><h1>${title}</h1><button id="torch" data-a="torch" aria-pressed="false" hidden>Licht</button></div>
      <div class="sbot" id="smsg" role="status">${msg}</div></div>`;

const V = {
  day() {
    const k = route.day, g = goalOf(k), items = getDay(k).items, t = sum(items), left = g.kcal - t.kcal;
    const kc = { P: t.p * 4, C: t.c * 4, F: t.f * 9 }, tot = Math.max(g.kcal, kc.P + kc.C + kc.F, 1);
    const mac = (c, name, have, goal) => `<div class="${c}"><b>${n0(have)}</b><span class="lab">${name}</span><span class="of">von ${n0(goal)} g</span></div>`;
    return `<div class="view">
      <div class="day"><button class="ic" data-a="shift" data-n="-1" aria-label="Vorheriger Tag">${icon(I.l)}</button>
        <button data-a="today"><h1>${dayName(k)}</h1></button>
        <button class="ic" data-a="shift" data-n="1" aria-label="Nächster Tag">${icon(I.r)}</button></div>
      <section class="hero">
        <div class="herotop"><div class="big">${n0(Math.abs(left))}</div>
          <button class="kind" data-a="kind" aria-label="${isTrain(k) ? 'Trainingstag' : 'Ruhetag'}, tippen zum Wechseln">${isTrain(k) ? 'Training' : 'Ruhetag'}</button></div>
        <p class="sub">kcal ${left >= 0 ? 'übrig' : 'über dem Ziel'} <span class="mut">· ${n0(t.kcal)} von ${n0(g.kcal)}</span></p>
        <div class="stack" aria-hidden="true">${['P', 'C', 'F'].map(m => `<i class="${m}" style="width:${kc[m] / tot * 100}%"></i>`).join('')}</div>
        <div class="mac">${mac('P', 'Protein', t.p, g.p)}${mac('C', 'Kohlenh.', t.c, g.c)}${mac('F', 'Fett', t.f, g.f)}</div>
        ${db.goalsSet ? '' : `<button class="link" data-a="tab" data-v="goals" style="margin-top:14px">Das sind Beispielziele. Eigene festlegen</button>`}
      </section>
      ${Object.entries(MEALS).map(([m, name]) => { const es = mealItems(k, m); return `<section class="meal">
        <div class="mh"><h2>${name}</h2>${es.length ? `<span class="mut">${n0(sum(es).kcal)} kcal</span>` : ''}
          <button class="ic" data-a="open" data-m="${m}" aria-label="Zu ${name} hinzufügen"><span class="plus">${icon(I.plus, 18)}</span></button></div>
        ${es.map(e => { const x = calc(e.food, e.g); return `<button class="row" data-a="edit" data-id="${esc(e.id)}"><span class="t"><span>${esc(e.food.name)}</span><span class="mut sm">${e.food.brand ? esc(e.food.brand) + ' · ' : ''}${n1(e.g)} ${esc(e.food.unit)}</span></span>
          <span class="r"><span>${n0(x.kcal)}</span><span class="sm pr">${n0(x.p)} g P</span></span></button>`; }).join('')}
      </section>`; }).join('')}</div>${nav('day')}`;
  },

  add() {
    return `<div class="view" style="padding-bottom:40px"><div class="sticky">
      <div class="head"><button class="ic" data-a="back" aria-label="Zurück">${icon(I.l)}</button><div><h1>${MEALS[route.meal]}</h1><p class="mut sm" id="msum"></p></div><button class="done" data-a="back">Fertig</button></div>
      <div class="seg" role="group" aria-label="Mahlzeit wechseln">${Object.entries({ f: 'Frühstück', m: 'Mittag', a: 'Abend', s: 'Snacks' }).map(([m, l]) => `<button data-a="meal" data-m="${m}" aria-pressed="${m === route.meal}">${l}</button>`).join('')}</div>
      <div class="search"><span class="mut">${icon(I.s, 20)}</span><input id="q" type="search" enterkeyhint="search" autocomplete="off" autocorrect="off" placeholder="Suche oder Barcode-Nr." aria-label="Lebensmittel suchen" value="${esc(route.q || '')}"><button class="ic" data-a="clear" aria-label="Suche leeren">${icon(I.x, 18)}</button><button class="ic" data-a="scan" aria-label="Barcode scannen">${icon(I.scan, 26)}</button></div></div>
      <div id="res"></div></div>`;
  },

  scan() {
    return camView(MEALS[route.meal], '<p>Halte den Barcode in den Rahmen, etwa eine Handlänge entfernt.</p>');
  },

  table() {
    return camView('Nährwerttabelle', '<p>Halte die ganze Tabelle gerade und gut lesbar in den Rahmen.</p><button class="shut" id="shut" data-a="shoot" aria-label="Foto machen" disabled></button><button class="link" data-a="byhand">Von Hand eingeben</button>', 'tall');
  },

  check() {
    const { food, vals: v, hand } = route, now = { kcal: food.kcal, p: food.p, c: food.c, f: food.f };
    const row = (k, l, c, un) => `<label class="f ${c}"><span><span ${c ? 'class="lab" style="font-size:16px"' : ''}>${l}</span><span class="mut sm old" id="o-${k}"></span></span><input data-val="${k}" id="v-${k}" inputmode="decimal" autocomplete="off" value="${esc(inp(hand ? now[k] : v[k] ?? NaN))}"><u>${un}</u></label>`;
    return `<div class="view" style="padding-bottom:40px">${head('Nährwerte prüfen')}
      ${shot ? `<img class="shot" src="${shot}" alt="Dein Foto der Nährwerttabelle">` : ''}
      <p class="mut" style="margin:14px 0 10px">${esc(food.name)}, pro 100 ${esc(food.unit)}</p>
      <div class="box fs">${row('kcal', 'Kalorien', '', 'kcal')}${row('p', 'Protein', 'P', 'g')}${row('c', 'Kohlenhydrate', 'C', 'g')}${row('f', 'Fett', 'F', 'g')}</div>
      <p id="fit" role="status" style="margin-top:14px"></p>
      <button class="cta" id="take" data-a="take">Werte übernehmen</button>
      <button class="ghost" data-a="reshoot">${hand ? 'Tabelle fotografieren' : 'Neues Foto machen'}</button></div>`;
  },

  amount() {
    const { food, g, entry } = route, own = db.custom.some(x => x.id === food.id);
    const chips = Object.entries({ [`100 ${food.unit}`]: 100, ...food.portions });
    return `<div class="view">${head(esc(food.name), `<button class="ic" data-a="fav" aria-label="Favorit" aria-pressed="${!!db.favs[food.id]}"><span ${db.favs[food.id] ? 'class="fav"' : 'class="mut"'}>${icon(I.star)}</span></button>`)}
      <div class="per"><p class="mut sm">${food.brand ? esc(food.brand) + ', ' : ''}pro 100 ${esc(food.unit)}${food.fixed ? ', von dir geprüft' : ''}<br><span class="vals">${n0(food.kcal)} kcal · ${n1(food.p)} g P · ${n1(food.c)} g K · ${n1(food.f)} g F</span></p>
      <button data-a="adjust">Nährwerte anpassen</button></div>
      ${food.odd ? '<p class="warn sm" style="margin-top:8px">Kalorien und Makros passen hier nicht zusammen. Vergleich sie kurz mit der Packung.</p>' : ''}
      <div class="amt"><input id="g" inputmode="decimal" autocomplete="off" maxlength="6" value="${esc(inp(g))}" aria-label="Menge in ${esc(food.unit)}"><span>${esc(food.unit)}</span></div>
      <div class="chips">${chips.map(([l, v]) => `<button data-a="chip" data-g="${Number(v)}" aria-pressed="false">${esc(l)}${l.startsWith('100 ') ? '' : ` <span class="sm">(${n0(v)} ${esc(food.unit)})</span>`}</button>`).join('')}</div>
      <div class="four" id="four"></div><p class="mut" id="after"></p>
      <button class="cta" id="ok" data-a="save">${entry ? 'Speichern' : `Zu ${MEALS[route.meal]} hinzufügen`}</button>
      ${entry ? '<button class="ghost" data-a="del">Eintrag löschen</button>' : ''}
      ${own ? '<button class="ghost mut" data-a="editfood">Lebensmittel bearbeiten</button>' : ''}</div>`;
  },

  food() {
    const x = route.food || { name: route.name || '' }, u = x.unit || 'g', por = Object.values(x.portions || {})[0];
    const f = (id, l, v, un) => `<label class="f"><span>${l}</span><input id="${id}" inputmode="decimal" autocomplete="off" value="${esc(inp(v))}"><u>${un}</u></label>`;
    return `<div class="view">${head(route.food ? 'Lebensmittel bearbeiten' : 'Eigenes Lebensmittel')}
      <div class="box fs"><label class="f"><span>Name</span><input id="fn" class="w" maxlength="80" autocomplete="off" value="${esc(x.name)}"></label>
      <label class="f"><span>Einheit</span><select id="fu"><option value="g" ${u === 'g' ? 'selected' : ''}>Gramm</option><option value="ml" ${u === 'ml' ? 'selected' : ''}>Milliliter</option></select></label></div>
      <p class="sec">Nährwerte pro 100 g oder 100 ml</p>
      <div class="box fs">${f('fk', 'Kalorien', x.kcal, 'kcal')}${f('fp', 'Protein', x.p, 'g')}${f('fc', 'Kohlenhydrate', x.c, 'g')}${f('ff', 'Fett', x.f, 'g')}</div>
      <p class="sec">Wenn du magst</p><div class="box fs">${f('fs', 'Eine Portion hat', por, 'g/ml')}</div>
      <p class="warn" id="err" role="alert" style="margin-top:12px"></p>
      <button class="cta" data-a="savefood">Speichern</button>
      ${route.food ? '<button class="ghost" data-a="delfood">Lebensmittel löschen</button>' : ''}</div>`;
  },

  goals() {
    const f = (t, id, l, v, un) => `<label class="f ${{ p: 'P', f: 'F' }[id] || ''}"><span ${id === 'kcal' ? '' : 'class="lab" style="font-size:16px"'}>${l}</span><input data-goal="${t}.${id}" inputmode="numeric" value="${esc(inp(v))}"><u>${un}</u></label>`;
    const block = (t, title) => { const g = db.goals[t]; return `<p class="sec">${title}</p><div class="box fs">${f(t, 'kcal', 'Kalorien', g.kcal, 'kcal')}${f(t, 'p', 'Protein', g.p, 'g')}${f(t, 'f', 'Fett', g.f, 'g')}
      <label class="f C"><span class="lab" style="font-size:16px">Kohlenhydrate</span><span class="mut">Rest: <b id="c-${t}">${n0(carbs(g))}</b> g</span></label></div>`; };
    return `<div class="view"><h1 class="h">Ziele</h1>
      <button class="box copy" data-a="calc" style="margin-top:0"><span class="t"><b>Ziele berechnen lassen</b><span class="mut sm">Für Muskelaufbau, aus Gewicht und Aktivität</span></span>${icon(I.r)}</button>
      ${block('train', 'Trainingstag')}${block('rest', 'Ruhetag')}
      <p class="sec">Wann trainierst du?</p>
      <div class="wk">${[1, 2, 3, 4, 5, 6, 0].map(d => `<button data-a="week" data-d="${d}" aria-pressed="${db.week.includes(d)}">${['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'][d]}</button>`).join('')}</div>
      <p class="sec">Sicherung</p>
      <p class="mut sm" style="margin-bottom:10px">Deine Daten liegen nur auf diesem Gerät. Sichere sie ab und zu als Datei.</p>
      <div class="two"><button data-a="export">Daten sichern</button><button data-a="import">Wiederherstellen</button></div>
      <input type="file" id="file" accept=".json,application/json" hidden>
      <p class="mut sm" style="margin-top:22px">Produktdaten: Open Food Facts (ODbL). Grundnahrungsmittel sind Durchschnittswerte. Texterkennung: Tesseract (Apache 2.0).</p></div>${nav('goals')}`;
  },

  calc() {
    const b = db.body, f = (id, l, un) => `<label class="f"><span>${l}</span><input id="b-${id}" data-body="${id}" inputmode="decimal" value="${esc(b[id])}"><u>${un}</u></label>`;
    const opt = (v, l, c) => `<option value="${v}" ${v === c ? 'selected' : ''}>${l}</option>`;
    return `<div class="view">${head('Ziele berechnen')}
      <div class="box fs">${f('kg', 'Gewicht', 'kg')}${f('cm', 'Größe', 'cm')}${f('age', 'Alter', 'J.')}
      <label class="f"><span>Formel für</span><select data-body="sex" id="b-sex">${opt('m', 'Männer', b.sex)}${opt('w', 'Frauen', b.sex)}</select></label>
      <label class="f"><span>Alltag</span><select data-body="act" id="b-act">${opt('1.4', 'Wenig Bewegung', b.act)}${opt('1.55', 'Sitzen + Gym', b.act)}${opt('1.7', 'Aktiv + Gym', b.act)}${opt('1.85', 'Sehr aktiv + Gym', b.act)}</select></label></div>
      <div id="cres"></div></div>`;
  },
};

/* ---------- Teil-Aktualisierungen ---------- */
const foodRow = y0 => { const x = db.fix[y0.id] || y0; shown[x.id] = x; const g = firstAmount(x), y = calc(x, g);
  return `<div class="line"><button class="row" data-a="pick" data-id="${esc(x.id)}"><span class="t"><span>${esc(x.name)}</span><span class="mut sm">${x.brand ? esc(x.brand) + ' · ' : ''}${n1(g)} ${esc(x.unit)}${x.odd ? ' · <span class="warn">Werte prüfen</span>' : ''}</span></span>
    <span class="r"><span>${n0(y.kcal)}</span><span class="sm pr">${n0(y.p)} g P</span></span></button>
    <button class="ic" data-a="quick" data-id="${esc(x.id)}" aria-label="${esc(x.name)} direkt hinzufügen" style="margin-right:-8px"><span class="plus">${icon(I.plus, 18)}</span></button></div>`; };

let timer, ctrl;
function results() {
  const el = $('#res'); if (!el) return;
  clearTimeout(timer); ctrl?.abort(); shown = {};
  const { day, meal } = route, q = (route.q || '').trim();
  const own = `<button class="link" data-a="newfood" style="margin-top:14px">Eigenes Lebensmittel anlegen</button>`;
  const s = sum(mealItems(day, meal));
  $('#msum').innerHTML = s.kcal ? `${n0(s.kcal)} kcal · ${macs(s)}` : 'Noch nichts eingetragen';
  if (!q) {
    const y = mealItems(shift(day, -1), meal);
    const used = Object.values(db.used).sort((a, b) => b.t - a.t).map(u => u.food);
    const favs = Object.values(db.favs), rest = used.filter(x => !db.favs[x.id]).slice(0, 25);
    const start = ['Haferflocken', 'Magerquark', 'Skyr, natur', 'Ei', 'Hähnchenbrust, roh', 'Reis, roh', 'Whey-Proteinpulver', 'Banane'].map(n => BASE_FOODS.find(x => x.name === n)).filter(x => !db.used[x.id] && !db.favs[x.id]);
    el.innerHTML = (y.length ? `<button class="box copy" data-a="copy">${icon(I.copy)}<span class="t"><b>Vom Vortag übernehmen</b><span class="mut sm">${esc(y.map(e => e.food.name).join(', '))}</span></span><span>${n0(sum(y).kcal)} kcal</span></button>` : '')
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
  const g = num($('#g').value), ok = g > 0 && g <= 9999, x = calc(route.food, ok ? g : 0);
  $('#four').innerHTML = `<div><b>${n0(x.kcal)}</b><span class="mut sm">kcal</span></div>` + [['P', 'Protein', x.p], ['C', 'Kohlenh.', x.c], ['F', 'Fett', x.f]].map(([c, l, v]) => `<div class="${c}"><b>${n0(v)} g</b><span class="lab">${l}</span></div>`).join('');
  const goal = goalOf(route.day), t = sum(getDay(route.day).items.filter(e => e.id !== route.entry));
  const k = goal.kcal - t.kcal - x.kcal, p = goal.p - t.p - x.p;
  $('#after').textContent = `Danach ${k >= 0 ? `${n0(k)} kcal übrig` : `${n0(-k)} kcal über dem Ziel`}, ${p > 0.5 ? `noch ${n0(p)} g Protein` : 'Proteinziel erreicht'}.`;
  $('#ok').disabled = !ok;
  document.querySelectorAll('[data-a=chip]').forEach(b => b.setAttribute('aria-pressed', Number(b.dataset.g) === g));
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
  el.classList.add('on'); tt = setTimeout(() => el.classList.remove('on'), undo ? 5000 : 2200);
}

function render(keep) {
  Scanner.stop();
  const y = scrollY;
  $('#app').innerHTML = (V[route.v] || V.day)();
  if (route.v === 'add') results();
  if (route.v === 'amount') preview();
  if (route.v === 'calc') calcResult();
  if (route.v === 'scan') startScan();
  if (route.v === 'table') startTable();
  if (route.v === 'check') checkVals();
  if (route.v !== 'check' && route.v !== 'table') setShot('');
  scrollTo(0, keep === true ? y : 0);
}

/* ---------- Aktionen ---------- */
const A = {
  back, retry: results,
  tab: d => swap(d.v === 'day' ? { v: 'day', day: today() } : { v: d.v }),
  shift: d => swap({ v: 'day', day: shift(route.day, Number(d.n)) }),
  today: () => swap({ v: 'day', day: today() }),
  kind() { const t = isTrain(route.day); mutDay(route.day).train = !t; save(); render(true); },
  open(d) { go({ v: 'add', day: route.day || today(), meal: d.m, q: '' }); },
  meal(d) { if (d.m !== route.meal) swap({ ...route, meal: d.m }); }, // Suchtext bleibt stehen
  scan() { go({ v: 'scan', day: route.day, meal: route.meal }); },
  adjust() { go({ v: 'table', day: route.day, meal: route.meal, entry: route.entry, food: route.food }); },
  shoot() { if (!route.busy) shoot(); },
  reshoot() { setShot(''); swap({ v: 'table', day: route.day, meal: route.meal, entry: route.entry, food: route.food }); },
  byhand() { swap({ v: 'check', day: route.day, meal: route.meal, entry: route.entry, food: route.food, vals: {}, hand: true }); },
  take() {
    const v = checkVals(); if (!v) return;
    const food = { ...route.food, ...v, odd: false, fixed: today() }, { day, entry } = route;
    setFood(food);
    const e = entry && getDay(day).items.find(x => x.id === entry); if (e) e.food = food;
    save(); nextFood = food; back(); toast('Nährwerte angepasst');
  },
  rescan: () => swap({ v: 'scan', day: route.day, meal: route.meal }),
  refind: () => found(route.code),
  scannew: () => swap({ v: 'food', day: route.day, meal: route.meal, name: route.name, code: route.code }),
  torch() { const b = $('#torch'), on = b.getAttribute('aria-pressed') !== 'true'; torch?.(on).then(() => b.setAttribute('aria-pressed', on)).catch(() => toast('Das Licht lässt sich nicht einschalten')); },
  clear() { route.q = ''; history.replaceState(route, ''); $('#q').value = ''; $('#q').focus(); results(); },
  pick(d) { const food = shown[d.id]; go({ v: 'amount', day: route.day, meal: route.meal, food, g: firstAmount(food) }); },
  quick(d) { const x = shown[d.id], day = route.day, e = addItem(day, route.meal, x, firstAmount(x)); results(); added(day, [e], `${x.name} hinzugefügt`); },
  copy() { const { day, meal } = route, es = mealItems(shift(day, -1), meal).map(e => addItem(day, meal, e.food, e.g)); back(); added(day, es, `${MEALS[meal]} übernommen`); },
  edit(d) { const e = getDay(route.day).items.find(x => x.id === d.id); if (e) go({ v: 'amount', day: route.day, meal: e.meal, food: e.food, g: e.g, entry: e.id }); },
  chip(d) { $('#g').value = inp(Number(d.g)); keepG(); preview(); },
  save() {
    const g = num($('#g').value), { day, meal, food, entry } = route; if (!(g > 0 && g <= 9999)) return;
    if (entry) { const e = getDay(day).items.find(x => x.id === entry); if (e) { e.g = g; if (db.used[food.id]) db.used[food.id].g = g; save(); } toast('Gespeichert'); }
    else added(day, [addItem(day, meal, food, g)], `${food.name} hinzugefügt`);
    clearQ = true; back();
  },
  del() { const { day, entry } = route, a = mutDay(day).items, i = a.findIndex(x => x.id === entry); if (i < 0) return back(); const [e] = a.splice(i, 1); save(); back(); toast('Eintrag gelöscht', () => mutDay(day).items.splice(i, 0, e)); },
  fav() { const x = route.food; if (db.favs[x.id]) delete db.favs[x.id]; else db.favs[x.id] = x; save(); route.g = num($('#g').value) || route.g; render(true); },
  newfood() { const q = (route.q || '').trim(); go({ v: 'food', day: route.day, meal: route.meal, name: /^\d+$/.test(q) ? '' : q, code: /^\d{8,14}$/.test(q) ? q : '' }); },
  editfood() { swap({ ...route, v: 'food', back: route }); },
  savefood() {
    const name = $('#fn').value.trim(), [kcal, p, c, f] = ['fk', 'fp', 'fc', 'ff'].map(i => num($('#' + i).value)), s = num($('#fs').value);
    const err = !name ? 'Gib dem Lebensmittel einen Namen.' : ![kcal, p, c, f].every(Number.isFinite) ? 'Trag alle vier Nährwerte ein, notfalls 0.' : p + c + f > 101 ? 'Protein, Kohlenhydrate und Fett ergeben zusammen mehr als 100 g.' : kcal > 950 ? 'Mehr als 950 kcal pro 100 g ist nicht möglich.' : '';
    if (err) { $('#err').textContent = err; return; }
    const food = { id: route.food?.id || 'c:' + uid(), name, brand: '', kcal, p, c, f, unit: $('#fu').value, portions: s > 0 ? { '1 Portion': s } : {}, code: route.food?.code || route.code || '' };
    db.custom = [...db.custom.filter(x => x.id !== food.id), food];
    if (db.used[food.id]) db.used[food.id].food = food;
    if (db.favs[food.id]) db.favs[food.id] = food;
    // Ein geöffneter Eintrag bekommt die korrigierten Werte, ältere Tage bleiben unverändert.
    const e = route.entry && getDay(route.day).items.find(x => x.id === route.entry); if (e) e.food = food;
    save(); swap({ v: 'amount', day: route.day, meal: route.meal, entry: route.entry, food, g: route.g || firstAmount(food) });
  },
  delfood() { const id = route.food.id, o = db.custom.find(x => x.id === id), u = db.used[id], v = db.favs[id]; db.custom = db.custom.filter(x => x.id !== id); delete db.used[id]; delete db.favs[id]; delete db.fix[id]; save(); back(); toast('Lebensmittel gelöscht', () => { db.custom.push(o); if (u) db.used[id] = u; if (v) db.favs[id] = v; }); },
  week(d) { const n = Number(d.d); db.week = db.week.includes(n) ? db.week.filter(x => x !== n) : [...db.week, n]; save(); render(true); },
  calc: () => go({ v: 'calc' }),
  usecalc() { const s = suggest(); if (!s) return; db.goals = { train: s.train, rest: s.rest }; db.goalsSet = true; save(); back(); toast('Ziele übernommen'); },
  export() {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(db)], { type: 'application/json' }));
    a.download = `happen-sicherung-${today()}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  },
  import: () => $('#file').click(),
};
let clearQ = false;
const keepG = () => { route.g = num($('#g').value) || 0; history.replaceState(route, ''); };
const added = (day, es, msg) => toast(msg, () => { const ids = new Set(es.map(e => e.id)); db.days[day].items = db.days[day].items.filter(e => !ids.has(e.id)); });
addEventListener('popstate', () => { if (nextFood && route.v === 'amount' && route.food.id === nextFood.id) { route.food = nextFood; history.replaceState(route, ''); render(); } nextFood = null; });
addEventListener('popstate', () => { if (clearQ && route.v === 'add') { route.q = ''; history.replaceState(route, ''); render(); } clearQ = false; });

document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) A[b.dataset.a]?.(b.dataset); });
document.addEventListener('focusin', e => { if (e.target.id === 'g' || e.target.dataset.goal || e.target.dataset.val) e.target.select(); });
document.addEventListener('keydown', e => { if (e.key !== 'Enter') return; if (e.target.id === 'g') A.save(); else if (e.target.id === 'q') e.target.blur(); });
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'q') { route.q = t.value; history.replaceState(route, ''); results(); }
  else if (t.id === 'g') { keepG(); preview(); }
  else if (t.dataset.val) checkVals();
  else if (t.dataset.goal) { const [d, k] = t.dataset.goal.split('.'), v = num(t.value); if (Number.isFinite(v)) { db.goals[d][k] = v; db.goalsSet = true; save(); $('#c-' + d).textContent = n0(carbs(db.goals[d])); } }
  else if (t.dataset.body) { db.body[t.dataset.body] = t.value; save(); calcResult(); }
});
document.addEventListener('change', async e => {
  if (e.target.id !== 'file' || !e.target.files[0]) return;
  try {
    const x = JSON.parse(await e.target.files[0].text());
    if (x.v !== 1 || !x.days || !x.goals?.train || !x.goals?.rest) throw 0;
    const old = db; db = { ...fresh(), ...x }; save(); render(); toast('Daten wiederhergestellt', () => { db = old; });
  } catch { toast('Diese Datei ist keine Happen-Sicherung.'); }
});
// App lag über Nacht offen: beim Zurückkehren auf den neuen Tag springen
let seen = today();
document.addEventListener('visibilitychange', () => {
  // Kamera im Hintergrund aus, beim Zurückkehren wieder an
  if ((route.v === 'scan' && !route.code) || (route.v === 'table' && !route.busy)) { if (document.hidden) Scanner.stop(); else render(); }
});
document.addEventListener('visibilitychange', () => { if (!document.hidden && today() !== seen) { if (route.v === 'day' && route.day === seen) swap({ v: 'day', day: today() }); seen = today(); } });

render();
navigator.storage?.persist?.();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
}
