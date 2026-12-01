import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const css = readFileSync(new URL("../assets/landing.css", import.meta.url), "utf8");
const js = readFileSync(new URL("../assets/landing.js", import.meta.url), "utf8");
const languages = ["en", "de", "es", "fr", "it"];
const optionMatches = [...html.matchAll(/<div class="language-option" role="option" id="([^"]+)" data-language="([^"]+)" aria-selected="(?:true|false)">([^<]+)<\/div>/g)];

function element(properties = {}) {
  const classes = new Set();
  return {
    classList: {
      add(value) { classes.add(value); },
      remove(value) { classes.delete(value); },
      contains(value) { return classes.has(value); }
    },
    id: properties.id ?? "",
    dataset: properties.dataset ?? {},
    textContent: properties.textContent ?? "",
    hidden: properties.hidden ?? false,
    listeners: {},
    attributes: {},
    focusCount: 0,
    addEventListener(name, callback) { this.listeners[name] = callback; },
    setAttribute(name, value) { this.attributes[name] = value; },
    removeAttribute(name) { delete this.attributes[name]; },
    getAttribute(name) { return this.attributes[name]; },
    focus() { this.focusCount++; },
    fire(name, props = {}) {
      const event = { key: "", target: this, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...props };
      this.listeners[name]?.(event);
      return event;
    }
  };
}

function render(saved = null, deny = false, canonical = null, writeBlocked = false) {
  const stored = new Map();
  const navigation = [];
  if (saved !== null) stored.set("football-architect:language", saved);
  if (canonical !== null) stored.set("football-conductor:language", canonical);
  const options = optionMatches.map(match => element({ id: match[1], dataset: { language: match[2] }, textContent: match[3] }));
  const labels = [...html.matchAll(/data-i18n="([^"]+)"/g)].map(match => element({ dataset: { i18n: match[1] } }));
  const trigger = element({ id: "site-language" });
  const menu = element({ id: "language-options", hidden: true });
  const languageValue = element({ id: "language-value" });
  const guide = element({ dataset: { destination: "guide" } });
  const control = element();
  control.contains = target => [control, trigger, menu, ...options].includes(target);
  const byId = {
    "language-control": control, "site-language": trigger, "language-value": languageValue,
    "language-options": menu,
    "page-title": element({ id: "page-title", textContent: "Football Conductor" })
  };
  const document = {
    documentElement: { lang: "en" },
    title: html.match(/<title>([^<]+)<\/title>/)?.[1] ?? "",
    listeners: {},
    getElementById(id) { return byId[id] ?? null; },
    querySelectorAll(query) {
      if (query === "[data-language]") return options;
      if (query === "[data-i18n]") return labels;
      if (query === "[data-destination]") return [guide];
      return [];
    },
    addEventListener(name, callback) { this.listeners[name] = callback; },
    fire(name, payload) { this.listeners[name]?.(payload); }
  };
  const localStorage = {
    getItem(key) { if (deny) throw Error("storage denied"); return stored.get(key) ?? null; },
    setItem(key, value) { if (deny||writeBlocked) throw Error("storage denied"); stored.set(key, value); },
    removeItem(key) { if(deny) throw Error("storage denied"); stored.delete(key); }
  };
  const window = { localStorage, location: { assign(href) { navigation.push(href); } } };
  runInNewContext(js, { document, window }, { timeout: 2000 });
  return { stored, document, trigger, menu, languageValue, options, labels, guide, control, navigation };
}

test("semantic full-page landing and custom five-language listbox", () => {
  assert.equal((html.match(/<h1\b/g) || []).length, 1);
  assert.match(html, /<html lang="en">/);
  assert.deepEqual(optionMatches.map(match => match[2]), languages);
  assert.match(html, /id="site-language" role="combobox"/);
  assert.match(html, /aria-haspopup="listbox"/);
  assert.match(html, /aria-expanded="false" aria-controls="language-options"/);
  assert.match(html, /role="listbox" aria-labelledby="language-label" hidden/);
  assert.doesNotMatch(html, /<select\b/);
  for (const n of ["8", "16", "320"]) assert.match(html, new RegExp('class="number">' + n + '<'));
});

test("first visit defaults to English; saved, invalid and denied preferences behave", () => {
  assert.equal(render().document.documentElement.lang, "en");
  assert.equal(render().languageValue.textContent, "English");
  assert.equal(render("de").languageValue.textContent, "Deutsch");
  assert.equal(render("unsupported").document.documentElement.lang, "en");
  assert.equal(render(null, true).document.documentElement.lang, "en");
});

