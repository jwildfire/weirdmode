// Browser checks for the home page's top card: the Get weird button and Orange's little skit beside it (the page
// opens in Normal; he walks on, sits, and after two lines reaches out and boops the button, which turns Weird on;
// then he dances and walks off), and the How it works card that now holds the big switch (weirdmode 0.16.2).
// Starts nothing itself: serve this folder, then run
//   node tools/check-getweird.mjs [base-url]          (default http://127.0.0.1:4897/)
// Needs Playwright with Chromium (WEIRDMODE_PLAYWRIGHT, WEIRDMODE_CHANNEL=chrome as in check.mjs).
// The skit's steps run on Playwright's fake clock (page.clock), paused from the start, so every
// step is checked at an exact time. Every request to another host is aborted and counted.
// WEIRDMODE_SHOTS=<folder> also saves screenshots there. Prints PASS/FAIL lines, exits non-zero on any failure.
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
import { ENGINE, SHIFT_TAB, TAB, launchOptions, netLine, pickEngine } from "./engine.mjs";
const chromium = pickEngine(loadPlaywright());

const BASE = (process.argv.slice(2).filter((a) => a.indexOf("--") !== 0)[0] || "http://127.0.0.1:4897/").replace(/\/?$/, "/");
const HOME = BASE + "index.html";
const SHOTS = process.env.WEIRDMODE_SHOTS || "";
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const T0 = new Date("2026-06-15T12:00:00").getTime();

let failures = 0;
function report(ok, name, detail) {
  if (!ok) failures++;
  console.log((ok ? "PASS " : "FAIL ") + name + (detail ? " (" + detail + ")" : ""));
}
// The library's own requests in Weird (aborted here): the title fonts and the Hex Machine's catalog.
const lib = (u) => /^https:\/\/(fonts\.googleapis\.com|fonts\.gstatic\.com|jwildfire\.github\.io\/hexmachine)\//.test(u);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// opts.clock: install a paused fake clock before the page loads.
// opts.fail: a sheet answers 404. opts.query: added to the address. opts.ctx: context options.
// opts.init (with opts.initArg): a script run before the page's own. opts.weird: the visitor's saved choice is Weird (the page itself still opens in Normal, unless the address says otherwise).
async function open(browser, opts = {}) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 1280, height: 900 } }, opts.ctx || {}));
  const t = { ctx, offHost: [], errors: [] };
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1[:\/])/, (r) => { t.offHost.push(r.request().url()); return r.abort(); });
  if (opts.fail) await ctx.route(new RegExp(opts.fail.replace(/\./g, "\\.") + "$"), (r) => r.fulfill({ status: 404, body: "" }));
  if (opts.init) await ctx.addInitScript(opts.init, opts.initArg);
  if (opts.weird) await ctx.addInitScript(() => { try { if (!sessionStorage.getItem("__set")) { localStorage.setItem("weirdmode.mode", "weird"); sessionStorage.setItem("__set", "1"); } } catch (e) {} });
  const page = await ctx.newPage();
  t.page = page;
  page.on("console", (m) => { if (m.type() === "error" && !netLine(m.text())) t.errors.push(m.text()); });
  page.on("pageerror", (e) => t.errors.push(String(e)));
  if (opts.clock) { await page.clock.install({ time: T0 }); await page.clock.pauseAt(T0 + 1000); }
  await page.goto(HOME + (opts.query || ""), { waitUntil: "load" });
  await page.waitForFunction(() => window.weirdmode && window.weirdmode.set, null, { polling: 50 });
  // Count the page's own calls to weirdmode.set (the button and the cat both call it through window.weirdmode).
  await page.evaluate(() => {
    const wm = window.weirdmode, set = wm.set;
    window.__sets = [];
    wm.set = function (m) { window.__sets.push(m); return set.apply(this, arguments); };
    // Every line the bubble says, in order (empty lines left out).
    window.__lines = [];
    const say = document.getElementById("gw-say");
    if (say.textContent) window.__lines.push(say.textContent);
    new MutationObserver(() => { const x = say.textContent; if (x && x !== window.__lines[window.__lines.length - 1]) window.__lines.push(x); }).observe(say, { childList: true, characterData: true, subtree: true });
  });
  return t;
}

