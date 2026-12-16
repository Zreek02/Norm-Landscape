(function () {
  "use strict";

  App.setHash = setHash;
  App.parseHash = parseHash;

  function setHash(normId, kapitelId, routeId) {
    var parts = [normId];
    if (routeId) parts.push("route", routeId);
    else if (kapitelId) parts.push(kapitelId);
    var neu = "#" + parts.join("/");
    if (location.hash === neu) return;
    var ersetzen = !history.pushState || !location.hash;
    if (ersetzen) history.replaceState(null, "", neu);
    else history.pushState(null, "", neu);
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
})();
