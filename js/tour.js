(function () {
  "use strict";

  /* === Gefuehrte Tour: Ein Risiko wandert durch die Normen ===
     Story in data/tour.json, Norm-Metadaten aus dem Manifest,
     Kapitel werden per Ref in der jeweiligen Norm gesucht. */

  var SPEICHER = "normen-atlas-tour";
  var schrittIdx = 0;

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function standLesen() {
    try {
      var roh = window.localStorage.getItem(SPEICHER);
      return roh ? JSON.parse(roh) : null;
    } catch (e) { return null; }
  }
  function standSchreiben(idx) {
    try { window.localStorage.setItem(SPEICHER, JSON.stringify({ schritt: idx })); } catch (e) { /* optional */ }
  }

  function kapitelByRef(norm, ref) {
    if (!norm) return null;
    var treffer = norm.kapitel.filter(function (k) { return k.ref === ref; });
    return treffer[0] || null;
  }

  function schrittNorm(step) {
    return App.normMeta[step.normId] || null;
  }

  function schrittKapitel(step) {
    return kapitelByRef(App.getNorm(step.normId), step.kapitelRef);
  }

  /* -- Fortschrittsleiste: ein Punkt je Station, farbig nach Norm -- */
  function renderPfad(box, daten, idx) {
    var pfad = el("ol", "tour-pfad");
    daten.schritte.forEach(function (step, i) {
      var meta = schrittNorm(step) || {};
      var li = el("li", "tour-punkt" + (i === idx ? " is-aktiv" : "") + (i < idx ? " is-fertig" : ""));
      li.style.setProperty("--norm-farbe", meta.farbe || "#4f46e5");
      var punkt = el("button", "tour-punkt-knopf", String(step.nr));
      punkt.type = "button";
      punkt.title = "Station " + step.nr + ": " + step.name + " (" + (meta.name || "") + ")";
      punkt.setAttribute("aria-label", "Zur Station " + step.nr + ": " + step.name);
      punkt.setAttribute("aria-current", i === idx ? "step" : "false");
      punkt.addEventListener("click", function () {
        schrittIdx = i;
        standSchreiben(i);
        App.renderTour();
      });
      li.appendChild(punkt);
      li.appendChild(el("span", "tour-punkt-name", (meta.name || step.normId).replace("ISO/IEC", "ISO")));
      pfad.appendChild(li);
    });
    box.appendChild(pfad);
  }

  function renderStation(box, daten, idx) {
    var step = daten.schritte[idx];
    if (!step) return;
    var meta = schrittNorm(step) || {};

    var station = el("article", "tour-station");
    station.style.setProperty("--norm-farbe", meta.farbe || "#4f46e5");

    var kopf = el("header", "tour-station-kopf");
    kopf.appendChild(el("span", "tour-station-nr", "Station " + step.nr + " von " + daten.schritte.length));
    kopf.appendChild(el("h3", "tour-station-titel", step.name));
    station.appendChild(kopf);

    /* Norm-Chip mit Farbe + Fassung */
    var normZeile = el("div", "tour-station-norm");
    var chip = el("button", "tour-norm-chip");
    chip.type = "button";
    chip.style.setProperty("--norm-farbe", meta.farbe || "#4f46e5");
    chip.appendChild(el("span", "tour-norm-chip-name", meta.name || step.normId));
    chip.appendChild(el("span", "tour-norm-chip-fassung", meta.fassung ? meta.fassung.split("\u2013")[0].trim() : ""));
    chip.title = meta.kurz || (meta.name || "");
    chip.addEventListener("click", function () {
      App.showNorm(step.normId, null, null);
      App.ansichtWechseln("dok");
    });
    normZeile.appendChild(chip);
    station.appendChild(normZeile);

    station.appendChild(el("p", "tour-station-text", step.text));
    station.appendChild(el("p", "tour-merkzeile", step.merkzeile));

    /* Kapitel-Link: nur wenn Norm (lazy) geladen; sonst nachladen */
    var kapZeile = el("p", "tour-station-kapitel");
    var kapBtn = el("button", "ctrl-btn tour-kapitel-btn");
    kapBtn.type = "button";
    kapBtn.textContent = "Kapitel " + step.kapitelRef + " \u00f6ffnen";
    kapBtn.addEventListener("click", function () {
      App.ladeNorm(step.normId).then(function () {
        var kap = schrittKapitel(step);
        App.showNorm(step.normId, kap ? kap.id : null, null);
        App.ansichtWechseln("dok");
      });
    });
    kapZeile.appendChild(kapBtn);
    station.appendChild(kapZeile);

    /* Navigation: Zurueck / Weiter */
    var nav = el("div", "tour-nav");
    var zurueck = el("button", "ctrl-btn tour-nav-zurueck");
    zurueck.type = "button";
    zurueck.textContent = "\u2190 Zur\u00fcck";
    zurueck.disabled = idx === 0;
    zurueck.addEventListener("click", function () {
      if (schrittIdx > 0) { schrittIdx -= 1; standSchreiben(schrittIdx); App.renderTour(); }
    });
    var weiter = el("button", "ctrl-btn tour-nav-weiter");
    weiter.type = "button";
    weiter.textContent = idx >= daten.schritte.length - 1 ? "Tour neu starten" : "Weiter \u2192";
    weiter.addEventListener("click", function () {
      if (idx >= daten.schritte.length - 1) {
        schrittIdx = 0;
        App.toast("Tour neu gestartet \u2013 das Risiko wartet schon.");
      } else {
        schrittIdx += 1;
      }
      standSchreiben(schrittIdx);
      App.renderTour();
    });
    nav.appendChild(zurueck);
    nav.appendChild(weiter);
    station.appendChild(nav);
    box.appendChild(station);
  }

  App.renderTour = function () {
    var box = document.getElementById("tour-container");
    if (!box) return;
    var daten = App.tour;
    box.innerHTML = "";
    if (!daten || !daten.schritte || !daten.schritte.length) {
      box.appendChild(el("p", "tour-fehler", "Tour konnte nicht geladen werden."));
      return;
    }
    if (schrittIdx === 0) {
      var gespeichert = standLesen();
      if (gespeichert && typeof gespeichert.schritt === "number" &&
          gespeichert.schritt > 0 && gespeichert.schritt < daten.schritte.length) {
        schrittIdx = gespeichert.schritt;
      }
    }

    var kopf = el("header", "tour-kopf");
    kopf.appendChild(el("h2", "tour-titel", daten.titel));
    kopf.appendChild(el("p", "tour-einleitung", daten.einleitung));
    kopf.appendChild(el("p", "tour-szenario", daten.szenario));
    box.appendChild(kopf);

    renderPfad(box, daten, schrittIdx);
    renderStation(box, daten, schrittIdx);
  };

  App.tourSchritt = function () { return schrittIdx; };
})();
