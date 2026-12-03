# pstack harness tree

This folder is generated from `pstack/skills`, `pstack/agents`, `pstack/docs/guide`, `pstack/docs/harness`, `pstack/README.md`, `pstack/LICENSE`, `pstack/plugin.json`, and `scripts/pstack-dsh`. Do not edit it by hand.

Cursor uses `pstack/` directly. Claude Code installs `claude-code/`, Codex installs `codex/`, and DeepSeek Harness installs `dsh/`. Each tree includes an adapter and installation instructions for its host. A relative link to an omitted pstack file points at that file on GitHub `main` instead.

After editing those sources, run `node scripts/generate-pstack-harness-trees.mjs` from the repository root and commit the result.
