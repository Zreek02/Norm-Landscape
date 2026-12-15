(function () {
  "use strict";

  var NS = "http://www.w3.org/2000/svg";
  var BREITE = 1000;

  var RAUM_B = 168, RAUM_H = 64, SPALT = 14, ZEILE_SPALT = 14;
  var RAND = 44, FLUEGEL_KOPF = 30, FLUEGEL_INNEN = 12, KORRIDOR = 34;

  var ansicht = { x: 0, y: 0, f: 1 };
  var zielF = 1, zoomRaf = null;
  var letzterStand = null;
  var routeSegmente = [];
  var overlay = null, minimapSvg = null, minimapViewport = null, zoomBadge = null;
  var minimapLayout = null, aktuelleNormId = null, zoomSpeicherTimer = null;

  function zoomSpeichern(normId, stand) {
    clearTimeout(zoomSpeicherTimer);
    zoomSpeicherTimer = setTimeout(function () {
      try { window.sessionStorage.setItem("normen-atlas-zoom-" + normId, JSON.stringify(stand)); }
      catch (e) { /* Storage optional */ }
    }, 300);
  }

  function zoomLesen(normId) {
    try {
      var roh = window.sessionStorage.getItem("normen-atlas-zoom-" + normId);
      return roh ? JSON.parse(roh) : null;
    } catch (e) { return null; }
  }

  /* Routen sind statisch: gehighlighteter Laufweg, keine animierten Geher */
  function routeSegmenteMarkieren(svg) {
    if (!svg) return;
    svg.querySelectorAll(".route-seg").forEach(function (seg) {
      seg.classList.add("route-aktiv");
    });
  }

  /* === Einheitliches, normübergreifendes Farb-Schema === */
  var ZONEN_STILE = [
    { test: /leitung/i, farbe: "#4f46e5", fuellung: "#eef2ff" },
    { test: /planung|risiko|gefährd/i, farbe: "#2563eb", fuellung: "#dbeafe" },
    { test: /unterstützung|menschen/i, farbe: "#b45309", fuellung: "#fef3c7" },
    { test: /physisch/i, farbe: "#dc2626", fuellung: "#fee2e2" },
    { test: /technologie/i, farbe: "#7c3aed", fuellung: "#ede9fe" },
    { test: /betrieb/i, farbe: "#be123c", fuellung: "#ffe4e6" },
    { test: /bewertung|überwachung/i, farbe: "#15803d", fuellung: "#dcfce7" },
    { test: /verbesserung/i, farbe: "#a21caf", fuellung: "#fae8ff" },
    { test: /kontext/i, farbe: "#0f766e", fuellung: "#ccfbf1" },
    { test: /organisation/i, farbe: "#0e7490", fuellung: "#cffafe" }
  ];

  App.zonenStil = function (name) {
    for (var i = 0; i < ZONEN_STILE.length; i++) {
      if (ZONEN_STILE[i].test.test(name || "")) return ZONEN_STILE[i];
    }
    return { farbe: "#334155", fuellung: "#f1f5f9" };
  };

  var KANTEN_TYPEN = [
    { test: /risiko|chancen|bedrohung|gefährd/i, farbe: "#ea580c", name: "Risiko & Chancen" },
    { test: /ziel|kennzahl|mess/i, farbe: "#1d4ed8", name: "Ziele & Messung" },
    { test: /nachweis|dokument|audit|kalibrier|protokoll|inventar|prüfung/i, farbe: "#0f766e", name: "Nachweise & Prüfungen" },
    { test: /zugriff|berechtig|klassifizierung|schütz|verschlüssel|schutzbedarf/i, farbe: "#7c3aed", name: "Schutz & Zugriff" },
    { test: /kvp|verbesser|review|politik|leitung|beteilig|schulung|unterweis|wissen|kompetenz/i, farbe: "#16a34a", name: "Verbesserung & Menschen" },
    { test: /weisung|vertrag|lieferant|fremdfirmen|parteien|betroffene|auftrag/i, farbe: "#0891b2", name: "Anforderungen & Verträge" }
  ];

  function kantenTyp(label) {
    for (var i = 0; i < KANTEN_TYPEN.length; i++) {
      if (KANTEN_TYPEN[i].test.test(label || "")) return KANTEN_TYPEN[i];
    }
    return { farbe: "#64748b", name: "Prozessfluss" };
  }
  App.kantenTyp = kantenTyp;

  function el(name, attrs, text) {
    var e = document.createElementNS(NS, name);
    if (attrs) Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function titelZeilen(titel, maxZeichen) {
    var worte = (titel || "").split(" ");
    var zeilen = [""];
    worte.forEach(function (w) {
      var cur = zeilen[zeilen.length - 1];
      if ((cur + " " + w).trim().length <= maxZeichen) {
        zeilen[zeilen.length - 1] = (cur ? cur + " " : "") + w;
      } else if (zeilen.length < 2) {
        zeilen.push(w);
      } else {
        zeilen[1] += "…";
      }
    });
    return zeilesFilter(zeilen);
  }
  function zeilesFilter(z) { return z.filter(function (s) { return s !== ""; }); }

  /* === Layout: Flügel (Zonen) mit Räumen (Kapiteln) === */
  function berechneLayout(norm) {
    var y = RAND;
    var raumPos = {};
    var fluegel = [];
    var nutzbreite = BREITE - 2 * RAND;
    var proZeile = Math.max(1, Math.floor(nutzbreite / (RAUM_B + SPALT)));

    (norm.karte.zonen || []).forEach(function (zone) {
      var kap = norm.kapitel.filter(function (k) { return k.zone === zone.id; });
      if (!kap.length) return;
      var zeilen = Math.ceil(kap.length / proZeile);
      var fluegelH = FLUEGEL_KOPF + zeilen * RAUM_H + (zeilen - 1) * ZEILE_SPALT + 2 * FLUEGEL_INNEN + KORRIDOR;
      fluegel.push({ zone: zone, y: y, h: fluegelH });

      kap.forEach(function (k, i) {
        var zeile = Math.floor(i / proZeile);
        var spalte = i % proZeile;
        var inZeile = Math.min(proZeile, kap.length - zeile * proZeile);
        var reihenBreite = inZeile * RAUM_B + (inZeile - 1) * SPALT;
        var x0 = (BREITE - reihenBreite) / 2;
        var x = x0 + spalte * (RAUM_B + SPALT);
        var yy = y + FLUEGEL_KOPF + FLUEGEL_INNEN + zeile * (RAUM_H + ZEILE_SPALT);
        raumPos[k.id] = { x: x, y: yy, w: RAUM_B, h: RAUM_H, cx: x + RAUM_B / 2, cy: yy + RAUM_H / 2 };
      });
      y += fluegelH;
    });
    return { breite: BREITE, hoehe: y + RAND, fluegel: fluegel, raumPos: raumPos };
  }

  /* === Wege zwischen Räumen: Tür → Korridor → Tür === */
  function tuer(raum) { return { x: raum.cx, y: raum.y + raum.h }; }

  function wegPfad(a, b) {
    var von = tuer(a), zu = tuer(b);
    var ym;
    if (Math.abs(a.y - b.y) < 4 && Math.abs(a.y + a.h - (b.y + b.h)) < 4) {
      ym = Math.max(a.y + a.h, b.y + b.h) + KORRIDOR / 2 - 4;
      zu = { x: b.cx, y: b.y + b.h };
    } else if (b.y > a.y) {
      ym = (a.y + a.h + b.y) / 2;
      zu = { x: b.cx, y: b.y };
    } else {
      ym = (b.y + b.h + a.y) / 2;
      zu = { x: b.cx, y: b.y + b.h };
    }
    return {
      d: "M" + von.x + " " + von.y + " V" + ym + " H" + zu.x + " V" + zu.y,
      labelX: (von.x + zu.x) / 2, labelY: ym - 6
    };
  }

  var zielX = 0, zielY = 0, kameraRaf = null;

  function minimapAktualisieren() {
    if (!zoomBadge) return;
    zoomBadge.textContent = Math.round(ansicht.f * 100) + "% Zoom";
    if (minimapViewport && minimapLayout) {
      var hoehe = minimapLayout.hoehe || 800;
      minimapViewport.setAttribute("x", ansicht.x);
      minimapViewport.setAttribute("y", ansicht.y);
      minimapViewport.setAttribute("width", BREITE / ansicht.f);
      minimapViewport.setAttribute("height", hoehe / ansicht.f);
    }
  }

  function wendeAnsichtAn(svg, layout) {
    var hoehe = layout ? layout.hoehe : 800;
    svg.setAttribute("viewBox", ansicht.x + " " + ansicht.y + " " + (BREITE / ansicht.f) + " " + (hoehe / ansicht.f));
    /* Semantischer Zoom: weiter raus = Raumtitel ausblenden */
    var weit = ansicht.f < 0.8;
    if (svg.classList) svg.classList.toggle("ist-weit", weit);
    minimapAktualisieren();
    if (aktuelleNormId) zoomSpeichern(aktuelleNormId, ansicht);
  }

  function kameraTick(svg, layout) {
    var weiter = false;
    if (Math.abs(zielF - ansicht.f) > 0.004) { ansicht.f += (zielF - ansicht.f) * 0.18; weiter = true; }
    if (Math.abs(zielX - ansicht.x) > 0.5) { ansicht.x += (zielX - ansicht.x) * 0.2; weiter = true; }
    if (Math.abs(zielY - ansicht.y) > 0.5) { ansicht.y += (zielY - ansicht.y) * 0.2; weiter = true; }
    wendeAnsichtAn(svg, layout);
    if (weiter) {
      kameraRaf = requestAnimationFrame(function () { kameraTick(svg, layout); });
    } else {
      kameraRaf = null;
    }
  }

  function fliegeZu(svg, layout, x, y, f) {
    zielX = x; zielY = y; zielF = f;
    if (App.reduzierteBewegung && App.reduzierteBewegung()) {
      ansicht = { x: x, y: y, f: f };
      zielX = x; zielY = y;
      wendeAnsichtAn(svg, layout);
      kameraRaf = null;
      return;
    }
    if (!kameraRaf) kameraRaf = requestAnimationFrame(function () { kameraTick(svg, layout); });
  }
  App.fliegeZu = fliegeZu;

  App.resetAnsicht = function () {
    ansicht = { x: 0, y: 0, f: 1 };
    zielF = 1; zielX = 0; zielY = 0;
    window.dispatchEvent(new CustomEvent("karte-ansicht-reset"));
  };

  var IS_TOUCH = window.matchMedia ? window.matchMedia("(pointer: coarse)").matches : false;
  var vorschauKapitel = null;

  function kapitelText(norm, kapitelId) {
    for (var i = 0; i < norm.kapitel.length; i++) {
      if (norm.kapitel[i].id === kapitelId) return norm.kapitel[i];
    }
    return null;
  }

  function passtZuSuche(norm, kapitelId) {
    if (!App.suchFilter) return true;
    var k = kapitelText(norm, kapitelId);
    if (!k) return true;
    var text = (k.titel + " " + k.kernaussage + " " + (k.kpis || []).join(" ") + " " +
      (k.auditfragen || []).join(" ")).toLowerCase();
    return text.indexOf(App.suchFilter) !== -1;
  }

  function vergleichKlassen(norm, kapitel) {
    if (!App.vergleichsNorm || App.vergleichsNorm === norm.id) return null;
    var andere = App.normen[App.vergleichsNorm];
    if (!andere) return null;
    var geteilt = andere.kapitel.some(function (k) { return k.ref === kapitel.ref; });
    return geteilt ? "is-gemeinsam" : "is-spezifisch";
  }

  function istAnnex(kap) {
    return !!kap && /^A\./.test(String(kap.ref || ""));
  }

  function ebeneSichtbar(kap) {
    var ebene = App.karte.ebene || "alles";
    if (ebene === "alles") return true;
    return ebene === "annex" ? istAnnex(kap) : !istAnnex(kap);
  }

  function zustandAnwenden(svg, norm, aktivesKapitel, route, knotenZuKapitel) {
    var routePaare = {}, routeKapitel = {};
    if (route) {
      (route.knoten || []).forEach(function (kid) {
        var k = knotenZuKapitel[kid];
        if (k) routeKapitel[k] = true;
      });
      (route.paare || []).forEach(function (p) {
        var a = knotenZuKapitel[p[0]], b = knotenZuKapitel[p[1]];
        if (a && b) routePaare[a + "|" + b] = true;
      });
    }
    var nachbarn = {};
    if (aktivesKapitel) {
      (norm.karte.kanten || []).forEach(function (k) {
        var ka = knotenZuKapitel[k.von], kb = knotenZuKapitel[k.zu];
        if (ka === aktivesKapitel || kb === aktivesKapitel) {
          nachbarn[ka] = true; nachbarn[kb] = true;
        }
      });
    }
    svg.querySelectorAll(".raum").forEach(function (g) {
      var id = g.dataset.kapitelId;
      var suchOk = App.suchFilter ? passtZuSuche(norm, id) : true;
      var kap = kapitelText(norm, id);
      g.classList.toggle("is-dim", !!(!suchOk ||
        (aktivesKapitel && id !== aktivesKapitel && !nachbarn[id]) ||
        (route && !routeKapitel[id])));
      g.classList.toggle("is-aktiv", id === aktivesKapitel);
      g.classList.toggle("is-aus", !!(kap && !ebeneSichtbar(kap)));
      if (kap) {
        var vkl = vergleichKlassen(norm, kap);
        g.classList.toggle("is-gemeinsam", vkl === "is-gemeinsam");
        g.classList.toggle("is-spezifisch", vkl === "is-spezifisch");
      }
    });
    svg.querySelectorAll(".kante, .kante-treffer").forEach(function (p) {
      var ka = p.dataset.kapitelA, kb = p.dataset.kapitelB;
      var istRoute = routePaare[ka + "|" + kb] || routePaare[kb + "|" + ka];
      var istAktiv = aktivesKapitel && (ka === aktivesKapitel || kb === aktivesKapitel);
      var kapA = kapitelText(norm, ka), kapB = kapitelText(norm, kb);
      p.classList.toggle("is-aus", !!((kapA && !ebeneSichtbar(kapA)) || (kapB && !ebeneSichtbar(kapB))));
      p.classList.toggle("is-route", !!(istRoute && route));
      p.classList.toggle("is-aktiv", !!(istAktiv && !route));
      p.classList.toggle("is-dim", !!((aktivesKapitel && !istAktiv) || (route && !istRoute)));
    });
    svg.querySelectorAll(".kante-label").forEach(function (l) {
      var ka = l.dataset.kapitelA, kb = l.dataset.kapitelB;
      var istRoute = routePaare[ka + "|" + kb] || routePaare[kb + "|" + ka];
      var istAktiv = aktivesKapitel && (ka === aktivesKapitel || kb === aktivesKapitel);
      l.classList.toggle("is-route", !!(istRoute && route));
      if (istAktiv || (istRoute && route)) {
        l.removeAttribute("hidden");
        l.classList.add("sichtbar");
      } else {
        l.classList.remove("sichtbar");
        l.setAttribute("hidden", "hidden");
      }
      var kapA = kapitelText(norm, ka), kapB = kapitelText(norm, kb);
      l.classList.toggle("is-aus", !!((kapA && !ebeneSichtbar(kapA)) || (kapB && !ebeneSichtbar(kapB))));
    });
    routeSegmenteMarkieren(svg);
  }

  App.renderKarte = function (norm, aktivesKapitel, routeId, kpisAn) {
    var box = document.getElementById("karte-container");

    /* Inkrementell: gleiche Norm, Route und KPI-Einstellung -> nur Klassen aktualisieren */
    if (letzterStand && letzterStand.normId === norm.id && letzterStand.routeId === routeId &&
        letzterStand.kpis === kpisAn && letzterStand.svg.isConnected) {
      zustandAnwenden(letzterStand.svg, norm, aktivesKapitel,
        routeId ? App.findRoute(norm, routeId) : null, letzterStand.knotenZuKapitel);
      return;
    }

    box.innerHTML = "";
    if (!norm || !norm.karte) { letzterStand = null; return; }

    var layout = berechneLayout(norm);
    var knotenZuKapitel = {};
    (norm.karte.knoten || []).forEach(function (kn) { knotenZuKapitel[kn.id] = kn.kapitelId; });
    var kapitel = {};
    norm.kapitel.forEach(function (k) { kapitel[k.id] = k; });
    var kanten = norm.karte.kanten || [];
    var routenDef = norm.karte.routen || [];
    var route = null;
    if (routeId) {
      for (var i = 0; i < routenDef.length; i++) {
        if (routenDef[i].id === routeId) route = routenDef[i];
      }
    }

    var routeKapitel = {};
    var routeNummer = {};
    var routePaare = {};
    if (route) {
      (route.knoten || []).forEach(function (kid, idx) {
        var kapId = knotenZuKapitel[kid];
        if (kapId) { routeKapitel[kapId] = true; routeNummer[kapId] = idx + 1; }
      });
      (route.paare || []).forEach(function (p) {
        var a = knotenZuKapitel[p[0]], b = knotenZuKapitel[p[1]];
        if (a && b) routePaare[a + "|" + b] = true;
      });
    }

    var nachbarn = {};
    if (aktivesKapitel) {
      kanten.forEach(function (k) {
        var ka = knotenZuKapitel[k.von], kb = knotenZuKapitel[k.zu];
        if (ka === aktivesKapitel || kb === aktivesKapitel) {
          nachbarn[ka] = true; nachbarn[kb] = true;
        }
      });
    }

    var svg = el("svg", { viewBox: "0 0 " + BREITE + " " + layout.hoehe, role: "img",
      "aria-label": "Gebäude-Karte der Norm " + norm.name });

    /* Gebäude */
    var stil = App.zonenStil;
    svg.appendChild(el("rect", { x: 12, y: 12, width: BREITE - 24, height: layout.hoehe - 24,
      fill: "#ffffff", stroke: "#0f172a", "stroke-width": 2.5, rx: 0 }));
    svg.appendChild(el("text", { x: 26, y: 40, class: "gebaeude-titel" },
      norm.name + " – " + norm.fassung));
    svg.appendChild(el("circle", { cx: BREITE - 44, cy: 30, r: 7, class: "eingang-punkt" }));
    svg.appendChild(el("text", { x: BREITE - 58, y: 34, class: "eingang-text", "text-anchor": "end" }, "Eingang"));

    /* Flügel (Zonen) mit fixer Beschriftungsleiste */
    layout.fluegel.forEach(function (f) {
      var zst = stil(f.zone.name);
      svg.appendChild(el("rect", { x: 28, y: f.y, width: BREITE - 56, height: f.h,
        fill: zst.fuellung, stroke: zst.farbe, "stroke-width": 1.5, class: "zone-rect" }));
      svg.appendChild(el("rect", { x: 28, y: f.y, width: 8, height: f.h,
        fill: zst.farbe, stroke: "none", class: "fluegel-streifen" }));
      svg.appendChild(el("line", { x1: 28, y1: f.y + FLUEGEL_KOPF, x2: BREITE - 28, y2: f.y + FLUEGEL_KOPF,
        stroke: zst.farbe, "stroke-width": 1, "stroke-opacity": 0.5 }));
      svg.appendChild(el("text", { x: 46, y: f.y + 21, class: "fluegel-titel", fill: zst.farbe },
        f.zone.name.toUpperCase()));
    });

    /* Wege (Kanten) unter den Räumen zeichnen */
    kanten.forEach(function (k) {
      var ka = knotenZuKapitel[k.von], kb = knotenZuKapitel[k.zu];
      var ra = layout.raumPos[ka], rb = layout.raumPos[kb];
      if (!ra || !rb) return;
      var weg = wegPfad(ra, rb);
      var pfad = el("path", { d: weg.d, class: "kante" });
      var typ = kantenTyp(k.label);
      pfad.setAttribute("stroke", typ.farbe);
      pfad.dataset.kapitelA = ka;
      pfad.dataset.kapitelB = kb;

      var istRoute = routePaare[ka + "|" + kb] || routePaare[kb + "|" + ka];
      var istAktiv = aktivesKapitel && (ka === aktivesKapitel || kb === aktivesKapitel);
      var istDim = (aktivesKapitel && !istAktiv) || (route && !istRoute);

      if (istRoute && route) { pfad.classList.add("is-route"); }
      if (istAktiv && !route) pfad.classList.add("is-aktiv");
      if (istDim) pfad.classList.add("is-dim");

      var label = el("text", { x: weg.labelX, y: weg.labelY,
        class: "kante-label" + (istRoute && route ? " is-route" : ""), hidden: "hidden" }, k.label || "");
      label.dataset.kapitelA = ka;
      label.dataset.kapitelB = kb;
      if (istAktiv || istRoute) { label.removeAttribute("hidden"); label.classList.add("sichtbar"); }

      svg.appendChild(pfad);
      svg.appendChild(label);

      /* Trefferfläche: dünn sichtbare Linie, breit klickbar */
      var treffer = el("path", { d: weg.d, class: "kante-treffer" });
      treffer.dataset.kapitelA = ka;
      treffer.dataset.kapitelB = kb;
      treffer.addEventListener("mouseenter", function () {
        pfad.classList.add("is-hover");
        if (!label.classList.contains("sichtbar")) label.removeAttribute("hidden");
      });
      treffer.addEventListener("mouseleave", function () {
        pfad.classList.remove("is-hover");
        if (!label.classList.contains("sichtbar")) label.setAttribute("hidden", "hidden");
      });
      svg.appendChild(treffer);
    });

    /* Türstummel und Räume */
    norm.kapitel.forEach(function (k) {
      var r = layout.raumPos[k.id];
      if (!r) return;
      var zst = stil((norm.karte.zonen.filter(function (z) { return z.id === k.zone; })[0] || {}).name);
      svg.appendChild(el("path", { d: "M" + r.cx + " " + (r.y + r.h) + " v8", stroke: zst.farbe, "stroke-width": 3, fill: "none" }));

      var raum = el("g", { class: "knoten raum", tabindex: "0", role: "button",
        "aria-label": k.ref + " " + k.titel });
      raum.dataset.kapitelId = k.id;
      var istDim = (aktivesKapitel && k.id !== aktivesKapitel && !nachbarn[k.id]) ||
                   (route && !routeKapitel[k.id]);
      if (istDim) raum.classList.add("is-dim");
      if (k.id === aktivesKapitel) raum.classList.add("is-aktiv");

      raum.appendChild(el("rect", { x: r.x, y: r.y, width: r.w, height: r.h,
        fill: "#ffffff", stroke: zst.farbe, "stroke-width": 2, class: "raum-flaeche" }));
      raum.appendChild(el("text", { x: r.x + 10, y: r.y + 21, class: "raum-ref", fill: zst.farbe }, k.ref));
      var zeilen = titelZeilen(k.titel, 20);
      zeilen.forEach(function (z, zi) {
        raum.appendChild(el("text", { x: r.x + 10, y: r.y + 38 + zi * 13, class: "raum-titel" }, z));
      });
      if (routeNummer[k.id]) {
        raum.appendChild(el("circle", { cx: r.x + r.w - 16, cy: r.y + 14, r: 9, class: "routen-nummer-kreis" }));
        raum.appendChild(el("text", { x: r.x + r.w - 16, y: r.y + 15, class: "routen-nummer" }, String(routeNummer[k.id])));
      }
      if (kpisAn && k.kpis && k.kpis.length) {
        raum.appendChild(el("rect", { x: r.x + r.w - 34, y: r.y + 4, width: 28, height: 14, class: "kpi-badge-bg" }));
        raum.appendChild(el("text", { x: r.x + r.w - 20, y: r.y + 15, class: "kpi-badge" }, String(k.kpis.length)));
        var tipp = el("title");
        tipp.textContent = "KPIs (" + k.ref + "): " + k.kpis.join(" | ");
        raum.appendChild(tipp);
      }

      function oeffnen() {
        if (IS_TOUCH && vorschauKapitel !== k.id && App.aktivesKapitel !== k.id) {
          vorschauKapitel = k.id;
          zustandAnwenden(svg, norm, k.id, route, knotenZuKapitel);
          App.toast(k.ref + " " + k.titel + " \u2013 nochmal tippen f\u00fcr Details");
          return;
        }
        vorschauKapitel = null;
        App.selectKapitel(k.id);
      }
      raum.addEventListener("click", oeffnen);
      raum.addEventListener("keydown", function (ev) {
        if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); oeffnen(); }
      });
      svg.appendChild(raum);
    });

    /* Route als Laufweg: erledigt durchgehend, aktuell hervorgehoben, kommend gestrichelt */
    if (route && route.knoten && route.knoten.length > 1) {
      routeSegmente = [];
      for (var pi = 0; pi < route.knoten.length - 1; pi++) {
        var ra = layout.raumPos[knotenZuKapitel[route.knoten[pi]]];
        var rb = layout.raumPos[knotenZuKapitel[route.knoten[pi + 1]]];
        if (!ra || !rb) { routeSegmente.push(null); continue; }
        var wegSeg = wegPfad(ra, rb);
        var seg = el("path", { d: wegSeg.d, class: "route-seg" });
        seg.dataset.idx = String(pi);
        svg.appendChild(seg);
        routeSegmente.push(wegSeg.d);
      }
      routeSegmenteMarkieren(svg);
    }

    zustandAnwenden(svg, norm, aktivesKapitel, route, knotenZuKapitel);
    box.appendChild(svg);
    aktuelleNormId = norm.id;
    minimapLayout = layout;
    minimapBauen(box, layout, svg);

    renderLegende(kanten);
    wendeAnsichtAn(svg, layout);
    box.classList.toggle("kpi-modus", !!kpisAn);
    letzterStand = { normId: norm.id, routeId: routeId, kpis: kpisAn, svg: svg,
      knotenZuKapitel: knotenZuKapitel, layout: layout };
    initInteraktion(box, svg, layout, kanten, knotenZuKapitel);
  };

  function minimapBauen(box, layout, svg) {
    if (overlay && overlay.parentNode === box) box.removeChild(overlay);
    overlay = document.createElement("div");
    overlay.className = "karten-overlay";

    zoomBadge = document.createElement("span");
    zoomBadge.className = "zoom-badge";
    zoomBadge.setAttribute("aria-hidden", "true");
    overlay.appendChild(zoomBadge);

    var zoomKnopfReihe = document.createElement("div");
    zoomKnopfReihe.className = "zoom-knoepfe";
    [["+", "Hineinzoomen", 1.35], ["\u2212", "Herauszoomen", 1 / 1.35]].forEach(function (k) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "zoom-btn";
      b.setAttribute("aria-label", k[1]);
      b.textContent = k[0];
      b.addEventListener("click", function () {
        if (typeof App.zoomKarte === "function") App.zoomKarte(k[2]);
      });
      zoomKnopfReihe.appendChild(b);
    });
    overlay.appendChild(zoomKnopfReihe);

    minimapSvg = document.createElementNS(NS, "svg");
    minimapSvg.setAttribute("viewBox", "0 0 " + BREITE + " " + (layout.hoehe || 800));
    minimapSvg.setAttribute("role", "img");
    minimapSvg.setAttribute("aria-label", "Minimap: anklicken, um den Karten-Ausschnitt zu verschieben");
    minimapSvg.setAttribute("class", "karten-minimap");
    (layout.fluegel || []).forEach(function (fl) {
      var r = document.createElementNS(NS, "rect");
      r.setAttribute("class", "minimap-zone");
      r.setAttribute("x", RAND);
      r.setAttribute("y", fl.y);
      r.setAttribute("width", BREITE - 2 * RAND);
      r.setAttribute("height", Math.max(4, fl.h - 8));
      minimapSvg.appendChild(r);
    });
    minimapViewport = document.createElementNS(NS, "rect");
    minimapViewport.setAttribute("class", "minimap-viewport");
    minimapSvg.appendChild(minimapViewport);
    minimapSvg.addEventListener("click", function (ev) {
      var b = minimapSvg.getBoundingClientRect ? minimapSvg.getBoundingClientRect() : null;
      if (!b || !b.width) return;
      var relX = (ev.clientX - b.left) / b.width;
      var relY = (ev.clientY - b.top) / b.height;
      var gx = relX * BREITE - (BREITE / ansicht.f) / 2;
      var gy = relY * (layout.hoehe || 800) - ((layout.hoehe || 800) / ansicht.f) / 2;
      fliegeZu(svg, layout, Math.max(0, gx), Math.max(0, gy), ansicht.f);
    });
    overlay.appendChild(minimapSvg);
    box.appendChild(overlay);
    minimapAktualisieren();
  }

  function renderLegende(kanten) {
    var box = document.getElementById("karten-legende");
    box.innerHTML = "";
    var benutzt = {};
    kanten.forEach(function (k) {
      var typ = kantenTyp(k.label);
      benutzt[typ.name] = typ.farbe;
    });
    var titel = document.createElement("span");
    titel.className = "legende-titel";
    titel.textContent = "Wege:";
    box.appendChild(titel);
    Object.keys(benutzt).forEach(function (name) {
      var chip = document.createElement("span");
      chip.className = "legende-chip";
      var strich = document.createElement("span");
      strich.className = "legende-strich";
      strich.style.background = benutzt[name];
      chip.appendChild(strich);
      chip.appendChild(document.createTextNode(name));
      box.appendChild(chip);
    });
  }

  function initInteraktion(box, svg, layout, kanten, knotenZuKapitel) {
    function zeige(hash) {
      svg.querySelectorAll(".kante").forEach(function (p) {
        p.classList.toggle("is-hover", !!(hash[p.dataset.kapitelA] || hash[p.dataset.kapitelB]));
      });
      svg.querySelectorAll(".kante-label").forEach(function (l) {
        var ist = hash[l.dataset.kapitelA] || hash[l.dataset.kapitelB];
        if (ist) l.removeAttribute("hidden");
        else if (!l.classList.contains("sichtbar")) l.setAttribute("hidden", "hidden");
      });
      svg.querySelectorAll(".raum").forEach(function (g) {
        g.classList.toggle("is-hover", !!hash[g.dataset.kapitelId]);
      });
    }
    function verstecke() {
      svg.querySelectorAll(".is-hover").forEach(function (e) { e.classList.remove("is-hover"); });
      svg.querySelectorAll(".kante-label").forEach(function (l) {
        if (!l.classList.contains("sichtbar")) l.setAttribute("hidden", "hidden");
      });
    }

    svg.querySelectorAll(".raum").forEach(function (g) {
      g.addEventListener("mouseenter", function () {
        var hash = {};
        hash[g.dataset.kapitelId] = true;
        kanten.forEach(function (k) {
          var ka = knotenZuKapitel[k.von], kb = knotenZuKapitel[k.zu];
          if (ka === g.dataset.kapitelId || kb === g.dataset.kapitelId) {
            hash[ka] = true; hash[kb] = true;
          }
        });
        zeige(hash);
      });
      g.addEventListener("mouseleave", verstecke);
    });

    /* Pan: Maus ziehen, Touch wischen; Zoom: Rad, Pinch, Doppelklick */
    var ziehen = false, start = null, startAnsicht = null;
    box.addEventListener("mousedown", function (ev) {
      if (ev.target.closest && ev.target.closest(".raum")) return;
      ziehen = true;
      box.classList.add("wird-gezogen");
      start = { x: ev.clientX, y: ev.clientY };
      startAnsicht = { x: ansicht.x, y: ansicht.y };
    });
    window.addEventListener("mousemove", function (ev) {
      if (!ziehen) return;
      var skala = BREITE / ansicht.f / box.clientWidth;
      ansicht.x = startAnsicht.x - (ev.clientX - start.x) * skala;
      ansicht.y = startAnsicht.y - (ev.clientY - start.y) * skala;
      wendeAnsichtAn(svg, layout);
    });
    window.addEventListener("mouseup", function () {
      ziehen = false;
      box.classList.remove("wird-gezogen");
    });

    box.addEventListener("wheel", function (ev) {
      ev.preventDefault();
      zoome(ev.deltaY < 0 ? 1.15 : 1 / 1.15, ev.clientX, ev.clientY);
    }, { passive: false });

    box.addEventListener("dblclick", function (ev) {
      if (ev.target.closest && ev.target.closest(".raum")) return;
      zoome(ev.shiftKey ? 1 / 1.6 : 1.6, ev.clientX, ev.clientY);
    });

    var touchStart = null;
    box.addEventListener("touchstart", function (ev) {
      if (ev.touches.length === 1) {
        touchStart = { modus: "pan", x: ev.touches[0].clientX, y: ev.touches[0].clientY,
          ax: ansicht.x, ay: ansicht.y, dist: 0, af: ansicht.f };
      } else if (ev.touches.length === 2) {
        var dx = ev.touches[0].clientX - ev.touches[1].clientX;
        var dy = ev.touches[0].clientY - ev.touches[1].clientY;
        touchStart = { modus: "pinch", dist: Math.sqrt(dx * dx + dy * dy), af: ansicht.f,
          x: 0, y: 0, ax: ansicht.x, ay: ansicht.y };
      }
    }, { passive: true });
    box.addEventListener("touchmove", function (ev) {
      if (!touchStart) return;
      if (touchStart.modus === "pan" && ev.touches.length === 1 &&
          !touchStart.richtung && window.innerWidth < 760) {
        var dx0 = ev.touches[0].clientX - touchStart.x;
        var dy0 = ev.touches[0].clientY - touchStart.y;
        if (Math.abs(dx0) > 7 || Math.abs(dy0) > 7) {
          touchStart.richtung = Math.abs(dy0) > Math.abs(dx0) * 1.2 ? "vertikal" : "horizontal";
          if (touchStart.richtung === "vertikal") {
            touchStart = null;
            return;
          }
        }
      }
      ev.preventDefault();
      if (touchStart.modus === "pan" && ev.touches.length === 1) {
        var skala = BREITE / ansicht.f / box.clientWidth;
        ansicht.x = touchStart.ax - (ev.touches[0].clientX - touchStart.x) * skala;
        ansicht.y = touchStart.ay - (ev.touches[0].clientY - touchStart.y) * skala;
        wendeAnsichtAn(svg, layout);
      } else if (touchStart.modus === "pinch" && ev.touches.length === 2) {
        var dx2 = ev.touches[0].clientX - ev.touches[1].clientX;
        var dy2 = ev.touches[0].clientY - ev.touches[1].clientY;
        var dist = Math.sqrt(dx2 * dx2 + dy2 * dy2);
        if (dist > 0 && touchStart.dist > 0) {
          ansicht.f = Math.min(4, Math.max(0.6, touchStart.af * (dist / touchStart.dist)));
          zielF = ansicht.f;
          wendeAnsichtAn(svg, layout);
        }
      }
    }, { passive: false });
    box.addEventListener("touchend", function () { touchStart = null; }, { passive: true });

    box.addEventListener("keydown", function (ev) {
      var schritt = 60;
      var neu = false;
      if (ev.key === "+" || ev.key === "=") { ev.preventDefault(); zoome(1.25); return; }
      if (ev.key === "-" || ev.key === "_") { ev.preventDefault(); zoome(1 / 1.25); return; }
      if (ev.key === "ArrowLeft") { ansicht.x += schritt; neu = true; }
      else if (ev.key === "ArrowRight") { ansicht.x -= schritt; neu = true; }
      else if (ev.key === "ArrowUp") { ansicht.y += schritt; neu = true; }
      else if (ev.key === "ArrowDown") { ansicht.y -= schritt; neu = true; }
      if (neu) { ev.preventDefault(); wendeAnsichtAn(svg, layout); }
    });

    var zoomAnker = null;

    /* Zoom auf den Cursor: der Punkt unter der Maus bleibt ruhig (Standard bei Google Maps & Co.) */
    function zoome(faktor, clientX, clientY) {
      zielF = Math.min(4, Math.max(0.6, zielF * faktor));
      var hoehe = layout ? layout.hoehe : 800;
      zoomAnker = null;
      if (clientX !== undefined && svg.getBoundingClientRect) {
        var rect = svg.getBoundingClientRect();
        if (rect && rect.width && rect.height) {
          zoomAnker = {
            relX: (clientX - rect.left) / rect.width,
            relY: (clientY - rect.top) / rect.height,
            x: ansicht.x + ((clientX - rect.left) / rect.width) * (BREITE / ansicht.f),
            y: ansicht.y + ((clientY - rect.top) / rect.height) * (hoehe / ansicht.f)
          };
        }
      }
      if (App.reduzierteBewegung && App.reduzierteBewegung()) {
        ansicht.f = zielF;
        if (zoomAnker) {
          ansicht.x = zoomAnker.x - zoomAnker.relX * BREITE / ansicht.f;
          ansicht.y = zoomAnker.y - zoomAnker.relY * hoehe / ansicht.f;
        }
        wendeAnsichtAn(svg, layout);
        return;
      }
      if (!zoomRaf) {
        zoomRaf = requestAnimationFrame(function schritt() {
          ansicht.f += (zielF - ansicht.f) * 0.22;
          if (zoomAnker) {
            ansicht.x = zoomAnker.x - zoomAnker.relX * BREITE / ansicht.f;
            ansicht.y = zoomAnker.y - zoomAnker.relY * (layout ? layout.hoehe : 800) / ansicht.f;
          }
          if (Math.abs(zielF - ansicht.f) < 0.004) {
            ansicht.f = zielF;
            zoomRaf = null;
          } else {
            zoomRaf = requestAnimationFrame(schritt);
          }
          wendeAnsichtAn(svg, layout);
        });
      }
    }
    App.zoomKarte = zoome;

    var resetBtn = document.getElementById("ansicht-reset");
    if (resetBtn) resetBtn.addEventListener("click", function () {
      fliegeZu(svg, layout, 0, 0, 1);
      window.dispatchEvent(new CustomEvent("ansicht-zurueckgesetzt"));
    });

    window.addEventListener("karte-ansicht-reset", function () {
      wendeAnsichtAn(svg, layout);
    });
  }

  window.addEventListener("norm-geladen", function (ev) {
    zielF = 1;
    ansicht = { x: 0, y: 0, f: 1 };
    var gespeichert = ev.detail && ev.detail.norm ? zoomLesen(ev.detail.norm.id) : null;
    if (gespeichert && typeof gespeichert.f === "number") {
      ansicht = { x: gespeichert.x || 0, y: gespeichert.y || 0, f: Math.min(4, Math.max(0.6, gespeichert.f)) };
      zielF = ansicht.f;
      if (letzterStand && letzterStand.svg) {
        window.dispatchEvent(new CustomEvent("karte-ansicht-reset"));
      }
    }
  });
  window.addEventListener("kapitel-gewaehlt", function (ev) {
    vorschauKapitel = null;
    App.renderKarte(ev.detail.norm, ev.detail.kapitel ? ev.detail.kapitel.id : null,
      App.karte.route, App.karte.kpis);
    var routeAktiv = !!App.karte.route;
    if (routeAktiv && ev.detail.kapitel && letzterStand && letzterStand.layout) {
      var rr = letzterStand.layout.raumPos[ev.detail.kapitel.id];
      if (rr) App.fliegeZu(letzterStand.svg, letzterStand.layout, rr.cx, rr.cy, Math.max(ansicht.f, 1.05));
    }
  });
  window.addEventListener("deep-link-fokus", function (ev) {
    if (!letzterStand || !letzterStand.layout || !ev.detail.kapitelId) return;
    var r = letzterStand.layout.raumPos[ev.detail.kapitelId];
    if (r) App.fliegeZu(letzterStand.svg, letzterStand.layout, r.cx, r.cy, 1.35);
  });
  window.addEventListener("kamera-heim", function () {
    if (letzterStand && letzterStand.layout) App.fliegeZu(letzterStand.svg, letzterStand.layout, 0, 0, 1);
  });
  window.addEventListener("ebene-geaendert", function () {
    if (letzterStand && App.aktiveNorm) {
      zustandAnwenden(letzterStand.svg, App.aktiveNorm, App.aktivesKapitel,
        App.karte.route ? App.findRoute(App.aktiveNorm, App.karte.route) : null,
        letzterStand.knotenZuKapitel);
    }
  });
  window.addEventListener("suche-geaendert", function (ev) {
    App.suchFilter = ev.detail.filter || null;
    if (letzterStand && App.aktiveNorm) {
      zustandAnwenden(letzterStand.svg, App.aktiveNorm, App.aktivesKapitel,
        App.karte.route ? App.findRoute(App.aktiveNorm, App.karte.route) : null,
        letzterStand.knotenZuKapitel);
    }
  });
  window.addEventListener("suche-fokus", function (ev) {
    if (!letzterStand || !App.aktiveNorm || !ev.detail || !ev.detail.treffer || !ev.detail.treffer.length) return;
    var top = ev.detail.treffer[0];
    if (top.normId !== App.aktiveNorm.id) return;
    var r = letzterStand.layout ? letzterStand.layout.raumPos[top.kapitelId] : null;
    if (r) App.fliegeZu(letzterStand.svg, letzterStand.layout, r.cx, r.cy, Math.max(ansicht.f, 1.35));
  });
  window.addEventListener("vergleich-geaendert", function () {
    if (letzterStand && App.aktiveNorm) {
      zustandAnwenden(letzterStand.svg, App.aktiveNorm, App.aktivesKapitel,
        App.karte.route ? App.findRoute(App.aktiveNorm, App.karte.route) : null,
        letzterStand.knotenZuKapitel);
    }
  });
  window.addEventListener("route-gewaehlt", function (ev) {
    App.renderKarte(App.aktiveNorm, App.aktivesKapitel,
      ev.detail.route ? ev.detail.route.id : null, App.karte.kpis);
  });
  window.addEventListener("kpis-geaendert", function (ev) {
    App.renderKarte(App.aktiveNorm, App.aktivesKapitel, App.karte.route, ev.detail.an);
  });
})();
