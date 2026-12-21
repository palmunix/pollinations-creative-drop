#!/usr/bin/env node
// Run a whole Creative Drop from one brief, non-interactively.
//
//   node scripts/drop.mjs --brief "..." --mood "a, b, c" --out out \
//     [--format square|wide|vertical] [--language English] [--motion] [--silent]
//
// --motion spends paid balance. It is refused unless --yes-paid is also passed,
// so the agent cannot spend money by accident.
import { mkdirSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { resolveCli, runCli, isAuthenticated } from "./cli.mjs";
import { listModels, pickModel, paidOnly } from "./choose-model.mjs";
import { build } from "./assemble.mjs";

const SIZES = {
  square: { width: 1024, height: 1024 },
  wide: { width: 1536, height: 1024 },
  vertical: { width: 1024, height: 1536 },
};

export function parseArgs(argv) {
  const out = { format: "square", language: "English" };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith("--")) continue;
    const key = arg.slice(2);
    if (key === "motion" || key === "silent" || key === "yes-paid") {
      out[key] = true;
      continue;
    }
    const value = argv[i + 1];
    if (value === undefined || value.startsWith("--")) {
      throw new Error(`Missing value for --${key}`);
    }
    out[key] = value;
    i++;
  }
  return out;
}

export function directionPrompt({ brief, mood, language }) {
  return [
    `Write a 3-line art direction for: ${brief}. Mood: ${mood}.`,
    "Line 1: a single hero image prompt (subject, composition, light, style, palette, no text in image).",
    "Line 2: a 6-second motion prompt that continues that exact image.",
    `Line 3: a spoken tagline under 25 words in ${language}.`,
    "Return only the 3 lines, no numbering, no commentary.",
  ].join(" ");
}

export function splitDirection(text) {
  const lines = String(text ?? "")
    .split("\n")
    .map((line) => line.replace(/^\s*(?:\d+[.)]|[-*])\s*/, "").trim())
    .filter(Boolean);

  if (lines.length < 3) {
    throw new Error(`Expected 3 lines of art direction, got ${lines.length}. Re-run step 3 or edit direction.txt.`);
  }

  return { image: lines[0], motion: lines[1], tagline: lines[2] };
}

function fail(message) {
  console.error(`drop: ${message}`);
  process.exit(1);
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.brief) fail("Required: --brief \"<subject>\"");
  if (!args.mood) fail("Required: --mood \"adjectives\"");
  if (!args.out) fail("Required: --out <output directory>");

  const size = SIZES[args.format];
  if (!size) fail(`Unknown --format "${args.format}". Use ${Object.keys(SIZES).join(", ")}.`);

  const cli = resolveCli();
  if (!isAuthenticated(cli)) {
    fail("Not authenticated. The user must run `polli auth login` themselves; never handle their key.");
  }

  mkdirSync(args.out, { recursive: true });

  const textModel = pickModel(listModels(cli, "text"), "text");
  if (!textModel) fail("No healthy free text model available.");

  console.log(`Text model: ${textModel}`);
  const directionRaw = runCli(
    cli,
    ["gen", "text", directionPrompt(args), "--model", textModel, "--no-stream"],
  );
  const direction = splitDirection(directionRaw);
  writeFileSync(join(args.out, "direction.txt"), `${direction.image}\n${direction.motion}\n${direction.tagline}\n`);

  const imageModel = pickModel(listModels(cli, "image"), "image");
  if (!imageModel) fail("No healthy free image model available.");
  console.log(`Image model: ${imageModel}`);

  const hero = "hero.png";
  runCli(cli, [
    "gen", "image", direction.image,
    "--model", imageModel,
    "--width", String(size.width),
    "--height", String(size.height),
    "--output", join(args.out, hero),
  ]);

  const heroPath = join(args.out, hero);
  if (!existsSync(heroPath)) fail(`Image generation produced no file at ${heroPath}.`);
  console.log(`Wrote ${heroPath}`);

  const models = [textModel, imageModel];
  let audio;
  if (!args.silent) {
    const audioModel = pickModel(listModels(cli, "audio"), "audio");
    if (!audioModel) {
      console.log("No free audio model available; skipping the narration sting.");
    } else {
      console.log(`Audio model: ${audioModel}`);
      const sting = "sting.mp3";
      runCli(cli, [
        "gen", "audio", direction.tagline,
        "--model", audioModel,
        "--output", join(args.out, sting),
      ]);
      if (existsSync(join(args.out, sting))) {
        audio = sting;
        models.push(audioModel);
      } else {
        console.log("Audio generation produced no file; skipping the narration sting.");
      }
    }
  }

  let video;
  if (args.motion) {
    let videoModel = null;
    try {
      videoModel = pickModel(listModels(cli, "video"), "video");
    } catch {
      videoModel = null;
    }

    if (!videoModel) {
      console.log("No free video model: video is paid-only. Skipping the motion clip.");
    } else if (!args["yes-paid"]) {
      console.log("Video needs paid balance and --yes-paid was not passed. Skipping the motion clip.");
    } else {
      console.log(`Video model: ${videoModel}`);
      let imageUrl = null;
      try {
        imageUrl = runCli(cli, ["upload", heroPath]).trim().split("\n").pop();
      } catch {
        console.log("Upload failed; generating the clip from text alone.");
      }

      const clip = "motion.mp4";
      const argv = [
        "gen", "video", direction.motion,
        "--model", videoModel,
        "--duration", "5",
        "--output", join(args.out, clip),
      ];
      if (imageUrl && /^https:\/\//.test(imageUrl)) argv.push("--image", imageUrl);

      try {
        runCli(cli, argv);
        if (existsSync(join(args.out, clip))) {
          video = clip;
          models.push(videoModel);
        }
      } catch (error) {
        console.log(`Video generation failed; continuing without it. ${error.message}`);
        if (existsSync(join(args.out, clip))) rmSync(join(args.out, clip));
      }
    }
  }

  const html = build({
    dir: args.out,
    title: args.brief,
    tagline: direction.tagline,
    hero,
    audio,
    video,
    models: models.join(", "),
  });
  writeFileSync(join(args.out, "index.html"), html, "utf8");

  console.log("");
  console.log("Creative drop complete.");
  console.log(`  direction: ${join(args.out, "direction.txt")}`);
  console.log(`  hero:      ${heroPath}`);
  if (audio) console.log(`  narration: ${join(args.out, audio)}`);
  if (video) console.log(`  motion:    ${join(args.out, video)}`);
  console.log(`  page:      ${join(args.out, "index.html")}`);
  if (!video) console.log("  motion skipped (paid-only).");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}
