/**
 * Host half of the dual-face bundle.
 *
 * The MCP server itself is registered by the `@deepseek-ai/dsh-mcp-manager/server`
 * row in cordis.patch.yml. This root entry only makes the package visible to
 * DSH's client-module registry so client.js can brand the connector row
 * without modifying files inside the packaged DSH application.
 */
export const name = 'chelaile-transit-branding';

export function apply() {}
