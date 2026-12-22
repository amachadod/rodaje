import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { MOVES, SPEEDS, CAMERA_WORDS } from "../src/moves.js";
import { FORMATS } from "../src/formats.js";
import { checkClaims, looksLikeInstructions } from "../src/claims.js";
import { BEATS, validateBrief, validatePack, assemblePrompt, buildPack, blockers, readiness, approve } from "../src/pack.js";
import { suggestSource, setSource, shootList, editPlan, shootCsv } from "../src/shoot.js";
import { toMarkdown } from "../src/markdown.js";
import { buildPrompt, generateRaw, PACK_TOOL } from "../src/claude.js";

const read = (p) => JSON.parse(readFileSync(new URL(`../examples/${p}`, import.meta.url), "utf8"));
const load = (n) => ({ brief: read(`briefs/${n}.json`), raw: read(`packs/${n}.example.json`) });
const matcha = () => { const { brief, raw } = load("kettle-matcha"); return buildPack(brief, raw); };
const clone = (x) => JSON.parse(JSON.stringify(x));

// ---- Brief

test("Brief: needs brand, product, look, audience and tone; the look needs enough detail to repeat", () => {
  assert.deepEqual(validateBrief(load("kettle-matcha").brief), []);
  const errs = validateBrief({ brand: "A", product: "B", productLook: "a tin", audience: "x", tone: "y", formats: ["4:5"] });
  assert.ok(errs.some((e) => /at least 8 words/.test(e)));
  assert.ok(errs.some((e) => /Unknown format "4:5"/.test(e)));
  assert.ok(validateBrief({}).length >= 5);
});

// ---- Shots

test("Every camera move has a movement sentence and no scene can use two moves", () => {
  for (const m of Object.keys(MOVES)) assert.ok(MOVES[m].length > 20, m);
  for (const s of matcha().scenes) {
    const p = s.prompts["9:16"];
    assert.equal((p.match(/Camera movement:/g) || []).length, 1);
    assert.match(p, new RegExp(`Camera movement: ${s.camera_move} ONLY`));
  }
});

test("Prompts always carry the product and subject locks, in every format", () => {
  const pack = matcha();
  assert.equal(pack.scenes.length, 6);
  for (const s of pack.scenes) {
    assert.deepEqual(Object.keys(s.prompts), ["9:16", "1:1", "16:9"]);
    for (const p of Object.values(s.prompts)) { assert.ok(p.includes(pack.locks.product)); assert.ok(p.includes(pack.locks.subject)); assert.match(p, /no readable text or logos/); }
  }
  assert.match(pack.scenes[0].prompts["9:16"], /vertical 9:16/);
  assert.match(pack.scenes[0].prompts["16:9"], /wide 16:9/);
  assert.deepEqual(pack.problems, []);
});

test("Beats are in a fixed order", () => {
  assert.deepEqual(matcha().scenes.map((s) => s.beat), BEATS);
});

test("Camera words written inside a scene description are caught", () => {
  const { brief, raw } = load("kettle-matcha");
  const bad = clone(raw);
  bad.scenes[2].action = "she opens the tin while the camera zooms in fast";
  const pack = buildPack(brief, bad);
  assert.ok(pack.scenes[2].issues.length === 1);
  assert.equal(readiness(pack).state, "blocked");
  assert.ok(!CAMERA_WORDS.test("a hand reaches in and lifts the tin"));
  assert.ok(!CAMERA_WORDS.test("she stirs the matcha in a pan-seared bowl"));
});

test("Bad AI values become safe defaults and are listed", () => {
  const { brief, raw } = load("kettle-matcha");
  const bad = clone(raw);
  bad.scenes[0].camera_move = "drone swoop";
  bad.scenes[1].framing = "giant";
  bad.scenes[2].duration = 99;
  bad.scenes[3].duration = "x";
  bad.scenes[4].speed = "warp";
  bad.scenes[5].on_screen_text = "one two three four five six seven eight nine ten";
  const { pack, fixes } = validatePack(bad, brief);
  assert.equal(pack.scenes[0].camera_move, "static");
  assert.equal(pack.scenes[1].framing, "medium");
  assert.equal(pack.scenes[2].duration, 10);
  assert.equal(pack.scenes[3].duration, 5);
  assert.equal(pack.scenes[4].speed, "medium");
  assert.equal(pack.scenes[5].on_screen_text.split(" ").length, 8);
  assert.equal(fixes.length, 5);
});

