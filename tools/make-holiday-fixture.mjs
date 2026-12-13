// Makes the holiday test fixture: test/catalog/catalog-holiday.json (the assets of
// catalog-v1.json plus placeholders tagged "holiday") and tiny code-drawn PNGs in
// test/catalog/holiday/. Placeholders only, for tools/check-packs.mjs; no real pictures.
//   node tools/make-holiday-fixture.mjs
// Three tagged pictures for character, hex, header, footer and scene; two for background, so
// that type shows the fallback (fewer than three tagged: its usual pictures).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { deflateSync } from "node:zlib";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dir = join(root, "test", "catalog");
mkdirSync(join(dir, "holiday"), { recursive: true });

const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc = (b) => { let c = -1; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
function chunk(type, data) {
  const t = Buffer.from(type), len = Buffer.alloc(4), sum = Buffer.alloc(4);
  len.writeUInt32BE(data.length); sum.writeUInt32BE(crc(Buffer.concat([t, data])));
  return Buffer.concat([len, t, data, sum]);
}
// An RGB picture: stripes of two colors with a small square, so each placeholder is distinct.
function png(w, h, a, b, seed) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0;
    for (let x = 0; x < w; x++) {
      const inSq = Math.abs(x - w / 2) < h / 4 && Math.abs(y - h / 2) < h / 4;
      const c = inSq ? [255, 255, 255] : ((x + y + seed * 3) >> 3) % 2 ? a : b;
      c.forEach((v, i) => { raw[y * (w * 3 + 1) + 1 + x * 3 + i] = v; });
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

const RED = [196, 30, 58], GREEN = [22, 120, 64], GOLD = [212, 160, 23], ICE = [120, 190, 230], NAVY = [24, 36, 80];
const SIZES = { character: [48, 52], hex: [48, 56], header: [96, 24], footer: [96, 24], scene: [80, 48], background: [64, 40] };
const PLAN = { character: 3, hex: 3, header: 3, footer: 3, scene: 3, background: 2 };
const NAMES = ["Snow", "Lights", "New Year"];
const PAIRS = [[RED, GREEN], [ICE, NAVY], [GOLD, NAVY]];

const base = JSON.parse(readFileSync(join(dir, "catalog-v1.json"), "utf8"));
const out = Object.assign({}, base, { name: "orange-holiday-fixture", title: "Holiday test fixture", assets: base.assets.slice() });
for (const [type, n] of Object.entries(PLAN)) {
  for (let i = 0; i < n; i++) {
    const [w, h] = SIZES[type], file = "holiday/" + type + "-" + (i + 1) + ".png";
    const bytes = png(w, h, PAIRS[i][0], PAIRS[i][1], i);
    writeFileSync(join(dir, file), bytes);
    out.assets.push({
      id: "holiday-" + type + "-" + (i + 1), type, name: "Holiday " + type + ": " + NAMES[i],
      alt: "A placeholder " + type + " picture for the holiday pack.", public: true, file, width: w, height: h,
      bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex"), added: "2026-12-13",
      tags: ["holiday", "fixture"], on: "any", months: [6]
    });
  }
}
writeFileSync(join(dir, "catalog-holiday.json"), JSON.stringify(out, null, 1) + "\n");
console.log("wrote " + (out.assets.length - base.assets.length) + " holiday placeholders");
