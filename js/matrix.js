(function () {
  "use strict";

  /* === Vergleichs-Matrix: HS-Kapitel je Norm nebeneinander === */

  /* Alle moeglichen Matrix-Spalten: 6 HS-Normen (exakte Kapitel-Matches)
     und 8 Leitfaden-Normen (thematische Zuordnung, s. THEMATIK) */
  var HS_SPALTEN = ["iso9001", "iso14001", "iso45001", "iso27001", "iso22301", "iso27701",
    "iso55001", "iso42001", "iso37001"];
  var ALLE_SPALTEN = HS_SPALTEN.concat(["iso27002", "iso27004", "iso27005", "iso27017", "iso27018",
    "iso27031", "iso27032", "iso31000", "iso31010", "iso19011", "iso26000", "iso22320"]);

  /* Thematische Zuordnung: HS-Kapitel -> passendes Kapitel einer Leitfaden-Norm */
  var THEMATIK = {
    iso27002: {
      "4.1": "kapitel-4", "4.2": "kapitel-4", "4.3": "kapitel-4", "4.4": "kapitel-4",
      "5.1": "kapitel-5-1", "5.2": "kapitel-5-1", "5.3": "kapitel-5-2",
      "6.1": "kapitel-4", "6.2": "kapitel-5-1", "6.3": "kapitel-5-8",
      "7.2": "kapitel-6-3", "7.3": "kapitel-6-2", "7.4": "kapitel-6-7", "7.5": "kapitel-5-37",
      "8.1": "kapitel-8-19", "9.1": "kapitel-8-16", "9.2": "kapitel-5-35",
      "9.3": "kapitel-5-36", "10.2": "kapitel-5-27", "10.3": "kapitel-5-27"
    },
    iso27004: {
      "6.2": "kapitel-7", "9.1": "kapitel-5-1", "9.2": "kapitel-8",
      "9.3": "kapitel-9", "10.2": "kapitel-10", "10.3": "kapitel-10"
    },
    iso27017: {
      "4.2": "kapitel-4", "5.2": "kapitel-6", "6.1": "kapitel-4",
      "7.5": "kapitel-8", "8.1": "kapitel-12-14", "9.1": "kapitel-16-17"
    },
    iso27018: {
      "4.2": "kapitel-4", "5.2": "kapitel-5-7", "6.1": "kapitel-8-10",
      "8.1": "kapitel-12", "9.1": "kapitel-14-16"
    },
    iso27031: {
      "6.1": "kapitel-6-3", "8.1": "kapitel-7-2", "8.2": "kapitel-7-2",
      "9.1": "kapitel-8"
    },
    iso27032: {
      "4.1": "kapitel-10", "6.1": "kapitel-10", "7.4": "kapitel-11-3",
      "8.1": "kapitel-12", "9.1": "kapitel-13"
    },
    iso31000: {
      "4.1": "kapitel-6-3", "4.2": "kapitel-6-3", "4.3": "kapitel-5-2",
      "6.1": "kapitel-6-4", "9.1": "kapitel-6-6", "10.3": "kapitel-5-6"
    },
    iso31010: {
      "6.1": "kapitel-5", "8.2": "kapitel-b9"
    },
    iso19011: {
      "9.2": "kapitel-5", "9.3": "kapitel-5", "10.2": "kapitel-6-6", "7.2": "kapitel-7"
    },
    iso26000: {
      "4.2": "kapitel-5", "5.1": "kapitel-4", "5.3": "kapitel-4",
      "6.1": "kapitel-6-5", "7.4": "kapitel-6-3", "8.1": "kapitel-6-4"
    },
    iso22320: {
      "5.1": "kapitel-5", "8.1": "kapitel-7", "8.2": "kapitel-7",
      "10.2": "kapitel-8", "6.1": "kapitel-6"
    }
  };
  var SPEICHER_MATRIX = "normen-atlas-matrix";

  function leseSpalten() {
    var auswahl = null;
    try {
      var roh = window.sessionStorage.getItem(SPEICHER_MATRIX);
      if (roh) auswahl = JSON.parse(roh);
    } catch (e) { auswahl = null; }
    if (!auswahl || !auswahl.length) return HS_SPALTEN.slice();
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
        if (!k && THEMATIK[n.id] && THEMATIK[n.id][ref]) {
          var tn = App.getNorm(n.id);
          if (tn) {
            for (var ci = 0; ci < tn.kapitel.length; ci++) {
              if (tn.kapitel[ci].id === THEMATIK[n.id][ref]) { k = tn.kapitel[ci]; break; }
            }
          }
        }
        var zelle = el("td", "matrix-zelle");
        if (k) {
          if (THEMATIK[n.id] && THEMATIK[n.id][ref]) zelle.classList.add("ist-thematisch");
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
