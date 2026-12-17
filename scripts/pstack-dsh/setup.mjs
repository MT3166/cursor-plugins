import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { catalog, effortFor, isGPT, replaceFile } from "./routes.mjs";

const { values } = parseArgs({ options: {
  "profile-dir": { type: "string" }, budget: { type: "string" },
  "catalog-json": { type: "string" }, catalog: { type: "string" },
} });
const profile = values["profile-dir"];
if (!profile || !statSync(profile).isDirectory()) throw new Error("Use the active DSH profile directory");
const models = catalog(values);
if (!models || models.some(m => typeof m.provider !== "string" || !m.provider.trim())) {
  throw new Error("Supply authorized DSH provider/model pairs and their reasoning levels");
}

function selectRoute(models, budget) {
  let fallback;
  for (const entry of models) {
    try {
      const candidate = { selected: entry, effort: effortFor(budget, entry) };
      if (isGPT(entry.slug)) return candidate;
      fallback ??= candidate;
    } catch (error) {
      if (error.code !== "UNSUPPORTED_BUDGET") throw error;
    }
  }
  if (fallback) return fallback;
  throw new Error("No supported effort within budget for any authorized model");
}

const { selected, effort } = selectRoute(models, values.budget);
const route = { provider: selected.provider, model: selected.slug };
if (effort) route.reasoning_effort = effort;
const settings = { budget: values.budget, route };
const path = join(profile, "pstack-route.json");
const content = JSON.stringify(settings, null, 2) + "\n";
replaceFile(path, content);
if (readFileSync(path, "utf8") !== content) throw new Error("DSH route verification failed");
console.log(JSON.stringify({ ...settings, path, effort, routePreference: isGPT(route.model) ? "gpt-preferred" : "fallback" }));
