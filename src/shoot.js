// Film it or generate it. Suggests a source for each scene, and turns the filmed ones into a shoot list for a real camera.
// The suggestion is a rule a person can change. The reason is always shown.
import { MOVES } from "./moves.js";

export const SOURCES = ["film", "generate"];
const CONTACT = /\b(hands?|fingers?|sips?|drinks?|tast\w+|pours?|whisk\w*|opens?|lifts?|holds?|holding|wears?|applies|face|smil\w+|speaks?|talks?)\b/i;
export function suggestSource(scene) {
  const m = `${scene.opening} ${scene.action} ${scene.end_frame}`.match(CONTACT);
  return m ? { source: "film", why: `Someone handles the product or appears on camera (“${m[0].toLowerCase()}”). Real footage shows the true product and avoids wrong hands.` }
    : { source: "generate", why: "No hands or people in the action. A generated clip can work if it matches the filmed shots." };
}

// Full-frame focal lengths. A starting point, not a rule.
const LENS = { "extreme close-up": "90-100 mm macro", "close-up": "85 mm", "medium close-up": "50-85 mm", "medium": "35-50 mm", "wide": "24-28 mm" };
const SUPPORT = { "static": "Tripod", "dolly in": "Slider or gimbal", "dolly out": "Slider or gimbal", "pan left": "Tripod, fluid head", "pan right": "Tripod, fluid head", "tilt up": "Tripod, fluid head", "tilt down": "Tripod, fluid head", "pedestal up": "Gimbal or sliding column", "pedestal down": "Gimbal or sliding column", "slider left": "Slider", "slider right": "Slider", "orbit": "Gimbal", "crash zoom": "Tripod, zoom lens", "handheld follow": "Handheld" };
export const setupFor = (s) => ({ lens: LENS[s.framing], support: SUPPORT[s.camera_move], fps: s.speed === "slow" ? "50 fps, slowed to 25" : "25 fps", seconds: s.duration + 4 });

export function setSource(pack, n, source) {
  if (!SOURCES.includes(source)) throw new Error(`Use ${SOURCES.join(" or ")}.`);
  return { ...pack, scenes: pack.scenes.map((s) => (s.n === n ? { ...s, source, sourceWhy: source === suggestSource(s).source ? suggestSource(s).why : "Changed by a person." } : s)), approval: { approved: false, by: null, note: null, at: null } };
}

// Filmed scenes grouped by support and lens, so the camera is rebuilt as few times as possible.
export function shootList(pack) {
  const shots = pack.scenes.filter((s) => s.source === "film").map((s) => ({ n: s.n, beat: s.beat, framing: s.framing, move: s.camera_move, movement: MOVES[s.camera_move], action: s.action, ...setupFor(s) }));
  const groups = [];
  for (const s of shots) { const g = groups.find((x) => x.support === s.support && x.lens === s.lens); if (g) g.shots.push(s); else groups.push({ support: s.support, lens: s.lens, shots: [s] }); }
  return groups.sort((a, b) => a.support.localeCompare(b.support) || a.shots[0].n - b.shots[0].n);
}

const tc = (s) => `00:${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
export function editPlan(pack) { let t = 0; return pack.scenes.map((s) => { const row = { n: s.n, beat: s.beat, source: s.source, in: tc(t), out: tc(t + s.duration), seconds: s.duration, text: s.on_screen_text }; t += s.duration; return row; }); }

export const MIX_CHECKS = [
  "Film the real shots first. Use a still from them as the reference image for the generated clips.",
  "Match light direction, colour temperature and grain before cutting filmed and generated clips together.",
  "The product in a generated clip must look like the real one. If it does not, film it.",
  "Check the platform's rules on labelling AI-generated video, and agree the label with the client.",
];

const cell = (v) => { const s = String(v ?? "").replace(/[\r\n]+/g, " "); const safe = /^[=+\-@]/.test(s) ? `'${s}` : s; return /[",;]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe; };
export function shootCsv(pack) {
  const rows = [["Scene", "Beat", "Source", "In", "Out", "Framing", "Camera", "Support", "Lens", "Frame rate", "Record (s)", "Action", "On-screen text"]];
  editPlan(pack).forEach((e, i) => { const s = pack.scenes[i], f = s.source === "film" ? setupFor(s) : null; rows.push([s.n, s.beat, s.source, e.in, e.out, s.framing, s.camera_move, f?.support, f?.lens, f?.fps, f?.seconds, s.action, s.on_screen_text]); });
  return rows.map((r) => r.map(cell).join(",")).join("\n") + "\n";
}
