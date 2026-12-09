import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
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
  assert.equal(manifest.version, upstream.version);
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

test("DSH registers pstack-prefixed skill names and preserves invocation policies", async () => {
  const { apply } = await import(new URL("harness/pstack/dsh/index.js", root));
  let provider;
  apply({ skills: { registerProvider(factory) { provider = factory(); } } });

  const skills = await provider.list();
  assert.deepEqual(skills.map(({ name }) => name).sort(), sourceSkills.map((name) => `pstack-${name}`).sort());
  const mode = skills.find(({ name }) => name === "pstack-poteto-mode");
  assert.deepEqual(mode.invocation, { modelInvocable: false, userInvocable: true });
  const loaded = await provider.get(mode);
  assert.equal(loaded.name, "pstack-poteto-mode");
  assert.match(loaded.resourceBase.path, /[/\\]skills[/\\]poteto-mode$/);
  assert.match(loaded.content, /the DeepSeek Harness adapter/);
  const setup = skills.find(({ name }) => name === "pstack-setup-pstack");
  assert.deepEqual(setup.invocation, { modelInvocable: true, userInvocable: true });
});
