// Browser checks for packs (weirdmode 0.16.2): the Themes choice and the Holiday pack.
// Starts nothing itself: serve this folder, then run
//   node tools/check-packs.mjs [base-url]          (default http://127.0.0.1:4897/)
// Uses test/features.html, test/catalog.html with the holiday fixture (made by
// tools/make-holiday-fixture.mjs) and the home page. Needs Playwright with Chromium; point
// WEIRDMODE_PLAYWRIGHT at a node_modules folder that has it (WEIRDMODE_CHANNEL=chrome uses the
// system Chrome). Every request to another host is aborted (the title fonts are answered empty).
// Prints PASS/FAIL lines, exits non-zero on any failure.
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
function loadPlaywright() {
  const bases = [];
  if (process.env.WEIRDMODE_PLAYWRIGHT) {
    const p = resolve(process.env.WEIRDMODE_PLAYWRIGHT);
    bases.push(p.endsWith("node_modules") ? join(p, "..", "x.js") : join(p, "x.js"), p);
  }
  bases.push(join(here, "x.js"), join(process.cwd(), "x.js"));
  for (const b of bases) {
    const req = createRequire(b);
    for (const name of ["playwright", "@playwright/test"]) {
      try { return req(name); } catch (e) { /* try the next */ }
    }
  }
  console.error("Playwright not found. Set WEIRDMODE_PLAYWRIGHT to a node_modules folder that has it.");
  process.exit(2);
}
import { pickEngine, launchOptions } from "./engine.mjs";
const chromium = pickEngine(loadPlaywright());

const BASE = (process.argv.slice(2).filter((a) => a.indexOf("--") !== 0)[0] || "http://127.0.0.1:4897/").replace(/\/?$/, "/");
const FEATURES = BASE + "test/features.html", CATALOG = BASE + "test/catalog.html", HOME = BASE + "index.html";
const RE_ORANGE = /^https:\/\/jwildfire\.github\.io\/hexmachine\//;
const FIXTURE = JSON.parse(readFileSync(join(root, "test", "catalog", "catalog-holiday.json"), "utf8"));
const DECEMBER = "2026-12-15T12:00:00";

