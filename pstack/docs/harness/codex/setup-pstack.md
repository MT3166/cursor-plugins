# Setup pstack in Codex

Use this workflow when the user asks to configure pstack models or reasoning budgets.

## Accept the budget in the request

Prefer GPT models for pstack roles. When the current Codex provider and agent expose no GPT model, use another model that the agent can actually run. Do not copy Cursor's Claude, Gemini or Grok defaults into Codex merely because the upstream skill mentions them.

Read the user's text for `large`, `medium`, or `small`. If one is present, use it immediately and continue. The Codex adapter reaches this file after the user explicitly selects `$pstack:setup-pstack`.

If no budget is present, use `request_user_input` when that tool is available. Ask one question with these labels:

- `large: xhigh reasoning`
- `medium: high reasoning`
- `small: medium reasoning`

Use the tool's selected value. If the tool is unavailable or cannot complete the choice, return these three complete prompts and ask the user to send one:

```text
$pstack:setup-pstack large
```

```text
$pstack:setup-pstack medium
```

```text
$pstack:setup-pstack small
```

Do not print a choice list and continue as though the user had selected one. A completed setup requires a selected budget and written role files.

Codex CLI and the IDE expose this as a native `request_user_input` dialog when available. A text list in a model reply has no selectable control, so it cannot collect a budget.

## Detect models

Find the current parent model from the active Codex session or `~/.codex/config.toml`, then inspect the model choices supported by the parent provider. Do not copy Cursor model slugs into Codex.

Choose the route in this order:

1. A GPT model explicitly chosen by the user for pstack.
2. An existing pstack role GPT model that is available to the current provider.
3. An available GPT subagent model from the active Codex configuration or catalog.
4. The available parent model.
5. An existing pstack role fallback model that is available to the current provider.
6. Another available model supported by the current provider and agent.

Check `$CODEX_HOME/magpie-models.json` when it exists, then the model catalog exposed by Codex and the provider configuration. Confirm that the selected model is available to this provider, and label each route as `gpt-preferred` or `fallback`. An existing role route is available when its model and provider are still exposed by the active session. If no GPT model is available, preserve or select a valid fallback rather than stopping setup.

## Write Codex role files

Resolve this skill's directory, then run:

```sh
node <skill-dir>/scripts/install-roles.mjs --budget <large|medium|small> --model <available-model> --catalog <active-catalog.json> [--allow-non-gpt]
```

The script defaults `CODEX_HOME` to `$CODEX_HOME` or `~/.codex`. It accepts any model available to the current Codex provider, fills missing role files under `agents/`, and updates reasoning on existing roles while preserving custom models and instructions. Pass `--allow-non-gpt` only after confirming that the selected model is available and no GPT model is available for this agent. The role set follows the playbooks:

- `pstack-feature`, `pstack-bug-fix`, `pstack-perf-issue`, and `pstack-hillclimb` handle code work.
- `pstack-judgment-prose` handles architecture, product judgment, and prose.
- `pstack-swarm-worker` handles independent work slices.
- `pstack-arena-astra`, `pstack-arena-terra`, and `pstack-cross-judge-astra` handle arena passes.
- `pstack-reviewer-fable-equivalent`, `pstack-reviewer-terra`, and `pstack-reviewer-astra` handle interrogation.

Each file's inner `name` is the file stem, so spawned pstack children use the same `pstack-*` identifier as their installed files.

For a custom home, add `--codex-home <home>`. The command prints the resolved home, model, route preference, effort, roles, and preset profiles. It writes `$CODEX_HOME/pstack-<large|medium|small>.config.toml` for top-level sessions. Confirm that it completed and tell the user to start a new session.

Always supply the active provider catalog. Prefer the configured model_catalog_json path when it matches the current session. Otherwise pass --catalog-json with a shell-quoted JSON object of the form {"models":[{"slug":"<available-model>","supported_reasoning_levels":["medium","high"]}]} using only verified routes and levels, including custom roles. An empty list of levels means the provider has no effort control. If discovery fails, stop before writing. A legacy direct script call without a catalog is unverified.

Re-running setup updates managed models and all role budgets. Existing unmarked custom models stay pinned. An unavailable pin stops setup before any write. Identify the affected role and ask for a replacement. Report each actual route, reduced effort or provider default, changed files and preserved custom selections. Check catalogChecked and distinguish written configuration from a role loaded in a new session.

Codex may limit the per-role model chosen by a global setting, so inspect the role's resolved model in a new session. If the parent model differs from the requested model, report the inherited route. Use the matching pstack role through `agent_type`. If the current `spawn_agent` schema advertises an explicit override, pass values from that role file. For panels, choose from available pstack roles under the same outer API and provider as the parent and name the actual seats in the report.

Read the `spawn_agent` schema before delegating. `task_name` is the child's display or routing name and accepts lowercase letters, digits and underscores. `agent_type` selects the role file. Do not put a hyphenated role in `task_name`, and do not claim a role took effect because its name appears in the prompt.

If the `spawn_agent` schema does not expose `agent_type`, the session cannot apply a pstack role file through that tool. Report that the setup wrote the files but this session lacks role selection. Use explicit model and effort fields only when the active tool advertises them. Otherwise continue with the parent model and say that the per-role route was not selected.

The generated preset files are standalone snippets. Import a snippet through the host configuration mechanism before selecting a named profile.

Codex role files inherit the parent's permissions, provider, and MCP servers. An unavailable model or effort causes setup to stop with the command's error. Recheck the active provider catalog, select another available model, and rerun the installer. Do not substitute an unavailable Cursor model.

`$pstack:setup-pstack` is available in the skill picker even when the user's global Codex configuration has subagents disabled. Writing role files does not enable delegation. For multi-agent work, use `multi_agent_v2` when the current Codex configuration exposes it.
