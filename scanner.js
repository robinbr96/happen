'use strict';
// Liest EAN-13, UPC-A und EAN-8 aus einem Kamerabild. Läuft komplett auf dem Gerät.
const Scanner = (() => {
  const L = ['3211', '2221', '2122', '1411', '1132', '1231', '1114', '1312', '1213', '3112'].map(s => [...s].map(Number));
  const G = L.map(w => [...w].reverse());
  const PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
  const checkOk = s => { let t = 0; for (let i = s.length - 2, w = 3; i >= 0; i--, w = 4 - w) t += s[i] * w; return (10 - t % 10) % 10 === +s[s.length - 1]; };

  // Helligkeitszeile -> Breiten der Streifen im Wechsel, mit Zwischenpixel-Genauigkeit
  function runs(a, n) {
    const r = Math.max(8, Math.round(n / 28)), out = [];
    // gleitendes Minimum und Maximum in Blöcken: passt sich an Schatten an
    const bs = Math.max(4, r >> 1), nb = Math.ceil(n / bs), lo = new Float32Array(nb).fill(255), hi = new Float32Array(nb);
    for (let i = 0; i < n; i++) { const b = (i / bs) | 0; if (a[i] < lo[b]) lo[b] = a[i]; if (a[i] > hi[b]) hi[b] = a[i]; }
    const th = new Float32Array(nb), am = new Float32Array(nb);
    for (let b = 0; b < nb; b++) { let l = 255, h = 0; for (let k = Math.max(0, b - 2); k <= Math.min(nb - 1, b + 2); k++) { if (lo[k] < l) l = lo[k]; if (hi[k] > h) h = hi[k]; } th[b] = (l + h) / 2; am[b] = h - l; }
    let dark = false, last = 0, pv = 0;
    for (let i = 0; i < n; i++) {
      const b = (i / bs) | 0, v = am[b] < 24 ? 1 : a[i] - th[b], hy = am[b] * 0.06;
      if (dark ? v > hy : v < -hy) {
        let x = i; const d = v - pv; if (i && d) x = i - Math.min(1, Math.max(0, v / d));
        out.push(x - last); last = x; dark = !dark;
      }
      pv = v;
    }
    out.push(n - last);
    return out; // gerade Stellen hell, ungerade dunkel
  }

  function digit(r, i, sets, bias, firstDark) {
    let s = 0; for (let k = 0; k < 4; k++) s += r[i + k];
    let best = 9, second = 9, res = null;
    for (const [name, set] of sets) for (let d = 0; d < 10; d++) {
      let e = 0;
      for (let k = 0; k < 4; k++) e += Math.abs((r[i + k] + ((k % 2 === 0) === firstDark ? -bias : bias)) * 7 / s - set[d][k]);
      if (e < best) { second = best; best = e; res = { d, name, e }; } else if (e < second) second = e;
    }
    return best < 1.7 && second - best > 0.12 ? res : null;
  }

  function decodeRuns(r) {
    for (const [half, count, mods] of [[6, 59, 95], [4, 43, 67]]) {
      for (let i = 1; i + count < r.length; i += 2) {
        const g = r[i] + r[i + 1] + r[i + 2];
        if (r[i - 1] < g * 1.3) continue; // Ruhezone davor
        let w = 0; for (let k = 0; k < count; k++) w += r[i + k];
        const m = w / mods;
        if (m < 0.9 || Math.abs(g / m - 3) > 0.9 || r[i + count] < m * 4) continue;
        const mid = i + 3 + half * 4, end = mid + 5 + half * 4;
        let c = 0; for (let k = 0; k < 5; k++) c += r[mid + k];
        if (Math.abs(c / m - 5) > 1.3 || Math.abs((r[end] + r[end + 1] + r[end + 2]) / m - 3) > 0.9) continue;
        const dk = (r[i] + r[i + 2] + r[mid + 1] + r[mid + 3] + r[end] + r[end + 2]) / 6, lt = (r[i + 1] + r[mid] + r[mid + 2] + r[mid + 4] + r[end + 1]) / 5;
        const bias = (dk - lt) / 2;
        let s = '', par = '', err = 0, ok = true;
        for (let k = 0; k < half && ok; k++) { const x = digit(r, i + 3 + k * 4, half === 6 ? [['L', L], ['G', G]] : [['L', L]], bias, false); if (x) { s += x.d; par += x.name; err += x.e; } else ok = false; }
        for (let k = 0; k < half && ok; k++) { const x = digit(r, mid + 5 + k * 4, [['L', L]], bias, true); if (x) { s += x.d; err += x.e; } else ok = false; }
        if (!ok || err / (half * 2) > 1) continue;
        if (half === 6) { const f = PARITY.indexOf(par); if (f < 0) continue; s = f + s; }
        if (checkOk(s) && !/^0+$/.test(s)) return s;
      }
    }
    return null;
  }

  // Abstand in Pixeln und Stärke
  const SHARP = [[2, 1.5], [3, 1.5], [3, 3], [4, 2], [5, 1.5], [5, 3], [7, 2], [9, 2]];
  function sharpen(a, n, d, c) {
    const o = new Float32Array(n);
    for (let i = 0; i < n; i++) o[i] = Math.min(255, Math.max(0, a[i] + c * (2 * a[i] - a[Math.max(0, i - d)] - a[Math.min(n - 1, i + d)])));
    // leicht glätten, damit Bildrauschen keine falschen Streifen erzeugt
    let p = o[0]; for (let i = 1; i < n - 1; i++) { const v = (p + 2 * o[i] + o[i + 1]) / 4; p = o[i]; o[i] = v; }
    return o;
  }
  function line(a, n) {
    let r = runs(a, n); if (r.length < 44) return null;
    const s = decodeRuns(r); if (s) return s;
    r.reverse(); if (r.length % 2 === 0) r = [0, ...r]; // Barcode steht auf dem Kopf
    return decodeRuns(r);
  }

  // Tastet das Bild in Zeilen und Spalten ab; liefert {Code: Anzahl der Treffer}
  function read(img, lines = 22) {
    const { data: d, width: w, height: h } = img, hits = {};
    const go = (len, other, step, cross) => {
      const a = new Float32Array(len);
      for (let k = 1; k <= lines; k++) {
        const y = Math.min(other - 3, Math.max(2, Math.round(other * k / (lines + 1))));
        for (let i = 0; i < len; i++) { let v = 0; for (let t = -2; t <= 2; t++) { const o = (i * step + (y + t) * cross) * 4; v += d[o] * 0.3 + d[o + 1] * 0.59 + d[o + 2] * 0.11; } a[i] = v / 5; }
        let s = line(a, len);
        // Unscharf? Zeile in mehreren Stufen nachschärfen und nochmal versuchen
        for (let z = 0; !s && z < SHARP.length; z++) s = line(sharpen(a, len, ...SHARP[z]), len);
        if (s) hits[s] = (hits[s] || 0) + 1;
      }
    };
    if (w > 8 && h > 8) { go(w, h, 1, w); if (!Object.keys(hits).length) go(h, w, w, 1); }
    return hits;
  }

  /* ---------- Kamera ---------- */
  let stream = null, timer = 0, session = 0;
  function stop() {
    session++; clearTimeout(timer);
    stream?.getTracks().forEach(t => t.stop()); stream = null;
  }
  async function open(video, { width = 1920, height = 1080, zoom = 2 } = {}) {
    stop();
    const me = session;
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('nocam');
    const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: width }, height: { ideal: height } } });
    if (me !== session) { s.getTracks().forEach(t => t.stop()); return null; }
    stream = s; video.srcObject = s;
    const track = s.getVideoTracks()[0], cap = track.getCapabilities?.() || {};
    // Leichter Zoom: So bleibt genug Abstand, damit die Kamera scharf stellen kann
    if (cap.zoom?.max >= zoom) track.applyConstraints({ advanced: [{ zoom }] }).catch(() => {});
    await video.play().catch(() => {});
    if (me !== session) return null;
    return { torch: cap.torch ? on => track.applyConstraints({ advanced: [{ torch: on }] }) : null };
  }
  // Rahmen auf dem Bildschirm -> Ausschnitt im Kamerabild (object-fit: cover)
  function grab(video, frame, pad, maxW, cv = document.createElement('canvas')) {
    const vw = video.videoWidth, vh = video.videoHeight; if (!vw || video.readyState < 2) return null;
    const v = video.getBoundingClientRect(), f = frame.getBoundingClientRect(), k = Math.max(v.width / vw, v.height / vh);
    const sx = Math.max(0, (f.left - pad - v.left - (v.width - vw * k) / 2) / k), sy = Math.max(0, (f.top - pad - v.top - (v.height - vh * k) / 2) / k);
    const sw = Math.min(vw - sx, (f.width + pad * 2) / k), sh = Math.min(vh - sy, (f.height + pad * 2) / k), q = Math.min(1, maxW / sw);
    cv.width = Math.round(sw * q); cv.height = Math.round(sh * q);
    cv.getContext('2d', { willReadFrequently: true }).drawImage(video, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
    return cv;
  }
  async function start(video, frame, onCode) {
    const cam = await open(video), me = session; if (!cam) return null;
    const cv = document.createElement('canvas');
    const votes = {};
    const tick = () => {
      if (me !== session) return;
      if (grab(video, frame, 24, 1280, cv)) {
        for (const [c, n] of Object.entries(read(cv.getContext('2d').getImageData(0, 0, cv.width, cv.height)))) {
          votes[c] = (votes[c] || 0) + n;
          const rival = Math.max(0, ...Object.entries(votes).filter(([x]) => x !== c).map(([, x]) => x));
          if (votes[c] >= 4 && votes[c] >= rival * 3) { stop(); onCode(c); return; }
        }
      }
      timer = setTimeout(tick, 70);
    };
    tick();
    return cam;
  }
  return { read, start, open, grab, stop, active: () => !!stream };
})();
