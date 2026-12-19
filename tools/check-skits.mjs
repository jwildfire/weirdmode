// Browser checks for skits from a catalog (weirdmode 0.16.2): sprite sheets and skits read from a
// catalog's "sheets" and "skits". Starts nothing itself: serve this folder, then run
//   node tools/check-skits.mjs [base-url]          (default http://127.0.0.1:4897/)
// Needs no files of its own: the test page, the catalog and its sheets (tiny PNGs drawn here) are
// all answered by request interception under test/skitcheck/, a folder that does not exist.
// Needs Playwright with Chromium; point WEIRDMODE_PLAYWRIGHT at a node_modules folder that has it.
// Every request to another host is aborted and counted (the title fonts are answered empty).
// Prints PASS/FAIL lines, exits non-zero on any failure.
import { createRequire } from "node:module";
import { deflateSync } from "node:zlib";
import { createHash } from "node:crypto";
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
import { pickEngine, launchOptions } from "./engine.mjs";
const chromium = pickEngine(loadPlaywright());

const BASE = (process.argv.slice(2).filter((a) => a.indexOf("--") !== 0)[0] || "http://127.0.0.1:4897/").replace(/\/?$/, "/");
const DIR = BASE + "test/skitcheck/";
const PAGE = DIR + "page.html";
const CAT = DIR + "cat/catalog-v1.json";
const HOME = BASE + "index.html";
const RE_ORANGE = /^https:\/\/jwildfire\.github\.io\/hexmachine\//;
const BUILTIN = ["cat", "parade", "saucer", "fishing"];

