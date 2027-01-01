'use strict';
const { test, expect } = require('./app');
const { SCHLUESSEL, MB, blobSha } = require('./github');
const { HEUTE, einTag, leer, lebensmittel, allesDrin } = require('./daten');

const fremd = () => JSON.stringify(allesDrin());
const riesig = () => ({ ...einTag(), custom: Array.from({ length: 9000 }, (_, i) => lebensmittel(`c:viel${i}`, `Erfundenes Lebensmittel Nummer ${i} mit einem langen Namen`, 100, 5, 10, 4, { code: '' })) });
const zumTagebuch = async app => { await app.zurueck(); await app.tab('Tagebuch'); };
const verbunden = async (app, github, daten = einTag()) => {
  const repo = github.repo();
  await app.oeffnen(daten);
  await app.verbinden();
  await app.meldung('Automatische Sicherung ist an');
  github.anfragen = [];
  return repo;
};

test('Verbinden lädt den Stand hoch, der Schlüssel bleibt auf dem Gerät', async ({ app, github, page }) => {
  const repo = github.repo();
  await app.oeffnen(einTag());
  await app.verbinden();
  await app.meldung('Automatische Sicherung ist an');
  expect(JSON.parse(repo.datei)).toEqual(await app.gespeichert());
  expect(repo.datei).not.toContain(SCHLUESSEL);
  expect(await app.verbindung()).toMatchObject({ token: SCHLUESSEL, repo: 'testkonto/happen-daten', sha: blobSha(repo.datei) });
  expect(await page.evaluate(() => Object.keys(localStorage).sort())).toEqual(['happen.sync', 'happen.v1']);
});

test('Umlaute und Sonderzeichen kommen unverändert im Repo an', async ({ app, github }) => {
  const repo = await verbunden(app, github, allesDrin());
  expect(JSON.parse(repo.datei)).toEqual(allesDrin());
});

test('Ein öffentliches Repo wird abgelehnt', async ({ app, github, page }) => {
  const repo = github.repo('happen-daten', { privat: false });
  await app.oeffnen(einTag());
  await app.verbinden();
  await expect(page.getByRole('alert')).toContainText('Dieses Repo ist öffentlich');
  expect(github.schreibversuche).toEqual([]);
  expect(repo.datei).toBeNull();
  expect(await app.verbindung()).toBeNull();
});

test('Ein leerer Stand wird nie hochgeladen', async ({ app, github }) => {
  const repo = github.repo();
  await app.oeffnen(leer());
  await app.verbinden();
  await app.meldung('Automatische Sicherung ist an');
  await app.knopf('Jetzt sichern').click();
  await app.meldung('Es gibt noch nichts zu sichern');
  await app.automatikAbwarten();
  expect(github.schreibversuche).toEqual([]);
  expect(repo.datei).toBeNull();
});

test('Nach dem Löschen aller Einträge bleibt die letzte Sicherung erhalten', async ({ app, github }) => {
  const daten = einTag();
  daten.days[HEUTE].items.pop();
  const repo = await verbunden(app, github, daten), vorher = repo.datei;
  await zumTagebuch(app);
  await app.knopf('Testbrot').click();
  await app.knopf('Eintrag löschen').click();
  await app.meldung('Eintrag gelöscht');
  await app.automatikAbwarten();
  expect(github.schreibversuche).toEqual([]);
  expect(repo.datei).toBe(vorher);
});

test('Änderungen werden nach 15 Sekunden von selbst gesichert', async ({ app, github }) => {
  const repo = await verbunden(app, github);
  await zumTagebuch(app);
  await app.kcalEintragen(450);
  expect(github.schreibversuche).toEqual([]);
  await app.automatikAbwarten();
  await expect.poll(() => JSON.parse(repo.datei).days[HEUTE].items.length).toBe(3);
  await expect.poll(async () => (await app.verbindung()).dirty).toBe(0);
});

test('Eine fremde Sicherung wird nicht ungefragt überschrieben', async ({ app, github }) => {
  const repo = github.repo('happen-daten', { datei: fremd() });
  await app.oeffnen(einTag());
  await app.verbinden();
  await app.meldung('Sicherung gefunden');
  await expect(app.text('Welche Daten möchtest du behalten?')).toBeVisible();
  await zumTagebuch(app);
  await app.kcalEintragen(450);
  await app.automatikAbwarten();
  expect(github.schreibversuche).toEqual([]);
  expect(repo.datei).toBe(fremd());
});

