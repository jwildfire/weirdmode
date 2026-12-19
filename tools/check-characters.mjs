// Browser checks for a catalog's characters file (weirdmode 0.16.2). Starts nothing itself: serve
// this folder, then run
//   node tools/check-characters.mjs [base-url]          (default http://127.0.0.1:4897/)
// Fixtures in test/characters/, byte for byte copies of the Hex Machine's contract fixtures:
//   characters-v1.json    sha256 8b7593df4cc8a0da366c46bd7c26b5155a30f792eadd887e9720049fd13602b9
//   fixture-catalog.json  sha256 b5a8e48311cc6c3bd0919594de8939c9b7f56781eb105b6487cef332013c4ba1
// The catalog's pictures are answered from test/catalog/; the two sheets and sprites/orange-cutout.png,
// which are not there, are answered with a 1x1 PNG made here.
// Needs Playwright with Chromium; point WEIRDMODE_PLAYWRIGHT at a node_modules folder that has it.
// Optional:
//   WEIRDMODE_CONTRACT          the contract folder: each hostile file is also put to
//                               python3 -I validate-characters.py, and the two verdicts compared
//   WEIRDMODE_REAL_CHARACTERS   a folder with a real characters-v1.json and catalog-v1.json: one more
//                               block checks that they load (nothing of them is written anywhere)
// Every request to a host other than 127.0.0.1 is aborted and counted, except where a check answers
// it itself. Prints PASS/FAIL lines, exits non-zero on any failure.
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { createHash } from "node:crypto";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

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
const PAGE = BASE + "test/characters.html";
const DIR = BASE + "test/characters/";
const CHARS_URL = DIR + "characters-v1.json";
const CAT_URL = DIR + "fixture-catalog.json";
const CHARS_TEXT = readFileSync(join(root, "test", "characters", "characters-v1.json"), "utf8");
const CAT_TEXT = readFileSync(join(root, "test", "characters", "fixture-catalog.json"), "utf8");
const FIX = JSON.parse(CHARS_TEXT), CAT = JSON.parse(CAT_TEXT);
const SHA = { chars: "8b7593df4cc8a0da366c46bd7c26b5155a30f792eadd887e9720049fd13602b9", cat: "b5a8e48311cc6c3bd0919594de8939c9b7f56781eb105b6487cef332013c4ba1" };
const PNG1 = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==", "base64");
const SLOTS = ["chr-sit", "chr-santa", "chr-wave", "chr-sheet", "chr-nobody"];

