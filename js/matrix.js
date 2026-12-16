(function () {
  "use strict";

  /* === Vergleichs-Matrix: HS-Kapitel je Norm nebeneinander === */

  var SPALTEN = ["iso9001", "iso14001", "iso45001", "iso27001", "iso22301", "iso27701"];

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

    var normen = SPALTEN.map(function (id) { return App.getNorm(id); }).filter(Boolean);

    box.appendChild(el("h2", "matrix-titel", "Vergleichs-Matrix: HS-Kapitel 4–10"));
    box.appendChild(el("p", "matrix-text",
      "Jede Zeile ist ein Kapitel der Harmonized Structure. Die Zellen zeigen die Kapitel der zertifizierbaren HS-Normen – gleiche Klauseln, unterschiedliche Fachlichkeit. " +
      "Ein Klick öffnet das Kapitel in der Dokument-Ansicht."));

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
    var refCache = {};
    normen.forEach(function (n) {
      var map = {};
      n.kapitel.forEach(function (k) { map[k.ref] = k; });
      refCache[n.id] = map;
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
