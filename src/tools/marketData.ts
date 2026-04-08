import { z } from "zod";
import { apiGet } from "../services/upstoxClient.js";
import { toMcpError } from "../utils/errors.js";
import { withCache, cache } from "../utils/cache.js";
import type { Tool, ToolResult } from "./types.js";

// ─── Market Quote ─────────────────────────────────────────────────────────────

export const MarketQuoteInputSchema = z.object({
  instrument_key: z
    .string()
    .min(1)
    .describe('Pipe-separated instrument keys, e.g. "NSE_EQ|INE009A01021" or multiple: "NSE_EQ|INE009A01021,NSE_EQ|INE467B01029"'),
});

export const marketQuoteTool: Tool = {
  definition: {
    name: "get_market_quote",
    description:
      "Fetch real-time LTP (Last Traded Price) and OHLC data for one or more instruments. Pass comma-separated instrument_key values for bulk quotes.",
    inputSchema: {
      type: "object",
      properties: {
        instrument_key: {
          type: "string",
          description:
            'Upstox instrument key(s). Single: "NSE_EQ|INE009A01021". Multiple: "NSE_EQ|INE009A01021,NSE_EQ|INE467B01029"',
        },
      },
      required: ["instrument_key"],
    },
  },

  async execute(args: Record<string, unknown>): Promise<ToolResult> {
    try {
      const { instrument_key } = MarketQuoteInputSchema.parse(args);
      const keys = instrument_key.split(",").map((k) => k.trim());

      const data = await withCache(cache.quotes, `quote:${instrument_key}`, () =>
        apiGet<Record<string, unknown>>("/market-quote/quotes", {
          instrument_key: keys.join(","),
        })
      );

      return {
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
      };
    } catch (err) {
      return toMcpError(err);
    }
  },
};

// ─── LTP (Last Traded Price) quick tool ──────────────────────────────────────

export const ltpTool: Tool = {
  definition: {
    name: "get_ltp",
    description: "Get only the Last Traded Price (LTP) for one or more instruments (lighter than full quote).",
    inputSchema: {
      type: "object",
      properties: {
        instrument_key: {
          type: "string",
          description: "Comma-separated instrument key(s)",
        },
      },
      required: ["instrument_key"],
    },
  },

  async execute(args: Record<string, unknown>): Promise<ToolResult> {
    try {
      const { instrument_key } = MarketQuoteInputSchema.parse(args);
      const keys = instrument_key.split(",").map((k) => k.trim());

      const data = await withCache(cache.quotes, `ltp:${instrument_key}`, () =>
        apiGet<Record<string, unknown>>("/market-quote/ltp", {
          instrument_key: keys.join(","),
        })
      );

      return {
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
      };
    } catch (err) {
      return toMcpError(err);
    }
  },
};
