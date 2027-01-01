'use strict';
const { readFile } = require('node:fs/promises');
const { test, expect } = require('./app');
const { HEUTE, allesDrin, einTag, leer } = require('./daten');

const einlesen = async (app, page, inhalt) => {
  await app.sicherungOeffnen();
  await page.locator('input[type=file]').setInputFiles({ name: 'happen-sicherung.json', mimeType: 'application/json', buffer: Buffer.from(typeof inhalt === 'string' ? inhalt : JSON.stringify(inhalt)) });
};

test('Das gespeicherte Format bleibt Feld für Feld gleich', async ({ app }) => {
  await app.oeffnen(allesDrin());
  await app.knopf('tippen zum Wechseln').click(); // löst ein Speichern aus
  const soll = allesDrin(); soll.days[HEUTE].train = true; // Mittwoch ist hier laut Wochenplan Ruhetag
  expect(await app.gespeichert()).toEqual(soll);
});

test('Als Datei sichern und wiederherstellen ergibt dieselben Daten', async ({ app, page }) => {
  await app.oeffnen(allesDrin());
  await app.sicherungOeffnen();
  const [download] = await Promise.all([page.waitForEvent('download'), app.knopf('Datei sichern').click()]);
  expect(download.suggestedFilename()).toBe('happen-sicherung.json');
  const datei = await readFile(await download.path(), 'utf8');
  expect(JSON.parse(datei)).toEqual(allesDrin());

  await app.neuStarten(leer());
  await einlesen(app, page, datei);
  await app.meldung('Daten wiederhergestellt');
  expect(await app.gespeichert()).toEqual(allesDrin());
});

for (const [name, inhalt] of [
  ['kein JSON', 'Das ist keine Sicherung'],
  ['abgeschnitten', JSON.stringify(allesDrin()).slice(0, -40)],
  ['andere Version', { ...allesDrin(), v: 2 }],
  ['ohne Tage', { ...allesDrin(), days: undefined }],
  ['ohne Ziele', { ...allesDrin(), goals: {} }],
  ['leer', 'null'],
]) test(`Unbrauchbare Datei ändert nichts: ${name}`, async ({ app, page }) => {
  await app.oeffnen(einTag());
  await einlesen(app, page, inhalt);
  await app.meldung('Diese Datei ist keine Happen-Sicherung.');
  expect(await app.gespeichert()).toEqual(einTag());
});

test('Ältere Sicherung ohne neuere Felder bekommt die Voreinstellungen', async ({ app, page }) => {
  const { fix, draft, redraft, body, ...alt } = allesDrin();
  await app.oeffnen();
  await einlesen(app, page, alt);
  await app.meldung('Daten wiederhergestellt');
  expect(await app.gespeichert()).toEqual({ ...alt, fix: {}, draft: null, redraft: null, body: leer().body });
});

test('Wiederherstellen lässt sich rückgängig machen', async ({ app, page }) => {
  await app.oeffnen(einTag());
  await einlesen(app, page, allesDrin());
  await app.knopf('Rückgängig').click();
  expect(await app.gespeichert()).toEqual(einTag());
});

test.describe('aus dem Repo', () => {
  const verbinden = async (app, github, daten, datei) => {
    const repo = github.repo('happen-daten', { datei });
    await app.oeffnen(daten);
    await app.verbinden();
    return repo;
  };

  test('auf einem leeren Gerät', async ({ app, github }) => {
    await verbinden(app, github, leer(), JSON.stringify(allesDrin()));
    await app.knopf('Sicherung holen').click();
    await app.meldung('Daten wiederhergestellt');
    expect(await app.gespeichert()).toEqual(allesDrin());
    expect((await app.verbindung()).hold).toBe(false);
    expect(github.schreibversuche).toEqual([]);
  });

  test('fragt nach, bevor vorhandene Daten ersetzt werden', async ({ app, github, page }) => {
    await verbinden(app, github, einTag(), JSON.stringify(allesDrin()));
    page.once('dialog', d => d.dismiss());
    await app.knopf('Die aus der Sicherung').click();
    expect(await app.gespeichert()).toEqual(einTag());
    page.once('dialog', d => d.accept());
    await app.knopf('Die aus der Sicherung').click();
    await app.meldung('Daten wiederhergestellt');
    expect(await app.gespeichert()).toEqual(allesDrin());
  });

  test('beschädigte Sicherung ändert nichts', async ({ app, github }) => {
    await verbinden(app, github, leer(), '{"v":1,"days":');
    await app.knopf('Sicherung holen').click();
    await app.meldung('Die Sicherung im Repo ist beschädigt');
    expect(await app.verbindung()).toMatchObject({ hold: true });
    expect(github.schreibversuche).toEqual([]);
  });

  test('Rückgängig hält die Automatik an, die Sicherung bleibt erhalten', async ({ app, github, page }) => {
    const repo = await verbinden(app, github, einTag(), JSON.stringify(allesDrin()));
    page.once('dialog', d => d.accept());
    await app.knopf('Die aus der Sicherung').click();
    await app.knopf('Rückgängig').click();
    await expect.poll(() => app.gespeichert()).toEqual(einTag());
    expect((await app.verbindung()).hold).toBe(true);
    await app.automatikAbwarten();
    expect(github.schreibversuche).toEqual([]);
    expect(JSON.parse(repo.datei)).toEqual(allesDrin());
  });

  test('Daten auf dem Gerät verschwunden: die Sicherung wird nicht überschrieben', async ({ app, github }) => {
    const repo = github.repo();
    await app.oeffnen(einTag());
    await app.verbinden();
    await app.meldung('Automatische Sicherung ist an');
    await expect(app.knopf('Jetzt sichern')).toBeVisible(); // erst wenn die App zurückgesprungen ist, neu laden
    const vorher = repo.datei;
    github.anfragen = [];
    await app.neuStarten(leer());
    await expect(app.knopf('Die automatische Sicherung braucht dich kurz')).toBeVisible();
    await app.automatikAbwarten();
    expect(github.schreibversuche).toEqual([]);
    expect(repo.datei).toBe(vorher);
  });
});
