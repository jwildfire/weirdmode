// Browser checks for the home page's top card: the Get weird button and Orange's little skit beside it,
// and the How it works card that now holds the big switch (weirdmode 0.16.2).
// Starts nothing itself: serve this folder, then run
//   node tools/check-getweird.mjs [base-url]          (default http://127.0.0.1:4897/)
// Needs Playwright with Chromium (WEIRDMODE_PLAYWRIGHT, WEIRDMODE_CHANNEL=chrome as in check.mjs).
// The skit's 5-second waits run on Playwright's fake clock (page.clock), paused from the start, so every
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
const { chromium } = loadPlaywright();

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

// opts.clock: install a paused fake clock before the page loads. opts.weird: the page loads in Weird.
// opts.fail: a sheet answers 404. opts.query: added to the address. opts.ctx: context options.
async function open(browser, opts = {}) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 1280, height: 900 } }, opts.ctx || {}));
  const t = { ctx, offHost: [], errors: [] };
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1[:\/])/, (r) => { t.offHost.push(r.request().url()); return r.abort(); });
  if (opts.fail) await ctx.route(new RegExp(opts.fail.replace(/\./g, "\\.") + "$"), (r) => r.fulfill({ status: 404, body: "" }));
  if (opts.weird) await ctx.addInitScript(() => { try { localStorage.setItem("weirdmode.mode", "weird"); } catch (e) {} });
  const page = await ctx.newPage();
  t.page = page;
  page.on("console", (m) => { if (m.type() === "error" && !/^Failed to load resource:/.test(m.text())) t.errors.push(m.text()); });
  page.on("pageerror", (e) => t.errors.push(String(e)));
  if (opts.clock) { await page.clock.install({ time: T0 }); await page.clock.pauseAt(T0 + 1000); }
  await page.goto(HOME + (opts.query || ""), { waitUntil: "load" });
  await page.waitForFunction(() => window.weirdmode && window.weirdmode.set, null, { polling: 50 });
  // Count the page's own calls to weirdmode.set (the button and the cat both call it through window.weirdmode).
  await page.evaluate(() => {
    const wm = window.weirdmode, set = wm.set;
    window.__sets = [];
    wm.set = function (m) { window.__sets.push(m); return set.apply(this, arguments); };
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
    bx: br.left, by: br.top, rx: br.left - gr.left, ry: br.top - gr.top,
    sw: document.documentElement.scrollWidth, iw: window.innerWidth, sets: (window.__sets || []).slice()
  };
});
// Wait (in real time) until the cat sits and says its first line: the sheets are loaded and the clock has started.
const ready = (p) => p.waitForFunction(() => document.getElementById("gw-say").textContent === "Click it.", null, { polling: 50, timeout: 8000 }).then(() => true, () => false);
const run = async (p, ms) => { await p.clock.runFor(ms); await sleep(30); };

