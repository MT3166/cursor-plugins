#!/usr/bin/env node

import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, posix, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PSTACK = join(ROOT, "pstack");
const SKILLS = join(PSTACK, "skills");
// Outside pstack/ so Cursor, which copies the whole plugin folder, does not install this tree too.
const OUT = join(ROOT, "harness", "pstack");
const HOSTS = new Map([
  ["claude-code", "Claude Code"],
  ["codex", "Codex"],
  ["dsh", "DeepSeek Harness"],
]);
const GUIDE = "docs/guide";
const COMMAND = "node scripts/generate-pstack-harness-trees.mjs";
const GITHUB = "https://github.com/cursor/plugins";
const LINK = /\]\(([^)\s]+)\)/g;
const README = `# pstack harness tree

This folder is generated from \`pstack/skills\`, \`pstack/agents\`, \`pstack/${GUIDE}\`, \`pstack/docs/harness\`, \`pstack/README.md\`, \`pstack/LICENSE\`, \`pstack/plugin.json\`, \`scripts/pstack-community\`, and \`scripts/pstack-dsh\`. Do not edit it by hand.

Cursor uses \`pstack/\` directly. Claude Code installs \`claude-code/\`, Codex installs \`codex/\`, and DeepSeek Harness installs \`dsh/\`. Each tree includes an adapter and installation instructions for its host. A relative link to an omitted pstack file points at that file on GitHub \`main\` instead.

Quick starts: [Codex](codex/README.md) · [DSH](dsh/README.md) · [中文 Codex](codex/README.zh-CN.md) · [中文 DSH](dsh/README.zh-CN.md)

After editing those sources, run \`${COMMAND}\` from the repository root and commit the result.
`;

