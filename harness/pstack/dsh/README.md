# pstack for DeepSeek Harness

Community integration 0.17.0 of [Lauren Tan's pstack 0.15.51](https://github.com/cursor/plugins/tree/main/pstack). Use pstack to investigate bugs, compare implementations and review code in DSH.

[中文快速入门](https://github.com/MT3166/cursor-plugins/blob/main/harness/pstack/dsh/README.zh-CN.md)

## Install or update

Use Node.js 22 or later. Run this in an initialized DSH profile, then restart the profile. Replace headless with web for the web profile.

    dsh plugin --profile headless add @maybemt/dsh-pstack@latest

To try a checkout before publication, run these commands from the repository root.

    npm pack ./harness/pstack/dsh
    dsh plugin --profile headless add "file:$PWD/maybemt-dsh-pstack-0.17.0.tgz"

Use the Desktop plugin manager for its own profile.

## First task

    /pstack-help
    /pstack-status
    /pstack-doctor

    /pstack-poteto-mode Investigate the failing tests and report the root cause.

DSH uses the pstack- prefix. Try /pstack-arena to compare solutions or /pstack-interrogate to review a change.

## Configure child models

    /pstack-setup-pstack large
    /pstack-setup-pstack medium
    /pstack-setup-pstack small

Choose one budget. The target efforts are xhigh, high and medium respectively. Setup prefers available GPT models and supports other authorized models when GPT is unavailable. It saves defaults in pstack-route.json in the active profile. New skill loads read that file.

If model discovery or selection is disabled, children inherit the parent route. See the [DSH profile instructions](https://github.com/MT3166/cursor-plugins/blob/main/pstack/docs/harness/dsh.md) for the host settings.

## Uninstall

    dsh plugin --profile headless remove @maybemt/dsh-pstack

Restart the profile. Review the profile's pstack-route.json separately if you want to discard saved routing preferences.

## Changes in 0.17.0

Use /pstack-help for task examples, /pstack-status to see the active profile's defaults and /pstack-doctor to diagnose configuration problems.

[Report an issue](https://github.com/MT3166/cursor-plugins/issues) · MIT

## Compatibility

| Capability | Codex CLI | DeepSeek Harness |
| --- | --- | --- |
| Help | $pstack:help | /pstack-help |
| Child routes | Role TOML under $CODEX_HOME/agents | pstack-route.json in the active profile |
| Delegation | spawn_agent with role selection | subagent with authorized model selection |
| Choice dialog | request_user_input | ask_user_question |
| No dialog | Send the full budget command | Send the full budget command |

Status counts bundled skills. Permissions and local overrides can affect discovery. Doctor reports local findings and flags unknown checks. Session tools determine which routes can run. To compare child models, check the actual execution records.
