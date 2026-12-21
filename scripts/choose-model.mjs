#!/usr/bin/env node
// Choose a model that can actually run, from the live list.
// Selection rules live here instead of in prose so the agent cannot skip them.
import { resolveCli, runCli } from "./cli.mjs";

// Models known to work on a free account, best first. Used only when listing fails.
export const FALLBACKS = {
  text: ["openai/gpt-5.4-nano", "mistral/mistral-small-3.2"],
  image: ["tongyi-mai/z-image-turbo", "black-forest-labs/flux.1-schnell"],
  audio: ["openai/tts-1", "microsoft/mai-voice-2.1-flash"],
  video: [],
};

function normalise(entry) {
  return {
    name: entry.name ?? entry.id ?? "",
    title: entry.title ?? "",
    paidOnly: entry.paid_only === true,
    healthy: (entry.health?.status ?? "healthy") === "healthy",
  };
}

export function pickModel(entries, type) {
  const models = entries.map(normalise).filter((m) => m.name);
  const rank = (m) => {
    const order = FALLBACKS[type] ?? [];
    const index = order.indexOf(m.name);
    return index === -1 ? order.length : index;
  };

  const usable = models.filter((m) => !m.paidOnly && m.healthy);
  usable.sort((a, b) => rank(a) - rank(b));
  return usable[0]?.name ?? null;
}

export function paidOnly(entries, type) {
  const models = entries.map(normalise);
  return models.length > 0 && models.every((m) => m.paidOnly);
}

export function listModels(cli, type) {
  const raw = runCli(cli, ["models", "--type", type, "--reliability", "all", "--json"]);
  const parsed = JSON.parse(raw);
  const entries = Array.isArray(parsed) ? parsed : (parsed.models ?? parsed.data ?? []);
  return entries;
}

function main() {
  const [type = "image"] = process.argv.slice(2);
  let entries;
  try {
    entries = listModels(resolveCli(), type);
  } catch (error) {
    const fallback = FALLBACKS[type]?.[0];
    if (!fallback) {
      console.error(`choose-model: ${error.message}`);
      process.exit(1);
    }
    console.error(`choose-model: listing failed (${error.message}); using fallback ${fallback}`);
    console.log(fallback);
    return;
  }

  const choice = pickModel(entries, type);
  if (!choice) {
    if (paidOnly(entries, type)) {
      console.error(
        `choose-model: every ${type} model is paid-only. Quest Pollen cannot pay for it; ask the user before spending paid balance.`,
      );
    } else {
      console.error(`choose-model: no healthy free ${type} model right now. Retry later or use another type.`);
    }
    process.exit(2);
  }

  console.log(choice);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { resolveCli } = await import("./cli.mjs");
  main();
}
