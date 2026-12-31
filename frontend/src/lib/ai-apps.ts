import { ui } from '@security-report/content';
import { mcpAddress } from './claude-extension';

export type AiApp = keyof typeof ui.settings.connect.apps;
export const AI_APPS = Object.keys(ui.settings.connect.apps) as AiApp[];

/** The app a token was most likely made for: tokens are named after it unless the person renames them. */
export const appOf = (name: string): AiApp | undefined =>
  AI_APPS.filter((id) => id !== 'other' && name.startsWith(ui.settings.connect.apps[id].name)).sort(
    (a, b) => ui.settings.connect.apps[b].name.length - ui.settings.connect.apps[a].name.length,
  )[0];

/** What a person needs to add this app's MCP server to one AI app. */
export type AiAppSetup = {
  /** Opens the AI app with the server filled in. */
  link?: string;
  /** Text to paste: a terminal command or a block for the settings file. */
  paste?: string;
  /** The AI app asks for the token itself. */
  showToken?: boolean;
};

const NAME = 'Security-Reports-MCP';
const json = (value: unknown) => JSON.stringify(value, null, 2);

export function aiAppSetup(app: AiApp, token: string): AiAppSetup {
  const url = mcpAddress();
  const headers = { Authorization: `Bearer ${token}` };
  const flags = `--scope user --transport http ${NAME} ${url} --header "Authorization: Bearer ${token}"`;
  // Takes out the entry with the old token first; `;` works in PowerShell and in bash.
  const replace = (cli: string) => `${cli} mcp remove --scope user ${NAME}; ${cli} mcp add ${flags}`;
  switch (app) {
    case 'claude':
      return { showToken: true };
    case 'claudeCode':
      return { paste: replace('claude') };
    case 'chatGpt':
      return { paste: `[mcp_servers.${NAME}]\nurl = "${url}"\nhttp_headers = { "Authorization" = "Bearer ${token}" }` };
    case 'openCode':
      return { paste: `opencode mcp add ${NAME} --url ${url} --header "Authorization=Bearer ${token}"` };
    case 'gemini':
      return { paste: replace('gemini') };
    case 'cursor':
      return {
        link: `cursor://anysphere.cursor-deeplink/mcp/install?name=${NAME}&config=${encodeURIComponent(btoa(JSON.stringify({ url, headers })))}`,
        paste: json({ mcpServers: { [NAME]: { url, headers } } }),
      };
    case 'vsCode':
      return {
        link: `vscode:mcp/install?${encodeURIComponent(JSON.stringify({ name: NAME, type: 'http', url, headers }))}`,
        paste: json({ servers: { [NAME]: { type: 'http', url, headers } } }),
      };
    case 'other':
      return { showToken: true, paste: json({ mcpServers: { [NAME]: { type: 'http', url, headers } } }) };
  }
}
