(function () {
  "use strict";

  function h(tag, klass, text) {
    var e = document.createElement(tag);
    if (klass) e.className = klass;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function abschnitt(titel, items) {
    if (!items || !items.length) return null;
    var div = h("div", "detail-abschnitt");
    var titelEl = h("h3", null, titel);
    div.appendChild(titelEl);
    var ul = h("ul");
    items.forEach(function (i) {
      var li = h("li", null, i);
      ul.appendChild(li);
    });
    div.appendChild(ul);
    return div;
  }

  App.renderDetail = function (norm, kapitel, route) {
    var pane = document.getElementById("detail");
    pane.innerHTML = "";
    if (!norm) return;

    if (!kapitel) {
      pane.appendChild(h("p", "detail-hinweis", "Wähle ein Kapitel in der Landkarte oder im Kapitelbaum aus, um Details zu sehen."));
      if (route) renderRoutenPanel(pane, norm, route);
      return;
    }

    var kopf = h("header", "detail-kopf");
    kopf.appendChild(h("p", "detail-ref", kapitel.ref + " · " + norm.name));
    kopf.appendChild(h("h2", "detail-titel", kapitel.titel));
    pane.appendChild(kopf);

    var kern = h("div", "detail-abschnitt");
    kern.appendChild(h("h3", null, "Kernaussage (freie Zusammenfassung)"));
    kern.appendChild(h("p", null, kapitel.kernaussage));
    pane.appendChild(kern);

    var felder = [
      ["Anforderungen (Kurzformeln)", kapitel.anforderungen],
      ["Empfohlene Umsetzung", kapitel.umsetzung],
      ["Nachweise für den Auditor", kapitel.nachweise],
      ["Typische Auditfragen", kapitel.auditfragen],
      ["KPIs (Vorschläge mit Zielwerten)", kapitel.kpis],
      ["Typische Fehler / Nichtkonformitäten", kapitel.fehler]
    ];
    felder.forEach(function (f) {
      var elx = abschnitt(f[0], f[1]);
      if (elx) pane.appendChild(elx);
    });

    pane.appendChild(renderZusammenspiele(norm, kapitel));
    if (route) renderRoutenPanel(pane, norm, route);
  };

  function renderZusammenspiele(norm, kapitel) {
    var div = h("div", "detail-abschnitt");
    div.appendChild(h("h3", null, "Zusammenspiele mit anderen Kapiteln"));
    var knotenId = null;
    (norm.karte.knoten || []).forEach(function (kn) {
      if (kn.kapitelId === kapitel.id) knotenId = kn.id;
    });
    var kanten = norm.karte.kanten || [];
    var knoten = {};
    (norm.karte.knoten || []).forEach(function (kn) { knoten[kn.id] = kn; });
    var kapitelMap = {};
    norm.kapitel.forEach(function (k) { kapitelMap[k.id] = k; });

    var ul = h("ul", "zusammenspiel-liste");
    var n = 0;
    kanten.forEach(function (k) {
      if (k.von !== knotenId && k.zu !== knotenId) return;
      var zielId = k.von === knotenId ? k.zu : k.von;
      var zielKnoten = knoten[zielId];
      var zielKap = zielKnoten ? kapitelMap[zielKnoten.kapitelId] : null;
      if (!zielKap) return;
      var li = h("li");
      li.style.listStyle = "none";
      li.style.display = "inline-block";
      var b = h("button", null, zielKap.ref + " " + zielKap.titel);
      var richtung = k.von === knotenId ? "→ " : "← ";
      b.insertBefore(document.createTextNode(richtung), b.firstChild);
      b.addEventListener("click", function () { App.selectKapitel(zielKap.id); });
      li.appendChild(b);
      if (k.label) li.appendChild(h("span", "vz-label", k.label));
      ul.appendChild(li);
      n++;
    });
    if (!n) {
      var p = h("p", null, "Keine direkten Verbindungen in der Landkarte definiert.");
      div.appendChild(p);
    } else {
      div.appendChild(ul);
    }
    return div;
  }

  function renderRoutenPanel(pane, norm, route) {
    var div = h("div", "detail-abschnitt");
    div.appendChild(h("h3", null, "Route: " + route.name));
    if (route.beschreibung) div.appendChild(h("p", null, route.beschreibung));
    var knoten = {};
    (norm.karte.knoten || []).forEach(function (kn) { knoten[kn.id] = kn; });
    var kapitelMap = {};
    norm.kapitel.forEach(function (k) { kapitelMap[k.id] = k; });
    (route.knoten || []).forEach(function (kid, idx) {
      var kn = knoten[kid];
      var kap = kn ? kapitelMap[kn.kapitelId] : null;
      if (!kap) return;
      var li = h("li", "routen-schritt" + (App.aktivesKapitel === kap.id ? " is-aktiv" : ""));
      var b = h("button", null, (idx + 1) + ". " + kap.ref + " " + kap.titel);
      b.addEventListener("click", function () { App.selectKapitel(kap.id); });
      li.appendChild(b);
      div.appendChild(li);
    });
    pane.appendChild(div);
  }

  window.addEventListener("kapitel-gewaehlt", function (ev) {
    App.renderDetail(ev.detail.norm, ev.detail.kapitel, ev.detail.route);
  });
  window.addEventListener("route-gewaehlt", function (ev) {
    App.renderDetail(App.aktiveNorm,
      App.aktivesKapitel ? App.findKapitel(App.aktiveNorm, App.aktivesKapitel) : null,
      ev.detail.route);
  });
  window.addEventListener("norm-geladen", function (ev) {
    var route = App.karte.route ? App.findRoute(ev.detail.norm, App.karte.route) : null;
    App.renderDetail(ev.detail.norm,
      App.aktivesKapitel ? App.findKapitel(ev.detail.norm, App.aktivesKapitel) : null,
      route);
  });
})();
