(function () {
  "use strict";
  App.renderBausteine = function () {
    var box = document.getElementById("bausteine-container");
    if (!box) return;
    var daten = App.bausteine || { bausteine: [] };
    box.innerHTML = "";

    function el(tag, cls, text) {
      var e = document.createElement(tag);
      if (cls) e.className = cls;
      if (text !== undefined) e.textContent = text;
      return e;
    }
    function liste(items, cls) {
      var ul = el("ul", cls);
      (items || []).forEach(function (t) { ul.appendChild(el("li", null, t)); });
      return ul;
    }

    var kopf = el("div", "bausteine-kopf");
    kopf.appendChild(el("h2", "bausteine-titel", daten.titel || "Grundbausteine"));
    kopf.appendChild(el("p", "bausteine-einleitung", daten.einleitung || ""));
    box.appendChild(kopf);

    var raster = el("div", "bausteine-raster");
    box.appendChild(raster);

    (daten.bausteine || []).forEach(function (b) {
      var karte = el("article", "baustein-karte");
      karte.style.setProperty("--baustein-farbe", b.farbe || "#4f46e5");

      var kopfB = el("header", "baustein-kopf");
      kopfB.appendChild(el("h3", "baustein-name", b.name));
      if (b.hlsRefs) kopfB.appendChild(el("p", "baustein-refs", "Harmonized Structure: " + b.hlsRefs));
      karte.appendChild(kopfB);

      karte.appendChild(el("p", "baustein-kurz", b.kurz));

      var tun = el("section", "baustein-abschnitt");
      tun.appendChild(el("h4", null, "Was zu tun ist"));
      tun.appendChild(liste(b.wasTun, "baustein-tun"));
      karte.appendChild(tun);

      if (b.dokument) {
        var d = el("section", "baustein-abschnitt baustein-dokument");
        d.appendChild(el("h4", null, "Ein gemeinsames Dokument führen"));
        d.appendChild(el("p", "baustein-dokument-name", b.dokument.name));
        if (b.dokument.beschreibung) d.appendChild(el("p", "baustein-dokument-beschreibung", b.dokument.beschreibung));
        d.appendChild(liste(b.dokument.inhalte, "baustein-dokument-inhalte"));
        karte.appendChild(d);
      }

      var normen = el("section", "baustein-abschnitt");
      normen.appendChild(el("h4", null, "Wo es steht"));
      var chips = el("div", "baustein-normen");
      Object.keys(b.normRefs || {}).forEach(function (normId) {
        var norm = App.normMeta[normId];
        if (!norm) return;
        var chip = el("button", "baustein-chip");
        chip.type = "button";
        chip.style.setProperty("--norm-farbe", norm.farbe);
        chip.appendChild(el("span", "baustein-chip-name", norm.name));
        chip.appendChild(el("span", "baustein-chip-ref", b.normRefs[normId]));
        chip.title = norm.name + " – " + b.normRefs[normId] + " öffnen";
        chip.addEventListener("click", function () { App.showNorm(normId, null, null); });
        chips.appendChild(chip);
      });
      normen.appendChild(chips);
      karte.appendChild(normen);

      raster.appendChild(karte);
    });
  };
})();
