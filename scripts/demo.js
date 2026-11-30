// Builds the three fictional example packs and prints the first one. No accounts or keys needed.
import { readFileSync } from "node:fs";
import { buildPack, approve, readiness } from "../src/pack.js";
import { toMarkdown } from "../src/markdown.js";

const read = (p) => JSON.parse(readFileSync(new URL(`../examples/${p}`, import.meta.url), "utf8"));
for (const name of ["kettle-matcha", "clearwater-serum", "kettle-matcha-injection"]) {
  const pack = buildPack(read(`briefs/${name}.json`), read(`packs/${name}.example.json`));
  console.error(`${name}: ${readiness(pack).state}`);
}
let pack = buildPack(read("briefs/kettle-matcha.json"), read("packs/kettle-matcha.example.json"));
pack = approve(pack, "Alberto (demo)", "Checked the claims against the brief");
process.stdout.write(toMarkdown(pack, { format: "9:16" }));