let failures = 0;
function report(ok, name, detail) {
  if (!ok) failures++;
  console.log((ok ? "PASS " : "FAIL ") + name + (detail ? " (" + detail + ")" : ""));
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clone = (o) => JSON.parse(JSON.stringify(o));
const near = (a, b, tol) => typeof a === "number" && Math.abs(a - b) <= tol;

// ---- Tiny PNGs, drawn here: one row of frames, each frame a different solid color. ----
const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
function crc32(b) { let c = -1; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; }
function chunk(type, data) {
  const t = Buffer.from(type, "ascii"), len = Buffer.alloc(4), crc = Buffer.alloc(4);
  len.writeUInt32BE(data.length); crc.writeUInt32BE(crc32(Buffer.concat([t, data])));
  return Buffer.concat([len, t, data, crc]);
}
function png(w, h, cw) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const f = Math.floor(x / (cw || w)), o = y * (w * 4 + 1) + 1 + x * 4;
    raw[o] = (f * 70) & 255; raw[o + 1] = 120; raw[o + 2] = 255 - ((f * 50) & 255); raw[o + 3] = 255;
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

// ---- The synthetic catalog. FILES maps a path under cat/ to the bytes served (or a status). ----
const FILES = new Map();
function sheet(id, frames, fps, loop, o = {}) {
  const cw = o.cw || 16, ch = o.ch || 16, file = o.file || "skits/" + id + ".png";
  const buf = png(o.realW || cw * frames, o.realH || ch, cw);
  if (!o.noServe) FILES.set(file, buf);
  return Object.assign({ id, name: "Sheet " + id, alt: "A test sheet.", file, width: cw * frames, height: ch, cellWidth: cw, cellHeight: ch,
    frames, fps, loop, bytes: buf.length, sha256: createHash("sha256").update(buf).digest("hex"), added: "2026-12-14", tags: ["test"] }, o.extra || {});
}
const SHEETS = [
  sheet("walk", 4, 8, true), sheet("blink", 4, 4, false), sheet("a4", 4, 8, true), sheet("b2", 2, 2, true),
  sheet("lead", 2, 4, true), sheet("tail", 2, 4, true), sheet("x1", 2, 4, true), sheet("x2", 2, 4, true), sheet("x3", 2, 4, true)
];
const move = (from, to, ms) => ({ do: "move", from, to, ms });
const skitOf = (id, actors, o = {}) => Object.assign({ id, format: 1, name: "Skit " + id, alt: "A test skit.", direction: "ltr", maxMs: 20000, tags: ["test"], actors }, o);
const SKITS = [
  skitOf("walker", [{ id: "a", sheet: "walk", height: 32, z: 1, steps: [move(0, 1, 4000)] }]),
  skitOf("chain", [{ id: "lead", sheet: "lead", height: 32, steps: [move(0.1, 0.9, 4000)] },
    { id: "f1", sheet: "tail", height: 32, follow: { actor: "lead", gap: 100 }, steps: [] },
    { id: "f2", sheet: "tail", height: 32, follow: { actor: "f1", gap: 50 }, steps: [] }]),
  skitOf("holder", [{ id: "a", sheet: "walk", height: 32, steps: [move(0, 0.5, 1000), { do: "hold", ms: 1000 }, move(0.5, 1, 1000)] }]),
  skitOf("rider", [{ id: "base", sheet: "walk", height: 32, x: 0.5, lift: 20, steps: [{ do: "hold", ms: 3000 }] },
    { id: "pop", sheet: "blink", height: 32, z: 3, attach: { actor: "base", dx: 40, dy: 10, ms: 1000 }, steps: [{ do: "once" }] }]),
  skitOf("swapper", [{ id: "a", sheet: "a4", height: 32, x: 0.3, steps: [{ do: "once" }, { do: "sheet", sheet: "b2" }, { do: "hold", ms: 1500 }] }]),
  skitOf("mirror", [{ id: "a", sheet: "walk", height: 32, steps: [move(0, 1, 4000)] }], { direction: "rtl" }),
  // Each step fits maxMs but the two together do not: the library keeps it and stops it at maxMs.
  skitOf("short", [{ id: "a", sheet: "walk", height: 32, steps: [move(0, 0.5, 900), move(0.5, 1, 900)] }], { maxMs: 1000 })
];

// Sheets and skits that must be dropped, each for one reason.
const BAD_SHEETS = [
  sheet("bad-scheme", 2, 4, true, { file: "https://127.0.0.1/skits/bad-scheme.png", noServe: true }),
  sheet("bad-dots", 2, 4, true, { file: "skits/../skits/bad-dots.png", noServe: true }),
  sheet("bad-abs", 2, 4, true, { file: "/skits/bad-abs.png", noServe: true }),
  sheet("bad-gif", 2, 4, true, { file: "skits/bad-gif.gif", noServe: true }),
  sheet("bad-folder", 2, 4, true, { file: "sprites/bad-folder.png", noServe: true }),
  sheet("bad-nl", 2, 4, true, { file: "skits/a.png\n", noServe: true }),
  sheet("bad-bslash", 2, 4, true, { file: "skits\\bad-bslash.png", noServe: true }),
  sheet("bad-long", 2, 4, true, { file: "skits/" + "a".repeat(61) + ".png", noServe: true }),
  sheet("bad-deep", 2, 4, true, { file: "skits/x/bad-deep.png", noServe: true }),
  sheet("bad-width", 2, 4, true, { extra: { width: 99 } }),
  sheet("bad-frames", 33, 4, true),
  sheet("bad-fps", 2, 31, true),
  sheet("bad-bytes", 2, 4, true, { extra: { bytes: 200001 } }),
  sheet("bad-loop", 2, 4, true, { extra: { loop: "yes" } }),
  sheet("bad-name", 2, 4, true, { extra: { name: "" } }),
  sheet("bad-alt", 2, 4, true, { extra: { alt: "x".repeat(201) } }),
  sheet("walk", 2, 4, true, { file: "skits/dup.png" }),
  Object.assign(sheet("bad-idnl", 2, 4, true), { id: "bad-idnl\n" })
];
const A = (o) => Object.assign({ id: "a", sheet: "walk", height: 32, steps: [move(0, 1, 1000)] }, o);
const BAD_SKITS = [
  skitOf("no-sheet", [A({ sheet: "nope" })]),
  skitOf("bad-sheet-ref", [A({ sheet: "bad-width" })]),
  skitOf("no-actor", [A({}), { id: "b", sheet: "walk", height: 32, follow: { actor: "ghost", gap: 10 }, steps: [] }]),
  skitOf("cycle", [{ id: "a", sheet: "walk", height: 32, follow: { actor: "b", gap: 10 }, steps: [] },
    { id: "b", sheet: "walk", height: 32, attach: { actor: "a", ms: 0 }, steps: [{ do: "once" }] }]),
  skitOf("self", [{ id: "a", sheet: "walk", height: 32, follow: { actor: "a", gap: 10 }, steps: [] }]),
  skitOf("format2", [A({})], { format: 2 }),
  skitOf("unknown-step", [A({ steps: [{ do: "dance", ms: 100 }] })]),
  skitOf("too-many", [1, 2, 3, 4, 5, 6, 7].map((n) => A({ id: "a" + n }))),
  skitOf("max-ms", [A({})], { maxMs: 60001 }),
  skitOf("short-h", [A({ height: 15 })]),
  skitOf("lift", [A({ lift: 301 })]),
  skitOf("zed", [A({ z: 11 })]),
  skitOf("ex", [A({ x: 1.3 })]),
  skitOf("gap", [A({}), { id: "b", sheet: "walk", height: 32, follow: { actor: "a", gap: 1001 }, steps: [] }]),
  skitOf("offset", [A({}), { id: "b", sheet: "walk", height: 32, attach: { actor: "a", dx: 501, ms: 0 }, steps: [{ do: "once" }] }]),
  skitOf("at-and-ms", [A({}), { id: "b", sheet: "walk", height: 32, attach: { actor: "a", at: 0.5, ms: 0 }, steps: [{ do: "once" }] }]),
  skitOf("steps13", [A({ steps: Array.from({ length: 13 }, () => ({ do: "hold", ms: 10 })) })]),
  skitOf("both", [A({}), { id: "b", sheet: "walk", height: 32, follow: { actor: "a", gap: 1 }, attach: { actor: "a", ms: 0 }, steps: [] }]),
  skitOf("no-steps", [A({ steps: [] , x: 0.5 })]),
  skitOf("no-x", [A({ steps: [{ do: "hold", ms: 100 }] })]),
  skitOf("move-range", [A({ steps: [move(-0.3, 1, 100)] })]),
  skitOf("dir", [A({})], { direction: "up" }),
  skitOf("idnl\n", [A({})]),
  skitOf("walker", [A({})]), // a second skit with an id already used
  skitOf("actor-idnl", [A({ id: "a\n" })]),
  skitOf("swap-bad", [A({ steps: [{ do: "sheet", sheet: "bad-gif" }, move(0, 1, 100)] })])
];
const HOSTILE_NAME = "\"Quote\" & 'apos' <img src=x onerror=\"window.__pwn=1\"> ‮evil‬ שלום";
const HOSTILE_ALT = "</style><script>window.__pwn=2</script><b onmouseover=\"window.__pwn=3\">&amp;</b> القط";
const HOSTILE = skitOf("hostile", [{ id: "a", sheet: "walk", height: 32, steps: [move(0, 1, 2000)] }], { name: HOSTILE_NAME.slice(0, 60), alt: HOSTILE_ALT });

function catalog(o = {}) {
  const c = { format: "weirdmode-catalog", version: 1, name: "test", title: "Test", home: "https://example.invalid/", updated: "2026-12-14",
    credit: "Test", license: "test", types: { character: "Characters" }, assets: [],
    sheets: SHEETS.slice(), skits: SKITS.slice(),
    limits: { maxSheets: 1, maxSkits: 1, maxActors: 1, maxSteps: 1, maxSkitMs: 1, minHeight: 500 } };
  return Object.assign(c, o);
}

// ---- One page. opts: ticker, catalog (object, or null for no data-catalog attribute), files, ctx, html. ----
const seen = { offHost: [] };
function pageHtml(opts) {
  const cat = opts.catalog === null ? "" : ' data-catalog="cat/catalog-v1.json"';
  const extra = opts.attrs || "";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Skit check</title><link rel="icon" href="data:,">
<script src="../../weirdmode.js" id="weirdmode-script"${cat}${extra}></script></head>
<body style="margin:0;background:#fff;font:16px system-ui"><main><h1>Skit check</h1><p>A page for skits.</p>
${opts.ticker ? '<ul id="ticker" data-weirdmode-ticker aria-label="News"><li>One line</li><li>Two lines</li></ul>' : ""}
${opts.pause ? '<div id="pause-me" class="paused">paused</div>' : ""}</main></body></html>`;
}
async function open(browser, opts = {}) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 1100, height: 860 } }, opts.ctx || {}));
  const t = { ctx, requests: [], errors: [], offHost: [] };
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1[:\/])/, (r) => {
    const u = r.request().url();
    if (/^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(u)) return r.fulfill({ status: 200, contentType: "text/css", body: "" });
    t.offHost.push(u); seen.offHost.push(u);
    return r.abort();
  });
  const files = opts.files || FILES;
  await ctx.route((u) => u.href.indexOf(DIR) === 0, (r) => {
    const u = r.request().url().replace(/[?#].*$/, "");
    if (u === PAGE) return r.fulfill({ status: 200, contentType: "text/html", body: pageHtml(opts) });
    if (u === CAT) return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(opts.catalog || catalog()) });
    const p = decodeURIComponent(u.slice((DIR + "cat/").length));
    const f = files.get(p);
    if (typeof f === "number") return r.fulfill({ status: f, body: "" });
    if (f) return r.fulfill({ status: 200, contentType: "image/png", body: f });
    return r.fulfill({ status: 404, body: "" });
  });
  if (opts.orange) await ctx.route(RE_ORANGE, (r) => r.fulfill({ status: 200, contentType: "application/json",
    headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(opts.orange) }));
  const page = await ctx.newPage();
  t.page = page;
  page.on("request", (r) => t.requests.push(r.url()));
  page.on("console", (m) => { if (m.type() === "error" && !/^Failed to load resource:/.test(m.text())) t.errors.push(m.text()); });
  page.on("pageerror", (e) => t.errors.push(String(e)));
  await page.goto(opts.url || PAGE, { waitUntil: "load" });
  await page.waitForFunction(() => window.weirdmode && window.weirdmode.set);
  await page.evaluate(() => {
    window.__skits = [];
    document.addEventListener("weirdmode:skit", (e) => window.__skits.push({ name: e.detail.name, playing: e.detail.playing, t: performance.now() }));
  });
  return t;
}
const catReqs = (t) => t.requests.filter((u) => u.indexOf(CAT) === 0);
// (The backgrounds file beside the catalog is not a sheet.)
const sheetReqs = (t) => t.requests.filter((u) => u.indexOf(DIR + "cat/") === 0 && u.indexOf(CAT) !== 0 && !/\/backgrounds-v1\.json$/.test(u));
async function weird(t, want = "ready") {
  await t.page.evaluate(() => window.weirdmode.set("weird"));
  if (want) await t.page.waitForFunction((w) => window.weirdmode.catalogState.state === w, want, { timeout: 15000 }).catch(() => {});
}
// Plays a skit and waits for it to start; returns the start time (performance.now) or null.
async function play(t, name) {
  const ok = await t.page.evaluate((n) => { window.__skits = []; return window.weirdmode.skits.play(n); }, name);
  if (!ok) return null;
  try {
    await t.page.waitForFunction(() => window.__skits.some((e) => e.playing), null, { timeout: 8000 });
  } catch (e) { return null; }
  return t.page.evaluate(() => window.__skits.filter((e) => e.playing)[0]);
}
// Each actor box now: center x, bottom (px above the window's bottom), shown, frame, flipped, picture.
async function boxesAt(t, t0, ms) {
  await t.page.waitForFunction(([t0, ms]) => performance.now() - t0 >= ms, [t0, ms], { timeout: 20000, polling: 5 });
  return t.page.evaluate((t0) => new Promise((ok) => requestAnimationFrame(() => {
    const H = innerHeight, out = { t: performance.now() - t0, boxes: [] };
    document.querySelectorAll("#weirdmode-skits .wmk-a").forEach((b) => {
      const r = b.getBoundingClientRect(), img = b.querySelector("img");
      out.boxes.push({ cx: r.left + r.width / 2, bottom: H - r.bottom, w: r.width, h: r.height, shown: getComputedStyle(img).visibility === "visible",
        frame: +b.getAttribute("data-frame"), flip: /matrix\(-1/.test(getComputedStyle(b).transform), src: img && img.getAttribute("src") });
    });
    ok(out);
  })), t0);
}

const browser = await chromium.launch(launchOptions());
try {
  // s0 The sheet cap: 64 valid sheets are all kept; 70 keep 64 and drop 6; no page errors.
  for (const n of [64, 70]) {
    const many = [];
    for (let i = 0; i < n; i++) many.push(sheet("m" + i, 2, 4, true));
    const t = await open(browser, { catalog: catalog({ sheets: many, skits: [] }) });
    await weird(t);
    const st = await t.page.evaluate(() => window.weirdmode.catalogState);
    report(st.sheets === 64 && st.sheetsDropped === n - 64, "s0 " + n + " valid sheets: 64 kept, " + (n - 64) + " dropped", st.sheets + " kept, " + st.sheetsDropped + " dropped");
    report(t.errors.length === 0, "s0 " + n + " sheets: no page errors", t.errors.join(" | "));
    await t.ctx.close();
  }

  // s1 Valid skits parse; the drops are counted; nothing requested in Normal.
  {
    const t = await open(browser, { catalog: catalog({ sheets: SHEETS.concat(BAD_SHEETS), skits: SKITS.concat(BAD_SKITS, [HOSTILE]) }) });
    await sleep(1500);
    report(catReqs(t).length === 0 && sheetReqs(t).length === 0, "s1 Normal: no catalog and no sheet requested", t.requests.length + " requests");
    report(await t.page.evaluate(() => window.weirdmode.skits.play("cat") === false), "s1 Normal: play() is false");
    await weird(t);
    const st = await t.page.evaluate(() => window.weirdmode.catalogState);
    report(st.state === "ready" && catReqs(t).length === 1, "s2 Weird, no picture slot: the catalog is fetched once for skits", JSON.stringify(st));
    report(st.sheets === SHEETS.length && st.sheetsDropped === BAD_SHEETS.length,
      "s3 Sheets: " + SHEETS.length + " kept, each of " + BAD_SHEETS.length + " bad ones dropped (scheme, .., absolute, .gif, other folder, line break, backslash, long name, sub-folder, width, frames, fps, bytes, loop, name, alt, duplicate, id line break)",
      st.sheets + " kept, " + st.sheetsDropped + " dropped");
    report(st.skits === SKITS.length + 1 && st.skitsDropped === BAD_SKITS.length,
      "s4 Skits: " + (SKITS.length + 1) + " kept, each of " + BAD_SKITS.length + " bad ones dropped (missing sheet or actor, cycle, format, unknown step, limits, follow and attach, id line break, duplicate)",
      st.skits + " kept, " + st.skitsDropped + " dropped");
    const names = await t.page.evaluate(() => window.weirdmode.skits.names);
    const want = SKITS.map((k) => k.id).concat(["hostile"], BUILTIN);
    report(JSON.stringify(names) === JSON.stringify(want), "s5 skits.names: the catalog's skits, then the four built-in ones", JSON.stringify(names));
    report(sheetReqs(t).length === 0, "s6 No sheet requested before a skit plays", sheetReqs(t).join(" "));
    report(t.offHost.length === 0, "s7 No request to another host (the catalog's home is never used)", t.offHost.join(" "));
    // Hostile text: stays text.
    const ab = await t.page.evaluate(() => window.weirdmode.skits.about("hostile"));
    report(ab && ab.name === HOSTILE_NAME.slice(0, 60) && ab.alt === HOSTILE_ALT, "s8 about(): the catalog's name and alt come back exactly, as text", JSON.stringify(ab));
    const s0 = await play(t, "hostile");
    await sleep(300);
    const h = await t.page.evaluate(() => {
      const L = document.getElementById("weirdmode-skits");
      return { pwn: window.__pwn, imgs: L ? L.querySelectorAll("img").length : -1, tags: L ? [...new Set([...L.querySelectorAll("*")].map((e) => e.tagName))].sort().join() : "",
        handlers: L ? [...L.querySelectorAll("*")].some((e) => [...e.attributes].some((a) => /^on/i.test(a.name))) : true,
        text: L ? L.textContent.indexOf("Quote") : -1, b: document.querySelectorAll("b[onmouseover], img[onerror], script:not([src])").length };
    });
    report(s0 && h.pwn === undefined && h.imgs === 1 && /^(DIV,IMG|DIV,IMG,STYLE)$/.test(h.tags) && !h.handlers && h.text < 0 && h.b === 0,
      "s9 Hostile name and alt (quotes, &, <img onerror>, </style><script>, right-to-left text): no element, handler or script made", JSON.stringify(h));
    const sr = [...new Set(sheetReqs(t))];
    report(sr.length === 1 && sr[0] === DIR + "cat/skits/walk.png", "s10 Playing requests only that skit's sheet, under the catalog's folder", sr.join(" "));
    report(t.errors.length === 0, "s11 No page errors", t.errors.join(" | "));
    await t.ctx.close();
  }

  // Positions over time (1100 wide, no ticker: the floor is the window's bottom).
  {
    const t = await open(browser);
    await weird(t);
    const W = 1100;
    // walker: moves 0 -> 1 in 4 s.
    let e = await play(t, "walker");
    let b = await boxesAt(t, e.t, 1000);
    let x = b.boxes[0];
    report(x && near(x.cx, (b.t / 4000) * W, 8) && near(x.bottom, 0, 1.5) && near(x.h, 32, 0.5) && near(x.w, 32, 0.5) && !x.flip,
      "p1 move: x follows from -> to over ms, bottom on the floor, height as given", JSON.stringify(b));
    b = await boxesAt(t, e.t, 1300);
    report(b.boxes[0].frame === Math.floor(b.t * 8 / 1000) % 4 || b.boxes[0].frame === Math.floor((b.t - 20) * 8 / 1000) % 4,
      "p2 Frames step at the sheet's fps and loop", JSON.stringify(b.boxes[0]) + " t " + b.t);
    // chain: followers walk the path gap px behind, then finish it.
    e = await play(t, "chain");
    b = await boxesAt(t, e.t, 2000);
    const lx = 0.1 * W + (b.t / 4000) * 0.8 * W;
    report(near(b.boxes[0].cx, lx, 8) && near(b.boxes[1].cx, lx - 100, 8) && near(b.boxes[2].cx, lx - 150, 8),
      "p3 follow: each follower is gap px behind its leader (chained gaps add up)", b.boxes.map((q) => Math.round(q.cx)).join(", ") + " want " + Math.round(lx));
    b = await boxesAt(t, e.t, 4300);
    report(near(b.boxes[0].cx, 0.9 * W, 3) && b.boxes[1].shown && near(b.boxes[1].cx, Math.min(0.9 * W, 0.9 * W - 100 + (b.t - 4000) * 0.8 * W / 4000), 8),
      "p4 follow: after the leader stops, followers walk on to the end of its path", b.boxes.map((q) => Math.round(q.cx)).join(", "));
    // holder: 0 -> .5 in 1 s, hold 1 s, .5 -> 1 in 1 s.
    e = await play(t, "holder");
    b = await boxesAt(t, e.t, 1500);
    report(near(b.boxes[0].cx, 0.5 * W, 2), "p5 hold: stays put for its ms", JSON.stringify(b.boxes[0].cx));
    b = await boxesAt(t, e.t, 2500);
    report(near(b.boxes[0].cx, 0.5 * W + ((b.t - 2000) / 1000) * 0.5 * W, 10), "p6 hold: then the next move", b.boxes[0].cx + " at " + b.t);
    // rider: attached from 1 s, 40 right and 10 up of the base (lift 20); plays its 4 frames at 4 fps once, then is gone.
    e = await play(t, "rider");
    b = await boxesAt(t, e.t, 500);
    report(b.boxes[0].shown && !b.boxes[1].shown && near(b.boxes[0].bottom, 20, 1.5) && near(b.boxes[0].cx, 0.5 * W, 1.5),
      "p7 x and lift: a standing actor stands at x, lift above the floor; an attached one is hidden before its time", JSON.stringify(b.boxes));
    b = await boxesAt(t, e.t, 1600);
    report(b.boxes[1].shown && near(b.boxes[1].cx, 0.5 * W + 40, 1.5) && near(b.boxes[1].bottom, 30, 1.5) &&
      b.boxes[1].frame === Math.min(3, Math.floor((b.t - 1000) * 4 / 1000)),
      "p8 attach: dx right and dy up of its leader from its time; once steps through the frames", JSON.stringify(b.boxes[1]) + " t " + b.t);
    b = await boxesAt(t, e.t, 2300);
    report(!b.boxes[1].shown && b.boxes[0].shown, "p9 once: an actor whose last step is once is gone when it ends", JSON.stringify(b.boxes.map((q) => q.shown)));
    // swapper: a4 once (4 frames at 8 fps = 500 ms), then b2.
    e = await play(t, "swapper");
    b = await boxesAt(t, e.t, 260);
    report(/a4\.png$/.test(b.boxes[0].src) && b.boxes[0].frame === 2 && near(b.boxes[0].cx, 0.3 * W, 1.5), "p10 once on the first sheet", JSON.stringify(b.boxes[0]));
    b = await boxesAt(t, e.t, 800);
    report(/b2\.png$/.test(b.boxes[0].src) && near(b.boxes[0].h, 32, 0.5) && near(b.boxes[0].w, 32, 0.5) && b.boxes[0].frame === 0,
      "p11 sheet: swaps to the new sheet, at the first sheet's scale", JSON.stringify(b.boxes[0]));
    // mirror: rtl.
    e = await play(t, "mirror");
    b = await boxesAt(t, e.t, 1000);
    report(near(b.boxes[0].cx, W - (b.t / 4000) * W, 8) && b.boxes[0].flip, "p12 rtl: positions mirrored and the sprite flipped", JSON.stringify(b.boxes[0]));
    // short: maxMs 1000 stops a 4 s walk.
    e = await play(t, "short");
    await sleep(1400);
    const sh = await t.page.evaluate(() => ({ playing: window.weirdmode.skits.playing, layer: !!document.getElementById("weirdmode-skits"),
      stop: window.__skits.filter((x) => !x.playing && x.name === "short").map((x) => x.t) }));
    report(e && sh.playing === null && !sh.layer && sh.stop.length === 1 && near(sh.stop[0] - e.t, 1000, 120), "p13 maxMs: a hard stop", JSON.stringify(sh) + " start " + (e && e.t));
    report(t.errors.length === 0, "p14 No page errors", t.errors.join(" | "));
    await t.ctx.close();
  }

  // With a ticker: the floor is the strip's top edge; cleanup on every way out.
  {
    const t = await open(browser, { ticker: true });
    await weird(t);
    let e = await play(t, "walker");
    let b = await boxesAt(t, e.t, 500);
    const strip = await t.page.evaluate(() => document.getElementById("weirdmode-ticker").offsetHeight);
    report(strip > 0 && near(b.boxes[0].bottom, strip, 1.5), "c1 With a ticker, actors stand on the strip's top edge", b.boxes[0].bottom + " vs " + strip);
    await t.page.evaluate(() => window.weirdmode.set("normal"));
    await sleep(300);
    let c = await t.page.evaluate(() => ({ layer: !!document.getElementById("weirdmode-skits"), boxes: document.querySelectorAll(".wmk-a").length, playing: window.weirdmode.skits.playing }));
    report(!c.layer && c.boxes === 0 && c.playing === null, "c2 Weird off mid-skit: every actor goes", JSON.stringify(c));
    await weird(t, null);
    e = await play(t, "walker");
    await sleep(300);
    await t.page.evaluate(() => window.weirdmode.skits.stop());
    await sleep(300);
    c = await t.page.evaluate(() => ({ layer: !!document.getElementById("weirdmode-skits"), boxes: document.querySelectorAll(".wmk-a").length }));
    report(e && !c.layer && c.boxes === 0, "c3 skits.stop() (removeSkit) mid-skit: every actor goes", JSON.stringify(c));
    e = await play(t, "walker");
    await sleep(300);
    await t.page.evaluate(() => window.weirdmode.parts.set("ticker", false));
    await sleep(300);
    c = await t.page.evaluate(() => ({ layer: !!document.getElementById("weirdmode-skits"), tick: !!document.getElementById("weirdmode-ticker") }));
    report(e && !c.layer && !c.tick, "c4 The ticker goes mid-skit: the skit goes with it", JSON.stringify(c));
    await t.page.evaluate(() => window.weirdmode.parts.set("ticker", true));
    e = await play(t, "walker");
    await sleep(300);
    await t.page.evaluate(() => window.weirdmode.parts.set("scenes", false));
    await sleep(300);
    c = await t.page.evaluate(() => ({ layer: !!document.getElementById("weirdmode-skits"), again: window.weirdmode.skits.play("walker") }));
    report(e && !c.layer && c.again === false, "c5 Skits part off: the skit goes and none may play", JSON.stringify(c));
    await t.page.evaluate(() => window.weirdmode.parts.set("scenes", true));
    // Random picks: only catalog skits, never the same twice in a row.
    const seq = [];
    for (let i = 0; i < 14; i++) {
      await t.page.evaluate(() => { window.__skits = []; document.querySelector("#weirdmode-ticker .wm-kb").click(); });
      await t.page.waitForFunction(() => window.__skits.some((x) => x.playing), null, { timeout: 8000 }).catch(() => {});
      seq.push(await t.page.evaluate(() => window.weirdmode.skits.playing));
    }
    const ids = SKITS.map((k) => k.id);
    report(seq.every((n) => ids.indexOf(n) >= 0) && seq.every((n, i) => i === 0 || n !== seq[i - 1]),
      "c6 Ticker clicks pick catalog skits only, never the same twice in a row", seq.join(" "));
    // A built-in one by name still plays (as vector drawing).
    await t.page.evaluate(() => window.weirdmode.skits.stop());
    const v = await t.page.evaluate(() => ({ ok: window.weirdmode.skits.play("fishing"), svg: !!document.querySelector("#weirdmode-skits svg"), playing: window.weirdmode.skits.playing }));
    report(v.ok && v.svg && v.playing === "fishing", "c7 A built-in skit by name still plays", JSON.stringify(v));
    report(t.errors.length === 0, "c8 No page errors", t.errors.join(" | "));
    await t.ctx.close();
  }

  // Bad sheets at run time: wrong size and a missing file fall back to a built-in skit; not tried again.
  {
    const files = new Map(FILES);
    const cat = catalog({ sheets: SHEETS.concat([sheet("odd", 4, 8, true, { realW: 48 }), sheet("gone", 2, 4, true, { noServe: true })]),
      skits: [skitOf("odd-one", [{ id: "a", sheet: "odd", height: 32, steps: [move(0, 1, 2000)] }]),
        skitOf("gone-one", [{ id: "a", sheet: "gone", height: 32, steps: [move(0, 1, 2000)] }]),
        skitOf("fine", [{ id: "a", sheet: "walk", height: 32, steps: [move(0, 1, 2000)] }])] });
    files.set("skits/odd.png", png(48, 16, 16));
    files.set("skits/gone.png", 404);
    const t = await open(browser, { catalog: cat, files });
    await weird(t);
    let e = await play(t, "odd-one");
    let st = await t.page.evaluate(() => ({ playing: window.weirdmode.skits.playing, svg: !!document.querySelector("#weirdmode-skits svg"), sprites: document.querySelectorAll(".wmk-a").length }));
    report(e && BUILTIN.indexOf(st.playing) >= 0 && st.svg && st.sprites === 0, "f1 A sheet whose size is not the declared one: a built-in skit plays instead", JSON.stringify(st));
    e = await play(t, "gone-one");
    st = await t.page.evaluate(() => ({ playing: window.weirdmode.skits.playing, svg: !!document.querySelector("#weirdmode-skits svg") }));
    report(e && BUILTIN.indexOf(st.playing) >= 0 && st.svg, "f2 A sheet that fails to load: a built-in skit plays instead", JSON.stringify(st));
    const before = sheetReqs(t).length;
    e = await play(t, "odd-one");
    await sleep(300);
    report(e && sheetReqs(t).length === before, "f3 A bad sheet is not requested again on this page", before + " then " + sheetReqs(t).length);
    report(t.errors.length === 0, "f4 No page errors", t.errors.join(" | "));
    await t.ctx.close();
  }

  // The catalog's cat-yarn is the real cat: it takes the drawn cat's place by name; if its sheet fails, the drawn cat plays.
  {
    const yarn = skitOf("cat-yarn", [{ id: "a", sheet: "walk", height: 32, steps: [move(0, 1, 3000)] }]);
    const t = await open(browser, { catalog: catalog({ skits: SKITS.concat([yarn]) }) });
    await weird(t);
    const n = await t.page.evaluate(() => ({ names: window.weirdmode.skits.names, about: window.weirdmode.skits.about("cat") }));
    report(n.names.indexOf("cat-yarn") >= 0 && n.names.indexOf("cat") < 0 && ["parade", "saucer", "fishing"].every((x) => n.names.indexOf(x) >= 0),
      "a1 With cat-yarn in the catalog, skits.names has cat-yarn and not the drawn cat (the other three built-in ones stay)", JSON.stringify(n.names));
    report(n.about === null, "a2 about(\"cat\") is still null (about() covers catalog ids only)", JSON.stringify(n.about));
    let e = await play(t, "cat");
    let st = await t.page.evaluate(() => ({ playing: window.weirdmode.skits.playing, svg: !!document.querySelector("#weirdmode-skits svg"), sprites: document.querySelectorAll(".wmk-a").length }));
    report(e && e.name === "cat-yarn" && st.playing === "cat-yarn" && !st.svg && st.sprites === 1 && sheetReqs(t).every((u) => /\/skits\/walk\.png$/.test(u)),
      "a3 play(\"cat\") plays the catalog's cat-yarn from its sheet, not the drawing", JSON.stringify(st) + " " + JSON.stringify(e));
    report(t.errors.length === 0, "a4 No page errors", t.errors.join(" | "));
    await t.ctx.close();

    const files = new Map(FILES);
    files.set("skits/yarn-gone.png", 404);
    const t2 = await open(browser, { files, catalog: catalog({ sheets: SHEETS.concat([sheet("yarn-gone", 2, 4, true, { noServe: true })]),
      skits: SKITS.concat([skitOf("cat-yarn", [{ id: "a", sheet: "yarn-gone", height: 32, steps: [move(0, 1, 3000)] }])]) }) });
    await weird(t2);
    e = await play(t2, "cat");
    st = await t2.page.evaluate(() => ({ playing: window.weirdmode.skits.playing, svg: !!document.querySelector("#weirdmode-skits svg") }));
    report(e && st.playing === "cat" && st.svg, "a5 cat-yarn's sheet fails: the drawn cat plays, not another drawn skit", JSON.stringify(st));
    await t2.ctx.close();

    const t3 = await open(browser, { catalog: null });
    await weird(t3, null);
    const v = await t3.page.evaluate(() => ({ ok: window.weirdmode.skits.play("cat"), svg: !!document.querySelector("#weirdmode-skits svg"), playing: window.weirdmode.skits.playing }));
    report(v.ok && v.svg && v.playing === "cat", "a6 No catalog: play(\"cat\") is the drawn cat, as before", JSON.stringify(v));
    await t3.ctx.close();
  }

  // Reduced motion and pause apply to catalog skits as to built-in ones.
  {
    const t = await open(browser, { ctx: { reducedMotion: "reduce" } });
    await weird(t);
    const r = await t.page.evaluate(() => ({ a: window.weirdmode.skits.play("walker"), b: window.weirdmode.skits.play("cat"), layer: !!document.getElementById("weirdmode-skits") }));
    await sleep(500);
    report(r.a === false && r.b === false && !r.layer && sheetReqs(t).length === 0, "r1 Reduced motion: no catalog skit, no built-in skit, no sheet requested", JSON.stringify(r));
    await t.ctx.close();
    const t2 = await open(browser, { pause: true, attrs: ' data-pause=".paused"' });
    await weird(t2);
    const q = await t2.page.evaluate(() => ({ a: window.weirdmode.skits.play("walker"), b: window.weirdmode.skits.play("cat") }));
    report(q.a === false && q.b === false && sheetReqs(t2).length === 0, "r2 data-pause matching: neither kind plays", JSON.stringify(q));
    await t2.ctx.close();
  }

  // Without data-catalog: no catalog, no sheets, the four built-in skits as in 0.12.0.
  {
    const t = await open(browser, { catalog: null, ticker: true });
    await weird(t, null);
    await sleep(2500);
    const n = await t.page.evaluate(() => ({ names: window.weirdmode.skits.names, st: window.weirdmode.catalogState.state, ok: window.weirdmode.skits.play("parade"),
      svg: !!document.querySelector("#weirdmode-skits svg") }));
    report(catReqs(t).length === 0 && sheetReqs(t).length === 0 && t.requests.every((u) => !/\/cat\//.test(u)),
      "n1 No data-catalog: no catalog or sheet request at all", t.requests.filter((u) => u.indexOf(BASE) === 0).map((u) => u.slice(BASE.length)).join(" "));
    report(JSON.stringify(n.names) === JSON.stringify(BUILTIN) && n.st === "off" && n.ok && n.svg, "n2 No data-catalog: the four built-in skits, as before", JSON.stringify(n));
    await t.ctx.close();
  }

  // A catalog without the new keys behaves as 0.12.0; an old format is still refused.
  {
    const plain = catalog();
    delete plain.sheets; delete plain.skits; delete plain.limits;
    const t = await open(browser, { catalog: plain, ticker: true });
    await weird(t, "empty");
    const st = await t.page.evaluate(() => ({ st: window.weirdmode.catalogState, names: window.weirdmode.skits.names }));
    report(st.st.state === "empty" && st.st.skits === 0 && JSON.stringify(st.names) === JSON.stringify(BUILTIN),
      "o1 A catalog without sheets or skits (and no assets): empty, as in 0.12.0; the four built-in skits", JSON.stringify(st));
    const seq = [];
    for (let i = 0; i < 8; i++) {
      await t.page.evaluate(() => { window.__skits = []; document.querySelector("#weirdmode-ticker .wm-kb").click(); });
      seq.push(await t.page.evaluate(() => window.weirdmode.skits.playing));
    }
    report(seq.every((n, i) => BUILTIN.indexOf(n) >= 0 && (i === 0 || n !== seq[i - 1])), "o2 Random picks are built-in ones then, never twice in a row", seq.join(" "));
    await t.ctx.close();
    const t2 = await open(browser, { catalog: Object.assign(catalog(), { version: 2 }) });
    await weird(t2, "unsupported");
    const s2 = await t2.page.evaluate(() => ({ st: window.weirdmode.catalogState.state, names: window.weirdmode.skits.names }));
    report(s2.st === "unsupported" && JSON.stringify(s2.names) === JSON.stringify(BUILTIN), "o3 version 2: refused, skits not read", JSON.stringify(s2));
    await t2.ctx.close();
    const t3 = await open(browser, { catalog: Object.assign(catalog(), { format: "something-else" }) });
    await weird(t3, "unsupported");
    const s3 = await t3.page.evaluate(() => window.weirdmode.catalogState.state);
    report(s3 === "unsupported", "o4 Another format: refused", s3);
    await t3.ctx.close();
  }

  // The home page's Random skit die plays a catalog skit and names it, as plain text.
  {
    const cat = catalog({ skits: [HOSTILE].concat(SKITS.slice(0, 2)) });
    cat.sheets = SHEETS.map((s) => Object.assign({}, s));
    const t = await open(browser, { url: HOME, orange: cat });
    const before = await t.page.evaluate(() => ({ die: document.querySelectorAll('.legend button[data-die="skit"]').length, now: document.getElementById("now-skit").textContent,
      row: document.querySelectorAll("#skit-row, .legend .more").length }));
    report(before.die === 1 && before.now === "" && before.row === 0, "h1 Home page in Normal: one Random skit die, nothing named yet, no skit buttons", JSON.stringify(before));
    await weird(t);
    await sleep(300);
    // Math.random() returning 0 makes the die take the first skit in the list: the catalog's hostile name.
    // The name is read straight after the press: if the skit's sheets are slow it may hand over to a built-in one, which is then named instead.
    const after = await t.page.evaluate(() => { window.weirdmode.skits.stop(); Math.random = () => 0;
      document.querySelector('.legend button[data-die="skit"]').click();
      const n = document.getElementById("now-skit");
      return { first: window.weirdmode.skits.names[0], text: n.textContent, el: n.children.length }; });
    await sleep(800);
    after.pwn = await t.page.evaluate(() => window.__pwn);
    after.later = await t.page.evaluate(() => { const n = document.getElementById("now-skit"); return { text: n.textContent, el: n.children.length, playing: window.weirdmode.skits.playing }; });
    report(after.first === "hostile" && after.text === HOSTILE_NAME.slice(0, 60) && after.el === 0 && after.later.el === 0 && after.later.text !== "" && after.pwn === undefined,
      "h2 Home page in Weird: the Random skit die plays the catalog's skit and names it, as text only", JSON.stringify(after));
    await t.ctx.close();
  }
} finally {
  await browser.close();
}
report(seen.offHost.length === 0, "z1 No request left 127.0.0.1 in any check", seen.offHost.slice(0, 3).join(" "));
console.log(failures ? failures + " FAILED" : "ALL PASS");
process.exit(failures ? 1 : 0);
