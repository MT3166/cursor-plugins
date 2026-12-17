# pstack for Codex

Community plugin 0.17.0 packages [pstack 0.15.51](https://github.com/cursor/plugins/tree/main/pstack) by Lauren Tan. [中文快速入门](README.zh-CN.md)

## Install

Use Codex CLI with plugin support and Node.js 22 or later. Python 3.11+ enables local TOML checks.

    codex plugin marketplace add MT3166/cursor-plugins
    codex plugin add pstack@cursor-plugins
    codex plugin list

For a local checkout, replace the first command with `codex plugin marketplace add .` at the repository root. Open a new session and type `$pstack:help`. Check the reported version with `$pstack:status`.

## First task

    $pstack:poteto-mode Find the cause of the failing login test. Show the reproduction before editing.
    $pstack:arena Compare two cache designs using the same invalidation tests.
    $pstack:interrogate Review the current change and reproduce each defect.

## Configure and diagnose

Run `$pstack:setup-pstack medium` to configure child roles. The large, medium and small budgets target xhigh, high and medium. Setup prefers compatible GPT models. Start a new session after setup. Run `$pstack:doctor` if a role is missing or an effort is unsupported. Check the [setup guide](docs/harness/codex/setup-pstack.md) for custom roles.

## Update or uninstall

For Git marketplaces run `codex plugin marketplace upgrade cursor-plugins`. For a local marketplace update the checkout. Run `codex plugin add pstack@cursor-plugins` again and open a new session. To uninstall, run `codex plugin remove pstack@cursor-plugins`. Review any remaining pstack role files under $CODEX_HOME/agents and pstack-*.config.toml snippets before manual cleanup. Keep custom roles you use elsewhere.

## Compatibility

| Capability | Codex CLI | DeepSeek Harness |
| --- | --- | --- |
| Help | $pstack:help | /pstack-help |
| Child routes | Role TOML under $CODEX_HOME/agents | pstack-route.json in the active profile |
| Delegation | spawn_agent with role selection | subagent with authorized model selection |
| Choice dialog | request_user_input | ask_user_question |
| No dialog | Send the full budget command | Send the full budget command |

Status counts bundled skills. Permissions and local overrides can affect discovery. Doctor reports local findings and flags unknown checks. Session tools determine which routes can run. To compare child models, check the actual execution records.
