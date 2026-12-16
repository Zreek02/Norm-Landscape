(function () {
  "use strict";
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
      proms.push(fetch("data/normen/verbindungen.json").then(function (r) {
        if (!r.ok) throw new Error("verbindungen.json nicht ladbar");
        return r.json();
      }).then(function (v) {
        App.verbindungen = v;
      }).catch(function (e) {
        console.warn("Verbindungen übersprungen:", e);
        App.verbindungen = { kanten: [] };
      }));
      return Promise.all(proms);
    });
  };

  App.getNorm = function (id) { return App.normen[id] || null; };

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