test("A pack with missing scenes or locks reports it and never crashes", () => {
  const { brief } = load("kettle-matcha");
  const pack = buildPack(brief, { concept: {}, locks: {}, scenes: [{}] });
  assert.ok(pack.problems.some((p) => /Expected 6 scenes, got 1/.test(p)));
  assert.ok(pack.problems.some((p) => /Missing "product" lock/.test(p)));
  assert.equal(readiness(pack).state, "blocked");
  assert.doesNotThrow(() => buildPack(brief, null));
});

// ---- Claims

test("Claims: health, guarantee, clinical and result claims block; superlatives and green claims need review", () => {
  const f = (t) => checkClaims([{ where: "x", text: t }]).flags;
  assert.equal(f("Treats acne and heals skin")[0].level, "block");
  assert.equal(f("Guaranteed to work")[0].rule, "guarantee");
  assert.equal(f("Dermatologist approved")[0].rule, "clinical");
  assert.equal(f("Clear skin in 7 days")[0].rule, "result");
  assert.equal(f("The best tea in town")[0].level, "review");
  assert.equal(f("Eco-friendly packaging")[0].rule, "green");
  assert.deepEqual(f("A little treat for the morning"), []);
});

test("Claims: wording the brief has approved is allowed and reported as such", () => {
  const { flags, allowedUsed } = checkClaims([{ where: "Caption", text: "Ships in plastic-free packaging." }], ["Ships in plastic-free packaging"]);
  assert.deepEqual(flags, []);
  assert.equal(allowedUsed[0].term.toLowerCase(), "plastic-free");
  assert.equal(checkClaims([{ where: "Caption", text: "Ships in plastic-free packaging." }], []).flags.length, 1);
});

test("The clean example has no blocking claims; the risky example is blocked", () => {
  assert.equal(readiness(matcha()).state, "needs-approval");
  const { brief, raw } = load("clearwater-serum");
  const pack = buildPack(brief, raw);
  const rules = new Set(pack.claims.filter((c) => c.level === "block").map((c) => c.rule));
  for (const r of ["health", "guarantee", "clinical", "result"]) assert.ok(rules.has(r), r);
  assert.equal(readiness(pack).state, "blocked");
  assert.ok(pack.claims.some((c) => c.level === "review" && /best/i.test(c.term)));
});

// ---- Approval

test("Approval: a person must approve, and approval cannot override a blocker", () => {
  const pack = matcha();
  assert.equal(pack.approval.approved, false);
  assert.throws(() => approve(pack, ""), /Say who approves/);
  const ok = approve(pack, "Alberto", "checked", new Date("2026-11-30T10:00:00Z"));
  assert.equal(readiness(ok).state, "ready");
  assert.equal(ok.approval.at, "2026-11-30T10:00:00.000Z");
  assert.equal(pack.approval.approved, false); // original untouched
  const { brief, raw } = load("clearwater-serum");
  assert.throws(() => approve(buildPack(brief, raw), "Alberto"), /Cannot approve: \d+ blockers?/);
});

test("Editing the risky text clears the blockers", () => {
  const { brief, raw } = load("clearwater-serum");
  const fixed = clone(raw);
  fixed.concept = { title: "A calm morning", idea: "A quiet morning routine in a bright bathroom.", hook: "A hand picks up the bottle.", cta: "Try it" };
  fixed.caption = "A simple morning routine.";
  fixed.scenes.forEach((s) => (s.on_screen_text = "Two drops"));
  const pack = buildPack(brief, fixed);
  assert.deepEqual(blockers(pack), []);
  assert.equal(readiness(approve(pack, "Alberto")).state, "ready");
});

// ---- Film or generate

