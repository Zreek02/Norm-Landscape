#!/usr/bin/env node
"use strict";

/* Validiert alle Daten-Dateien des Normen-Atlas:
   - manifest.json: jede gelistete Norm existiert
   - Norm-JSON: Pflichtfelder, eindeutige IDs, Zone/Kapitel/Knoten/Kanten/Routen konsistent
   - verbindungen.json: nur bekannte Norm-IDs, gueltige Farbe
   - bausteine.json: nur bekannte Norm-IDs
   - aufbau.json: Pflichtfelder je Schritt, dokumente-IDs existieren, nur bekannte Norm-IDs
   Läuft als CLI (node tools/validate.js) und als Modul (tests/unit.js). */

var fs = require("fs");
var path = require("path");

var ROOT = path.join(__dirname, "..");

var FARBE_RE = /^#[0-9a-fA-F]{6}$/;

function leseJSON(rel) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8"));
}

function pruefeNorm(norm, fehler, quelle) {
  function f(msg) { fehler.push(quelle + ": " + msg); }
  ["id", "name", "fassung", "farbe", "einleitung", "kapitel", "karte"].forEach(function (k) {
    if (norm[k] === undefined || norm[k] === null) f("Pflichtfeld fehlt: " + k);
  });
  if (norm.farbe && !FARBE_RE.test(norm.farbe)) f("farbe kein Hex-Format: " + norm.farbe);
  if (!Array.isArray(norm.kapitel) || norm.kapitel.length < 3) f("weniger als 3 Kapitel");

  var kapIds = {};
  (norm.kapitel || []).forEach(function (k, i) {
    var wo = "kapitel[" + i + "]";
    ["id", "ref", "titel", "zone", "kernaussage"].forEach(function (p) {
      if (!k[p]) f(wo + " Pflichtfeld fehlt: " + p);
    });
    ["anforderungen", "umsetzung", "nachweise", "auditfragen", "kpis", "fehler"].forEach(function (p) {
      if (!Array.isArray(k[p]) || k[p].length === 0) f(wo + " (" + k.ref + ") leeres Array: " + p);
    });
    if (kapIds[k.id]) f("doppelte Kapitel-ID: " + k.id);
    kapIds[k.id] = true;
  });

  var karte = norm.karte || {};
  ["zonen", "knoten", "kanten", "routen"].forEach(function (p) {
    if (!Array.isArray(karte[p])) f("karte." + p + " fehlt oder ist kein Array");
  });

  var zonen = {};
  (karte.zonen || []).forEach(function (z) {
    if (!z.id || !z.name) f("Zone ohne id/name: " + JSON.stringify(z).slice(0, 60));
    if (!Array.isArray(z.rect) || z.rect.length !== 4) f("Zone " + z.id + ": rect braucht [x, y, b, h]");
    if (z.farbe && !FARBE_RE.test(z.farbe)) f("Zone " + z.id + ": farbe kein Hex-Format");
    zonen[z.id] = true;
  });

  var knotenIds = {};
  (karte.knoten || []).forEach(function (n) {
    if (!n.id) f("Knoten ohne id");
    if (knotenIds[n.id]) f("doppelter Knoten: " + n.id);
    knotenIds[n.id] = true;
    if (!kapIds[n.kapitelId]) f("Knoten " + n.id + " verweist auf unbekanntes Kapitel: " + n.kapitelId);
    if (!zonen[n.zone]) f("Knoten " + n.id + " verweist auf unbekannte Zone: " + n.zone);
  });

  (karte.kanten || []).forEach(function (e, i) {
    if (!knotenIds[e.von]) f("kante[" + i + "].von unbekannt: " + e.von);
    if (!knotenIds[e.zu]) f("kante[" + i + "].zu unbekannt: " + e.zu);
    if (!e.label) f("kante[" + i + "] ohne label");
  });

  (karte.routen || []).forEach(function (r) {
    ["id", "name", "beschreibung", "knoten", "paare"].forEach(function (p) {
      if (!r[p]) f("Route ohne " + p + ": " + (r.id || "?"));
    });
    (r.knoten || []).forEach(function (k) {
      if (!knotenIds[k]) f("Route " + r.id + ": unbekannter Knoten " + k);
    });
    (r.paare || []).forEach(function (p) {
      if (!Array.isArray(p) || p.length !== 2) f("Route " + r.id + ": Paar ohne 2 Einträge");
      else p.forEach(function (k) { if (!knotenIds[k]) f("Route " + r.id + ": Paar-Knoten unbekannt " + k); });
    });
  });
}