test("pointer choice updates five languages, selection and persisted preference", () => {
  const r = render();
  for (const [index, language] of languages.entries()) {
    r.trigger.fire("click");
    assert.equal(r.menu.hidden, false);
    assert.equal(r.trigger.getAttribute("aria-expanded"), "true");
    r.options[index].fire("click");
    assert.equal(r.document.documentElement.lang, language);
    assert.equal(r.stored.get("football-conductor:language"), language);
    assert.equal(r.languageValue.textContent, r.options[index].textContent);
    assert.equal(r.menu.hidden, true);
    assert.equal(r.trigger.getAttribute("aria-expanded"), "false");
    assert.ok(r.trigger.focusCount > 0);
    for (const [optionIndex, option] of r.options.entries()) {
      assert.equal(option.getAttribute("aria-selected"), String(optionIndex === index));
    }
    for (const label of r.labels) assert.ok(label.textContent.length > 0);
  }
  const denied = render(null, true);
  denied.trigger.fire("click");
  denied.options[3].fire("click");
  assert.equal(denied.document.documentElement.lang, "fr");
});

test("keyboard arrows, Home, End, Enter, Space and Escape are supported", () => {
  const r = render();
  const down = r.trigger.fire("keydown", { key: "ArrowDown" });
  assert.equal(down.defaultPrevented, true);
  assert.equal(r.menu.hidden, false);
  assert.equal(r.trigger.getAttribute("aria-activedescendant"), "language-de");
  r.trigger.fire("keydown", { key: "End" });
  assert.equal(r.trigger.getAttribute("aria-activedescendant"), "language-it");
  r.trigger.fire("keydown", { key: "Home" });
  assert.equal(r.trigger.getAttribute("aria-activedescendant"), "language-en");
  r.trigger.fire("keydown", { key: "ArrowUp" });
  assert.equal(r.trigger.getAttribute("aria-activedescendant"), "language-it");
  r.trigger.fire("keydown", { key: "Enter" });
  assert.equal(r.document.documentElement.lang, "it");
  assert.equal(r.menu.hidden, true);
  r.trigger.fire("keydown", { key: " " });
  assert.equal(r.menu.hidden, false);
  r.trigger.fire("keydown", { key: "Escape" });
  assert.equal(r.menu.hidden, true);
  assert.equal(r.trigger.getAttribute("aria-activedescendant"), undefined);
});

test("outside pointer press, Tab and Escape dismiss without changing the language", () => {
  const r = render("fr");
  r.trigger.fire("click");
  r.document.fire("pointerdown", { target: element() });
  assert.equal(r.menu.hidden, true);
  assert.equal(r.document.documentElement.lang, "fr");
  r.trigger.fire("click");
  r.trigger.fire("keydown", { key: "Tab" });
  assert.equal(r.menu.hidden, true);
  r.trigger.fire("click");
  r.document.fire("keydown", { key: "Escape" });
  assert.equal(r.menu.hidden, true);
});

test("HOME-ENTRY-01 exposes a native, no-JavaScript Dashboard preview link", () => {
  assert.match(html, /<a class="cta cta-primary" href="\/dashboard" data-i18n="enter">Explore app preview<\/a>/);
  assert.doesNotMatch(html, /data-destination="app"|id="action-status"|action-status-message|status-close/);
  assert.doesNotMatch(js, /unavailableApp|unavailableGuide|toastTimer|statusMessage|showToast/);
  assert.match(css, /a\.cta:focus-visible\{outline:2px solid var\(--focus\);outline-offset:2px\}/);
});

test("HOME-ENTRY-01 renders the preview CTA in all five languages", () => {
  const captions = ["Explore app preview","App-Vorschau öffnen","Explorar vista previa de la app","Explorer l’aperçu de l’app","Esplora l’anteprima dell’app"];
  for (const [index, language] of languages.entries()) {
    const r = render(language);
    assert.equal(r.document.documentElement.lang, language);
    assert.equal(r.labels.find(label => label.dataset.i18n === "enter").textContent, captions[index]);
    assert.deepEqual(r.navigation, []);
  }
});

test("HOME-ENTRY-01 preserves Guide navigation and keyboard language controls", () => {
  const r = render("it");
  r.guide.fire("click");
  assert.deepEqual(r.navigation, ["/guide"]);
  assert.match(js, /button\.dataset\.destination !== "guide"/);
  assert.match(html, /data-destination="guide"/);
});

