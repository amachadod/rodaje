// The storyboard pack. Claude (or a saved example) supplies structured fields; this file checks them,
// fills gaps with safe defaults, writes the final shot prompts itself, runs the claims check, and tracks approval.
import { FRAMINGS, SPEEDS, MOVES, CAMERA_WORDS } from "./moves.js";
import { FORMATS } from "./formats.js";
import { checkClaims, looksLikeInstructions } from "./claims.js";
import { SOURCES, suggestSource } from "./shoot.js";

export const BEATS = ["Hook", "Product reveal", "In hand", "Close detail", "In use", "Closing hero"];
const clip = (s, n) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);
const words = (s) => String(s || "").trim().split(/\s+/).filter(Boolean);

export const BRIEF_FIELDS = ["brand", "product", "productLook", "audience", "tone"];

export function validateBrief(brief) {
  const errors = [];
  for (const f of BRIEF_FIELDS) if (!String(brief?.[f] || "").trim()) errors.push(`The brief needs "${f}".`);
  if (brief?.productLook && words(brief.productLook).length < 8) errors.push('"productLook" needs at least 8 words (colour, material, shape, size, lid, label). It is repeated in every shot so the product stays the same.');
  const formats = brief?.formats?.length ? brief.formats : Object.keys(FORMATS);
  for (const f of formats) if (!FORMATS[f]) errors.push(`Unknown format "${f}". Use ${Object.keys(FORMATS).join(", ")}.`);
  return errors;
}

