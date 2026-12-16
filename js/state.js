(function () {
  "use strict";
  var App = {
    normen: {},
    aktiveNorm: null,
    ansicht: "start",
    karte: { kpis: false, route: null, ebene: "alles" },
    aktivesKapitel: null,
    verbindungen: { kanten: [] }
  };
  window.App = App;

  App.VERSION = "2026-12-16o / Atlas 2.0 mit 21 Normen · ISMS-Quest mit voller Oekonomie (Budget, Einnahmen je Sicherheits-%, Massnahmen-Markt mit rotierendem Angebot, Termine mit Konventionalstrafe, Ruf-System, Highscore) · Vorlagen komplett · Vorlagen-Downloads · Normen-Welt · Rollen & RACI · Risiko-Tour · Lernen-Ansicht (Grundlagen, PDCA, Lernkarten, Quiz, Glossar) · ISO 27001 Annex A komplett (93 Kontrollen) + ISO 27002 mit 93 Kontrollen · Aufbau-Wegweiser (8 Schritte) · Lazy-Loading · Zoom-Pass, UX-Pass 2026, Zusammenschau, Grundbausteine, Norm lesen, Matrix, Dokumente";


  App.reduzierteBewegung = function () {
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  };

  /* Sichere Storage-Helfer (werfen z. B. im file://- oder Testkontext) */
  function storageLies(speicher, schluessel) {
    try { var roh = speicher.getItem(schluessel); return roh ? JSON.parse(roh) : null; }
    catch (e) { return null; }
  }
  function storageSchreib(speicher, schluessel, wert) {
    try { speicher.setItem(schluessel, JSON.stringify(wert)); } catch (e) { /* ignorieren */ }
  }

  /* === Sitzungs-Persistenz: Norm, Ansicht, Einstellungen === */
  var SPEICHER_SITZUNG = "normen-atlas-sitzung";

  function sitzungSpeichern() {
    storageSchreib(window.sessionStorage, SPEICHER_SITZUNG, {
      norm: App.aktiveNorm ? App.aktiveNorm.id : null,
      ansicht: App.ansicht,
      kpis: App.karte.kpis,
      ebene: App.karte.ebene,
      vergleich: App.vergleichsNorm
    });
  }

  function sitzungLesen() {
    return storageLies(window.sessionStorage, SPEICHER_SITZUNG);
  }

  /* === Lesezeichen: gemerkte Kapitel (localStorage) === */
  var SPEICHER_MERKZETTEL = "normen-atlas-merkzettel";

  App.merkzettel = function () {
    return storageLies(window.localStorage, SPEICHER_MERKZETTEL) || [];
  };

  App.istGemerkt = function (normId, kapitelId) {
    return App.merkzettel().some(function (m) {
      return m.normId === normId && m.kapitelId === kapitelId;
    });
  };

  App.merkenUmschalten = function (normId, kapitelId) {
    var liste = App.merkzettel();
    var neu = liste.filter(function (m) {
      return !(m.normId === normId && m.kapitelId === kapitelId);
    });
    var entfernt = neu.length !== liste.length;
    if (!entfernt) neu.push({ normId: normId, kapitelId: kapitelId });
    storageSchreib(window.localStorage, SPEICHER_MERKZETTEL, neu);
    window.dispatchEvent(new CustomEvent("merkzettel-geaendert", { detail: { normId: normId, kapitelId: kapitelId, gemerkt: !entfernt } }));
    return !entfernt;
  };


  App.toast = function (text) {
    var t = document.getElementById("toast");
    t.textContent = text;
    t.hidden = false;
    clearTimeout(App._toastTimer);
    App._toastTimer = setTimeout(function () { t.hidden = true; }, 2200);
  };
  App.sitzungSpeichern = sitzungSpeichern;
  App.sitzungLesen = sitzungLesen;

})();