test('Bewusst die Daten auf diesem Gerät behalten', async ({ app, github }) => {
  const repo = github.repo('happen-daten', { datei: fremd() });
  await app.oeffnen(einTag());
  await app.verbinden();
  await app.knopf('Die auf diesem Gerät').click();
  await app.meldung('Gesichert');
  expect(JSON.parse(repo.datei)).toEqual(einTag());
});

test('Hat ein anderes Gerät gesichert, hält die Automatik an', async ({ app, github }) => {
  const repo = await verbunden(app, github);
  repo.datei = fremd();
  await zumTagebuch(app);
  await app.kcalEintragen(450);
  await app.automatikAbwarten();
  await expect.poll(async () => (await app.verbindung()).hold).toBe(true);
  expect(repo.datei).toBe(fremd());
});

test('Antwort geht verloren: der nächste Versuch erkennt die eigene Sicherung', async ({ app, github }) => {
  const repo = await verbunden(app, github);
  await zumTagebuch(app);
  await app.kcalEintragen(450);
  github.stoerung = a => a.methode === 'PUT' && 'antwort-weg';
  await app.automatikAbwarten();
  await expect.poll(async () => (await app.verbindung()).err).toBe('offline');
  github.stoerung = null;
  await app.kcalEintragen(200); // inzwischen kam noch ein Eintrag dazu
  await app.automatikAbwarten();
  await expect.poll(() => JSON.parse(repo.datei).days[HEUTE].items.length).toBe(4);
  await expect.poll(async () => (await app.verbindung()).err).toBe('');
  expect((await app.verbindung()).hold).toBeFalsy();
});

for (const [name, stoerung, meldung] of [
  ['Schlüssel abgelaufen', { status: 401 }, 'GitHub nimmt den Schlüssel nicht an'],
  ['keine Rechte', { status: 403 }, 'Der Schlüssel darf in diesem Repo nichts speichern'],
  ['zu viele Anfragen', { status: 403, headers: { 'X-RateLimit-Remaining': '0' } }, 'GitHub hat gerade ein Problem'],
  ['GitHub gestört', { status: 503 }, 'GitHub hat gerade ein Problem'],
  ['kein Internet', 'weg', 'GitHub ist gerade nicht erreichbar'],
]) test(`Verständliche Meldung: ${name}`, async ({ app, github, page }) => {
  github.repo();
  github.stoerung = () => stoerung;
  await app.oeffnen(einTag());
  await app.verbinden();
  await expect(page.getByRole('alert')).toContainText(meldung);
  expect(await app.verbindung()).toBeNull();
});

test('Verständliche Meldung: Repo fehlt', async ({ app, page }) => {
  await app.oeffnen(einTag());
  await app.verbinden({ repo: 'gibt-es-nicht' });
  await expect(page.getByRole('alert')).toContainText('Dieses Repo gibt es nicht');
});

test.describe('Sicherungen über 1 MB', () => {
  test('werden beim Verbinden erkannt und lassen sich holen', async ({ app, github }) => {
    const gross = JSON.stringify(riesig());
    expect(Buffer.byteLength(gross)).toBeGreaterThan(MB);
    github.repo('happen-daten', { datei: gross });
    await app.oeffnen(leer());
    await app.verbinden();
    await app.meldung('Sicherung gefunden');
    await app.knopf('Sicherung holen').click();
    await app.meldung('Daten wiederhergestellt');
    expect(await app.gespeichert()).toEqual(riesig());
  });

  test('werden nach einer verlorenen Antwort weiter richtig erkannt', async ({ app, github }) => {
    const repo = await verbunden(app, github, riesig());
    await zumTagebuch(app);
    await app.kcalEintragen(450);
    github.stoerung = a => a.methode === 'PUT' && 'antwort-weg';
    await app.automatikAbwarten();
    await expect.poll(async () => (await app.verbindung()).err).toBe('offline');
    github.stoerung = null;
    await app.sicherungOeffnen();
    await app.knopf('Jetzt sichern').click();
    await app.meldung('Gesichert');
    expect(JSON.parse(repo.datei)).toEqual(await app.gespeichert());
    expect((await app.verbindung()).hold).toBeFalsy();
  });

  test('werden nur mit den Medientypen raw und object abgefragt', async ({ app, github }) => {
    github.repo('happen-daten', { datei: fremd() });
    await app.oeffnen(leer());
    await app.verbinden();
    await app.knopf('Sicherung holen').click();
    await app.meldung('Daten wiederhergestellt');
    const lesen = github.anfragen.filter(a => a.methode === 'GET' && a.pfad.includes('/contents/'));
    expect(new Set(lesen.map(a => a.accept))).toEqual(new Set(['application/vnd.github.object+json', 'application/vnd.github.raw+json']));
  });
});
