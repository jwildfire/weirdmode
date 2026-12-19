// Browser checks for the Hex Machine backgrounds file (backgrounds-v1.json beside the catalog).
// Starts nothing itself: serve this folder, then run
//   node tools/check-backgrounds.mjs [base-url]          (default http://127.0.0.1:4897/)
// Uses test/backgrounds.html and the fixture in test/backgrounds/ (made by
// tools/make-backgrounds-fixture.mjs). Needs Playwright with Chromium; point WEIRDMODE_PLAYWRIGHT
// at a node_modules folder that has it. Every request to another host is aborted.
// WEIRDMODE_REAL_BACKGROUNDS=<folder> also loads that folder's backgrounds-v1.json, catalog-v1.json
// and backgrounds/*.png (a Hex Machine checkout), served from the test folder's address.
// Prints PASS/FAIL lines, exits non-zero on any failure.
import { createRequire } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createServer } from "node:http";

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
import { ENGINE, netLine, pickEngine, launchOptions } from "./engine.mjs";
const chromium = pickEngine(loadPlaywright());

const ARGS = process.argv.slice(2);
const BASE = (ARGS.filter((a) => a.indexOf("--") !== 0)[0] || "http://127.0.0.1:4897/").replace(/\/?$/, "/");
const PAGE = BASE + "test/backgrounds.html";
const BG_TEXT = readFileSync(join(root, "test", "backgrounds", "backgrounds-v1.json"), "utf8");
const FIX = JSON.parse(BG_TEXT);
const HOLIDAY13 = ["snowfall", "gift-rain", "holly-jolly", "north-star", "tinsel", "fair-isle", "cocoa-swirl", "sugar-plum",
  "poinsettia-spin", "quilt-snowflakes", "quilt-holly", "quilt-gifts", "quilt-peppermint"];

let failures = 0;
function report(ok, name, detail) {
  if (!ok) failures++;
  console.log((ok ? "PASS " : "FAIL ") + name + (detail ? " (" + detail + ")" : ""));
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clone = (o) => JSON.parse(JSON.stringify(o));
function mut(f) { const d = clone(FIX); f(d); return JSON.stringify(d, null, 1); }

// One context and page. opts: bg (body text for backgrounds-v1.json, or a route function), real
// (a folder whose files answer for test/backgrounds/), script (rewrites the page), ctx.
async function open(browser, opts = {}) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 1000, height: 800 } }, opts.ctx || {}));
  const t = { ctx, requests: [], errors: [], infos: [], offHost: [], netlog: 0 };
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1[:\/])/, (r) => {
    const u = r.request().url();
    if (/^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(u)) return r.fulfill({ status: 200, contentType: "text/css", body: "" });
    t.offHost.push(u);
    return r.abort();
  });
  if (opts.real) {
    await ctx.route(/\/test\/backgrounds\/[^?#]+$/, (r) => {
      const rel = r.request().url().replace(/^.*\/test\/backgrounds\//, "");
      const f = join(opts.real, rel);
      if (!/^[a-z0-9\/._-]+$/.test(rel) || rel.includes("..") || !existsSync(f)) return r.fulfill({ status: 404, body: "" });
      return r.fulfill({ status: 200, body: readFileSync(f), contentType: /\.png$/.test(rel) ? "image/png" : "application/json" });
    });
  }
  if (opts.bg !== undefined) {
    await ctx.route(/\/backgrounds-v1\.json(\?|$)/, typeof opts.bg === "function" ? opts.bg
      : (r) => r.fulfill({ status: 200, contentType: "application/json", body: opts.bg }));
  }
  if (opts.script) {
    await ctx.route(/\/test\/backgrounds\.html$/, async (route) => {
      const res = await route.fetch();
      await route.fulfill({ response: res, body: opts.script(await res.text()), headers: Object.assign({}, res.headers(), { "content-type": "text/html" }) });
    });
  }
  const page = await ctx.newPage();
  t.page = page;
  page.on("request", (r) => t.requests.push(r.url()));
  page.on("console", (m) => {
    if (m.type() === "error" && netLine(m.text())) t.netlog++;
    else if (m.type() === "error") t.errors.push(m.text());
    if (m.type() === "info") t.infos.push(m.text());
  });
  page.on("pageerror", (e) => t.errors.push(String(e)));
  await page.goto(PAGE, { waitUntil: "load" });
  await page.waitForFunction(() => window.weirdmode && window.weirdmode.set);
  return t;
}
const bgReqs = (t) => t.requests.filter((u) => /backgrounds-v1\.json/.test(u));
const picReqs = (t) => t.requests.filter((u) => /\/backgrounds\/[^\/]+\.png/.test(u));
const bstate = (page) => page.evaluate(() => window.weirdmode.backgroundsState);
async function weird(t) {
  await t.page.evaluate(() => window.weirdmode.set("weird"));
  await t.page.waitForFunction(() => ["off", "loading"].indexOf(window.weirdmode.backgroundsState.state) < 0, null, { timeout: 15000 });
  await sleep(300);
  return bstate(t.page);
}
const facts = (page) => page.evaluate(() => {
  const w = window.weirdmode;
  return { list: w.backgrounds.slice(), holiday: w.packs.holiday.backgrounds.slice(), names: w.names };
});
// Asks for a background and waits until it is the one on screen.
async function showAndWait(page, id) {
  await page.evaluate((id) => window.weirdmode.show(id), id);
  await page.waitForFunction((id) => window.weirdmode.current() === id, id, { timeout: 15000 });
  await sleep(1500);
}
const shot = (page) => page.screenshot({ clip: { x: 0, y: 320, width: 1000, height: 300 } });
const same = (a, b) => a.length === b.length && a.equals(b);

