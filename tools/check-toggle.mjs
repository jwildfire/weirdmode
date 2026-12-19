// Browser checks for the home page's big standard switch and the theme button (weirdmode 0.16.2).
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
  // Since 0.15.0 the home page gets the Light, Dark, Weird switch by default (checked in check-modes.mjs). These
  // checks are about the two-part switch (t1 to t7), so the page is served with data-switch-style="segments";
  // opts.toggle keeps the page's own.
  if (!opts.toggle) await ctx.route(/\/index\.html(\?|#|$)/, async (r) => {
    const res = await r.fetch();
    const body = (await res.text()).replace(' data-switch-style="modes"', "").replace('<script src="weirdmode.js', '<script data-switch-style="segments" src="weirdmode.js');
    await r.fulfill({ response: res, body, headers: Object.assign({}, res.headers(), { "content-type": "text/html" }) });
  });
  const page = await ctx.newPage();
  t.page = page;
  page.on("request", (r) => t.requests.push(r.url()));
  page.on("console", (m) => { if (m.type() === "error" && !netLine(m.text())) t.errors.push(m.text()); });
  page.on("pageerror", (e) => t.errors.push(String(e)));
  await page.goto(HOME, { waitUntil: "load" });
  await page.waitForFunction(() => window.weirdmode && window.weirdmode.set);
  await sleep(200);
  return t;
}

