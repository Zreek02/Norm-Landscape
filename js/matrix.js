(function () {
  "use strict";

  /* === Vergleichs-Matrix: HS-Kapitel je Norm nebeneinander === */

  /* Alle moeglichen Matrix-Spalten (HS-strukturierte Normen) */
  var ALLE_SPALTEN = ["iso9001", "iso14001", "iso45001", "iso27001", "iso22301", "iso27701"];
  var SPEICHER_MATRIX = "normen-atlas-matrix";

  function leseSpalten() {
    var auswahl = null;
    try {
      var roh = window.sessionStorage.getItem(SPEICHER_MATRIX);
      if (roh) auswahl = JSON.parse(roh);
    } catch (e) { auswahl = null; }
    if (!auswahl || !auswahl.length) return ALLE_SPALTEN.slice();
    return auswahl.filter(function (id) { return ALLE_SPALTEN.indexOf(id) !== -1; });
  }

  function schreibeSpalten(auswahl) {
    try { window.sessionStorage.setItem(SPEICHER_MATRIX, JSON.stringify(auswahl)); } catch (e) { /* optional */ }
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  App.renderMatrix = function () {
    var box = document.getElementById("matrix-container");
    if (!box) return;
    box.innerHTML = "";

    var spalten = leseSpalten();
    var normen = spalten.map(function (id) { return App.getNorm(id); }).filter(Boolean);

    box.appendChild(el("h2", "matrix-titel", "Vergleichs-Matrix: HS-Kapitel 4–10"));
    box.appendChild(el("p", "matrix-text",
      "Jede Zeile ist ein Kapitel der Harmonized Structure. Die Zellen zeigen die Kapitel der zertifizierbaren HS-Normen – gleiche Klauseln, unterschiedliche Fachlichkeit. " +
      "Ein Klick öffnet das Kapitel in der Dokument-Ansicht."));

    /* Spalten-Auswahl */
    var wahl = el("div", "matrix-wahl");
    wahl.appendChild(el("span", "matrix-wahl-titel", "Spalten:"));
    ALLE_SPALTEN.forEach(function (id) {
      var n = App.getNorm(id);
      if (!n) return;
      var label = el("label", "matrix-wahl-eintrag");
      var cb = document.createElement("input");
      cb.type = "checkbox";
      cb.value = id;
      cb.checked = spalten.indexOf(id) !== -1;
      cb.addEventListener("change", function () {
        var neu = leseSpalten();
        if (cb.checked) { if (neu.indexOf(id) === -1) neu.push(id); }
        else neu = neu.filter(function (x) { return x !== id; });
        if (!neu.length) { cb.checked = true; return; } /* mind. eine Spalte */
        schreibeSpalten(neu);
        App.renderMatrix();
      });
      label.appendChild(cb);
      label.appendChild(el("span", null, n.name));
      label.style.setProperty("--norm-farbe", n.farbe);
      wahl.appendChild(label);
    });
    box.appendChild(wahl);

    var tabelle = el("table", "matrix-tabelle");
    var kopf = el("thead");
    var kopfZ = el("tr");
    kopfZ.appendChild(el("th", "matrix-ecke", "Kapitel"));
    normen.forEach(function (n) {
      var th = el("th", "matrix-kopf");
      th.style.setProperty("--norm-farbe", n.farbe);
      th.appendChild(el("span", "matrix-kopf-name", n.name));
      kopfZ.appendChild(th);
    });
    kopf.appendChild(kopfZ);
    tabelle.appendChild(kopf);

    var koerper = el("tbody");
    /* Zeilenstruktur (Bezug: alle HS-Normen unabhaengig von der Spaltenwahl) */
    var refCache = {};
    ALLE_SPALTEN.forEach(function (id) {
      var n = App.getNorm(id);
      if (!n) return;
      var map = {};
      n.kapitel.forEach(function (k) { map[k.ref] = k; });
      refCache[id] = map;
    });

    /* Zeilen aus der ISO 9001 als Bezugsstruktur (vollständige HS 4.1–10.3) */
    var bezug = refCache.iso9001 ? Object.keys(refCache.iso9001) : [];
    bezug.sort(function (a, b) {
      function z(r) { return r.split(".").map(Number); }
      var A = z(a), B = z(b);
      for (var i = 0; i < 3; i++) {
        if ((A[i] || 0) !== (B[i] || 0)) return (A[i] || 0) - (B[i] || 0);
      }
      return 0;
    });

    bezug.forEach(function (ref) {
      var haupt = ref.split(".")[0];
      var zeile = el("tr", "matrix-zeile matrix-h" + haupt);
      var zd = el("th", "matrix-ref");
      zd.appendChild(el("span", "matrix-ref-text", ref));
      zeile.appendChild(zd);

      normen.forEach(function (n) {
        var k = refCache[n.id][ref];
        var zelle = el("td", "matrix-zelle");
        if (k) {
          zelle.classList.add("ist-da");
          var b = el("button", "matrix-link");
          b.type = "button";
          b.style.setProperty("--norm-farbe", n.farbe);
          b.appendChild(el("span", "matrix-zelle-titel", k.titel));
          b.addEventListener("click", function () {
            App.showNorm(n.id, k.id, null);
            App.ansichtWechseln("dok");
          });
          zelle.appendChild(b);
        } else {
          zelle.classList.add("ist-leer");
          zelle.appendChild(el("span", "matrix-leer", "–"));
        }
        zeile.appendChild(zelle);
      });
      koerper.appendChild(zeile);
    });
    tabelle.appendChild(koerper);
    box.appendChild(tabelle);
  };
})();
