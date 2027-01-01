---
name: Happen
description: Dunkles, ruhiges Ernährungstagebuch mit großen Zahlen und Karten
colors:
  grund: "#151412"
  karte: "#211f1c"
  kopf: "#2f2c27"
  bedienung: "#45413a"
  linie: "#38342e"
  schrift: "#f5f1e8"
  schrift-leise: "#aaa397"
  schrift-platzhalter: "#c6bfb2"
  protein: "#ff7a66"
  kohlenhydrate: "#ecc466"
  fett: "#7fc0b0"
  ohne-makros: "#8b857a"
typography:
  tageszahl:
    fontSize: "clamp(68px, 22vw, 92px)"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "-0.045em"
  eingabezahl:
    fontSize: "84px"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "-0.04em"
  vorschlagszahl:
    fontSize: "32px"
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: "-0.03em"
  makrozahl-protein:
    fontSize: "34px"
    fontWeight: 700
    letterSpacing: "-0.02em"
  makrozahl:
    fontSize: "24px"
    fontWeight: 700
    letterSpacing: "-0.02em"
  makrozahl-karte:
    fontSize: "22px"
    fontWeight: 700
    letterSpacing: "-0.02em"
  einheit:
    fontSize: "26px"
  ansichtstitel:
    fontSize: "19px"
    fontWeight: 650
  kartenkopf:
    fontSize: "18px"
    fontWeight: 650
    lineHeight: 1.25
  hauptknopf:
    fontSize: "17px"
    fontWeight: 650
  text:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI', system-ui, sans-serif"
    fontSize: "16px"
    lineHeight: 1.4
  lebensmittel:
    fontSize: "15px"
  hinweis:
    fontSize: "14px"
  zusatz:
    fontSize: "13px"
rounded:
  karte: "16px"
  knopf: "14px"
  bedienung: "12px"
  segment: "10px"
spacing:
  seitenrand: "18px"
  karte-innen: "16px"
  karten-abstand: "12px"
  knopf-abstand: "10px"
components:
  karte:
    backgroundColor: "{colors.karte}"
    rounded: "{rounded.karte}"
  kartenkopf:
    backgroundColor: "{colors.kopf}"
    textColor: "{colors.schrift}"
    typography: "{typography.kartenkopf}"
    height: "50px"
    padding: "0 16px"
  lebensmittelzeile:
    textColor: "{colors.schrift}"
    typography: "{typography.lebensmittel}"
    height: "56px"
    padding: "8px 16px"
  eingabefeld:
    backgroundColor: "{colors.bedienung}"
    textColor: "{colors.schrift}"
    rounded: "{rounded.bedienung}"
    height: "44px"
  suchfeld:
    backgroundColor: "{colors.kopf}"
    textColor: "{colors.schrift}"
    rounded: "{rounded.bedienung}"
    height: "50px"
  auswahl:
    backgroundColor: "{colors.kopf}"
    textColor: "{colors.schrift}"
    rounded: "{rounded.bedienung}"
    height: "44px"
  auswahl-aktiv:
    backgroundColor: "{colors.bedienung}"
    textColor: "{colors.schrift}"
  knopf-haupt:
    backgroundColor: "{colors.schrift}"
    textColor: "{colors.grund}"
    typography: "{typography.hauptknopf}"
    rounded: "{rounded.knopf}"
    height: "54px"
  knopf-neben:
    backgroundColor: "{colors.bedienung}"
    textColor: "{colors.schrift}"
    rounded: "{rounded.knopf}"
    height: "50px"
  knopf-loeschen:
    textColor: "{colors.schrift}"
    rounded: "{rounded.knopf}"
    height: "50px"
---

# Design System: Happen

Dieses Dokument ist maßgeblich für das Aussehen der App. Weicht `style.css` davon ab, gilt dieses Dokument. Die Zahlenwerte stehen oben, der Text erklärt, wofür sie da sind.

## Overview

**Leitbild: Karten auf dunklem Grund.**

