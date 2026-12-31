import { ui } from '@security-report/content';
import { zip } from '../zip';
import bridge from './bridge.cjs?raw';

const t = ui.settings.connect.extension;

/** Where this app's MCP server answers, as seen from this browser. */
export const mcpAddress = () => `${window.location.origin}/api/mcp`;

/**
 * The extension file for the Claude desktop app (.mcpb: a zip with a manifest).
 * It knows this app's address but never the token: Claude asks for that on
 * install and keeps it in the system's credential store.
 */
export function claudeExtension(): Blob {
  const manifest = {
    manifest_version: '0.3',
    name: 'security-reports-mcp',
    display_name: t.name,
    version: '1.0.0',
    description: t.description,
    author: { name: t.name },
    server: {
      type: 'node',
      entry_point: 'server/bridge.cjs',
      mcp_config: {
        command: 'node',
        args: ['${__dirname}/server/bridge.cjs'],
        env: { SECURITY_REPORT_URL: '${user_config.url}', SECURITY_REPORT_TOKEN: '${user_config.token}' },
      },
    },
    tools_generated: true,
    user_config: {
      token: { type: 'string', title: t.token, description: t.tokenHint, sensitive: true, required: true },
      url: { type: 'string', title: t.address, description: t.addressHint, default: mcpAddress(), required: true },
    },
  };
  return zip({ 'manifest.json': JSON.stringify(manifest, null, 2), 'server/bridge.cjs': bridge });
}
