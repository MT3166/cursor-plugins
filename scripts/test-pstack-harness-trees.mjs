import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { test } from "node:test";

const root = new URL("../", import.meta.url);
const text = (path) => readFileSync(new URL(path, root), "utf8");
const json = (path) => JSON.parse(text(path));
const exists = (path) => existsSync(new URL(path, root));
const upstream = json("pstack/plugin.json");
const sourceSkills = readdirSync(new URL("pstack/skills/", root))
  .filter((name) => exists(`pstack/skills/${name}/SKILL.md`));

for (const host of ["codex", "dsh"]) {
  test(`${host} bundles one complete pstack skill tree`, () => {
    const tree = `harness/pstack/${host}`;
    assert.ok(exists(`${tree}/docs/harness/${host}.md`), "missing host adapter");
    for (const name of sourceSkills) {
      assert.ok(exists(`${tree}/skills/${name}/SKILL.md`), `missing ${name}`);
    }
    const mode = text(`${tree}/skills/poteto-mode/SKILL.md`);
    assert.match(mode, /disable-model-invocation: true/);
    assert.ok(mode.includes(`../../docs/harness/${host}.md`));
    assert.ok(exists(`${tree}/skills/poteto-mode/playbooks/investigation.md`));
    assert.ok(exists(`${tree}/agents/poteto-agent.md`));
    assert.ok(exists(`${tree}/agents/comment-sicko.md`));
    const launcher = statSync(new URL(`${tree}/skills/statechart/scripts/statechart`, root));
    assert.notEqual(launcher.mode & 0o111, 0);
  });
}

test("Codex marketplace installs the generated skill plugin", () => {
  assert.ok(exists(".agents/plugins/marketplace.json"), "missing Codex marketplace");
  const marketplace = json(".agents/plugins/marketplace.json");
  const entry = marketplace.plugins.find(({ name }) => name === upstream.name);
  assert.equal(entry?.source.source, "local");
  assert.equal(entry?.source.path, "./harness/pstack/codex");
  const manifest = json(`${entry.source.path}/.codex-plugin/plugin.json`);
  assert.equal(manifest.name, upstream.name);
  assert.equal(manifest.version, json("harness/pstack/dsh/package.json").version);
  assert.equal(manifest.skills, "./skills/");
  for (const name of sourceSkills) {
    const skill = `${entry.source.path}/skills/${name}`;
    if (!/^disable-model-invocation: true$/m.test(text(`${skill}/SKILL.md`))) continue;
    assert.match(text(`${skill}/agents/openai.yaml`), /allow_implicit_invocation: false/, name);
  }
  const mode = text(`${entry.source.path}/skills/poteto-mode/SKILL.md`);
  assert.match(mode, /`pstack-feature`/);
  assert.match(mode, /`pstack-swarm-worker`/);
  assert.match(mode, /`pstack-judgment-prose`/);
  assert.match(mode, /`pstack-reviewer-astra`/);
  assert.doesNotMatch(mode, /claude-opus|claude-fable|gemini-4/);
  assert.doesNotMatch(mode, /\.cursor\/rules\/pstack-models/);
  assert.match(mode, /task_name.*underscores/);
  assert.match(mode, /agent_type.*role file/);
  for (const name of ["arena", "swarm", "interrogate"]) {
    const skill = text(`${entry.source.path}/skills/${name}/SKILL.md`);
    assert.match(skill, /`pstack-(feature|cross-judge-astra|swarm-worker|reviewer-)/, name);
    assert.doesNotMatch(skill, /claude-opus|claude-fable|gemini-4|\.cursor\/rules\/pstack-models/, name);
  }
  for (const [playbook, role] of [
    ["feature", "pstack-feature"], ["bug-fix", "pstack-bug-fix"],
    ["perf-issue", "pstack-perf-issue"], ["hillclimb", "pstack-hillclimb"],
    ["refactoring", "pstack-feature"],
  ]) {
    const step = text(`${entry.source.path}/skills/poteto-mode/playbooks/${playbook}.md`);
    assert.match(step, new RegExp(`\`${role}\` role`), playbook);
    assert.doesNotMatch(step, /claude-opus/, playbook);
  }
});

