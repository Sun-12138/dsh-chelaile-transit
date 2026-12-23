#!/usr/bin/env node
/**
 * Local DSH UI customization for the chelaile MCP server row.
 *
 * DSH 0.3.0-rc.4 always renders a custom MCP server with `server.name` (the
 * ASCII serverName) and the generic PluginArtworkDefault icon. The built-in
 * Connectors tab has no branding field for custom servers, so this script
 * applies a tiny, reversible patch to the installed
 * `@deepseek-ai/dsh-client-ui-connectors/lib/client.js`:
 *
 *   - the `chelaile` row displays the title "公交地铁查询"
 *   - its second line shows a Chinese capability description like official connectors
 *   - its icon is the same SVG as the dsh-chelaile-transit plugin icon
 *   - the existing settings title / aria labels use the display name
 *
 * Protocol identity (`serverName: chelaile`, tools `mcp__chelaile__*`) is
 * unchanged. The original compiled client is backed up in ./backup/.
 *
 * Usage:
 *   node apply-connectors-branding.mjs
 *   node apply-connectors-branding.mjs --restore
 *
 * Re-run after a DSH upgrade; rerunning on an already patched install is a
 * no-op. If a future DSH version changes the compiled renderer so the expected
 * anchors no longer match, the script fails without writing anything.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const pluginRoot = path.dirname(here);
const backupDir = path.join(here, "backup");
const backupFile = path.join(backupDir, "dsh-client-ui-connectors.client.js.orig");
const sourceIcon = path.join(pluginRoot, "icon.svg");

const installDir = process.env.DSH_INSTALL_DIR
  || "D:\\DeepSeekRuntime\\resources\\app\\dsh\\node_modules\\@deepseek-ai\\dsh";
const pkgDir = path.resolve(installDir, "..", "dsh-client-ui-connectors");
const clientFile = path.join(pkgDir, "lib", "client.js");
const assetFile = path.join(pkgDir, "lib", "assets", "chelaile-transit.svg");
const MARKER = "__dshChelaileCustomServerBrands";
const DESCRIPTION = "在对话中使用公交地铁查询线路、站点、实时车辆与到站预测、首站发车预测和换乘方案。";

if (!fs.existsSync(clientFile)) throw new Error(`Cannot find connectors client: ${clientFile}`);
if (!fs.existsSync(sourceIcon)) throw new Error(`Cannot find plugin icon: ${sourceIcon}`);
const pkgVersion = JSON.parse(fs.readFileSync(path.join(pkgDir, "package.json"), "utf8")).version;
const original = fs.readFileSync(clientFile, "utf8");

if (process.argv.includes("--restore")) {
  if (!fs.existsSync(backupFile)) throw new Error(`No backup to restore: ${backupFile}`);
  fs.copyFileSync(backupFile, clientFile);
  if (fs.existsSync(assetFile)) fs.unlinkSync(assetFile);
  console.log(`Restored original @deepseek-ai/dsh-client-ui-connectors@${pkgVersion} client and removed copied asset.`);
  process.exit(0);
}

function copyIcon() {
  fs.copyFileSync(sourceIcon, assetFile);
}

if (original.includes(MARKER) && original.includes(DESCRIPTION)) {
  copyIcon();
  console.log("Already patched: chelaile custom MCP row shows 公交地铁查询, its description, and the plugin icon.");
  process.exit(0);
}

// Earlier versions of this script only patched the name and icon. Rebase such
// an install on the saved original so the patch can be upgraded in place.
let base = original;
if (original.includes(MARKER) && !original.includes(DESCRIPTION)) {
  if (!fs.existsSync(backupFile)) throw new Error(`Client is already patched without a saved original: ${backupFile}`);
  base = fs.readFileSync(backupFile, "utf8");
  if (base.includes(MARKER)) throw new Error("Saved original unexpectedly contains the branding patch.");
}

const BRAND_DECL = `var ${MARKER}={chelaile:{name:"公交地铁查询",description:${JSON.stringify(DESCRIPTION)},icon:require.asset("plugins/@deepseek-ai/dsh-client-ui-connectors/assets/chelaile-transit.svg")}};`;
const NEW_SERVER_ROW = [
  "function ServerRow({server,t,account,setView,switchServer}){",
  "    const { raw } = server;",
  "    const brand = __dshChelaileCustomServerBrands[server.name];",
  "    const displayName = brand ? brand.name : server.name;",
  "    const openSettings = (0, react.useCallback)(() => { setView({ kind: `server`, id: server.id }); }, [server.id, setView]);",
  "    const toggle = (0, react.useCallback)((next) => { switchServer(server, next); }, [server, switchServer]);",
  "    return (0, react_jsx_runtime.jsxs)(`li`, {",
  "        className: CustomServers_module_css_default.server,",
  "        \"data-custom-server\": server.name,",
  "        children: [",
  "            (0, react_jsx_runtime.jsx)(`span`, {",
  "                className: CustomServers_module_css_default.icon,",
  "                \"aria-hidden\": `true`,",
  "                children: brand",
  "                    ? (0, react_jsx_runtime.jsx)(`img`, { src: brand.icon, width: 36, height: 36, alt: `` })",
  "                    : (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.PluginArtworkDefault, { size: 36 }),",
  "            }),",
  "            (0, react_jsx_runtime.jsxs)(`div`, {",
  "                className: CustomServers_module_css_default.main,",
  "                children: [",
  "                    (0, react_jsx_runtime.jsx)(`span`, { className: CustomServers_module_css_default.name, children: displayName }),",
  "                    (0, react_jsx_runtime.jsx)(`span`, { className: CustomServers_module_css_default.summary, children: brand ? brand.description : summary(server, t) }),",
  "                    server.state === `failed`",
  "                        ? (0, react_jsx_runtime.jsx)(`span`, { className: CustomServers_module_css_default.reason, children: t(`custom.failed`, { message: server.error }) })",
  "                        : null,",
  "                ],",
  "            }),",
  "            (0, react_jsx_runtime.jsxs)(`div`, { className: CustomServers_module_css_default.actions, children: [",
  "                account,",
  "                (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Tooltip, {",
  "                    label: t(`custom.settings`), side: `bottom`, portal: true, delayMs: 300, disabled: raw === void 0,",
  "                    children: (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Button, {",
  "                        variant: `ghost`, size: `sm`,",
  "                        icon: (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.IconSettingsOutlineRegular, { size: 14 }),",
  "                        \"aria-label\": t(`custom.settingsLabel`, { name: displayName }),",
  "                        disabled: raw === void 0, onClick: openSettings,",
  "                    }),",
  "                }),",
  "                (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives_client.Switch, {",
  "                    checked: server.state !== `off`, disabled: raw === void 0,",
  "                    label: t(`custom.enableLabel`, { name: displayName }), onChange: toggle,",
  "                }),",
  "            ] }),",
  "        ],",
  "    });",
  "}",
  "",
].join("\n");

const rowStart = base.indexOf("function ServerRow({server,t,account,setView,switchServer}){");
const rowEndMarker = "var ImportServersController=class";
const rowEnd = base.indexOf(rowEndMarker, rowStart);
if (rowStart < 0 || rowEnd < 0) {
  throw new Error(`Compiled ServerRow not found in @deepseek-ai/dsh-client-ui-connectors@${pkgVersion}; no changes written.`);
}
const oldTitle = "children:isNew?t(`form.addTitle`):t(`form.editTitle`,{name:initial.name})";
const newTitle = "children:isNew?t(`form.addTitle`):t(`form.editTitle`,{name:(__dshChelaileCustomServerBrands[initial.name]?.name??initial.name)})";
if (!base.includes(oldTitle)) {
  throw new Error(`Compiled detail title not found in @deepseek-ai/dsh-client-ui-connectors@${pkgVersion}; no changes written.`);
}

let patched = base.slice(0, rowStart) + BRAND_DECL + "\n" + NEW_SERVER_ROW + base.slice(rowEnd);
patched = patched.replace(oldTitle, newTitle);
if (!patched.includes(MARKER) || patched === base) throw new Error("Patch produced no change; aborting.");

fs.mkdirSync(backupDir, { recursive: true });
if (!fs.existsSync(backupFile)) fs.writeFileSync(backupFile, original);
fs.writeFileSync(clientFile, patched);
copyIcon();
console.log(`Patched @deepseek-ai/dsh-client-ui-connectors@${pkgVersion}:`);
console.log("  - custom MCP row 'chelaile' displays title 公交地铁查询");
console.log(`  - its description is: ${DESCRIPTION}`);
console.log("  - its icon uses the same SVG as the dsh-chelaile-transit plugin");
console.log(`  - original backed up at ${backupFile}`);
console.log("Refresh the DSH window to load the updated client bundle.");