(async () => {
  const browser = await chromium.launch(process.env.WEIRDMODE_CHANNEL ? { channel: process.env.WEIRDMODE_CHANNEL } : {});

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
    await p.focus("#getweird"); await p.keyboard.press("Enter"); await sleep(200);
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

  // g3: the whole skit on the fake clock, at 1280 and 400 px.
  for (const w of [1280, 400]) {
    const t = await open(browser, { clock: true, ctx: { viewport: { width: w, height: 900 } } }), p = t.page;
    const ok = await ready(p);
    let s0 = await state(p);
    report(ok && s0.catShown && s0.clip === "sit" && s0.bubbleShown && s0.mode === "normal" && s0.label === "Get weird", w + " g3 t=0: the cat sits, the bubble says Click it.", JSON.stringify({ clip: s0.clip, say: s0.say }));
    if (SHOTS) await p.locator("header").screenshot({ path: join(SHOTS, "top-" + w + "-light.png") });
    const moved = (s) => Math.max(Math.abs(s.bx - s0.bx), Math.abs(s.by - s0.by));
    const movedIn = (s) => Math.max(Math.abs(s.rx - s0.rx), Math.abs(s.ry - s0.ry));
    await run(p, 4900);
    let s = await state(p);
    report(s.say === "Click it." && s.mode === "normal", w + " g3 t=4.9 s: still Click it.", s.say);
    await run(p, 200);
    s = await state(p);
    report(s.say === "I know you want to." && s.mode === "normal" && moved(s) <= 1.5, w + " g3 t=5 s: I know you want to.; the button has not moved", JSON.stringify({ say: s.say, moved: moved(s) }));
    await run(p, 4800);
    s = await state(p);
    report(s.say === "I know you want to." && s.mode === "normal", w + " g3 t=9.9 s: still Normal", s.say);
    await run(p, 200);
    s = await state(p);
    report(s.say === "Fine, I'll do it." && s.clip === "wave" && s.mode === "normal" && moved(s) <= 1.5, w + " g3 t=10 s: Fine, I'll do it.; the cat waves; still Normal; the button has not moved", JSON.stringify({ say: s.say, clip: s.clip, moved: moved(s) }));
    await run(p, 700);
    s = await state(p);
    report(s.mode === "normal" && s.clip === "wave" && s.sets.length === 0 && moved(s) <= 1.5, w + " g3 mid-wave (10.7 s): still Normal, nothing set yet", JSON.stringify({ mode: s.mode, sets: s.sets }));
    report(t.offHost.length === 0, w + " g3 in Normal the page and the cat fetch nothing from another host", t.offHost.join(" "));
    if (SHOTS) await p.locator("header").screenshot({ path: join(SHOTS, "wave-" + w + ".png") });
    await run(p, 700);
    s = await state(p);
    report(s.mode === "weird" && s.sets.join() === "weird" && s.say === "Ah, that's better." && /Weird mode on/.test(s.status) && s.clip === "dance-plain" && s.label === "Back to normal",
      w + " g3 as the wave ends (11.4 s): set(\"weird\") once, Ah, that's better. (announced with Weird mode on), the cat dances", JSON.stringify({ mode: s.mode, sets: s.sets, status: s.status, clip: s.clip }));
    report(movedIn(s) <= 1.5, w + " g3 the button keeps its place in its row through the skit (the label change does not shift it)", "moved " + movedIn(s).toFixed(2));
    if (SHOTS) { await sleep(300); await p.locator("header").screenshot({ path: join(SHOTS, "dance-" + w + ".png") }); }
    await run(p, 3000);
    s = await state(p);
    report(s.clip === "dance-plain" && s.say === "Ah, that's better.", w + " g3 still dancing at 14.4 s", s.clip);
    await run(p, 600);
    s = await state(p);
    report(s.clip === "walk" && !s.bubbleShown && s.catShown, w + " g3 after the dance: the bubble goes and the cat walks", JSON.stringify({ clip: s.clip, bubble: s.bubbleShown }));
    // During the walk (it runs in real time; the fake clock stays paused), the page never scrolls sideways.
    let maxSw = 0;
    for (let i = 0; i < 12; i++) { const x = await state(p); maxSw = Math.max(maxSw, x.sw - x.iw); await sleep(150); }
    report(maxSw <= 0, w + " g3 no sideways scroll while the cat walks off", "overflow " + maxSw);
    if (SHOTS) await p.locator("header").screenshot({ path: join(SHOTS, "walk-" + w + ".png") });
    await run(p, 8000);
    s = await state(p);
    report(!s.catShown && s.spotHidden && s.sw <= s.iw && s.mode === "weird" && s.sets.length === 1, w + " g3 the cat is gone, its box removed, still Weird, set called once", JSON.stringify({ spot: s.spotHidden, sets: s.sets }));
    const gap = await p.evaluate(() => getComputedStyle(document.getElementById("gw")).paddingTop);
    report(parseFloat(gap) <= 8, w + " g3 no gap is left where the cat was", gap);
    await p.evaluate(() => weirdmode.set("normal")); await run(p, 30000);
    s = await state(p);
    report(s.mode === "normal" && !s.catShown && s.label === "Get weird", w + " g3 back to Normal: the cat does not come back", JSON.stringify({ mode: s.mode, cat: s.catShown }));
    report(t.errors.length === 0 && t.offHost.every(lib), w + " g3 no script errors; the only requests to other hosts are the library's own in Weird", JSON.stringify({ e: t.errors, o: t.offHost.filter((u) => !lib(u)) }));
    await t.ctx.close();
  }

  // g4: the visitor turns Weird on first.
  {
    const t = await open(browser, { clock: true }), p = t.page;
    await ready(p);
    await run(p, 3000);
    await p.click("#getweird"); await sleep(50);
    let s = await state(p);
    report(s.mode === "weird" && s.say === "Ah, that's better." && !/Weird mode on/.test(s.status) && s.clip === "dance-plain", "g4 a click at 3 s skips straight to Ah, that's better. and the dance", JSON.stringify({ say: s.say, clip: s.clip }));
    await run(p, 30000);
    s = await state(p);
    report(s.mode === "weird" && s.sets.join() === "weird" && s.spotHidden, "g4 30 s later: still Weird, set called only by the click, the cat has walked off", JSON.stringify({ sets: s.sets, mode: s.mode }));
    await t.ctx.close();
  }
  {
    // ... by another switch, during the wave: the cat's own toggle is cancelled.
    const t = await open(browser, { clock: true }), p = t.page;
    await ready(p);
    await run(p, 10500);
    await p.locator("#pager weirdmode-switch").evaluate((h) => h.shadowRoot.querySelector("[part~='weird']").click());
    await sleep(50);
    let s = await state(p);
    report(s.mode === "weird" && s.say === "Ah, that's better." && s.sets.length === 0, "g4 the big switch during the wave: Ah, that's better. at once; the cat sets nothing", JSON.stringify({ say: s.say, sets: s.sets }));
    await p.evaluate(() => weirdmode.set("normal")); await sleep(30);
    await run(p, 30000);
    s = await state(p);
    report(s.mode === "normal" && s.sets.join() === "normal" && s.spotHidden, "g4 back to Normal during the dance: the page is never flipped back to Weird; the cat leaves and stays gone", JSON.stringify({ mode: s.mode, sets: s.sets }));
    report(t.errors.length === 0, "g4 no script errors", t.errors.join(" | "));
    await t.ctx.close();
  }

  // g5: the page loads in Weird: no cat, no bubble, just the button.
  {
    const t = await open(browser, { clock: true, weird: true }), p = t.page;
    await sleep(500); await run(p, 30000);
    const s = await state(p);
    report(s.mode === "weird" && s.spotHidden && !s.say && s.label === "Back to normal" && s.sets.length === 0, "g5 loaded in Weird: no cat, no bubble, the button reads Back to normal", JSON.stringify({ spot: s.spotHidden, say: s.say, label: s.label }));
    await t.ctx.close();
  }

  // g6: reduced motion: one still cat and Click it.; never toggles on its own.
  for (const scheme of ["light", "dark"]) {
    const t = await open(browser, { clock: true, ctx: { reducedMotion: "reduce", colorScheme: scheme } }), p = t.page;
    await ready(p);
    await run(p, 30000);
    let s = await state(p);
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
    await ready(p);
    const vis = (hidden) => p.evaluate((h) => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => h });
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (h ? "hidden" : "visible") });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
    await run(p, 3000); await vis(true); await run(p, 30000);
    let s = await state(p);
    report(s.mode === "normal" && s.say === "Click it.", "g7 hidden at 3 s, 30 s pass: nothing moves on", s.say);
    await vis(false); await run(p, 1900);
    s = await state(p);
    report(s.say === "Click it.", "g7 visible again: the wait resumes where it left off (1.9 s of 2 s)", s.say);
    await run(p, 200);
    s = await state(p);
    report(s.say === "I know you want to.", "g7 ... and goes on at 2 s", s.say);
    await run(p, 5000 + 500);
    s = await state(p);
    report(s.clip === "wave" && s.mode === "normal", "g7 the wave has started", s.clip);
    await vis(true); await run(p, 30000);
    s = await state(p);
    report(s.mode === "normal" && s.sets.length === 0, "g7 hidden during the wave, 30 s pass: Weird is not turned on in a hidden tab", JSON.stringify({ mode: s.mode, sets: s.sets }));
    await vis(false); await run(p, 1000);
    s = await state(p);
    report(s.mode === "weird" && s.sets.join() === "weird", "g7 visible again: the wave finishes and turns Weird on, once", JSON.stringify({ mode: s.mode, sets: s.sets }));
    await t.ctx.close();
  }

  // g8: a sheet that fails to load: no cat, no bubble, no automatic toggle; the button still works.
  {
    const t = await open(browser, { clock: true, fail: "demo/orange/orange-walk.png" }), p = t.page;
    await sleep(800); await run(p, 30000);
    let s = await state(p);
    report(s.mode === "normal" && s.spotHidden && !s.say && s.sets.length === 0, "g8 a sheet missing: the cat and bubble are hidden, and 30 s later still Normal", JSON.stringify({ spot: s.spotHidden, say: s.say, mode: s.mode }));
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
      const cat = document.querySelector(".gw-cat"), bub = document.getElementById("gw-bubble");
      return { hidden: cat.getAttribute("aria-hidden"), pe: getComputedStyle(cat).pointerEvents, role: bub.getAttribute("role"), live: bub.getAttribute("aria-live"),
        bubInHidden: !!bub.closest("[aria-hidden='true']"), focus: document.activeElement === document.body, imgs: document.querySelectorAll("#gw img").length,
        h: Math.round(document.getElementById("gw-sprite").getBoundingClientRect().height) };
    });
    report(a.hidden === "true" && a.pe === "none" && a.role === "status" && a.live === "polite" && !a.bubInHidden && a.imgs === 0, "g9 the sprite is aria-hidden with pointer-events none; the bubble is a polite status region", JSON.stringify(a));
    report(a.h >= 64 && a.h <= 90, "g9 the cat is small: 64 to 90 px tall", a.h + " px");
    await run(p, 11500);
    const f = await p.evaluate(() => document.activeElement === document.body);
    report(a.focus && f, "g9 the skit never takes focus");
    await t.ctx.close();
  }

  await browser.close();
  console.log(failures ? failures + " get-weird check(s) failed" : "All get-weird checks passed");
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
