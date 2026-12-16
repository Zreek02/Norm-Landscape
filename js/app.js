(function () {
  "use strict";
  App.showNorm = function (normId, kapitelId, routeId) {
    var ziel = normId;
    if (!App.normMeta[normId]) {
      var erste = Object.keys(App.normMeta)[0];
      if (!erste) return;
      ziel = erste;
    }
    /* Lazy-Loading: Norm ggf. erst nachladen, dann anzeigen */
    App.mitNorm(ziel, function (norm) {
      if (norm) showNormGeladen(norm, kapitelId, routeId);
    });
  };

  function showNormGeladen(norm, kapitelId, routeId) {
    App.aktiveNorm = norm;
    App.karte.route = routeId || null;
    App.kpisAn(App.karte.kpis);

    var jahr = norm.fassung.split("–")[0].trim();
    document.getElementById("norm-einleitung").textContent = norm.name + " (" + jahr + ") · Normen-Atlas";
    document.title = "Normen-Atlas – " + norm.name;

    renderTabs(norm.id);
    renderRouten(norm);
    renderEbenen(norm);
    renderBaum(norm);
    App.sitzungSpeichern();

    App.selectKapitel(kapitelId || null);
    if (App.ansicht === "dok") App.renderDok();
    window.dispatchEvent(new CustomEvent("norm-geladen", { detail: { norm: norm } }));
  }

  App.selectKapitel = function (kapitelId) {
    App.aktivesKapitel = kapitelId || null;
    var norm = App.aktiveNorm;
    var kapitel = kapitelId ? App.findKapitel(norm, kapitelId) : null;
    var zustandAnzeigen = function () {
      window.dispatchEvent(new CustomEvent("kapitel-gewaehlt", {
        detail: { norm: norm, kapitel: kapitel, route: App.karte.route }
      }));
      renderBaum(norm);
      App.setHash(norm.id, kapitelId, App.karte.route);
    };
    /* View Transitions API: sanfter Kapitelwechsel, aeltere Browser springen direkt um */
    if (document.startViewTransition) document.startViewTransition(zustandAnzeigen);
    else zustandAnzeigen();
    if (kapitel && window.innerWidth && window.innerWidth < 700) {
      var pane = document.getElementById("detail");
      if (pane && pane.scrollIntoView) {
        var reduziert = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        try { pane.scrollIntoView({ behavior: reduziert ? "auto" : "smooth", block: "nearest" }); }
        catch (e) { pane.scrollIntoView(); }
      }
    }
  };

  App.selectRoute = function (routeId) {
    App.karte.route = routeId;
    var norm = App.aktiveNorm;
    renderRouten(norm);
    window.dispatchEvent(new CustomEvent("route-gewaehlt", {
      detail: { norm: norm, route: routeId ? App.findRoute(norm, routeId) : null }
    }));
    App.setHash(norm.id, App.aktivesKapitel, routeId);
    App.toast(routeId ? "Route gew\u00e4hlt: " + App.findRoute(norm, routeId).name : "Route verlassen");
  };

  App.ansichtWechseln = function (ansicht) {
    App.ansicht = ansicht;
    App.sitzungSpeichern();
    document.body.dataset.ansicht = ansicht;
    /* Standalone-Modus: In der Spiel-Ansicht existiert nur das Browsergame */
    var nurSpiel = ansicht === "spiel";
    if (nurSpiel) document.body.classList.add("nur-spiel");
    else document.body.classList.remove("nur-spiel");
    document.getElementById("karte-container").hidden = ansicht !== "karte";
    document.getElementById("karten-legende").hidden = ansicht !== "karte";
    document.getElementById("map-steuerung").hidden = ansicht !== "karte";
    document.getElementById("start-container").hidden = ansicht !== "start";
    document.getElementById("dok-container").hidden = ansicht !== "dok";
    document.getElementById("matrix-container").hidden = ansicht !== "matrix";
    var dokListe = document.getElementById("dokumente-container");
    if (dokListe) dokListe.hidden = ansicht !== "dokumente";
    var aufbauBox = document.getElementById("aufbau-container");
    if (aufbauBox) aufbauBox.hidden = ansicht !== "aufbau";
    var lernenBox = document.getElementById("lernen-container");
    if (lernenBox) lernenBox.hidden = ansicht !== "lernen";
    var tourBox = document.getElementById("tour-container");
    if (tourBox) tourBox.hidden = ansicht !== "tour";
    var rollenBox = document.getElementById("rollen-container");
    if (rollenBox) rollenBox.hidden = ansicht !== "rollen";
    var spielBox = document.getElementById("spiel-container");
    if (spielBox) spielBox.hidden = ansicht !== "spiel";
    var legendeKasten = document.getElementById("karten-legende-details");
    if (legendeKasten) legendeKasten.hidden = ansicht !== "karte";
    var vergleich = document.getElementById("vergleich-select");
    if (vergleich) vergleich.hidden = ansicht !== "karte";
    var kpiBtn = document.getElementById("kpi-btn");
    if (kpiBtn) kpiBtn.hidden = ansicht !== "karte";
    document.getElementById("cluster-container").hidden = ansicht !== "cluster";
    document.getElementById("netz-container").hidden = ansicht !== "netz";
    document.getElementById("bausteine-container").hidden = ansicht !== "bausteine";
    document.getElementById("baum-container").hidden = ansicht !== "baum";
    document.getElementById("schnitt-container").hidden = ansicht !== "schnitt";
    if (ansicht === "start") App.renderStart();
    if (ansicht === "dok") App.renderDok();
    /* datenintensive Ansichten: erst alle Normen (lazy) nachladen, dann rendern */
    if (ansicht === "matrix") App.mitAllen(function () { if (App.ansicht === "matrix") App.renderMatrix(); });
    if (ansicht === "dokumente") App.renderDokumente();
    if (ansicht === "aufbau") App.renderAufbau();
    if (ansicht === "lernen") App.renderLernen();
    if (ansicht === "tour") App.renderTour();
    if (ansicht === "rollen") App.renderRollen();
    if (ansicht === "spiel") App.renderSpiel();
    if (ansicht === "schnitt") App.mitAllen(function () { if (App.ansicht === "schnitt") App.renderSchnitt(); });
    var tabs = document.querySelectorAll(".ansicht-tab");
    for (var i = 0; i < tabs.length; i++) {
      var aktiv = tabs[i].getAttribute("data-ansicht") === ansicht;
      tabs[i].classList.toggle("is-aktiv", aktiv);
      tabs[i].setAttribute("aria-pressed", aktiv ? "true" : "false");
    }
    if (ansicht === "netz") App.renderNetz();
    if (ansicht === "bausteine") App.renderBausteine();
    if (ansicht === "cluster") App.mitAllen(function () { if (App.ansicht === "cluster") App.clusterStart(); });
    else App.clusterStop();
  };

  App.vergleichsNorm = null;
  App.vergleichSetzen = function (normId) {
    App.vergleichsNorm = normId || null;
    if (normId && !App.normen[normId]) {
      /* Vergleichsnorm lazy nachladen, damit die Karte sie abgleichen kann */
      App.ladeNorm(normId).catch(function () { /* Fehler wurde schon geloggt */ });
    }
    App.sitzungSpeichern();
    window.dispatchEvent(new CustomEvent("vergleich-geaendert", { detail: { normId: App.vergleichsNorm } }));
  };

  App.kpisAn = function (an) {
    App.karte.kpis = !!an;
    App.sitzungSpeichern();
    var btn = document.getElementById("kpi-btn");
    if (btn) btn.setAttribute("aria-pressed", an ? "true" : "false");
    window.dispatchEvent(new CustomEvent("kpis-geaendert", { detail: { an: !!an } }));
  };

  App.deepLinkKopieren = function () {
    var text = location.href;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        App.toast("Deep-Link kopiert: " + (location.hash || "#"));
      }, function () { App.toast("Kopieren nicht möglich"); });
    } else {
      App.toast("Deep-Link: " + text);
    }
  };

  function renderVergleich(aktiveId) {
    var sel = document.getElementById("vergleich-select");
    if (!sel) return;
    sel.innerHTML = "";
    var aus = document.createElement("option");
    aus.value = "";
    aus.textContent = "Vergleich: aus";
    sel.appendChild(aus);
    Object.keys(App.normMeta).forEach(function (id) {
      if (id === aktiveId) return;
      var o = document.createElement("option");
      o.value = id;
      o.textContent = "Vergleich mit " + App.normMeta[id].name;
      sel.appendChild(o);
    });
    sel.value = App.vergleichsNorm && App.vergleichsNorm !== aktiveId ? App.vergleichsNorm : "";
    sel.hidden = Object.keys(App.normMeta).length < 2;
  }

  function renderTabs(aktiveId) {
    var nav = document.getElementById("norm-tabs");
    nav.innerHTML = "";
    renderVergleich(aktiveId);
    /* Normen nach Kategorie gruppieren: erst zertifizierbare HS-Normen,
       dann Kataloge, dann Leitfaden - so findet man Normen ohne Scrollen */
    var GRUPPEN = [
      { kategorie: "hs", titel: "Managementsystem-Normen (HS)" },
      { kategorie: "katalog", titel: "Kataloge & Kodizes" },
      { kategorie: "leitfaden", titel: "Leitfäden & Methoden" }
    ];
    GRUPPEN.forEach(function (g) {
      var ids = Object.keys(App.normMeta).filter(function (id) {
        return App.normMeta[id].kategorie === g.kategorie;
      });
      if (!ids.length) return;
      var kopf = document.createElement("p");
      kopf.className = "norm-gruppe-kopf";
      kopf.dataset.gruppe = g.kategorie;
      kopf.textContent = g.titel + " (" + ids.length + ")";
      nav.appendChild(kopf);
      ids.forEach(function (id) {
        var meta = App.normMeta[id];
        var b = document.createElement("button");
        b.type = "button";
        b.className = "norm-tab" + (id === aktiveId ? " is-aktiv" : "");
        b.textContent = meta.name.replace("ISO/IEC", "ISO");
        b.dataset.normId = id;
        b.dataset.gruppe = g.kategorie;
        b.title = meta.kurz || meta.name;
        b.setAttribute("aria-pressed", id === aktiveId ? "true" : "false");
        b.addEventListener("click", function () {
          App.showNorm(id, null, null);
          App.ansichtWechseln("dok");
        });
        nav.appendChild(b);
      });
    });
  }

  /* Norm-Filter in der Seitenleiste: versteckt nicht passende Norm-Tabs
     und Gruppen-koepfe, wenn alle ihre Normen versteckt sind */
  function normenFiltern(q) {
    var t = (q || "").trim().toLowerCase()
      .replace(/\u00e4/g, "ae").replace(/\u00f6/g, "oe").replace(/\u00fc/g, "ue").replace(/\u00df/g, "ss");
    var tabs = document.querySelectorAll(".norm-tab");
    var sichtbarJeGruppe = {};
    for (var i = 0; i < tabs.length; i++) {
      var tab = tabs[i];
      var name = (tab.textContent || "").toLowerCase()
        .replace(/\u00e4/g, "ae").replace(/\u00f6/g, "oe").replace(/\u00fc/g, "ue").replace(/\u00df/g, "ss");
      var id = (tab.dataset && tab.dataset.normId) || "";
      var passt = !t || name.indexOf(t) !== -1 || id.indexOf(t) !== -1;
      tab.hidden = !passt;
      if (passt) sichtbarJeGruppe[tab.dataset.gruppe] = true;
    }
    var koepfe = document.querySelectorAll(".norm-gruppe-kopf");
    for (var k = 0; k < koepfe.length; k++) {
      var gruppe = koepfe[k].dataset.gruppe;
      koepfe[k].hidden = !sichtbarJeGruppe[gruppe];
    }
  }
  App.normenFiltern = normenFiltern;

  function renderRouten(norm) {
    var box = document.getElementById("routen-chips");
    box.innerHTML = "";
    var routen = norm.karte.routen || [];
    routen.forEach(function (r) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "routen-chip" + (App.karte.route === r.id ? " is-aktiv" : "");
      b.textContent = r.name;
      b.setAttribute("aria-pressed", App.karte.route === r.id ? "true" : "false");
      b.addEventListener("click", function () {
        App.selectRoute(App.karte.route === r.id ? null : r.id);
      });
      box.appendChild(b);
    });
  }

  function renderEbenen(norm) {
    var box = document.getElementById("ebenen-chips");
    if (!box) return;
    var hatAnnex = norm.kapitel.some(function (k) { return /^A\./.test(String(k.ref || "")); });
    if (!hatAnnex) { box.hidden = true; box.innerHTML = ""; return; }
    box.hidden = false;
    box.innerHTML = "";
    var ebenen = [
      { id: "alles", titel: "Gesamt" },
      { id: "ms", titel: "Managementsystem (HS 4\u201310)" },
      { id: "annex", titel: "Annex A (Ma\u00dfnahmen)" }
    ];
    ebenen.forEach(function (eb) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "ebenen-btn" + (App.karte.ebene === eb.id ? " is-aktiv" : "");
      b.setAttribute("aria-pressed", App.karte.ebene === eb.id ? "true" : "false");
      b.textContent = eb.titel;
      b.addEventListener("click", function () {
        App.karte.ebene = eb.id;
        (box.querySelectorAll(".ebenen-btn") || []).forEach(function (x) {
          x.classList.toggle("is-aktiv", x === b);
          x.setAttribute("aria-pressed", x === b ? "true" : "false");
        });
        window.dispatchEvent(new CustomEvent("ebene-geaendert", { detail: { ebene: eb.id } }));
        App.sitzungSpeichern();
        App.toast("Ebene: " + (eb.id === "alles" ? "Gesamtnetz" : (eb.id === "ms" ? "Managementsystem (HS 4\u201310)" : "Annex A (Ma\u00dfnahmen)")));
      });
      box.appendChild(b);
    });
  }

  function renderBaum(norm) {
    var box = document.getElementById("baum-container");
    box.innerHTML = "";
    if (!norm) return;
    (norm.karte.zonen || []).forEach(function (zone) {
      var kap = norm.kapitel.filter(function (k) { return k.zone === zone.id; });
      if (!kap.length) return;
      var sec = document.createElement("details");
      sec.className = "baum-zone";
      var h = document.createElement("summary");
      h.className = "baum-zone-titel";
      var zst = App.zonenStil(zone.name);
      h.style.background = zst.farbe;
      h.style.color = "#ffffff";
      h.textContent = zone.name;
      sec.appendChild(h);
      var ul = document.createElement("ul");
      ul.className = "baum-liste";
      kap.forEach(function (k) {
        var li = document.createElement("li");
        li.className = "baum-eintrag" + (App.aktivesKapitel === k.id ? " is-aktiv" : "");
        var b = document.createElement("button");
        b.type = "button";
        var ref = document.createElement("span");
        ref.className = "baum-ref";
        ref.textContent = k.ref;
        var titel = document.createElement("span");
        titel.textContent = k.titel;
        b.appendChild(ref);
        b.appendChild(titel);
        b.addEventListener("click", function () {
          App.selectKapitel(k.id);
        });
        li.appendChild(b);
        ul.appendChild(li);
      });
      sec.appendChild(ul);
      sec.open = !App.aktivesKapitel || kap.some(function (k) { return k.id === App.aktivesKapitel; });
      box.appendChild(sec);
    });
  }

  var sucheTimer = null;
  function suche(text) {
    clearTimeout(sucheTimer);
    sucheTimer = setTimeout(function () {
      /* Suche braucht alle Kapitel -> ggf. lazy nachladen */
      App.mitAllen(function () { sucheAusfuehren(text); });
    }, 120);
  }

  function sucheAusfuehren(text) {
    var q = text.trim().toLowerCase();
    var filterEvent = q.length >= 2 ? q : null;
    var box = document.getElementById("suche-treffer");
    box.innerHTML = "";
    window.dispatchEvent(new CustomEvent("suche-geaendert", { detail: { filter: q.length >= 2 ? q : null } }));
    if (q.length < 2) { box.hidden = true; return; }
    var treffer = [];
    Object.keys(App.normMeta).forEach(function (id) {
      var norm = App.normen[id];
      if (!norm) return;
      norm.kapitel.forEach(function (k) {
        var felder = [k.titel, k.kernaussage].concat(k.kpis || [], k.auditfragen || []);
        if (felder.some(function (f) { return f && f.toLowerCase().indexOf(q) !== -1; })) {
          treffer.push({ norm: norm, kapitel: k });
        }
      });
    });
    window.dispatchEvent(new CustomEvent("suche-geaendert", { detail: { filter: filterEvent } }));
    window.dispatchEvent(new CustomEvent("suche-fokus", { detail: {
      treffer: treffer.slice(0, 5).map(function (t) {
        return { normId: t.norm.id, kapitelId: t.kapitel.id, ref: t.kapitel.ref, titel: t.kapitel.titel };
      })
    } }));
    if (!treffer.length) {
      box.hidden = false;
      var p = document.createElement("p");
      p.className = "suche-leer";
      p.textContent = "Keine Treffer.";
      box.appendChild(p);
      return;
    }
    var gruppen = [];
    treffer.forEach(function (t) {
      var g = null;
      for (var i = 0; i < gruppen.length; i++) if (gruppen[i].norm === t.norm) g = gruppen[i];
      if (!g) { g = { norm: t.norm, items: [] }; gruppen.push(g); }
      g.items.push(t.kapitel);
    });
    var gezaehlt = 0;
    gruppen.forEach(function (g) {
      var kopf = document.createElement("div");
      kopf.className = "treffer-gruppe";
      kopf.style.borderLeftColor = g.norm.farbe;
      var kopfText = document.createElement("span");
      kopfText.textContent = g.norm.name;
      var kopfZahl = document.createElement("span");
      kopfZahl.className = "treffer-zaehler";
      kopfZahl.textContent = g.items.length + (g.items.length === 1 ? " Treffer" : " Treffer");
      kopf.appendChild(kopfText);
      kopf.appendChild(kopfZahl);
      box.appendChild(kopf);
      g.items.forEach(function (k) {
        if (gezaehlt++ >= 20) return;
        var t = { norm: g.norm, kapitel: k };
        var b = document.createElement("button");
        b.type = "button";
        b.setAttribute("role", "option");
        var ref = document.createElement("span");
        ref.className = "treffer-ref";
        ref.textContent = t.kapitel.ref;
        b.appendChild(ref);
        b.appendChild(document.createTextNode(t.kapitel.titel));
        b.addEventListener("click", function () {
          box.hidden = true;
          App.showNorm(t.norm.id, t.kapitel.id, null);
          if (App.ansicht !== "dok") App.ansichtWechseln("dok");
          App.dokFokussieren(t.kapitel.id);
      });
        box.appendChild(b);
      });
    });
    box.hidden = false;
  }

  function init() {
    var build = document.getElementById("build-stand");
    if (build) build.textContent = App.VERSION;

    if (typeof navigator !== "undefined" && "serviceWorker" in navigator &&
        (location.protocol === "https:" || location.hostname === "localhost")) {
      navigator.serviceWorker.register("sw.js").catch(function () { /* offline optional */ });
    }

    document.querySelectorAll(".ansicht-tab").forEach(function (tab) {
      tab.addEventListener("click", function () {
        App.ansichtWechseln(tab.getAttribute("data-ansicht"));
      });
    });

    var normFilter = document.getElementById("norm-filter");
    if (normFilter) normFilter.addEventListener("input", function () { normenFiltern(normFilter.value); });

    var suchfeld = document.getElementById("suche");
    suchfeld.addEventListener("input", function () { suche(suchfeld.value); });
    suchfeld.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape") {
        suchfeld.value = "";
        document.getElementById("suche-treffer").hidden = true;
        suchfeld.blur();
      }
    });
    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape") {
        if (document.body.classList.contains("nav-offen")) {
          document.body.classList.remove("nav-offen");
          var ntoggle = document.getElementById("nav-toggle");
          if (ntoggle) { ntoggle.setAttribute("aria-expanded", "false"); ntoggle.focus(); }
          return;
        }
        if (App.aktivesKapitel) {
          App.selectKapitel(null);
          App.toast("Kapitel-Detailansicht geschlossen");
        }
        return;
      }
      if (ev.key === "/" && document.activeElement !== suchfeld) {
        ev.preventDefault();
        suchfeld.focus();
        suchfeld.select();
      }
    });
    suchfeld.addEventListener("blur", function () {
      setTimeout(function () { document.getElementById("suche-treffer").hidden = true; }, 200);
    });

    document.getElementById("kpi-btn").addEventListener("click", function () {
      App.kpisAn(!App.karte.kpis);
      App.toast(App.karte.kpis ? "KPI-Badges eingeblendet" : "KPI-Badges ausgeblendet");
    });

    document.getElementById("vergleich-select").addEventListener("change", function (ev) {
      App.vergleichSetzen(ev.target.value || null);
      if (ev.target.value) App.toast("HLS-Vergleich mit " + (App.meta(ev.target.value) || {}).name +
        ": grün = gemeinsame Klauseln, bernstein = normspezifisch");
    });

    window.addEventListener("ansicht-zurueckgesetzt", function () {
      if (App.aktivesKapitel) App.selectKapitel(null);
      var suchfeld = document.getElementById("suche");
      if (suchfeld && suchfeld.value) { suchfeld.value = ""; suche(""); }
      if (App.vergleichsNorm) App.vergleichSetzen(null);
      if (App.karte.ebene !== "alles" && App.aktiveNorm) {
        App.karte.ebene = "alles";
        renderEbenen(App.aktiveNorm);
        window.dispatchEvent(new CustomEvent("ebene-geaendert", { detail: { ebene: "alles" } }));
      }
      App.toast("Ansicht zurückgesetzt");
    });

    function hashBehandeln() {
      var p = App.parseHash();
      if (!p) return;
      if (!App.normMeta[p.norm]) return;
      if (App.ansicht !== (p.route ? "karte" : "dok")) App.ansichtWechseln(p.route ? "karte" : "dok");
      App.showNorm(p.norm, p.kapitel, p.route);
      if (p.kapitel && p.route) window.dispatchEvent(new CustomEvent("deep-link-fokus", { detail: { kapitelId: p.kapitel } }));
      if (p.kapitel && !p.route) App.dokFokussieren(p.kapitel);
    }
    window.addEventListener("hashchange", hashBehandeln);
    window.addEventListener("popstate", hashBehandeln);

    /* Desktop: Seitenleiste einklappbar (Zustand lokal gespeichert) */
    var navEinklappen = document.getElementById("nav-einklappen");
    function navZustandSetzen(zu) {
      if (zu) document.body.classList.add("nav-zu");
      else document.body.classList.remove("nav-zu");
      try { window.localStorage.setItem("normen-atlas-nav-zu", zu ? "1" : "0"); } catch (e) { /* optional */ }
    }
    if (navEinklappen) {
      navEinklappen.addEventListener("click", function () {
        navZustandSetzen(!document.body.classList.contains("nav-zu"));
      });
    }
    var navWieder = document.getElementById("nav-wieder");
    if (navWieder) {
      navWieder.addEventListener("click", function () { navZustandSetzen(false); });
    }
    try {
      if (window.localStorage.getItem("normen-atlas-nav-zu") === "1") navZustandSetzen(true);
    } catch (e) { /* optional */ }

    var navToggle = document.getElementById("nav-toggle");
    if (navToggle) {
      function navSchliessen() {
        document.body.classList.remove("nav-offen");
        navToggle.setAttribute("aria-expanded", "false");
        navToggle.focus();
      }
      navToggle.addEventListener("click", function () {
        var offen = document.body.classList.toggle("nav-offen");
        navToggle.setAttribute("aria-expanded", offen ? "true" : "false");
        if (offen) {
          var suchfeld = document.getElementById("suche");
          if (suchfeld) suchfeld.focus();
        }
      });
      document.addEventListener("click", function (ev) {
        if (document.body.classList.contains("nav-offen") &&
            ev.target && ev.target.closest && !ev.target.closest(".seiten-nav") &&
            !ev.target.closest("#nav-toggle")) {
          navSchliessen();
        }
      });
    }

    App.toast("Normen werden geladen \u2026");
    App.loadManifest().then(function () {
      var gespeichert = App.sitzungLesen();
      var p = App.parseHash();
      if (p && App.normMeta[p.norm]) {
        App.ansichtWechseln(p.route ? "karte" : "dok");
        App.showNorm(p.norm, p.kapitel, p.route);
        if (p.kapitel && p.route) window.dispatchEvent(new CustomEvent("deep-link-fokus", { detail: { kapitelId: p.kapitel } }));
        if (p.kapitel && !p.route) App.dokFokussieren(p.kapitel);
      } else if (gespeichert && gespeichert.norm && App.normMeta[gespeichert.norm]) {
        if (gespeichert.kpis) App.karte.kpis = true;
        if (gespeichert.ebene) App.karte.ebene = gespeichert.ebene;
        if (gespeichert.vergleich && App.normMeta[gespeichert.vergleich]) App.vergleichsNorm = gespeichert.vergleich;
        if (App.vergleichsNorm && !App.normen[App.vergleichsNorm]) {
          App.ladeNorm(App.vergleichsNorm).catch(function () {});
        }
        App.showNorm(gespeichert.norm, null, null);
        App.ansichtWechseln(gespeichert.ansicht || "start");
      } else {
        var erste = Object.keys(App.normMeta)[0];
        if (erste) App.showNorm(erste, null, null);
        App.ansichtWechseln("start");
      }
    }).catch(function (e) {
      console.error(e);
      App.toast("Normdaten konnten nicht geladen werden (" + e.message + ") \u2013 bitte Seite neu laden");
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

})();