const TERMS = [
  { key: "`Task`", re: /`Task`|\bTask (tool|subagent|call)/ },
  { key: "`AskQuestion`", re: /AskQuestion/ },
  { key: "todolist", re: /\btodo ?list\b/i },
  { key: "generalPurpose", re: /generalPurpose/ },
  { key: "poteto-agent", re: /poteto-agent/ },
  { key: "comment-sicko", re: /comment-sicko/ },
  { key: "`readonly: true`", re: /readonly: (true|false)|readonly\/Ask/ },
  { key: "`environment: \"cloud\"`", re: /environment: "(cloud|local)"/ },
  { key: "cloud_base_branch", re: /cloud_base_branch/ },
  { key: "`run_in_background: true`", re: /run_in_background/ },
  { key: "`resume`", re: /`resume`/ },
  { key: "`file_attachments`", re: /file_attachments/ },
  { key: "claude-", re: /\bclaude-[a-z]+-\d/ },
  { key: "grok-", re: /\bgrok-\d/ },
  { key: "gpt-", re: /\bgpt-\d/ },
  { key: "inherit-parent", re: /inherit-parent/ },
  { key: "pstack-models.mdc", re: /pstack-models\.mdc/ },
  { key: ".cursor/skills/", re: /\.cursor\/skills/ },
  { key: "~/.cursor/plugins/", re: /\.cursor\/plugins|\.cursor-plugin/ },
  { key: ".cursor/rules/", re: /\.cursor\/rules|always-applied rule/ },
  { key: "agent-transcripts", re: /agent-transcripts|\.cursor\/projects/ },
  { key: "Cursor-only features", re: /Bugbot|Cursor [Aa]utomation|cursor\.(sh|com)\/automations|[Cc]loud [Aa]gent|built-in PR tool/ },
];
const ROUTE_KEY = "Run another pstack skill";
const SKILL_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;
const CODEX_MODEL_SECTION = /## Subagents\n\n\*\*Use `subagent_type: "poteto-agent"`[\s\S]*?(?=\n## Writing the reply)/;
const CODEX_MODEL_SECTION_BODY = `## Subagents

The skill picker exposes this workflow. A spawned Codex role may expose a different tool set.

Use the generated Codex role for each delegated job. Every child brief starts with \`Read <pstack>/skills/poteto-mode/worker.md before anything else.\` and includes the goal, scope, verification, and report shape. Use \`fork_turns: "none"\` so the child works from its brief. If delegation is unavailable, perform the supported checks inline and report which independent checks were skipped.

| Job | Codex role |
| --- | --- |
| Features and refactoring | \`pstack-feature\` |
| Bug fixes | \`pstack-bug-fix\` |
| One performance fix | \`pstack-perf-issue\` |
| Sustained metric improvement | \`pstack-hillclimb\` |
| Architecture, product judgment, or prose | \`pstack-judgment-prose\` |
| Independent swarm slices | \`pstack-swarm-worker\` |
| Arena candidates and cross-judge | \`pstack-arena-astra\`, \`pstack-arena-terra\`, \`pstack-cross-judge-astra\` |
| Adversarial review | \`pstack-reviewer-fable-equivalent\`, \`pstack-reviewer-terra\`, \`pstack-reviewer-astra\` |

\`/setup-pstack\` fills these role files under \`$CODEX_HOME/agents\`, preferring GPT models and falling back to another model available to the current agent when necessary. It updates budgets while preserving custom models. Codex registers each role by its inner \`name\`. The roles inherit the parent's model, reasoning effort, provider, permissions, and MCP servers unless their files set \`model\` and \`model_reasoning_effort\`. Re-run \`/setup-pstack\` to fill a missing role.

Read the selected role file before delegation. Pass its role through \`agent_type\` when advertised. \`task_name\` is separate and accepts lowercase letters, digits and underscores. If the tool also offers explicit model or reasoning fields, pass the values from that role. Do not substitute Cursor model slugs. If the role is unavailable, use the parent model and report the inherited route. A role name in the prompt does not select that role file.

If \`agent_type\` is absent, the current session cannot select a pstack role file. Use explicit model and effort fields only when offered. Otherwise run on the parent model and report that the configured role was not selected.

Panels use available distinct models under the parent's provider. If the agent tool exposes no model selector or role support, run distinct review passes on the parent model and name that limitation. Verification runs on \`pstack-swarm-worker\` or the matching reviewer role.

When reading the agent tool catalog, the canonical role name comes from the role file name. A picker suffix such as \`pstack-<role>\` does not establish that \`spawn_agent\` accepts that suffix.

You own every subagent's work. Review the diff and write your own summary.

**Fresh subagents by default.** Give a fix round, a follow-up, a retry, or the next queue item a fresh child with the original brief, every later directive, and the prior agent's report and branch. Resume an existing child only when its state is expensive to move.
`;
const CODEX_SKILL_MODEL_SECTIONS = new Map([
  ["arena", {
    from: /3\. Pick the runners from the `arena runners` line[\s\S]*?(?=\n4\. Give each candidate)/,
    body: `3. Use the generated Codex roles and the models available under the parent's provider. Prefer \`pstack-feature\`, \`pstack-arena-astra\`, and \`pstack-arena-terra\` for distinct candidate passes. Pass each role through \`agent_type\` when advertised. If the tool also exposes explicit model or reasoning fields, use the values from that role file. Keep at least two candidates. When neither role nor model selection is available, run distinct candidate passes on the parent model and name that limitation.`,
  }],
  ["arena-judge", {
    from: /After all Phase B candidates complete, spawn one readonly judge[\s\S]*?(?=\n## Phase D)/,
    body: `After all Phase B candidates complete, use \`pstack-cross-judge-astra\` for a read-only judge. Prefer a different available model under the parent's provider when the agent tool exposes model selection. If only the parent model is available, run the judge as a separate pass and name that limitation. While you read in Phase D, the judge scores each candidate by path label on each rubric criterion and recommends a base.`,
  }],
  ["swarm", {
    from: /3\. Pick the worker model from the `swarm workers` line[\s\S]*?(?=\n4\. Give each worker)/,
    body: `3. Use \`pstack-swarm-worker\` for independent work and verification. Pass it through \`agent_type\` when advertised. If the tool also exposes explicit model or reasoning fields, pass the values from that role file. For a model race, name each available pstack role up front and use only models from the parent provider. When neither role nor model selection exists, run the workers on the parent model and name that limitation.`,
  }],
  ["swarm-fanout", {
    from: /Spawn all N workers in one message with `subagent_type: generalPurpose`[\s\S]*?(?=\n## Phase C)/,
    body: `Spawn all N workers together with \`fork_turns: "none"\`. Give each a self-contained brief, exact slice, verification method, and report shape. For workers that need an isolated checkout, use an available worktree tool and give the child its path. If the tool offers continuation, retain the child ID and use the exposed continuation field.`,
  }],
  ["interrogate", {
    from: /Run Phase A steps 3 and 4 and Phase B of the \*\*arena\*\* skill, with four changes\.[\s\S]*?(?=\n> Break this change)/,
    body: `Run Phase A steps 3 and 4 and Phase B of the **arena** skill with four review passes. Use the \`pstack-reviewer-*\` roles for the adversaries. Copy the scope's uncommitted changes into each isolated worktree. Prefer distinct available models under the parent provider when the tool exposes model selection. When it does not, run distinct passes on the parent model and name that limitation. Give each adversary the scope, the intent, and this brief:`,
  }],
]);
const CODEX_PLAYBOOK_ROLES = new Map([
  ["feature", "pstack-feature"],
  ["bug-fix", "pstack-bug-fix"],
  ["perf-issue", "pstack-perf-issue"],
  ["hillclimb", "pstack-hillclimb"],
  ["refactoring", "pstack-feature"],
]);

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    if (name === ".DS_Store" || name === "node_modules") return [];
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

function file(path) {
  return { bytes: readFileSync(path), executable: (statSync(path).mode & 0o111) !== 0 };
}

const skills = readdirSync(SKILLS).filter((name) => existsSync(join(SKILLS, name, "SKILL.md")));

function classify(skill) {
  const dir = join(SKILLS, skill);
  const others = skills.filter((name) => name !== skill).join("|");
  const route = new RegExp(`the \\*\\*(?<bold>${others})\\*\\* skill|\`/(?<command>${others})\``, "g");
  const linksToSkill = (line, name) => line.includes(`(../${name}/`);
  const namesBareSkill = (line) =>
    [...line.matchAll(route)].some(({ groups }) => !linksToSkill(line, groups.bold ?? groups.command));
  const usesCursorNames = new Set();
  for (const path of walk(dir).filter((path) => path.endsWith(".md"))) {
    const text = readFileSync(path, "utf8");
    for (const term of TERMS) if (term.re.test(text)) usesCursorNames.add(term.key);
    if (text.split("\n").some(namesBareSkill)) usesCursorNames.add(ROUTE_KEY);
  }
  const text = readFileSync(join(dir, "SKILL.md"), "utf8");
  const wrap = usesCursorNames.size > 0 && /^# /m.test(text);
  return { usesCursorNames, wrap };
}

const classes = new Map(skills.map((skill) => [skill, classify(skill)]));
const problems = [];
const users = new Map();
for (const [skill, { usesCursorNames, wrap }] of classes) {
  if (usesCursorNames.size > 0 && !wrap) problems.push(`skills/${skill}/SKILL.md uses Cursor names but has no H1`);
  for (const key of usesCursorNames) users.set(key, [...(users.get(key) ?? []), skill]);
  // Cursor runs a skill by its folder name and Claude Code lists it by its frontmatter `name`, so the two must match. The Agent Skills spec limits both to SKILL_NAME.
  const frontmatter = readFileSync(join(SKILLS, skill, "SKILL.md"), "utf8").match(FRONTMATTER)?.[1] ?? "";
  const name = frontmatter.match(/^name:(.*)$/m)?.[1].trim().replace(/^(["'])(.*)\1$/, "$2");
  if (name !== skill) problems.push(`skills/${skill}/SKILL.md has name ${JSON.stringify(name ?? "")}, not its folder name ${skill}`);
  if (!SKILL_NAME.test(skill) || skill.length > 64) problems.push(`skills/${skill} is not lowercase words joined by hyphens, at most 64 characters`);
}
for (const [host, label] of HOSTS) {
  const adapter = readFileSync(join(PSTACK, `docs/harness/${host}.md`), "utf8");
  for (const [key, using] of users) {
    if (!adapter.includes(key)) problems.push(`${label} adapter has no row for ${key}, used by ${using.join(", ")}`);
  }
}
for (const problem of problems) console.log(`FAIL ${problem}`);
if (problems.length > 0) process.exit(1);

// The pstack-relative path that a relative link in `from` points at, if that path exists.
function resolve(from, href) {
  const target = href.replace(/[#?].*/, "");
  if (!target || /^[a-z][a-z0-9+.-]*:/i.test(target)) return undefined;
  const path = posix.join(posix.dirname(from), target).replace(/\/$/, "");
  return existsSync(join(PSTACK, path)) ? path : undefined;
}

function has(files, path) {
  return files.has(path) || [...files.keys()].some((key) => key.startsWith(`${path}/`));
}

const upstream = file(join(PSTACK, "plugin.json"));
const { name, version, description, license } = JSON.parse(upstream.bytes);
const COMMUNITY_VERSION = "0.17.0";
const communitySkills = ["help", "status", "doctor"];
const community = join(ROOT, "scripts", "pstack-community");

function addCommunityFiles(host, label, files) {
  const codex = host === "codex";
  const vars = {
    host: label, id: host, prefix: codex ? "$pstack:" : "/pstack-",
    upstream: version, release: COMMUNITY_VERSION,
    profile: codex ? "Use the active CODEX_HOME." : "Use the supplied active profile directory, safely quoted. Omit --profile-dir when unknown.",
    args: codex ? "" : " --profile-dir '<active profile directory>'",
    tools: codex ? "spawn_agent, agent_type and request_user_input" : "subagent, list_subagent_models and ask_user_question",
    discovery: codex ? "Compare configured role names and routes with the current session catalog when available. Report missing role selectors or unverifiable models."
      : "If available, query list_subagent_models for the saved provider, model and supported efforts. Report stale routes and inherited routing. Otherwise mark model availability unknown.",
  };
  const template = path => readFileSync(join(community, path), "utf8");
  function add(path, source) {
    const rendered = source.replace(/{{(\w+)}}/g, (_, key) => {
      if (!Object.hasOwn(vars, key)) throw new Error("Unknown pstack template field " + key);
      return vars[key];
    });
    files.set(path, { bytes: Buffer.from(rendered), executable: false });
  }
  const readme = codex ? template("codex.md") : readFileSync(join(ROOT, "scripts/pstack-dsh/README.md"), "utf8");
  add("README.md", readme + template("compatibility.md"));
  add("README.zh-CN.md", template("README.zh-CN.md"));
  for (const name of communitySkills) {
    const path = "skills/" + name;
    if (files.has(path + "/SKILL.md")) throw new Error("Upstream skill conflicts with " + name);
    add(path + "/SKILL.md", template(name + ".md"));
    if (codex) add(path + "/agents/openai.yaml", "policy:\n  allow_implicit_invocation: false\n");
  }
  files.set("skills/status/inspect.mjs", file(join(community, "inspect.mjs")));
  add("skills/status/bundle.json", JSON.stringify({
    host, version: COMMUNITY_VERSION, upstream: version, skills: [...skills, ...communitySkills].sort(),
  }, null, 2) + "\n");
}


function render(host, label) {
  const adapter = `docs/harness/${host}.md`;
  const hostDocs = host === "codex" ? walk(join(PSTACK, "docs", "harness", "codex")) : [];
  const copies = [
    ...walk(SKILLS),
    ...walk(join(PSTACK, "agents")),
    ...walk(join(PSTACK, GUIDE)),
    ...hostDocs,
    join(PSTACK, adapter),
    join(PSTACK, "README.md"),
  ];
  const files = new Map(copies.map((path) => [relative(PSTACK, path), file(path)]));
  const line =
    `In ${label}, read [the ${label} adapter](../../${adapter}) once per session before you follow this skill. ` +
    `It maps the Cursor names in pstack skills to ${label}.`;
  for (const [skill, { wrap }] of classes) {
    const path = `skills/${skill}/SKILL.md`;
    const text = files.get(path).bytes.toString("utf8");
    if (host === "dsh" && skill === "setup-pstack") {
      files.set(path, file(join(ROOT, "scripts", "pstack-dsh", "setup-pstack.md")));
      files.set("skills/setup-pstack/scripts/setup.mjs", file(join(ROOT, "scripts", "pstack-dsh", "setup.mjs")));
      files.delete("skills/setup-pstack/scripts/install-roles.mjs");
    } else if (host === "codex" && skill === "setup-pstack") {
      const body = (text.match(FRONTMATTER)?.[0] ?? "")
        .replace(/^description:.*$/m, "description: Configure pstack's per-role models, preferring GPT, and reasoning budget in Codex. Use for /setup-pstack or changing pstack model choices.");
      files.get(path).bytes = Buffer.from(`${body}\n# Setup pstack in Codex\n\nRead [the Codex setup workflow](../../docs/harness/codex/setup-pstack.md) and follow it.\n`);
    } else if (host === "codex" && skill === "poteto-mode") {
      files.get(path).bytes = Buffer.from(
        text.replace(CODEX_MODEL_SECTION, `${CODEX_MODEL_SECTION_BODY}\n`).replace(/^(# .*)\n+/m, `$1\n\n${line}\n\n`),
      );
    } else if (host === "codex" && skill === "arena") {
      const arena = CODEX_SKILL_MODEL_SECTIONS.get("arena");
      const judge = CODEX_SKILL_MODEL_SECTIONS.get("arena-judge");
      files.get(path).bytes = Buffer.from(
        text.replace(arena.from, arena.body).replace(judge.from, judge.body)
          .replace(/^(# .*)\n+/m, `$1\n\n${line}\n\n`),
      );
    } else if (host === "codex" && skill === "swarm") {
      const workers = CODEX_SKILL_MODEL_SECTIONS.get("swarm");
      const fanout = CODEX_SKILL_MODEL_SECTIONS.get("swarm-fanout");
      files.get(path).bytes = Buffer.from(
        text.replace(workers.from, workers.body).replace(fanout.from, fanout.body)
          .replace(/^(# .*)\n+/m, `$1\n\n${line}\n\n`),
      );
    } else if (host === "codex" && skill === "interrogate") {
      const fanout = CODEX_SKILL_MODEL_SECTIONS.get("interrogate");
      files.get(path).bytes = Buffer.from(
        text.replace(fanout.from, fanout.body).replace(/^(# .*)\n+/m, `$1\n\n${line}\n\n`),
      );
    } else if (wrap) {
      files.get(path).bytes = Buffer.from(text.replace(/^(# .*)\n+/m, `$1\n\n${line}\n\n`));
    }
    const frontmatter = text.match(FRONTMATTER)?.[1] ?? "";
    if (host === "codex" && /^disable-model-invocation: true\r?$/m.test(frontmatter)) {
      files.set(`skills/${skill}/agents/openai.yaml`, {
        bytes: Buffer.from("policy:\n  allow_implicit_invocation: false\n"),
        executable: false,
      });
    }
  }
  if (host === "codex") {
    for (const [playbook, role] of CODEX_PLAYBOOK_ROLES) {
      const path = `skills/poteto-mode/playbooks/${playbook}.md`;
      const content = files.get(path).bytes.toString("utf8");
      files.get(path).bytes = Buffer.from(content
        .replace(/configured (?:feature|bug-fix|perf-issue|hillclimb|refactoring) model \(default `claude-opus-5-5-xhigh-fast`\)/g, `\`${role}\` role`)
        .replace(/configured (?:feature|bug-fix|perf-issue|hillclimb|refactoring) model/g, `\`${role}\` role`));
    }
  }
  if (host === "codex" || host === "dsh") addCommunityFiles(host, label, files);
  files.set("LICENSE", file(join(PSTACK, "LICENSE")));
  const addJson = (path, value) => files.set(path, { bytes: Buffer.from(`${JSON.stringify(value, null, 2)}\n`), executable: false });
  if (host === "claude-code") {
    files.set("plugin.json", upstream);
    files.set(".claude-plugin/plugin.json", upstream);
  } else if (host === "codex") {
    addJson(".codex-plugin/plugin.json", { name, version: COMMUNITY_VERSION, description, skills: "./skills/" });
  } else if (host === "dsh") {
    files.delete("skills/setup-pstack/scripts/roles.mjs");
    for (const path of ["index.js", "cordis.patch.yml"]) {
      files.set(path, file(join(ROOT, "scripts", "pstack-dsh", path)));
    }
    addJson("package.json", {
      name: "@maybemt/dsh-pstack",
      version: COMMUNITY_VERSION,
      description,
      license,
      type: "module",
      repository: {
        type: "git",
        url: "git+https://github.com/MT3166/cursor-plugins.git",
        directory: "harness/pstack/dsh",
      },
      keywords: ["dsh-plugin", "pstack"],
      exports: { ".": "./index.js", "./package.json": "./package.json" },
      files: ["index.js", "cordis.patch.yml", "README.zh-CN.md", "skills", "agents", "docs"],
      engines: { dsh: ">=0.2.2-rc.5" },
      dependencies: { yaml: "^2.4.2" },
      dsh: { manifestVersion: 1, bundle: { patch: "./cordis.patch.yml" } },
    });
  }
  for (const [path, entry] of files) {
    if (!path.endsWith(".md")) continue;
    const text = entry.bytes.toString("utf8").replace(LINK, (link, href) => {
      const target = resolve(path, href);
      if (!target || target.split("/")[0] === ".." || has(files, target)) return link;
      const kind = statSync(join(PSTACK, target)).isDirectory() ? "tree" : "blob";
      return `](${GITHUB}/${kind}/main/pstack/${target}${href.slice(href.search(/[#?]|$/))})`;
    });
    entry.bytes = Buffer.from(text);
  }
  return files;
}

// Each host installs only its tree, so relative links must resolve inside that tree.
// Links to pstack files that the tree leaves out already point at GitHub, so a failure here is a link that leaves pstack/.
const rendered = new Map([["README.md", { bytes: Buffer.from(README), executable: false }]]);
const dangling = [];
for (const [host, label] of HOSTS) {
  const files = render(host, label);
  for (const [path, entry] of files) {
    rendered.set(`${host}/${path}`, entry);
    if (!path.endsWith(".md")) continue;
    for (const [, href] of entry.bytes.toString("utf8").matchAll(LINK)) {
      const target = resolve(path, href);
      if (target && !has(files, target)) dangling.push(`harness/pstack/${host}/${path} links to ${href}, which is not in the tree`);
    }
  }
}
for (const link of dangling) console.log(`FAIL ${link}`);
if (dangling.length > 0) process.exit(1);

if (process.argv.includes("--check")) {
  const onDisk = new Map(existsSync(OUT) ? walk(OUT).map((path) => [relative(OUT, path), file(path)]) : []);
  const drifted = [...new Set([...rendered.keys(), ...onDisk.keys()])].sort().filter((path) => {
    const [want, have] = [rendered.get(path), onDisk.get(path)];
    return !want || !have || !want.bytes.equals(have.bytes) || want.executable !== have.executable;
  });
  for (const path of drifted.slice(0, 20)) console.log(`harness/pstack/${path}`);
  if (drifted.length > 0) {
    console.log(`harness/pstack is out of date. Run \`${COMMAND}\` and commit the result.`);
    process.exit(1);
  }
  console.log("harness/pstack is up to date.");
} else {
  rmSync(OUT, { recursive: true, force: true, maxRetries: 3 });
  for (const [path, { bytes, executable }] of rendered) {
    mkdirSync(dirname(join(OUT, path)), { recursive: true });
    writeFileSync(join(OUT, path), bytes);
    chmodSync(join(OUT, path), executable ? 0o755 : 0o644);
  }
  const wrapped = [...classes.values()].filter(({ wrap }) => wrap).length;
  console.log(`${HOSTS.size} harness trees with ${skills.length} shared skills plus ${communitySkills.length} Codex/DSH skills, ${wrapped} SKILL.md files with the adapter line per tree`);
}