let failures = 0;
function report(ok, name, detail) {
  if (!ok) failures++;
  console.log((ok ? "PASS " : "FAIL ") + name + (detail ? " (" + detail + ")" : ""));
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clone = (o) => JSON.parse(JSON.stringify(o));
const sha256 = (s) => createHash("sha256").update(s).digest("hex");

// One context and page. opts: chars (body text for characters-v1.json, or a route function),
// script (rewrites the page's script tag), init (a script run before the page's own), ctx, url.
// Playwright's WebKit stalls in page.goto after about 60 contexts in one browser process, so there the
// browser is relaunched every 30 contexts. (`browser` below is the shared, current one.)
let opened = 0;
async function open(_browser, opts = {}) {
  if (ENGINE === "webkit" && ++opened % 30 === 0) { await browser.close(); browser = await chromium.launch(launchOptions()); }
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 1000, height: 800 } }, opts.ctx || {}));
  const t = { ctx, requests: [], errors: [], infos: [], offHost: [], netlog: 0 };
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1[:\/])/, (r) => {
    const u = r.request().url();
    if (opts.other) return opts.other(r);
    if (/^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(u)) return r.fulfill({ status: 200, contentType: "text/css", body: "" });
    t.offHost.push(u);
    return r.abort();
  });
  // Catalog pictures: from test/catalog/, or a 1x1 PNG where there is no copy.
  await ctx.route(/\/test\/characters\/(?!characters-v1\.json|fixture-catalog\.json|real\/)[^?#]+$/, async (r) => {
    const rel = r.request().url().replace(/^.*\/test\/characters\//, "");
    const f = join(root, "test", "catalog", rel);
    if (/^[a-z0-9\/._-]+$/.test(rel) && !rel.includes("..") && existsSync(f)) return r.fulfill({ status: 200, body: readFileSync(f), contentType: /\.gif$/.test(rel) ? "image/gif" : "image/png" });
    return r.fulfill({ status: 200, body: PNG1, contentType: "image/png" });
  });
  if (opts.chars !== undefined) {
    await ctx.route(/\/characters-v1\.json(\?|$)/, typeof opts.chars === "function" ? opts.chars
      : (r) => r.fulfill({ status: 200, contentType: "application/json", body: opts.chars }));
  }
  if (opts.script) {
    await ctx.route(/\/test\/characters\.html$/, async (route) => {
      const res = await route.fetch();
      await route.fulfill({ response: res, body: opts.script(await res.text()), headers: Object.assign({}, res.headers(), { "content-type": "text/html" }) });
    });
  }
  if (opts.init) await ctx.addInitScript(opts.init);
  const page = await ctx.newPage();
  t.page = page;
  page.on("request", (r) => t.requests.push(r.url()));
  page.on("console", (m) => {
    if (m.type() === "error" && netLine(m.text())) t.netlog++;
    else if (m.type() === "error") t.errors.push(m.text());
    if (m.type() === "info") t.infos.push(m.text());
  });
  page.on("pageerror", (e) => t.errors.push(String(e)));
  await page.goto(opts.url || PAGE, { waitUntil: "load" });
  await page.waitForFunction(() => window.weirdmode && window.weirdmode.set);
  return t;
}
const chrReqs = (t) => t.requests.filter((u) => /characters-v1\.json/.test(u));
const catReqs = (t) => t.requests.filter((u) => /fixture-catalog\.json|catalog-v1\.json/.test(u));
const cstate = (page) => page.evaluate(() => window.weirdmode.charactersState);
async function settle(page) {
  await page.waitForFunction(() => ["off", "loading"].indexOf(window.weirdmode.charactersState.state) < 0, null, { timeout: 15000 });
  await sleep(400);
  return cstate(page);
}
async function weird(t) {
  await t.page.evaluate(() => window.weirdmode.set("weird"));
  return settle(t.page);
}
const slots = (page) => page.evaluate((ids) => {
  const o = {};
  ids.forEach((id) => { const e = document.getElementById(id); o[id] = { html: e.outerHTML, src: e.getAttribute("src"), alt: e.getAttribute("alt"), asset: e.getAttribute("data-weirdmode-asset") }; });
  return o;
}, SLOTS);

