(function () {
  "use strict";

  /* === ISMS-Quest Arcade (MadTV-inspiriert, eigene Grafiken) ===
     Steuerung: Pfeiltasten / WASD laufen, im Aufzug hoch/runter, E = interagieren.
     Klick auf Raum schickt die Figur automatisch dorthin.
     Zeit: kontinuierliche Uhr 8:00-18:00, Aktionen kosten je 2 Stunden,
     Tagende mit Zusammenfassung, Vorfaelle per Eilmeldung im Ticker.
     Audit am Tag 30 oder per GF-Review. Spielstand lokal gespeichert. */

  var SPEICHER = "normen-atlas-spiel5";
  var HIGHSCORE = "normen-atlas-highscore";
  var ANGEBOTE_PRO_TAG = 3;
  var CANVAS_W = 900;
  var HUD_H = 54;
  var ETAGEN_H = 86;
  var TICKER_H = 28;
  var ETAGEN = 4;
  var CANVAS_H = HUD_H + ETAGEN * ETAGEN_H + TICKER_H;
  var AUFZUG_VON = 14, AUFZUG_BIS = 68;   /* Aufzugschacht links */
  var SPIELFELD_VON = AUFZUG_VON;          /* begehbar inkl. Schacht (Aufzug!) */
  var SPIELFELD_BIS = 888;
  var UHR_START = 8 * 60;                   /* 08:00 in Minuten */
  var UHR_ENDE = 18 * 60;                   /* 18:00 */
  var ZEIT_PRO_FRAME = 0.12;                /* Spielminuten pro Frame */
  var AKTION_STUNDEN = 2;

  var stand = null;
  var spieler = { etage: 0, x: 390, blick: 1, schritt: 0, laeuft: false };
  var aufzugEtage = 0;
  var aufzugFahrt = null;
  var ziel = null;                          /* {etage, x} fuer Klick-Navigation */
  var tasten = {};
  var rahmen = 0;
  var aktiv = false;
  var meldung = "";
  var dialogOffen = false;
  var schreibTimer = null;
  var pausiert = false;
  var hilfeOffen = false;

  /* ---------------- Story-Engine: Kapitel als Cutscenes ----------------
     Trigger: "intro", "phase:<n>" (Phase n abgeschlossen), "ende:gewonnen", "ende:verloren" */
  var storyWarteschlange = [];
  var storySzeneIndex = 0;

  /* ---------------- Papers-Please-Fallmodus: Entscheidungen mit Konsequenzen ---------------- */
  var fallOffen = null;   /* aktuell bearbeiteter Fall */
  var fallErgebnis = null;

  function fallAktiv() { return !!fallOffen; }

  function fallSpawn() {
    /* Deterministisch: Tag 2 kommt der erste Fall; danach zufaelllig, max. 2 offen */
    var pool = (App.spiel.faelle || []).filter(function (f) {
      return (stand.faelleErledigt || []).indexOf(f.id) === -1 &&
        !stand.faelle.some(function (o) { return o.id === f.id; });
    });
    if (!pool.length || stand.faelle.length >= 2) return;
    var fall = null;
    if (stand.tag === 2) {
      fall = pool[0];
    } else if (Math.random() * 100 < 45) {
      fall = pool[Math.floor(Math.random() * pool.length)];
    }
    if (!fall) return;
    stand.faelle.push({ id: fall.id });
    nachricht("NEUER FALL im Posteingang: " + fall.titel);
    App.toast("Posteingang: " + fall.titel);
  }

  function fallFinden(id) {
    return (App.spiel.faelle || []).filter(function (f) { return f.id === id; })[0] || null;
  }

  function fallOeffnen(id) {
    if (stand.status !== "laeuft" || pausiert || storyAktiv() || dialogOffen || hilfeOffen) return;
    var fall = fallFinden(id);
    if (!fall) return;
    fallOffen = fall;
    fallErgebnis = null;
    App.renderSpiel();
  }

  function fallEntscheiden(option) {
    var fall = fallOffen;
    if (!fall || fallErgebnis) return;
    stand.faelle = stand.faelle.filter(function (x) { return x.id !== fall.id; });
    stand.faelleErledigt = stand.faelleErledigt || [];
    stand.faelleErledigt.push(fall.id);
    stand.budget += (option.budget || 0);
    sicherheitAendern(option.sicherheit || 0);
    rufAendern(option.ruf || 0);
    nachricht("Fall entschieden: " + fall.titel + " - " + (option.korrekt ? "KORREKT" : "Problemfall"));
    fallErgebnis = option;
    zeitVerbrauchen(AKTION_STUNDEN * 60);
    speichern();
    App.renderSpiel();
  }

  function fallSchliessen() {
    fallOffen = null;
    fallErgebnis = null;
    App.renderSpiel();
  }

  function storyAktiv() { return storyWarteschlange.length > 0; }

  function storyTrigger(trigger) {
    var kapitel = (App.spiel.story || []).filter(function (k) {
      return k.trigger === trigger && (stand.storyGesehen || []).indexOf(k.id) === -1;
    })[0];
    if (!kapitel) return;
    stand.storyGesehen = stand.storyGesehen || [];
    stand.storyGesehen.push(kapitel.id);
    storyWarteschlange.push(kapitel);
    storySzeneIndex = 0;
    speichern();
  }

  function storyWeiter() {
    var kapitel = storyWarteschlange[0];
    if (!kapitel) { App.renderSpiel(); return; }
    if (storySzeneIndex < kapitel.szenen.length - 1) {
      storySzeneIndex += 1;
    } else {
      storyWarteschlange.shift();
      storySzeneIndex = 0;
    }
    App.renderSpiel();
  }

  /* Designer-Grafiken (lazy geladen, mit Fallback auf prozedurale Zeichnung) */
  var grafiken = {};   /* id -> { img, ok } */
  function grafikLaden(id, src) {
    if (grafiken[id]) return grafiken[id];
    var eintrag = { img: null, ok: false };
    grafiken[id] = eintrag;
    try {
      /* eslint-disable-next-line no-undef */
      var img = (typeof Image !== "undefined") ? new Image() : null;
      if (img) {
        img.onload = function () { eintrag.ok = true; };
        img.src = src;
        eintrag.img = img;
      }
    } catch (e) { /* Fallback: prozedural zeichnen */ }
    return eintrag;
  }
  function grafik(id, src) {
    return grafikLaden(id, src).ok ? grafiken[id].img : null;
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function neuStand() {
    var s = {
      version: 5, status: "laeuft", tag: 1, uhr: UHR_START,
      sicherheit: 35, ruf: ((App.spiel || {}).spielregeln || {}).startRuf || 50,
      charakter: "m", storyGesehen: [], faelle: [], faelleErledigt: [],
      raum: "halle", gegenstaende: [], erledigt: [],
      vorfaelle: [], nachrichten: ["Tag 1: Du uebernimmst die Informationssicherheit. Viel Glueck!"],
      budget: ((App.spiel || {}).oekonomie || {}).startBudget || 50000,
      gekauft: [], angebote: [], termineErledigt: []
    };
    s.angebote = marktAlle();
    return s;
  }

  /* MadTV-Prinzip "Film-Agentur": jeden Tag nur ein Teil des Angebots verfuegbar */
  function marktAlle() {
    return (((App.spiel || {}).markt) || []).map(function (m) { return m.id; });
  }
  function angeboteBestimmen() {
    var rest = marktAlle().filter(function (id) {
      return stand.gekauft.indexOf(id) === -1 && stand.angebote.indexOf(id) === -1;
    });
    /* bisherige Angebote bleiben, bis max. ANGEBOTE_PRO_TAG, Rest wird aufgefuellt */
    var neu = stand.angebote.filter(function (id) { return stand.gekauft.indexOf(id) === -1; });
    neu = neu.slice(0, ANGEBOTE_PRO_TAG);
    while (neu.length < ANGEBOTE_PRO_TAG && rest.length) {
      var i = Math.floor(Math.random() * rest.length);
      neu.push(rest[i]);
      rest.splice(i, 1);
    }
    stand.angebote = neu;
  }

  /* MadTV-Prinzip "schlechter Ruf = teurer Zugang": Preis-Malus bei Ruf unter 50 */
  function marktpreis(m) {
    return Math.round(m.kosten * (1 + Math.max(0, 50 - stand.ruf) / 100));
  }
  function imAngebot(m) {
    return stand.angebote.indexOf(m.id) !== -1 || stand.gekauft.indexOf(m.id) !== -1;
  }

  /* MadTV-Prinzip "Live-Sendung mit Sendetermin": Termine mit Konventionalstrafe */
  function aktiveTermine() {
    return (App.spiel.termine || []).filter(function (t) {
      return stand.tag % t.alleTage === 0 &&
        stand.termineErledigt.indexOf(t.id + ":" + stand.tag) === -1;
    });
  }
  function rufAendern(delta) {
    stand.ruf = Math.max(0, Math.min(100, stand.ruf + delta));
  }

  function terminWahrnehmen(t) {
    stand.termineErledigt.push(t.id + ":" + stand.tag);
    sicherheitAendern(t.bonus);
    rufAendern(t.ruf);
    meldung = "Termin wahrgenommen: " + t.titel + " (Sicherheit +" + t.bonus + "%, Ruf +" + t.ruf + ")";
    nachricht("Termin erledigt: " + t.titel);
    zeitVerbrauchen(AKTION_STUNDEN * 60);
    speichern();
    dialogSchliessen();
    if (App.ansicht === "spiel") App.renderSpiel();
  }

  function laden() {
    try {
      var roh = window.localStorage.getItem(SPEICHER);
      if (roh) {
        var s = JSON.parse(roh);
        if (s && s.version === 5 && s.status === "laeuft") { stand = s; return; }
      }
    } catch (e) { /* ignore */ }
    stand = neuStand();
  }
  function speichern() {
    try { window.localStorage.setItem(SPEICHER, JSON.stringify(stand)); } catch (e) { /* optional */ }
  }

  function hat(g) { return stand.gegenstaende.indexOf(g) !== -1; }
  function erledigt(id) { return stand.erledigt.indexOf(id) !== -1; }
  function regeln() {
    return App.spiel.spielregeln || { tage: 30, schadenVorfall: 6, bonusVorfallBeheben: 6,
      sicherheitProAktion: 7, auditSchwelle: 70, vorfallWahrscheinlichkeit: 45 };
  }
  function oeko() {
    return App.spiel.oekonomie || { startBudget: 50000, betriebskostenProTag: 4000,
      einnahmeJeSicherheitsPunkt: 260, sicherheitsVerfallProTag: 1,
      vorfallKosten: 5000, insolvenzGrenze: -20000 };
  }
  function laufendeKosten() {
    var summe = 0;
    (App.spiel.markt || []).forEach(function (m) {
      if (stand.gekauft.indexOf(m.id) !== -1) summe += m.laufend;
    });
    return summe;
  }
  function euro(n) { return (n < 0 ? "-" : "") + "\u20ac" + Math.abs(Math.round(n)).toLocaleString("de-DE"); }
  /* Markt-Icons aus Designer-Grafiken (Schluessel: Massnahmen-ID) */
  var MARKT_ICONS = {
    "m-mfa": "icon-mfa", "m-vers": "icon-vers", "m-log": "icon-log",
    "m-red": "icon-red", "m-aware": "icon-aware", "m-zutritt": "icon-zutritt",
    "m-avv": "icon-avv", "m-loesch": "icon-loesch"
  };
  function marktIcon(m) {
    var icon = MARKT_ICONS[m.id];
    if (!icon) return null;
    return grafik(icon, "spiel-assets/" + icon + ".png");
  }

  function raumById(id) {
    var t = App.spiel.raeume.filter(function (r) { return r.id === id; });
    return t[0] || App.spiel.raeume[0];
  }
  function raumAmOrt(etage, x) {
    var treffer = App.spiel.raeume.filter(function (r) {
      return r.etage === etage && x >= r.xpos && x <= r.xpos + r.breite;
    });
    return treffer[0] || null;
  }
  function nachricht(text) {
    stand.nachrichten.unshift("Tag " + stand.tag + ": " + text);
    if (stand.nachrichten.length > 8) stand.nachrichten.length = 8;
  }
  function sicherheitAendern(delta) {
    stand.sicherheit = Math.max(0, Math.min(100, stand.sicherheit + delta));
  }
  function uhrText() {
    var h = Math.floor(stand.uhr / 60), m = Math.floor(stand.uhr % 60);
    return (h < 10 ? "0" : "") + h + ":" + (m < 10 ? "0" : "") + m;
  }

  /* ---------------- Zeit & Tagesablauf ---------------- */
  function zeitVerbrauchen(minuten) {
    stand.uhr += minuten;
    if (stand.uhr >= UHR_ENDE) tagEnde();
    speichern();
  }

  function tagEnde() {
    var o = oeko();
    stand.uhr = UHR_START;
    /* Sicherheits-Verfall (Entropie): Sicherheit sinkt, wenn nichts passiert */
    sicherheitAendern(-o.sicherheitsVerfallProTag);
    /* Tagesbilanz: Einnahmen folgen dem Sicherheits-Level (wie Quoten -> Werbegeld) */
    var einnahmen = Math.round(stand.sicherheit * o.einnahmeJeSicherheitsPunkt);
    var laufend = laufendeKosten();
    stand.budget += einnahmen - o.betriebskostenProTag - laufend;
    nachricht("Tagesbilanz: +" + euro(einnahmen) + " Einnahmen, -" + euro(o.betriebskostenProTag + laufend) +
      " Kosten (Sicherheit " + stand.sicherheit + "%)");
    /* MadTV-Prinzip "Konventionalstrafe": verpasste Termine kosten Geld und Ruf */
    var verpasst = aktiveTermine();
    verpasst.forEach(function (t) {
      stand.budget -= t.strafeBudget;
      rufAendern(-10);
      nachricht("KONVENTIONALSTRAFE: " + t.titel + " verpasst (-" + euro(t.strafeBudget) + ", Ruf -10)");
    });
    if (stand.budget < o.insolvenzGrenze) {
      stand.status = "verloren";
      nachricht("INSOLVENZ: Das Budget ist auf " + euro(stand.budget) + " gefallen. Vorhang!");
      highscoreSpeichern();
      speichern();
      dialogSchliessen();
      if (App.ansicht === "spiel") App.renderSpiel();
      return;
    }
    stand.tag += 1;
    tagBeginn();
    if (stand.tag > regeln().tage) { audit(); return; }
    App.toast("Tag " + stand.tag + ": Budget " + euro(stand.budget) + " \u00b7 Sicherheit " + stand.sicherheit + "%");
    speichern();
  }

  function tagBeginn() {
    var r = regeln();
    var uebrig = [];
    stand.vorfaelle.forEach(function (v) {
      if (v.faelligTag < stand.tag) {
        sicherheitAendern(-r.schadenVorfall);
        rufAendern(-5);
        nachricht("Vorfall NICHT behandelt: " + v.titel + " (-" + r.schadenVorfall + "% Sicherheit, Ruf -5)");
      } else uebrig.push(v);
    });
    stand.vorfaelle = uebrig;
    /* MadTV-Prinzip "Auktion": Markt-Angebot rotiert taeglich */
    angeboteBestimmen();
    var heutige = aktiveTermine();
    heutige.forEach(function (t) {
      nachricht("Termin heute: " + t.titel + " (Raum " + t.raum + ") - nicht versaumen!");
    });
    /* Papers-Please: taeglich neuer Fall im Posteingang */
    if (stand.tag > 1) fallSpawn();
    if (stand.tag <= regeln().tage && stand.status === "laeuft" &&
        Math.random() * 100 < r.vorfallWahrscheinlichkeit) {
      var pool = App.spiel.vorfaelle.filter(function (v) {
        return !stand.vorfaelle.some(function (o) { return o.id === v.id; });
      });
      if (pool.length) {
        var v = pool[Math.floor(Math.random() * pool.length)];
        stand.vorfaelle.push({ id: v.id, raum: v.raum, titel: v.titel, news: v.news, faelligTag: stand.tag + 2 });
        sicherheitAendern(-r.schadenVorfall);
        stand.budget -= oeko().vorfallKosten;
        nachricht(v.news + " (-" + r.schadenVorfall + "%)");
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
      nachricht("AUDIT NICHT BESTANDEN (Sicherheit " + stand.sicherheit + "%).");
    }
    storyTrigger(stand.status === "gewonnen" ? "ende:gewonnen" : "ende:verloren");
    highscoreSpeichern();
    speichern();
    dialogSchliessen();
    if (App.ansicht === "spiel") App.renderSpiel();
  }

  /* ---------------- Aktionen ---------------- */
  /* MadTV-Prinzip "Einschaltquoten blechen": Highscore-Liste lokal speichern */
  function scoreRechnen() {
    return Math.round(stand.sicherheit * 1000 + Math.max(0, stand.budget) / 10 + stand.ruf * 20);
  }
  function highscoreSpeichern() {
    try {
      var roh = window.localStorage.getItem(HIGHSCORE);
      var liste = roh ? JSON.parse(roh) : [];
      if (!(liste instanceof Array)) liste = [];
      liste.push({ score: scoreRechnen(), tag: stand.tag, ruf: stand.ruf,
        sicherheit: stand.sicherheit, gewonnen: stand.status === "gewonnen" });
      liste.sort(function (a, b) { return b.score - a.score; });
      if (liste.length > 5) liste.length = 5;
      window.localStorage.setItem(HIGHSCORE, JSON.stringify(liste));
    } catch (e) { /* optional */ }
  }
  function highscoreLesen() {
    try {
      var roh = window.localStorage.getItem(HIGHSCORE);
      var liste = roh ? JSON.parse(roh) : [];
      return (liste instanceof Array) ? liste : [];
    } catch (e) { return []; }
  }

  /* ---------------- ISMS-Aufbau-Phasen (echte Reihenfolge als Spiellogik) ---------------- */
  function phasenListe() { return ((App.spiel || {}).phasen) || []; }

  function phaseVonAktion(id) {
    var liste = phasenListe();
    for (var i = 0; i < liste.length; i++) {
      if ((liste[i].aktionen || []).indexOf(id) !== -1) return i;
    }
    return 0;
  }

  /* Phase ist komplett, wenn alle ihre Aktionen erledigt sind */
  function phaseKomplett(p) {
    return (p.aktionen || []).every(erledigt);
  }

  /* Aktuelle Phase = erste unvollstaendige (diese und alle frueheren sind spielbar) */
  function aktuellePhase() {
    var liste = phasenListe();
    for (var i = 0; i < liste.length; i++) {
      if (!phaseKomplett(liste[i])) return i;
    }
    return liste.length; /* alles fertig */
  }

  function aktionFrei(a) {
    if (phasenListe().length && phaseVonAktion(a.id) > aktuellePhase()) return false;
    return !erledigt(a.id) && (a.braucht || []).every(hat);
  }

  function aktionSperrtext(a) {
    if (phasenListe().length && phaseVonAktion(a.id) > aktuellePhase()) {
      var aktuell = phasenListe()[aktuellePhase()];
      return "Aufbau-Reihenfolge: Erst Phase '" + aktuell.name + "' abschliessen (" + aktuell.kapitel + ").";
    }
    return a.gesperrtText || "Voraussetzungen fehlen.";
  }

  function aktionAusfuehren(a) {
    if (stand.status !== "laeuft" || erledigt(a.id) || !aktionFrei(a)) return;
    if (stand.budget < (a.kosten || 0)) {
      meldung = "Budget reicht nicht: benoetigt " + euro(a.kosten || 0) + ", vorhanden " + euro(stand.budget) + ".";
      if (App.ansicht === "spiel") App.renderSpiel();
      return;
    }
    var r = regeln();
    stand.budget -= (a.kosten || 0);
    stand.erledigt.push(a.id);
    if (a.gibt && !hat(a.gibt)) stand.gegenstaende.push(a.gibt);
    /* Phasen-Abschluss: Bonus + Ansage, wenn eine Aufbau-Phase komplett ist */
    var phaseDanach = phaseVonAktion(a.id);
    var phase = phasenListe()[phaseDanach];
    if (phase && phaseKomplett(phase)) {
      stand.budget += 5000;
      rufAendern(5);
      nachricht("PHASE ABGESCHLOSSEN: " + phase.name + " (+5.000 Bonus, Ruf +5)");
      App.toast("Phase fertig: " + phase.name + " - naechste Aufbaustufe freigeschaltet!");
      storyTrigger("phase:" + (phaseDanach + 1));
    }
    var gewinn = a.istVorfall ? r.bonusVorfallBeheben : r.sicherheitProAktion;
    sicherheitAendern(gewinn);
    rufAendern(a.ruf !== undefined ? a.ruf : 3);
    meldung = a.ergebnis + " (Sicherheit +" + gewinn + "%, Ruf +" + (a.ruf !== undefined ? a.ruf : 3) +
      ", -" + AKTION_STUNDEN + "h)";
    nachricht("Erledigt: " + a.titel);
    if (a.id === "a-gf-review") { audit(); return; }
    zeitVerbrauchen(AKTION_STUNDEN * 60);
    speichern();
    dialogSchliessen();
    if (App.ansicht === "spiel") App.renderSpiel();
  }

  function massnahmeKaufen(m) {
    if (stand.status !== "laeuft") return;
    if (stand.gekauft.indexOf(m.id) !== -1) return;
    if (!imAngebot(m)) {
      meldung = m.name + " ist heute nicht im Angebot - morgen bietet der Markt wieder anderes.";
      if (App.ansicht === "spiel") App.renderSpiel();
      return;
    }
    var preis = marktpreis(m);
    if (stand.budget < preis) {
      meldung = "Zu teuer: " + m.name + " kostet " + euro(preis) + " (Ruf-Malus " +
        (preis > m.kosten ? euro(preis - m.kosten) : "0") + "), vorhanden " + euro(stand.budget) + ".";
      if (App.ansicht === "spiel") App.renderSpiel();
      return;
    }
    stand.budget -= preis;
    stand.gekauft.push(m.id);
    sicherheitAendern(m.sicherheit);
    rufAendern(2);
    meldung = m.name + " eingefuehrt: +" + m.sicherheit + "% Sicherheit, einmalig " + euro(preis) +
      (preis > m.kosten ? " (inkl. " + euro(preis - m.kosten) + " Ruf-Malus)" : "") +
      ", laufend " + euro(m.laufend) + "/Tag.";
    nachricht("Massnahme gekauft: " + m.name + " (+" + m.sicherheit + "%)");
    speichern();
    if (App.ansicht === "spiel") App.renderSpiel();
  }

  function vorfallLoesen(v) {
    var r = regeln();
    stand.vorfaelle = stand.vorfaelle.filter(function (x) { return x.id !== v.id; });
    sicherheitAendern(r.bonusVorfallBeheben);
    rufAendern(5);
    meldung = "Vorfall behandelt: " + v.titel + " (+" + r.bonusVorfallBeheben + "%, Ruf +5)";
    nachricht("Vorfall geloest: " + v.titel);
    zeitVerbrauchen(AKTION_STUNDEN * 60);
    speichern();
    dialogSchliessen();
    if (App.ansicht === "spiel") App.renderSpiel();
  }

  function raumWechseln(id) {
    if (stand.status !== "laeuft") return;
    var r = raumById(id);
    stand.raum = r.id;
    ziel = { etage: r.etage, x: r.xpos + Math.min(120, r.breite / 2) };
    meldung = "";
    speichern();
    if (App.ansicht === "spiel") App.renderSpiel();
  }

  /* Fuer Tests/Debug: Spielzeit um Stunden springen lassen (loest Tagesende aus) */
  /* ---------------- Standard-Browser-Game-Features ---------------- */
  function pauseUmschalten() {
    if (stand.status !== "laeuft") return;
    pausiert = !pausiert;
    App.toast(pausiert ? "Pause - die Uhr steht. P oder Klick zum Weiterspielen." : "Weiter geht's!");
    App.renderSpiel();
  }

  function figurWechseln() {
    stand.charakter = stand.charakter === "w" ? "m" : "w";
    speichern();
    App.toast(stand.charakter === "w" ? "Spielfigur: Frau" : "Spielfigur: Mann");
    App.renderSpiel();
  }

  function vollbildUmschalten(cWrap) {
    try {
      if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen();
      else if (cWrap.requestFullscreen) cWrap.requestFullscreen();
      else if (cWrap.webkitRequestFullscreen) cWrap.webkitRequestFullscreen();
      else App.toast("Vollbild wird von diesem Browser nicht unterstuetzt.");
    } catch (e) { App.toast("Vollbild nicht verfuegbar."); }
  }

  function steuerKnopf(cls, text, titel, fn) {
    var b = el("button", "spiel-ctrl-btn " + cls);
    b.type = "button";
    b.textContent = text;
    b.title = titel;
    b.addEventListener("click", fn);
    return b;
  }

  /* HTML-Statusbar: scharfer, barrierefreier Text statt kleiner Canvas-Schrift */
  function statusbarBauen(box) {
    var bar = el("div", "spiel-hud");
    function chip(cls, label, wert) {
      var c = el("span", "spiel-hud-chip " + cls);
      c.appendChild(el("b", "spiel-hud-label", label));
      c.appendChild(el("span", "spiel-hud-wert", wert));
      return c;
    }
    bar.appendChild(chip("ist-tag", "Tag", stand.tag + "/" + regeln().tage + " \u00b7 " + uhrText()));
    if (phasenListe().length) {
      bar.appendChild(chip("ist-phase", "Phase", Math.min(aktuellePhase() + 1, phasenListe().length) + "/" + phasenListe().length));
    }
    var sicher = chip("ist-sicherheit", "Sicherheit", stand.sicherheit + "%");
    bar.appendChild(sicher);
    var ruf = chip("ist-ruf", "Ruf", stand.ruf + "/100");
    bar.appendChild(ruf);
    bar.appendChild(chip("ist-budget", "Budget", euro(stand.budget)));
    bar.appendChild(chip("ist-klein", "Vorf\u00e4lle/Termine", stand.vorfaelle.length + "/" + aktiveTermine().length));
    box.appendChild(bar);
  }

  /* Bildschirm-Steuerung (Maus/Touch): Pfeile + E */
  function dpadBauen(box) {
    var pad = el("div", "spiel-dpad");
    [["ArrowLeft", "\u2190"], ["ArrowDown", "\u2193"], ["ArrowUp", "\u2191"], ["ArrowRight", "\u2192"]].forEach(function (paar) {
      var b = steuerKnopf("spiel-dpad-btn", paar[1], "Laufen/Aufzug", function () {
        tasten[paar[0]] = true;
        setTimeout(function () { tasten[paar[0]] = false; }, 350);
      });
      b.addEventListener("mousedown", function () { tasten[paar[0]] = true; });
      b.addEventListener("mouseup", function () { tasten[paar[0]] = false; });
      b.addEventListener("touchstart", function (ev) { if (ev && ev.preventDefault) ev.preventDefault(); tasten[paar[0]] = true; });
      b.addEventListener("touchend", function () { tasten[paar[0]] = false; });
      b.dataset.key = paar[0];
      pad.appendChild(b);
    });
    var eBtn = steuerKnopf("spiel-dpad-btn ist-e", "E", "Interagieren / sprechen", function () {
      tasten["e"] = true;
      setTimeout(function () { tasten["e"] = false; }, 200);
      interagieren();
    });
    pad.appendChild(eBtn);
    box.appendChild(pad);
  }

  App.spielZeitSpringen = function (stunden) {
    if (stand.status !== "laeuft") return;
    pausiert = false;
    stand.uhr += (stunden || 1) * 60;
    if (stand.uhr >= UHR_ENDE) tagEnde();
    else speichern();
  };

  App.spielStatus = function () {
    return { status: stand.status, tag: stand.tag, uhr: stand.uhr, sicherheit: stand.sicherheit,
      ruf: stand.ruf, raum: stand.raum, gegenstaende: stand.gegenstaende.length,
      vorfaelle: stand.vorfaelle.length, termine: aktiveTermine().length,
      budget: stand.budget, gekauft: stand.gekauft.length, angebote: stand.angebote.length,
      charakter: stand.charakter || "m", pausiert: pausiert, faelle: stand.faelle.length,
      phase: phasenListe().length ? Math.min(aktuellePhase() + 1, phasenListe().length) : 0 };
  };
  App.spielDaten = function () { return App.spiel; };

  /* ---------------- Tastatur ---------------- */
  function tasteRunter(ev) {
    if (App.ansicht !== "spiel") return;
    var zielTag = ev.target && ev.target.tagName;
    if (zielTag === "INPUT" || zielTag === "TEXTAREA" || zielTag === "SELECT") return;
    /* Standard-Browser-Game-Tasten: ESC schliesst, P pausiert, H hilft */
    if (ev.key === "Escape") {
      if (dialogOffen || hilfeOffen) { dialogSchliessen(); hilfeOffen = false; App.renderSpiel(); }
      return;
    }
    if (storyAktiv() && (ev.key === "Enter" || ev.key === " ")) { storyWeiter(); return; }
    if (ev.key === "p" || ev.key === "P") { pauseUmschalten(); return; }
    if (ev.key === "h" || ev.key === "H") { hilfeOffen = !hilfeOffen; App.renderSpiel(); return; }
    if (dialogOffen || hilfeOffen) return;
    tasten[ev.key] = true;
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " ", "e", "E"].indexOf(ev.key) !== -1) {
      ev.preventDefault();
    }
    if (ev.key === "e" || ev.key === "E" || ev.key === " ") interagieren();
  }
  function tasteHoch(ev) { tasten[ev.key] = false; }

  function tastenLesen() {
    if (dialogOffen || hilfeOffen || pausiert || storyAktiv() || fallAktiv() || stand.status !== "laeuft") { spieler.laeuft = false; return; }
    ziel = null; /* Tastatur ueberschreibt Klick-Navigation */
    var links = tasten.ArrowLeft || tasten.a || tasten.A;
    var rechts = tasten.ArrowRight || tasten.d || tasten.D;
    var hoch = tasten.ArrowUp || tasten.w || tasten.W;
    var runter = tasten.ArrowDown || tasten.s || tasten.S;
    spieler.laeuft = !!(links || rechts);
    if (links) { spieler.blick = -1; spieler.x -= 2.6; }
    if (rechts) { spieler.blick = 1; spieler.x += 2.6; }
    if (spieler.x < SPIELFELD_VON) { spieler.x = SPIELFELD_VON; }
    if (spieler.x > SPIELFELD_BIS) { spieler.x = SPIELFELD_BIS; }
    var imSchacht = spieler.x >= AUFZUG_VON && spieler.x <= AUFZUG_BIS;
    /* Aufzug: nur im Schacht, Fahrt wenn Aufzug auf unserer Etage steht */
    if (imSchacht && !aufzugFahrt && (hoch || runter)) {
      var zielEtage = spieler.etage + (hoch ? 1 : -1);
      if (zielEtage >= 0 && zielEtage < ETAGEN) {
        if (aufzugEtage === spieler.etage) {
          aufzugFahrt = { von: aufzugEtage, zu: zielEtage, p: 0, mitSpieler: true };
          nachricht("Aufzugfahrt zur Etage " + zielEtage + (zielEtage === 0 ? " (EG)" : ""));
        } else {
          aufzugFahrt = { von: aufzugEtage, zu: spieler.etage, p: 0, mitSpieler: false };
        }
      }
    }
  }

  function interagieren() {
    if (pausiert || hilfeOffen || storyAktiv() || fallAktiv() || stand.status !== "laeuft") return;
    var raum = raumAmOrt(spieler.etage, spieler.x);
    if (!raum || stand.status !== "laeuft") return;
    stand.raum = raum.id;
    dialogOeffnen(raum);
  }

  /* ---------------- Dialog (Portrait + Entscheidungen) ---------------- */
  function dialogOeffnen(raum) {
    var feld = document.getElementById("spiel-dialog");
    if (!feld) return;
    feld.innerHTML = "";
    feld.hidden = false;
    dialogOffen = true;
    var dringend = stand.vorfaelle.filter(function (v) { return v.raum === raum.id; });

    var kopf = el("div", "spiel-dialog-kopf");
    /* NPC-Portrait aus Designer-Grafik (Fallback: Emoji) */
    var portrait = el("img", "spiel-dialog-portrait-img");
    portrait.src = "spiel-assets/npc-" + raum.id + ".png";
    portrait.alt = "Portrait " + raum.npc.name;
    portrait.width = 44;
    portrait.height = 44;
    portrait.decoding = "async";
    portrait.loading = "lazy";
    kopf.appendChild(portrait);
    var info = el("div", "spiel-dialog-info");
    info.appendChild(el("strong", "spiel-dialog-name", raum.npc.name));
    info.appendChild(el("span", "spiel-dialog-rolle", raum.npc.rolle + " \u00b7 " + raum.name));
    kopf.appendChild(info);
    feld.appendChild(kopf);

    var text = el("p", "spiel-dialog-text");
    feld.appendChild(text);
    var voll = raum.beschreibung + (dringend.length ? " " + dringend[0].news + " Wir brauchen dich SOFORT!" : "");
    /* Schreibmaschinen-Effekt */
    var pos = 0;
    if (schreibTimer) clearInterval(schreibTimer);
    schreibTimer = setInterval(function () {
      pos += 2;
      text.textContent = voll.slice(0, pos);
      if (pos >= voll.length) { clearInterval(schreibTimer); schreibTimer = null; }
    }, 12);

    var wahl = el("div", "spiel-dialog-wahl");
    (App.spiel.markt || []).filter(function (m) { return m.raum === raum.id; }).forEach(function (m) {
      var gekauft = stand.gekauft.indexOf(m.id) !== -1;
      var angebot = imAngebot(m);
      var b = el("button", "spiel-dialog-btn ist-kauf");
      b.type = "button";
      if (gekauft) {
        b.disabled = true;
        b.textContent = "\u2713 " + m.name + " (aktiv)";
      } else if (!angebot) {
        b.disabled = true;
        b.textContent = "\u23f3 " + m.name + " \u2013 heute nicht im Angebot";
        b.title = "Der Markt bietet jeden Tag nur wenige Massnahmen an. Morgen koordiniert der Markt neu!";
      } else {
        b.textContent = "\ud83d\udcb0 " + m.name + " \u2013 " + euro(marktpreis(m)) + " (+" + m.sicherheit + "%, laufend " + euro(m.laufend) + "/Tag)";
        b.title = m.beschreibung;
        b.addEventListener("click", function () { massnahmeKaufen(m); });
      }
      var ik = marktIcon(m);
      if (ik && !gekauft && angebot) {
        var iconEl = el("img", "spiel-btn-icon");
        iconEl.src = "spiel-assets/" + MARKT_ICONS[m.id] + ".png";
        iconEl.alt = "";
        iconEl.width = 18;
        iconEl.height = 18;
        b.insertBefore(iconEl, b.firstChild);
      }
      wahl.appendChild(b);
    });
    aktiveTermine().filter(function (t) { return t.raum === raum.id; }).forEach(function (t) {
      var b = el("button", "spiel-dialog-btn ist-dringend");
      b.type = "button";
      b.textContent = "\ud83d\udcc5 " + t.titel;
      b.title = t.beschreibung;
      b.addEventListener("click", function () { terminWahrnehmen(t); });
      wahl.appendChild(b);
    });
    dringend.forEach(function (v) {
      var b = el("button", "spiel-dialog-btn ist-dringend");
      b.type = "button";
      b.textContent = "\u26a0 " + v.titel;
      b.addEventListener("click", function () { vorfallLoesen(v); });
      wahl.appendChild(b);
    });
    (raum.aktionen || []).forEach(function (a) {
      var b = el("button", "spiel-dialog-btn");
      b.type = "button";
      if (!aktionFrei(a)) {
        b.disabled = true;
        b.textContent = "\ud83d\udd12 " + a.titel;
        b.title = aktionSperrtext(a);
      } else if (erledigt(a.id)) {
        b.disabled = true;
        b.textContent = "\u2713 " + a.titel;
      } else {
        b.textContent = a.titel;
        b.title = "Kosten: " + AKTION_STUNDEN + " Stunden";
        b.addEventListener("click", function () { aktionAusfuehren(a); });
      }
      wahl.appendChild(b);
    });
    var zu = el("button", "spiel-dialog-btn ist-zu");
    zu.type = "button";
    zu.textContent = "Spaeter (ESC)";
    zu.addEventListener("click", function () { dialogSchliessen(); });
    wahl.appendChild(zu);
    feld.appendChild(wahl);
  }

  function dialogSchliessen() {
    if (schreibTimer) { clearInterval(schreibTimer); schreibTimer = null; }
    var feld = document.getElementById("spiel-dialog");
    if (feld) { feld.hidden = true; feld.innerHTML = ""; }
    dialogOffen = false;
  }

  document.addEventListener("keydown", tasteRunter);
  document.addEventListener("keyup", tasteHoch);

  /* ---------------- Grafik ---------------- */
  function etageY(e) { return HUD_H + (ETAGEN - 1 - e) * ETAGEN_H; }

  /* Pixel-Maennchen mit Haaren, Ausweis-Band und Schuhen (bis eigene Designer-Charaktere einreffen) */
  function personZeichnen(ctx, x, y, farbe, blick, schrittF, groesse) {
    var g = groesse || 1;
    var bob = Math.sin(schrittF) * 1.5;
    var p = Math.round;                       /* Pixel-Raster fuer klaren Pixelart-Look */
    /* Beine: alternierend beim Laufen, mit dunklen Schuhen */
    var a = Math.sin(schrittF) * 4 * g;
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(p(x - 4 * g), p(y - 8 * g + bob), p(3.6 * g), p(7 * g + (spieler.laeuft ? a : 0)));
    ctx.fillRect(p(x + 0.6 * g), p(y - 8 * g + bob), p(3.6 * g), p(7 * g - (spieler.laeuft ? a : 0)));
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(p(x - 4.5 * g), p(y - 1.4 * g + bob + (spieler.laeuft ? a : 0)), p(4 * g), p(1.6 * g));
    ctx.fillRect(p(x + 0.6 * g), p(y - 1.4 * g + bob - (spieler.laeuft ? a : 0)), p(4 * g), p(1.6 * g));
    /* Koerper (Hemd) */
    ctx.fillStyle = farbe;
    ctx.fillRect(p(x - 5 * g), p(y - 20 * g + bob), p(10 * g), p(12.5 * g));
    /* Arme: schwingen gegenlaeufig zu den Beinen */
    ctx.fillRect(p(x - 6.4 * g), p(y - 19 * g + bob), p(2 * g), p(9 * g + (spieler.laeuft ? -a : 0)));
    ctx.fillRect(p(x + 4.4 * g), p(y - 19 * g + bob), p(2 * g), p(9 * g - (spieler.laeuft ? -a : 0)));
    /* Ausweis am Band (Detail: ISMBeauftragte:r) */
    ctx.fillStyle = "#e2e8f0";
    ctx.fillRect(p(x + blick * 3 * g), p(y - 14 * g + bob), p(3 * g), p(3.6 * g));
    ctx.fillStyle = "#dc2626";
    ctx.fillRect(p(x + blick * 3.6 * g), p(y - 13.4 * g + bob), p(1.8 * g), p(0.8 * g));
    /* Kopf + Haare + Auge */
    ctx.fillStyle = "#f5d0a9";
    ctx.fillRect(p(x - 5 * g), p(y - 28 * g + bob), p(10 * g), p(8.6 * g));
    ctx.fillStyle = "#3f3f46";
    ctx.fillRect(p(x - 5 * g), p(y - 28 * g + bob), p(10 * g), p(2.4 * g));
    ctx.fillRect(p(x - blick * 5 * g - (blick > 0 ? 1.6 * g : 0)), p(y - 26 * g + bob), p(1.8 * g), p(3 * g));
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(p(x + blick * 2 * g), p(y - 25 * g + bob), p(1.8 * g), p(1.6 * g));
  }

  function moebelZeichnen(ctx, raum) {
    var y = etageY(raum.etage);
    var x0 = raum.xpos;
    ctx.save();
    switch (raum.id) {
      case "it":
        /* Serverracks */
        for (var i = 0; i < 4; i++) {
          ctx.fillStyle = "#111827";
          ctx.fillRect(x0 + 20 + i * 26, y + 46, 20, 30);
          ctx.fillStyle = "#22d3ee";
          for (var l = 0; l < 4; l++) ctx.fillRect(x0 + 24 + i * 26, y + 50 + l * 6, 12, 2);
        }
        ctx.fillStyle = "#334155";
        ctx.fillRect(x0 + 140, y + 30, 90, 40);
        ctx.fillStyle = "#22d3ee";
        ctx.fillRect(x0 + 150, y + 40, 70, 20);
        break;
      case "gf":
        ctx.fillStyle = "#7c2d12";
        ctx.fillRect(x0 + 30, y + 30, 70, 26);
        ctx.fillStyle = "#f8fafc";
        ctx.fillRect(x0 + 150, y + 20, 90, 56);
        ctx.fillStyle = "#1d4ed8";
        ctx.fillRect(x0 + 158, y + 28, 74, 40);
        ctx.fillStyle = "#7c2d12";
        ctx.fillRect(x0 + 210, y + 36, 10, 20);
        break;
      case "personal":
        ctx.fillStyle = "#92400e";
        ctx.fillRect(x0 + 20, y + 30, 80, 24);
        for (var o = 0; o < 3; o++) {
          ctx.fillStyle = "#f8fafc";
          ctx.fillRect(x0 + 130 + o * 16, y + 26, 10, 14);
        }
        ctx.fillStyle = "#166534";
        ctx.fillRect(x0 + 200, y + 24, 60, 44);
        break;
      case "vertrieb":
        ctx.fillStyle = "#065f46";
        ctx.fillRect(x0 + 20, y + 30, 100, 24);
        ctx.fillStyle = "#22c55e";
        ctx.fillRect(x0 + 140, y + 26, 40, 30);
        ctx.fillStyle = "#065f46";
        ctx.fillRect(x0 + 200, y + 32, 80, 22);
        break;
      case "einkauf":
        ctx.fillStyle = "#9a3412";
        for (var kiste = 0; kiste < 3; kiste++) ctx.fillRect(x0 + 24 + kiste * 34, y + 42, 28, 22);
        ctx.fillStyle = "#334155";
        ctx.fillRect(x0 + 160, y + 30, 90, 36);
        break;
      case "archiv":
        for (var regal = 0; regal < 3; regal++) {
          ctx.fillStyle = "#44403c";
          ctx.fillRect(x0 + 24 + regal * 40, y + 22, 34, 48);
          ctx.fillStyle = "#0ea5e9";
          ctx.fillRect(x0 + 28 + regal * 40, y + 30, 26, 4);
          ctx.fillStyle = "#f59e0b";
          ctx.fillRect(x0 + 28 + regal * 40, y + 40, 26, 4);
          ctx.fillStyle = "#94a3b8";
          ctx.fillRect(x0 + 28 + regal * 40, y + 50, 26, 4);
        }
        break;
      default: /* halle */
        ctx.fillStyle = "#475569";
        ctx.fillRect(x0 + 30, y + 24, 120, 34);
        ctx.fillStyle = "#94a3b8";
        ctx.fillRect(x0 + 170, y + 28, 90, 40);
        ctx.fillStyle = "#065f46";
        ctx.fillRect(x0 + 300, y + 20, 40, 48);
    }
    ctx.restore();
  }

  function zeichnen() {
    var canvas = document.getElementById("spiel-canvas");
    if (!canvas || !canvas.getContext) return;
    var ctx = canvas.getContext("2d");
    if (!ctx) return;
    rahmen += 1;
    ctx.save();
    ctx.scale(2, 2);   /* hochaufgeloest zeichnen */
    if (stand.status === "laeuft" && !dialogOffen && !hilfeOffen && !pausiert && !storyAktiv() && !fallAktiv()) {
      stand.uhr += ZEIT_PRO_FRAME;
      if (stand.uhr >= UHR_ENDE) tagEnde();
    }

    /* Himmel je nach Uhrzeit */
    var tagAnteil = Math.max(0, Math.min(1, (stand.uhr - UHR_START) / (UHR_ENDE - UHR_START)));
    ctx.clearRect(0, 0, CANVAS_W * 2, CANVAS_H * 2);
    var himmel = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
    himmel.addColorStop(0, tagAnteil > 0.75 ? "#1e1b4b" : "#312e81");
    himmel.addColorStop(1, tagAnteil > 0.75 ? "#7c2d12" : "#4338ca");
    ctx.fillStyle = himmel;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    /* Sonne wandert */
    var sonneX = 60 + tagAnteil * (CANVAS_W - 120);
    var sonneY = 100 - Math.sin(tagAnteil * Math.PI) * 60;
    ctx.fillStyle = tagAnteil > 0.75 ? "#e2e8f0" : "#fbbf24";
    ctx.beginPath();
    ctx.arc(sonneX, sonneY, 16, 0, Math.PI * 2);
    ctx.fill();

    tastenLesen();

    /* Aufzugfahrt */
    if (aufzugFahrt) {
      aufzugFahrt.p += 0.02;
      if (aufzugFahrt.p >= 1) {
        aufzugEtage = aufzugFahrt.zu;
        if (aufzugFahrt.mitSpieler) spieler.etage = aufzugFahrt.zu;
        aufzugFahrt = null;
      } else {
        aufzugEtage = Math.round(aufzugFahrt.von + (aufzugFahrt.zu - aufzugFahrt.von) * aufzugFahrt.p);
      }
    }

    /* Klick-Navigation */
    if (ziel && !dialogOffen && !hilfeOffen && !pausiert && !storyAktiv() && !fallAktiv() && stand.status === "laeuft") {
      if (spieler.etage !== ziel.etage) {
        if (spieler.x > AUFZUG_BIS) spieler.x -= 2.6;
        else if (spieler.x < AUFZUG_VON) spieler.x += 2.6;
        else if (!aufzugFahrt && aufzugEtage === spieler.etage) {
          var zEtage = spieler.etage + (ziel.etage > spieler.etage ? 1 : -1);
          if (zEtage >= 0 && zEtage < ETAGEN) aufzugFahrt = { von: aufzugEtage, zu: zEtage, p: 0, mitSpieler: true };
        }
        spieler.laeuft = spieler.x > AUFZUG_BIS + 2 || spieler.x < AUFZUG_VON - 2;
      } else if (Math.abs(spieler.x - ziel.x) > 3) {
        spieler.blick = ziel.x > spieler.x ? 1 : -1;
        spieler.x += spieler.blick * 2.6;
        spieler.laeuft = true;
      } else {
        ziel = null;
        spieler.laeuft = false;
        var aktueller = raumAmOrt(spieler.etage, spieler.x);
        if (aktueller) stand.raum = aktueller.id;
      }
    }

    /* Etagen: Designer-Gebaeude als Hintergrund, sonst dunkles Haus */
    var bgBild = grafik("gebaeude", "spiel-assets/gebaeude-bg.png");
    for (var e = 0; e < ETAGEN; e++) {
      var y = etageY(e);
      ctx.fillStyle = "#0b1220";
      ctx.fillRect(AUFZUG_BIS, y, CANVAS_W - AUFZUG_BIS, ETAGEN_H - 4);
      ctx.fillStyle = "#1f2937";
      ctx.fillRect(AUFZUG_BIS, y, CANVAS_W - AUFZUG_BIS, 6);
    }
    if (bgBild) {
      ctx.drawImage(bgBild, 0, HUD_H, CANVAS_W, ETAGEN * ETAGEN_H - 2);
    }

    /* Raeume mit Moebel (nur ohne Hintergrundbild), NPCs, Status */
    var r = regeln();
    App.spiel.raeume.forEach(function (raum) {
      var y = etageY(raum.etage);
      if (!bgBild) moebelZeichnen(ctx, raum);
      var istHier = stand.raum === raum.id;
      var fertig = (raum.aktionen || []).every(function (a) { return erledigt(a.id); });
      var dringend = stand.vorfaelle.some(function (v) { return v.raum === raum.id; });
      ctx.globalAlpha = bgBild ? 0.38 : 1;
      ctx.fillStyle = istHier ? "#312e81" : (fertig ? "#064e3b" : "#374151");
      ctx.fillRect(raum.xpos, y + 6, raum.breite, ETAGEN_H - 18);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = dringend ? "#f59e0b" : (istHier ? "#818cf8" : "#4b5563");
      ctx.lineWidth = dringend ? 3 : 1.5;
      ctx.strokeRect(raum.xpos + 0.5, y + 6.5, raum.breite - 1, ETAGEN_H - 19);
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 13px sans-serif";
      ctx.fillText(raum.name, raum.xpos + 8, y + 22);
      ctx.fillStyle = dringend ? "#fbbf24" : "#94a3b8";
      ctx.font = "11px sans-serif";
      ctx.fillText(dringend ? "EILFALL!" : (fertig ? "abgeschlossen" : ""), raum.xpos + 8, y + 36);
      /* NPC: Designer-Portrait als kleine Spielfigur (wippend), sonst rosa Figur */
      var npcBob = rahmen * 0.05;
      var npcBild = grafik("npc-" + raum.id, "spiel-assets/npc-" + raum.id + ".png");
      if (npcBild) {
        var nh = 34 + Math.sin(npcBob) * 1.5;
        ctx.drawImage(npcBild, raum.xpos + raum.breite - 46, y + ETAGEN_H - 14 - nh, 32, nh);
      } else {
        personZeichnen(ctx, raum.xpos + raum.breite - 40, y + ETAGEN_H - 16, "#f472b6", -1, npcBob, 0.9);
      }
    });

    /* Aufzugsschacht + Kabine */
    ctx.fillStyle = "#0f172a";
    ctx.fillRect(AUFZUG_VON - 6, HUD_H, AUFZUG_BIS - AUFZUG_VON + 12, ETAGEN * ETAGEN_H - 2);
    var kabineY = etageY(aufzugEtage) + 8;
    ctx.fillStyle = "#334155";
    ctx.fillRect(AUFZUG_VON, kabineY, AUFZUG_BIS - AUFZUG_VON, ETAGEN_H - 16);
    ctx.strokeStyle = "#22d3ee";
    ctx.lineWidth = 2;
    ctx.strokeRect(AUFZUG_VON, kabineY, AUFZUG_BIS - AUFZUG_VON, ETAGEN_H - 16);
    ctx.fillStyle = "#22d3ee";
    ctx.font = "bold 11px sans-serif";
    ctx.save();
    ctx.translate(AUFZUG_VON + 22, kabineY + ETAGEN_H / 2);
    ctx.fillText("AUFZUG", 0, 0);
    ctx.restore();
    /* Etiketten im Schacht */
    for (var ee = 0; ee < ETAGEN; ee++) {
      ctx.fillStyle = "#64748b";
      ctx.font = "bold 10px sans-serif";
      ctx.fillText(ee === 0 ? "EG" : ee + "OG", AUFZUG_BIS - 12, etageY(ee) + 16);
    }

    /* Spielfigur: Designer-Charakter als Sprite (Mann mit 2-Frame-Laufanimation), sonst Pixel-Maennchen */
    spieler.schritt += spieler.laeuft ? 0.3 : 0.06;
    var heldBild = null;
    if (stand.charakter === "w") {
      heldBild = grafik("spielerin", "spiel-assets/char-spielerin.png");
    } else {
      var f1 = grafik("m1", "spiel-assets/char-m-l1.png");
      var f2 = grafik("m2", "spiel-assets/char-m-l2.png");
      /* Lauf-Animation: Frames im Wechsel, im Stand Frame 1 */
      if (f2 && spieler.laeuft) heldBild = (Math.floor(spieler.schritt / 2) % 2 === 0) ? f1 : f2;
      else heldBild = f1 || grafik("spieler", "spiel-assets/char-spieler.png");
    }
    var fuellY = etageY(spieler.etage) + ETAGEN_H - 12;
    if (heldBild) {
      var h = 52 + Math.sin(spieler.schritt) * (spieler.laeuft ? 2.5 : 0.8);
      ctx.save();
      if (spieler.blick < 0) {
        ctx.translate(spieler.x + 18, fuellY - h);
        ctx.scale(-1, 1);
        ctx.drawImage(heldBild, 0, 0, 36, h);
      } else {
        ctx.drawImage(heldBild, spieler.x - 18, fuellY - h, 36, h);
      }
      ctx.restore();
    } else {
      personZeichnen(ctx, spieler.x, fuellY, "#22d3ee", spieler.blick, spieler.schritt, 1);
    }

    /* Interaktionshinweis, wenn in einem Raum */
    if (stand.status === "laeuft" && !dialogOffen) {
      var py = etageY(spieler.etage);
      var imSchacht = spieler.x >= AUFZUG_VON && spieler.x <= AUFZUG_BIS;
      ctx.fillStyle = "#fbbf24";
      ctx.font = "bold 12px sans-serif";
      if (imSchacht) {
        var fertigText = "\u2191/\u2193 Aufzug" + (aufzugEtage === spieler.etage ? "" : " (ruft Kabine)");
        ctx.fillText(fertigText, AUFZUG_BIS + 6, py + 2);
      } else {
        var naechster = raumAmOrt(spieler.etage, spieler.x);
        if (naechster) ctx.fillText("[E] Mit " + naechster.npc.name + " sprechen", spieler.x - 60, py + 2);
      }
    }

    /* HUD */
    ctx.fillStyle = "#111827";
    ctx.fillRect(0, 0, CANVAS_W, HUD_H - 4);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 15px sans-serif";
    ctx.fillText("Tag " + stand.tag + "/" + r.tage + " \u00b7 " + uhrText() +
      (phasenListe().length ? " \u00b7 Phase " + Math.min(aktuellePhase() + 1, phasenListe().length) + "/" + phasenListe().length : ""), 14, 24);
    ctx.fillText("Sicherheit: " + stand.sicherheit + "%", 260, 24);
    ctx.fillText("Ruf: " + stand.ruf + "/100", 540, 24);
    ctx.fillStyle = "#334155";
    ctx.fillRect(260, 32, 260, 11);
    ctx.fillStyle = stand.sicherheit >= r.auditSchwelle ? "#059669" : (stand.sicherheit < 40 ? "#dc2626" : "#f59e0b");
    ctx.fillRect(260, 32, Math.round(260 * stand.sicherheit / 100), 11);
    /* Ruf-Balken (MadTV-Prinzip: Image entscheidet ueber Preise und Zugang) */
    ctx.fillStyle = "#334155";
    ctx.fillRect(540, 32, 160, 11);
    ctx.fillStyle = stand.ruf >= 50 ? "#059669" : (stand.ruf < 25 ? "#dc2626" : "#f59e0b");
    ctx.fillRect(540, 32, Math.round(160 * stand.ruf / 100), 11);
    ctx.fillStyle = "#94a3b8";
    ctx.font = "11px sans-serif";
    ctx.fillText("Budget " + euro(stand.budget) + " \u00b7 Termine " + aktiveTermine().length +
      " \u00b7 Vorfaelle " + stand.vorfaelle.length, 720, 24);
    ctx.fillText("laufend " + euro(laufendeKosten()) + "/Tag \u00b7 Nachweise " + stand.gegenstaende.length, 720, 42);
    ctx.fillText("Ziel: " + r.auditSchwelle + "% bis Tag " + r.tage + " \u00b7 Einnahme: " + euro(oeko().einnahmeJeSicherheitsPunkt) + "/% Sicherheit", 14, 44);

    /* Pause-Anzeige (Standard-Feature) */
    if (pausiert && stand.status === "laeuft") {
      ctx.fillStyle = "rgba(2,6,23,0.55)";
      ctx.fillRect(0, HUD_H, CANVAS_W, CANVAS_H - HUD_H - TICKER_H);
      ctx.fillStyle = "#fbbf24";
      ctx.font = "bold 28px sans-serif";
      ctx.fillText("\u23f8 PAUSE", CANVAS_W / 2 - 70, HUD_H + (CANVAS_H - HUD_H - TICKER_H) / 2);
      ctx.fillStyle = "#e2e8f0";
      ctx.font = "13px sans-serif";
      ctx.fillText("Taste P oder Pause-Button klicken", CANVAS_W / 2 - 105, HUD_H + (CANVAS_H - HUD_H - TICKER_H) / 2 + 28);
    }

    /* Ticker */
    ctx.fillStyle = "#111827";
    ctx.fillRect(0, CANVAS_H - TICKER_H, CANVAS_W, TICKER_H);
    var band = stand.nachrichten.slice(0, 3).reverse().join("   \u26a1   ");
    var off = CANVAS_W - ((rahmen * 2) % (CANVAS_W + 1100));
    ctx.fillStyle = "#fbbf24";
    ctx.font = "bold 12px sans-serif";
    ctx.fillText(band, off, CANVAS_H - 9);

    ctx.restore();

    if (aktiv && stand.status === "laeuft" && App.ansicht === "spiel") {
      window.requestAnimationFrame(zeichnen);
    } else {
      aktiv = false;
    }
  }

  /* ---------------- HTML-Bereich ---------------- */
  function raumButtonsRendern(box) {
    [3, 2, 1, 0].forEach(function (e) {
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
    (App.spiel.markt || []).filter(function (m) { return m.raum === raum.id; }).forEach(function (m) {
      var gekauft = stand.gekauft.indexOf(m.id) !== -1;
      var angebot = imAngebot(m);
      var wrap = el("div", "spiel-aktion ist-kauf" + (gekauft ? " ist-erledigt" : ""));
      var knopf = el("button", "spiel-aktion-btn");
      knopf.type = "button";
      knopf.disabled = gekauft || !angebot || stand.budget < marktpreis(m);
      knopf.textContent = gekauft ? "\u2713 " + m.name + " (aktiv, laufend " + euro(m.laufend) + "/Tag)"
        : (angebot ? "\ud83d\udcb0 " + m.name + " \u2013 " + euro(marktpreis(m)) + " (+" + m.sicherheit + "%, laufend " + euro(m.laufend) + "/Tag)"
          : "\u23f3 " + m.name + " \u2013 heute nicht im Angebot (Morgen neu)");
      knopf.title = m.beschreibung;
      knopf.addEventListener("click", function () { massnahmeKaufen(m); });
      var ik2 = marktIcon(m);
      if (ik2 && !gekauft && angebot) {
        var iconEl2 = el("img", "spiel-btn-icon");
        iconEl2.src = "spiel-assets/" + MARKT_ICONS[m.id] + ".png";
        iconEl2.alt = "";
        iconEl2.width = 18;
        iconEl2.height = 18;
        knopf.insertBefore(iconEl2, knopf.firstChild);
      }
      wrap.appendChild(knopf);
      wrap.appendChild(el("p", "spiel-aktion-hinweis", m.beschreibung));
      var mz = el("div", "spiel-aktion-normen");
      Object.keys(m.normRefs || {}).forEach(function (normId) {
        var meta = App.normMeta[normId];
        if (!meta) return;
        var chip = el("button", "spiel-norm-chip");
        chip.type = "button";
        chip.style.setProperty("--norm-farbe", meta.farbe);
        chip.textContent = meta.name.replace("ISO/IEC", "ISO") + " " + m.normRefs[normId];
        chip.addEventListener("click", function () {
          App.showNorm(normId, null, null);
          App.ansichtWechseln("dok");
        });
        mz.appendChild(chip);
      });
      if (mz.children.length) wrap.appendChild(mz);
      box.appendChild(wrap);
    });
    aktiveTermine().filter(function (t) { return t.raum === raum.id; }).forEach(function (t) {
      var wrap = el("div", "spiel-aktion ist-dringend");
      var knopf = el("button", "spiel-aktion-btn");
      knopf.type = "button";
      knopf.textContent = "\ud83d\udcc5 " + t.titel + " (heute faellig!)";
      knopf.title = t.beschreibung;
      knopf.addEventListener("click", function () { terminWahrnehmen(t); });
      wrap.appendChild(knopf);
      wrap.appendChild(el("p", "spiel-aktion-hinweis", t.beschreibung +
        " Verpassen kostet " + euro(t.strafeBudget) + " Konventionalstrafe und Ruf."));
      box.appendChild(wrap);
    });
    stand.vorfaelle.filter(function (v) { return v.raum === raum.id; }).forEach(function (v) {
      var wrap = el("div", "spiel-aktion ist-dringend");
      var knopf = el("button", "spiel-aktion-btn");
      knopf.type = "button";
      knopf.textContent = "\u26a0 " + v.titel + " (bis Tag " + v.faelligTag + ")";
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
        wrap.appendChild(el("p", "spiel-aktion-hinweis", aktionSperrtext(a)));
      }
      if (erledigt(a.id)) wrap.appendChild(el("p", "spiel-aktion-ergebnis", a.ergebnis));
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
    /* Angebot nachziehen, falls der Stand vor dem Daten-Laden erzeugt wurde */
    if (!stand.angebote || !stand.angebote.length) stand.angebote = marktAlle();
    /* Intro-Kapitel beim ersten Start anstossen */
    if (!storyAktiv() && stand.status === "laeuft" && stand.tag === 1 &&
        !(stand.storyGesehen || []).length) {
      storyTrigger("intro");
    }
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
      "Pfeiltasten/WASD: laufen \u00b7 im Aufzug hoch/runter \u00b7 E: sprechen \u00b7 oder Raeume anklicken. " +
      "Jede Aufgabe kostet " + AKTION_STUNDEN + " Stunden. Der Aufbau folgt der echten ISMS-Reihenfolge in 5 Phasen " +
      "(Kontext & Fuehrung \u2192 Risiken \u2192 Behandlung \u2192 Betrieb \u2192 Pruefung) - Aktionen werden erst freigeschaltet, wenn die vorherige Phase steht. " +
      "Verpasste Termine kosten Konventionalstrafe und Ruf, der Markt rotiert, schlechter Ruf macht alles teurer. " +
      "Audit bestanden ab " + regeln().auditSchwelle + "% Sicherheit."));
    kopf.appendChild(el("p", "spiel-status",
      "Tag " + stand.tag + "/" + regeln().tage + " \u00b7 " + uhrText() + " \u00b7 Sicherheit " + stand.sicherheit + "%" +
      " \u00b7 Ruf " + stand.ruf + "/100 \u00b7 Budget " + euro(stand.budget) + " (laufend " + euro(laufendeKosten()) +
      "/Tag) \u00b7 Nachweise " + stand.gegenstaende.length +
      (phasenListe().length ? " \u00b7 Aufbau-Phase " + Math.min(aktuellePhase() + 1, phasenListe().length) + "/" + phasenListe().length : "")));
    var neu = el("button", "ctrl-btn spiel-neu");
    neu.type = "button";
    neu.textContent = "Neu starten";
    neu.addEventListener("click", function () {
      stand = neuStand();
      spieler = { etage: 0, x: 390, blick: 1, schritt: 0, laeuft: false };
      ziel = null;
      meldung = "";
      dialogSchliessen();
      speichern();
      App.renderSpiel();
    });
    kopf.appendChild(neu);
    box.appendChild(kopf);

    if (stand.status !== "laeuft") {
      var ende = el("div", "spiel-sieg" + (stand.status === "verloren" ? " ist-verloren" : ""));
      if (stand.status === "gewonnen") {
        var score = scoreRechnen();
        var banner = el("img", "spiel-banner");
        banner.src = "spiel-assets/banner-audit.png";
        banner.alt = "Urkunde mit Zertifikat";
        banner.width = 600;
        banner.height = 300;
        banner.loading = "lazy";
        ende.appendChild(banner);
        ende.appendChild(el("h3", "spiel-sieg-titel", "\u2b50 AUDIT BESTANDEN \u2013 ISMS zertifizierungsbereit!"));
        ende.appendChild(el("p", "spiel-sieg-text",
          "Tag " + stand.tag + " \u00b7 Sicherheit " + stand.sicherheit + "% \u00b7 Ruf " + stand.ruf +
          "/100 \u00b7 Restbudget " + euro(stand.budget) +
          " \u00b7 Massnahmen aktiv: " + stand.gekauft.length + " \u2192 Endwertung: " + score.toLocaleString("de-DE") + " Punkte."));
      } else {
        var grund = stand.budget < oeko().insolvenzGrenze
          ? "Insolvenz: Die laufenden Kosten haben das Budget aufgefressen (" + euro(stand.budget) + ")."
          : "Sicherheit " + stand.sicherheit + "% (Ziel " + regeln().auditSchwelle + "%) oder Kernnachweise fehlen. Analyse: [Risikoregister/Leitpolitik pruefen].";
        ende.appendChild(el("h3", "spiel-sieg-titel", "VORHANG \u2013 nicht bestanden"));
        ende.appendChild(el("p", "spiel-sieg-text", grund + " Neustart?"));
      }
      var liste = highscoreLesen();
      if (liste.length) {
        var hsBox = el("div", "spiel-highscore");
        hsBox.appendChild(el("h3", "spiel-highscore-titel", "\ud83c\udfc6 Highscores"));
        liste.forEach(function (e, i) {
          hsBox.appendChild(el("p", "spiel-highscore-zeile",
            (i + 1) + ". " + e.score.toLocaleString("de-DE") + " Punkte \u00b7 " +
            (e.gewonnen ? "Audit bestanden" : "nicht bestanden") + " \u00b7 Tag " + e.tag +
            " \u00b7 Sicherheit " + e.sicherheit + "% \u00b7 Ruf " + e.ruf));
        });
        ende.appendChild(hsBox);
      }
      box.appendChild(ende);
    }

    var flaeche = el("div", "spiel-flaeche");
    /* Hauptbuehne: Canvas in voller Breite, Steuerung direkt darunter */
    var buehne = el("div", "spiel-buehne");
    var links = el("div", "spiel-links");
    /* Toolbar: Standard-Browser-Game-Buttons */
    var toolbar = el("div", "spiel-toolbar");
    toolbar.appendChild(steuerKnopf("spiel-pause", pausiert ? "\u25b6 Weiter" : "\u23f8 Pause",
      "Pause (Taste P)", pauseUmschalten));
    toolbar.appendChild(steuerKnopf("spiel-hilfe", "? Hilfe",
      "Steuerung & Regeln (Taste H)", function () { hilfeOffen = !hilfeOffen; App.renderSpiel(); }));
    toolbar.appendChild(steuerKnopf("spiel-figur",
      "\u{1f9d9} Figur: " + (stand.charakter === "w" ? "Frau" : "Mann"),
      "Spielfigur wechseln", figurWechseln));
    buehne.appendChild(toolbar);
    var hudBox = el("div", "spiel-hud-box");
    statusbarBauen(hudBox);
    buehne.appendChild(hudBox);
    var canvasWrap = el("div", "spiel-canvas-wrap");
    var canvas = document.createElement("canvas");
    canvas.id = "spiel-canvas";
    canvas.className = "spiel-canvas";
    canvas.width = CANVAS_W * 2;   /* doppelte Aufloesung: scharf auch bei Upscaling */
    canvas.height = CANVAS_H * 2;
    canvas.addEventListener("click", function (ev) {
      /* Klick im Canvas: Etage aus Y, Ziel aus X - Figur laeuft + faehrt dorthin */
      if (stand.status !== "laeuft" || dialogOffen) return;
      var rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : { left: 0, top: 0, width: CANVAS_W, height: CANVAS_H };
      var fx = rect.width ? (ev.clientX - rect.left) / rect.width : ev.clientX / CANVAS_W;
      var fy = rect.height ? (ev.clientY - rect.top) / rect.height : ev.clientY / CANVAS_H;
      var klickX = fx * CANVAS_W;
      var klickY = fy * CANVAS_H;
      if (klickY < HUD_H || klickY > CANVAS_H - TICKER_H) return;
      var etage = 3 - Math.floor((klickY - HUD_H) / ETAGEN_H);
      if (etage < 0 || etage > 3) etage = spieler.etage;
      if (klickX >= SPIELFELD_VON && klickX <= SPIELFELD_BIS) {
        ziel = { etage: etage, x: klickX };
      }
    });
    canvasWrap.appendChild(canvas);
    /* Vollbild (Standard-Browser-Game-Feature) */
    toolbar.appendChild(steuerKnopf("spiel-vollbild", "\u26f6 Vollbild",
      "Vollbild an/aus (ESC beendet)", function () { vollbildUmschalten(canvasWrap); }));
    toolbar.appendChild(steuerKnopf("spiel-exit", "\u2716 Website",
      "Spiel verlassen und zurueck zur Uebersicht", function () {
        pausiert = true;
        App.ansichtWechseln("start");
      }));
    /* Maus-Hover: Zeiger ueber begehbaren Raeumen */
    canvas.addEventListener("mousemove", function (ev) {
      if (stand.status !== "laeuft" || !canvas.getBoundingClientRect) return;
      var rect = canvas.getBoundingClientRect();
      var fy = rect.height ? (ev.clientY - rect.top) / rect.height : 0;
      var drin = fy * CANVAS_H > HUD_H && fy * CANVAS_H < CANVAS_H - TICKER_H;
      canvas.style.cursor = drin ? "pointer" : "default";
    });
    buehne.appendChild(canvasWrap);
    /* Bildschirm-Steuerung fuer Maus & Touch (Standard-Gamepad-Layout) */
    dpadBauen(buehne);

    var raumNav = el("div", "spiel-raum-nav");
    raumButtonsRendern(raumNav);
    links.appendChild(raumNav);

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
    flaeche.appendChild(buehne);
    var bereich = el("div", "spiel-bereich");
    bereich.appendChild(links);

    var rechts = el("div", "spiel-rechts");
    /* ISMS-Aufbau-Phasen als Checkliste (echte Reihenfolge als Lernpfad) */
    if (phasenListe().length) {
      var phBox = el("div", "spiel-phasen");
      var idx = aktuellePhase();
      var phTitel = el("h3", "spiel-phasen-titel");
      var phIcon = el("img", "spiel-phasen-icon");
      phIcon.src = "spiel-assets/icon-shield.png";
      phIcon.alt = "";
      phIcon.width = 22; phIcon.height = 22;
      phTitel.appendChild(phIcon);
      phTitel.appendChild(el("span", null, " ISMS-Aufbau: Phase " + Math.min(idx + 1, phasenListe().length) + "/" + phasenListe().length));
      phBox.appendChild(phTitel);
      phasenListe().forEach(function (p, i) {
        var fertig = phaseKomplett(p);
        var istAktiv = i === idx;
        var zeile = el("p", "spiel-phase" + (fertig ? " ist-fertig" : "") + (istAktiv ? " ist-aktiv" : ""));
        zeile.textContent = (fertig ? "\u2713 " : (istAktiv ? "\u25b6 " : "\u00b7 ")) +
          (i + 1) + ". " + p.name + " (" + p.kapitel + ")";
        zeile.title = p.beschreibung;
        phBox.appendChild(zeile);
      });
      var aktuelle = phasenListe()[Math.min(idx, phasenListe().length - 1)];
      if (aktuelle) phBox.appendChild(el("p", "spiel-phasen-text", aktuelle.beschreibung));
      rechts.appendChild(phBox);
    }
    /* Papers-Please-Posteingang: offene Faelle warten auf Entscheidung */
    if (stand.faelle.length) {
      var post = el("div", "spiel-posteingang");
      post.appendChild(el("h3", "spiel-posteingang-titel", "\ud83d\udce5 Posteingang (" + stand.faelle.length + " Faelle)"));
      stand.faelle.forEach(function (offen) {
        var fall = fallFinden(offen.id);
        if (!fall) return;
        var knopf = el("button", "spiel-aktion-btn ist-fall");
        knopf.type = "button";
        knopf.textContent = "\u2696 " + fall.titel;
        knopf.title = fall.brief;
        knopf.addEventListener("click", function () { fallOeffnen(fall.id); });
        post.appendChild(knopf);
      });
      post.appendChild(el("p", "spiel-aktion-hinweis",
        "Jede Entscheidung hat Konsequenzen fuer Sicherheit, Ruf und Budget - das Regelwerk steht in den Norm-Kapiteln."));
      rechts.appendChild(post);
    }
    rechts.appendChild(el("p", "spiel-raum-kicker", "Aktueller Raum"));
    rechts.appendChild(el("h3", "spiel-raum-titel", raum.name));
    rechts.appendChild(el("p", "spiel-raum-text", raum.beschreibung));
    rechts.appendChild(el("p", "spiel-raum-npc", "\ud83d\udc64 " + raum.npc.name + " \u00b7 " + raum.npc.rolle));
    var aktionenBox = el("div", "spiel-aktionen");
    aktionenRendern(aktionenBox, raum);
    rechts.appendChild(aktionenBox);
    if (meldung) rechts.appendChild(el("p", "spiel-meldung", meldung));
    bereich.appendChild(rechts);
    flaeche.appendChild(bereich);
    box.appendChild(flaeche);

    /* Hilfe-Overlay (Standard: Anleitung jederzeit per H oder Klick) */
    if (hilfeOffen) {
      var hilfe = el("div", "spiel-hilfe-box");
      hilfe.appendChild(el("h3", "spiel-hilfe-titel", "Steuerung & Spielregeln"));
      hilfe.appendChild(el("p", "spiel-hilfe-zeile",
        "\u2328\ufe0f Tastatur: Pfeiltasten/WASD laufen \u00b7 im Aufzugsschacht \u2191/\u2193 fahren \u00b7 E sprechen \u00b7 P Pause \u00b7 H Hilfe \u00b7 ESC schliessen"));
      hilfe.appendChild(el("p", "spiel-hilfe-zeile",
        "\ud83d\udda1 Maus/Touch: Raeume im Bild anklicken (Figur laeuft hin), D-Pad-Knepfe unten, Buttons in der Raumliste"));
      hilfe.appendChild(el("p", "spiel-hilfe-zeile",
        "\ud83c\udfaf Ziel: In 30 Tagen 70% Sicherheit + Risikoregister & Leitpolitik fuer das Audit - in 5 echten ISMS-Phasen."));
      hilfe.appendChild(el("p", "spiel-hilfe-zeile",
        "\ud83d\udcb0 Oekonomie: Einnahmen folgen der Sicherheit, Massnahmen kosten Geld (Markt rotiert!), verpasste Termine = Konventionalstrafe + Ruf-Verlust."));
      var weg = el("button", "spiel-ctrl-btn ist-zu");
      weg.type = "button";
      weg.textContent = "Schliessen (ESC)";
      weg.addEventListener("click", function () { hilfeOffen = false; App.renderSpiel(); });
      hilfe.appendChild(weg);
      buehne.appendChild(hilfe);
    }

    /* Story-Cutscene-Overlay (Kapitel mit Portrait + Text) */
    if (storyAktiv()) {
      var kapitel = storyWarteschlange[0];
      var szene = kapitel.szenen[storySzeneIndex] || kapitel.szenen[0];
      var cut = el("div", "spiel-story");
      cut.appendChild(el("p", "spiel-story-kicker", kapitel.titel));
      var kopfZ = el("div", "spiel-story-kopf");
      var po = el("img", "spiel-dialog-portrait-img");
      po.src = "spiel-assets/npc-" + szene.npc + ".png";
      po.alt = "Portrait " + szene.npc;
      po.width = 56;
      po.height = 56;
      kopfZ.appendChild(po);
      var szeneText = el("p", "spiel-story-text");
      kopfZ.appendChild(szeneText);
      cut.appendChild(kopfZ);
      var voll = szene.text;
      var pos2 = 0;
      if (schreibTimer) clearInterval(schreibTimer);
      schreibTimer = setInterval(function () {
        pos2 += 2;
        szeneText.textContent = voll.slice(0, pos2);
        if (pos2 >= voll.length) { clearInterval(schreibTimer); schreibTimer = null; }
      }, 12);
      var weiterBtn = el("button", "spiel-story-weiter");
      weiterBtn.type = "button";
      weiterBtn.textContent = "Weiter \u25b6";
      weiterBtn.title = "Naechste Szene (Enter)";
      weiterBtn.addEventListener("click", function () { storyWeiter(); });
      cut.appendChild(weiterBtn);
      var fuss = el("p", "spiel-story-fuss",
        (storySzeneIndex + 1) + "/" + kapitel.szenen.length + " Szenen \u00b7 Enter = weiter");
      cut.appendChild(fuss);
      buehne.appendChild(cut);
    }

    /* Fall-Overlay (Papers-Please: Brief lesen, Option waehlen, Konsequenz erleben) */
    if (fallOffen) {
      var fo = el("div", "spiel-fall");
      fo.appendChild(el("p", "spiel-story-kicker", "\u2696 Fall: " + fallOffen.titel));
      var foKopf = el("div", "spiel-story-kopf");
      var foPortrait = el("img", "spiel-dialog-portrait-img");
      foPortrait.src = "spiel-assets/npc-" + fallOffen.npc + ".png";
      foPortrait.alt = "Portrait " + fallOffen.npc;
      foPortrait.width = 56;
      foPortrait.height = 56;
      foKopf.appendChild(foPortrait);
      var foText = el("p", "spiel-story-text");
      var foVoll = fallOffen.brief;
      var foPos = 0;
      if (schreibTimer) clearInterval(schreibTimer);
      schreibTimer = setInterval(function () {
        foPos += 2;
        foText.textContent = foVoll.slice(0, foPos);
        if (foPos >= foVoll.length) { clearInterval(schreibTimer); schreibTimer = null; }
      }, 12);
      foKopf.appendChild(foText);
      fo.appendChild(foKopf);
      if (!fallErgebnis) {
        var foWahl = el("div", "spiel-fall-optionen");
        fallOffen.optionen.forEach(function (opt) {
          var b = el("button", "spiel-fall-option");
          b.type = "button";
          b.textContent = opt.text;
          b.title = "Konsequenzen: Sicherheit " + (opt.sicherheit || 0) + ", Ruf " + (opt.ruf || 0) +
            ", Budget " + euro(opt.budget || 0);
          b.addEventListener("click", function () { fallEntscheiden(opt); });
          foWahl.appendChild(b);
        });
        fo.appendChild(foWahl);
      } else {
        var foRes = el("div", "spiel-fall-ergebnis" + (fallErgebnis.korrekt ? " ist-korrekt" : " ist-falsch"));
        foRes.appendChild(el("p", "spiel-fall-ergebnis-text",
          (fallErgebnis.korrekt ? "\u2714 KORREKT ENTSCHEIDEN - " : "\u2716 FOLGEN: ") + fallErgebnis.ergebnis));
        foRes.appendChild(el("p", "spiel-fall-ergebnis-werte",
          "Sicherheit " + (fallErgebnis.sicherheit > 0 ? "+" : "") + (fallErgebnis.sicherheit || 0) +
          " \u00b7 Ruf " + (fallErgebnis.ruf > 0 ? "+" : "") + (fallErgebnis.ruf || 0) +
          " \u00b7 Budget " + euro(fallErgebnis.budget || 0)));
        var foNormen = el("div", "spiel-aktion-normen");
        Object.keys(fallErgebnis.normRefs || {}).forEach(function (normId) {
          var meta = App.normMeta[normId];
          if (!meta) return;
          var chip = el("button", "spiel-norm-chip");
          chip.type = "button";
          chip.style.setProperty("--norm-farbe", meta.farbe);
          chip.textContent = meta.name.replace("ISO/IEC", "ISO") + " " + fallErgebnis.normRefs[normId];
          chip.addEventListener("click", function () {
            App.showNorm(normId, null, null);
            App.ansichtWechseln("dok");
          });
          foNormen.appendChild(chip);
        });
        if (foNormen.children.length) foRes.appendChild(foNormen);
        var foZu = el("button", "spiel-story-weiter");
        foZu.type = "button";
        foZu.textContent = "Akzeptieren";
        foZu.addEventListener("click", function () { fallSchliessen(); });
        foRes.appendChild(foZu);
        fo.appendChild(foRes);
      }
      buehne.appendChild(fo);
    }

    /* Dialog-Overlay (versteckt bis Interaktion) */
    var dialog = el("div", "spiel-dialog");
    dialog.id = "spiel-dialog";
    dialog.hidden = true;
    buehne.appendChild(dialog);

    aktiv = App.ansicht === "spiel";
    if (aktiv) zeichnen();
  };

  laden();
})();
