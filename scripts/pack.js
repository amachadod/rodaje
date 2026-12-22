// Usage: node scripts/pack.js brief.json (--raw saved-pack.json | --ai) [--approve "Name" --note "why"] [--format 9:16] [--out file.md] [--json file.json] [--csv shoot-list.csv]
import { readFileSync, writeFileSync } from "node:fs";
import { buildPack, approve, readiness } from "../src/pack.js";
import { toMarkdown } from "../src/markdown.js";
import { shootCsv } from "../src/shoot.js";
import { generateRaw } from "../src/claude.js";
import { loadDotEnv, getConfig } from "../src/config.js";

const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(`--${n}`); return i === -1 ? null : args.splice(i, 2)[1]; };
const flag = (n) => { const i = args.indexOf(`--${n}`); if (i === -1) return false; args.splice(i, 1); return true; };
const rawPath = opt("raw"), by = opt("approve"), note = opt("note"), format = opt("format"), out = opt("out"), jsonOut = opt("json"), csvOut = opt("csv"), useAi = flag("ai");
const briefPath = args[0];
if (!briefPath || (!rawPath && !useAi)) { console.error('Usage: node scripts/pack.js brief.json (--raw saved-pack.json | --ai) [--approve "Name"] [--format 9:16] [--out file.md] [--json file.json] [--csv shoot-list.csv]'); process.exit(1); }

const brief = JSON.parse(readFileSync(briefPath, "utf8"));
let raw;
if (rawPath) raw = JSON.parse(readFileSync(rawPath, "utf8"));
else { loadDotEnv(); const c = getConfig(); raw = await generateRaw(brief, { apiKey: c.anthropicKey, model: c.model }); }

let pack = buildPack(brief, raw);
if (by) { try { pack = approve(pack, by, note || ""); } catch (e) { console.error(e.message); } }
const md = toMarkdown(pack, { format });
if (out) { writeFileSync(out, md); console.error(`Wrote ${out}`); } else process.stdout.write(md);
if (jsonOut) writeFileSync(jsonOut, JSON.stringify(pack, null, 1));
if (csvOut) writeFileSync(csvOut, shootCsv(pack));
console.error(`Status: ${readiness(pack).state}`);
