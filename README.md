[![Made with pollinations.ai](https://raw.githubusercontent.com/pollinations/pollinations/main/packages/ui/src/brand/badge-made-with.svg)](https://pollinations.ai/?ref=badge)

# pollinations-creative-drop

An [Agent Skills](https://agentskills.io) skill that turns a one-line brief into a coherent multimedia drop — key visual, narration, optional motion clip and a shareable HTML card — built entirely on Pollinations models.

The repository **is** the skill directory: `SKILL.md` sits at the root and the directory name matches the frontmatter `name`.

## Try it without spending anything

```bash
npm test
```

22 tests, all offline: no network, no credentials, no model calls. They cover model selection, argument parsing, HTML escaping, and a full end-to-end run of `drop.mjs` against a stub CLI that mimics `polli`, so the orchestration is actually exercised rather than assumed.

## Files

| File | Purpose |
| --- | --- |
| `SKILL.md` | Metadata and the agent workflow, written as commands to run |
| `scripts/drop.mjs` | Runs a whole drop: direction → hero → narration → page |
| `scripts/choose-model.mjs` | Picks one healthy free model; exits non-zero when none exists |
| `scripts/assemble.mjs` | Rebuilds `index.html` from assets already on disk |
| `scripts/preflight.sh` | Checks Node, CLI, login, balance and chosen models |
| `scripts/cli.mjs` | Shared CLI lookup; never reads credentials |
| `api-recipes.md` | Raw HTTP recipes and model-selection rules |
| `auth-balance-and-pay.md` | Key types, preflight checks and the BYOP flow |
| `showcase.html` | Page template used by `assemble.mjs` |
| `tests/` | Offline tests (`node --test`) |

## Use it

Install this directory into any Agent Skills-compatible agent (for Claude Code: `.claude/skills/pollinations-creative-drop`), then say:

> Make a creative drop for a lighthouse that sells dreams. Nostalgic, luminous, hand-painted. Square.

The agent runs `scripts/preflight.sh`, then `scripts/drop.mjs`, which writes `out/direction.txt`, `out/hero.png`, `out/sting.mp3` and `out/index.html`. The screenshots in this repo were made with `tongyi-mai/z-image-turbo` and `openai/tts-1`.

### Run it yourself

```bash
polli auth login                      # device flow; the skill never reads your key
bash scripts/preflight.sh             # verifies login and picks models
node scripts/drop.mjs \
  --brief "a lighthouse that sells dreams" \
  --mood "nostalgic, luminous, hand-painted" \
  --format square \
  --out out
```

Add `--motion --yes-paid` for the video clip. Both flags are required: video models are paid-only, and Quest Pollen cannot pay for them.

## Design notes

- **Credentials never pass through this code.** `scripts/cli.mjs` shells out to `polli` and reads only its JSON status. There is no code path that opens a key file.
- **Model names are not promises.** `scripts/choose-model.mjs` reads the live list and drops paid-only and unhealthy entries before choosing.
- **Paid spend is opt-in twice.** `--motion` expresses intent; `--yes-paid` confirms the spend.
- **Docs cannot rot silently.** One test parses `SKILL.md` for every `scripts/…` path it mentions and fails if the file is missing.

## Validate

```bash
npm test
bash -n scripts/preflight.sh
```

## Quest #20020 submission

Built for quest [#20020](https://github.com/pollinations/pollinations/issues/20020) — "An agent skill that makes something creative with Pollinations". Submitted through the [app submission form](https://github.com/pollinations/pollinations/issues/new?template=app-submission.yml) with `#20020` in the **Quest** field and the **App URL left empty**, as the quest requires.

License: MIT.
