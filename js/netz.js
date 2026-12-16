(function () {
  "use strict";

  /* === Normen-Welt: EINE grosse Karte mit allen Normen als Inseln ===
     - Inseln: eine je Norm (Metadaten aus dem Manifest, lazy-sicher)
     - Kanten: alle Verbindungen aus verbindungen.json
     - Klick auf eine Insel = Fokus: Zoom auf die Insel, ihre Kanten
       leuchten mit Labels, alles andere wird gedimmt, Detail-Karte oeffnet.
     - Hover zeigt wie bisher die Kanten einer Insel. */

  var NETZ_POSITIONEN = {
    iso9001: [330, 300],
    iso27001: [680, 170],
    iso27701: [760, 500],
    iso14001: [180, 580],
    iso45001: [470, 660],
    iso31000: [880, 730],
    iso22301: [860, 340],
    iso27002: [1060, 110],
    iso27004: [1060, 290],
    iso27031: [1060, 470],
    iso27032: [1060, 650],
    iso27017: [180, 760],
    iso27018: [470, 790],
    iso31010: [1060, 800],
    /* Atlas 2.0 Ergaenzungen: die 7 neueren Normen */
    iso55001: [110, 150],
    iso42001: [470, 90],
    iso37001: [900, 620],
    iso19011: [330, 500],
    iso27005: [1060, 890],
    iso26000: [110, 470],
    iso22320: [680, 800]
  };

  var fokusNorm = null;
  var kantenListe = [];
  var inselnListe = [];
  var svgZoom = null;
  var detailKarte = null;
  var verlassenBtn = null;
  var ansicht = { x: 0, y: 0, s: 1 };   /* eigener Zoom-/Pan-Zustand */
  var svgFlaeche = null;
  var ziehen = null;

  function ansichtSetzen() {
    if (svgZoom) svgZoom.setAttribute("transform",
      "translate(" + ansicht.x + "," + ansicht.y + ") scale(" + ansicht.s + ")");
  }

  function zoomAendern(faktor, zx, zy) {
    var alt = ansicht.s;
    var neu = Math.max(0.6, Math.min(3.2, alt * faktor));
    if (neu === alt) return;
    if (zx === undefined) { zx = 625; zy = 500; }
    ansicht.x = zx - (zx - ansicht.x) * (neu / alt);
    ansicht.y = zy - (zy - ansicht.y) * (neu / alt);
    ansicht.s = neu;
    ansichtSetzen();
  }

  function ansichtZurueck() {
    ansicht = { x: 0, y: 0, s: 1 };
    ansichtSetzen();
  }

  function kurzName(name) {
    return String(name || "").replace("ISO/IEC", "ISO");
  }

  function zoomAuf(id) {
    if (!svgZoom) return;
    var pos = NETZ_POSITIONEN[id];
    if (!pos) { ansichtZurueck(); return; }
    ansicht = { s: 1.45, x: 625 - 1.45 * pos[0], y: 500 - 1.45 * pos[1] };
    ansichtSetzen();
  }

  function netzFokusAnwenden(id) {
    kantenListe.forEach(function (k) {
      var relevant = id && (k.von === id || k.zu === id);
      k.path.classList.toggle("is-fokus", !!relevant);
      k.path.classList.toggle("is-dim", !!id && !relevant);
      k.labels.forEach(function (l) { l.hidden = !relevant; });
    });
    inselnListe.forEach(function (i) {
      i.gruppe.classList.toggle("is-dim", !!id && i.id !== id);
      i.gruppe.classList.toggle("is-fokus", !!id && i.id === id);
    });
  }

  function detailFuellen(id) {
    if (!detailKarte) return;
    detailKarte.innerHTML = "";
    var meta = App.normMeta[id];
    if (!meta) return;
    detailKarte.hidden = false;
    detailKarte.style.setProperty("--norm-farbe", meta.farbe);

    var kopf = document.createElement("header");
    kopf.className = "welt-detail-kopf";
    var h3 = document.createElement("h3");
    h3.className = "welt-detail-name";
    h3.textContent = meta.name;
    kopf.appendChild(h3);
    var unter = document.createElement("p");
    unter.className = "welt-detail-unter";
    unter.textContent = meta.fassung.split("\u2013")[0].trim() + " \u00b7 " + meta.kapitel + " Kapitel \u00b7 " + meta.zonen + " Zonen \u00b7 " + kategorieName(meta.kategorie);
    kopf.appendChild(unter);
    detailKarte.appendChild(kopf);

    var kurz = document.createElement("p");
    kurz.className = "welt-detail-kurz";
    kurz.textContent = meta.kurz || "";
    detailKarte.appendChild(kurz);

    /* Zonen der Insel nachladen (lazy) und als Chips zeigen */
    var zonenBox = document.createElement("p");
    zonenBox.className = "welt-detail-zonen";
    zonenBox.appendChild(document.createTextNode("Zonen: werden geladen \u2026"));
    detailKarte.appendChild(zonenBox);
    App.ladeNorm(id).then(function (norm) {
      zonenBox.innerHTML = "";
      zonenBox.appendChild(document.createTextNode("Zonen: "));
      (norm.karte.zonen || []).forEach(function (z, i) {
        if (i) zonenBox.appendChild(document.createTextNode(", "));
        var span = document.createElement("span");
        span.className = "welt-detail-zone";
        span.textContent = z.name;
        zonenBox.appendChild(span);
      });
    }).catch(function () {
      zonenBox.innerHTML = "";
      zonenBox.textContent = "Zonen konnten nicht geladen werden.";
    });

    /* Aktionen */
    var aktionen = document.createElement("div");
    aktionen.className = "welt-detail-aktionen";
    var lesen = document.createElement("button");
    lesen.type = "button";
    lesen.className = "ctrl-btn";
    lesen.textContent = "Norm lesen";
    lesen.addEventListener("click", function () {
      App.ladeNorm(id).then(function () {
        App.showNorm(id, null, null);
        App.ansichtWechseln("dok");
      });
    });
    var karte = document.createElement("button");
    karte.type = "button";
    karte.className = "ctrl-btn";
    karte.textContent = "Geb\u00e4ude-Karte \u00f6ffnen";
    karte.addEventListener("click", function () {
      App.ladeNorm(id).then(function () {
        App.showNorm(id, null, null);
        App.ansichtWechseln("karte");
      });
    });
    aktionen.appendChild(lesen);
    aktionen.appendChild(karte);
    detailKarte.appendChild(aktionen);
  }

  function kategorieName(k) {
    if (k === "hs") return "zertifizierbare MS-Norm";
    if (k === "katalog") return "Katalog / Kodex";
    return "Leitfaden";
  }

  App.netzFokus = function (id) {
    fokusNorm = id || null;
    netzFokusAnwenden(fokusNorm);
    if (verlassenBtn) verlassenBtn.hidden = !fokusNorm;
    if (fokusNorm) {
      zoomAuf(fokusNorm);
      detailFuellen(fokusNorm);
    } else {
      ansichtZurueck();
      if (detailKarte) { detailKarte.hidden = true; detailKarte.innerHTML = ""; }
    }
  };

  App.netzFokusNorm = function () { return fokusNorm; };

  App.renderNetz = function () {
    var box = document.getElementById("netz-container");
    box.innerHTML = "";
    fokusNorm = null;
    kantenListe = [];
    inselnListe = [];
    var NS = "http://www.w3.org/2000/svg";
    function el(n, a, t) {
      var e = document.createElementNS(NS, n);
      if (a) Object.keys(a).forEach(function (k) { e.setAttribute(k, a[k]); });
      if (t !== undefined) e.textContent = t;
      return e;
    }

    /* Kopf mit Titel und Fokus-Verlassen */
    var kopf = document.createElement("header");
    kopf.className = "welt-kopf";
    var h2 = document.createElement("h2");
    h2.className = "welt-titel";
    h2.textContent = "Normen-Welt: alle 21 Normen auf einer Karte";
    kopf.appendChild(h2);
    var hinweis = document.createElement("p");
    hinweis.className = "welt-hinweis";
    hinweis.textContent = "Eine Insel je Norm, Linien = Verbindungen. Klick auf eine Insel zoomt und zeigt ihre Beziehungen; Hover zeigt sie kurz.";
    kopf.appendChild(hinweis);
    verlassenBtn = document.createElement("button");
    verlassenBtn.type = "button";
    verlassenBtn.className = "ctrl-btn welt-verlassen";
    verlassenBtn.textContent = "\u2190 Fokus verlassen (\u00dcbersicht)";
    verlassenBtn.hidden = true;
    verlassenBtn.addEventListener("click", function () { App.netzFokus(null); });
    kopf.appendChild(verlassenBtn);
    box.appendChild(kopf);

    /* Zoom-Steuerleiste: + / - / Reset (Standard-Kartensteuerung) */
    var zoomLeiste = document.createElement("div");
    zoomLeiste.className = "welt-zoom";
    var plus = document.createElement("button");
    plus.type = "button";
    plus.className = "ctrl-btn welt-zoom-btn";
    plus.textContent = "\u2795 Reinzoomen";
    plus.title = "Zoom erhoehen";
    plus.addEventListener("click", function () { zoomAendern(1.25); });
    var minus = document.createElement("button");
    minus.type = "button";
    minus.className = "ctrl-btn welt-zoom-btn";
    minus.textContent = "\u2796 Rauszoomen";
    minus.title = "Zoom verringern";
    minus.addEventListener("click", function () { zoomAendern(1 / 1.25); });
    var reset = document.createElement("button");
    reset.type = "button";
    reset.className = "ctrl-btn welt-zoom-btn";
    reset.textContent = "\u21ba Uebersicht";
    reset.title = "Zoom zuruecksetzen";
    reset.addEventListener("click", function () { ansichtZurueck(); });
    zoomLeiste.appendChild(plus);
    zoomLeiste.appendChild(minus);
    zoomLeiste.appendChild(reset);
    box.appendChild(zoomLeiste);

    var svg = el("svg", { viewBox: "0 0 1250 1000", role: "img",
      "aria-label": "Normen-Welt: Inseln je Norm mit farbcodierten Verbindungen" });
    var defs = el("defs", {});
    svg.appendChild(defs);
    svgZoom = el("g", { id: "welt-inhalt" });
    svg.appendChild(svgZoom);

    /* Kanten */
    (App.verbindungen.kanten || []).forEach(function (k, ki) {
      var a = NETZ_POSITIONEN[k.von], b = NETZ_POSITIONEN[k.zu];
      if (!a || !b) return;
      var mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      var biege = Math.min(70, Math.abs(b[0] - a[0]) * 0.18) * (mx > 500 ? 1 : -1);
      var cy = my + biege;
      var farbeA = (App.normMeta[k.von] || {}).farbe || k.farbe;
      var farbeB = (App.normMeta[k.zu] || {}).farbe || k.farbe;
      var gid = "netz-grad-" + ki;
      var grad = el("linearGradient", { id: gid, x1: a[0], y1: a[1], x2: b[0], y2: b[1],
        gradientUnits: "userSpaceOnUse" });
      grad.appendChild(el("stop", { offset: "0%", "stop-color": farbeA }));
      grad.appendChild(el("stop", { offset: "100%", "stop-color": farbeB }));
      defs.appendChild(grad);
      var pfad = el("path", {
        d: "M" + a[0] + " " + a[1] + " Q" + mx + " " + cy + " " + b[0] + " " + b[1],
        stroke: "url(#" + gid + ")", "stroke-width": 3, fill: "none", class: "netz-kante" });
      pfad.dataset.von = k.von;
      pfad.dataset.zu = k.zu;
      svgZoom.appendChild(pfad);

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
        svgZoom.appendChild(t);
      });
      kantenListe.push({ path: pfad, labels: labels, von: k.von, zu: k.zu });
    });

    /* Inseln (eine je Norm) */
    Object.keys(App.normMeta).forEach(function (id) {
      var meta = App.normMeta[id];
      var pos = NETZ_POSITIONEN[id] || [500, 400];
      var x = pos[0], y = pos[1];
      var g = el("g", { class: "knoten netz-knoten welt-insel", tabindex: "0", role: "button",
        "aria-label": meta.name + " fokussieren" });
      g.appendChild(el("rect", { x: x - 105, y: y - 34, width: 210, height: 68, rx: 12,
        fill: "#0f172a", stroke: meta.farbe, "stroke-width": 4, class: "netz-kachel" }));
      g.appendChild(el("rect", { x: x - 105, y: y - 34, width: 8, height: 68,
        fill: meta.farbe }));
      g.appendChild(el("text", { x: x + 8, y: y - 8, class: "netz-name", fill: "#ffffff" },
        kurzName(meta.name)));
      g.appendChild(el("text", { x: x + 8, y: y + 14, class: "netz-unterzeile", fill: "#94a3b8" },
        meta.kapitel + " Kapitel \u00b7 " + meta.zonen + " Zonen"));
      g.appendChild(el("text", { x: x + 8, y: y + 30, class: "welt-insel-kategorie", fill: "#94a3b8" },
        kategorieName(meta.kategorie)));
      var istAktiv = App.aktiveNorm && App.aktiveNorm.id === id;
      if (istAktiv) g.classList.add("is-aktiv");
      g.addEventListener("click", function () { App.netzFokus(id); });
      g.addEventListener("mouseenter", function () { if (!fokusNorm) netzFokusAnwenden(id); });
      g.addEventListener("mouseleave", function () { if (!fokusNorm) netzFokusAnwenden(null); });
      g.addEventListener("focus", function () { if (!fokusNorm) netzFokusAnwenden(id); });
      g.addEventListener("blur", function () { if (!fokusNorm) netzFokusAnwenden(null); });
      g.addEventListener("keydown", function (ev) {
        if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); App.netzFokus(id); }
      });
      svgZoom.appendChild(g);
      inselnListe.push({ id: id, gruppe: g });
    });

    svg.appendChild(el("text", { x: 30, y: 970, class: "zone-label", fill: "#475569" },
      "Klick auf eine Insel: Fokus mit Zoom \u2013 Fokus verlassen bringt dich zur\u00fcck zur \u00dcbersicht."));
    box.appendChild(svg);
    svgFlaeche = svg;

    /* Mausrad-Zoom (Standard-Kartenverhalten, um Mausposition) */
    svg.addEventListener("wheel", function (ev) {
      if (!ev || ev.deltaY === undefined) return;
      if (ev.preventDefault) ev.preventDefault();
      zoomAendern(ev.deltaY < 0 ? 1.15 : 1 / 1.15, 625, 500);
    });

    /* Ziehen zum Verschieben (Pan) */
    svg.addEventListener("mousedown", function (ev) {
      if (ev && ev.clientX !== undefined) ziehen = { x: ev.clientX, y: ev.clientY };
    });
    document.addEventListener("mousemove", function (ev) {
      if (!ziehen || !ev || ev.clientX === undefined) return;
      var dx = (ev.clientX - ziehen.x) * (1250 / ((svgFlaeche.clientWidth) || 1250));
      var dy = (ev.clientY - ziehen.y) * (1000 / ((svgFlaeche.clientHeight) || 1000));
      ansicht.x += dx;
      ansicht.y += dy;
      ziehen = { x: ev.clientX, y: ev.clientY };
      ansichtSetzen();
    });
    document.addEventListener("mouseup", function () { ziehen = null; });
    document.addEventListener("mouseleave", function () { ziehen = null; });

    /* Detail-Karte fuer den Fokus */
    detailKarte = document.createElement("aside");
    detailKarte.className = "welt-detail";
    detailKarte.hidden = true;
    box.appendChild(detailKarte);
  };
})();
