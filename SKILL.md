---
name: pollinations-creative-drop
description: Turn a one-line brief into a coherent, shareable multimedia drop — a hero image, a short motion clip, a narration sting and a polished HTML card — made with Pollinations text, image, audio and video models through one API. Use when someone asks for a poster, moodboard, album cover, launch teaser, mascot, storyboard or visual concept, especially with Pollinations models or when one brief must become several matching assets.
license: MIT
compatibility: Requires Node.js 18+, network access to gen.pollinations.ai and a Pollinations account. Uses the polli CLI, falling back to npx @pollinations/cli.
metadata:
  author: pollinations-community
  version: "1.1"
  quest: "20020"
---

# Creative Drop

One brief in → a set of assets that clearly belong together, plus one page to show them.

The trick is consistency: one creative direction is written first, then reused verbatim as the seed for the image, the motion clip and the narration. Assets that drift apart are the failure mode this skill prevents.

Everything that can be a script is a script in `scripts/`. Run them; do not reimplement them in prose.

| Script | What it does |
| --- | --- |
| `scripts/preflight.sh` | Checks Node, the CLI, login and the models it picked |
| `scripts/choose-model.mjs` | Prints one healthy free model for `text`, `image`, `audio` or `video` |
| `scripts/drop.mjs` | Runs the whole drop end to end |
| `scripts/assemble.mjs` | Rebuilds `index.html` from existing assets |
| `scripts/cli.mjs` | Shared CLI lookup; never reads credentials |

## When to use

- "Make me a poster / cover / mascot / key visual for X."
- "Give me a teaser package for X" (image + clip + voice line).
- "I need a moodboard with a title and a spoken tagline."
- Any request where several media formats must share one art direction, and Pollinations is the engine.

Not for: plain chat answers, editing a user-supplied photo (use an image-edit endpoint instead), or apps where end users pay — see the BYOP note at the end.

## Hard rules

1. **Never ask for, echo or store an API key.** Authentication is `polli auth login` (device flow). If login is missing, tell the user to run it themselves. The scripts never read key files; `scripts/cli.mjs` shells out to the CLI.
2. **Every request goes to `https://gen.pollinations.ai`** (OpenAI-compatible base `https://gen.pollinations.ai/v1`). No other provider SDKs.
3. **Do not hardcode model names as a guarantee.** `scripts/choose-model.mjs` reads the live list, drops paid-only and unhealthy entries, and prefers the documented starting points. It exits non-zero when nothing is usable.
4. **`paid_only: true` needs paid Pollen.** Quest Pollen cannot pay for it; video is typically paid-only. `drop.mjs` refuses `--motion` unless `--yes-paid` is also passed. Ask the user before spending.
5. **Never put an `sk_` key in browser code.** For apps where visitors pay from their own balance, use Connect User Wallets (BYOP) in `auth-balance-and-pay.md`.
6. Keep generated files in the directory passed to `--out`. Do not overwrite the user's files.

## Step 1 — Lock the brief

Decide these five things and state them back in one sentence:

| Field | Example |
| --- | --- |
| Subject | "a lighthouse that sells dreams" |
| Mood (3 adjectives) | "nostalgic, luminous, hand-painted" |
| Format | `square` 1024x1024, `wide` 1536x1024, `vertical` 1024x1536 |
| Narration language | English |
| Motion | yes / no (paid-only warning applies) |

If the user says "surprise me", choose all five yourself and announce the choices. Do not re-ask later.

## Step 2 — Preflight

```bash
bash scripts/preflight.sh
```

It prints the CLI in use, login status, balance and the model it picked for each type. If it exits non-zero, stop and ask the user to run `polli auth login`. Never work around a failed login.

## Step 3 — Run the drop

```bash
node scripts/drop.mjs \
  --brief "a lighthouse that sells dreams" \
  --mood "nostalgic, luminous, hand-painted" \
  --format square \
  --language English \
  --out out
```

That single command performs steps 3 through 7 of the old workflow: it asks a text model for the shared direction, writes `out/direction.txt`, generates the hero with the chosen image model, generates the narration sting, and assembles `out/index.html`.

To add the motion clip, which spends paid balance:

```bash
node scripts/drop.mjs --brief "…" --mood "…" --out out --motion --yes-paid
```

Without `--yes-paid` the clip is skipped with a message. With it, the hero is uploaded first, because `polli gen video --image` requires a public HTTPS URL and rejects local paths.

## Step 4 — Inspect the direction

Read `out/direction.txt`. It holds the three lines the rest of the run copies:

```
<hero image prompt>
<6-second motion prompt>
<spoken tagline>
```

If the lines drift in subject, palette or style, edit the file and re-run only what depends on it:

```bash
node scripts/assemble.mjs --dir out --title "a lighthouse that sells dreams" \
  --tagline "<line 3>" --hero hero.png --audio sting.mp3 [--video motion.mp4]
```

## Step 5 — Report back

Give the user:

- the five decisions from step 1,
- the exact files created (the script prints them),
- model IDs used and whether any paid balance was spent,
- anything skipped and why.

## Failure playbook

| Symptom | Action |
| --- | --- |
| `preflight.sh` says not authenticated | Ask the user to run `polli auth login`. Do not read or request keys. |
| `choose-model: every image model is paid-only` | The account has no paid balance. Deliver text only, or ask about paid spend. |
| `402` / "paid-only" | Check `polli usage`; ask before spending paid Pollen, otherwise drop video. |
| `401` / `403` | Wrong or revoked key; the user re-logins. Do not retry in a loop. |
| `429` / rate limit | Back off, reduce variants, retry once later. |
| `Expected 3 lines of art direction` | The text model answered with prose. Re-run step 3 or edit `out/direction.txt`. |
| `Hero file is empty` | The image call returned nothing. Retry once with another healthy model. |
| `--image` rejected | Upload first; a local path cannot be used as a video frame. |

## References

- `api-recipes.md` — raw HTTP recipes, model-selection rules, parameter tables.
- `auth-balance-and-pay.md` — key types, preflight checks, BYOP flow.
- `showcase.html` — the page template used by `scripts/assemble.mjs`.
- `tests/skill.test.mjs` — `npm test`, offline, no credentials needed.

## Developing this skill

```bash
npm test          # 22 offline tests, including an end-to-end run with a stub CLI
bash -n scripts/preflight.sh
```

The tests assert that every file path named in this document exists, so renaming a script without updating the docs fails CI.
