(function () {
  "use strict";

  var NS = "http://www.w3.org/2000/svg";
  var KNOTEN_R = 20;
  var BREITE = 1000, HOEHE = 800;

  var ansicht = { x: 0, y: 0, f: 1 };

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

  function wendeAnsichtAn(svg) {
    svg.setAttribute("viewBox",
      ansicht.x + " " + ansicht.y + " " + (BREITE / ansicht.f) + " " + (HOEHE / ansicht.f));
  }

  App.resetAnsicht = function (svg) {
    ansicht = { x: 0, y: 0, f: 1 };
    if (svg) wendeAnsichtAn(svg);
  };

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
        zeilen[1] = zeilen[1] + "…";
      }
    });
    return zeilen.filter(function (z) { return z !== ""; });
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

    var svg = el("svg", { viewBox: "0 0 " + BREITE + " " + HOEHE, role: "img",
      "aria-label": "Landkarte der Norm " + norm.name });

    (norm.karte.zonen || []).forEach(function (z) {
      var r = z.rect;
      svg.appendChild(el("rect", { x: r[0], y: r[1], width: r[2], height: r[3],
        fill: z.fuellung, stroke: z.farbe, "stroke-width": 1.5, class: "zone-rect" }));
      svg.appendChild(el("text", { x: r[0] + 10, y: r[1] + 20, class: "zone-label", fill: z.farbe }, z.name));
    });

    var labels = [];
    kanten.forEach(function (k) {
      var a = knoten[k.von], b = knoten[k.zu];
      if (!a || !b) return;
      var kante = el("path", { d: "M" + a.x + " " + a.y + " L" + b.x + " " + b.y, class: "kante" });
      kante.dataset.von = k.von;
      kante.dataset.zu = k.zu;

      var istRoute = routePaarSet[k.von + "->" + k.zu] || routePaarSet[k.zu + "->" + k.von];
      var istAktiv = aktivKnotenId && (k.von === aktivKnotenId || k.zu === aktivKnotenId);
      var istDim = (aktivKnotenId && !istAktiv) || (route && !istRoute);

      if (istRoute && route) {
        kante.classList.add("is-route");
        if (App.routeLaueft) kante.classList.add("is-route-stopp");
      }
      if (istAktiv && !route) kante.classList.add("is-aktiv");
      if (istDim) kante.classList.add("is-dim");

      var idx = labels.length;
      var anteil = 0.5 + ((idx % 3) - 1) * 0.16;
      var lx = a.x + (b.x - a.x) * anteil;
      var ly = a.y + (b.y - a.y) * anteil - 6;
      var label = el("text", { x: lx, y: ly,
        class: "kante-label" + (istRoute && route ? " is-route" : "") }, k.label || "");
      label.dataset.von = k.von;
      label.dataset.zu = k.zu;
      label.setAttribute("hidden", "hidden");
      if (istAktiv || istRoute) {
        label.removeAttribute("hidden");
        label.classList.add("sichtbar");
      }
      labels.push({ label: label, kante: k });

      svg.appendChild(kante);
      svg.appendChild(label);
    });

    (norm.karte.knoten || []).forEach(function (kn) {
      var kap = kapitel[kn.kapitelId];
      if (!kap) return;
      var gruppe = el("g", { class: "knoten", tabindex: "0", role: "button",
        "aria-label": kap.ref + " " + kap.titel });
      gruppe.dataset.knotenId = kn.id;
      var istDim = (aktivKnotenId && kn.id !== aktivKnotenId && !nachbarn[kn.id]) ||
                   (route && !routeKnotenSet[kn.id]);
      if (istDim) gruppe.classList.add("is-dim");
      if (kn.id === aktivKnotenId) gruppe.classList.add("is-aktiv");

      gruppe.appendChild(el("circle", { cx: kn.x, cy: kn.y, r: KNOTEN_R,
        class: "knoten-kreis", stroke: norm.farbe }));
      gruppe.appendChild(el("text", { x: kn.x, y: kn.y, class: "knoten-ref" }, kap.ref));
      var zeilen = titelZeilen(kap.titel, 18);
      zeilen.forEach(function (z, zi) {
        gruppe.appendChild(el("text", { x: kn.x, y: kn.y + KNOTEN_R + 12 + zi * 12,
          class: "knoten-titel" }, z));
      });

      if (routeNummer[kn.id]) {
        gruppe.appendChild(el("circle", { cx: kn.x + KNOTEN_R - 2, cy: kn.y - KNOTEN_R + 2, r: 9, class: "routen-nummer-kreis" }));
        gruppe.appendChild(el("text", { x: kn.x + KNOTEN_R - 2, y: kn.y - KNOTEN_R + 2, class: "routen-nummer" }, String(routeNummer[kn.id])));
      }

      if (kpisAn && kap.kpis && kap.kpis.length) {
        gruppe.appendChild(el("rect", { x: kn.x - KNOTEN_R - 4, y: kn.y - KNOTEN_R - 18,
          width: 30, height: 14, class: "kpi-badge-bg" }));
        gruppe.appendChild(el("text", { x: kn.x - KNOTEN_R + 11, y: kn.y - KNOTEN_R - 10,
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

    App.resetAnsicht(svg);
    initInteraktion(box, svg, kanten, knoten);
  };

  function initInteraktion(box, svg, kanten, knoten) {
    function zeige(hash) {
      svg.querySelectorAll(".kante").forEach(function (p) {
        p.classList.toggle("is-hover", !!(hash[p.dataset.von] || hash[p.dataset.zu]));
      });
      svg.querySelectorAll(".kante-label").forEach(function (l) {
        var ist = hash[l.dataset.von] || hash[l.dataset.zu];
        if (ist) l.removeAttribute("hidden");
        else if (!l.classList.contains("sichtbar")) l.setAttribute("hidden", "hidden");
      });
      svg.querySelectorAll(".knoten").forEach(function (g) {
        g.classList.toggle("is-hover", !!hash[g.dataset.knotenId]);
      });
    }
    function verstecke() {
      svg.querySelectorAll(".is-hover").forEach(function (e) { e.classList.remove("is-hover"); });
      svg.querySelectorAll(".kante-label").forEach(function (l) {
        if (!l.classList.contains("sichtbar")) l.setAttribute("hidden", "hidden");
      });
    }

    svg.querySelectorAll(".knoten").forEach(function (g) {
      g.addEventListener("mouseenter", function () {
        var hash = {};
        hash[g.dataset.knotenId] = true;
        kanten.forEach(function (k) {
          if (k.von === g.dataset.knotenId || k.zu === g.dataset.knotenId) {
            hash[k.von] = true; hash[k.zu] = true;
          }
        });
        zeige(hash);
      });
      g.addEventListener("mouseleave", verstecke);
    });

    var ziehen = false, start = null, startAnsicht = null;
    box.addEventListener("mousedown", function (ev) {
      if (ev.target.closest && ev.target.closest(".knoten")) return;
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
      wendeAnsichtAn(svg);
    });
    window.addEventListener("mouseup", function () {
      ziehen = false;
      box.classList.remove("wird-gezogen");
    });

    box.addEventListener("wheel", function (ev) {
      ev.preventDefault();
      zoome(ev.deltaY < 0 ? 1.15 : 1 / 1.15);
    }, { passive: false });

    function zoome(faktor) {
      ansicht.f = Math.min(4, Math.max(0.6, ansicht.f * faktor));
      wendeAnsichtAn(svg);
    }
    App.zoomKarte = zoome;

    document.getElementById("zoom-rein").addEventListener("click", function () { zoome(1.25); });
    document.getElementById("zoom-raus").addEventListener("click", function () { zoome(0.8); });
    document.getElementById("zoom-reset").addEventListener("click", function () {
      App.resetAnsicht(svg);
      if (typeof App.toast === "function") App.toast("Ansicht zurückgesetzt");
    });
  }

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
