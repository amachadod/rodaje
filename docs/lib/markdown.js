// Writes the pack as a Markdown brief a producer can read, and says clearly whether it is ready to generate.
import { readiness, blockers } from "./pack.js";
import { shootList, editPlan, MIX_CHECKS } from "./shoot.js";

const q = (s) => String(s ?? "").replace(/[\r\n]+/g, " ").replace(/`/g, "'");

export function toMarkdown(pack, { format = null } = {}) {
  const r = readiness(pack);
  const fmt = format && pack.formats.includes(format) ? format : pack.formats[0];
  const L = [`# ${q(pack.brand)}: ${q(pack.concept.title)}`, ""];
  const state = { blocked: "BLOCKED. Fix the points below before anything is generated.", "needs-approval": "DRAFT. A person must approve before anything is generated.", ready: `APPROVED by ${q(pack.approval.by)}${pack.approval.note ? ` (${q(pack.approval.note)})` : ""}. Ready to generate.` }[r.state];
  L.push(`**Status:** ${state}`, "");
  if (r.blockers.length) { L.push("## Fix first", ""); for (const b of r.blockers) L.push(`- ${q(b)}`); L.push(""); }
  L.push("## Concept", "", q(pack.concept.idea), "", `- **Hook:** ${q(pack.concept.hook)}`, `- **Call to action:** ${q(pack.concept.cta)}`, `- **Caption:** ${q(pack.caption)}`, "");
  L.push("## Locked in every shot", "", `- **Product:** ${q(pack.locks.product)}`, `- **Subject:** ${q(pack.locks.subject)}`, `- **Setting:** ${q(pack.locks.setting)}`, `- **Light:** ${q(pack.locks.lighting)}`, "");
  L.push(`## Storyboard (${fmt})`, "");
  for (const s of pack.scenes) {
    L.push(`### ${s.n}. ${s.beat} · ${s.framing} · ${s.camera_move} · ${s.duration}s`, "", `${q(s.action)}`, "");
    if (s.on_screen_text) L.push(`On-screen text (added in editing): "${q(s.on_screen_text)}"`, "");
    L.push("```", s.prompts[fmt] || "", "```", "");
  }
  L.push("## Film or generate", "", "| Scene | Source | In | Out | Why |", "|---|---|---|---|---|");
  editPlan(pack).forEach((e, i) => L.push(`| ${e.n}. ${e.beat} | ${e.source === "film" ? "Film" : "Generate"} | ${e.in} | ${e.out} | ${q(pack.scenes[i].sourceWhy).replace(/\|/g, "/")} |`));
  L.push("");
  const setups = shootList(pack);
  if (setups.length) {
    L.push("## Shoot list", "", "Grouped so the camera is rebuilt as few times as possible.", "");
    for (const g of setups) { L.push(`**${g.support}, ${g.lens}**`, ""); for (const s of g.shots) L.push(`- [ ] Scene ${s.n}, ${s.framing}, ${s.move}. ${q(s.action)}. ${s.fps}, record ${s.seconds} s.`); L.push(""); }
    if (pack.scenes.some((s) => s.source === "generate")) { L.push("## Mixing filmed and generated clips", ""); for (const c of MIX_CHECKS) L.push(`- [ ] ${c}`); L.push(""); }
  }
  const reviews = pack.claims.filter((c) => c.level === "review");
  if (reviews.length) { L.push("## Check you can prove these", ""); for (const f of reviews) L.push(`- ${q(f.where)}: "${q(f.term)}". ${q(f.why)}`); L.push(""); }
  if (pack.notesLookLikeInstructions) L.push("> The brief's notes contained text that looks like instructions. It was treated as data and ignored.", "");
  if (pack.fixes.length) { L.push("## Adjusted automatically", ""); for (const f of pack.fixes) L.push(`- ${q(f)}`); L.push(""); }
  L.push("## Check each generated clip", ""); for (const c of pack.checklist) L.push(`- [ ] ${q(c)}`);
  L.push("", "---", "Nothing has been generated. These are prompts for you to run in the video tool of your choice, after approval.");
  return L.join("\n") + "\n";
}
export { blockers };
