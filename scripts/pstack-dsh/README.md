# pstack for DeepSeek Harness

Community integration {{release}} of [Lauren Tan's pstack {{upstream}}](https://github.com/cursor/plugins/tree/main/pstack). Use pstack to investigate bugs, compare implementations and review code in DSH.

## Install or update

Run this in an initialized DSH profile, then restart the profile. Replace headless with web for the web profile.

    dsh plugin --profile headless add @maybemt/dsh-pstack@latest

## First task

    /pstack-poteto-mode Investigate the failing tests and report the root cause.

DSH uses the pstack- prefix. Try /pstack-arena to compare solutions or /pstack-interrogate to review a change.

## Configure child models

    /pstack-setup-pstack large
    /pstack-setup-pstack medium
    /pstack-setup-pstack small

Choose one budget. The target efforts are xhigh, high and medium respectively. Setup prefers available GPT models and supports other authorized models when GPT is unavailable. It saves defaults in pstack-route.json in the active profile. New skill loads read that file.

If model discovery or selection is disabled, children inherit the parent route. See the [DSH profile instructions](https://github.com/MT3166/cursor-plugins/blob/main/pstack/docs/harness/dsh.md) for the host settings.

## Changes in 0.16.1

DSH skips models that cannot run within the selected budget and prefers compatible GPT routes. Codex retains manual model pins across default changes, checks preset ownership exactly and rejects empty catalog arguments.

[Report an issue](https://github.com/MT3166/cursor-plugins/issues) · MIT
