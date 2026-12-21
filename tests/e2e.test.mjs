// End-to-end test of the orchestration in scripts/drop.mjs with a stub CLI.
//
// No network, no credentials, no money: POLLI_BIN points at a fake executable
// that answers like the real CLI. This proves the whole pipeline (direction →
// image → audio → page) actually runs, not just that the helpers parse.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, existsSync, chmodSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const dropScript = fileURLToPath(new URL("../scripts/drop.mjs", import.meta.url));

// A stand-in for polli. Records every call so the test can assert on the flags.
const STUB = `#!/usr/bin/env node
const fs = require("node:fs");
const path = require("node:path");
const argv = process.argv.slice(2);
fs.appendFileSync(process.env.STUB_LOG, JSON.stringify(argv) + "\\n");

function flag(name) {
  const i = argv.indexOf(name);
  return i === -1 ? undefined : argv[i + 1];
}

if (argv[0] === "--version") { console.log("0.1.128 — stub"); process.exit(0); }

if (argv[0] === "auth" && argv[1] === "status") {
  console.log(JSON.stringify({ authenticated: process.env.STUB_AUTH !== "no", key: "sk_stub" }));
  process.exit(0);
}

if (argv[0] === "usage") { console.log("Quest: $10 paid: $2"); process.exit(0); }

if (argv[0] === "models") {
  const type = flag("--type");
  const catalog = {
    text: [
      { name: "paid/text", paid_only: true, health: { status: "healthy" } },
      { name: "openai/gpt-5.4-nano", paid_only: false, health: { status: "healthy" } }
    ],
    image: [
      { name: "broken/image", paid_only: false, health: { status: "unhealthy" } },
      { name: "tongyi-mai/z-image-turbo", paid_only: false, health: { status: "healthy" } }
    ],
    audio: [{ name: "openai/tts-1", paid_only: false, health: { status: "healthy" } }],
    video: [{ name: "paid/video", paid_only: true, health: { status: "healthy" } }]
  };
  console.log(JSON.stringify(catalog[type] || []));
  process.exit(0);
}

if (argv[0] === "gen" && argv[1] === "text") {
  console.log("a hand-painted lighthouse at dusk, warm ochre, no text in image");
  console.log("the beam sweeps slowly across a calm sea");
  console.log("Some lighthouses sell dreams. This one sells sunsets.");
  process.exit(0);
}

if (argv[0] === "gen" && argv[1] === "image") {
  const out = flag("--output");
  if (out) { fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, "PNGSTUB"); }
  process.exit(0);
}

if (argv[0] === "gen" && argv[1] === "audio") {
  const out = flag("--output");
  if (out) { fs.writeFileSync(out, "MP3STUB"); }
  process.exit(0);
}

if (argv[0] === "upload") { console.log("https://media.pollinations.ai/stub.png"); process.exit(0); }

if (argv[0] === "gen" && argv[1] === "video") {
  const out = flag("--output");
  if (out) { fs.writeFileSync(out, "MP4STUB"); }
  process.exit(0);
}

console.error("stub: unhandled " + argv.join(" "));
process.exit(3);
`;

function makeStub() {
  const dir = mkdtempSync(join(tmpdir(), "drop-e2e-"));
  const bin = join(dir, "polli");
  writeFileSync(bin, STUB);
  chmodSync(bin, 0o755);
  return { dir, bin, log: join(dir, "calls.log") };
}

function runDrop(args, env = {}) {
  const stub = makeStub();
  const out = join(stub.dir, "out");
  const result = spawnSync(process.execPath, [dropScript, ...args, "--out", out], {
    encoding: "utf8",
    env: { ...process.env, POLLI_BIN: stub.bin, STUB_LOG: stub.log, ...env },
  });
  const calls = existsSync(stub.log)
    ? readFileSync(stub.log, "utf8").trim().split("\n").filter(Boolean).map((line) => JSON.parse(line))
    : [];
  return { result, out, calls, stub };
}

test("drop runs the full pipeline and writes every asset", () => {
  const { result, out, calls } = runDrop(["--brief", "a lighthouse", "--mood", "warm, calm"]);

  assert.equal(result.status, 0, result.stderr);

  assert.ok(existsSync(join(out, "direction.txt")), "direction.txt");
  assert.ok(existsSync(join(out, "hero.png")), "hero.png");
  assert.ok(existsSync(join(out, "sting.mp3")), "sting.mp3");
  assert.ok(existsSync(join(out, "index.html")), "index.html");

  const direction = readFileSync(join(out, "direction.txt"), "utf8").trim().split("\n");
  assert.equal(direction.length, 3);

  const page = readFileSync(join(out, "index.html"), "utf8");
  assert.match(page, /<h1>a lighthouse<\/h1>/);
  assert.match(page, /Some lighthouses sell dreams/);
  assert.match(page, /sting\.mp3/);
  assert.doesNotMatch(page, /__[A-Z_]+__/, "no template placeholder may survive");

  // It must have used the healthy free models, never the paid or broken ones.
  const imageCall = calls.find((c) => c[0] === "gen" && c[1] === "image");
  assert.ok(imageCall.join(" ").includes("tongyi-mai/z-image-turbo"));
  assert.ok(!imageCall.join(" ").includes("broken/image"));
  const textCall = calls.find((c) => c[0] === "gen" && c[1] === "text");
  assert.ok(!textCall.join(" ").includes("paid/text"));
});

test("drop respects --format wide by asking for 1536x1024", () => {
  const { result, calls } = runDrop(["--brief", "x", "--mood", "y", "--format", "wide"]);
  assert.equal(result.status, 0, result.stderr);
  const imageCall = calls.find((c) => c[0] === "gen" && c[1] === "image").join(" ");
  assert.match(imageCall, /--width 1536/);
  assert.match(imageCall, /--height 1024/);
});

test("drop skips the motion clip when the only video model is paid-only", () => {
  const { result, out } = runDrop(["--brief", "x", "--mood", "y", "--motion", "--yes-paid"]);
  assert.equal(result.status, 0, result.stderr);
  assert.ok(!existsSync(join(out, "motion.mp4")), "no paid clip should be produced");
  assert.match(result.stdout, /paid-only/i);
  assert.doesNotMatch(readFileSync(join(out, "index.html"), "utf8"), /<video/);
});

test("drop refuses to run when the CLI is not authenticated", () => {
  const { result, out } = runDrop(["--brief", "x", "--mood", "y"], { STUB_AUTH: "no" });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /polli auth login/);
  assert.ok(!existsSync(join(out, "hero.png")), "nothing may be generated without login");
});

test("drop fails early on a bad --format instead of guessing", () => {
  const { result } = runDrop(["--brief", "x", "--mood", "y", "--format", "ultrawide"]);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Unknown --format/);
});
