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
const { chromium } = loadPlaywright();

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

function watchErrors(page) {
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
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

const browser = await chromium.launch();
try {
  lab = await browser.newPage();

  // a + b: the demo page, Normal then Weird.
  {
    const ctx = await browser.newContext({ viewport: { width: 1100, height: 800 } });
    await ctx.addInitScript(RAF_COUNTER);
    const page = await ctx.newPage();
    const errors = watchErrors(page);
    await page.goto(DEMO, { waitUntil: "load" });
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
    await page.locator("#cycle").scrollIntoViewIfNeeded();
    await page.waitForFunction(() => document.querySelectorAll("#cycle .tile[data-drawn]").length >= 6, null, { timeout: 10000 }).catch(() => {});
    await sleep(800);
    const ids = await page.evaluate(() => [...document.querySelectorAll("#cycle .tile[data-drawn=yes]")].slice(0, 6).map((t) => t.getAttribute("data-id")));
    const t1 = await sampleTiles(page, ids);
    const dFrames = await framesOver(page, 800);
    const t2 = await sampleTiles(page, ids);
    const still = t1.every((a, i) => changed(a, t2[i]) === 0), notBlank = t1.filter((a) => !blank(a)).length;
    report(ids.length === 6 && still && notBlank === 6 && dFrames === 0, "d. reduced motion: tiles are still pictures, not blank, and nothing loops",
      notBlank + " of " + ids.length + " not blank, unchanged " + still + ", rAF calls over 800 ms " + dFrames);
    report(errors.length === 0, "d. no console errors", errors.join(" | "));
    await ctx.close();
  }

  // e: phone width.
  {
    const ctx = await browser.newContext({ viewport: { width: 375, height: 700 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    for (const m of ["normal", "weird"]) {
      await page.goto(DEMO + "?weirdmode=" + m, { waitUntil: "load" });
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
    await page.locator("#try").scrollIntoViewIfNeeded();
    await sleep(400);
    await page.screenshot({ path: join(shots, "e-375-try-it.png") });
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

  // g: the demo's "Try it" panel.
  {
    const ctx = await browser.newContext({ viewport: { width: 1000, height: 800 } });
    await ctx.addInitScript(RAF_COUNTER);
    const page = await ctx.newPage();
    const errors = watchErrors(page);
    await page.goto(DEMO + "?weirdmode-interval=1.5", { waitUntil: "load" });
    await sleep(200);
    const marked = () => page.evaluate(() => [...document.querySelectorAll(".tile[aria-current=true]")].map((t) => t.getAttribute("data-id")));
    const status = () => page.evaluate(() => document.getElementById("status").textContent);
    const panel = () => page.evaluate(() => ({ mode: weirdmode.get(), cur: weirdmode.current(), marked: [...document.querySelectorAll(".tile[aria-current=true]")].map((t) => t.getAttribute("data-id")), status: document.getElementById("status").textContent, name: weirdmode.current() && weirdmode.names[weirdmode.current()] }));

    const tileCount = await page.locator(".tile").count();
    const firstCycle = await page.evaluate(() => [...document.querySelectorAll("#cycle .tile")].map((t) => t.getAttribute("data-id")).join() === weirdmode.picks.join());
    report(tileCount === 40 && firstCycle, "g. 40 tiles, the 30 that cycle first", tileCount + " tiles");
    let m0 = await marked(), st0 = await status();
    report(m0.length === 0 && /^Weird is off/.test(st0), "g. in Normal no tile is marked and the status says off", m0.length + " marked, \"" + st0 + "\"");

    // Previews: bring every tile near the screen, wait for all to be drawn.
    for (let k = 0; k < tileCount; k += 6) { await page.locator(".tile").nth(k).scrollIntoViewIfNeeded(); await sleep(400); }
    await page.locator(".tile").nth(tileCount - 1).scrollIntoViewIfNeeded();
    await page.waitForFunction(() => document.querySelectorAll(".tile[data-drawn]").length === 40, null, { timeout: 60000 }).catch(() => {});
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
    report(good >= 30, "g. at least 30 tiles show a picture", good + " of 40 drawn and not blank" + (good < 40 ? "; blank: " + pics.filter((p) => !p.ok).map((p) => p.id + "(" + p.drawn + ")").join(" ") : ""));
    await page.screenshot({ path: join(shots, "g-tiles.png"), fullPage: true });
    const gOff = await gridOff(page, 1000);
    const q1 = await framesOver(page, 700);
    const q2 = await page.evaluate(() => [weirdmode.get(), !!document.getElementById("weirdmode-canvas")]);
    report(gOff === 0 && q1 === 0 && q2[0] === "normal" && !q2[1], "g. after the tiles, Normal with the grid off screen has no canvas and no animation frames", "calls over 700 ms: " + q1);
    await page.setViewportSize({ width: 1000, height: 800 });

    await page.locator('.tile[data-id="lava-lamp"]').click();
    await sleep(300);
    let p = await panel();
    report(p.mode === "weird" && p.cur === "lava-lamp" && p.marked.join() === "lava-lamp" && p.status === "Showing: Lava Lamp", "g. tapping a tile turns Weird on, marks only that tile, status names it", JSON.stringify(p));

    await page.locator("[data-weirdmode-next]").click();
    await sleep(300);
    let p2 = await panel();
    report(p2.cur !== "lava-lamp" && p2.marked.length === 1 && p2.marked[0] === p2.cur && p2.status === "Showing: " + p2.name, "g. Next changes the marked tile and the status", "lava-lamp -> " + p2.marked.join());
    await page.locator("[data-weirdmode-prev]").click();
    await sleep(300);
    let p3 = await panel();
    report(p3.cur === "lava-lamp" && p3.marked.join() === "lava-lamp", "g. Previous goes back", p2.cur + " -> " + p3.cur);

    // Automatic change, with a 1.5 s interval from the URL.
    const before = p3.cur;
    const moved = await page.waitForFunction((b) => weirdmode.current() !== b, before, { timeout: 6000 }).then(() => true, () => false);
    let p4 = await panel();
    report(moved && p4.marked.length === 1 && p4.marked[0] === p4.cur, "g. without hold the background changes by itself, and the mark follows", before + " -> " + p4.cur);
    await page.locator("#hold").check();
    const held = await page.evaluate(() => [weirdmode.holding, localStorage.getItem("weirdmode.hold")]);
    const heldOn = await page.evaluate(() => weirdmode.current());
    await sleep(5000);
    const heldAfter = await page.evaluate(() => weirdmode.current());
    report(held[0] === true && held[1] === "1" && heldAfter === heldOn, "g. \"Stay on this one\" holds the background for 5 s", heldOn + " -> " + heldAfter + ", saved " + held[1]);
    await page.reload({ waitUntil: "load" });
    await sleep(300);
    const kept = await page.evaluate(() => [weirdmode.holding, document.getElementById("hold").checked]);
    report(kept[0] && kept[1], "g. hold is remembered and the checkbox shows it after reload", kept.join(","));
    await page.locator("#hold").uncheck();

    // Off with the big switch, from the keyboard.
    await page.locator(".big button.normal").focus();
    await page.keyboard.press("Space");
    await sleep(200);
    let p5 = await panel();
    const pressed = await page.evaluate(() => [...document.querySelectorAll(".big button")].map((b) => b.getAttribute("aria-pressed")).join());
    report(p5.mode === "normal" && p5.marked.length === 0 && /^Weird is off/.test(p5.status) && pressed === "true,false", "g. the big switch turns Weird off from the keyboard; no tile marked; status off", pressed + ", \"" + p5.status + "\"");
    await page.locator("[data-weirdmode-shuffle]").click();
    await sleep(300);
    let p6 = await panel();
    report(p6.mode === "weird" && p6.marked.length === 1 && p6.marked[0] === p6.cur, "g. Shuffle from Normal turns Weird on", p6.cur);
    await page.locator("#try").scrollIntoViewIfNeeded();
    await page.screenshot({ path: join(shots, "g-try-it-weird.png") });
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
} catch (e) {
  report(false, "check script crashed", e && e.stack ? e.stack.split("\n").slice(0, 3).join(" / ") : String(e));
} finally {
  await browser.close();
}

console.log(failures ? failures + " check(s) failed" : "All checks passed");
process.exit(failures ? 1 : 0);
