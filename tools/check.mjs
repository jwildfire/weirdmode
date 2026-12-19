// Browser checks for weirdmode. Starts nothing itself: serve this folder first, then run
//   node tools/check.mjs [base-url]          (default http://127.0.0.1:4897/)
// Needs Playwright with Chromium. If it is not installed next to this folder, point
// WEIRDMODE_PLAYWRIGHT at a node_modules folder (or any file inside a project) that has it.
// Prints PASS/FAIL lines, saves screenshots to shots/, exits non-zero on any failure.
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const shots = resolve(here, "..", "shots");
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
import { ENGINE, SHIFT_TAB, TAB, launchOptions, pickEngine } from "./engine.mjs";
const chromium = pickEngine(loadPlaywright());

const BASE = (process.argv[2] || "http://127.0.0.1:4897/").replace(/\/?$/, "/");
const DEMO = BASE + "index.html";
const PLAIN = BASE + "test/plain-site.html";

let failures = 0;
function report(ok, name, detail) {
  if (!ok) failures++;
  console.log((ok ? "PASS " : "FAIL ") + name + (detail ? " (" + detail + ")" : ""));
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Count requestAnimationFrame calls, to prove the animation has really stopped, and the
// canvases that get a WebGL context, to prove the tiles share one.
const RAF_COUNTER = () => {
  window.__raf = 0;
  window.__gl = 0;
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (f) => { window.__raf++; return raf(f); };
  const seen = new WeakSet(), get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, o) {
    const c = get.call(this, type, o);
    if (c && /webgl/.test(String(type)) && !seen.has(this)) { seen.add(this); window.__gl++; }
    return c;
  };
};

// Count the intervals that are running, to prove there are none in Normal.
const TIMER_COUNTER = () => {
  window.__timers = new Set();
  const si = window.setInterval.bind(window), ci = window.clearInterval.bind(window);
  window.setInterval = (f, ms, ...a) => { const id = si(f, ms, ...a); window.__timers.add(id); return id; };
  window.clearInterval = (id) => { window.__timers.delete(id); return ci(id); };
};

// Pretend the tab is hidden (or visible again): what a browser does when the tab is switched.
const setHidden = (page, hidden) => page.evaluate((h) => {
  Object.defineProperty(document, "hidden", { configurable: true, get: () => h });
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (h ? "hidden" : "visible") });
  document.dispatchEvent(new Event("visibilitychange"));
}, hidden);

// rAF calls over a stretch of time.
async function framesOver(page, ms) {
  const a = await page.evaluate(() => window.__raf);
  await sleep(ms);
  return (await page.evaluate(() => window.__raf)) - a;
}

// Scroll the demo so that no tile is on screen: a short window at the top of the page.
async function gridOff(page, width) {
  await page.setViewportSize({ width, height: 380 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await sleep(250);
  return page.evaluate(() => [...document.querySelectorAll(".tile canvas")].filter((c) => { const r = c.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }).length);
}

// A sample of pixels from each named tile canvas.
const sampleTiles = (page, ids) => page.evaluate((ids) => ids.map((id) => {
  const c = document.querySelector('.tile[data-id="' + id + '"] canvas');
  const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
  const out = [];
  for (let i = 0; i < d.length; i += 4 * 37) out.push(d[i], d[i + 1], d[i + 2], d[i + 3]);
  return out;
}), ids);
const blank = (px) => { let lit = 0, mn = 255, mx = 0; for (let i = 0; i < px.length; i += 4) { if (px[i + 3] > 200) lit++; for (let k = 0; k < 3; k++) { mn = Math.min(mn, px[i + k]); mx = Math.max(mx, px[i + k]); } } return !(lit / (px.length / 4) > 0.9 && mx - mn > 20); };

// The home page no longer has a background grid of its own: the standard controls replaced it.
// The checks of the live-thumbnail API build the same grid on the home page through
// weirdmode.thumbnails(), as any site could: the 30 that cycle, the rest, then the seasonal ones.
const addTileBench = (page) => page.evaluate(() => {
  const wm = window.weirdmode, sec = document.createElement("section");
  sec.id = "bench"; sec.className = "card";
  sec.innerHTML = "<style>#bench ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:10px}" +
    "#bench .tile{display:flex;flex-direction:column;width:100%;padding:0;border:2px solid #999;border-radius:12px;background:none;min-height:0}" +
    "#bench canvas{display:block;width:100%;height:auto;aspect-ratio:16/10}</style>" +
    '<h3>Backgrounds</h3><ul id="cycle"></ul><h3>More</h3><ul id="more"></ul><h3>Seasonal</h3><ul id="seasonal"></ul>';
  document.querySelector("main").appendChild(sec);
  const seasonal = wm.seasonal, rest = wm.backgrounds.filter((id) => wm.picks.indexOf(id) < 0 && seasonal.indexOf(id) < 0), items = [];
  const add = (list, id) => {
    const li = document.createElement("li"), b = document.createElement("button"), c = document.createElement("canvas");
    b.type = "button"; b.className = "tile"; b.setAttribute("data-id", id);
    c.width = 160; c.height = 100;
    b.appendChild(c); li.appendChild(b); document.getElementById(list).appendChild(li);
    items.push({ canvas: c, id });
  };
  wm.picks.forEach((id) => add("cycle", id));
  rest.forEach((id) => add("more", id));
  seasonal.forEach((id) => add("seasonal", id));
  window.demoTiles = wm.thumbnails(items, {
    ondraw: (c) => c.parentNode.setAttribute("data-drawn", "yes"),
    onfail: (c) => c.parentNode.setAttribute("data-drawn", "no")
  });
});

// The standard controls live in a shadow root on #weirdmode-controls.
const ctlState = (page) => page.evaluate(() => {
  const h = document.getElementById("weirdmode-controls"), R = h && h.shadowRoot;
  const q = (s) => R && R.querySelector(s);
  let a = document.activeElement;
  while (a && a.shadowRoot && a.shadowRoot.activeElement) a = a.shadowRoot.activeElement;
  return {
    level: weirdmode.controls.level, mode: weirdmode.get(), host: !!h,
    side: !!q(".wm-side") && !q(".wm-side").hidden, pick: !!q(".wm-pick") && !q(".wm-pick").hidden,
    open: R ? [...R.querySelectorAll("[data-act=sec][aria-expanded=true]")].map((b) => b.getAttribute("data-sec")) : [],
    now: q(".wm-now") ? q(".wm-now").textContent : null,
    marked: R ? [...R.querySelectorAll("[data-act=bg][aria-current=true]")].map((b) => b.getAttribute("data-id")) : [],
    active: a ? (a.id || a.getAttribute("data-act") || a.className || a.tagName) : null
  };
});

function watchErrors(page) {
  const errors = [];
  // The features page names one picture that does not exist, on purpose; its 404 is expected. So is the
  // catalog fixture's: it has no backgrounds file beside it.
  page.on("console", (m) => { if (m.type() === "error" && !/missing-picture|\/backgrounds-v1\.json/.test((m.location() || {}).url || "")) errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(String(e)));
  return errors;
}

// A few thousand bytes from the weirdmode canvas, for "did it change" checks.
async function sampleCanvas(page) {
  return page.evaluate(() => {
    const c = document.getElementById("weirdmode-canvas");
    if (!c) return null;
    const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    const out = [];
    for (let i = 0; i < d.length; i += 97) out.push(d[i]);
    return out;
  });
}
function changed(a, b) {
  let n = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++;
  return n;
}

// Screenshot maths runs in a blank page: PNG decoding without extra packages.
let lab;
async function imgCompare(a, b) {
  return lab.evaluate(async ([a, b]) => {
    const load = (s) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = "data:image/png;base64," + s; });
    const [ia, ib] = await Promise.all([load(a), load(b)]);
    const px = (i) => { const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const x = c.getContext("2d"); x.drawImage(i, 0, 0); return x.getImageData(0, 0, i.width, i.height).data; };
    const da = px(ia), db = px(ib);
    if (da.length !== db.length) return { size: false, frac: 1, mean: 255 };
    let diff = 0, sum = 0, n = da.length / 4;
    for (let i = 0; i < da.length; i += 4) {
      const d = Math.max(Math.abs(da[i] - db[i]), Math.abs(da[i + 1] - db[i + 1]), Math.abs(da[i + 2] - db[i + 2]));
      sum += d;
      if (d > 24) diff++;
    }
    return { size: true, frac: diff / n, mean: sum / n };
  }, [a.toString("base64"), b.toString("base64")]);
}

// Text contrast with the overlay on. Text and background pixels are found in the plain
// screenshot (dark core of the glyphs, white around them); the same pixels are then read in
// the Weird screenshot. Each 24 px tile gives a WCAG contrast ratio of its text against its
// own background; returns the worst tile and the 10th percentile.
async function textContrast(before, after) {
  return lab.evaluate(async ([a, b]) => {
    const load = (s) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = "data:image/png;base64," + s; });
    const [ia, ib] = await Promise.all([load(a), load(b)]);
    const px = (i) => { const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const x = c.getContext("2d"); x.drawImage(i, 0, 0); return x.getImageData(0, 0, i.width, i.height).data; };
    const da = px(ia), db = px(ib), W = ia.width, H = ia.height;
    const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    const L = (d, o) => 0.2126 * lin(d[o]) + 0.7152 * lin(d[o + 1]) + 0.0722 * lin(d[o + 2]);
    const T = 24, ratios = [];
    for (let ty = 0; ty < H; ty += T) for (let tx = 0; tx < W; tx += T) {
      let ts = 0, tn = 0, bs = 0, bn = 0;
      for (let y = ty; y < Math.min(H, ty + T); y++) for (let x = tx; x < Math.min(W, tx + T); x++) {
        const o = (y * W + x) * 4, l0 = L(da, o);
        if (l0 < 0.03) { ts += L(db, o); tn++; } else if (l0 > 0.9) { bs += L(db, o); bn++; }
      }
      if (tn >= 6 && bn >= 40) {
        const lt = ts / tn, lb = bs / bn;
        ratios.push((Math.max(lt, lb) + 0.05) / (Math.min(lt, lb) + 0.05));
      }
    }
    ratios.sort((p, q) => p - q);
    return { tiles: ratios.length, min: ratios[0], p10: ratios[Math.floor(ratios.length * 0.1)] };
  }, [before.toString("base64"), after.toString("base64")]);
}

const browser = await chromium.launch(launchOptions());
// Since 0.15.0 the library draws the Light, Dark, Weird hexes unless a page asks for another style (0.12.0 to 0.14.0:
// the one-button toggle). The checks in this file were written for the two-part switch, so every page they load is
// served with data-switch-style="segments" on its weirdmode script tag, and scripts added by the checks get it too.
// The hexes (the default) are checked in check-modes.mjs, the toggle in check-toggle.mjs and check-switch-style.mjs.
// A tag that still says data-switch-style="modes" has that taken off first, so it gets segments too.
const seg = (html) => html.replace(/(<script src="(?:\.\.\/)?weirdmode\.js[^"]*"[^>]*?) data-switch-style="modes"/g, "$1")
  .replace(/<script src="(\.\.\/)?weirdmode\.js([^"]*)"(?![^>]*data-switch-style)/g, (m) => m + ' data-switch-style="segments"');
