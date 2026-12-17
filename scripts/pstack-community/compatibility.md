
## Compatibility

| Capability | Codex CLI | DeepSeek Harness |
| --- | --- | --- |
| Help | $pstack:help | /pstack-help |
| Child routes | Role TOML under $CODEX_HOME/agents | pstack-route.json in the active profile |
| Delegation | spawn_agent with role selection | subagent with authorized model selection |
| Choice dialog | request_user_input | ask_user_question |
| No dialog | Send the full budget command | Send the full budget command |

Status counts bundled skills. Permissions and local overrides can affect discovery. Doctor reports local findings and flags unknown checks. Session tools determine which routes can run. To compare child models, check the actual execution records.
