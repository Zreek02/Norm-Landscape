(function () {
  "use strict";
  /* Command-Palette: Schnellzugriff auf Normen, Kapitel, Routen, Ansichten und Aktionen.
     Oeffnen: Strg/Cmd+K oder Button im Kopf. Navigation: Pfeiltasten, Enter, Esc. */

  var offen = false;
  var hintergrund = null;
  var eingabe = null;
  var liste = null;
  var eintraege = [];
  var aktivIdx = 0;

  function svgSuche() {
    var wrap = document.createElement("span");
    wrap.innerHTML = "<svg width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke-width=\"2\" aria-hidden=\"true\"><circle cx=\"11\" cy=\"11\" r=\"7\"/><path d=\"M21 21l-4.3-4.3\"/></svg>";
    return wrap;
  }

  function fokusSetzen(idx) {
    if (!eintraege.length) return;
    aktivIdx = Math.max(0, Math.min(eintraege.length - 1, idx));
    eintraege.forEach(function (el, i) {
      el.classList.toggle("is-aktiv", i === aktivIdx);
    });
    var el = eintraege[aktivIdx];
    if (el && el.scrollIntoView && !window.App || el && el.scrollIntoView) {
      try { el.scrollIntoView({ block: "nearest" }); } catch (e) { /* aeltere Browser */ }
    }
  }

  function gruppeKopf(titel) {
    var g = document.createElement("div");
    g.className = "palette-gruppe";
    g.textContent = titel;
    return g;
  }

  function eintrag(label, hinweis, aktion) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "palette-eintrag";
    var name = document.createElement("span");
    name.textContent = label;
    b.appendChild(name);
    if (hinweis) {
      var h = document.createElement("span");
      h.className = "palette-hinweis";
      h.textContent = hinweis;
      b.appendChild(h);
    }
    b.addEventListener("click", function () {
      schliessen();
      aktion();
    });
    b.addEventListener("mousemove", function () {
      for (var i = 0; i < eintraege.length; i++) {
        if (eintraege[i] === b) { fokusSetzen(i); break; }
      }
    });
    return b;
  }

  function passt(text, q) {
    return !q || text.toLowerCase().indexOf(q) !== -1;
  }

  function renderListe(q) {
    var App = window.App;
    /* Palette durchsucht alle Normen: ggf. erst lazy nachladen */
    if (App && !App.alleNormenGeladen()) {
      App.mitAllen(function () { renderListe(q); });
      return;
    }
    eintraege = [];
    aktivIdx = 0;
    liste.innerHTML = "";
    var hat = false;

    if (App && App.merkzettel) {
      var merke = App.merkzettel().filter(function (m) {
        var norm = App.getNorm(m.normId);
        if (!norm) return false;
        var kap = App.findKapitel(norm, m.kapitelId);
        if (!kap) return false;
        return passt(kap.ref + " " + kap.titel, q);
      });
      if (merke.length) {
        liste.appendChild(gruppeKopf("Gemerkte Kapitel"));
        merke.slice(0, 5).forEach(function (m) {
          var norm = App.getNorm(m.normId);
          var kap = App.findKapitel(norm, m.kapitelId);
          hat = true;
          var b = eintrag(kap.ref + " " + kap.titel, norm.name, function () {
            App.showNorm(m.normId, m.kapitelId, null);
          });
          eintraege.push(b);
          liste.appendChild(b);
        });
      }
    }

    liste.appendChild(gruppeKopf("Normen"));
    if (App) {
      Object.keys(App.normen).forEach(function (id) {
        var norm = App.normen[id];
        if (!passt(norm.name + " " + norm.einleitung, q)) return;
        hat = true;
        var b = eintrag(norm.name, norm.kapitel.length + " Kapitel", function () {
          App.showNorm(id, null, null);
        });
        eintraege.push(b);
        liste.appendChild(b);
      });
    }

    if (App && App.aktiveNorm) {
      var norm = App.aktiveNorm;
      var kapitel = norm.kapitel.filter(function (k) {
        return passt(k.ref + " " + k.titel + " " + k.kernaussage, q);
      });
      if (kapitel.length) {
        liste.appendChild(gruppeKopf("Kapitel in " + norm.name));
        kapitel.slice(0, 12).forEach(function (k) {
          hat = true;
          var b = eintrag(k.ref + " " + k.titel, null, function () {
            App.selectKapitel(k.id);
          });
          eintraege.push(b);
          liste.appendChild(b);
        });
      }

      var routen = (norm.karte.routen || []).filter(function (r) {
        return passt(r.name + " " + (r.beschreibung || ""), q);
      });
      if (routen.length) {
        liste.appendChild(gruppeKopf("Routen"));
        routen.forEach(function (r) {
          hat = true;
          var b = eintrag("Route: " + r.name, r.knoten.length + " Schritte", function () {
            App.selectRoute(r.id);
          });
          eintraege.push(b);
          liste.appendChild(b);
        });
      }
    }

    var ansichten = [
      ["Geb\u00e4ude-Karte", "karte"], ["Kapitelbaum", "baum"],
      ["Cluster-Karte", "cluster"], ["Norm-Netz", "netz"]
    ];
    var ansichtTreffer = ansichten.filter(function (a) { return passt(a[0], q); });
    if (ansichtTreffer.length) {
      liste.appendChild(gruppeKopf("Ansicht"));
      ansichtTreffer.forEach(function (a) {
        hat = true;
        var b = eintrag("Ansicht: " + a[0], null, function () {
          App.ansichtWechseln(a[1]);
        });
        eintraege.push(b);
        liste.appendChild(b);
      });
    }

    var aktionen = [
      ["Ansicht zur\u00fccksetzen", function () {
        var btn = document.getElementById("ansicht-reset");
        if (btn) btn.click();
      }],
      ["Deep-Link kopieren", function () { App.deepLinkKopieren(); }],
      ["KPIs ein-/ausblenden", function () {
        var btn = document.getElementById("kpi-btn");
        if (btn) btn.click();
      }]
    ].filter(function (a) { return passt(a[0], q); });
    if (aktionen.length) {
      liste.appendChild(gruppeKopf("Aktionen"));
      aktionen.forEach(function (a) {
        hat = true;
        var b = eintrag(a[0], null, a[1]);
        eintraege.push(b);
        liste.appendChild(b);
      });
    }

    if (!hat) {
      var leer = document.createElement("p");
      leer.className = "palette-gruppe";
      leer.textContent = "Keine Treffer.";
      liste.appendChild(leer);
    }
    fokusSetzen(0);
  }

  function oeffnen() {
    if (offen) return;
    offen = true;
    hintergrund = document.createElement("div");
    hintergrund.className = "palette-hintergrund";
    hintergrund.addEventListener("click", function (ev) {
      if (ev.target === hintergrund) schliessen();
    });

    var box = document.createElement("div");
    box.className = "palette";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-label", "Befehlspalette");

    var wrap = document.createElement("div");
    wrap.className = "palette-input-wrap";
    wrap.appendChild(svgSuche());
    eingabe = document.createElement("input");
    eingabe.type = "search";
    eingabe.placeholder = "Norm, Kapitel, Route oder Aktion suchen \u2026";
    eingabe.setAttribute("aria-label", "Befehlspalette: Suche");
    wrap.appendChild(eingabe);
    box.appendChild(wrap);

    liste = document.createElement("div");
    liste.className = "palette-liste";
    box.appendChild(liste);

    var fuss = document.createElement("div");
    fuss.className = "palette-fuss";
    fuss.innerHTML = "<span><kbd>\u2191</kbd><kbd>\u2193</kbd> navigieren</span><span><kbd>\u21b5</kbd> ausf\u00fchren</span><span><kbd>Esc</kbd> schlie\u00dfen</span>";
    box.appendChild(fuss);

    hintergrund.appendChild(box);
    document.body.appendChild(hintergrund);

    eingabe.addEventListener("input", function () { renderListe(eingabe.value.trim().toLowerCase()); });
    eingabe.addEventListener("keydown", function (ev) {
      if (ev.key === "ArrowDown") { ev.preventDefault(); fokusSetzen(aktivIdx + 1); }
      else if (ev.key === "ArrowUp") { ev.preventDefault(); fokusSetzen(aktivIdx - 1); }
      else if (ev.key === "Enter") {
        ev.preventDefault();
        if (eintraege[aktivIdx]) eintraege[aktivIdx].click();
      } else if (ev.key === "Escape") {
        ev.preventDefault();
        ev.stopPropagation();
        schliessen();
      }
    });

    renderListe("");
    if (eingabe.focus) eingabe.focus();
  }

  function schliessen() {
    if (!offen) return;
    offen = false;
    if (hintergrund && hintergrund.parentNode) hintergrund.parentNode.removeChild(hintergrund);
    hintergrund = null;
    eintraege = [];
  }

  Object.defineProperty(window, "paletteOffen", {
    get: function () { return offen; }, configurable: true
  });
  window.paletteOeffnen = function () { if (offen) schliessen(); else oeffnen(); };
  window.paletteSchliessen = schliessen;

  document.addEventListener("keydown", function (ev) {
    if ((ev.ctrlKey || ev.metaKey) && (ev.key === "k" || ev.key === "K")) {
      ev.preventDefault();
      if (offen) schliessen(); else oeffnen();
    }
  });

  function init() {
    var trigger = document.getElementById("palette-trigger");
    if (trigger) trigger.addEventListener("click", function () { oeffnen(); });
    if (window.App && typeof window.App === "object") {
      window.App.paletteOeffnen = window.paletteOeffnen;
      window.App.paletteSchliessen = schliessen;
    }
    window.addEventListener("norm-geladen", function () {
      if (window.App) window.App.paletteOeffnen = window.paletteOeffnen;
    });
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
