"use strict";

/* ESLint-Konfiguration: ES5-kompatibler Code (var, IIFE), Browser-Globals.
   Bewusst kuratiert statt Voll-Recommended, um das Bestehen-Können des
   gewachsenen Vanilla-JS-Codes nicht durch Stil-Flut zu blocken. */

const browser = [
  "window", "document", "location", "history", "navigator", "screen",
  "localStorage", "sessionStorage", "matchMedia", "requestAnimationFrame",
  "cancelAnimationFrame", "getComputedStyle", "devicePixelRatio",
  "CustomEvent", "Event", "HTMLElement", "SVGElement", "Element", "Node",
  "FileReader", "Blob", "URL", "URLSearchParams", "AbortController", "fetch",
  "performance", "innerWidth", "innerHeight", "alert", "Set", "Map", "Promise",
  "App", "setTimeout", "clearTimeout", "setInterval", "clearInterval", "console"
];

module.exports = [
  {
    files: ["js/**/*.js"],
    languageOptions: {
      ecmaVersion: 2021,
      sourceType: "script",
      globals: Object.fromEntries(browser.map((g) => [g, "readonly"]))
    },
    rules: {
      "no-undef": "error",
      "no-unused-vars": ["warn", { args: "none", caughtErrors: "none" }],
      "no-redeclare": "warn",
      "no-dupe-keys": "error",
      "no-dupe-args": "error",
      "no-duplicate-case": "error",
      "no-unreachable": "warn",
      "no-constant-condition": "warn",
      "no-fallthrough": "error",
      "no-self-assign": "error",
      "no-shadow-restricted-names": "error",
      "valid-typeof": "error",
      "dot-notation": "off",
      "no-empty": ["warn", { allowEmptyCatch: true }]
    }
  },
  {
    files: ["tests/**/*.js", "tools/**/*.js"],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: "script",
      globals: Object.fromEntries([
        ...browser,
        "require", "module", "process", "global", "__dirname", "test", "describe", "it",
        "before", "after", "assert"
      ].map((g) => [g, "readonly"]))
    },
    rules: {
      "no-undef": "error",
      "no-unused-vars": ["warn", { args: "none" }],
      "no-dupe-keys": "error"
    }
  }
];
