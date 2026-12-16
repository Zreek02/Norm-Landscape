(function () {
  "use strict";
  /* === Zusammenschau: Themen, die in mehreren Normen vorkommen === */
  var THEMEN = [
    { id: "kontext", name: "Kontext & interessierte Parteien", refs: /^4\.[123]/,
      beschreibung: "Wer sind wir, wer hat Erwartungen an uns, und wo gilt das Managementsystem?" },
    { id: "fuehrung", name: "Führung & Politik", refs: /^5\./,
      beschreibung: "Verantwortung der obersten Leitung, Politik und Rollen – in jeder Norm das Anchor-Dokument." },
    { id: "risiko", name: "Risikomanagement", refs: /^6\.1/,
      beschreibung: "Umgang mit Risiken und Chancen – je Norm mit eigenem Fokus (Qualität, Umwelt, Sicherheit, Datenschutz)." },
    { id: "ziele", name: "Ziele & Planung", refs: /^6\.2/,
      beschreibung: "Messbare Ziele mit Maßnahmen, Verantwortlichen und Terminen." },
    { id: "menschen", name: "Kompetenz & Bewusstsein", refs: /^7\.[123]/,
      beschreibung: "Wer muss was können und wissen – Schulung, Unterweisung, Verständnis." },
    { id: "kommunikation", name: "Kommunikation", refs: /^7\.4/,
      beschreibung: "Was wird wann mit wem intern und extern kommuniziert?" },
    { id: "dokumentation", name: "Dokumentierte Information", refs: /^7\.5/,
      beschreibung: "Lenzung von Dokumenten: Version, Ablage, Verfügbarkeit, Änderungskontrolle." },
    { id: "betrieb", name: "Betriebliche Steuerung", refs: /^8\.[12]/,
      beschreibung: "Planung und Steuerung der Prozesse inkl. Notfallvorsorge und externer Anbieter." },
    { id: "audit", name: "Interne Audits", refs: /^9\.2/,
      beschreibung: "Auditprogramm, Unparteilichkeit, Ergebnisdokumentation." },
    { id: "bewertung", name: "Managementbewertung", refs: /^9\.3/,
      beschreibung: "Regelmäßige Bewertung des Systems durch die Leitung mit Entscheidungen." },
    { id: "verbesserung", name: "Nichtkonformität & Verbesserung", refs: /^10/,
      beschreibung: "Korrekturmaßnahmen und fortlaufende Verbesserung als Abschluss des PDCA-Zyklus." }
  ];

  App.renderSchnitt = function () {
    var box = document.getElementById("schnitt-container");
    if (!box) return;
    box.innerHTML = "";
    var kopf = document.createElement("header");
    kopf.className = "schnitt-kopf";
    var h2 = document.createElement("h2");
    h2.textContent = "Zusammenschau: Themen über alle Normen hinweg";
    var p = document.createElement("p");
    p.textContent = "Dokumente und Themen, die in jeder Norm vorkommen – hier pro Thema zusammengeführt. Ein Klick öffnet das Kapitel in der Gebäude-Karte der jeweiligen Norm.";
    kopf.appendChild(h2);
    kopf.appendChild(p);
    box.appendChild(kopf);

    THEMEN.forEach(function (thema) {
      var treffer = {};
      Object.keys(App.normen).forEach(function (id) {
        var norm = App.normen[id];
        var kap = norm.kapitel.filter(function (k) { return thema.refs.test(String(k.ref)); });
        if (kap.length) treffer[id] = { norm: norm, kapitel: kap };
      });
      var normIds = Object.keys(treffer);
      if (normIds.length < 2) return;

      var abschnitt = document.createElement("section");
      abschnitt.className = "schnitt-thema";
      var titel = document.createElement("h3");
      titel.textContent = thema.name;
      var zaehler = document.createElement("span");
      zaehler.className = "schnitt-zaehler";
      zaehler.textContent = normIds.length + " Normen · " +
        normIds.reduce(function (summe, nid) { return summe + treffer[nid].kapitel.length; }, 0) + " Kapitel";
      titel.appendChild(zaehler);
      abschnitt.appendChild(titel);
      var beschreibung = document.createElement("p");
      beschreibung.className = "schnitt-beschreibung";
      beschreibung.textContent = thema.beschreibung;
      abschnitt.appendChild(beschreibung);

      normIds.forEach(function (nid) {
        var t = treffer[nid];
        var zeile = document.createElement("div");
        zeile.className = "schnitt-norm-zeile";
        var name = document.createElement("span");
        name.className = "schnitt-norm-name";
        name.style.borderLeftColor = t.norm.farbe;
        name.textContent = t.norm.name;
        zeile.appendChild(name);
        t.kapitel.forEach(function (k) {
          var b = document.createElement("button");
          b.type = "button";
          b.className = "schnitt-kapitel";
          var ref = document.createElement("span");
          ref.className = "schnitt-ref";
          ref.textContent = k.ref;
          b.appendChild(ref);
          b.appendChild(document.createTextNode(k.titel));
          b.addEventListener("click", function () {
            App.showNorm(nid, k.id, null);
            App.ansichtWechseln("karte");
            window.dispatchEvent(new CustomEvent("deep-link-fokus", { detail: { kapitelId: k.id } }));
          });
          zeile.appendChild(b);
        });
        abschnitt.appendChild(zeile);
      });
      box.appendChild(abschnitt);
    });
  };
})();
