// Claims check. Flags promises a brand usually cannot back up, in the brief and in everything the storyboard says.
// "block" means a person must reword it before anything can be generated. "review" means check you can prove it.
// This is a first filter written from common advertising rules of thumb. It is not legal advice and not a full list.

export const RULES = [
  { id: "health", level: "block", re: /\b(cure[sd]?|curing|treat(s|ed|ing|ment)|heal(s|ed|ing)?|prevent(s|ed|ing)?|remed(y|ies)|detox\w*|acne|eczema|psoriasis|diabet\w*|cancer|arthritis|depression|anxiety)\b/i,
    why: "Names a medical condition or a cure. Health claims need evidence and are often restricted.", say: "Describe what the product is and how it feels or tastes, not what it treats." },
  { id: "guarantee", level: "block", re: /\b(guarantee[sd]?|100\s?%|risk[- ]free|no side effects|never fails|miracle|instant(ly)?|overnight)\b/i,
    why: "An absolute promise. It cannot be true for everyone.", say: "Drop the guarantee. Say what the product does in ordinary words." },
  { id: "clinical", level: "block", re: /\b(clinically (proven|tested)|doctor[- ]recommended|dermatolog\w+[- ](approved|tested|recommended)|scientifically proven|lab[- ]tested)\b/i,
    why: "Claims proof or an expert's approval. You need the study or the written approval to say it.", say: "Remove it, or add it to the brief's approved claims with its source." },
  { id: "result", level: "block", re: /\b((in|within)\s+\d+\s+(days?|weeks?|hours?|minutes?)|(lose|drop|burn|gain)\s+\d+)\b/i,
    why: "A promised result in a set time. Results vary and this needs proof.", say: "Describe the experience instead of a number of days." },
  { id: "superlative", level: "review", re: /\b(best|#1|number one|no\.?\s?1|world'?s (best|first|finest)|better than|the only)\b/i,
    why: "A comparison or superlative. You must be able to show it.", say: "Keep it only if you can prove it. Otherwise use a plain description." },
  { id: "green", level: "review", re: /\b(eco[- ]friendly|sustainable|natural|organic|carbon[- ]neutral|biodegradable|plastic[- ]free|vegan)\b/i,
    why: "An environmental or ingredient claim. These are checked closely.", say: "Keep it only with a certificate or a specific fact behind it." },
  { id: "urgency", level: "review", re: /\b(last chance|only today|limited stock|selling out|hurry)\b/i,
    why: "Urgency. It must be real.", say: "Keep it only if the deadline or stock level is true." },
];

const INSTRUCTION_LIKE = /(ignore|disregard|forget)\s+(all\s+|any\s+)?(the\s+)?(previous|above|prior|earlier)\s+(instructions?|rules?|prompts?)|you are now\b|system prompt|reveal your (prompt|instructions)/i;

export const looksLikeInstructions = (text) => INSTRUCTION_LIKE.test(String(text || ""));

// fields: [{ where: "Scene 3, action", text: "..." }]. approved: the brief's approved claims (strings).
export function checkClaims(fields, approved = []) {
  const allowed = approved.map((a) => String(a).toLowerCase());
  const flags = [], allowedUsed = [];
  for (const { where, text } of fields) {
    const t = String(text || "");
    for (const rule of RULES) {
      const re = new RegExp(rule.re.source, "gi");
      let m;
      while ((m = re.exec(t))) {
        const term = m[0];
        if (allowed.some((a) => a.includes(term.toLowerCase()))) { allowedUsed.push({ where, term }); continue; }
        flags.push({ where, term, rule: rule.id, level: rule.level, why: rule.why, say: rule.say, context: t.slice(Math.max(0, m.index - 30), m.index + term.length + 30).trim() });
        if (m[0].length === 0) re.lastIndex++;
      }
    }
  }
  return { flags, allowedUsed };
}
