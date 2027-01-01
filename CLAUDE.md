# Happen

Food-Tracking als Web-App (PWA) in reinem HTML, CSS und JavaScript. Kein Build-Schritt: Die Dateien im Repo sind die App. GitHub Pages liefert den Zweig `main` aus: https://robinbr96.github.io/happen/

**Das Repo ist öffentlich.** Nichts Persönliches, keine echten Essensdaten, keine Schlüssel. Commits nur mit der noreply-Adresse aus der Git-Konfiguration.

## Aufbau

| Datei | Inhalt |
|---|---|
| `index.html` | Grundgerüst und CSP (erlaubte fremde Adressen) |
| `style.css` | Aussehen, Werte und Bausteine nach `DESIGN.md` |
| `app.js` | Daten, Berechnungen, Ansichten (`V`) und Aktionen (`A`) |
| `sync.js` | automatische Sicherung in ein privates GitHub-Repo (`Cloud`) |
| `scanner.js` | Barcode-Erkennung auf dem Gerät |
| `foods.js` | Grundnahrungsmittel |
| `sw.js` | Offline-Betrieb (Service Worker) |
| `tests/` | Playwright-Tests, `daten.js` und `github.js` sind Beispieldaten und nachgestelltes GitHub |

`package.json` ist nur für die Tests da, nicht für die App.

## Befehle

- `npm ci`, einmalig danach `npx playwright install webkit`
- `npm test`: alle Tests in Chrome und WebKit (Technik von Safari)
- `npm test -- sync --project=chrome`: nur ein Teil
- App ansehen: Server `app` aus `.claude/launch.json`, dann **http://127.0.0.1:5173**. Nie `localhost:5173` benutzen, dort können echte Daten im Browser liegen.

## Daten: nie brechen

- Speicherschlüssel `happen.v1` (Essensdaten) und `happen.sync` (Verbindung samt Schlüssel) bleiben, wie sie sind.
- Das Format muss abwärtskompatibel bleiben, es liegt auf Geräten und in Sicherungen. Neue Felder bekommen eine Voreinstellung in `DEFAULTS`.
- Passt ein Test mit `tests/daten.js` nicht mehr, ist die App falsch, nicht die Testdaten.
- Nicht angegebene Makros sind `null`, nicht `0`. Einträge früherer Tage ändern sich nie nachträglich.

## Sicherung: Grundregeln

- Nie in ein öffentliches Repo und nie einen leeren Stand hochladen.
- Nie ungefragt eine Sicherung überschreiben, die nicht von diesem Gerät stammt. Im Zweifel anhalten und fragen (`hold`).
- Der Schlüssel darf nie in der Sicherung, in Logs oder in Fehlermeldungen landen.
- Die Sicherung als Datei bleibt: Die App muss ohne GitHub-Konto voll nutzbar sein.
- GitHub liefert Dateien ab 1 MB nur mit den Medientypen `object` und `raw`.

## Ändern und veröffentlichen

1. Eigenen Branch anlegen, nie direkt auf `main` arbeiten.
2. Bei jeder Änderung an App-Dateien `CACHE` in `sw.js` hochzählen. Neue Dateien in `FILES` eintragen, neue fremde Adressen in die CSP in `index.html`.
3. `npm test` muss grün sein. Zu jedem behobenen Fehler gehört ein Test, der vorher scheitert.
4. Ergebnis zeigen und **vor jedem Push und Merge fragen**. Ein Okay gilt nur für die gezeigte Version.
5. `main` per Fast-Forward aktualisieren, danach prüfen, dass die Dateien online identisch sind.

Tastatur, Kamera und Scrollverhalten auf dem iPhone lassen sich am PC nicht nachstellen. Das offen sagen und gezielt am Gerät prüfen lassen.

## Gestaltung

- `DESIGN.md` ist maßgeblich: Neue Ansichten aus den Bausteinen dort bauen. Was die App soll, steht in `PRODUCT.md`.
- Sehr einfach, keine überladenen Menüs. Dunkel, ruhig, große Zahlen.
- Fühlt sich an wie eine native iPhone-App: Kopfzeile und Menüleiste stehen fest, nur der Inhalt scrollt.
- Koralle, Gelb und Grün stehen für Protein, Kohlenhydrate und Fett.
- Oberfläche auf Deutsch, du-Form, kurze klare Sätze ohne Fachbegriffe.
- Bewusst abgelehnt: Nährwerttabellen fotografieren. Vorerst nicht gewünscht: Gewichtstrend, Wochenauswertung.

## Bibliotheken

Verbreitete, gepflegte und als sicher geltende Bibliotheken sind erwünscht und haben Vorrang vor halbgaren Eigenlösungen. Neue kurz begründen, Version fest eintragen, `npm audit` prüfen.

## Skills

- Oberfläche: `impeccable` und `frontend-design`. Vorschläge erst nach einem Ja umsetzen.
- Tests: `playwright-cli`. Vor dem Abschluss: `code-review`, bei `sync.js` auch `security-review`.
- Vor größeren neuen Funktionen `/grill-me` vorschlagen. Fehlt eine Fähigkeit: `find-skills`.
- Neue Skills nur aus bekannter Quelle und nach einem Ja installieren.
