// Browser checks for weirdmode-sticker.css. Starts nothing itself: serve this folder first, then run
//   node tools/check-sticker.mjs [base-url]          (default http://127.0.0.1:4897/)
// Needs Playwright with Chromium; point WEIRDMODE_PLAYWRIGHT at a node_modules folder that has it.
// Prints PASS/FAIL lines, saves two screenshots to shots/, exits non-zero on any failure.
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const shots = process.env.WEIRDMODE_SHOTS ? resolve(process.env.WEIRDMODE_SHOTS) : resolve(here, "..", "shots");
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
const PAGE = BASE + "test/sticker.html";
const CSS = BASE + "weirdmode-sticker.css";

let failures = 0;
function report(ok, name, detail) {
  if (!ok) failures++;
  console.log((ok ? "PASS " : "FAIL ") + name + (detail ? " (" + detail + ")" : ""));
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// WCAG contrast from two "rgb(...)" / "rgba(...)" strings (background assumed opaque).
const parse = (c) => (c.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const ratio = (a, b) => { const x = lum(parse(a)), y = lum(parse(b)); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

// The whole computed style of some elements, as one string per selector.
const styleOf = (page, sels) => page.evaluate((sels) => sels.map((s) => {
  const el = document.querySelector(s);
  const cs = getComputedStyle(el);
  const out = [];
  for (let i = 0; i < cs.length; i++) out.push(cs[i] + ":" + cs.getPropertyValue(cs[i]));
  return out.join(";");
}), sels);

const setMode = async (page, mode) => {
  await page.evaluate((m) => window.weirdmode.set(m), mode);
  await sleep(150);
};

async function open(browser, opts, withCss = true) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(String(e)));
  if (!withCss) await page.route("**/weirdmode-sticker.css", (r) => r.fulfill({ status: 200, contentType: "text/css", body: "" }));
  await page.goto(PAGE, { waitUntil: "load" });
  await page.waitForFunction(() => window.weirdmode && window.weirdmode.set);
  return { ctx, page, errors };
}

const browser = await chromium.launch(launchOptions());
const allErrors = [];
try {
  // 1. The stylesheet text itself.
  {
    const { ctx, page } = await open(browser, { viewport: { width: 1000, height: 800 } });
    const text = await page.evaluate((u) => fetch(u).then((r) => r.text()), CSS);
    report(text.length > 500, "stylesheet loads", text.length + " bytes");
    report(!/url\s*\(/i.test(text), "stylesheet has no url(");
    report(!/@import/i.test(text), "stylesheet has no @import");
    // No yellow: every hex color with real saturation must have a hue outside 40-75 degrees.
    const bad = [];
    for (const m of text.matchAll(/#([0-9a-f]{6})\b/gi)) {
      const [r, g, b] = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255);
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
      if (d < 0.2 || mx < 0.4) continue;
      let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
      h = (h * 60 + 360) % 360;
      if (h >= 40 && h <= 75) bad.push("#" + m[1]);
    }
    report(bad.length === 0, "no yellow or near-yellow colors in the stylesheet", bad.join(" "));
    await ctx.close();
  }

  // 2. Normal looks the same with and without the stylesheet.
  {
    const sels = ["body", "#card", "#btn", "#sem-article", "#sem-btn", "#sem-table", "#name"];
    const a = await open(browser, { viewport: { width: 1000, height: 800 } }, true);
    await setMode(a.page, "normal");
    const withCss = await styleOf(a.page, sels);
    const b = await open(browser, { viewport: { width: 1000, height: 800 } }, false);
    await setMode(b.page, "normal");
    const without = await styleOf(b.page, sels);
    sels.forEach((s, i) => report(withCss[i] === without[i], "Normal: " + s + " computed style identical with and without the stylesheet"));
    allErrors.push(...a.errors, ...b.errors);
    await a.ctx.close(); await b.ctx.close();
  }

  // 3. Weird at 1000 px: outline, shadow, contrast, screenshot.
  {
    const { ctx, page, errors } = await open(browser, { viewport: { width: 1000, height: 900 } });
    await setMode(page, "weird");
    await sleep(500);
    const info = await page.evaluate(() => {
      const g = (s) => { const c = getComputedStyle(document.querySelector(s)); return { bw: c.borderTopWidth, bs: c.borderTopStyle, bc: c.borderTopColor, sh: c.boxShadow, bg: c.backgroundColor, fg: c.color, an: c.animationName }; };
      return { card: g("#card"), art: g("#sem-article"), btn: g("#btn"), semBtn: g("#sem-btn"), link: g("#sem-link"), badge: g("#badge"), chip: g("#chip"), hl: g("#hl"), input: g("#name"), table: g("#sem-table"), quote: g("#sem-quote"), rainbow: g("#rborder") };
    });
    const sticker = (o) => parseFloat(o.bw) >= 3 && o.bs === "solid" && o.sh !== "none";
    report(sticker(info.card), "Weird: .wm-card has a thick outline and a shadow", info.card.bw + " " + info.card.sh);
    report(sticker(info.art), "Weird: plain article under data-weirdmode-style has a thick outline and a shadow", info.art.bw + " " + info.art.sh);
    report(sticker(info.table), "Weird: plain table has a thick outline and a shadow");
    report(parseFloat(info.rainbow.bw) >= 3 && info.rainbow.an.includes("wm-border-drift"), "Weird: .wm-rainbow-border animates", info.rainbow.an);

    const need = [["card text on .wm-card", info.card, 7], ["article text", info.art, 7], ["blockquote text", info.quote, 7], ["table text", info.table, 7], ["input text", info.input, 7],
      ["tinted card (.wm-highlight)", null, 7], ["button .wm-button", info.btn, 4.5], ["button element", info.semBtn, 4.5], ["a.button", info.link, 4.5], ["badge", info.badge, 4.5], ["chip", info.chip, 7], ["highlight text", info.hl, 7]];
    for (const [name, o, min] of need) {
      if (!o) continue;
      const r = ratio(o.fg, o.bg);
      report(r >= min, "Contrast " + name + " >= " + min + ":1", r.toFixed(1) + ":1");
    }
    const tilt = await page.evaluate(() => { const c = getComputedStyle(document.querySelector("#tilt")); return [c.backgroundColor, c.color]; });
    report(ratio(tilt[1], tilt[0]) >= 7, "Contrast tilted wash card >= 7:1", ratio(tilt[1], tilt[0]).toFixed(1) + ":1");
    const sumbit = await page.evaluate(() => { const c = getComputedStyle(document.querySelector("#sem-table th")); return [c.backgroundColor, c.color]; });
    report(ratio(sumbit[1], sumbit[0]) >= 7, "Contrast table head >= 7:1", ratio(sumbit[1], sumbit[0]).toFixed(1) + ":1");

    const running = await page.evaluate(() => document.getAnimations().filter((a) => (a.animationName || "").startsWith("wm-")).length);
    report(running >= 2, "Weird with motion: rainbow animations run", running + " running");

    const noScroll = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    report(noScroll, "No horizontal scroll at 1000 px in Weird");
    await page.screenshot({ path: join(shots, "sticker-weird-1000.png"), fullPage: true });

    // A focus ring is drawn on a button.
    await page.focus("#btn");
    await page.keyboard.press(SHIFT_TAB); await page.keyboard.press(TAB);
    const focus = await page.evaluate(() => { const c = getComputedStyle(document.activeElement); return { id: document.activeElement.id, w: c.outlineWidth, s: c.outlineStyle }; });
    report(focus.id === "btn" && parseFloat(focus.w) >= 3 && focus.s !== "none", "Focus outline visible on a button", focus.w + " " + focus.s);

    allErrors.push(...errors);
    await ctx.close();
  }

  // 4. Weird at 375 px, no sideways scroll; and in Normal.
  {
    const { ctx, page, errors } = await open(browser, { viewport: { width: 375, height: 800 } });
    await setMode(page, "normal");
    const n = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    report(n[0] <= n[1], "No horizontal scroll at 375 px in Normal", n.join(" vs "));
    await setMode(page, "weird");
    await sleep(500);
    const w = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    report(w[0] <= w[1], "No horizontal scroll at 375 px in Weird", w.join(" vs "));
    await page.screenshot({ path: join(shots, "sticker-weird-375.png"), fullPage: true });
    allErrors.push(...errors);
    await ctx.close();
  }

  // 5. Reduced motion: no animation at all.
  {
    const { ctx, page, errors } = await open(browser, { viewport: { width: 1000, height: 800 }, reducedMotion: "reduce" });
    await setMode(page, "weird");
    await sleep(600);
    const left = await page.evaluate(() => document.getAnimations().map((a) => a.animationName || a.transitionProperty || "?"));
    report(left.length === 0, "Reduced motion: document.getAnimations() is empty", left.join(","));
    const still = await page.evaluate(() => getComputedStyle(document.querySelector("#rborder")).backgroundImage.includes("gradient"));
    report(still, "Reduced motion: the rainbow is still drawn");
    allErrors.push(...errors);
    await ctx.close();
  }

  report(allErrors.length === 0, "No console errors", allErrors.join(" | "));
} finally {
  await browser.close();
}
console.log(failures ? failures + " check(s) FAILED" : "All checks passed");
process.exit(failures ? 1 : 0);
