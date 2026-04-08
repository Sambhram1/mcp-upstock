import { z } from "zod";
import { apiPost, apiGet } from "../services/upstoxClient.js";
import { toMcpError, ValidationError } from "../utils/errors.js";
import type { Tool, ToolResult } from "./types.js";

// ─── Zod validation schema ───────────────────────────────────────────────────

export const PlaceOrderInputSchema = z.object({
  instrument_key: z
    .string()
    .min(1)
    .describe('Upstox instrument key, e.g. "NSE_EQ|INE009A01021" for Infosys'),
  quantity: z.number().int().positive().describe("Number of shares/contracts"),
  order_type: z
    .enum(["MARKET", "LIMIT", "SL", "SL-M"])
    .describe("Order type"),
  transaction_type: z
    .enum(["BUY", "SELL"])
    .describe("Transaction direction"),
  product: z
    .enum(["D", "I", "CO", "OCO"])
    .describe("D=Delivery, I=Intraday, CO=Cover Order, OCO=One Cancels Other"),
  price: z
    .number()
    .nonnegative()
    .optional()
    .describe("Limit price (required for LIMIT and SL order types)"),
  trigger_price: z
    .number()
    .nonnegative()
    .optional()
    .describe("Trigger price (required for SL and SL-M order types)"),
  validity: z
    .enum(["DAY", "IOC"])
    .default("DAY")
    .describe("Order validity: DAY or IOC (Immediate or Cancel)"),
  disclosed_quantity: z
    .number()
    .int()
    .nonnegative()
    .optional()
    .describe("Disclosed quantity (optional, for iceberg orders)"),
  is_amo: z
    .boolean()
    .optional()
    .default(false)
    .describe("After Market Order flag"),
});

// ─── Tool definition ─────────────────────────────────────────────────────────

export const placeOrderTool: Tool = {
  definition: {
    name: "place_order",
    description:
      "Place a buy or sell order on Upstox. Supports MARKET, LIMIT, SL, and SL-M order types for equity and F&O.",
    inputSchema: {
      type: "object",
      properties: {
        instrument_key: {
          type: "string",
          description: 'Upstox instrument key, e.g. "NSE_EQ|INE009A01021"',
        },
        quantity: { type: "number", description: "Number of shares" },
        order_type: {
          type: "string",
          enum: ["MARKET", "LIMIT", "SL", "SL-M"],
          description: "Order type",
        },
        transaction_type: {
          type: "string",
          enum: ["BUY", "SELL"],
          description: "BUY or SELL",
        },
        product: {
          type: "string",
          enum: ["D", "I", "CO", "OCO"],
          description: "D=Delivery, I=Intraday",
        },
        price: {
          type: "number",
          description: "Limit price (required for LIMIT/SL)",
        },
        trigger_price: {
          type: "number",
          description: "Trigger price (required for SL/SL-M)",
        },
        validity: {
          type: "string",
          enum: ["DAY", "IOC"],
          description: "Order validity",
        },
        disclosed_quantity: { type: "number", description: "Disclosed quantity" },
        is_amo: { type: "boolean", description: "After Market Order" },
      },
      required: [
        "instrument_key",
        "quantity",
        "order_type",
        "transaction_type",
        "product",
      ],
    },
  },

  async execute(args: Record<string, unknown>): Promise<ToolResult> {
    try {
      const input = PlaceOrderInputSchema.parse(args);

      // Business validation
      if (["LIMIT", "SL"].includes(input.order_type) && !input.price) {
        throw new ValidationError(`order_type=${input.order_type} requires a price.`);
      }
      if (["SL", "SL-M"].includes(input.order_type) && !input.trigger_price) {
        throw new ValidationError(`order_type=${input.order_type} requires a trigger_price.`);
      }

      const payload: Record<string, unknown> = {
        instrument_token: input.instrument_key,
        quantity: input.quantity,
        order_type: input.order_type,
        transaction_type: input.transaction_type,
        product: input.product,
        validity: input.validity,
        price: input.price ?? 0,
        trigger_price: input.trigger_price ?? 0,
        disclosed_quantity: input.disclosed_quantity ?? 0,
        is_amo: input.is_amo ?? false,
      };

      const result = await apiPost<{ order_id: string }>("/order/place", payload);

      return {
        content: [
          {
            type: "text",
            text: `Order placed successfully.\n${JSON.stringify(result, null, 2)}`,
          },
        ],
      };
    } catch (err) {
      return toMcpError(err);
    }
  },
};

// ─── Get Orders tool ─────────────────────────────────────────────────────────

export const getOrdersTool: Tool = {
  definition: {
    name: "get_orders",
    description: "Fetch today's order book including status of all placed orders.",
    inputSchema: {
      type: "object",
      properties: {},
      required: [],
    },
  },

  async execute(_args: Record<string, unknown>): Promise<ToolResult> {
    try {
      const data = await apiGet<unknown[]>("/order/retrieve-all");
      return {
        content: [
          {
            type: "text",
            text: data.length === 0 ? "No orders today." : JSON.stringify(data, null, 2),
          },
        ],
      };
    } catch (err) {
      return toMcpError(err);
    }
  },
};
