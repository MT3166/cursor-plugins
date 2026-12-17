---
name: setup-pstack
description: Configure the current DSH profile's pstack subagent route and reasoning budget with /pstack-setup-pstack.
---

# Setup pstack in DeepSeek Harness

Use an explicit large, medium or small argument immediately. Otherwise use ask_user_question when available with large (xhigh), medium (high), small (medium). If unavailable or cancelled, return these complete commands and stop before writing:

    /pstack-setup-pstack large
    /pstack-setup-pstack medium
    /pstack-setup-pstack small

Use list_subagent_models with no arguments for authorized providers, then with provider for allowed models, then provider and model for exact effort IDs. The displayed route starts with the provider ID and a slash. Strip exactly that first prefix before the exact query and when setting slug. For example, for local/auto/gpt-example use provider "local" and model "auto/gpt-example". Keep any inner slashes. Prefer GPT across authorized routes and use the requested or parent route within that preference when possible. Include alternative authorized models and their efforts when the first choice exceeds the budget. If no compatible GPT is available use an authorized fallback within budget. If discovery or explicit route selection is unavailable, report inherited routing and stop. Never invent a model or level.

Run the following from the loaded skill directory, using the active profile directory supplied below. Substitute the selected budget and actual discovery results. Order preferred routes first. The catalog format is {"models":[{"provider":"<provider>","slug":"<model>","supported_reasoning_levels":["medium","high"]}]}. Use an empty array only when the model advertises no effort control. Include only authorized routes. Use shell-safe quoting.

    node scripts/setup.mjs --profile-dir '<active profile directory>' --budget <budget> --catalog-json '<catalog JSON>'

Report the saved provider, model, actual effort or provider default, and any reduction. This controls pstack child calls in this profile. Verify a fresh skill load before claiming runtime use. On denied writes report the permission error and the exact command for this profile.
