// Browser checks for the home page's three picture buttons (Normal, Weird, Holiday Weird).
// Starts nothing itself: serve this folder, then run
//   node tools/check-toggle.mjs [base-url]          (default http://127.0.0.1:4897/)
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
const { chromium } = loadPlaywright();

const BASE = (process.argv.slice(2).filter((a) => a.indexOf("--") !== 0)[0] || "http://127.0.0.1:4897/").replace(/\/?$/, "/");
const HOME = BASE + "index.html";
const RE_ORANGE = /^https:\/\/jwildfire\.github\.io\/hexmachine\//;
const SHOTS = process.env.WEIRDMODE_SHOTS || "";
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

let failures = 0;
function report(ok, name, detail) {
  if (!ok) failures++;
  console.log((ok ? "PASS " : "FAIL ") + name + (detail ? " (" + detail + ")" : ""));
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function open(browser, opts = {}) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 1100, height: 860 } }, opts.ctx || {}));
  const t = { ctx, requests: [], offHost: [], errors: [] };
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1[:\/])/, async (r) => {
    const u = r.request().url();
    t.offHost.push(u);
    if (/^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(u)) return r.fulfill({ status: 200, contentType: "text/css", body: "" });
    if (RE_ORANGE.test(u)) {
      const res = await r.fetch({ url: BASE + "test/catalog/" + u.replace(RE_ORANGE, "").replace(/[?#].*$/, "") });
      return r.fulfill({ response: res, headers: Object.assign({}, res.headers(), { "access-control-allow-origin": "*" }) });
    }
    return r.abort();
  });
  const page = await ctx.newPage();
  t.page = page;
  page.on("request", (r) => t.requests.push(r.url()));
  page.on("console", (m) => { if (m.type() === "error" && !/^Failed to load resource:/.test(m.text())) t.errors.push(m.text()); });
  page.on("pageerror", (e) => t.errors.push(String(e)));
  await page.goto(HOME, { waitUntil: "load" });
  await page.waitForFunction(() => window.weirdmode && window.weirdmode.set);
  await sleep(200);
  return t;
}

// What the three buttons and the library say right now.
const state = (p) => p.evaluate(() => ({
  mode: weirdmode.get(), pack: weirdmode.pack(),
  pressed: [...document.querySelectorAll("#tri button")].map((b) => b.getAttribute("aria-pressed")).join(","),
}));
const btn = (p, w) => p.locator("#tri button[data-tri=" + w + "]");

(async () => {
  const browser = await chromium.launch(process.env.WEIRDMODE_CHANNEL ? { channel: process.env.WEIRDMODE_CHANNEL } : {});

  // 1: the buttons, their labels and sizes, in Normal.
  {
    const t = await open(browser);
    const p = t.page;
    const info = await p.evaluate(() => [...document.querySelectorAll("#tri button")].map((b) => {
      const r = b.getBoundingClientRect(), i = b.querySelector("img"), ir = i.getBoundingClientRect();
      return { label: b.getAttribute("aria-label"), title: b.title, alt: i.getAttribute("alt"), src: i.getAttribute("src"),
        w: Math.round(r.width), h: Math.round(r.height), iw: Math.round(ir.width), ih: Math.round(ir.height), type: b.tagName };
    }));
    report(info.length === 3 && info.map((b) => b.label).join("|") === "Normal|Weird|Holiday Weird" &&
      info.every((b) => b.title === b.label && b.alt === "" && b.type === "BUTTON"),
      "t1 three buttons labelled Normal, Weird, Holiday Weird (aria-label and title), images with alt=\"\"", JSON.stringify(info.map((b) => b.label)));
    report(info.map((b) => b.src).join("|") === "demo/rainbow-hex.png|demo/icon-orange.png|demo/icon-tree.png",
      "t1 pictures: rainbow hex, Orange, Christmas tree", info.map((b) => b.src).join("|"));
    report(info.every((b) => b.w >= 44 && b.h >= 44), "t1 each button is at least 44 x 44 px", info.map((b) => b.w + "x" + b.h).join(","));
    report(info.every((b) => b.iw >= 28 && b.iw <= 32 && b.ih >= 28 && b.ih <= 32), "t1 icons are drawn 28 to 32 px", info.map((b) => b.iw + "x" + b.ih).join(","));
    const s = await state(p);
    report(s.mode === "normal" && s.pressed === "true,false,false", "t1 at load: Normal pressed, the others not", JSON.stringify(s));
    const opts = await p.evaluate(() => [...document.querySelectorAll(".bigrow .opt")].map((b) => b.textContent.trim()));
    report(opts.join("|") === "Some options|All the options", "t1 Some options and All the options stay beside the buttons", opts.join("|"));
    // Keyboard focus is visible.
    await btn(p, "weird").focus();
    const fo = await p.evaluate(() => { const c = getComputedStyle(document.activeElement); return c.outlineStyle + " " + c.outlineWidth; });
    report(/solid 3px/.test(fo), "t1 a focused button shows a 3 px outline", fo);
    await t.ctx.close();
  }

  // 2: clicking each button, and the pressed state in each of the three states.
  {
    const t = await open(browser);
    const p = t.page;
    await btn(p, "weird").click();
    await sleep(300);
    let s = await state(p);
    report(s.mode === "weird" && s.pack === null && s.pressed === "false,true,false", "t2 click Weird: weird, no pack, only the cat pressed", JSON.stringify(s));
    await btn(p, "holiday").click();
    await sleep(300);
    s = await state(p);
    report(s.mode === "weird" && s.pack === "holiday" && s.pressed === "false,false,true", "t2 click Holiday Weird: weird, pack holiday, only the tree pressed", JSON.stringify(s));
    await btn(p, "weird").click();
    await sleep(300);
    s = await state(p);
    report(s.mode === "weird" && s.pack === null && s.pressed === "false,true,false", "t2 click Weird again from Holiday: pack back to All, only the cat pressed", JSON.stringify(s));
    await btn(p, "normal").click();
    await sleep(300);
    s = await state(p);
    report(s.mode === "normal" && s.pressed === "true,false,false", "t2 click Normal: normal, only the hex pressed", JSON.stringify(s));
    // Normal keeps the pack choice; the tree then still means Holiday.
    await btn(p, "holiday").click(); await sleep(200);
    await btn(p, "normal").click(); await sleep(200);
    s = await state(p);
    report(s.mode === "normal" && s.pressed === "true,false,false", "t2 Normal after Holiday: still exactly one pressed", JSON.stringify(s));
    await t.ctx.close();
  }

  // 3: the pressed state follows changes made elsewhere.
  {
    const t = await open(browser);
    const p = t.page;
    await p.evaluate(() => weirdmode.set("weird"));
    await sleep(300);
    let s = await state(p);
    report(s.pressed === "false,true,false", "t3 weirdmode.set(\"weird\") from script: the cat is pressed", JSON.stringify(s));
    await p.evaluate(() => weirdmode.pack("holiday"));
    await sleep(300);
    s = await state(p);
    report(s.pressed === "false,false,true", "t3 weirdmode.pack(\"holiday\") from script: the tree is pressed", JSON.stringify(s));
    await p.evaluate(() => weirdmode.pack(null));
    await sleep(300);
    s = await state(p);
    report(s.pressed === "false,true,false", "t3 weirdmode.pack(null) from script: the cat is pressed", JSON.stringify(s));
    await p.evaluate(() => weirdmode.set("normal"));
    await sleep(300);
    s = await state(p);
    report(s.pressed === "true,false,false", "t3 weirdmode.set(\"normal\") from script: the hex is pressed", JSON.stringify(s));
    // The Themes card.
    await p.click("[data-weirdmode-pack=holiday]");
    await sleep(300);
    s = await state(p);
    report(s.mode === "weird" && s.pack === "holiday" && s.pressed === "false,false,true", "t3 Themes card Try Holiday: the tree is pressed", JSON.stringify(s));
    await p.click("[data-weirdmode-pack=all]");
    await sleep(300);
    s = await state(p);
    report(s.mode === "weird" && s.pack === null && s.pressed === "false,true,false", "t3 Themes card Back to All: the cat is pressed", JSON.stringify(s));
    // The library's own corner switch (in its shadow root).
    const corner = async (label) => p.evaluate((l) => {
      const hosts = [...document.querySelectorAll("*")].filter((e) => e.shadowRoot);
      for (const h of hosts) {
        const b = [...h.shadowRoot.querySelectorAll("button")].find((x) => x.textContent.trim() === l);
        if (b) { b.click(); return true; }
      }
      return false;
    }, label);
    const gotN = await corner("Normal");
    await sleep(300);
    s = await state(p);
    report(gotN && s.mode === "normal" && s.pressed === "true,false,false", "t3 the library's corner switch to Normal: the hex is pressed", JSON.stringify(s));
    const gotW = await corner("Weird");
    await sleep(300);
    s = await state(p);
    report(gotW && s.mode === "weird" && s.pressed === "false,true,false", "t3 the library's corner switch to Weird: the cat is pressed", JSON.stringify(s));
    // The sidebar's Themes choice.
    await p.evaluate(() => weirdmode.controls.open("sidebar"));
    await sleep(400);
    await p.evaluate(() => { const h = [...document.querySelectorAll("*")].filter((e) => e.shadowRoot).map((e) => e.shadowRoot.querySelector("[data-act=pack][data-v=holiday]")).find(Boolean); if (h) h.click(); });
    await sleep(400);
    s = await state(p);
    report(s.pack === "holiday" && s.pressed === "false,false,true", "t3 the sidebar's Holiday choice: the tree is pressed", JSON.stringify(s));
    await p.evaluate(() => weirdmode.controls.open("full"));
    await sleep(400);
    await p.evaluate(() => { const h = [...document.querySelectorAll("*")].filter((e) => e.shadowRoot).map((e) => e.shadowRoot.querySelector("[data-act=pack][data-v='']")).find(Boolean); if (h) h.click(); });
    await sleep(400);
    s = await state(p);
    report(s.pack === null && s.pressed === "false,true,false", "t3 the full view's All choice: the cat is pressed", JSON.stringify(s));
    report(t.errors.length === 0, "t3 no console errors", t.errors.slice(0, 2).join(" | "));
    await t.ctx.close();
  }

  // 4: keyboard.
  {
    const t = await open(browser);
    const p = t.page;
    await btn(p, "holiday").focus();
    await p.keyboard.press("Enter");
    await sleep(300);
    let s = await state(p);
    report(s.mode === "weird" && s.pack === "holiday" && s.pressed === "false,false,true", "t4 Enter on the tree turns on Holiday Weird", JSON.stringify(s));
    await btn(p, "weird").focus();
    await p.keyboard.press("Space");
    await sleep(300);
    s = await state(p);
    report(s.mode === "weird" && s.pack === null && s.pressed === "false,true,false", "t4 Space on the cat turns on Weird with all themes", JSON.stringify(s));
    await btn(p, "normal").focus();
    await p.keyboard.press("Enter");
    await sleep(300);
    s = await state(p);
    report(s.mode === "normal" && s.pressed === "true,false,false", "t4 Enter on the hex turns Normal on", JSON.stringify(s));
    // Tab order: the three buttons come one after another.
    await p.evaluate(() => document.activeElement.blur());
    await btn(p, "normal").focus();
    await p.keyboard.press("Tab");
    const a = await p.evaluate(() => document.activeElement.getAttribute("data-tri"));
    await p.keyboard.press("Tab");
    const b = await p.evaluate(() => document.activeElement.getAttribute("data-tri"));
    report(a === "weird" && b === "holiday", "t4 Tab moves hex, cat, tree", a + "," + b);
    await t.ctx.close();
  }

  // 5: the Normal header: rainbow hex, the name under it, no request to another host.
  {
    const t = await open(browser);
    const p = t.page;
    await sleep(800);
    const h = await p.evaluate(() => {
      const pic = document.querySelector(".head .pic"), h1 = document.querySelector(".head h1"), tag = document.querySelector(".head .tagline");
      const a = pic.getBoundingClientRect(), b = h1.getBoundingClientRect(), c = tag.getBoundingClientRect();
      return { src: pic.getAttribute("src"), cur: pic.currentSrc.replace(/^.*\//, ""), picBottom: a.bottom, h1Top: b.top, h1Bottom: b.bottom, tagTop: c.top,
        h1Text: h1.textContent.trim(), cx: Math.round((a.left + a.right) / 2 - (b.left + b.right) / 2), words: [...document.querySelectorAll(".head img")].filter((i) => i.getBoundingClientRect().width > 0).length };
    });
    report(h.src === "demo/rainbow-hex.png" && h.cur === "rainbow-hex.png", "t5 Normal: the header picture is rainbow-hex.png", h.src + " / " + h.cur);
    report(h.h1Text === "weirdmode" && h.h1Top >= h.picBottom - 1 && h.tagTop >= h.h1Bottom - 1 && Math.abs(h.cx) <= 2,
      "t5 Normal: the picture, then the word weirdmode under it, then the tagline, centered", JSON.stringify(h));
    const off = t.offHost.filter((u) => !/^https:\/\/fonts\./.test(u));
    const cats = t.requests.filter((u) => /hexmachine|catalog-v1/.test(u));
    report(off.length === 0 && cats.length === 0 && t.requests.every((u) => /^http:\/\/127\.0\.0\.1[:\/]/.test(u)),
      "t5 Normal: every request goes to this server, none to another host", JSON.stringify({ off, cats, n: t.requests.length }));
    // Weird: the slot keeps rotating catalog hexes; back to Normal the rainbow hex is back.
    await btn(p, "weird").click();
    await p.waitForFunction(() => !!document.querySelector(".head .pic").getAttribute("data-weirdmode-asset"), null, { timeout: 8000 }).catch(() => {});
    const w = await p.evaluate(() => { const i = document.querySelector(".head .pic"); return { asset: i.getAttribute("data-weirdmode-asset"), src: i.getAttribute("src") }; });
    report(!!w.asset && w.src !== "demo/rainbow-hex.png", "t5 Weird: the header picture slot shows a catalog hex", JSON.stringify(w));
    await btn(p, "normal").click();
    await sleep(500);
    const n = await p.evaluate(() => { const i = document.querySelector(".head .pic"); return { asset: i.getAttribute("data-weirdmode-asset"), src: i.getAttribute("src") }; });
    report(!n.asset && n.src === "demo/rainbow-hex.png", "t5 back to Normal: the rainbow hex is back", JSON.stringify(n));
    report(t.errors.length === 0, "t5 no console errors", t.errors.slice(0, 2).join(" | "));
    await t.ctx.close();
  }

  // 6: narrow screen, light and dark, with screenshots.
  for (const scheme of ["light", "dark"]) {
    for (const [w, h, name] of [[375, 812, "375"], [1280, 900, "1280"]]) {
      const t = await open(browser, { ctx: { viewport: { width: w, height: h }, colorScheme: scheme } });
      const p = t.page;
      const ov = async () => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      const o1 = await ov();
      if (SHOTS) await p.screenshot({ path: join(SHOTS, `toggle-normal-${name}-${scheme}.png`) });
      await btn(p, "weird").click();
      await sleep(1500);
      const o2 = await ov();
      if (SHOTS && w === 1280) await p.screenshot({ path: join(SHOTS, `toggle-weird-${name}-${scheme}.png`) });
      await btn(p, "holiday").click();
      await sleep(1500);
      const o3 = await ov();
      if (SHOTS && w === 1280) await p.screenshot({ path: join(SHOTS, `toggle-holiday-${name}-${scheme}.png`) });
      report(o1 <= 0 && o2 <= 0 && o3 <= 0, `t6 ${w} px ${scheme}: no sideways scroll in Normal, Weird or Holiday Weird`, [o1, o2, o3].join(","));
      if (w === 375) {
        const sz = await p.evaluate(() => [...document.querySelectorAll("#tri button")].map((b) => Math.round(b.getBoundingClientRect().width) + "x" + Math.round(b.getBoundingClientRect().height)).join());
        report(sz.split(",").every((x) => parseInt(x) >= 44 && parseInt(x.split("x")[1]) >= 44), "t6 375 px: buttons stay at least 44 px", sz);
      }
      report(t.errors.length === 0, `t6 ${w} ${scheme}: no console errors`, t.errors.slice(0, 2).join(" | "));
      await t.ctx.close();
    }
  }

  await browser.close();
  console.log(failures ? failures + " toggle check(s) failed" : "All toggle checks passed");
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
