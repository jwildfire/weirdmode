// Browser checks for the Light, Dark, Weird switch (data-switch-style="modes"), the weirdmode:scheme request,
// and the home page's stepper and remembered look (weirdmode 0.16.2).
// Starts nothing itself: serve this folder, then run
//   node tools/check-modes.mjs [base-url]          (default http://127.0.0.1:4897/)
// Needs Playwright with Chromium (WEIRDMODE_PLAYWRIGHT, WEIRDMODE_CHANNEL=chrome as in check.mjs).
// Every request to another host is aborted and counted (the Hex Machine's catalog is answered from
// the fixture in test/catalog/). WEIRDMODE_SHOTS=<folder> also saves screenshots there.
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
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
const HOME = BASE + "index.html";
const FEATURES = BASE + "test/features.html";
const RE_ORANGE = /^https:\/\/jwildfire\.github\.io\/hexmachine\//;
const SHOTS = process.env.WEIRDMODE_SHOTS || "";
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

let failures = 0;
function report(ok, name, detail) {
  if (!ok) failures++;
  console.log((ok ? "PASS " : "FAIL ") + name + (detail ? " (" + detail + ")" : ""));
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: join(SHOTS, name + ".png") }); };
// (test/features.html's own body colors come after these styles, hence !important in the m6 pages.)
// A page that answers the request: html[data-theme="dark"] (or data-color-mode) gives it a dark look.
const DARK_CSS = '<style>html[data-theme="dark"] body, html[data-color-mode="dark"] body { background: #15131f; color: #f3efe6; }</style>';

