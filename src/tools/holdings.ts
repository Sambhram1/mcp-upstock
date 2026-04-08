import { apiGet } from "../services/upstoxClient.js";
import { toMcpError } from "../utils/errors.js";
import { withCache, cache } from "../utils/cache.js";
import type { Tool, ToolResult } from "./types.js";

export const holdingsTool: Tool = {
  definition: {
    name: "get_holdings",
    description:
      "Fetch the user's long-term demat holdings including quantity, average price, current value, and P&L.",
    inputSchema: {
      type: "object",
      properties: {},
      required: [],
    },
  },

  async execute(_args: Record<string, unknown>): Promise<ToolResult> {
    try {
      const data = await withCache(cache.holdings, "holdings", () =>
        apiGet<unknown[]>("/portfolio/long-term-holdings")
      );

      return {
        content: [
          {
            type: "text",
            text:
              data.length === 0
                ? "No holdings found."
                : JSON.stringify(data, null, 2),
          },
        ],
      };
    } catch (err) {
      return toMcpError(err);
    }
  },
};
