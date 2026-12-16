(function () {
  "use strict";

  /* === Übersicht (Start-Ansicht): Kategorien, Suche als Einstieg, Kacheln === */

  var KATEGORIEN = [
    {
      id: "hs",
      name: "Managementsystem-Normen (Harmonized Structure)",
      beschreibung: "Zertifizierbare HS-Normen mit den Kapiteln 4–10: Kontext, Führung, Planung, Unterstützung, Betrieb, Bewertung, Verbesserung.",
      normen: ["iso9001", "iso14001", "iso45001", "iso27001", "iso22301", "iso27701", "iso55001", "iso42001", "iso37001"]
    },
    {
      id: "katalog",
      name: "Kataloge & Praxiskodizes",
      beschreibung: "Umsetzungshilfen: Maßnahmenkataloge und Kontroll-Empfehlungen, teils mit Zertifizierbarkeit als Kodex.",
      normen: ["iso27002", "iso27017", "iso27018", "iso27004"]
    },
    {
      id: "leitfaden",
      name: "Leitfäden & Methoden",
      beschreibung: "Nicht zertifizierbare Leitlinien: Risikomethodik, Techniken, ICT-Kontinuität, Cybersecurity.",
      normen: ["iso31000", "iso31010", "iso27031", "iso27032", "iso19011", "iso27005", "iso26000", "iso22320"]
    }
  ];

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  App.renderStart = function () {
    var box = document.getElementById("start-container");
    if (!box) return;
    box.innerHTML = "";

    var hero = el("div", "start-hero");
    hero.appendChild(el("h2", "start-titel", "Alle 21 Managementnormen. Verständlich, vergleichbar, verbunden."));
    hero.appendChild(el("p", "start-text",
      "Kapitel und Anforderungen als freie Zusammenfassungen – mit KPIs, Auditfragen, typischen Fehlern und den Verbindungen zwischen den Normen. " +
      "Starte mit der Suche, wähle eine Norm zum Lesen oder vergleiche Kapitel in der Matrix."));
    box.appendChild(hero);

    KATEGORIEN.forEach(function (kat) {
      var abschnitt = el("section", "start-kategorie");
      abschnitt.appendChild(el("h3", "start-kat-titel", kat.name));
      abschnitt.appendChild(el("p", "start-kat-text", kat.beschreibung));
      var raster = el("div", "start-raster");
      kat.normen.forEach(function (id) {
        var meta = App.meta(id);
        if (!meta) return;
        var kachel = el("button", "start-kachel");
        kachel.type = "button";
        kachel.title = meta.kurz || meta.name;
        kachel.style.setProperty("--norm-farbe", meta.farbe);
        var kopf = el("span", "start-kachel-kopf");
        kopf.appendChild(el("strong", "start-kachel-name", meta.name));
        kopf.appendChild(el("span", "start-kachel-fassung", meta.fassung.split("–")[0].trim()));
        kachel.appendChild(kopf);
        kachel.appendChild(el("span", "start-kachel-zahl", meta.kapitel + " Kapitel · " + meta.zonen + " Zonen"));
        kachel.appendChild(el("span", "start-kachel-cta", "Norm lesen →"));
        kachel.addEventListener("click", function () {
          App.showNorm(id, null, null);
          App.ansichtWechseln("dok");
        });
        raster.appendChild(kachel);
      });
      abschnitt.appendChild(raster);
      box.appendChild(abschnitt);
    });
  };
})();
