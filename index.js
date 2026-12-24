/**
 * Host half of the dual-face bundle.
 *
 * 1. Registers the bundled `chelaile-transit` skill with DSH's skill registry,
 *    so consumers do not need a copy under ~/.dsh/skills.
 * 2. Makes the package visible to DSH's client-module registry so client.js
 *    can brand the connector row without modifying files inside app.asar.
 *
 * The MCP server itself is registered by the
 * `@deepseek-ai/dsh-mcp-manager/server` row in cordis.patch.yml.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const name = "chelaile-transit-branding";
export const inject = ["skills"];

const SKILL_NAME = "chelaile-transit";
const SKILL_URL = new URL("./skills/chelaile-transit/SKILL.md", import.meta.url);
const SKILL_PATH = fileURLToPath(SKILL_URL);
const SKILL_RESOURCE_BASE = {
  kind: "directory",
  path: fileURLToPath(new URL("./skills/chelaile-transit/", import.meta.url)),
};

function loadBundledSkill() {
  const markdown = readFileSync(SKILL_URL, "utf8");
  const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(markdown);
  if (!frontmatter) throw new Error(`${SKILL_PATH}: missing YAML frontmatter`);
  const nameLine = /^name:[ \t]*(.+)$/m.exec(frontmatter[1]);
  const descriptionLine = /^description:[ \t]*(.+)$/m.exec(frontmatter[1]);
  const skillName = nameLine?.[1].trim();
  const description = descriptionLine?.[1].trim();
  if (skillName !== SKILL_NAME) {
    throw new Error(`${SKILL_PATH}: expected skill name "${SKILL_NAME}", got "${skillName ?? ""}"`);
  }
  if (!description) throw new Error(`${SKILL_PATH}: missing skill description`);
  return {
    name: SKILL_NAME,
    description,
    source: "runtime",
    path: SKILL_PATH,
    resourceBase: SKILL_RESOURCE_BASE,
    content: markdown.slice(frontmatter[0].length).trimStart(),
  };
}

export function apply(ctx) {
  // Own the registration through this plugin's Cordis effect, so disabling,
  // reloading, or uninstalling the bundle withdraws the runtime skill.
  ctx.effect(() => ctx.skills.register(loadBundledSkill()));
}
