# pstack Codex and DSH Implementation Plan

**Goal** · Install and run pstack natively in Codex and DeepSeek Harness.

**Architecture** · Generate both plugin trees from the existing pstack skills, playbooks and role prompts. Add one adapter per host. The Codex marketplace describes the skill plugin. A Cordis bundle registers the DSH skills and resource paths.

**Verification** · Codex 0.173.0 and DSH 0.2.2-rc.5, using temporary host configuration and a read-only fixture.

- [x] Add a packaging check for the Codex marketplace, the DSH bundle, and resource paths in both trees. Observe the failure before generating them.
- [x] Generate both plugins and add their tool mappings. Preserve the Claude Code installation and pstack's user-only invocation policy.
- [x] Install both bundles and verify explicit skill invocation, a read-only investigation, and a child result returned to its parent. Run the existing generator, documentation, plugin definition and skill script checks.

## Verification results

- Codex's `skills/list` returned 59 pstack skills. A structured `$pstack:poteto-mode` selection ran the investigation and reported `7319` from the fixture. A separate review ran `spawn_agent` and `wait_agent` and received the child's finding about `review.js:2`.
- DSH installed from both a local `file:` reference and a packed tarball. `/poteto-mode` loaded the bundled adapter and the Investigation playbook and reported `7319`. The review called `subagent` with the bundled role prompt and reported the returned finding about `review.js:2`. Both fixture files retained their original bytes.
- Magpie Library imported the Codex package and found 59 skills and two subagent components.
- The generation, packaging, documentation and plugin definition checks passed. The skill script suite finished with 403 passes, 88 skips and zero failures on Node 24, using a canonical temporary path and a pre-fetched test dependency cache.