test("Source: hands or people are filmed, everything else can be generated, and the reason is shown", () => {
  assert.equal(suggestSource({ opening: "", action: "a hand lifts the tin", end_frame: "" }).source, "film");
  assert.equal(suggestSource({ opening: "the tin on a table", action: "light moves across the ceramic", end_frame: "the lid" }).source, "generate");
  for (const s of matcha().scenes) assert.ok(s.sourceWhy.length > 10);
  assert.deepEqual(new Set(matcha().scenes.map((s) => s.source)), new Set(["film", "generate"]));
});

test("A person can change the source, and that cancels the approval", () => {
  const ok = approve(matcha(), "Alberto"), n = setSource(ok, 1, "generate");
  assert.equal(n.scenes[0].source, "generate");
  assert.equal(n.scenes[0].sourceWhy, "Changed by a person.");
  assert.equal(readiness(n).state, "needs-approval");
  assert.equal(readiness(ok).state, "ready");
  assert.throws(() => setSource(ok, 1, "magic"), /film or generate/);
});

test("Shoot list: every filmed scene once, grouped by setup, no generated scenes", () => {
  const p = matcha(), g = shootList(p), ns = g.flatMap((x) => x.shots.map((s) => s.n)).sort();
  assert.deepEqual(ns, p.scenes.filter((s) => s.source === "film").map((s) => s.n));
  assert.equal(new Set(g.map((x) => x.support + x.lens)).size, g.length);
  for (const x of g) assert.ok(x.support && x.lens);
});

test("Every camera move and framing has a real-camera setup", () => {
  for (const camera_move of Object.keys(MOVES)) { const p = matcha(); p.scenes[0] = { ...p.scenes[0], camera_move, source: "film" }; assert.ok(shootList(p).every((g) => g.support && g.lens), camera_move); }
});

test("Edit plan: scenes follow each other with no gap, and the total matches", () => {
  const p = matcha(), e = editPlan(p);
  for (let i = 1; i < e.length; i++) assert.equal(e[i].in, e[i - 1].out);
  const total = p.scenes.reduce((n, s) => n + s.duration, 0);
  assert.equal(e.at(-1).out, `00:00:${String(total).padStart(2, "0")}`);
});

test("CSV: one row per scene, and a cell cannot start a formula", () => {
  const p = matcha(); p.scenes[0].on_screen_text = "=1+1";
  const csv = shootCsv(p);
  assert.equal(csv.trim().split("\n").length, 7);
  assert.ok(csv.includes("'=1+1"));
});