const state = (p) => p.evaluate(() => {
  const gw = document.getElementById("gw"), spot = document.getElementById("gw-spot"), b = document.getElementById("getweird"),
    sp = document.getElementById("gw-sprite"), br = b.getBoundingClientRect(), gr = gw.getBoundingClientRect();
  return {
    mode: weirdmode.get(), label: b.textContent, say: document.getElementById("gw-say").textContent,
    status: document.getElementById("gw-bubble").textContent, bubbleShown: getComputedStyle(document.getElementById("gw-bubble")).visibility === "visible",
    catShown: !spot.hidden && getComputedStyle(spot).display !== "none" && getComputedStyle(spot.querySelector(".gw-cat")).visibility !== "hidden",
    spotHidden: spot.hidden, clip: (sp.style.backgroundImage.match(/orange-([a-z-]+)\.png/) || [])[1] || "", anim: sp.style.animation,
    catAnim: getComputedStyle(spot.querySelector(".gw-cat")).animationName, bp: sp.style.backgroundPosition, pressed: b.classList.contains("pressed"),
    bx: br.left, by: br.top, rx: br.left - gr.left, ry: br.top - gr.top, gh: gr.height,
    sw: document.documentElement.scrollWidth, iw: window.innerWidth, sets: (window.__sets || []).slice(), lines: (window.__lines || []).slice()
  };
});
// Wait (in real time) until the sheets are in and the cat starts to walk on (or sits, with reduced motion).
const loaded = (p) => p.waitForFunction(() => /orange-(walk|sit)/.test(document.getElementById("gw-sprite").style.backgroundImage), null, { polling: 50, timeout: 8000 }).then(() => true, () => false);
// Then run the fake clock (the walk-on's arrival is on it) until he sits and says Click it. Returns the fake ms it took, or -1.
async function ready(p) {
  if (!(await loaded(p))) return -1;
  for (let t = 0; t <= 15000; t += 50) {
    if (await p.evaluate(() => document.getElementById("gw-say").textContent === "Click it.")) return t;
    await p.clock.runFor(50);
  }
  return -1;
}
const run = async (p, ms) => { await p.clock.runFor(ms); await sleep(30); };
// The paw tip at the press frame, measured from the reach sheet: columns up to 133 (its right edge is 134), rows 80 to 89,
// in a 140 x 123 cell. The sprite's own box gives the scale. Also where the button's pill edge is at the paw's height.
const paw = (p) => p.evaluate(() => {
  const sp = document.getElementById("gw-sprite").getBoundingClientRect(), b = document.getElementById("getweird"), br = b.getBoundingClientRect(), k = sp.width / 140;
  const tip = { left: sp.left + 120 * k, right: sp.left + 134 * k, top: sp.top + 80 * k, bottom: sp.top + 90 * k };
  const r = Math.min(br.height / 2, parseFloat(getComputedStyle(b).borderTopLeftRadius) || 0), dy = Math.max(0, Math.abs((tip.top + tip.bottom) / 2 - (br.top + br.height / 2)) - (br.height / 2 - r));
  const edge = br.left + (dy < r ? r - Math.sqrt(r * r - dy * dy) : r);
  return { tipRight: +tip.right.toFixed(2), tipTop: +tip.top.toFixed(2), tipBottom: +tip.bottom.toFixed(2), btnLeft: +br.left.toFixed(2), btnTop: +br.top.toFixed(2), btnBottom: +br.bottom.toFixed(2),
    overBox: +(tip.right - br.left).toFixed(2), overPill: +(tip.right - edge).toFixed(2), zSpot: getComputedStyle(document.getElementById("gw-spot")).zIndex };
});
// The dance, as drawn: a 156 x 158 cell, 8 frames at 8 fps, feet at [85, 157]; the sit's feet are at [50, 126].
const DANCE = { w: 156, h: 158, n: 8, P: 125, fx: 85, fy: 157 }, FEET = { "dance-small": [85, 157, 156], sit: [50, 126, 116] };
// The ground point of what shows now: where the clip's feet pixel lands, from the sprite's box and its scale, measured
// from the cat's own box (the text above the row can change size when Weird turns on, which moves the whole row).
const feet = (p) => p.evaluate((FEET) => {
  const sp = document.getElementById("gw-sprite"), r = sp.getBoundingClientRect(), o = document.getElementById("gw-spot").getBoundingClientRect(),
    name = (sp.style.backgroundImage.match(/orange-([a-z-]+)\.png/) || [])[1], f = FEET[name];
  if (!f) return null; const k = r.width / f[2];
  return { x: +(r.left - o.left + (f[0] + 0.5) * k).toFixed(2), y: +(r.top - o.top + (f[1] + 1) * k).toFixed(2), k: +k.toFixed(3) };
}, FEET);
// The dance, frame by frame: the CSS frame animation is paused at the middle of each frame in turn (and once past the
// end, for the wrap), and for each the frame shown and how far the cat's opaque pixels (read from the sheet) are from
// the speech bubble and its tail (a 10.5 px square turned 45 degrees, below the bubble), and from the row's top edge.
// Then the animation plays on. Returns null if the frame animation is not there.
const danceFrames = (p, shot) => p.evaluate(async (D) => {
  const sp = document.getElementById("gw-sprite"), a = sp.getAnimations().find((x) => x.animationName === "gwframes");
  if (!a) return null;
  if (!window.__alpha) {
    const im = new Image(); im.src = "demo/orange/orange-dance-small.png"; await im.decode();
    const c = document.createElement("canvas"); c.width = im.width; c.height = im.height; const x = c.getContext("2d"); x.drawImage(im, 0, 0);
    window.__alpha = x.getImageData(0, 0, im.width, im.height).data; window.__aw = im.width;
  }
  const t = a.effect.getTiming(), out = { duration: t.duration, iterations: t.iterations, easing: t.easing, frames: [] };
  a.pause();
  for (let k = 0; k <= D.n; k++) {
    a.currentTime = k * D.P + D.P / 2;
    const r = sp.getBoundingClientRect(), s = r.width / D.w, f = Math.round(-parseFloat(getComputedStyle(sp).backgroundPosition) / r.width);
    const bb = document.getElementById("gw-bubble").getBoundingClientRect(), row = document.getElementById("gw").getBoundingClientRect();
    const cx = bb.left + 1.5 + 14 + 5.25, cy = bb.bottom - 1.5 + 6 - 5.25, half = 10.5 * Math.SQRT1_2;
    let bub = 1e9, tail = 1e9, top = 1e9;
    for (let y = 0; y < D.h; y++) for (let xx = 0; xx < D.w; xx++) {
      if (window.__alpha[(y * window.__aw + f * D.w + xx) * 4 + 3] <= 128) continue;
      const x0 = r.left + xx * s, y0 = r.top + y * s, x1 = x0 + s, y1 = y0 + s;
      top = Math.min(top, y0);
      bub = Math.min(bub, Math.hypot(Math.max(bb.left - x1, x0 - bb.right, 0), Math.max(bb.top - y1, y0 - bb.bottom, 0)));
      const qx = Math.max(x0, Math.min(cx, x1)), qy = Math.max(y0, Math.min(cy, y1));
      tail = Math.min(tail, (Math.abs(qx - cx) + Math.abs(qy - cy)) / Math.SQRT2 - half);
    }
    out.frames.push({ k, frame: f, bubble: +bub.toFixed(1), tail: +tail.toFixed(1), catTop: +(top - row.top).toFixed(1), bubbleTop: +(bb.top - row.top).toFixed(1) });
  }
  a.play();
  return out;
}, DANCE);
const LINES = ["Click it.", "I know you want to.", "Fine, I'll do it.", "Boop.", "Ah, that's better."];

