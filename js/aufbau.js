(function () {
  "use strict";

  /* === Aufbau-Wegweiser: Managementsystem in 8 Schritten aufbauen === */

  var SPEICHER = "normen-atlas-aufbau";

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function leseFortschritt() {
    try {
      var roh = window.localStorage.getItem(SPEICHER);
      return roh ? JSON.parse(roh) : {};
    } catch (e) { return {}; }
  }

  function schreibeFortschritt(stand) {
    try { window.localStorage.setItem(SPEICHER, JSON.stringify(stand)); } catch (e) { /* optional */ }
  }

  function dokumentById(id) {
    if (!App.dokumente) return null;
    var treffer = App.dokumente.dokumente.filter(function (d) { return d.id === id; });
    return treffer[0] || null;
  }

  App.renderAufbau = function () {
    var box = document.getElementById("aufbau-container");
    if (!box) return;
    var daten = App.aufbau;
    if (!daten) { box.innerHTML = ""; return; }
    box.innerHTML = "";

    var kopf = el("header", "aufbau-kopf");
    kopf.appendChild(el("h2", "aufbau-titel", daten.titel));
    kopf.appendChild(el("p", "aufbau-einleitung", daten.einleitung));

    /* Fortschrittsbalken */
    var stand = leseFortschritt();
    var alleAufgaben = 0;
    var erledigt = 0;
    daten.schritte.forEach(function (s) {
      (s.aufgaben || []).forEach(function (a, i) {
        alleAufgaben++;
        if (stand[s.id + "-" + i]) erledigt++;
      });
    });
    var balken = el("div", "aufbau-fortschritt");
    var fuellung = el("div", "aufbau-fortschritt-balken");
    fuellung.style.width = (alleAufgaben ? Math.round(erledigt * 100 / alleAufgaben) : 0) + "%";
    balken.appendChild(fuellung);
    balken.appendChild(el("span", "aufbau-fortschritt-text",
      erledigt + " von " + alleAufgaben + " Aufgaben erledigt (" +
      (alleAufgaben ? Math.round(erledigt * 100 / alleAufgaben) : 0) + " %)"));
    kopf.appendChild(balken);
    box.appendChild(kopf);

    daten.schritte.forEach(function (schritt) {
      var karte = el("article", "aufbau-schritt");
      karte.setAttribute("data-schritt-id", schritt.id);

      var kopfZ = el("header", "aufbau-schritt-kopf");
      kopfZ.appendChild(el("span", "aufbau-nr", String(schritt.nr)));
      var kopfText = el("div", "aufbau-schritt-titel-gruppe");
      kopfText.appendChild(el("h3", "aufbau-schritt-name", schritt.name));
      kopfText.appendChild(el("p", "aufbau-ziel", schritt.ziel));
      kopfZ.appendChild(kopfText);
      karte.appendChild(kopfZ);

      /* Aufgaben als abhakbare Checkliste */
      var liste = el("ul", "aufbau-aufgaben");
      (schritt.aufgaben || []).forEach(function (a, i) {
        var key = schritt.id + "-" + i;
        var li = el("li", "aufbau-aufgabe" + (stand[key] ? " ist-erledigt" : ""));
        var cbWrap = el("label", "aufbau-check");
        var cb = document.createElement("input");
        cb.type = "checkbox";
        cb.checked = !!stand[key];
        cb.setAttribute("aria-label", "Aufgabe abhaken: " + a);
        cb.addEventListener("change", function () {
          var st = leseFortschritt();
          if (cb.checked) st[key] = true;
          else delete st[key];
          schreibeFortschritt(st);
          li.classList.toggle("ist-erledigt", cb.checked);
          App.renderAufbau();
        });
        cbWrap.appendChild(cb);
        cbWrap.appendChild(el("span", "aufbau-aufgabe-text", a));
        li.appendChild(cbWrap);
        liste.appendChild(li);
      });
      karte.appendChild(liste);

      /* Dokumente, die in diesem Schritt entstehen */
      var dokZeile = el("div", "aufbau-dokumente");
      dokZeile.appendChild(el("span", "aufbau-dokumente-titel", "Dokumente, die du hier erstellst:"));
      (schritt.dokumente || []).forEach(function (did) {
        var d = dokumentById(did);
        if (!d) return;
        var chip = el("button", "aufbau-dok-chip");
        chip.type = "button";
        chip.appendChild(el("span", "aufbau-dok-name", d.name));
        chip.title = d.beschreibung;
        chip.addEventListener("click", function () {
          if (App.ansicht !== "dokumente") App.ansichtWechseln("dokumente");
        });
        dokZeile.appendChild(chip);
      });
      karte.appendChild(dokZeile);

      /* Normen, die dieser Schritt erfüllt */
      var normZeile = el("div", "aufbau-normen");
      normZeile.appendChild(el("span", "aufbau-normen-titel", "Damit erfüllst du:"));
      Object.keys(schritt.normRefs || {}).forEach(function (normId) {
        var norm = App.normMeta[normId];
        if (!norm) return;
        var chip = el("button", "aufbau-norm-chip");
        chip.type = "button";
        chip.style.setProperty("--norm-farbe", norm.farbe);
        chip.appendChild(el("span", "aufbau-norm-name", norm.name));
        chip.appendChild(el("span", "aufbau-norm-ref", schritt.normRefs[normId]));
        chip.title = norm.name + " – " + schritt.normRefs[normId] + " öffnen";
        chip.addEventListener("click", function () {
          App.showNorm(normId, null, null);
          App.ansichtWechseln("dok");
        });
        normZeile.appendChild(chip);
      });
      karte.appendChild(normZeile);
      box.appendChild(karte);
    });
  };
})();
