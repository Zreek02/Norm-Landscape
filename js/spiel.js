(function () {
  "use strict";

  /* === ISMS-Quest im MadTV-Stil ===
     Seitenansicht eines Buero-Hochhauses (Canvas): die Spielfigur laeuft
     zwischen Etagen zum Aufzug, NPCs sitzen in ihren Raeumen.
     Laufende Zeit: 30 Tage mit je 4 Zeitfenstern. Jede Aktion kostet ein
     Zeitfenster. Zufaellige Vorfaelle (Eilmeldung im Ticker) senken das
     Sicherheits-Level und erzeugen dringende Aufgaben, die bis zum
     Folgetag erledigt sein wollen. Am Tag 30 (oder per GF-Audit) entscheidet
     sich die Zertifizierung. Stand bleibt lokal gespeichert. */

  var SPEICHER = "normen-atlas-spiel2";
  var CANVAS_W = 900;
  var HUD_H = 54;
  var ETAGEN_H = 86;
  var TICKER_H = 26;
  var CANVAS_H = HUD_H + 4 * ETAGEN_H + TICKER_H;
  var AUFZUG_X = 44;

  var stand = null;
  var ziel = { etage: 0, x: 390 };
  var spieler = { etage: 0, x: 390 };
  var rahmen = 0;
  var aktiv = false;
  var meldung = "";

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function neuStand() {
    return {
      version: 2, status: "laeuft", tag: 1, slot: 1,
      sicherheit: 35, raum: "halle", gegenstaende: [], erledigt: [],
      vorfaelle: [], nachrichten: ["Tag 1: Du uebernimmst die Informationssicherheit. Viel Glueck!"]
    };
  }

  function laden() {
    try {
      var roh = window.localStorage.getItem(SPEICHER);
      if (roh) {
        var s = JSON.parse(roh);
        if (s && s.version === 2 && s.status === "laeuft") { stand = s; return; }
      }
    } catch (e) { /* ignore */ }
    stand = neuStand();
  }
  function speichern() {
    try { window.localStorage.setItem(SPEICHER, JSON.stringify(stand)); } catch (e) { /* optional */ }
  }

  function hat(g) { return stand.gegenstaende.indexOf(g) !== -1; }
  function erledigt(id) { return stand.erledigt.indexOf(id) !== -1; }
  function regeln() { return App.spiel.spielregeln || { tage: 30, slotsProTag: 4, schadenVorfall: 6, bonusVorfallBeheben: 6, sicherheitProAktion: 7, auditSchwelle: 70, vorfallWahrscheinlichkeit: 45 }; }
  function raumById(id) {
    var treffer = App.spiel.raeume.filter(function (r) { return r.id === id; });
    return treffer[0] || App.spiel.raeume[0];
  }

  function nachricht(text) {
    stand.nachrichten.unshift("Tag " + stand.tag + ": " + text);
    if (stand.nachrichten.length > 8) stand.nachrichten.length = 8;
  }

  function sicherheitAendern(delta) {
    stand.sicherheit = Math.max(0, Math.min(100, stand.sicherheit + delta));
  }

  /* ---- Zeit: Zeitfenster verbrauchen, Tage, Vorfaelle ---- */
  function slotVerbrauchen() {
    var r = regeln();
    stand.slot += 1;
    if (stand.slot > r.slotsProTag) {
      stand.slot = 1;
      stand.tag += 1;
      tagBeginn();
    }
    if (stand.tag > r.tage) {
      audit();
    }
  }

  function tagBeginn() {
    var r = regeln();
    /* Offene Vorfaelle ablaufen lassen */
    var uebrig = [];
    stand.vorfaelle.forEach(function (v) {
      if (v.faelligTag < stand.tag) {
        sicherheitAendern(-r.schadenVorfall);
        nachricht("Vorfall " + v.titel + " NICHT behandelt: Sicherheits-Level -" + r.schadenVorfall + "!");
      } else {
        uebrig.push(v);
      }
    });
    stand.vorfaelle = uebrig;
    /* Neuer Vorfall? */
    if (stand.tag <= r.tage && stand.status === "laeuft" && Math.random() * 100 < r.vorfallWahrscheinlichkeit) {
      var pool = App.spiel.vorfaelle;
      var kandidaten = pool.filter(function (v) {
        return !stand.vorfaelle.some(function (o) { return o.id === v.id; });
      });
      if (kandidaten.length) {
        var v = kandidaten[Math.floor(Math.random() * kandidaten.length)];
        stand.vorfaelle.push({ id: v.id, raum: v.raum, titel: v.titel, news: v.news, faelligTag: stand.tag + 2 });
        sicherheitAendern(-r.schadenVorfall);
        nachricht(v.news + " (Sicherheit -" + r.schadenVorfall + ")");
        App.toast("EILMELDUNG: " + v.news);
      }
    }
  }

  function audit() {
    var r = regeln();
    stand.tag = Math.min(stand.tag, r.tage);
    if (stand.sicherheit >= r.auditSchwelle && hat("risikoregister") && hat("leitpolitik")) {
      stand.status = "gewonnen";
      nachricht("AUDIT BESTANDEN: ISMS zertifizierungsbereit!");
    } else {
      stand.status = "verloren";
      nachricht("AUDIT LEIDER NICHT BESTANDEN (Sicherheit " + stand.sicherheit + "%).");
    }
    speichern();
    if (App.ansicht === "spiel") App.renderSpiel();
  }

  /* ---- Aktionen ausfuehren ---- */
  function aktionFrei(a) {
    if (erledigt(a.id)) return false;
    return (a.braucht || []).every(hat);
  }

  function aktionAusfuehren(a) {
    if (stand.status !== "laeuft" || erledigt(a.id) || !aktionFrei(a)) return;
    var r = regeln();
    stand.erledigt.push(a.id);
    if (a.gibt && !hat(a.gibt)) stand.gegenstaende.push(a.gibt);
    sicherheitAendern(a.istVorfall ? r.bonusVorfallBeheben : r.sicherheitProAktion);
    meldung = a.ergebnis + " (Sicherheit +" + (a.istVorfall ? r.bonusVorfallBeheben : r.sicherheitProAktion) + "%)";
    nachricht("Erledigt: " + a.titel);
    if (a.id === "a-gf-review") {
      audit();
      return;
    }
    slotVerbrauchen();
    speichern();
    if (App.ansicht === "spiel") App.renderSpiel();
  }

  function vorfallLoesen(v) {
    var r = regeln();
    stand.vorfaelle = stand.vorfaelle.filter(function (x) { return x.id !== v.id; });
    sicherheitAendern(r.bonusVorfallBeheben);
    meldung = "Vorfall behandelt: " + v.titel + " (Sicherheit +" + r.bonusVorfallBeheben + "%)";
    nachricht("Vorfall geloest: " + v.titel);
    slotVerbrauchen();
    speichern();
    if (App.ansicht === "spiel") App.renderSpiel();
  }

  function raumWechseln(id) {
    if (stand.status !== "laeuft") return;
    var r = raumById(id);
    stand.raum = r.id;
    ziel.etage = r.etage;
    ziel.x = r.xpos + r.breite / 2;
    meldung = "";
    speichern();
    if (App.ansicht === "spiel") App.renderSpiel();
  }

  App.spielStatus = function () {
    return {
      status: stand.status, tag: stand.tag, slot: stand.slot,
      sicherheit: stand.sicherheit, raum: stand.raum,
      gegenstaende: stand.gegenstaende.length, vorfaelle: stand.vorfaelle.length
    };
  };
  App.spielDaten = function () { return App.spiel; };

  /* ---- Canvas-Zeichnung (MadTV-Look) ---- */
  function etageY(e) { return HUD_H + (3 - e) * ETAGEN_H; }

  function zeichnen() {
    var canvas = document.getElementById("spiel-canvas");
    if (!canvas || !canvas.getContext) return;
    var ctx = canvas.getContext("2d");
    if (!ctx) return;
    rahmen += 1;

    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    /* Himmel/Gebaeude */
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

    /* HUD */
    ctx.fillStyle = "#111827";
    ctx.fillRect(0, 0, CANVAS_W, HUD_H - 6);
    var r = regeln();
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 16px sans-serif";
    ctx.fillText("Tag " + stand.tag + "/" + r.tage + "  \u00b7  Zeitfenster " + stand.slot + "/" + r.slotsProTag, 14, 24);
    ctx.fillText("Sicherheit: " + stand.sicherheit + "%", 300, 24);
    /* Sicherheitsbalken */
    ctx.fillStyle = "#334155";
    ctx.fillRect(300, 32, 260, 12);
    ctx.fillStyle = stand.sicherheit >= r.auditSchwelle ? "#059669" : (stand.sicherheit < 40 ? "#dc2626" : "#f59e0b");
    ctx.fillRect(300, 32, Math.round(260 * stand.sicherheit / 100), 12);
    ctx.fillStyle = "#94a3b8";
    ctx.font = "12px sans-serif";
    ctx.fillText("Ziel: " + r.auditSchwelle + "% bis zum Audit \u00b7 Nachweise: " + stand.gegenstaende.length, 600, 24);
    ctx.fillText("Offene Vorfaelle: " + stand.vorfaelle.length, 600, 40);

    /* Etagen + Raeume */
    App.spiel.raeume.forEach(function (raum) {
      var y = etageY(raum.etage);
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(0, y, CANVAS_W, ETAGEN_H - 6);
      var istHier = stand.raum === raum.id;
      var fertig = (raum.aktionen || []).every(function (a) { return erledigt(a.id); });
      var dringend = stand.vorfaelle.some(function (v) { return v.raum === raum.id; });
      ctx.fillStyle = istHier ? "#3730a3" : (fertig ? "#064e3b" : "#334155");
      ctx.fillRect(raum.xpos, y + 6, raum.breite, ETAGEN_H - 20);
      ctx.strokeStyle = dringend ? "#f59e0b" : (istHier ? "#818cf8" : "#475569");
      ctx.lineWidth = dringend ? 4 : 2;
      ctx.strokeRect(raum.xpos, y + 6, raum.breite, ETAGEN_H - 20);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 14px sans-serif";
      ctx.fillText(raum.name, raum.xpos + 12, y + 26);
      ctx.font = "16px sans-serif";
      ctx.fillText(raum["npc-emoji"] || "", raum.xpos + raum.breite - 34, y + 28);
      ctx.fillStyle = "#94a3b8";
      ctx.font = "11px sans-serif";
      var statusText = dringend ? "EILFALL!" : (fertig ? "abgeschlossen" : (istHier ? "du bist hier" : ""));
      ctx.fillText(statusText, raum.xpos + 12, y + 44);
    });

    /* Aufzug */
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(0, HUD_H - 6, 70, 4 * ETAGEN_H);
    ctx.fillStyle = "#475569";
    ctx.fillRect(16, HUD_H, 34, 4 * ETAGEN_H - 10);
    ctx.fillStyle = "#94a3b8";
    ctx.font = "bold 12px sans-serif";
    ctx.save();
    ctx.translate(33, HUD_H + 160);
    ctx.fillText("AUFZUG", 0, 0);
    ctx.restore();

    /* Spielfigur bewegen + zeichnen */
    if (spieler.etage !== ziel.etage) {
      if (Math.abs(spieler.x - AUFZUG_X) < 5) {
        spieler.etage = ziel.etage; /* Aufzugfahrt */
      } else {
        spieler.x += spieler.x < AUFZUG_X ? 4 : -4;
      }
    } else if (Math.abs(spieler.x - ziel.x) > 5) {
      spieler.x += spieler.x < ziel.x ? 4 : -4;
    }
    var py = etageY(spieler.etage);
    ctx.fillStyle = "#22d3ee";
    ctx.beginPath();
    ctx.arc(spieler.x, py + 16, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(spieler.x - 5, py + 24, 10, 14);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 10px sans-serif";
    ctx.fillText("DU", spieler.x - 8, py + 14);

    /* Ticker unten (MadTV-Laufband) */
    ctx.fillStyle = "#111827";
    ctx.fillRect(0, CANVAS_H - TICKER_H, CANVAS_W, TICKER_H);
    var laufband = stand.nachrichten.slice(0, 3).reverse().join("   +++   ");
    var offset = CANVAS_W - ((rahmen * 2) % (CANVAS_W + 900));
    ctx.fillStyle = "#fbbf24";
    ctx.font = "bold 13px sans-serif";
    ctx.fillText(laufband, offset, CANVAS_H - 8);

    /* Animations-Loop nur solange die Ansicht aktiv ist */
    if (aktiv && stand.status === "laeuft" && App.ansicht === "spiel") {
      window.requestAnimationFrame(zeichnen);
    } else {
      aktiv = false;
    }
  }

  /* ---- HTML-Bereich: Raeume pro Etage + Aktionen ---- */
  function raumButtonsRendern(box) {
    var etagen = [3, 2, 1, 0];
    etagen.forEach(function (e) {
      var zeile = el("div", "spiel-etage-zeile");
      zeile.appendChild(el("span", "spiel-etage-label", e === 0 ? "EG" : e + ". OG"));
      App.spiel.raeume.filter(function (r) { return r.etage === e; }).forEach(function (r) {
        var b = el("button", "spiel-raum-btn" + (stand.raum === r.id ? " is-aktiv" : ""));
        b.type = "button";
        b.dataset.raumId = r.id;
        var dringend = stand.vorfaelle.some(function (v) { return v.raum === r.id; });
        b.textContent = (dringend ? "\u26a0 " : "") + r.name;
        b.addEventListener("click", function () { raumWechseln(r.id); });
        zeile.appendChild(b);
      });
      box.appendChild(zeile);
    });
  }

  function aktionenRendern(box, raum) {
    /* Dringende Vorfaelle zuerst */
    stand.vorfaelle.filter(function (v) { return v.raum === raum.id; }).forEach(function (v) {
      var wrap = el("div", "spiel-aktion ist-dringend");
      var knopf = el("button", "spiel-aktion-btn");
      knopf.type = "button";
      knopf.textContent = "\u26a0 " + v.titel + " (faellig bis Tag " + v.faelligTag + ")";
      knopf.addEventListener("click", function () { vorfallLoesen(v); });
      wrap.appendChild(knopf);
      wrap.appendChild(el("p", "spiel-aktion-hinweis", "Offener Vorfall senkt sonst weiter das Sicherheits-Level!"));
      box.appendChild(wrap);
    });
    (raum.aktionen || []).forEach(function (a) {
      var frei = aktionFrei(a);
      var wrap = el("div", "spiel-aktion" + (erledigt(a.id) ? " ist-erledigt" : "") + (frei ? "" : " ist-gesperrt"));
      var knopf = el("button", "spiel-aktion-btn");
      knopf.type = "button";
      knopf.disabled = !frei || erledigt(a.id);
      knopf.textContent = erledigt(a.id) ? "\u2713 " + a.titel : (frei ? a.titel : "\ud83d\udd12 " + a.titel);
      knopf.addEventListener("click", function () { aktionAusfuehren(a); });
      wrap.appendChild(knopf);
      if (!frei && !erledigt(a.id)) {
        wrap.appendChild(el("p", "spiel-aktion-hinweis", a.gesperrtText || "Noch nicht moeglich."));
      }
      if (erledigt(a.id)) {
        wrap.appendChild(el("p", "spiel-aktion-ergebnis", a.ergebnis));
      }
      var normZeile = el("div", "spiel-aktion-normen");
      Object.keys(a.normRefs || {}).forEach(function (normId) {
        var meta = App.normMeta[normId];
        if (!meta) return;
        var chip = el("button", "spiel-norm-chip");
        chip.type = "button";
        chip.style.setProperty("--norm-farbe", meta.farbe);
        chip.textContent = meta.name.replace("ISO/IEC", "ISO") + " " + a.normRefs[normId];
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

  App.renderSpiel = function () {
    var box = document.getElementById("spiel-container");
    if (!box) return;
    var daten = App.spiel;
    box.innerHTML = "";
    if (!daten || !daten.raeume) {
      box.appendChild(el("p", "spiel-fehler", "Spiel konnte nicht geladen werden."));
      return;
    }
    var raum = raumById(stand.raum);

    var kopf = el("header", "spiel-kopf");
    kopf.appendChild(el("h2", "spiel-titel", daten.titel));
    kopf.appendChild(el("p", "spiel-einleitung",
      "MadTV-Stil: Lauf durchs Haus, erledige Aufgaben im richtigen Zeitfenster, reagiere auf Eilmeldungen im Ticker - und bestaeh den Audit mit mindestens " + regeln().auditSchwelle + "% Sicherheits-Level."));
    var statusZeile = el("p", "spiel-status",
      "Tag " + stand.tag + "/" + regeln().tage + " \u00b7 Zeitfenster " + stand.slot + "/" + regeln().slotsProTag +
      " \u00b7 Sicherheit: " + stand.sicherheit + "% \u00b7 Nachweise: " + stand.gegenstaende.length);
    kopf.appendChild(statusZeile);
    var neu = el("button", "ctrl-btn spiel-neu");
    neu.type = "button";
    neu.textContent = "Neu starten";
    neu.addEventListener("click", function () {
      stand = neuStand();
      spieler = { etage: 0, x: 390 };
      ziel = { etage: 0, x: 390 };
      meldung = "";
      speichern();
      App.renderSpiel();
    });
    kopf.appendChild(neu);
    box.appendChild(kopf);

    /* Ende? */
    if (stand.status !== "laeuft") {
      var ende = el("div", "spiel-sieg" + (stand.status === "verloren" ? " ist-verloren" : ""));
      if (stand.status === "gewonnen") {
        ende.appendChild(el("h3", "spiel-sieg-titel", "\u2b50 AUDIT BESTANDEN - ISMS zertifizierungsbereit!"));
        ende.appendChild(el("p", "spiel-sieg-text",
          "Sicherheits-Level " + stand.sicherheit + "% am Tag " + stand.tag + ": Leitpolitik, Risikoregister, KPIs, Richtlinie, Backup-Nachweis und Notfallplan - der komplette PDCA-Kreis. Genau so laeuft ein echter ISMS-Aufbau."));
      } else {
        ende.appendChild(el("h3", "spiel-sieg-titel", "AUDIT NICHT BESTANDEN"));
        ende.appendChild(el("p", "spiel-sieg-text",
          "Sicherheits-Level " + stand.sicherheit + "% - zu niedrig (Ziel: " + regeln().auditSchwelle + "%) oder Kernnachweise fehlen (Risikoregister/Leitpolitik). Neustart?"));
      }
      box.appendChild(ende);
    }

    var flaeche = el("div", "spiel-flaeche");
    var links = el("div", "spiel-links");

    /* Canvas-Hochhaus */
    var canvasWrap = el("div", "spiel-canvas-wrap");
    var canvas = document.createElement("canvas");
    canvas.id = "spiel-canvas";
    canvas.className = "spiel-canvas";
    canvas.width = CANVAS_W;
    canvas.height = CANVAS_H;
    canvasWrap.appendChild(canvas);
    links.appendChild(canvasWrap);

    /* Etagen-Buttons (Bedienung & Barrierefreiheit) */
    var raumNav = el("div", "spiel-raum-nav");
    raumButtonsRendern(raumNav);
    links.appendChild(raumNav);

    /* Nachrichten-Ticker als Liste */
    var news = el("div", "spiel-news");
    news.appendChild(el("h3", "spiel-news-titel", "Eilmeldungen"));
    stand.nachrichten.forEach(function (n) {
      news.appendChild(el("p", "spiel-news-item", n));
    });
    links.appendChild(news);

    var inventar = el("div", "spiel-inventar");
    inventar.appendChild(el("h3", "spiel-inventar-titel", "Nachweise (" + stand.gegenstaende.length + ")"));
    stand.gegenstaende.forEach(function (g) {
      inventar.appendChild(el("span", "spiel-inventar-chip", "\u2713 " + (daten.gegenstaende[g] || g)));
    });
    links.appendChild(inventar);
    flaeche.appendChild(links);

    var rechts = el("div", "spiel-rechts");
    rechts.appendChild(el("p", "spiel-raum-kicker", "Du bist im Raum"));
    rechts.appendChild(el("h3", "spiel-raum-titel", raum.name));
    rechts.appendChild(el("p", "spiel-raum-text", raum.beschreibung));
    rechts.appendChild(el("p", "spiel-raum-npc", "\ud83d\udc64 " + raum.npc.name + " \u00b7 " + raum.npc.rolle));
    var aktionenBox = el("div", "spiel-aktionen");
    aktionenRendern(aktionenBox, raum);
    rechts.appendChild(aktionenBox);
    if (meldung) rechts.appendChild(el("p", "spiel-meldung", meldung));
    flaeche.appendChild(rechts);
    box.appendChild(flaeche);

    /* Canvas-Loop starten */
    aktiv = App.ansicht === "spiel";
    if (aktiv) zeichnen();
  };

  laden();
})();
