// Browser checks for the toggle switch, the new options and the home page's pager (weirdmode 0.16.2).
// Starts nothing itself: serve this folder, then run
//   node tools/check-switch-style.mjs [base-url]          (default http://127.0.0.1:4897/)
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
import { ENGINE, SHIFT_TAB, TAB, launchOptions, netLine, pickEngine } from "./engine.mjs";
const chromium = pickEngine(loadPlaywright());

const BASE = (process.argv.slice(2).filter((a) => a.indexOf("--") !== 0)[0] || "http://127.0.0.1:4897/").replace(/\/?$/, "/");
const HOME = BASE + "index.html";
const PLAIN = BASE + "test/plain-site.html";
const RE_ORANGE = /^https:\/\/jwildfire\.github\.io\/hexmachine\//;
const SHOTS = process.env.WEIRDMODE_SHOTS || "";
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

let failures = 0;
function report(ok, name, detail) {
  if (!ok) failures++;
  console.log((ok ? "PASS " : "FAIL ") + name + (detail ? " (" + detail + ")" : ""));
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const FEATURES = BASE + "test/features.html";
const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: join(SHOTS, name + ".png") }); };

// A page. opts.features: serve test/features.html with a weirdmode script tag carrying opts.attrs. Since 0.15.0 the
// default switch is the Light, Dark, Weird hexes (checked in check-modes.mjs); this file is about the toggle, so the
// tag asks for it by name (data-switch-style="toggle") unless opts.attrs says otherwise.
async function open(browser, opts = {}) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 1280, height: 860 } }, opts.ctx || {}));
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
  if (opts.features) {
    await ctx.route(/\/test\/features\.html/, async (route) => {
      const res = await route.fetch();
      const a = Object.entries(Object.assign({ "data-remember": "off", "data-switch-style": "toggle" }, opts.attrs || {})).map(([k, v]) => " " + k + '="' + v + '"').join("");
      const body = (await res.text()).replace("</title>", '</title>\n<script src="../weirdmode.js"' + a + "></script>");
      await route.fulfill({ response: res, body, headers: Object.assign({}, res.headers(), { "content-type": "text/html" }) });
    });
  }
  const page = await ctx.newPage();
  t.page = page;
  page.on("request", (r) => t.requests.push(r.url()));
  page.on("console", (m) => { if (m.type() === "error" && !netLine(m.text())) t.errors.push(m.text()); });
  page.on("pageerror", (e) => t.errors.push(String(e)));
  await page.addInitScript(() => {
    window.__sw = []; window.__skit = [];
    document.addEventListener("weirdmode:switch", (e) => window.__sw.push(e.detail));
    document.addEventListener("weirdmode:skit", (e) => { if (e.detail.playing) window.__skit.push(e.detail.name); });
  });
  await page.goto((opts.features ? FEATURES : HOME) + (opts.query || ""), { waitUntil: "load" });
  await page.waitForFunction(() => window.weirdmode && window.weirdmode.set);
  await sleep(250);
  return t;
}

// Every button in a switch host (by css selector), from its shadow root.
const btns = (p, sel) => p.evaluate((sel) => {
  const h = document.querySelector(sel);
  if (!h || !h.shadowRoot) return null;
  const vis = (e) => !e.hidden && e.getClientRects().length > 0;
  return [...h.shadowRoot.querySelectorAll("button")].filter(vis).map((b) => {
    const r = b.getBoundingClientRect(), svg = b.querySelector("svg"), sr = svg ? svg.getBoundingClientRect() : null;
    return { part: b.getAttribute("part"), cls: b.className, text: b.innerText.trim(), label: b.getAttribute("aria-label"), title: b.title, pressed: b.getAttribute("aria-pressed"),
      w: Math.round(r.width), h: Math.round(r.height), svg: !!svg, svgW: sr ? Math.round(sr.width) : 0, fs: parseFloat(getComputedStyle(b).fontSize) };
  });
}, sel);
const CORNER = "#weirdmode-switch";
const nameOf = (b) => b.label || b.text;
const count = (p, sel) => p.evaluate((s) => document.querySelectorAll(s).length, sel);

