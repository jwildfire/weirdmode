// Writes the test backgrounds file for tools/check-backgrounds.mjs: test/backgrounds/backgrounds-v1.json
// and the small PNGs it names, in test/backgrounds/backgrounds/. Plain node, no packages.
//   node tools/make-backgrounds-fixture.mjs
import { deflateSync, crc32 } from "node:zlib";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "test", "backgrounds");
mkdirSync(join(out, "backgrounds"), { recursive: true });

// An RGBA PNG (IHDR, IDAT, IEND only) from fn(x, y) -> [r, g, b, a].
function png(w, h, fn) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) Buffer.from(fn(x, y)).copy(raw, y * (w * 4 + 1) + 1 + x * 4);
  const chunk = (k, d) => {
    const n = Buffer.alloc(4); n.writeUInt32BE(d.length);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc32(Buffer.concat([Buffer.from(k), d])));
    return Buffer.concat([n, Buffer.from(k), d, c]);
  };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ih), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}
function file(name, w, h, fn) {
  const b = png(w, h, fn);
  writeFileSync(join(out, "backgrounds", name), b);
  return { file: "backgrounds/" + name, width: w, height: h, bytes: b.length, sha256: createHash("sha256").update(b).digest("hex") };
}
// Vertical stripes 20 px wide, so a sideways drift changes every column.
const stripes = (a, b) => (x) => (Math.floor(x / 20) % 2 ? a : b);

const doc = {
  format: "hexmachine-backgrounds",
  version: 1,
  name: "fixture",
  title: "Test backgrounds",
  home: "https://example.com/",
  updated: "2026-12-18",
  credit: "Test pictures for weirdmode",
  license: "MIT",
  engines: ["fall", "quilt", "weave", "lava"],
  pictures: [
    {
      id: "test-cover", name: "Test cover", alt: "Red and white stripes.", fit: "cover",
      light: file("test-cover-light.png", 320, 180, stripes([200, 40, 40, 255], [250, 250, 250, 255])),
      dark: file("test-cover-dark.png", 320, 180, stripes([120, 20, 20, 255], [20, 20, 40, 255])),
      drift: { x: 60, y: 0 },
      tags: ["holiday", "test"], added: "2026-12-18",
    },
    {
      id: "test-tile", name: "Test tile", alt: "Blue squares with a dot layer.", fit: "tile",
      light: file("test-tile-light.png", 64, 64, (x, y) => ((x >> 4) + (y >> 4)) % 2 ? [40, 80, 200, 255] : [230, 235, 250, 255]),
      dark: file("test-tile-dark.png", 64, 64, (x, y) => ((x >> 4) + (y >> 4)) % 2 ? [20, 40, 120, 255] : [10, 12, 30, 255]),
      layer: {
        light: file("test-dots-light.png", 64, 64, (x, y) => (x % 32 < 4 && y % 32 < 4 ? [255, 200, 0, 255] : [0, 0, 0, 0])),
        dark: file("test-dots-dark.png", 64, 64, (x, y) => (x % 32 < 4 && y % 32 < 4 ? [255, 230, 120, 255] : [0, 0, 0, 0])),
        drift: { x: 0, y: 20 },
      },
      tags: ["test"], added: "2026-12-18",
    },
  ],
  recipes: [
    { id: "snowfall", name: "Snowfall", alt: "Flakes falling.", engine: "fall",
      light: { colors: ["#d4e6f9", "#3f7fd0", "#ffffff"] }, dark: { colors: ["#0a1633", "#ffffff", "#a9cdf5"] },
      speed: 2, density: 5, pattern: [".1.", "121", ".1."], tags: ["winter"], added: "2026-12-18" },
    { id: "quilt-holly", name: "Holly quilt", alt: "Quilt squares.", engine: "quilt",
      light: { colors: ["#f4efe2", "#2f7a3d", "#c62f2f"] }, dark: { colors: ["#16211a", "#3f9a4f", "#e04848"] },
      speed: 1, density: 4, pattern: ["1.2", ".2.", "2.1"], tags: ["winter"], added: "2026-12-18" },
    { id: "test-weave", name: "Test weave", alt: "Woven lines.", engine: "weave",
      light: { colors: ["#ffffff", "#2266aa"] }, dark: { colors: ["#000000", "#66aaff"] },
      speed: 3, density: 6, tags: ["test"], added: "2026-12-18" },
    { id: "test-lava", name: "Test lava", alt: "An engine weirdmode does not have.", engine: "lava",
      light: { colors: ["#ffffff", "#ff0000"] }, dark: { colors: ["#000000", "#ff0000"] },
      speed: 3, density: 6, tags: ["test"], added: "2026-12-18" },
    { id: "test-glow", name: "Test glow", alt: "A field weirdmode does not know.", engine: "fall",
      light: { colors: ["#ffffff", "#ff0000"] }, dark: { colors: ["#000000", "#ff0000"] },
      speed: 3, density: 6, glow: 1, tags: ["test"], added: "2026-12-18" },
    { id: "leaf-storm", name: "Leaf storm", alt: "Same id as a built-in background.", engine: "fall",
      light: { colors: ["#ffffff", "#aa5500"] }, dark: { colors: ["#000000", "#aa5500"] },
      speed: 3, density: 6, tags: ["test"], added: "2026-12-18" },
  ],
};
writeFileSync(join(out, "backgrounds-v1.json"), JSON.stringify(doc, null, 1) + "\n");
console.log("wrote test/backgrounds/backgrounds-v1.json and " + doc.pictures.length * 2 + "+2 PNGs");
