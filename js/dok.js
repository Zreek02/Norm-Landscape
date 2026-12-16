(function () {
  "use strict";

  /* === Norm lesen (Dokument-Ansicht): Fachbuch pro Norm === */

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function liste(titel, items, klasse) {
    if (!items || !items.length) return null;
    var abschnitt = el("div", "dok-block " + (klasse || ""));
    abschnitt.appendChild(el("h4", "dok-block-titel", titel));
    var ul = el("ul", "dok-liste");
    items.forEach(function (t) { ul.appendChild(el("li", null, t)); });
    abschnitt.appendChild(ul);
    return abschnitt;
  }

  App.renderDok = function () {
    var box = document.getElementById("dok-container");
    if (!box) return;
    box.innerHTML = "";
    var norm = App.aktiveNorm;
    if (!norm) return;

    var kopf = el("header", "dok-kopf");
    kopf.style.setProperty("--norm-farbe", norm.farbe);
    kopf.appendChild(el("p", "dok-kicker", norm.fassung));
    kopf.appendChild(el("h2", "dok-titel", norm.name));
    kopf.appendChild(el("p", "dok-einleitung", norm.einleitung));

    var werkzeuge = el("div", "dok-werkzeuge");
    var karteBtn = el("button", "ctrl-btn");
    karteBtn.type = "button";
    karteBtn.textContent = "In der Gebäude-Karte ansehen";
    karteBtn.addEventListener("click", function () { App.ansichtWechseln("karte"); });
    var netzBtn = el("button", "ctrl-btn");
    netzBtn.type = "button";
    netzBtn.textContent = "Verbindungen im Norm-Netz";
    netzBtn.addEventListener("click", function () { App.ansichtWechseln("netz"); });
    werkzeuge.appendChild(karteBtn);
    werkzeuge.appendChild(netzBtn);
    var druckBtn = el("button", "ctrl-btn");
    druckBtn.type = "button";
    druckBtn.textContent = "Drucken / PDF";
    druckBtn.addEventListener("click", function () { window.print(); });
    werkzeuge.appendChild(druckBtn);
    var alleAuf = el("button", "ctrl-btn dok-alle-oeffnen");
    alleAuf.type = "button";
    alleAuf.textContent = "Alle Kapitel \u00f6ffnen";
    alleAuf.title = "Alle Kapitel-Accordions oeffnen (weniger Klicken beim Lesen)";
    alleAuf.addEventListener("click", function () {
      box.querySelectorAll(".dok-kapitel").forEach(function (k) { k.open = true; });
      App.toast("Alle Kapitel ge\u00f6ffnet");
    });
    werkzeuge.appendChild(alleAuf);
    var alleZu = el("button", "ctrl-btn dok-alle-schliessen");
    alleZu.type = "button";
    alleZu.textContent = "Alle schlie\u00dfen";
    alleZu.addEventListener("click", function () {
      box.querySelectorAll(".dok-kapitel").forEach(function (k) { k.open = false; });
    });
    werkzeuge.appendChild(alleZu);
    kopf.appendChild(werkzeuge);
    box.appendChild(kopf);

    var inhalte = el("nav", "dok-inhaltsverzeichnis");
    inhalte.appendChild(el("h3", "dok-iv-titel", "Inhalt"));
    norm.kapitel.forEach(function (k) {
      var a = el("a", "dok-iv-eintrag", k.ref + " " + k.titel);
      a.href = "#" + norm.id + "/" + k.id;
      a.addEventListener("click", function (ev) {
        ev.preventDefault();
        var ziel = box.querySelector('[data-kapitel-id="' + k.id + '"]');
        if (ziel) {
          ziel.open = true;
          ziel.scrollIntoView({ behavior: "auto", block: "start" });
        }
      });
      inhalte.appendChild(a);
    });
    box.appendChild(inhalte);

    norm.kapitel.forEach(function (k) {
      var kap = el("details", "dok-kapitel");
      kap.setAttribute("data-kapitel-id", k.id);
      kap.style.setProperty("--norm-farbe", norm.farbe);

      var kopfZ = el("summary", "dok-kapitel-kopf");
      kopfZ.appendChild(el("span", "dok-ref", k.ref));
      kopfZ.appendChild(el("span", "dok-kapitel-titel", k.titel));
      kopfZ.appendChild(el("span", "dok-zone", k.zone));
      kap.appendChild(kopfZ);

      /* Kernaussage immer sichtbar: scannen ohne Klicken.
         Bei geoeffnetem Kapitel (oder Druck) versteckt sie sich, der Koerper wiederholt sie. */
      var kurz = el("p", "dok-kapitel-kurz", k.kernaussage);
      kap.appendChild(kurz);

      var koerper = el("div", "dok-kapitel-koerper");
      koerper.appendChild(el("p", "dok-kernaussage", k.kernaussage));

      var bl = liste("Was die Norm fordert", k.anforderungen, "dok-anforderungen");
      if (bl) koerper.appendChild(bl);
      bl = liste("So setzt man es um", k.umsetzung, "dok-umsetzung");
      if (bl) koerper.appendChild(bl);
      bl = liste("Nachweise für Audit & Alltag", k.nachweise, "dok-nachweise");
      if (bl) koerper.appendChild(bl);
      bl = liste("Auditfragen", k.auditfragen, "dok-audit");
      if (bl) koerper.appendChild(bl);
      bl = liste("KPIs & Messgrößen", k.kpis, "dok-kpis");
      if (bl) koerper.appendChild(bl);
      bl = liste("Typische Fehler", k.fehler, "dok-fehler");
      if (bl) koerper.appendChild(bl);

      var inKarte = el("button", "ctrl-btn dok-karte-btn");
      inKarte.type = "button";
      inKarte.textContent = "Kapitel in der Karte ansehen";
      inKarte.addEventListener("click", function () {
        App.ansichtWechseln("karte");
        App.selectKapitel(k.id);
      });
      koerper.appendChild(inKarte);
      kap.appendChild(koerper);
      box.appendChild(kap);
    });
  };  /* Kapitel-Fokus fuer Deep-Links und Suchtreffer: Accordion oeffnen + hinscrollen */
  App.dokFokussieren = function (kapitelId) {
    var box = document.getElementById("dok-container");
    if (!box || !box.querySelector) return;
    var ziel = box.querySelector('[data-kapitel-id="' + kapitelId + '"]');
    if (!ziel) return;
    ziel.open = true;
    if (ziel.scrollIntoView) ziel.scrollIntoView({ behavior: "auto", block: "start" });
  };

  /* Vor dem Drucken: alle Kapitel-Accordions oeffnen, damit der Druck komplett ist */
  window.addEventListener("beforeprint", function () {
    var box = document.getElementById("dok-container");
    if (!box || !box.querySelectorAll || box.hidden) return;
    box.querySelectorAll(".dok-kapitel").forEach(function (k) { k.open = true; });
  });
})();
