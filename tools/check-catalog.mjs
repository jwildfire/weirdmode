// Browser checks for pictures from a catalog (weirdmode 0.16.2). Starts nothing itself: copy the
// fixture with tools/pull-catalog.mjs, serve this folder, then run
//   node tools/check-catalog.mjs [base-url]          (default http://127.0.0.1:4897/)
// The home page (index.html) uses data-catalog="orange": its checks answer the Hex Machine's
// address from the same fixture. One separate run reads the real public catalog instead, and
// is not part of the offline checks:
//   node tools/check-catalog.mjs --live [base-url]
// Needs Playwright with Chromium; point WEIRDMODE_PLAYWRIGHT at a node_modules folder that has it.
// Every request to a host other than 127.0.0.1 is aborted and counted (the title fonts are
// answered empty, as tools/check.mjs does). Prints PASS/FAIL lines, exits non-zero on any failure.
import { createRequire } from "node:module";
import { mkdirSync, readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "node:http";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const shots = process.env.WEIRDMODE_SHOTS ? resolve(process.env.WEIRDMODE_SHOTS) : resolve(root, "shots");
mkdirSync(shots, { recursive: true });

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
import { ENGINE, netLine, pickEngine, launchOptions } from "./engine.mjs";
const chromium = pickEngine(loadPlaywright());

const ARGS = process.argv.slice(2), LIVE = ARGS.includes("--live");
const BASE = (ARGS.filter((a) => a.indexOf("--") !== 0)[0] || "http://127.0.0.1:4897/").replace(/\/?$/, "/");
const PAGE = BASE + "test/catalog.html";
const CAT_DIR = BASE + "test/catalog/";
const FIXTURE = JSON.parse(readFileSync(join(root, "test", "catalog", "catalog-v1.json"), "utf8"));
const GIF1 = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";
const HOME = BASE + "index.html";
const ORANGE = "https://jwildfire.github.io/hexmachine/catalog-v1.json";
const RE_ORANGE = /^https:\/\/jwildfire\.github\.io\/hexmachine\//;
const HOME_SLOTS = ["orange-char", "orange-scene", "orange-footer"];
const SLOTS = ["slot-header", "slot-footer", "slot-hex", "slot-scene", "slot-bg", "slot-legacy"];

let failures = 0;
function report(ok, name, detail) {
  if (!ok) failures++;
  console.log((ok ? "PASS " : "FAIL ") + name + (detail ? " (" + detail + ")" : ""));
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clone = (o) => JSON.parse(JSON.stringify(o));

// Everything seen across all pages, for v3.
const seen = { offHost: [], errors: [] };

// One context and page. opts: ctx (context options), script (function rewriting the script tag
// of test/catalog.html), catalog (a function answering catalog-v1.json requests), clock (a
// fixed date), url.
async function open(browser, opts = {}) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 1100, height: 860 } }, opts.ctx || {}));
  const t = { ctx, requests: [], errors: [], infos: [], offHost: [] };
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1[:\/])/, (r) => {
    const u = r.request().url();
    if (/^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(u)) return r.fulfill({ status: 200, contentType: "text/css", body: "" });
    t.offHost.push(u); seen.offHost.push(u);
    return r.abort();
  });
  if (opts.script) {
    await ctx.route(/\/test\/(catalog|blog-like)\.html$/, async (route) => {
      const res = await route.fetch();
      const body = opts.script(await res.text());
      await route.fulfill({ response: res, body, headers: Object.assign({}, res.headers(), { "content-type": "text/html" }) });
    });
  }
  // The Hex Machine's address (data-catalog="orange"), answered from the fixture copy.
  if (opts.orange) await ctx.route(RE_ORANGE, async (r) => {
    const res = await r.fetch({ url: CAT_DIR + r.request().url().replace(RE_ORANGE, "").replace(/[?#].*$/, "") });
    await r.fulfill({ response: res, headers: Object.assign({}, res.headers(), { "access-control-allow-origin": "*" }) });
  });
  if (opts.catalog) await ctx.route(/\/catalog-v1\.json(\?|$)/, opts.catalog);
  const page = await ctx.newPage();
  t.page = page;
  if (opts.clock) await page.clock.setFixedTime(new Date(opts.clock));
  page.on("request", (r) => t.requests.push(r.url()));
  page.on("console", (m) => {
    // The browser's own network line for a failed request (the 404 case of v9) is not a
    // console.error call by the page, so it is counted apart.
    if (m.type() === "error" && netLine(m.text())) t.netlog = (t.netlog || 0) + 1;
    else if (m.type() === "error") { t.errors.push(m.text()); seen.errors.push(m.text()); }
    if (m.type() === "info") t.infos.push(m.text());
  });
  page.on("pageerror", (e) => { t.errors.push(String(e)); seen.errors.push(String(e)); });
  await page.goto(opts.url || PAGE, { waitUntil: "load" });
  await page.waitForFunction(() => window.weirdmode && window.weirdmode.set);
  return t;
}
const catReqs = (t) => t.requests.filter((u) => /catalog-v1\.json/.test(u));
// Catalog pictures requested; the page's own original for #slot-hex (catalog/orange-cutout.png)
// is not counted.
const picReqs = (t) => t.requests.filter((u) => u.indexOf(CAT_DIR) === 0 && !/catalog-v1\.json|\/orange-cutout\.png$/.test(u));
const state = (page) => page.evaluate(() => window.weirdmode.catalogState);
async function weird(t, want = "ready") {
  await t.page.evaluate(() => window.weirdmode.set("weird"));
  if (want) await t.page.waitForFunction((w) => window.weirdmode.catalogState.state === w, want, { timeout: 15000 });
  await sleep(700);
}
const slots = (page) => page.evaluate((ids) => {
  const o = {};
  ids.forEach((id) => {
    const e = document.getElementById(id);
    o[id] = { src: e.getAttribute("src"), asset: e.getAttribute("data-weirdmode-asset"), type: e.getAttribute("data-weirdmode-asset-type"),
      label: e.getAttribute("aria-label"), shown: e.offsetWidth > 0 && getComputedStyle(e).display !== "none" };
  });
  return o;
}, SLOTS);
const waitAsset = (page, id, want) => page.waitForFunction(([id, want]) => {
  const v = document.getElementById(id).getAttribute("data-weirdmode-asset");
  return want === null ? v === null : v === want;
}, [id, want], { timeout: 8000 }).then(() => true, () => false);
const shadow = (page, fn, arg) => page.evaluate(([src, arg]) => {
  const root = document.getElementById("weirdmode-controls").shadowRoot;
  return new Function("root", "arg", src)(root, arg);
}, [fn, arg]);
const noCatalogAttr = (html) => html.replace(/ data-catalog="[^"]*"/, "");
const original = { "slot-hex": "catalog/orange-cutout.png" };
const keepsOwn = (s) => SLOTS.every((id) => s[id].src === (original[id] || GIF1) && !s[id].asset);


// The home page's slots: the four catalog-only ones by id, and the corner picture (.head .pic).
const homeSlots = (page) => page.evaluate((ids) => {
  const one = (e) => ({ src: e.getAttribute("src"), asset: e.getAttribute("data-weirdmode-asset"), type: e.getAttribute("data-weirdmode-asset-type"),
    shown: e.offsetWidth > 0 && getComputedStyle(e).display !== "none", right: Math.round(e.getBoundingClientRect().right) });
  const o = {};
  ids.forEach((id) => { o[id] = one(document.getElementById(id)); });
  o.pic = one(document.querySelector(".head .pic"));
  return o;
}, HOME_SLOTS);
const orangeReqs = (t) => t.requests.filter((u) => RE_ORANGE.test(u));
const catSwitches = (p) => shadow(p, `return [...root.querySelectorAll("[data-part^='catalog:']")].map(b => b.textContent.trim());`);
const catSections = (p) => shadow(p, `return [...root.querySelectorAll("[data-act=sec]")].map(b => b.getAttribute("data-sec")).filter(n => /^catalog:/.test(n));`);
const HOME_TYPES = ["catalog:character", "catalog:hex", "catalog:footer", "catalog:scene"];
const HOME_LABELS = ["Characters", "Hexes", "Footers", "Scenes"];
const sameSet = (a, b) => a.length === b.length && b.every((x) => a.includes(x));

// --live: the home page against the real public catalog. Reported, not part of the offline run.
if (LIVE) {
  const browser = await chromium.launch(launchOptions());
  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    const errors = [], bad = [], requests = [];
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text() + " @ " + ((m.location() || {}).url || "")); });
    page.on("pageerror", (e) => errors.push(String(e)));
    page.on("request", (r) => requests.push(r.url()));
    page.on("response", (r) => { if (r.status() >= 400) bad.push(r.status() + " " + r.url()); });
    await page.goto(HOME, { waitUntil: "load" });
    await page.waitForFunction(() => window.weirdmode && window.weirdmode.set);
    await sleep(1200);
    const inNormal = requests.filter((u) => RE_ORANGE.test(u)).length;
    await page.evaluate(() => window.weirdmode.set("weird"));
    await page.waitForFunction(() => /^(ready|failed|empty|unsupported)$/.test(window.weirdmode.catalogState.state), null, { timeout: 20000 }).catch(() => {});
    await sleep(2500);
    const st = await state(page), s = await homeSlots(page);
    report(inNormal === 0 && st.state === "ready" && st.url === ORANGE && st.count > 0,
      "live: Normal asks for nothing from the Hex Machine; Weird reads the public catalog",
      JSON.stringify({ inNormal, state: st.state, count: st.count, dropped: st.dropped, types: st.types }));
    report(["orange-char", "orange-scene", "orange-footer", "pic"].every((k) => s[k].asset && s[k].shown),
      "live: every home page slot shows a Hex Machine picture",
      ["orange-char", "orange-scene", "orange-footer", "pic"].map((k) => k + "=" + s[k].asset).join(", "));
    await page.evaluate(() => window.weirdmode.controls.open("sidebar"));
    await sleep(800);
    const secs = await catSections(page);
    report(sameSet(secs, HOME_TYPES), "live: the sidebar has an expandable row for each of the four types", secs.join(", "));
    report(errors.length === 0 && bad.length === 0, "live: no console error, no failed response", JSON.stringify({ errors, bad }));
    await ctx.close();
  } finally {
    await browser.close();
  }
  console.log(failures ? failures + " live check(s) failed" : "All live checks passed");
  process.exit(failures ? 1 : 0);
}