let failures = 0;
function report(ok, name, detail) {
  if (!ok) failures++;
  console.log((ok ? "PASS " : "FAIL ") + name + (detail ? " (" + detail + ")" : ""));
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const allErrors = [];

// One context and page. opts: ctx, attrs (script tag attributes for features.html), catalogAttrs
// (extra attributes for catalog.html, which then reads the holiday fixture), url, clock, init.
async function open(browser, opts = {}) {
  const ctx = opts.context || await browser.newContext(Object.assign({ viewport: { width: 1100, height: 800 } }, opts.ctx || {}));
  const t = { ctx, requests: [], errors: [], infos: [] };
  if (!opts.context) {
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1[:\/])/, async (r) => {
      const u = r.request().url();
      if (/^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(u)) return r.fulfill({ status: 200, contentType: "text/css", body: "" });
      if (RE_ORANGE.test(u)) {
        const res = await r.fetch({ url: BASE + "test/catalog/" + u.replace(RE_ORANGE, "").replace(/[?#].*$/, "") });
        return r.fulfill({ response: res, headers: Object.assign({}, res.headers(), { "access-control-allow-origin": "*" }) });
      }
      return r.abort();
    });
    await ctx.route(/\/test\/(features|catalog)\.html(\?|$)/, async (route) => {
      const res = await route.fetch();
      let body = await res.text();
      if (/features/.test(route.request().url())) {
        const a = Object.entries(opts.attrs || {}).map(([k, v]) => " " + k + '="' + v + '"').join("");
        body = body.replace("</title>", '</title>\n<script src="../weirdmode.js"' + a + "></script>");
      } else {
        body = body.replace('data-catalog="catalog/catalog-v1.json"', 'data-catalog="catalog/catalog-holiday.json"' + (opts.catalogAttrs || ""));
      }
      await route.fulfill({ response: res, body, headers: Object.assign({}, res.headers(), { "content-type": "text/html" }) });
    });
  }
  const page = await ctx.newPage();
  t.page = page;
  if (opts.clock) await page.clock.setFixedTime(new Date(opts.clock));
  page.on("request", (r) => t.requests.push(r.url()));
  page.on("console", (m) => {
    if (m.type() === "error" && /^Failed to load resource:/.test(m.text())) return;
    if (m.type() === "error") { t.errors.push(m.text()); allErrors.push(m.text()); }
    if (m.type() === "info") t.infos.push(m.text());
  });
  page.on("pageerror", (e) => { t.errors.push(String(e)); allErrors.push(String(e)); });
  await page.goto(opts.url || FEATURES, { waitUntil: "load" });
  await page.waitForFunction(() => window.weirdmode && window.weirdmode.set);
  await sleep(200);
  return t;
}
// What the features page shows now.
const feat = (page) => page.evaluate(() => ({
  pack: weirdmode.pack(), mode: weirdmode.get(), bg: weirdmode.current(),
  title: document.getElementById("t-rotate").getAttribute("data-weirdmode-style"),
  tag: document.getElementById("tag").textContent,
  ticker: Array.prototype.map.call(document.querySelectorAll("#ticker > *"), (n) => n.textContent),
  stored: localStorage.getItem("weirdmode.pack")
}));
const shadow = (page, js) => page.evaluate(new Function("return (function (r) {" + js + "})(document.getElementById('weirdmode-controls').shadowRoot);"));

(async () => {
  const browser = await chromium.launch(launchOptions());
  const t0 = await open(browser, {});
  const H = (await t0.page.evaluate(() => weirdmode.packs)).holiday;
  await t0.ctx.close();

  // k1: All, no data-pack: nothing narrowed, nothing saved.
  {
    const t = await open(browser, { attrs: { "data-rotate": "1" } });
    const p = t.page;
    report(await p.evaluate(() => weirdmode.pack() === null && weirdmode.version === "0.16.2"), "k1 All: pack() is null at load, version 0.16.2");
    await p.evaluate(() => weirdmode.set("weird"));
    await sleep(400);
    const s = await feat(p);
    report(["First line", "Second line", "Third line"].indexOf(s.tag) >= 0 && s.ticker[0] === "First item in the ticker" && s.stored === null,
      "k1 All: the page's own taglines and ticker, no weirdmode.pack key", JSON.stringify({ tag: s.tag, tick: s.ticker[0], stored: s.stored }));
    const bgs = new Set();
    for (let i = 0; i < 6; i++) bgs.add(await p.evaluate(() => weirdmode.next()));
    const picks = await p.evaluate(() => weirdmode.picks);
    report([...bgs].every((id) => picks.indexOf(id) >= 0), "k1 All: backgrounds come from the main cycle", [...bgs].join(" "));
    report(H && H.label === "Holiday" && H.backgrounds.length >= 3 && H.titles.length >= 3 && H.taglines.length >= 3 && H.ticker.length >= 3,
      "k1 weirdmode.packs.holiday lists at least three of each part", H && [H.backgrounds.length, H.titles.length, H.taglines.length, H.ticker.length].join("/"));
    await t.ctx.close();
  }

  // k2: Holiday narrows every part, over many cycles; Normal restores exactly with no request.
  {
    const t = await open(browser, { attrs: { "data-rotate": "1", "data-pack": "holiday" } });
    const p = t.page;
    const before = await p.evaluate(() => ({ tag: document.getElementById("tag").innerHTML, ticker: document.getElementById("ticker").outerHTML, body: document.body.innerHTML }));
    report(await p.evaluate(() => weirdmode.pack() === "holiday" && localStorage.getItem("weirdmode.pack") === null), "k2 data-pack=\"holiday\": pack() is holiday, nothing saved on load");
    await p.evaluate(() => weirdmode.set("weird"));
    await sleep(400);
    const seen = { bg: new Set(), title: new Set(), tag: new Set() };
    let ticker = null, outside = [];
    for (let i = 0; i < 14; i++) {
      await p.evaluate(() => { weirdmode.next(); weirdmode.rotate(); });
      await sleep(120);
      const s = await feat(p);
      seen.bg.add(s.bg); seen.title.add(+s.title); seen.tag.add(s.tag); ticker = s.ticker;
      if (H.backgrounds.indexOf(s.bg) < 0) outside.push("bg " + s.bg);
      if (H.titles.indexOf(+s.title) < 0) outside.push("title " + s.title);
      if (H.taglines.indexOf(s.tag) < 0) outside.push("tag " + s.tag);
    }
    report(outside.length === 0, "k2 Holiday: over 14 cycles only pack backgrounds, title styles and taglines", outside.slice(0, 4).join("; "));
    report(seen.bg.size >= 3 && seen.title.size >= 3 && seen.tag.size >= 3, "k2 Holiday: at least three of each seen",
      [seen.bg.size, seen.title.size, seen.tag.size].join("/"));
    report(JSON.stringify(ticker) === JSON.stringify(H.ticker), "k2 Holiday: the ticker shows the pack's lines", ticker && ticker[0]);
    report(await p.evaluate(() => document.querySelectorAll("#ticker > li").length === weirdmode.packs.holiday.ticker.length),
      "k2 Holiday: ticker lines use the page's own element (li)");
    report(await p.evaluate(() => localStorage.getItem("weirdmode.bg") === null), "k2 Holiday: the background is not saved as the chosen one");
    const n0 = t.requests.length;
    await p.evaluate(() => weirdmode.set("normal"));
    await sleep(1200);
    const after = await p.evaluate(() => ({ tag: document.getElementById("tag").innerHTML, ticker: document.getElementById("ticker").outerHTML, body: document.body.innerHTML }));
    report(after.tag === before.tag && after.ticker === before.ticker, "k2 Normal: tagline and ticker markup restored exactly");
    report(after.body === before.body, "k2 Normal: the whole body restored exactly");
    // Putting the page's own pictures back may touch their files again; nothing else is fetched.
    const own = t.requests.slice(n0).filter((u) => before.body.indexOf(u.replace(BASE + "demo/", "../demo/")) < 0);
    report(own.length === 0, "k2 Normal: no request beyond the page's own pictures put back", own.join(" "));
    // Back to All while Weird: the page's own lines return.
    await p.evaluate(() => weirdmode.set("weird"));
    await sleep(300);
    const ev = await p.evaluate(() => new Promise((res) => {
      document.addEventListener("weirdmode:pack", (e) => res(e.detail.pack), { once: true });
      weirdmode.pack(null);
    }));
    await sleep(300);
    const s = await feat(p);
    report(ev === null && s.pack === null && ["First line", "Second line", "Third line"].indexOf(s.tag) >= 0 && s.ticker[0] === "First item in the ticker" && s.stored === "",
      "k2 pack(null) in Weird: event with pack null, the page's own lines back, All saved", JSON.stringify({ ev, tag: s.tag, stored: s.stored }));
    await t.ctx.close();
  }

  // k3: an unknown name falls back to All with one console.info and no error.
  {
    const t = await open(browser, { attrs: { "data-pack": "spooky" } });
    await t.page.evaluate(() => weirdmode.set("weird"));
    await sleep(300);
    const infos = t.infos.filter((x) => /pack/.test(x));
    report(await t.page.evaluate(() => weirdmode.pack() === null) && infos.length === 1 && t.errors.length === 0,
      "k3 data-pack=\"spooky\": All, one console.info, no error", infos.length + " info, " + t.errors.length + " errors");
    const r = await t.page.evaluate(() => weirdmode.pack("nope"));
    report(r === null && t.infos.filter((x) => /pack/.test(x)).length === 2 && t.errors.length === 0, "k3 pack(\"nope\"): null, one more console.info, no error");
    await t.ctx.close();
  }

  // k4: catalog pictures join by tag; a type with fewer than three tagged falls back.
  {
    const t = await open(browser, { url: CATALOG, clock: DECEMBER, catalogAttrs: ' data-pack="holiday" data-rotate="1"' });
    const p = t.page;
    await sleep(500);
    report(t.requests.filter((u) => /\.json(\?|$)|\/holiday\//.test(u)).length === 0, "k4 Normal with data-pack: no catalog request, no picture fetched");
    await p.evaluate(() => weirdmode.set("weird"));
    await p.waitForFunction(() => weirdmode.catalogState.state === "ready", null, { timeout: 15000 });
    await sleep(600);
    const ids = ["slot-header", "slot-footer", "slot-hex", "slot-scene", "slot-bg", "slot-legacy"];
    const seen = {};
    ids.forEach((i) => { seen[i] = new Set(); });
    for (let n = 0; n < 12; n++) {
      const s = await p.evaluate((ids) => ids.map((i) => { const e = document.getElementById(i); return e.getAttribute("data-weirdmode-asset") || e.getAttribute("src"); }), ids);
      s.forEach((v, k) => seen[ids[k]].add(v));
      await p.evaluate(() => weirdmode.rotate());
      await sleep(150);
    }
    const TAGGED = FIXTURE.assets.filter((a) => a.tags.indexOf("holiday") >= 0).map((a) => a.id);
    const tagged = (id) => [...seen[id]].every((s) => TAGGED.indexOf(s) >= 0);
    const bad = ["slot-header", "slot-footer", "slot-hex", "slot-scene"].filter((i) => !tagged(i));
    report(bad.length === 0, "k4 Holiday: header, footer, hex+character and scene slots show only holiday-tagged pictures, in any month",
      bad.map((i) => i + ": " + [...seen[i]].join(",")).join("; "));
    report(["slot-header", "slot-footer", "slot-scene"].every((i) => seen[i].size >= 2), "k4 Holiday: tagged pictures change over cycles",
      ["slot-header", "slot-footer", "slot-scene"].map((i) => seen[i].size).join("/"));
    const bg = [...seen["slot-bg"]], leg = [...seen["slot-legacy"]];
    report(bg.length > 0 && bg.every((s) => s && TAGGED.indexOf(s) < 0 && !/^data:/.test(s)), "k4 fewer than three tagged (background, two): the type's usual pictures, never empty", bg.join(","));
    report(leg.length > 0 && leg.every((s) => s && !/^data:/.test(s)), "k4 none tagged (legacy): the type's usual picture", leg.join(","));
    const reqs = t.requests.filter((u) => /\.json(\?|$)/.test(u) && !/\/backgrounds-v1\.json$/.test(u));
    report(reqs.length === 1, "k4 one catalog request, nothing else fetched for packs", reqs.length + " JSON request(s)");
    // In All the tagged pictures (made for June) are not shown in December.
    // The slot's picture is loaded before it is shown (and before data-weirdmode-asset changes), so the time this
    // takes varies: wait for the December header (up to 5 s) instead of a fixed 300 ms.
    await p.evaluate(() => weirdmode.pack("all"));
    await p.waitForFunction(() => document.getElementById("slot-header").getAttribute("data-weirdmode-asset") === "header-menorah", null, { timeout: 5000 }).catch(() => {});
    const s = await p.evaluate(() => document.getElementById("slot-header").getAttribute("data-weirdmode-asset"));
    report(s === "header-menorah", "k4 back to All: the header slot shows the December header, not the June-only placeholders", s);
    await t.ctx.close();
  }

  // k5: the Themes control at level 2 (sidebar), by keyboard; remembered across a reload.
  {
    const t2 = await open(browser, { url: FEATURES, attrs: { "data-rotate": "1" } });
    const p = t2.page;
    await p.evaluate(() => weirdmode.controls.open("sidebar"));
    await sleep(300);
    const g = await shadow(p, "var g = r.querySelector('.wm-side [role=group][aria-label=Themes]'); if (!g) return null; return { labels: Array.prototype.map.call(g.querySelectorAll('button'), function (b) { return b.textContent + ':' + b.getAttribute('aria-pressed'); }), heading: !!Array.prototype.filter.call(r.querySelectorAll('.wm-side h3'), function (h) { return h.textContent === 'Themes'; }).length };");
    report(g && g.labels.join(",") === "All:true,Holiday:false" && g.heading, "k5 sidebar: a Themes group, All pressed, Holiday not", g && g.labels.join(","));
    // Keyboard: focus Holiday, press Enter.
    await shadow(p, "r.querySelector('.wm-side [data-act=pack][data-v=holiday]').focus();");
    await p.keyboard.press("Enter");
    await sleep(400);
    const s = await feat(p);
    const pressed = await shadow(p, "return r.querySelector('.wm-side [data-act=pack][data-v=holiday]').getAttribute('aria-pressed');");
    report(s.pack === "holiday" && pressed === "true" && H.taglines.indexOf(s.tag) >= 0 && s.stored === "holiday",
      "k5 sidebar: Enter on Holiday chooses it, aria-pressed follows, taglines switch, saved", JSON.stringify({ pack: s.pack, pressed, stored: s.stored }));
    const focusKept = await p.evaluate(() => { const a = document.getElementById("weirdmode-controls").shadowRoot.activeElement; return a && a.getAttribute("data-v"); });
    report(focusKept === "holiday", "k5 sidebar: focus stays on the Holiday button", focusKept);
    await p.reload({ waitUntil: "load" });
    await p.waitForFunction(() => window.weirdmode && window.weirdmode.set);
    await sleep(400);
    const r = await feat(p);
    report(r.pack === "holiday" && r.mode === "weird" && H.taglines.indexOf(r.tag) >= 0 && H.backgrounds.indexOf(r.bg) >= 0,
      "k5 reload: Holiday remembered, Weird shows pack lines and a pack background", JSON.stringify({ pack: r.pack, bg: r.bg }));
    await t2.ctx.close();
  }

  // k6: the pickers in the sidebar show what is in the pack.
  {
    const t = await open(browser, { attrs: { "data-seasonal": "on" }, url: FEATURES + "?weirdmode-season=12" });
    const p = t.page;
    await p.evaluate(() => weirdmode.controls.open("sidebar"));
    await sleep(500);
    const expand = async (sec) => { await shadow(p, "r.querySelector('[data-act=sec][data-sec=" + sec + "]').click();"); await sleep(400); };
    const count = () => shadow(p, "var f = r.querySelector('.wm-pick:not([hidden]),.wm-pi:not([hidden])'); if (!f) return null; return { bg: f.querySelectorAll('[data-act=bg][data-id]:not([data-id=\"\"])').length, titles: f.querySelectorAll('[data-act=title]:not([data-v=\"\"])').length, seasonalRow: !!r.querySelector('[data-act=sec][data-sec=seasonal]'), seasonalSwitch: !!r.querySelector('[data-part=seasonal]'), group: !!r.querySelector('.wm-side [role=group][aria-label=Themes]'), note: (f.querySelector('p small') || {}).textContent || '' };");
    await expand("titles");
    const all = await count();
    await shadow(p, "r.querySelector('.wm-side [data-act=pack][data-v=holiday]').focus();");
    await p.keyboard.press("Space");
    await sleep(500);
    const hol = await count();
    const focus = await p.evaluate(() => { const a = document.getElementById("weirdmode-controls").shadowRoot.activeElement; return a && a.getAttribute("data-v"); });
    report(all && all.group && all.titles === 19 && all.seasonalRow && /^All: everything is shown here/.test(all.note), "k6 sidebar picker, All: a Themes group, nineteen title styles, a Seasonal backgrounds row", JSON.stringify(all));
    report(hol && hol.titles === H.titles.length && !hol.seasonalRow && hol.seasonalSwitch && /Only what is in Holiday/.test(hol.note),
      "k6 sidebar picker, Holiday: the open Titles picker narrows to the pack's styles with a note; Seasonal is a plain switch", JSON.stringify(hol));
    await expand("backgrounds");
    const bgs = await count();
    report(bgs && bgs.bg === H.backgrounds.length && /Only what is in Holiday/.test(bgs.note), "k6 sidebar picker, Holiday: only the pack's backgrounds", JSON.stringify(bgs));
    await expand("taglines");
    const lines = await shadow(p, "return Array.prototype.map.call(r.querySelectorAll('.wm-pick [data-act=tag]'), function (b) { return b.textContent; }).filter(Boolean);");
    report(lines.length > 0 && lines.every((x) => H.taglines.indexOf(x) >= 0 || /Rotate|Surprise/.test(x)), "k6 sidebar picker, Holiday: taglines listed are the pack's", lines.slice(0, 2).join(" | "));
    report(focus === "holiday", "k6 sidebar: focus stays on the Holiday button after the rebuild", focus);
    await p.keyboard.press("Escape");
    await sleep(200);
    await t.ctx.close();
  }

  // k7: page buttons on the home page; reduced motion; 390 px.
  {
    const t = await open(browser, { url: HOME });
    const p = t.page;
    await p.click("[data-weirdmode-pack=holiday]");
    await sleep(600);
    const s = await p.evaluate(() => ({ pack: weirdmode.pack(), mode: weirdmode.get(), bg: weirdmode.current(),
      pressed: [...document.querySelectorAll("[data-weirdmode-pack]")].map((b) => b.getAttribute("aria-pressed")).join(",") }));
    report(s.pack === "holiday" && s.mode === "weird" && H.backgrounds.indexOf(s.bg) >= 0 && s.pressed === "true,false",
      "k7 home: the Holiday button turns Weird on with the pack, aria-pressed follows", JSON.stringify(s));
    await p.click("[data-weirdmode-pack=all]");
    await sleep(300);
    report(await p.evaluate(() => weirdmode.pack() === null && weirdmode.get() === "weird"), "k7 home: Back to All keeps Weird, pack null");
    await t.ctx.close();
  }
  {
    const t = await open(browser, { ctx: { reducedMotion: "reduce" }, attrs: { "data-pack": "holiday" } });
    await t.page.evaluate(() => weirdmode.set("weird"));
    await sleep(800);
    const s = await t.page.evaluate(() => ({ state: weirdmode.state, bg: weirdmode.current() }));
    report(s.state === "still" && H.backgrounds.indexOf(s.bg) >= 0, "k7 reduced motion: a still picture from the pack", JSON.stringify(s));
    await t.ctx.close();
  }
  {
    const t = await open(browser, { url: HOME, ctx: { viewport: { width: 390, height: 844 } } });
    const p = t.page;
    await p.click("[data-weirdmode-pack=holiday]");
    await sleep(500);
    const o1 = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    await p.evaluate(() => weirdmode.controls.open("sidebar"));
    await sleep(400);
    const o2 = await shadow(p, "var s = r.querySelector('.wm-side'), g = s.querySelector('[role=group][aria-label=Themes]'); return { page: document.documentElement.scrollWidth - innerWidth, side: s.scrollWidth - s.clientWidth, group: g.getBoundingClientRect().right - innerWidth };");
    await shadow(p, "r.querySelector('[data-act=sec][data-sec=titles]').click();");
    await sleep(400);
    const o3 = await shadow(p, "var s = r.querySelector('.wm-side'), i = r.querySelector('.wm-pi:not([hidden])'); return { page: document.documentElement.scrollWidth - innerWidth, side: s.scrollWidth - s.clientWidth, inline: !!i && i.getBoundingClientRect().right - innerWidth };");
    report(o1 <= 0 && o2.page <= 0 && o2.side <= 0 && o2.group <= 0 && o3.page <= 0 && o3.side <= 0 && o3.inline <= 0, "k7 390 px: no sideways overflow on the page, the sidebar or an open inline picker, with Holiday",
      JSON.stringify({ o1, o2, o3 }));
    await t.ctx.close();
  }

  report(allErrors.length === 0, "k8 no console errors", allErrors.slice(0, 3).join(" | "));
  await browser.close();
  console.log(failures ? failures + " pack check(s) failed" : "All pack checks passed");
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