// Every copy of the switch, read from its shadow root: the one inside the home page header and the corner one.
const read = (p) => p.evaluate(() => {
  const one = (sel) => {
    const h = document.querySelector(sel);
    if (!h || !h.shadowRoot) return null;
    const q = (c) => h.shadowRoot.querySelector(c);
    const th = q(".wm-th"), vis = (e) => !e.hidden && e.getClientRects().length > 0;
    return { normal: q(".wm-normal").getAttribute("aria-pressed"), weird: q(".wm-weird").getAttribute("aria-pressed"),
      thVisible: vis(th), thLabel: th.getAttribute("aria-label"), thTitle: th.title, thSrc: (th.querySelector("img") || {}).src || "",
      thEmoji: (th.querySelector(".wm-e") || {}).textContent || "" };
  };
  return { mode: weirdmode.get(), pack: weirdmode.pack(), big: one(".swhost weirdmode-switch"), corner: one("body > weirdmode-switch, html > weirdmode-switch, #weirdmode-switch") };
});
const inl = (p, c) => p.locator(".swhost " + c);
const file = (u) => (u || "").replace(/^.*\//, "");
const sleep2 = sleep;

(async () => {
  const browser = await chromium.launch(launchOptions());

  // 1: the big switch in Normal.
  {
    const t = await open(browser);
    const p = t.page;
    const info = await p.evaluate(() => {
      const h = document.querySelector(".swhost weirdmode-switch"), r = h.shadowRoot;
      const bs = [...r.querySelectorAll("button")].filter((b) => !b.hidden && b.getClientRects().length);
      const n = r.querySelector(".wm-normal"), ni = n.querySelector("img");
      return { visible: bs.map((b) => b.textContent.trim() || b.getAttribute("aria-label")), sizes: bs.map((b) => { const q = b.getBoundingClientRect(); return [Math.round(q.width), Math.round(q.height)]; }),
        big: r.querySelector(".wm-sw").classList.contains("wm-big"), normalSrc: ni ? ni.getAttribute("src") : null, normalAlt: ni ? ni.getAttribute("alt") : null,
        tri: !!document.querySelector("#tri"), notes: [...document.querySelectorAll(".notes li")].filter((l) => getComputedStyle(l).display !== "none").map((l) => l.querySelector("b").textContent.trim()) };
    });
    report(info.big && info.visible.join("|") === "Normal|Weird", "t1 Normal: the big switch shows only Normal and Weird; the theme, next and settings buttons are hidden", info.visible.join("|"));
    report(info.sizes.every(([w, h]) => w >= 44 && h >= 44), "t1 every visible part is at least 44 x 44 px", JSON.stringify(info.sizes));
    report(info.normalSrc === "demo/rainbow-hex.png" && info.normalAlt === "", "t1 data-icon-normal puts the rainbow hex (alt empty) before the word Normal", info.normalSrc);
    report(!info.tri, "t1 the three round picture buttons (#tri) are gone");
    report(info.notes.join("|") === "Normal|Weird|Theme picture|Skip|Settings", "t1 the numbered notes list all five parts", info.notes.join("|"));
    const marks = await p.evaluate(() => {
      const h = document.querySelector(".swhost weirdmode-switch"), res = {};
      for (const [part, n] of [["normal", "1"], ["weird", "2"], ["theme", "3"], ["next", "4"], ["settings", "5"]]) {
        const b = h.shadowRoot.querySelector('[part="' + part + '"]'), c = getComputedStyle(b, "::before");
        res[part] = b.hidden ? "hidden" : c.content.replace(/"/g, "") === n && c.position === "absolute" ? "ok" : c.content;
      }
      return res;
    });
    report(marks.normal === "ok" && marks.weird === "ok" && marks.theme === "hidden" && marks.settings === "hidden" && marks.next === "hidden",
      "t1 numbers 1 and 2 mark the visible parts; 3, 4 and 5 wait for Weird", JSON.stringify(marks));
    const gray = async () => p.evaluate(() => [...document.querySelectorAll("ol.notes li")].filter((l) => getComputedStyle(l).display !== "none").map((l) => getComputedStyle(l).opacity).join());
    const g0 = await gray();
    report(g0 === "1,1,0.45,0.45,0.45", "t1 how-to rows 3, 4 and 5 are grayed in Normal", g0);
    const s = await read(p);
    report(s.mode === "normal" && s.big.normal === "true" && s.big.weird === "false" && !s.big.thVisible, "t1 at load: Normal pressed, theme button hidden", JSON.stringify(s.big));
    const opts = await p.evaluate(() => [...document.querySelectorAll(".bigrow .opt")].map((b) => b.textContent.trim()));
    report(opts.length === 0, "t1 no extra option buttons beside the switch", opts.join("|"));
    await inl(p, ".wm-weird").focus();
    const fo = await p.evaluate(() => { const c = getComputedStyle(document.querySelector(".swhost weirdmode-switch").shadowRoot.activeElement); return c.outlineStyle + " " + c.outlineWidth; });
    report(/solid 2px/.test(fo), "t1 a focused part shows an outline", fo);
    await t.ctx.close();
  }

  // 2: the theme button: shown in Weird, steps All -> Holiday -> All, label and picture follow, focus stays.
  {
    const t = await open(browser);
    const p = t.page;
    await p.evaluate(() => { window.__ev = []; document.addEventListener("weirdmode:pack", (e) => window.__ev.push(e.detail.pack)); });
    await inl(p, ".wm-weird").click();
    await sleep(300);
    let s = await read(p);
    report(s.mode === "weird" && s.big.thVisible && s.corner && s.corner.thVisible, "t2 Weird: the theme button shows in the big switch and in the corner", JSON.stringify([s.big.thVisible, s.corner && s.corner.thVisible]));
    report(s.big.thLabel === "Theme: All. Change theme" && s.big.thTitle === s.big.thLabel && file(s.big.thSrc) === "icon-orange.png",
      "t2 All: label \"Theme: All. Change theme\", title the same, picture is the data-icon-all one", s.big.thLabel + " / " + file(s.big.thSrc));
    const kind = await p.evaluate(() => { const b = document.querySelector(".swhost weirdmode-switch").shadowRoot.querySelector(".wm-th"); return b.tagName + " " + (b.querySelector("img") || {}).alt; });
    report(kind === "BUTTON ", "t2 the theme button is a real button with an empty-alt picture", kind);
    // Safari does not focus a button on a mouse click, so there WebKit reaches it by keyboard (focus, then Enter).
    if (ENGINE === "webkit") { await inl(p, ".wm-th").focus(); await p.keyboard.press("Enter"); } else await inl(p, ".wm-th").click();
    await sleep(300);
    s = await read(p);
    const focus = await p.evaluate(() => document.querySelector(".swhost weirdmode-switch").shadowRoot.activeElement && document.querySelector(".swhost weirdmode-switch").shadowRoot.activeElement.className);
    report(s.pack === "holiday" && s.mode === "weird" && s.big.thLabel === "Theme: Holiday. Change theme" && file(s.big.thSrc) === "icon-tree.png",
      "t2 one click steps All to Holiday: pack, label and the tree picture", JSON.stringify([s.pack, s.big.thLabel, file(s.big.thSrc)]));
    report(focus === "wm-th", "t2 focus stays on the theme button after a click", focus);
    report(s.corner.thLabel === "Theme: Holiday. Change theme" && file(s.corner.thSrc) === "icon-tree.png", "t2 the corner switch follows", s.corner.thLabel);
    await inl(p, ".wm-th").click();
    await sleep(300);
    s = await read(p);
    report(s.pack === null && s.big.thLabel === "Theme: All. Change theme" && file(s.big.thSrc) === "icon-orange.png", "t2 a second click wraps back to All", JSON.stringify([s.pack, s.big.thLabel]));
    const ev = await p.evaluate(() => window.__ev);
    report(JSON.stringify(ev) === JSON.stringify(["holiday", null]), "t2 weirdmode:pack fired for each step", JSON.stringify(ev));
    const saved = await p.evaluate(() => localStorage.getItem("weirdmode.pack"));
    report(saved === "" || saved === null, "t2 the saved choice is All", String(saved));
    // The corner button does the same.
    await p.evaluate(() => document.querySelector("#weirdmode-switch").shadowRoot.querySelector(".wm-th").click());
    await sleep(300);
    s = await read(p);
    report(s.pack === "holiday" && s.big.thLabel === "Theme: Holiday. Change theme", "t2 the corner theme button steps the big switch too", JSON.stringify([s.pack, s.big.thLabel]));
    await inl(p, ".wm-normal").click();
    await sleep(300);
    s = await read(p);
    report(s.mode === "normal" && !s.big.thVisible && !s.corner.thVisible, "t2 back to Normal: the theme button is hidden again", JSON.stringify([s.big.thVisible, s.corner.thVisible]));
    report(t.errors.length === 0, "t2 no console errors", t.errors.slice(0, 2).join(" | "));
    await t.ctx.close();
  }

  // 3: every copy follows changes made elsewhere.
  {
    const t = await open(browser);
    const p = t.page;
    await p.evaluate(() => weirdmode.set("weird"));
    await sleep(300);
    let s = await read(p);
    report(s.big.weird === "true" && s.corner.weird === "true", "t3 weirdmode.set(\"weird\") from script: both switches show Weird", JSON.stringify([s.big.weird, s.corner.weird]));
    await p.evaluate(() => weirdmode.pack("holiday"));
    await sleep(300);
    s = await read(p);
    report(file(s.big.thSrc) === "icon-tree.png" && file(s.corner.thSrc) === "icon-tree.png", "t3 weirdmode.pack(\"holiday\") from script: both show the tree", file(s.big.thSrc) + "," + file(s.corner.thSrc));
    await p.evaluate(() => weirdmode.pack(null));
    await sleep(300);
    s = await read(p);
    report(file(s.big.thSrc) === "icon-orange.png" && s.big.thLabel === "Theme: All. Change theme", "t3 weirdmode.pack(null) from script: back to the cat", file(s.big.thSrc));
    await p.click("[data-weirdmode-pack=holiday]");
    await sleep(300);
    s = await read(p);
    report(s.pack === "holiday" && file(s.big.thSrc) === "icon-tree.png" && file(s.corner.thSrc) === "icon-tree.png", "t3 Themes card Try Holiday: both show the tree", JSON.stringify([s.pack, file(s.big.thSrc)]));
    await p.click("[data-weirdmode-pack=all]");
    await sleep(300);
    s = await read(p);
    report(s.pack === null && file(s.big.thSrc) === "icon-orange.png", "t3 Themes card Back to All: the cat", JSON.stringify([s.pack, file(s.big.thSrc)]));
    // The corner switch's Normal and Weird.
    await p.evaluate(() => document.querySelector("#weirdmode-switch").shadowRoot.querySelector(".wm-normal").click());
    await sleep(300);
    s = await read(p);
    report(s.mode === "normal" && s.big.normal === "true" && s.big.weird === "false", "t3 the corner switch to Normal: the big switch shows Normal", JSON.stringify(s.big));
    await p.evaluate(() => document.querySelector("#weirdmode-switch").shadowRoot.querySelector(".wm-weird").click());
    await sleep(300);
    s = await read(p);
    report(s.mode === "weird" && s.big.weird === "true" && s.big.thVisible, "t3 the corner switch to Weird: the big switch shows Weird and the theme button", JSON.stringify(s.big));
    // The sidebar's Themes choice, also with a picker open.
    await p.evaluate(() => weirdmode.controls.open("sidebar"));
    await sleep(400);
    await p.evaluate(() => { const h = [...document.querySelectorAll("*")].filter((e) => e.shadowRoot).map((e) => e.shadowRoot.querySelector("[data-act=pack][data-v=holiday]")).find(Boolean); if (h) h.click(); });
    await sleep(400);
    s = await read(p);
    report(s.pack === "holiday" && file(s.big.thSrc) === "icon-tree.png", "t3 the sidebar's Holiday choice: the big switch shows the tree", file(s.big.thSrc));
    // A theme button click while the sidebar is open keeps the sidebar's choice in step.
    await inl(p, ".wm-th").click();
    await sleep(400);
    const side = await p.evaluate(() => { const r = [...document.querySelectorAll("*")].filter((e) => e.shadowRoot).map((e) => e.shadowRoot.querySelector("[data-act=pack][data-v='']")).find(Boolean); return r && r.getAttribute("aria-pressed"); });
    report(side === "true", "t3 the theme button with the sidebar open: the sidebar's All choice is pressed", String(side));
    await p.evaluate(() => { const b = [...document.querySelectorAll("*")].filter((e) => e.shadowRoot).map((e) => e.shadowRoot.querySelector("[data-act=sec][data-sec=backgrounds]")).find(Boolean); if (b) b.click(); });
    await sleep(400);
    await p.evaluate(() => { const h = [...document.querySelectorAll("*")].filter((e) => e.shadowRoot).map((e) => e.shadowRoot.querySelector("[data-act=pack][data-v=holiday]")).find(Boolean); if (h) h.click(); });
    await sleep(400);
    s = await read(p);
    report(s.pack === "holiday" && file(s.big.thSrc) === "icon-tree.png", "t3 Holiday chosen with a picker open: the big switch shows the tree", file(s.big.thSrc));
    report(t.errors.length === 0, "t3 no console errors", t.errors.slice(0, 2).join(" | "));
    await t.ctx.close();
  }

  // 4: keyboard.
  {
    const t = await open(browser);
    const p = t.page;
    await inl(p, ".wm-weird").focus();
    await p.keyboard.press("Enter");
    await sleep(300);
    let s = await read(p);
    report(s.mode === "weird" && s.big.weird === "true", "t4 Enter on Weird turns it on", JSON.stringify(s.big));
    await p.keyboard.press(TAB);
    const a = await p.evaluate(() => document.querySelector(".swhost weirdmode-switch").shadowRoot.activeElement.className);
    report(a === "wm-th", "t4 Tab from Weird reaches the theme button", a);
    await p.keyboard.press("Enter");
    await sleep(300);
    s = await read(p);
    report(s.pack === "holiday" && s.big.thLabel === "Theme: Holiday. Change theme", "t4 Enter on the theme button picks Holiday", s.big.thLabel);
    await p.keyboard.press("Space");
    await sleep(300);
    s = await read(p);
    const still = await p.evaluate(() => document.querySelector(".swhost weirdmode-switch").shadowRoot.activeElement.className);
    report(s.pack === null && still === "wm-th", "t4 Space steps back to All and focus stays on the button", JSON.stringify([s.pack, still]));
    await p.keyboard.press(TAB);
    const b = await p.evaluate(() => document.querySelector(".swhost weirdmode-switch").shadowRoot.activeElement.className);
    report(b === "wm-next", "t4 Tab order: Weird, theme, next", b);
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
        h1Text: h1.textContent.trim(), picRight: a.right, h1Left: b.left, picMid: (a.top + a.bottom) / 2, h1Mid: (b.top + b.bottom) / 2,
        rowMid: (a.left + b.right) / 2, headMid: (document.querySelector(".head").getBoundingClientRect().left + document.querySelector(".head").getBoundingClientRect().right) / 2 };
    });
    report(h.src === "demo/rainbow-hex.png" && h.cur === "rainbow-hex.png", "t5 Normal: the header picture is rainbow-hex.png", h.src + " / " + h.cur);
    report(h.h1Text === "weirdmode" && h.picRight <= h.h1Left + 1 && Math.abs(h.picMid - h.h1Mid) <= 3 && h.tagTop >= Math.max(h.h1Bottom, h.picBottom) - 1 && Math.abs(h.rowMid - h.headMid) <= 2,
      "t5 Normal: the picture beside the word weirdmode on one row, centered, with the tagline under", JSON.stringify(h));
    const off = t.offHost.filter((u) => !/^https:\/\/fonts\./.test(u));
    const cats = t.requests.filter((u) => /hexmachine|catalog-v1/.test(u));
    report(off.length === 0 && cats.length === 0 && t.requests.every((u) => /^http:\/\/127\.0\.0\.1[:\/]/.test(u)),
      "t5 Normal: every request goes to this server, none to another host", JSON.stringify({ off, cats, n: t.requests.length }));
    await inl(p, ".wm-weird").click();
    await p.waitForFunction(() => !!document.querySelector(".head .pic").getAttribute("data-weirdmode-asset"), null, { timeout: 8000 }).catch(() => {});
    const w = await p.evaluate(() => { const i = document.querySelector(".head .pic"); return { asset: i.getAttribute("data-weirdmode-asset"), src: i.getAttribute("src") }; });
    report(!!w.asset && w.src !== "demo/rainbow-hex.png", "t5 Weird: the header picture slot shows a catalog hex", JSON.stringify(w));
    await inl(p, ".wm-normal").click();
    await sleep(500);
    const n = await p.evaluate(() => { const i = document.querySelector(".head .pic"); return { asset: i.getAttribute("data-weirdmode-asset"), src: i.getAttribute("src") }; });
    report(!n.asset && n.src === "demo/rainbow-hex.png", "t5 back to Normal: the rainbow hex is back", JSON.stringify(n));
    report(t.errors.length === 0, "t5 no console errors", t.errors.slice(0, 2).join(" | "));
    await t.ctx.close();
  }

  // 6: narrow and wide screens, light and dark, with screenshots.
  for (const scheme of ["light", "dark"]) {
    for (const [w, h, name] of [[375, 812, "375"], [1280, 900, "1280"]]) {
      const t = await open(browser, { ctx: { viewport: { width: w, height: h }, colorScheme: scheme } });
      const p = t.page;
      const ov = async () => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      const sizes = async () => p.evaluate(() => [...document.querySelector(".swhost weirdmode-switch").shadowRoot.querySelectorAll("button")].filter((b) => !b.hidden && b.getClientRects().length)
        .map((b) => { const r = b.getBoundingClientRect(); return Math.round(r.width) + "x" + Math.round(r.height); }));
      const fits = async () => p.evaluate(() => { const r = document.querySelector(".swhost weirdmode-switch").getBoundingClientRect(); return r.right <= innerWidth && r.left >= 0; });
      const o1 = await ov(), z1 = await sizes();
      if (SHOTS) await p.screenshot({ path: join(SHOTS, `toggle-normal-${name}-${scheme}.png`) });
      await inl(p, ".wm-weird").click();
      await sleep(1500);
      const o2 = await ov(), z2 = await sizes(), f2 = await fits();
      if (SHOTS) await p.screenshot({ path: join(SHOTS, `toggle-weird-${name}-${scheme}.png`) });
      await inl(p, ".wm-th").click();
      await sleep(1500);
      const o3 = await ov();
      if (SHOTS) await p.screenshot({ path: join(SHOTS, `toggle-holiday-${name}-${scheme}.png`) });
      report(o1 <= 0 && o2 <= 0 && o3 <= 0, `t6 ${w} px ${scheme}: no sideways scroll in Normal, Weird or Holiday`, [o1, o2, o3].join(","));
      report(f2 && [...z1, ...z2].every((x) => parseInt(x) >= 44 && parseInt(x.split("x")[1]) >= 44), `t6 ${w} px ${scheme}: the big switch fits and every part is at least 44 px`, z2.join(","));
      report(t.errors.length === 0, `t6 ${w} ${scheme}: no console errors`, t.errors.slice(0, 2).join(" | "));
      await t.ctx.close();
    }
  }

  // 7: a page that names no pictures: emoji, and Normal is exactly the word.
  {
    const ctx = await browser.newContext({ viewport: { width: 900, height: 700 } });
    const reqs = [];
    const page = await ctx.newPage();
    page.on("request", (r) => reqs.push(r.url()));
    const errs = [];
    page.on("pageerror", (e) => errs.push(String(e)));
    await page.goto(PLAIN, { waitUntil: "load" });
    await page.evaluate(() => new Promise((res) => {
      const d = document.createElement("div"); d.setAttribute("data-weirdmode-switch", ""); d.id = "slot"; document.body.insertBefore(d, document.body.firstChild);
      const s = document.createElement("script"); s.src = "../weirdmode.js"; s.setAttribute("data-fonts", "off"); s.setAttribute("data-switch-style", "segments"); s.onload = () => res(); document.head.appendChild(s);
    }));
    await sleep(300);
    const info = () => page.evaluate(() => {
      const h = document.querySelector("#slot weirdmode-switch"), r = h.shadowRoot, th = r.querySelector(".wm-th");
      return { normalHtml: r.querySelector(".wm-normal").innerHTML, big: r.querySelector(".wm-sw").classList.contains("wm-big"), thHidden: th.hidden,
        imgs: r.querySelectorAll("img").length, emoji: (th.querySelector(".wm-e") || {}).textContent || "", label: th.getAttribute("aria-label"), pack: weirdmode.pack() };
    });
    let i = await info();
    report(i.normalHtml === "Normal" && !i.big && i.thHidden, "t7 no data-icon-normal: the Normal part is exactly the word; a plain data-weirdmode-switch is the small size; theme button hidden in Normal", JSON.stringify(i));
    await page.evaluate(() => weirdmode.set("weird"));
    await sleep(300);
    i = await info();
    report(!i.thHidden && i.imgs === 0 && i.emoji === "✨" && i.label === "Theme: All. Change theme", "t7 All with no data-icon-all: the sparkles emoji, no picture", JSON.stringify(i));
    await page.evaluate(() => document.querySelector("#slot weirdmode-switch").shadowRoot.querySelector(".wm-th").click());
    await sleep(300);
    i = await info();
    report(i.pack === "holiday" && i.emoji === "🎄" && i.imgs === 0 && i.label === "Theme: Holiday. Change theme", "t7 Holiday with no data-icon-holiday: the tree emoji", JSON.stringify(i));
    await page.evaluate(() => weirdmode.set("normal"));
    await sleep(300);
    const off = reqs.filter((u) => !/^http:\/\/127\.0\.0\.1[:\/]/.test(u));
    report(off.length === 0 && errs.length === 0, "t7 no request to another host, no script errors", JSON.stringify({ off, errs }));
    await ctx.close();
  }

  await browser.close();
  console.log(failures ? failures + " toggle check(s) failed" : "All toggle checks passed");
  process.exit(failures ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
