"use strict";
/* Simulations-Harness: lädt app.js, map.js, detail.js, cluster.js in einer Fake-DOM-Umgebung */
var fs = require("fs");
var path = require("path");
var ROOT = require("path").resolve(__dirname, "..");
var ECHT_SET_TIMEOUT = global.setTimeout;
var ECHT_CLEAR_TIMEOUT = global.clearTimeout;

function Element(tag) {
  this.tagName = String(tag || "div").toUpperCase();
  this.children = [];
  this.parentNode = null;
  this.attributes = {};
  this.style = {}; this.style.setProperty = function (k, v) { this[k] = v; };
  this.dataset = {};
  this.listeners = {};
  this.textContent = "";
  this.hidden = false;
  this.classList = {
    _s: new Set(),
    add: function () { for (var i = 0; i < arguments.length; i++) this._s.add(arguments[i]); },
    remove: function () { for (var i = 0; i < arguments.length; i++) this._s.delete(arguments[i]); },
    toggle: function (c, an) { if (an === undefined) { if (this._s.has(c)) this._s.delete(c); else this._s.add(c); return this._s.has(c); } if (an) this._s.add(c); else this._s.delete(c); return !!an; },
    contains: function (c) { return this._s.has(c); }
  };
}
Object.defineProperty(Element.prototype, "className", {
  get: function () { return Array.prototype.join.call(this.classList._s, " "); },
  set: function (v) {
    var self = this;
    self.classList._s = new Set();
    String(v).split(/\s+/).forEach(function (c) { if (c) self.classList._s.add(c); });
  }
});
Object.defineProperty(Element.prototype, "innerHTML", {
  get: function () { return this._html || ""; },
  set: function (v) { this._html = String(v); this.children = []; }
});
Object.defineProperty(Element.prototype, "isConnected", {
  get: function () { var p = this; while (p) { if (p === document.body) return true; p = p.parentNode; } return false; }
});
Element.prototype.appendChild = function (c) { c.parentNode = this; this.children.push(c); return c; };
Element.prototype.insertBefore = function (c, ref) {
  c.parentNode = this;
  var i = ref ? this.children.indexOf(ref) : -1;
  if (i === -1) this.children.push(c); else this.children.splice(i, 0, c);
  return c;
};
Element.prototype.removeChild = function (c) { var i = this.children.indexOf(c); if (i !== -1) this.children.splice(i, 1); c.parentNode = null; return c; };
Element.prototype.setAttribute = function (k, v) {
  if (k === "class") { this.className = String(v); return; }
  this.attributes[k] = String(v);
  if (k === "hidden") this.hidden = v !== null && v !== false && v !== "false";
};
Element.prototype.removeAttribute = function (k) { delete this.attributes[k]; if (k === "hidden") this.hidden = false; };
Element.prototype.getAttribute = function (k) { return this.attributes.hasOwnProperty(k) ? this.attributes[k] : null; };
Element.prototype.addEventListener = function (t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); };
Element.prototype.removeEventListener = function () {};
Element.prototype.dispatchEvent = function (ev) {
  ev.target = ev.target || this;
  (this.listeners[ev.type] || []).forEach(function (f) { f(ev); });
  (this.listeners["*" + ev.type] || []).slice().forEach(function (f) { f(ev); });
  return true;
};
function selektorTeile(sel) {
  var teile = String(sel).split(",").map(function (t) { return t.trim(); }).filter(Boolean);
  return teile.map(function (t) {
    if (t.charAt(0) === ".") return { art: "klasse", wert: t.slice(1) };
    if (t.charAt(0) === "#") return { art: "id", wert: t.slice(1) };
    return { art: "tag", wert: t.toUpperCase() };
  });
}
function matchesSelektor(node, s) {
  if (!node || !(node instanceof Element)) return false;
  if (s.art === "klasse") return node.classList.contains(s.wert);
  if (s.art === "tag") return node.tagName === s.wert;
  return false;
}
function subtree(node, out) {
  if (!node || !(node instanceof Element)) return out;
  out.push(node);
  (node.children || []).forEach(function (c) { subtree(c, out); });
  return out;
}
Element.prototype.querySelectorAll = function (sel) {
  var alle = subtree(this, []);
  var teile = selektorTeile(sel);
  return alle.filter(function (n) { return teile.some(function (t) { return matchesSelektor(n, t); }); });
};
Element.prototype.querySelector = function (sel) {
  var r = this.querySelectorAll(sel);
  return r.length ? r[0] : null;
};
Element.prototype.getBoundingClientRect = function () { return { left: 0, top: 0, right: 1000, bottom: 800, width: 1000, height: 800 }; };
Element.prototype.focus = function () {}; Element.prototype.blur = function () {}; Element.prototype.click = function () { this.dispatchEvent({ type: "click", target: this }); };
Element.prototype.getContext = function () {
  var noop = function () {};
  return { save: noop, restore: noop, clearRect: noop, beginPath: noop, arc: noop, fill: noop, stroke: noop,
    moveTo: noop, lineTo: noop, quadraticCurveTo: noop, bezierCurveTo: noop, closePath: noop,
    fillText: noop, strokeText: noop, measureText: function (t) { return { width: String(t).length * 7 }; },
    translate: noop, scale: noop, setLineDash: noop, ellipse: noop, roundRect: noop, rect: noop,
    createLinearGradient: function () { return { addColorStop: noop }; } };
};

var ids = {};
["suche", "suche-treffer", "kpi-btn", "route-autoplay", "route-prev", "route-next", "route-toggle",
 "route-close", "route-tempo", "route-status", "route-leiste", "vergleich-select", "build-stand",
 "norm-tabs", "karten-legende", "map-steuerung", "routen-chips", "karte-container", "cluster-container",
 "cluster-canvas", "netz-container", "baum-container", "schnitt-container", "bausteine-container", "palette-trigger", "detail", "toast", "ansicht-reset", "pane", "norm-einleitung", "ebenen-chips",
 "start-container", "dok-container", "matrix-container", "dokumente-container", "aufbau-container", "lernen-container", "tour-container", "rollen-container", "spiel-container", "quiz-bereich", "quiz-best", "karten-bereich", "quiz-start", "seiten-nav", "nav-toggle", "norm-gruppe-titel", "norm-filter", "karten-legende-details", "spiel-dialog", "nav-einklappen", "nav-wieder"
].forEach(function (id) { ids[id] = new Element("div"); });
ids["cluster-canvas"] = new Element("canvas");
ids["cluster-canvas"].clientWidth = 1000; ids["cluster-canvas"].clientHeight = 600;
ids["route-leiste"].hidden = true;

function alleKnoten(node, out) {
  out = out || [];
  if (!node) return out;
  if (node instanceof Element) {
    out.push(node);
    (node.children || []).forEach(function (c) { alleKnoten(c, out); });
  }
  return out;
}
function querySelectorAll(sel) {
  if (sel.charAt(0) === "#") return ids[sel.slice(1)] ? [ids[sel.slice(1)]] : [];
  var klasse = sel.split(".").pop();
  var out = [];
  Object.keys(ids).forEach(function (id) {
    alleKnoten(ids[id]).forEach(function (n) {
      if (n.classList.contains(klasse)) out.push(n);
    });
  });
  return out;
}

var document = {
  createElement: function (t) { return new Element(t); },
  createElementNS: function (ns, t) { var e = new Element(t); e.namespaceURI = ns; return e; },
  createTextNode: function (t) { var e = new Element("#text"); e.textContent = t; return e; },
  getElementById: function (id) { return ids[id] || null; },
  querySelector: function (s) { var r = querySelectorAll(s); return r[0] || null; },
  querySelectorAll: querySelectorAll,
  addEventListener: function (t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); },
  removeEventListener: function () {},
  dispatchEvent: function (ev) { (this.listeners[ev.type] || []).forEach(function (f) { f(ev); }); return true; },
  body: new Element("body"),
  documentElement: new Element("html"),
  activeElement: null,
  listeners: {}
};
document.body.appendChild = function (c) { c.parentNode = this; this.children.push(c); return c; };

var windowListeneren = {};
var HISTORIE = [];
function speicherStub() {
  var daten = {};
  return {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(daten, k) ? daten[k] : null; },
    setItem: function (k, v) { daten[k] = String(v); },
    removeItem: function (k) { delete daten[k]; },
    clear: function () { daten = {}; }
  };
}

