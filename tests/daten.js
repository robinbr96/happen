'use strict';
/* Erfundene Beispieldaten im Format happen.v1, Version 1.
   Das Format liegt so auf den Geräten und in den Sicherungen. Wenn ein Test hier nach einer Änderung an der
   App nicht mehr passt, würden auch echte Daten nicht mehr passen: dann die App ändern, nicht diese Datei. */
const HEUTE = '2026-03-04'; // Mittwoch, nach Voreinstellung ein Trainingstag
const GESTERN = '2026-03-03';

const lebensmittel = (id, name, kcal, p, c, f, mehr = {}) => ({ id, name, brand: '', kcal, p, c, f, unit: 'g', portions: {}, ...mehr });
const BROT = lebensmittel('o:4000000000017', 'Testbrot', 200, 10, 20, 8, { brand: 'Testmarke', portions: { '1 Portion': 50 }, odd: false });
const QUARK = lebensmittel('o:4000000000024', 'Testquark', 100, 20, 0, 2, { odd: false });
const SOSSE = lebensmittel('c:testsosse', 'Testsoße', 100, 5, 10, 4, { code: '' });
const eintrag = (id, meal, food, g, mehr = {}) => ({ id, meal, food, g, ...mehr });

const leer = () => ({
  v: 1, days: {}, custom: [], favs: {}, used: {}, fix: {}, draft: null, redraft: null,
  goals: { train: { kcal: 2900, p: 160, f: 85 }, rest: { kcal: 2600, p: 160, f: 85 } },
  goalsSet: false, week: [1, 3, 5], body: { kg: '', cm: '', age: '', sex: 'm', act: '1.55' },
});

// 150 g Brot und 200 g Quark: 500 kcal, 55 g Protein, 30 g Kohlenhydrate, 16 g Fett
const einTag = () => ({ ...leer(), days: { [HEUTE]: { items: [eintrag('a1', 'f', BROT, 150), eintrag('a2', 'm', QUARK, 200)] } } });

// Rezept aus 200 g Soße und 300 g Brot, zwei Portionen: eine Portion hat 250 g und 400 kcal
const rezept = () => ({
  id: 'r:testrezept', name: 'Testauflauf', brand: '', rec: true, unit: 'g', kcal: 160, p: 8, c: 16, f: 6.4, portions: { '1 Portion': 250 },
  items: [{ id: 'z1', food: SOSSE, g: 200, po: 0 }, { id: 'z2', food: BROT, g: 300, po: 0 }], n: 2, cooked: 0,
});
const ohneZutaten = ({ items, n, cooked, ...food }) => food;

// Jedes Feld des Formats kommt mindestens einmal vor
const allesDrin = () => {
  const r = rezept(), kurz = ohneZutaten(r);
  return {
    v: 1,
    days: {
      [GESTERN]: { items: [eintrag('b1', 'a', kurz, 250, { po: 1 }), eintrag('b2', 's', SOSSE, 50)], train: true },
      [HEUTE]: { items: [
        eintrag('a1', 'f', BROT, 150), eintrag('a2', 'm', QUARK, 200),
        eintrag('a3', 's', lebensmittel('k:test', 'Kantine „Süß & Ölig“', 450, 30, null, null, { quick: true }), 100),
      ] },
    },
    custom: [SOSSE, r],
    favs: { [QUARK.id]: QUARK },
    used: { [BROT.id]: { food: BROT, g: 150, n: 3, t: 1772600000000 }, [r.id]: { food: kurz, g: 250, po: 1, n: 1, t: 1772500000000 } },
    fix: { [BROT.id]: { ...BROT, fixed: GESTERN } },
    draft: { id: 'r:entwurf', name: 'Halbfertig', n: '3', cooked: '', items: [{ id: 'z3', food: QUARK, g: 100, po: 0 }] },
    redraft: null,
    goals: { train: { kcal: 3000, p: 150, f: 80 }, rest: { kcal: 2700, p: 150, f: 80 } },
    goalsSet: true, week: [2, 4], body: { kg: '80', cm: '180', age: '30', sex: 'm', act: '1.55' },
  };
};

module.exports = { HEUTE, GESTERN, BROT, QUARK, SOSSE, lebensmittel, eintrag, leer, einTag, rezept, ohneZutaten, allesDrin };
