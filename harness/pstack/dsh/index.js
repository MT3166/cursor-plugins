import { readFileSync, readdirSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

export const name = "dsh-pstack";
export const inject = ["skills"];

const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;

export function apply(ctx) {
  const root = fileURLToPath(new URL("./skills/", import.meta.url));
  const candidates = readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => {
      const path = join(root, entry.name, "SKILL.md");
      const header = frontmatter.exec(readFileSync(path, "utf8"));
      const metadata = header && parse(header[1]);
      if (metadata?.name !== entry.name || typeof metadata.description !== "string" || !metadata.description.trim()) {
        throw new Error(`dsh-pstack: invalid skill metadata in ${path}`);
      }
      return {
        name: `pstack-${metadata.name}`,
        description: metadata.description,
        invocation: {
          modelInvocable: metadata["disable-model-invocation"] !== true,
          userInvocable: metadata["user-invocable"] !== false,
        },
        provider: name,
        source: "bundled",
        rank: 600,
        resourceBase: { kind: "directory", path: dirname(path) },
        path,
        locator: path,
      };
    });

  ctx.skills.registerProvider(() => ({
    name,
    list: async () => candidates,
    async get({ locator, rank, ...summary }, { signal } = {}) {
      const raw = await readFile(locator, { encoding: "utf8", signal });
      return { ...summary, content: raw.replace(frontmatter, "").trim() };
    },
  }));
}
