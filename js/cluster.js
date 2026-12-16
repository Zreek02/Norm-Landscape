(function () {
  "use strict";

  /* Räumliche Cluster-Karte: Kapitel als Punkte um Zonen-Cluster,
     semantischer Zoom (Cluster -> Nummern -> Titel), Canvas-Kamera mit Pan/Zoom. */

  var canvas = null, ctx = null, aktiv = false;
  var kamera = { x: 0, y: 0, f: 1 };
  var zielF = 1, zielX = 0, zielY = 0;
  var raf = null;

  var norm = null, docs = [], zentren = [], adjazenz = {}, knotenZuKapitel = {};
  var ausgewaehlt = null, hover = null, routeAktiv = null;
  var maus = null, ziehen = false, lastMaus = null, bewegt = false;
  var suchFilter = null;

  var GOLD = Math.PI * (3 - Math.sqrt(5));
  var IS_TOUCH = window.matchMedia ? window.matchMedia("(pointer: coarse)").matches : false;
  var vorschauId = null;

  function hash(s) {
    var h = 0;
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return h;
  }

  function aufbereiten(n) {
    norm = n;
    docs = [];
    zentren = [];
    adjazenz = {};
    knotenZuKapitel = {};
    ausgewaehlt = App.aktivesKapitel || null;
    routeAktiv = App.karte.route ? App.findRoute(n, App.karte.route) : null;

    (n.karte.knoten || []).forEach(function (kn) { knotenZuKapitel[kn.id] = kn.kapitelId; });

    var zonen = n.karte.zonen || [];
    var kapitelMap = {};
    n.kapitel.forEach(function (k) { kapitelMap[k.id] = k; });

    zonen.forEach(function (z, zi) {
      var winkel = (zi / Math.max(1, zonen.length)) * Math.PI * 2 - Math.PI / 2 + 0.35;
      var zentrum = { zone: z, cx: Math.cos(winkel) * 300, cy: Math.sin(winkel) * 250, radius: 30 };
      zentren.push(zentrum);

      var kap = n.kapitel.filter(function (k) { return k.zone === z.id; });
      kap.forEach(function (k, i) {
        var h = hash(k.id);
        var r = 34 + 16 * Math.sqrt(i + 1) + (h % 9);
        var a = i * GOLD + ((h % 100) / 100) * 0.6;
        var d = {
          kapitel: k,
          x: zentrum.cx + Math.cos(a) * r,
          y: zentrum.cy + Math.sin(a) * r * 0.82
        };
        docs.push(d);
        zentrum.radius = Math.max(zentrum.radius, r + 42);
      });
    });

    (n.karte.kanten || []).forEach(function (k) {
      var ka = knotenZuKapitel[k.von], kb = knotenZuKapitel[k.zu];
      if (!ka || !kb) return;
      adjazenz[ka] = adjazenz[ka] || [];
      adjazenz[kb] = adjazenz[kb] || [];
      adjazenz[ka].push({ zu: kb, label: k.label });
      adjazenz[kb].push({ zu: ka, label: k.label });
    });
  }

  function bildschirm(wx, wy) {
    return {
      x: (canvas.clientWidth || 800) / 2 + (wx - kamera.x) * kamera.f,
      y: (canvas.clientHeight || 600) / 2 + (wy - kamera.y) * kamera.f
    };
  }
  function welt(sx, sy) {
    return {
      x: kamera.x + (sx - (canvas.clientWidth || 800) / 2) / kamera.f,
      y: kamera.y + (sy - (canvas.clientHeight || 600) / 2) / kamera.f
    };
  }

  function passendesSuchergebnis(d) {
    if (!suchFilter) return true;
    var k = d.kapitel;
    var text = (k.titel + " " + k.kernaussage + " " + (k.kpis || []).join(" ") + " " + (k.auditfragen || []).join(" ")).toLowerCase();
    return text.indexOf(suchFilter) !== -1;
  }

  function istRouteKapitel(id) {
    if (!routeAktiv) return false;
    for (var i = 0; i < (routeAktiv.knoten || []).length; i++) {
      if (knotenZuKapitel[routeAktiv.knoten[i]] === id) return true;
    }
    return false;
  }

  function zeichnen() {
    if (!ctx) return;
    var w = canvas.clientWidth || 800, h = canvas.clientHeight || 600;
    ctx.clearRect(0, 0, w, h);

    /* dezentes Punktraster für das Raumgefühl */
    if (kamera.f > 0.5) {
      ctx.fillStyle = "rgba(148,163,184,0.35)";
      var raster = 120 * kamera.f;
      var start = bildschirm(0, 0);
      for (var gx = start.x % raster; gx < w; gx += raster) {
        for (var gy = start.y % raster; gy < h; gy += raster) {
          ctx.fillRect(gx, gy, 1.5, 1.5);
        }
      }
    }

    var naheKamera = kamera.f > 0.62;

    /* Cluster-Blobs */
    zentren.forEach(function (z) {
      var stil = App.zonenStil(z.zone.name);
      var p = bildschirm(z.cx, z.cy);
      var r = z.radius * kamera.f;
      if (p.x + r < -60 || p.x - r > w + 60 || p.y + r < -60 || p.y - r > h + 60) return;
      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = stil.fuellung;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = stil.farbe;
      ctx.stroke();
      ctx.globalAlpha = 1;

      /* Semantischer Zoom: Zonenname immer, Details erst näher */
      ctx.font = (kamera.f > 1.1 ? "800 13px" : "800 11px") + " system-ui, sans-serif";
      ctx.fillStyle = stil.farbe;
      ctx.textAlign = "center";
      ctx.fillText(z.zone.name.toUpperCase(), p.x, p.y - r - 8);
    });

    /* Kanten nur im Nahbereich oder bei Hover/Auswahl/Route */
    var zeigeKanten = naheKamera || hover || ausgewaehlt || routeAktiv;
    if (zeigeKanten) {
      (norm.karte.kanten || []).forEach(function (k) {
        var ka = knotenZuKapitel[k.von], kb = knotenZuKapitel[k.zu];
        var da = docZu(ka), db = docZu(kb);
        if (!da || !db) return;
        var istRoute = routeAktiv && istRoutePaar(ka, kb);
        var istBezug = (hover && (ka === hover.kapitel.id || kb === hover.kapitel.id)) ||
                       (ausgewaehlt && (ka === ausgewaehlt || kb === ausgewaehlt));
        if (!istRoute && !istBezug && routeAktiv) return;
        var pa = bildschirm(da.x, da.y), pb = bildschirm(db.x, db.y);
        var alpha = (istBezug || istRoute) ? 0.95 : (naheKamera ? 0.3 : 0);
        if (alpha === 0) return;
        ctx.globalAlpha = alpha;
        var typ = App.kantenTyp ? App.kantenTyp(k.label) : { farbe: "#64748b" };
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.quadraticCurveTo((pa.x + pb.x) / 2 + 18, (pa.y + pb.y) / 2 - 14, pb.x, pb.y);
        ctx.strokeStyle = istRoute ? "#1d4ed8" : typ.farbe;
        ctx.lineWidth = istRoute || istBezug ? 3 : 1.6;
        ctx.stroke();
        ctx.globalAlpha = 1;
      });
    }

    /* Dokumente (Kapitel-Punkte) */
    docs.forEach(function (d) {
      var p = bildschirm(d.x, d.y);
      var passt = passendesSuchergebnis(d);
      var istHier = ausgewaehlt === d.kapitel.id;
      var istHover = hover && hover.kapitel.id === d.kapitel.id;
      var inRoute = istRouteKapitel(d.kapitel.id);

      if (!naheKamera && !istHier && !istHover && !inRoute) return;

      ctx.globalAlpha = passt ? 1 : 0.18;
      var stil = App.zonenStil(zonenName(d.kapitel.zone));
      var r = istHier || istHover ? 9 : 6;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = istHover ? "#ea580c" : stil.farbe;
      ctx.fill();
      if (App.vergleichsNorm && App.vergleichsNorm !== norm.id && App.normen[App.vergleichsNorm]) {
        var geteilt = App.normen[App.vergleichsNorm].kapitel.some(function (kk) {
          return kk.ref === d.kapitel.ref;
        });
        ctx.beginPath();
        ctx.arc(p.x, p.y, r + 4, 0, Math.PI * 2);
        ctx.strokeStyle = geteilt ? "#10b981" : "#f59e0b";
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      if (istHier || istHover || inRoute) {
        ctx.lineWidth = 3;
        ctx.strokeStyle = istHier ? "#0f172a" : (inRoute ? "#1d4ed8" : "#ea580c");
        ctx.stroke();
      }

      /* Semantischer Zoom der Beschriftung */
      ctx.textAlign = "left";
      if (kamera.f > 2.6 || istHier || istHover || inRoute ||
          (App.karte.kpis && kamera.f > 1.1 && (d.kapitel.kpis || []).length)) {
        ctx.font = (istHier || istHover ? "800 13px" : "700 12px") + " system-ui, sans-serif";
        ctx.fillStyle = "#0f172a";
        ctx.fillText(d.kapitel.ref, p.x + 12, p.y + 4);
      }
      if (kamera.f > 1.15 || istHier || istHover || inRoute) {
        ctx.font = "12px system-ui, sans-serif";
        ctx.fillStyle = "#334155";
        ctx.fillText(d.kapitel.titel, p.x + 12, p.y + 19);
      }
      if (kamera.f > 2.6 && d.kapitel.kernaussage) {
        ctx.font = "10.5px system-ui, sans-serif";
        ctx.fillStyle = "#64748b";
        var schnipsel = d.kapitel.kernaussage.split(" ").slice(0, 9).join(" ") + "…";
        ctx.fillText(schnipsel, p.x + 12, p.y + 34);
      }
      ctx.globalAlpha = 1;
    });

    /* Hover-Tooltip mit Kantentexten */
    if (hover && adjazenz[hover.kapitel.id]) {
      var tz = bildschirm(hover.x, hover.y);
      var zeilen = [];
      adjazenz[hover.kapitel.id].forEach(function (a) {
        var ziel = docZu(a.zu);
        if (ziel) zeilen.push((ziel.kapitel.ref + " " + ziel.kapitel.titel + " — " + a.label).slice(0, 90));
      });
      if (zeilen.length) {
        ctx.font = "10.5px system-ui, sans-serif";
        var breite = 0;
        zeilen.forEach(function (z) { breite = Math.max(breite, ctx.measureText(z).width); });
        var bx = tz.x + 16, by = tz.y - 12;
        ctx.globalAlpha = 0.96;
        ctx.fillStyle = "#0f172a";
        ctx.fillRect(bx - 6, by - 14, breite + 12, zeilen.length * 14 + 12);
        ctx.fillStyle = "#f8fafc";
        zeilen.forEach(function (z, i) { ctx.fillText(z, bx, by + i * 14); });
        ctx.globalAlpha = 1;
      }
    }
  }

  function zonenName(zoneId) {
    var z = (norm.karte.zonen || []).filter(function (zz) { return zz.id === zoneId; })[0];
    return z ? z.name : "";
  }
  function docZu(kapitelId) {
    for (var i = 0; i < docs.length; i++) {
      if (docs[i].kapitel.id === kapitelId) return docs[i];
    }
    return null;
  }
  function istRoutePaar(ka, kb) {
    if (!routeAktiv) return false;
    var gefunden = false;
    (routeAktiv.paare || []).forEach(function (p) {
      var a = knotenZuKapitel[p[0]], b = knotenZuKapitel[p[1]];
      if ((a === ka && b === kb) || (a === kb && b === ka)) gefunden = true;
    });
    return gefunden;
  }

  function schleife() {
    if (!aktiv) { raf = null; return; }
    kamera.f += (zielF - kamera.f) * 0.18;
    kamera.x += (zielX - kamera.x) * 0.22;
    kamera.y += (zielY - kamera.y) * 0.22;
    zeichnen();
    raf = requestAnimationFrame(schleife);
  }

  function treffer(sx, sy) {
    for (var i = docs.length - 1; i >= 0; i--) {
      var d = docs[i];
      var p = bildschirm(d.x, d.y);
      if (Math.hypot(p.x - sx, p.y - sy) < 14) return d;
    }
    return null;
  }

  function anpassen() {
    if (!docs.length || !canvas) return;
    var minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    docs.forEach(function (d) {
      minX = Math.min(minX, d.x); maxX = Math.max(maxX, d.x);
      minY = Math.min(minY, d.y); maxY = Math.max(maxY, d.y);
    });
    var w = canvas.clientWidth || 800, h = canvas.clientHeight || 600;
    zielX = (minX + maxX) / 2;
    zielY = (minY + maxY) / 2;
    zielF = Math.max(0.3, Math.min(1.6, Math.min(w / (maxX - minX + 260), h / (maxY - minY + 260))));
    kamera.f = zielF * 0.7;
  }

  function groesse() {
    if (!canvas) return;
    var dpr = window.devicePixelRatio || 1;
    var w = canvas.clientWidth || 800, h = canvas.clientHeight || 600;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  App.clusterStart = function () {
    if (!App.aktiveNorm) return;
    canvas = document.getElementById("cluster-canvas");
    if (!canvas) return;
    ctx = canvas.getContext("2d");
    aufbereiten(App.aktiveNorm);
    groesse();
    if (!aktiv) anpassen();
    aktiv = true;
    if (!raf) raf = requestAnimationFrame(schleife);
  };

  App.clusterStop = function () { aktiv = false; };

  App.clusterAktualisieren = function () {
    if (!aktiv) return;
    aufbereiten(App.aktiveNorm);
  };

  function init() {
    var container = document.getElementById("cluster-container");
    if (!container) return;

    container.addEventListener("mousedown", function (ev) {
      ziehen = true; bewegt = false;
      lastMaus = { x: ev.clientX, y: ev.clientY };
    });
    window.addEventListener("mousemove", function (ev) {
      if (!aktiv) return;
      var rect = canvas.getBoundingClientRect();
      maus = { x: ev.clientX - rect.left, y: ev.clientY - rect.top };
      if (ziehen) {
        zielX = kamera.x = kamera.x - (ev.clientX - lastMaus.x) / kamera.f;
        zielY = kamera.y = kamera.y - (ev.clientY - lastMaus.y) / kamera.f;
        if (Math.abs(ev.clientX - lastMaus.x) + Math.abs(ev.clientY - lastMaus.y) > 4) bewegt = true;
        lastMaus = { x: ev.clientX, y: ev.clientY };
      } else {
        hover = treffer(maus.x, maus.y);
      }
    });
    window.addEventListener("mouseup", function (ev) {
      if (!aktiv || !ziehen) { ziehen = false; return; }
      ziehen = false;
      if (!bewegt && maus) {
        var getroffen = treffer(maus.x, maus.y);
        if (getroffen && IS_TOUCH && vorschauId !== getroffen.kapitel.id && App.aktivesKapitel !== getroffen.kapitel.id) {
          vorschauId = getroffen.kapitel.id;
          hover = getroffen;
          if (typeof App.toast === "function") {
            App.toast(getroffen.kapitel.ref + " " + getroffen.kapitel.titel + " \u2013 nochmal tippen f\u00fcr Details");
          }
        } else if (getroffen) {
          vorschauId = null;
          App.selectKapitel(getroffen.kapitel.id);
        }
      }
    });

    container.addEventListener("wheel", function (ev) {
      if (!aktiv) return;
      ev.preventDefault();
      zielF = Math.min(6, Math.max(0.3, zielF * (ev.deltaY < 0 ? 1.12 : 0.89)));
    }, { passive: false });

    container.addEventListener("dblclick", function (ev) {
      if (!aktiv) return;
      zielF = Math.min(6, Math.max(0.3, zielF * (ev.shiftKey ? 1 / 1.6 : 1.6)));
    });

    var touch = null;
    container.addEventListener("touchstart", function (ev) {
      if (ev.touches.length === 1) {
        touch = { modus: "pan", x: ev.touches[0].clientX, y: ev.touches[0].clientY, af: zielF };
      } else if (ev.touches.length === 2) {
        var dx = ev.touches[0].clientX - ev.touches[1].clientX;
        var dy = ev.touches[0].clientY - ev.touches[1].clientY;
        touch = { modus: "pinch", dist: Math.hypot(dx, dy), af: zielF, x: 0, y: 0 };
      }
    }, { passive: true });
    container.addEventListener("touchmove", function (ev) {
      if (!aktiv || !touch) return;
      ev.preventDefault();
      if (touch.modus === "pan" && ev.touches.length === 1) {
        zielX = kamera.x = kamera.x - (ev.touches[0].clientX - touch.x) / kamera.f;
        zielY = kamera.y = kamera.y - (ev.touches[0].clientY - touch.y) / kamera.f;
        touch.x = ev.touches[0].clientX; touch.y = ev.touches[0].clientY;
      } else if (touch.modus === "pinch" && ev.touches.length === 2) {
        var dx = ev.touches[0].clientX - ev.touches[1].clientX;
        var dy = ev.touches[0].clientY - ev.touches[1].clientY;
        var dist = Math.hypot(dx, dy);
        if (dist > 0 && touch.dist > 0) {
          zielF = Math.min(6, Math.max(0.3, touch.af * (dist / touch.dist)));
        }
      }
    }, { passive: false });
    container.addEventListener("touchend", function () { touch = null; }, { passive: true });

    window.addEventListener("resize", function () { if (aktiv) groesse(); });

    window.addEventListener("kapitel-gewaehlt", function (ev) {
      if (!aktiv) return;
      ausgewaehlt = ev.detail.kapitel ? ev.detail.kapitel.id : null;
    });
    window.addEventListener("route-gewaehlt", function () { if (aktiv) aufbereiten(App.aktiveNorm); });
    window.addEventListener("norm-geladen", function () {
      if (aktiv) { aufbereiten(App.aktiveNorm); anpassen(); }
    });
    window.addEventListener("suche-geaendert", function (ev) {
      suchFilter = ev.detail.filter || null;
    });
    window.addEventListener("suche-fokus", function (ev) {
      if (!aktiv || !ev.detail.treffer || !ev.detail.treffer.length) return;
      var top = ev.detail.treffer[0];
      if (top.normId !== App.aktiveNorm.id) return;
      var d = docZu(top.kapitelId);
      if (d) {
        zielX = d.x;
        zielY = d.y;
        zielF = Math.max(zielF, 1.6);
      }
    });
    window.addEventListener("vergleich-geaendert", function () { /* nächster Frame zeichnet neu */ });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
