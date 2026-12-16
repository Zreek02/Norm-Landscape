(function () {
  "use strict";

  /* === Lernen: Einstieg ohne Vorwissen, Glossar, Lernkarten und Quiz je Norm ===
     Alles data-driven: Einstieg/Glossar aus data/lernen.json,
     Lernkarten und Quiz aus den Kapiteln der gewaehlten Norm. */

  var SPEICHER_KARTEN = "normen-atlas-lernkarten";
  var SPEICHER_QUIZ = "normen-atlas-quiz";
  var SPEICHER_TAB = "normen-atlas-lern-tab";

  var aktivTab = "einstieg";

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function lese(schluessel) {
    try {
      var roh = window.localStorage.getItem(schluessel);
      return roh ? JSON.parse(roh) : {};
    } catch (e) { return {}; }
  }
  function schreib(schluessel, wert) {
    try { window.localStorage.setItem(schluessel, JSON.stringify(wert)); } catch (e) { /* optional */ }
  }

  /* ---- PDCA-Kreisdarstellung (SVG) ---- */
  function pdcaSvg() {
    var NS = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 320 320");
    svg.setAttribute("class", "lern-pdca");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", "PDCA-Kreislauf: Plan, Do, Check, Act mit HS-Kapiteln 4 bis 10");
    var teile = [
      { name: "Plan", hs: "HS 4-6", farbe: "#4f46e5", d: "M160 30 A130 130 0 0 1 290 160 L160 160 Z", x: 205, y: 100 },
      { name: "Do", hs: "HS 7-8", farbe: "#0891b2", d: "M290 160 A130 130 0 0 1 160 290 L160 160 Z", x: 205, y: 230 },
      { name: "Check", hs: "HS 9", farbe: "#d97706", d: "M160 290 A130 130 0 0 1 30 160 L160 160 Z", x: 95, y: 230 },
      { name: "Act", hs: "HS 10", farbe: "#059669", d: "M30 160 A130 130 0 0 1 160 30 L160 160 Z", x: 95, y: 100 }
    ];
    teile.forEach(function (t) {
      var p = document.createElementNS(NS, "path");
      p.setAttribute("d", t.d);
      p.setAttribute("fill", t.farbe);
      p.setAttribute("fill-opacity", "0.16");
      p.setAttribute("stroke", t.farbe);
      p.setAttribute("stroke-width", "3");
      svg.appendChild(p);
      var txt = document.createElementNS(NS, "text");
      txt.setAttribute("x", t.x);
      txt.setAttribute("y", t.y);
      txt.setAttribute("text-anchor", "middle");
      txt.setAttribute("class", "lern-pdca-name");
      txt.setAttribute("fill", t.farbe);
      txt.textContent = t.name;
      svg.appendChild(txt);
      var hs = document.createElementNS(NS, "text");
      hs.setAttribute("x", t.x);
      hs.setAttribute("y", t.y + 20);
      hs.setAttribute("text-anchor", "middle");
      hs.setAttribute("class", "lern-pdca-hs");
      hs.setAttribute("fill", t.farbe);
      hs.textContent = t.hs;
      svg.appendChild(hs);
    });
    return svg;
  }

  /* ---- Einstieg ---- */
  function renderEinstieg(box, daten) {
    var wrap = el("div", "lern-einstieg");
    var visual = el("div", "lern-einstieg-pdca");
    visual.appendChild(pdcaSvg());
    visual.appendChild(el("p", "lern-pdca-text",
      "Der Kreislauf hinter jeder ISO: planen (HS 4\u20136), umsetzen (HS 7\u20138), pr\u00fcfen (HS 9), verbessern (HS 10) \u2013 und wieder von vorn."));
    wrap.appendChild(visual);

    daten.einstieg.forEach(function (k) {
      var abschnitt = el("details", "lern-einstieg-kapitel");
      var kopf = el("summary", "lern-einstieg-kopf");
      kopf.appendChild(el("span", "lern-einstieg-nr", String(k.nr)));
      kopf.appendChild(el("span", "lern-einstieg-titel", k.titel));
      abschnitt.appendChild(kopf);
      k.absaetze.forEach(function (t) { abschnitt.appendChild(el("p", "lern-einstieg-text", t)); });
      abschnitt.appendChild(el("p", "lern-merke", "Merke: " + k.merke));
      abschnitt.appendChild(el("p", "lern-weiter", "\u2192 " + k.weiter));
      wrap.appendChild(abschnitt);
    });
    box.appendChild(wrap);
  }

  /* ---- Glossar ---- */
  function renderGlossar(box, daten) {
    var wrap = el("div", "lern-glossar");
    wrap.appendChild(el("h3", "lern-unter-titel", "Begriffe von A wie Annex A bis Z wie Zertifizierung"));
    var liste = el("dl", "lern-glossar-liste");
    daten.glossar.forEach(function (g) {
      liste.appendChild(el("dt", "lern-glossar-begriff", g.begriff));
      liste.appendChild(el("dd", "lern-glossar-text", g.erklaerung));
    });
    wrap.appendChild(liste);
    box.appendChild(wrap);
  }

  /* ---- Norm-Auswahl ---- */
  function normAuswahl(id, gewaehlt, onWechsel) {
    var feld = el("label", "lern-norm-wahl");
    feld.appendChild(el("span", "lern-norm-wahl-text", "Norm:"));
    var sel = el("select", "lern-norm-select");
    sel.id = id;
    Object.keys(App.normMeta).forEach(function (nid) {
      var m = App.normMeta[nid];
      var o = el("option", null, m.name);
      o.value = nid;
      sel.appendChild(o);
    });
    sel.value = gewaehlt;
    sel.addEventListener("change", function () { onWechsel(sel.value); });
    feld.appendChild(sel);
    return feld;
  }

  /* ---- Lernkarten ---- */
  var kartenNorm = null;
  var kartenStapel = [];
  var kartenIdx = 0;
  var karteUmgedreht = false;

  function kartenFortschritt(normId) {
    var stand = lese(SPEICHER_KARTEN);
    return stand[normId] || { gewusst: 0, nicht: 0 };
  }

  function kartenStapelBauen(normId) {
    var norm = App.getNorm(normId);
    if (!norm) return [];
    var stapel = norm.kapitel.slice();
    /* einfacher, deterministischer Misch-Algorithmus (kein Math.random in Tests stoeren) */
    stapel.sort(function (a, b) {
      var ha = (a.id + normId).charCodeAt(0) + a.id.length;
      var hb = (b.id + normId).charCodeAt(0) + b.id.length;
      return ha - hb;
    });
    return stapel;
  }

  function renderKarten(box) {
    var wrap = el("div", "lern-karten");
    wrap.appendChild(el("h3", "lern-unter-titel", "Lernkarten: Kapitel zuordnen"));
    wrap.appendChild(el("p", "lern-hinweis",
      "Vorderseite zeigt die Kapitel-Nummer \u2013 rate Titel und Kernaussage, drehe dann um. Der Fortschritt bleibt im Browser gespeichert."));
    if (!kartenNorm) kartenNorm = App.aktiveNorm ? App.aktiveNorm.id : Object.keys(App.normMeta)[0];
    wrap.appendChild(normAuswahl("karten-norm", kartenNorm, function (neu) {
      kartenNorm = neu;
      App.ladeNorm(neu).then(function () { renderKartenAktualisieren(); });
    }));
    var bereich = el("div", "lern-karten-bereich");
    bereich.id = "karten-bereich";
    wrap.appendChild(bereich);
    box.appendChild(wrap);
    renderKartenAktualisieren();
  }

  function renderKartenAktualisieren() {
    var bereich = document.getElementById("karten-bereich");
    if (!bereich) return;
    bereich.innerHTML = "";
    var norm = App.getNorm(kartenNorm);
    if (!norm) return;
    if (!kartenStapel.length || kartenStapel.length && kartenNorm !== (kartenStapel[0] && kartenStapel[0].normId)) {
      kartenStapel = kartenStapelBauen(kartenNorm);
      kartenStapel.forEach(function (k) { k.normId = kartenNorm; });
      kartenIdx = 0;
      karteUmgedreht = false;
    }
    if (kartenIdx >= kartenStapel.length) {
      bereich.appendChild(el("p", "lern-karten-leer",
        "Stapel durchgearbeitet! Fortschritt: " + fortschrittText(kartenNorm) + " \u2013 streiche die Karten neu oder wechsle die Norm."));
      return;
    }
    var kap = kartenStapel[kartenIdx];
    var karte = el("button", "lern-karte");
    karte.type = "button";
    karte.className = "lern-karte" + (karteUmgedreht ? " ist-umgedreht" : "");
    if (!karteUmgedreht) {
      karte.appendChild(el("span", "lern-karte-ref", kap.ref));
      karte.appendChild(el("span", "lern-karte-hilfe", "Welches Kapitel ist das? Zum Umdrehen klicken."));
    } else {
      karte.appendChild(el("span", "lern-karte-ref", kap.ref));
      karte.appendChild(el("strong", "lern-karte-titel", kap.titel));
      var kernaussage = kap.kernaussage;
      if (kernaussage.length > 220) kernaussage = kernaussage.slice(0, 217) + "...";
      karte.appendChild(el("span", "lern-karte-text", kernaussage));
    }
    karte.addEventListener("click", function () { karteUmgedreht = !karteUmgedreht; renderKartenAktualisieren(); });
    bereich.appendChild(karte);

    var leiste = el("div", "lern-karten-leiste");
    var zaehler = el("span", "lern-karten-zaehler",
      "Karte " + (kartenIdx + 1) + " / " + kartenStapel.length + " \u00b7 " + fortschrittText(kartenNorm));
    leiste.appendChild(zaehler);
    var gewusst = el("button", "lern-karten-btn ist-gewusst");
    gewusst.type = "button";
    gewusst.textContent = "Gewusst \u2713";
    gewusst.addEventListener("click", function () { karteBewerten(true); });
    var nicht = el("button", "lern-karten-btn ist-nicht");
    nicht.type = "button";
    nicht.textContent = "Noch nicht \u2717";
    nicht.addEventListener("click", function () { karteBewerten(false); });
    leiste.appendChild(gewusst);
    leiste.appendChild(nicht);
    bereich.appendChild(leiste);
  }

  function karteBewerten(gewusst) {
    var stand = lese(SPEICHER_KARTEN);
    var eintrag = stand[kartenNorm] || { gewusst: 0, nicht: 0 };
    if (gewusst) eintrag.gewusst += 1; else eintrag.nicht += 1;
    stand[kartenNorm] = eintrag;
    schreib(SPEICHER_KARTEN, stand);
    kartenIdx += 1;
    karteUmgedreht = false;
    renderKartenAktualisieren();
  }

  function fortschrittText(normId) {
    var f = kartenFortschritt(normId);
    var gesamt = f.gewusst + f.nicht;
    if (!gesamt) return "noch keine Karten";
    return f.gewusst + " gewusst / " + gesamt + " Karten (" + Math.round(f.gewusst * 100 / gesamt) + "%)";
  }

  /* ---- Quiz ---- */
  var quizNorm = null;
  var quizFragen = [];
  var quizIdx = 0;
  var quizPunkte = 0;
  var quizBeantwortet = false;

  function quizFragenBauen(normId) {
    var norm = App.getNorm(normId);
    if (!norm) return [];
    var fragen = [];
    norm.kapitel.forEach(function (k) {
      (k.auditfragen || []).forEach(function (f, i) {
        fragen.push({ frage: f, kapitelId: k.id, ref: k.ref, titel: k.titel, normId: normId });
      });
    });
    /* deterministisch mischen, maximale 10 Fragen pro Runde */
    fragen.sort(function (a, b) {
      var ha = (a.frage.charCodeAt(0) || 0) + a.frage.length;
      var hb = (b.frage.charCodeAt(0) || 0) + b.frage.length;
      return ha - hb;
    });
    return fragen.slice(0, 10);
  }

  function renderQuiz(box) {
    var wrap = el("div", "lern-quiz");
    wrap.appendChild(el("h3", "lern-unter-titel", "Quiz: Auditfragen zuordnen"));
    wrap.appendChild(el("p", "lern-hinweis",
      "Zu welchem Kapitel geh\u00f6rt die Auditfrage? Richtig gel\u00f6ste Runden werden als Bestwert gespeichert."));
    if (!quizNorm) quizNorm = App.aktiveNorm ? App.aktiveNorm.id : Object.keys(App.normMeta)[0];
    wrap.appendChild(normAuswahl("quiz-norm", quizNorm, function (neu) {
      quizNorm = neu;
      App.ladeNorm(neu).then(function () { quizNeu(); });
    }));
    var bereich = el("div", "lern-quiz-bereich");
    bereich.id = "quiz-bereich";
    wrap.appendChild(bereich);
    var start = el("button", "lern-quiz-start ctrl-btn");
    start.type = "button";
    start.id = "quiz-start";
    start.textContent = "Quiz starten";
    start.addEventListener("click", function () { quizNeu(); });
    wrap.appendChild(start);
    var best = el("p", "lern-quiz-best", quizBestText(quizNorm));
    best.id = "quiz-best";
    wrap.appendChild(best);
    box.appendChild(wrap);
    if (!quizFragen.length) quizVorbereiten();
  }

  function quizVorbereiten() {
    quizFragen = quizFragenBauen(quizNorm);
    quizIdx = 0;
    quizPunkte = 0;
    quizBeantwortet = false;
  }

  function quizNeu() {
    quizVorbereiten();
    var bereich = document.getElementById("quiz-bereich");
    if (bereich) renderQuizFrage();
    var best = document.getElementById("quiz-best");
    if (best) best.textContent = quizBestText(quizNorm);
  }

  function quizBestText(normId) {
    var stand = lese(SPEICHER_QUIZ);
    var b = stand[normId];
    if (!b) return "Noch keine Runde gespielt.";
    return "Bestwert: " + b.punkte + " / " + b.gesamt + " richtig (" + normName(normId) + ")";
  }

  function normName(id) {
    return (App.normMeta[id] || {}).name || id;
  }

  function renderQuizFrage() {
    var bereich = document.getElementById("quiz-bereich");
    if (!bereich) return;
    bereich.innerHTML = "";
    if (!quizFragen.length) {
      bereich.appendChild(el("p", "lern-quiz-leer", "Keine Auditfragen gefunden \u2013 Norm laden und erneut versuchen."));
      return;
    }
    if (quizIdx >= quizFragen.length) {
      var gesamt = quizFragen.length;
      var stand = lese(SPEICHER_QUIZ);
      var alt = stand[quizNorm];
      if (!alt || quizPunkte > alt.punkte) {
        stand[quizNorm] = { punkte: quizPunkte, gesamt: gesamt };
        schreib(SPEICHER_QUIZ, stand);
      }
      bereich.appendChild(el("p", "lern-quiz-ergebnis",
        "Runde beendet: " + quizPunkte + " / " + gesamt + " richtig (" + Math.round(quizPunkte * 100 / gesamt) + "%)"));
      var nochmal = el("button", "ctrl-btn");
      nochmal.type = "button";
      nochmal.textContent = "Nochmal";
      nochmal.addEventListener("click", function () { quizNeu(); });
      bereich.appendChild(nochmal);
      var best = document.getElementById("quiz-best");
      if (best) best.textContent = quizBestText(quizNorm);
      return;
    }
    var f = quizFragen[quizIdx];
    bereich.appendChild(el("p", "lern-quiz-zaehler",
      "Frage " + (quizIdx + 1) + " / " + quizFragen.length + " \u00b7 Punkte: " + quizPunkte));
    bereich.appendChild(el("p", "lern-quiz-frage", f.frage));

    /* 4 Antwortmoeglichkeiten: richtig + 3 andere Kapitel der Norm */
    var norm = App.getNorm(quizNorm);
    var richtige = f.ref + " \u00b7 " + f.titel;
    var falsche = [];
    (norm && norm.kapitel ? norm.kapitel : []).forEach(function (k) {
      if (k.id !== f.kapitelId && falsche.length < 40) falsche.push(k.ref + " \u00b7 " + k.titel);
    });
    falsche.sort(function (a, b) {
      return (a.charCodeAt(0) + a.length) - (b.charCodeAt(0) + b.length);
    });
    var optionen = [richtige].concat(falsche.slice(0, 3));
    optionen.sort(function (a, b) {
      return (a.charCodeAt(0) + a.length) - (b.charCodeAt(0) + b.length);
    });

    var liste = el("div", "lern-quiz-optionen");
    optionen.forEach(function (opt) {
      var b = el("button", "lern-quiz-option");
      b.type = "button";
      b.textContent = opt;
      b.dataset.richtig = opt === richtige ? "1" : "0";
      b.addEventListener("click", function () {
        if (quizBeantwortet) return;
        quizBeantwortet = true;
        var ok = opt === richtige;
        if (ok) quizPunkte += 1;
        b.className = "lern-quiz-option " + (ok ? "ist-richtig" : "ist-falsch");
        var rueck = el("p", "lern-quiz-feedback " + (ok ? "ist-richtig" : "ist-falsch"),
          ok ? "Richtig! Das Kapitel " + f.ref + " (" + f.titel + ") ist gemeint."
             : "Leider falsch. Richtig ist " + f.ref + " (" + f.titel + ").");
        bereich.appendChild(rueck);
        var link = el("button", "ctrl-btn lern-quiz-link");
        link.type = "button";
        link.textContent = "Kapitel \u00f6ffnen";
        link.addEventListener("click", function () {
          App.showNorm(f.normId, f.kapitelId, null);
          App.ansichtWechseln("dok");
        });
        bereich.appendChild(link);
        var weiter = el("button", "ctrl-btn lern-quiz-weiter");
        weiter.type = "button";
        weiter.textContent = "Weiter";
        weiter.addEventListener("click", function () {
          quizBeantwortet = false;
          quizIdx += 1;
          renderQuizFrage();
        });
        bereich.appendChild(weiter);
      });
      liste.appendChild(b);
    });
    bereich.appendChild(liste);
  }

  /* ---- Haupt-Rendering ---- */
  App.renderLernen = function () {
    var box = document.getElementById("lernen-container");
    if (!box) return;
    var daten = App.lernen;
    box.innerHTML = "";
    if (!daten) {
      box.appendChild(el("p", "lern-fehler", "Lerninhalte konnten nicht geladen werden."));
      return;
    }

    var kopf = el("header", "lern-kopf");
    kopf.appendChild(el("h2", "lern-titel", "Lernen"));
    kopf.appendChild(el("p", "lern-einleitung", daten.einleitung));
    box.appendChild(kopf);

    /* Unter-Tabs */
    var tabs = el("nav", "lern-tabs");
    var definitionen = [
      { id: "einstieg", titel: "1\u00d7 verstehen: Grundlagen" },
      { id: "karten", titel: "Lernkarten" },
      { id: "quiz", titel: "Quiz" },
      { id: "glossar", titel: "Glossar" }
    ];
    definitionen.forEach(function (d) {
      var b = el("button", "lern-tab" + (aktivTab === d.id ? " is-aktiv" : ""));
      b.type = "button";
      b.textContent = d.titel;
      b.setAttribute("aria-pressed", aktivTab === d.id ? "true" : "false");
      b.dataset.lernTab = d.id;
      b.addEventListener("click", function () {
        aktivTab = d.id;
        try { window.sessionStorage.setItem(SPEICHER_TAB, d.id); } catch (e) { /* optional */ }
        App.renderLernen();
      });
      tabs.appendChild(b);
    });
    box.appendChild(tabs);

    var inhalt = el("div", "lern-inhalt");
    if (aktivTab === "einstieg") renderEinstieg(inhalt, daten);
    if (aktivTab === "karten") renderKarten(inhalt);
    if (aktivTab === "quiz") renderQuiz(inhalt);
    if (aktivTab === "glossar") renderGlossar(inhalt, daten);
    box.appendChild(inhalt);
  };

  App.lernTabLesen = function () {
    try { return window.sessionStorage.getItem(SPEICHER_TAB) || "einstieg"; } catch (e) { return "einstieg"; }
  };

  App.lernenInitialisieren = function () {
    aktivTab = App.lernTabLesen();
  };

  aktivTab = App.lernTabLesen();
})();