function pruefeAlles() {
  var fehler = [];
  var manifest = leseJSON("data/normen/manifest.json");
  var eintraege = manifest.normen || [];
  if (!eintraege.length) fehler.push("manifest.json: keine Normen gelistet");

  var KATEGORIEN = { hs: true, katalog: true, leitfaden: true };
  var normen = {};
  var manifestIds = {};
  eintraege.forEach(function (m, i) {
    ["id", "name", "fassung", "farbe", "kategorie", "kurz"].forEach(function (p) {
      if (!m[p]) fehler.push("manifest.json eintraege[" + i + "] Pflichtfeld fehlt: " + p);
    });
    if (m.farbe && !FARBE_RE.test(m.farbe)) fehler.push("manifest.json " + m.id + ": farbe kein Hex-Format: " + m.farbe);
    if (m.kategorie && !KATEGORIEN[m.kategorie]) fehler.push("manifest.json " + m.id + ": unbekannte kategorie " + m.kategorie);
    if (manifestIds[m.id]) fehler.push("manifest.json: doppelte Norm-ID: " + m.id);
    manifestIds[m.id] = true;
    var id = m.id;
    var quelle = "data/normen/" + id + ".json";
    if (!fs.existsSync(path.join(ROOT, quelle))) {
      fehler.push("manifest listet fehlende Datei: " + quelle);
      return;
    }
    var norm = leseJSON(quelle);
    if (norm.id !== id) fehler.push(quelle + ': id "' + norm.id + '" != Dateiname "' + id + '"');
    if (m.kapitel !== undefined && m.kapitel !== norm.kapitel.length) {
      fehler.push("manifest.json " + id + ": kapitel-Zaehler " + m.kapitel + " != " + norm.kapitel.length);
    }
    normen[id] = norm;
    pruefeNorm(norm, fehler, quelle);
  });

  if (fs.existsSync(path.join(ROOT, "data/normen/verbindungen.json"))) {
    var v = leseJSON("data/normen/verbindungen.json");
    (v.kanten || []).forEach(function (e, i) {
      if (!normen[e.von]) fehler.push("verbindungen.json kante[" + i + "].von unbekannt: " + e.von);
      if (!normen[e.zu]) fehler.push("verbindungen.json kante[" + i + "].zu unbekannt: " + e.zu);
      if (e.von === e.zu) fehler.push("verbindungen.json kante[" + i + "]: Selbstbezug " + e.von);
      if (!e.label) fehler.push("verbindungen.json kante[" + i + "] ohne label");
    });
  }

  var dokIds = {};
  var vorlagenSpec = fs.existsSync(path.join(ROOT, "data/vorlagen.json"))
    ? leseJSON("data/vorlagen.json").dokumente : {};
  if (fs.existsSync(path.join(ROOT, "data/dokumente.json"))) {
    var dok = leseJSON("data/dokumente.json");
    (dok.dokumente || []).forEach(function (d, i) {
      ["id", "typ", "name", "beschreibung", "inhalte", "normRefs"].forEach(function (p) {
        if (!d[p]) fehler.push("dokumente.json [" + i + "] Pflichtfeld fehlt: " + p);
      });
      if (!dok.typen || !dok.typen.some(function (t) { return t.id === d.typ; })) {
        fehler.push("dokumente.json " + d.id + ": unbekannter Typ " + d.typ);
      }
      Object.keys(d.normRefs || {}).forEach(function (id) {
        if (!normen[id]) fehler.push("dokumente.json " + d.id + ": unbekannte Norm " + id);
      });
      dokIds[d.id] = true;
      var istWord = d.typ === "richtlinie" || d.typ === "verfahren";
      var datei = "vorlagen/" + d.id + (istWord ? ".docx" : ".xlsx");
      if (!fs.existsSync(path.join(ROOT, datei))) {
        fehler.push("dokumente.json " + d.id + ": Vorlage-Datei fehlt: " + datei);
      }
      var spec = vorlagenSpec[d.id];
      if (!spec) fehler.push("vorlagen.json: fehlender Eintrag fuer " + d.id);
      else if (istWord) {
        if (!Array.isArray(spec.kapitel) || spec.kapitel.length < 3) fehler.push("vorlagen.json " + d.id + ": weniger als 3 Kapitel");
        (spec.kapitel || []).forEach(function (k, i) {
          if (!k.titel || !Array.isArray(k.text) || k.text.length < 1) {
            fehler.push("vorlagen.json " + d.id + " kapitel[" + i + "]: titel/text fehlt");
          }
        });
      } else {
        if (!Array.isArray(spec.spalten) || spec.spalten.length < 5) fehler.push("vorlagen.json " + d.id + ": weniger als 5 Spalten");
        if (Array.isArray(spec.beispiel) && spec.beispiel.length !== spec.spalten.length) {
          fehler.push("vorlagen.json " + d.id + ": Beispielzeile passt nicht zur Spaltenzahl");
        }
        (spec.zeilen || []).forEach(function (z, i) {
          if (!Array.isArray(z) || z.length !== spec.spalten.length) {
            fehler.push("vorlagen.json " + d.id + ": Prefill-Zeile " + i + " passt nicht zur Spaltenzahl");
          }
        });
        if (d.id === "dokumentenregister" && (spec.zeilen || []).length < 40) {
          fehler.push("vorlagen.json: Dokumentenlenkung sollte das Soll-Inventar (>= 40 Dokumente) enthalten");
        }
        if (!Array.isArray(spec.hinweise) || spec.hinweise.length < 2) fehler.push("vorlagen.json " + d.id + ": weniger als 2 Hinweise");
      }
    });
  }

  if (fs.existsSync(path.join(ROOT, "data/spiel.json"))) {
    var sp = leseJSON("data/spiel.json");
    var gegenstaende = sp.gegenstaende || {};
    (sp.raeume || []).forEach(function (r, i) {
      ["id", "name", "beschreibung", "npc", "etage", "xpos", "breite", "aktionen"].forEach(function (p) {
        if (r[p] === undefined) fehler.push("spiel.json raeume[" + i + "] Pflichtfeld fehlt: " + p);
      });
      if (typeof r.etage === "number" && (r.etage < 0 || r.etage > 3)) fehler.push("spiel.json Raum " + r.id + ": etage ausserhalb 0-3");
      if (typeof r.xpos === "number" && typeof r.breite === "number" && (r.xpos + r.breite > 900)) {
        fehler.push("spiel.json Raum " + r.id + ": xpos+breite > 900 (Canvas-Breite)");
      }
      if (!r.npc || !r.npc.name) fehler.push("spiel.json Raum " + r.id + " ohne NPC-Namen");
      (r.aktionen || []).forEach(function (a, j) {
        ["id", "titel", "ergebnis", "gibt", "braucht"].forEach(function (p) {
          if (a[p] === undefined) fehler.push("spiel.json " + r.id + ".aktionen[" + j + "] Pflichtfeld fehlt: " + p);
        });
        if (a.gibt && !gegenstaende[a.gibt]) fehler.push("spiel.json " + a.id + ": unbekannter Gegenstand " + a.gibt);
        if (a.kosten === undefined || typeof a.kosten !== "number" || a.kosten < 0) {
          fehler.push("spiel.json " + a.id + ": kosten fehlt oder ungueltig");
        }
        (a.braucht || []).forEach(function (g) {
          if (!gegenstaende[g]) fehler.push("spiel.json " + a.id + ": unbekannter benoetigter Gegenstand " + g);
        });
        Object.keys(a.normRefs || {}).forEach(function (id) {
          if (!normen[id]) fehler.push("spiel.json " + a.id + ": unbekannte Norm " + id);
        });
      });
    });
    if ((sp.raeume || []).length < 5) fehler.push("spiel.json: weniger als 5 Raeume");
    (sp.vorfaelle || []).forEach(function (v, i) {
      ["id", "news", "raum", "titel"].forEach(function (p) {
        if (!v[p]) fehler.push("spiel.json vorfaelle[" + i + "] Pflichtfeld fehlt: " + p);
      });
      var raumOk = (sp.raeume || []).some(function (r) { return r.id === v.raum; });
      if (!raumOk) fehler.push("spiel.json vorfaelle[" + i + "]: unbekannter Raum " + v.raum);
    });
    var regeln = sp.spielregeln || {};
    if (!regeln.tage || !regeln.slotsProTag || regeln.auditSchwelle === undefined) {
      fehler.push("spiel.json: spielregeln unvollstaendig (tage/slotsProTag/auditSchwelle)");
    }
    var oeko = sp.oekonomie || {};
    ["startBudget", "betriebskostenProTag", "einnahmeJeSicherheitsPunkt", "sicherheitsVerfallProTag", "vorfallKosten", "insolvenzGrenze"].forEach(function (p) {
      if (oeko[p] === undefined) fehler.push("spiel.json: oekonomie." + p + " fehlt");
    });
    (sp.markt || []).forEach(function (m, i) {
      ["id", "name", "raum", "kosten", "laufend", "sicherheit", "beschreibung"].forEach(function (p) {
        if (m[p] === undefined) fehler.push("spiel.json markt[" + i + "] Pflichtfeld fehlt: " + p);
      });
      var raumOk = (sp.raeume || []).some(function (r) { return r.id === m.raum; });
      if (!raumOk) fehler.push("spiel.json markt[" + i + "]: unbekannter Raum " + m.raum);
      Object.keys(m.normRefs || {}).forEach(function (id) {
        if (!normen[id]) fehler.push("spiel.json markt " + m.id + ": unbekannte Norm " + id);
      });
    });
    if ((sp.markt || []).length < 5) fehler.push("spiel.json: weniger als 5 Markt-Massnahmen");
    (sp.termine || []).forEach(function (t, i) {
      ["id", "titel", "raum", "alleTage", "bonus", "ruf", "strafeBudget", "beschreibung"].forEach(function (p) {
        if (t[p] === undefined) fehler.push("spiel.json termine[" + i + "] Pflichtfeld fehlt: " + p);
      });
      var raumOk = (sp.raeume || []).some(function (r) { return r.id === t.raum; });
      if (!raumOk) fehler.push("spiel.json termine[" + i + "]: unbekannter Raum " + t.raum);
      if (typeof t.alleTage !== "number" || t.alleTage < 2 || t.alleTage > 12) {
        fehler.push("spiel.json termine " + t.id + ": alleTage muss 2-12 sein");
      }
      if (typeof t.strafeBudget !== "number" || t.strafeBudget < 0) {
        fehler.push("spiel.json termine " + t.id + ": strafeBudget ungueltig");
      }
    });
    if ((sp.termine || []).length < 2) fehler.push("spiel.json: weniger als 2 Termine");
    if (sp.spielregeln && sp.spielregeln.startRuf === undefined) {
      fehler.push("spiel.json: spielregeln.startRuf fehlt");
    }
    /* Phasen: jede Aktion genau einer Phase zuordnen, Reihenfolge pruefen */
    var alleAktionen = [];
    (sp.raeume || []).forEach(function (r) {
      (r.aktionen || []).forEach(function (a) { alleAktionen.push(a.id); });
    });
    var phasenAktionen = [];
    (sp.phasen || []).forEach(function (p, i) {
      ["id", "name", "kapitel", "beschreibung", "aktionen"].forEach(function (f) {
        if (!p[f]) fehler.push("spiel.json phasen[" + i + "] Pflichtfeld fehlt: " + f);
      });
      if (!Array.isArray(p.aktionen) || !p.aktionen.length) fehler.push("spiel.json phasen " + p.id + ": keine Aktionen");
      (p.aktionen || []).forEach(function (aid) {
        if (phasenAktionen.indexOf(aid) !== -1) fehler.push("spiel.json: Aktion " + aid + " in mehreren Phasen");
        if (alleAktionen.indexOf(aid) === -1) fehler.push("spiel.json phasen " + p.id + ": unbekannte Aktion " + aid);
        phasenAktionen.push(aid);
      });
    });
    if ((sp.phasen || []).length < 4) fehler.push("spiel.json: weniger als 4 Aufbau-Phasen");
    alleAktionen.forEach(function (aid) {
      if (phasenAktionen.indexOf(aid) === -1) fehler.push("spiel.json: Aktion " + aid + " gehoert zu keiner Phase");
    });

    ["gebaeude-bg.png", "char-spieler.png", "char-spielerin.png", "char-beraterin.png", "icon-shield.png", "icon-lock.png", "icon-cloud.png", "icon-mfa.png", "char-experte.png", "char-m-l1.png", "char-m-l2.png", "npc-gf.png", "npc-it.png", "npc-personal.png", "npc-vertrieb.png", "npc-einkauf.png", "npc-archiv.png", "npc-halle.png", "npc-auditor.png"].forEach(function (f) {
      if (!fs.existsSync(path.join(ROOT, "spiel-assets", f))) {
        fehler.push("spiel-assets/" + f + " fehlt (Spiel-Grafik)");
      }
    });
    var storyTriggerOk = { "intro": 0, "ende:gewonnen": 0, "ende:verloren": 0 };
    (sp.story || []).forEach(function (k, i) {
      if (!k.id || !k.trigger || !k.titel || !Array.isArray(k.szenen) || !k.szenen.length) {
        fehler.push("spiel.json story[" + i + "]: Pflichtfelder fehlen (id/trigger/titel/szenen)");
      }
      if (storyTriggerOk[k.trigger] !== undefined) storyTriggerOk[k.trigger] += 1;
      (k.szenen || []).forEach(function (s) {
        if (!s.npc || !s.text) fehler.push("spiel.json story " + k.id + ": Szene ohne npc/text");
        var npcOk = (sp.raeume || []).some(function (r) { return r.id === s.npc; }) || s.npc === "auditor";
        if (!npcOk) fehler.push("spiel.json story " + k.id + ": unbekannter NPC " + s.npc);
      });
    });
    ["intro", "ende:gewonnen", "ende:verloren"].forEach(function (t) {
      if (!storyTriggerOk[t]) fehler.push("spiel.json story: Kapitel mit Trigger " + t + " fehlt");
    });
    if ((sp.story || []).length < 6) fehler.push("spiel.json: weniger als 6 Story-Kapitel");
    (sp.faelle || []).forEach(function (f, i) {
      if (!f.id || !f.titel || !f.brief || !f.npc || !Array.isArray(f.optionen) || f.optionen.length < 2) {
        fehler.push("spiel.json faelle[" + i + "]: Pflichtfelder fehlen (id/titel/brief/npc/2+ Optionen)");
      }
      var korrekt = 0;
      (f.optionen || []).forEach(function (o) {
        ["text", "ergebnis"].forEach(function (p) {
          if (!o[p]) fehler.push("spiel.json fall " + f.id + ": Option ohne " + p);
        });
        if (o.korrekt) korrekt += 1;
        Object.keys(o.normRefs || {}).forEach(function (id) {
          if (!normen[id]) fehler.push("spiel.json fall " + f.id + ": unbekannte Norm " + id);
        });
      });
      if (korrekt !== 1) fehler.push("spiel.json fall " + f.id + ": genau 1 korrekte Option erwartet, gefunden " + korrekt);
      var npcOk = (sp.raeume || []).some(function (r) { return r.id === f.npc; }) || f.npc === "auditor";
      if (!npcOk) fehler.push("spiel.json fall " + f.id + ": unbekannter NPC " + f.npc);
    });
    if ((sp.faelle || []).length < 4) fehler.push("spiel.json: weniger als 4 Entscheidungsfaelle");
  }

  if (fs.existsSync(path.join(ROOT, "data/rollen.json"))) {
    var ro = leseJSON("data/rollen.json");
    var rollenIds = {};
    (ro.rollen || []).forEach(function (r, i) {
      ["id", "name", "kurz", "pflichten", "normRefs"].forEach(function (p) {
        if (!r[p]) fehler.push("rollen.json rollen[" + i + "] Pflichtfeld fehlt: " + p);
      });
      if (rollenIds[r.id]) fehler.push("rollen.json: doppelte Rollen-ID " + r.id);
      rollenIds[r.id] = true;
      if (!Array.isArray(r.pflichten) || r.pflichten.length < 3) fehler.push("rollen.json " + r.id + ": weniger als 3 Pflichten");
      Object.keys(r.normRefs || {}).forEach(function (id) {
        if (!normen[id]) fehler.push("rollen.json " + r.id + ": unbekannte Norm " + id);
      });
    });
    var BUCHSTABEN = { R: true, A: true, C: true, I: true };
    (ro.raci || []).forEach(function (z, i) {
      if (!z.aktivitaet) fehler.push("rollen.json raci[" + i + "]: aktivitaet fehlt");
      var anzahlA = 0;
      Object.keys(z.zuordnung || {}).forEach(function (rid) {
        var wert = z.zuordnung[rid];
        if (!rollenIds[rid]) fehler.push("rollen.json raci[" + i + "]: unbekannte Rolle " + rid);
        if (!BUCHSTABEN[wert]) fehler.push("rollen.json raci[" + i + "]: ungueltiger RACI-Buchstabe " + wert);
        if (wert === "A") anzahlA += 1;
      });
      if (anzahlA !== 1) fehler.push("rollen.json raci[" + i + "]: genau 1 A erwartet, gefunden " + anzahlA);
    });
    if ((ro.rollen || []).length < 8) fehler.push("rollen.json: weniger als 8 Rollen");
    if ((ro.raci || []).length < 8) fehler.push("rollen.json: weniger als 8 RACI-Zeilen");
  }

  if (fs.existsSync(path.join(ROOT, "data/tour.json"))) {
    var tr = leseJSON("data/tour.json");
    (tr.schritte || []).forEach(function (st, i) {
      ["id", "nr", "name", "normId", "kapitelRef", "text", "merkzeile"].forEach(function (p) {
        if (!st[p]) fehler.push("tour.json schritte[" + i + "] Pflichtfeld fehlt: " + p);
      });
      if (!normen[st.normId]) fehler.push("tour.json " + st.id + ": unbekannte Norm " + st.normId);
      else {
        var kapTreffer = normen[st.normId].kapitel.filter(function (k) { return k.ref === st.kapitelRef; });
        if (!kapTreffer.length) fehler.push("tour.json " + st.id + ": kapitelRef " + st.kapitelRef + " existiert nicht in " + st.normId);
      }
    });
    if ((tr.schritte || []).length < 5) fehler.push("tour.json: weniger als 5 Stationen");
  }

  if (fs.existsSync(path.join(ROOT, "data/lernen.json"))) {
    var ler = leseJSON("data/lernen.json");
    (ler.einstieg || []).forEach(function (k, i) {
      ["id", "titel", "merke", "absaetze"].forEach(function (p) {
        if (!k[p]) fehler.push("lernen.json einstieg[" + i + "] Pflichtfeld fehlt: " + p);
      });
      if (!Array.isArray(k.absaetze) || k.absaetze.length < 2) fehler.push("lernen.json einstieg[" + i + "]: weniger als 2 Absaetze");
    });
    (ler.glossar || []).forEach(function (g, i) {
      ["begriff", "erklaerung"].forEach(function (p) {
        if (!g[p]) fehler.push("lernen.json glossar[" + i + "] Pflichtfeld fehlt: " + p);
      });
    });
    if ((ler.glossar || []).length < 10) fehler.push("lernen.json: weniger als 10 Glossar-Begriffe");
  }

  if (fs.existsSync(path.join(ROOT, "data/aufbau.json"))) {
    var auf = leseJSON("data/aufbau.json");
    var schritte = auf.schritte || [];
    if (!schritte.length) fehler.push("aufbau.json: keine Schritte gelistet");
    schritte.forEach(function (s, i) {
      var wo = "aufbau.json schritte[" + i + "]";
      ["id", "name", "ziel", "aufgaben"].forEach(function (p) {
        if (!s[p]) fehler.push(wo + " Pflichtfeld fehlt: " + p);
      });
      if (!Array.isArray(s.aufgaben) || s.aufgaben.length < 2) fehler.push(wo + ": weniger als 2 Aufgaben");
      (s.dokumente || []).forEach(function (did) {
        if (!dokIds[did]) fehler.push(wo + " verweist auf unbekanntes Dokument: " + did);
      });
      Object.keys(s.normRefs || {}).forEach(function (id) {
        if (!normen[id]) fehler.push(wo + ": unbekannte Norm " + id);
      });
    });
  }

  if (fs.existsSync(path.join(ROOT, "data/bausteine.json"))) {
    var b = leseJSON("data/bausteine.json");
    (b.bausteine || []).forEach(function (st) {
      Object.keys(st.normRefs || {}).forEach(function (id) {
        if (!normen[id]) fehler.push("bausteine.json " + st.id + ": unbekannte Norm " + id);
      });
    });
  }

  return fehler;
}

module.exports = { pruefeNorm: pruefeNorm, pruefeAlles: pruefeAlles };

if (require.main === module) {
  var fehler = pruefeAlles();
  if (fehler.length) {
    fehler.forEach(function (e) { console.error("FEHLER: " + e); });
    console.error("\n" + fehler.length + " Fehler gefunden.");
    process.exit(1);
  }
  console.log("OK: alle Daten-Dateien valide.");
}
