(function () {
  "use strict";

  var NS = "http://www.w3.org/2000/svg";
  var KNOTEN_R = 20;

  function el(name, attrs, text) {
    var e = document.createElementNS(NS, name);
    if (attrs) Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function knotenById(norm) {
    var m = {};
    (norm.karte.knoten || []).forEach(function (k) { m[k.id] = k; });
    return m;
  }

  function kapitelById(norm) {
    var m = {};
    norm.kapitel.forEach(function (k) { m[k.id] = k; });
    return m;
  }

  App.renderKarte = function (norm, aktivesKapitel, routeId, kpisAn) {
    var box = document.getElementById("karte-container");
    box.innerHTML = "";
    if (!norm || !norm.karte) return;

    var knoten = knotenById(norm);
    var kapitel = kapitelById(norm);
    var kanten = norm.karte.kanten || [];
    var routenDef = norm.karte.routen || [];
    var route = null;
    if (routeId) {
      for (var i = 0; i < routenDef.length; i++) {
        if (routenDef[i].id === routeId) route = routenDef[i];
      }
    }

    var aktivKnotenId = null;
    if (aktivesKapitel) {
      for (var j = 0; j < (norm.karte.knoten || []).length; j++) {
        if (norm.karte.knoten[j].kapitelId === aktivesKapitel) aktivKnotenId = norm.karte.knoten[j].id;
      }
    }

    var routeKnotenSet = {};
    var routePaarSet = {};
    var routeNummer = {};
    if (route) {
      (route.knoten || []).forEach(function (kid, idx) { routeKnotenSet[kid] = true; routeNummer[kid] = idx + 1; });
      (route.paare || []).forEach(function (p) { routePaarSet[p[0] + "->" + p[1]] = true; });
    }

    var nachbarn = {};
    if (aktivKnotenId) {
      kanten.forEach(function (k) {
        if (k.von === aktivKnotenId) { nachbarn[k.zu] = true; nachbarn[k.von] = true; }
        if (k.zu === aktivKnotenId) { nachbarn[k.zu] = true; nachbarn[k.von] = true; }
      });
    }

    var breite = 1000, hoehe = 800;
    var svg = el("svg", { viewBox: "0 0 " + breite + " " + hoehe, role: "img",
      "aria-label": "Landkarte der Norm " + norm.name });

    (norm.karte.zonen || []).forEach(function (z) {
      var r = z.rect;
      var g = el("g", {});
      g.appendChild(el("rect", { x: r[0], y: r[1], width: r[2], height: r[3],
        rx: 10, fill: z.fuellung, stroke: z.farbe, "stroke-width": 1, class: "zone-rect" }));
      g.appendChild(el("text", { x: r[0] + 10, y: r[1] + 20, class: "zone-label", style: "color:" + z.farbe, fill: z.farbe }, z.name));
      svg.appendChild(g);
    });

    kanten.forEach(function (k) {
      var a = knoten[k.von], b = knoten[k.zu];
      if (!a || !b) return;
      var x1 = a.x, y1 = a.y, x2 = b.x, y2 = b.y;
      var mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
      var kante = el("path", { d: "M" + x1 + " " + y1 + " L" + x2 + " " + y2, class: "kante" });
      var label = el("text", { x: mx, y: my - 6, class: "kante-label" }, k.label || "");
      label.setAttribute("hidden", "hidden");

      var istRoute = routePaarSet[k.von + "->" + k.zu] || routePaarSet[k.zu + "->" + k.von];
      var istAktiv = aktivKnotenId && (k.von === aktivKnotenId || k.zu === aktivKnotenId);
      var istDim = (aktivKnotenId && !istAktiv) || (route && !istRoute);

      if (istRoute && route) { kante.classList.add("is-route"); label.classList.add("is-route"); }
      if (istAktiv && !route) kante.classList.add("is-aktiv");
      if (istDim) { kante.classList.add("is-dim"); label.classList.add("is-dim"); }

      if (istAktiv || istRoute) label.removeAttribute("hidden");

      svg.appendChild(kante);
      svg.appendChild(label);
    });

    (norm.karte.knoten || []).forEach(function (kn) {
      var kap = kapitel[kn.kapitelId];
      if (!kap) return;
      var gruppe = el("g", { class: "knoten", tabindex: "0", role: "button",
        "aria-label": kap.ref + " " + kap.titel });
      var istDim = (aktivKnotenId && kn.id !== aktivKnotenId && !nachbarn[kn.id]) ||
                   (route && !routeKnotenSet[kn.id]);
      if (istDim) gruppe.classList.add("is-dim");
      if (kn.id === aktivKnotenId) gruppe.classList.add("is-aktiv");

      gruppe.appendChild(el("circle", { cx: kn.x, cy: kn.y, r: KNOTEN_R,
        class: "knoten-kreis", stroke: kap.farbe || norm.farbe }));
      gruppe.appendChild(el("text", { x: kn.x, y: kn.y, class: "knoten-ref" }, kap.ref));
      gruppe.appendChild(el("text", { x: kn.x, y: kn.y + KNOTEN_R + 13, class: "knoten-titel" }, kap.titel));

      if (routeNummer[kn.id]) {
        gruppe.appendChild(el("circle", { cx: kn.x + KNOTEN_R - 2, cy: kn.y - KNOTEN_R + 2, r: 9, fill: "#1d4ed8" }));
        gruppe.appendChild(el("text", { x: kn.x + KNOTEN_R - 2, y: kn.y - KNOTEN_R + 2, class: "kpi-badge" }, String(routeNummer[kn.id])));
      }

      if (kpisAn && kap.kpis && kap.kpis.length) {
        gruppe.appendChild(el("rect", { x: kn.x - KNOTEN_R - 4, y: kn.y - KNOTEN_R - 16,
          width: Math.min(9 * (kap.kpis[0].length + 2), 150), height: 14, rx: 7, class: "kpi-badge-bg" }));
        gruppe.appendChild(el("text", { x: kn.x - KNOTEN_R + 2, y: kn.y - KNOTEN_R - 9,
          class: "kpi-badge" }, "KPI"));
      }

      function oeffnen() { App.selectKapitel(kn.kapitelId); }
      gruppe.addEventListener("click", oeffnen);
      gruppe.addEventListener("keydown", function (ev) {
        if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); oeffnen(); }
      });
      svg.appendChild(gruppe);
    });

    box.appendChild(svg);
  };

  window.addEventListener("kapitel-gewaehlt", function (ev) {
    App.renderKarte(ev.detail.norm, ev.detail.kapitel ? ev.detail.kapitel.id : null,
      App.karte.route, App.karte.kpis);
  });
  window.addEventListener("route-gewaehlt", function (ev) {
    App.renderKarte(App.aktiveNorm, App.aktivesKapitel,
      ev.detail.route ? ev.detail.route.id : null, App.karte.kpis);
  });
  window.addEventListener("kpis-geaendert", function (ev) {
    App.renderKarte(App.aktiveNorm, App.aktivesKapitel, App.karte.route, ev.detail.an);
  });
})();