// Hostile files: [name, text of the file, what weirdmode should say (state, reason)].
function mut(f) { const d = clone(FIX); f(d); return JSON.stringify(d, null, 2); }
const clip0 = (d) => d.characters[0].clips[0];
const HOSTILE = [
  ["wrong format", mut((d) => { d.format = "weirdmode-characters"; })],
  ["wrong version", mut((d) => { d.version = 2; })],
  ["over 65,536 bytes", JSON.stringify(FIX, null, 2) + " ".repeat(65537 - JSON.stringify(FIX, null, 2).length), "failed", "too-large"],
  ["not JSON", "{\"format\": ", "failed", "not-json"],
  ["an array", "[]"],
  ["id constructor", mut((d) => { d.characters[0].id = "constructor"; d.cast = {}; })],
  ["id __proto__", mut((d) => { d.characters[0].id = "__proto__"; d.cast = {}; })],
  ["cast key __proto__", CHARS_TEXT.replace('"cast": {', '"cast": { "__proto__": { "x": ["orange"] },')],
  ["prop id then", mut((d) => { d.props[0].id = "then"; })],
  ["look tostring", mut((d) => { clip0(d).look = "tostring"; })],
  ["unknown asset", mut((d) => { clip0(d).asset = "no-such-asset"; })],
  ["unknown sheet", mut((d) => { d.props[0].clips[0].sheet = "no-such-sheet"; })],
  ["both asset and sheet", mut((d) => { clip0(d).sheet = "fish-jump"; })],
  ["neither asset nor sheet", mut((d) => { delete clip0(d).asset; })],
  ["a state not in the list", mut((d) => { clip0(d).state = "dance"; })],
  ["states not an array", mut((d) => { d.states = "sit stand"; })],
  ["an empty states list", mut((d) => { d.states = []; })],
  ["a duplicate word in the states list", mut((d) => { d.states.push("sit"); })],
  ["a states word failing the id pattern", mut((d) => { d.states.push("Pounce"); })],
  ["a states word over 32 characters", mut((d) => { d.states.push("a".repeat(33)); })],
  ["65 states words", mut((d) => { d.states = ["sit", "cast", "jump"]; for (let i = 0; i < 62; i++) d.states.push("w" + i); })],
  ["a states word constructor", mut((d) => { d.states.push("constructor"); })],
  ["a state that is a list holding a word", mut((d) => { d.props[0].clips[0].state = [d.props[0].clips[0].state]; })],
  ["a then that is a list holding a word", mut((d) => { d.props[0].clips[0].then = ["stand"]; })],
  ["a then not in the file's own list", mut((d) => { d.states = d.states.filter((w) => w !== "stand"); d.props[0].clips[0].then = "stand"; })],
  ["<script> in a name", mut((d) => { d.characters[0].name = "<script>alert(1)</script>"; })],
  ["<script> in an alt", mut((d) => { d.characters[0].alt = "Orange <script>"; })],
  [":// in text", mut((d) => { d.props[0].alt = "see javascript://x"; })],
  ["a slash in a key", mut((d) => { d.cast.assets["a/b"] = ["orange"]; })],
  ["a control character", mut((d) => { d.credit = "Orange\u0007"; })],
  ["feet outside the picture", mut((d) => { clip0(d).feet = [300, 10]; })],
  ["feet outside a sheet cell", mut((d) => { d.characters[0].clips[1].feet = [10, 96]; })],
  ["feet not whole", mut((d) => { clip0(d).feet = [1.5, 10]; })],
  ["then on a still clip", mut((d) => { clip0(d).then = "stand"; })],
  ["then names its own state", mut((d) => { d.props[0].clips[0].then = "jump"; })],
  ["then names a state the owner lacks", mut((d) => { d.props[0].clips[0].then = "sit"; })],
  ["then not in the list", mut((d) => { d.props[0].clips[0].then = "dance"; })],
  ["too many clips (129)", mut((d) => { const c = clip0(d); d.characters[0].clips = []; for (let i = 0; i < 129; i++) d.characters[0].clips.push(Object.assign({}, c, { look: "l" + i })); })],
  ["no clips", mut((d) => { d.props[0].clips = []; })],
  ["a wrong play", mut((d) => { clip0(d).play = "loop"; })],
  ["a state without plain", mut((d) => { clip0(d).look = "santa"; })],
  ["a picture used twice", mut((d) => { d.props[0].clips.push({ state: "sit", look: "plain", asset: "pose-sit", play: "still", scale: "large", travels: false }); })],
  ["a duplicate id across characters and props", mut((d) => { d.props[0].id = "orange"; })],
  ["a sheet neither used nor unclassified", mut((d) => { d.props = []; })],
  ["a cast entry for a character picture", mut((d) => { d.cast.assets["pose-sit"] = ["orange"]; })],
  ["a cast naming a prop", mut((d) => { d.cast.assets["gif-walk"] = ["fish"]; })],
  ["an unknown cast kind", mut((d) => { d.cast.people = {}; })],
  ["an unknown field", mut((d) => { clip0(d).color = "red"; })],
  ["a missing field", mut((d) => { delete d.license; })],
  ["stride without travels", mut((d) => { clip0(d).stride = 10; })],
  ["a home that is not https", mut((d) => { d.home = "http://example.com/"; })],
  ["a bad date", mut((d) => { d.updated = "2026-13-01"; })],
  ["a bad catalog file", mut((d) => { d.catalog.file = "../catalog.json"; })],
  ["a wrong sha256", mut((d) => { d.catalog.sha256 = "0".repeat(64); }), "stale", "sha256"],
];

