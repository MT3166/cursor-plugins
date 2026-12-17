#!/usr/bin/env node

import { existsSync, mkdirSync, readFileSync, rmSync, openSync, closeSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";

import { budgets, catalog, effortFor, isGPT, replaceFile } from "./routes.mjs";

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

function instructions(role) {
  return `Read the active pstack worker instructions and Codex adapter before working. Follow the calling skill and the assigned brief. This is the ${role} role. Stay within the brief, cite concrete evidence, and report incomplete coverage explicitly.`;
}

function toml(value) {
  return JSON.stringify(value);
}

const { values } = parseArgs({
  options: {
    "codex-home": { type: "string" },
    catalog: { type: "string" },
    "catalog-json": { type: "string" },
    budget: { type: "string" },
    model: { type: "string" },
    "allow-non-gpt": { type: "boolean" },
  },
});

const home = values["codex-home"] ?? process.env.CODEX_HOME ?? join(homedir(), ".codex");
const agents = join(home, "agents");
const { budget, model } = values;
const models = catalog(values);
if (!model?.trim() || /[\r\n]/.test(model)) throw new Error("--model is required and must be a single line");
if (!isGPT(model) && (!values["allow-non-gpt"] || models?.some(m => isGPT(m.slug)))) {
  throw new Error("Prefer available GPT models; rerun with --allow-non-gpt when no GPT model is available");
}

function resolveEffort(slug, tier, role = "default") {
  const entry = models?.find(m => m.slug === slug);
  if (models && !entry) throw new Error(role + " unavailable model: " + slug + ". Review the selected route and custom roles.");
  return effortFor(tier, entry);
}

const effort = resolveEffort(model, budget);
const read = path => existsSync(path) ? readFileSync(path, "utf8") : null;
const changes = [];
function stage(path, before, after) {
  if (before !== after) changes.push({ path, before, after });
}

// Locate root assignments without interpreting examples in strings or nested tables.
function routeFields(text, name) {
  const lines = text.split(/(?<=\n)/);
  const fields = {};
  let multiline;
  for (const [index, line] of lines.entries()) {
    if (!multiline) {
      if (/^\s*\[/.test(line)) break;
      const key = line.match(/^\s*(?:"(model(?:_reasoning_effort)?)"|'(model(?:_reasoning_effort)?)'|(model(?:_reasoning_effort)?))\s*=/);
      if (key) {
        const field = key[1] ?? key[2] ?? key[3];
        const match = line.match(/^([^=]+=[ \t]*)(["'])([^"'\r\n]+)\2([ \t]*(?:#.*)?)(\r?\n)?$/);
        if (!match || fields[field]) throw new Error("Review duplicate or unsupported " + field + " in " + name);
        const [, prefix, , value, comment, ending = ""] = match;
        fields[field] = { index, prefix, value, comment, ending };
        continue;
      }
    }
    // Ignore comments and single-line strings when looking for multiline delimiters.
    for (let i = 0; i < line.length; i++) {
      if (multiline) {
        if (multiline === '"""' && line[i] === "\\") i++;
        else if (line.startsWith(multiline, i)) {
          while (line[i + 1] === multiline[0]) i++;
          multiline = undefined;
        }
        continue;
      }
      if (line[i] === "#") break;
      const quote = line[i];
      if (quote !== '"' && quote !== "'") continue;
      if (line.startsWith(quote.repeat(3), i)) {
        multiline = quote.repeat(3);
        i += 2;
      } else {
        while (++i < line.length && line[i] !== quote) {
          if (quote === '"' && line[i] === "\\") i++;
        }
      }
    }
  }
  if (multiline || !fields.model) throw new Error("Review incomplete TOML in " + name);
  return { lines, model: fields.model, effort: fields.model_reasoning_effort };
}

function updateRoute(parsed, selected, level) {
  const { lines, model, effort } = parsed;
  if (model.value !== selected) lines[model.index] = model.prefix + toml(selected) + model.comment + model.ending;
  if (effort && level !== effort.value) {
    const assignment = level ? effort.prefix + toml(level) : "";
    lines[effort.index] = assignment + effort.comment + effort.ending;
  } else if (!effort && level) {
    const newline = model.ending || "\n";
    lines[model.index] = lines[model.index].trimEnd() + newline + "model_reasoning_effort = " + toml(level) + model.ending;
  }
  return lines.join("");
}

const marker = /^# pstack-managed-model: (.+)\r?\n/;
const pinned = /^# pstack-pinned-model\r?\n/;
function configure(name, description, previous, legacyModel) {
  const initial = previous ?? [
    "name = " + toml(name), "description = " + toml(description), "model = " + toml(model),
    "developer_instructions = " + toml(instructions(description)), "",
  ].join("\n");
  const parsed = routeFields(initial, name);
  const existing = parsed.model.value;
  const legacy = initial.includes("developer_instructions = " + toml(instructions(description)));
  const managed = initial.match(marker)?.[1];
  const original = managed ?? (legacy ? legacyModel ?? model : null);
  const custom = pinned.test(initial) || (previous !== null && original !== existing);
  const selected = custom ? existing : model;
  const level = resolveEffort(selected, budget, name);
  let content = updateRoute(parsed, selected, level).replace(marker, "");
  const newline = initial.includes("\r\n") ? "\r\n" : "\n";
  if (!custom) {
    content = "# pstack-managed-model: " + model + newline + content;
  } else if (!pinned.test(initial) && (managed || legacy)) {
    // Remember a manual edit even when a later default coincides with the pin.
    content = "# pstack-pinned-model" + newline + content;
  }
  return { content, route: { model: selected, effort: level, custom } };
}

function ownsPreset(text, tier) {
  return text?.split(/\r?\n/, 1)[0] === "# pstack profile: " + tier;
}

function preset(tier, slug, level) {
  const lines = ["# pstack profile: " + tier, "model = " + toml(slug)];
  if (level) lines.push("model_reasoning_effort = " + toml(level));
  return lines.join("\n") + "\n";
}

mkdirSync(agents, { recursive: true });
const lock = join(home, ".pstack-setup.lock");
const fd = openSync(lock, "wx");
const routes = {};
const profiles = [];
try {
  const oldPreset = read(join(home, "pstack-large.config.toml"));
  const legacyModel = ownsPreset(oldPreset, "large") ? routeFields(oldPreset, "large").model.value : null;
  for (const [name, description] of Object.entries(ROLES)) {
    const path = join(agents, name + ".toml");
    const previous = read(path);
    const { content, route } = configure(name, description, previous, legacyModel);
    routes[name] = route;
    stage(path, previous, content);
  }
  for (const tier of Object.keys(budgets)) {
    const path = join(home, "pstack-" + tier + ".config.toml");
    const previous = read(path);
    if (previous !== null && !ownsPreset(previous, tier)) {
      throw new Error("Refusing to replace a custom preset: " + path);
    }
    const parsed = previous === null ? null : routeFields(previous, path);
    let level;
    try {
      level = resolveEffort(model, tier);
    } catch (error) {
      if (error.code !== "UNSUPPORTED_BUDGET") throw error;
      if (parsed && previous === preset(tier, parsed.model.value, parsed.effort?.value)) {
        stage(path, previous, null);
      }
      continue;
    }
    profiles.push("pstack-" + tier);
    stage(path, previous, parsed ? updateRoute(parsed, model, level) : preset(tier, model, level));
  }
  const written = [];
  try {
    for (const change of changes) {
      if (read(change.path) !== change.before) throw new Error("Concurrent edit: " + change.path);
      if (change.after === null) rmSync(change.path);
      else replaceFile(change.path, change.after);
      written.push(change);
      if (read(change.path) !== change.after) throw new Error("Verification failed: " + change.path);
    }
  } catch (error) {
    for (const { path, before, after } of written.reverse()) {
      if (read(path) !== after) continue;
      if (before === null) rmSync(path);
      else replaceFile(path, before);
    }
    throw error;
  }
} finally {
  closeSync(fd);
  rmSync(lock);
}
console.log(JSON.stringify({
  codexHome: home, budget, model, effort, routePreference: isGPT(model) ? "gpt-preferred" : "fallback",
  catalogChecked: Boolean(models), roles: Object.keys(routes), routes, changed: changes.map(change => change.path),
  profiles,
  preservedExisting: Object.values(routes).filter(route => route.custom).length,
}));
