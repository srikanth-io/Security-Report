import { All, Controller, ForbiddenException, HttpCode, MethodNotAllowedException, Post, Req, Res } from '@nestjs/common';
import type { Response } from 'express';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type { AuthenticatedRequest, ErrCode } from '../auth/auth.types';
import { createMcpServer } from './mcp.server';
import { RestClient } from './rest-client';

/**
 * MCP server (Streamable HTTP, stateless) for AI agents, signed in with an API
 * token. Every tool goes through the app's own routes with that same token, so
 * validation, locking, company isolation and the audit log apply unchanged.
 */
@Controller('mcp')
export class McpController {
  @Post()
  @HttpCode(200)
  async message(@Req() req: AuthenticatedRequest, @Res() res: Response) {
    const token = req.session?.apiToken;
    // Never on a browser cookie: only a token limits what an agent may do.
    if (!token) throw new ForbiddenException('AUTH_FORBIDDEN' satisfies ErrCode);

    const server = createMcpServer(new RestClient(req), token.scope);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on('close', () => {
      void transport.close();
      void server.close();
    });
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  }

  /** No server-sent stream and no sessions to end. */
  @All()
  other(@Res({ passthrough: true }) res: Response) {
    res.setHeader('Allow', 'POST');
    throw new MethodNotAllowedException('METHOD_NOT_ALLOWED');
  }
}
