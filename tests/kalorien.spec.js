'use strict';
const { test, expect } = require('./app');
const { HEUTE, einTag, leer } = require('./daten');

test('Tagessumme, Rest und Makros stimmen', async ({ app, page }) => {
  await app.oeffnen(einTag());
  await expect(app.text('2.400', true)).toBeVisible();
  await expect(app.text('kcal übrig · 500 von 2.900')).toBeVisible();
  const inhalt = page.getByRole('main');
  await expect(inhalt).toContainText(/55\s*Protein\s*von 160 g/);
  await expect(inhalt).toContainText(/30\s*Kohlenh\.\s*von 374 g/);
  await expect(inhalt).toContainText(/16\s*Fett\s*von 85 g/);
  await expect(app.knopf('Testbrot')).toContainText('150 g');
  await expect(app.knopf('Testbrot')).toContainText('300');
});

test('Über dem Ziel steht, wie viel es zu viel ist', async ({ app }) => {
  const daten = einTag();
  daten.goals.train.kcal = 450;
  await app.oeffnen(daten);
  await expect(app.text('50', true)).toBeVisible();
  await expect(app.text('kcal über dem Ziel · 500 von 450')).toBeVisible();
});

test('Trainingstag und Ruhetag haben eigene Ziele', async ({ app }) => {
  await app.oeffnen(einTag());
  await app.knopf('Trainingstag, tippen zum Wechseln').click();
  await expect(app.text('kcal übrig · 500 von 2.600')).toBeVisible();
  expect((await app.gespeichert()).days[HEUTE].train).toBe(false);
  await app.knopf('Ruhetag, tippen zum Wechseln').click();
  await expect(app.text('kcal übrig · 500 von 2.900')).toBeVisible();
  // Donnerstag ist laut Wochenplan von selbst ein Ruhetag
  await app.knopf('Nächster Tag').click();
  await expect(app.text('kcal übrig · 0 von 2.600')).toBeVisible();
});

test('Menge in Gramm, auch mit Komma', async ({ app, page }) => {
  await app.oeffnen();
  await app.suchen('Frühstück', 'Haferflocken');
  await app.menge('62,5');
  await expect(page.getByRole('main')).toContainText('Danach 2.669 kcal übrig, noch 152 g Protein.');
  await app.knopf('Zu Frühstück hinzufügen').click();
  await app.knopf('Fertig').click();
  await expect(app.text('kcal übrig · 231 von 2.900')).toBeVisible();
  const { days, used } = await app.gespeichert();
  expect(days[HEUTE].items).toMatchObject([{ meal: 'f', g: 62.5, food: { name: 'Haferflocken', kcal: 370 } }]);
  expect(used[days[HEUTE].items[0].food.id]).toMatchObject({ g: 62.5, n: 1 });
});

test('Portion antippen übernimmt deren Gramm', async ({ app }) => {
  await app.oeffnen();
  await app.suchen('Mittagessen', 'Reis, roh');
  await app.knopf('100 g', true).click();
  await app.knopf('1 Portion (80 g)').click();
  await app.knopf('Zu Mittagessen hinzufügen').click();
  await app.knopf('Fertig').click();
  await expect(app.text('kcal übrig · 280 von 2.900')).toBeVisible();
  expect((await app.gespeichert()).days[HEUTE].items[0]).toMatchObject({ meal: 'm', g: 80 });
});

test('Menge ändern, löschen und Löschen rückgängig machen', async ({ app, page }) => {
  await app.oeffnen(einTag());
  await app.knopf('Testbrot').click();
  await app.menge('50');
  await app.knopf('Speichern', true).click();
  await expect(app.text('kcal übrig · 300 von 2.900')).toBeVisible();
  await app.knopf('Testbrot').click();
  await app.knopf('Eintrag löschen').click();
  await expect(app.text('kcal übrig · 200 von 2.900')).toBeVisible();
  await app.knopf('Rückgängig').click();
  await expect(app.text('kcal übrig · 300 von 2.900')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Testbrot' })).toHaveCount(1);
});

test('Nur Kalorien: fehlende Makros bleiben leer und werden nicht 0', async ({ app }) => {
  await app.oeffnen();
  await app.kcalEintragen(450);
  await expect(app.text('kcal übrig · 450 von 2.900')).toBeVisible();
  await expect(app.text('450 kcal ohne Angabe der Makros')).toBeVisible();
  const { days, used } = await app.gespeichert();
  expect(days[HEUTE].items).toMatchObject([{ meal: 's', g: 100, food: { name: 'Manueller Eintrag', quick: true, kcal: 450, p: null, c: null, f: null } }]);
  expect(used).toEqual({});
});

test('Nur Kalorien: einzelne Makros zählen mit, der Rest gilt als unbekannt', async ({ app, page }) => {
  await app.oeffnen();
  await app.knopf('Zu Abendessen hinzufügen').click();
  await app.knopf('Nur Kalorien', true).click();
  await page.getByRole('textbox', { name: 'Kalorien', exact: true }).fill('500');
  await page.getByLabel('Name').fill('Kantine');
  await page.getByLabel('Protein').fill('30');
  await app.knopf('Zu Abendessen hinzufügen').click();
  await app.knopf('Fertig').click();
  await expect(app.text('380 kcal ohne Angabe der Makros')).toBeVisible(); // 500 - 30 * 4
  await expect(page.getByRole('main')).toContainText(/30\s*Protein\s*von 160 g/);
  expect((await app.gespeichert()).days[HEUTE].items[0].food).toMatchObject({ name: 'Kantine', p: 30, c: null, f: null });
});

test('Zielberechnung aus Gewicht, Größe, Alter und Aktivität', async ({ app, page }) => {
  await app.oeffnen();
  await app.tab('Ziele');
  await app.knopf('Ziele berechnen lassen').click();
  await page.getByLabel('Gewicht').fill('80');
  await page.getByLabel('Größe').fill('180');
  await page.getByLabel('Alter').fill('17');
  await expect(app.text('Diese Ziele übernehmen')).toHaveCount(0); // erst ab 18
  await page.getByLabel('Alter').fill('30');
  // (10 * 80 + 6,25 * 180 - 5 * 30 + 5) * 1,55 = 2759
  await expect(app.text('geschätzt bei 2.760 kcal am Tag')).toBeVisible();
  await app.knopf('Diese Ziele übernehmen').click();
  await expect(page.getByLabel('Kalorien').first()).toHaveValue('3110');
  const { goals, goalsSet } = await app.gespeichert();
  expect(goals).toEqual({ train: { kcal: 3110, p: 160, f: 80 }, rest: { kcal: 2860, p: 160, f: 80 } });
  expect(goalsSet).toBe(true);
});

test('Ziele von Hand ändern rechnet die Kohlenhydrate neu aus', async ({ app, page }) => {
  await app.oeffnen(leer());
  await app.tab('Ziele');
  await page.getByLabel('Kalorien').first().fill('3000');
  await expect(app.text('Rest: 399 g')).toBeVisible(); // (3000 - 160 * 4 - 85 * 9) / 4
  expect((await app.gespeichert()).goals.train).toEqual({ kcal: 3000, p: 160, f: 85 });
});
