"use strict";

/* Unit-Tests (node:test) – laufen mit: npm test bzw. node --test tests/unit.js
   Getestet: tools/validate.js gegen echte Daten und gezielt kaputte Fixtures. */

const test = require("node:test");
const assert = require("node:assert/strict");
const { pruefeNorm, pruefeAlles } = require("../tools/validate.js");

function normFixture() {
  return {
    id: "testnorm",
    name: "TEST 1",
    fassung: "2026",
    farbe: "#123456",
    einleitung: "Test",
    kapitel: [
      {
        id: "k1", ref: "4.1", titel: "A", zone: "L",
        kernaussage: "x", anforderungen: ["a"], umsetzung: ["a"],
        nachweise: ["a"], auditfragen: ["a"], kpis: ["a"], fehler: ["a"]
      },
      {
        id: "k2", ref: "5.1", titel: "B", zone: "L",
        kernaussage: "x", anforderungen: ["a"], umsetzung: ["a"],
        nachweise: ["a"], auditfragen: ["a"], kpis: ["a"], fehler: ["a"]
      },
      {
        id: "k3", ref: "6.1", titel: "C", zone: "P",
        kernaussage: "x", anforderungen: ["a"], umsetzung: ["a"],
        nachweise: ["a"], auditfragen: ["a"], kpis: ["a"], fehler: ["a"]
      }
    ],
    karte: {
      zonen: [{ id: "L", name: "Leitung", farbe: "#111111", fuellung: "#eeeeee", rect: [0, 0, 10, 10] },
              { id: "P", name: "Planung", farbe: "#222222", fuellung: "#eeeeee", rect: [0, 20, 10, 10] }],
      knoten: [{ id: "a", kapitelId: "k1", zone: "L" }, { id: "b", kapitelId: "k2", zone: "L" }, { id: "c", kapitelId: "k3", zone: "P" }],
      kanten: [{ von: "a", zu: "b", label: "l1" }],
      routen: [{ id: "r1", name: "R", beschreibung: "d", knoten: ["a", "b", "c"], paare: [["a", "b"]] }]
    }
  };
}

test("echte Daten im Repo sind valide", () => {
  const fehler = pruefeAlles();
  assert.deepEqual(fehler, [], "Validierungsfehler: " + fehler.join("; "));
});

test("korrekte Norm-Datei erzeugt keine Fehler", () => {
  const fehler = [];
  pruefeNorm(normFixture(), fehler, "test.json");
  assert.deepEqual(fehler, []);
});

test("doppelte Kapitel-ID wird erkannt", () => {
  const n = normFixture();
  n.kapitel[1].id = "k1";
  const fehler = [];
  pruefeNorm(n, fehler, "test.json");
  assert.ok(fehler.some((f) => f.includes("doppelte Kapitel-ID")), fehler.join("; "));
});

test("Knoten-Verweis auf unbekanntes Kapitel wird erkannt", () => {
  const n = normFixture();
  n.karte.knoten[0].kapitelId = "gibts-nicht";
  const fehler = [];
  pruefeNorm(n, fehler, "test.json");
  assert.ok(fehler.some((f) => f.includes("unbekanntes Kapitel")), fehler.join("; "));
});

test("Knoten in unbekannter Zone wird erkannt", () => {
  const n = normFixture();
  n.karte.knoten[0].zone = "X";
  const fehler = [];
  pruefeNorm(n, fehler, "test.json");
  assert.ok(fehler.some((f) => f.includes("unbekannte Zone")), fehler.join("; "));
});

test("Kante mit unbekanntem Zielknoten wird erkannt", () => {
  const n = normFixture();
  n.karte.kanten[0].zu = "gibts-nicht";
  const fehler = [];
  pruefeNorm(n, fehler, "test.json");
  assert.ok(fehler.some((f) => f.includes(".zu unbekannt")), fehler.join("; "));
});

test("Route mit unbekanntem Knoten wird erkannt", () => {
  const n = normFixture();
  n.karte.routen[0].knoten.push("gibts-nicht");
  const fehler = [];
  pruefeNorm(n, fehler, "test.json");
  assert.ok(fehler.some((f) => f.includes("Route")), fehler.join("; "));
});

test("leeres Pflicht-Array wird erkannt", () => {
  const n = normFixture();
  n.kapitel[0].kpis = [];
  const fehler = [];
  pruefeNorm(n, fehler, "test.json");
  assert.ok(fehler.some((f) => f.includes("leeres Array: kpis")), fehler.join("; "));
});

test("ungueltige Akzentfarbe wird erkannt", () => {
  const n = normFixture();
  n.farbe = "rot";
  const fehler = [];
  pruefeNorm(n, fehler, "test.json");
  assert.ok(fehler.some((f) => f.includes("farbe kein Hex-Format")), fehler.join("; "));
});

test("fehlerhafte Zone (rect) wird erkannt", () => {
  const n = normFixture();
  n.karte.zonen[0].rect = [0, 0];
  const fehler = [];
  pruefeNorm(n, fehler, "test.json");
  assert.ok(fehler.some((f) => f.includes("rect")), fehler.join("; "));
});
