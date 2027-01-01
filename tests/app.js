'use strict';
const base = require('@playwright/test');
const { GitHub, SCHLUESSEL } = require('./github');
const { HEUTE } = require('./daten');

/* Bedient die echte App wie ein Mensch: über sichtbare Texte und Beschriftungen, nicht über CSS-Klassen.
   So gelten die Tests auch nach einer Änderung am Aussehen. */
class App {
  constructor(page, github) { this.page = page; this.github = github; }

  async oeffnen(daten) {
    await this.page.addInitScript(d => { if (d && !localStorage.getItem('happen.v1')) localStorage.setItem('happen.v1', d); }, daten && JSON.stringify(daten));
    await this.page.goto('/index.html');
  }
  // App schließen und frisch öffnen, auf Wunsch mit anderen gespeicherten Daten
  async neuStarten(daten) {
    await this.page.evaluate(d => { if (d) localStorage.setItem('happen.v1', d); history.replaceState(null, ''); }, daten && JSON.stringify(daten));
    await this.page.reload();
  }
  knopf(name, exact = false) { return this.page.getByRole('button', { name, exact }); }
  text(t, exact = false) { return this.page.getByText(t, { exact }); }
  meldung(t) { return base.expect(this.page.locator('#toast')).toContainText(t); }
  tab(name) { return this.page.getByRole('navigation').getByRole('button', { name }).click(); }
  zurueck() { return this.knopf('Zurück', true).click(); }
  gespeichert() { return this.page.evaluate(() => JSON.parse(localStorage.getItem('happen.v1'))); }
  verbindung() { return this.page.evaluate(() => JSON.parse(localStorage.getItem('happen.sync'))); }

  async suchen(mahlzeit, name) {
    await this.knopf(`Zu ${mahlzeit} hinzufügen`).click();
    await this.auswaehlen(name);
  }
  async auswaehlen(name) {
    await this.page.getByRole('searchbox').fill(name);
    await this.page.getByRole('button', { name: new RegExp(`^${name}`) }).first().click();
  }
  menge(wert) { return this.page.getByRole('textbox', { name: /^Menge in/ }).fill(wert); }

  async sicherungOeffnen() { await this.tab('Ziele'); await this.knopf('Daten sichern').click(); }
  async verbinden({ schluessel = SCHLUESSEL, repo = 'happen-daten' } = {}) {
    await this.sicherungOeffnen();
    await this.knopf('Einrichten', true).click();
    await this.schluesselEingeben({ schluessel, repo });
  }
  async schluesselEingeben({ schluessel = SCHLUESSEL, repo = 'happen-daten' } = {}) {
    await this.page.getByLabel('Schlüssel', { exact: true }).fill(schluessel);
    await this.page.getByLabel('Repo', { exact: true }).fill(repo);
    await this.knopf('Verbinden', true).click();
  }
  // Vom Tagebuch aus und wieder dorthin zurück
  async kcalEintragen(kcal) {
    await this.knopf('Zu Snacks hinzufügen').click();
    await this.knopf('Nur Kalorien', true).click();
    await this.page.getByRole('textbox', { name: 'Kalorien', exact: true }).fill(String(kcal));
    await this.knopf('Zu Snacks hinzufügen').click();
    await this.meldung('hinzugefügt');
    await this.knopf('Fertig', true).click();
    await base.expect(this.page.getByRole('navigation')).toBeVisible();
  }
  // Nach 15 Sekunden sichert die App von selbst. Erst weitermachen, wenn ein begonnener Upload ganz fertig ist,
  // sonst würde „es wurde nichts hochgeladen“ zu früh geprüft.
  async automatikAbwarten() {
    await this.page.clock.runFor(20000);
    await this.page.waitForFunction(() => !Cloud.busy);
  }
}

const test = base.test.extend({
  github: async ({}, use) => { await use(new GitHub()); },
  app: async ({ page, github, baseURL }, use) => {
    const fremd = [], fehler = [];
    page.on('pageerror', e => fehler.push(e.message));
    await page.route('**/*', route => {
      const { origin, hostname } = new URL(route.request().url());
      if (origin === baseURL || origin === 'null') return route.fallback();
      if (hostname === 'api.github.com') return github.beantworten(route);
      if (hostname.endsWith('.openfoodfacts.org')) return route.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { hits: [] } });
      fremd.push(origin); return route.abort();
    });
    await page.clock.install({ time: new Date(`${HEUTE}T12:00:00+01:00`) });
    await use(new App(page, github));
    base.expect(fremd, 'Anfragen an unbekannte Adressen').toEqual([]);
    base.expect(fehler, 'Fehler in der App').toEqual([]);
  },
});

module.exports = { test, expect: base.expect };
