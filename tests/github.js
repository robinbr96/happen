'use strict';
const { createHash } = require('node:crypto');

const MB = 1024 * 1024;
const SCHLUESSEL = 'nur_ein_erfundener_testschluessel'; // kein echter Schlüssel
const blobSha = text => createHash('sha1').update(`blob ${Buffer.byteLength(text)}\0`).update(text).digest('hex');

/* Nachgestelltes GitHub mit genau den Regeln, auf die sich sync.js verlässt.
   Dateien ab 1 MB gibt es wie dokumentiert nur mit den Medientypen raw und object:
   https://docs.github.com/en/rest/repos/contents#get-repository-content */
class GitHub {
  konto = 'testkonto';
  repos = {};
  anfragen = [];
  stoerung = null; // (anfrage) => { status, headers } | 'weg' | 'antwort-weg' | undefined, auch als Promise

  repo(name = 'happen-daten', { privat = true, datei = null } = {}) {
    return this.repos[`${this.konto}/${name}`] = { privat, datei };
  }
  // Hält die nächste passende Anfrage (sonst: den nächsten Upload) an, bis die zurückgegebene Funktion ihn weiterlaufen ('weg': scheitern) lässt
  anhalten(passt = a => a.methode === 'PUT') {
    let weiter; const warten = new Promise(r => { weiter = r; });
    this.stoerung = a => { if (passt(a)) { this.stoerung = null; return warten; } };
    return weiter;
  }
  get schreibversuche() { return this.anfragen.filter(a => a.methode === 'PUT'); }

  async beantworten(route) {
    const r = route.request(), url = new URL(r.url()), methode = r.method(), kopf = await r.allHeaders();
    const senden = (status, body, headers = {}) => route.fulfill({
      status, body: typeof body === 'string' ? body : JSON.stringify(body),
      headers: {
        'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, Authorization',
        'access-control-allow-methods': 'GET, PUT', 'access-control-expose-headers': 'X-RateLimit-Remaining, Retry-After', ...headers,
      },
    });
    if (methode === 'OPTIONS') return senden(204, '');

    const anfrage = { methode, pfad: url.pathname, accept: kopf.accept || '', daten: r.postDataJSON?.() };
    this.anfragen.push(anfrage);
    const stoerung = await this.stoerung?.(anfrage);
    if (stoerung === 'weg') return route.abort('internetdisconnected');
    if (stoerung?.status) return senden(stoerung.status, { message: 'Störung' }, stoerung.headers);

    if (kopf.authorization !== `Bearer ${SCHLUESSEL}`) return senden(401, { message: 'Bad credentials' });
    if (url.pathname === '/user') return senden(200, { login: this.konto });

    const [, , besitzer, name, art, datei] = url.pathname.split('/');
    const repo = this.repos[`${besitzer}/${name}`];
    if (!repo) return senden(404, { message: 'Not Found' });
    if (!art) return senden(200, { private: repo.privat });
    if (art !== 'contents' || datei !== 'happen-sicherung.json') return senden(404, { message: 'Not Found' });

    if (methode === 'PUT') {
      const { content, sha } = anfrage.daten;
      if (repo.datei !== null && !sha) return senden(422, { message: 'sha wasn\'t supplied' });
      if (sha && (repo.datei === null || sha !== blobSha(repo.datei))) return senden(409, { message: 'does not match' });
      const neu = repo.datei === null;
      repo.datei = Buffer.from(content, 'base64').toString('utf8');
      if (stoerung === 'antwort-weg') return route.abort('connectionreset');
      return senden(neu ? 201 : 200, { content: { sha: blobSha(repo.datei) } });
    }

    if (repo.datei === null) return senden(404, { message: 'Not Found' });
    if (anfrage.accept.includes('.raw')) return senden(200, repo.datei);
    const gross = Buffer.byteLength(repo.datei) > MB;
    if (gross && !anfrage.accept.includes('.object')) return senden(403, { message: 'This API returns blobs up to 1 MB in size.', errors: [{ code: 'too_large' }] });
    return senden(200, {
      type: 'file', sha: blobSha(repo.datei), size: Buffer.byteLength(repo.datei),
      encoding: gross ? 'none' : 'base64', content: gross ? '' : Buffer.from(repo.datei).toString('base64'),
    });
  }
}

module.exports = { GitHub, SCHLUESSEL, MB, blobSha };
