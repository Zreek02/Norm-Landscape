(function () {
  "use strict";

  var App = {
    normen: {},
    aktiveNorm: null,
    ansicht: "karte",
    karte: { kpis: false, route: null, ebene: "alles" },
    aktivesKapitel: null,
    verbindungen: { kanten: [] },
    routeLaueft: false,
    _autoplayTimer: null
  };
  window.App = App;

  App.VERSION = "2026-12-14 / Risiko & BCM (ISO 31000/22301), Grundbausteine, Zusammenschau-Ansicht";

  App.toast = function (text) {
    var t = document.getElementById("toast");
    t.textContent = text;
    t.hidden = false;
    clearTimeout(App._toastTimer);
    App._toastTimer = setTimeout(function () { t.hidden = true; }, 2200);
  };

  App.loadManifest = function () {
    return fetch("data/normen/manifest.json").then(function (r) {
      if (!r.ok) throw new Error("manifest.json nicht ladbar (" + r.status + ")");
      return r.json();
    }).then(function (manifest) {
      var proms = (manifest.normen || []).map(function (id) {
        return fetch("data/normen/" + id + ".json").then(function (r) {
          if (!r.ok) throw new Error(id + ".json nicht ladbar");
          return r.json();
        }).then(function (norm) {
          App.normen[norm.id] = norm;
        }).catch(function (e) {
          console.warn("Norm übersprungen:", id, e);
        });
      });
      proms.push(fetch("data/bausteine.json").then(function (r) {
        if (!r.ok) throw new Error("bausteine.json nicht ladbar");
        return r.json();
      }).then(function (b) {
        App.bausteine = b;
      }).catch(function (e) {
        console.warn("Grundbausteine uebersprungen:", e);
        App.bausteine = { bausteine: [] };
      }));
      proms.push(fetch("data/normen/verbindungen.json").then(function (r) {
        if (!r.ok) throw new Error("verbindungen.json nicht ladbar");
        return r.json();
      }).then(function (v) {
        App.verbindungen = v;
      }).catch(function (e) {
        console.warn("Verbindungen übersprungen:", e);
        App.verbindungen = { kanten: [] };
      }));
      return Promise.all(proms);
    });
  };

  App.getNorm = function (id) { return App.normen[id] || null; };

  function normFarbeSetzen() {
    document.documentElement.style.setProperty("--norm-farbe", "#4f46e5");
  }

  App.showNorm = function (normId, kapitelId, routeId) {
    App.autoplayStop();
    var norm = App.getNorm(normId);
    if (!norm) {
      var erste = Object.keys(App.normen)[0];
      if (!erste) return;
      normId = erste;
      norm = App.normen[erste];
    }
    App.aktiveNorm = norm;
    App.karte.route = routeId || null;
    App.kpisAn(App.karte.kpis);
    normFarbeSetzen();

    document.getElementById("norm-einleitung").textContent = norm.einleitung;
    document.title = "Normen-Atlas – " + norm.name;

    renderTabs(normId);
    renderRouten(norm);
    renderEbenen(norm);
    renderBaum(norm);

    App.selectKapitel(kapitelId || null);
    window.dispatchEvent(new CustomEvent("norm-geladen", { detail: { norm: norm } }));
  };

  App.selectKapitel = function (kapitelId) {
    App.aktivesKapitel = kapitelId || null;
    var norm = App.aktiveNorm;
    var kapitel = kapitelId ? findKapitel(norm, kapitelId) : null;
    window.dispatchEvent(new CustomEvent("kapitel-gewaehlt", {
      detail: { norm: norm, kapitel: kapitel, route: App.karte.route }
    }));
    renderBaum(norm);
    setHash(norm.id, kapitelId, App.karte.route);
    if (kapitel && window.innerWidth && window.innerWidth < 700) {
      var pane = document.getElementById("detail");
      if (pane && pane.scrollIntoView) {
        var reduziert = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        try { pane.scrollIntoView({ behavior: reduziert ? "auto" : "smooth", block: "nearest" }); }
        catch (e) { pane.scrollIntoView(); }
      }
    }
  };

  App.selectRoute = function (routeId) {
    App.autoplayStop();
    App.karte.route = routeId;
    var norm = App.aktiveNorm;
    renderRouten(norm);
    window.dispatchEvent(new CustomEvent("route-gewaehlt", {
      detail: { norm: norm, route: routeId ? findRoute(norm, routeId) : null }
    }));
    setHash(norm.id, App.aktivesKapitel, routeId);
    if (routeId) App.routeStart(false);
    else App.routeEnde();
  };

  /* Interaktiver Route-Stepper: Vor/Zurück/Pause/Tempo/Ende */
  App._routeIdx = 0;
  App.routeTempo = 1;

  function routeKnotenZuKapitel(route, idx) {
    var norm = App.aktiveNorm;
    var kid = route.knoten[idx];
    var kn = (norm.karte.knoten || []).filter(function (k) { return k.id === kid; })[0];
    return kn ? App.findKapitel(norm, kn.kapitelId) : null;
  }

  function routeSchrittAnzeigen() {
    var route = App.karte.route ? findRoute(App.aktiveNorm, App.karte.route) : null;
    if (!route) return;
    var kap = routeKnotenZuKapitel(route, App._routeIdx || 0);
    if (kap) App.selectKapitel(kap.id);
    var status = document.getElementById("route-status");
    var toggle = document.getElementById("route-toggle");
    if (status) status.textContent = "Schritt " + ((App._routeIdx || 0) + 1) + " / " + route.knoten.length +
      (kap ? ": " + kap.ref + " " + kap.titel : "");
    if (toggle) toggle.textContent = App.routeLaueft ? "Pause" : "Abspielen";
  }

  function routeTimer() {
    clearTimeout(App._autoplayTimer);
    App._autoplayTimer = setTimeout(function () {
      var route = App.karte.route ? findRoute(App.aktiveNorm, App.karte.route) : null;
      if (!App.routeLaueft || !route) return;
      if ((App._routeIdx || 0) + 1 >= route.knoten.length) {
        App.routeLaueft = false;
        App.toast("Route abgeschlossen: " + route.name);
        routeSchrittAnzeigen();
        return;
      }
      App._routeIdx = (App._routeIdx || 0) + 1;
      routeSchrittAnzeigen();
      routeTimer();
    }, 1600 / (App.routeTempo || 1));
  }

  App.routeStart = function (autostart) {
    var route = App.karte.route ? findRoute(App.aktiveNorm, App.karte.route) : null;
    if (!route || !route.knoten || !route.knoten.length) return;
    App._routeIdx = 0;
    App.routeLaueft = !!autostart;
    var bar = document.getElementById("route-leiste");
    if (bar) bar.hidden = false;
    routeSchrittAnzeigen();
    if (App.routeLaueft) routeTimer();
  };

  App.routeGehe = function (delta) {
    var route = App.karte.route ? findRoute(App.aktiveNorm, App.karte.route) : null;
    if (!route) return;
    App.routeLaueft = false;
    clearTimeout(App._autoplayTimer);
    App._routeIdx = Math.min(route.knoten.length - 1, Math.max(0, (App._routeIdx || 0) + delta));
    routeSchrittAnzeigen();
  };

  App.routeUmschalten = function () {
    if (App.routeLaueft) {
      App.routeLaueft = false;
      clearTimeout(App._autoplayTimer);
      routeSchrittAnzeigen();
    } else {
      App.routeLaueft = true;
      routeSchrittAnzeigen();
      routeTimer();
    }
  };

  App.routeEnde = function () {
    App.routeLaueft = false;
    clearTimeout(App._autoplayTimer);
    var bar = document.getElementById("route-leiste");
    if (bar) bar.hidden = true;
  };

  App.autoplayStart = function () { App.routeStart(true); };
  App.autoplayStop = function () {
    App.routeLaueft = false;
    clearTimeout(App._autoplayTimer);
    var toggle = document.getElementById("route-toggle");
    if (toggle) toggle.textContent = "Abspielen";
  };

  App.renderBausteine = function () {
    var box = document.getElementById("bausteine-container");
    if (!box) return;
    var daten = App.bausteine || { bausteine: [] };
    box.innerHTML = "";

    function el(tag, cls, text) {
      var e = document.createElement(tag);
      if (cls) e.className = cls;
      if (text !== undefined) e.textContent = text;
      return e;
    }
    function liste(items, cls) {
      var ul = el("ul", cls);
      (items || []).forEach(function (t) { ul.appendChild(el("li", null, t)); });
      return ul;
    }

    var kopf = el("div", "bausteine-kopf");
    kopf.appendChild(el("h2", "bausteine-titel", daten.titel || "Grundbausteine"));
    kopf.appendChild(el("p", "bausteine-einleitung", daten.einleitung || ""));
    box.appendChild(kopf);

    var raster = el("div", "bausteine-raster");
    box.appendChild(raster);

    (daten.bausteine || []).forEach(function (b) {
      var karte = el("article", "baustein-karte");
      karte.style.setProperty("--baustein-farbe", b.farbe || "#4f46e5");

      var kopfB = el("header", "baustein-kopf");
      kopfB.appendChild(el("h3", "baustein-name", b.name));
      if (b.hlsRefs) kopfB.appendChild(el("p", "baustein-refs", "Harmonized Structure: " + b.hlsRefs));
      karte.appendChild(kopfB);

      karte.appendChild(el("p", "baustein-kurz", b.kurz));

      var tun = el("section", "baustein-abschnitt");
      tun.appendChild(el("h4", null, "Was zu tun ist"));
      tun.appendChild(liste(b.wasTun, "baustein-tun"));
      karte.appendChild(tun);

      if (b.dokument) {
        var d = el("section", "baustein-abschnitt baustein-dokument");
        d.appendChild(el("h4", null, "Ein gemeinsames Dokument führen"));
        d.appendChild(el("p", "baustein-dokument-name", b.dokument.name));
        if (b.dokument.beschreibung) d.appendChild(el("p", "baustein-dokument-beschreibung", b.dokument.beschreibung));
        d.appendChild(liste(b.dokument.inhalte, "baustein-dokument-inhalte"));
        karte.appendChild(d);
      }

      var normen = el("section", "baustein-abschnitt");
      normen.appendChild(el("h4", null, "Wo es steht"));
      var chips = el("div", "baustein-normen");
      Object.keys(b.normRefs || {}).forEach(function (normId) {
        var norm = App.normen[normId];
        if (!norm) return;
        var chip = el("button", "baustein-chip");
        chip.type = "button";
        chip.style.setProperty("--norm-farbe", norm.farbe);
        chip.appendChild(el("span", "baustein-chip-name", norm.name));
        chip.appendChild(el("span", "baustein-chip-ref", b.normRefs[normId]));
        chip.title = norm.name + " – " + b.normRefs[normId] + " öffnen";
        chip.addEventListener("click", function () { App.showNorm(normId, null, null); });
        chips.appendChild(chip);
      });
      normen.appendChild(chips);
      karte.appendChild(normen);

      raster.appendChild(karte);
    });
  };

  App.ansichtWechseln = function (ansicht) {
    App.ansicht = ansicht;
    document.body.dataset.ansicht = ansicht;
    document.getElementById("karte-container").hidden = ansicht !== "karte";
    document.getElementById("karten-legende").hidden = ansicht !== "karte";
    document.getElementById("map-steuerung").hidden = ansicht !== "karte";
    document.getElementById("cluster-container").hidden = ansicht !== "cluster";
    document.getElementById("netz-container").hidden = ansicht !== "netz";
    document.getElementById("bausteine-container").hidden = ansicht !== "bausteine";
    document.getElementById("baum-container").hidden = ansicht !== "baum";
    document.getElementById("schnitt-container").hidden = ansicht !== "schnitt";
    if (ansicht === "schnitt") App.renderSchnitt();
    var tabs = document.querySelectorAll(".ansicht-tab");
    for (var i = 0; i < tabs.length; i++) {
      var aktiv = tabs[i].getAttribute("data-ansicht") === ansicht;
      tabs[i].classList.toggle("is-aktiv", aktiv);
      tabs[i].setAttribute("aria-pressed", aktiv ? "true" : "false");
    }
    if (ansicht === "netz") App.renderNetz();
    if (ansicht === "bausteine") App.renderBausteine();
    if (ansicht === "cluster") App.clusterStart();
    else App.clusterStop();
  };

  var NETZ_POSITIONEN = {
    iso9001: [330, 300],
    iso27001: [680, 170],
    iso27701: [760, 500],
    iso14001: [180, 580],
    iso45001: [470, 660],
    iso31000: [880, 730],
    iso22301: [860, 340]
  };

  App.renderNetz = function () {
    var box = document.getElementById("netz-container");
    box.innerHTML = "";
    var NS = "http://www.w3.org/2000/svg";
    function el(n, a, t) {
      var e = document.createElementNS(NS, n);
      if (a) Object.keys(a).forEach(function (k) { e.setAttribute(k, a[k]); });
      if (t !== undefined) e.textContent = t;
      return e;
    }
    var svg = el("svg", { viewBox: "0 0 1000 800", role: "img",
      "aria-label": "Netzwerk der Normen mit farbcodierten Verbindungen" });
    var defs = el("defs", {});
    svg.appendChild(defs);

    var netzKanten = [];
    (App.verbindungen.kanten || []).forEach(function (k, ki) {
      var a = NETZ_POSITIONEN[k.von], b = NETZ_POSITIONEN[k.zu];
      if (!a || !b) return;
      var mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      var biege = Math.min(70, Math.abs(b[0] - a[0]) * 0.18) * (mx > 500 ? 1 : -1);
      var cy = my + biege;
      var farbeA = (App.normen[k.von] || {}).farbe || k.farbe;
      var farbeB = (App.normen[k.zu] || {}).farbe || k.farbe;
      var gid = "netz-grad-" + ki;
      var grad = el("linearGradient", { id: gid, x1: a[0], y1: a[1], x2: b[0], y2: b[1],
        gradientUnits: "userSpaceOnUse" });
      var stopA = el("stop", { offset: "0%", "stop-color": farbeA });
      var stopB = el("stop", { offset: "100%", "stop-color": farbeB });
      grad.appendChild(stopA);
      grad.appendChild(stopB);
      defs.appendChild(grad);
      var pfad = el("path", {
        d: "M" + a[0] + " " + a[1] + " Q" + mx + " " + cy + " " + b[0] + " " + b[1],
        stroke: "url(#" + gid + ")", "stroke-width": 3, fill: "none", class: "netz-kante" });
      pfad.dataset.von = k.von;
      pfad.dataset.zu = k.zu;
      svg.appendChild(pfad);

      var words = (k.label || "").split(" ");
      var zeilen = [], cur = "";
      words.forEach(function (w) {
        if ((cur + " " + w).trim().length <= 30) cur = (cur ? cur + " " : "") + w;
        else { zeilen.push(cur); cur = w; }
      });
      zeilen.push(cur);
      var nZeilen = Math.min(3, zeilen.length);
      var labels = [];
      zeilen.slice(0, nZeilen).forEach(function (z, i) {
        var y = cy + (i - (nZeilen - 1) / 2) * 13 + 22;
        var t = el("text", { x: mx, y: y, class: "kante-label netz-label", fill: k.farbe,
          "text-anchor": "middle", hidden: "hidden" }, z);
        labels.push(t);
        svg.appendChild(t);
      });
      netzKanten.push({ path: pfad, labels: labels, von: k.von, zu: k.zu });
    });
    function netzFokus(id) {
      netzKanten.forEach(function (k) {
        var relevant = id && (k.von === id || k.zu === id);
        k.path.classList.toggle("is-fokus", !!relevant);
        k.path.classList.toggle("is-dim", !!id && !relevant);
        k.labels.forEach(function (l) { l.hidden = !relevant; });
      });
    }

    Object.keys(App.normen).forEach(function (id) {
      var norm = App.normen[id];
      var pos = NETZ_POSITIONEN[id] || [500, 400];
      var x = pos[0], y = pos[1];
      var g = el("g", { class: "knoten netz-knoten", tabindex: "0", role: "button",
        "aria-label": norm.name + " öffnen" });
      g.appendChild(el("rect", { x: x - 105, y: y - 30, width: 210, height: 60,
        fill: "#0f172a", stroke: norm.farbe, "stroke-width": 4, class: "netz-kachel" }));
      g.appendChild(el("rect", { x: x - 105, y: y - 30, width: 8, height: 60,
        fill: norm.farbe }));
      g.appendChild(el("text", { x: x + 8, y: y - 6, class: "netz-name", fill: "#ffffff" }, norm.name));
      g.appendChild(el("text", { x: x + 8, y: y + 14, class: "netz-unterzeile", fill: "#94a3b8" },
        norm.kapitel.length + " Kapitel"));
      var netzVorschau = null;
      var IS_TOUCH = window.matchMedia ? window.matchMedia("(pointer: coarse)").matches : false;
      function oeffnen() {
        if (IS_TOUCH && netzVorschau !== id) {
          netzVorschau = id;
          netzFokus(id);
          App.toast(norm.name + " \u2013 nochmal tippen zum \u00f6ffnen");
          return;
        }
        netzVorschau = null;
        netzFokus(null);
        App.showNorm(id, null, null);
        App.ansichtWechseln("karte");
      }
      g.addEventListener("click", oeffnen);
      g.addEventListener("mouseenter", function () { netzFokus(id); });
      g.addEventListener("mouseleave", function () { netzFokus(null); });
      g.addEventListener("focus", function () { netzFokus(id); });
      g.addEventListener("blur", function () { netzFokus(null); });
      g.addEventListener("keydown", function (ev) {
        if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); oeffnen(); }
      });
      svg.appendChild(g);
    });

    svg.appendChild(el("text", { x: 30, y: 770, class: "zone-label", fill: "#475569" },
      "Fahre über eine Norm-Kachel, um nur deren Beziehungen scharf zu sehen – Klick öffnet deren Gebäude-Karte."));
    box.appendChild(svg);
  };

  App.vergleichsNorm = null;
  App.vergleichSetzen = function (normId) {
    App.vergleichsNorm = normId || null;
    window.dispatchEvent(new CustomEvent("vergleich-geaendert", { detail: { normId: App.vergleichsNorm } }));
  };

  App.kpisAn = function (an) {
    App.karte.kpis = !!an;
    var btn = document.getElementById("kpi-btn");
    if (btn) btn.setAttribute("aria-pressed", an ? "true" : "false");
    window.dispatchEvent(new CustomEvent("kpis-geaendert", { detail: { an: !!an } }));
  };

  App.deepLinkKopieren = function () {
    var text = location.href;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        App.toast("Deep-Link kopiert: " + (location.hash || "#"));
      }, function () { App.toast("Kopieren nicht möglich"); });
    } else {
      App.toast("Deep-Link: " + text);
    }
  };

  function findKapitel(norm, kapitelId) {
    if (!norm) return null;
    for (var i = 0; i < norm.kapitel.length; i++) {
      if (norm.kapitel[i].id === kapitelId) return norm.kapitel[i];
    }
    return null;
  }

  function findRoute(norm, routeId) {
    if (!norm || !norm.karte.routen) return null;
    for (var i = 0; i < norm.karte.routen.length; i++) {
      if (norm.karte.routen[i].id === routeId) return norm.karte.routen[i];
    }
    return null;
  }
  App.findKapitel = findKapitel;
  App.findRoute = findRoute;

  function setHash(normId, kapitelId, routeId) {
    var parts = [normId];
    if (routeId) parts.push("route", routeId);
    else if (kapitelId) parts.push(kapitelId);
    var neu = "#" + parts.join("/");
    if (location.hash !== neu) {
      App.hashStill = true;
      history.replaceState(null, "", neu);
    }
  }

  function parseHash() {
    var h = location.hash.replace(/^#/, "");
    if (!h) return null;
    var parts = h.split("/");
    if (parts.length >= 3 && parts[1] === "route") {
      return { norm: parts[0], route: parts[2], kapitel: null };
    }
    return { norm: parts[0], kapitel: parts[1] || null, route: null };
  }

  function renderVergleich(aktiveId) {
    var sel = document.getElementById("vergleich-select");
    if (!sel) return;
    sel.innerHTML = "";
    var aus = document.createElement("option");
    aus.value = "";
    aus.textContent = "Vergleich: aus";
    sel.appendChild(aus);
    Object.keys(App.normen).forEach(function (id) {
      if (id === aktiveId) return;
      var o = document.createElement("option");
      o.value = id;
      o.textContent = "Vergleich mit " + App.normen[id].name;
      sel.appendChild(o);
    });
    sel.value = App.vergleichsNorm && App.vergleichsNorm !== aktiveId ? App.vergleichsNorm : "";
    sel.hidden = Object.keys(App.normen).length < 2;
  }

  function renderTabs(aktiveId) {
    var nav = document.getElementById("norm-tabs");
    nav.innerHTML = "";
    renderVergleich(aktiveId);
    Object.keys(App.normen).forEach(function (id) {
      var norm = App.normen[id];
      var b = document.createElement("button");
      b.type = "button";
      b.className = "norm-tab" + (id === aktiveId ? " is-aktiv" : "");
      b.textContent = norm.name;
      b.setAttribute("aria-pressed", id === aktiveId ? "true" : "false");
      b.addEventListener("click", function () {
        App.showNorm(id, null, null);
      });
      nav.appendChild(b);
    });
  }

  /* === Zusammenschau: Themen, die in mehreren Normen vorkommen === */
  var THEMEN = [
    { id: "kontext", name: "Kontext & interessierte Parteien", refs: /^4\.[123]/,
      beschreibung: "Wer sind wir, wer hat Erwartungen an uns, und wo gilt das Managementsystem?" },
    { id: "fuehrung", name: "Führung & Politik", refs: /^5\./,
      beschreibung: "Verantwortung der obersten Leitung, Politik und Rollen – in jeder Norm das Anchor-Dokument." },
    { id: "risiko", name: "Risikomanagement", refs: /^6\.1/,
      beschreibung: "Umgang mit Risiken und Chancen – je Norm mit eigenem Fokus (Qualität, Umwelt, Sicherheit, Datenschutz)." },
    { id: "ziele", name: "Ziele & Planung", refs: /^6\.2/,
      beschreibung: "Messbare Ziele mit Maßnahmen, Verantwortlichen und Terminen." },
    { id: "menschen", name: "Kompetenz & Bewusstsein", refs: /^7\.[123]/,
      beschreibung: "Wer muss was können und wissen – Schulung, Unterweisung, Verständnis." },
    { id: "kommunikation", name: "Kommunikation", refs: /^7\.4/,
      beschreibung: "Was wird wann mit wem intern und extern kommuniziert?" },
    { id: "dokumentation", name: "Dokumentierte Information", refs: /^7\.5/,
      beschreibung: "Lenzung von Dokumenten: Version, Ablage, Verfügbarkeit, Änderungskontrolle." },
    { id: "betrieb", name: "Betriebliche Steuerung", refs: /^8\.[12]/,
      beschreibung: "Planung und Steuerung der Prozesse inkl. Notfallvorsorge und externer Anbieter." },
    { id: "audit", name: "Interne Audits", refs: /^9\.2/,
      beschreibung: "Auditprogramm, Unparteilichkeit, Ergebnisdokumentation." },
    { id: "bewertung", name: "Managementbewertung", refs: /^9\.3/,
      beschreibung: "Regelmäßige Bewertung des Systems durch die Leitung mit Entscheidungen." },
    { id: "verbesserung", name: "Nichtkonformität & Verbesserung", refs: /^10/,
      beschreibung: "Korrekturmaßnahmen und fortlaufende Verbesserung als Abschluss des PDCA-Zyklus." }
  ];

  App.renderSchnitt = function () {
    var box = document.getElementById("schnitt-container");
    if (!box) return;
    box.innerHTML = "";
    var kopf = document.createElement("header");
    kopf.className = "schnitt-kopf";
    var h2 = document.createElement("h2");
    h2.textContent = "Zusammenschau: Themen über alle Normen hinweg";
    var p = document.createElement("p");
    p.textContent = "Dokumente und Themen, die in jeder Norm vorkommen – hier pro Thema zusammengeführt. Ein Klick öffnet das Kapitel in der Gebäude-Karte der jeweiligen Norm.";
    kopf.appendChild(h2);
    kopf.appendChild(p);
    box.appendChild(kopf);

    THEMEN.forEach(function (thema) {
      var treffer = {};
      Object.keys(App.normen).forEach(function (id) {
        var norm = App.normen[id];
        var kap = norm.kapitel.filter(function (k) { return thema.refs.test(String(k.ref)); });
        if (kap.length) treffer[id] = { norm: norm, kapitel: kap };
      });
      var normIds = Object.keys(treffer);
      if (normIds.length < 2) return;

      var abschnitt = document.createElement("section");
      abschnitt.className = "schnitt-thema";
      var titel = document.createElement("h3");
      titel.textContent = thema.name;
      var zaehler = document.createElement("span");
      zaehler.className = "schnitt-zaehler";
      zaehler.textContent = normIds.length + " Normen · " +
        normIds.reduce(function (summe, nid) { return summe + treffer[nid].kapitel.length; }, 0) + " Kapitel";
      titel.appendChild(zaehler);
      abschnitt.appendChild(titel);
      var beschreibung = document.createElement("p");
      beschreibung.className = "schnitt-beschreibung";
      beschreibung.textContent = thema.beschreibung;
      abschnitt.appendChild(beschreibung);

      normIds.forEach(function (nid) {
        var t = treffer[nid];
        var zeile = document.createElement("div");
        zeile.className = "schnitt-norm-zeile";
        var name = document.createElement("span");
        name.className = "schnitt-norm-name";
        name.style.borderLeftColor = t.norm.farbe;
        name.textContent = t.norm.name;
        zeile.appendChild(name);
        t.kapitel.forEach(function (k) {
          var b = document.createElement("button");
          b.type = "button";
          b.className = "schnitt-kapitel";
          var ref = document.createElement("span");
          ref.className = "schnitt-ref";
          ref.textContent = k.ref;
          b.appendChild(ref);
          b.appendChild(document.createTextNode(k.titel));
          b.addEventListener("click", function () {
            App.showNorm(nid, k.id, null);
            App.ansichtWechseln("karte");
            window.dispatchEvent(new CustomEvent("deep-link-fokus", { detail: { kapitelId: k.id } }));
          });
          zeile.appendChild(b);
        });
        abschnitt.appendChild(zeile);
      });
      box.appendChild(abschnitt);
    });
  };

  function renderRouten(norm) {
    var box = document.getElementById("routen-chips");
    box.innerHTML = "";
    var autoplayBtn = document.getElementById("route-autoplay");
    var routen = norm.karte.routen || [];
    autoplayBtn.hidden = !App.karte.route || !routen.length;
    routen.forEach(function (r) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "routen-chip" + (App.karte.route === r.id ? " is-aktiv" : "");
      b.textContent = r.name;
      b.setAttribute("aria-pressed", App.karte.route === r.id ? "true" : "false");
      b.addEventListener("click", function () {
        App.selectRoute(App.karte.route === r.id ? null : r.id);
      });
      box.appendChild(b);
    });
  }

  function renderEbenen(norm) {
    var box = document.getElementById("ebenen-chips");
    if (!box) return;
    var hatAnnex = norm.kapitel.some(function (k) { return /^A\./.test(String(k.ref || "")); });
    if (!hatAnnex) { box.hidden = true; box.innerHTML = ""; return; }
    box.hidden = false;
    box.innerHTML = "";
    var ebenen = [
      { id: "alles", titel: "Gesamt" },
      { id: "ms", titel: "Managementsystem (HS 4\u201310)" },
      { id: "annex", titel: "Annex A (Ma\u00dfnahmen)" }
    ];
    ebenen.forEach(function (eb) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "ebenen-btn" + (App.karte.ebene === eb.id ? " is-aktiv" : "");
      b.setAttribute("aria-pressed", App.karte.ebene === eb.id ? "true" : "false");
      b.textContent = eb.titel;
      b.addEventListener("click", function () {
        App.karte.ebene = eb.id;
        (box.querySelectorAll(".ebenen-btn") || []).forEach(function (x) {
          x.classList.toggle("is-aktiv", x === b);
          x.setAttribute("aria-pressed", x === b ? "true" : "false");
        });
        window.dispatchEvent(new CustomEvent("ebene-geaendert", { detail: { ebene: eb.id } }));
        App.toast("Ebene: " + (eb.id === "alles" ? "Gesamtnetz" : (eb.id === "ms" ? "Managementsystem (HS 4\u201310)" : "Annex A (Ma\u00dfnahmen)")));
      });
      box.appendChild(b);
    });
  }

  function renderBaum(norm) {
    var box = document.getElementById("baum-container");
    box.innerHTML = "";
    if (!norm) return;
    (norm.karte.zonen || []).forEach(function (zone) {
      var kap = norm.kapitel.filter(function (k) { return k.zone === zone.id; });
      if (!kap.length) return;
      var sec = document.createElement("details");
      sec.className = "baum-zone";
      var h = document.createElement("summary");
      h.className = "baum-zone-titel";
      var zst = App.zonenStil(zone.name);
      h.style.background = zst.farbe;
      h.style.color = "#ffffff";
      h.textContent = zone.name;
      sec.appendChild(h);
      var ul = document.createElement("ul");
      ul.className = "baum-liste";
      kap.forEach(function (k) {
        var li = document.createElement("li");
        li.className = "baum-eintrag" + (App.aktivesKapitel === k.id ? " is-aktiv" : "");
        var b = document.createElement("button");
        b.type = "button";
        var ref = document.createElement("span");
        ref.className = "baum-ref";
        ref.textContent = k.ref;
        var titel = document.createElement("span");
        titel.textContent = k.titel;
        b.appendChild(ref);
        b.appendChild(titel);
        b.addEventListener("click", function () {
          App.selectKapitel(k.id);
        });
        li.appendChild(b);
        ul.appendChild(li);
      });
      sec.appendChild(ul);
      sec.open = !App.aktivesKapitel || kap.some(function (k) { return k.id === App.aktivesKapitel; });
      box.appendChild(sec);
    });
  }

  var sucheTimer = null;
  function suche(text) {
    clearTimeout(sucheTimer);
    sucheTimer = setTimeout(function () { sucheAusfuehren(text); }, 120);
  }

  function sucheAusfuehren(text) {
    var q = text.trim().toLowerCase();
    var filterEvent = q.length >= 2 ? q : null;
    var box = document.getElementById("suche-treffer");
    box.innerHTML = "";
    window.dispatchEvent(new CustomEvent("suche-geaendert", { detail: { filter: q.length >= 2 ? q : null } }));
    if (q.length < 2) { box.hidden = true; return; }
    var treffer = [];
    Object.keys(App.normen).forEach(function (id) {
      var norm = App.normen[id];
      norm.kapitel.forEach(function (k) {
        var felder = [k.titel, k.kernaussage].concat(k.kpis || [], k.auditfragen || []);
        if (felder.some(function (f) { return f && f.toLowerCase().indexOf(q) !== -1; })) {
          treffer.push({ norm: norm, kapitel: k });
        }
      });
    });
    window.dispatchEvent(new CustomEvent("suche-geaendert", { detail: { filter: filterEvent } }));
    window.dispatchEvent(new CustomEvent("suche-fokus", { detail: {
      treffer: treffer.slice(0, 5).map(function (t) {
        return { normId: t.norm.id, kapitelId: t.kapitel.id, ref: t.kapitel.ref, titel: t.kapitel.titel };
      })
    } }));
    if (!treffer.length) {
      box.hidden = false;
      var p = document.createElement("p");
      p.className = "suche-leer";
      p.textContent = "Keine Treffer.";
      box.appendChild(p);
      return;
    }
    var gruppen = [];
    treffer.forEach(function (t) {
      var g = null;
      for (var i = 0; i < gruppen.length; i++) if (gruppen[i].norm === t.norm) g = gruppen[i];
      if (!g) { g = { norm: t.norm, items: [] }; gruppen.push(g); }
      g.items.push(t.kapitel);
    });
    var gezaehlt = 0;
    gruppen.forEach(function (g) {
      var kopf = document.createElement("div");
      kopf.className = "treffer-gruppe";
      kopf.style.borderLeftColor = g.norm.farbe;
      var kopfText = document.createElement("span");
      kopfText.textContent = g.norm.name;
      var kopfZahl = document.createElement("span");
      kopfZahl.className = "treffer-zaehler";
      kopfZahl.textContent = g.items.length + (g.items.length === 1 ? " Treffer" : " Treffer");
      kopf.appendChild(kopfText);
      kopf.appendChild(kopfZahl);
      box.appendChild(kopf);
      g.items.forEach(function (k) {
        if (gezaehlt++ >= 20) return;
        var t = { norm: g.norm, kapitel: k };
        var b = document.createElement("button");
        b.type = "button";
        b.setAttribute("role", "option");
        var ref = document.createElement("span");
        ref.className = "treffer-ref";
        ref.textContent = t.kapitel.ref;
        b.appendChild(ref);
        b.appendChild(document.createTextNode(t.kapitel.titel));
        b.addEventListener("click", function () {
          box.hidden = true;
          if (App.aktiveNorm && App.aktiveNorm.id !== t.norm.id) {
            App.showNorm(t.norm.id, t.kapitel.id, null);
          } else {
            App.selectKapitel(t.kapitel.id);
        }
      });
        box.appendChild(b);
      });
    });
    box.hidden = false;
  }

  function init() {
    var build = document.getElementById("build-stand");
    if (build) build.textContent = App.VERSION;

    document.querySelectorAll(".ansicht-tab").forEach(function (tab) {
      tab.addEventListener("click", function () {
        App.ansichtWechseln(tab.getAttribute("data-ansicht"));
      });
    });

    var suchfeld = document.getElementById("suche");
    suchfeld.addEventListener("input", function () { suche(suchfeld.value); });
    suchfeld.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape") {
        suchfeld.value = "";
        document.getElementById("suche-treffer").hidden = true;
        suchfeld.blur();
      }
    });
    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape") {
        var leiste = document.getElementById("route-leiste");
        if (leiste && !leiste.hidden) {
          App.routeEnde();
          App.toast("Route beendet");
        } else if (App.aktivesKapitel) {
          App.selectKapitel(null);
          App.toast("Kapitel-Detailansicht geschlossen");
        }
        return;
      }
      if (ev.key === "/" && document.activeElement !== suchfeld) {
        ev.preventDefault();
        suchfeld.focus();
        suchfeld.select();
      }
    });
    suchfeld.addEventListener("blur", function () {
      setTimeout(function () { document.getElementById("suche-treffer").hidden = true; }, 200);
    });

    document.getElementById("kpi-btn").addEventListener("click", function () {
      App.kpisAn(!App.karte.kpis);
      App.toast(App.karte.kpis ? "KPI-Badges eingeblendet" : "KPI-Badges ausgeblendet");
    });

    document.getElementById("route-autoplay").addEventListener("click", function () {
      if (App.routeLaueft) App.autoplayStop();
      else App.autoplayStart();
    });
    document.getElementById("route-prev").addEventListener("click", function () { App.routeGehe(-1); });
    document.getElementById("route-next").addEventListener("click", function () { App.routeGehe(1); });
    document.getElementById("route-toggle").addEventListener("click", function () { App.routeUmschalten(); });
    document.getElementById("route-close").addEventListener("click", function () {
      App.routeEnde();
      window.dispatchEvent(new CustomEvent("kamera-heim"));
      App.toast("Route beendet");
    });
    document.getElementById("route-tempo").addEventListener("click", function () {
      App.routeTempo = App.routeTempo === 1 ? 1.5 : (App.routeTempo === 1.5 ? 2 : 1);
      var btn = document.getElementById("route-tempo");
      if (btn) btn.textContent = App.routeTempo + "x";
      App.toast("Route-Tempo: " + App.routeTempo + "x");
      if (App.routeLaueft) routeTimer();
    });
    document.getElementById("vergleich-select").addEventListener("change", function (ev) {
      App.vergleichSetzen(ev.target.value || null);
      if (ev.target.value) App.toast("HLS-Vergleich mit " + App.normen[ev.target.value].name +
        ": grün = gemeinsame Klauseln, bernstein = normspezifisch");
    });

    window.addEventListener("ansicht-zurueckgesetzt", function () {
      if (App.routeLaueft) App.routeEnde();
      if (App.aktivesKapitel) App.selectKapitel(null);
      var suchfeld = document.getElementById("suche");
      if (suchfeld && suchfeld.value) { suchfeld.value = ""; suche(""); }
      if (App.vergleichsNorm) App.vergleichSetzen(null);
      if (App.karte.ebene !== "alles" && App.aktiveNorm) {
        App.karte.ebene = "alles";
        renderEbenen(App.aktiveNorm);
        window.dispatchEvent(new CustomEvent("ebene-geaendert", { detail: { ebene: "alles" } }));
      }
      App.toast("Ansicht zurückgesetzt");
    });

    window.addEventListener("hashchange", function () {
      if (App.hashStill) { App.hashStill = false; return; }
      var p = parseHash();
      if (p) {
        App.showNorm(p.norm, p.kapitel, p.route);
        if (p.kapitel) window.dispatchEvent(new CustomEvent("deep-link-fokus", { detail: { kapitelId: p.kapitel } }));
      }
    });

    App.toast("Normen werden geladen \u2026");
    App.loadManifest().then(function () {
      var p = parseHash();
      if (p) {
        App.showNorm(p.norm, p.kapitel, p.route);
        if (p.kapitel) window.dispatchEvent(new CustomEvent("deep-link-fokus", { detail: { kapitelId: p.kapitel } }));
      } else {
        var erste = Object.keys(App.normen)[0];
        if (erste) App.showNorm(erste, null, null);
      }
    }).catch(function (e) {
      console.error(e);
      App.toast("Normdaten konnten nicht geladen werden (" + e.message + ") \u2013 bitte Seite neu laden");
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