test("full-width layout, discreet highlights, transparent scrollbar and responsive controls", () => {
  for (const pattern of [
    /scrollbar-gutter:stable/, /scrollbar-color:var\(--scroll-thumb\) transparent/,
    /-webkit-scrollbar-track\{background:transparent\}/,
    /\.wrapper\{width:100%;max-width:none/,
    /\.statistics\{display:grid;width:100%/,
    /\.language-menu\{position:absolute/, /\.language-menu\[hidden\]\{display:none\}/,
    /\.language-option\[aria-selected="true"\]/,
    /focus-visible/, /min-height:44px/, /max-width:600px/,
    /prefers-reduced-motion:reduce/
  ]) assert.match(css, pattern);
  assert.doesNotMatch(css, /overflow-x:\s*hidden/);
});

test("both favicon formats remain valid and explicitly linked", () => {
  assert.match(html, /href="\.\/favicon\.ico"/);
  assert.match(html, /href="\.\/favicon\.svg"/);
  const ico = readFileSync(new URL("../favicon.ico", import.meta.url));
  assert.equal(ico.readUInt16LE(0), 0);
  assert.equal(ico.readUInt16LE(2), 1);
  assert.ok(ico.length > 100);
  assert.match(readFileSync(new URL("../favicon.svg", import.meta.url), "utf8"), /<svg[^>]*viewBox="0 0 64 64"/);
});


test("landing copy has no selectable text, including Safari long-press selection", () => {
  assert.match(css, /body,body \*\{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none\}/);
  assert.match(css, /button:focus-visible/);
  assert.match(css, /a\.cta:focus-visible/);
});

test("HOME-ENTRY-01 removes unused toast logic and retains responsive layout", () => {
  assert.doesNotMatch(html, /action-status|status-close/);
  assert.doesNotMatch(css, /action-status|status-close|toast-enter|toast-exit/);
  assert.doesNotMatch(js, /TOAST_DURATION_MS|TOAST_EXIT_MS|showToast|dismissToast/);
  assert.match(css, /\.cta\{[^}]*text-decoration:none;cursor:pointer/);
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)/);
});

test("HOME-ENTRY-01 does not enable gameplay in the static Dashboard", () => {
  const dashboard = readFileSync(new URL("../dashboard/index.html", import.meta.url), "utf8");
  const app = readFileSync(new URL("../assets/app.js", import.meta.url), "utf8");
  assert.doesNotMatch(dashboard, /class="app-continue"/);
  assert.match(app, /No active career/);
  assert.match(html, /href="\/dashboard"/);
});

test("ENG-ALL-ENGLISH-01 keeps default English and localizes the landmark brand name", () => {
  const page = html.match(/aria-label="Football Conductor home" data-i18n-aria="brandHome"/g) || [];
  assert.equal(page.length, 1);
  const names = {
    en: "Football Conductor home",
    de: "Football Conductor – Startseite",
    es: "Inicio de Football Conductor",
    fr: "Accueil de Football Conductor",
    it: "Home di Football Conductor"
  };
  for (const [lang, name] of Object.entries(names)) {
    assert.match(js, new RegExp('brandHome:"' + name + '"'));
    assert.ok(languages.includes(lang));
  }
  assert.match(js, /querySelectorAll\("\[data-i18n-aria\]"\)/);
  assert.match(js, /node\.setAttribute\("aria-label", copy\[key\]\)/);
});

test("TITLE-FIX-01 preserves the Landing browser title in all five languages at load and on selection", () => {
  assert.match(html, /<h1 id="page-title">Football Conductor<\/h1>/);
  const r = render();
  for (const lang of languages) {
    r.trigger.fire("click");
    r.options.find(option => option.dataset.language === lang).fire("click");
    assert.equal(r.document.documentElement.lang, lang);
    assert.equal(r.document.title, "Football Conductor", "selected " + lang);
    const stored = render(lang);
    assert.equal(stored.document.documentElement.lang, lang);
    assert.equal(stored.document.title, "Football Conductor", "saved " + lang);
  }
});

test("an app shell without the site language menu still gets its keyboard skip link", () => {
  const main = element(), skip = element();
  const inserted = [];
  const document = {
    documentElement: {lang: "it"},
    getElementById: id => id === "main-content" ? main : null,
    createElement: () => skip,
    body: {insertBefore: node => inserted.push(node)},
    querySelectorAll: () => []
  };
  runInNewContext(js, {document});
  assert.deepEqual(inserted, [skip]);
  assert.equal(skip.href, "#main-content");
  assert.equal(skip.textContent, "Vai al contenuto principale");
});


test("language preference moves to the canonical namespace, preserving validated legacy values",()=>{
  const s=render("it");assert.equal(s.document.documentElement.lang,"it");
  assert.equal(s.stored.get("football-conductor:language"),"it");
  assert.equal(s.stored.has("football-architect:language"),false);
  assert.equal(render("it",false,"de").document.documentElement.lang,"de");
  assert.equal(render("it",false,"invalid").document.documentElement.lang,"it");
  const denied=render("it",false,null,true);assert.equal(denied.document.documentElement.lang,"it");
  assert.equal(denied.stored.get("football-architect:language"),"it");
  assert.equal(denied.stored.has("football-conductor:language"),false);
});
