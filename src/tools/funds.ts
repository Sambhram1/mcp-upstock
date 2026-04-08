import { z } from "zod";
import { apiGet } from "../services/upstoxClient.js";
import { toMcpError } from "../utils/errors.js";
import type { Tool, ToolResult } from "./types.js";

export const FundsInputSchema = z.object({
  segment: z
    .enum(["SEC", "COM", "FO"])
    .optional()
    .describe("Market segment: SEC (equity), COM (commodity), FO (F&O). Omit for all."),
});

export const fundsTool: Tool = {
  definition: {
    name: "get_funds",
    description:
      "Fetch available margin and fund balance for the authenticated user. Optionally filter by market segment (SEC, COM, FO).",
    inputSchema: {
      type: "object",
      properties: {
        segment: {
          type: "string",
          enum: ["SEC", "COM", "FO"],
          description: "Market segment filter (optional)",
        },
      },
      required: [],
    },
  },

  async execute(args: Record<string, unknown>): Promise<ToolResult> {
    try {
      const { segment } = FundsInputSchema.parse(args);
      const params = segment ? { segment } : undefined;
      const data = await apiGet<Record<string, unknown>>("/user/get-funds-and-margin", params);

      return {
        content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
      };
    } catch (err) {
      return toMcpError(err);
    }
  },
};
