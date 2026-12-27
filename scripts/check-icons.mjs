// Kodda geçen Material simgeleri index.html'deki #icon-font listesinde var mı? Listede olmayan simge ekranda yazı olarak çıkar.
// Çalıştırma: node scripts/check-icons.mjs
import { readFileSync, readdirSync } from "node:fs";
const root = new URL("../", import.meta.url);
const files = [...readdirSync(root).filter(f => /\.js$/.test(f)), ...readdirSync(new URL("screens/", root)).map(f => `screens/${f}`), "index.html"];
const read = (f) => readFileSync(new URL(f, root), "utf8");
const listed = new Set(read("index.html").match(/icon_names=([\w,]+)/)[1].split(","));
const patterns = [/material-symbols-rounded[^>]*>\s*([a-z0-9_]+)\s*</g, /\bicon\('([a-z0-9_]+)'/g, /\bicon(?:Name)?: ?['"]([a-z0-9_]+)['"]/g];
const missing = files.flatMap(f => patterns.flatMap(p => [...read(f).matchAll(p)].map(m => m[1]).filter(n => !listed.has(n)).map(n => `${f}: ${n}`)));
if (missing.length) { console.error(`Listede olmayan simge:\n${[...new Set(missing)].join("\n")}`); process.exit(1); }
console.log("Bütün simgeler listede.");
