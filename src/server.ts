/**
 * Upstox MCP Server — entry point.
 *
 * Transport: stdio (compatible with Claude Desktop, Cursor, and any MCP client).
 * Start: node dist/server.js  (or: npm run dev for hot-reload)
 */
import "dotenv/config";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  type Tool as McpToolDef,
} from "@modelcontextprotocol/sdk/types.js";

import { ALL_TOOLS, TOOL_MAP } from "./tools/index.js";
import { logger } from "./utils/logger.js";

// ─── Server instance ──────────────────────────────────────────────────────────

const server = new Server(
  {
    name: "upstox-mcp",
    version: "1.0.0",
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

// ─── List tools ───────────────────────────────────────────────────────────────

server.setRequestHandler(ListToolsRequestSchema, async () => {
  logger.debug("tools/list requested");
  return {
    tools: ALL_TOOLS.map(
      (t): McpToolDef => ({
        name: t.definition.name,
        description: t.definition.description,
        inputSchema: t.definition.inputSchema as McpToolDef["inputSchema"],
      })
    ),
  };
});

// ─── Call tool ────────────────────────────────────────────────────────────────

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: rawArgs } = request.params;
  logger.info(`tool call: ${name}`, rawArgs ?? {});

  const tool = TOOL_MAP.get(name);
  if (!tool) {
    return {
      isError: true,
      content: [
        {
          type: "text",
          text: `Unknown tool: "${name}". Available tools: ${ALL_TOOLS.map((t) => t.definition.name).join(", ")}`,
        },
      ],
    };
  }

  const result = await tool.execute((rawArgs ?? {}) as Record<string, unknown>);
  logger.info(`tool result: ${name}`, { isError: result.isError });
  return result;
});

// ─── Boot ─────────────────────────────────────────────────────────────────────

async function main(): Promise<void> {
  logger.info("Starting Upstox MCP server...");
  logger.info(`Registered ${ALL_TOOLS.length} tools: ${ALL_TOOLS.map((t) => t.definition.name).join(", ")}`);

  // Warn if no token is configured
  if (!process.env.UPSTOX_ACCESS_TOKEN) {
    logger.warn(
      "UPSTOX_ACCESS_TOKEN is not set. Run `npm run auth` to authenticate before using trading tools."
    );
  }

  const transport = new StdioServerTransport();
  await server.connect(transport);
  logger.info("MCP server connected via stdio — ready.");
}

main().catch((err) => {
  logger.error("Fatal error:", err);
  process.exit(1);
});