// A page. opts.features: test/features.html with a weirdmode script tag carrying opts.attrs (no style: since 0.15.0
// the default is modes), and opts.css (default DARK_CSS, so data-schemes auto gives Light and Dark). Otherwise the
// home page as it is. A style sheet at https://cross.example/ is answered with no CORS header: a page cannot read it.
async function open(browser, opts = {}) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 1100, height: 860 } }, opts.ctx || {}));
  const t = { ctx, offHost: [], errors: [] };
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1[:\/])/, async (r) => {
    const u = r.request().url();
    t.offHost.push(u);
    if (/^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(u)) return r.fulfill({ status: 200, contentType: "text/css", body: "" });
    if (/^https:\/\/cross\.example\/.*\.css$/.test(u)) return r.fulfill({ status: 200, contentType: "text/css", body: 'html[data-theme="dark"] body { background: #15131f; }' });
    if (RE_ORANGE.test(u)) {
      const res = await r.fetch({ url: BASE + "test/catalog/" + u.replace(RE_ORANGE, "").replace(/[?#].*$/, "") });
      return r.fulfill({ response: res, headers: Object.assign({}, res.headers(), { "access-control-allow-origin": "*" }) });
    }
    return r.abort();
  });
  if (opts.features) {
    await ctx.route(/\/test\/features\.html/, async (route) => {
      const res = await route.fetch();
      const a = Object.entries(Object.assign({ "data-remember": "off" }, opts.attrs || {})).map(([k, v]) => " " + k + '="' + v + '"').join("");
      const body = (await res.text()).replace("</title>", "</title>\n" + (opts.css == null ? DARK_CSS : opts.css) + '\n<script src="../weirdmode.js"' + a + "></script>")
        .replace("<main>", "<main>" + (opts.slot || ""));
      await route.fulfill({ response: res, body, headers: Object.assign({}, res.headers(), { "content-type": "text/html" }) });
    });
  }
  if (opts.noShadow) await ctx.addInitScript(() => { delete Element.prototype.attachShadow; });
  const page = await ctx.newPage();
  t.page = page;
  page.on("console", (m) => { if (m.type() === "error" && !/^Failed to load resource:/.test(m.text())) t.errors.push(m.text()); });
  page.on("pageerror", (e) => t.errors.push(String(e)));
  await page.addInitScript(() => {
    window.__scheme = [];
    document.addEventListener("weirdmode:scheme", (e) => window.__scheme.push(e.detail.scheme));
  });
  await page.goto(opts.features ? FEATURES : HOME, { waitUntil: "load" });
  await page.waitForFunction(() => window.weirdmode && window.weirdmode.set);
  await sleep(300);
  return t;
}

// The visible buttons of a switch: sel is a host (shadow root) or, with flat, the fallback's own element.
const btns = (p, sel, flat) => p.evaluate(([sel, flat]) => {
  const h = document.querySelector(sel);
  if (!h) return null;
  const r0 = flat ? h : h.shadowRoot;
  if (!r0) return null;
  return [...r0.querySelectorAll("button")].filter((b) => !b.hidden && b.getClientRects().length > 0).map((b) => {
    const r = b.getBoundingClientRect(), s = b.querySelector("svg"), sr = s ? s.getBoundingClientRect() : null;
    return { part: b.getAttribute("part"), label: b.getAttribute("aria-label"), pressed: b.getAttribute("aria-pressed"), w: Math.round(r.width), h: Math.round(r.height), svgW: sr ? Math.round(sr.width) : 0 };
  });
}, [sel, !!flat]);
const pressedOf = (b) => (b || []).filter((x) => x.pressed === "true").map((x) => x.part).join();
const hex = (p, sel, part, flat) => p.evaluate(([sel, part, flat]) => {
  const h = document.querySelector(sel); const r0 = flat ? h : h.shadowRoot;
  r0.querySelector('button[part="' + part + '"]').click();
}, [sel, part, !!flat]);
const CORNER = "#weirdmode-switch";
const theme = (p, n) => p.evaluate((n) => document.documentElement.getAttribute(n), n || "data-theme");

(async () => {
  const browser = await chromium.launch(launchOptions());

  // m1: three buttons and their names; exactly one pressed; Dark, Light and Weird; truth, not wish.
  {
    const t = await open(browser, { features: true });
    const p = t.page;
    const before = await p.evaluate(() => document.body.innerHTML);
    let b = await btns(p, CORNER);
    const grp = await p.evaluate(() => { const g = document.querySelector("#weirdmode-switch").shadowRoot.querySelector(".wm-sw"); return [g.getAttribute("role"), g.getAttribute("aria-label")]; });
    report(b && b.map((x) => x.part + ":" + x.label).join() === "light:Light mode,dark:Dark mode,weird:Weird mode" && grp[0] === "group" && !!grp[1],
      "m1 the corner switch is three real buttons in one named group: Light mode, Dark mode, Weird mode", JSON.stringify([b, grp]));
    report(b.every((x) => x.w >= 40 && x.h >= 40), "m1 each hex is at least 40 px", b.map((x) => x.w + "x" + x.h).join(" "));
    report(pressedOf(b) === "light" && (await p.evaluate(() => weirdmode.scheme())) === "light", "m1 a light page in Normal: only Light is pressed; scheme() is light", pressedOf(b));
    const sz = b.find((x) => x.part === "light").svgW, szo = b.find((x) => x.part === "dark").svgW;
    const ring = await p.evaluate(() => { const r = document.querySelector("#weirdmode-switch").shadowRoot; return [getComputedStyle(r.querySelector(".wm-lt")).boxShadow, getComputedStyle(r.querySelector(".wm-dk")).boxShadow]; });
    report(sz > szo && /inset/.test(ring[0]) && ring[1] === "none", "m1 the pressed hex is larger and ringed (a cue that is not color)", JSON.stringify([sz, szo, ring]));
    const outl = await p.evaluate(() => [...document.querySelector("#weirdmode-switch").shadowRoot.querySelectorAll(".wm-lt .wm-hxp, .wm-dk .wm-hxp")].map((e) => getComputedStyle(e).stroke + "/" + getComputedStyle(e).fill));
    report(outl.length === 2 && outl.every((x) => /^rgb\(29, 26, 47\)\//.test(x)) && /255, 255, 255/.test(outl[0]), "m1 Light is a white hex and Dark a near-black one, both outlined in the pill's ink", JSON.stringify(outl));
    await shot(p, "corner-modes-light");
    // keyboard: focus Dark and press Enter.
    await p.evaluate(() => document.querySelector("#weirdmode-switch").shadowRoot.querySelector(".wm-dk").focus());
    const fr = await p.evaluate(() => { const s = getComputedStyle(document.querySelector("#weirdmode-switch").shadowRoot.querySelector(".wm-dk")); return s.outlineStyle + " " + s.outlineWidth; });
    report(/solid 2px/.test(fr), "m1 a focused hex has a focus ring", fr);
    await p.keyboard.press("Enter");
    await sleep(500);
    b = await btns(p, CORNER);
    report((await theme(p)) === "dark" && (await p.evaluate(() => window.__scheme.join())) === "dark", "m1 Enter on Dark: html[data-theme=dark], and weirdmode:scheme fired once with dark", (await theme(p)) + " " + (await p.evaluate(() => window.__scheme.join())));
    report(pressedOf(b) === "dark" && (await p.evaluate(() => weirdmode.dark && weirdmode.scheme() === "dark")), "m1 the page turned dark: only Dark is pressed; scheme() is dark", pressedOf(b));
    report((await p.evaluate(() => document.activeElement && document.activeElement.id === "weirdmode-switch" && document.activeElement.shadowRoot.activeElement.getAttribute("part") === "dark")), "m1 focus stays on the Dark hex");
    await shot(p, "corner-modes-dark");
    // Space on Light.
    await p.evaluate(() => document.querySelector("#weirdmode-switch").shadowRoot.querySelector(".wm-lt").focus());
    await p.keyboard.press("Space");
    await sleep(500);
    b = await btns(p, CORNER);
    report((await theme(p)) === "light" && pressedOf(b) === "light", "m1 Space on Light: html[data-theme=light], Light pressed", (await theme(p)) + " " + pressedOf(b));
    // Weird: the same path as the toggle; controls follow the hexes.
    await hex(p, CORNER, "weird");
    await sleep(700);
    b = await btns(p, CORNER);
    report((await p.evaluate(() => weirdmode.get())) === "weird" && pressedOf(b) === "weird", "m1 pressing Weird turns Weird on; only Weird is pressed", pressedOf(b));
    report(b.map((x) => x.part).join() === "light,dark,weird,theme,next,settings" && b.every((x) => x.w >= 40 && x.h >= 40), "m1 in Weird the theme, skip and settings buttons follow the hexes", b.map((x) => x.part).join());
    const dock = await p.evaluate(() => document.querySelector("#weirdmode-switch").shadowRoot.querySelector(".wm-sw").classList.contains("wm-dock"));
    report(dock, "m1 in Weird it docks in the ticker strip like the toggle");
    await shot(p, "corner-modes-weird");
    // Light in Weird: back to Normal, and the page exactly as before.
    await p.evaluate(() => { window.__scheme.length = 0; });
    await hex(p, CORNER, "light");
    await sleep(700);
    b = await btns(p, CORNER);
    const after = await p.evaluate(() => document.body.innerHTML);
    report((await p.evaluate(() => weirdmode.get())) === "normal" && after === before, "m1 pressing Light in Weird: Normal, and the page is byte for byte as it was", after === before ? "equal" : "differs");
    report(b.map((x) => x.part).join() === "light,dark,weird" && pressedOf(b) === "light" && (await p.evaluate(() => window.__scheme.join())) === "light", "m1 back in Normal: no control buttons, Light pressed, one request for light", b.map((x) => x.part).join() + " " + pressedOf(b));
    report(t.errors.length === 0 && t.offHost.filter((u) => !/fonts\./.test(u)).length === 0, "m1 no console errors, no request to another host", t.errors.join(" | ") + t.offHost.join(" "));
    await t.ctx.close();
  }

  // m2: canceled request, the attribute option, a page that ignores the request, the API, nothing stored.
  {
    const t = await open(browser, { features: true });
    const p = t.page;
    await p.evaluate(() => document.addEventListener("weirdmode:scheme", (e) => e.preventDefault(), { once: true }));
    await hex(p, CORNER, "dark"); await sleep(500);
    let b = await btns(p, CORNER);
    report((await theme(p)) === null && pressedOf(b) === "light" && (await p.evaluate(() => window.__scheme.join())) === "dark", "m2 a canceled request sets nothing on <html>; Light stays pressed", (await theme(p)) + " " + pressedOf(b));
    report((await p.evaluate(() => [weirdmode.scheme("dark"), weirdmode.scheme("light"), weirdmode.scheme("blue"), weirdmode.scheme(null)].join())) === "true,true,false,false", "m2 scheme(name) is true for light and dark, false for anything else");
    await sleep(400);
    report((await theme(p)) === "light" && (await p.evaluate(() => window.__scheme.join())) === "dark,dark,light", "m2 scheme(name) fires the same request as the hexes", await p.evaluate(() => window.__scheme.join()));
    report((await p.evaluate(() => Object.keys(localStorage).length)) === 0, "m2 nothing is stored (data-remember=off page; no scheme key)");
    await t.ctx.close();
    // a page that ignores the request (no CSS for data-theme): Dark is asked for, Light stays pressed. With no such CSS,
    // auto would show one page hex (m6), so this page asks for both.
    const t2 = await open(browser, { features: true, css: "", attrs: { "data-schemes": "both" } });
    await hex(t2.page, CORNER, "dark"); await sleep(600);
    b = await btns(t2.page, CORNER);
    report((await theme(t2.page)) === "dark" && pressedOf(b) === "light" && (await t2.page.evaluate(() => weirdmode.scheme())) === "light", "m2 a page that ignores the request stays light: Light pressed, scheme() light", pressedOf(b));
    await t2.ctx.close();
    // data-scheme-attribute: off, a custom one, and an invalid one.
    const t3 = await open(browser, { features: true, attrs: { "data-scheme-attribute": "off" } });
    await hex(t3.page, CORNER, "dark"); await sleep(500);
    report((await t3.page.evaluate(() => [...document.documentElement.attributes].map((a) => a.name).filter((n) => !/^data-weirdmode/.test(n) && n !== "lang" && n !== "style" && n !== "class").join())) === "" && (await t3.page.evaluate(() => window.__scheme.join())) === "dark",
      "m2 data-scheme-attribute=off: the event fires, nothing is set on <html>");
    await t3.ctx.close();
    const t4 = await open(browser, { features: true, attrs: { "data-scheme-attribute": "data-color-mode" } });
    await hex(t4.page, CORNER, "dark"); await sleep(500);
    b = await btns(t4.page, CORNER);
    report((await theme(t4.page, "data-color-mode")) === "dark" && (await theme(t4.page)) === null && pressedOf(b) === "dark", "m2 data-scheme-attribute=data-color-mode sets that attribute instead; Dark pressed", pressedOf(b));
    await t4.ctx.close();
    const t5 = await open(browser, { features: true, attrs: { "data-scheme-attribute": "onclick" } });
    await hex(t5.page, CORNER, "dark"); await sleep(500);
    report((await theme(t5.page)) === "dark" && (await t5.page.evaluate(() => document.documentElement.getAttribute("onclick"))) === null, "m2 an invalid data-scheme-attribute falls back to data-theme");
    await t5.ctx.close();
    // weirdmode's own attributes are refused: data-weirdmode and data-weirdmode-* fall back to data-theme.
    for (const own of ["data-weirdmode", "data-weirdmode-asset"]) {
      const tw = await open(browser, { features: true, attrs: { "data-scheme-attribute": own } });
      await hex(tw.page, CORNER, "dark"); await sleep(500);
      const r = await tw.page.evaluate((own) => [document.documentElement.getAttribute("data-theme"), document.documentElement.getAttribute(own), weirdmode.get()], own);
      report(r[0] === "dark" && r[1] !== "dark" && r[2] === "normal" && tw.errors.length === 0, "m2 data-scheme-attribute=" + own + " is refused: Dark sets data-theme, never " + own, JSON.stringify(r));
      await tw.ctx.close();
    }
    // the script tag's data-theme forces the verdict: the hexes still ask, the pressed one shows the forced look.
    const t6 = await open(browser, { features: true, attrs: { "data-theme": "light" } });
    await hex(t6.page, CORNER, "dark"); await sleep(500);
    b = await btns(t6.page, CORNER);
    report((await theme(t6.page)) === "dark" && pressedOf(b) === "light", "m2 with data-theme=light on the script tag, Dark still sets the attribute but Light stays pressed", pressedOf(b));
    report([t, t2, t3, t4, t5, t6].every((x) => x.errors.length === 0), "m2 no console errors", [t, t2, t3, t4, t5, t6].map((x) => x.errors.join(" | ")).join(""));
    await t6.ctx.close();
  }

  // m3: the in-page host, the fallback without shadow DOM, switch.set/get, follows weirdmode:theme.
  {
    const t = await open(browser, { features: true, attrs: { "data-switch-style": "toggle" }, slot: '<div id="slot" data-weirdmode-switch="modes"></div>' });
    const p = t.page;
    let b = await btns(p, "#slot weirdmode-switch"), c = await btns(p, CORNER);
    report(b && b.map((x) => x.part).join() === "light,dark,weird" && c.length === 1 && c[0].part === "toggle", "m3 data-weirdmode-switch=\"modes\" draws three hexes in the page; the corner keeps the toggle", JSON.stringify([b && b.length, c.map((x) => x.part)]));
    await hex(p, "#slot weirdmode-switch", "dark"); await sleep(500);
    b = await btns(p, "#slot weirdmode-switch");
    report((await theme(p)) === "dark" && pressedOf(b) === "dark", "m3 the in-page Dark hex works", pressedOf(b));
    await p.evaluate(() => document.documentElement.setAttribute("data-theme", "light")); await sleep(500);
    b = await btns(p, "#slot weirdmode-switch");
    report(pressedOf(b) === "light", "m3 the page changing its own look moves the pressed hex (it follows weirdmode:theme)", pressedOf(b));
    await p.evaluate(() => document.querySelector("#weirdmode-switch").shadowRoot.querySelector(".wm-main").click()); await sleep(600);
    b = await btns(p, "#slot weirdmode-switch");
    report(pressedOf(b) === "weird" && b.length === 6, "m3 the toggle turning Weird on presses the in-page Weird hex; controls follow", pressedOf(b) + " " + b.length);
    // switch.set / get round trip.
    const rt = await p.evaluate(() => { const a = weirdmode["switch"].set({ style: "modes" }); const g = weirdmode["switch"].get(); const z = weirdmode["switch"].set({ style: "nope" }); return [a.style, g.style, z.style]; });
    await sleep(300);
    c = await btns(p, CORNER);
    report(rt.join() === "modes,modes,modes" && c.slice(0, 3).map((x) => x.part).join() === "light,dark,weird" && pressedOf(c) === "weird", "m3 switch.set({style:\"modes\"}) redraws the corner as hexes; get() says modes; unknown styles are ignored", JSON.stringify(rt));
    await p.evaluate(() => weirdmode["switch"].set({ style: "toggle" })); await sleep(300);
    c = await btns(p, CORNER);
    report(c[0].part === "toggle" && (await p.evaluate(() => weirdmode["switch"].get().style)) === "toggle", "m3 and back to the toggle");
    report(t.errors.length === 0, "m3 in-page: no console errors", t.errors.join(" | "));
    await t.ctx.close();
    // fallback without shadow DOM: the corner switch only.
    const t2 = await open(browser, { features: true, noShadow: true, slot: '<div id="slot" data-weirdmode-switch="modes"></div>' });
    const q = t2.page;
    b = await btns(q, CORNER, true);
    report(b && b.map((x) => x.part + ":" + x.label).join() === "light:Light mode,dark:Dark mode,weird:Weird mode" && pressedOf(b) === "light" && b.every((x) => x.w >= 40 && x.h >= 40) && (await q.evaluate(() => !document.querySelector("#slot weirdmode-switch"))),
      "m3 without shadow DOM: the corner switch has the three hexes, 40 px, Light pressed; no in-page copy", JSON.stringify(b));
    await hex(q, CORNER, "dark", true); await sleep(500);
    b = await btns(q, CORNER, true);
    report((await theme(q)) === "dark" && pressedOf(b) === "dark", "m3 without shadow DOM: Dark works", pressedOf(b));
    await hex(q, CORNER, "weird", true); await sleep(600);
    b = await btns(q, CORNER, true);
    report(pressedOf(b) === "weird" && b.length === 6, "m3 without shadow DOM: Weird, then the controls", pressedOf(b) + " " + b.length);
    report(t2.errors.length === 0, "m3 fallback: no console errors", t2.errors.join(" | "));
    await t2.ctx.close();
  }

  // m4: big, 375 px, Weird: fits with no sideways scroll; 44 px targets.
  for (const scheme of ["light", "dark"]) {
    const t = await open(browser, { features: true, ctx: { viewport: { width: 375, height: 760 }, colorScheme: scheme }, slot: '<div id="big" data-weirdmode-switch="modes big"></div>' });
    const p = t.page;
    await p.evaluate(() => weirdmode.set("weird")); await sleep(700);
    const b = await btns(p, "#big weirdmode-switch");
    const fit = await p.evaluate(() => { const r = document.querySelector("#big weirdmode-switch").shadowRoot.querySelector(".wm-sw").getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), document.documentElement.scrollWidth - innerWidth]; });
    report(b.length === 6 && b.every((x) => x.w >= 44 && x.h >= 44) && fit[0] >= 0 && fit[1] <= 375 && fit[2] <= 0, "m4 " + scheme + ", 375 px, big, Weird: three hexes and three controls, at least 44 px, inside the screen, no sideways scroll", JSON.stringify([b.map((x) => x.w + "x" + x.h), fit]));
    report(t.errors.length === 0, "m4 " + scheme + " no console errors", t.errors.join(" | "));
    await t.ctx.close();
  }
  // reduced motion: no transition on the hexes.
  {
    const t = await open(browser, { features: true, ctx: { reducedMotion: "reduce" } });
    const tr = await t.page.evaluate(() => { const r = document.querySelector("#weirdmode-switch").shadowRoot; return [getComputedStyle(r.querySelector(".wm-lt")).transitionDuration, getComputedStyle(r.querySelector(".wm-lt .wm-hxs")).transitionDuration]; });
    report(tr.every((x) => /^0s(, 0s)*$/.test(x)), "m4 reduced motion: the hexes do not animate", JSON.stringify(tr));
    await t.ctx.close();
  }

  // m5: the home page: modes by default, the stepper, the remembered look.
  {
    const t = await open(browser, { ctx: { colorScheme: "light" } });
    const p = t.page;
    const st = () => p.evaluate(() => ({ count: document.getElementById("pcount").textContent, type: document.getElementById("pager").getAttribute("data-type"), style: weirdmode["switch"].get().style }));
    let s = await st();
    report(s.type === "modes" && s.style === "modes" && s.count === "1 / 6", "m5 the home page starts on modes, count 1 / 6", JSON.stringify(s));
    const big = await btns(p, "#pager weirdmode-switch");
    report(big.map((x) => x.part).join() === "light,dark,weird" && big.every((x) => x.w >= 44), "m5 the big switch is three hexes, at least 44 px", JSON.stringify(big.map((x) => x.part + ":" + x.w)));
    const vis = await p.evaluate(() => { const pg = document.getElementById("pager"); const txt = pg.innerText.replace(/\s+/g, " ").trim(); return [txt, !!document.getElementById("plabel"), !!pg.querySelector(".hint"), document.querySelectorAll(".pbtn").length]; });
    report(vis[0] === "‹ 1 / 6 ›" && !vis[1] && !vis[2] && vis[3] === 0, "m5 no caption, no hint, no big round arrows: only the stepper's text shows", JSON.stringify(vis));
    await p.click("#pnext"); await sleep(200); s = await st();
    report(s.count === "2 / 6" && s.type === "words", "m5 Next: 2 / 6, words", JSON.stringify(s));
    await p.click("#pprev"); await p.click("#pprev"); await sleep(200); s = await st();
    report(s.count === "6 / 6" && s.type === "segments", "m5 Previous twice wraps: 6 / 6, segments", JSON.stringify(s));
    await p.evaluate(() => document.getElementById("pager").focus());
    await p.keyboard.press("ArrowRight"); await sleep(200); s = await st();
    report(s.count === "1 / 6" && s.type === "modes" && (await p.evaluate(() => document.getElementById("plive").textContent)).indexOf("Light, Dark, Weird") === 0, "m5 the Right arrow key pages too, and the type's name is announced", JSON.stringify(s));
    const notes = await p.evaluate(() => [...document.querySelectorAll("#notes li")].filter((l) => getComputedStyle(l).display !== "none").map((l) => l.querySelector("b").textContent).join("|"));
    report(notes === "Light|Dark|Weird|Theme picture|Skip|Settings", "m5 the notes for modes: Light, Dark, Weird, then the three controls", notes);
    const tryit = await p.evaluate(() => [...document.querySelectorAll("#tryit button")].filter((b) => b.getAttribute("aria-pressed") === "true").map((b) => b.dataset.try).join());
    report(tryit === "modes", "m5 Try it marks modes", tryit);
    // the look, remembered across a reload
    const bg0 = await p.evaluate(() => getComputedStyle(document.body).backgroundColor);
    await hex(p, "#pager weirdmode-switch", "dark"); await sleep(600);
    const bg1 = await p.evaluate(() => getComputedStyle(document.body).backgroundColor);
    const b1 = await btns(p, "#pager weirdmode-switch");
    report(bg0 === "rgb(244, 241, 234)" && bg1 === "rgb(21, 19, 31)" && pressedOf(b1) === "dark" && (await theme(p)) === "dark", "m5 Dark turns the home page dark, Dark pressed", bg0 + " -> " + bg1 + " " + pressedOf(b1));
    await shot(p, "home-modes-normal-dark");
    await p.reload({ waitUntil: "load" }); await sleep(500);
    const bg2 = await p.evaluate(() => getComputedStyle(document.body).backgroundColor);
    const b2 = await btns(p, "#pager weirdmode-switch");
    report(bg2 === "rgb(21, 19, 31)" && pressedOf(b2) === "dark" && (await p.evaluate(() => localStorage.getItem("weirdmode-home-scheme"))) === "dark", "m5 after a reload the home page is still dark (its own key, weirdmode-home-scheme)", bg2 + " " + pressedOf(b2));
    await hex(p, "#pager weirdmode-switch", "light"); await sleep(600);
    await shot(p, "home-modes-normal-light");
    await p.reload({ waitUntil: "load" }); await sleep(500);
    report((await p.evaluate(() => getComputedStyle(document.body).backgroundColor)) === "rgb(244, 241, 234)" && pressedOf(await btns(p, "#pager weirdmode-switch")) === "light", "m5 Light is remembered too");
    await hex(p, "#pager weirdmode-switch", "weird"); await sleep(900);
    await shot(p, "home-modes-weird");
    report(t.errors.length === 0 && t.offHost.filter((u) => !/fonts\.|jwildfire\.github\.io\/hexmachine/.test(u)).length === 0, "m5 no console errors, no request to another host", t.errors.join(" | "));
    await t.ctx.close();
    // the system's dark setting, with no choice made, still themes the page; a light choice wins over it.
    const t2 = await open(browser, { ctx: { colorScheme: "dark" } });
    const d0 = await t2.page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    await hex(t2.page, "#pager weirdmode-switch", "light"); await sleep(600);
    const d1 = await t2.page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    report(d0 === "rgb(21, 19, 31)" && d1 === "rgb(244, 241, 234)" && pressedOf(await btns(t2.page, "#pager weirdmode-switch")) === "light", "m5 system dark: dark until Light is pressed, then light", d0 + " -> " + d1);
    await t2.ctx.close();
    // 375 px Weird on the home page.
    const t3 = await open(browser, { ctx: { viewport: { width: 375, height: 812 }, colorScheme: "light" } });
    await t3.page.evaluate(() => weirdmode.set("weird")); await sleep(900);
    const ow = await t3.page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    const bb = await btns(t3.page, "#pager weirdmode-switch");
    report(ow <= 0 && bb.length === 6 && bb.every((x) => x.w >= 44 && x.h >= 44), "m5 375 px, Weird: the big switch has six 44 px buttons and the page has no sideways scroll", ow + " " + bb.map((x) => x.w).join(","));
    await shot(t3.page, "home-modes-weird-375");
    report(t2.errors.length === 0 && t3.errors.length === 0, "m5 no console errors (system dark, 375 px)", t2.errors.join(" | ") + t3.errors.join(" | "));
    await t3.ctx.close();
  }

  // m6 (0.15.0): modes is the default; a toggle face keeps the toggle; data-schemes auto, both and one; the one page
  // hex; weirdmode.schemes; refresh(); the bare token.
  const kinds = (p, sel) => btns(p, sel).then((b) => (b || []).map((x) => x.part).join());
  const pg = (p, sel) => p.evaluate((sel) => { const b = document.querySelector(sel || "#weirdmode-switch").shadowRoot.querySelector(".wm-lt");
    return { part: b.getAttribute("part"), label: b.getAttribute("aria-label"), title: b.title, fill: b.querySelector("path").getAttribute("fill"), pressed: b.getAttribute("aria-pressed") }; }, sel);
  const errs = [];
  {
    // the default, with no switch attributes at all (the page has [data-theme] CSS): three hexes.
    const t = await open(browser, { features: true });
    const p = t.page;
    const g = await p.evaluate(() => [weirdmode["switch"].get().style, weirdmode.schemes]);
    report((await kinds(p, CORNER)) === "light,dark,weird" && g.join() === "modes,both", "m6 no switch attributes: the corner switch is the three hexes; switch.get().style is modes; schemes both", JSON.stringify(g));
    const ro = await p.evaluate(() => { try { weirdmode.schemes = "one"; } catch (e) { /* strict callers */ } return weirdmode.schemes; });
    report(ro === "both", "m6 weirdmode.schemes is read-only", ro);
    errs.push(t); await t.ctx.close();
  }
  {
    // a toggle face or toggle label with no style keeps the toggle (the tag, then a placement).
    const t = await open(browser, { features: true, attrs: { "data-toggle-face": "emoji" }, slot: '<div id="pl" data-weirdmode-switch=""></div>' });
    const g = await t.page.evaluate(() => weirdmode["switch"].get().style);
    report((await kinds(t.page, CORNER)) === "toggle" && g === "toggle" && (await kinds(t.page, "#pl weirdmode-switch")) === "toggle", "m6 data-toggle-face alone on the tag: the toggle (corner and placements), switch.get() says toggle", g);
    errs.push(t); await t.ctx.close();
    const t2 = await open(browser, { features: true, attrs: { "data-toggle-on-label": "Go" }, slot: '<div id="pl" data-weirdmode-switch="modes"></div>' });
    report((await kinds(t2.page, CORNER)) === "toggle" && (await kinds(t2.page, "#pl weirdmode-switch")) === "light,dark,weird", "m6 a toggle label alone: the toggle; a placement that says modes still gets hexes");
    errs.push(t2); await t2.ctx.close();
    const t3 = await open(browser, { features: true, slot: '<div id="pl" data-weirdmode-switch="" data-toggle-face="hex"></div><div id="pl2" data-weirdmode-switch=""></div>' });
    report((await kinds(t3.page, CORNER)) === "light,dark,weird" && (await kinds(t3.page, "#pl weirdmode-switch")) === "toggle" && (await kinds(t3.page, "#pl2 weirdmode-switch")) === "light,dark,weird",
      "m6 no style on the tag: a placement with its own data-toggle-face gets the toggle, one without gets the hexes");
    errs.push(t3); await t3.ctx.close();
    const t4 = await open(browser, { features: true, attrs: { "data-toggle-face": "emoji", "data-switch-style": "modes" } });
    report((await kinds(t4.page, CORNER)) === "light,dark,weird", "m6 data-switch-style=modes named with a toggle face: the hexes");
    errs.push(t4); await t4.ctx.close();
  }
  {
    // auto: no [data-theme CSS: one page hex; inside @media: both; a cross-origin sheet that cannot be read: skipped.
    const t = await open(browser, { features: true, css: "" });
    const p = t.page;
    report((await kinds(p, CORNER)) === "light,weird" && (await p.evaluate(() => weirdmode.schemes)) === "one", "m6 auto, a page with no [data-theme] CSS: two hexes (the page's look, Weird); schemes one", await kinds(p, CORNER));
    let h = await pg(p);
    report(h.part === "light" && h.label === "Light mode" && h.title === "Light mode" && h.fill === "#fff" && h.pressed === "true", "m6 light page: the page hex is white, named Light mode, part light, pressed in Normal", JSON.stringify(h));
    await shot(p, "corner-two-light-normal");
    const before = await p.evaluate(() => document.body.innerHTML);
    const attrs0 = await p.evaluate(() => [...document.documentElement.attributes].map((a) => a.name + "=" + a.value).filter((x) => !/^data-weirdmode/.test(x)).join());
    await hex(p, CORNER, "weird"); await sleep(700);
    h = await pg(p);
    report(pressedOf(await btns(p, CORNER)) === "weird" && h.pressed === "false" && (await kinds(p, CORNER)) === "light,weird,theme,next,settings", "m6 Weird: only Weird pressed; the controls follow", await kinds(p, CORNER));
    await shot(p, "corner-two-light-weird");
    await hex(p, CORNER, "light"); await sleep(700);
    const after = await p.evaluate(() => document.body.innerHTML);
    const attrs1 = await p.evaluate(() => [...document.documentElement.attributes].map((a) => a.name + "=" + a.value).filter((x) => !/^data-weirdmode/.test(x)).join());
    report((await p.evaluate(() => weirdmode.get())) === "normal" && after === before && attrs1 === attrs0 && (await p.evaluate(() => window.__scheme.length)) === 0 && pressedOf(await btns(p, CORNER)) === "light",
      "m6 the page hex in Weird: back to Normal, the page byte for byte as it was, no weirdmode:scheme, no attribute set", JSON.stringify([attrs0, attrs1, after === before]));
    // the verdict changes: the page turns itself dark; the page hex follows.
    await p.evaluate(() => { document.body.style.background = "#15131f"; document.body.style.color = "#f3efe6"; }); await sleep(600);
    h = await pg(p);
    report(h.part === "dark" && h.label === "Dark mode" && h.fill === "#1d1a2f" && h.pressed === "true" && (await kinds(p, CORNER)) === "dark,weird", "m6 the page turns dark: the page hex turns near-black, Dark mode, part dark, still pressed", JSON.stringify(h));
    await p.evaluate(() => { document.body.style.background = ""; document.body.style.color = ""; }); await sleep(600);
    h = await pg(p);
    report(h.part === "light" && h.fill === "#fff" && h.label === "Light mode", "m6 and back to light", JSON.stringify(h));
    report((await p.evaluate(() => weirdmode.scheme("dark"))) === true && (await p.evaluate(() => window.__scheme.join())) === "dark", "m6 scheme(\"dark\") still sends the request with one page hex");
    // refresh(): the page adds [data-theme] CSS; the corner is drawn anew with Light and Dark.
    await p.evaluate(() => { document.documentElement.removeAttribute("data-theme"); const st = document.createElement("style"); st.textContent = '@media screen { html[data-theme="dark"] body { background: #15131f; } }'; document.head.appendChild(st); weirdmode.refresh(); });
    await sleep(300);
    report((await kinds(p, CORNER)) === "light,dark,weird" && (await p.evaluate(() => weirdmode.schemes)) === "both", "m6 refresh() after [data-theme] CSS (inside @media) is added: Light and Dark; schemes both", await kinds(p, CORNER));
    errs.push(t); await t.ctx.close();
    // a dark page with no [data-theme] CSS.
    const t2 = await open(browser, { features: true, css: "<style>html, body { background: #15131f !important; color: #f3efe6 !important; }</style>" });
    h = await pg(t2.page);
    report((await kinds(t2.page, CORNER)) === "dark,weird" && h.label === "Dark mode" && h.fill === "#1d1a2f" && h.pressed === "true", "m6 dark page: the page hex is near-black, named Dark mode, part dark, pressed", JSON.stringify(h));
    await shot(t2.page, "corner-two-dark-normal");
    errs.push(t2); await t2.ctx.close();
    // a style sheet from another site, which the page may not read: skipped, nothing thrown.
    const t3 = await open(browser, { features: true, css: '<link rel="stylesheet" href="https://cross.example/theme.css">' });
    const cr = await t3.page.evaluate(() => { const s = [...document.styleSheets].find((x) => /cross\.example/.test(x.href || "")); let thrown = false; try { s.cssRules; } catch (e) { thrown = true; } return [!!s, thrown, weirdmode.schemes]; });
    report(cr.join() === "true,true,one" && t3.errors.length === 0 && (await kinds(t3.page, CORNER)) === "light,weird", "m6 a cross-origin style sheet that cannot be read is skipped: no error, one page hex", JSON.stringify(cr));
    errs.push(t3); await t3.ctx.close();
  }
  {
    // data-schemes both and one force the form.
    const t = await open(browser, { features: true, css: "", attrs: { "data-schemes": "both" } });
    report((await kinds(t.page, CORNER)) === "light,dark,weird" && (await t.page.evaluate(() => weirdmode.schemes)) === "both", "m6 data-schemes=both with no [data-theme] CSS: Light and Dark");
    errs.push(t); await t.ctx.close();
    const t2 = await open(browser, { features: true, attrs: { "data-schemes": "one" }, slot: '<div id="pl" data-weirdmode-switch="modes big"></div>' });
    report((await kinds(t2.page, CORNER)) === "light,weird" && (await kinds(t2.page, "#pl weirdmode-switch")) === "light,weird" && (await t2.page.evaluate(() => weirdmode.schemes)) === "one", "m6 data-schemes=one with [data-theme] CSS: one page hex, in the corner and in a placement");
    errs.push(t2); await t2.ctx.close();
    const t3 = await open(browser, { features: true, css: "", attrs: { "data-scheme-attribute": "off" } });
    report((await kinds(t3.page, CORNER)) === "light,dark,weird", "m6 auto with data-scheme-attribute=off (the page listens): Light and Dark");
    errs.push(t3); await t3.ctx.close();
  }
  // bare: in a mock site header, light and dark; the corner switch keeps its controls.
  for (const sch of ["light", "dark"]) {
    const hd = sch === "dark" ? "#15131f" : "#ffffff", ink = sch === "dark" ? "#f3efe6" : "#222";
    const css = "<style>body { margin: 0; background: " + hd + " !important; color: " + ink + " !important; } .site { display: flex; align-items: center; gap: 20px; padding: 10px 20px; font: 16px/1.4 system-ui, sans-serif; border-bottom: 1px solid #8884; } .site nav { margin-left: auto; display: flex; gap: 16px; align-items: center; } .site a { color: inherit; }" +
      ' html[data-theme="dark"] body { background: #15131f; }</style>';
    const head = '<header class="site" id="site"><b>My site</b><nav><a href="#">Home</a><a href="#">Blog</a><a href="#">About</a><span id="bare" data-weirdmode-switch="modes bare"></span><span id="bt" data-weirdmode-switch="toggle bare"></span></nav></header>';
    const t = await open(browser, { features: true, css, slot: head });
    const p = t.page;
    await p.evaluate((h) => document.body.insertBefore(document.getElementById("site"), document.body.firstChild), head);
    await sleep(300);
    const geo = await p.evaluate(() => { const n = document.querySelector("#site nav a").getBoundingClientRect(), b = document.querySelector("#bare weirdmode-switch").shadowRoot.querySelector(".wm-sw"), r = b.getBoundingClientRect(), s = getComputedStyle(b);
      return { mid: Math.round(Math.abs((r.top + r.bottom) / 2 - (n.top + n.bottom) / 2)), h: Math.round(r.height), bg: s.backgroundColor, shadow: s.boxShadow, dark: b.classList.contains("wm-dark") }; });
    report(geo.mid <= 3 && geo.h <= 48 && geo.bg === "rgba(0, 0, 0, 0)" && geo.shadow === "none" && geo.dark === (sch === "dark"), "m6 bare, " + sch + " header: no pill or shadow, at most 48 px tall, centered on the 16 px text", JSON.stringify(geo));
    if (SHOTS) await p.locator("#site").screenshot({ path: join(SHOTS, "bare-header-" + sch + "-normal.png") });
    await p.evaluate(() => weirdmode.set("weird")); await sleep(700);
    const bk = await kinds(p, "#bare weirdmode-switch"), tk = await kinds(p, "#bt weirdmode-switch"), ck = await kinds(p, CORNER);
    report(bk === "light,dark,weird" && tk === "toggle" && ck === "light,dark,weird,theme,next,settings", "m6 bare in Weird: only the mode buttons (modes and toggle); the corner switch still has its controls", JSON.stringify([bk, tk, ck]));
    if (SHOTS) await p.locator("#site").screenshot({ path: join(SHOTS, "bare-header-" + sch + "-weird.png") });
    errs.push(t); await t.ctx.close();
  }
  report(errs.every((x) => x.errors.length === 0), "m6 no console errors", errs.map((x) => x.errors.join(" | ")).join(""));
  // the home page's top, for the record.
  if (SHOTS) for (const w of [1100, 375]) {
    const t = await open(browser, { ctx: { viewport: { width: w, height: 860 }, colorScheme: "light" } });
    await t.page.screenshot({ path: join(SHOTS, "home-top-" + w + ".png") });
    await t.ctx.close();
  }

  await browser.close();
  console.log(failures ? failures + " modes check(s) failed" : "All modes checks passed");
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