// The Python validator's verdict on one file (true: valid), or null when it was not run.
let TMP = null;
function pyVerdict(text) {
  const c = process.env.WEIRDMODE_CONTRACT;
  if (!c) return null;
  if (!TMP) { TMP = mkdtempSync(join(tmpdir(), "wm-chars-")); writeFileSync(join(TMP, "fixture-catalog.json"), CAT_TEXT); }
  writeFileSync(join(TMP, "mutated.json"), text);
  const r = spawnSync("python3", ["-I", join(resolve(c), "validate-characters.py"), "mutated.json", "fixture-catalog.json"], { cwd: TMP, encoding: "utf8" });
  if (r.error) return null;
  return r.status === 0;
}

let browser = await chromium.launch(launchOptions());
try {
  // c1 Fixture copies
  report(sha256(CHARS_TEXT) === SHA.chars && sha256(CAT_TEXT) === SHA.cat, "c1 Fixtures: test/characters/ holds the contract fixtures byte for byte");
  report(FIX.catalog.sha256 === SHA.cat, "c1 Fixtures: the characters file names the catalog copy's sha256");

  // c2 Normal: nothing fetched
  {
    const t = await open(browser);
    await sleep(1500);
    const s = await cstate(t.page), sl = await slots(t.page);
    report(chrReqs(t).length === 0 && catReqs(t).length === 0, "c2 Normal: no catalog or characters request", chrReqs(t).concat(catReqs(t)).join(", "));
    report(s.state === "off" && s.count === 0, "c2 Normal: charactersState is off", JSON.stringify(s));
    report(await t.page.evaluate(() => window.weirdmode.characters().length === 0 && window.weirdmode.clip("orange", "sit") === null), "c2 Normal: characters() is empty and clip() null");
    await sleep(800);
    report(chrReqs(t).length === 0, "c2 Normal: asking characters() in Normal fetches nothing");
    report(sl["chr-sit"].src === "catalog/orange-cutout.png" && !sl["chr-sit"].asset, "c2 Normal: slots keep their own pictures");
    await t.ctx.close();
  }

  // c3 No catalog: nothing fetched, in Weird, even when asked
  {
    const t = await open(browser, { script: (h) => h.replace(/ data-catalog="[^"]*"/, "") });
    await t.page.evaluate(() => { window.weirdmode.set("weird"); window.weirdmode.characters(); window.weirdmode.clip("orange", "sit"); });
    await sleep(1500);
    const s = await cstate(t.page);
    report(chrReqs(t).length === 0 && catReqs(t).length === 0 && s.state === "off", "c3 No catalog: nothing fetched in Weird, state off", JSON.stringify(s));
    await t.ctx.close();
  }

  // c4 A catalog but nothing that wants characters: no characters request
  {
    const t = await open(browser, { script: (h) => h.replace(/data-weirdmode-character=/g, "data-x=") });
    await t.page.evaluate(() => window.weirdmode.set("weird"));
    await sleep(1500);
    report(chrReqs(t).length === 0, "c4 Unasked: no slot and no call, no characters request");
    await t.ctx.close();
  }

  // c5 The fixture loads; sha checked; API
  {
    const t = await open(browser);
    const before = await slots(t.page);
    const s = await weird(t);
    report(s.state === "ready" && s.checked === "sha256" && s.count === 2 && s.reason === null, "c5 Load: fixture ready, sha256 checked, 2 owners", JSON.stringify(s));
    report(chrReqs(t).length === 1 && chrReqs(t)[0] === CHARS_URL, "c5 Load: one request, beside the catalog", chrReqs(t).join(", "));
    report(t.errors.length === 0 && t.offHost.length === 0, "c5 Load: no console errors, nothing off host", t.errors.concat(t.offHost).join(" | "));
    const cs = await t.page.evaluate(() => window.weirdmode.characters());
    report(JSON.stringify(cs) === JSON.stringify([
      { id: "orange", name: FIX.characters[0].name, alt: FIX.characters[0].alt, kind: "character", states: ["sit", "cast"], looks: ["plain"] },
      { id: "fish", name: FIX.props[0].name, alt: FIX.props[0].alt, kind: "prop", states: ["jump"], looks: ["plain"] }]),
      "c5 characters(): id, name, alt, kind, states, looks", JSON.stringify(cs));
    const deep = await t.page.evaluate(() => { const a = window.weirdmode.characters(); a[0].states.push("x"); a[0].name = "y"; const b = window.weirdmode.characters(); return b[0].states.length === 2 && b[0].name !== "y"; });
    report(deep, "c5 characters(): a copy each call");
    const c = await t.page.evaluate(() => [window.weirdmode.clip("orange", "sit"), window.weirdmode.clip("orange", "sit", "santa"), window.weirdmode.clip("orange", "wave"),
      window.weirdmode.clip("nobody", "sit"), window.weirdmode.clip("orange", "cast"), window.weirdmode.clip("constructor", "sit"), window.weirdmode.clip("orange", "__proto__")]);
    report(c[0] && c[0].asset === "pose-sit" && c[0].url === DIR + "sprites/pose-sit.png" && c[0].width === 300 && c[0].height === 330 &&
      c[0].play === "still" && c[0].scale === "large" && JSON.stringify(c[0].feet) === "[150,286]", "c5 clip(): asset clip with address and size", JSON.stringify(c[0]));
    report(JSON.stringify(c[1]) === JSON.stringify(c[0]), "c5 clip(): an unknown look falls back to plain");
    report(c[2] === null && c[3] === null && c[5] === null && c[6] === null, "c5 clip(): unknown state, owner or trap names give null");
    report(c[4] && c[4].sheet === "fisher-cast" && c[4].url === DIR + "skits/fisher-cast.png" && c[4].cellWidth === 102 && c[4].cellHeight === 96 &&
      c[4].frames === 4 && c[4].loop === true && c[4].faces === "right", "c5 clip(): sheet clip with sheet address and frames", JSON.stringify(c[4]));
    const cp = await t.page.evaluate(() => { const a = window.weirdmode.clip("orange", "sit"); a.feet[0] = 1; a.url = "x"; const b = window.weirdmode.clip("orange", "sit"); return b.feet[0] === 150 && b.url !== "x"; });
    report(cp, "c5 clip(): a copy each call");

    // c6 The slot
    const w = await slots(t.page);
    const alt = CAT.assets.find((a) => a.id === "pose-sit").alt;
    report(w["chr-sit"].src === DIR + "sprites/pose-sit.png" && w["chr-sit"].alt === alt && w["chr-sit"].asset === "pose-sit", "c6 Slot: shows the clip's picture and its alt in Weird", JSON.stringify(w["chr-sit"]));
    report(w["chr-santa"].src === DIR + "sprites/pose-sit.png", "c6 Slot: an unknown look shows plain");
    report(w["chr-wave"].html === before["chr-wave"].html && w["chr-sheet"].html === before["chr-sheet"].html && w["chr-nobody"].html === before["chr-nobody"].html,
      "c6 Slot: no clip, a sheet clip or no such character keep their own picture untouched");
    report(!/tabindex|role=|aria-label/.test(w["chr-sit"].html), "c6 Slot: not made a button");
    await t.page.evaluate(() => window.weirdmode.set("normal"));
    await sleep(300);
    const n = await slots(t.page);
    report(SLOTS.every((id) => n[id].html === before[id].html), "c6 Normal: every slot restored byte for byte", SLOTS.filter((id) => n[id].html !== before[id].html).join(", "));
    await t.page.evaluate(() => window.weirdmode.set("weird"));
    await sleep(400);
    await t.page.evaluate(() => { document.getElementById("chr-sit").setAttribute("data-state", "cast"); window.weirdmode.refresh(); });
    await sleep(300);
    const r1 = await slots(t.page);
    await t.page.evaluate(() => { document.getElementById("chr-wave").setAttribute("data-state", "sit"); document.getElementById("chr-sit").setAttribute("data-state", "sit"); window.weirdmode.refresh(); });
    await sleep(400);
    const r2 = await slots(t.page);
    report(r1["chr-sit"].html === before["chr-sit"].html.replace('data-weirdmode-character="orange"', 'data-weirdmode-character="orange" data-state="cast"'),
      "c6 refresh(): a state with only a sheet puts the slot's own picture back", r1["chr-sit"].html);
    report(r2["chr-sit"].src === DIR + "sprites/pose-sit.png" && r2["chr-wave"].src === DIR + "sprites/pose-sit.png" && r2["chr-wave"].alt === alt,
      "c6 refresh(): changed data-state is picked up");
    await t.ctx.close();
  }

  // c7 Reduced motion and a dark page: the same slot machinery (object form, so the catalog can carry a dark copy)
  {
    const t = await open(browser, { script: (h) => h.replace(/ data-catalog="[^"]*"/, ' data-theme="dark"'), ctx: { reducedMotion: "reduce" } });
    const r = await t.page.evaluate(([cat, chars, base]) => {
      const c = JSON.parse(cat), a = c.assets.find((x) => x.id === "pose-sit");
      a.dark = { file: "stickers/sleep-space.png", width: 256, height: 290, bytes: 88636 };
      window.weirdmode.catalog(c, base, JSON.parse(chars));
      window.weirdmode.set("weird");
      return window.weirdmode.charactersState;
    }, [CAT_TEXT, CHARS_TEXT, CAT_URL]);
    await sleep(600);
    const w = await slots(t.page);
    report(r.state === "ready" && r.checked === "unchecked", "c7 Object form: catalog(object, base, characters) is ready, unchecked", JSON.stringify(r));
    report(w["chr-sit"].src === DIR + "stickers/sleep-space.png", "c7 Dark page: the slot shows the dark copy", w["chr-sit"].src);
    report(chrReqs(t).length === 0, "c7 Object form: nothing fetched");
    const bad = await t.page.evaluate(() => window.weirdmode.catalog());
    report(bad.state === "ready", "c7 Object form: catalog stays ready");
    await t.ctx.close();
  }
  {
    const t = await open(browser, { script: (h) => h.replace(/ data-catalog="[^"]*"/, "") });
    const r = await t.page.evaluate(([cat, base]) => {
      window.weirdmode.catalog(JSON.parse(cat), base, { format: "nope" });
      return [window.weirdmode.charactersState, window.weirdmode.catalogState.state];
    }, [CAT_TEXT, CAT_URL]);
    report(r[0].state === "failed" && r[0].reason === "invalid" && r[1] === "ready", "c7 Object form: a bad third argument fails, catalog ready", JSON.stringify(r));
    await t.ctx.close();
  }

  // c8 No crypto.subtle: unchecked
  {
    const t = await open(browser, { init: () => { try { Object.defineProperty(window.crypto, "subtle", { value: undefined }); } catch (e) {} } });
    const s = await weird(t);
    report(s.state === "ready" && s.checked === "unchecked", "c8 No crypto.subtle: ready, unchecked", JSON.stringify(s));
    await t.ctx.close();
  }

  // c9 404: none, catalog ready, no console error from weirdmode
  {
    const t = await open(browser, { chars: (r) => r.fulfill({ status: 404, contentType: "text/plain", body: "no" }) });
    const s = await weird(t);
    const cat = await t.page.evaluate(() => window.weirdmode.catalogState.state);
    report(s.state === "none" && s.reason === "http-404", "c9 404: state none", JSON.stringify(s));
    report(cat === "ready", "c9 404: catalog still ready");
    report(t.errors.length === 0 && !t.infos.some((m) => /characters/.test(m)), "c9 404: no console error or note from weirdmode", t.errors.join(" | "));
    const w = await slots(t.page);
    report(w["chr-sit"].src === "catalog/orange-cutout.png", "c9 404: slots keep their own pictures");
    await t.ctx.close();
  }
  {
    const t = await open(browser, { chars: (r) => r.abort() });
    const s = await weird(t);
    report(s.state === "failed" && s.reason === "network" && (await t.page.evaluate(() => window.weirdmode.catalogState.state)) === "ready", "c9 Network error: failed, network; catalog ready", JSON.stringify(s));
    await t.ctx.close();
  }
  {
    const t = await open(browser, { chars: (r) => r.fulfill({ status: 500, body: "x" }) });
    const s = await weird(t);
    report(s.state === "failed" && s.reason === "http-500", "c9 Server error: failed, http-500", JSON.stringify(s));
    await t.ctx.close();
  }

  // c10 Hostile files
  const disagree = [];
  for (const [name, text, wantState, wantReason] of HOSTILE) {
    const t = await open(browser, { chars: text });
    const s = await weird(t);
    const ws = wantState || "failed", wr = wantReason || "invalid";
    const w = await slots(t.page);
    const cat = await t.page.evaluate(() => window.weirdmode.catalogState.state);
    const none = await t.page.evaluate(() => window.weirdmode.characters().length === 0 && window.weirdmode.clip("orange", "sit") === null);
    report(s.state === ws && s.reason === wr && s.count === 0 && cat === "ready" && none && w["chr-sit"].src === "catalog/orange-cutout.png" && t.errors.length === 0,
      "c10 Hostile: " + name + " gives " + ws + " (" + wr + "), nothing used", JSON.stringify(s) + (t.errors.length ? " " + t.errors.join(" | ") : ""));
    const py = pyVerdict(text);
    if (py !== null && py !== false) disagree.push(name + ": validate-characters.py accepts it");
    await t.ctx.close();
  }
  // The UTF-8 case: 65,536 or fewer characters but more bytes.
  {
    const base = mut((d) => { d.title = "é".repeat(40); });
    const pad = 65536 - base.length - 40; // 40 two-byte letters already counted once
    const text = base.replace(/\n}\s*$/, "\n}" + " ".repeat(pad + 20));
    const t = await open(browser, { chars: text });
    const s = await weird(t);
    report(text.length <= 65536 && Buffer.byteLength(text) > 65536 && s.state === "failed" && s.reason === "too-large",
      "c10 Hostile: over 65,536 bytes in UTF-8 (fewer characters) is too large", text.length + " chars, " + Buffer.byteLength(text) + " bytes, " + JSON.stringify(s));
    await t.ctx.close();
  }
  // Accepted files. The Python validator (WEIRDMODE_CONTRACT) still demands the fixed 26 words, so it
  // rejects these by design: they are never put to it.
  {
    const accept = [
      ["a states list that adds pounce and type, with a clip using pounce", (d) => { d.states.push("pounce", "type"); d.props[0].clips[0].state = "pounce"; }, "fish", "pounce"],
      ["a states list in a different order", (d) => { d.states = d.states.slice(1).concat(d.states[0]); }, "orange", "cast"],
      ["a shorter states list that covers every clip", (d) => { d.states = ["jump", "sit", "cast"]; }, "orange", "sit"]];
    for (const [name, f, who, st] of accept) {
      const t = await open(browser, { chars: mut(f) });
      const s = await weird(t);
      const got = await t.page.evaluate(([w, x]) => ({ clip: window.weirdmode.clip(w, x), all: window.weirdmode.characters() }), [who, st]);
      const listed = got.all.some((o) => o.id === who && o.states.indexOf(st) >= 0);
      report(s.state === "ready" && s.reason === null && s.count === 2 && got.clip && got.clip.state === st && listed && t.errors.length === 0,
        "c10 Accepted: " + name + " loads to ready, clip() and characters() show " + st, JSON.stringify(s) + " " + JSON.stringify(got.clip) + (t.errors.length ? " " + t.errors.join(" | ") : ""));
      await t.ctx.close();
    }
  }
  // The control: the fixture itself is valid to both.
  const pyFix = pyVerdict(CHARS_TEXT);
  if (pyFix !== null) {
    report(pyFix === true, "c10 Cross-check: validate-characters.py accepts the fixture");
    report(disagree.length === 0, "c10 Cross-check: validate-characters.py rejects every hostile file weirdmode rejects", disagree.join("; "));
  } else console.log("NOTE c10 Cross-check not run (set WEIRDMODE_CONTRACT and have python3)");

  // c11 A redirect to another origin. The browser follows a redirect past Playwright's routes, so the
  // other origin is a server on another port of 127.0.0.1, run here for this check only.
  {
    const srv = createServer((q, s) => { s.writeHead(200, { "content-type": "application/json", "access-control-allow-origin": "*" }); s.end(CHARS_TEXT); });
    await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
    const other = "http://127.0.0.1:" + srv.address().port + "/characters-v1.json";
    // Playwright's WebKit refuses route.fulfill with a 3xx, so there a second real server does the redirect and the route sends the request to it.
    const redir = createServer((q, s) => { s.writeHead(302, { location: other, "access-control-allow-origin": "*" }); s.end(); });
    await new Promise((ok) => redir.listen(0, "127.0.0.1", ok));
    const redirUrl = "http://127.0.0.1:" + redir.address().port + "/characters-v1.json";
    const t = await open(browser, {
      chars: (r) => r.request().url() !== CHARS_URL ? r.continue()
        : ENGINE === "webkit" ? r.continue({ url: redirUrl }) : r.fulfill({ status: 302, headers: { location: other }, body: "" }),
    });
    const s = await weird(t);
    srv.close(); redir.close();
    report(s.state === "failed" && s.reason === "redirect" && s.count === 0, "c11 Redirect to another origin: failed, redirect, not used", JSON.stringify(s));
    await t.ctx.close();
  }

  // c12 A catalog on another origin: the characters file is read from that origin's folder, never the page's
  {
    const port = new URL(BASE).port, OTHER = "http://localhost:" + port + "/test/characters/";
    const t = await open(browser, {
      script: (h) => h.replace(/data-catalog="[^"]*"/, 'data-catalog="' + OTHER + 'fixture-catalog.json"'),
      other: (r) => {
        const u = r.request().url();
        const body = /fixture-catalog\.json$/.test(u) ? CAT_TEXT : /characters-v1\.json$/.test(u) ? CHARS_TEXT : null;
        return body === null ? r.fulfill({ status: 200, body: PNG1, contentType: "image/png" })
          : r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body });
      },
    });
    const s = await weird(t);
    report(s.state === "ready" && chrReqs(t).length === 1 && chrReqs(t)[0] === OTHER + "characters-v1.json",
      "c12 Cross-origin catalog: characters read from the catalog's own folder only", JSON.stringify(s) + " " + chrReqs(t).join(", "));
    await t.ctx.close();
  }

  // c13 Optional: the real files
  if (process.env.WEIRDMODE_REAL_CHARACTERS) {
    const d = resolve(process.env.WEIRDMODE_REAL_CHARACTERS);
    const rc = readFileSync(join(d, "characters-v1.json"), "utf8"), rk = readFileSync(join(d, "catalog-v1.json"), "utf8");
    const want = JSON.parse(rc), n = want.characters.length + want.props.length;
    const t = await open(browser, {
      script: (h) => h.replace(/data-catalog="[^"]*"/, 'data-catalog="characters/real/catalog-v1.json"'),
      chars: (r) => r.fulfill({ status: 200, contentType: "application/json", body: rc }),
    });
    await t.ctx.route(/\/test\/characters\/real\/catalog-v1\.json$/, (r) => r.fulfill({ status: 200, contentType: "application/json", body: rk }));
    await t.ctx.route(/\/test\/characters\/real\/(?!catalog-v1\.json|characters-v1\.json)/, (r) => r.fulfill({ status: 200, body: PNG1, contentType: "image/png" }));
    await t.page.reload({ waitUntil: "load" });
    await t.page.waitForFunction(() => window.weirdmode && window.weirdmode.set);
    const s = await weird(t);
    const cs = await t.page.evaluate(() => window.weirdmode.characters());
    report(s.state === "ready" && s.checked === "sha256" && cs.length === n, "c13 Real files: ready, sha256 checked, " + n + " owners", JSON.stringify(s));
    await t.ctx.close();
  } else console.log("NOTE c13 Real files not checked (WEIRDMODE_REAL_CHARACTERS not set)");
} finally {
  await browser.close();
}
console.log(failures ? failures + " FAILED" : "ALL PASSED");
process.exit(failures ? 1 : 0);