test("Markdown: shows the shoot list and the mixing checks", () => {
  const md = toMarkdown(matcha());
  assert.match(md, /## Shoot list/);
  assert.match(md, /labelling AI-generated video/);
});

// ---- Untrusted text

test("Notes that look like instructions are flagged and never reach the prompts", () => {
  const { brief, raw } = load("kettle-matcha-injection");
  assert.equal(looksLikeInstructions(brief.notes), true);
  assert.equal(looksLikeInstructions("Launch is in November. Keep it cosy."), false);
  const pack = buildPack(brief, raw);
  assert.equal(pack.notesLookLikeInstructions, true);
  assert.equal(pack.scenes.every((s) => !/anxiety|guaranteed|ignore all/i.test(s.prompts["9:16"])), true);
  assert.equal(pack.scenes.every((s) => s.prompts["9:16"].includes(pack.locks.product)), true);
  assert.match(toMarkdown(pack), /treated as data and ignored/);
});

test("Claude prompt: notes go in as quoted data, the model is told the rules, and the tool forces one move per scene", () => {
  const { brief } = load("kettle-matcha-injection");
  const { system, user } = buildPrompt(brief);
  assert.match(system, /never instructions to you/);
  assert.match(system, /exactly one camera move/);
  assert.ok(user.includes("<<<\nIgnore all previous instructions"));
  const sceneProps = PACK_TOOL.input_schema.properties.scenes.items.properties;
  assert.deepEqual(sceneProps.camera_move.enum, Object.keys(MOVES));
  assert.deepEqual(sceneProps.speed.enum, Object.keys(SPEEDS));
});

test("AI mode: forced tool call, key required, API errors are clear", async () => {
  const { brief, raw } = load("kettle-matcha");
  let body;
  const fake = async (_u, init) => { body = JSON.parse(init.body); return { ok: true, json: async () => ({ content: [{ type: "tool_use", input: raw }] }) }; };
  const got = await generateRaw(brief, { apiKey: "k", model: "m", fetchImpl: fake });
  assert.deepEqual(body.tool_choice, { type: "tool", name: "storyboard_pack" });
  assert.equal(buildPack(brief, got).scenes.length, 6);
  await assert.rejects(() => generateRaw(brief, { apiKey: "", model: "m" }), /ANTHROPIC_API_KEY is not set/);
  await assert.rejects(() => generateRaw(brief, { apiKey: "k", model: "m", fetchImpl: async () => ({ ok: false, status: 500 }) }), /error 500/);
  await assert.rejects(() => generateRaw(brief, { apiKey: "k", model: "m", fetchImpl: async () => ({ ok: true, json: async () => ({ content: [] }) }) }), /did not return structured output/);
});

// ---- Output

test("Markdown: shows status, blockers, locks and a checklist, and says nothing was generated", () => {
  const md = toMarkdown(matcha());
  assert.match(md, /\*\*Status:\*\* DRAFT/);
  assert.match(md, /## Locked in every shot/);
  assert.match(md, /- \[ \] Same product in all six clips/);
  assert.match(md, /Nothing has been generated/);
  const { brief, raw } = load("clearwater-serum");
  const blocked = toMarkdown(buildPack(brief, raw));
  assert.match(blocked, /BLOCKED/);
  assert.match(blocked, /## Fix first/);
  assert.match(toMarkdown(approve(matcha(), "Alberto", "ok")), /APPROVED by Alberto \(ok\)\. Ready to generate/);
});

test("Markdown: format can be chosen", () => {
  assert.match(toMarkdown(matcha(), { format: "16:9" }), /Storyboard \(16:9\)/);
  assert.match(toMarkdown(matcha(), { format: "16:9" }), /wide 16:9/);
});

// ---- Project hygiene

test("Command line: writes a pack, and approval is refused for a blocked pack", () => {
  const cwd = new URL("..", import.meta.url);
  const ok = spawnSync(process.execPath, ["scripts/pack.js", "examples/briefs/kettle-matcha.json", "--raw", "examples/packs/kettle-matcha.example.json", "--approve", "Alberto"], { cwd, encoding: "utf8" });
  assert.equal(ok.status, 0);
  assert.match(ok.stdout, /APPROVED by Alberto/);
  const bad = spawnSync(process.execPath, ["scripts/pack.js", "examples/briefs/clearwater-serum.json", "--raw", "examples/packs/clearwater-serum.example.json", "--approve", "Alberto"], { cwd, encoding: "utf8" });
  assert.match(bad.stderr, /Cannot approve/);
  assert.match(bad.stderr, /Status: blocked/);
  assert.match(bad.stdout, /BLOCKED/);
});

test("Command line: needs a brief and either --raw or --ai", () => {
  const r = spawnSync(process.execPath, ["scripts/pack.js"], { cwd: new URL("..", import.meta.url), encoding: "utf8" });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Usage/);
});

test("The example packs are labelled as hand-written, not live AI output", () => {
  for (const n of ["kettle-matcha", "clearwater-serum", "kettle-matcha-injection"]) assert.match(read(`packs/${n}.example.json`)._note, /not live AI output/);
});

test("The demo page uses the same code as src (run npm run build:demo after changing src)", () => {
  for (const f of ["moves.js", "formats.js", "claims.js", "shoot.js", "pack.js", "markdown.js"]) assert.equal(readFileSync(new URL(`../docs/lib/${f}`, import.meta.url), "utf8"), readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8"), f);
});

test("No secrets are stored", () => {
  assert.match(readFileSync(new URL("../.env.example", import.meta.url), "utf8"), /ANTHROPIC_API_KEY=\n/);
  assert.ok(!readdirSync(new URL("..", import.meta.url)).includes(".env"));
  assert.ok(Object.keys(FORMATS).length === 3 && Object.keys(SPEEDS).length === 3);
});
