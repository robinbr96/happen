'use strict';
const { test, expect } = require('./app');
const { HEUTE, GESTERN, BROT, SOSSE, eintrag, leer, rezept, ohneZutaten } = require('./daten');

const mitRezept = () => ({ ...leer(), custom: [SOSSE, rezept()] });
const rezeptAus = d => d.custom.find(x => x.rec);
const genau = (x, soll) => { for (const k in soll) expect(x[k], k).toBeCloseTo(soll[k], 6); };

test('Neues Rezept: Werte pro Portion und Eintrag ins Tagebuch', async ({ app, page }) => {
  await app.oeffnen();
  await app.knopf('Zu Abendessen hinzufügen').click();
  await app.knopf('Rezepte', true).click();
  await app.knopf('Neues Rezept').click();
  await page.getByLabel('Name').fill('Reispfanne');
  await page.getByLabel('Ergibt').fill('2');
  for (const [name, g] of [['Reis, roh', '160'], ['Hähnchenbrust, roh', '200']]) {
    await app.knopf('Zutat hinzufügen').click();
    await app.auswaehlen(name);
    await app.menge(g);
    await app.knopf('Zum Rezept hinzufügen').click();
    await app.zurueck();
  }
  // 160 g Reis (560 kcal, 11,2 g P) und 200 g Hähnchen (210 kcal, 47 g P) auf zwei Portionen
  const inhalt = page.getByRole('main');
  await expect(inhalt).toContainText(/385\s*kcal\s*29 g\s*Protein/);
  await app.knopf('Rezept speichern').click();
  await expect(app.text('Rezept, eine Portion hat 180 g')).toBeVisible();
  await app.knopf('1½', true).click();
  await app.knopf('Zu Abendessen hinzufügen').click();
  await app.meldung('Reispfanne hinzugefügt');
  const d = await app.gespeichert(), r = rezeptAus(d), [e] = d.days[HEUTE].items;
  expect(r).toMatchObject({ name: 'Reispfanne', rec: true, n: 2, cooked: 0, portions: { '1 Portion': 180 } });
  genau(r, { kcal: 770 / 3.6, p: 58.2 / 3.6, c: 124.8 / 3.6, f: 3.52 / 3.6 });
  expect(e).toMatchObject({ meal: 'a', g: 270, po: 1.5, food: { id: r.id, rec: true } });
  expect(e.food).not.toHaveProperty('items'); // im Tagebuch stehen nur die fertigen Werte
  expect(d.draft).toBeNull();
});

test('Gewicht nach dem Kochen ändert die Portionsgröße, nicht die Kalorien pro Portion', async ({ app, page }) => {
  await app.oeffnen(mitRezept());
  await app.suchen('Mittagessen', 'Testauflauf');
  await expect(page.getByRole('main')).toContainText(/eine Portion hat 250 g\s*400 kcal/);
  await app.knopf('Rezept bearbeiten').click();
  await page.getByLabel('Gewicht nach dem Kochen').fill('400');
  await app.knopf('Rezept speichern').click();
  await expect(page.getByRole('main')).toContainText(/eine Portion hat 200 g\s*400 kcal/);
  const r = rezeptAus(await app.gespeichert());
  expect(r).toMatchObject({ cooked: 400, portions: { '1 Portion': 200 } });
  genau(r, { kcal: 200, p: 10, c: 20, f: 8 });
});

test('Geänderte Zutat zieht im Rezept nach, frühere Tage bleiben gleich', async ({ app, page }) => {
  const vorher = mitRezept();
  vorher.days[GESTERN] = { items: [eintrag('b1', 'a', ohneZutaten(rezept()), 250, { po: 1 }), eintrag('b2', 's', SOSSE, 50)] };
  await app.oeffnen(vorher);
  await app.suchen('Snacks', 'Testsoße');
  await app.knopf('Lebensmittel bearbeiten').click();
  await page.getByLabel('Kalorien').fill('200');
  await page.getByLabel('Protein').fill('15');
  await app.knopf('Speichern', true).click();
  await expect(app.knopf('Zu Snacks hinzufügen')).toBeVisible();
  const d = await app.gespeichert();
  // 200 g Soße (400 kcal, 30 g P) und 300 g Brot (600 kcal, 30 g P) auf 500 g
  genau(rezeptAus(d), { kcal: 200, p: 12, c: 16, f: 6.4 });
  expect(d.days[GESTERN]).toEqual(vorher.days[GESTERN]);
});

test('Nährwerte anpassen zieht im Rezept nach, frühere Tage bleiben gleich', async ({ app, page }) => {
  const vorher = mitRezept();
  vorher.days[GESTERN] = { items: [eintrag('b1', 'f', BROT, 100)] };
  vorher.used[BROT.id] = { food: BROT, g: 100, n: 1, t: 1 };
  await app.oeffnen(vorher);
  await app.suchen('Frühstück', 'Testbrot');
  await app.knopf('Nährwerte anpassen').click();
  await page.getByLabel('Kalorien').fill('250');
  await page.getByLabel('Kohlenhydrate').fill('34');
  await app.knopf('Werte übernehmen').click();
  await app.meldung('Nährwerte angepasst');
  const d = await app.gespeichert();
  genau(rezeptAus(d), { kcal: 190, p: 8, c: 24.4, f: 6.4 });
  expect(d.fix[BROT.id]).toMatchObject({ kcal: 250, c: 34, fixed: HEUTE });
  expect(d.days[GESTERN]).toEqual(vorher.days[GESTERN]);
});

test('Ein unfertiges Rezept übersteht das Schließen der App', async ({ app, page }) => {
  await app.oeffnen();
  await app.knopf('Zu Snacks hinzufügen').click();
  await app.knopf('Rezepte', true).click();
  await app.knopf('Neues Rezept').click();
  await page.getByLabel('Name').fill('Halbfertig');
  await page.reload();
  await app.zurueck();
  await app.knopf('Entwurf fortsetzen: Halbfertig').click();
  await expect(page.getByLabel('Name')).toHaveValue('Halbfertig');
});

test('Rezept ohne Namen oder Zutaten wird nicht gespeichert', async ({ app, page }) => {
  await app.oeffnen();
  await app.knopf('Zu Snacks hinzufügen').click();
  await app.knopf('Rezepte', true).click();
  await app.knopf('Neues Rezept').click();
  await app.knopf('Rezept speichern').click();
  await expect(page.getByRole('alert')).toHaveText('Gib dem Rezept einen Namen.');
  await page.getByLabel('Name').fill('Leer');
  await app.knopf('Rezept speichern').click();
  await expect(page.getByRole('alert')).toHaveText('Füge mindestens eine Zutat hinzu.');
  expect((await app.gespeichert()).custom).toEqual([]);
});
