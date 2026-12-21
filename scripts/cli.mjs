// Locate and invoke the Pollinations CLI without touching credentials.
// Credentials stay inside the CLI's own store; this module never reads keys.
import { spawnSync } from "node:child_process";

const NPX_FALLBACK = ["--yes", "@pollinations/cli"];

export function resolveCli(env = process.env) {
  if (env.POLLI_BIN) {
    return { cmd: env.POLLI_BIN, prefix: [], label: env.POLLI_BIN };
  }

  const direct = spawnSync("polli", ["--version"], { encoding: "utf8" });
  if (!direct.error && direct.status === 0) {
    return { cmd: "polli", prefix: [], label: "polli" };
  }

  const npx = spawnSync("npx", [...NPX_FALLBACK, "--version"], { encoding: "utf8" });
  if (!npx.error && npx.status === 0) {
    return { cmd: "npx", prefix: NPX_FALLBACK, label: "npx @pollinations/cli" };
  }

  throw new Error(
    "Neither `polli` nor `npx` is available. Install Node.js 18+ and run `npm install -g @pollinations/cli`.",
  );
}

export function runCli(cli, argv, options = {}) {
  const result = spawnSync(cli.cmd, [...cli.prefix, ...argv], {
    encoding: "utf8",
    ...options,
  });

  if (result.error) {
    throw new Error(`Could not run ${cli.label}: ${result.error.message}`);
  }

  if (result.status !== 0) {
    const raw = `${result.stderr || ""}\n${result.stdout || ""}`.trim();
    const tail = raw.split("\n").filter(Boolean).slice(-4).join(" ");
    throw new Error(`${cli.label} ${argv[0]} ${argv[1] ?? ""} failed (exit ${result.status}): ${tail}`);
  }

  return result.stdout ?? "";
}

export function isAuthenticated(cli) {
  const raw = runCli(cli, ["auth", "status", "--json"]);
  try {
    return JSON.parse(raw).authenticated === true;
  } catch {
    return false;
  }
}
