# pstack in DeepSeek Harness

Install the Cordis bundle from npm into a DSH 0.2.2-rc.5 profile:

```sh
dsh plugin --profile headless add @maybemt/dsh-pstack
```

For local development, install from the repository root:

```sh
dsh plugin --profile headless add "file:$(pwd)/harness/pstack/dsh"
```

Use `web` in place of `headless` for the corresponding initialized profile. The Electron application manages the `desktop` profile. If the package manager asks for skill approval, review its prompt. Restart the profile, then select `/pstack-poteto-mode` in an interactive conversation or start a headless task with `/pstack-poteto-mode`.

If this profile already has the old, unscoped `dsh-pstack` dependency, remove it before installing `@maybemt/dsh-pstack`. Both packages use the same Cordis plugin ID.

The bundle registers every skill with a `pstack-` prefix and preserves each skill's invocation policy. DSH's skill names and slash invocations use kebab case. For example, `/poteto-mode` from an older DSH package becomes `/pstack-poteto-mode`, and `/no-prose` becomes `/pstack-no-prose`. An existing project or user skill with the same prefixed name takes precedence over the bundled skill.

## Model setup

Run `/pstack-setup-pstack large`, `/pstack-setup-pstack medium` or `/pstack-setup-pstack small`. On DSH 0.3.0-rc.2 the stock headless profile disables model discovery and selection. To opt in, merge these fields into the existing tool-subagent configuration in the profile cordis.patch.yml and restart the profile. Preserve any other settings.

    - id: tool-subagent
      config:
        provider: spawn
        modelSelection: true
        modelDiscovery: true

The host controls allowed routes. With only the parent route authorized, setup can select its supported effort. Without discovery the workflow reports inheritance and skips saving. The profile file supplies defaults to newly loaded pstack skills.

## Tools

Read paths relative to the base directory included with the loaded skill. The bundle root is the parent of `skills/` and contains `agents/` and `docs/`. Use these mappings in every bundled skill and playbook, including when its examples give Cursor fields.

| Cursor | DSH |
| --- | --- |
| `Task` | Use `subagent` with a short `description` and self-contained `prompt`. The tool returns an ID and DSH delivers the result as a parent notification. If nothing else is pending, end the turn so the host can resume it when the child settles. If delegation is unavailable, perform the supported checks inline and report which independent passes were skipped. |
| `AskQuestion` | Use `ask_user_question` when offered, or ask in chat for a decision only the user can make. |
| todolist | Use `todo_write` if offered, or keep the steps in the session. |
| Run another pstack skill | Use `skill({ name: "pstack-<name>" })` for a model-invocable skill, or read `skills/<name>/SKILL.md` from the same installed bundle. Keep the original directory name when reading a file, including for manual-only skills called by an explicitly invoked workflow. |
| `generalPurpose` | Call the native `subagent` tool directly with the task description and a self-contained prompt. Skip role file lookup. |
| `poteto-agent` | Prepend the body of `agents/poteto-agent.md` to the `subagent` prompt. Supply absolute paths to `poteto-mode/SKILL.md` and `worker.md` in place of the Cursor plugin lookup. |
| `comment-sicko` | Prepend the body of `agents/comment-sicko.md` to the `subagent` prompt. |
| `readonly: true` | Instruct the child to make no changes and check the worktree status. A prompt alone does not enforce read-only permissions. |
| `environment: "cloud"`, `cloud_base_branch` | Use a local Git worktree at the requested base when isolation is needed, and pass it as `cwd` if the tool exposes it. Skip requirements that need a real Cursor cloud agent. |
| `run_in_background: true`, `resume`, `file_attachments` | DSH handles completion asynchronously. Use `send_message` only when the profile exposes it and the child is continuable. Give the child absolute file paths in its prompt. |
| Model slugs such as `claude-opus-5-5-xhigh-fast`, `grok-*`, `gpt-*`, and `inherit-parent` | Use `list_subagent_models` when available. Supply `provider` and `model` together, and `reasoning_effort` only at a supported value, when the tool offers those fields. Otherwise inherit the parent and describe same-model reviews as multiple passes. |
| `pstack-models.mdc` and `setup-pstack` | Run /pstack-setup-pstack with large, medium or small. The plugin reads pstack-route.json from the active profile on skill load. Verify the saved provider, model and reasoning effort against list_subagent_models before use. Inherit and report unavailable routes. |
| `.cursor/skills/`, `~/.cursor/plugins/`, `.cursor/rules/`, `agent-transcripts` | Use the resolved pstack skill base, DSH's project `AGENTS.md`, and a current-session export when the profile offers one. |
| Cursor-only features | Skip Cursor Automations, Bugbot actions, `cursor-team-kit` actions with no installed equivalent, and Cursor cloud dashboards. Use available forge tools or `gh` for authorized PR operations. Report skips that affect the result. |

The active session's permission and delegation rules govern every playbook. Keep writes, commits, pushes, merges and external actions within the user's authorization.