test("Codex setup uses its native choice and preset command path", () => {
  const setup = text("harness/pstack/codex/skills/setup-pstack/SKILL.md");
  const workflow = text("harness/pstack/codex/docs/harness/codex/setup-pstack.md");
  assert.match(setup, /docs\/harness\/codex\/setup-pstack\.md/);
  assert.match(workflow, /request_user_input/);
  assert.match(workflow, /\$pstack:setup-pstack large/);
  assert.match(workflow, /\$pstack:setup-pstack medium/);
  assert.match(workflow, /\$pstack:setup-pstack small/);
  assert.match(workflow, /install-roles\.mjs/);
  assert.match(workflow, /`large: xhigh reasoning`/);
  assert.match(workflow, /fills missing role files under `agents\/`/);
  assert.doesNotMatch(setup, /\.cursor\/rules|AskQuestion/);
  assert.doesNotMatch(workflow, /claude-opus|claude-fable|gemini-|grok-/);
  assert.match(workflow, /Prefer GPT models/);
  assert.match(workflow, /no GPT model/);
  assert.match(workflow, /route preference/);
  assert.match(setup, /per-role models, preferring GPT, and reasoning budget in Codex/);
  assert.doesNotMatch(setup, /always-applied rule|pstack-models\.mdc/);
});

test("Codex setup writes role files into a temporary CODEX_HOME", () => {
  const home = mkdtempSync(join(tmpdir(), "pstack-codex-roles-"));
  const script = new URL("harness/pstack/codex/skills/setup-pstack/scripts/install-roles.mjs", root);
  execFileSync(process.execPath, [
    script.pathname,
    "--codex-home", home,
    "--budget", "medium",
    "--model", "gpt-6.2-sol",
  ]);
  const role = readFileSync(join(home, "agents", "pstack-feature.toml"), "utf8");
  assert.match(role, /^name = "pstack-feature"$/m);
  assert.match(role, /^model = "gpt-6\.2-sol"$/m);
  assert.match(role, /^model_reasoning_effort = "high"$/m);
  assert.match(role, /^developer_instructions = /m);
  const preset = readFileSync(join(home, "pstack-medium.config.toml"), "utf8");
  assert.match(preset, /^model = "gpt-6\.2-sol"$/m);
  assert.match(preset, /^model_reasoning_effort = "high"$/m);

  const fallback = execFileSync(process.execPath, [
    script.pathname,
    "--codex-home", home,
    "--budget", "medium",
    "--model", "duckcoding-origin/claude-opus-5-5",
    "--allow-non-gpt",
  ], { encoding: "utf8" });
  assert.equal(JSON.parse(fallback).routePreference, "fallback");
  const fallbackPreset = readFileSync(join(home, "pstack-medium.config.toml"), "utf8");
  assert.match(fallbackPreset, /^model = "duckcoding-origin\/claude-opus-5-5"$/m);
  assert.match(fallbackPreset, /^model_reasoning_effort = "high"$/m);

  writeFileSync(join(home, "agents", "pstack-feature.toml"), 'name = "pstack-feature"\nmodel = "auto/gpt-6.2-sol"\nmodel_reasoning_effort = "low"\n');
  execFileSync(process.execPath, [
    script.pathname, "--codex-home", home, "--budget", "large", "--model", "gpt-6.2-sol",
  ]);
  assert.match(readFileSync(join(home, "agents", "pstack-feature.toml"), "utf8"), /auto\/gpt-6\.2-sol/);

  writeFileSync(join(home, "agents", "pstack-bug-fix.toml"), 'name = "pstack-bug-fix"\nmodel = "cursor/claude-opus-old"\nmodel_reasoning_effort = "high"\n');
  execFileSync(process.execPath, [
    script.pathname, "--codex-home", home, "--budget", "large", "--model", "gpt-6.2-sol",
  ]);
  assert.match(readFileSync(join(home, "agents", "pstack-bug-fix.toml"), "utf8"), /cursor\/claude-opus-old/);

  assert.throws(
    () => execFileSync(process.execPath, [
      script.pathname, "--codex-home", home, "--budget", "large", "--model", "duckcoding-origin/claude-opus-5-5",
    ], { stdio: "pipe" }),
    /rerun with --allow-non-gpt/,
  );
});

