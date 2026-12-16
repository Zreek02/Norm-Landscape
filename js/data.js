(function () {
  "use strict";

  /* === Daten-Layer: Manifest + kleine Dateien sofort, Norm-JSONs lazy === */

  function holeJSON(url) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error(url + " nicht ladbar (" + r.status + ")");
      return r.json();
    });
  }

  /* Leichte Metadaten je Norm (Name, Fassung, Farbe, Kategorie, Zaehler)
     aus manifest.json - reichen fuer Startseite, Tabs, Chips und Netz. */
  App.normMeta = {};
  var normLaedt = {};

  App.loadManifest = function () {
    return fetch("data/normen/manifest.json").then(function (r) {
      if (!r.ok) throw new Error("manifest.json nicht ladbar (" + r.status + ")");
      return r.json();
    }).then(function (manifest) {
      (manifest.normen || []).forEach(function (m) {
        if (m && m.id) App.normMeta[m.id] = m;
      });

      var proms = [];
      proms.push(fetch("data/bausteine.json").then(function (r) {
        if (!r.ok) throw new Error("bausteine.json nicht ladbar");
        return r.json();
      }).then(function (b) {
        App.bausteine = b;
      }).catch(function (e) {
        console.warn("Grundbausteine uebersprungen:", e);
        App.bausteine = { bausteine: [] };
      }));
      proms.push(fetch("data/dokumente.json").then(function (r) {
        if (!r.ok) throw new Error("dokumente.json nicht ladbar");
        return r.json();
      }).then(function (d) {
        App.dokumente = d;
      }).catch(function (e) {
        console.warn("Dokumente uebersprungen:", e);
        App.dokumente = null;
      }));
      proms.push(fetch("data/aufbau.json").then(function (r) {
        if (!r.ok) throw new Error("aufbau.json nicht ladbar");
        return r.json();
      }).then(function (a) {
        App.aufbau = a;
      }).catch(function (e) {
        console.warn("Aufbau uebersprungen:", e);
        App.aufbau = null;
      }));
      proms.push(fetch("data/lernen.json").then(function (r) {
        if (!r.ok) throw new Error("lernen.json nicht ladbar");
        return r.json();
      }).then(function (l) {
        App.lernen = l;
      }).catch(function (e) {
        console.warn("Lerninhalte uebersprungen:", e);
        App.lernen = null;
      }));
      proms.push(fetch("data/spiel.json").then(function (r) {
        if (!r.ok) throw new Error("spiel.json nicht ladbar");
        return r.json();
      }).then(function (sp) {
        App.spiel = sp;
      }).catch(function (e) {
        console.warn("Spiel uebersprungen:", e);
        App.spiel = null;
      }));
      proms.push(fetch("data/rollen.json").then(function (r) {
        if (!r.ok) throw new Error("rollen.json nicht ladbar");
        return r.json();
      }).then(function (ro) {
        App.rollen = ro;
      }).catch(function (e) {
        console.warn("Rollen uebersprungen:", e);
        App.rollen = null;
      }));
      proms.push(fetch("data/tour.json").then(function (r) {
        if (!r.ok) throw new Error("tour.json nicht ladbar");
        return r.json();
      }).then(function (t) {
        App.tour = t;
      }).catch(function (e) {
        console.warn("Tour uebersprungen:", e);
        App.tour = null;
      }));
      proms.push(fetch("data/normen/verbindungen.json").then(function (r) {
        if (!r.ok) throw new Error("verbindungen.json nicht ladbar");
        return r.json();
      }).then(function (v) {
        App.verbindungen = v;
      }).catch(function (e) {
        console.warn("Verbindungen uebersprungen:", e);
        App.verbindungen = { kanten: [] };
      }));
      return Promise.all(proms);
    });
  };

  /* Lazy-Loading: eine Norm bei Bedarf laden und cachen */
  App.ladeNorm = function (id) {
    if (App.normen[id]) return Promise.resolve(App.normen[id]);
    if (normLaedt[id]) return normLaedt[id];
    if (!App.normMeta[id]) return Promise.reject(new Error("Unbekannte Norm: " + id));
    normLaedt[id] = holeJSON("data/normen/" + id + ".json").then(function (norm) {
      App.normen[norm.id] = norm;
      delete normLaedt[id];
      return norm;
    }).catch(function (e) {
      delete normLaedt[id];
      console.warn("Norm nicht ladbar:", id, e);
      throw e;
    });
    return normLaedt[id];
  };

  App.ladeAlleNormen = function () {
    return Promise.all(Object.keys(App.normMeta).map(function (id) {
      return App.ladeNorm(id).catch(function () { return null; });
    }));
  };

  App.alleNormenGeladen = function () {
    return Object.keys(App.normMeta).every(function (id) { return !!App.normen[id]; });
  };

  /* Callback mit einer (ggf. noch nachzuladenden) Norm ausfuehren */
  App.mitNorm = function (id, cb) {
    if (App.normen[id]) { cb(App.normen[id]); return; }
    if (!App.normMeta[id]) { cb(null); return; }
    App.ladeNorm(id).then(cb, function () {
      App.toast("Norm konnte nicht geladen werden: " + id);
      cb(null);
    });
  };

  /* Callback ausfuehren, sobald alle Normen geladen sind
     (fuer Matrix, Cluster, Suche, Zusammenschau) */
  App.mitAllen = function (cb) {
    if (App.alleNormenGeladen()) { cb(); return; }
    App.toast("Normen werden nachgeladen \u2026");
    App.ladeAlleNormen().then(cb);
  };

  App.getNorm = function (id) { return App.normen[id] || null; };
  App.meta = function (id) { return App.normMeta[id] || null; };

  /* --norm-farbe bewusst NICHT per JS setzen:
     die Theme-Datei entscheidet (style.css = Indigo-Basis, dosis.css = DOSIS-Gruen). */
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
})();