const SEG_INIT = () => {
  const add = (n) => { if (n && n.tagName === "SCRIPT" && /weirdmode\.js/.test(n.getAttribute("src") || "") && !n.hasAttribute("data-switch-style")) n.setAttribute("data-switch-style", "segments"); return n; };
  for (const k of ["appendChild", "insertBefore"]) { const o = Node.prototype[k]; Node.prototype[k] = function (n) { add(n); return o.apply(this, arguments); }; }
};
// The title fonts come from Google Fonts. The checks never contact it: the requests are
// answered here with an empty stylesheet, and the checks only look at whether they were made.
{
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (o) => {
    const c = await newContext(o);
    await c.addInitScript(SEG_INIT);
    await c.route(/^http:\/\/127\.0\.0\.1[:\d]*\/[^?#]*\.html(\?|#|$)/, async (r) => {
      const res = await r.fetch();
      await r.fulfill({ response: res, body: seg(await res.text()), headers: Object.assign({}, res.headers(), { "content-type": "text/html" }) });
    });
    await c.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//, (r) => r.fulfill({ status: 200, contentType: "text/css", body: "" }));
    // The home page has data-catalog="orange": the Hex Machine's catalog and pictures are
    // answered from the fixture copy in test/catalog/, so the checks stay offline.
    await c.route(/^https:\/\/jwildfire\.github\.io\/hexmachine\//, async (r) => {
      const rest = r.request().url().replace(/^https:\/\/jwildfire\.github\.io\/hexmachine\//, "").replace(/[?#].*$/, "");
      const res = await r.fetch({ url: BASE + "test/catalog/" + rest });
      await r.fulfill({ response: res, headers: Object.assign({}, res.headers(), { "access-control-allow-origin": "*" }) });
    });
    return c;
  };
}
try {
  lab = await browser.newPage();

  // a + b: the demo page, Normal then Weird.
  {
    const ctx = await browser.newContext({ viewport: { width: 1100, height: 800 } });
    await ctx.addInitScript(RAF_COUNTER);
    const page = await ctx.newPage();
    const errors = watchErrors(page);
    // ?getweird=off: the home page opens in Normal on every load unless told not to (its Get weird skit); this
    // section checks the library's own saved choice across a reload, so it asks the page to respect it.
    await page.goto(DEMO + "?getweird=off", { waitUntil: "load" });
    await sleep(300);
    report(errors.length === 0, "a. demo page loads with no console errors", errors.join(" | "));
    const sw = await page.locator("#weirdmode-switch").count();
    const swButtons = await page.locator("#weirdmode-switch button[aria-pressed]").count();
    report(sw === 1 && swButtons === 2, "a. floating switch present with two aria-pressed buttons");
    const mode0 = await page.evaluate(() => [document.documentElement.getAttribute("data-weirdmode"), window.weirdmode.get()]);
    report(mode0[0] === "normal" && mode0[1] === "normal", "a. default mode is normal", mode0.join(","));
    await sleep(500);
    const r1 = await page.evaluate(() => [!!document.getElementById("weirdmode-canvas"), window.weirdmode.frames, window.weirdmode.state]);
    report(!r1[0] && r1[1] === 0 && r1[2] === "normal", "a. normal: no full-page canvas, no background frames", "canvas " + r1[0] + ", frames " + r1[1]);
    const ver = await page.evaluate(() => [(/[?&]v=([0-9.]+)/.exec(document.getElementById("weirdmode-script").getAttribute("src")) || [])[1], window.weirdmode.version]);
    report(ver[0] === ver[1], "a. the script version in index.html matches the library", "index.html ?v=" + ver[0] + ", weirdmode.version " + ver[1]);
    await page.screenshot({ path: join(shots, "a-demo-normal.png") });

    // Keyboard: Tab to the switch's Weird button and press Enter.
    await page.locator("#weirdmode-switch button.wm-weird").focus();
    await page.keyboard.press("Enter");
    await sleep(100);
    const kb = await page.evaluate(() => [window.weirdmode.get(), document.querySelector("#weirdmode-switch").shadowRoot.querySelector(".wm-weird").getAttribute("aria-pressed")]);
    report(kb[0] === "weird" && kb[1] === "true", "b. switch works from the keyboard, aria-pressed follows", kb.join(","));

    const attr = await page.evaluate(() => document.documentElement.getAttribute("data-weirdmode"));
    report(attr === "weird", "b. set weird -> data-weirdmode=\"weird\"");
    await sleep(400);
    const s1 = await sampleCanvas(page);
    await sleep(500);
    const s2 = await sampleCanvas(page);
    report(!!s1 && !!s2 && changed(s1, s2) > 0, "b. canvas exists and its pixels change over 500 ms", s1 && s2 ? changed(s1, s2) + " of " + s1.length + " samples changed" : "no canvas");
    const bgName = await page.evaluate(() => window.weirdmode.current());
    await page.screenshot({ path: join(shots, "b-demo-weird.png") });

    await page.reload({ waitUntil: "load" });
    await sleep(300);
    const after = await page.evaluate(() => [document.documentElement.getAttribute("data-weirdmode"), !!document.getElementById("weirdmode-canvas"), window.weirdmode.current()]);
    report(after[0] === "weird" && after[1], "b. reload keeps weird", after.slice(0, 2).join(","));
    report(after[2] === bgName, "b. reload keeps the same background", bgName + " -> " + after[2]);

    await page.evaluate(() => window.weirdmode.set("normal"));
    await addTileBench(page);
    const gone = await page.evaluate(() => [!!document.getElementById("weirdmode-canvas"), !!document.getElementById("weirdmode-style"), document.querySelectorAll("#weirdmode-canvas").length, window.weirdmode.state]);
    report(!gone[0] && !gone[1] && gone[2] === 0, "b. set normal removes the canvas and the injected style", "canvas " + gone[0] + ", style " + gone[1]);
    const onScreen = await gridOff(page, 1100);
    const qOff = await framesOver(page, 700);
    report(onScreen === 0 && qOff === 0, "b. normal with the tile grid off screen: no animation frames", "tiles on screen " + onScreen + ", calls over 700 ms: " + qOff);
    await page.setViewportSize({ width: 1100, height: 800 });
    const bodyBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    report(bodyBg !== "rgba(0, 0, 0, 0)", "b. page background restored in normal", bodyBg);
    report(errors.length === 0, "b. no console errors during weird and back", errors.join(" | "));
    await ctx.close();
  }

  // c: a page not built for weirdmode, with the library added over it as a site owner could.
  {
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
    await ctx.addInitScript(RAF_COUNTER);
    const page = await ctx.newPage();
    const errors = watchErrors(page);
    await page.goto(PLAIN, { waitUntil: "load" });
    await page.mouse.move(0, 0);
    const original = await page.screenshot({ path: join(shots, "c-plain-before.png") });
    const textBox = await page.locator("#text").boundingBox();
    const clip = { x: Math.floor(textBox.x), y: Math.floor(textBox.y), width: Math.ceil(textBox.width), height: Math.ceil(textBox.height) };
    const textBefore = await page.screenshot({ clip });

    await page.evaluate((src) => {
      const s = document.createElement("script");
      s.src = src;
      s.setAttribute("data-layer", "over"); s.setAttribute("data-start", "weird");
      s.setAttribute("data-remember", "off"); s.setAttribute("data-switch", "weird-only");
      document.head.appendChild(s);
    }, BASE + "weirdmode.js");
    await page.waitForFunction(() => window.weirdmode && window.weirdmode.state === "running", null, { timeout: 5000 });
    await sleep(600);
    const info = await page.evaluate(() => [document.documentElement.getAttribute("data-weirdmode"), window.weirdmode.layer, getComputedStyle(document.getElementById("weirdmode-canvas")).mixBlendMode, !!document.getElementById("weirdmode-switch")]);
    report(info[0] === "weird" && info[1] === "over" && info[3], "c. script tag with over / start weird / no saving / weird-only switch: weird on, over the page, switch shown", info.join(", "));
    const weirdShot = await page.screenshot({ path: join(shots, "c-plain-weird.png") });
    const cmp = await imgCompare(original, weirdShot);
    report(cmp.frac > 0.3, "c. the overlay visibly changes the viewport", (cmp.frac * 100).toFixed(1) + "% of pixels changed");

    const textAfter = await page.screenshot({ clip });
    const con = await textContrast(textBefore, textAfter);
    report(con.tiles > 10 && con.p10 >= 4.5 && con.min >= 3, "c. body text stays readable (WCAG ratio per 24 px tile: 10th percentile >= 4.5, worst >= 3)",
      con.tiles + " tiles, 10th percentile " + (con.p10 || 0).toFixed(2) + ", worst " + (con.min || 0).toFixed(2));

    await page.evaluate(() => { window.__clicked = 0; document.getElementById("link").addEventListener("click", (e) => { e.preventDefault(); window.__clicked++; }); });
    const hit = await page.evaluate(() => { const r = document.getElementById("link").getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2).id; });
    await page.click("#link", { timeout: 3000 });
    const clicked = await page.evaluate(() => window.__clicked);
    report(hit === "link" && clicked === 1, "c. link still clickable through the overlay", "hit " + hit + ", clicks " + clicked);
    await page.click("#field", { timeout: 3000 });
    await page.keyboard.type("hello");
    const val = await page.evaluate(() => [document.getElementById("field").value, document.activeElement.id]);
    report(val[0] === "hello" && val[1] === "field", "c. form field still clickable and typable", val.join(", "));

    // Put the page back as it was: empty field, nothing focused. Then turn Weird off.
    await page.evaluate(() => { const f = document.getElementById("field"); f.value = ""; document.activeElement.blur(); });
    await page.mouse.move(0, 0);
    await page.evaluate(() => window.weirdmode.set("normal"));
    await sleep(300);
    const left = await page.evaluate(() => ({
      mode: window.weirdmode.get(),
      canvas: document.querySelectorAll("canvas").length,
      sw: !!document.getElementById("weirdmode-switch"),
      style: !!document.getElementById("weirdmode-style")
    }));
    report(left.mode === "normal" && left.canvas === 0 && !left.sw && !left.style, "c. set(\"normal\") leaves no canvas, style or switch", JSON.stringify(left));
    const r0 = await page.evaluate(() => window.__raf);
    await sleep(700);
    const r1 = await page.evaluate(() => window.__raf);
    report(r1 === r0, "c. no animation frames after turning off", "calls over 700 ms: " + (r1 - r0));
    const restored = await page.screenshot({ path: join(shots, "c-plain-after.png") });
    const back = await imgCompare(original, restored);
    report(back.size && back.frac < 0.001 && back.mean < 0.5, "c. page looks exactly as before", (back.frac * 100).toFixed(3) + "% pixels differ, mean diff " + back.mean.toFixed(3));
    const saved = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.indexOf("weirdmode") === 0));
    report(saved.length === 0, "c. data-remember=\"off\" saves nothing in the site's storage", saved.join(","));
    report(errors.length === 0, "c. no console errors on the plain page", errors.join(" | "));
    await ctx.close();
  }

  // d: reduced motion shows a still frame.
  {
    const ctx = await browser.newContext({ viewport: { width: 900, height: 700 }, reducedMotion: "reduce" });
    await ctx.addInitScript(RAF_COUNTER);
    const page = await ctx.newPage();
    const errors = watchErrors(page);
    await page.goto(DEMO + "?weirdmode=weird", { waitUntil: "load" });
    await sleep(300);
    const s1 = await sampleCanvas(page);
    await sleep(800);
    const s2 = await sampleCanvas(page);
    const st = await page.evaluate(() => window.weirdmode.state);
    report(!!s1 && !!s2 && changed(s1, s2) === 0 && st === "still", "d. reduced motion: a still frame that does not change", "state " + st + (s1 && s2 ? ", " + changed(s1, s2) + " samples changed" : ""));
    const lit = s1 ? s1.filter((v) => v > 20).length / s1.length : 0;
    report(lit > 0.2, "d. the still frame is a picture, not blank", (lit * 100).toFixed(0) + "% of samples lit");
    await page.screenshot({ path: join(shots, "d-reduced-motion.png") });
    await addTileBench(page);
    await page.locator("#cycle").scrollIntoViewIfNeeded();
    await page.waitForFunction(() => document.querySelectorAll("#cycle .tile[data-drawn]").length >= 6, null, { timeout: 10000 }).catch(() => {});
    await sleep(800);
    const ids = await page.evaluate(() => [...document.querySelectorAll("#cycle .tile[data-drawn=yes]")].slice(0, 6).map((t) => t.getAttribute("data-id")));
    const t1 = await sampleTiles(page, ids);
    // Under reduced motion the tile loop paints one still per visible tile, at most one new tile a frame, then
    // stops. How long that takes depends on how many tiles are on screen and how fast the machine is, so a fixed
    // window right after the first six were drawn sometimes caught the last few stills (the old flake). Wait
    // until the calls stop (zero in a 400 ms window, up to 10 s), then require none in the next 800 ms.
    let settle = 0, ms = 0;
    for (; ms < 10000; ms += 400) { const n = await framesOver(page, 400); settle += n; if (n === 0) break; }
    const dFrames = await framesOver(page, 800);
    const t2 = await sampleTiles(page, ids);
    const still = t1.every((a, i) => changed(a, t2[i]) === 0), notBlank = t1.filter((a) => !blank(a)).length;
    report(ids.length === 6 && still && notBlank === 6 && ms < 10000 && dFrames === 0, "d. reduced motion: tiles are still pictures, not blank, and nothing loops",
      notBlank + " of " + ids.length + " not blank, unchanged " + still + ", rAF calls while the last stills were painted " + settle + ", then over 800 ms " + dFrames);
    report(errors.length === 0, "d. no console errors", errors.join(" | "));
    await ctx.close();
  }

  // e: phone width.
  {
    const ctx = await browser.newContext({ viewport: { width: 375, height: 700 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    for (const m of ["normal", "weird"]) {
      await page.goto(DEMO + "?weirdmode=" + m, { waitUntil: "load" });
      await addTileBench(page);
      await sleep(300);
      const r = await page.evaluate(() => {
        const b = document.getElementById("weirdmode-switch").getBoundingClientRect();
        return { sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, l: b.left, t: b.top, r: b.right, b: b.bottom, vw: innerWidth, vh: innerHeight };
      });
      report(r.sw <= r.cw, "e. 375 px, " + m + ": no horizontal scroll (page with the tile grid)", "scrollWidth " + r.sw + ", clientWidth " + r.cw);
      report(r.l >= 0 && r.t >= 0 && r.r <= r.vw && r.b <= r.vh, "e. 375 px, " + m + ": switch fully on screen", [r.l, r.t, r.r, r.b].map(Math.round).join(","));
      await page.screenshot({ path: join(shots, "e-375-" + m + ".png") });
    }
    const cols = await page.evaluate(() => {
      const tiles = [...document.querySelectorAll("#cycle .tile")];
      const lefts = new Set(tiles.map((t) => Math.round(t.getBoundingClientRect().left)));
      const over = tiles.filter((t) => t.getBoundingClientRect().right > innerWidth).length;
      return { cols: lefts.size, over };
    });
    report(cols.cols >= 2 && cols.cols <= 3 && cols.over === 0, "e. 375 px: tiles two or three per row, none off screen", cols.cols + " per row, " + cols.over + " off screen");
    await page.locator("#controls").scrollIntoViewIfNeeded();
    await sleep(400);
    await page.screenshot({ path: join(shots, "e-375-controls-section.png") });
    await ctx.close();
  }

  // f: loading twice.
  {
    const ctx = await browser.newContext({ viewport: { width: 900, height: 700 } });
    const page = await ctx.newPage();
    const errors = watchErrors(page);
    await page.goto(DEMO + "?weirdmode=weird", { waitUntil: "load" });
    await page.evaluate(() => new Promise((ok) => { const s = document.createElement("script"); s.src = "weirdmode.js?again=1"; s.onload = ok; s.onerror = ok; document.head.appendChild(s); }));
    await page.evaluate(() => new Promise((ok) => { const s = document.createElement("script"); s.src = "weirdmode.js?again=2"; s.setAttribute("data-layer", "over"); s.onload = ok; s.onerror = ok; document.head.appendChild(s); }));
    await sleep(300);
    const n = await page.evaluate(() => [document.querySelectorAll("#weirdmode-canvas").length, document.querySelectorAll("#weirdmode-switch").length, document.querySelectorAll("#weirdmode-style").length, window.weirdmode.get()]);
    report(n[0] === 1 && n[1] === 1 && n[2] === 1 && n[3] === "weird", "f. loading weirdmode.js three times: one canvas, one switch, one style", n.join(","));
    report(errors.length === 0, "f. no console errors", errors.join(" | "));
    await ctx.close();
  }

  // g: every background draws as a live tile, and the home page's standard controls drive the
  // backgrounds: pick one in a sidebar picker, Next and Previous in the sidebar, "Change by
  // itself", and the page's own Normal | Weird buttons.
  {
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 800 } });
    await ctx.addInitScript(RAF_COUNTER);
    const page = await ctx.newPage();
    const errors = watchErrors(page);
    await page.goto(DEMO + "?weirdmode-interval=1.5", { waitUntil: "load" });
    await sleep(200);
    await addTileBench(page);

    const tileCount = await page.locator(".tile").count();
    const firstCycle = await page.evaluate(() => [...document.querySelectorAll("#cycle .tile")].map((t) => t.getAttribute("data-id")).join() === weirdmode.picks.join()
      && [...document.querySelectorAll("#seasonal .tile")].map((t) => t.getAttribute("data-id")).join() === weirdmode.seasonal.join());
    report(tileCount === 57 && firstCycle, "g. 57 backgrounds: the 30 that cycle first, the 17 seasonal ones last", tileCount + " tiles");
    const c0 = await ctlState(page);
    report(c0.mode === "normal" && c0.level === "switch" && !c0.host, "g. in Normal the controls are closed and not in the page", JSON.stringify({ level: c0.level, host: c0.host }));

    // Previews: bring every tile near the screen, wait for all to be drawn.
    for (let k = 0; k < tileCount; k += 6) { await page.locator(".tile").nth(k).scrollIntoViewIfNeeded(); await sleep(400); }
    await page.locator(".tile").nth(tileCount - 1).scrollIntoViewIfNeeded();
    await page.waitForFunction(() => document.querySelectorAll(".tile[data-drawn]").length === 57, null, { timeout: 60000 }).catch(() => {});
    const pics = await page.evaluate(() => [...document.querySelectorAll(".tile")].map((t) => {
      const c = t.querySelector("canvas"), d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
      let opaque = 0, mn = 255, mx = 0; // any color channel varying counts as a picture
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] > 200) opaque++;
        for (let ch = 0; ch < 3; ch++) { if (d[i + ch] < mn) mn = d[i + ch]; if (d[i + ch] > mx) mx = d[i + ch]; }
      }
      return { id: t.getAttribute("data-id"), drawn: t.getAttribute("data-drawn"), ok: opaque / (d.length / 4) > 0.9 && mx - mn > 20 };
    }));
    const good = pics.filter((p) => p.ok).length;
    report(good >= 47, "g. at least 47 tiles show a picture", good + " of 57 drawn and not blank" + (good < 57 ? "; blank: " + pics.filter((p) => !p.ok).map((p) => p.id + "(" + p.drawn + ")").join(" ") : ""));
    await page.screenshot({ path: join(shots, "g-tiles.png"), fullPage: true });
    const gOff = await gridOff(page, 1000);
    const q1 = await framesOver(page, 700);
    const q2 = await page.evaluate(() => [weirdmode.get(), !!document.getElementById("weirdmode-canvas")]);
    report(gOff === 0 && q1 === 0 && q2[0] === "normal" && !q2[1], "g. after the tiles, Normal with the grid off screen has no canvas and no animation frames", "calls over 700 ms: " + q1);
    await page.setViewportSize({ width: 1000, height: 800 });
    await page.evaluate(() => { demoTiles.stop(); document.getElementById("bench").remove(); });

    // The page's "Open the pickers" button turns Weird on and opens the sidebar; a tile in the Backgrounds picker shows and keeps one.
    await page.locator("#b-pickers").click();
    await sleep(400);
    await page.locator('#weirdmode-controls [data-act=sec][data-sec="backgrounds"]').click();
    await sleep(400);
    await page.locator('#weirdmode-controls [data-act=bg][data-id="lava-lamp"]').click();
    await sleep(300);
    let p = await ctlState(page);
    const cur = await page.evaluate(() => [weirdmode.current(), weirdmode.holding]);
    report(p.mode === "weird" && p.level === "sidebar" && p.pick && cur[0] === "lava-lamp" && cur[1] === true && p.marked.join() === "lava-lamp", "g. sidebar picker: a page button turns Weird on; a tile shows that background, marks only it and holds it", JSON.stringify({ cur: cur[0], holding: cur[1], marked: p.marked }));

    // Close the picker: the sidebar names the background; Next and Previous move it.
    await page.locator("#weirdmode-controls [data-act=pickclose]").click();
    await sleep(200);
    p = await ctlState(page);
    report(p.level === "sidebar" && !p.pick && p.now === "Showing: Lava Lamp", "g. Closing the picker leaves the sidebar, which names the background", p.level + ", \"" + p.now + "\"");
    await page.locator("#weirdmode-controls [data-act=next]").click();
    await sleep(300);
    const p2 = await ctlState(page), n2 = await page.evaluate(() => [weirdmode.current(), weirdmode.names[weirdmode.current()]]);
    report(n2[0] !== "lava-lamp" && p2.now === "Showing: " + n2[1], "g. Next changes the background and the sidebar follows", "lava-lamp -> " + n2[0]);
    await page.locator("#weirdmode-controls [data-act=prev]").click();
    await sleep(300);
    const n3 = await page.evaluate(() => weirdmode.current());
    report(n3 === "lava-lamp", "g. Previous goes back", n2[0] + " -> " + n3);

    // "Change by itself" on: the background changes by itself (1.5 s interval from the URL).
    const auto = page.locator("#weirdmode-controls [data-auto]");
    if ((await auto.getAttribute("aria-checked")) !== "true") await auto.click();
    const before = n3;
    const moved = await page.waitForFunction((b) => weirdmode.current() !== b, before, { timeout: 6000 }).then(() => true, () => false);
    await sleep(100);
    const p4 = await ctlState(page), n4 = await page.evaluate(() => [weirdmode.current(), weirdmode.names[weirdmode.current()]]);
    report(moved && p4.now === "Showing: " + n4[1], "g. with \"Change by itself\" on the background changes by itself, and the sidebar follows", before + " -> " + n4[0]);
    await auto.click();
    const held = await page.evaluate(() => [weirdmode.holding, localStorage.getItem("weirdmode.hold")]);
    const heldOn = await page.evaluate(() => weirdmode.current());
    await sleep(5000);
    const heldAfter = await page.evaluate(() => weirdmode.current());
    report(held[0] === true && held[1] === "1" && heldAfter === heldOn, "g. \"Change by itself\" off holds the background for 5 s", heldOn + " -> " + heldAfter + ", saved " + held[1]);
    await page.reload({ waitUntil: "load" });
    await sleep(300);
    await page.evaluate(() => weirdmode.controls.open("sidebar"));
    const kept = await page.evaluate(() => [weirdmode.holding, document.getElementById("weirdmode-controls").shadowRoot.querySelector("[data-auto]").getAttribute("aria-checked")]);
    report(kept[0] && kept[1] === "false", "g. hold is remembered and the sidebar shows it after reload", kept.join(","));
    await page.locator("#weirdmode-controls [data-auto]").click();

    // Off with the page's Normal picture button, from the keyboard: the controls close.
    await page.locator(".swhost .wm-normal").focus();
    await page.keyboard.press("Space");
    await sleep(200);
    const p5 = await ctlState(page);
    const pressed = await page.evaluate(() => [...document.querySelector(".swhost weirdmode-switch").shadowRoot.querySelectorAll(".wm-normal,.wm-weird")].map((b) => b.getAttribute("aria-pressed")).join());
    report(p5.mode === "normal" && !p5.host && p5.level === "switch" && pressed === "true,false", "g. the page's Normal button turns Weird off from the keyboard and closes the controls", pressed + ", host " + p5.host);
    await page.evaluate(() => weirdmode.shuffle());
    await sleep(300);
    const p6 = await page.evaluate(() => [weirdmode.get(), weirdmode.current()]);
    report(p6[0] === "weird" && !!p6[1], "g. shuffle() from Normal turns Weird on", p6.join(", "));
    await page.locator("#controls").scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(shots, "g-controls-section-weird.png") });
    const glG = await page.evaluate(() => window.__gl);
    report(glG <= 2, "g. no more than 2 WebGL contexts on the page", glG + " context(s) since the last reload");
    report(errors.length === 0, "g. no console errors", errors.join(" | "));
    await ctx.close();
  }
  // h: live tiles on the demo.
  {
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 560 } });
    await ctx.addInitScript(RAF_COUNTER);
    const page = await ctx.newPage();
    const errors = watchErrors(page);
    await page.goto(DEMO, { waitUntil: "load" });
    await addTileBench(page);
    // The bench sits at the end of the page, so give it room below to scroll #cycle to the top
    // with #more still far off screen.
    await page.evaluate(() => { const g = document.createElement("div"); g.style.height = "1600px"; const m = document.getElementById("more"); m.parentNode.insertBefore(g, m); document.getElementById("bench").style.paddingBottom = "1600px"; });
    await page.evaluate(() => document.getElementById("cycle").scrollIntoView({ block: "start" }));
    await sleep(1500);
    // On-screen tiles of both kinds: the first eight of the cycle include shaders and 2D ones.
    const kinds = await page.evaluate(() => {
      const on = [...document.querySelectorAll("#cycle .tile")].filter((t) => { const r = t.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; });
      return on.slice(0, 8).map((t) => t.getAttribute("data-id"));
    });
    const glIds = ["rainbow-plasma", "kaleidoscope", "lava-lamp", "hex-disco", "liquid-marble"];
    const twoD = ["matrix-rain", "rainbow-rain", "warp-speed"];
    const hasGl = kinds.some((id) => glIds.includes(id)), has2d = kinds.some((id) => twoD.includes(id));
    const a1 = await sampleTiles(page, kinds);
    await sleep(1000);
    const a2 = await sampleTiles(page, kinds);
    const moving = kinds.filter((id, i) => changed(a1[i], a2[i]) > a1[i].length * 0.02);
    report(kinds.length >= 6 && hasGl && has2d && moving.length === kinds.length, "h. tiles on screen animate: pixels change over 1 s, shader and 2D tiles both",
      moving.length + " of " + kinds.length + " moving (" + kinds.join(" ") + ")" + (moving.length < kinds.length ? "; still: " + kinds.filter((id) => !moving.includes(id)).join(" ") : ""));

    // A tile far below the screen has not been drawn at all.
    const far = await page.evaluate(() => {
      const t = document.querySelector("#more .tile:last-of-type") || [...document.querySelectorAll("#more .tile")].pop();
      const r = t.getBoundingClientRect();
      return { id: t.getAttribute("data-id"), below: r.top > innerHeight, drawn: t.getAttribute("data-drawn") };
    });
    const farPx = (await sampleTiles(page, [far.id]))[0];
    const untouched = farPx.every((v) => v === 0);
    report(far.below && far.drawn === null && untouched, "h. a tile off screen does not draw", far.id + ": below " + far.below + ", drawn " + far.drawn + ", canvas empty " + untouched);
    const st = await page.evaluate(() => [demoTiles.fps, demoTiles.state, demoTiles.load]);
    console.log("INFO tile rate " + st[0] + " fps per tile, state " + st[1] + ", share of main thread spent on tiles " + (st[2] * 100).toFixed(1) + "%");

    // Weird on: the page background and the tiles both keep moving.
    await page.evaluate(() => weirdmode.set("weird"));
    await sleep(800);
    const b1 = await sampleTiles(page, kinds), e1 = await sampleCanvas(page);
    await sleep(1000);
    const b2 = await sampleTiles(page, kinds), e2 = await sampleCanvas(page);
    const moving2 = kinds.filter((id, i) => changed(b1[i], b2[i]) > b1[i].length * 0.02).length;
    report(moving2 === kinds.length && e1 && e2 && changed(e1, e2) > 0, "h. with Weird on, tiles still animate and the page background still changes",
      moving2 + " of " + kinds.length + " tiles moving, background " + (e1 && e2 ? changed(e1, e2) + " samples changed" : "missing"));

    // Cost: frames of the full-page background with the grid on screen and off.
    const f0 = await page.evaluate(() => weirdmode.frames);
    await sleep(3000);
    const fpsOn = ((await page.evaluate(() => weirdmode.frames)) - f0) / 3;
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.setViewportSize({ width: 1000, height: 380 });
    await sleep(300);
    const f1 = await page.evaluate(() => weirdmode.frames);
    await sleep(3000);
    const fpsOff = ((await page.evaluate(() => weirdmode.frames)) - f1) / 3;
    console.log("INFO full-page background: " + fpsOn.toFixed(1) + " fps with the grid on screen, " + fpsOff.toFixed(1) + " fps with it off (1000 x 560 vs 1000 x 380 window, headless Chromium)");
    await page.setViewportSize({ width: 1000, height: 560 });
    await page.evaluate(() => document.getElementById("cycle").scrollIntoView({ block: "start" }));
    await sleep(500);

    // A hidden tab: no frames at all, then everything starts again.
    await setHidden(page, true);
    const hidden = await framesOver(page, 800);
    await setHidden(page, false);
    const back = await framesOver(page, 500);
    report(hidden === 0 && back > 0, "h. a hidden tab stops every frame, tiles and background; visible again, they resume", "calls while hidden " + hidden + ", after " + back);

    // stop(): the tiles stop and free; back in Normal nothing runs, grid on screen or not.
    await page.evaluate(() => { demoTiles.stop(); weirdmode.set("normal"); });
    await sleep(200);
    const stopped = await framesOver(page, 800);
    const c1 = await sampleTiles(page, kinds.slice(0, 2));
    await sleep(500);
    const c2 = await sampleTiles(page, kinds.slice(0, 2));
    report(stopped === 0 && changed(c1[0], c2[0]) === 0 && (await page.evaluate(() => demoTiles.state)) === "stopped", "h. stop() ends all tile frames", "calls over 800 ms " + stopped);
    const glH = await page.evaluate(() => window.__gl);
    report(glH <= 2, "h. no more than 2 WebGL contexts for the page", glH + " context(s) with tiles, Weird on and off");
    await page.screenshot({ path: join(shots, "h-live-tiles.png") });
    report(errors.length === 0, "h. no console errors", errors.join(" | "));
    await ctx.close();
  }

  // i: a page with no picker, the library added in Normal: nothing animates at all.
  {
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
    await ctx.addInitScript(RAF_COUNTER);
    const page = await ctx.newPage();
    const errors = watchErrors(page);
    await page.goto(PLAIN, { waitUntil: "load" });
    await page.evaluate((src) => new Promise((ok) => {
      const s = document.createElement("script");
      s.src = src; s.setAttribute("data-remember", "off"); s.onload = ok; s.onerror = ok;
      document.head.appendChild(s);
    }), BASE + "weirdmode.js");
    await sleep(300);
    const n = await framesOver(page, 1000);
    const st = await page.evaluate(() => [weirdmode.get(), document.querySelectorAll("canvas").length, window.__gl]);
    report(n === 0 && st[0] === "normal" && st[1] === 0 && st[2] === 0, "i. a plain page in Normal: no canvas, no WebGL, no animation frames", "calls over 1 s " + n + ", canvases " + st[1] + ", WebGL " + st[2]);
    report(errors.length === 0, "i. no console errors", errors.join(" | "));
    await ctx.close();
  }

  // ---------------------------------------------------------------------------------------
  // Page features, on test/features.html, which uses every feature attribute. The script tag
  // is put into the page's head as it is served, with the options each check needs.
  // ---------------------------------------------------------------------------------------
  const FEATURES = BASE + "test/features.html";
  async function featuresPage(ctx, attrs = {}, query = "") {
    await ctx.route(/\/test\/features\.html/, async (route) => {
      const res = await route.fetch();
      const a = Object.entries(Object.assign({ "data-remember": "off", "data-switch-style": "segments" }, attrs)).map(([k, v]) => " " + k + '="' + v + '"').join("");
      const body = (await res.text()).replace("</title>", '</title>\n<script src="../weirdmode.js"' + a + "></script>");
      await route.fulfill({ response: res, body, headers: Object.assign({}, res.headers(), { "content-type": "text/html" }) });
    });
    await ctx.addInitScript(TIMER_COUNTER);
    const page = await ctx.newPage();
    const errors = watchErrors(page);
    const fonts = [];
    page.on("request", (r) => { if (/^https:\/\/fonts\.googleapis\.com\//.test(r.url())) fonts.push(r.url()); });
    await page.goto(FEATURES + query, { waitUntil: "load" });
    await sleep(200);
    return { page, errors, fonts };
  }
  const featureState = (page) => page.evaluate(() => {
    const img = document.getElementById("img-list"), img2 = document.getElementById("img-source");
    return {
      mode: weirdmode.get(),
      title: document.getElementById("t-rotate").getAttribute("data-weirdmode-style"),
      pinned: document.getElementById("t-pinned").getAttribute("data-weirdmode-style"),
      font: getComputedStyle(document.getElementById("t-pinned")).fontFamily,
      accent: getComputedStyle(document.querySelector("[data-weirdmode-title-accent]")).color,
      titleColor: getComputedStyle(document.getElementById("t-rotate")).color,
      tag: document.getElementById("tag").textContent,
      src: img.getAttribute("src"), src2: img2.getAttribute("src"),
      tab: img.getAttribute("tabindex"), role: img.getAttribute("role"), label: img.getAttribute("aria-label"),
      onlyWeird: getComputedStyle(document.getElementById("only-weird")).display,
      onlyNormal: getComputedStyle(document.getElementById("only-normal")).display,
      strip: document.querySelectorAll("#weirdmode-ticker").length,
      copies: document.querySelectorAll("#weirdmode-ticker .wm-track > *").length,
      hiddenCopy: document.querySelectorAll('#weirdmode-ticker .wm-track > [aria-hidden="true"]').length,
      featureStyle: document.querySelectorAll("#weirdmode-features").length,
      fontLink: document.querySelectorAll("#weirdmode-fonts").length,
      rotating: weirdmode.rotating,
      timers: window.__timers.size,
      scrollX: document.documentElement.scrollWidth - innerWidth
    };
  });

  // j: every feature, Weird and back.
  {
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
    const { page, errors, fonts } = await featuresPage(ctx, { "data-rotate": "1" });
    const html0 = await page.evaluate(() => document.body.innerHTML);
    const n0 = await featureState(page);
    report(n0.mode === "normal" && !n0.title && !n0.featureStyle && !n0.fontLink && !n0.strip && !n0.rotating && n0.timers === 0 && fonts.length === 0,
      "j. Normal at load: no title style, no injected style, no fonts, no ticker strip, no timer", JSON.stringify({ style: n0.featureStyle, fonts: fonts.length, timers: n0.timers }));
    report(n0.onlyWeird === "none" && n0.onlyNormal !== "none", "j. Normal: weird-only content hidden, normal-only shown");

    await page.evaluate(() => weirdmode.set("weird"));
    await sleep(300);
    const w = await featureState(page);
    report(/^\d+$/.test(w.title) && +w.title >= 1 && +w.title <= 19 && w.pinned === "7" && /Shrikhand/.test(w.font), "j. titles: a style 1-19 on the rotating title, style 7 pinned", "rotating " + w.title + ", pinned " + w.pinned + ", font " + w.font.split(",")[0]);
    report(w.accent !== w.titleColor, "j. titles: the accent part takes its own color", w.titleColor + " / " + w.accent);
    report(["First line", "Second line", "Third line"].indexOf(w.tag) >= 0, "j. taglines: the text is one of the list", w.tag);
    report(/cat-(wink|love)\.svg$/.test(w.src) && w.tab === "0" && w.role === "button" && /next picture/.test(w.label || ""), "j. images: a picture from the list, focusable as a button with a label", w.src + ", tabindex " + w.tab + ", " + w.label);
    report(w.onlyWeird !== "none" && w.onlyNormal === "none", "j. mode-only: weird-only shown, normal-only hidden");
    report(w.strip === 1 && w.copies === 2 && w.hiddenCopy === 1, "j. ticker: one strip, the list plus one aria-hidden copy", w.copies + " in the track");
    report(w.featureStyle === 1 && w.fontLink === 1 && w.rotating && w.timers === 1, "j. Weird: one injected style, one fonts link, one timer", "timers " + w.timers);
    report(fonts.length >= 1, "j. fonts: a request to fonts.googleapis.com once Weird is on with a title", fonts.length + " request(s)");

    // The shared tick, every second: title, tagline and pictures change together.
    await page.evaluate(() => {
      window.__ticks = [];
      document.addEventListener("weirdmode:rotate", () => setTimeout(() => window.__ticks.push([document.getElementById("t-rotate").getAttribute("data-weirdmode-style"), document.getElementById("tag").textContent, document.getElementById("img-list").getAttribute("src")]), 300));
    });
    await sleep(3600);
    const ticks = await page.evaluate(() => window.__ticks);
    let together = ticks.length >= 2;
    for (let k = 1; k < ticks.length; k++) if (ticks[k][0] === ticks[k - 1][0] || ticks[k][1] === ticks[k - 1][1] || ticks[k][2] === ticks[k - 1][2]) together = false;
    report(together, "j. shared tick (data-rotate=1): title, tagline and picture change together on each tick", ticks.length + " ticks in 3.6 s");
    report(ticks.every((t) => !/missing/.test(t[2])), "j. images: a picture that fails to load is skipped", ticks.map((t) => t[2].split("/").pop()).join(" "));
    await setHidden(page, true);
    await page.evaluate(() => { window.__ticks = []; });
    await sleep(2500);
    const hiddenTicks = await page.evaluate(() => window.__ticks.length);
    await setHidden(page, false);
    report(hiddenTicks === 0, "j. no ticks while the tab is hidden", hiddenTicks + " ticks in 2.5 s");
    await page.evaluate(() => { window.__ticks = []; weirdmode.rotate(); });
    await sleep(400);
    report(await page.evaluate(() => window.__ticks.length === 1), "j. weirdmode.rotate() forces one tick");

    // A source registered after load, and taglines() from script.
    await page.evaluate(() => weirdmode.images.source("later", (i) => {
      const c = document.createElement("canvas"); c.width = c.height = 40;
      const g = c.getContext("2d"); g.fillStyle = "hsl(" + (i * 90) + ",80%,60%)"; g.fillRect(0, 0, 40, 40);
      return i % 2 ? Promise.resolve(c) : c;
    }));
    await sleep(400);
    const s3 = await page.evaluate(() => document.getElementById("img-source").getAttribute("src"));
    report(/^data:image\/png/.test(s3), "j. images: a source registered after load is used from then on", s3.slice(0, 22));
    await page.evaluate(() => weirdmode.taglines(document.getElementById("tag-api"), ["From script one", "From script two"]));
    const ta = await page.evaluate(() => document.getElementById("tag-api").textContent);
    report(/^From script/.test(ta), "j. weirdmode.taglines(el, list) works from script", ta);

    // Ticker: room for the switch, and it pauses on hover.
    const room = await page.evaluate(() => {
      const t = document.getElementById("weirdmode-ticker").getBoundingClientRect(), s = document.getElementById("weirdmode-switch").getBoundingClientRect();
      const v = document.querySelector("#weirdmode-ticker .wm-view").getBoundingClientRect();
      const inside = s.left >= t.left && s.right <= t.right && s.top >= t.top && s.bottom <= t.bottom;
      return { inside, clear: v.right <= s.left + 0.5 || v.left >= s.right - 0.5, flush: t.left === 0 && t.bottom === innerHeight && t.right === innerWidth, t: [t.left, t.right, t.top, t.bottom].map(Math.round), s: [s.left, s.right, s.top, s.bottom].map(Math.round), h: Math.round(t.height) };
    });
    report(room.flush, "j. ticker is flush: left 0, right at the edge, bottom 0", "strip " + room.t);
    report(room.inside, "j. docked: the switch box lies inside the strip box", "strip " + room.t + ", switch " + room.s);
    report(room.clear, "j. docked: the ticker text area does not reach the switch", "strip " + room.t + ", switch " + room.s);
    await page.locator("#weirdmode-ticker").hover();
    await sleep(100);
    const paused = await page.evaluate(() => getComputedStyle(document.querySelector("#weirdmode-ticker .wm-track")).animationPlayState);
    await page.mouse.move(5, 5);
    await page.locator("#weirdmode-ticker a").first().focus();
    const pausedFocus = await page.evaluate(() => getComputedStyle(document.querySelector("#weirdmode-ticker .wm-track")).animationPlayState);
    report(paused === "paused" && pausedFocus === "paused", "j. ticker pauses on hover and on keyboard focus", paused + ", " + pausedFocus);
    const lastText = await page.evaluate(() => { window.scrollTo(0, 1e6); const p = [...document.querySelectorAll("main > p")].pop().getBoundingClientRect(); return p.bottom <= document.getElementById("weirdmode-ticker").getBoundingClientRect().top; });
    report(lastText, "j. the page's last line scrolls clear of the ticker");
    await page.screenshot({ path: join(shots, "j-features-weird.png") });

    // Back to Normal: the page is exactly as it was loaded.
    await page.evaluate(() => weirdmode.set("normal"));
    await sleep(300);
    const html1 = await page.evaluate(() => document.body.innerHTML);
    const n1 = await featureState(page);
    let at = 0; while (at < html0.length && html0[at] === html1[at]) at++;
    report(html0 === html1, "j. Normal again: document.body.innerHTML identical to load", html0 === html1 ? html0.length + " characters" : "first difference at " + at + ": " + JSON.stringify(html1.slice(Math.max(0, at - 40), at + 60)));
    report(!n1.featureStyle && !n1.fontLink && !n1.strip && !n1.rotating && n1.timers === 0 && !n1.title, "j. Normal again: no injected style, no fonts link, no strip, zero timers", JSON.stringify({ style: n1.featureStyle, fonts: n1.fontLink, timers: n1.timers }));
    report(await page.evaluate(() => [...document.querySelectorAll("canvas")].length === 0), "j. Normal again: no canvas on the page");
    const store = await page.evaluate(() => Object.keys(localStorage).filter((k) => ["weirdmode.mode", "weirdmode.bg", "weirdmode.hold", "weirdmode.parts", "weirdmode.pins"].indexOf(k) < 0));
    report(store.length === 0, "j. no storage keys beyond the five documented ones", store.join(","));
    report(errors.length === 0, "j. no console errors", errors.join(" | "));
    await ctx.close();
  }

  // k: reduced motion: one pick each, no timer, a still ticker.
  {
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 }, reducedMotion: "reduce" });
    const { page, errors } = await featuresPage(ctx, { "data-rotate": "1", "data-start": "weird" });
    await page.evaluate(() => { window.__ticks = 0; document.addEventListener("weirdmode:rotate", () => window.__ticks++); });
    const a = await featureState(page);
    await sleep(2500);
    const b = await featureState(page);
    const n = await page.evaluate(() => [window.__ticks, document.getElementById("weirdmode-ticker").className, getComputedStyle(document.querySelector("#weirdmode-ticker .wm-track")).animationName]);
    report(a.mode === "weird" && !!a.title && a.title === b.title && a.tag === b.tag && a.src === b.src && n[0] === 0, "k. reduced motion: title, tagline and picture show one pick and stay", "ticks " + n[0]);
    report(!b.rotating && b.timers === 0, "k. reduced motion: the shared timer is never started", "timers " + b.timers);
    report(b.copies === 1 && n[1] === "wm-still" && n[2] === "none", "k. reduced motion: the ticker is a still, scrollable row with no copy", b.copies + " in track, " + n[1] + ", animation " + n[2]);
    // Without a timer in the way, a click or Enter on the picture is the only thing that moves it.
    const s0 = await page.evaluate(() => document.getElementById("img-list").getAttribute("src"));
    await page.locator("#img-list").click();
    await sleep(300);
    const s1 = await page.evaluate(() => document.getElementById("img-list").getAttribute("src"));
    await page.locator("#img-list").focus();
    await page.keyboard.press("Enter");
    await sleep(300);
    const s2 = await page.evaluate(() => document.getElementById("img-list").getAttribute("src"));
    report(s1 !== s0 && s2 !== s1, "k. images: click and Enter each show the next picture", [s0, s1, s2].map((s) => s.split("/").pop()).join(" -> "));
    report(errors.length === 0, "k. no console errors", errors.join(" | "));
    await ctx.close();
  }

  // l: the fonts request happens only in Weird with a title, and never with data-fonts="off".
  {
    const ctx = await browser.newContext({ viewport: { width: 900, height: 600 } });
    const { page, fonts } = await featuresPage(ctx, { "data-fonts": "off" });
    await page.evaluate(() => weirdmode.set("weird"));
    await sleep(500);
    const st = await featureState(page);
    report(fonts.length === 0 && st.fontLink === 0 && !!st.title, "l. data-fonts=\"off\": titles styled, no fonts request", fonts.length + " request(s)");
    await ctx.close();
    const ctx2 = await browser.newContext({ viewport: { width: 900, height: 600 } });
    const p2 = await ctx2.newPage();
    const f2 = [];
    p2.on("request", (r) => { if (/^https:\/\/fonts\.googleapis\.com\//.test(r.url())) f2.push(r.url()); });
    await p2.goto(PLAIN, { waitUntil: "load" });
    await p2.evaluate((src) => new Promise((ok) => { const s = document.createElement("script"); s.src = src; s.setAttribute("data-remember", "off"); s.setAttribute("data-start", "weird"); s.onload = ok; s.onerror = ok; document.head.appendChild(s); }), BASE + "weirdmode.js");
    await sleep(500);
    report(f2.length === 0 && (await p2.evaluate(() => weirdmode.get())) === "weird", "l. Weird on a page with no title: no fonts request", f2.length + " request(s)");
    await ctx2.close();
  }

  // m: phone width: no sideways scroll, the ticker lifts above the switch.
  {
    const ctx = await browser.newContext({ viewport: { width: 375, height: 700 }, isMobile: true, hasTouch: true });
    const { page, errors } = await featuresPage(ctx, { "data-start": "weird" });
    await sleep(300);
    const st = await featureState(page);
    const room = await page.evaluate(() => {
      const t = document.getElementById("weirdmode-ticker").getBoundingClientRect(), s = document.getElementById("weirdmode-switch").getBoundingClientRect();
      const v = document.querySelector("#weirdmode-ticker .wm-view").getBoundingClientRect();
      return { above: s.top >= t.top && s.bottom <= t.bottom && t.bottom === innerHeight && (v.top >= s.bottom - 0.5 || v.bottom <= s.top + 0.5 || v.right <= s.left + 0.5 || v.left >= s.right - 0.5), t: Math.round(t.bottom), s: Math.round(s.top) };
    });
    report(st.scrollX <= 0, "m. 375 px, features in Weird: no horizontal scroll", st.scrollX + " px extra");
    report(room.above, "m. 375 px: one bar, the switch inside the strip and clear of the text", "strip bottom " + room.t + ", switch top " + room.s);
    await page.screenshot({ path: join(shots, "m-features-375.png") });
    const demo = await ctx.newPage();
    await demo.goto(DEMO + "?weirdmode=weird", { waitUntil: "load" });
    await sleep(500);
    const dx = await demo.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    report(dx <= 0, "m. 375 px, demo in Weird: no horizontal scroll", dx + " px extra");
    report(errors.length === 0, "m. no console errors", errors.join(" | "));
    await ctx.close();
  }

  // n: loading the script three times on the features page makes one of everything.
  {
    const ctx = await browser.newContext({ viewport: { width: 900, height: 600 } });
    const { page, errors } = await featuresPage(ctx, { "data-start": "weird" });
    for (const q of ["again=1", "again=2"]) await page.evaluate((src) => new Promise((ok) => { const s = document.createElement("script"); s.src = src; s.setAttribute("data-start", "weird"); s.onload = ok; s.onerror = ok; document.head.appendChild(s); }), BASE + "weirdmode.js?" + q);
    await sleep(300);
    const st = await featureState(page);
    const extra = await page.evaluate(() => [document.querySelectorAll("#weirdmode-switch").length, document.querySelectorAll("#weirdmode-canvas").length]);
    report(st.featureStyle === 1 && st.fontLink === 1 && st.strip === 1 && st.copies === 2 && st.timers <= 1 && extra[0] === 1 && extra[1] === 1, "n. three loads: one style, one fonts link, one ticker, one timer, one switch, one canvas", JSON.stringify({ style: st.featureStyle, fonts: st.fontLink, strip: st.strip, timers: st.timers, sw: extra[0], canvas: extra[1] }));
    report(errors.length === 0, "n. no console errors", errors.join(" | "));
    await ctx.close();
  }

  // o: seasonal backgrounds take turns with the cycle.
  {
    const ctx = await browser.newContext({ viewport: { width: 900, height: 600 } });
    const page = await ctx.newPage();
    const errors = watchErrors(page);
    await page.addInitScript(() => { window.__bg = []; document.addEventListener("weirdmode:background", (e) => window.__bg.push([e.detail.id, !!e.detail.seasonal])); });
    await page.goto(DEMO + "?weirdmode=weird&weirdmode-season=11&weirdmode-seasonal=leaf-storm&weirdmode-seasonal-interval=1.5&weirdmode-interval=1.5", { waitUntil: "load" });
    await sleep(300);
    const s0 = await page.evaluate(() => ({ cur: weirdmode.current(), season: weirdmode.season, info: weirdmode.info("leaf-storm"), n: weirdmode.seasonal.length, all: weirdmode.backgrounds.length }));
    report(s0.cur === "leaf-storm" && s0.season.length === 6 && s0.info.seasonal && s0.info.months.join() === "11" && s0.n === 17 && s0.all === 57, "o. seasonal: the November set, starting on the one asked for; listed and flagged", JSON.stringify({ cur: s0.cur, set: s0.season.length, seasonal: s0.n, all: s0.all }));
    await page.waitForFunction(() => window.__bg.length >= 4, null, { timeout: 12000 }).catch(() => {});
    const seq = await page.evaluate(() => window.__bg.slice(0, 4));
    const alternates = seq.length === 4 && seq.every((x, k) => x[1] === (k % 2 === 0));
    report(alternates, "o. seasonal turns alternate with the main cycle", seq.map((x) => x[0] + (x[1] ? "*" : "")).join(" -> "));
    const saved = await page.evaluate(() => localStorage.getItem("weirdmode.bg"));
    const notSaved = await page.evaluate(() => weirdmode.seasonal.indexOf(localStorage.getItem("weirdmode.bg")) < 0);
    report(notSaved, "o. a seasonal turn is not saved as the chosen background", saved);
    await page.goto(PLAIN, { waitUntil: "load" });
    await page.evaluate((src) => new Promise((ok) => { const s = document.createElement("script"); s.src = src; s.setAttribute("data-remember", "off"); s.onload = ok; s.onerror = ok; document.head.appendChild(s); }), BASE + "weirdmode.js");
    report(await page.evaluate(() => weirdmode.season.length === 0), "o. without data-seasonal there are no seasonal turns");
    report(errors.length === 0, "o. no console errors", errors.join(" | "));
    await ctx.close();
    const ctx2 = await browser.newContext({ viewport: { width: 900, height: 600 }, reducedMotion: "reduce" });
    await ctx2.addInitScript(RAF_COUNTER);
    const p2 = await ctx2.newPage();
    await p2.goto(DEMO + "?weirdmode=weird&weirdmode-seasonal=quilt-cabin", { waitUntil: "load" });
    await sleep(600);
    const st = await p2.evaluate(() => [weirdmode.current(), weirdmode.state]);
    const q = await sampleCanvas(p2);
    await sleep(800);
    const q2 = await sampleCanvas(p2);
    report(st[0] === "quilt-cabin" && st[1] === "still" && !!q && changed(q, q2) === 0, "o. reduced motion: a seasonal background is one still frame", st.join(", "));
    await ctx2.close();
  }
  // ---------------------------------------------------------------------------------------
  // A text-heavy page, test/blog-like.html: an opaque page color on body, a light and a dark
  // theme the site switches with an attribute on html, text straight on body, and
  // data-panel="main.post". The script tag can be changed as the page is served.
  // ---------------------------------------------------------------------------------------
  const BLOG = BASE + "test/blog-like.html";
  async function blogPage(ctx, tag, query = "") {
    if (tag) {
      await ctx.route(/\/test\/blog-like\.html/, async (route) => {
        const res = await route.fetch();
        const body = (await res.text()).replace('<script src="../weirdmode.js" data-panel="main.post"></script>', seg(tag));
        await route.fulfill({ response: res, body, headers: Object.assign({}, res.headers(), { "content-type": "text/html" }) });
      });
    }
    const page = await ctx.newPage();
    const errors = watchErrors(page);
    const said = [];
    // Firefox words the library's deliberate releaseGL() (WEBGL_lose_context) as a console warning; Chromium is silent.
    page.on("console", (m) => { if (ENGINE === "firefox" && m.type() === "warning" && /^(\[JavaScript Warning: ")?WebGL context was lost\./.test(m.text())) return; said.push(m.type() + ": " + m.text()); });
    await page.addInitScript(() => { window.__theme = []; document.addEventListener("weirdmode:theme", (e) => window.__theme.push(e.detail.dark)); });
    await page.goto(BLOG + query, { waitUntil: "load" });
    await sleep(200);
    return { page, errors, said };
  }
  const opaque = (c) => { const m = /rgba?\(([^)]+)\)/.exec(c || ""); if (!m) return false; const p = m[1].split(/[\s,\/]+/).filter(Boolean).map(parseFloat); return p.length < 4 || p[3] === 1; };
  const STYLE_PROPS = ["background-color", "color", "border-radius", "box-shadow", "padding-top", "padding-bottom", "padding-left", "margin-bottom", "display"];
  const snapshot = (page) => page.evaluate((props) => ["html", "body", "main.post", "#p1", "#byline", ".masthead"].map((s) => {
    const cs = getComputedStyle(document.querySelector(s));
    return s + " " + props.map((p) => cs.getPropertyValue(p)).join(" | ");
  }), STYLE_PROPS);
  const blogState = (page) => page.evaluate(() => ({
    mode: weirdmode.get(), dark: weirdmode.dark,
    panel: getComputedStyle(document.getElementById("post")).backgroundColor,
    radius: getComputedStyle(document.getElementById("post")).borderTopLeftRadius,
    padding: getComputedStyle(document.getElementById("post")).paddingTop,
    body: getComputedStyle(document.body).backgroundColor,
    panelStyle: document.querySelectorAll("#weirdmode-panel").length,
    behindStyle: document.querySelectorAll("#weirdmode-style").length,
    toggle: document.getElementById("wm-toggle").getAttribute("aria-pressed"),
    pill: document.getElementById("weirdmode-switch").shadowRoot.querySelector(".wm-sw").classList.contains("wm-dark"),
    events: window.__theme.slice()
  }));
  const setTheme = (page, t) => page.evaluate((t) => document.documentElement.setAttribute("data-theme", t), t);

  // p: the reading panel and the site's own theme.
  {
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 760 } });
    const { page, errors, said } = await blogPage(ctx);
    const snap0 = await snapshot(page);
    const light = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    await setTheme(page, "dark");
    await sleep(600);
    const darkBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    const n0 = await blogState(page);
    report(n0.dark === true && n0.pill && n0.events.length === 1 && n0.events[0] === true, "p. Normal: the site's dark theme is seen; the switch follows; weirdmode:theme fires", JSON.stringify({ dark: n0.dark, pill: n0.pill, events: n0.events }));
    await setTheme(page, "light");
    await sleep(600);
    const n1 = await blogState(page);
    report(opaque(light) && opaque(darkBg) && light !== darkBg, "p. the test page has two opaque page colors", light + " / " + darkBg);
    report(n1.dark === false && !n1.pill && n1.toggle === "false" && n1.panelStyle === 0, "p. Normal, light: verdict light, toggle aria-pressed=false, no panel style", JSON.stringify({ dark: n1.dark, toggle: n1.toggle, panel: n1.panelStyle }));

    await page.click("#wm-toggle");
    await sleep(600);
    const w1 = await blogState(page);
    report(w1.mode === "weird" && w1.toggle === "true", "p. the page's toggle turns Weird on and gets aria-pressed=true", w1.mode + ", " + w1.toggle);
    report(w1.body === "rgba(0, 0, 0, 0)" && w1.behindStyle === 1, "p. Weird, behind: body is transparent", w1.body);
    report(w1.panelStyle === 1 && opaque(w1.panel) && w1.panel === light && w1.radius === "14px", "p. Weird, light: the panel is opaque, in the page's own color, rounded", w1.panel + " vs " + light + ", radius " + w1.radius);
    report(w1.padding === n1.padding, "p. the panel adds no padding unless the site asks", n1.padding + " -> " + w1.padding);
    report(w1.dark === false && !w1.pill, "p. Weird, light: still judged light with body transparent");
    await page.screenshot({ path: join(shots, "p-blog-weird-light-1000.png") });

    await setTheme(page, "dark");
    await sleep(700);
    const w2 = await blogState(page);
    report(w2.panel === darkBg && opaque(w2.panel), "p. Weird, site switched to dark: the panel takes the dark page color", w2.panel + " vs " + darkBg);
    report(w2.dark === true && w2.pill && w2.events.length === 3 && w2.events[2] === true, "p. Weird: dark verdict, dark switch, weirdmode:theme fired", JSON.stringify({ dark: w2.dark, events: w2.events }));
    await page.screenshot({ path: join(shots, "p-blog-weird-dark-1000.png") });
    await page.setViewportSize({ width: 390, height: 760 });
    await sleep(400);
    await page.screenshot({ path: join(shots, "p-blog-weird-dark-390.png") });
    await setTheme(page, "light");
    await sleep(700);
    const w3 = await blogState(page);
    report(w3.panel === light && w3.dark === false && !w3.pill && w3.events.length === 4, "p. Weird, back to light: panel, verdict and switch follow", w3.panel + ", events " + w3.events.length);
    await page.screenshot({ path: join(shots, "p-blog-weird-light-390.png") });
    await page.setViewportSize({ width: 1000, height: 760 });

    // The panel from script.
    const api = await page.evaluate(() => {
      const out = {};
      try { out.bad = weirdmode.panel("main.post[[["); out.threw = false; } catch (e) { out.threw = true; }
      out.badKeeps = document.querySelectorAll("#weirdmode-panel").length;
      out.off = weirdmode.panel(null);
      out.offStyle = document.querySelectorAll("#weirdmode-panel").length;
      out.offBg = getComputedStyle(document.getElementById("post")).backgroundColor;
      out.on = weirdmode.panel("#post, .byline");
      out.getter = weirdmode.panelSelector;
      out.byline = getComputedStyle(document.getElementById("byline")).backgroundColor;
      document.documentElement.style.setProperty("--weirdmode-panel-padding", "30px");
      weirdmode.panel("main.post");
      out.pad = getComputedStyle(document.getElementById("post")).paddingTop;
      document.documentElement.style.setProperty("--weirdmode-panel-bg", "rgb(255, 0, 0)");
      out.varBg = getComputedStyle(document.getElementById("post")).backgroundColor;
      document.documentElement.style.removeProperty("--weirdmode-panel-padding");
      document.documentElement.style.removeProperty("--weirdmode-panel-bg");
      if (!document.documentElement.getAttribute("style")) document.documentElement.removeAttribute("style");
      weirdmode.panel("main.post");
      return out;
    });
    report(!api.threw && api.bad === "main.post" && api.badKeeps === 1, "p. panel(an invalid selector) changes nothing and does not throw", JSON.stringify({ threw: api.threw, kept: api.bad }));
    report(api.off === null && api.offStyle === 0 && api.offBg === "rgba(0, 0, 0, 0)", "p. panel(null) turns it off", api.offBg);
    report(api.on === "#post, .byline" && api.getter === "#post, .byline" && api.byline === light, "p. panel(list) sets it; weirdmode.panelSelector reads it", api.getter + ", byline " + api.byline);
    report(api.pad === "30px" && api.varBg === "rgb(255, 0, 0)", "p. a site can set --weirdmode-panel-padding and --weirdmode-panel-bg", api.pad + ", " + api.varBg);
    await sleep(500);

    // Back to Normal: computed styles as at load, nothing of ours left.
    await page.click("#wm-toggle");
    await sleep(700);
    const n2 = await blogState(page);
    const snap1 = await snapshot(page);
    const diffs = snap0.filter((x, k) => x !== snap1[k]);
    report(n2.mode === "normal" && n2.toggle === "false" && n2.panelStyle === 0 && n2.behindStyle === 0, "p. Normal again: toggle aria-pressed=false, no panel or behind style", JSON.stringify({ panel: n2.panelStyle, behind: n2.behindStyle }));
    report(diffs.length === 0, "p. Normal again: computed styles of html, body, the post and its text as at load", diffs.join(" || ") + (diffs.length ? " (was " + snap0.filter((x, k) => x !== snap1[k]).join(" || ") + ")" : ""));
    const injected = await page.evaluate(() => [...document.querySelectorAll("style")].filter((s) => /weirdmode/.test(s.id || "") || /weirdmode/.test(s.textContent)).length);
    report(injected === 0, "p. Normal again: no injected style element", injected + " left");
    report(said.length === 0, "p. nothing in the console", said.join(" | "));
    report(errors.length === 0, "p. no console errors", errors.join(" | "));
    await ctx.close();
  }

  // p2: data-theme forces the verdict; the system setting alone does not change it; the over
  // layer's blend follows the page.
  {
    const ctx = await browser.newContext({ viewport: { width: 900, height: 600 }, colorScheme: "dark" });
    const a = await blogPage(ctx);
    const s0 = await blogState(a.page);
    report(s0.dark === false && !s0.pill, "p. system dark, light page: the switch stays light (it follows the page)", JSON.stringify({ dark: s0.dark, pill: s0.pill }));
    await ctx.close();

    const ctx2 = await browser.newContext({ viewport: { width: 900, height: 600 } });
    const b = await blogPage(ctx2, '<script src="../weirdmode.js" data-panel="main.post" data-theme="dark"></script>');
    const f = await blogState(b.page);
    await setTheme(b.page, "dark");
    await sleep(500);
    const f2 = await blogState(b.page);
    report(f.dark === true && f.pill && f2.events.length === 0, "p. data-theme=\"dark\" forces the verdict; no theme events", JSON.stringify({ dark: f.dark, pill: f.pill, events: f2.events }));
    await ctx2.close();

    const ctx3 = await browser.newContext({ viewport: { width: 900, height: 600 } });
    const c = await blogPage(ctx3, '<script src="../weirdmode.js" data-layer="over" data-panel="main.post" data-remember="off"></script>', "?weirdmode=weird");
    const blend0 = await c.page.evaluate(() => [getComputedStyle(document.getElementById("weirdmode-canvas")).mixBlendMode, document.querySelectorAll("#weirdmode-panel").length]);
    await setTheme(c.page, "dark");
    await sleep(700);
    const blend1 = await c.page.evaluate(() => [getComputedStyle(document.getElementById("weirdmode-canvas")).mixBlendMode, weirdmode.dark, window.__theme.slice()]);
    report(blend0[0] === "multiply" && blend1[0] === "screen" && blend1[1] === true && blend1[2].length === 1, "p. over layer: the blend follows the site's theme (multiply -> screen)", blend0[0] + " -> " + blend1[0]);
    report(blend0[1] === 0, "p. over layer: no reading panel (behind only)");
    report(c.errors.length === 0, "p. no console errors", c.errors.join(" | "));
    await ctx3.close();
  }

  // q: ?weirdmode=weird applies to this page view only; the saved choice stays.
  {
    const ctx = await browser.newContext({ viewport: { width: 900, height: 600 } });
    const { page, errors } = await blogPage(ctx);
    await page.evaluate(() => localStorage.setItem("weirdmode.mode", "normal"));
    await page.goto(BLOG + "?weirdmode=weird", { waitUntil: "load" });
    await sleep(300);
    const r = await page.evaluate(() => [weirdmode.get(), localStorage.getItem("weirdmode.mode"), document.documentElement.getAttribute("data-weirdmode")]);
    report(r[0] === "weird" && r[2] === "weird" && r[1] === "normal", "q. ?weirdmode=weird shows Weird but leaves the saved choice", JSON.stringify(r));
    await page.goto(BLOG, { waitUntil: "load" });
    await sleep(200);
    const r2 = await page.evaluate(() => weirdmode.get());
    report(r2 === "normal", "q. the next visit without it is back to the saved choice", r2);
    await page.evaluate(() => weirdmode.set("weird"));
    const r3 = await page.evaluate(() => localStorage.getItem("weirdmode.mode"));
    report(r3 === "weird", "q. switching on the page still saves", r3);
    report(errors.length === 0, "q. no console errors", errors.join(" | "));
    await ctx.close();
  }

  // r: no WebGL: a shader background asked for by name gets one console.info line.
  {
    const NO_GL = () => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, o) { return /webgl/i.test(String(type)) ? null : get.call(this, type, o); };
    };
    const ctx = await browser.newContext({ viewport: { width: 900, height: 600 } });
    await ctx.addInitScript(NO_GL);
    const a = await blogPage(ctx, null, "?weirdmode=weird&weirdmode-bg=lava-lamp");
    await sleep(300);
    const shown = await a.page.evaluate(() => [weirdmode.current(), weirdmode.hasWebGL()]);
    await a.page.evaluate(() => weirdmode.show("hex-disco"));
    await sleep(200);
    const infos = a.said.filter((x) => /^info: /.test(x));
    report(!shown[1] && shown[0] && a.said.length === 1 && infos.length === 1 && /lava-lamp/.test(infos[0]) && infos[0].indexOf(shown[0]) >= 0,
      "r. no WebGL, ?weirdmode-bg=lava-lamp: one console.info line naming what was asked and shown; none for a second ask", a.said.join(" | "));
    const b = await blogPage(ctx, null, "?weirdmode=weird");
    await sleep(200);
    const got = await b.page.evaluate(() => weirdmode.show("lava-lamp"));
    report(got === null && b.said.length === 1 && /lava-lamp/.test(b.said[0]) && /nothing changed/.test(b.said[0]), "r. no WebGL, show(\"lava-lamp\"): one line, nothing changed", b.said.join(" | "));
    const c = await blogPage(ctx, null, "?weirdmode=weird&weirdmode-bg=matrix-rain");
    await sleep(300);
    report(c.said.length === 0, "r. no WebGL, a 2D background asked for: no console output", c.said.join(" | "));
    report(a.errors.length + b.errors.length + c.errors.length === 0, "r. no console errors");
    await ctx.close();
  }

  // s: the ticker leaves room at the foot of the page whatever the body's layout.
  {
    for (const [name, css] of [["block", ""], ["flex row", "body{display:flex}"], ["grid", "body{display:grid;grid-template-columns:1fr 160px}"],
      ["flex column", "body{display:flex;flex-direction:column}"], ["body scrolls", "html,body{height:100%}body{overflow:auto}"]]) {
      const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
      await ctx.route(/\/test\/features\.html/, async (route) => {
        const res = await route.fetch();
        const body = (await res.text()).replace("</title>", "</title>\n<style>main{padding-top:1500px!important}" + css + '</style>\n<script src="../weirdmode.js" data-remember="off"></script>');
        await route.fulfill({ response: res, body, headers: Object.assign({}, res.headers(), { "content-type": "text/html" }) });
      });
      const page = await ctx.newPage();
      await page.goto(FEATURES, { waitUntil: "load" });
      await sleep(150);
      const snap = await page.evaluate(() => { const cs = getComputedStyle(document.body); return [cs.paddingBottom, cs.height, document.documentElement.scrollHeight].join(); });
      await page.evaluate(() => weirdmode.set("weird"));
      await sleep(300);
      const r = await page.evaluate(() => {
        window.scrollTo(0, 1e6);
        const p = [...document.querySelectorAll("main > p")].pop().getBoundingClientRect(), t = document.getElementById("weirdmode-ticker").getBoundingClientRect();
        return [Math.round(p.bottom), Math.round(t.top)];
      });
      await page.evaluate(() => weirdmode.set("normal"));
      await sleep(200);
      const snap2 = await page.evaluate(() => { const cs = getComputedStyle(document.body); return [cs.paddingBottom, cs.height, document.documentElement.scrollHeight].join(); });
      report(r[0] <= r[1] && snap === snap2, "s. ticker: the last line scrolls clear, body " + name + "; Normal puts it back", "text ends " + r[0] + ", strip at " + r[1] + "; " + snap + " -> " + snap2);
      await ctx.close();
    }
  }
  // ---------------------------------------------------------------------------------------
  // t: the standard controls on test/controls.html, which uses every part and has a page
  // button for each level. The script tag's options can be changed as the page is served.
  // ---------------------------------------------------------------------------------------
  const CONTROLS = BASE + "test/controls.html";
  async function controlsPage(ctx, attrs) {
    if (attrs) {
      await ctx.route(/\/test\/controls\.html/, async (route) => {
        const res = await route.fetch();
        const a = Object.entries(attrs).map(([k, v]) => " " + k + '="' + v + '"').join("");
        const body = (await res.text()).replace('<script src="../weirdmode.js" id="weirdmode-script"', '<script src="../weirdmode.js" id="weirdmode-script" data-switch-style="segments"' + a);
        await route.fulfill({ response: res, body, headers: Object.assign({}, res.headers(), { "content-type": "text/html" }) });
      });
    }
    const page = await ctx.newPage();
    const errors = watchErrors(page);
    await page.addInitScript(() => { window.__ev = []; for (const t of ["parts", "controls", "pin"]) document.addEventListener("weirdmode:" + t, (e) => window.__ev.push([t, e.detail])); });
    await page.goto(CONTROLS, { waitUntil: "load" });
    await sleep(200);
    return { page, errors };
  }
  const partsDom = (page) => page.evaluate(() => ({
    title: document.getElementById("title").getAttribute("data-weirdmode-style"),
    tag: document.getElementById("tag").textContent,
    pic: document.getElementById("pic").getAttribute("src"),
    ticker: !!document.getElementById("weirdmode-ticker"),
    canvas: !!document.getElementById("weirdmode-canvas"),
    behind: !!document.getElementById("weirdmode-style"),
    panel: !!document.getElementById("weirdmode-panel")
  }));
  const setBtn = (page) => page.evaluate(() => { const b = document.getElementById("weirdmode-switch").shadowRoot.querySelector(".wm-set"); return { shown: !!b && !b.hidden && b.getClientRects().length > 0, expanded: b && b.getAttribute("aria-expanded"), label: b && b.getAttribute("aria-label") }; });
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const { page, errors } = await controlsPage(ctx);

    // Level 1: the settings button is there only in Weird.
    const s0 = await setBtn(page);
    await page.locator("#b-weird").click();
    await sleep(400);
    const s1 = await setBtn(page);
    report(!s0.shown && s1.shown && s1.label === "Weird mode settings", "t. the switch's settings button shows only in Weird", "normal " + s0.shown + ", weird " + s1.shown);

    // Level 2 by the switch's button; Esc closes it and focus goes back.
    await page.locator("#weirdmode-switch .wm-set").click();
    await sleep(300);
    let c = await ctlState(page);
    const exp1 = (await setBtn(page)).expanded;
    report(c.level === "sidebar" && c.side && !c.pick && /wm-side/.test(c.active) && exp1 === "true", "t. level 2: the settings button opens the sidebar, moves focus into it, aria-expanded=true", JSON.stringify({ level: c.level, active: c.active, expanded: exp1 }));
    await page.keyboard.press("Escape");
    await sleep(200);
    c = await ctlState(page);
    report(c.level === "switch" && !c.host && /wm-set/.test(c.active), "t. Esc closes the sidebar and focus returns to the settings button", JSON.stringify({ level: c.level, active: c.active }));
    // By its close button.
    await page.locator("#weirdmode-switch .wm-set").click();
    await sleep(200);
    await page.locator("#weirdmode-controls .wm-side [data-act=close]").click();
    await sleep(200);
    c = await ctlState(page);
    report(c.level === "switch" && !c.host, "t. the sidebar's close button closes it", c.level);
    // By the API.
    const api = await page.evaluate(() => { const a = weirdmode.controls.open("sidebar"); const b = weirdmode.controls.level; const m = weirdmode.controls.max; weirdmode.controls.close(); return [a, b, m, weirdmode.controls.level, !!document.getElementById("weirdmode-controls")]; });
    report(api[0] === "sidebar" && api[1] === "sidebar" && api[2] === "sidebar" && api[3] === "switch" && !api[4], "t. controls.open/close/level/max from script", api.join(","));
    // By a page button, from Normal: Weird first; the button gets aria-expanded; Esc returns focus to it.
    await page.evaluate(() => weirdmode.set("normal"));
    await page.locator("#b-sidebar").click();
    await sleep(300);
    c = await ctlState(page);
    const pe = await page.evaluate(() => [document.getElementById("b-sidebar").getAttribute("aria-expanded"), document.getElementById("b-full").getAttribute("aria-expanded")]);
    report(c.mode === "weird" && c.level === "sidebar" && pe[0] === "true" && pe[1] === "true", "t. a page button opens the sidebar from Normal, turning Weird on; aria-expanded follows", JSON.stringify({ mode: c.mode, expanded: pe }));
    await page.keyboard.press("Escape");
    await sleep(200);
    c = await ctlState(page);
    const pe2 = await page.evaluate(() => document.getElementById("b-sidebar").getAttribute("aria-expanded"));
    report(c.level === "switch" && c.active === "b-sidebar" && pe2 === "false", "t. Esc after a page button: focus returns to that button", JSON.stringify({ active: c.active, expanded: pe2 }));
    await page.locator("#b-sidebar").click();
    await sleep(200);
    await page.locator("#b-close").click();
    await sleep(200);
    report((await ctlState(page)).level === "switch", "t. a data-weirdmode-controls=\"close\" button closes the controls");
    const ev = await page.evaluate(() => window.__ev.filter((e) => e[0] === "controls").map((e) => e[1].level));
    report(ev.length >= 8 && ev[0] === "sidebar" && ev[1] === "switch", "t. weirdmode:controls fires with the level", ev.join(" "));

    // Each part switch turns its part off at once and back on, seen on the page.
    await page.evaluate(() => weirdmode.controls.open("sidebar"));
    await sleep(300);
    const on0 = await partsDom(page);
    const used = await page.evaluate(() => weirdmode.parts.used());
    const switches = await page.evaluate(() => [...document.getElementById("weirdmode-controls").shadowRoot.querySelectorAll(".wm-side [data-part]")].map((b) => b.getAttribute("data-part") + ":" + b.getAttribute("role")));
    report(used.join() === "backgrounds,seasonal,titles,taglines,pictures,ticker,scenes" && switches.length === used.length && switches.every((x) => /:switch$/.test(x)),
      "t. the sidebar has a role=switch for each part the page uses", switches.join(" "));
    report(!!on0.title && on0.tag !== "The original tagline." && on0.pic !== "../demo/cat-happy.svg" && on0.ticker && on0.canvas && on0.behind && on0.panel, "t. Weird with every part on", JSON.stringify(on0));
    const offCheck = {
      titles: (d) => d.title === null, taglines: (d) => d.tag === "The original tagline.", pictures: (d) => d.pic === "../demo/cat-happy.svg",
      ticker: (d) => !d.ticker, backgrounds: (d) => !d.canvas && !d.behind && !d.panel
    };
    for (const part of Object.keys(offCheck)) {
      const sw = page.locator('#weirdmode-controls .wm-side [data-part="' + part + '"]');
      await sw.click();
      await sleep(150);
      const off = await partsDom(page), aOff = await sw.getAttribute("aria-checked");
      await sw.click();
      await sleep(400);
      const on = await partsDom(page), aOn = await sw.getAttribute("aria-checked");
      report(offCheck[part](off) && !offCheck[part](on) && aOff === "false" && aOn === "true", "t. the " + part + " switch turns it off (Normal state) and back on", JSON.stringify({ off: aOff, on: aOn }));
    }
    const pev = await page.evaluate(() => window.__ev.filter((e) => e[0] === "parts").map((e) => e[1].part + "=" + e[1].on));
    report(pev.length === 10 && pev[0] === "titles=false" && pev[1] === "titles=true", "t. weirdmode:parts fires for each change", pev.join(" "));
    await page.screenshot({ path: join(shots, "t-sidebar-1280.png") });

    // Saved state survives a reload.
    await page.locator('#weirdmode-controls .wm-side [data-part="ticker"]').click();
    await page.evaluate(() => weirdmode.pin("taglines", "Two lines"));
    await sleep(200);
    const store = await page.evaluate(() => [localStorage.getItem("weirdmode.parts"), localStorage.getItem("weirdmode.pins")]);
    await page.reload({ waitUntil: "load" });
    await sleep(400);
    const r = await partsDom(page), rs = await page.evaluate(() => [weirdmode.get(), weirdmode.parts.get("ticker"), weirdmode.pins().taglines]);
    report(rs[0] === "weird" && rs[1] === false && !r.ticker && r.tag === "Two lines" && rs[2] === "Two lines" && /ticker/.test(store[0] || "") && /Two lines/.test(store[1] || ""),
      "t. a part turned off and a pin are saved and come back after a reload", JSON.stringify({ parts: store[0], pins: store[1], tag: r.tag }));
    await page.evaluate(() => { weirdmode.parts.set("ticker", true); weirdmode.pin("taglines", null); });

    // The pickers: every part with something to pick is an expandable row in the sidebar.
    await page.evaluate(() => weirdmode.controls.open("sidebar"));
    await sleep(500);
    const SH = "document.getElementById('weirdmode-controls').shadowRoot";
    const secs = () => page.evaluate(() => [...document.getElementById("weirdmode-controls").shadowRoot.querySelectorAll("[data-act=sec]")].map((b) => b.getAttribute("data-sec") + ":" + b.getAttribute("aria-expanded")));
    const sec0 = await secs();
    const rows = await page.evaluate(() => [...document.getElementById("weirdmode-controls").shadowRoot.querySelectorAll(".wm-side .wm-prow")].map((r) => {
      const e = r.querySelector("[data-act=sec]"), sw = r.querySelector("[data-part]");
      const t = document.getElementById("weirdmode-controls").shadowRoot.getElementById(e.getAttribute("aria-controls"));
      return { sec: e.getAttribute("data-sec"), switchRight: !!sw && sw.getBoundingClientRect().left > e.getBoundingClientRect().left, hasCtl: !!t, label: e.textContent.trim().length > 0 };
    }));
    const plain = await page.evaluate(() => [...document.getElementById("weirdmode-controls").shadowRoot.querySelectorAll(".wm-side [data-part]")].filter((b) => !b.closest(".wm-prow")).map((b) => b.getAttribute("data-part")));
    report(rows.length >= 4 && rows.every((r) => r.switchRight && r.hasCtl && r.label) && plain.join() === "ticker,scenes" && sec0.every((x) => /:false$/.test(x)),
      "t. every part with something to pick is an expandable row with its switch at the right; Ticker and Skits stay plain switches; all start collapsed", JSON.stringify({ rows: rows.map((r) => r.sec), plain, sec0 }));
    await page.screenshot({ path: join(shots, "t-sidebar-parts-1280.png") });

    // One picker at a time, beside the sidebar at 1280.
    await page.locator('#weirdmode-controls [data-act=sec][data-sec="titles"]').click();
    await sleep(300);
    c = await ctlState(page);
    const pk = await page.evaluate(() => { const R = document.getElementById("weirdmode-controls").shadowRoot, p = R.querySelector(".wm-pick"), s = R.querySelector(".wm-side"), pb = p.getBoundingClientRect(), sb = s.getBoundingClientRect(); return { right: Math.round(pb.right) <= Math.round(sb.left) + 1, top: Math.round(pb.top) === Math.round(sb.top), bottom: Math.round(pb.bottom) === Math.round(sb.bottom), w: Math.round(pb.width), title: (p.querySelector("h2") || {}).textContent, close: !!p.querySelector("[data-act=pickclose]"), ctl: R.querySelector('[data-act=sec][data-sec="titles"]').getAttribute("aria-controls") }; });
    report(c.pick && c.open.join() === "titles" && pk.right && pk.top && pk.bottom && pk.w >= 340 && pk.w <= 420 && /^Titles?/i.test(pk.title || "") && pk.close && /wm-pick/.test(pk.ctl) && /wm-pick/.test(c.active || ""),
      "t. expanding a row opens its picker as a panel beside the sidebar (same top and bottom, 340-420 px, title, close button) and moves focus into it", JSON.stringify({ open: c.open, pk, active: c.active }));
    await page.locator('#weirdmode-controls [data-act=sec][data-sec="backgrounds"]').click();
    await sleep(300);
    c = await ctlState(page);
    const ttl = await page.evaluate(() => document.getElementById("weirdmode-controls").shadowRoot.querySelector(".wm-pick h2").textContent);
    report(c.open.join() === "backgrounds" && /Background/i.test(ttl), "t. only one picker is open at a time: opening Backgrounds replaces Titles", JSON.stringify({ open: c.open, ttl }));
    // Live thumbnails run only while a picker is open.
    await page.screenshot({ path: join(shots, "t-picker-1280.png") });
    await sleep(1200);
    const drawn = await page.evaluate(() => [...document.getElementById("weirdmode-controls").shadowRoot.querySelectorAll(".wm-pick [data-act=bg] canvas")].slice(0, 6).map((c) => {
      if (!c.width) return false;
      const d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let mn = 255, mx = 0;
      for (let i = 0; i < d.length; i += 16) { mn = Math.min(mn, d[i]); mx = Math.max(mx, d[i]); }
      return mx - mn > 20;
    }));
    report(drawn.filter(Boolean).length >= 4, "t. background tiles in the open picker show live pictures", drawn.join(","));
    await page.locator('#weirdmode-controls [data-act=bg][data-id="matrix-rain"]').click();
    await sleep(300);
    const bg = await page.evaluate(() => [weirdmode.current(), weirdmode.holding, weirdmode.pins().backgrounds]);
    c = await ctlState(page);
    report(bg[0] === "matrix-rain" && bg[1] === true && bg[2] === "matrix-rain" && c.marked.join() === "matrix-rain", "t. a background tile in the picker shows it, holds it and is marked", bg.join(","));
    await page.locator('#weirdmode-controls [data-act=sec][data-sec="titles"]').click();
    await sleep(300);
    await page.locator('#weirdmode-controls [data-act=title][data-v="7"]').click();
    await page.evaluate(() => weirdmode.rotate());
    await sleep(200);
    const t7 = await page.evaluate(() => [document.getElementById("title").getAttribute("data-weirdmode-style"), weirdmode.pins().titles,
      document.getElementById("weirdmode-controls").shadowRoot.querySelector('[data-act=title][data-v="7"]').getAttribute("aria-pressed")]);
    report(t7[0] === "7" && t7[1] === 7 && t7[2] === "true", "t. a title style in the picker pins every title, through a rotate", t7.join(","));
    await page.locator('#weirdmode-controls [data-act=title][data-v=""]').click();
    await page.locator('#weirdmode-controls [data-act=sec][data-sec="backgrounds"]').click();
    await sleep(300);
    await page.locator('#weirdmode-controls [data-act=bg][data-id=""]').click();
    await sleep(200);
    const un = await page.evaluate(() => [weirdmode.pins().titles, weirdmode.pins().backgrounds, weirdmode.holding]);
    const pinEv = await page.evaluate(() => window.__ev.filter((e) => e[0] === "pin").map((e) => e[1].part + "=" + e[1].value));
    report(un[0] === null && un[1] === null && un[2] === false, "t. Rotate and Surprise me unpin, and backgrounds change by themselves again", un.join(","));
    report(pinEv.indexOf("titles=7") >= 0 && pinEv.indexOf("titles=null") >= 0, "t. weirdmode:pin fires", pinEv.join(" "));
    // Escape: first the picker, then the sidebar. Focus goes back to the expand button, then to the page button.
    c = await ctlState(page);
    await page.keyboard.press("Escape");
    await sleep(250);
    const e1 = await ctlState(page);
    await page.keyboard.press("Escape");
    await sleep(250);
    const e2 = await ctlState(page);
    report(c.pick && !e1.pick && e1.side && e1.level === "sidebar" && e1.active === "sec" && e2.level === "switch" && !e2.host,
      "t. Esc closes the picker first and puts focus on its expand button; a second Esc closes the sidebar", JSON.stringify({ before: c.pick, e1: [e1.pick, e1.side, e1.active], e2: [e2.level, e2.host] }));
    // Collapse by the row's own button, and by the picker's close button; focus returns to the expand button.
    await page.evaluate(() => weirdmode.controls.open("sidebar"));
    await sleep(400);
    const sb = '#weirdmode-controls [data-act=sec][data-sec="taglines"]';
    await page.locator(sb).click();
    await sleep(250);
    const o1 = await ctlState(page);
    await page.locator(sb).click();
    await sleep(250);
    const o2 = await ctlState(page);
    await page.locator(sb).click();
    await sleep(250);
    await page.locator("#weirdmode-controls .wm-pick [data-act=pickclose]").click();
    await sleep(250);
    const o3 = await ctlState(page);
    report(o1.open.join() === "taglines" && o1.pick && !o2.pick && o2.open.length === 0 && !o3.pick && o3.open.length === 0 && o3.active === "sec" && o3.side,
      "t. collapsing the row or pressing the picker's close button closes the picker; focus returns to the expand button", JSON.stringify({ o1: [o1.open, o1.pick], o2: [o2.open, o2.pick], o3: [o3.open, o3.pick, o3.active] }));
    // Keyboard: Enter on the expand button opens it, Tab reaches a tile, Space picks it.
    await page.locator(sb).focus();
    await page.keyboard.press("Enter");
    await sleep(250);
    const k1 = await ctlState(page);
    await page.keyboard.press(TAB);
    await page.keyboard.press(TAB);
    const kfocus = await page.evaluate(() => { let a = document.getElementById("weirdmode-controls").shadowRoot.activeElement; return a && [a.getAttribute("data-act"), !!a.closest(".wm-pick")]; });
    report(k1.pick && k1.open.join() === "taglines" && kfocus && kfocus[1], "t. keyboard: Enter on the expand button opens the picker and Tab walks into its tiles", JSON.stringify({ open: k1.open, kfocus }));
    await page.keyboard.press("Escape");
    await sleep(200);
    await page.screenshot({ path: join(shots, "t-sidebar-after-1280.png") });
    await page.keyboard.press("Escape");
    await sleep(200);
    c = await ctlState(page);
    report(c.level === "switch" && !c.host, "t. Esc closes the sidebar", c.level);
    // A page button for the old name "full" opens the sidebar and keeps its aria-expanded in step.
    await page.locator("#b-full").click();
    await sleep(500);
    c = await ctlState(page);
    const fe = await page.evaluate(() => [document.getElementById("b-full").getAttribute("aria-expanded"), document.getElementById("b-sidebar").getAttribute("aria-expanded")]);
    report(c.level === "sidebar" && c.side && !c.pick && fe.join() === "true,true", "t. the old data-weirdmode-controls=\"full\" button opens the sidebar", JSON.stringify({ level: c.level, expanded: fe }));
    await page.keyboard.press("Escape");
    await sleep(200);
    c = await ctlState(page);
    report(c.level === "switch" && c.active === "b-full", "t. Esc after the old \"full\" button returns focus to it", JSON.stringify({ level: c.level, active: c.active }));
    await page.evaluate(() => weirdmode.controls.open("full"));
    await sleep(300);
    c = await ctlState(page);
    report(c.level === "sidebar" && c.side, "t. controls.open(\"full\") opens the sidebar", c.level);

    // Normal leaves nothing of the controls behind.
    await page.evaluate(() => weirdmode.controls.open("full"));
    await sleep(300);
    await page.evaluate(() => weirdmode.set("normal"));
    await sleep(300);
    const left = await page.evaluate(() => ({
      host: !!document.getElementById("weirdmode-controls"),
      wm: [...document.querySelectorAll("*")].filter((e) => [...e.classList].some((k) => /^wm-/.test(k))).length,
      styles: [...document.querySelectorAll("style[id^=weirdmode]")].map((s) => s.id),
      level: weirdmode.controls.level
    }));
    report(!left.host && left.wm === 0 && left.styles.length === 0 && left.level === "switch", "t. Normal closes the controls and leaves no wm- element and no weirdmode style", JSON.stringify(left));
    report(errors.length === 0, "t. no console errors", errors.join(" | "));
    await ctx.close();
  }

  // t: the rainbow switch, thumbnails that stop with the picker, a narrow window, a 375 px phone, and data-controls="full".
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await ctx.addInitScript(RAF_COUNTER);
    const { page, errors } = await controlsPage(ctx);
    await page.evaluate(() => { weirdmode.set("weird"); weirdmode.controls.open("sidebar"); });
    await sleep(500);
    const RB = "linear-gradient";
    const track = (theme) => page.evaluate((th) => {
      const R = document.getElementById("weirdmode-controls").shadowRoot, box = R.querySelector(".wm-c");
      box.classList.toggle("wm-dark", th === "dark");
      const out = {};
      for (const sw of R.querySelectorAll(".wm-side [role=switch]")) {
        const k = sw.querySelector(".wm-knob") || sw, cs = getComputedStyle(k);
        out[sw.getAttribute("data-part") || sw.hasAttribute("data-auto") && "auto" || "x"] = [sw.getAttribute("aria-checked"), cs.backgroundImage.indexOf("linear-gradient") === 0 && /255, 95, 109/.test(cs.backgroundImage) && /180, 140, 255/.test(cs.backgroundImage), cs.backgroundColor];
      }
      return out;
    }, theme);
    for (const th of ["light", "dark"]) {
      const o = await track(th), ons = Object.values(o).filter((v) => v[0] === "true"), offs = Object.values(o).filter((v) => v[0] === "false");
      report(ons.length > 0 && ons.every((v) => v[1]), "t. rainbow: a switch that is on has the rainbow track (" + th + ")", JSON.stringify(o));
      await page.locator('#weirdmode-controls .wm-side [data-part="ticker"]').click();
      await sleep(200);
      const o2 = await track(th);
      report(o2.ticker[0] === "false" && !o2.ticker[1] && o2.ticker[2] !== "rgba(0, 0, 0, 0)", "t. rainbow: a switch turned off goes back to plain gray (" + th + ")", JSON.stringify(o2.ticker));
      await page.locator('#weirdmode-controls .wm-side [data-part="ticker"]').click();
      await sleep(200);
    }
    await page.evaluate(() => document.getElementById("weirdmode-controls").shadowRoot.querySelector(".wm-c").classList.remove("wm-dark"));
    const knob = await page.evaluate(() => { const k = document.getElementById("weirdmode-controls").shadowRoot.querySelector('.wm-side [data-part="titles"] .wm-knob'); const a = getComputedStyle(k, "::after"); return [a.backgroundColor, a.boxShadow, k.getBoundingClientRect().width > 20]; });
    report(knob[0] !== "rgba(0, 0, 0, 0)" && /rgb/.test(knob[1]) && knob[2], "t. rainbow: the knob stays visible (a dark ring) on the colored track", JSON.stringify(knob));
    await page.screenshot({ path: join(shots, "t-rainbow-1280.png"), clip: { x: 880, y: 0, width: 400, height: 800 } });

    // Thumbnails run only while a picker is open.
    await page.evaluate(() => weirdmode.parts.set("backgrounds", false));
    await sleep(500);
    const rafOver = async (ms) => { const a = await page.evaluate(() => window.__raf); await sleep(ms); return (await page.evaluate(() => window.__raf)) - a; };
    const idle = await rafOver(800);
    await page.locator('#weirdmode-controls [data-act=sec][data-sec="backgrounds"]').click();
    await sleep(800);
    const live = await rafOver(800);
    await page.locator('#weirdmode-controls [data-act=sec][data-sec="backgrounds"]').click();
    await sleep(600);
    const after = await rafOver(800);
    report(live > idle + 10 && after <= idle + 5, "t. thumbnails animate only while a picker is open", JSON.stringify({ idle, live, after }));
    await page.evaluate(() => weirdmode.parts.set("backgrounds", true));
    await ctx.close();
    report(errors.length === 0, "t. no console errors", errors.join(" | "));
  }

  // t: a window too narrow for both panels falls back to the inline picker.
  {
    const ctx = await browser.newContext({ viewport: { width: 700, height: 800 } });
    const { page, errors } = await controlsPage(ctx);
    await page.evaluate(() => { weirdmode.set("weird"); weirdmode.controls.open("sidebar"); });
    await sleep(400);
    await page.locator('#weirdmode-controls [data-act=sec][data-sec="backgrounds"]').click();
    await sleep(400);
    const n = await page.evaluate(() => { const R = document.getElementById("weirdmode-controls").shadowRoot, e = R.querySelector('[data-act=sec][data-sec="backgrounds"]'), b = R.getElementById(e.getAttribute("aria-controls")), pk = R.querySelector(".wm-pick"); return { inline: !!b && !b.hidden && !!b.closest(".wm-side") && b.getBoundingClientRect().height > 50, pkShown: !!pk && !pk.hidden && getComputedStyle(pk).display !== "none", sw: document.documentElement.scrollWidth - document.documentElement.clientWidth }; });
    report(n.inline && !n.pkShown && n.sw <= 0, "t. 700 px: too narrow for a side panel, so the picker opens inline", JSON.stringify(n));
    await page.setViewportSize({ width: 1280, height: 800 });
    await sleep(500);
    const w = await ctlState(page);
    const wide = await page.evaluate(() => { const pk = document.getElementById("weirdmode-controls").shadowRoot.querySelector(".wm-pick"); return !!pk && !pk.hidden && getComputedStyle(pk).display !== "none"; });
    report(w.open.join() === "backgrounds" && wide, "t. widening the window moves the open picker into the side panel", JSON.stringify({ open: w.open, wide }));
    report(errors.length === 0, "t. no console errors", errors.join(" | "));
    await ctx.close();
  }

  // t: a 375 px phone, light and dark.
  {
    const ctx = await browser.newContext({ viewport: { width: 375, height: 760 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, colorScheme: "dark" });
    const { page, errors } = await controlsPage(ctx);
    await page.evaluate(() => { weirdmode.set("weird"); weirdmode.controls.open("sidebar"); });
    await sleep(500);
    await page.locator('#weirdmode-controls [data-act=sec][data-sec="backgrounds"]').click();
    await sleep(900);
    const r = await page.evaluate(() => { const R = document.getElementById("weirdmode-controls").shadowRoot, e = R.querySelector('[data-act=sec][data-sec="backgrounds"]'), b = R.getElementById(e.getAttribute("aria-controls")), s = R.querySelector(".wm-side"); return { under: !b.hidden && b.getBoundingClientRect().top >= e.getBoundingClientRect().bottom - 1, side: s.scrollWidth - s.clientWidth, page: document.documentElement.scrollWidth - document.documentElement.clientWidth, right: Math.round(b.getBoundingClientRect().right) <= 376 }; });
    report(r.under && r.side <= 0 && r.page <= 0 && r.right, "t. 375 px: the Backgrounds picker is inline under its row with no sideways scroll", JSON.stringify(r));
    await page.screenshot({ path: join(shots, "t-picker-375.png") });
    report(errors.length === 0, "t. no console errors", errors.join(" | "));
    await ctx.close();
  }

  // t: data-controls="full" is an old name for "sidebar".
  {
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
    const b = await controlsPage(ctx, { "data-controls": "full" });
    const o = await b.page.evaluate(() => { weirdmode.set("weird"); return [weirdmode.controls.max, weirdmode.controls.open("full"), weirdmode.controls.level, weirdmode.controls.open("sidebar")]; });
    await sleep(300);
    const side = await b.page.evaluate(() => { const R = document.getElementById("weirdmode-controls").shadowRoot; return [!!R.querySelector(".wm-side"), R.querySelectorAll(".wm-full,[data-act=full]").length]; });
    report(o.join() === "sidebar,sidebar,sidebar,sidebar" && side[0] && side[1] === 0, "t. data-controls=\"full\" behaves as \"sidebar\": max and level say sidebar, no full view", JSON.stringify({ o, side }));
    report(b.errors.length === 0, "t. no console errors", b.errors.join(" | "));
    await ctx.close();
  }

  // t: nothing saved with data-remember="off".
  {
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
    const { page, errors } = await controlsPage(ctx, { "data-remember": "off" });
    await page.evaluate(() => { weirdmode.set("weird"); weirdmode.parts.set("ticker", false); weirdmode.pin("titles", 3); });
    await sleep(200);
    const keys = await page.evaluate(() => Object.keys(localStorage).filter((k) => /^weirdmode/.test(k)));
    await page.reload({ waitUntil: "load" });
    await sleep(200);
    const after = await page.evaluate(() => [weirdmode.parts.get("ticker"), weirdmode.pins().titles]);
    report(keys.length === 0 && after[0] === true && after[1] === null, "t. data-remember=\"off\": parts and pins are not saved", JSON.stringify({ keys, after }));
    report(errors.length === 0, "t. no console errors", errors.join(" | "));
    await ctx.close();
  }

  // t: the caps.
  {
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
    const { page, errors } = await controlsPage(ctx, { "data-controls": "switch" });
    await page.evaluate(() => weirdmode.set("weird"));
    await sleep(200);
    const s = await setBtn(page);
    const opened = await page.evaluate(() => [weirdmode.controls.open("sidebar"), weirdmode.controls.open("full"), weirdmode.controls.max]);
    await page.locator("#b-sidebar").click();
    await sleep(200);
    const c = await ctlState(page);
    report(!s.shown && opened.join() === "switch,switch,switch" && !c.host, "t. data-controls=\"switch\": no settings button, nothing opens", JSON.stringify({ shown: s.shown, opened, host: c.host }));
    report(errors.length === 0, "t. no console errors", errors.join(" | "));
    await ctx.close();
    const ctx2 = await browser.newContext({ viewport: { width: 1000, height: 700 } });
    const b = await controlsPage(ctx2, { "data-controls": "sidebar" });
    const o2 = await b.page.evaluate(() => [weirdmode.controls.open("full"), weirdmode.controls.open("sidebar"), weirdmode.controls.open("full"),
      document.getElementById("weirdmode-controls").shadowRoot.querySelectorAll("[data-act=full]").length]);
    report(o2[0] === "sidebar" && o2[1] === "sidebar" && o2[2] === "sidebar" && o2[3] === 0, "t. data-controls=\"sidebar\": the sidebar opens; \"full\" is an old name for it; no Choose exactly button", o2.join(","));
    report(b.errors.length === 0, "t. no console errors", b.errors.join(" | "));
    await ctx2.close();
  }

  // t: phone width: the sidebar is a bottom sheet; a picker opens inline.
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    const { page, errors } = await controlsPage(ctx);
    await page.evaluate(() => { weirdmode.set("weird"); weirdmode.controls.open("sidebar"); });
    await sleep(500);
    const r = await page.evaluate(() => {
      const b = document.getElementById("weirdmode-controls").shadowRoot.querySelector(".wm-side").getBoundingClientRect();
      const tk = document.getElementById("weirdmode-ticker");
      return { l: Math.round(b.left), r: Math.round(b.right), b: Math.round(b.bottom + (tk ? tk.offsetHeight : 0)), t: Math.round(b.top), vw: innerWidth, vh: innerHeight, sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth };
    });
    report(r.l === 0 && r.r === r.vw && r.b === r.vh && r.t > 0 && r.sw <= r.cw, "t. 390 px: the sidebar is a bottom sheet, no sideways scroll", JSON.stringify(r));
    await page.screenshot({ path: join(shots, "t-sidebar-390.png") });
    // The picker opens inline under its row on a phone; nothing scrolls sideways, focus stays on the expand button.
    await page.locator('#weirdmode-controls [data-act=sec][data-sec="titles"]').click();
    await sleep(500);
    const f = await page.evaluate(() => {
      const R = document.getElementById("weirdmode-controls").shadowRoot, e = R.querySelector('[data-act=sec][data-sec="titles"]'), row = e.closest(".wm-prow"), body = R.getElementById(e.getAttribute("aria-controls")), s = R.querySelector(".wm-side");
      const bb = body.getBoundingClientRect(), eb = e.getBoundingClientRect(), pk = R.querySelector(".wm-pick");
      let a = R.activeElement;
      return { under: !body.hidden && bb.top >= eb.bottom - 1 && row.contains(body), inView: bb.right <= innerWidth + 1 && bb.left >= -1, sideOver: s.scrollWidth - s.clientWidth, sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, pkHidden: !pk || getComputedStyle(pk).display === "none" || pk.hidden, expanded: e.getAttribute("aria-expanded"), onBtn: a === e, tiles: body.querySelectorAll("[data-act=title]").length, small: [...R.querySelectorAll("button")].filter((b) => b.getClientRects().length && (b.getBoundingClientRect().height < 43.5)).map((b) => b.getAttribute("data-act") + ":" + Math.round(b.getBoundingClientRect().height)).slice(0, 4) };
    });
    report(f.under && f.inView && f.sideOver <= 0 && f.sw <= f.cw && f.pkHidden && f.expanded === "true" && f.onBtn && f.tiles > 3, "t. 390 px: the picker opens inline under its row, no sideways scroll, focus stays on the expand button", JSON.stringify(f));
    report(f.small.length === 0, "t. 390 px: buttons in the controls are at least 44 px tall", f.small.join(" "));
    await page.screenshot({ path: join(shots, "t-picker-390.png") });
    await page.keyboard.press("Escape");
    await sleep(300);
    const fc = await ctlState(page);
    report(fc.level === "sidebar" && fc.open.length === 0 && fc.active === "sec", "t. 390 px: Esc closes the inline picker first and returns focus to its expand button", JSON.stringify({ level: fc.level, open: fc.open, active: fc.active }));
    report(errors.length === 0, "t. no console errors", errors.join(" | "));
    await ctx.close();
  }

  // Screenshots for review: the home page, and the sidebar on the blog page in its light theme.
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    await page.goto(DEMO + "?weirdmode=weird", { waitUntil: "load" });
    await sleep(1200);
    await page.screenshot({ path: join(shots, "u-home-weird-1280.png") });
    await page.evaluate(() => weirdmode.controls.open("sidebar"));
    await sleep(500);
    await page.screenshot({ path: join(shots, "u-home-sidebar-1280.png") });
    await page.evaluate(() => document.getElementById("weirdmode-controls").shadowRoot.querySelector('[data-act=sec][data-sec="backgrounds"]').click());
    await sleep(1500);
    await page.screenshot({ path: join(shots, "u-home-picker-1280.png") });
    await ctx.close();
    const ctx2 = await browser.newContext({ viewport: { width: 1000, height: 760 } });
    const { page: blog, errors } = await blogPage(ctx2, null, "?weirdmode=weird");
    await setTheme(blog, "light");
    await blog.evaluate(() => weirdmode.controls.open("sidebar"));
    await sleep(600);
    const light = await blog.evaluate(() => document.getElementById("weirdmode-controls").shadowRoot.querySelector(".wm-c").classList.contains("wm-dark"));
    await blog.screenshot({ path: join(shots, "u-blog-sidebar-light.png") });
    await setTheme(blog, "dark");
    await sleep(700);
    const darkNow = await blog.evaluate(() => document.getElementById("weirdmode-controls").shadowRoot.querySelector(".wm-c").classList.contains("wm-dark"));
    report(!light && darkNow, "u. the sidebar follows the site's light and dark theme", light + " -> " + darkNow);
    await blog.screenshot({ path: join(shots, "u-blog-sidebar-dark.png") });
    report(errors.length === 0, "u. no console errors", errors.join(" | "));
    await ctx2.close();
  }

  // v: the joined bar (switch docked in the ticker strip) and skits.
  {
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
    const { page, errors } = await featuresPage(ctx, { "data-start": "weird" });
    await sleep(300);
    const geo = () => page.evaluate(() => {
      const sw = document.getElementById("weirdmode-switch").getBoundingClientRect(), tk = document.getElementById("weirdmode-ticker");
      const t = tk && tk.getBoundingClientRect(), v = tk && tk.querySelector(".wm-view").getBoundingClientRect();
      return { sw: [sw.left, sw.right, sw.top, sw.bottom].map(Math.round), bottom: Math.round(innerHeight - sw.bottom), right: Math.round(innerWidth - sw.right),
        has: !!tk, flush: !!t && t.left === 0 && t.bottom === innerHeight && t.right === innerWidth,
        inside: !!t && sw.left >= t.left && sw.right <= t.right && sw.top >= t.top && sw.bottom <= t.bottom,
        clear: !!v && (v.right <= sw.left + 0.5 || v.left >= sw.right - 0.5 || v.bottom <= sw.top + 0.5 || v.top >= sw.bottom - 0.5) };
    });
    const d = await geo();
    report(d.has && d.flush && d.inside && d.clear, "v. docked: strip flush at the bottom, switch inside it, text area clear of the switch", JSON.stringify(d));
    await page.evaluate(() => weirdmode.parts.set("ticker", false));
    await sleep(150);
    const f1 = await geo();
    report(!f1.has && f1.bottom === 12 && f1.right === 12, "v. ticker part off: the switch is back at its floating spot (12 px from the corner)", JSON.stringify(f1));
    await page.evaluate(() => weirdmode.parts.set("ticker", true));
    await sleep(150);
    const d2 = await geo();
    await page.evaluate(() => weirdmode.set("normal"));
    await sleep(150);
    const f2 = await geo();
    report(d2.inside && !f2.has && f2.bottom === 12 && f2.right === 12, "v. Normal: the strip is gone and the switch floats at its spot", JSON.stringify([d2.inside, f2]));
    await page.evaluate(() => weirdmode.set("weird"));
    await sleep(200);

    // The part has a plain switch row that toggles.
    await page.evaluate(() => weirdmode.controls.open("sidebar"));
    await sleep(250);
    const row = () => page.evaluate(() => { const b = document.getElementById("weirdmode-controls").shadowRoot.querySelector('.wm-side [data-part="scenes"]'); return b && { role: b.getAttribute("role"), on: b.getAttribute("aria-checked"), text: b.closest("div,li,label") ? b.closest("div,li,label").textContent.trim() : "" }; });
    const r0 = await row();
    await page.evaluate(() => document.getElementById("weirdmode-controls").shadowRoot.querySelector('.wm-side [data-part="scenes"]').click());
    await sleep(150);
    const r1 = await row(), off = await page.evaluate(() => weirdmode.parts.get("scenes"));
    report(r0 && r0.role === "switch" && r0.on === "true" && /Skits/.test(r0.text) && r1.on === "false" && off === false, "v. Skits has a switch row that toggles", JSON.stringify([r0, r1, off]));
    report(await page.evaluate(() => weirdmode.skits.play("cat") === false && !document.getElementById("weirdmode-skits")), "v. part off: no skit plays, no layer");
    await page.evaluate(() => { weirdmode.parts.set("scenes", true); weirdmode.controls.close && weirdmode.controls.close(); });
    await sleep(150);

    // A played skit adds the layer, which is gone after it ends, after Normal and with the part off.
    const lay = () => page.evaluate(() => { const l = document.getElementById("weirdmode-skits"); return l ? { aria: l.getAttribute("aria-hidden"), pe: getComputedStyle(l).pointerEvents, z: getComputedStyle(l).zIndex, kids: l.querySelectorAll("a,button,input,[tabindex]").length, pe2: getComputedStyle(l.querySelector("svg")).pointerEvents } : null; });
    const names = await page.evaluate(() => weirdmode.skits.names.join());
    report(names === "cat,parade,saucer,fishing", "v. skits.names lists the four skits", names);
    for (const n of ["cat", "parade", "saucer", "fishing"]) {
      const ok = await page.evaluate((x) => weirdmode.skits.play(x, 1.2), n);
      await sleep(250);
      const L = await lay();
      report(ok && L && L.aria === "true" && L.pe === "none" && L.kids === 0 && +L.z > 2147483645 && +L.z < 2147483647, "v. " + n + ": plays, layer is aria-hidden, inert and between the strip and the controls", JSON.stringify(L));
      await sleep(1900);
      report((await lay()) === null && (await page.evaluate(() => weirdmode.skits.playing)) === null, "v. " + n + ": the layer is gone when it ends");
    }
    await page.evaluate(() => weirdmode.skits.play("cat", 20)); await sleep(200);
    await page.evaluate(() => weirdmode.set("normal")); await sleep(150);
    report((await lay()) === null && await page.evaluate(() => weirdmode.skits.play("cat") === false), "v. Normal: a running skit is removed and none can play");
    await page.evaluate(() => weirdmode.set("weird")); await sleep(200);
    await page.evaluate(() => weirdmode.skits.play("parade", 20)); await sleep(200);
    await page.evaluate(() => weirdmode.parts.set("scenes", false)); await sleep(150);
    report((await lay()) === null, "v. part off: a running skit is removed");
    await page.evaluate(() => weirdmode.parts.set("scenes", true));
    // No ticker: only the cat and the parade play.
    await page.evaluate(() => weirdmode.parts.set("ticker", false)); await sleep(150);
    const nt = await page.evaluate(() => [weirdmode.skits.play("saucer"), weirdmode.skits.play("fishing"), weirdmode.skits.play("cat", 1)]);
    report(nt.join() === "false,false,true", "v. no ticker: saucer and fishing refuse, the cat plays on the window floor", nt.join());
    await sleep(1600);
    report(errors.length === 0, "v. no console errors", errors.join(" | "));
    await ctx.close();

    // Reduced motion: nothing plays.
    const ctx3 = await browser.newContext({ viewport: { width: 1000, height: 700 }, reducedMotion: "reduce" });
    const rm = await featuresPage(ctx3, { "data-start": "weird" });
    await sleep(300);
    const rr = await rm.page.evaluate(() => [weirdmode.skits.play("cat"), weirdmode.skits.play("parade"), !!document.getElementById("weirdmode-skits")]);
    report(rr.join() === "false,false,false", "v. reduced motion: no skit plays", rr.join());
    await ctx3.close();

    // A phone: one bar, the switch still inside the strip; the text keeps its room or gets its own row.
    const ctx4 = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const ph = await featuresPage(ctx4, { "data-start": "weird" });
    await sleep(300);
    const pg = await ph.page.evaluate(() => {
      const sw = document.getElementById("weirdmode-switch").getBoundingClientRect(), t = document.getElementById("weirdmode-ticker").getBoundingClientRect(), v = document.querySelector("#weirdmode-ticker .wm-view").getBoundingClientRect();
      return { inside: sw.left >= t.left && sw.right <= t.right && sw.top >= t.top && sw.bottom <= t.bottom, flush: t.bottom === innerHeight && t.left === 0 && t.right === innerWidth, clear: v.top >= sw.bottom - 0.5 || v.bottom <= sw.top + 0.5 || v.right <= sw.left + 0.5 || v.left >= sw.right - 0.5, h: Math.round(t.height) };
    });
    report(pg.inside && pg.flush && pg.clear, "v. 390 px: one flush bar holds the switch and the text without overlap", JSON.stringify(pg));
    await ctx4.close();
  }
} catch (e) {
  report(false, "check script crashed", e && e.stack ? e.stack.split("\n").slice(0, 3).join(" / ") : String(e));
} finally {
  await browser.close();
}

console.log(failures ? failures + " check(s) failed" : "All checks passed");
process.exit(failures ? 1 : 0);
