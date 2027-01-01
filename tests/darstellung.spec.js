'use strict';
const { test, expect } = require('./app');
const { leer } = require('./daten');

const oben = async el => (await el.boundingBox()).y;

test('Nur Kalorien: der Knopf springt beim Tippen nicht', async ({ app, page }) => {
  await app.oeffnen(leer());
  await app.knopf('Zu Snacks hinzufügen').click();
  await app.knopf('Nur Kalorien', true).click();
  const ok = app.knopf('Zu Snacks hinzufügen'), vorher = await oben(ok);
  await page.getByRole('textbox', { name: 'Kalorien', exact: true }).fill('650');
  await expect(app.text('Danach')).toBeVisible();
  expect(await oben(ok)).toBeCloseTo(vorher, 0);
});
