(function () {
  "use strict";

  function h(tag, klass, text) {
    var e = document.createElement(tag);
    if (klass) e.className = klass;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function abschnitt(titel, items, offen) {
    if (!items || !items.length) return null;
    var box = h(offen ? "div" : "details", "detail-abschnitt");
    if (!offen) {
      box.open = false;
      box.appendChild(h("summary", "detail-summary", titel));
    } else {
      box.appendChild(h("h3", null, titel));
    }
    var ul = h("ul");
    items.forEach(function (i) {
      ul.appendChild(h("li", null, i));
    });
    box.appendChild(ul);
    return box;
  }

  function renderBreadcrumb(norm, kapitel) {
    var nav = h("nav", "breadcrumb");
    nav.setAttribute("aria-label", "Breadcrumb");
    var start = h("button", "crumb crumb-link", "Normen-Atlas");
    start.type = "button";
    start.addEventListener("click", function () { App.ansichtWechseln("netz"); });
    nav.appendChild(start);
    var normBtn = h("button", "crumb crumb-link", norm.name);
    normBtn.type = "button";
    normBtn.addEventListener("click", function () { App.showNorm(norm.id, null, null); });
    nav.appendChild(h("span", "crumb-trenner", "\u203a"));
    nav.appendChild(normBtn);
    var zone = (norm.karte.zonen || []).filter(function (z) { return z.id === kapitel.zone; })[0];
    if (zone) {
      nav.appendChild(h("span", "crumb-trenner", "\u203a"));
      nav.appendChild(h("span", "crumb", zone.name));
    }
    nav.appendChild(h("span", "crumb-trenner", "\u203a"));
    nav.appendChild(h("span", "crumb crumb-aktiv", kapitel.ref + " " + kapitel.titel));
    return nav;
  }

  App.renderDetail = function (norm, kapitel, route) {
    var pane = document.getElementById("detail");
    pane.innerHTML = "";
    if (!norm) return;

    if (!kapitel) {
      pane.appendChild(h("p", "detail-hinweis",
        "Tippe auf einen Raum – jeder Raum erzählt, was die Norm dort prüft. " +
        "Auf dem Weg dorthin zeigt Dir eine Route die Zusammenhänge."));
      renderMerkliste(pane);
      if (route) renderRoutenPanel(pane, norm, route);
      return;
    }

    var kopf = h("header", "detail-kopf");
    var tools = h("div", "detail-kopf-tools");
    var merken = h("button", "detail-merk-btn");
    merken.type = "button";
    var gemerkt = App.istGemerkt(norm.id, kapitel.id);
    merken.classList.toggle("is-aktiv", gemerkt);
    merken.setAttribute("aria-pressed", gemerkt ? "true" : "false");
    merken.setAttribute("aria-label", gemerkt ? "Kapitel aus der Merkliste entfernen" : "Kapitel merken");
    merken.innerHTML = "<svg viewBox=\"0 0 24 24\" aria-hidden=\"true\"><path d=\"M6 3h12v18l-6-4.5L6 21z\"/></svg>" + (gemerkt ? "Gemerkt" : "Merken");
    merken.addEventListener("click", function () {
      var jetzt = App.merkenUmschalten(norm.id, kapitel.id);
      App.toast(jetzt ? "Kapitel gemerkt: " + kapitel.ref : "Kapitel aus der Merkliste entfernt");
    });
    tools.appendChild(merken);
    var kopieren = h("button", null, "Link kopieren");
    kopieren.type = "button";
    kopieren.addEventListener("click", function () { App.deepLinkKopieren(); });
    tools.appendChild(kopieren);
    kopf.appendChild(tools);
    kopf.appendChild(renderBreadcrumb(norm, kapitel));
    kopf.appendChild(h("h2", "detail-titel", kapitel.titel));
    pane.appendChild(kopf);

    var inhalt = h("div", "detail-inhalt");

    var kern = h("div", "detail-abschnitt");
    kern.appendChild(h("h3", null, "Kernaussage (freie Zusammenfassung)"));
    kern.appendChild(h("p", null, kapitel.kernaussage));
    inhalt.appendChild(kern);

    inhalt.appendChild(abschnitt("Anforderungen (Kurzformeln)", kapitel.anforderungen, true));
    inhalt.appendChild(renderZusammenspiele(norm, kapitel));

    var weiteres = [
      ["Empfohlene Umsetzung", kapitel.umsetzung],
      ["Nachweise für den Auditor", kapitel.nachweise],
      ["Typische Auditfragen", kapitel.auditfragen],
      ["KPIs (Vorschläge mit Zielwerten)", kapitel.kpis],
      ["Typische Fehler / Nichtkonformitäten", kapitel.fehler]
    ];
    var detailsBox = h("details", "detail-gruppe-weiteres");
    detailsBox.open = false;
    detailsBox.appendChild(h("summary", "detail-summary detail-summary-gross", "Empfehlungen, Nachweise & Co."));
    weiteres.forEach(function (f) {
      var elx = abschnitt(f[0], f[1], true);
      if (elx) detailsBox.appendChild(elx);
    });
    inhalt.appendChild(detailsBox);
    pane.appendChild(inhalt);
    if (route) renderRoutenPanel(pane, norm, route);
    pane.scrollTop = 0;
  };

  function renderMerkliste(pane) {
    var merke = App.merkzettel();
    if (!merke.length) return;
    var box = h("div", "merkliste");
    box.appendChild(h("h3", null, "Gemerkte Kapitel"));
    merke.slice(0, 8).forEach(function (m) {
      var norm = App.getNorm(m.normId);
      if (!norm) return;
      var kap = App.findKapitel(norm, m.kapitelId);
      if (!kap) return;
      var b = h("button");
      b.type = "button";
      b.appendChild(h("span", "merk-ref", kap.ref));
      b.appendChild(h("span", null, kap.titel + " · " + norm.name));
      b.addEventListener("click", function () {
        if (App.aktiveNorm && App.aktiveNorm.id !== norm.id) App.showNorm(norm.id, kap.id, null);
        else App.selectKapitel(kap.id);
      });
      box.appendChild(b);
    });
    pane.appendChild(box);
  }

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
      div.appendChild(h("p", null, "Keine direkten Verbindungen in der Landkarte definiert."));
    } else {
      div.appendChild(ul);
    }
    return div;
  }

  function renderRoutenPanel(pane, norm, route) {
    var div = h("div", "detail-inhalt");
    var kopf = h("header", "detail-kopf");
    kopf.appendChild(h("p", "detail-ref", "Route"));
    kopf.appendChild(h("h2", "detail-titel", route.name));
    div.appendChild(kopf);
    if (route.beschreibung) div.appendChild(h("p", null, route.beschreibung));
    var knoten = {};
    (norm.karte.knoten || []).forEach(function (kn) { knoten[kn.id] = kn; });
    var kapitelMap = {};
    norm.kapitel.forEach(function (k) { kapitelMap[k.id] = k; });
    var ol = h("ol");
    ol.style.listStyle = "none";
    ol.style.padding = "0";
    (route.knoten || []).forEach(function (kid, idx) {
      var kn = knoten[kid];
      var kap = kn ? kapitelMap[kn.kapitelId] : null;
      if (!kap) return;
      var li = h("li", "routen-schritt" + (App.aktivesKapitel === kap.id ? " is-aktiv" : ""));
      var b = h("button", null);
      var nr = h("span", "routen-schritt-nr", String(idx + 1) + ".");
      b.appendChild(nr);
      b.appendChild(document.createTextNode(kap.ref + " " + kap.titel));
      b.addEventListener("click", function () { App.selectKapitel(kap.id); });
      li.appendChild(b);
      ol.appendChild(li);
    });
    div.appendChild(ol);
    pane.appendChild(div);
  }

  window.addEventListener("beforeprint", function () {
    document.querySelectorAll("details").forEach(function (d) {
      d.dataset.vorher = d.open ? "1" : "0";
      d.open = true;
    });
  });
  window.addEventListener("afterprint", function () {
    document.querySelectorAll("details").forEach(function (d) {
      d.open = d.dataset.vorher !== "0";
    });
  });

  window.addEventListener("kapitel-gewaehlt", function (ev) {
    App.renderDetail(ev.detail.norm, ev.detail.kapitel, ev.detail.route);
  });
  window.addEventListener("merkzettel-geaendert", function () {
    App.renderDetail(App.aktiveNorm,
      App.aktivesKapitel ? App.findKapitel(App.aktiveNorm, App.aktivesKapitel) : null,
      App.karte.route ? App.findRoute(App.aktiveNorm, App.karte.route) : null);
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
