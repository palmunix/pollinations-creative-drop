#!/usr/bin/env node
// Build a shareable Creative Drop page from generated assets.
//
//   node scripts/assemble.mjs --dir out --title "..." --tagline "..." \
//     --hero hero.png --audio sting.mp3 --video motion.mp4
//
// The template ships in the skill root, so this script resolves it relative to
// the repository, not to the caller's working directory.
import { readFileSync, writeFileSync, existsSync, statSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const skillRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const templatePath = join(skillRoot, "showcase.html");

export function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith("--")) continue;
    const key = argv[i].slice(2);
    const value = argv[i + 1];
    if (value === undefined || value.startsWith("--")) {
      throw new Error(`Missing value for --${key}`);
    }
    out[key] = value;
    i++;
  }
  return out;
}

export function esc(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function mediaBlock({ label, tag, src, type }) {
  return `<figure class="media">
      <div class="label">${esc(label)}</div>
      <${tag} controls src="${esc(src)}"${type ? ` type="${esc(type)}"` : ""}></${tag}>
    </figure>`;
}

export function build({ dir, title, tagline, hero, audio, video, models }) {
  if (!dir) throw new Error("Required: --dir <output directory>");
  if (!hero) throw new Error("Required: --hero <image filename>");

  const heroPath = join(dir, hero);
  if (!existsSync(heroPath)) throw new Error(`Hero file not found: ${heroPath}`);
  if (statSync(heroPath).size === 0) throw new Error(`Hero file is empty: ${heroPath}`);

  const audioBlock =
    audio && existsSync(join(dir, audio))
      ? mediaBlock({ label: "Narration", tag: "audio", src: audio, type: "audio/mpeg" })
      : "";
  const videoBlock =
    video && existsSync(join(dir, video))
      ? mediaBlock({ label: "Motion", tag: "video", src: video, type: "video/mp4" })
      : "";

  return readFileSync(templatePath, "utf8")
    .replaceAll("__TITLE__", esc(title || "Untitled drop"))
    .replaceAll("__TAGLINE__", esc(tagline || ""))
    .replaceAll("__HERO_SRC__", esc(hero))
    .replaceAll("__AUDIO_BLOCK__", audioBlock)
    .replaceAll("__VIDEO_BLOCK__", videoBlock)
    .replaceAll("__MODEL_LINE__", models ? esc(`Models: ${models}`) : "");
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const html = build(args);
  const target = join(args.dir, "index.html");
  writeFileSync(target, html, "utf8");
  console.log(`Wrote ${target}`);
  if (!args.video) console.log("No video included (optional, paid-only).");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    main();
  } catch (error) {
    console.error(`assemble.mjs: ${error.message}`);
    process.exit(1);
  }
}
