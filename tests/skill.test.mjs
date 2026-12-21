// The skill ships no test runner dependency: `npm test` runs this with Node's
// built-in test module, so a fresh clone can validate itself offline.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { pickModel, paidOnly, FALLBACKS } from "../scripts/choose-model.mjs";
import { parseArgs as parseAssembleArgs, esc, build } from "../scripts/assemble.mjs";
import { parseArgs as parseDropArgs, splitDirection, directionPrompt } from "../scripts/drop.mjs";

test("pickModel skips paid-only and unhealthy models", () => {
  const entries = [
    { name: "paid/model", paid_only: true, health: { status: "healthy" } },
    { name: "broken/model", paid_only: false, health: { status: "unhealthy" } },
    { name: "community/owner/ok", paid_only: false, health: { status: "healthy" } },
  ];
  assert.equal(pickModel(entries, "image"), "community/owner/ok");
});

test("pickModel prefers a documented starting point when both are healthy", () => {
  const entries = [
    { name: "community/owner/other", paid_only: false, health: { status: "healthy" } },
    { name: FALLBACKS.image[1], paid_only: false, health: { status: "healthy" } },
    { name: FALLBACKS.image[0], paid_only: false, health: { status: "healthy" } },
  ];
  assert.equal(pickModel(entries, "image"), FALLBACKS.image[0]);
});

test("pickModel returns null when nothing is usable", () => {
  assert.equal(pickModel([], "image"), null);
  assert.equal(pickModel([{ name: "a/b", paid_only: true }], "video"), null);
});

test("paidOnly is true only when every listed model costs money", () => {
  assert.equal(paidOnly([{ name: "a", paid_only: true }], "video"), true);
  assert.equal(paidOnly([{ name: "a", paid_only: true }, { name: "b", paid_only: false }], "video"), false);
  assert.equal(paidOnly([], "video"), false, "an empty list is not proof of paid-only");
});

test("splitDirection accepts a clean three-line reply", () => {
  const parsed = splitDirection("a hand-painted lighthouse\na slow beam sweep\nBuy a sunset.");
  assert.deepEqual(parsed, {
    image: "a hand-painted lighthouse",
    motion: "a slow beam sweep",
    tagline: "Buy a sunset.",
  });
});

test("splitDirection strips numbering and bullets from the model", () => {
  const parsed = splitDirection("1. hero prompt\n2) motion prompt\n- spoken line");
  assert.equal(parsed.image, "hero prompt");
  assert.equal(parsed.motion, "motion prompt");
  assert.equal(parsed.tagline, "spoken line");
});

test("splitDirection refuses a short reply instead of guessing", () => {
  assert.throws(() => splitDirection("only one line"), /Expected 3 lines/);
});

test("directionPrompt keeps the three contracts the rest of the run relies on", () => {
  const prompt = directionPrompt({ brief: "a lighthouse", mood: "nostalgic, warm", language: "Portuguese" });
  assert.match(prompt, /a lighthouse/);
  assert.match(prompt, /Portuguese/);
  assert.match(prompt, /no text in image/);
});

test("assemble parseArgs rejects a flag with no value", () => {
  assert.throws(() => parseAssembleArgs(["--dir"]), /Missing value for --dir/);
  assert.deepEqual(parseAssembleArgs(["--dir", "out", "--hero", "h.png"]), { dir: "out", hero: "h.png" });
});

test("esc neutralises HTML so a brief cannot inject markup", () => {
  assert.equal(esc('<img src=x onerror="a">&'), "&lt;img src=x onerror=&quot;a&quot;&gt;&amp;");
});

test("build fills the template and omits absent media", () => {
  const dir = mkdtempSync(join(tmpdir(), "drop-test-"));
  writeFileSync(join(dir, "hero.png"), "fake-png-bytes");
  const html = build({ dir, title: "Lighthouse", tagline: "Buy a sunset.", hero: "hero.png" });
  assert.match(html, /<h1>Lighthouse<\/h1>/);
  assert.match(html, /src="hero\.png"/);
  assert.doesNotMatch(html, /__TITLE__|__HERO_SRC__|__AUDIO_BLOCK__|__VIDEO_BLOCK__/);
  assert.doesNotMatch(html, /<audio/);
});

test("build includes narration when the file exists", () => {
  const dir = mkdtempSync(join(tmpdir(), "drop-test-"));
  writeFileSync(join(dir, "hero.png"), "fake-png-bytes");
  writeFileSync(join(dir, "sting.mp3"), "fake-mp3");
  const html = build({ dir, title: "T", hero: "hero.png", audio: "sting.mp3" });
  assert.match(html, /<audio controls src="sting\.mp3"/);
});

test("build fails loudly when the hero is missing", () => {
  const dir = mkdtempSync(join(tmpdir(), "drop-test-"));
  assert.throws(() => build({ dir, hero: "missing.png" }), /Hero file not found/);
});

test("build fails on a zero-byte hero instead of shipping a broken page", () => {
  const dir = mkdtempSync(join(tmpdir(), "drop-test-"));
  writeFileSync(join(dir, "hero.png"), "");
  assert.throws(() => build({ dir, hero: "hero.png" }), /Hero file is empty/);
});

test("drop parseArgs defaults to square English and treats motion as a flag", () => {
  const args = parseDropArgs(["--brief", "x", "--mood", "y", "--out", "o", "--motion"]);
  assert.equal(args.format, "square");
  assert.equal(args.language, "English");
  assert.equal(args.motion, true);
  assert.equal(args["yes-paid"], undefined, "spending paid balance must be opted into explicitly");
});

test("assemble resolves its template from the skill root, not the caller's cwd", () => {
  const skillRoot = new URL("../showcase.html", import.meta.url);
  const template = readFileSync(skillRoot, "utf8");
  assert.match(template, /__HERO_SRC__/);
});

test("every path mentioned in SKILL.md exists in the repository", () => {
  const skill = readFileSync(new URL("../SKILL.md", import.meta.url), "utf8");
  const referenced = [...skill.matchAll(/`(scripts\/[a-z.-]+|showcase\.html|api-recipes\.md|auth-balance-and-pay\.md)`/g)]
    .map((match) => match[1]);
  assert.ok(referenced.length > 0, "SKILL.md should reference its own files");

  for (const relative of new Set(referenced)) {
    const target = new URL(`../${relative}`, import.meta.url);
    assert.doesNotThrow(() => readFileSync(target), `SKILL.md references a missing file: ${relative}`);
  }
});