const browser = await chromium.launch(launchOptions());
try {
  // v1 and v2: Normal first, then Weird.
  {
    const t = await open(browser);
    const p = t.page;
    await sleep(1200);
    const st = await state(p), s = await slots(p);
    const sw = await p.evaluate(() => Object.keys(window.weirdmode.parts.all()).filter((n) => n.indexOf("catalog:") === 0).length);
    report(catReqs(t).length === 0 && picReqs(t).length === 0 && st.state === "waiting" && !s["slot-header"].shown && !s["slot-footer"].shown && sw === 0,
      "v1 Normal is untouched: no catalog or picture request, state waiting, weird-only slots hidden, no catalog switches",
      JSON.stringify({ catalog: catReqs(t).length, pictures: picReqs(t).length, state: st.state, switches: sw }));
    await weird(t);
    const st2 = await state(p);
    await waitAsset(p, "slot-footer", (await p.evaluate(() => document.getElementById("slot-footer").getAttribute("data-weirdmode-asset"))) || "__any");
    const s2 = await slots(p);
    const footers = ["gif-hacker-small", "gif-high-five-once"], hexes = ["hex-sit-crown", "pose-sit"];
    report(catReqs(t).length === 1 && st2.state === "ready" && st2.count === 8 && st2.dropped === 0 &&
      footers.includes(s2["slot-footer"].asset) && s2["slot-footer"].type === "footer" &&
      hexes.includes(s2["slot-hex"].asset) && /^(hex|character)$/.test(s2["slot-hex"].type) &&
      s2["slot-scene"].asset === "gif-walk" && s2["slot-scene"].type === "scene",
      "v2 Weird loads once: one catalog request, ready with 8 kept and 0 dropped, footer, hex and scene slots marked",
      JSON.stringify({ requests: catReqs(t).length, count: st2.count, footer: s2["slot-footer"].asset, hex: s2["slot-hex"].asset, scene: s2["slot-scene"].asset }));
    report(/\. Show the next picture$/.test(s2["slot-footer"].label || "") && !/\.\./.test(s2["slot-footer"].label || ""),
      "v2 a catalog slot's aria-label is the asset's alt plus \"Show the next picture\"", s2["slot-footer"].label);
    await p.screenshot({ path: join(shots, "catalog-weird.png") });
    // Back to Normal: slots released, nothing new requested.
    const before = t.requests.length;
    await p.evaluate(() => window.weirdmode.set("normal"));
    await sleep(500);
    const s3 = await slots(p);
    const fresh = t.requests.slice(before).filter((u) => !/\/orange-cutout\.png$/.test(u));
    report(keepsOwn(s3) && fresh.length === 0, "v2 back to Normal: every slot has its own src again, no new catalog request",
      "new requests " + fresh.length);
    await t.ctx.close();
  }

  // v4 Pin, and v5 per-type switch.
  {
    const t = await open(browser);
    const p = t.page;
    await weird(t);
    const r1 = await p.evaluate(() => window.weirdmode.pin("catalog:footer", "gif-high-five-once"));
    const shown = await waitAsset(p, "slot-footer", "gif-high-five-once");
    const stored = await p.evaluate(() => JSON.parse(localStorage.getItem("weirdmode.pins") || "{}")["catalog:footer"]);
    const r2 = await p.evaluate(() => window.weirdmode.pin("catalog:footer", "nope"));
    const pinsObj = await p.evaluate(() => window.weirdmode.pins());
    await p.reload({ waitUntil: "load" });
    await p.waitForFunction(() => window.weirdmode && window.weirdmode.catalogState.state === "ready", null, { timeout: 15000 }).catch(() => {});
    const after = await waitAsset(p, "slot-footer", "gif-high-five-once");
    report(r1 === "gif-high-five-once" && shown && stored === "gif-high-five-once" && r2 === null && after && pinsObj["catalog:footer"] === "gif-high-five-once",
      "v4 Pin: pin returns the id, the footer shows it, saved under weirdmode.pins, still shown after reload, an unknown id gives null",
      JSON.stringify({ r1, shown, stored, r2, after }));

    // v5
    const hexBefore = (await slots(p))["slot-hex"].asset;
    await p.evaluate(() => window.weirdmode.parts.set("catalog:footer", false));
    const released = await waitAsset(p, "slot-footer", null);
    const s = await slots(p);
    const storedParts = await p.evaluate(() => localStorage.getItem("weirdmode.parts") || "");
    report(released && s["slot-footer"].src === GIF1 && s["slot-hex"].asset === hexBefore && !!hexBefore && /catalog:footer/.test(storedParts) &&
      (await p.evaluate(() => window.weirdmode.parts.get("catalog:footer"))) === false,
      "v5 Per-type switch off: the footer slot gets its own src back, the hex slot is unaffected, saved in weirdmode.parts",
      JSON.stringify({ footer: s["slot-footer"].src.slice(0, 20), hex: s["slot-hex"].asset, storedParts }));
    await p.evaluate(() => window.weirdmode.parts.set("catalog:footer", true));
    const back = await waitAsset(p, "slot-footer", "gif-high-five-once");
    report(back, "v5 Per-type switch on again: the footer slot is picked again");
    await t.ctx.close();
  }

  // v6 Dark.
  {
    const t = await open(browser, { script: (h) => h.replace('data-switch="on"', 'data-switch="on" data-theme="dark"') });
    const p = t.page;
    await weird(t);
    await p.evaluate(() => window.weirdmode.pin("catalog:hex", "hex-sit-crown"));
    await waitAsset(p, "slot-hex", "hex-sit-crown");
    await sleep(300);
    const s = await slots(p);
    report(/stickers\/sleep-space\.png$/.test(s["slot-hex"].src) && s["slot-bg"].src === GIF1 && !s["slot-bg"].asset,
      "v6 Dark: the pinned hex shows its dark variant, the light-only background slot is released",
      JSON.stringify({ hex: s["slot-hex"].src.split("/").slice(-2).join("/"), bg: s["slot-bg"].src.slice(0, 20) }));
    await t.ctx.close();
  }

  // v7 Months.
  {
    const t = await open(browser, { clock: "2026-06-15T12:00:00" });
    const p = t.page;
    await weird(t);
    const s = await slots(p);
    await p.evaluate(() => window.weirdmode.pin("catalog:header", "header-menorah"));
    const pinned = await waitAsset(p, "slot-header", "header-menorah");
    report(s["slot-header"].src === GIF1 && !s["slot-header"].asset && pinned,
      "v7 Months: in June the December header is released, and pinning it shows it anyway", JSON.stringify({ june: s["slot-header"].asset, pinned }));
    await t.ctx.close();
    const t2 = await open(browser, { clock: "2026-12-13T12:00:00" });
    await weird(t2);
    const ok = await waitAsset(t2.page, "slot-header", "header-menorah");
    report(ok, "v7 Months: on 13 December the header shows without a pin");
    await t2.ctx.close();
  }

  // v8 Reduced motion.
  {
    const t = await open(browser, { ctx: { reducedMotion: "reduce" } });
    const p = t.page;
    await weird(t);
    await waitAsset(p, "slot-footer", (await p.evaluate(() => document.getElementById("slot-footer").getAttribute("data-weirdmode-asset"))) || "__any");
    await sleep(500);
    const s = await slots(p);
    const gifs = SLOTS.filter((id) => /\.gif$/.test(s[id].src || ""));
    report(/^data:image\/png/.test(s["slot-footer"].src) && gifs.length === 0,
      "v8 Reduced motion: the footer shows a first-frame PNG, no slot shows a .gif", JSON.stringify({ footer: s["slot-footer"].src.slice(0, 22), gifs }));
    await t.ctx.close();

    const cat = clone(FIXTURE);
    cat.assets.forEach((a) => { if (a.type === "footer") a.still = "sprites/pose-sit.png"; });
    const t2 = await open(browser, { ctx: { reducedMotion: "reduce" }, script: noCatalogAttr });
    await t2.page.evaluate(([c, b]) => window.weirdmode.catalog(c, b), [cat, CAT_DIR]);
    await weird(t2);
    const ok = await t2.page.waitForFunction(() => /sprites\/pose-sit\.png$/.test(document.getElementById("slot-footer").getAttribute("src") || ""), null, { timeout: 8000 }).then(() => true, () => false);
    report(ok, "v8 Reduced motion: with a still in the catalog, the footer shows the still");
    await t2.ctx.close();
  }

  // v9 Failures.
  {
    const hang = createServer(() => { /* never answers */ });
    await new Promise((ok) => hang.listen(0, "127.0.0.1", ok));
    const hangUrl = "http://127.0.0.1:" + hang.address().port + "/catalog-v1.json";
    const cases = [
      { name: "404", want: ["failed", "http-404"], answer: (r) => r.fulfill({ status: 404, contentType: "text/plain", body: "no" }) },
      { name: "not JSON", want: ["failed", "not-json"], answer: (r) => r.fulfill({ status: 200, contentType: "application/json", body: "{" }) },
      { name: "300,000 bytes", want: ["failed", "too-large"], answer: (r) => r.fulfill({ status: 200, contentType: "application/json", body: '{"x":"' + "a".repeat(300000) + '"}' }) },
      { name: "version 2", want: ["unsupported", null], answer: (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(Object.assign(clone(FIXTURE), { version: 2 })) }) },
      // Playwright's WebKit never times out a request it holds unanswered (a real server that never answers does time out there),
      // so on webkit the route hands the request to a local server that never answers.
      { name: "no answer in 8 s", want: ["failed", "timeout"], answer: (r) => ENGINE === "webkit" ? r.continue({ url: hangUrl }) : undefined }
    ];
    for (const c of cases) {
      const t = await open(browser, { catalog: c.answer });
      const p = t.page;
      await p.evaluate(() => window.weirdmode.set("weird"));
      await p.waitForFunction((w) => window.weirdmode.catalogState.state === w, c.want[0], { timeout: 15000 }).catch(() => {});
      await sleep(400);
      const st = await state(p), s = await slots(p);
      const infos = t.infos.filter((m) => /weirdmode: catalog .*catalog-v1\.json.* not used/.test(m));
      report(st.state === c.want[0] && st.error === c.want[1] && keepsOwn(s) && infos.length === 1 && t.errors.length === 0 && catReqs(t).length === 1,
        "v9 Failure, " + c.name + ": state " + c.want[0] + (c.want[1] ? "/" + c.want[1] : "") + ", slots keep their own src, one console.info, no error",
        JSON.stringify({ state: st.state, error: st.error, infos: infos.length, errors: t.errors.length, requests: catReqs(t).length }));
      await t.ctx.close();
    }
    hang.close(); hang.closeAllConnections();
  }

  // v10 Bad assets dropped.
  {
    const good = clone(FIXTURE.assets.find((a) => a.id === "gif-walk"));
    const bad = (id, file, extra) => Object.assign(clone(good), { id, file }, extra || {});
    const cat = Object.assign(clone(FIXTURE), { assets: [good,
      bad("bad-custom", "custom/a.png"), bad("bad-figures", "figures/a.png"), bad("bad-svg", "a.svg"),
      bad("bad-private", "a.png", { public: false }), bad("gif-walk", "a.png")] });
    const t = await open(browser, { script: noCatalogAttr });
    const st = await t.page.evaluate(([c, b]) => window.weirdmode.catalog(c, b), [cat, CAT_DIR]);
    await weird(t);
    const bad_ = t.requests.filter((u) => /\/a\.(png|svg)$/.test(u));
    report(st.state === "ready" && st.count === 1 && st.dropped === 5 && bad_.length === 0,
      "v10 Bad assets dropped: custom, figures, svg, not public and a duplicate id dropped, none requested",
      JSON.stringify({ state: st.state, count: st.count, dropped: st.dropped, requests: bad_.length }));
    await t.ctx.close();
  }

  // v11 the sidebar rows and v12 the pickers.
  {
    const t = await open(browser);
    const p = t.page;
    await weird(t);
    await p.evaluate(() => window.weirdmode.controls.open("sidebar"));
    await sleep(300);
    const sw = await shadow(p, `return [...root.querySelectorAll("[data-part^='catalog:']")].map(b => ({ n: b.getAttribute("data-part"),
      label: b.textContent.trim(), role: b.getAttribute("role"), checked: b.getAttribute("aria-checked"), sub: b.closest(".wm-prow").classList.contains("wm-sub") }));`);
    const want = ["Headers", "Footers", "Hexes", "Characters", "Scenes", "Background pictures", "Classic Orange"];
    const labels = sw.map((x) => x.label);
    report(want.every((w) => labels.includes(w)) && sw.length === want.length && sw.every((x) => x.role === "switch" && x.checked === "true" && x.sub),
      "v11 Level 2: one indented switch per catalog type on this page, labeled from the catalog", labels.join(", "));
    await p.evaluate(() => window.weirdmode.parts.set("catalog:scene", false));
    await sleep(200);
    const sc = await shadow(p, `return root.querySelector("[data-part='catalog:scene']").getAttribute("aria-checked");`);
    await shadow(p, `root.querySelector("[data-part='catalog:scene']").click();`);
    await sleep(200);
    const sc2 = await shadow(p, `return root.querySelector("[data-part='catalog:scene']").getAttribute("aria-checked");`);
    const on2 = await p.evaluate(() => window.weirdmode.parts.get("catalog:scene"));
    report(sc === "false" && sc2 === "true" && on2 === true, "v11 Level 2: aria-checked follows parts.get, and the switch turns the part back on",
      JSON.stringify({ afterSetOff: sc, afterClick: sc2, partOn: on2 }));
    await p.screenshot({ path: join(shots, "catalog-sidebar.png") });

    const secs = await shadow(p, `return [...root.querySelectorAll("[data-act=sec]")].filter(b => /^catalog:/.test(b.getAttribute("data-sec"))).map(b => ({
      n: b.getAttribute("data-sec"), exp: b.getAttribute("aria-expanded"), hidden: root.getElementById(b.getAttribute("aria-controls")).hidden }));`);
    report(secs.length === 7 && secs.every((x) => x.exp === "false" && x.hidden), "v12 Sidebar: one collapsed row per catalog type", secs.map((x) => x.n).join(", "));
    await shadow(p, `root.querySelector("[data-sec='catalog:footer']").click();`);
    await sleep(300);
    const tiles = await shadow(p, `const b = root.querySelector(".wm-pick"); return { hidden: b.hidden, open: root.querySelector("[data-sec='catalog:footer']").getAttribute("aria-expanded"), title: b.querySelector("h2").textContent,
      tiles: [...b.querySelectorAll("[data-act=cat]")].map(x => x.getAttribute("data-v") + "|" + x.textContent.trim()) };`);
    report(!tiles.hidden && tiles.open === "true" && tiles.title === "Footers" && tiles.tiles.length === 3 && tiles.tiles[0] === "|?Rotate", "v12 Sidebar: the Footers picker opens to a Rotate tile and 2 asset tiles", tiles.tiles.join(", "));
    await p.screenshot({ path: join(shots, "catalog-full.png") });
    await shadow(p, `root.querySelector("[data-act=cat][data-v='gif-hacker-small']").click();`);
    await sleep(300);
    const pressed = await shadow(p, `return root.querySelector("[data-act=cat][data-v='gif-hacker-small']").getAttribute("aria-pressed");`);
    const pin1 = await p.evaluate(() => window.weirdmode.pins()["catalog:footer"]);
    await shadow(p, `root.querySelector("[data-act=cat][data-type=footer][data-v='']").click();`);
    await sleep(300);
    const pin2 = await p.evaluate(() => window.weirdmode.pins()["catalog:footer"]);
    const rot = await shadow(p, `return root.querySelector("[data-act=cat][data-type=footer][data-v='']").getAttribute("aria-pressed");`);
    report(pressed === "true" && pin1 === "gif-hacker-small" && pin2 === undefined && rot === "true",
      "v12 Picker: a tile pins its asset and is pressed; Rotate clears the pin", JSON.stringify({ pressed, pin1, pin2: pin2 === undefined ? "none" : pin2, rotate: rot }));
    await t.ctx.close();
  }

  // v13 Inline object.
  {
    const t = await open(browser, { script: noCatalogAttr });
    const p = t.page;
    const st0 = await state(p);
    const st = await p.evaluate(([c, b]) => window.weirdmode.catalog(c, b), [clone(FIXTURE), CAT_DIR]);
    await weird(t);
    const ok = await waitAsset(p, "slot-scene", "gif-walk");
    report(st0.state === "off" && st.state === "ready" && st.url === null && st.count === 8 && catReqs(t).length === 0 && ok,
      "v13 Inline object: ready with no request to catalog-v1.json, pictures from the given base", JSON.stringify({ before: st0.state, state: st.state, requests: catReqs(t).length }));
    const again = await p.evaluate(() => window.weirdmode.catalog("orange"));
    report(again.state === "ready" && t.infos.filter((m) => /catalog already set/.test(m)).length === 1, "v13 The first source set wins; a second call logs one console.info");
    await t.ctx.close();
  }

  // v14 Escaping.
  {
    const evil = "<img src=x onerror=window.__x=1>";
    const cat = Object.assign(clone(FIXTURE), { types: { footer: evil }, assets: [Object.assign(clone(FIXTURE.assets.find((a) => a.id === "gif-hacker-small")), { name: evil })] });
    const t = await open(browser, { script: noCatalogAttr });
    const p = t.page;
    await p.evaluate(([c, b]) => window.weirdmode.catalog(c, b), [cat, CAT_DIR]);
    await weird(t);
    await p.evaluate(() => window.weirdmode.controls.open("sidebar"));
    await sleep(300);
    const side = await shadow(p, `return root.querySelector("[data-part='catalog:footer']").textContent;`);
    await shadow(p, `root.querySelector("[data-sec='catalog:footer']").click();`);
    await sleep(400);
    const full = await shadow(p, `return { head: root.querySelector("[data-sec='catalog:footer']").textContent + "|" + root.querySelector(".wm-pick h2").textContent,
      tile: root.querySelector("[data-act=cat][data-v='gif-hacker-small']").textContent, xs: root.querySelectorAll("img[src='x']").length };`);
    const x = await p.evaluate(() => ({ x: window.__x, imgs: document.querySelectorAll("img[src='x']").length }));
    report(side.indexOf(evil) >= 0 && full.head.indexOf(evil) >= 0 && full.tile.indexOf(evil) >= 0 && x.x === undefined && x.imgs === 0 && full.xs === 0,
      "v14 Escaping: catalog text shows as text in the sidebar rows and the picker, no script ran, no extra img", JSON.stringify({ __x: x.x === undefined ? "undefined" : x.x, imgs: x.imgs + full.xs }));
    await t.ctx.close();
  }

  // v17 Two assets that share one file, in two slots: each slot is marked with its own asset.
  {
    const c = clone(FIXTURE);
    const h = c.assets.find((a) => a.id === "gif-hacker-small"), sc = c.assets.find((a) => a.id === "gif-walk");
    for (const k of ["file", "width", "height", "bytes", "sha256", "frames", "ms", "loop"]) sc[k] = h[k];
    const t = await open(browser, { catalog: (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(c) }) });
    const p = t.page;
    await weird(t);
    await p.evaluate(() => window.weirdmode.pin("catalog:footer", "gif-hacker-small"));
    const ok1 = await waitAsset(p, "slot-footer", "gif-hacker-small"), ok2 = await waitAsset(p, "slot-scene", "gif-walk");
    await sleep(300);
    const s = await slots(p);
    report(ok1 && ok2 && s["slot-footer"].type === "footer" && s["slot-scene"].type === "scene" && s["slot-footer"].src === s["slot-scene"].src,
      "v17 Two assets sharing one file: the footer slot says gif-hacker-small/footer, the scene slot gif-walk/scene",
      JSON.stringify({ footer: s["slot-footer"].asset + "/" + s["slot-footer"].type, scene: s["slot-scene"].asset + "/" + s["slot-scene"].type }));
    await t.ctx.close();
  }

  // w: the home page (index.html), data-catalog="orange", answered from the fixture. 13 December,
  // so the fixture's December header is in season.
  {
    const t = await open(browser, { url: HOME, orange: true, clock: "2026-12-13T12:00:00" });
    const p = t.page;
    await sleep(1200);
    const st = await state(p), s = await homeSlots(p);
    const sw = await p.evaluate(() => Object.keys(window.weirdmode.parts.all()).filter((n) => n.indexOf("catalog:") === 0).length);
    report(orangeReqs(t).length === 0 && st.state === "waiting" && st.url === ORANGE && HOME_SLOTS.every((id) => !s[id].shown && !s[id].asset) &&
      s.pic.src === "demo/rainbow-hex.png" && !s.pic.asset && sw === 0,
      "w1 Home page, Normal: nothing asked of the Hex Machine, state waiting, catalog slots hidden, the corner picture is its own",
      JSON.stringify({ requests: orangeReqs(t).length, state: st.state, shown: HOME_SLOTS.filter((id) => s[id].shown), pic: s.pic.src }));
    await weird(t);
    for (const [id, want] of [["orange-char", "pose-sit"], ["orange-scene", "gif-walk"]]) await waitAsset(p, id, want);
    await p.waitForFunction(() => !!document.getElementById("orange-footer").getAttribute("data-weirdmode-asset") &&
      !!document.querySelector(".head .pic").getAttribute("data-weirdmode-asset"), null, { timeout: 8000 }).catch(() => {});
    const st2 = await state(p), s2 = await homeSlots(p);
    const catReq = t.requests.filter((u) => u === ORANGE).length;
    report(catReq === 1 && st2.state === "ready" && st2.count === 8 &&
      s2["orange-char"].asset === "pose-sit" && s2["orange-scene"].asset === "gif-walk" &&
      ["gif-hacker-small", "gif-high-five-once"].includes(s2["orange-footer"].asset) && /^(hex|character)$/.test(s2.pic.type || "") &&
      HOME_SLOTS.concat("pic").every((id) => s2[id].shown),
      "w2 Home page, Weird: one request to the Hex Machine's catalog; character, scene, footer and corner picture each show one",
      JSON.stringify({ requests: catReq, state: st2.state, char: s2["orange-char"].asset, scene: s2["orange-scene"].asset, footer: s2["orange-footer"].asset, pic: s2.pic.asset }));
    await p.evaluate(() => window.weirdmode.controls.open("sidebar"));
    await sleep(300);
    const labels = await catSwitches(p);
    report(sameSet(labels, HOME_LABELS), "w3 Home page, level 2: a switch for each of the four types the page uses, and no others", labels.join(", "));
    await p.evaluate(() => window.weirdmode.parts.set("catalog:character", false));
    const off = await waitAsset(p, "orange-char", null);
    const sOff = await homeSlots(p);
    await p.evaluate(() => window.weirdmode.parts.set("catalog:character", true));
    const on = await waitAsset(p, "orange-char", "pose-sit");
    report(off && !sOff["orange-char"].shown && on, "w3 Home page, level 2: Characters off hides the character; on again shows it");
    const secs = await catSections(p);
    report(sameSet(secs, HOME_TYPES), "w4 Home page, sidebar: an expandable row for each of the four types", secs.join(", "));
    await shadow(p, `root.querySelector("[data-sec='catalog:footer']").click();`);
    await sleep(300);
    await shadow(p, `root.querySelector("[data-act=cat][data-type=footer][data-v='gif-high-five-once']").click();`);
    const pinned = await waitAsset(p, "orange-footer", "gif-high-five-once");
    report(pinned, "w4 Home page, picker: picking a footer tile shows that footer");
    await p.evaluate(() => { window.weirdmode.pin("catalog:footer", null); window.weirdmode.controls.close && window.weirdmode.controls.close(); });
    // Unpinning lets the slots rotate again, and those picture requests are reported a moment
    // later. Let them land before counting, so only requests made after Normal are counted.
    await sleep(600);
    const before = t.requests.length;
    await p.evaluate(() => window.weirdmode.set("normal"));
    await sleep(500);
    const s3 = await homeSlots(p);
    const fresh = t.requests.slice(before).filter((u) => RE_ORANGE.test(u));
    report(HOME_SLOTS.every((id) => !s3[id].shown && !s3[id].asset) && s3.pic.src === "demo/rainbow-hex.png" && !s3.pic.asset && fresh.length === 0,
      "w5 Home page, back to Normal: catalog slots hidden, the corner picture is its own again, nothing new asked", JSON.stringify({ pic: s3.pic.src, requests: fresh.length, urls: fresh }));
    report(t.errors.length === 0 && t.offHost.length === 0, "w5 Home page: no console error, no request to another host", JSON.stringify({ errors: t.errors.slice(0, 2), offHost: t.offHost.slice(0, 2) }));
    await t.ctx.close();
  }
  {
    const t = await open(browser, { url: HOME, orange: true, clock: "2026-12-13T12:00:00",
      ctx: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } });
    const p = t.page;
    await weird(t);
    await p.waitForFunction(() => ["orange-char", "orange-scene", "orange-footer"].every((id) => document.getElementById(id).getAttribute("data-weirdmode-asset")), null, { timeout: 8000 }).catch(() => {});
    const s = await homeSlots(p);
    const sc = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    report(sc.sw <= sc.cw && HOME_SLOTS.concat("pic").every((id) => s[id].shown && s[id].right <= 390),
      "w6 Home page at 390 px, Weird: every slot shows and fits, no sideways scroll", JSON.stringify(Object.assign(sc, { rights: HOME_SLOTS.map((id) => s[id].right) })));
    await t.ctx.close();
  }
  for (const c of [
    { name: "offline", want: "network", answer: (r) => r.abort("internetdisconnected") },
    { name: "404", want: "http-404", answer: (r) => r.fulfill({ status: 404, contentType: "text/plain", body: "no" }) }
  ]) {
    const t = await open(browser, { url: HOME, orange: true, catalog: c.answer });
    const p = t.page;
    await weird(t, "failed");
    await sleep(1500);
    const st = await state(p), s = await homeSlots(p);
    const infos = t.infos.filter((m) => /weirdmode: catalog .*catalog-v1\.json.* not used/.test(m));
    const visible = await p.evaluate(() => !!document.querySelector(".orange-pics") && document.querySelector(".orange-pics").offsetHeight);
    report(st.state === "failed" && st.error === c.want && HOME_SLOTS.every((id) => !s[id].shown && !s[id].asset) && !visible &&
      /^demo\/orange\/hex-face-[a-z-]+\.png$/.test(s.pic.src) && !s.pic.asset && infos.length === 1 && t.errors.length === 0,
      "w7 Home page, catalog " + c.name + ": slots stay hidden, the corner picture steps through its local Hex Machine hexes, one console.info, no error",
      JSON.stringify({ state: st.state, error: st.error, pic: s.pic.src, infos: infos.length, errors: t.errors.slice(0, 2) }));
    await t.ctx.close();
  }

  // v15 Size.
  {
    const b = readFileSync(join(root, "weirdmode.js"));
    const gz = gzipSync(b, { level: 9 }).length;
    report(b.length <= 319000 && gz <= 93000, "v15 Size: weirdmode.js at most 319,000 bytes, at most 93,000 gzipped", b.length + " bytes, " + gz + " gzipped");
  }

  // v16 Blog-like page.
  {
    const url = BASE + "test/blog-like.html";
    const t0 = await open(browser, { url });
    await sleep(800);
    const plain = await t0.page.evaluate(() => document.body.innerText);
    await t0.ctx.close();
    const t = await open(browser, { url, script: (h) => h.replace('<script src="../weirdmode.js"', '<script src="../weirdmode.js" data-catalog="catalog/catalog-v1.json"') });
    await sleep(800);
    const text = await t.page.evaluate(() => document.body.innerText);
    const st = await state(t.page);
    report(text === plain && catReqs(t).length === 0 && picReqs(t).length === 0 && st.state === "waiting",
      "v16 Blog-like page with data-catalog: in Normal no catalog request and the same text", JSON.stringify({ sameText: text === plain, requests: catReqs(t).length, state: st.state }));
    await t.ctx.close();
  }

  // v3 Offline (over every page above).
  report(seen.offHost.length === 0 && seen.errors.length === 0, "v3 Offline: no request to another host (fonts aside), no page error, no console.error",
    JSON.stringify({ offHost: seen.offHost.slice(0, 3), errors: seen.errors.slice(0, 3) }));
} finally {
  await browser.close();
}
console.log(failures ? failures + " check(s) failed" : "All catalog checks passed");
process.exit(failures ? 1 : 0);
