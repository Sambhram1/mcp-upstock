import { z } from "zod";
import { apiGet } from "../services/upstoxClient.js";
import { toMcpError, ValidationError } from "../utils/errors.js";
import { withCache, cache } from "../utils/cache.js";
import { summariseIndicators, type OhlcBar } from "../utils/indicators.js";
import type { Tool, ToolResult } from "./types.js";

// ─── Input validation ─────────────────────────────────────────────────────────

export const HistoricalDataInputSchema = z.object({
  instrument_key: z.string().min(1).describe('Upstox instrument key, e.g. "NSE_EQ|INE009A01021"'),
  interval: z
    .enum(["1minute", "30minute", "day", "week", "month"])
    .describe("Candle interval"),
  from_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Must be YYYY-MM-DD")
    .describe("Start date in YYYY-MM-DD format"),
  to_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Must be YYYY-MM-DD")
    .describe("End date in YYYY-MM-DD format"),
  include_indicators: z
    .boolean()
    .optional()
    .default(false)
    .describe("If true, appends RSI and MACD indicator data to the response"),
});

// ─── Upstox response shape ────────────────────────────────────────────────────

interface UpstoxCandle {
  // [timestamp, open, high, low, close, volume, oi]
  0: string;
  1: number;
  2: number;
  3: number;
  4: number;
  5: number;
  6: number;
}

interface HistoricalCandleData {
  candles: UpstoxCandle[];
}

// ─── Tool ─────────────────────────────────────────────────────────────────────

export const historicalDataTool: Tool = {
  definition: {
    name: "get_historical_data",
    description:
      "Fetch OHLCV historical candle data for an instrument. Optionally compute RSI and MACD technical indicators.",
    inputSchema: {
      type: "object",
      properties: {
        instrument_key: {
          type: "string",
          description: 'Upstox instrument key, e.g. "NSE_EQ|INE009A01021"',
        },
        interval: {
          type: "string",
          enum: ["1minute", "30minute", "day", "week", "month"],
          description: "Candle interval",
        },
        from_date: {
          type: "string",
          description: "Start date YYYY-MM-DD",
        },
        to_date: {
          type: "string",
          description: "End date YYYY-MM-DD",
        },
        include_indicators: {
          type: "boolean",
          description: "Include RSI and MACD analysis (default: false)",
        },
      },
      required: ["instrument_key", "interval", "from_date", "to_date"],
    },
  },

  async execute(args: Record<string, unknown>): Promise<ToolResult> {
    try {
      const input = HistoricalDataInputSchema.parse(args);

      // Validate date range
      if (new Date(input.from_date) > new Date(input.to_date)) {
        throw new ValidationError("from_date must be before to_date.");
      }

      const cacheKey = `historical:${input.instrument_key}:${input.interval}:${input.from_date}:${input.to_date}`;
      const encodedKey = encodeURIComponent(input.instrument_key);

      // Upstox historical API:  /historical-candle/{instrument_key}/{interval}/{to_date}/{from_date}
      const rawData = await withCache(cache.general, cacheKey, () =>
        apiGet<HistoricalCandleData>(
          `/historical-candle/${encodedKey}/${input.interval}/${input.to_date}/${input.from_date}`
        )
      );

      const candles = rawData.candles ?? [];

      // Convert to typed bars
      const bars: OhlcBar[] = candles.map((c) => ({
        timestamp: c[0],
        open: c[1],
        high: c[2],
        low: c[3],
        close: c[4],
        volume: c[5],
      }));

      const output: Record<string, unknown> = {
        instrument_key: input.instrument_key,
        interval: input.interval,
        from_date: input.from_date,
        to_date: input.to_date,
        count: bars.length,
        candles: bars,
      };

      if (input.include_indicators && bars.length >= 26) {
        output.indicators = summariseIndicators(bars);
      } else if (input.include_indicators) {
        output.indicators_note = `Need at least 26 bars for MACD; got ${bars.length}. Widen date range.`;
      }

      return {
        content: [{ type: "text", text: JSON.stringify(output, null, 2) }],
      };
    } catch (err) {
      return toMcpError(err);
    }
  },
};
