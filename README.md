# Normen-Atlas

Interaktive Landkarte der Managementnormen: Kapitel, Kontrollen und ihre
Zusammenspiele auf einen Blick – pro Norm eine Landkarte mit Zonen, Knoten und
Verbindungen, dazu Kernaussagen, Umsetzungsempfehlungen, Nachweise, Auditfragen
und KPIs je Kapitel.

**Rechtlicher Hinweis:** Inhalte sind freie Zusammenfassungen, kein offizieller
Normtext. Maßgeblich ist ausschließlich die bei DIN Media (bis 2024 Beuth-Verlag) erworbene Norm.

## Hosting

Die Seite nutzt ausschließlich relative Pfade (`css/`, `js/`, `data/`) und funktioniert daher in jedem Unterordner einer Domain – z. B. `https://example.com/projekte/normen-atlas/`. Der Footer zeigt den Build-Stand, damit jederzeit prüfbar ist, ob der Webspace den aktuellen Stand ausliefern muss.

## Lokale Nutzung

Rein statische Seite (HTML/CSS/Vanilla-JS, kein Build, keine externen Aufrufe).

```bash
python3 -m http.server 8000
# dann im Browser: http://localhost:8000
```

Regressionstest ohne Browser (Fake-DOM-Simulation, prüft Bootstrap, Netz-Progressive-Disclosure, Breadcrumb, statische Routen und Esc-Logik):

```bash
node tests/dom-sim.js
```

Direktes Öffnen der `index.html` per Doppelklick funktioniert in vielen
Browsern; manche Browser blockieren jedoch `fetch` bei `file://`-URLs, daher
wird der kleine lokale Server empfohlen.

Deployment auf GitHub Pages: Push auf `main` löst den Workflow in
`.github/workflows/pages.yml` aus (statischer Upload aus dem Wurzelverzeichnis,
kein Build-Schritt).

## Neue Norm ergänzen

Nur zwei Schritte, keine Codeänderung:

1. JSON-Datei nach `data/normen/<id>.json` legen (z. B. `iso45001.json`).
2. Die ID in `data/normen/manifest.json` eintragen.

Das JSON-Schema je Norm (Kurzfassung):

```json
{
  "id": "iso9001",             // Dateiname ohne .json, gleichzeitig Hash-Präfix
  "name": "ISO 9001",           // Tab-Beschriftung
  "fassung": "2015",            // Fassung als Text
  "farbe": "#1e40af",           // Akzentfarbe der Norm
  "einleitung": "1–2 Sätze",    // Untertitel unter dem Titel
  "kapitel": [{                 // ein Objekt je Klausel/Kontrolle
    "id": "k7-2",               // eindeutige ID, Ziel von Deep-Links (#9001/k7-2)
    "ref": "7.2",               // Kapitelnummer laut Norm (Pflichtfeld)
    "titel": "Kompetenz",
    "zone": "U",                // Zonen-ID aus karte.zonen
    "kernaussage": "...",       // freie Zusammenfassung, 3–6 Sätze
    "anforderungen": ["..."],   // Pflichten als Kurzformeln
    "umsetzung": ["..."],       // 4–8 praktische Maßnahmen
    "nachweise": ["..."],       // Dokumente für den Auditor
    "auditfragen": ["..."],     // 3–5 typische Fragen
    "kpis": ["..."],            // Messgrößen mit Zielwerten
    "fehler": ["..."]           // typische Nichtkonformitäten
  }],
  "karte": {
    "zonen":  [{ "id": "U", "name": "Unterstützung", "farbe": "#…", "fuellung": "#…", "rect": [x, y, breite, hoehe] }],
    "knoten": [{ "id": "kompetenz", "kapitelId": "k7-2", "zone": "U", "x": 255, "y": 460 }],
    "kanten": [{ "von": "wissen", "zu": "kompetenz", "label": "Beschreibung der Verbindung" }],
    "routen": [{ "id": "mitarbeiter", "name": "Mitarbeiter-Reise", "beschreibung": "…", "knoten": ["a", "b"], "paare": [["a", "b"]] }]
  }
}
```

Jeder Knoten verweist über `kapitelId` auf ein Kapitel; Landkarte und Texte
bleiben so immer synchron. Das Beispiel `data/normen/iso14001.json` zeigt eine
minimal gehaltene Beispiel-Norm mit drei Kapiteln als Vorlage.

## Atlas 2.0 – Neues Layout (Vision-Branch)

Die Seite ist inhaltszentriert umgebaut – die Karten bleiben als Explorer-Ansichten erhalten:

