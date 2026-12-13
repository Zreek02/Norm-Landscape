(function () {
  "use strict";

  var App = {
    normen: {},
    aktiveNorm: null,
    ansicht: "karte",
    karte: { kpis: false, route: null },
    aktivesKapitel: null
  };
  window.App = App;

  App.loadManifest = function () {
    return fetch("data/normen/manifest.json").then(function (r) {
      if (!r.ok) throw new Error("manifest.json nicht ladbar (" + r.status + ")");
      return r.json();
    }).then(function (manifest) {
      var proms = (manifest.normen || []).map(function (id) {
        return fetch("data/normen/" + id + ".json").then(function (r) {
          if (!r.ok) throw new Error(id + ".json nicht ladbar");
          return r.json();
        }).then(function (norm) {
          App.normen[norm.id] = norm;
        }).catch(function (e) {
          console.warn("Norm übersprungen:", id, e);
        });
      });
      return Promise.all(proms);
    });
  };

  App.getNorm = function (id) { return App.normen[id] || null; };

  App.showNorm = function (normId, kapitelId, routeId) {
    var norm = App.getNorm(normId);
    if (!norm) {
      var erste = Object.keys(App.normen)[0];
      if (!erste) return;
      normId = erste;
      norm = App.normen[erste];
    }
    App.aktiveNorm = norm;
    App.karte.route = routeId || null;
    App.kpisAn(App.karte.kpis);

    var einleitung = document.getElementById("norm-einleitung");
    einleitung.textContent = norm.einleitung;

    renderTabs(normId);
    renderRouten(norm);
    renderBaum(norm);

    if (kapitelId) {
      App.selectKapitel(kapitelId);
    } else {
      App.selectKapitel(null);
    }
    window.dispatchEvent(new CustomEvent("norm-geladen", { detail: { norm: norm } }));
  };

  App.selectKapitel = function (kapitelId) {
    App.aktivesKapitel = kapitelId || null;
    var norm = App.aktiveNorm;
    var kapitel = kapitelId ? findKapitel(norm, kapitelId) : null;
    window.dispatchEvent(new CustomEvent("kapitel-gewaehlt", {
      detail: { norm: norm, kapitel: kapitel, route: App.karte.route }
    }));
    renderBaum(norm);
    setHash(norm.id, kapitelId, App.karte.route);
  };

  App.selectRoute = function (routeId) {
    App.karte.route = routeId;
    var norm = App.aktiveNorm;
    renderRouten(norm);
    window.dispatchEvent(new CustomEvent("route-gewaehlt", { detail: { norm: norm, route: routeId ? findRoute(norm, routeId) : null } }));
    setHash(norm.id, App.aktivesKapitel, routeId);
  };

  App.ansichtWechseln = function (ansicht) {
    App.ansicht = ansicht;
    document.getElementById("karte-container").hidden = ansicht !== "karte";
    document.getElementById("baum-container").hidden = ansicht !== "baum";
    var tabs = document.querySelectorAll(".ansicht-tab");
    for (var i = 0; i < tabs.length; i++) {
      var aktiv = tabs[i].getAttribute("data-ansicht") === ansicht;
      tabs[i].classList.toggle("is-aktiv", aktiv);
      tabs[i].setAttribute("aria-pressed", aktiv ? "true" : "false");
    }
  };

  App.kpisAn = function (an) {
    App.karte.kpis = !!an;
    var btn = document.getElementById("kpi-btn");
    if (btn) btn.setAttribute("aria-pressed", an ? "true" : "false");
    window.dispatchEvent(new CustomEvent("kpis-geaendert", { detail: { an: !!an } }));
  };

  function findKapitel(norm, kapitelId) {
    if (!norm) return null;
    for (var i = 0; i < norm.kapitel.length; i++) {
      if (norm.kapitel[i].id === kapitelId) return norm.kapitel[i];
    }
    return null;
  }

  function findRoute(norm, routeId) {
    if (!norm || !norm.karte.routen) return null;
    for (var i = 0; i < norm.karte.routen.length; i++) {
      if (norm.karte.routen[i].id === routeId) return norm.karte.routen[i];
    }
    return null;
  }
  App.findKapitel = findKapitel;
  App.findRoute = findRoute;

  function setHash(normId, kapitelId, routeId) {
    var parts = [normId];
    if (routeId) parts.push("route", routeId);
    else if (kapitelId) parts.push(kapitelId);
    var neu = "#" + parts.join("/");
    if (location.hash !== neu) {
      App.hashStill = true;
      history.replaceState(null, "", neu);
    }
  }

  function parseHash() {
    var h = location.hash.replace(/^#/, "");
    if (!h) return null;
    var parts = h.split("/");
    if (parts.length >= 3 && parts[1] === "route") {
      return { norm: parts[0], route: parts[2], kapitel: null };
    }
    return { norm: parts[0], kapitel: parts[1] || null, route: null };
  }

  function renderTabs(aktiveId) {
    var nav = document.getElementById("norm-tabs");
    nav.innerHTML = "";
    Object.keys(App.normen).forEach(function (id) {
      var norm = App.normen[id];
      var b = document.createElement("button");
      b.type = "button";
      b.className = "norm-tab" + (id === aktiveId ? " is-aktiv" : "");
      b.textContent = norm.name;
      b.setAttribute("aria-pressed", id === aktiveId ? "true" : "false");
      b.addEventListener("click", function () {
        App.showNorm(id, null, null);
      });
      nav.appendChild(b);
    });
  }

  function renderRouten(norm) {
    var box = document.getElementById("routen-chips");
    box.innerHTML = "";
    (norm.karte.routen || []).forEach(function (r) {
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

  function renderBaum(norm) {
    var box = document.getElementById("baum-container");
    box.innerHTML = "";
    if (!norm) return;
    var zonen = norm.karte.zonen || [];
    zonen.forEach(function (zone) {
      var kap = norm.kapitel.filter(function (k) { return k.zone === zone.id; });
      if (!kap.length) return;
      var sec = document.createElement("section");
      sec.className = "baum-zone";
      var h = document.createElement("h3");
      h.className = "baum-zone-titel";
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
        b.appendChild(ref);
        b.appendChild(document.createTextNode(k.titel));
        b.addEventListener("click", function () {
          App.selectKapitel(k.id);
        });
        li.appendChild(b);
        ul.appendChild(li);
      });
      sec.appendChild(ul);
      box.appendChild(sec);
    });
  }

  function suche(text) {
    var q = text.trim().toLowerCase();
    var box = document.getElementById("suche-treffer");
    box.innerHTML = "";
    if (q.length < 2) { box.hidden = true; return; }
    var treffer = [];
    Object.keys(App.normen).forEach(function (id) {
      var norm = App.normen[id];
      norm.kapitel.forEach(function (k) {
        var felder = [k.titel, k.kernaussage].concat(k.kpis || [], k.auditfragen || []);
        var gefunden = felder.some(function (f) {
          return f && f.toLowerCase().indexOf(q) !== -1;
        });
        if (gefunden) treffer.push({ norm: norm, kapitel: k });
      });
    });
    if (!treffer.length) {
      box.hidden = false;
      var p = document.createElement("p");
      p.style.padding = "0.5rem 0.75rem";
      p.textContent = "Keine Treffer.";
      box.appendChild(p);
      return;
    }
    treffer.slice(0, 15).forEach(function (t) {
      var b = document.createElement("button");
      b.type = "button";
      b.setAttribute("role", "option");
      var ref = document.createElement("span");
      ref.className = "treffer-ref";
      ref.textContent = t.norm.name + " " + t.kapitel.ref;
      b.appendChild(ref);
      b.appendChild(document.createTextNode(t.kapitel.titel));
      b.addEventListener("click", function () {
        box.hidden = true;
        if (App.aktiveNorm && App.aktiveNorm.id !== t.norm.id) {
          App.showNorm(t.norm.id, t.kapitel.id, null);
        } else {
          App.selectKapitel(t.kapitel.id);
        }
      });
      box.appendChild(b);
    });
    box.hidden = false;
  }

  function init() {
    document.querySelectorAll(".ansicht-tab").forEach(function (tab) {
      tab.addEventListener("click", function () {
        App.ansichtWechseln(tab.getAttribute("data-ansicht"));
      });
    });

    var suchfeld = document.getElementById("suche");
    suchfeld.addEventListener("input", function () { suche(suchfeld.value); });
    suchfeld.addEventListener("blur", function () {
      setTimeout(function () { document.getElementById("suche-treffer").hidden = true; }, 200);
    });

    document.getElementById("kpi-btn").addEventListener("click", function () {
      App.kpisAn(!App.karte.kpis);
    });

    window.addEventListener("hashchange", function () {
      if (App.hashStill) { App.hashStill = false; return; }
      var p = parseHash();
      if (p) App.showNorm(p.norm, p.kapitel, p.route);
    });

    App.loadManifest().then(function () {
      var p = parseHash();
      if (p) {
        App.showNorm(p.norm, p.kapitel, p.route);
      } else {
        var erste = Object.keys(App.normen)[0];
        if (erste) App.showNorm(erste, null, null);
      }
    }).catch(function (e) {
      console.error(e);
      alert("Normdaten konnten nicht geladen werden: " + e.message);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