test("DSH installs a versioned Cordis bundle with the skills and role prompts", () => {
  const tree = "harness/pstack/dsh";
  assert.ok(exists(`${tree}/package.json`), "missing DSH package");
  const manifest = json(`${tree}/package.json`);
  assert.equal(manifest.name, "@maybemt/dsh-pstack");
  assert.match(manifest.version, /^\d+\.\d+\.\d+$/);
  assert.equal(manifest.dsh.manifestVersion, 1);
  assert.match(text(`${tree}/${manifest.dsh.bundle.patch}`), /^\s+name: "@maybemt\/dsh-pstack"$/m);
  assert.ok(exists(`${tree}/${manifest.exports["."]}`));
  for (const directory of ["skills", "agents", "docs"]) assert.ok(manifest.files.includes(directory));
});

test("DSH delegates generalPurpose directly and loads only bundled role prompts", () => {
  const tree = "harness/pstack/dsh";
  const rows = text(tree + "/docs/harness/dsh.md").split("\n");
  const general = rows.find(row => row.startsWith("| `generalPurpose` |"));
  assert.ok(general, "generalPurpose needs a separate DSH mapping");
  assert.match(general, /native `subagent` tool directly/);
  assert.doesNotMatch(general, /agents\//);
  for (const name of ["poteto-agent", "comment-sicko"]) {
    const row = rows.find(line => line.startsWith("| ") && line.split("|")[1].includes(name));
    assert.ok(row?.includes("agents/" + name + ".md"));
    assert.ok(exists(tree + "/agents/" + name + ".md"));
  }
});

test("DSH registers pstack-prefixed skill names and preserves invocation policies", async () => {
  const { apply } = await import(new URL("harness/pstack/dsh/index.js", root));
  let provider;
  apply({ skills: { registerProvider(factory) { provider = factory(); } } });

  const skills = await provider.list();
  assert.deepEqual(skills.map(({ name }) => name).sort(), [...sourceSkills, "help", "status", "doctor"].map((name) => `pstack-${name}`).sort());
  const mode = skills.find(({ name }) => name === "pstack-poteto-mode");
  assert.deepEqual(mode.invocation, { modelInvocable: false, userInvocable: true });
  const loaded = await provider.get(mode);
  assert.equal(loaded.name, "pstack-poteto-mode");
  assert.match(loaded.resourceBase.path, /[/\\]skills[/\\]poteto-mode$/);
  assert.match(loaded.content, /the DeepSeek Harness adapter/);
  const setup = skills.find(({ name }) => name === "pstack-setup-pstack");
  assert.deepEqual(setup.invocation, { modelInvocable: true, userInvocable: true });
});

test("Codex reconfigures budgets, preserves custom routes and validates before writing", () => {
  const home = mkdtempSync(join(tmpdir(), "pstack-budget-"));
  const script = new URL("harness/pstack/codex/skills/setup-pstack/scripts/install-roles.mjs", root);
  const run = (budget, model, models) => JSON.parse(execFileSync(process.execPath, [
    script.pathname, "--codex-home", home, "--budget", budget, "--model", model,
    "--catalog-json", JSON.stringify({ models }),
  ], { encoding: "utf8", stdio: "pipe" }));
  const models = ["gpt-a", "gpt-b"].map(slug => ({ slug, supported_reasoning_levels: ["medium", "high", "xhigh"] }));
  models.push({ slug: "gpt-custom", supported_reasoning_levels: [{ effort: "medium" }, { effort: "high" }] });
  run("large", "gpt-a", models);
  const feature = join(home, "agents", "pstack-feature.toml");
  const bug = join(home, "agents", "pstack-bug-fix.toml");
  writeFileSync(feature, readFileSync(feature, "utf8").replace('model = "gpt-a"', 'model = "gpt-custom" # keep'));
  run("small", "gpt-b", models);
  assert.match(readFileSync(bug, "utf8"), /model = "gpt-b"\nmodel_reasoning_effort = "medium"/);
  assert.match(readFileSync(feature, "utf8"), /"gpt-custom" # keep\nmodel_reasoning_effort = "medium"/);
  run("large", "gpt-b", models);
  assert.match(readFileSync(feature, "utf8"), /model_reasoning_effort = "high"/);
  assert.equal(run("large", "gpt-b", models).changed.length, 0);
  const before = readFileSync(bug, "utf8");
  assert.throws(() => run("small", "gpt-a", models.slice(0, 2)), /gpt-custom/);
  assert.equal(readFileSync(bug, "utf8"), before);
  assert.throws(() => run("small", "gpt-missing", models), /gpt-missing/);
});

test("DSH setup uses native discovery and stores a profile-specific fallback", async () => {
  const home = mkdtempSync(join(tmpdir(), "pstack-dsh-"));
  const { apply } = await import(new URL("harness/pstack/dsh/index.js", root));
  let provider;
  apply({ profileContext: { dir: home }, skills: { registerProvider(factory) { provider = factory(); } } });
  const list = await provider.list();
  const load = async name => (await provider.get(list.find(s => s.name === name))).content;
  const setup = await load("pstack-setup-pstack");
  assert.doesNotMatch(setup, /\.cursor|claude-opus|gemini-|AskQuestion/);
  assert.match(setup, /ask_user_question/);
  assert.match(setup, /list_subagent_models/);
  for (const budget of ["large", "medium", "small"]) assert.ok(setup.includes('/pstack-setup-pstack ' + budget));
  const script = new URL("harness/pstack/dsh/skills/setup-pstack/scripts/setup.mjs", root);
  const run = budget => JSON.parse(execFileSync(process.execPath, [script.pathname, "--profile-dir", home,
    "--budget", budget, "--catalog-json", JSON.stringify({ models: [{ provider: "local", slug: "other", supported_reasoning_levels: ["medium", "high"] }] }),
  ], { encoding: "utf8" }));
  assert.equal(run("large").effort, "high");
  assert.equal(run("small").effort, "medium");
  for (const name of ["pstack-status", "pstack-doctor"]) {
    const content = await load(name);
    assert.ok(content.includes(JSON.stringify(home)));
    assert.doesNotMatch(content, /defaults override/);
  }
  assert.doesNotMatch(await load("pstack-help"), /defaults override/);
  assert.match(await load("pstack-poteto-mode"), /"provider":"local","model":"other","reasoning_effort":"medium"/);
});

test("Codex migrates legacy generated roles and omits unsupported presets", () => {
  const home = mkdtempSync(join(tmpdir(), "pstack-legacy-"));
  const script = new URL("harness/pstack/codex/skills/setup-pstack/scripts/install-roles.mjs", root);
  const run = (model, levels) => JSON.parse(execFileSync(process.execPath, [
    script.pathname, "--codex-home", home, "--budget", "large", "--model", model,
    "--catalog-json", JSON.stringify({ models: [{ slug: model, supported_reasoning_levels: levels }] }),
  ], { encoding: "utf8" }));
  run("gpt-old", ["medium", "xhigh"]);
  const path = join(home, "agents", "pstack-feature.toml");
  writeFileSync(path, readFileSync(path, "utf8").replace(/^# pstack-managed-model: .*\n/, ""));
  const result = run("gpt-new", ["high"]);
  assert.deepEqual(result.profiles, ["pstack-large", "pstack-medium"]);
  assert.equal(existsSync(join(home, "pstack-small.config.toml")), false);
  assert.match(readFileSync(path, "utf8"), /model = "gpt-new"\nmodel_reasoning_effort = "high"/);
  assert.equal(run("gpt-new", []).effort, null);
  assert.doesNotMatch(readFileSync(path, "utf8"), /model_reasoning_effort/);
});

function setupFixture() {
  const home = mkdtempSync(join(tmpdir(), "pstack-preserve-"));
  const script = new URL("harness/pstack/codex/skills/setup-pstack/scripts/install-roles.mjs", root);
  const run = (budget, model, levels = ["medium", "high", "xhigh"]) => JSON.parse(execFileSync(process.execPath, [
    script.pathname, "--codex-home", home, "--budget", budget, "--model", model,
    "--catalog-json", JSON.stringify({ models: [{ slug: model, supported_reasoning_levels: levels }] }),
  ], { encoding: "utf8", stdio: "pipe" }));
  run("large", "gpt-a");
  return { home, run };
}

test("Codex updates only root fields after multiline instructions", () => {
  const { home, run } = setupFixture();
  const path = join(home, "agents", "pstack-feature.toml");
  for (const delimiter of ['"""', "'''"]) {
    const before = [
      'name = "pstack-feature"', 'model = "gpt-a"', 'developer_instructions = ' + delimiter,
      '[example]', 'model_reasoning_effort = "example"', delimiter, 'model_reasoning_effort = "xhigh" # actual',
      '[nested]', 'model_reasoning_effort = "high"', '',
    ].join("\r\n");
    writeFileSync(path, before);
    run("small", "gpt-a");
    assert.equal(readFileSync(path, "utf8"), before.replace('"xhigh"', '"medium"'));
  }
});

test("Codex keeps custom preset settings, comments and unsupported edited presets", () => {
  const { home, run } = setupFixture();
  const large = join(home, "pstack-large.config.toml");
  const small = join(home, "pstack-small.config.toml");
  const extra = '# custom\nsandbox_mode = "read-only"\n[settings]\nmodel = "other"\n';
  for (const path of [large, small]) writeFileSync(path, readFileSync(path, "utf8") + extra);
  const before = readFileSync(small, "utf8");
  run("large", "gpt-b", ["high"]);
  assert.equal(readFileSync(large, "utf8"), before.replace('small', 'large').replace('gpt-a', 'gpt-b').replace('medium', 'high'));
  assert.equal(readFileSync(small, "utf8"), before);
});

test("Codex retains a pin after it temporarily matches the default", () => {
  const { home } = setupFixture();
  const script = new URL("harness/pstack/codex/skills/setup-pstack/scripts/install-roles.mjs", root);
  const models = ["gpt-a", "gpt-b", "gpt-c"].map(slug => ({ slug, supported_reasoning_levels: ["medium", "high", "xhigh"] }));
  const run = (model, budget) => JSON.parse(execFileSync(process.execPath, [
    script.pathname, "--codex-home", home, "--budget", budget, "--model", model,
    "--catalog-json", JSON.stringify({ models }),
  ], { encoding: "utf8" }));
  const role = "pstack-arena-astra";
  const path = join(home, "agents", role + ".toml");
  writeFileSync(path, readFileSync(path, "utf8").replace('model = "gpt-a"', 'model = "gpt-b"'));
  assert.equal(run("gpt-b", "medium").routes[role].custom, true);
  assert.deepEqual(run("gpt-c", "small").routes[role], { model: "gpt-b", effort: "medium", custom: true });
  assert.equal(run("gpt-c", "small").changed.length, 0);
});

test("Codex rejects lookalike preset headers before changing roles", () => {
  const { home, run } = setupFixture();
  const path = join(home, "pstack-large.config.toml");
  const custom = '# pstack profile: large-local\nmodel = "gpt-a"\n';
  writeFileSync(path, custom);
  assert.throws(() => run("small", "gpt-b"), /custom preset/);
  assert.equal(readFileSync(path, "utf8"), custom);
  assert.match(readFileSync(join(home, "agents/pstack-feature.toml"), "utf8"), /model = "gpt-a"/);
});

test("Codex rejects empty catalog arguments before creating files", () => {
  const home = mkdtempSync(join(tmpdir(), "pstack-empty-"));
  const script = new URL("harness/pstack/codex/skills/setup-pstack/scripts/install-roles.mjs", root);
  for (const args of [["--catalog", ""], ["--catalog", "  "], ["--catalog-json", ""], ["--catalog", "", "--catalog-json", "{}"]]) {
    assert.throws(() => execFileSync(process.execPath, [script.pathname, "--codex-home", home,
      "--model", "gpt-unavailable", "--budget", "large", ...args], { stdio: "pipe" }), /catalog/i);
    assert.deepEqual(readdirSync(home), []);
  }
});

test("DSH skips incompatible models while preferring eligible GPT routes", () => {
  const home = mkdtempSync(join(tmpdir(), "pstack-compatible-"));
  const script = new URL("harness/pstack/dsh/skills/setup-pstack/scripts/setup.mjs", root);
  const run = models => JSON.parse(execFileSync(process.execPath, [script.pathname, "--profile-dir", home,
    "--budget", "small", "--catalog-json", JSON.stringify({ models })], { encoding: "utf8", stdio: "pipe" }));
  const first = { provider: "test", slug: "gpt-first", supported_reasoning_levels: ["high"] };
  const other = { provider: "local", slug: "other", supported_reasoning_levels: ["medium"] };
  const second = { ...other, slug: "auto/gpt-second" };
  assert.equal(run([first, other, second]).route.model, second.slug);
  assert.equal(run([first, other]).route.model, other.slug);
  assert.throws(() => run([first]), /No supported effort/);
  assert.equal(JSON.parse(readFileSync(join(home, "pstack-route.json"))).route.model, other.slug);
});

for (const [host, prefix] of [["codex", "$pstack:"], ["dsh", "/pstack-"]]) {
  test(host + " publishes manual help and diagnostics with bilingual entry points", () => {
    const tree = "harness/pstack/" + host;
    const bundle = json(tree + "/skills/status/bundle.json");
    assert.equal(bundle.upstream, upstream.version);
    assert.deepEqual(bundle.skills, [...sourceSkills, "help", "status", "doctor"].sort());
    for (const name of ["help", "status", "doctor"]) {
      const path = tree + "/skills/" + name;
      const skill = text(path + "/SKILL.md");
      assert.match(skill, /disable-model-invocation: true/);
      assert.doesNotMatch(skill, /{{/);
      if (host === "codex") assert.match(text(path + "/agents/openai.yaml"), /allow_implicit_invocation: false/);
      for (const doc of ["README.md", "README.zh-CN.md"]) {
        assert.ok(text(tree + "/" + doc).includes(prefix + name));
      }
    }
  });
}

function inspect(host, mode, home, ...args) {
  const script = new URL("harness/pstack/" + host + "/skills/status/inspect.mjs", root);
  const flag = host === "codex" ? "--codex-home" : "--profile-dir";
  const result = spawnSync(process.execPath, [script.pathname, mode, flag, home, ...args], { encoding: "utf8" });
  assert.equal(result.stderr, "");
  assert.doesNotMatch(result.stdout, /PRIVATE_MARKER/);
  const report = JSON.parse(result.stdout);
  assert.equal(result.status, report.result === "FAIL" ? 1 : 0);
  assert.equal(report.skills, sourceSkills.length + 3);
  return report;
}

test("Codex diagnostics distinguish missing, malformed, unsupported and stale roles without editing", t => {
  const home = mkdtempSync(join(tmpdir(), "pstack-check-"));
  const initial = inspect("codex", "status", home);
  if (initial.result === "UNKNOWN") {
    assert.equal(initial.checks[0].code, "toml");
    assert.notEqual(spawnSync("python3", ["-I", "-S", "-c", "import tomllib"]).status, 0);
    return t.skip("Python tomllib unavailable");
  }
  assert.equal(initial.missingRoles.length, 12);
  assert.deepEqual(readdirSync(home), []);
  if (process.platform !== "win32") {
    // Reproduce a login shell that resolves an older Python before a compatible one.
    writeFileSync(join(home, "python3"), "#!/bin/sh\nexit 1\n", { mode: 0o755 });
    const script = new URL("harness/pstack/codex/skills/status/inspect.mjs", root);
    const run = path => JSON.parse(execFileSync(process.execPath, [script.pathname, "status", "--codex-home", home], {
      env: { ...process.env, PATH: path }, encoding: "utf8",
    }));
    assert.equal(run(home).result, "UNKNOWN");
    assert.deepEqual(run(home + delimiter + process.env.PATH), initial);
  }
  mkdirSync(join(home, "agents"));
  writeFileSync(join(home, "config.toml"), 'model_catalog_json = "models.json"\nsecret = "PRIVATE_MARKER"');
  const path = join(home, "agents/pstack-feature.toml");
  const invalid = 'name = "PRIVATE_MARKER';
  writeFileSync(path, invalid);
  const doctor = () => inspect("codex", "doctor", home);
  assert.ok(doctor().checks.some(c => c.code === "role"));
  assert.equal(readFileSync(path, "utf8"), invalid);
  for (const name of initial.missingRoles) {
    writeFileSync(join(home, "agents", name + ".toml"), 'name = "' + name + '"\nmodel = "gpt-a"\nmodel_reasoning_effort = "high"');
  }
  const setCatalog = (slug, level) => writeFileSync(join(home, "models.json"), JSON.stringify({ models: [{ slug, supported_reasoning_levels: [level] }] }));
  setCatalog("gpt-a", "high");
  assert.equal(inspect("codex", "status", home).configuredRoles, 12);
  assert.deepEqual(doctor().checks.map(c => c.code), ["single-model-arena"]);
  setCatalog("gpt-a", "low");
  assert.ok(doctor().checks.some(c => c.code === "unsupported-effort"));
  setCatalog("gpt-b", "high");
  assert.ok(doctor().checks.some(c => c.code === "unavailable-model"));
});

test("DSH diagnostics read the selected profile, reject damaged or over-budget routes and preserve bytes", () => {
  const home = mkdtempSync(join(tmpdir(), "pstack-profile-"));
  const path = join(home, "pstack-route.json");
  const catalog = join(home, "models.json");
  const doctor = () => inspect("dsh", "doctor", home, "--catalog", catalog);
  assert.equal(inspect("dsh", "status", home).routing, "inherited");
  writeFileSync(catalog, JSON.stringify({ models: [{ provider: "local", slug: "other", supported_reasoning_levels: ["medium"] }] }));
  const route = effort => JSON.stringify({ budget: "small", route: { provider: "local", model: "other", reasoning_effort: effort } });
  for (const content of ["{PRIVATE_MARKER", route("xhigh"), route("invalid")]) {
    writeFileSync(path, content);
    assert.equal(doctor().result, "FAIL");
    assert.equal(readFileSync(path, "utf8"), content);
  }
  writeFileSync(path, route("medium"));
  assert.equal(doctor().result, "PASS");
  assert.equal(inspect("dsh", "doctor", home).result, "UNKNOWN");
  assert.equal(readFileSync(path, "utf8"), route("medium"));
});
