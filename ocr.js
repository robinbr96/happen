'use strict';
// Liest eine Nährwerttabelle aus einem Foto. Läuft komplett auf dem Gerät.
const Ocr = (() => {
  // Prüfsummen: Fremdcode wird nur ausgeführt, wenn er unverändert ist
  const SUMS = {
    'worker.min.js': '576b7df7e3393e137e51849357c9adb53fe7ac1bb69bfa06cf3d61520f182c6d',
    'core.wasm.js': 'c58b46a4c796c0b8afccf77591d5b875b6896b45d402bbce8caa6f5362447b38',
    'deu.traineddata.gz': '306c4280d0cbed46fbff727486bd43b92730181bae80f56941a091f363bdf28b',
  };
  async function file(name) {
    const r = await fetch('ocr/' + name); if (!r.ok) throw new Error('load');
    const b = await r.arrayBuffer(), h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join('');
    if (h !== SUMS[name]) { await self.caches?.delete('happen-ocr-7.0.0'); throw new Error('checksum'); }
    return b;
  }
  let ready = null;
  function load() {
    return ready ||= (async () => {
      const lib = new Promise((ok, no) => {
        if (window.Tesseract) return ok();
        const s = document.createElement('script'); s.src = 'ocr/tesseract.min.js';
        s.integrity = 'sha256-AAwn2c0N72Vfd7NscqOJwKsTeTqjHLTXqrVtCcCvvH4='; s.onload = ok; s.onerror = () => { s.remove(); no(new Error('load')); }; document.head.append(s);
      });
      const [w, c, d] = await Promise.all(['worker.min.js', 'core.wasm.js', 'deu.traineddata.gz'].map(file).concat(lib));
      // Der Worker bekommt alles mit und verliert vor dem Start jede Netzwerkfunktion.
      // Weil er aus einem Blob kommt, erbt er zusätzlich die Verbindungssperre der Seite.
      let b64 = ''; const u8 = new Uint8Array(d); for (let i = 0; i < u8.length; i += 24576) b64 += btoa(String.fromCharCode(...u8.subarray(i, i + 24576)));
      const guard = `const DEU="${b64}";
for (const k of ['XMLHttpRequest','WebSocket','EventSource','WebTransport','importScripts','Worker','BroadcastChannel']) { try { Object.defineProperty(self,k,{value:undefined}); } catch {} }
Object.defineProperty(self,'fetch',{value:async u=>{ if(!/(^|\\/)deu\\.traineddata\\.gz$/.test(String(u))) throw new Error('gesperrt'); return new Response(Uint8Array.from(atob(DEU),c=>c.charCodeAt(0))); }});
`;
      const url = URL.createObjectURL(new Blob([guard, c, '\n;self.TesseractCore=TesseractCore;\n', w], { type: 'text/javascript' }));
      const k = await new Promise((ok, no) => {
        Tesseract.createWorker('deu', 1, { workerPath: url, workerBlobURL: false, corePath: 'eingebaut.js', langPath: 'eingebaut', cacheMethod: 'none', errorHandler: () => no(new Error('ocr')) }).then(ok, no);
        setTimeout(() => no(new Error('timeout')), 40000);
      });
      URL.revokeObjectURL(url);
      return k;
    })().catch(e => { ready = null; throw e; });
  }

  // Graustufen, passende Größe, gerade gedreht, Schatten ausgeglichen, dunkle Schrift auf hellem Grund, ohne Linien
  function gray(src, width, angle) {
    const q = Math.min(3, width / src.width), w = Math.round(src.width * q), h = Math.round(src.height * q);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high';
    x.fillStyle = '#888'; x.fillRect(0, 0, w, h); x.translate(w / 2, h / 2); x.rotate(-angle); x.drawImage(src, -w / 2, -h / 2, w, h); x.setTransform(1, 0, 0, 1, 0, 0);
    const d = x.getImageData(0, 0, w, h).data, n = w * h, a = new Float32Array(n), g = new Float32Array(n);
    for (let i = 0; i < n; i++) a[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11;
    g.set(a); // leicht glätten gegen Bildrauschen
    for (let y = 1; y < h - 1; y++) for (let i = y * w + 1, e = i + w - 2; i < e; i++) g[i] = (a[i] * 4 + (a[i - 1] + a[i + 1] + a[i - w] + a[i + w]) * 2 + a[i - w - 1] + a[i - w + 1] + a[i + w - 1] + a[i + w + 1]) / 16;
    const W = w + 1, sum = new Float64Array(W * (h + 1)), sq = new Float64Array(W * (h + 1));
    for (let y = 0; y < h; y++) { let p = 0, b = 0; for (let i = 0; i < w; i++) { const v = g[y * w + i]; p += v; b += v * v; sum[(y + 1) * W + i + 1] = sum[y * W + i + 1] + p; sq[(y + 1) * W + i + 1] = sq[y * W + i + 1] + b; } }
    const r = Math.round(w / 28), z = new Float32Array(n), dev = new Float32Array(n);
    for (let y = 0; y < h; y++) for (let i = 0; i < w; i++) {
      const x0 = Math.max(0, i - r), x1 = Math.min(w, i + r + 1), y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1), m = (x1 - x0) * (y1 - y0), A = y1 * W, B = y0 * W;
      const avg = (sum[A + x1] - sum[B + x1] - sum[A + x0] + sum[B + x0]) / m; const o = y * w + i;
      z[o] = g[o] - avg; dev[o] = Math.sqrt(Math.max(0, (sq[A + x1] - sq[B + x1] - sq[A + x0] + sq[B + x0]) / m - avg * avg)) / Math.max(30, avg); z[o] /= Math.max(30, avg);
    }
    const smp = []; for (let i = 0; i < n; i += 97) smp.push(dev[i]); smp.sort((p, b) => p - b);
    const floor = Math.max(0.03, smp[(smp.length * 0.8) | 0] * 0.7);
    let skew = 0; for (let i = 0; i < n; i++) { z[i] /= Math.max(floor, dev[i]); skew += Math.max(-3, Math.min(3, z[i])) ** 3; }
    if (skew > 0) for (let i = 0; i < n; i++) z[i] = -z[i]; // helle Schrift auf dunklem Grund
    return { z, w, h };
  }
  // Schräglage: Bei der richtigen Drehung liegen die Textzeilen am schärfsten übereinander
  function tilt(src) {
    const { z, w, h } = gray(src, 520, 0), pt = []; for (let y = 4; y < h - 4; y++) for (let x = 4; x < w - 4; x++) if (z[y * w + x] < -0.9) pt.push(x - w / 2, y);
    let best = 0, bs = -1; const test = a => { const t = Math.tan(a), b = new Float64Array(h + 200); for (let i = 0; i < pt.length; i += 2) { const k = (pt[i + 1] - pt[i] * t + 100) | 0; if (k >= 0 && k < b.length) b[k]++; } let s = 0; for (let i = 1; i < b.length; i++) s += (b[i] - b[i - 1]) ** 2; if (s > bs) { bs = s; best = a; } };
    for (let a = -10; a <= 10; a += 0.5) test(a * Math.PI / 180); const m = best; for (let a = -0.4; a <= 0.4; a += 0.1) test(m + a * Math.PI / 180);
    return best;
  }
  function prepare(src, width, angle) {
    const { z, w, h } = gray(src, width, angle), dark = i => z[i] < -0.5;
    // lange waagerechte und senkrechte Striche entfernen
    const wipe = [], run = (len, other, step, cross, min) => { for (let k = 0; k < other; k++) for (let i = 0, s = -1, gap = 0; i <= len; i++) { if (i < len && dark(k * cross + i * step)) { if (s < 0) s = i; gap = 0; } else if (s >= 0 && (++gap > 2 || i === len)) { if (i - gap - s > min) wipe.push([k, s, i, step, cross]); s = -1; gap = 0; } } };
    run(w, h, 1, w, w / 9); run(h, w, w, 1, w / 9);
    for (const [k, s, e, st, cr] of wipe) for (let i = s; i < e; i++) for (let t = -1; t <= 1; t++) { const o = (k + t) * cr + i * st; if (o >= 0 && o < z.length) z[o] = 0.4; }
    const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), im = x.createImageData(w, h);
    for (let i = 0; i < z.length; i++) { const v = 215 + z[i] * 75; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v < 0 ? 0 : v > 255 ? 255 : v; im.data[i * 4 + 3] = 255; }
    x.putImageData(im, 0, 0); return c;
  }

  // Wörter -> Zeilen. Gleicht eine schräg fotografierte Tabelle aus.
  function rows(words) {
    const ws = words.filter(w => w.text.trim() && w.bbox.y1 - w.bbox.y0 > 6).map(w => ({ t: w.text.trim(), x0: w.bbox.x0, x1: w.bbox.x1, x: (w.bbox.x0 + w.bbox.x1) / 2, y: (w.bbox.y0 + w.bbox.y1) / 2, h: w.bbox.y1 - w.bbox.y0 }));
    if (!ws.length) return [];
    const H = ws.map(w => w.h).sort((p, q) => p - q)[ws.length >> 1], x0 = Math.min(...ws.map(w => w.x0)), x1 = Math.max(...ws.map(w => w.x1)), cx = (x0 + x1) / 2, hw = Math.max(1, (x1 - x0) / 2);
    const group = (cv, sl) => {
      for (const w of ws) { const u = (w.x - cx) / hw; w.yy = w.y - (cv * u * u + sl * u) * H; }
      const o = [], a = [...ws].sort((p, q) => p.yy - q.yy); let cost = 0;
      for (const w of a) { const l = o[o.length - 1]; if (l && Math.abs(w.yy - l.yy) < H * 0.6) { cost += Math.abs(w.yy - l.yy) / H; l.w.push(w); l.yy += (w.yy - l.yy) / l.w.length; } else { o.push({ yy: w.yy, w: [w] }); cost += 1; } }
      return { o, cost: cost + (Math.abs(cv) + Math.abs(sl)) * 0.15 };
    };
    // Gewölbte Packung: die Krümmung suchen, bei der die Wörter am besten auf Zeilen liegen
    let bestG = group(0, 0);
    for (let cv = -2.5; cv <= 2.5; cv += 0.25) for (let sl = -1; sl <= 1; sl += 0.25) { const g = group(cv, sl); if (g.cost < bestG.cost) bestG = g; }
    const out = bestG.o;
    for (const l of out) l.w.sort((a, b) => a.x0 - b.x0);
    return out.map(l => l.w);
  }

  const plain = s => s.toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const LABEL = {
    f: /(^|[^a-z])(fett|feit|fat|vet|matieres? grasses|grassi|lipid)/, c: /kohl?en?h|hlenhyd|hydrate|glucid|carboh|koolhyd/, p: /eiwei|e[il1]we[il1]|protei|eiwit/,
    e: /energ|brennw|nergie/,
  };
  const SKIP = /davon|gesatt|satt|zucker|sugar|einfach|mehrfach|which|dont|waarvan|ballast|fibre|salz|salt/;
  // Alle Zahlen einer Zeile mit Position
  function numbers(line) {
    let s = '', pos = [];
    for (const w of line) { if (s) { s += ' '; pos.push(w.x0); } for (let i = 0; i < w.t.length; i++) { s += w.t[i]; pos.push(w.x0 + (w.x1 - w.x0) * (i + 0.5) / w.t.length); } }
    // typische Lesefehler: O statt 0, l statt 1, Leerzeichen am Komma
    const f = s.replace(/(?<=[\d.,\s<])[oO](?=[\d.,])/g, '0').replace(/(?<=\d[.,])[oO]/g, '0').replace(/(?<=[\s\d<])[lI|](?=\d|[.,]\d)/g, '1');
    const out = [], re = /(\d{1,4})(?:\s?[.,]\s?(\d{1,3})(?!\d))?\s*([a-zA-Z%µ9]*)/g; let m;
    while ((m = re.exec(f))) out.push({ a: m[1], b: m[2], u: m[3].toLowerCase(), x: (pos[m.index] + pos[Math.min(pos.length - 1, m.index + m[0].trimEnd().length - 1)]) / 2, i: m.index });
    return { s: f, n: out };
  }
  // Mögliche Bedeutungen einer gelesenen Zahl, je kleiner die zweite Zahl, desto wahrscheinlicher.
  // Das "g" wird gern als 9 gelesen ("0,5 g" -> "0,59"), und Kommas gehen verloren ("6,3" -> "63").
  function options(z, unitInLabel, eight) {
    // "029" heißt "0,2 g": eine führende Null ohne Komma gibt es sonst nicht
    if (!z.b && /^0\d+$/.test(z.a)) z = { ...z, a: '0', b: z.a.slice(1) };
    // Bei manchen Schriften wird das "g" durchgehend als 8 gelesen
    if (eight && /8$/.test(z.b || z.a)) z = z.b ? { ...z, b: z.b.replace(/8$/, '9') } : { ...z, a: z.a.replace(/8$/, '9') };
    const o = [], add = (t, c) => { const v = parseFloat(t); if (v <= 100) o.push([v, c]); };
    const end9 = /9$/.test(z.b || z.a) && (z.b || z.a.length > 1), nine = end9 && !/^g/.test(z.u) && !unitInLabel;
    // Auch "13,59g" kommt vor. Zwei Nachkommastellen sind bei Makros unüblich.
    if (end9 && !nine && z.b?.length >= 2) { add(z.a + '.' + z.b[0], 0); add(z.a + '.' + z.b, 0.5); return o; }
    if (z.b?.length > 1 && +z.a > 0 && !nine) { add(z.a + '.' + z.b[0], 0); add(z.a + '.' + z.b, 0.3); return o; }
    if (z.b) { add(z.a + '.' + z.b, nine ? 0.8 : 0); if (nine) add(z.b.length > 1 ? z.a + '.' + z.b[0] : z.a, 0); }
    else {
      add(z.a, nine ? 0.8 : 0); if (end9 && !nine) add(z.a.slice(0, -1), 0.9); if (z.a.length > 1) add(z.a.slice(0, -1) + '.' + z.a.slice(-1), 1.6);
      if (nine) { const t = z.a.slice(0, -1); add(t, 0); if (t.length > 1) add(t.slice(0, -1) + '.' + t.slice(-1), 1.3); }
    }
    return o;
  }

  function parse(words) {
    const ls = rows(words).map(l => ({ ...numbers(l), p: plain(l.map(w => w.t).join(' ')), x0: l[0].x0 }));
    // Spalte "pro 100 g" finden
    let col = null;
    for (const l of ls) for (const z of l.n) if (z.a === '100' && !z.b && /^(g|m|9|$)/.test(z.u) && !/%/.test(z.u) && col === null && !(LABEL.f.test(l.p) || LABEL.p.test(l.p) || LABEL.c.test(l.p))) col = z.x;
    // Nur bei mehreren Wertespalten ist die Position wichtig
    const food = ls.filter(l => !LABEL.e.test(l.p) && !/kcal|kj/.test(l.p) && (SKIP.test(l.p) || LABEL.f.test(l.p) || LABEL.c.test(l.p) || LABEL.p.test(l.p)));
    if (food.filter(l => l.n.filter(z => !/%/.test(z.u)).length > 1).length < 2) col = null;
    const all = ls.flatMap(l => l.n.map(z => z.x)), span = Math.max(...all, 1) - Math.min(...ls.map(l => l.x0), 0);
    // Nur Werte, die wirklich in der 100-g-Spalte stehen; sonst käme leicht der Portionswert heraus
    const pick = ns => { if (!ns.length) return null; if (col === null) return ns[0]; const b = ns.reduce((a, b) => Math.abs(b.x - col) < Math.abs(a.x - col) ? b : a); return Math.abs(b.x - col) < span * 0.14 ? b : null; };
    const vals = food.flatMap(l => l.n.slice(0, 2)).filter(z => !/%/.test(z.u)), ends8 = vals.filter(z => /8$/.test(z.b || z.a) && (z.b?.length === 2 || (!z.b && z.a.length > 1)) && !/^g/.test(z.u)).length;
    const eight = ends8 >= 2 && ends8 >= vals.length * 0.3;
    const cand = {};
    for (const guess of [false, true]) for (const k of ['p', 'c', 'f']) for (let i = 0; i < ls.length && !cand[k]; i++) {
      const l = ls[i], m = l.p.match(LABEL[k]);
      if (m) { const sk = l.p.search(SKIP); if (sk >= 0 && sk < m.index) continue; }
      // Name unleserlich, aber die Zeile steht direkt vor "davon Zucker" bzw. "davon gesättigte"
      else if (!guess || !ls[i + 1] || !(k === 'c' ? /zucker|sugar/ : k === 'f' ? /gesatt|satur|fettsaur/ : /^$/).test(ls[i + 1].p) || SKIP.test(l.p) || LABEL.e.test(l.p) || Object.values(LABEL).some(q => q.test(l.p))) continue;
      const inLabel = /[(\[]\s?g\s?[)\]]|\bin g\b/.test(l.p);
      const ok = q => q.n.filter(z => !/%/.test(z.u) && !/^(k|j|m|µ)/.test(z.u) && options(z, inLabel, eight).length);
      let ns = ok(l); if (!ns.length && ls[i + 1] && !Object.values(LABEL).some(r => r.test(ls[i + 1].p)) && !SKIP.test(ls[i + 1].p)) ns = ok(ls[i + 1]);
      const z = pick(ns); if (z) cand[k] = options(z, inLabel, eight);
    }
    const near = (re, lim) => {
      const v = []; for (const l of ls) for (const z of l.n) { const rest = l.s.slice(z.i + z.a.length); if (!z.b && z.a.length >= 1 && re.test(rest)) v.push({ ...z, l }); else if (z.b && z.b.length === 3 && z.a.length === 1 && re.test(l.s.slice(z.i).replace(/^[\d.,\s]+/, ''))) v.push({ ...z, a: z.a + z.b, l }); }
      const all = v.filter(z => +z.a <= lim); if (!all.length) return null;
      const first = all[0].l, same = all.filter(z => z.l === first), z = pick(same) || (same.length === 1 && all.length === 1 && col === null ? same[0] : null); return z ? +z.a : null;
    };
    let kcal = near(/^\s*[)\]/]?\s*(k|K|x)\s?[cC¢(e][aäo][l1I|]/, 950), kj = near(/^\s*[)\]/]?\s*(k|K)\s?[jJ]/, 3900);
    // Einheit steht vorn: "Energie (kcal) 250" oder "kJ / kcal   1046 / 250"
    const el = ls.filter(l => /kcal|kj/.test(l.p) || LABEL.e.test(l.p));
    if (kcal === null) for (const l of el) {
      const ns = l.n.filter(z => !/%/.test(z.u) && !(z.a === '100' && /^(g|m)/.test(z.u))).map(z => ({ ...z, v: +(z.a + (z.b && z.b.length === 3 ? z.b : '')) }));
      for (const a of ns) for (const b of ns) if (kcal === null && a !== b && a.v > b.v && b.v > 5 && Math.abs(a.v / b.v - 4.184) < 0.12) { kj = a.v; kcal = b.v; }
      if (kcal === null && /kcal/.test(l.p) && !/kj/.test(l.p) && ns.length) { const z = pick(ns); if (z && z.v <= 950) kcal = z.v; }
    }
    // kJ und kcal gegeneinander prüfen
    const fromKj = kj ? Math.round(kj / 4.184) : null, agree = kcal !== null && fromKj !== null && Math.abs(kcal - fromKj) <= Math.max(4, fromKj * 0.04);
    let best = { p: null, c: null, f: null }, score = Infinity;
    const refs = agree ? [kcal] : [kcal, fromKj].filter(x => x !== null);
    const none = [[null, 0]];
    for (const [p, a] of cand.p || none) for (const [c, b] of cand.c || none) for (const [f, d] of cand.f || none) {
      let s = a + b + d;
      if (p !== null && c !== null && f !== null) { if (p + c + f > 101) continue; const est = p * 4 + c * 4 + f * 9; if (refs.length) s += Math.min(...refs.map(r => Math.abs(r - est) / Math.max(8, r * 0.05))); }
      else if (refs.length) { const part = (p || 0) * 4 + (c || 0) * 4 + (f || 0) * 9; if (part > Math.max(...refs) * 1.12 + 6) s += 4; }
      if (s < score) { score = s; best = { p, c, f }; }
    }
    const est = [best.p, best.c, best.f].includes(null) ? null : best.p * 4 + best.c * 4 + best.f * 9;
    if (kcal === null) kcal = fromKj;
    // Beim Lesen gehen eher Ziffern verloren, als dass welche dazukommen
    else if (!agree && fromKj !== null && est === null && fromKj <= 950) kcal = Math.max(kcal, fromKj);
    else if (!agree && fromKj !== null && est !== null && Math.abs(fromKj - est) < Math.abs(kcal - est)) kcal = fromKj;
    return { kcal, ...best };
  }
  const count = v => ['kcal', 'p', 'c', 'f'].filter(k => v[k] !== null).length;
  // Passen Kalorien und Makros zusammen? Ballaststoffe und Rundung erlauben etwas Spielraum.
  const fits = v => { if (count(v) < 4) return false; const d = v.p * 4 + v.c * 4 + v.f * 9 - v.kcal; return d > 0 ? d <= Math.max(6, v.kcal * 0.05) : -d <= Math.max(7, v.kcal * 0.09); };

  async function read(src, onStep = () => {}) {
    const k = await load(), angle = tilt(src), tries = [], t0 = performance.now(); let best = null, bs = -1;
    const rate = v => { const s = count(v) + (fits(v) ? 10 : 0); if (s > bs) { bs = s; best = v; } };
    for (const [w, psm] of [[1500, '6'], [1500, '11'], [1050, '6'], [2000, '11']]) {
      onStep(tries.length);
      await k.setParameters({ tessedit_pageseg_mode: psm, preserve_interword_spaces: '1' });
      const { data } = await k.recognize(prepare(src, w, angle), {}, { text: true, blocks: true });
      const words = (data.blocks || []).flatMap(b => b.paragraphs.flatMap(p => p.lines.flatMap(l => l.words.map(x => ({ text: x.text, bbox: x.bbox })))));
      const v = parse(words); tries.push({ v, text: data.text }); rate(v);
      // Lücken aus den anderen Durchgängen füllen
      if (!fits(best) && tries.length > 1) {
        const s = Object.fromEntries(['kcal', 'p', 'c', 'f'].map(k => { const a = [...new Set(tries.map(t => t.v[k]).filter(x => x !== null))]; return [k, a.length ? a : [null]]; }));
        for (const kcal of s.kcal) for (const p of s.p) for (const c of s.c) for (const f of s.f) rate({ kcal, p, c, f });
      }
      if (fits(best) || performance.now() - t0 > 9000) break;
    }
    return { ...best, ok: fits(best), tries };
  }
  return { load, read, parse, fits, prepare, tilt };
})();
