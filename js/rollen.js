(function () {
  "use strict";

  /* === Rollen & RACI: wer macht was wann in den Normen === */

  var RACI_TITEL = {
    R: "Responsible (f\u00fchrt aus)",
    A: "Accountable (verantwortlich)",
    C: "Consulted (wird beigezogen)",
    I: "Informed (wird informiert)"
  };

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  /* -- RACI-Matrix als Tabelle: Aktivitaeten x Rollen -- */
  function renderRaci(box, daten) {
    var wrap = el("section", "rollen-raci");
    wrap.appendChild(el("h3", "rollen-unter-titel", "RACI-Matrix: Wer macht was?"));
    var hinweis = el("p", "rollen-hinweis",
      "Je Zeile genau ein A (verantwortlich), beliebig viele R, C und I. Die Kurzform der Legende: ");
    Object.keys(RACI_TITEL).forEach(function (b, i) {
      if (i) hinweis.appendChild(document.createTextNode(" \u00b7 "));
      var chip = el("span", "raci-legende-chip raci-" + b, b);
      chip.title = RACI_TITEL[b];
      hinweis.appendChild(chip);
    });
    wrap.appendChild(hinweis);

    var scroll = el("div", "rollen-raci-scroll");
    var tabelle = el("table", "rollen-raci-tabelle");
    var kopf = el("thead");
    var kopfZeile = el("tr");
    var ecke = el("th", "rollen-raci-ecke", "Aktivit\u00e4t \\ Rolle");
    kopfZeile.appendChild(ecke);
    daten.rollen.forEach(function (r) {
      var th = el("th", "rollen-raci-kopf", r.name);
      th.title = r.kurz;
      kopfZeile.appendChild(th);
    });
    kopf.appendChild(kopfZeile);
    tabelle.appendChild(kopf);

    var koerper = el("tbody");
    daten.raci.forEach(function (z) {
      var tr = el("tr", "rollen-raci-zeile");
      tr.appendChild(el("th", "rollen-raci-aktivitaet", z.aktivitaet));
      daten.rollen.forEach(function (r) {
        var buchstabe = (z.zuordnung && z.zuordnung[r.id]) || "";
        var td = el("td", "rollen-raci-zelle" + (buchstabe ? " raci-zelle-" + buchstabe : " raci-zelle-leer"));
        if (buchstabe) {
          td.textContent = buchstabe;
          td.title = r.name + ": " + RACI_TITEL[buchstabe];
        } else {
          td.textContent = "\u00b7";
        }
        tr.appendChild(td);
      });
      koerper.appendChild(tr);
    });
    tabelle.appendChild(koerper);
    scroll.appendChild(tabelle);
    wrap.appendChild(scroll);
    box.appendChild(wrap);
  }

  /* -- Rollenkarten mit Pflichten und Norm-Chips -- */
  function renderRollen(box, daten) {
    var wrap = el("section", "rollen-liste");
    wrap.appendChild(el("h3", "rollen-unter-titel", "Rollen im Detail: Pflichten und wo sie stehen"));
    var raster = el("div", "rollen-raster");
    daten.rollen.forEach(function (r) {
      var karte = el("article", "rolle-karte");
      var kopf = el("header", "rolle-kopf");
      kopf.appendChild(el("h4", "rolle-name", r.name));
      kopf.appendChild(el("p", "rolle-kurz", r.kurz));
      karte.appendChild(kopf);

      var pflichten = el("ul", "rolle-pflichten");
      r.pflichten.forEach(function (p) {
        var li = el("li", "rolle-pflicht", p);
        pflichten.appendChild(li);
      });
      karte.appendChild(pflichten);

      var normZeile = el("div", "rolle-normen");
      normZeile.appendChild(el("span", "rolle-normen-titel", "Wo es steht:"));
      Object.keys(r.normRefs || {}).forEach(function (normId) {
        var meta = App.normMeta[normId];
        if (!meta) return;
        var chip = el("button", "rolle-norm-chip");
        chip.type = "button";
        chip.style.setProperty("--norm-farbe", meta.farbe);
        chip.appendChild(el("span", "rolle-norm-chip-name", meta.name.replace("ISO/IEC", "ISO")));
        chip.appendChild(el("span", "rolle-norm-chip-ref", r.normRefs[normId]));
        chip.title = meta.name + " " + r.normRefs[normId] + " \u00f6ffnen";
        chip.addEventListener("click", function () {
          App.showNorm(normId, null, null);
          App.ansichtWechseln("dok");
        });
        normZeile.appendChild(chip);
      });
      karte.appendChild(normZeile);
      raster.appendChild(karte);
    });
    wrap.appendChild(raster);
    box.appendChild(wrap);
  }

  App.renderRollen = function () {
    var box = document.getElementById("rollen-container");
    if (!box) return;
    var daten = App.rollen;
    box.innerHTML = "";
    if (!daten || !daten.rollen || !daten.raci) {
      box.appendChild(el("p", "rollen-fehler", "Rollendaten konnten nicht geladen werden."));
      return;
    }
    var kopf = el("header", "rollen-kopf");
    kopf.appendChild(el("h2", "rollen-titel", daten.titel));
    kopf.appendChild(el("p", "rollen-einleitung", daten.einleitung));
    box.appendChild(kopf);
    renderRaci(box, daten);
    renderRollen(box, daten);
  };
})();