Eine große Zahl beantwortet die wichtigste Frage sofort: Wie viel ist heute noch übrig? Alles Weitere liegt in Karten. Ein hellerer Kopf sagt, worum es geht, die Einträge liegen dunkler darunter. So sind Mahlzeit und Lebensmittel auf einen Blick zu unterscheiden.

Gleiche Dinge sehen in jeder Ansicht gleich aus. Die App soll sich wie eine native iPhone-App anfühlen und nicht auffallen wollen: keine Verzierungen, kein Glas, keine Verläufe.

## Colors

Warme, dunkle Brauntöne in vier Ebenen. Je heller die Fläche, desto eher kann man sie antippen.

- **Grund:** Hintergrund, Tagesübersicht, Kopfzeile und Menüleiste.
- **Karte:** was zusammengehört.
- **Kopf:** Überschrift einer Karte, Suchfeld und nicht gewählte Auswahlknöpfe.
- **Bedienung:** Eingabefelder, Nebenknöpfe, Plus-Knöpfe und das Gewählte in einer Auswahl.
- **Linie:** feine Trennung zwischen Zeilen derselben Karte.
- **Schrift, leise:** Zusatzangaben auf Grund, Karte und Kopf. Auf der Farbe Bedienung ist sie zu schwach, dort gelten Schrift oder Platzhalter.

**Regel der festen Farben.** Koralle heißt Protein, Gelb heißt Kohlenhydrate, Grün heißt Fett. Gelb steht außerdem für Favoriten und Hinweise, Grün im Scanner für einen erkannten Barcode. Mahlzeiten, Löschen und Fehler bekommen keine eigene Farbe.

**Regel der einen hellen Fläche.** Hell gefüllt ist nur die Hauptaktion, dazu das Plus in der Menüleiste und die kurze Meldung am unteren Rand.

## Typography

Die Systemschrift des Geräts, auf dem iPhone also San Francisco. Ziffern sind immer gleich breit (`tabular-nums`), damit Zahlen beim Ändern nicht springen.

- **Tageszahl:** nur die Restkalorien im Tagebuch.
- **Eingabezahl:** Menge und „Nur Kalorien“.
- **Vorschlagszahl:** Ergebnis der Zielberechnung.
- **Makrozahlen:** im Tagebuch frei und mit größerem Protein, in einer Karte etwas kleiner.
- **Einheit:** „g“, „Port.“ oder „kcal“ neben der Eingabezahl.
- **Ansichtstitel:** Titel in der festen Kopfzeile.
- **Kartenkopf:** Überschrift einer Karte, auch für freie Abschnittstitel.
- **Lebensmittel:** Name und Kalorien in einer Zeile.
- **Hinweis:** erklärende Sätze.
- **Zusatz:** Marke, Menge, Protein und Beschriftung der Makros.

Keine weiteren Größen einführen. Eingabefelder haben mindestens 16 px, sonst zoomt das iPhone beim Antippen hinein.

## Layout

- Eine Spalte, höchstens 480 px breit, mit festem Seitenrand.
- Kopfzeile und Menüleiste stehen fest, nur der Inhalt dazwischen scrollt.
- Zwischen Karten liegt der Kartenabstand, zwischen Zeilen nur eine Linie.
- Tippflächen sind mindestens 44 × 44 px groß. Kleinere sichtbare Knöpfe bekommen eine unsichtbar größere Fläche.
- **Schmale Bildschirme (bis 320 px):** Nichts ragt über den Rand. Passen zwei Knöpfe nicht nebeneinander, stehen sie untereinander. Nur die sieben Wochentage dürfen schmaler als 44 px werden, ihre Höhe bleibt.

## Elevation & Depth

Keine Schatten. Tiefe entsteht nur durch die vier Helligkeiten. Karten liegen nie in Karten.

## Shapes