const browser = await chromium.launch(launchOptions());
let builtins = null, stillNormal = null, stillReduced = null;
// A digest of the cover picture's still frame, as preview() draws it.
const stillOf = (page) => page.evaluate(async () => {
  const c = document.createElement("canvas"); c.width = 1000; c.height = 600;
  if (!window.weirdmode.preview(c, "test-cover")) return null;
  const h = await crypto.subtle.digest("SHA-256", c.getContext("2d").getImageData(0, 0, 1000, 600).data);
  return [...new Uint8Array(h)].map((x) => x.toString(16).padStart(2, "0")).join("");
});
try {
  // b1 Normal: nothing fetched; no catalog: nothing fetched even in Weird
  {
    const t = await open(browser);
    await sleep(1200);
    const s = await bstate(t.page);
    report(bgReqs(t).length === 0 && s.state === "off", "b1 Normal: no backgrounds request, state off", JSON.stringify(s));
    builtins = await facts(t.page);
    await t.ctx.close();
    const t2 = await open(browser, { script: (h) => h.replace(/ data-catalog="[^"]*"/, "") });
    await t2.page.evaluate(() => window.weirdmode.set("weird"));
    await sleep(1500);
    const s2 = await bstate(t2.page);
    report(bgReqs(t2).length === 0 && s2.state === "off", "b1 No catalog: nothing fetched in Weird, state off", JSON.stringify(s2));
    await t2.ctx.close();
  }

  // b2 The fixture loads
  {
    const t = await open(browser);
    const s = await weird(t);
    const f = await facts(t.page);
    report(s.state === "ready" && s.pictures === 2 && s.recipes === 3 && s.builtin === 1 && s.skipped === 2,
      "b2 Load: ready, 2 pictures, 3 recipes, 1 built-in id left to the built-in, 2 skipped", JSON.stringify(s));
    report(bgReqs(t).length === 1 && bgReqs(t)[0] === BASE + "test/backgrounds/backgrounds-v1.json", "b2 Load: one request, beside the catalog", bgReqs(t).join(", "));
    report(["test-cover", "test-tile", "snowfall", "quilt-holly", "test-weave"].every((id) => f.list.includes(id)) && f.names["test-cover"] === "Test cover",
      "b2 Load: the new ids are in backgrounds and names");
    report(f.list.filter((id) => id === "leaf-storm").length === 1, "b2 Load: leaf-storm stays the built-in one");
    report(await t.page.evaluate(() => window.weirdmode.info("snowfall").name === "Snowfall"), "b2 Load: info() knows a recipe");
    // Recipes draw at once; pictures once fetched and checked.
    for (const id of ["snowfall", "quilt-holly", "test-weave"]) {
      const ok = await t.page.evaluate((id) => { const c = document.createElement("canvas"); c.width = 160; c.height = 90; return window.weirdmode.preview(c, id); }, id);
      report(ok, "b2 Recipe " + id + ": preview draws");
    }
    await showAndWait(t.page, "test-tile");
    await showAndWait(t.page, "test-cover");
    const s2 = await bstate(t.page);
    report(s2.refused.length === 0 && picReqs(t).length === 3, "b2 Pictures: tile and cover shown, 3 files fetched (the tile, its layer, the cover)", picReqs(t).map((u) => u.replace(/^.*\//, "")).join(", "));
    report(picReqs(t).every((u) => u.startsWith(BASE + "test/backgrounds/backgrounds/")), "b2 Pictures: fetched from the catalog's folder only");
    report(picReqs(t).some((u) => /-light\.png$/.test(u)) && !picReqs(t).some((u) => /-dark\.png$/.test(u)), "b2 Pictures: a light page fetches the light look only");
    report(t.errors.length === 0 && t.offHost.length === 0, "b2 Load: no console errors, nothing off host", t.errors.concat(t.offHost).join(" | "));
    // Drift: the cover moves sideways.
    const a = await shot(t.page); await sleep(700); const b = await shot(t.page);
    report(!same(a, b), "b2 Drift: the cover picture moves");
    stillNormal = await stillOf(t.page);
    await t.ctx.close();
  }

  // b3 Dark page: the dark look
  {
    const t = await open(browser, { script: (h) => h.replace(' data-catalog=', ' data-theme="dark" data-catalog=') });
    await weird(t);
    await showAndWait(t.page, "test-cover");
    report(picReqs(t).some((u) => /test-cover-dark\.png$/.test(u)) && !picReqs(t).some((u) => /test-cover-light\.png$/.test(u)), "b3 Dark page: the dark look is fetched, not the light", picReqs(t).map((u) => u.replace(/^.*\//, "")).join(", "));
    await t.ctx.close();
  }

  // b4 Reduced motion: no drift
  {
    const t = await open(browser, { ctx: { reducedMotion: "reduce" } });
    await weird(t);
    await showAndWait(t.page, "test-cover");
    const a = await shot(t.page); await sleep(1200); const b = await shot(t.page);
    report(same(a, b), "b4 Reduced motion: the cover picture stays still");
    // The still frame itself has no drift: it differs from the same frame drawn where motion is allowed.
    stillReduced = await stillOf(t.page);
    report(stillReduced && stillNormal && stillReduced !== stillNormal, "b4 Reduced motion: the still frame has no drift offset (it differs from the normal-motion one)");
    await t.ctx.close();
  }

  // b5 Unknown engine and unknown field: skipped, the rest kept
  {
    const t = await open(browser);
    await weird(t);
    const f = await facts(t.page);
    report(!f.list.includes("test-lava") && !f.list.includes("test-glow"), "b5 Skip: a recipe with an unknown engine, and one with an unknown field, are left out");
    report(await t.page.evaluate(() => window.weirdmode.show("test-lava") === null), "b5 Skip: show() of the skipped recipe does nothing");
    report(t.errors.length === 0, "b5 Skip: no console errors", t.errors.join(" | "));
    await t.ctx.close();
    // A file whose only engine weirdmode lacks: loads, adds nothing.
    const t2 = await open(browser, { bg: mut((d) => { d.engines = ["lava"]; d.pictures = []; d.recipes = d.recipes.filter((r) => r.engine === "lava"); }) });
    const s2 = await weird(t2);
    report(s2.state === "empty" && s2.skipped === 1, "b5 Skip: only unknown engines gives state empty, nothing added", JSON.stringify(s2));
    report(JSON.stringify((await facts(t2.page)).list) === JSON.stringify(builtins.list), "b5 Skip: the background list is the built-in one");
    await t2.ctx.close();
  }

  // b6 Refused files: the state says why, weirdmode behaves as without it
  const REFUSED = [
    ["oversize (65,537 bytes)", BG_TEXT.replace(/\n$/, "") + " ".repeat(65537 - Buffer.byteLength(BG_TEXT) + 1), "too-large"],
    ["not JSON", "{ not json", "not-json"],
    ["wrong format", mut((d) => { d.format = "hexmachine-characters"; }), "invalid"],
    ["wrong version", mut((d) => { d.version = 2; }), "invalid"],
    ["an unknown top-level field", mut((d) => { d.extra = 1; }), "invalid"],
    ["keys out of order", (() => { const d = clone(FIX); const { name, ...rest } = d; return JSON.stringify(Object.assign(rest, { name })); })(), "invalid"],
    ["13 engines", mut((d) => { d.engines = "a b c d e f g h i j k l m".split(" ").map((x) => "e" + x); }), "invalid"],
    ["an engine named constructor", mut((d) => { d.engines.push("constructor"); }), "invalid"],
    ["129 recipes", mut((d) => { for (let i = 0; i < 129; i++) d.recipes.push(Object.assign(clone(d.recipes[2]), { id: "r" + i })); }), "invalid"],
    ["a home that is not https", mut((d) => { d.home = "http://example.com/"; }), "invalid"],
  ];
  for (const [name, text, why] of REFUSED) {
    const t = await open(browser, { bg: text });
    const s = await weird(t);
    const f = await facts(t.page);
    const said = t.infos.filter((m) => /backgrounds file not used/.test(m));
    report(s.state === "failed" && s.reason === why && JSON.stringify(f.list) === JSON.stringify(builtins.list) &&
      JSON.stringify(f.holiday) === JSON.stringify(builtins.holiday) && said.length === 1 && t.errors.length === 0,
      "b6 Refused, " + name + ": failed (" + why + "), lists unchanged, one console note", JSON.stringify(s) + " " + said.join(" | ") + t.errors.join(" | "));
    await t.ctx.close();
  }

  // b7 A bad picture hash: that picture is refused and never shown; the rest still work
  {
    const t = await open(browser, { bg: mut((d) => { d.pictures[0].light.sha256 = "0".repeat(64); d.pictures[0].dark.sha256 = "1".repeat(64); }) });
    const s = await weird(t);
    report(s.state === "ready" && s.pictures === 2, "b7 Bad hash: the file loads (hashes are checked per picture)", JSON.stringify(s));
    const before = await t.page.evaluate(() => window.weirdmode.current());
    await t.page.evaluate(() => window.weirdmode.show("test-cover"));
    await sleep(2500);
    const s2 = await bstate(t.page);
    const cur = await t.page.evaluate(() => window.weirdmode.current());
    report(s2.refused.includes("test-cover") && cur !== "test-cover" && cur === before, "b7 Bad hash: test-cover refused and not shown", JSON.stringify({ refused: s2.refused, cur, before }));
    report(t.infos.some((m) => /background picture test-cover not used \(sha256\)/.test(m)), "b7 Bad hash: one console note says sha256", t.infos.join(" | "));
    report(await t.page.evaluate(() => { const c = document.createElement("canvas"); c.width = 100; c.height = 60; return window.weirdmode.preview(c, "test-cover"); }) === false, "b7 Bad hash: preview() draws nothing for it");
    await showAndWait(t.page, "test-tile");
    report(true, "b7 Bad hash: another picture still shows");
    await t.ctx.close();
  }

  // b8 Other picture faults: wrong byte count, not a PNG, a picture too large for its fit
  {
    const t = await open(browser, { bg: mut((d) => { d.pictures[0].light.bytes += 1; d.pictures[1].light.file = "backgrounds/missing.png"; }) });
    await weird(t);
    await t.page.evaluate(() => { window.weirdmode.show("test-cover"); });
    await sleep(1500);
    await t.page.evaluate(() => { window.weirdmode.show("test-tile"); });
    await sleep(2000);
    const s = await bstate(t.page);
    report(s.refused.includes("test-cover") && s.refused.includes("test-tile") && t.infos.some((m) => /test-cover not used \(bytes\)/.test(m)) && t.infos.some((m) => /test-tile not used \(http-404\)/.test(m)),
      "b8 Pictures: a wrong byte count (bytes) and a missing file (http-404) are refused", JSON.stringify(s.refused) + " " + t.infos.join(" | "));
    await t.ctx.close();
    const t2 = await open(browser, { bg: mut((d) => { d.pictures[1].light.width = 513; }) });
    const s2 = await weird(t2);
    report(s2.state === "ready" && s2.pictures === 1 && s2.skipped === 3, "b8 Pictures: a tile wider than 512 is skipped", JSON.stringify(s2));
    await t2.ctx.close();
  }

  // b9 Missing file: falls back, quietly
  {
    const t = await open(browser, { bg: (r) => r.fulfill({ status: 404, body: "" }) });
    const s = await weird(t);
    const f = await facts(t.page);
    report(s.state === "none" && JSON.stringify(f.list) === JSON.stringify(builtins.list) && JSON.stringify(f.holiday) === JSON.stringify(builtins.holiday),
      "b9 Missing: state none, lists as built in", JSON.stringify(s));
    report(t.errors.length === 0 && !t.infos.some((m) => /backgrounds/.test(m)), "b9 Missing: no console error or note from weirdmode");
    report(await t.page.evaluate(() => window.weirdmode.state !== "normal" && !!window.weirdmode.current()), "b9 Missing: Weird runs with a built-in background");
    await t.ctx.close();
  }

  // b10 A redirect to another host is refused
  // (Playwright's WebKit refuses route.fulfill with a 3xx, so there a real local server does the redirect and the route sends the request to it.)
  {
    const target = "http://localhost:" + new URL(BASE).port + "/test/backgrounds/backgrounds-v1.json";
    const redir = createServer((q, r) => { r.writeHead(302, { location: target, "access-control-allow-origin": "*" }); r.end(); });
    await new Promise((ok) => redir.listen(0, "127.0.0.1", ok));
    const redirUrl = "http://127.0.0.1:" + redir.address().port + "/backgrounds-v1.json";
    const t = await open(browser, { bg: (r) => ENGINE === "webkit" ? r.continue({ url: redirUrl }) : r.fulfill({ status: 302, headers: { location: target } }) });
    const s = await weird(t);
    redir.close();
    report(s.state === "failed" && /redirect|network/.test(s.reason), "b10 Redirect to another host: refused", JSON.stringify(s));
    await t.ctx.close();
  }

  // b11 Holiday pack: the listed recipe ids and the pictures tagged holiday, nothing else
  {
    const t = await open(browser);
    await weird(t);
    const f = await facts(t.page);
    const added = f.holiday.filter((id) => !builtins.holiday.includes(id));
    report(JSON.stringify(f.holiday.slice(0, builtins.holiday.length)) === JSON.stringify(builtins.holiday), "b11 Holiday: the built-in eleven stay first");
    report(JSON.stringify(added.sort()) === JSON.stringify(["quilt-holly", "snowfall", "test-cover"]), "b11 Holiday: adds snowfall, quilt-holly and the holiday-tagged picture only", added.join(", "));
    await t.ctx.close();
    // All thirteen listed ids, and look-alikes that are not listed.
    const t2 = await open(browser, { bg: mut((d) => {
      const r = d.recipes[2];
      d.recipes = HOLIDAY13.concat(["quilt-stars", "snowfall-2", "holly"]).map((id) => Object.assign(clone(r), { id }));
      d.pictures[1].tags = ["christmas"];
    }) });
    await weird(t2);
    const f2 = await facts(t2.page);
    const add2 = f2.holiday.filter((id) => !builtins.holiday.includes(id));
    report(HOLIDAY13.every((id) => add2.includes(id)) && add2.length === 14 && add2.includes("test-cover"),
      "b11 Holiday: all 13 listed recipe ids join, and no other recipe", add2.join(", "));
    await t2.page.evaluate(() => window.weirdmode.pack("holiday"));
    await sleep(300);
    const p = await t2.page.evaluate(() => window.weirdmode.pack());
    report(p === "holiday", "b11 Holiday: the pack can be chosen");
    await t2.ctx.close();
    // Chosen before the file arrives: the cycle gains them too.
    const t3 = await open(browser, { script: (h) => h.replace(' data-catalog=', ' data-pack="holiday" data-catalog=') });
    await weird(t3);
    const seen = new Set();
    for (let i = 0; i < 30; i++) { seen.add(await t3.page.evaluate(() => window.weirdmode.nextBackground())); }
    report(seen.has("snowfall") && seen.has("quilt-holly") && !seen.has("test-weave"), "b11 Holiday: a page in the Holiday pack cycles through the new ones", [...seen].join(", "));
    await t3.ctx.close();
  }

  // b12 Optional: the real files
  if (process.env.WEIRDMODE_REAL_BACKGROUNDS) {
    const d = resolve(process.env.WEIRDMODE_REAL_BACKGROUNDS);
    const want = JSON.parse(readFileSync(join(d, "backgrounds-v1.json"), "utf8"));
    const t = await open(browser, { real: d });
    const s = await weird(t);
    const known = new Set(builtins.list);
    const newRec = want.recipes.filter((r) => !known.has(r.id)), newPic = want.pictures.filter((p) => !known.has(p.id));
    report(s.state === "ready" && s.recipes === newRec.length && s.pictures === newPic.length && s.skipped === 0,
      "b12 Real files: ready, " + newPic.length + " pictures and " + newRec.length + " recipes, none skipped", JSON.stringify(s));
    const f = await facts(t.page);
    const tagged = newPic.filter((p) => p.tags.includes("holiday")).map((p) => p.id);
    report(HOLIDAY13.every((id) => f.holiday.includes(id)) && tagged.every((id) => f.holiday.includes(id)),
      "b12 Real files: the Holiday pack has the 13 recipes and " + tagged.length + " holiday pictures");
    const bad = [];
    for (const p of newPic) {
      await t.page.evaluate((id) => window.weirdmode.show(id), p.id);
      try { await t.page.waitForFunction((id) => window.weirdmode.current() === id || window.weirdmode.backgroundsState.refused.includes(id), p.id, { timeout: 15000 }); }
      catch (e) { bad.push(p.id + ":timeout"); continue; }
      if ((await bstate(t.page)).refused.includes(p.id)) bad.push(p.id);
    }
    report(bad.length === 0, "b12 Real files: every picture passes its checks and shows", bad.join(", ") + " " + t.infos.join(" | "));
    for (const r of newRec) {
      const ok = await t.page.evaluate((id) => { const c = document.createElement("canvas"); c.width = 160; c.height = 90; return window.weirdmode.preview(c, id); }, r.id);
      if (!ok) bad.push("recipe " + r.id);
    }
    report(bad.length === 0, "b12 Real files: every recipe draws", bad.join(", "));
    report(t.errors.length === 0 && t.offHost.length === 0, "b12 Real files: no console errors, nothing off host", t.errors.concat(t.offHost).join(" | "));
    await t.ctx.close();
  } else console.log("NOTE b12 Real files not checked (WEIRDMODE_REAL_BACKGROUNDS not set)");
} finally {
  await browser.close();
}
console.log(failures ? failures + " FAILED" : "ALL PASSED");
process.exit(failures ? 1 : 0);
