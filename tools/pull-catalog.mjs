// Copies a weirdmode catalog (format "weirdmode-catalog", version 1) and the files it names from
// one local folder into another. No network, no dependencies, never deletes anything.
//
//   node tools/pull-catalog.mjs --from <folder> --catalog <catalog file> --to <folder>
//
// --from     the folder the catalog's paths are relative to (for example a hexmachine checkout)
// --catalog  the catalog file to copy (for example <from>/catalog-v1.json)
// --to       where to put the copy; the catalog is written there as catalog-v1.json, last
//
// Every path (file, still, dark.file, dark.still) must pass the catalog path rule: at most 120
// characters, lower-case segments of [a-z0-9._-] that do not start with a dot, no "custom" or
// "figures" segment, ending .png or .gif (still: .png). Each file must match the size and sha256
// the catalog gives. Any failure: exit 1 before anything is written.
//
// Sprite sheets (the optional "sheets" array, since 0.13.0): each file must be "skits/" and then one
// file name of letters, digits, dot, hyphen and underscore, at most 64 characters with its ".png",
// with no control characters; and it too must match the size and sha256 the catalog gives.
import { readFileSync, writeFileSync, mkdirSync, renameSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join, resolve } from "node:path";

function fail(msg) { console.error("pull-catalog: " + msg); process.exit(1); }

const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (a === "--from" || a === "--catalog" || a === "--to") { args[a.slice(2)] = process.argv[++i]; }
  else fail("unknown argument " + a + "\nusage: node tools/pull-catalog.mjs --from <folder> --catalog <file> --to <folder>");
}
if (!args.from || !args.catalog || !args.to) fail("usage: node tools/pull-catalog.mjs --from <folder> --catalog <file> --to <folder>");
const FROM = resolve(args.from), TO = resolve(args.to), CAT = resolve(args.catalog);

const SEG = /^[a-z0-9][a-z0-9._-]*$/;
function pathOk(p, still) {
  if (typeof p !== "string" || !p || p.length > 120) return false;
  const segs = p.split("/");
  for (const s of segs) if (!SEG.test(s) || s === "custom" || s === "figures") return false;
  return still ? /\.png$/.test(p) : /\.(png|gif)$/.test(p);
}

let raw, doc;
try { raw = readFileSync(CAT); } catch (e) { fail("cannot read " + CAT + ": " + e.message); }
if (raw.length > 262144) fail("catalog is " + raw.length + " bytes; the limit is 262144");
try { doc = JSON.parse(raw.toString("utf8")); } catch (e) { fail("catalog is not JSON: " + e.message); }
if (!doc || doc.format !== "weirdmode-catalog" || doc.version !== 1) fail("not a weirdmode-catalog version 1 file");
if (!Array.isArray(doc.assets)) fail("catalog has no assets array");

// Every file to copy: { path, bytes, sha256 }. A still has no size or hash in the catalog, so it
// is checked only for its path and PNG signature.
const jobs = [];
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
function want(where, f, still) {
  if (!f || typeof f !== "object") return;
  if (!pathOk(f.file, false)) fail(where + ": bad path " + JSON.stringify(f.file));
  jobs.push({ where, path: f.file, bytes: f.bytes, sha256: f.sha256 });
  if (f.still !== undefined) {
    if (!pathOk(f.still, true)) fail(where + ": bad still path " + JSON.stringify(f.still));
    jobs.push({ where: where + " still", path: f.still, png: true });
  }
}
doc.assets.forEach((a, i) => {
  const where = "asset " + i + " (" + (a && a.id) + ")";
  if (!a || a.public !== true) fail(where + ": not public");
  want(where, a, false);
  if (a.dark !== undefined) want(where + " dark", a.dark, false);
});

const SHEET = /^skits\/[A-Za-z0-9][A-Za-z0-9._-]{0,59}\.png$/;
if (doc.sheets !== undefined) {
  if (!Array.isArray(doc.sheets)) fail("catalog's sheets is not an array");
  doc.sheets.forEach((sh, i) => {
    const where = "sheet " + i + " (" + (sh && sh.id) + ")";
    const f = sh && sh.file;
    if (typeof f !== "string" || /[\u0000-\u001f\u007f-\u009f]/.test(f) || !SHEET.test(f) || f.indexOf("..") >= 0) fail(where + ": bad sheet path " + JSON.stringify(f));
    if (!Number.isInteger(sh.bytes) || sh.bytes < 1 || typeof sh.sha256 !== "string") fail(where + ": no bytes or sha256");
    jobs.push({ where, path: f, bytes: sh.bytes, sha256: sh.sha256, sheet: true });
  });
}

const data = new Map();
for (const j of jobs) {
  if (data.has(j.path)) continue;
  const src = join(FROM, j.path);
  let buf;
  try { buf = readFileSync(src); } catch (e) { fail(j.where + ": cannot read " + src); }
  if ((j.png || j.sheet) && !buf.subarray(0, 8).equals(PNG)) fail(j.where + ": " + j.path + " is not a PNG");
  if (j.png) { if (!buf.subarray(0, 8).equals(PNG)) fail(j.where + ": " + j.path + " is not a PNG"); }
  else {
    if (buf.length !== j.bytes) fail(j.where + ": " + j.path + " is " + buf.length + " bytes; the catalog says " + j.bytes);
    const h = createHash("sha256").update(buf).digest("hex");
    if (h !== j.sha256) fail(j.where + ": " + j.path + " sha256 " + h + " does not match the catalog");
  }
  data.set(j.path, buf);
}

// All checks passed: copy the files, then the catalog last (temp file, then rename).
for (const [p, buf] of data) {
  const dst = join(TO, p);
  mkdirSync(dirname(dst), { recursive: true });
  if (existsSync(dst) && readFileSync(dst).equals(buf)) { console.log("same   " + p); continue; }
  writeFileSync(dst + ".tmp-pull", buf);
  renameSync(dst + ".tmp-pull", dst);
  console.log("copied " + p);
}
mkdirSync(TO, { recursive: true });
const out = join(TO, "catalog-v1.json");
writeFileSync(out + ".tmp-pull", raw);
renameSync(out + ".tmp-pull", out);
console.log("copied catalog-v1.json (" + doc.assets.length + " assets, " + (doc.sheets ? doc.sheets.length : 0) + " sheets, " + data.size + " files)");
