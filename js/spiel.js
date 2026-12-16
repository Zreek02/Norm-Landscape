(function () {
  "use strict";

  /* === ISMS-Quest: Text-Adventure mit 2D-Gebaeudekarte ===
     Ziel: alle Nachweise sammeln (Risikoregister, KPIs, Richtlinie, Backup,
     Notfallplan) und im GF-Meeting die Zertifizierungsbereitschaft praesentieren.
     Fortschritt bleibt lokal gespeichert. Jede Aktion verlinkt echte Norm-Kapitel. */

  var SPEICHER = "normen-atlas-spiel";
  var stand = { raum: "halle", gegenstaende: [], erledigt: [] };
  var meldung = "";

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function laden() {
    try {
      var roh = window.localStorage.getItem(SPEICHER);
      if (roh) {
        var s = JSON.parse(roh);
        if (s && s.raum && Array.isArray(s.gegenstaende)) stand = s;
      }
    } catch (e) { /* neuer Spielstand */ }
  }
  function speichern() {
    try { window.localStorage.setItem(SPEICHER, JSON.stringify(stand)); } catch (e) { /* optional */ }
  }

  function hat(g) { return stand.gegenstaende.indexOf(g) !== -1; }
  function erledigt(id) { return stand.erledigt.indexOf(id) !== -1; }

  function raumById(daten, id) {
    var treffer = daten.raeume.filter(function (r) { return r.id === id; });
    return treffer[0] || daten.raeume[0];
  }

  function allePflichtstuecke(daten) {
    /* Kernnachweise fuer den Abschluss (GF-Review) */
    return ["leitpolitik", "risikoregister", "kpi-report", "richtlinie-nutzung", "backup-nachweis", "notfallplan"];
  }

  function fortschritt(daten) {
    var pflicht = allePflichtstuecke(daten);
    var da = pflicht.filter(hat).length;
    return { da: da, gesamt: pflicht.length, prozent: Math.round(da * 100 / pflicht.length) };
  }

  function gewonnen() { return hat("zertifikat"); }

  /* -- 2D-Gebaeudekarte (SVG) -- */
  function karteZeichnen(daten) {
    var NS = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 1000 460");
    svg.setAttribute("class", "spiel-karte");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", "Gebaeudeplan: klicke einen Raum, um dorthin zu gehen");
    daten.raeume.forEach(function (r) {
      var g = document.createElementNS(NS, "g");
      g.setAttribute("class", "spiel-raum" + (stand.raum === r.id ? " is-aktiv" : "") +
        (raumFertig(daten, r) ? " is-fertig" : ""));
      g.setAttribute("tabindex", "0");
      g.setAttribute("role", "button");
      g.setAttribute("aria-label", r.name + " - dorthin gehen");
      var rect = document.createElementNS(NS, "rect");
      rect.setAttribute("x", r.x); rect.setAttribute("y", r.y);
      rect.setAttribute("width", r.b); rect.setAttribute("height", r.h);
      rect.setAttribute("rx", 10);
      g.appendChild(rect);
      var name = document.createElementNS(NS, "text");
      name.setAttribute("x", r.x + r.b / 2);
      name.setAttribute("y", r.y + r.h / 2 - 6);
      name.setAttribute("text-anchor", "middle");
      name.setAttribute("class", "spiel-raum-name");
      name.textContent = r.name;
      g.appendChild(name);
      var unter = document.createElementNS(NS, "text");
      unter.setAttribute("x", r.x + r.b / 2);
      unter.setAttribute("y", r.y + r.h / 2 + 16);
      unter.setAttribute("text-anchor", "middle");
      unter.setAttribute("class", "spiel-raum-status");
      unter.textContent = raumFertig(daten, r) ? "\u2713 fertig" : (stand.raum === r.id ? "du bist hier" : "");
      g.appendChild(unter);
      g.addEventListener("click", function () { raumWechseln(daten, r.id); });
      g.addEventListener("keydown", function (ev) {
        if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); raumWechseln(daten, r.id); }
      });
      svg.appendChild(g);
    });
    return svg;
  }

  function raumFertig(daten, r) {
    return (r.aktionen || []).every(function (a) { return erledigt(a.id); });
  }

  function raumWechseln(daten, id) {
    stand.raum = id;
    meldung = "";
    speichern();
    App.renderSpiel();
  }

  /* -- Aktionsliste des aktuellen Raums -- */
  function aktionenRendern(daten, box, raum) {
    (raum.aktionen || []).forEach(function (a) {
      var frei = (a.braucht || []).every(function (g) { return hat(g); });
      var wrap = el("div", "spiel-aktion" + (erledigt(a.id) ? " ist-erledigt" : "") + (frei ? "" : " ist-gesperrt"));
      var knopf = el("button", "spiel-aktion-btn");
      knopf.type = "button";
      knopf.disabled = !frei || erledigt(a.id);
      knopf.textContent = erledigt(a.id) ? "\u2713 " + a.titel : (frei ? a.titel : "\ud83d\udd12 " + a.titel);
      knopf.addEventListener("click", function () { aktionAusfuehren(daten, a); });
      wrap.appendChild(knopf);
      if (!frei && !erledigt(a.id)) {
        wrap.appendChild(el("p", "spiel-aktion-hinweis", a.gesperrtText || "Noch nicht moeglich - fehlende Voraussetzungen."));
      }
      if (erledigt(a.id)) {
        wrap.appendChild(el("p", "spiel-aktion-ergebnis", a.ergebnis));
      }
      /* Norm-Chips: direkt ins Kapitel springen */
      var normZeile = el("div", "spiel-aktion-normen");
      Object.keys(a.normRefs || {}).forEach(function (normId) {
        var meta = App.normMeta[normId];
        if (!meta) return;
        var chip = el("button", "spiel-norm-chip");
        chip.type = "button";
        chip.style.setProperty("--norm-farbe", meta.farbe);
        chip.textContent = meta.name.replace("ISO/IEC", "ISO") + " " + a.normRefs[normId];
        chip.title = "Kapitel in der Norm lesen";
        chip.addEventListener("click", function () {
          App.showNorm(normId, null, null);
          App.ansichtWechseln("dok");
        });
        normZeile.appendChild(chip);
      });
      if (normZeile.children.length) wrap.appendChild(normZeile);
      box.appendChild(wrap);
    });
  }

  function aktionAusfuehren(daten, a) {
    if (erledigt(a.id)) return;
    var frei = (a.braucht || []).every(function (g) { return hat(g); });
    if (!frei) {
      meldung = "Das geht noch nicht - " + a.gesperrtText;
      App.renderSpiel();
      return;
    }
    stand.erledigt.push(a.id);
    if (a.gibt && !hat(a.gibt)) stand.gegenstaende.push(a.gibt);
    if (a.id === "a-gf-review") {
      meldung = "SIEG: Das ISMS steht - Politik, Risiken, KPIs, Richtlinie, Backup und Notfallplan sind praesentiert. Fraeulein Berger nickt: zertifizierungsbereit.";
      App.toast("Quest abgeschlossen - ISMS zertifizierungsbereit!");
    } else {
      meldung = a.ergebnis;
      App.toast("Nachweis gesichert: " + (App.spielDaten().gegenstaende[a.gibt] || a.gibt));
    }
    speichern();
    App.renderSpiel();
  }

  App.spielDaten = function () { return App.spiel; };

  App.renderSpiel = function () {
    var box = document.getElementById("spiel-container");
    if (!box) return;
    var daten = App.spiel;
    box.innerHTML = "";
    if (!daten || !daten.raeume) {
      box.appendChild(el("p", "spiel-fehler", "Spiel konnte nicht geladen werden."));
      return;
    }
    var raum = raumById(daten, stand.raum);

    var kopf = el("header", "spiel-kopf");
    kopf.appendChild(el("h2", "spiel-titel", daten.titel));
    kopf.appendChild(el("p", "spiel-einleitung", daten.einleitung));
    /* Fortschritt */
    var f = fortschritt(daten);
    var balkenWrap = el("div", "spiel-fortschritt");
    balkenWrap.appendChild(el("span", "spiel-fortschritt-text",
      "ISMS-Aufbau: " + f.da + " / " + f.gesamt + " Kernnachweisen (" + f.prozent + "%)"));
    var balkenAussen = el("div", "spiel-fortschritt-balken");
    var balkenInnen = el("div", "spiel-fortschritt-fuellung");
    balkenInnen.style.width = f.prozent + "%";
    balkenAussen.appendChild(balkenInnen);
    balkenWrap.appendChild(balkenAussen);
    kopf.appendChild(balkenWrap);
    var neu = el("button", "ctrl-btn spiel-neu");
    neu.type = "button";
    neu.textContent = "Neu starten";
    neu.addEventListener("click", function () {
      stand = { raum: "halle", gegenstaende: [], erledigt: [] };
      meldung = "";
      speichern();
      App.renderSpiel();
    });
    kopf.appendChild(neu);
    box.appendChild(kopf);

    /* Sieg-Anzeige */
    if (gewonnen()) {
      var sieg = el("div", "spiel-sieg");
      sieg.appendChild(el("h3", "spiel-sieg-titel", "\u2b50 Quest geschafft: ISMS zertifizierungsbereit!"));
      sieg.appendChild(el("p", "spiel-sieg-text",
        "Alle Kernnachweise sind beisammen: Leitpolitik (5.1-5.2), Risikoregister (6.1), KPIs (9.1), Richtlinie (A.5.1), Backup-Nachweis (A.8.13), Notfallplan (22301 8.5) - praesentiert im Management-Review (9.3). Genau so baut man ein ISMS in der echten Welt auf."));
      box.appendChild(sieg);
    }

    var spielfeld = el("div", "spiel-flaeche");
    /* Linke Spalte: Gebaeudekarte + Inventar */
    var links = el("div", "spiel-links");
    links.appendChild(karteZeichnen(daten));
    var inventar = el("div", "spiel-inventar");
    inventar.appendChild(el("h3", "spiel-inventar-titel", "Deine Nachweise (" + stand.gegenstaende.length + ")"));
    if (!stand.gegenstaende.length) {
      inventar.appendChild(el("p", "spiel-inventar-leer", "Noch nichts gesammelt - starte beim Empfang oder in der Geschaeftsfuehrung."));
    } else {
      stand.gegenstaende.forEach(function (g) {
        inventar.appendChild(el("span", "spiel-inventar-chip",
          "\u2713 " + (daten.gegenstaende[g] || g)));
      });
    }
    links.appendChild(inventar);
    spielfeld.appendChild(links);

    /* Rechte Spalte: aktueller Raum */
    var rechts = el("div", "spiel-rechts");
    rechts.appendChild(el("p", "spiel-raum-kicker", "Du bist im Raum"));
    rechts.appendChild(el("h3", "spiel-raum-titel", raum.name));
    rechts.appendChild(el("p", "spiel-raum-text", raum.beschreibung));
    rechts.appendChild(el("p", "spiel-raum-npc", "\ud83d\udc64 " + raum.npc.name + " \u00b7 " + raum.npc.rolle));
    var aktionenBox = el("div", "spiel-aktionen");
    aktionenRendern(daten, aktionenBox, raum);
    rechts.appendChild(aktionenBox);
    if (meldung) {
      rechts.appendChild(el("p", "spiel-meldung", meldung));
    }
    spielfeld.appendChild(rechts);
    box.appendChild(spielfeld);
  };

  laden();
})();