(async () => {
  const browser = await chromium.launch(launchOptions());

  // g1: the switch demo moved to How it works.
  {
    const t = await open(browser, { query: "?getweird=off" });
    const s = await t.page.evaluate(() => {
      const how = document.getElementById("how"), head = document.querySelector("header.card.head");
      const ids = ["pager", "notes", "pcount", "pprev", "pnext", "plive", "line", "copy", "copied"];
      return {
        inHow: ids.filter((i) => how && how.contains(document.getElementById(i))).length, inHead: ids.filter((i) => head.contains(document.getElementById(i))).length,
        order: how && how.previousElementSibling === head && how.nextElementSibling && how.nextElementSibling.getAttribute("aria-labelledby") === "does",
        h2: how && how.querySelector("h2#how-h") && how.querySelector("h2#how-h").textContent, labelled: how && how.getAttribute("aria-labelledby"),
        kids: how ? [...how.children].map((c) => c.id || c.className).join(",") : "",
        headKeeps: !!head.querySelector(".name h1") && !!head.querySelector(".tagline") && !!head.querySelector(".intro") && !!head.querySelector("#getweird") && !!head.querySelector("p.found"),
        line: document.getElementById("line").textContent.indexOf("weirdmode.js") > 0
      };
    });
    report(s.inHow === 9 && s.inHead === 0, "g1 the big switch, its captions and the script line are in How it works, not in the header", JSON.stringify(s));
    report(s.order && s.h2 === "How it works" && s.labelled === "how-h" && s.kids === "how-h,pager,notes,install", "g1 How it works comes straight after the header and before What it does, in order: heading, switch, captions, script line", s.kids);
    report(s.headKeeps && s.line, "g1 the header keeps the picture and name, tagline, intro, the Get weird button and the Weird-only line");
    // The moved blocks look as they did: the switch centered in its card, two columns of captions at 1280, one at 400.
    for (const w of [1280, 400]) {
      await t.page.setViewportSize({ width: w, height: 900 });
      await sleep(150);
      const g = await t.page.evaluate(() => {
        const how = document.getElementById("how").getBoundingClientRect(), sw = document.querySelector("#pager weirdmode-switch").getBoundingClientRect(),
          lis = [...document.querySelectorAll("#notes li")].filter((l) => getComputedStyle(l).display !== "none").map((l) => Math.round(l.getBoundingClientRect().left));
        return { mid: Math.abs((sw.left + sw.right) / 2 - (how.left + how.right) / 2), cols: new Set(lis).size, sw: document.documentElement.scrollWidth, iw: innerWidth,
          line: Math.round(document.getElementById("line").getBoundingClientRect().width), card: Math.round(how.width) };
      });
      report(g.mid <= 2 && g.cols === (w > 560 ? 2 : 1) && g.sw <= g.iw && g.line >= g.card - 40, "g1 at " + w + " px the switch is centered in its card, captions in " + (w > 560 ? "two columns" : "one column") + ", the script line full width, no sideways scroll", JSON.stringify(g));
    }
    if (SHOTS) await t.page.locator("#how").screenshot({ path: join(SHOTS, "how-400.png") });
    await t.ctx.close();
  }

  // g2: the button, with the cat left out (?getweird=off): labels and clicks both ways, and the keyboard.
  {
    const t = await open(browser, { query: "?getweird=off" }), p = t.page;
    let s = await state(p);
    report(s.label === "Get weird" && s.mode === "normal" && s.spotHidden && !s.say, "g2 Normal: the button reads Get weird; ?getweird=off leaves the cat out", JSON.stringify({ label: s.label, spot: s.spotHidden }));
    const tag = await p.evaluate(() => { const b = document.getElementById("getweird"); return b.tagName + ":" + b.type + ":" + !!b.closest("header.head"); });
    report(tag === "BUTTON:button:true", "g2 it is a real button in the header", tag);
    await p.click("#getweird"); await sleep(200);
    s = await state(p);
    report(s.mode === "weird" && s.label === "Back to normal", "g2 a click turns Weird on and the label reads Back to normal", s.mode + " / " + s.label);
    await p.click("#getweird"); await sleep(200);
    s = await state(p);
    report(s.mode === "normal" && s.label === "Get weird", "g2 a second click goes back to Normal and Get weird", s.mode + " / " + s.label);
    // Reach the button the way a keyboard user does (Tab): in Firefox a script focus() after a mouse click does not match :focus-visible.
    await p.evaluate(() => document.activeElement && document.activeElement.blur());
    const onBtn = () => p.evaluate(() => document.activeElement && document.activeElement.id === "getweird");
    for (let k = 0; k < 25 && !(await onBtn()); k++) await p.keyboard.press(TAB);
    for (let k = 0; k < 25 && !(await onBtn()); k++) await p.keyboard.press(SHIFT_TAB);
    await p.keyboard.press("Enter"); await sleep(200);
    const ring = await p.evaluate(() => { const b = document.getElementById("getweird"), cs = getComputedStyle(b); return { f: document.activeElement === b, o: cs.outlineStyle, w: cs.outlineWidth }; });
    s = await state(p);
    report(s.mode === "weird" && ring.f && ring.o !== "none" && parseFloat(ring.w) >= 2, "g2 the keyboard works (Enter) and the focused button shows a ring", JSON.stringify(ring));
    await p.evaluate(() => weirdmode.set("normal")); await sleep(150);
    s = await state(p);
    report(s.label === "Get weird", "g2 the label follows the mode when something else changes it", s.label);
    await p.locator("#pager weirdmode-switch").evaluate((h) => { const b = h.shadowRoot.querySelector("[part~='weird']"); if (b) b.click(); });
    await sleep(200);
    s = await state(p);
    report(s.mode === "weird" && s.label === "Back to normal", "g2 the big switch's Weird hex turns Weird on and the label follows", s.mode + " / " + s.label);
    report(t.errors.length === 0 && t.offHost.every(lib), "g2 no script errors; the only requests to other hosts are the library's own in Weird (title fonts, the catalog)", JSON.stringify({ e: t.errors, o: t.offHost.filter((u) => !lib(u)) }));
    await t.ctx.close();
  }

  // g0: the page opens in Normal on every load, for this page view only: the saved choice and the address stay as they were.
  {
    const dump = (p) => p.evaluate(() => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; });
    const a = await open(browser, { weird: true, query: "?getweird=off" });
    const ma = await a.page.evaluate(() => weirdmode.get());
    await a.ctx.close();
    // The visitor's saved settings, including the footer ticker turned off: a load must leave every one as it was.
    const SEED = { "weirdmode.bg": "lava-lamp", "weirdmode.hold": "0", "weirdmode.mode": "weird", "weirdmode.parts": "[\"ticker\"]" };
    const t = await open(browser, { weird: true, query: "?x=1#does", init: (seed) => { try { if (!sessionStorage.getItem("__seed")) { for (const k in seed) localStorage.setItem(k, seed[k]); sessionStorage.setItem("__seed", "1"); } } catch (e) {} }, initArg: SEED }), p = t.page;
    const r = await p.evaluate(() => ({ mode: weirdmode.get(), attr: document.documentElement.getAttribute("data-weirdmode"), saved: localStorage.getItem("weirdmode.mode"),
      search: location.search, hash: location.hash, left: "__gwAddress" in window && window.__gwAddress !== undefined }));
    const sb = await dump(p);
    report(ma === "weird", "g0 with ?getweird=off the saved Weird is respected, as before", ma);
    report(r.mode === "normal" && r.attr === "normal" && r.saved === "weird", "g0 saved Weird: the page still opens in Normal, and the saved choice stays Weird", JSON.stringify(r));
    report(r.search === "?x=1" && r.hash === "#does" && !r.left, "g0 the address is put back as it was (query and hash), nothing left behind", r.search + r.hash);
    const sorted = (o) => JSON.stringify(Object.keys(o).sort().map((k) => [k, o[k]]));
    report(sorted(sb) === sorted(SEED), "g0 the saved settings (mode, background, hold, the parts turned off such as the ticker) are exactly as they were", JSON.stringify(sb));
    await p.reload({ waitUntil: "load" }); await sleep(100);
    const r2 = await p.evaluate(() => [weirdmode.get(), localStorage.getItem("weirdmode.mode"), location.search]);
    report(r2[0] === "normal" && r2[1] === "weird" && r2[2] === "?x=1", "g0 ... and again on a reload", JSON.stringify(r2));
    await t.ctx.close();
    const u = await open(browser, { weird: false, query: "?weirdmode=weird" });
    const r3 = await u.page.evaluate(() => [weirdmode.get(), localStorage.getItem("weirdmode.mode"), location.search, document.getElementById("gw-spot").hidden]);
    report(r3[0] === "weird" && r3[1] === null && r3[2] === "?weirdmode=weird" && r3[3], "g0 a ?weirdmode=weird link still opens in Weird (no cat), saves nothing, keeps its address", JSON.stringify(r3));
    await u.ctx.close();
  }

  // g3: the whole skit on the fake clock, at 1280 and 400 px. (The CSS walks run in real time; every step is on the fake clock.)
  for (const w of [1280, 400]) {
    const t = await open(browser, { clock: true, weird: true, ctx: { viewport: { width: w, height: 900 } } }), p = t.page;
    const ld = await loaded(p);
    const s0 = await state(p);
    const start = await p.evaluate(() => {
      const cat = document.querySelector(".gw-cat"), sp = document.getElementById("gw-sprite").getBoundingClientRect(), gr = document.getElementById("gw").getBoundingClientRect(),
        tx = new DOMMatrix(getComputedStyle(cat).transform).m41, from = parseFloat(cat.style.getPropertyValue("--gw-from"));
      return { startRight: +(sp.right - tx + from).toFixed(1), gwLeft: +gr.left.toFixed(1), tx: +tx.toFixed(1), from };
    });
    report(ld && s0.clip === "walk" && s0.catAnim === "gwwalkon" && !/flip/.test(await p.evaluate(() => document.getElementById("gw-sprite").className)) && s0.mode === "normal",
      w + " g3 saved Weird, yet the page opens Normal and Orange walks on, facing right", JSON.stringify({ clip: s0.clip, anim: s0.catAnim, mode: s0.mode }));
    report(start.startRight <= start.gwLeft && start.tx <= 0, w + " g3 he starts out of sight beyond the card's left edge", JSON.stringify(start));
    report(!s0.bubbleShown && !s0.say, w + " g3 no bubble while he walks on", s0.say);
    let maxSw = 0;
    for (let i = 0; i < 8; i++) { const x = await state(p); maxSw = Math.max(maxSw, x.sw - x.iw); if (i === 3 && SHOTS) await p.locator("header").screenshot({ path: join(SHOTS, "walkon-" + w + ".png") }); await sleep(120); }
    report(maxSw <= 0, w + " g3 no sideways scroll while he walks on", "overflow " + maxSw);
    const took = await ready(p);
    const s1 = await state(p), sitFeet = await feet(p);
    report(took > 0 && s1.clip === "sit" && s1.catAnim === "none" && s1.bubbleShown && s1.say === "Click it." && s1.mode === "normal" && s1.label === "Get weird",
      w + " g3 he arrives (" + took + " ms at about 80 px/s), sits and says Click it.", JSON.stringify({ clip: s1.clip, say: s1.say }));
    report(Math.abs(s1.rx - s0.rx) <= 1 && Math.abs(s1.ry - s0.ry) <= 1 && Math.abs(s1.gh - s0.gh) <= 1 && Math.abs(s1.bx - s0.bx) <= 1, w + " g3 the button and the row did not move when he arrived (space kept from the start)",
      JSON.stringify({ dx: s1.bx - s0.bx, dy: s1.ry - s0.ry, dh: s1.gh - s0.gh }));
    if (SHOTS) { await sleep(250); await p.locator("header").screenshot({ path: join(SHOTS, "top-" + w + "-light.png") }); }
    const moved = (s) => Math.max(Math.abs(s.bx - s1.bx), Math.abs(s.by - s1.by));
    const movedIn = (s) => Math.max(Math.abs(s.rx - s1.rx), Math.abs(s.ry - s1.ry));
    await run(p, 4900);
    let s = await state(p);
    report(s.say === "Click it." && s.mode === "normal", w + " g3 4.9 s after sitting: still Click it.", s.say);
    await run(p, 200);
    s = await state(p);
    report(s.say === "I know you want to." && s.mode === "normal" && moved(s) <= 1.5, w + " g3 5 s: I know you want to.; the button has not moved", JSON.stringify({ say: s.say, moved: moved(s) }));
    await run(p, 4800);
    s = await state(p);
    report(s.say === "I know you want to." && s.mode === "normal", w + " g3 9.9 s: still Normal", s.say);
    await run(p, 100);   // 10.0 s: the reach starts
    s = await state(p);
    report(s.say === "Fine, I'll do it." && s.clip === "reach" && s.mode === "normal" && moved(s) <= 1.5, w + " g3 10 s: Fine, I'll do it.; he reaches; still Normal; the button has not moved", JSON.stringify({ say: s.say, clip: s.clip, moved: moved(s) }));
    await run(p, 470);   // 10.47 s: frame 3, paw out, not yet down
    s = await state(p);
    report(s.mode === "normal" && s.sets.length === 0 && s.say === "Fine, I'll do it." && !s.pressed, w + " g3 10.47 s (paw out, not down yet): still Normal, nothing set, not pressed", JSON.stringify({ mode: s.mode, sets: s.sets, bp: s.bp }));
    report(t.offHost.length === 0, w + " g3 in Normal the page and the cat fetch nothing from another host", t.offHost.join(" "));
    await run(p, 30);    // 10.5 s: frame 4, the press
    s = await state(p);
    const cell = await p.evaluate(() => document.getElementById("gw-sprite").getBoundingClientRect().width);
    const frame = Math.round(-parseFloat(s.bp) / cell);
    report(frame === 4 && s.say === "Boop." && s.pressed && s.mode === "weird" && s.sets.join() === "weird" && s.label === "Back to normal",
      w + " g3 10.5 s, the press frame (4): Boop., the button looks pressed and Weird turns on, all at the same step", JSON.stringify({ frame, say: s.say, pressed: s.pressed, mode: s.mode, sets: s.sets }));
    const pw = await paw(p);
    report(pw.overBox >= 2 && pw.overPill >= 2 && pw.overBox <= 16 && pw.tipBottom > pw.btnTop && pw.tipTop < pw.btnBottom && pw.zSpot === "2",
      w + " g3 at the press the paw tip overlaps the button (past its box edge and its rounded edge at that height), drawn above it", JSON.stringify(pw));
    report(movedIn(s) <= 1.5, w + " g3 the button keeps its place in its row (the label change does not shift it)", "moved " + movedIn(s).toFixed(2));
    if (SHOTS) await p.locator("header").screenshot({ path: join(SHOTS, "boop-" + w + "-light.png") });
    await run(p, 120);
    s = await state(p);
    report(s.pressed, w + " g3 still pressed 120 ms later", String(s.pressed));
    await run(p, 40);
    s = await state(p);
    report(!s.pressed && s.clip === "reach" && s.say === "Boop.", w + " g3 160 ms after the press: no longer pressed, the paw goes back", JSON.stringify({ pressed: s.pressed, bp: s.bp }));
    await run(p, 600);   // 11.26 s: the reach is over
    s = await state(p);
    report(s.clip === "sit" && s.say === "Ah, that's better." && /Weird mode on/.test(s.status) && s.mode === "weird" && s.sets.join() === "weird",
      w + " g3 the paw is back (11.25 s): he sits and says Ah, that's better. (announced with Orange turned Weird mode on)", JSON.stringify({ clip: s.clip, status: s.status }));
    await run(p, 900);
    s = await state(p);
    const dl = await p.evaluate(() => ({ ir: getComputedStyle(document.getElementById("gw-sprite")).imageRendering, oldShown: !document.querySelector(".gw-old").hidden,
      flip: /flip/.test(document.getElementById("gw-sprite").className), dancing: document.getElementById("gw").classList.contains("dancing"), anim: document.getElementById("gw-sprite").style.animation }));
    report(s.clip === "dance-small" && !dl.flip && dl.dancing && !dl.oldShown, w + " g3 then (0.9 s later) he dances, facing right, cut straight from the sit (no dissolve)", JSON.stringify({ clip: s.clip, dl }));
    report(dl.ir === "pixelated", w + " g3 the dance is pixel art, drawn pixelated", dl.ir);
    const fd = await feet(p);
    report(fd && Math.abs(fd.x - sitFeet.x) <= 1 && Math.abs(fd.y - sitFeet.y) <= 1 && Math.abs(fd.k - sitFeet.k) < 0.001, w + " g3 his feet stay on the sit's ground point (within 1 px), at the sit's scale", JSON.stringify({ sit: sitFeet, dance: fd }));
    await sleep(300);   // the bubble's move up (180 ms, real time)
    const df = await danceFrames(p);
    const seq = df ? df.frames.map((x) => x.frame) : [];
    report(df && df.duration === DANCE.n * DANCE.P && df.iterations === Infinity && /steps\(8, jump-none\)/.test(dl.anim) && seq.join() === "0,1,2,3,4,5,6,7,0",
      w + " g3 the dance steps plainly through all 8 frames at 8 fps and wraps from the last to the first, looping", JSON.stringify({ duration: df && df.duration, anim: dl.anim, seq }));
    const minBub = df ? Math.min(...df.frames.map((x) => x.bubble)) : -1, minTail = df ? Math.min(...df.frames.map((x) => x.tail)) : -1,
      minTop = df ? Math.min(...df.frames.map((x) => Math.min(x.catTop, x.bubbleTop))) : -1;
    report(minBub >= 2 && minTail >= 2, w + " g3 on every dance frame the raised paws stay clear of the bubble and its tail (at least 2 px)", JSON.stringify({ minBub, minTail, frames: df && df.frames }));
    report(minTop >= 0, w + " g3 the paws and the raised bubble stay inside the row (nothing cut off at the top)", "lowest top " + minTop);
    if (SHOTS) for (let k = 0; k < 6; k++) {
      await p.evaluate((k) => { const a = document.getElementById("gw-sprite").getAnimations().find((x) => x.animationName === "gwframes"); a.pause(); a.currentTime = k * 125 + 60; }, k);
      await p.locator("#gw").screenshot({ path: join(SHOTS, "dance-" + w + "-" + k + ".png") });
    }
    await p.evaluate(() => { const a = document.getElementById("gw-sprite").getAnimations().find((x) => x.animationName === "gwframes"); if (a) a.play(); });
    const sg = await state(p);
    report(Math.abs(sg.rx - s1.rx) <= 1 && Math.abs(sg.ry - s1.ry) <= 1 && Math.abs(sg.gh - s1.gh) <= 1, w + " g3 the row did not move or grow for the dance (its room was there from the start)", JSON.stringify({ dx: sg.rx - s1.rx, dy: sg.ry - s1.ry, dh: sg.gh - s1.gh }));
    await run(p, 3880);
    s = await state(p);
    report(s.clip === "dance-small" && s.say === "Ah, that's better.", w + " g3 still dancing 3.9 s in", s.clip);
    await run(p, 120);
    s = await state(p);
    report(s.clip === "walk" && !s.bubbleShown && s.catShown && s.catAnim === "gwwalk" && /flip/.test(await p.evaluate(() => document.getElementById("gw-sprite").className)),
      w + " g3 after the dance: the bubble goes and he walks off to the left", JSON.stringify({ clip: s.clip, bubble: s.bubbleShown }));
    maxSw = 0;
    for (let i = 0; i < 12; i++) { const x = await state(p); maxSw = Math.max(maxSw, x.sw - x.iw); if (i === 4 && SHOTS) await p.locator("header").screenshot({ path: join(SHOTS, "walkoff-" + w + ".png") }); await sleep(150); }
    report(maxSw <= 0, w + " g3 no sideways scroll while the cat walks off", "overflow " + maxSw);
    await run(p, 8000);
    s = await state(p);
    report(!s.catShown && s.spotHidden && s.sw <= s.iw && s.mode === "weird" && s.sets.length === 1, w + " g3 the cat is gone, its box removed, still Weird, set called once", JSON.stringify({ spot: s.spotHidden, sets: s.sets }));
    report(JSON.stringify(s.lines) === JSON.stringify(LINES), w + " g3 the lines, in order: " + LINES.join(" / "), JSON.stringify(s.lines));
    const gap = await p.evaluate(() => getComputedStyle(document.getElementById("gw")).paddingTop);
    report(parseFloat(gap) <= 8, w + " g3 no gap is left where the cat was", gap);
    await p.evaluate(() => weirdmode.set("normal")); await run(p, 30000);
    s = await state(p);
    report(s.mode === "normal" && !s.catShown && s.label === "Get weird", w + " g3 back to Normal: the cat does not come back", JSON.stringify({ mode: s.mode, cat: s.catShown }));
    report(t.errors.length === 0 && t.offHost.every(lib), w + " g3 no script errors; the only requests to other hosts are the library's own in Weird", JSON.stringify({ e: t.errors, o: t.offHost.filter((u) => !lib(u)) }));
    await t.ctx.close();
  }

  // g10: the press in dark, at both widths (and its screenshots).
  for (const w of [1280, 400]) {
    const t = await open(browser, { clock: true, ctx: { viewport: { width: w, height: 900 }, colorScheme: "dark" } }), p = t.page;
    await ready(p);
    await run(p, 10500);
    const s = await state(p), pw = await paw(p);
    report(s.say === "Boop." && s.pressed && s.mode === "weird" && pw.overBox >= 2 && pw.overPill >= 2 && pw.tipBottom > pw.btnTop && pw.tipTop < pw.btnBottom,
      w + " g10 dark: Boop., pressed, Weird on, the paw on the button", JSON.stringify(pw));
    if (SHOTS) await p.locator("header").screenshot({ path: join(SHOTS, "boop-" + w + "-dark.png") });
    await run(p, 1700); await sleep(300);   // the dance (12.15 s), and the bubble's move up
    const df = await danceFrames(p);
    const ok = df && df.frames.every((x) => x.bubble >= 2 && x.tail >= 2 && x.catTop >= 0 && x.bubbleTop >= 0);
    report(ok, w + " g10 dark: on every dance frame the paws stay clear of the bubble and its tail, inside the row", JSON.stringify(df && df.frames));
    if (SHOTS) await p.locator("#gw").screenshot({ path: join(SHOTS, "dance-" + w + "-dark.png") });
    await t.ctx.close();
  }

  // g4: the visitor turns Weird on first.
  {
    const t = await open(browser, { clock: true }), p = t.page;
    await ready(p);
    await run(p, 3000);
    await p.click("#getweird"); await sleep(50);
    let s = await state(p);
    report(s.mode === "weird" && s.say === "Ah, that's better." && !/Weird mode on/.test(s.status) && s.clip === "dance-small", "g4 a click at 3 s skips straight to Ah, that's better. and the dance (no reach)", JSON.stringify({ say: s.say, clip: s.clip }));
    await run(p, 30000);
    s = await state(p);
    report(s.mode === "weird" && s.sets.join() === "weird" && s.spotHidden && s.lines.indexOf("Boop.") < 0, "g4 30 s later: still Weird, set called only by the click, no Boop., the cat has walked off", JSON.stringify({ sets: s.sets, lines: s.lines }));
    await t.ctx.close();
  }
  {
    // ... while he is still walking on: he arrives, then Ah, that's better. and the dance.
    const t = await open(browser, { clock: true }), p = t.page;
    await loaded(p);
    await p.click("#getweird"); await sleep(50);
    let s = await state(p);
    report(s.mode === "weird" && s.clip === "walk" && !s.say, "g4 a click while he walks on: he keeps walking", JSON.stringify({ clip: s.clip, say: s.say }));
    for (let i = 0; i < 300 && s.clip === "walk"; i++) { await p.clock.runFor(50); s = await state(p); }
    report(s.say === "Ah, that's better." && s.clip === "dance-small" && s.sets.join() === "weird", "g4 ... and on arriving: Ah, that's better. and the dance", JSON.stringify({ say: s.say, clip: s.clip, sets: s.sets }));
    await t.ctx.close();
  }
  {
    // ... by another switch, during the reach, before the paw is down: the cat's own toggle is cancelled.
    const t = await open(browser, { clock: true }), p = t.page;
    await ready(p);
    await run(p, 10250);
    await p.locator("#pager weirdmode-switch").evaluate((h) => h.shadowRoot.querySelector("[part~='weird']").click());
    await sleep(50);
    let s = await state(p);
    report(s.mode === "weird" && s.say === "Ah, that's better." && s.sets.length === 0 && !s.pressed && s.clip === "dance-small", "g4 the big switch during the reach: Ah, that's better. at once; the cat sets nothing and presses nothing", JSON.stringify({ say: s.say, sets: s.sets }));
    await p.evaluate(() => weirdmode.set("normal")); await sleep(30);
    await run(p, 30000);
    s = await state(p);
    report(s.mode === "normal" && s.sets.join() === "normal" && s.spotHidden, "g4 back to Normal during the dance: the page is never flipped back to Weird; the cat leaves and stays gone", JSON.stringify({ mode: s.mode, sets: s.sets }));
    report(t.errors.length === 0, "g4 no script errors", t.errors.join(" | "));
    await t.ctx.close();
  }

  // g5: the page opened in Weird by its address: no cat, no bubble, just the button.
  {
    const t = await open(browser, { clock: true, query: "?weirdmode=weird" }), p = t.page;
    await sleep(500); await run(p, 30000);
    const s = await state(p);
    report(s.mode === "weird" && s.spotHidden && !s.say && s.label === "Back to normal" && s.sets.length === 0, "g5 opened with ?weirdmode=weird: no cat, no bubble, the button reads Back to normal", JSON.stringify({ spot: s.spotHidden, say: s.say, label: s.label }));
    await t.ctx.close();
  }

  // g6: reduced motion: one still cat and Click it.; no walking; never toggles on its own.
  for (const scheme of ["light", "dark"]) {
    const t = await open(browser, { clock: true, weird: true, ctx: { reducedMotion: "reduce", colorScheme: scheme } }), p = t.page;
    const took = await ready(p);
    let s = await state(p);
    report(took === 0 && s.clip === "sit" && s.catAnim === "none" && s.mode === "normal", "g6 reduced motion (" + scheme + "): he is already sitting, no walk-on", JSON.stringify({ took, clip: s.clip, catAnim: s.catAnim }));
    await run(p, 30000);
    s = await state(p);
    report(s.mode === "normal" && s.say === "Click it." && s.clip === "sit" && !/gwframes/.test(s.anim) && s.sets.length === 0, "g6 reduced motion (" + scheme + "): after 30 s still Normal, Click it., one still sitting frame", JSON.stringify({ mode: s.mode, say: s.say, anim: s.anim }));
    if (scheme === "dark" && SHOTS) await p.locator("header").screenshot({ path: join(SHOTS, "top-1280-dark-still.png") });
    await p.click("#getweird"); await sleep(50); await run(p, 30000);
    s = await state(p);
    report(s.mode === "weird" && s.say === "Ah, that's better." && s.clip === "sit" && s.catShown && !/gwframes/.test(s.anim), "g6 reduced motion: Weird on by the visitor: Ah, that's better., the still cat stays", JSON.stringify({ say: s.say, clip: s.clip }));
    await t.ctx.close();
  }

  // g7: a hidden tab: the clock waits and the cat never toggles while hidden.
  {
    const t = await open(browser, { clock: true }), p = t.page;
    const vis = (hidden) => p.evaluate((h) => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => h });
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (h ? "hidden" : "visible") });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
    await loaded(p);
    await run(p, 500); await vis(true); await run(p, 30000);
    let s = await state(p);
    const held = await p.evaluate(() => document.getElementById("gw").classList.contains("held"));
    report(s.clip === "walk" && !s.say && held, "g7 hidden during the walk-on, 30 s pass: he has not arrived, his walk is paused", JSON.stringify({ clip: s.clip, held }));
    await vis(false);
    const took = await ready(p);
    report(took > 0, "g7 visible again: he walks the rest of the way and sits", "took " + took);
    await run(p, 3000); await vis(true); await run(p, 30000);
    s = await state(p);
    report(s.mode === "normal" && s.say === "Click it.", "g7 hidden at 3 s, 30 s pass: nothing moves on", s.say);
    await vis(false); await run(p, 1900);
    s = await state(p);
    report(s.say === "Click it.", "g7 visible again: the wait resumes where it left off (1.9 s of 2 s)", s.say);
    await run(p, 200);
    s = await state(p);
    report(s.say === "I know you want to.", "g7 ... and goes on at 2 s", s.say);
    await run(p, 5000 + 250);
    s = await state(p);
    report(s.clip === "reach" && s.mode === "normal", "g7 the reach has started", s.clip);
    await vis(true); await run(p, 30000);
    s = await state(p);
    report(s.mode === "normal" && s.sets.length === 0 && s.say !== "Boop.", "g7 hidden during the reach, 30 s pass: Weird is not turned on in a hidden tab", JSON.stringify({ mode: s.mode, sets: s.sets }));
    await vis(false); await run(p, 1500);
    s = await state(p);
    report(s.mode === "weird" && s.sets.join() === "weird" && s.lines.indexOf("Boop.") > 0, "g7 visible again: the reach finishes, Boop., Weird on, once", JSON.stringify({ mode: s.mode, sets: s.sets }));
    await t.ctx.close();
  }

  // g8: a sheet that fails to load: no cat, no bubble, no automatic toggle; the button still works.
  for (const sheet of ["demo/orange/orange-walk.png", "demo/orange/orange-reach.png"]) {
    const t = await open(browser, { clock: true, fail: sheet }), p = t.page;
    await sleep(800); await run(p, 30000);
    let s = await state(p);
    report(s.mode === "normal" && s.spotHidden && !s.say && s.sets.length === 0, "g8 " + sheet.split("/").pop() + " missing: the cat and bubble are hidden, and 30 s later still Normal", JSON.stringify({ spot: s.spotHidden, say: s.say, mode: s.mode }));
    await p.click("#getweird"); await sleep(50);
    s = await state(p);
    report(s.mode === "weird" && s.label === "Back to normal", "g8 ... and the button still works", s.mode);
    await t.ctx.close();
  }

  // g9: the cat is decorative and never in the way.
  {
    const t = await open(browser, { clock: true }), p = t.page;
    await ready(p);
    const a = await p.evaluate(() => {
      const cat = document.querySelector(".gw-cat"), old = document.querySelector(".gw-old"), bub = document.getElementById("gw-bubble");
      return { hidden: cat.getAttribute("aria-hidden"), oldHidden: old.getAttribute("aria-hidden"), pe: getComputedStyle(cat).pointerEvents, role: bub.getAttribute("role"), live: bub.getAttribute("aria-live"),
        bubInHidden: !!bub.closest("[aria-hidden='true']"), focus: document.activeElement === document.body, imgs: document.querySelectorAll("#gw img").length,
        h: Math.round(document.getElementById("gw-sprite").getBoundingClientRect().height) };
    });
    report(a.hidden === "true" && a.oldHidden === "true" && a.pe === "none" && a.role === "status" && a.live === "polite" && !a.bubInHidden && a.imgs === 0, "g9 the sprite layers are aria-hidden with pointer-events none; the bubble is a polite status region", JSON.stringify(a));
    report(a.h >= 64 && a.h <= 90, "g9 the cat is small: 64 to 90 px tall", a.h + " px");
    await run(p, 11500);
    const f = await p.evaluate(() => document.activeElement === document.body);
    report(a.focus && f, "g9 the skit never takes focus");
    await t.ctx.close();
  }

  // g11: the clock (and the walk-on) wait until the button is on screen.
  {
    // The button starts below the fold from the very first frame: a tall space above the page, added before it loads.
    const t = await open(browser, { clock: true, ctx: { viewport: { width: 1280, height: 400 } }, init: () => {
      const mo = new MutationObserver(() => { if (!document.head || document.getElementById("__push")) return;
        const st = document.createElement("style"); st.id = "__push"; st.textContent = "html { padding-top: 3000px !important; }"; document.head.appendChild(st); mo.disconnect(); });
      mo.observe(document, { childList: true, subtree: true }); } }), p = t.page;
    await sleep(800); await run(p, 30000);
    let s = await state(p);
    const off = await p.evaluate(() => { const r = document.getElementById("getweird").getBoundingClientRect(); return r.bottom < 0 || r.top > innerHeight; });
    report(off && !s.say && s.clip === "" && s.mode === "normal", "g11 scrolled away from the button: no walk-on, no line, 30 s later still Normal", JSON.stringify({ off, clip: s.clip, say: s.say }));
    await p.evaluate(() => document.getElementById("__push").remove());
    const took = await ready(p);
    s = await state(p);
    report(took > 0 && s.say === "Click it.", "g11 scrolled back: he walks on, sits, Click it.", "took " + took);
    await t.ctx.close();
  }

  await browser.close();
  console.log(failures ? failures + " get-weird check(s) failed" : "All get-weird checks passed");
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
