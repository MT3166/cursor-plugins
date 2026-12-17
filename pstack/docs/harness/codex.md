# pstack in Codex

Install the generated plugin from the repository root:

```sh
codex plugin marketplace add .
codex plugin add pstack@cursor-plugins
```

Start a new Codex session and select `$pstack:poteto-mode` from the skill picker. For multi-agent work, enable `multi_agent_v2` when your Codex configuration requires it. Magpie Library can also import `harness/pstack/codex` to distribute the skill bundle to Codex.

## Tools

Read all paths relative to the installed skill's actual directory. The plugin root is the parent of `skills/` and contains `agents/` and `docs/`. Use these mappings in every bundled skill and playbook, including when its examples give Cursor fields.

| Cursor | Codex |
| --- | --- |
| `Task` | `spawn_agent` with a self-contained message. Use the available wait tool when results are needed, and close finished workers if their slots are needed. If delegation is unavailable, perform the supported checks inline and report which independent passes were skipped. |
| `AskQuestion` | Use `request_user_input` when available. If it is unavailable or a choice is required while no such tool exists, give complete replacement prompts that the user can send, or ask in chat for a decision only the user can make. |
| todolist | Use `update_plan` when offered, or keep the steps in the session. |
| Run another pstack skill | Read the sibling `skills/<name>/SKILL.md` from the same bundle and follow it. The `$` picker is for direct user selection. |
| `generalPurpose`, `poteto-agent`, `comment-sicko` | Use a general or read-only exploration role as appropriate. Prepend the body of `agents/<role>.md` for a named pstack role. Give `poteto-agent` the absolute paths to `poteto-mode/SKILL.md` and `worker.md`; use those paths in place of its Cursor plugin lookup. A hyphenated role belongs in `agent_type`. `task_name` accepts lowercase letters, digits and underscores. A role name in the prompt does not select a role file. |
| `readonly: true` | Use a read-only role when available, instruct the child to make no changes, and verify the worktree status. A prompt alone does not enforce sandbox permissions. |
| `environment: "cloud"`, `cloud_base_branch` | For a task that needs an isolated checkout, use an available worktree tool or prepare a local Git worktree at the requested base and assign the child its path. Skip requirements that need a real Cursor cloud agent. |
| `run_in_background: true`, `resume`, `file_attachments` | Spawning returns a child ID. Use the exposed continuation tool for an explicitly resumed child; pass absolute file paths in the message. Use only fields advertised by the tool. |
| Model slugs such as `claude-opus-5-5-xhigh-fast`, `grok-*`, `gpt-*`, and `inherit-parent` | Select only models and effort levels exposed by the current Codex tools or provider. Omit unavailable selections and inherit the parent. If all seats use the same model, describe the review as multiple passes, not multi-model review. |
| `pstack-models.mdc` and `setup-pstack` | Follow [the Codex setup workflow](./codex/setup-pstack.md). It accepts `large`, `medium`, or `small` in the request, uses `request_user_input` when available, and writes generated pstack roles under `$CODEX_HOME/agents`. |
| `.cursor/skills/`, `~/.cursor/plugins/`, `.cursor/rules/`, `agent-transcripts` | Use the active Codex skill directory, the currently installed pstack bundle, Codex's `AGENTS.md` or supported settings, and the current Codex session export if accessible. |
| Cursor-only features | Skip Cursor Automations, Bugbot actions, `cursor-team-kit` actions with no installed equivalent, and Cursor cloud dashboards. Use the session's PR tools, or `gh` for an authorized PR operation when the session has no dedicated tool. Report skips that affect the result. |

The active session's permission and delegation rules govern every playbook. Keep writes, commits, pushes, merges and external actions within the user's authorization.
