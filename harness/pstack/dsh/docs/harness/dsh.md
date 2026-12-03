# pstack in DeepSeek Harness

Install the generated Cordis bundle into a DSH 0.2.2-rc.5 profile, using the path from this repository:

```sh
dsh plugin --profile headless add "file:$(pwd)/harness/pstack/dsh"
```

Use `web` or `desktop` in place of `headless` for the corresponding initialized profile. If the package manager asks for skill approval, review its prompt. Restart the profile, then select `/poteto-mode` in an interactive conversation. In headless mode, prefix the task with `/poteto-mode`. The bundle contributes its skills to the profile's skill registry and preserves each skill's invocation policy. An existing project or user skill with the same name takes precedence over a bundled skill.

## Tools

Read paths relative to the base directory included with the loaded skill. The bundle root is the parent of `skills/` and contains `agents/` and `docs/`. Use these mappings in every bundled skill and playbook, including when its examples give Cursor fields.

| Cursor | DSH |
| --- | --- |
| `Task` | Use `subagent` with a short `description` and self-contained `prompt`. The tool returns an ID and DSH delivers the result as a parent notification. If nothing else is pending, end the turn so the host can resume it when the child settles. If delegation is unavailable, perform the supported checks inline and report which independent passes were skipped. |
| `AskQuestion` | Use `ask_user_question` when offered, or ask in chat for a decision only the user can make. |
| todolist | Use `todo_write` if offered, or keep the steps in the session. |
| Run another pstack skill | Read `skills/<name>/SKILL.md` from the same installed bundle. The `skill` tool accepts model-invocable skills only. Read a manual-only skill directly when an explicitly invoked pstack workflow calls it. |
| `generalPurpose`, `poteto-agent`, `comment-sicko` | For a named pstack role, prepend the body of `agents/<role>.md` to the `subagent` prompt. Give `poteto-agent` the absolute paths to `poteto-mode/SKILL.md` and `worker.md`; use those paths in place of its Cursor plugin lookup. |
| `readonly: true` | Instruct the child to make no changes and check the worktree status. A prompt alone does not enforce read-only permissions. |
| `environment: "cloud"`, `cloud_base_branch` | Use a local Git worktree at the requested base when isolation is needed, and pass it as `cwd` if the tool exposes it. Skip requirements that need a real Cursor cloud agent. |
| `run_in_background: true`, `resume`, `file_attachments` | DSH handles completion asynchronously. Use `send_message` only when the profile exposes it and the child is continuable. Give the child absolute file paths in its prompt. |
| Model slugs such as `claude-opus-5-5-xhigh-fast`, `grok-*`, `gpt-*`, and `inherit-parent` | Use `list_subagent_models` when available. Supply `provider` and `model` together, and `reasoning_effort` only at a supported value, when the tool offers those fields. Otherwise inherit the parent and describe same-model reviews as multiple passes. |
| `pstack-models.mdc` and `setup-pstack` | Inspect the active profile's available model routes and child selection. Use host-supported model settings instead of writing Cursor rules. Persist routing changes only when requested. |
| `.cursor/skills/`, `~/.cursor/plugins/`, `.cursor/rules/`, `agent-transcripts` | Use the resolved pstack skill base, DSH's project `AGENTS.md`, and a current-session export when the profile offers one. |
| Cursor-only features | Skip Cursor Automations, Bugbot actions, `cursor-team-kit` actions with no installed equivalent, and Cursor cloud dashboards. Use available forge tools or `gh` for authorized PR operations. Report skips that affect the result. |

The active session's permission and delegation rules govern every playbook. Keep writes, commits, pushes, merges and external actions within the user's authorization.