- **Sidebar-Navigation** (mobil als Off-Canvas-Menü): Suche, Ansichten und alle 14 Normen sind permanent erreichbar.
- **Übersicht (Start)**: Kategorien (HS-Normen, Kataloge & Praxiskodizes, Leitfäden & Methoden) mit Norm-Kacheln – Klick öffnet die Norm.
- **Norm lesen**: Fachbuch-Ansicht pro Norm mit Inhaltsverzeichnis und Kapitel-Accordions (Kernaussage, Anforderungen, Umsetzung, Nachweise, Auditfragen, KPIs, typische Fehler). Sprung aus jedem Kapitel zurück in die Karte.
- **ISMS-Quest: Vollwertiges Browser-Game (neu)**: **Maus/Touch-Steuerung** via D-Pad-Knöpfe (← ↓ ↑ → + E, 44px Touch-Targets), Raum-Klick-Navigation, Maus-Cursor-Feedback über dem Spielfeld, **Pause** (Button oder Taste P, mit PAUSE-Overlay und stehender Uhr), **Hilfe-Overlay** (Button oder H, mit Steuerung & Regeln), **Vollbild-Modus**, **ESC** schließt Dialog/Hilfe (Standard), **Charakterwahl** Frau/Mann (Designer-Sprites, persists). Tastatur parallel: Pfeile/WASD/E.
- **ISMS-Quest: Designer-Grafiken im Canvas (neu)**: Das Pixelart-Gebaeude deines MS-Designer-Promptes ist jetzt **Hintergrund im Spiel-Canvas** (Etagenband 900×344, Raeume halbtransparent darueber, prozedurale Moebel nur noch Fallback), die Spielfigur ist der **Designer-Charakter als Sprite** (mit Flip bei Richtungswechsel und Wipp-Animation, Pixel-Maennchen als Fallback), Icons (Schild, Schloss, Cloud) aus dem Designer-Sheet in der Phasen-Checkliste. Alle Grafiken unter `spiel-assets/`, per `validate.js` auf Existenz geprueft; Canvas bleibt 0-Build-Vanilla-JS.
- **ISMS-Quest: Aufbau in echten ISMS-Phasen (neu)**: Das Spiel lehrt jetzt die **echte Reihenfolge des ISMS-Aufbaus** als Spiellogik – 5 Phasen nach ISO 27001 (PDCA): 1. Kontext & Fuehrung (4.1–5.2) → 2. Risiken bewerten (6.1.2) → 3. Behandeln & dokumentieren (6.1.3/Annex A) → 4. Betreiben & ueben (8/27031/22301) → 5. Pruefen & zertifizieren (9.1–9.3/19011). Aktionen werden erst freigeschaltet, wenn die vorherige Phase abgeschlossen ist („erst Risikoanalyse, dann Backup-Test"), mit Sperrhinweis auf die noetige Phase. Phasen-Checkliste im Spielfeld + HUD-Anzeige, Phasen-Abschluss gibt Bonus (5.000 €) und Ruf.
- **ISMS-Quest: MadTV-Spielprinzipien Runde 2 (Alt)**: **Termine mit Konventionalstrafe** (wie Live-Sendungen mit Sendetermin): Management-Review alle 6 Tage, Auditor-Vorgespräch alle 10 Tage, Behörden-Anfrage alle 8 Tage – wer sie verpasst, zahlt Strafe (2.000–3.000 €) und verliert Ruf. **Ruf-System (Image)** 0–100: Aktionen/Vorfälle/Termine verbessern ihn, Verpasstes senkt ihn – bei Ruf < 50 wird der Maßnahmen-Markt teurer (Preis-Malus). **Rotierender Markt (Auktions-Prinzip)**: pro Tag sind nur 3 Maßnahmen im Angebot – morgen bietet der Markt Neues. **Highscore-Liste** (Top 5 lokal) mit Score aus Sicherheit×1000 + Budget/10 + Ruf×20.
- **ISMS-Quest: MadTV-Spielprinzipien (Alt)**: **Ökonomie-Schleife** – Budget (50.000 € Start), jede Aktion kostet Geld (GF-Meeting 2.000 €, Notfallübung 8.000 € …), Vorfälle kosten 5.000 € Bereinigung, und die **Einnahmen folgen dem Sicherheits-Level** (wie Quoten → Werbegeld: 260 € je Sicherheits-%/Tag minus Betriebskosten). **Ressourcen-Knappheit**: Maßnahmen-Markt mit 8 kaufbaren Maßnahmen (MFA, Verschlüsselung, SIEM, Redundanz, Awareness, Zutrittskontrolle, AVV-Klauseln, Löschkonzept) mit einmaligen + laufenden Kosten – nicht alles ist gleichzeitig leistbar, priorisieren ist der Lerninhalt. **Verfall**: Sicherheit sinkt 1%/Tag (Entropie), Stillstand ist Rückschritt. **Insolvenz**: Budget < -20.000 € = Vorhang. **Endwertung**: Score aus Sicherheit×1000 + Restbudget.
- **ISMS-Quest Arcade (MadTV-inspiriert, eigene Grafiken) (Alt)**: Tastatursteuerung (Pfeile/WASD laufen, Aufzug hoch/runter, **E = sprechen**), animierte Spielfigur mit Laufanimation, Canvas-Gebäude mit je Raum gezeichneten Möbeln (Serverracks, Schreibtische, Regale, Pflanzen), wippende NPCs, Aufzugkabine mit Fahrt-Animation, Tag/Nacht-Himmel mit wandernder Sonne, kontinuierliche Uhr 8:00–18:00 (Aktionen kosten 2h), Dialog-Fenster mit NPC-Portrait, Schreibmaschinen-Text und Auswahl-Buttons, Klick-Navigation, Eilmeldungs-Ticker, Vorfall-System und Audit-Finale wie gehabt. Steuerung optional alternativ per Raum-Buttons und HTML-Aktionsliste (Barrierefreiheit).
- **Vorlagen komplett (neu)**: Dokumentenlenkung enthält das **komplette Soll-Dokumenteninventar** (42 Dokumente über alle 21 Normen: Politiken je Norm, Richtlinien, Verfahren, Register, Pläne, Nachweise – je mit Typ, Normen-Bezug und Lücktexten), die **SOA kommt mit allen 93 Annex-A-Kontrollen vorfixiert** (Titel aus dem ISO-27002-Katalog des Atlas), Risikoregister mit 3 vorbefüllten Beispielen (Serverausfall, Phishing, Cloud), Rechtsregister mit DSGVO + ArbeitnehmerInnenschutzgesetz, BIA mit 2 Prozessen, Verarbeitungsverzeichnis mit 2 Verarbeitungen, Kompetenzmatrix, Zieleplan, Auditprogramm, Management-Review-Eingaben – alle mit konkreten Beispielen statt leerer Zellen. Word-Richtlinien bekommen je ein Kapitel »Mitgeltende Dokumente« mit Verweisen auf das Soll-Inventar und vertiefte Fachtexte (IMS-Schnittstellen, 31000/31010/27005-Methodik, Ausnahmeprozess, Eskalations-Kriterien).
- **Vorlagen-Inhalte (Alt)**: `data/vorlagen.json` definiert je Dokument die normbasierten Vorgaben – Word-Richtlinien mit formulierten Kapitern (z. B. Leitpolitik: Grundsätze, Ziele, Rollen, Durchsetzung; Notfallhandbuch: Eskalationsstufen, Szenarien, Kommunikation), Excel-Vorlagen mit präzisen Spalten (Risikoregister: E×A-Bewertung, Restrisiko, Akzeptanz durch Leitung; SOA über alle 93 Kontrollen), ausgefüllten Beispielzeilen, Bewertungs-Hinweisen und Normen-Bezug. validate.js prüft die Vorgaben-Struktur.
- **ISMS-Quest im MadTV-Stil (Alt)**: Side-Scroller-Gebäude in Canvas (4 Etagen, Aufzug, animierte Spielfigur) – du läufst durchs Hochhaus, jede Aktion kostet eines von 4 Zeitfenstern pro Tag. Zufällige Vorfaelle (Phishing-Welle, Backup-Alarm, Lieferanten-Vorfall …) erscheinen als Eilmeldung im Laufband-Ticker, senken das Sicherheits-Level und müssen binnen 2 Tagen im betroffenen Raum behoben werden. Nach 30 Tagen (oder per GF-Audit) entscheidet die Zertifizierung: bestanden ab 70% Sicherheits-Level plus Risikoregister & Leitpolitik. Alle Aufgaben folgen der echten Normen-Logik mit Kapitel-Links. Daten: `data/spiel.json`, Modul: `js/spiel.js`.
- **ISMS-Quest (Alt)**: Text-Adventure mit 2D-Gebäudekarte – du spielst die/den Informationssicherheitsbeauftragte:n, läufst durch 7 Räume (GF, IT/Serverraum, Personal, Vertrieb, Einkauf, Archiv, Empfang), sammelst 14 Nachweise und baust so Schritt für Schritt nach echten Norm-Kapiteln ein ISMS auf (Leitpolitik 5.1-5.2 → Szenarien 6.1 → Risikoregister → KPIs 9.1 → Richtlinie A.5.1 → Backup-Test A.8.13 → Notfallübung 22301 8.5 → GF-Review 9.3). Gesperrte Aktionen lehren die echte Normenlogik ("erst Risiko bewerten, dann Backup testen"), Norm-Chips springen direkt in die Kapitel, Fortschritt lokal gespeichert. Daten: `data/spiel.json`, Modul: `js/spiel.js`.
- **Vorlagen-Downloads (neu)**: Jedes der 18 Dokumente hat jetzt einen echten Download-Button – **4 Word-Vorlagen (.docx)** mit vollständiger Kapitelstruktur (Zweck, Anwendungsbereich, Begriffe, Rollen & Verantwortlichkeiten – automatisch aus `rollen.json` passend zu den Normen des Dokuments –, je Inhalt ein Kapitel mit [Lückentext]-Prompts für Regelung/Verantwortlichkeit/Frist/Nachweis, Normen-Bezug, Wirksamkeit & Review, Freigabe-Block) und **14 Excel-Vorlagen (.xlsx)** mit 2 Blättern: "Anleitung" (Zweck, Kapitel/Inhalte, Normen-Bezug, Anpassungs-Lücktexte, passende Rollen) + Arbeitsblatt mit typspezifischen Spalten und Lücktext-Zeilen. Dateien in `vorlagen/`, Generator: `tools/vorlagen.py`, Prüfung durch validate.js.
- **Lesbarkeits-Pass (neu)**: Grössere Basisschrift und Zeilenabstand, grössere Kapitelüberschriften/Kernaussagen/Einleitungen, grössere Klickflächen für Tabs – und in »Norm lesen« neue Buttons »Alle Kapitel öffnen« / »Alle schliessen« statt 100-fachem Klicken.
- **Dokumente (neu)**: Dokumentenliste für den integrierten Betrieb – 17 praktische Dokumente (Richtlinien, Verfahrensanweisungen, Checklisten, Excel-Pläne & Programme, Register & Nachweise) mit Typ-Filter und je Dokument die Normen-Chips mit Kapitel-Verweisen, die es erfüllt (z. B. Risikoregister → ISO 9001 6.1, ISO 27001 6.1.2–6.1.3, ISO 22301 8.2.3 …). Daten: `data/dokumente.json`.
- **Aufbau (neu)**: Geführter Wegweiser in 8 Schritten (Kontext → Umfang/IMS-Handbuch → Politik & Rollen → Risiken & Ziele → Kompetenzen & Dokumentation → Betrieb/Notfall/Kontinuität → Messen & Auditieren → Verbessern) mit abhakbaren Aufgaben, Fortschrittsbalken (lokal gespeichert), Dokument-Chips („Dokumente, die du hier erstellst“) und Norm-Chips („Damit erfüllst du“) pro Schritt. Daten: `data/aufbau.json`.
- **Normen-Welt (neu)**: EINE grosse Karte statt Einzelkarten – 21 Inseln (je Norm: Name, Kapitel-/Zonen-Zahl, Kategorie), alle 44 Verbindungen als Kanten. Klick auf eine Insel = Fokus: sanfter Zoom auf die Insel, nur ihre Verbindungen leuchten mit Labels, der Rest wird gedimmt, und eine Detail-Karte zeigt Kurzbeschreibung, Zonen (lazy geladen) sowie »Norm lesen« / »Gebäude-Karte öffnen«. Hover zeigt Verbindungen flüchtig, ESC-Logik und »Fokus verlassen« bringen zur Übersicht zurück. Die aktive Norm ist gestrichelt umrandet.
- **Seitenleiste (neu)**: Normen nach Kategorie gruppiert (Managementsystem-Normen (HS) 9 · Kataloge & Kodizes 4 · Leitfäden & Methoden 8) mit Zähler und Norm-Filter (z. B. »27001« oder »Risiko«, Umlaut-tolerant); Marke, Suche und Fuss bleiben fix, nur die Listen scrollen – kein Scrollen mehr über die ganze Seite.
- **Vergleichs-Matrix**:, die 6 zertifizierbaren HS-Normen als Spalten – zeigt Gleichtbarkeit auf einen Blick; Zellen verlinken direkt in die Dokument-Ansicht.
- **Deep-Links** mit Kapitel öffnen die Dokument-Ansicht und springen ins Kapitel; Routen-Links öffnen die Karte.
- **Vergleichs-Matrix**: 6 HS-Normen per exaktem Kapitel-Match plus 8 Leitfaden-Normen als thematische Spalten (gestrichelt gekennzeichnet) – alle 14 Spalten frei wählbar (Session-Merken), Zeilen-Highlight, Zellen verlinken die Dokument-Ansicht.
- **Drucken/PDF**: Button in „Norm lesen" – vor dem Druck öffnen sich alle Kapitel automatisch (sauberes Druckbild ohne Sidebar).
- Header zeigt einen Brotkrumen („ISO 9001 (2026) · Normen-Atlas"); Vergleich/KPI/Legende erscheinen nur noch in der Karten-Ansicht; ESC schließt das mobile Menü, Klick außerhalb ebenfalls.

## Live-Version

Die aktuelle Version wird automatisch über GitHub Pages deployed: **https://zreek02.github.io/Norm-Landscape/** – jeder Merge nach `main` aktualisiert die Live-Seite automatisch.

- **Rollen & RACI (neu)**: Einheitliches Rollenmodell über alle Normen – 12 Rollen (Leitung, MS-Beauftragte, Risikoverantwortliche, CISO, Datenschutz, Qualität, Arbeitsschutz, BCM, interne Auditoren, Prozess-/Asset-Owner, Mitarbeitende, Lieferanten) mit Pflichten und Norm-Chips (»Wo es steht«), plus RACI-Matrix mit 11 Schlüsselaktivitäten (je Zeile genau ein Accountable). Daten: `data/rollen.json`, Modul: `js/rollen.js`.
- **Risiko-Tour (neu)**: Geführte Erkundung der Verbindungen – ein Serverausfall wandert als Risiko durch 8 Stationen (ISO 9001 6.1 → 31000 → 31010 → 27001 6.1 → 27002 8.13 → 27031 → 22301 8.2 → 19011). Pro Station: Story-Text, Merkzeile, Norm-Chip und Kapitel-Link; Fortschritt lokal gespeichert. Daten: `data/tour.json`, Modul: `js/tour.js` (im Tab „Vergleichen & Verbinden“).
- **Lernen (neu)**: Einstieg ohne Vorwissen in 5 Grundlagen-Kapiteln (Was ist ein Managementsystem?, PDCA, Harmonized Structure, Risikodenke, Zertifizierbar vs. Leitfaden) mit PDCA-Kreisgrafik, dazu 15 Glossar-Begriffe, Lernkarten je Norm (Kapitel zuordnen, Fortschritt lokal gespeichert) und Quiz je Norm (Auditfragen den Kapiteln zuordnen, Bestwert lokal gespeichert). Daten: `data/lernen.json`, Modul: `js/lernen.js`.

## Performance: Lazy-Loading

Die 21 Norm-JSONs (zusammen ~600 KB) werden **nicht mehr beim Start geladen**:
- `data/normen/manifest.json` enthält leichte Metadaten je Norm (Name, Fassung, Farbe, Kategorie, Kurzbeschreibung, Kapitel-/Zonen-Zähler) – Startseite, Norm-Tabs, Dokument-/Baustein-Chips und das Norm-Netz laufen allein damit.
- Voll-JSONs lädt der Atlas einzeln bei Bedarf (`App.ladeNorm`/`App.mitNorm`), gecacht in `App.normen`.
- Datenintensive Ansichten (Matrix, Cluster, Suche, Palette, Zusammenschau) laden fehlende Normen automatisch nach (`App.mitAllen`) – mit Toast-Hinweis.
- Der Arbeitsbereich ist mindesten bildschirmhoch, damit der Footer beim ersten Rendern nicht springt (CLS ~0). Lighthouse CI prüft Performance/SEO/Accessibility als Gate.

## Qualität & Entwicklung

Vor jedem Merge laufen drei automatische Qualitäts-Gates (lokal identisch via `npm run check`):

1. **Lint** (`npm run lint`, ESLint): Syntax-Fehler, ungenutzte Variablen, undefinierte Globals.
2. **Daten-Validierung** (`npm run validate`, `tools/validate.js`): prüft alle Norm-Dateien gegen die Pflichtfelder und die Referenz-Integrität (Kapitel-IDs eindeutig, Knoten zeigen auf existierende Kapitel und Zonen, Kanten/Routen nur auf existierende Knoten, Netz-Kanten nur auf gelistete Normen, Hex-Farben, Mindestbefüllung).
3. **Tests** (`npm test`): DOM-Simulations-Regressionstest (`tests/dom-sim.js`, Bootstrapping, Ansichten, Routen, Deep-Links) und Unit-Tests (`tests/unit.js`, node:test) für die Validierungs-Logik.

CI: `.github/workflows/test.yml` führt alle drei Checks bei jedem Push/PR auf `main` aus. Inhalte der Norm-Dateien sind freie Zusammenfassungen – Änderungen an den Daten bitte immer mit `npm run validate` prüfen.

## Architektur der Ansichten

- `js/map.js` – Gebäude-Karte (SVG-Grundriss mit Flügeln, Räumen, Korridorwegen, Routen-Laufweg)
- `js/cluster.js` – Cluster-Karte (Canvas-Engine: Kamera, Pan/Zoom, semantischer Zoom, Hit-Testing, Tooltips)
- `js/app.js` – Orchestrator: Ansichtswechsel, Norm-Tabs, Routen/Ebenen/Baum-Rendering, Suche, Init
- `js/state.js` – zentraler Zustand (App-Objekt), Session-/Lesezeichen-Persistenz, Toast
- `js/data.js` – Datenzugriff: Manifest laden, Norm/Kapitel/Route finden
- `js/router.js` – Hash-Routing (Deep-Links `#norm/kapitel`, `#norm/route/x`)
- `js/netz.js` – Norm-Netz (Kacheln + farbcodierte Verbindungen)
- `js/bausteine.js` – Grundbausteine-Ansicht
- `js/schnitt.js` – Zusammenschau-Ansicht (normenübergreifende Themen)
- `js/detail.js` – Detailpanel mit Accordions

## Deep-Links

- `#9001/kapitel-7-2` – Kapitel 7.2 der ISO 9001 (ID des Kapitels)
- `#27001/route/mitarbeiter` – Route „Mitarbeiter-Reise“ der ISO 27001
- Der Zurück-Button des Browsers funktioniert (History-API).
- Der Button „Link kopieren“ im Detailpanel kopiert den Deep-Link des aktuellen Kapitels.

## Bedienung & UI

- **Gebäude-Karte statt abstrakter Landschaft**: Jede Norm wird als Gebäude der „Firma“ dargestellt – Zonen sind beschriftete Flügel (Leitung, Planung, Betrieb …), Kapitel sind Räume mit Tür zum Korridor. Verbindungen laufen als Wege durch die Korridore von Raum A nach Raum B; Routen werden zum animierten Laufweg mit wanderndem Punkt. Klick auf einen Raum öffnet die Infos im Seitenpanel.

- **Pan & Zoom ohne Buttons**: Karte mit der Maus oder einem Finger ziehen, mit dem Mausrad, Doppeltklick (Shift+Doppeltklick verkleinert) oder Zwei-Finger-Pinch zoomen, Pfeiltasten navigieren.
- **Hover-Vorschau**: Maus über einen Knoten zeigt sofort dessen Verbindungen und Kantentexte, ohne Klick.
- **Routen (statisch)**: Route wählen – der Laufweg wird als ruhiger, klarer Pfad hervorgehoben, die Schritte stehen klickbar im Detailpanel. Kein Autoplay, keine Animation.
- **KPI-Schicht**: Button „KPIs einblenden“ setzt Badges auf alle Knoten mit Messgrößen.
- **Suche**: Taste `/` springt ins Suchfeld, `Escape` schließt die Treffer; Suche filtert über Titel, Kernaussage, KPIs und Auditfragen aller Normen.
- **Einheitliches Farb-Schema**: UI-Akzent ist normübergreifend Indigo (#4f46e5); Flügel/Zonen folgen einer festen Bedeutungs-Palette (Leitung, Planung, Unterstützung, Betrieb, Bewertung, Verbesserung, Physisch, Technologie …) in allen Ansichten inklusive Kapitelbaum.
- **Cluster-Karte**: Räumliche Dokument-Karte auf HTML5-Canvas – Kapitel liegen als Punkte in Zonen-Clustern (datengetrieben statt fixer Koordinaten). **Semantischer Zoom**: weiter heraus = nur farbige Cluster mit Zonennamen, mittlere Ebene = Kapitelnummern, nah heran = Titel und Kernaussage-Schnipsel. Kamera frei zieh- und zoombar (Maus, Mausrad, Doppeltklick, Touch/Pinch), Hover zeigt Nachbarn samt Kantentext im Tooltip, Klick öffnet das Detailpanel, die Suche dimmt Nicht-Treffer live. Keine externe Library nötig – Engine ist Vanilla JavaScript (js/cluster.js).
- **Norm-Netz**: Der dritte Tab zeigt alle Normen als Kacheln mit farbcodierten Verbindungen (Art der Beziehung, z. B. „27701 erweitert das ISMS um Datenschutz“); Klick öffnet die jeweilige Landkarte. Daten: `data/normen/verbindungen.json`.
- **Grundbausteine**: Der vierte Tab erklärt die gemeinsame Basis aller HS-Normen: 8 Bausteine (Kontext, Anwendungsbereich, Führung, Planung/Risiko, Unterstützung, Betrieb & Notfall, Bewertung, Verbesserung) mit „Was zu tun ist“, dem empfohlenen integrierten Dokument (z. B. ein Risikoregister für alle Normen) und Norm-Chips je Baustein, die direkt in die jeweilige Landkarte springen. Daten: `data/bausteine.json`.
- **Farbcodierte Verbindungen in den Landkarten**: Kantentypen (Risiko & Chancen, Ziele & Messung, Nachweise & Prüfungen, Schutz & Zugriff, Verbesserung & Menschen, Anforderungen & Verträge, Prozessfluss) haben feste Farben; die Legende unter der Werkzeugleiste erklärt sie.
- **Interaktiver Route-Stepper**: Beim Wählen einer Route erscheint eine schwebende Leiste mit ◀ Vor / ▶ Zurück / Pause / Abspielen / ✕ Beenden und Schrittanzeige („Schritt 2 / 7: 6.1 Risiken…“) – Lernen im eigenen Tempo statt passiver Animation.
- **HLS-Normenvergleich**: Auswahl „Vergleich mit …“ in der Werkzeugleiste markiert in Gebäude- und Cluster-Karte gemeinsame High-Level-Structure-Klauseln (grüner Rand) und normspezifische Klauseln (bernstein, gestrichelt), z. B. ISO 9001 vs. ISO 27001.
- **Zoomen & Scrollen (Zoom-Pass 2026)**: Mausrad zoomt auf den Punkt unter dem Cursor (kein Springgen mehr zum Zentrum), Plus/Minus-Buttons und Tasten +/- in der Karte, Minimap-Klick verschiebt den Ausschnitt, Overscroll-Kontainment verhindert Scroll-Verlust an Kartenrändern.
- **Breadcrumb & Esc**: Das Detailpanel zeigt oben einen Breadcrumb (Normen-Atlas › Norm › Zone › Kapitel) mit Sprüngen zurück; die Esc-Taste beendet die laufende Route oder schließt die Kapitel-Detailansicht.
- **Lesbarkeit auf der Karte**: Semantischer Zoom blendet Raumtitel erst im Nahbereich ein; Kantentexte haben breite unsichtbare Trefferflächen (leichtes Hover-Highlight auch dünner Linien); im KPI-Modus dimmen Hintergrundlinien; Norm-Ziffern und KPIs stehen in tabellarischen Ziffern (kein Springen der Spalten).
- **Kollabierbarer Kapitelbaum**: Zonen im Kapitelbaum sind ein-/ausklappbar; die Zone des aktiven Kapitels öffnet automatisch.
- **Ebenen-Filter für Normen mit Annex A**: Bei ISO 27001 schaltet eine Chip-Leiste zwischen *Gesamt*, *Managementsystem (HS 4–10)* und *Annex A (Maßnahmen)* um – ausgeblendete Räume verschwinden samt ihrer Kanten und Labels, Querverweise bleiben damit überschaubar. Standardmäßig gedimmt sind ohnehin nur Kanten zum aktiven Knoten.
- **Kamera folgt der Route**: Beim Abspielen (und bei Vor/Zurück-Schritten) fliegt die Kamera weich zum aktiven Raum; beim Beenden der Route (✕ oder Esc) kehrt sie in die Ausgangsansicht zurück.
- **Deep-Link mit Fokus**: Ein Einstieg über `#iso27001/kapitel-x` öffnet nicht nur das Detail, sondern zentriert die Karte sanft auf das Kapitel.
- **Vollständiger Reset**: „Ansicht zurücksetzen“ stellt Kamera, Ebenen-Filter, Suche, Vergleich und Auswahl in den Ausgangszustand.

- **ISO 31000 (Risikomanagement)**: Leitlinien-Norm (nicht zertifizierbar) mit 13 Kapiteln – Grundsätze (Kap. 4), Rahmenwerk (5.1–5.6) und Risikoprozess (6.2–6.7). 4 Zonen, 16 Kanten, 2 Routen (Risikoprozess-Reise, Rahmenwerk-Reise). Liefert die Risikologik für die 6.1-Bewertungen aller HLS-Normen.
- **ISO 22301 (Business Continuity)**: Betriebskontinuitäts-Managementsystem nach Harmonized Structure mit 25 Kapiteln (4.1–10.3), inkl. BIA & Risikobewertung (8.2), BC-Strategien (8.3), Pläne & Verfahren (8.4), Übungsprogramm (8.5). 6 Zonen, 24 Kanten, 3 Routen (u. a. Notfall-Reise).
- **ISO 27002:2022 (Maßnahmenkatalog)**: **alle 93 Kontrollen einzeln** (5.1–5.37 organisatorisch, 6.1–6.8 Menschen, 7.1–7.14 physisch, 8.1–8.34 technologisch) – je Kontrolle Kernaussage, Anforderungen, Umsetzung, Nachweise, Auditfragen, KPIs und typische Fehler; plus ein Kapitel zur Katalog-Nutzung (Attribute, Themen-Richtlinien, SoA). Karte auf Themenebene (14 Knoten), 2 Routen.
- **ISO 27004:2009 (ISM-Messung)**: Leitfaden zum Messmodell für 9.1 der 27001 – Basismessgrößen, Indikatoren, Entscheidungskriterien, Messprogramm. 6 Kapitel, 3 Zonen, 7 Kanten, 1 Route.
- **ISO 27017:2015 (Cloud-Sicherheit)**: Praxiskodex, der die 27002 um Cloud-Kontrollen ergänzt (Rollenverteilung CSP/Kunde, Mandantentrennung, Provider-Zugriffe, Exit). 6 Kapitel, 4 Zonen, 7 Kanten, 1 Route.
- **ISO 27018:2014 (Cloud-Datenschutz)**: Praxiskodex für PII in öffentlichen Clouds – Weisung, Einwilligung, Transparenz, Subunternehmer, Meldefristen. 6 Kapitel, 4 Zonen, 6 Kanten, 1 Route.
- **ISO 27031:2011 (ICT-Kontinuität)**: Leitlinien zur ICT-Bereitschaft für Betriebskontinuität (IRBC) – kritische Services, RTO/RPO-Lücken, Strategien, Runbooks, Übungen. 8 Kapitel, 4 Zonen, 9 Kanten, 1 Route.
- **ISO 27032:2012 (Cybersecurity)**: Leitlinien für Sicherheit im Cyberspace – Stakeholder, Bedrohungen, Risikobewertung, Kontrollen, Informationsaustausch & Koordination. 7 Kapitel, 5 Zonen, 9 Kanten, 1 Route.
- **ISO 55001:2025 (Asset-Management)**: Anlagen-Wert über den Lebenszyklus steuern – SAMP & AMP, Rollen-Modell (Eigentümer/Manager/Betreiber), Portfolio-Entscheidungen, Instandhaltung. 24 Kapitel.
- **ISO 42001:2023 (KI-Managementsystem)**: Verantwortungsvolle KI – AIMS mit Folgenabschätzung, KI-Lebenszyklus, menschlicher Aufsicht und Annex-A-Kontrollen (thematisch zusammengefasst, u. a. KI-Sicherheit als Brücke zur 27001). 30 Kapitel.
- **ISO 37001:2016 (Anti-Bestechung)**: Bestechungsrisiko-Analyse, Due Diligence, Finanz-/Nicht-Finanz-Kontrollen, Whistleblowing, unabhängige Compliance-Funktion. 31 Kapitel.
- **ISO 19011:2011 (Audit-Leitfaden)**: Prinzipien, Auditprogramm-Management, Audit-Ablauf (Initiierung bis Nachverfolgung), Auditor-Kompetenz – die Methodik hinter 9.2 aller HS-Normen. 9 Kapitel.
- **ISO 27005:2013 (IS-Risikomanagement)**: Risikomethodik zur 27001 – Kriterien, Identifikation, Analyse, Behandlung, Akzeptanz, Überwachung. 9 Kapitel.
- **ISO 26000:2010 (Gesellschaftliche Verantwortung)**: 7 Prinzipien, 7 Kernthemen (Governance, Menschenrechte, Arbeit, Umwelt, faire Geschäftspraktiken, Konsumenten, Gemeinschaft), Integration. 11 Kapitel.
- **ISO 22320:2019 (Notfall-/Krisenmanagement)**: Ereignisreaktion mit Führungsstruktur, Informationsmanagement, Kooperation und Kommunikation – die operative Ergänzung zur 22301. 8 Kapitel.
- **ISO 31010:2010 (Risikobeurteilungsverfahren)**: Techniken-Katalog zur ISO 31000 – Kreativ-/Szenario-Verfahren, FMEA/FTA/Bow-Tie, quantitative Verfahren, BIA, Risikomatrix/ALARP. 7 Kapitel, 3 Zonen, 8 Kanten, 1 Route.
- **ISO 9001 auf Fassung 2026**: Umstellung auf die EN ISO 9001:2026 (ersetzt 2015 inkl. A1:2024) – Klimaänderung als feste Anforderung in 4.1/4.2, nachhaltige Entwicklung und Digitalisierung in der Einleitung.
- **ISO 14001 vollständig**: Umweltmanagementsystem nach Harmonized Structure mit 22 Kapiteln (4.1–10.3), Zonen (Leitung & Kontext, Umweltaspekte & Planung, Unterstützung, Betrieb, Bewertung, Verbesserung), 22 Kanten und 3 Routen (u. a. PDCA-Reise). Die Kapitel-IDs der alten 3-Kapitel-Version sind unverändert – bestehende Deep-links funktionieren weiter.
- **Deep-Link-Konvention**: Kapitel-IDs (`kapitel-6-1` usw.) bleiben bei Inhaltsänderungen stabil; nur bei inhaltlichen Umbauten einer Norm können sich Hashes ändern – Titel und Refs dürfen sich ändern, IDs nicht.
- **Robuste Fehlerbehandlung**: Lade- und Fehlermeldungen erscheinen als Toast im Layout statt als blockierendes `alert()`; im Norm-Netz gilt auf Touch-Geräten wie in der Gebäude-Karte die Zwei-Stufen-Tipp-Logik (erster Tipp fokussiert Beziehungen, zweiter öffnet).

- **Design-Pass**: Blueprint-Raster hinter der Karte, Flügel mit Farbstreifen und farbigem Zonentitel statt Vollflächen-Balken, Toolbar in zwei Rängen (Routen/Ebenen links, Ansichts-Einstellungen rechts mit Trennlinie), einklappbare Legende, Kanten im Norm-Netz als Farbverläufe von Normfarbe zu Normfarbe, nach Norm gruppierte Suchtreffer, kompakter Detailkopf (Breadcrumb statt Doppelzeile) und dunkler UI-Werkzeugton – das Norm-Indigo bleibt exklusiv für die Norm-Identität.

- **Mobile-Pass (<= 700px)**: Norm-Tabs und Ansicht-Tabs als horizontale Scrollleisten statt Umbruch-Blöcken, Route-/Ebenen-Chips scrollbar, Ansichts-Einstellungen als eigene Zeile, Touch-Ziele mit 44 px Mindesthöhe, kompakte Karte (52 vh) – und nach dem Tippen auf einen Raum scrollt die Seite automatisch zum Detailpanel (respektiert `prefers-reduced-motion`).

- **DOSIS-Theme (css/dosis.css)**: Override-Theme in der DOSIS-Consulting-Farbe (Gruen): Kopfleiste in Tuerkis (#00dbc3) mit oranger Markenlinie, aktive Elemente in Orange (#fc9300), Struktur in Teal (#009595), schwarze Schrift auf Tuerkis. Wer das urspruengliche Indigo-Design zurueck will, entfernt einfach den `dosis.css`-Link in der index.html.

- **Zusammenschau**: Themen, die in mehreren Normen vorkommen (Risikomanagement, Ziele & Planung, Kompetenz & Bewusstsein, Dokumentierte Information, Interne Audits, Managementbewertung, Verbesserung …), pro Thema mit allen passenden Kapiteln je Norm – inklusive Anzahl (z. B. „5 Normen · 9 Kapitel“). Ein Klick auf ein Kapitel öffnet die Gebäude-Karte der jeweiligen Norm, wählt das Kapitel aus und fliegt die Kamera dorthin.
- **KPI-Modus sinnvoll**: Das Badge am Raum zeigt jetzt die Anzahl der KPIs (z. B. „2“) statt eines statischen Texts; der Maus-Über-Hover über dem Raum listet die konkreten Kennzahlen.

- **Norm-Netz mit Progressive Disclosure**: Standardmäßig ruhiges Bild – erst beim Überfahren (oder Fokussieren) einer Norm-Kachel werden deren Beziehungen scharf gestellt und beschriftet, alle anderen Linien dimmen.

- **Touch-Zwei-Stufen**: Auf Touchgeräten (pointer: coarse) hebt der erste Tipp auf einen Raum/Punkt dessen Verbindungen hervor (mit Hinweis), der zweite Tipp öffnet die Details – kein „Hover-Stein des Anstoßes“ mehr auf Tablets.
- **Suche mit Kamera-Fokus**: Tippen in der Suche dimmt Nicht-Treffer auf allen Karten und die Cluster-Karte fliegt weich zum besten Treffer (fly-to mit Zoom).
- **Karte in alle Richtungen**: Maus ziehen, ein Finger wischen (Touch), Pfeiltasten; Zoom per Mausrad, Zwei-Finger-Pinch oder Doppeltipp – ganz ohne Zoom-Buttons („Ansicht zurücksetzen“ in der Werkzeugleiste stellt Kamera und Zoom wieder her).
- **Sticky-Detailpanel**: Das Detailpanel scrollt unabhängig und bleibt beim Kartennavigieren sichtbar; auf Mobile stapelt es unter der Karte.
- Bedienung vollständig per Tastatur (Tabs, Knoten mit Tab/Enter, sichtbare Fokusränder).
- **Detailpanel nach Wichtigkeit**: Kernaussage, Anforderungen und Zusammenspiele stehen immer oben und offen; Empfehlungen, Nachweise, Auditfragen, KPIs und typische Fehler klappen über „Empfehlungen, Nachweise & Co.“ erst auf Klick auf (beim Drucken öffnen sie sich automatisch).

## Status (Abnahme)

Alle Abnahmekriterien erfüllt:

- [x] Normwechsel ohne Reload, Ansicht (Karte/Baum) bleibt erhalten
- [x] Deep-Link `#27001/kapitel-a-5-15` öffnet Access Management mit hervorgehobenen Verbindungen
- [x] Neue Norm nur per JSON + Manifesteintrag (Beispiel `iso14001.json` dokumentiert)
- [x] Keine externen Netzwerkaufrufe, offlinefähig
- [x] Mobile: Karte skaliert, Panel stapelt, Knoten daumengerecht
- [x] Suche liefert für „Wirksamkeit“ Treffer in beiden Normen
- [x] Screenshot der ISO-9001-Landkarte unter `docs/screenshot-normenatlas.png`

## Lizenz

MIT, siehe [LICENSE](LICENSE).

## UX-Pass 2026 (State of the Art)

- **Design-Tokens**: Semantische CSS-Variablen (`--farbe-oberflaeche`, `--schatten-1/2/3`, 4er-Spacing-Skala), sanfte 8-px-Radien statt 0-px-Kanten, weiche Schichten statt Linienlastigkeit, Inter/system-ui-Schrift mit tabellarischen Ziffern fuer Kapitelnummern.
- **Command-Palette (Strg/Cmd+K)**: Button "Schnellzugriff" im Kopf; durchsucht Normen, Kapitel der aktiven Norm, Routen, Ansichten, Aktionen und gemerkte Kapitel; Bedienung per Pfeiltasten/Enter/Esc (js/palette.js).
- **Zurueck-Navigation**: Kapitel-/Normwahl schreibt echte History-Einträge (pushState) – der Browser-Zurueck-Button funktioniert erwartbar; waehrend einer laufenden Route wird nur ersetzt, um History-Spam zu vermeiden.
- **Minimap & Zoom-Anzeige**: Overlay unten rechts in der Gebaeude-Karte mit Zoom-Prozent-Badge und Minimap (Zonen-Umriss + sichtbarer Ausschnitt); Klick auf die Minimap verschiebt die Kamera dorthin.
- **Sitzungs-Persistenz**: Aktive Norm, Ansicht, KPI-Schalter, Ebenen-Filter, Vergleich und Karten-Zoom (je Norm) ueberleben ein Seiten-Neuladen (sessionStorage, ohne Speicher-Abort bei file://).
- **Lesezeichen**: Kapitel lassen sich per "Merken"-Button im Detailkopf merken (localStorage); die Merkliste erscheint im leeren Detailpanel und in der Command-Palette.
- **PWA**: manifest.webmanifest + SVG-Icon + Service Worker (sw.js) – installierbar und offline nutzbar; Registrierung nur auf https/localhost.
- **prefers-reduced-motion in JS**: Kamera-Fluege und Zoom snapsen direkt (Routen sind ohnehin statisch).
- **Inline-SVG-Icons**, theme-color-Meta in DOSIS-Tuerkis, **View Transitions API** fuer weiche Kapitelwechsel, **100dvh-Units** statt vh fuer mobile Viewport-Hoehen.
- **Lighthouse CI** (.github/workflows/lighthouse.yml + lighthouserc.json): Budgets Performance >= 0.8, Accessibility/Best-Practices/SEO >= 0.9 bei jedem Push/PR.

## DOSIS-Branding (css/dosis.css + img/)

- **Logo**: `img/logo-dosis.svg` (orange Kapsel auf Tuerkis, auch Favicon/PWA-Icon) und `img/wortmarke-dosis.svg` (Marke + Wortlaut) – im Kopf und Footer der Seite eingebunden.
- **Farb-System (aus dem original DOSIS-Banner gemessen)**: Tuerkis #00dbc3 (Kopf/Flaechen), Orange #fc9300 (Marke, aktive Buttons/Chips, Detail-Akzente), Teal #009595/#006458 (Kontrast, Links, Fokus), schwarze Schrift auf Tuerkis; `--norm-farbe` wird nicht mehr per JS auf Indigo ueberschrieben – die Theme-Datei entscheidet (style.css = Indigo-Basis, dosis.css = DOSIS-Markenfarben).

## Zoom-Pass 2026 (Developer-Techniken)

- **Zoom auf den Cursor**: `wheel`/Doppelklick halten den Punkt unter dem Zeiger ruhig (wie Google Maps) statt zum Zentrum zu zoomen; Plus/Minus-Buttons im Karten-Overlay und Tasten +/-.
- **Statische Routen**: animierter Geher, Puls-Laufweg, Route-Leiste und Autoplay entfernt; der Laufweg ist ein ruhiger Pfad, die Schritteliste steht klickbar im Detailpanel.
- **View Transitions API**: Kapitelwechsel im Detailpanel weichen ueber (Progressive Enhancement, aeltere Browser springen direkt um).
- **Moderne CSS-Techniken**: `100dvh`, `overscroll-behavior: contain`, `color-mix()`, `@supports`, Container-taugliche Design-Tokens.
- **Service-Worker-Cache** auf v2 gestossen (Asset-Aenderungen).
