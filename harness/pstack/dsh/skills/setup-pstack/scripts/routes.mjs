import { readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";

export const budgets = { large: "xhigh", medium: "high", small: "medium" };
const ladder = ["low", "medium", "high", "xhigh"];
export const isGPT = model => /(?:^|\/)gpt(?:-|$)/i.test(model);

export function catalog(values) {
  const path = values.catalog;
  const inline = values["catalog-json"];
  if (path !== undefined && inline !== undefined) throw new Error("Supply only one model catalog");
  if (path?.trim() === "" || inline?.trim() === "") throw new Error("Model catalog argument cannot be empty");
  const raw = path !== undefined ? readFileSync(path, "utf8") : inline;
  if (raw === undefined) return null;
  const { models } = JSON.parse(raw);
  if (!Array.isArray(models)) throw new Error("Expected a models array");
  const available = models.filter(m => m.supported_in_api !== false && m.visibility !== "hide");
  if (!available.length || available.some(m => typeof m.slug !== "string" || !m.slug.trim())) {
    throw new Error("Expected available models with nonempty slugs");
  }
  return available;
}

export function effortFor(budget, entry) {
  if (!Object.hasOwn(budgets, budget)) throw new Error("--budget must be large, medium, or small");
  const target = budgets[budget];
  if (!entry) return target;
  const levels = entry.supported_reasoning_levels;
  if (!Array.isArray(levels)) throw new Error("Missing reasoning levels for " + entry.slug);
  if (!levels.length) return null;
  const supported = levels.map(level => typeof level === "string" ? level : level.effort);
  const effort = ladder.slice(0, ladder.indexOf(target) + 1).findLast(level => supported.includes(level));
  if (!effort) {
    const error = new Error("No supported effort within budget for " + entry.slug);
    error.code = "UNSUPPORTED_BUDGET";
    throw error;
  }
  return effort;
}

export function replaceFile(path, content) {
  const temp = path + "." + randomUUID();
  try {
    writeFileSync(temp, content, { flag: "wx", mode: 0o600 });
    renameSync(temp, path);
  } finally {
    rmSync(temp, { force: true });
  }
}
