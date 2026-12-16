(function () {
  "use strict";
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
    var svg = el("svg", { viewBox: "0 0 1250 1000", role: "img",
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
      var farbeA = (App.normMeta[k.von] || {}).farbe || k.farbe;
      var farbeB = (App.normMeta[k.zu] || {}).farbe || k.farbe;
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

    Object.keys(App.normMeta).forEach(function (id) {
      var meta = App.normMeta[id];
      var pos = NETZ_POSITIONEN[id] || [500, 400];
      var x = pos[0], y = pos[1];
      var g = el("g", { class: "knoten netz-knoten", tabindex: "0", role: "button",
        "aria-label": meta.name + " öffnen" });
      g.appendChild(el("rect", { x: x - 105, y: y - 30, width: 210, height: 60,
        fill: "#0f172a", stroke: meta.farbe, "stroke-width": 4, class: "netz-kachel" }));
      g.appendChild(el("rect", { x: x - 105, y: y - 30, width: 8, height: 60,
        fill: meta.farbe }));
      g.appendChild(el("text", { x: x + 8, y: y - 6, class: "netz-name", fill: "#ffffff" }, meta.name));
      g.appendChild(el("text", { x: x + 8, y: y + 14, class: "netz-unterzeile", fill: "#94a3b8" },
        meta.kapitel + " Kapitel"));
      var netzVorschau = null;
      var IS_TOUCH = window.matchMedia ? window.matchMedia("(pointer: coarse)").matches : false;
      function oeffnen() {
        if (IS_TOUCH && netzVorschau !== id) {
          netzVorschau = id;
          netzFokus(id);
          App.toast(meta.name + " \u2013 nochmal tippen zum \u00f6ffnen");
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
})();