// Checks what the AI (or an example) returned. Bad values become safe defaults and are listed in "fixes".
export function validatePack(raw, brief) {
  const errors = [], fixes = [];
  const c = raw?.concept || {};
  const L = raw?.locks || {};
  for (const k of ["product", "subject", "setting", "lighting"]) if (!String(L[k] || "").trim()) errors.push(`Missing "${k}" lock. Every shot needs it so the look stays consistent.`);
  for (const k of ["title", "idea", "hook", "cta"]) if (!String(c[k] || "").trim()) errors.push(`Missing concept ${k}.`);
  const rawScenes = Array.isArray(raw?.scenes) ? raw.scenes : [];
  if (rawScenes.length !== 6) errors.push(`Expected 6 scenes, got ${rawScenes.length}.`);

  const scenes = BEATS.map((beat, i) => {
    const s = rawScenes[i] || {};
    const sc = { n: i + 1, beat, opening: clip(s.opening, 200), action: clip(s.action, 240), end_frame: clip(s.end_frame, 200), on_screen_text: clip(s.on_screen_text, 60) };
    if (!sc.opening || !sc.action || !sc.end_frame) errors.push(`Scene ${i + 1} needs opening, action and end_frame.`);
    sc.framing = FRAMINGS.includes(s.framing) ? s.framing : (fixes.push(`Scene ${i + 1}: unknown framing "${clip(s.framing, 30)}" changed to "medium".`), "medium");
    sc.camera_move = MOVES[s.camera_move] ? s.camera_move : (fixes.push(`Scene ${i + 1}: unknown camera move "${clip(s.camera_move, 30)}" changed to "static".`), "static");
    sc.speed = SPEEDS[s.speed] ? s.speed : (s.speed ? fixes.push(`Scene ${i + 1}: unknown speed changed to "medium".`) && "medium" : "medium");
    const d = Number(s.duration);
    sc.duration = Number.isFinite(d) ? Math.min(10, Math.max(3, Math.round(d))) : (fixes.push(`Scene ${i + 1}: duration set to 5 seconds.`), 5);
    if (words(sc.on_screen_text).length > 8) { sc.on_screen_text = words(sc.on_screen_text).slice(0, 8).join(" "); fixes.push(`Scene ${i + 1}: on-screen text shortened to 8 words.`); }
    const hint = suggestSource(sc);
    sc.source = SOURCES.includes(s.source) ? s.source : hint.source;
    sc.sourceWhy = sc.source === hint.source ? hint.why : "Chosen in the storyboard.";
    sc.issues = [];
    for (const f of ["opening", "action", "end_frame"]) if (CAMERA_WORDS.test(sc[f])) sc.issues.push(`Camera movement is written in the ${f.replace("_", " ")}. Move it to the camera field, so the shot has only one move.`);
    return sc;
  });

  const pack = {
    concept: { title: clip(c.title, 80), idea: clip(c.idea, 400), hook: clip(c.hook, 160), cta: clip(c.cta, 80) },
    locks: { product: clip(L.product, 300), subject: clip(L.subject, 240), setting: clip(L.setting, 240), lighting: clip(L.lighting, 200) },
    scenes, caption: clip(raw?.caption, 400),
  };
  return { pack, errors, fixes };
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

export function assemblePrompt(scene, locks, format) {
  return [
    `${cap(locks.lighting)}.`, `${cap(locks.setting)}.`, `Subject: ${locks.subject}.`, `Product (keep exactly as described): ${locks.product}.`,
    `Opening frame: ${scene.framing}, ${scene.opening}.`, `Action: ${scene.action}.`,
    `Camera movement: ${scene.camera_move} ONLY. Movement: ${MOVES[scene.camera_move]}. Speed: ${SPEEDS[scene.speed]}.`,
    `End: ${scene.end_frame}. Duration: ${scene.duration} seconds.`,
    FORMATS[format],
    "No cuts, no readable text or logos in the frame, no extra people, no other camera movement.",
  ].join(" ");
}

export const CHECKLIST = (locks) => [
  `Same product in all six clips: compare the colour, lid and label against "${clip(locks.product, 90)}…".`,
  "Same person in all six clips: hair, outfit, age, hands.",
  "Same room and light: the window side and the colour of the light do not jump between clips.",
  "The last frame of each clip fits the first frame of the next.",
  "No readable text or logos appear inside the frames. Words are added in editing.",
  "Hands, fingers and the product's edges look right. Re-generate a clip if they do not.",
  "Every claim in the captions and on-screen text is in the brief's approved list.",
];

// Builds the whole pack from a brief and the raw fields. Never throws on bad AI output: problems are listed.
export function buildPack(brief, raw) {
  const briefErrors = validateBrief(brief);
  const { pack, errors, fixes } = validatePack(raw, brief);
  const formats = brief.formats?.length ? brief.formats : Object.keys(FORMATS);
  for (const s of pack.scenes) s.prompts = Object.fromEntries(formats.filter((f) => FORMATS[f]).map((f) => [f, assemblePrompt(s, pack.locks, f)]));

  const fields = [
    ...["title", "idea", "hook", "cta"].map((k) => ({ where: `Concept, ${k}`, text: pack.concept[k] })),
    ...pack.scenes.flatMap((s) => ["opening", "action", "end_frame", "on_screen_text"].map((f) => ({ where: `Scene ${s.n}, ${f.replace("_", " ")}`, text: s[f] }))),
    { where: "Caption", text: pack.caption },
  ];
  const { flags, allowedUsed } = checkClaims(fields, brief.approvedClaims || []);

  // The consistency lock: every prompt must carry the product and subject text exactly.
  const lockMisses = [];
  for (const s of pack.scenes) for (const [f, p] of Object.entries(s.prompts)) if (!p.includes(pack.locks.product) || !p.includes(pack.locks.subject)) lockMisses.push(`Scene ${s.n} (${f})`);

  return {
    brand: clip(brief.brand, 80), product: clip(brief.product, 100), formats, ...pack,
    claims: flags, claimsAllowed: allowedUsed, checklist: CHECKLIST(pack.locks),
    notesLookLikeInstructions: looksLikeInstructions(brief.notes),
    problems: [...briefErrors, ...errors, ...lockMisses.map((m) => `${m}: the product or subject lock is missing from the prompt.`)],
    fixes, approval: { approved: false, by: null, note: null, at: null },
  };
}

// What stops a pack from being used: errors, a scene with camera words in its description, or a blocking claim.
export function blockers(pack) {
  const out = [...pack.problems];
  for (const s of pack.scenes) for (const i of s.issues) out.push(`Scene ${s.n}: ${i}`);
  for (const f of pack.claims) if (f.level === "block") out.push(`${f.where}: "${f.term}" (${f.rule}). ${f.say}`);
  return out;
}

export function readiness(pack) {
  const b = blockers(pack);
  if (b.length) return { state: "blocked", blockers: b };
  return pack.approval.approved ? { state: "ready", blockers: [] } : { state: "needs-approval", blockers: [] };
}

// A person approves. Approval cannot override a blocker: the text has to be changed first.
export function approve(pack, by, note = "", now = new Date()) {
  if (!String(by || "").trim()) throw new Error("Say who approves (name or role).");
  const b = blockers(pack);
  if (b.length) throw new Error(`Cannot approve: ${b.length} blocker${b.length > 1 ? "s" : ""}. Fix the text first.`);
  return { ...pack, approval: { approved: true, by: clip(by, 60), note: clip(note, 200), at: now.toISOString() } };
}
