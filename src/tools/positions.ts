import { apiGet } from "../services/upstoxClient.js";
import { toMcpError } from "../utils/errors.js";
import { withCache, cache } from "../utils/cache.js";
import type { Tool, ToolResult } from "./types.js";

export const positionsTool: Tool = {
  definition: {
    name: "get_positions",
    description:
      "Fetch all open intraday and delivery positions with P&L, quantity, and instrument details.",
    inputSchema: {
      type: "object",
      properties: {},
      required: [],
    },
  },

  async execute(_args: Record<string, unknown>): Promise<ToolResult> {
    try {
      const data = await withCache(cache.positions, "positions", () =>
        apiGet<unknown[]>("/portfolio/short-term-positions")
      );

      return {
        content: [
          {
            type: "text",
            text:
              data.length === 0
                ? "No open positions."
                : JSON.stringify(data, null, 2),
          },
        ],
      };
    } catch (err) {
      return toMcpError(err);
    }
  },
};