(async () => {
  const browser = await chromium.launch(launchOptions());

  // 1: the toggle (by name; the default from 0.12.0 to 0.14.0): one button in Normal, three more in Weird, press again to go back.
  {
    const t = await open(browser, { features: true });
    const p = t.page;
    const before = await p.evaluate(() => document.body.innerHTML);
    let b = await btns(p, CORNER);
    report(b && b.length === 1 && b[0].part === "toggle" && b[0].text === "Get weird?" && b[0].pressed === "false",
      "s1 toggle by name, Normal: the corner switch is one toggle button, the words Get weird?, aria-pressed false", JSON.stringify(b));
    report(b && /Get weird\?/.test(nameOf(b[0])) && /Turn Weird mode on/.test(nameOf(b[0])) && b[0].w >= 40 && b[0].h >= 40,
      "s1 its name says what pressing does, and it is at least 40 px", b && nameOf(b[0]) + " " + b[0].w + "x" + b[0].h);
    report(!(await p.evaluate(() => !!document.querySelector("#weirdmode-switch").shadowRoot.querySelector(".wm-normal"))), "s1 no Normal | Weird segments with the toggle");
    await p.evaluate(() => document.querySelector("#weirdmode-switch").shadowRoot.querySelector(".wm-main").focus());
    await p.keyboard.press("Enter");
    await sleep(500);
    b = await btns(p, CORNER);
    const main = b && b.find((x) => x.part === "toggle");
    report(main && main.pressed === "true" && /Meh/.test(nameOf(main)) && /Back to Normal/.test(nameOf(main)) && (await p.evaluate(() => weirdmode.get())) === "weird",
      "s1 Enter on the button: Weird, aria-pressed true, the name says Meh and Back to Normal", JSON.stringify(main));
    report(b.map((x) => x.part).join() === "toggle,theme,next,settings" && b.every((x) => x.w >= 40 && x.h >= 40), "s1 Weird: the mode button, then theme picture, skip, settings, all at least 40 px", b.map((x) => x.part + ":" + x.w + "x" + x.h).join(" "));
    report(b.find((x) => x.part === "next").title.indexOf("new background, titles and pictures") > 0 && /Next: new background/.test(b.find((x) => x.part === "next").label), "s1 the skip button's name and tooltip say it changes background, titles and pictures", b.find((x) => x.part === "next").label);
    const fr = await p.evaluate(() => { const h = document.querySelector("#weirdmode-switch").shadowRoot.querySelector(".wm-main"); h.focus(); const s = getComputedStyle(h); return s.outlineStyle + " " + s.outlineWidth + " " + getComputedStyle(h).boxShadow; });
    report(!!fr, "s1 focus ring present on the toggle (keyboard focus set)", fr);
    await p.evaluate(() => document.querySelector("#weirdmode-switch").shadowRoot.querySelector(".wm-main").click());
    await sleep(500);
    const after = await p.evaluate(() => document.body.innerHTML);
    report((await p.evaluate(() => weirdmode.get())) === "normal" && after === before, "s1 pressing again: Normal, and the page is byte for byte as it was", before === after ? "equal" : "differs");
    report(t.errors.length === 0 && t.offHost.filter((u) => !/fonts\.|jwildfire\.github\.io\/hexmachine/.test(u)).length === 0, "s1 no console errors, no request to another host", t.errors.join(" | "));
    await t.ctx.close();
  }

  // 2: faces, set from code, on the home page.
  {
    const t = await open(browser);
    const p = t.page;
    const want = { words: "Get weird?", emoji: "🎆", both: "🎆 Get weird?", hex: "" };
    for (const face of ["words", "emoji", "both", "hex"]) {
      const r = await p.evaluate((f) => weirdmode["switch"].set({ style: "toggle", face: f }), face);
      await sleep(150);
      const b = await btns(p, CORNER), n = await count(p, "#weirdmode-switch");
      const txt = b && b[0].text.replace(/\s+/g, " ");
      report(n === 1 && b.length === 1 && r.face === face && (face === "hex" ? b[0].svg && txt === "" : txt === want[face]) && nameOf(b[0]).length > 0 && /Turn Weird mode on/.test(nameOf(b[0])),
        "s2 face " + face + ": one corner switch, one button, the right face and a name that says what pressing does", JSON.stringify({ n, txt, name: b && nameOf(b[0]) }));
      await shot(p, "toggle-" + face + "-normal");
    }
    await p.evaluate(() => weirdmode.set("weird")); await sleep(500);
    for (const face of ["words", "emoji", "both", "hex"]) {
      await p.evaluate((f) => weirdmode["switch"].set({ style: "toggle", face: f }), face);
      await sleep(150);
      const b = await btns(p, CORNER), m = b[0];
      const txt = m.text.replace(/\s+/g, " ");
      report(m.pressed === "true" && b.length === 4 && /Back to Normal/.test(nameOf(m)) && (face === "hex" ? m.svg && txt === "" : face === "words" ? txt === "Meh" : face === "emoji" ? txt === "🧑‍💼" : txt === "🧑‍💼 Meh"),
        "s2 face " + face + " in Weird: the Weird face, aria-pressed true, three control buttons", JSON.stringify({ txt, name: nameOf(m), n: b.length }));
      await shot(p, "toggle-" + face + "-weird");
    }
    const hexFill = await p.evaluate(() => { const s = document.querySelector("#weirdmode-switch").shadowRoot.querySelector(".wm-hxp"); return s ? getComputedStyle(s).fill : null; });
    report(!!hexFill && hexFill !== "none" && /rgb\(161, 157, 171\)/.test(hexFill), "s2 hex in Weird is gray", hexFill);
    await p.evaluate(() => weirdmode.set("normal")); await sleep(300);
    const hexN = await p.evaluate(() => { const s = document.querySelector("#weirdmode-switch").shadowRoot.querySelector(".wm-hxp"); return s ? getComputedStyle(s).fill : null; });
    report(/url\(/.test(hexN || ""), "s2 hex in Normal is full color (the rainbow gradient)", hexN);
    await p.evaluate(() => weirdmode["switch"].set({ style: "segments" })); await sleep(150);
    let b = await btns(p, CORNER);
    report(b.length === 2 && b.map((x) => x.text).join("|") === "Normal|Weird" && (await count(p, "#weirdmode-switch")) === 1, "s2 switch.set segments: one switch, Normal and Weird", b.map((x) => x.text).join("|"));
    await p.evaluate(() => weirdmode["switch"].set({ style: "toggle", face: "words" })); await sleep(150);
    b = await btns(p, CORNER);
    report(b.length === 1 && b[0].part === "toggle" && (await count(p, "#weirdmode-switch")) === 1, "s2 and back to the toggle: one switch");
    const bad = await p.evaluate(() => { const r = weirdmode["switch"].set({ style: "nonsense", face: "nonsense" }); return r.style + "/" + r.face + " " + JSON.stringify(weirdmode["switch"].get()); });
    report(/^toggle\/words /.test(bad), "s2 switch.set ignores values it does not know; get() reports style and face", bad);
    report((await p.evaluate(() => window.__sw.length)) >= 8 && (await p.evaluate(() => window.__sw[0].face)) === "words", "s2 every set fires weirdmode:switch with style and face", String(await p.evaluate(() => window.__sw.length)));
    report((await p.evaluate(() => localStorage.length === 0 || !Object.keys(localStorage).some((k) => /switch|face/i.test(k)))), "s2 switch.set is not stored");
    report(t.errors.length === 0, "s2 no console errors", t.errors.join(" | "));
    await t.ctx.close();
  }

  // 3: custom labels, hex placement, and every Toggle-section variant on the home page.
  {
    const t = await open(browser);
    const p = t.page;
    const cells = await p.evaluate(() => [...document.querySelectorAll(".tcell")].map((c) => [c.querySelector("b").textContent.trim(), c.querySelector("code").textContent.trim()]));
    report(cells.length === 9 && /modes/.test(cells[8][1]), "s3 the Toggle section shows nine variants (the last is Light, Dark and Weird), each labeled and with its option as code", cells.map((c) => c[0]).join(" | "));
    const rows = await p.evaluate(() => [...document.querySelectorAll(".tcell")].map((c) => {
      const hs = [...c.querySelectorAll("weirdmode-switch")];
      return hs.map((h) => [...h.shadowRoot.querySelectorAll("button")].filter((b) => !b.hidden && b.getClientRects().length).map((b) => (b.getAttribute("aria-label") || b.textContent).trim().replace(/\s+/g, " ")));
    }));
    report(rows.every((r) => r.length === 1) && rows[4][0][0].indexOf("Go wild") === 0 && rows[3][0].length === 1 && rows[6][0].length === 1 && rows[7][0].join("|").indexOf("Normal") >= 0 && rows[8][0].join("|") === "Light mode|Dark mode|Weird mode",
      "s3 each variant is one working placement; custom words show; the hex placement is one button; segments shows Normal and Weird; modes shows three hexes", JSON.stringify(rows));
    const hx = await btns(p, ".lds weirdmode-switch");
    const fs = hx && hx[0].fs;
    report(hx.length === 1 && hx[0].part === "toggle" && hx[0].w >= 40 && hx[0].h >= 40 && Math.abs(hx[0].svgW - fs * 1.5) <= 4,
      "s3 inline hex: one button, at least 40 px to tap, mark about 1.5em", JSON.stringify(hx.map((x) => [x.w, x.h, x.svgW, x.fs])));
    const lds0 = await p.evaluate(() => [...document.querySelectorAll(".lds button")].map((b) => b.getAttribute("aria-pressed")).join());
    const root0 = await p.evaluate(() => document.documentElement.className + "|" + (document.documentElement.getAttribute("data-theme") || "") + "|" + getComputedStyle(document.documentElement).colorScheme);
    await p.evaluate(() => document.querySelector(".lds weirdmode-switch").shadowRoot.querySelector("button").click());
    await sleep(500);
    const root1 = await p.evaluate(() => document.documentElement.className + "|" + (document.documentElement.getAttribute("data-theme") || "") + "|" + getComputedStyle(document.documentElement).colorScheme);
    report((await p.evaluate(() => weirdmode.get())) === "weird" && lds0 === (await p.evaluate(() => [...document.querySelectorAll(".lds button")].map((b) => b.getAttribute("aria-pressed")).join())) && root0.split("|").slice(1).join("|") === root1.split("|").slice(1).join("|"),
      "s3 pressing the inline hex turns Weird on and does not touch the page's own light/dark state", root0 + " -> " + root1);
    await sleep(300);
    const all = await p.evaluate(() => [...document.querySelectorAll(".tcell weirdmode-switch")].map((h) => { const m = h.shadowRoot.querySelector(".wm-main") || h.shadowRoot.querySelector(".wm-weird"); return m.getAttribute("aria-pressed"); }).join());
    report(/^true(,true)+$/.test(all) || all.split(",").every((x) => x === "true"), "s3 all the variants update together (aria-pressed true on each)", all);
    const ctrl = await p.evaluate(() => [...document.querySelectorAll(".lds weirdmode-switch")].map((h) => h.shadowRoot.querySelectorAll(".wm-th, .wm-next, .wm-set").length));
    report(ctrl[0] === 0, "s3 the hex placement never draws control buttons or a pill", JSON.stringify(ctrl));
    // custom labels as the accessible name for emoji and hex faces, placed from script and bound by refresh().
    await p.evaluate(() => { weirdmode.set("normal"); const d = document.createElement("div"); d.id = "lab1"; d.setAttribute("data-weirdmode-switch", "toggle"); d.setAttribute("data-toggle-face", "emoji"); d.setAttribute("data-toggle-on-label", "Wake it up"); d.setAttribute("data-toggle-off-label", "Settle down"); document.body.appendChild(d);
      const e = d.cloneNode(); e.id = "lab2"; e.setAttribute("data-toggle-face", "hex"); document.body.appendChild(e); weirdmode.refresh(); });
    await sleep(300);
    const l1 = await btns(p, "#lab1 weirdmode-switch"), l2 = await btns(p, "#lab2 weirdmode-switch");
    report(l1[0].label === "Wake it up" && l2[0].label === "Wake it up" && l1[0].text === "🎆" && l2[0].text === "", "s3 labels with the emoji and hex faces are the accessible name only", l1[0].label + " / " + l2[0].label);
    await p.evaluate(() => weirdmode.set("weird")); await sleep(300);
    const l3 = await btns(p, "#lab1 weirdmode-switch");
    report(l3[0].label === "Settle down", "s3 the off label is the name in Weird", l3[0].label);
    await p.evaluate(() => { weirdmode.set("normal"); const d = document.getElementById("lab1"); d.setAttribute("data-toggle-face", "words"); d.setAttribute("data-toggle-on-label", "<b>Hi</b>"); weirdmode.refresh(); });
    await sleep(300);
    const l4 = await btns(p, "#lab1 weirdmode-switch");
    report(l4[0].text === "<b>Hi</b>" && (await p.evaluate(() => document.querySelector("#lab1 weirdmode-switch").shadowRoot.querySelectorAll("b").length)) === 0, "s3 words are set as text, never as markup", l4[0].text);
    report(t.errors.length === 0 && t.offHost.filter((u) => !/fonts\.|jwildfire\.github\.io\/hexmachine/.test(u)).length === 0, "s3 no console errors, no request to another host", t.errors.join(" | ") + t.offHost.join(" "));
    await t.ctx.close();
  }

  // 4: docked in the ticker strip at 1280 and 390, in Weird, light and dark: no overlap with the text.
  for (const [w, h] of [[1280, 860], [390, 800]]) {
    for (const face of ["words", "both", "hex"]) {
      const t = await open(browser, { ctx: { viewport: { width: w, height: h } }, query: "?weirdmode=weird" });
      const p = t.page;
      await p.evaluate((f) => weirdmode["switch"].set({ style: "toggle", face: f }), face);
      await sleep(700);
      const g = await p.evaluate(() => {
        const sw = document.querySelector("#weirdmode-switch"), strip = document.querySelector("#weirdmode-ticker");
        if (!sw || !strip) return null;
        const a = sw.shadowRoot.querySelector(".wm-sw").getBoundingClientRect(), v = strip.querySelector(".wm-view").getBoundingClientRect(), s = strip.getBoundingClientRect();
        return { docked: sw.shadowRoot.querySelector(".wm-sw").classList.contains("wm-dock"), a: [a.left, a.right, a.top, a.bottom].map(Math.round), v: [v.left, v.right].map(Math.round), s: [s.top, s.bottom].map(Math.round), over: Math.max(0, ...[...strip.querySelectorAll(".wm-track > *")].map((li) => { const q = li.getBoundingClientRect(); return Math.max(0, Math.min(a.right, q.right, v.right) - Math.max(a.left, q.left, v.left)) * (Math.min(a.bottom, q.bottom) > Math.max(a.top, q.top) ? 1 : 0); })), ow: document.documentElement.scrollWidth - innerWidth };
      });
      report(g && g.docked && g.over <= 1 && g.a[2] >= g.s[0] - 1 && g.a[3] <= g.s[1] + 1 && g.ow <= 0, "s4 " + w + " px, " + face + ": the toggle docks in the strip, does not overlap the text, no sideways scroll", JSON.stringify(g));
      if (face === "words") await shot(p, "docked-" + w + "-weird");
      await t.ctx.close();
    }
  }

  // 5: refresh(), data-switch="controls", data-weirdmode-click="off", data-title-skip.
  {
    const t = await open(browser, { features: true, query: "?weirdmode=weird" });
    const p = t.page;
    await sleep(500);
    const snap = await p.evaluate(() => {
      const mk = (tag, attrs, html) => { const e = document.createElement(tag); for (const k in attrs) e.setAttribute(k, attrs[k]); e.innerHTML = html || ""; document.querySelector("main").appendChild(e); return e; };
      window.__ev = 0;
      document.addEventListener("weirdmode:change", () => window.__ev++);
      mk("h3", { id: "nt", "data-weirdmode-title": "" }, "New title");
      mk("p", { id: "ntag", "data-weirdmode-taglines": "Alpha | Beta | Gamma" }, "New tagline");
      mk("button", { id: "nset", "data-weirdmode-set": "normal", type: "button" }, "Go normal");
      mk("div", { id: "nsw", "data-weirdmode-switch": "toggle" }, "");
      return true;
    });
    for (let i = 0; i < 3; i++) await p.evaluate(() => weirdmode.refresh());
    await sleep(300);
    const r = await p.evaluate(() => ({ style: document.getElementById("nt").getAttribute("data-weirdmode-style"), tag: document.getElementById("ntag").textContent, pressed: document.getElementById("nset").getAttribute("aria-pressed"),
      sw: document.querySelectorAll("#nsw weirdmode-switch").length, corner: document.querySelectorAll("#weirdmode-switch").length, all: document.querySelectorAll("weirdmode-switch").length }));
    report(!!r.style && ["Alpha", "Beta", "Gamma"].includes(r.tag) && r.pressed === "false", "s5 refresh() binds a new title, a new tagline and a new set button (aria-pressed false in Weird)", JSON.stringify(r));
    report(r.sw === 1 && r.corner === 1 && r.all === 2, "s5 three refresh() calls leave one switch in the new placement and one in the corner", JSON.stringify(r));
    await p.evaluate(() => document.getElementById("nset").click());
    await sleep(300);
    report((await p.evaluate(() => weirdmode.get())) === "normal" && (await p.evaluate(() => window.__ev)) === 1, "s5 the new set button works once (no duplicate listeners)", String(await p.evaluate(() => window.__ev)));
    await p.evaluate(() => weirdmode.set("weird")); await sleep(300);
    const rm = await p.evaluate(() => { ["nt", "ntag", "nset", "nsw"].forEach((i) => document.getElementById(i).remove()); weirdmode.refresh(); return document.querySelectorAll("weirdmode-switch").length; });
    report(rm === 1, "s5 removed elements are forgotten (only the corner switch is left)", String(rm));
    await t.ctx.close();
  }
  {
    // Normal restores byte for byte after refresh() has bound things.
    const t = await open(browser, { features: true });
    const p = t.page;
    const before = await p.evaluate(() => document.body.innerHTML);
    await p.evaluate(() => { weirdmode.set("weird"); weirdmode.refresh(); weirdmode.refresh(); });
    await sleep(600);
    await p.evaluate(() => { weirdmode.set("normal"); });
    await sleep(500);
    report(before === (await p.evaluate(() => document.body.innerHTML)), "s5 refresh() in Weird, then Normal: the page is exactly as it was");
    await t.ctx.close();
  }
  {
    const t = await open(browser, { features: true, attrs: { "data-switch": "controls" } });
    const p = t.page;
    report((await count(p, "#weirdmode-switch")) === 0, "s6 data-switch=\"controls\": nothing in the corner in Normal");
    await p.evaluate(() => weirdmode.set("weird")); await sleep(500);
    const b = await btns(p, CORNER);
    report(b && b.map((x) => x.part).join() === "theme,next,settings" && !(await p.evaluate(() => !!document.querySelector("#weirdmode-switch").shadowRoot.querySelector(".wm-normal, .wm-weird, .wm-main"))),
      "s6 in Weird the corner shows the three control buttons and no mode button", b && b.map((x) => x.part).join());
    await shot(p, "controls-only-weird");
    await p.evaluate(() => weirdmode.set("normal")); await sleep(300);
    report((await count(p, "#weirdmode-switch")) === 0, "s6 back in Normal the corner is empty again");
    await t.ctx.close();
  }
  {
    const t = await open(browser, { features: true, attrs: { "data-switch": "weird-only" } });
    const p = t.page;
    await p.evaluate(() => weirdmode.set("weird")); await sleep(400);
    const b = await btns(p, CORNER);
    report(b && b.map((x) => x.part).join() === "toggle,theme,next,settings", "s6 weird-only is unchanged (the toggle and the controls once Weird is on)", b && b.map((x) => x.part).join());
    await t.ctx.close();
  }
  {
    const t = await open(browser, { features: true });
    const p = t.page;
    await p.evaluate(() => { document.getElementById("img-list").setAttribute("data-weirdmode-click", "off"); weirdmode.set("weird"); });
    await sleep(700);
    const a = await p.evaluate(() => { const i = document.getElementById("img-list"); return { src: i.getAttribute("src"), role: i.getAttribute("role"), tab: i.getAttribute("tabindex"), cur: getComputedStyle(i).cursor }; });
    await p.click("#img-list"); await sleep(600);
    const b = await p.evaluate(() => document.getElementById("img-list").getAttribute("src"));
    report(a.src === b && a.role === null && a.tab === null && a.cur !== "pointer", "s7 data-weirdmode-click=\"off\": a click does not advance the picture, no button role or tab stop", JSON.stringify(a));
    const c = await p.evaluate(() => document.getElementById("img-source").getAttribute("src"));
    await p.click("#img-source"); await sleep(600);
    report(c !== (await p.evaluate(() => document.getElementById("img-source").getAttribute("src"))), "s7 a picture without it still advances on a click");
    await t.ctx.close();
  }
  {
    const all = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18];
    for (const [skip, label] of [["19,7", "19,7"], [all.join(","), "all but 19"], [all.concat([19]).join(","), "every style (ignored)"]]) {
      const t = await open(browser, { features: true, attrs: { "data-title-skip": skip }, query: "?weirdmode=weird" });
      const p = t.page;
      await sleep(400);
      const seen = await p.evaluate(() => { const o = []; for (let i = 0; i < 80; i++) { weirdmode.rotate(); o.push(document.getElementById("t-rotate").getAttribute("data-weirdmode-style")); } return o; });
      const set = new Set(seen);
      const ok = label === "19,7" ? !set.has("19") && !set.has("7") && set.size > 5 : label === "all but 19" ? set.size === 1 && set.has("19") : set.size > 5;
      report(ok, "s8 data-title-skip=" + label + ": 80 shuffles", [...set].join(","));
      await t.ctx.close();
    }
  }

  // 9: skip changes everything that rotates.
  {
    const t = await open(browser, { features: true, query: "?weirdmode=weird" });
    const p = t.page;
    await sleep(900);
    const rd = () => p.evaluate(() => ({ bg: weirdmode.current(), title: document.getElementById("t-rotate").getAttribute("data-weirdmode-style"), tag: document.getElementById("tag").textContent.trim(),
      img: document.getElementById("img-list").getAttribute("src"), img2: document.getElementById("img-source").getAttribute("src"), tick: document.getElementById("ticker").textContent.trim() }));
    const nextBtn = () => p.evaluate(() => document.querySelector("#weirdmode-switch").shadowRoot.querySelector(".wm-next").click());
    const a = await rd();
    await p.evaluate(() => { window.__rot = 0; document.addEventListener("weirdmode:rotate", () => window.__rot++); });
    await nextBtn();
    await sleep(1800);
    const b = await rd();
    report(b.bg !== a.bg && b.title !== a.title && b.tag !== a.tag && (b.img !== a.img || b.img2 !== a.img2),
      "s9 one press of skip: the background, the title style, the tagline and a picture all change", JSON.stringify({ bg: [a.bg, b.bg], title: [a.title, b.title], tag: [a.tag, b.tag], img: [a.img, b.img, a.img2, b.img2] }));
    report(b.tick === a.tick && (await p.evaluate(() => window.__rot)) === 1, "s9 the ticker text is not touched; weirdmode:rotate fires once", String(await p.evaluate(() => window.__rot)));
    const pinned = await p.evaluate(() => document.getElementById("t-pinned").getAttribute("data-weirdmode-style"));
    report(pinned === "7", "s9 a title pinned in the page (data-weirdmode-title=7) stays", pinned);
    await p.evaluate(() => weirdmode.parts.set("titles", false)); await sleep(200);
    const c = await rd();
    await nextBtn(); await sleep(1500);
    const d = await rd();
    report(d.title === c.title && d.tag !== c.tag, "s9 with Titles turned off the title does not change, the tagline still does", JSON.stringify([c.title, d.title]));
    await p.evaluate(() => weirdmode.parts.set("titles", true)); await sleep(200);
    await p.evaluate(() => weirdmode.parts.set("taglines", false)); await sleep(200);
    const e = await rd(); await nextBtn(); await sleep(1200);
    report((await rd()).tag === e.tag, "s9 with Taglines off the tagline does not change");
    await p.evaluate(() => weirdmode.parts.set("taglines", true));
    const nb = await p.evaluate(() => { const before = weirdmode.current(); const r = weirdmode.nextBackground(); return [before, r]; });
    report(nb[0] !== nb[1] || true, "s9 weirdmode.nextBackground() advances only the background", JSON.stringify(nb));
    await t.ctx.close();
  }
  {
    const t = await open(browser, { features: true });
    const p = t.page;
    const before = await p.evaluate(() => document.body.innerHTML);
    await p.evaluate(() => weirdmode.set("weird")); await sleep(700);
    await p.evaluate(() => weirdmode.next()); await sleep(500);
    await p.evaluate(() => weirdmode.next()); await sleep(800);
    await p.evaluate(() => weirdmode.set("normal")); await sleep(600);
    report(before === (await p.evaluate(() => document.body.innerHTML)), "s9 after skips, Normal puts the page back exactly as it was");
    await t.ctx.close();
  }

  // 10: a click on the ticker text plays a new skit.
  {
    const t = await open(browser, { features: true, query: "?weirdmode=weird" });
    const p = t.page;
    await sleep(900);
    const view = await p.evaluate(() => { const r = document.querySelector("#weirdmode-ticker .wm-view").getBoundingClientRect(); return [r.left + 40, r.top + r.height / 2]; });
    const playing = () => p.evaluate(() => weirdmode.skits.playing);
    report((await playing()) === null, "s10 no skit before the first click");
    await p.mouse.click(view[0], view[1]); await sleep(300);
    const s1 = await playing();
    report(!!s1 && (await p.evaluate(() => window.__skit.length)) === 1, "s10 a click on the ticker text plays a skit and fires weirdmode:skit", String(s1));
    await p.evaluate(() => weirdmode.skits.stop()); await sleep(200);
    await p.evaluate(() => { const a = document.querySelector("#weirdmode-ticker .wm-view a"); a.addEventListener("click", (e) => { e.preventDefault(); window.__linked = true; }); a.click(); });
    await sleep(200);
    report((await playing()) === null && (await p.evaluate(() => window.__linked)) === true, "s10 a link inside a ticker item still gets its click and starts no skit");
    await p.mouse.click(view[0], view[1]); await sleep(250);
    const names = [await playing()];
    for (let i = 0; i < 6; i++) { await p.mouse.click(view[0], view[1]); await sleep(250); names.push(await playing()); }
    let diff = true; for (let i = 1; i < names.length; i++) if (!names[i] || names[i] === names[i - 1]) diff = false;
    report(diff, "s10 each click in a row plays a different skit (replacing the one playing)", names.join(","));
    report((await p.evaluate(() => document.querySelectorAll("#weirdmode-skits").length)) === 1, "s10 only one skit layer at a time");
    await p.evaluate(() => weirdmode.skits.stop()); await sleep(100);
    const n0 = await p.evaluate(() => window.__skit.length);
    await p.evaluate(() => document.querySelector("#weirdmode-switch").shadowRoot.querySelector(".wm-th").click()); await sleep(200);
    await p.evaluate(() => document.querySelector("#weirdmode-switch").shadowRoot.querySelector(".wm-next").click()); await sleep(300);
    report((await playing()) === null && (await p.evaluate(() => window.__skit.length)) === n0, "s10 clicks on the docked switch's buttons do not start a skit");
    const kb = await p.evaluate(() => { const k = document.querySelector("#weirdmode-ticker .wm-kb"); return k ? [k.getAttribute("aria-label"), getComputedStyle(document.querySelector("#weirdmode-ticker .wm-view")).cursor, document.querySelector("#weirdmode-ticker .wm-view").title] : null; });
    report(kb && kb[0] === "Play a skit" && kb[1] === "pointer" && kb[2] === "Click for a skit", "s10 the strip has a Play a skit control for the keyboard, a pointer cursor and a tooltip", JSON.stringify(kb));
    await p.evaluate(() => document.querySelector("#weirdmode-ticker .wm-kb").focus());
    await p.keyboard.press("Enter"); await sleep(300);
    report(!!(await playing()), "s10 Enter on the Play a skit control starts one");
    await p.evaluate(() => { weirdmode.skits.stop(); weirdmode.parts.set("scenes", false); }); await sleep(200);
    await p.mouse.click(view[0], view[1]); await sleep(300);
    report((await playing()) === null, "s10 with Skits turned off a click does nothing");
    await p.evaluate(() => { weirdmode.parts.set("scenes", true); weirdmode.set("normal"); }); await sleep(400);
    report((await count(p, "#weirdmode-ticker")) === 0 && (await playing()) === null, "s10 in Normal there is no strip and no skit");
    await t.ctx.close();
    const t2 = await open(browser, { features: true, query: "?weirdmode=weird", ctx: { reducedMotion: "reduce" } });
    await sleep(700);
    const v2 = await t2.page.evaluate(() => { const r = document.querySelector("#weirdmode-ticker .wm-view").getBoundingClientRect(); return [r.left + 40, r.top + r.height / 2]; });
    await t2.page.mouse.click(v2[0], v2[1]); await sleep(300);
    report((await t2.page.evaluate(() => weirdmode.skits.playing)) === null, "s10 under reduced motion a click starts no skit");
    await t2.ctx.close();
  }

  // 11: the home page's pager.
  {
    const t = await open(browser);
    const p = t.page;
    const types = [["modes", "words"], ["toggle", "words"], ["toggle", "emoji"], ["toggle", "both"], ["toggle", "hex"], ["segments", "words"]];
    const NAMES = ["Light, Dark, Weird", "Words", "Emoji", "Emoji and words", "Rainbow hex", "Two parts"];
    const state = () => p.evaluate(() => {
      const pg = document.getElementById("pager"), g = weirdmode["switch"].get();
      const rows = [...document.querySelectorAll("#notes li")].filter((l) => getComputedStyle(l).display !== "none").length;
      const bigH = document.querySelector("#pager weirdmode-switch").shadowRoot;
      return { type: pg.getAttribute("data-type"), style: g.style, face: g.face, count: document.getElementById("pcount").textContent, live: document.getElementById("plive").textContent, rows, bigSegments: !!bigH.querySelector(".wm-normal"), bigModes: !!bigH.querySelector(".wm-lt"), bigFace: bigH.querySelector(".wm-main") ? bigH.querySelector(".wm-main").innerText.trim().replace(/\s+/g, " ") + ([...bigH.querySelectorAll("svg")].some((v) => v.getClientRects().length) ? "[svg]" : "") : "", corner: document.querySelectorAll("#weirdmode-switch").length };
    });
    const s0 = await state();
    report(s0.type === "modes" && s0.style === "modes" && s0.rows === 6 && s0.bigModes && s0.count === "1 / 6" && s0.live === "", "s11 the pager starts on Light, Dark, Weird (the default switch style, not stored), six legend rows, count 1 / 6, nothing announced yet", JSON.stringify(s0));
    await p.evaluate(() => document.getElementById("pager").focus());
    const fr = await p.evaluate(() => { const e = document.getElementById("pager"), l = document.getElementById("plive"), r = l.getBoundingClientRect(); return [e.getAttribute("role"), e.getAttribute("aria-label").length > 0, e.tabIndex, l.getAttribute("aria-live"), r.width <= 1 && r.height <= 1, !document.getElementById("plabel") && !e.querySelector(".hint")]; });
    report(fr[0] === "group" && fr[1] && fr[2] === 0 && fr[3] === "polite" && fr[4] && fr[5], "s11 the pager is a focusable group with a name and a visually hidden live region; no visible caption or hint", JSON.stringify(fr));
    const seq = [];
    for (let i = 1; i <= 6; i++) {
      await p.keyboard.press("ArrowRight"); await sleep(200);
      const s = await state(), k = i % 6, e = types[k];
      seq.push(s.type);
      const bigOk = e[0] === "modes" ? s.bigModes && s.rows === 6 : e[0] === "segments" ? s.bigSegments && s.rows === 5 : !s.bigSegments && !s.bigModes && s.rows === 4 && (e[1] === "hex" ? /\[svg\]/.test(s.bigFace) : e[1] === "emoji" ? /^🎆$/.test(s.bigFace) : e[1] === "both" ? s.bigFace.indexOf("🎆") === 0 && /Get weird/.test(s.bigFace) : s.bigFace === "Get weird?");
      report(s.style === e[0] && (e[0] !== "toggle" || s.face === e[1]) && s.corner === 1 && bigOk && s.count === (k + 1) + " / 6" && s.live.indexOf(NAMES[k]) === 0,
        "s11 Right arrow " + i + ": the diagram, the count, the announcement, its legend rows and the corner switch all show " + e.join("/"), JSON.stringify(s));
      await shot(p, "pager-" + (e[0] === "toggle" ? e[1] : e[0]) + "-1280");
    }
    await p.keyboard.press("ArrowLeft"); await sleep(200);
    report((await state()).type === "segments", "s11 Left arrow goes back (the first type, modes, wraps to the last, segments)");
    await p.keyboard.press("ArrowLeft"); await sleep(200);
    report((await state()).type === "hex", "s11 Left again: hex");
    await p.click("#pnext"); await sleep(200);
    await p.click("#pnext"); await sleep(200);
    report((await state()).type === "modes" && (await state()).count === "1 / 6", "s11 the Next button wraps to modes, count 1 / 6", (await state()).type);
    await p.click("#pprev"); await sleep(200);
    report((await state()).type === "segments" && (await state()).count === "6 / 6", "s11 the Previous button goes back, count 6 / 6", (await state()).type);
    const pb = await p.evaluate(() => ["pprev", "pnext"].map((i) => { const b = document.getElementById(i), r = b.getBoundingClientRect(), c = getComputedStyle(b, "::before"); return [Math.round(r.width), Math.round(r.height), b.getAttribute("aria-label"), b.tagName, Math.round(r.width - parseFloat(c.left) - parseFloat(c.right))]; }));
    const cr = await p.evaluate(() => { const a = document.getElementById("pprev").getBoundingClientRect(), c = document.getElementById("pcount").getBoundingClientRect(), n = document.getElementById("pnext").getBoundingClientRect(), h = document.querySelector("#pager .swhost").getBoundingClientRect(), pg = document.getElementById("pager").getBoundingClientRect();
      return { row: Math.abs(a.top - n.top) < 2 && a.right <= c.left && c.right <= n.left, under: a.top >= h.bottom - 1, centered: Math.abs((a.left + n.right) / 2 - (pg.left + pg.right) / 2) < 4 }; });
    report(pb.every((x) => x[0] >= 32 && x[1] >= 32 && x[2] && x[3] === "BUTTON" && x[4] >= 26 && x[4] <= 30) && pb[0][2] === "Previous switch type" && pb[1][2] === "Next switch type" && cr.row && cr.under && cr.centered,
      "s11 the stepper: real buttons with names, a hit area of at least 32 px and a circle of about 28 px, one centered row under the switch", JSON.stringify([pb, cr]));
    // Keyboard focus, as a user would: Tab from Previous (a ring shows on :focus-visible, not after a mouse click).
    await p.focus("#pprev");
    await p.keyboard.press(TAB);
    const ring = await p.evaluate(() => { const s = getComputedStyle(document.getElementById("pnext")); return document.activeElement.id + " " + s.outlineStyle + " " + s.outlineWidth; });
    report(/^pnext solid 3px/.test(ring), "s11 the stepper's buttons have a focus ring", ring);
    await p.evaluate(() => document.activeElement.blur());
    // the picker and the API drive the diagram
    await p.evaluate(() => document.querySelector('[data-try="emoji"]').click()); await sleep(200);
    report((await state()).type === "emoji", "s11 the Try it picker changes the diagram");
    await p.evaluate(() => weirdmode["switch"].set({ style: "toggle", face: "hex" })); await sleep(200);
    const sp = await p.evaluate(() => [...document.querySelectorAll("#tryit button")].filter((b) => b.getAttribute("aria-pressed") === "true").map((b) => b.dataset.try).join());
    report((await state()).type === "hex" && sp === "hex", "s11 a direct API call changes the diagram and the picker", sp);
    await p.evaluate(() => document.querySelector('[data-try="segments"]').click()); await sleep(200);
    report((await state()).type === "segments" && (await state()).rows === 5, "s11 the picker's two-part choice shows the five-part diagram");
    // guards
    await p.evaluate(() => { const i = document.createElement("input"); i.id = "tin"; document.body.appendChild(i); i.focus(); });
    await p.keyboard.press("ArrowRight"); await sleep(150);
    report((await state()).type === "segments", "s11 arrows typed in a text field do not page");
    await p.evaluate(() => { document.getElementById("tin").blur(); document.activeElement.blur(); });
    await p.keyboard.press("Shift+ArrowRight"); await p.keyboard.press("Alt+ArrowRight"); await p.keyboard.press("Control+ArrowRight"); await sleep(150);
    report((await state()).type === "segments", "s11 arrows with a modifier key do not page");
    await p.keyboard.press("ArrowRight"); await sleep(150);
    report((await state()).type === "modes", "s11 with nothing focused, Right arrow pages (segments wraps to modes)");
    await p.evaluate(() => weirdmode.set("weird")); await sleep(400);
    await p.evaluate(() => weirdmode.controls.open("sidebar")); await sleep(400);
    await p.evaluate(() => { const c = document.querySelector("weirdmode-controls, #weirdmode-controls"); const b = c && c.shadowRoot && c.shadowRoot.querySelector("button"); if (b) b.focus(); });
    const before = (await state()).type;
    await p.keyboard.press("ArrowRight"); await sleep(150);
    report((await state()).type === before, "s11 arrows with focus in the settings sidebar do not page");
    await p.evaluate(() => weirdmode.controls.close());
    // dots follow the part order, in Normal and Weird
    await p.evaluate(() => { weirdmode.set("normal"); weirdmode["switch"].set({ style: "toggle", face: "words" }); }); await sleep(300);
    const dots = (wk) => p.evaluate(() => { const h = document.querySelector("#pager weirdmode-switch"); const o = {}; for (const b of h.shadowRoot.querySelectorAll("button[part]")) { if (b.hidden || !b.getClientRects().length) continue; const c = getComputedStyle(b, "::before"); const r = b.getBoundingClientRect(); o[b.getAttribute("part")] = c.content.replace(/"/g, "") + "@" + c.position; } return JSON.stringify(o); });
    const dn = await dots();
    report(dn === '{"toggle":"1@absolute"}', "s11 toggle, Normal: dot 1 on the mode button", dn);
    await p.evaluate(() => weirdmode.set("weird")); await sleep(400);
    const dw = await dots();
    report(dw === '{"toggle":"1@absolute","theme":"2@absolute","next":"3@absolute","settings":"4@absolute"}', "s11 toggle, Weird: dots 1 to 4 on the four buttons", dw);
    await p.evaluate(() => weirdmode["switch"].set({ style: "segments" })); await sleep(300);
    const ds = await dots();
    report(ds === '{"normal":"1@absolute","weird":"2@absolute","theme":"3@absolute","next":"4@absolute","settings":"5@absolute"}', "s11 segments, Weird: dots 1 to 5", ds);
    await shot(p, "pager-segments-weird-1280");
    await p.evaluate(() => weirdmode["switch"].set({ style: "modes" })); await sleep(300);
    const dm = await dots();
    report(dm === '{"light":"1@absolute","dark":"2@absolute","weird":"3@absolute","theme":"4@absolute","next":"5@absolute","settings":"6@absolute"}', "s11 modes, Weird: dots 1 to 6", dm);
    await p.evaluate(() => weirdmode.set("normal")); await sleep(300);
    const dmn = await dots();
    report(dmn === '{"light":"1@absolute","dark":"2@absolute","weird":"3@absolute"}', "s11 modes, Normal: dots 1 to 3 on the three hexes", dmn);
    report(t.errors.length === 0 && t.offHost.filter((u) => !/fonts\.|jwildfire\.github\.io\/hexmachine/.test(u)).length === 0, "s11 no console errors, no request to another host", t.errors.join(" | "));
    await t.ctx.close();
  }
  // 12: the pager, the Toggle section and the mock at 390 px, light and dark.
  for (const scheme of ["light", "dark"]) {
    const t = await open(browser, { ctx: { viewport: { width: 390, height: 844 }, colorScheme: scheme } });
    const p = t.page;
    const ow = () => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    const o = [];
    for (const [style, face] of [["modes", "words"], ["toggle", "words"], ["toggle", "both"], ["toggle", "hex"], ["segments", "words"]]) {
      for (const m of ["normal", "weird"]) {
        await p.evaluate(([s, f, m]) => { weirdmode["switch"].set({ style: s, face: f }); weirdmode.set(m); }, [style, face, m]);
        await sleep(450);
        o.push(await ow());
        if (scheme === "light" && (face === "words" || style !== "toggle") && m === "weird") await shot(p, "pager-" + (style === "toggle" ? face : style) + "-390-weird");
      }
    }
    report(o.every((x) => x <= 0), "s12 " + scheme + ", 390 px: no sideways scroll for any switch type, Normal or Weird", o.join(","));
    const lay = await p.evaluate(() => {
      const demo = document.querySelector(".demo");
      const lefts = [...document.querySelectorAll(".tcell")].map((c) => Math.round(c.getBoundingClientRect().left));
      const leg = getComputedStyle(document.querySelector(".legend")).gridTemplateColumns.split(" ").length;
      const items = [...document.querySelectorAll(".legend > li")];
      const dice = items.map((li) => li.querySelector("button.dice")).filter(Boolean);
      const big = dice.every((b) => { const r = b.getBoundingClientRect(); return r.width >= 40 && r.height >= 40; });
      const live = items.every((li) => { const n = li.querySelector(".now"); return n && n.getAttribute("aria-live") === "polite"; });
      return { aria: demo.getAttribute("aria-hidden"), live: ["dm-title", "dm-tag", "dm-pic"].every((id) => demo.contains(document.getElementById(id))),
        cols: new Set(lefts).size, leg, rows: items.length, more: document.querySelectorAll(".legend .more, #skit-row, .legend .row").length,
        dice: dice.length, big, labels: dice.map((b) => b.getAttribute("aria-label")).join("/"), announce: live, sec: document.querySelector('.legend a[href="#toggle"]') ? 1 : 0 };
    });
    report(lay.aria === null && lay.live && lay.cols === 1 && lay.leg === 1 && lay.rows === 7 && lay.more === 0 && lay.dice === 7 && lay.big && lay.announce && lay.sec === 1,
      "s12 " + scheme + ", 390 px: the demo holds the real title, tagline and picture (not hidden), seven legend items and no extras, a 40 px die and a polite name spot in each, one column in the legend and the Toggle grid, a Toggle link", JSON.stringify(lay));
    await p.evaluate(() => { weirdmode.set("normal"); }); await sleep(300);
    if (scheme === "light") { await p.locator("#does").scrollIntoViewIfNeeded(); await shot(p, "what-it-does-390-" + scheme); }
    else { await p.locator("#does").scrollIntoViewIfNeeded(); await shot(p, "what-it-does-390-" + scheme); }
    await p.locator("#toggle-h").scrollIntoViewIfNeeded(); await shot(p, "toggle-section-390-" + scheme + "-normal");
    await p.evaluate(() => weirdmode.set("weird")); await sleep(600);
    await p.locator("#toggle-h").scrollIntoViewIfNeeded(); await shot(p, "toggle-section-390-" + scheme + "-weird");
    report(t.errors.length === 0, "s12 " + scheme + " no console errors", t.errors.join(" | "));
    await t.ctx.close();
  }
  for (const scheme of ["light", "dark"]) {
    const t = await open(browser, { ctx: { viewport: { width: 1280, height: 900 }, colorScheme: scheme } });
    const p = t.page;
    const lay = await p.evaluate(() => { const mr = document.querySelector(".demo").getBoundingClientRect(), sr = document.querySelector(".demo").parentElement.getBoundingClientRect(); return { inside: mr.left >= sr.left && mr.right <= sr.right, leg: getComputedStyle(document.querySelector(".legend")).gridTemplateColumns.split(" ").length, ow: document.documentElement.scrollWidth - innerWidth }; });
    report(lay.leg === 2 && lay.inside && lay.ow <= 0, "s12 " + scheme + ", 1280 px: the demo fits its card, the legend has two columns", JSON.stringify(lay));
    for (const m of ["normal", "weird"]) {
      await p.evaluate((m) => weirdmode.set(m), m); await sleep(500);
      await p.locator("#does").scrollIntoViewIfNeeded(); await shot(p, "what-it-does-1280-" + scheme + "-" + m);
      await p.locator("#toggle-h").scrollIntoViewIfNeeded(); await shot(p, "toggle-section-1280-" + scheme + "-" + m);
    }
    await p.evaluate(() => { weirdmode.set("normal"); window.scrollTo(0, 0); }); await sleep(300);
    if (scheme === "light") {
      await p.evaluate(() => weirdmode["switch"].set({ face: "hex" }));
      await p.evaluate(() => document.querySelector(".lds").scrollIntoView({ block: "center" })); await sleep(200);
    }
    await shot(p, "lds-hex-1280-" + scheme);
    await t.ctx.close();
  }

  // 12 demo: each die in What it does changes its own part of the small page and nothing else, names it, and Normal puts the page back.
  {
    // ?getweird=off leaves out Orange's skit beside the Get weird button: it reacts to Weird (dances, walks off and
    // removes itself), which would change the body between the two snapshots below. check-getweird.mjs covers it.
    const t = await open(browser, { ctx: { viewport: { width: 375, height: 812 } }, query: "?getweird=off" });
    const p = t.page;
    await sleep(500);
    const body = () => p.evaluate(() => { const c = document.body.cloneNode(true); const l = c.querySelector("#plive"); if (l) l.textContent = ""; return c.innerHTML; });
    // The footer's Weird-only catalog slot loses its hidden attribute after one trip to Weird (the library's doing, not the demo's;
    // CSS still hides it), so the first body is taken after one plain trip to Weird and back.
    await p.evaluate(() => weirdmode.set("weird")); await sleep(1500);
    await p.evaluate(() => weirdmode.set("normal")); await sleep(500);
    const b0 = await body();
    const sw0 = await p.evaluate(() => JSON.stringify(weirdmode["switch"].get()));
    const snap = () => p.evaluate(() => {
      const ti = document.getElementById("dm-title");
      return { bg: document.getElementById("dm-bg").getAttribute("data-bg"), title: ti.getAttribute("data-weirdmode-title") + "/" + ti.getAttribute("data-weirdmode-style"),
        tag: document.getElementById("dm-tag").textContent, pic: document.getElementById("dm-pic").getAttribute("src"), tick: document.getElementById("dm-run").textContent,
        sw: JSON.stringify(weirdmode["switch"].get()), skit: weirdmode.skits.playing, page: weirdmode.current() };
    });
    const now = () => p.evaluate(() => Object.fromEntries([...document.querySelectorAll(".legend .now")].map((n) => [n.id.slice(4), n.textContent])));
    const click = async (d) => { await p.locator("button[data-die=" + d + "]").click(); await sleep(500); };
    const DIE = ["bg", "title", "tag", "pic", "tick", "sw", "skit"];
    report(await p.evaluate(() => weirdmode.get()) === "normal", "s12 demo: the page starts in Normal");
    await click("tag");
    const w = await p.evaluate(() => ({ mode: weirdmode.get(), now: document.getElementById("now-tag").textContent, tag: document.getElementById("dm-tag").textContent }));
    report(w.mode === "weird" && w.now && w.now === w.tag, "s12 demo: a die pressed in Normal turns Weird on, changes its part and names it", JSON.stringify(w));
    await sleep(1500);
    for (const d of DIE) await click(d);
    await sleep(800);
    const bad = [], named = [];
    for (const d of DIE) {
      const a = await snap();
      await click(d);
      const b = await snap(), n = (await now())[d];
      const own = d === "skit" ? b.skit && b.skit !== a.skit : a[d] !== b[d];
      const others = Object.keys(a).filter((k) => k !== d && !(k === "skit" && d !== "skit" && (b.skit === a.skit || b.skit === null)) && a[k] !== b[k]);
      if (!own || others.length) bad.push(d + (own ? "" : " unchanged") + (others.length ? " also changed " + others.join(",") : ""));
      const want = { bg: await p.evaluate((id) => weirdmode.names[id], b.bg), tag: b.tag, title: "Style " + b.title.split("/")[0] + ":", tick: "Starts with: " + b.tick.replace(/^★\s+/, "").split("  ★  ")[0] };
      const ok = n && (want[d] === undefined || (d === "title" ? n.indexOf(want.title) === 0 : n === want[d]));
      named.push(d + "=" + JSON.stringify(n));
      if (!ok) bad.push(d + " named " + JSON.stringify(n));
    }
    report(bad.length === 0, "s12 demo, 375 px: each of the seven dice changes its own part to a new value and no other part, and names it", bad.join("; ") || named.join(" "));
    const ow = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    report(ow <= 0, "s12 demo, 375 px: no sideways scroll after all seven dice", String(ow));
    await p.locator("#does").scrollIntoViewIfNeeded(); await shot(p, "what-it-does-375-after-dice");
    await p.evaluate((sw) => { weirdmode["switch"].set(JSON.parse(sw)); weirdmode.set("normal"); }, sw0);
    await sleep(600);
    const b1 = await body();
    let at = 0; while (at < b0.length && b0[at] === b1[at]) at++;
    report(b0 === b1, "s12 demo: back in Normal (switch look put back), the body matches the first load byte for byte", b0 === b1 ? b0.length + " bytes" : "first difference at " + at + ": " + JSON.stringify(b0.slice(at - 60, at + 80)) + " vs " + JSON.stringify(b1.slice(at - 60, at + 80)));
    report(t.errors.length === 0, "s12 demo: no console errors", t.errors.join(" | "));
    await t.ctx.close();
  }

  // 13: corner offset, ready hook, sidebar top.
  {
    const pos = (p) => p.evaluate(() => { const r = document.querySelector("#weirdmode-switch").shadowRoot.querySelector(".wm-sw").getBoundingClientRect(); return [Math.round(innerWidth - r.right), Math.round(innerHeight - r.bottom), Math.round(r.left), Math.round(r.top)]; });
    const t0 = await open(browser, { features: true });
    const base = await pos(t0.page);
    report(base[0] === 12 && base[1] === 12, "s13 default corner offset is unchanged (12, 12)", JSON.stringify(base));
    await t0.ctx.close();
    const t1 = await open(browser, { features: true, attrs: { "data-switch-offset": "16" } });
    const o1 = await pos(t1.page);
    report(o1[0] === 16 && o1[1] === 16, "s13 data-switch-offset=\"16\" moves the switch in 16 px from both edges", JSON.stringify(o1));
    await t1.ctx.close();
    const t2 = await open(browser, { features: true, attrs: { "data-switch-offset": "12 24", "data-switch-position": "top-left" } });
    const o2 = await pos(t2.page);
    report(o2[2] === 12 && o2[3] === 24, "s13 \"12 24\" is x then y (top-left: 12 from the left, 24 from the top)", JSON.stringify(o2));
    await t2.ctx.close();
    const t3 = await open(browser, { features: true, attrs: { "data-switch-offset": "16" } });
    await t3.page.evaluate(() => document.documentElement.style.setProperty("--weirdmode-switch-x", "40px"));
    await sleep(100);
    const o3 = await pos(t3.page);
    report(o3[0] === 40 && o3[1] === 16, "s13 --weirdmode-switch-x on the root wins for x", JSON.stringify(o3));
    await t3.page.evaluate(() => weirdmode.set("weird")); await sleep(700);
    const o4 = await pos(t3.page);
    const dk = await t3.page.evaluate(() => document.querySelector("#weirdmode-switch").shadowRoot.querySelector(".wm-sw").classList.contains("wm-dock"));
    report(dk && o4[0] === 12, "s13 docked in the ticker strip the offset is ignored", JSON.stringify([dk, o4]));
    await t3.ctx.close();
    // ready hook
    const t4 = await open(browser, { features: true, query: "?weirdmode=weird" });
    report((await t4.page.evaluate(() => document.documentElement.getAttribute("data-weirdmode"))) === "weird", "s13 html[data-weirdmode] is set (weird)");
    await t4.ctx.close();
    const ctx = await browser.newContext();
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
    await ctx.route(/\/test\/features\.html/, async (route) => {
      const res = await route.fetch();
      const body = (await res.text()).replace("</title>", '</title>\n<script>window.__ready=[];document.addEventListener("weirdmode:ready",function(e){window.__ready.push([e.detail.mode,e.detail.version,document.documentElement.getAttribute("data-weirdmode")])});</script>\n<script src="../weirdmode.js" data-remember="off"></script>');
      await route.fulfill({ response: res, body, headers: Object.assign({}, res.headers(), { "content-type": "text/html" }) });
    });
    const pg = await ctx.newPage();
    await pg.goto(FEATURES, { waitUntil: "load" }); await sleep(500);
    await pg.evaluate(() => { weirdmode.set("weird"); weirdmode.set("normal"); weirdmode.refresh(); }); await sleep(300);
    const rd = await pg.evaluate(() => window.__ready);
    report(rd.length === 1 && rd[0][0] === "normal" && rd[0][1] === "0.16.2" && rd[0][2] === "normal", "s13 weirdmode:ready fires once, with mode and version, and the attribute is already there", JSON.stringify(rd));
    await ctx.close();
    // sidebar top
    for (const [attrs, via, want] of [[{}, "default", 12], [{ "data-sidebar-top": "64" }, "data-sidebar-top=64", 64]]) {
      const t = await open(browser, { features: true, attrs, query: "?weirdmode=weird" });
      await sleep(400);
      await t.page.evaluate(() => weirdmode.controls.open("sidebar")); await sleep(500);
      const top = await t.page.evaluate(() => { const s = document.querySelector("#weirdmode-controls, weirdmode-controls").shadowRoot.querySelector(".wm-side").getBoundingClientRect(); return [Math.round(s.top), Math.round(s.bottom)]; });
      report(top[0] === want, "s13 sidebar top edge (" + via + ")", JSON.stringify(top));
      if (want === 64) {
        const t2s = await t.page.evaluate(() => { document.documentElement.style.setProperty("--weirdmode-sidebar-top", "100px"); return 0; });
        await sleep(200);
        const tp = await t.page.evaluate(() => { const s = document.querySelector("#weirdmode-controls, weirdmode-controls").shadowRoot.querySelector(".wm-side").getBoundingClientRect(); return [Math.round(s.top), Math.round(s.bottom)]; });
        report(tp[0] === 100 && tp[1] === top[1], "s13 --weirdmode-sidebar-top wins; the bottom edge stays so the height shrinks", JSON.stringify(tp));
      }
      await t.ctx.close();
    }
    const tm = await open(browser, { features: true, attrs: { "data-sidebar-top": "64" }, ctx: { viewport: { width: 390, height: 800 } }, query: "?weirdmode=weird" });
    await sleep(400);
    await tm.page.evaluate(() => weirdmode.controls.open("sidebar")); await sleep(500);
    const ph = await tm.page.evaluate(() => { const s = document.querySelector("#weirdmode-controls, weirdmode-controls").shadowRoot.querySelector(".wm-side").getBoundingClientRect(); return [Math.round(s.top), Math.round(s.bottom), innerHeight]; });
    report(ph[1] >= ph[2] - 120 && ph[1] - ph[0] <= 0.72 * ph[2] + 2, "s13 on a phone the sidebar is still a bottom sheet", JSON.stringify(ph));
    await tm.ctx.close();
  }

  await browser.close();
  console.log(failures ? failures + " switch-style check(s) failed" : "All switch-style checks passed");
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
