(function () {
  "use strict";

  /* === Dokumentenliste: Richtlinien, Checklisten, Pläne & Register je Norm === */

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  var aktiverFilter = "alle";

  App.renderDokumente = function () {
    var box = document.getElementById("dokumente-container");
    if (!box) return;
    var daten = App.dokumente;
    if (!daten) { box.innerHTML = ""; return; }
    box.innerHTML = "";

    var kopf = el("header", "dokumente-kopf");
    kopf.appendChild(el("h2", "dokumente-titel", daten.titel));
    kopf.appendChild(el("p", "dokumente-einleitung", daten.einleitung));
    box.appendChild(kopf);

    /* Typ-Filter */
    var filter = el("div", "dokumente-filter");
    var alles = el("button", "dokumente-filter-btn" + (aktiverFilter === "alle" ? " is-aktiv" : ""));
    alles.type = "button";
    alles.textContent = "Alle (" + daten.dokumente.length + ")";
    alles.addEventListener("click", function () { aktiverFilter = "alle"; App.renderDokumente(); });
    filter.appendChild(alles);
    daten.typen.forEach(function (typ) {
      var zahl = daten.dokumente.filter(function (d) { return d.typ === typ.id; }).length;
      var b = el("button", "dokumente-filter-btn" + (aktiverFilter === typ.id ? " is-aktiv" : ""));
      b.type = "button";
      b.textContent = typ.name + " (" + zahl + ")";
      b.addEventListener("click", function () { aktiverFilter = typ.id; App.renderDokumente(); });
      filter.appendChild(b);
    });
    box.appendChild(filter);

    var raster = el("div", "dokumente-raster");
    daten.dokumente.forEach(function (d) {
      if (aktiverFilter !== "alle" && d.typ !== aktiverFilter) return;
      var typName = (daten.typen.filter(function (t) { return t.id === d.typ; })[0] || {}).name || d.typ;

      var karte = el("article", "dokument-karte");
      var kopfZ = el("header", "dokument-kopf");
      kopfZ.appendChild(el("span", "dokument-typ", typName));
      kopfZ.appendChild(el("h3", "dokument-name", d.name));
      karte.appendChild(kopfZ);

      karte.appendChild(el("p", "dokument-beschreibung", d.beschreibung));

      var inh = el("ul", "dokument-inhalte");
      (d.inhalte || []).forEach(function (i) { inh.appendChild(el("li", null, i)); });
      karte.appendChild(inh);

      /* Norm-Chips: welche Normen spielen hinein */
      var normZeile = el("div", "dokument-normen");
      normZeile.appendChild(el("span", "dokument-normen-titel", "Normen darin:"));
      Object.keys(d.normRefs || {}).forEach(function (normId) {
        var norm = App.normMeta[normId];
        if (!norm) return;
        var chip = el("button", "dokument-chip");
        chip.type = "button";
        chip.style.setProperty("--norm-farbe", norm.farbe);
        chip.title = norm.name + " (" + norm.fassung.split("\u2013")[0].trim() + ")\n" + (norm.kurz || "");
        chip.appendChild(el("span", "dokument-chip-name", norm.name));
        chip.appendChild(el("span", "dokument-chip-ref", d.normRefs[normId]));
        chip.title = norm.name + " – " + d.normRefs[normId];
        chip.addEventListener("click", function () {
          App.showNorm(normId, null, null);
          App.ansichtWechseln("dok");
        });
        normZeile.appendChild(chip);
      });
      karte.appendChild(normZeile);

      /* Vorlage-Download: echte .docx (Richtlinien) bzw. .xlsx (Checklisten, Plaene, Register) */
      var istWord = d.typ === "richtlinie" || d.typ === "verfahren";
      var datei = "vorlagen/" + d.id + (istWord ? ".docx" : ".xlsx");
      var dl = el("a", "dokument-download ctrl-btn");
      dl.href = datei;
      dl.setAttribute("download", d.id + (istWord ? ".docx" : ".xlsx"));
      dl.textContent = "\u2b07 Vorlage " + (istWord ? "als Word (.docx)" : "als Excel (.xlsx)") + " \u2013 mit Kapiteln & L\u00fcckentexten";
      dl.title = "Vorlage mit vorstrukturierter Kapitel-Struktur und [Lueckentext]-Platzhaltern zum Befuellen und Anpassen";
      var dlZeile = el("div", "dokument-download-zeile");
      dlZeile.appendChild(dl);
      karte.appendChild(dlZeile);
      raster.appendChild(karte);
    });
    box.appendChild(raster);
  };
})();