Große Flächen sind runder als kleine: Karte, dann Knopf, dann Eingabe und Auswahl. Ganz rund sind nur Plus-Knöpfe und die Farbpunkte der Makros. Inhalte werden an den runden Ecken der Karte abgeschnitten.

## Components

### Karte mit Kopf
Für Mahlzeiten, Favoriten, zuletzt Gegessenes, Vorschläge, Zutaten, Trainingstag und Ruhetag, Sicherung und Einrichtungsschritte. Links steht der Name, rechts bei Bedarf die Kalorien und ein Plus. Eine leere Mahlzeit zeigt nur ihren Kopf. Ohne Überschrift entfällt der Kopf, zum Beispiel bei Suchtreffern.

### Lebensmittelzeile
Links Name und darunter Marke und Menge, rechts Kalorien und darunter Protein. Lange Namen enden mit „…“. In Listen zum Hinzufügen folgt rechts ein Plus. Unbekanntes Protein wird weggelassen, nicht als 0 gezeigt.

### Große Zahl
Steht frei auf dem Grund, nie in einer Karte. Ausnahme ist der Vorschlag der Zielberechnung. Die Eingabezahl hat eine Linie darunter, die beim Tippen hell wird.

### Makro-Anzeige
Zahl, darunter Farbpunkt und Name. Reihenfolge immer Protein, Kohlenhydrate, Fett. Im Tagebuch steht sie frei mit größerem Protein, bei Menge und Rezept in einer Karte mit den Kalorien vorneweg.

### Eingabezeile
Links die Beschriftung, rechts Feld und Einheit, als Zeile in einer Karte. Bei Makros steht der Farbpunkt vor dem Namen. Die Reihenfolge darf der Packung folgen, wenn man Werte abgleicht.

### Auswahl
Für Mahlzeit, Einheit, Mengenvorschläge und Trainingstage. Gewählt heißt überall: Farbe Bedienung, kräftigere Schrift und ein heller Rand (2 px innen). Nie nur durch die Farbe unterscheiden.

### Knöpfe
- **Hauptknopf:** hell gefüllt, volle Breite. Höchstens einer pro Ansicht.
- **Nebenknopf:** Farbe Bedienung. Auch Links nach außen sehen so aus.
- **Löschen und Trennen:** ohne Füllung, nur ein Rand (1,5 px in der Farbe Bedienung).

Beim Antippen wird ein Knopf durchscheinender (65 %), gesperrt ist er deutlich blasser. Mit der Tastatur zeigt ein heller Rahmen, wo man ist.

### Hinweise
- **Leere Ansicht:** ein Satz, der sagt, was man hier tun kann.
- **Warnung und Fehler:** gelber Text direkt bei der Ursache, mit dem nächsten Schritt.
- **Kurze Meldung:** heller Streifen über der Menüleiste, bei Bedarf mit „Rückgängig“.

### Scanner
Das Kamerabild füllt den Bildschirm. Rahmen, Texte und Knöpfe folgen denselben Farben und Formen.

## Do's and Don'ts

### Do:
- **Do:** Neue Ansichten nur aus den Bausteinen oben bauen.
- **Do:** Farben, Größen und Radien als Variablen in `style.css` benutzen.
- **Do:** Jede Ansicht mit langen Namen, vielen Einträgen, ohne Einträge und bei 320 px Breite prüfen.
- **Do:** Kontrast von mindestens 4,5 : 1 für Text einhalten.
- **Do:** Bewegung nur als kurze Rückmeldung (bis 0,3 s) und bei „Bewegung reduzieren“ abschalten.

### Don't:
- **Don't:** Karten in Karten legen.
- **Don't:** Koralle als Warnfarbe benutzen oder Mahlzeiten einfärben.
- **Don't:** zwei Hauptknöpfe in einer Ansicht zeigen.
- **Don't:** Schatten, Verläufe, Glas-Effekte oder Emojis als Symbole einsetzen.
- **Don't:** Text in GROSSBUCHSTABEN oder kleine Zusatzzeilen über Überschriften setzen.
