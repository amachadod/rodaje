# Rodaje

**From brief to shot list, before you spend a credit.** Rodaje turns a product brief into a six-scene video storyboard with one ready-to-paste prompt per shot, checks the claims, keeps the product the same in every clip, and waits for a person to approve.

👉 **Live demo:** https://amachadod.github.io/rodaje/

Portfolio project by Alberto Machado Domínguez. The briefs, brands and people in the examples are fictional.

## What it does

AI video tools charge per clip. Most wasted clips come from the same few mistakes: two camera moves in one shot, a product that changes look between clips, and copy that makes a claim nobody can prove. Rodaje catches those before anything is generated.

```
brief.json -> storyboard (6 scenes) -> checks -> person approves -> plan.md
              1 camera move each      claims     blockers cannot
              3 crops (9:16 1:1 16:9) locks      be overridden
```

1. You write a brief: brand, product, what it looks like, audience, tone, and the claims you are allowed to make.
2. Claude (or a hand-written example) fills in structured fields for six scenes: Hook, Problem, Product, Use, Result, Call to action.
3. The code writes the final prompts. The camera move is picked from a fixed list, and the product, subject, setting and light are repeated word for word in every prompt.
4. The claims check flags cures, guarantees, "clinically proven", fixed-day results (blocked) and "best", green and urgency claims (review).
5. A named person approves. Approval cannot override a blocker.
6. Output is a Markdown plan with a checklist for reviewing each generated clip.

## Safeguards

- **One move per shot.** Camera move is an enum. Camera words inside a scene description are caught.
- **Locks.** A test fails if any prompt loses the product or subject text.
- **Claims need a source.** Wording listed in the brief's approved claims is allowed.
- **Approval is real.** No approval, no "ready". Blockers stop approval.
- **Client notes are data.** They go to the AI as quoted text. Notes that look like instructions are flagged and never reach a prompt (one example brief tests this).
- **Bad AI values** fall back to safe defaults and are listed.
- **No video is made.** It stops at the plan.

## Try it without accounts

Needs Node.js 20+. No dependencies.

```
git clone https://github.com/amachadod/rodaje
cd rodaje
npm test        # 22 tests
npm run demo
```

With your own brief and a Claude key (copy `.env.example` to `.env`):

```
node scripts/pack.js brief.json --ai --approve "Your name" --out plan.md
```

## Limitations (honest)

- The example storyboards are hand-written, not live AI output.
- The `--ai` mode is tested with a fake response only, not the live API.
- The prompts follow the structure video tools document, but have not been run in any video generator.
- The claims rules are a first filter, not legal advice.

## Structure

`src/` one small file per job (moves, formats, claims, pack, claude, markdown) · `scripts/` command line and demo build · `examples/` fictional briefs and packs · `docs/` GitHub Pages demo · `test/`

## Part of a set

AdsDetective (research) · Plano (budget) · **Rodaje (create)** · Signalpost (publish) · Pulso (measure) · Threadline, Minuta, Posta (customers). See https://github.com/amachadod

## License

MIT, Alberto Machado Domínguez. Product and company names belong to their owners; not affiliated with any video tool.
