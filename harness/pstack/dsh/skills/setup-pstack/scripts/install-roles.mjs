#!/usr/bin/env node

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";

const BUDGETS = {
  large: "xhigh",
  medium: "high",
  small: "medium",
};
const ROLES = {
  "pstack-feature": "Implement features and other code changes in an isolated pstack task.",
  "pstack-bug-fix": "Reproduce and fix a pstack bug with runtime evidence.",
  "pstack-perf-issue": "Measure and fix one performance issue against a baseline.",
  "pstack-hillclimb": "Improve one measured metric through verified iterations.",
  "pstack-judgment-prose": "Provide product judgment, architecture, or prose for a pstack task.",
  "pstack-swarm-worker": "Run one independent read-only investigation or verification slice.",
  "pstack-arena-astra": "Produce one independent candidate for a pstack arena.",
  "pstack-arena-terra": "Produce one independent candidate for a pstack arena.",
  "pstack-cross-judge-astra": "Judge pstack arena candidates through a separate review pass.",
  "pstack-reviewer-fable-equivalent": "Stress-test a pstack change and prove findings with a run.",
  "pstack-reviewer-terra": "Stress-test a pstack change and prove findings with a run.",
  "pstack-reviewer-astra": "Stress-test a pstack change and prove findings with a run.",
};
const PRESETS = {
  large: "xhigh",
  medium: "high",
  small: "medium",
};

function instructions(role) {
  return `Read the active pstack worker instructions and Codex adapter before working. Follow the calling skill and the assigned brief. This is the ${role} role. Stay within the brief, cite concrete evidence, and report incomplete coverage explicitly.`;
}

function setEffort(model, budget) {
  const chosen = BUDGETS[budget];
  if (chosen === undefined) {
    throw new Error(`unknown budget ${JSON.stringify(budget)}; use large, medium, or small`);
  }
  return chosen;
}

function isGptModel(model) {
  return /(?:^|\/)gpt(?:-|$)/i.test(model);
}

function toml(value) {
  return JSON.stringify(value);
}

const { values } = parseArgs({
  options: {
    "codex-home": { type: "string" },
    budget: { type: "string" },
    model: { type: "string" },
    "allow-non-gpt": { type: "boolean" },
  },
});

const budget = values.budget;
const model = values.model;
if (!["large", "medium", "small"].includes(budget)) {
  throw new Error("--budget must be large, medium, or small");
}
if (!model) throw new Error("--model is required");
const routePreference = isGptModel(model) ? "gpt-preferred" : "fallback";
if (!values["allow-non-gpt"] && routePreference === "fallback") {
  throw new Error(`model ${JSON.stringify(model)} is not GPT; rerun with --allow-non-gpt when no GPT model is available`);
}

const home = values["codex-home"] ?? process.env.CODEX_HOME ?? join(homedir(), ".codex");
const agents = join(home, "agents");
mkdirSync(agents, { recursive: true });
let preserved = 0;
for (const [name, description] of Object.entries(ROLES)) {
  const target = join(agents, `${name}.toml`);
  if (existsSync(target)) {
    const kept = readFileSync(target, "utf8");
    if (/^model = /m.test(kept)) {
      preserved += 1;
      continue;
    }
  }
  const content = [
    `name = ${toml(name)}`,
    `description = ${toml(description)}`,
    `model = ${toml(model)}`,
    `model_reasoning_effort = ${toml(setEffort(model, budget))}`,
    `developer_instructions = ${toml(instructions(description))}`,
    "",
  ].join("\n");
  writeFileSync(target, content);
}

for (const [name, effort] of Object.entries(PRESETS)) {
  writeFileSync(join(home, `pstack-${name}.config.toml`), [
    `# pstack profile: ${name}`,
    `model = ${toml(model)}`,
    `model_reasoning_effort = ${toml(effort)}`,
    "",
  ].join("\n"));
}

console.log(JSON.stringify({ codexHome: home, budget, model, routePreference, effort: setEffort(model, budget), roles: Object.keys(ROLES), profiles: Object.keys(PRESETS).map((name) => `pstack-${name}`), preservedExisting: preserved }));