var window = {
  sessionStorage: speicherStub(),
  localStorage: speicherStub(),
  addEventListener: function (t, f) { (windowListeneren[t] = windowListeneren[t] || []).push(f); },
  removeEventListener: function () {},
  dispatchEvent: function (ev) {
    ev.target = ev.target || window;
    (windowListeneren[ev.type] || []).forEach(function (f) { f(ev); });
    return true;
  },
  matchMedia: function (q) { return { matches: false, addEventListener: function () {}, addListener: function () {} }; },
  location: { hash: "" },
  requestAnimationFrame: function (f) { return ECHT_SET_TIMEOUT(f, 0); },
  innerWidth: 1400, innerHeight: 900, devicePixelRatio: 1,
  history: { replaceState: function () {}, pushState: function () { HISTORIE.push(1); } }
};
window.document = document;

var fetches = {};
function ladeDaten() {
  var dir = path.join(ROOT, "data");
  fetches["data/normen/manifest.json"] = JSON.parse(fs.readFileSync(path.join(dir, "normen/manifest.json"), "utf8"));
  fetches["data/normen/verbindungen.json"] = JSON.parse(fs.readFileSync(path.join(dir, "normen/verbindungen.json"), "utf8"));
  fetches["data/bausteine.json"] = JSON.parse(fs.readFileSync(path.join(dir, "bausteine.json"), "utf8"));
  fetches["data/dokumente.json"] = JSON.parse(fs.readFileSync(path.join(dir, "dokumente.json"), "utf8"));
  fetches["data/aufbau.json"] = JSON.parse(fs.readFileSync(path.join(dir, "aufbau.json"), "utf8"));
  fetches["data/lernen.json"] = JSON.parse(fs.readFileSync(path.join(dir, "lernen.json"), "utf8"));
  fetches["data/tour.json"] = JSON.parse(fs.readFileSync(path.join(dir, "tour.json"), "utf8"));
  fetches["data/rollen.json"] = JSON.parse(fs.readFileSync(path.join(dir, "rollen.json"), "utf8"));
  fetches["data/spiel.json"] = JSON.parse(fs.readFileSync(path.join(dir, "spiel.json"), "utf8"));
  fetches["manifest.json"] = fetches["data/normen/manifest.json"];
  fetches["data/normen/verbindungen.json"].kanten.forEach(function () {});
  fetches["data/normen/manifest.json"].normen.forEach(function (m) {
    var id = m.id;
    fetches["data/normen/" + id + ".json"] = JSON.parse(fs.readFileSync(path.join(dir, "normen/" + id + ".json"), "utf8"));
    fetches[id + ".json"] = fetches["data/normen/" + id + ".json"];
  });
}
ladeDaten();

global.window = window; global.document = document; window.App = {};
Object.defineProperty(global, "App", { get: function () { return window.App; }, configurable: true });
global.fetch = function (url) {
  var key = String(url);
  var treffer = null;
  Object.keys(fetches).forEach(function (k) { if (key.indexOf(k) !== -1 && (!treffer || k.length > treffer.length)) treffer = k; });
  if (!treffer) return Promise.reject(new Error("fetch fehlt: " + key));
  return Promise.resolve({ ok: true, json: function () { return Promise.resolve(fetches[treffer]); } });
};
global.CustomEvent = function (t, o) { this.type = t; this.detail = (o && o.detail) || {}; };
global.addEventListener = function (t, f) { window.addEventListener(t, f); };
global.matchMedia = window.matchMedia;
global.requestAnimationFrame = window.requestAnimationFrame;
global.innerWidth = 1400; global.innerHeight = 900; global.devicePixelRatio = 1;

global.location = window.location; global.history = window.history = {
  replaceState: function (s, t, url) { if (url !== undefined) location.hash = url; },
  pushState: function (s, t, url) { if (url !== undefined) location.hash = url; HISTORIE.push(url); }
};
global.sessionStorage = window.sessionStorage;
global.localStorage = window.localStorage;
global.HTMLElement = Element; global.SVGElement = Element; global.alert = function (m) { console.log("ALERT:", m); };

var FEHLER = [];
function praefix() {
  global.setTimeout = function (f, ms) { return ECHT_SET_TIMEOUT(f, 0); };
  global.clearTimeout = ECHT_CLEAR_TIMEOUT;
}

["js/state.js", "js/data.js", "js/router.js", "js/start.js", "js/dok.js", "js/matrix.js", "js/dokumente.js", "js/aufbau.js", "js/lernen.js", "js/tour.js", "js/rollen.js", "js/spiel.js", "js/app.js",
 "js/map.js", "js/detail.js", "js/cluster.js", "js/palette.js", "js/netz.js", "js/bausteine.js", "js/schnitt.js"].forEach(function (f) {
  var src = fs.readFileSync(path.join(ROOT, f), "utf8");
  try { (0, eval)(src); console.log("geladen:", f); }
  catch (e) { FEHLER.push(f + ": " + e.message + "\n" + e.stack.split("\n").slice(0, 4).join("\n")); }
});

praefix();

function warte(ms) { return new Promise(function (res) { ECHT_SET_TIMEOUT(res, ms); }); }
function assert(cond, msg) { if (!cond) { FEHLER.push("ASSERT: " + msg); console.log("FAIL:", msg); } else console.log("ok:", msg); }

