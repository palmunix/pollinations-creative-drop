#!/usr/bin/env bash
# Verify the environment can run a creative drop. Prints no credentials.
set -euo pipefail

cd "$(dirname "$0")/.."

if ! command -v node >/dev/null 2>&1; then
  echo "ERROR: Node.js 18+ is required." >&2
  exit 1
fi

echo "Node: $(node --version)"

if ! CLI=$(node -e '
  import("./scripts/cli.mjs")
    .then((m) => console.log(m.resolveCli().label))
    .catch((e) => { console.error(e.message); process.exit(1); });
' 2>&1); then
  echo "ERROR: $CLI" >&2
  exit 1
fi
echo "CLI:  $CLI"

if node -e '
  import("./scripts/cli.mjs").then((m) => {
    const ok = m.isAuthenticated(m.resolveCli());
    process.exit(ok ? 0 : 1);
  });
' 2>/dev/null; then
  echo "Auth: OK"
else
  echo "ERROR: not authenticated." >&2
  echo "Ask the user to run: polli auth login" >&2
  echo "Do not read, request or copy their key. Never work around a failed login." >&2
  exit 1
fi

echo "Balance:"
node -e '
  import("./scripts/cli.mjs").then((m) => {
    const cli = m.resolveCli();
    try { process.stdout.write(m.runCli(cli, ["usage"])); }
    catch { console.log("  (could not read balance)"); }
  });
' 2>/dev/null || echo "  (could not read balance)"

echo "Chosen models:"
for type in text image audio; do
  if MODEL=$(node scripts/choose-model.mjs "$type" 2>/dev/null); then
    echo "  $type: $MODEL"
  else
    echo "  $type: none available"
  fi
done

echo "NOTE: video models are paid-only. Quest Pollen cannot pay for them."
echo "      Run scripts/choose-model.mjs video and ask the user before spending paid balance."
echo "Preflight complete."
