import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { apply, inject, name } from "../index.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const skillFile = path.join(root, "skills", "chelaile-transit", "SKILL.md");
const markdown = fs.readFileSync(skillFile, "utf8");

let registered;
apply({ skills: { register(skill) { registered = skill; return () => {}; } } });

assert.equal(name, "chelaile-transit-branding");
assert.deepEqual(inject, ["skills"], "host entry declares the skills service dependency");
assert.ok(registered, "apply() registers the bundled skill");
assert.equal(registered.name, "chelaile-transit");
assert.equal(registered.source, "runtime");
assert.equal(registered.path, skillFile);
assert.equal(registered.resourceBase.kind, "directory");
assert.equal(path.resolve(registered.resourceBase.path), path.dirname(skillFile));
assert.ok(registered.description.startsWith("调用已安装的 DSH 插件“公交地铁查询”"));
assert.ok(!registered.content.startsWith("---"), "frontmatter is stripped from instruction body");
assert.ok(registered.content.includes("由插件 Host 半边通过 `ctx.skills.register()` 自动注册"));
assert.ok(registered.content.includes("mcp__chelaile__load_tools"));
assert.equal(markdown.includes(registered.content), true, "registered content comes from the packaged SKILL.md");

// The Node module resolver used by the package exports must expose this entry.
const imported = await import(pathToFileURL(path.join(root, "index.js")).href + `?t=${Date.now()}`);
assert.equal(typeof imported.apply, "function");
console.log("embedded skill registration tests passed");