(async function () {
  await warte(50);
  await warte(50);

  /* Lazy-Loading: nach dem Start nur Metadaten + die aktive Norm geladen */
  assert(App.normMeta && Object.keys(App.normMeta).length === 21, "21 Normen im Manifest (Meta)");
  assert(App.aktiveNorm, "aktive Norm gesetzt");
  assert(Object.keys(App.normen).length === 1, "Lazy-Init: nur 1 Norm voll geladen, gefunden " + Object.keys(App.normen).length);
  assert(typeof App.ladeNorm === "function" && typeof App.mitAllen === "function", "Lazy-Lade-API vorhanden");
  await App.ladeAlleNormen();
  await warte(50);
  assert(Object.keys(App.normen).length === 21, "nach ladeAlleNormen: 21 Normen geladen, gefunden " + Object.keys(App.normen).length);
  /* ISO 27001 Annex A vollstaendig: alle 93 Kontrollen eingearbeitet */
  var iso27001 = App.getNorm("iso27001");
  var annexA = iso27001.kapitel.filter(function (k) { return /^A\./.test(k.ref); });
  assert(annexA.length === 93, "ISO 27001: 93 Annex-A-Kontrollen, gefunden " + annexA.length);
  assert(iso27001.kapitel.length === 114, "ISO 27001: 114 Kapitel (HS + Annex A), gefunden " + iso27001.kapitel.length);
  var refs = {};
  annexA.forEach(function (k) { refs[k.ref] = true; });
  ["A.5.1","A.5.23","A.6.7","A.7.9","A.8.24","A.8.30"].forEach(function (r) {
    assert(refs[r], "ISO 27001 Annex A enthaelt " + r);
  });

  /* Atlas 2.0: Start-/Dokument-/Matrix-Ansicht */
  App.ansichtWechseln("start");
  await warte(20);
  /* Intuitions-Pass: Handlungseinstieg + sichtbare Kernaussagen */
  var aktionen = querySelectorAll("start-aktion");
  assert(aktionen.length === 4, "Start: 4 Handlungs-Kacheln (Was willst du tun?), gefunden " + aktionen.length);
  aktionen[0].dispatchEvent({ type: "click", target: aktionen[0] });
  await warte(20);
  assert(App.ansicht === "lernen", "Start: Kachel 'Grundlagen lernen' oeffnet die Lernen-Ansicht (" + App.ansicht + ")");
  App.ansichtWechseln("start");
  await warte(20);
  var kacheln = querySelectorAll("start-kachel");
  assert(kacheln.length === 21, "Start: 21 Norm-Kacheln, gefunden " + kacheln.length);
  App.ansichtWechseln("dok");
  await warte(20);
  var dokKapitel = querySelectorAll("dok-kapitel");
  assert(dokKapitel.length === App.aktiveNorm.kapitel.length, "Dok: " + App.aktiveNorm.kapitel.length + " Kapitel-Accordions, gefunden " + dokKapitel.length);
  var dokKurz = querySelectorAll("dok-kapitel-kurz");
  assert(dokKurz.length === App.aktiveNorm.kapitel.length, "Dok: Kernaussagen sichtbar ohne Klick (" + dokKurz.length + ")");
  var iv = querySelectorAll("dok-iv-eintrag");
  assert(iv.length === App.aktiveNorm.kapitel.length, "Dok: Inhaltsverzeichnis vollstaendig, " + iv.length);
  var alleAufBtn = querySelectorAll("dok-alle-oeffnen")[0];
  assert(alleAufBtn, "Dok: Alle-oeffnen-Button vorhanden");
  alleAufBtn.dispatchEvent({ type: "click", target: alleAufBtn });
  await warte(20);
  var kapitelOffen = querySelectorAll("dok-kapitel").filter(function (k) { return k.open; }).length;
  assert(kapitelOffen === App.aktiveNorm.kapitel.length, "Dok: Alle Kapitel geoeffnet (" + kapitelOffen + ")");
  var alleZuBtn = querySelectorAll("dok-alle-schliessen")[0];
  assert(alleZuBtn, "Dok: Alle-schliessen-Button vorhanden");
  alleZuBtn.dispatchEvent({ type: "click", target: alleZuBtn });
  await warte(20);
  var kapitelZu = querySelectorAll("dok-kapitel").filter(function (k) { return k.open; }).length;
  assert(kapitelZu === 0, "Dok: Alle Kapitel geschlossen (" + kapitelZu + ")");
  App.ansichtWechseln("matrix");
  await warte(20);
  var matrixZellen = querySelectorAll("matrix-link");
  assert(matrixZellen.length > 80, "Matrix: " + matrixZellen.length + " verlinkbare Zellen");
  var wahlKaesten = querySelectorAll("matrix-wahl-eintrag");
  assert(wahlKaesten.length === 21, "Matrix: 21 Spalten-Wahl-Eintraege (9 HS + 12 Begleit-Normen), gefunden " + wahlKaesten.length);
  /* ISO 27002 als Leitfaden-Spalte dazuschalten -> thematische Zellen erscheinen */
  var cb27002 = wahlKaesten[9].children ? wahlKaesten[9].children[0] : null;
  assert(cb27002 && cb27002.type === "checkbox", "Matrix: ISO-27002-Checkbox gefunden");
  cb27002.checked = true;
  cb27002.dispatchEvent({ type: "change", target: cb27002 });
  await warte(20);
  var themenZellen = querySelectorAll("ist-thematisch");
  assert(themenZellen.length > 0, "Matrix: " + themenZellen.length + " thematische Zellen (Leitfaden-Spalte)");
  var volleZahl = querySelectorAll("matrix-link").length;
  /* ISO 1401 abwaehlen -> weniger Zellen */
  var cb14001 = wahlKaesten[1].children ? wahlKaesten[1].children[0] : null;
  assert(cb14001 && cb14001.type === "checkbox", "Matrix: Checkbox im Wahl-Eintrag gefunden");
  if (cb14001) cb14001.checked = false;
  cb14001.dispatchEvent({ type: "change", target: cb14001 });
  await warte(20);
  var matrixZellen2 = querySelectorAll("matrix-link");
  assert(matrixZellen2.length < volleZahl, "Matrix: nach Abwahl eine Spalte weniger (" + volleZahl + " -> " + matrixZellen2.length + ")");
  var matrixKlick = matrixZellen2[0];
  matrixKlick.dispatchEvent({ type: "click", target: matrixKlick });
  await warte(20);
  assert(App.ansicht === "dok", "Matrix-Zellen-Klick oeffnet die Dokument-Ansicht (ansicht=" + App.ansicht + ")");
  assert(typeof App.dokFokussieren === "function", "dokFokussieren vorhanden");
  assert(ids["vergleich-select"].hidden === true, "Vergleich in Nicht-Karten-Ansicht versteckt");
  assert(ids["karten-legende-details"].hidden === true, "Legende in Nicht-Karten-Ansicht versteckt");
  /* ISO 27002: alle 93 Kontrollen + Nutzung = 94 Kapitel */
  App.showNorm("iso27002", null, null);
  App.ansichtWechseln("dok");
  await warte(20);
  var dok27002 = querySelectorAll("dok-kapitel");
  assert(dok27002.length === 94, "ISO 27002: 94 Kapitel-Accordions (1 Nutzung + 93 Kontrollen), gefunden " + dok27002.length);
  App.showNorm("iso9001", null, null);
  App.ansichtWechseln("karte");
  await warte(20);
  assert(ids["karten-legende-details"].hidden === false, "Legende in Karten-Ansicht sichtbar");

  /* Dokumentenliste */
  App.ansichtWechseln("dokumente");
  await warte(20);
  var dokKarten = querySelectorAll("dokument-karte");
  assert(dokKarten.length === 18, "Dokumente: 18 Karten (inkl. SAMP/AMP), gefunden " + dokKarten.length);
  var dokChips = querySelectorAll("dokument-chip");
  assert(dokChips.length > 40, "Dokumente: " + dokChips.length + " Norm-Chips gesamt");
  var downloads = querySelectorAll("dokument-download");
  assert(downloads.length === 18, "Dokumente: 18 Vorlage-Downloads, gefunden " + downloads.length);
  var docx = downloads.filter(function (d) { return (d.href || "").indexOf(".docx") !== -1; }).length;
  var xlsx = downloads.filter(function (d) { return (d.href || "").indexOf(".xlsx") !== -1; }).length;
  assert(docx === 4 && xlsx === 14, "Dokumente: 4 Word- + 14 Excel-Vorlagen (docx " + docx + " / xlsx " + xlsx + ")");
  assert(downloads.every(function (d) { return (d.href || "").indexOf("vorlagen/") === 0; }), "Dokumente: Download-Links zeigen auf vorlagen/");
  var dokFilter = querySelectorAll("dokumente-filter-btn");
  assert(dokFilter.length === 6, "Dokumente: 6 Filter-Buttons (Alle + 5 Typen), gefunden " + dokFilter.length);
  dokFilter[4].dispatchEvent({ type: "click", target: dokFilter[4] });
  await warte(20);
  var dokKartenGefiltert = querySelectorAll("dokument-karte");
  assert(dokKartenGefiltert.length < dokKarten.length, "Dokumente: Filter reduziert Karten (" + dokKarten.length + " -> " + dokKartenGefiltert.length + ")");
  var dokChip = querySelectorAll("dokument-chip")[0];
  dokChip.dispatchEvent({ type: "click", target: dokChip });
  await warte(20);
  assert(App.ansicht === "dok", "Dokument-Chip oeffnet die Dokument-Ansicht (ansicht=" + App.ansicht + ")");

  /* Aufbau-Wegweiser */
  App.ansichtWechseln("aufbau");
  await warte(20);
  var schritte = querySelectorAll("aufbau-schritt");
  assert(schritte.length === 8, "Aufbau: 8 Schritte, gefunden " + schritte.length);
  var aufgaben = querySelectorAll("aufbau-aufgabe");
  assert(aufgaben.length >= 30, "Aufbau: " + aufgaben.length + " Aufgaben (abhakbar)");
  var aufbauChips = querySelectorAll("aufbau-norm-chip");
  assert(aufbauChips.length > 60, "Aufbau: " + aufbauChips.length + " Norm-Chips ueber alle Schritte");
  var ersteCheckbox = aufgaben[0].children ? aufgaben[0].children[0].children[0] : null;
  assert(ersteCheckbox && ersteCheckbox.type === "checkbox", "Aufbau: Checkbox je Aufgabe vorhanden");
  ersteCheckbox.checked = true;
  ersteCheckbox.dispatchEvent({ type: "change", target: ersteCheckbox });
  await warte(20);
  var erledigte = querySelectorAll("aufbau-aufgabe").filter(function (a) { return a.classList.contains("ist-erledigt"); });
  assert(erledigte.length === 1, "Aufbau: Aufgabe abgehakt -> Fortschritt sichtbar (" + erledigte.length + " erledigt)");
  App.ansichtWechseln("karte");
  await warte(20);

  /* Lernen-Ansicht: Einstieg, Glossar, Lernkarten, Quiz */
  App.ansichtWechseln("lernen");
  await warte(20);
  assert(typeof App.renderLernen === "function", "Lernen: renderLernen vorhanden");
  var einstiegKapitel = querySelectorAll("lern-einstieg-kapitel");
  assert(einstiegKapitel.length === 5, "Lernen: 5 Einstiegs-Kapitel, gefunden " + einstiegKapitel.length);
  assert(querySelectorAll("lern-pdca-name").length === 4, "Lernen: PDCA-Kreis mit 4 Segmenten");
  /* Tab-Wechsel zu Glossar */
  var glossarTab = null;
  querySelectorAll("lern-tab").forEach(function (t) {
    if (t.dataset.lernTab === "glossar") glossarTab = t;
  });
  assert(glossarTab, "Lernen: Tab Glossar gefunden");
  glossarTab.dispatchEvent({ type: "click", target: glossarTab });
  await warte(20);
  var glossarBegriffe = querySelectorAll("lern-glossar-begriff");
  assert(glossarBegriffe.length >= 10, "Lernen: " + glossarBegriffe.length + " Glossar-Begriffe");
  /* Tab-Wechsel zu Lernkarten */
  var kartenTab = null;
  querySelectorAll("lern-tab").forEach(function (t) {
    if (t.dataset.lernTab === "karten") kartenTab = t;
  });
  assert(kartenTab, "Lernen: Tab Lernkarten gefunden");
  kartenTab.dispatchEvent({ type: "click", target: kartenTab });
  await warte(20);
  var karte = querySelectorAll("lern-karte");
  assert(karte.length === 1, "Lernen: Lernkarte gerendert");
  karte[0].dispatchEvent({ type: "click", target: karte[0] });
  await warte(20);
  assert(querySelectorAll("lern-karte-titel").length === 1, "Lernen: Karte umgedreht (Titel sichtbar)");
  /* (kein Debug) */
  var gewusstBtn = querySelectorAll("lern-karten-btn").filter(function (b) { return b.classList.contains("ist-gewusst"); })[0];
  assert(gewusstBtn, "Lernen: Gewusst-Button vorhanden");
  gewusstBtn.dispatchEvent({ type: "click", target: gewusstBtn });
  await warte(20);
  var zaehler = querySelectorAll("lern-karten-zaehler")[0];
  assert(zaehler && zaehler.textContent.indexOf("1 gewusst") !== -1, "Lernen: Fortschritt gespeichert (" + (zaehler && zaehler.textContent) + ")");
  /* Quiz: Frage + 4 Optionen + richtige Antwort */
  var quizTab = null;
  querySelectorAll("lern-tab").forEach(function (t) {
    if (t.dataset.lernTab === "quiz") quizTab = t;
  });
  assert(quizTab, "Lernen: Tab Quiz gefunden");
  quizTab.dispatchEvent({ type: "click", target: quizTab });
  await warte(20);
  var startBtn = querySelectorAll("lern-quiz-start")[0];
  assert(startBtn, "Lernen: Quiz-Start-Button vorhanden");
  startBtn.dispatchEvent({ type: "click", target: startBtn });
  await warte(20);
  var frage = querySelectorAll("lern-quiz-frage");
  assert(frage.length === 1, "Lernen: Quiz-Frage gerendert");
  var optionen = querySelectorAll("lern-quiz-option");
  assert(optionen.length === 4, "Lernen: 4 Antwort-Optionen, gefunden " + optionen.length);
  var richtige = optionen.filter(function (o) { return o.dataset.richtig === "1"; });
  assert(richtige.length === 1, "Lernen: genau 1 richtige Option");
  richtige[0].dispatchEvent({ type: "click", target: richtige[0] });
  await warte(20);
  var feedback = querySelectorAll("lern-quiz-feedback");
  assert(feedback.length === 1 && feedback[0].classList.contains("ist-richtig"), "Lernen: richtig beantwortet -> Feedback");

  /* Risiko-Tour: gefuehrte Erkundung der Verbindungen */
  App.ansichtWechseln("tour");
  await warte(20);
  assert(typeof App.renderTour === "function", "Tour: renderTour vorhanden");
  var tourPunkte = querySelectorAll("tour-punkt");
  assert(tourPunkte.length === 8, "Tour: 8 Stationen im Pfad, gefunden " + tourPunkte.length);
  var tourStation = querySelectorAll("tour-station");
  assert(tourStation.length === 1, "Tour: 1 aktive Station gerendert");
  var tourChip = querySelectorAll("tour-norm-chip")[0];
  assert(tourChip, "Tour: Norm-Chip der Station vorhanden");
  var tourWeiter = querySelectorAll("tour-nav-weiter")[0];
  assert(tourWeiter, "Tour: Weiter-Button vorhanden");
  tourWeiter.dispatchEvent({ type: "click", target: tourWeiter });
  await warte(20);
  assert(App.tourSchritt() === 1, "Tour: Weiter schaltet auf Station 2, ist " + App.tourSchritt());
  var tourZurueck = querySelectorAll("tour-nav-zurueck")[0];
  tourZurueck.dispatchEvent({ type: "click", target: tourZurueck });
  await warte(20);
  assert(App.tourSchritt() === 0, "Tour: Zurueck schaltet auf Station 1, ist " + App.tourSchritt());
  var aktivPunkt = querySelectorAll("tour-punkt").filter(function (li) { return li.classList.contains("is-aktiv"); });
  assert(aktivPunkt.length === 1, "Tour: genau 1 aktiver Pfad-Punkt");
  var tourKapBtn = querySelectorAll("tour-kapitel-btn")[0];
  assert(tourKapBtn, "Tour: Kapitel-Oeffnen-Button vorhanden");
  tourKapBtn.dispatchEvent({ type: "click", target: tourKapBtn });
  await warte(50);
  assert(App.ansicht === "dok" && App.aktiveNorm && App.aktiveNorm.id === "iso9001", "Tour: Kapitel-Oeffnen wechselt zur Norm in der Dok-Ansicht (" + App.aktiveNorm.id + ")");

  /* Rollen & RACI */
  App.ansichtWechseln("rollen");
  await warte(20);
  assert(typeof App.renderRollen === "function", "Rollen: renderRollen vorhanden");
  var rollenKarten = querySelectorAll("rolle-karte");
  assert(rollenKarten.length === 12, "Rollen: 12 Rollenkarten, gefunden " + rollenKarten.length);
  var raciZeilen = querySelectorAll("rollen-raci-zeile");
  assert(raciZeilen.length === 11, "RACI: 11 Aktivitaeten (Zeilen), gefunden " + raciZeilen.length);
  var alleOk = raciZeilen.every(function (zeile) {
    var as = zeile.children.filter(function (z) { return z.classList.contains("raci-zelle-A"); });
    return as.length === 1;
  });
  assert(alleOk, "RACI: jede Zeile hat genau 1 Accountable (A)");
  var legende = querySelectorAll("raci-legende-chip");
  assert(legende.length === 4, "RACI: 4 Legenden-Chips (R/A/C/I), gefunden " + legende.length);
  var rollenChips = querySelectorAll("rolle-norm-chip");
  assert(rollenChips.length > 30, "Rollen: " + rollenChips.length + " Norm-Chips ueber alle Rollen");
  rollenChips[0].dispatchEvent({ type: "click", target: rollenChips[0] });
  await warte(20);
  assert(App.ansicht === "dok", "Rollen: Chip-Klick oeffnet die Dok-Ansicht (" + App.ansicht + ")");

  /* ISMS-Spiel im MadTV-Stil: Zeit, Vorfaelle, Sieg */
  App.ansichtWechseln("spiel");
  await warte(20);
  assert(typeof App.renderSpiel === "function", "Spiel: renderSpiel vorhanden");
  assert(typeof App.spielStatus === "function", "Spiel: spielStatus-API vorhanden");
  var raumBtns = querySelectorAll("spiel-raum-btn");
  assert(raumBtns.length === 7, "Spiel: 7 Raum-Buttons (Etagen-Navigation), gefunden " + raumBtns.length);
  var st0 = App.spielStatus();
  assert(st0.tag === 1 && st0.uhr === 480 && st0.gegenstaende === 0, "Spiel: startet bei Tag 1, 08:00 Uhr, 0 Nachweise (uhr=" + st0.uhr + ")");
  assert(st0.budget === 50000 && st0.gekauft === 0, "Spiel: Startbudget 50.000 Euro, 0 Massnahmen gekauft (budget=" + st0.budget + ")");
  assert(st0.ruf === 50, "Spiel: Ruf-System startet bei 50/100 (ruf=" + st0.ruf + ")");
  assert(document.body.classList.contains("nur-spiel") === true, "Spiel: Standalone-Modus aktiv (Seitenleiste/Kopf ausgeblendet)");
  assert(querySelectorAll("spiel-exit")[0], "Spiel: Website-Exit-Button in der Toolbar");
  assert(st0.angebote === (App.spielDaten().markt || []).length, "Spiel: Tag 1 bietet alle Massnahmen an (angebote=" + st0.angebote + ")");
  assert(st0.phase === 1, "Spiel: Aufbau startet bei Phase 1 Kontext & Fuehrung (phase=" + st0.phase + ")");
  assert(querySelectorAll("spiel-phase").length === 5, "Spiel: 5 Aufbau-Phasen in der Checkliste, gefunden " + querySelectorAll("spiel-phase").length);
  assert(querySelectorAll("spiel-phase.ist-aktiv").length === 1, "Spiel: genau 1 aktive Phase markiert");
  /* Standard-Browser-Game-Features: Maus-Buttons + Tastatur-Features */
  assert(querySelectorAll("spiel-dpad-btn").length === 5, "Spiel: D-Pad mit 5 Knoepfen fuer Maus/Touch, gefunden " + querySelectorAll("spiel-dpad-btn").length);
  assert(querySelectorAll("spiel-pause").length === 1, "Spiel: Pause-Button vorhanden (Taste P)");
  assert(querySelectorAll("spiel-hilfe").length === 1, "Spiel: Hilfe-Button vorhanden (Taste H)");
  var hilfeBtn = querySelectorAll("spiel-hilfe")[0];
  hilfeBtn.dispatchEvent({ type: "click", target: hilfeBtn });
  await warte(5);
  assert(querySelectorAll("spiel-hilfe-zeile").length >= 4, "Spiel: Hilfe-Overlay oeffnet mit Steuerung & Regeln");
  var wegBtn = querySelectorAll("spiel-hilfe-box .ist-zu")[0] || querySelectorAll("spiel-ctrl-btn.ist-zu")[0];
  wegBtn.dispatchEvent({ type: "click", target: wegBtn });
  await warte(5);
  assert(querySelectorAll("spiel-hilfe-zeile").length === 0, "Spiel: Hilfe-Overlay schliesst wieder");
  assert(querySelectorAll("spiel-figur").length === 1, "Spiel: Figur-Wechsel-Button vorhanden");
  assert(querySelectorAll("spiel-hud-chip").length >= 5, "Spiel: HTML-Statusbar mit HUD-Chips (Tag/Phase/Sicherheit/Ruf/Budget), gefunden " + querySelectorAll("spiel-hud-chip").length);
  var chip0 = querySelectorAll("spiel-hud-chip")[0];
  assert(chip0.children.length === 2 && /Tag/.test(chip0.children[0].textContent || ""), "Spiel: erster Chip zeigt den Spieltag");
  var pauseBtn = querySelectorAll("spiel-pause")[0];
  pauseBtn.dispatchEvent({ type: "click", target: pauseBtn });
  await warte(5);
  assert(App.spielStatus().pausiert === true, "Spiel: Pause-Klick pausiert das Spiel");
  pauseBtn.dispatchEvent({ type: "click", target: pauseBtn });
  await warte(5);
  assert(App.spielStatus().pausiert === false, "Spiel: zweiter Pause-Klick setzt fort");
  var figurBtn = querySelectorAll("spiel-figur")[0];
  figurBtn.dispatchEvent({ type: "click", target: figurBtn });
  await warte(5);
  assert(App.spielStatus().charakter === "w", "Spiel: Figur-Wechsel auf Frau (charakter=" + App.spielStatus().charakter + ")");
  figurBtn.dispatchEvent({ type: "click", target: figurBtn });
  await warte(5);
  assert(App.spielStatus().charakter === "m", "Spiel: Figur-Wechsel zurueck auf Mann");
  /* Story-Engine: Intro-Cutscene erscheint beim Start, Weiter-Klick schaltet Szenen */
  assert(querySelectorAll("spiel-story").length === 1, "Spiel: Intro-Cutscene erscheint beim ersten Start");
  assert(querySelectorAll("spiel-story-weiter").length === 1, "Spiel: Weiter-Button in der Cutscene");
  var storyKlicks = 0;
  while (querySelectorAll("spiel-story-weiter").length && storyKlicks < 12) {
    var wb = querySelectorAll("spiel-story-weiter")[0];
    wb.dispatchEvent({ type: "click", target: wb });
    await warte(5);
    storyKlicks += 1;
  }
  assert(querySelectorAll("spiel-story").length === 0, "Spiel: Intro-Cutscene nach Weiter-Klicks beendet (" + storyKlicks + " Szenen)");
  /* NPC-Portrait im Dialog (Designer-Grafik statt Emoji) + ESC schliesst */
  var dlgStub = document.getElementById("spiel-dialog");
  document.dispatchEvent({ type: "keydown", key: "e", target: { tagName: "BODY" }, preventDefault: function () {} });
  await warte(5);
  var dialogVoll = dlgStub && !dlgStub.hidden && dlgStub.children.length > 0;
  assert(dialogVoll, "Spiel: Dialog oeffnet mit NPC-Portrait-Grafik");
  document.dispatchEvent({ type: "keydown", key: "Escape", target: { tagName: "BODY" } });
  await warte(5);
  assert(dlgStub.hidden === true, "Spiel: ESC schliesst den Dialog");
  assert(querySelectorAll("spiel-news-item").length >= 1, "Spiel: Ticker-Nachrichten vorhanden");
  assert(querySelectorAll("spiel-inventar-chip").length === 0, "Spiel: Inventar startet leer");
  /* In die Geschaeftsfuehrung gehen */
  var gfBtn = raumBtns.filter(function (b) { return b.dataset.raumId === "gf"; })[0];
  assert(gfBtn, "Spiel: Raum-Button Geschaeftsfuehrung gefunden");
  gfBtn.dispatchEvent({ type: "click", target: gfBtn });
  await warte(20);
  assert(querySelectorAll("spiel-raum-titel")[0].textContent.indexOf("Geschaeftsfuehrung") !== -1, "Spiel: Raumwechsel zur GF funktioniert");
  var gfButtons = querySelectorAll("spiel-aktion-btn").filter(function (b) { return !b.disabled; });
  gfButtons[0].dispatchEvent({ type: "click", target: gfButtons[0] });
  await warte(20);
  var st1 = App.spielStatus();
  assert(st1.gegenstaende === 1, "Spiel: Leitpolitik gesammelt (" + st1.gegenstaende + " Nachweis)");
  assert(st1.sicherheit > st0.sicherheit, "Spiel: Sicherheits-Level gestiegen (" + st0.sicherheit + "% -> " + st1.sicherheit + "%)");
  assert(st1.uhr === 600, "Spiel: 2 Stunden verbraucht -> 10:00 Uhr (uhr=" + st1.uhr + ")");
  assert(st1.budget === 53000, "Spiel: Politik -2.000 Euro + Phasen-Bonus 5.000 Euro (budget=" + st1.budget + ")");
  assert(st1.ruf > st0.ruf, "Spiel: erledigte Aktion verbessert den Ruf (" + st0.ruf + " -> " + st1.ruf + ")");
  assert(querySelectorAll("spiel-aktion-hinweis").length >= 1, "Spiel: gesperrte Aktion zeigt Hinweis");
  /* Markt: Massnahme MFA im IT-Raum kaufen */
  var itBtn = raumBtns.filter(function (b) { return b.dataset.raumId === "it"; })[0];
  itBtn.dispatchEvent({ type: "click", target: itBtn });
  await warte(20);
  var mfaBtn = querySelectorAll("spiel-aktion-btn").filter(function (b) {
    return (b.textContent || "").indexOf("MFA") !== -1 && !b.disabled;
  })[0];
  assert(mfaBtn, "Spiel: MFA-Massnahme im Markt gefunden");
  mfaBtn.dispatchEvent({ type: "click", target: mfaBtn });
  await warte(20);
  var st2 = App.spielStatus();
  assert(st2.gekauft === 1, "Spiel: 1 Massnahme gekauft (gekauft=" + st2.gekauft + ")");
  assert(st2.budget < st1.budget, "Spiel: Kauf hat Budget gesenkt (" + st1.budget + " -> " + st2.budget + ")");
  assert(st2.sicherheit === st1.sicherheit + 6, "Spiel: MFA bringt +6% Sicherheit (" + st1.sicherheit + " -> " + st2.sicherheit + ")");

  /* Papers-Please-Fallmodus: Tag 2 kommt der erste Fall in den Posteingang */
  while (querySelectorAll("spiel-story-weiter").length) {
    var wbx = querySelectorAll("spiel-story-weiter")[0];
    wbx.dispatchEvent({ type: "click", target: wbx });
    await warte(5);
  }
  App.spielZeitSpringen(10);
  await warte(5);
  assert(App.spielStatus().faelle === 1, "Spiel: erster Fall am Tag 2 im Posteingang (faelle=" + App.spielStatus().faelle + ")");
  App.renderSpiel();
  await warte(5);
  var fallBtn = querySelectorAll("spiel-aktion-btn.ist-fall")[0];
  assert(fallBtn, "Spiel: Fall-Button im Posteingang vorhanden");
  fallBtn.dispatchEvent({ type: "click", target: fallBtn });
  await warte(5);
  assert(querySelectorAll("spiel-fall-option").length >= 2, "Spiel: Fall-Overlay zeigt Entscheidungsoptionen");
  var optKorrekt = querySelectorAll("spiel-fall-option")[0];
  var sicherVorFall = App.spielStatus().sicherheit;
  optKorrekt.dispatchEvent({ type: "click", target: optKorrekt });
  await warte(5);
  assert(querySelectorAll("spiel-fall-ergebnis.ist-korrekt").length === 1, "Spiel: Konsequenz-Anzeige nach Fall-Entscheidung");
  assert(App.spielStatus().faelle === 0, "Spiel: Fall aus dem Posteingang entfernt");
  assert(App.spielStatus().sicherheit > sicherVorFall, "Spiel: korrekte Entscheidung erhoeht die Sicherheit");
  var akzeptBtn = querySelectorAll("spiel-fall-ergebnis .spiel-story-weiter")[0];
  akzeptBtn.dispatchEvent({ type: "click", target: akzeptBtn });
  await warte(5);
  assert(querySelectorAll("spiel-fall").length === 0, "Spiel: Fall-Overlay schliesst nach Akzeptieren");

  /* Komplett-Durchlauf: Raeume abgehen, alle moeglichen Aktionen/Vorfaelle abarbeiten */
  var maxRunden = 30;
  for (var runde2 = 0; runde2 < maxRunden; runde2++) {
    var nochFrei = 0;
    for (var ri = 0; ri < raumBtns.length; ri++) {
      raumBtns[ri].dispatchEvent({ type: "click", target: raumBtns[ri] });
      await warte(5);
      /* Markt-Kaeufe (ist-kauf) sparen wir uns: erst die Pflicht-Aktionen (MadTV-Prinzip: priorisieren) */
      var btnsHier = querySelectorAll("spiel-aktion-btn").filter(function (b) {
        if (b.disabled) return false;
        var wrap = b.parentNode;
        return !(wrap && wrap.classList && wrap.classList.contains("ist-kauf"));
      });
      for (var bi = 0; bi < btnsHier.length; bi++) {
        btnsHier[bi].dispatchEvent({ type: "click", target: btnsHier[bi] });
        await warte(5);
        nochFrei += 1;
      }
    }
    if (App.spielStatus().status !== "laeuft") break;
    if (!nochFrei) {
      /* nichts mehr moeglich: Tagesende simulieren -> Einnahmen & neuer Tag */
      App.spielZeitSpringen(10);
      await warte(5);
    }
  }
  assert(App.spielStatus().status === "gewonnen", "Spiel: Audit gewonnen (" + App.spielStatus().status + ", Sicherheit " + App.spielStatus().sicherheit + "%)");
  assert(App.spielStatus().ruf >= 50, "Spiel: Ruf nach komplettem Durchlauf >= 50 (ruf=" + App.spielStatus().ruf + ")");
  assert(App.spielStatus().phase === 5, "Spiel: nach Durchlauf ist Phase 5 (Pruefung & Zertifizierung) erreicht (phase=" + App.spielStatus().phase + ")");
  assert(querySelectorAll("spiel-sieg").length === 1, "Spiel: Sieg-Anzeige sichtbar");
  assert(querySelectorAll("spiel-highscore-zeile").length >= 1, "Spiel: Highscore-Liste nach Spielende sichtbar");
  assert(querySelectorAll("spiel-inventar-chip").length >= 14, "Spiel: alle Nachweise gesammelt (" + querySelectorAll("spiel-inventar-chip").length + ")");
  var spielChip = querySelectorAll("spiel-norm-chip")[0];
  assert(spielChip, "Spiel: Norm-Chips vorhanden");
  spielChip.dispatchEvent({ type: "click", target: spielChip });
  await warte(20);
  assert(App.ansicht === "dok", "Spiel: Norm-Chip oeffnet die Dok-Ansicht (" + App.ansicht + ")");
  assert(document.body.classList.contains("nur-spiel") === false, "Spiel: Standalone-Modus endet beim Verlassen der Spiel-Ansicht");

assert(App.VERSION && App.VERSION.indexOf("2026-12-16") !== -1, "VERSION aktualisiert: " + (App.VERSION || ""));
assert(App.VERSION && App.VERSION.indexOf("Zusammenschau") !== -1, "VERSION aktualisiert: " + (App.VERSION || ""));
assert(App.VERSION && App.VERSION.indexOf("Zoom-Pass") !== -1, "VERSION aktualisiert: " + (App.VERSION || ""));

  /* Kapitelbaum: details-Elemente */
  var zonen = querySelectorAll("baum-zone");
  assert(zonen.length >= 4, "Baum: " + zonen.length + " Zonen gerendert");
  assert(zonen.length && zonen[0].tagName === "DETAILS", "Baum-Zonen sind <details>");
  var offene = zonen.filter(function (z) { return z.open === true; }).length;
  assert(offene >= 1, "Baum: mind. eine Zone offen (alle offen ohne Auswahl), offen=" + offene);

  /* Norm-Netz: Progressive Disclosure */
  App.ansichtWechseln("netz");
  await warte(30);
  var kanten = querySelectorAll("netz-kante");
  var labels = querySelectorAll("netz-label");
  assert(kanten.length === 44, "Netz: alle 44 Kanten, gefunden " + kanten.length);
  assert(labels.length > 0, "Netz: " + labels.length + " Labels vorhanden");
  assert(labels.every(function (l) { return l.hidden; }), "Netz-Labels standardmaessig versteckt");
  var kachel = querySelectorAll("netz-kachel")[0];
  var kachelGruppe = kachel ? kachel.parentNode : null;
  assert(kachelGruppe, "Netz-Kachel gefunden");
  kachelGruppe.dispatchEvent({ type: "mouseenter", target: kachelGruppe });
  var sichtbar = labels.filter(function (l) { return !l.hidden; }).length;
  assert(sichtbar > 0, "Netz: nach Hover sind Labels sichtbar (" + sichtbar + ")");
  var fokusKanten = kanten.filter(function (k) { return k.classList.contains("is-fokus"); }).length;
  assert(fokusKanten > 0, "Netz: " + fokusKanten + " Kanten im Fokus");
  var dim = kanten.filter(function (k) { return k.classList.contains("is-dim"); }).length;
  assert(dim > 0, "Netz: " + dim + " Kanten gedimmt");
  kachelGruppe.dispatchEvent({ type: "mouseleave", target: kachelGruppe });
  assert(labels.every(function (l) { return l.hidden; }), "Netz: Labels nach Mouseleave wieder zu");

  /* Einklappbare Seitenleiste: Button schaltet body-Klasse */
  var einklappBtn = document.getElementById("nav-einklappen");
  assert(einklappBtn, "Nav: Einklapp-Button in der Seitenleiste vorhanden");
  einklappBtn.dispatchEvent({ type: "click", target: einklappBtn });
  await warte(5);
  assert(document.body.classList.contains("nav-zu") === true, "Nav: Klick klappt die Seitenleiste ein (body.nav-zu)");
  var wiederBtn = document.getElementById("nav-wieder");
  assert(wiederBtn, "Nav: Wieder-Einblenden-Button vorhanden");
  wiederBtn.dispatchEvent({ type: "click", target: wiederBtn });
  await warte(5);
  assert(document.body.classList.contains("nav-zu") === false, "Nav: Wieder-Einblenden oeffnet die Seitenleiste");

  /* Normen-Welt: Klick auf Insel = Fokus mit Zoom + Detail */
  var zoomBtns = querySelectorAll("welt-zoom-btn");
  assert(zoomBtns.length === 3, "Welt: Zoom-Steuerleiste mit 3 Buttons (Rein/Raus/Uebersicht), gefunden " + zoomBtns.length);
  var plusBtn = zoomBtns.filter(function (b) { return (b.textContent || "").indexOf("Reinzoomen") !== -1; })[0];
  function findeGruppe() {
    var gefunden = null;
    (function lauf(node) {
      (node.children || []).forEach(function (k) {
        if (!gefunden && String(k.tagName).toLowerCase() === "g" && k.getAttribute && k.getAttribute("id") === "welt-inhalt") gefunden = k;
        lauf(k);
      });
    })(document.getElementById("netz-container"));
    return gefunden;
  }

  var svgGruppe0 = findeGruppe();
  assert(svgGruppe0, "Welt: Zoom-Gruppe im SVG vorhanden");
  plusBtn.dispatchEvent({ type: "click", target: plusBtn });
  await warte(5);
  var svgGruppe1 = findeGruppe();
  assert(svgGruppe1 && svgGruppe1.getAttribute("transform").indexOf("scale(1.25") !== -1, "Welt: Reinzoomen vergroessert die Ansicht (" + (svgGruppe1 ? svgGruppe1.getAttribute("transform") : "-") + ")");
  var resetBtn = zoomBtns.filter(function (b) { return (b.textContent || "").indexOf("Uebersicht") !== -1; })[0];
  resetBtn.dispatchEvent({ type: "click", target: resetBtn });
  await warte(5);
  var svgGruppe2 = findeGruppe();
  assert(svgGruppe2 && svgGruppe2.getAttribute("transform") === "translate(0,0) scale(1)", "Welt: Uebersicht setzt Zoom zurueck");
  var inseln = querySelectorAll("welt-insel");
  assert(inseln.length === 21, "Welt: 21 Inseln, gefunden " + inseln.length);
  var zielInsel = inseln.filter(function (i) { return (i.attributes["aria-label"] || "").indexOf("27001") !== -1; })[0];
  assert(zielInsel, "Welt: Insel ISO 27001 gefunden");
  zielInsel.dispatchEvent({ type: "click", target: zielInsel });
  await warte(20);
  assert(App.netzFokusNorm() === "iso27001", "Welt: Fokus auf ISO 27001, ist " + App.netzFokusNorm());
  var fokussiert = querySelectorAll("welt-insel").filter(function (i) { return i.classList.contains("is-fokus"); });
  assert(fokussiert.length === 1, "Welt: genau 1 Insel im Fokus");
  var sichtbarNachKlick = querySelectorAll("netz-label").filter(function (l) { return !l.hidden; }).length;
  assert(sichtbarNachKlick > 0, "Welt: im Fokus sind " + sichtbarNachKlick + " Kanten-Labels sichtbar");
  var verlassen = querySelectorAll("welt-verlassen")[0];
  assert(verlassen && verlassen.hidden === false, "Welt: Fokus-verlassen-Button sichtbar");
  var detail = querySelectorAll("welt-detail")[0];
  assert(detail && detail.hidden === false, "Welt: Detail-Karte sichtbar");
  var lesenBtn = querySelectorAll("welt-detail-aktionen")[0].children[0];
  lesenBtn.dispatchEvent({ type: "click", target: lesenBtn });
  await warte(20);
  assert(App.ansicht === "dok" && App.aktiveNorm.id === "iso27001", "Welt: 'Norm lesen' oeffnet ISO 27001 in der Dok-Ansicht");
  App.ansichtWechseln("netz");
  await warte(20);
  verlassen = querySelectorAll("welt-verlassen")[0];
  verlassen.dispatchEvent({ type: "click", target: verlassen });
  await warte(20);
  assert(App.netzFokusNorm() === null, "Welt: Fokus verlassen funktioniert");
  assert(querySelectorAll("netz-label").every(function (l) { return l.hidden; }), "Welt: nach Fokus-Verlassen sind alle Labels zu");

  /* Seitenleiste: gruppierte Normen + Filter */
  var gruppenKoepfe = querySelectorAll("norm-gruppe-kopf");
  assert(gruppenKoepfe.length === 3, "Sidebar: 3 Norm-Gruppen (HS/Katalog/Leitfaden), gefunden " + gruppenKoepfe.length);
  var normTabs = querySelectorAll("norm-tab");
  assert(normTabs.length === 21, "Sidebar: 21 Norm-Tabs, gefunden " + normTabs.length);
  var normFilter = document.getElementById("norm-filter");
  normFilter.value = "27001";
  normFilter.dispatchEvent({ type: "input", target: normFilter });
  await warte(20);
  var sichtbareTabs = normTabs.filter(function (t) { return !t.hidden; });
  assert(sichtbareTabs.length === 1 && sichtbareTabs[0].dataset.normId === "iso27001", "Sidebar: Filter '27001' zeigt genau ISO 27001, gefunden " + sichtbareTabs.length);
  normFilter.value = "";
  normFilter.dispatchEvent({ type: "input", target: normFilter });
  await warte(20);
  sichtbareTabs = normTabs.filter(function (t) { return !t.hidden; });
  assert(sichtbareTabs.length === 21, "Sidebar: Filter leeren zeigt alle 21 Normen wieder");

  /* Grundbausteine: HS-Basisansicht */
  App.ansichtWechseln("bausteine");
  await warte(30);
  var bausteinKarten = querySelectorAll("baustein-karte");
  assert(bausteinKarten.length === 8, "Bausteine: 8 Karten, gefunden " + bausteinKarten.length);
  var chips = querySelectorAll("baustein-chip");
  assert(chips.length >= 8 * 7, "Bausteine: mind. 7 Norm-Chips je Karte, gefunden " + chips.length);
  var chipBtn = querySelectorAll("baustein-chip")[0];
  assert(chipBtn && chipBtn.tagName === "BUTTON", "Baustein-Chip ist ein Button");
  chipBtn.dispatchEvent({ type: "click", target: chipBtn });
  assert(App.aktiveNorm && (App.aktiveNorm.id === "iso9001" || App.normen[App.aktiveNorm.id]), "Chip-Klick wechselt die Norm: " + (App.aktiveNorm && App.aktiveNorm.id));

  /* Karte + Kapitelwahl + Breadcrumb */
  App.ansichtWechseln("karte");
  await warte(30);
  var norm = App.aktiveNorm;
  App.selectKapitel(norm.kapitel[2].id);
  await warte(30);
  var crumbs = querySelectorAll("breadcrumb");
  assert(crumbs.length === 1, "Breadcrumb gerendert");
  var aktiv = querySelectorAll("crumb-aktiv");
  assert(aktiv.length === 1 && aktiv[0].textContent.indexOf(norm.kapitel[2].ref) !== -1, "Breadcrumb zeigt aktives Kapitel: " + (aktiv[0] && aktiv[0].textContent.slice(0, 40)));

  /* Route: statischer Laufweg + Schritteliste im Detailpanel, kein animierter Stepper */
  App.selectRoute((norm.karte.routen[0] || {}).id);
  await warte(30);
  assert(App.karte.route === (norm.karte.routen[0] || {}).id, "Route ausgewaehlt");
  var laufweg = querySelectorAll("route-seg");
  assert(laufweg.length > 0, "Route: statischer Laufweg gezeichnet (" + laufweg.length + ")");
  var schritte = querySelectorAll("routen-schritt");
  assert(schritte.length > 0, "Route: Schritteliste im Detailpanel (" + schritte.length + ")");
  var geher = querySelectorAll("route-geher");
  assert(geher.length === 0, "Kein animierter Route-Geher mehr");

  /* Esc schließt Kapitel */
  assert(App.aktivesKapitel, "Kapitel ausgewählt");
  document.dispatchEvent({ type: "keydown", key: "Escape" });
  await warte(30);
  assert(!App.aktivesKapitel, "Esc hebt Kapitel-Auswahl auf");

  /* === Phase 12: ISO-27001-Ebenen, Kamera-Follow, Deep-Link, Reset === */
  var flugZaehler = 0;
  var flugOriginal = App.fliegeZu;
  App.fliegeZu = function (svg, layout, x, y, f) { flugZaehler++; return flugOriginal(svg, layout, x, y, f); };

  /* Ebenen-Chips nur bei Normen mit Annex A */
  App.showNorm("iso9001", null, null);
  await warte(20);
  var ebenenBox = ids["ebenen-chips"];
  assert(ebenenBox && ebenenBox.hidden === true, "Ebenen-Chips bei ISO 9001 versteckt");

  App.showNorm("iso27001", null, null);
  await warte(20);
  assert(ebenenBox.hidden === false, "Ebenen-Chips bei ISO 27001 sichtbar");
  var ebenenBtns = querySelectorAll("ebenen-btn");
  assert(ebenenBtns.length === 3, "Ebenen: 3 Buttons (Gesamt/MS/Annex), gefunden " + ebenenBtns.length);

  /* Ebene "ms": Annex-A-Raeume ausgeblendet */
  ebenenBtns[1].dispatchEvent({ type: "click", target: ebenenBtns[1] });
  await warte(20);
  var raeume = querySelectorAll("raum");
  assert(raeume.length > 0, "Raeume gerendert (" + raeume.length + ")");
  var ausMs = raeume.filter(function (r) { return r.classList.contains("is-aus"); });
  assert(ausMs.length > 0, "Ebene MS: " + ausMs.length + " Annex-A-Raeume ausgeblendet");
  var sichtbarMs = raeume.filter(function (r) { return !r.classList.contains("is-aus"); });
  var alleSichtbar = sichtbarMs.every(function (r) { return !/^A\./.test((r.getAttribute("aria-label") || "").trim()); });
  assert(alleSichtbar, "Ebene MS: keine sichtbare Raum-Bezeichnung beginnt mit A.");

  /* Ebene "annex": HS-Raeume ausgeblendet */
  ebenenBtns[2].dispatchEvent({ type: "click", target: ebenenBtns[2] });
  await warte(20);
  var ausAn = raeume.filter(function (r) { return r.classList.contains("is-aus"); });
  assert(ausAn.length > 0, "Ebene Annex: " + ausAn.length + " HS-Raeume ausgeblendet");
  var sichtbarAn = raeume.filter(function (r) { return !r.classList.contains("is-aus"); });
  var nurAnnex = sichtbarAn.every(function (r) { return /^A\./.test((r.getAttribute("aria-label") || "").trim()); });
  assert(nurAnnex, "Ebene Annex: nur A.-Raeume sichtbar");

  /* Ebene zurueck auf Gesamt */
  ebenenBtns[0].dispatchEvent({ type: "click", target: ebenenBtns[0] });
  await warte(20);
  assert(raeume.every(function (r) { return !r.classList.contains("is-aus"); }), "Ebene Gesamt: alle Raeume sichtbar");

  /* Deep-Link-Fokus: Kamera fliegt zum Kapitel */
  App.selectKapitel(App.aktiveNorm.kapitel[0].id);
  await warte(20);
  flugZaehler = 0;
  window.dispatchEvent({ type: "deep-link-fokus", detail: { kapitelId: App.aktiveNorm.kapitel[0].id } });
  assert(flugZaehler === 1, "Deep-Link-Fokus loest einen Kamera-Flug aus");

  /* Route aktiv: Kamera folgt der Kapitelwahl */
  App.selectRoute((App.aktiveNorm.karte.routen[0] || {}).id);
  await warte(20);
  flugZaehler = 0;
  App.selectKapitel(App.aktiveNorm.kapitel[0].id);
  await warte(20);
  assert(flugZaehler >= 1, "Kamera folgt der Kapitelwahl in der Route (Fluege: " + flugZaehler + ")");

  /* Vollstaendiger Reset ueber Ansicht-zuruecksetzen */
  App.selectKapitel(App.aktiveNorm.kapitel[3].id);
  await warte(20);
  ids["ansicht-reset"].dispatchEvent({ type: "click", target: ids["ansicht-reset"] });
  await warte(20);
  assert(!App.aktivesKapitel, "Reset hebt Kapitel-Auswahl auf");
  assert(!App.suchFilter, "Reset leert den Suchfilter");
  assert(App.karte.ebene === "alles", "Reset stellt Ebene auf Gesamt");

  /* === Phase 13: Zusammenschau + KPI-Badge === */
  App.ansichtWechseln("schnitt");
  await warte(20);
  var themen = querySelectorAll("schnitt-thema");
  assert(themen.length >= 8, "Zusammenschau: " + themen.length + " Themen gerendert");
  var schnittBtns = querySelectorAll("schnitt-kapitel");
  assert(schnittBtns.length > 40, "Zusammenschau: " + schnittBtns.length + " Kapitel-Buttons");
  var risiko = querySelectorAll("schnitt-beschreibung");
  assert(risiko.some(function (d) { return d.textContent.indexOf("Risiken und Chancen") !== -1; }), "Zusammenschau: Risikomanagement-Thema vorhanden");

  /* Klick springt in die Norm und waehlt das Kapitel */
  var ersterSchnitt = schnittBtns[0];
  ersterSchnitt.dispatchEvent({ type: "click", target: ersterSchnitt });
  await warte(30);
  assert(App.ansicht === "karte", "Zusammenschau-Klick wechselt zur Gebäude-Karte");
  assert(!!App.aktivesKapitel, "Zusammenschau-Klick wählt ein Kapitel aus");

  /* KPI-Modus: Badge zeigt Anzahl statt Text */
  App.kpisAn(true);
  await warte(20);
  var badge = querySelectorAll("kpi-badge");
  assert(badge.length > 0, "KPI-Modus: " + badge.length + " Badges sichtbar");
  assert(badge.every(function (b) { return /^\d+$/.test(b.textContent); }), "KPI-Badge zeigt Zahlen");
/* === UX-Pass: Minimap, Lesezeichen, Palette, History === */
  var overlay = querySelectorAll("karten-overlay");
  assert(overlay.length === 1, "Minimap/Zoom-Overlay in der Karte gerendert");
  var viewport = querySelectorAll("minimap-viewport");
  assert(viewport.length === 1, "Minimap-Viewport-Rechteck vorhanden");
  var badge = querySelectorAll("zoom-badge");
  assert(badge.length === 1, "Zoom-Badge vorhanden");
  var zoomKniffe = querySelectorAll("zoom-btn");
  assert(zoomKniffe.length === 2, "Zoom-Buttons (+/-) vorhanden: " + zoomKniffe.length);

  App.selectRoute(null);
  HISTORIE.length = 0;
  var zielKapitel = App.aktiveNorm.kapitel[0];
  if (location.hash.indexOf(zielKapitel.id) !== -1 && App.aktiveNorm.kapitel[1]) zielKapitel = App.aktiveNorm.kapitel[1];
  App.selectKapitel(zielKapitel.id);
  assert(HISTORIE.length >= 1, "History pushState bei Kapitelwahl: " + HISTORIE.length);

  var norm0 = App.aktiveNorm, kap0 = norm0.kapitel[0];
  assert(App.merkenUmschalten(norm0.id, kap0.id) === true, "Lesezeichen setzen");
  assert(App.istGemerkt(norm0.id, kap0.id) === true, "Lesezeichen gelesen");
  assert(App.merkenUmschalten(norm0.id, kap0.id) === false, "Lesezeichen entfernen");
  assert(!App.istGemerkt(norm0.id, kap0.id), "Lesezeichen weg");

  assert(typeof window.paletteOeffnen === "function", "Palette-Funktion vorhanden");
  window.paletteOeffnen();
  assert(window.paletteOffen === true, "Palette oeffnet");
  window.paletteSchliessen();
  assert(window.paletteOffen === false, "Palette schliesst");

  console.log("\n" + (FEHLER.length ? "FEHLER:\n" + FEHLER.join("\n---\n") : "SIMULATION OK"));
  process.exit(FEHLER.length ? 1 : 0);
})().catch(function (e) { console.error("CRASH:", e); process.exit(2); });
