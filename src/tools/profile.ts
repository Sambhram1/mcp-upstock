import { z } from "zod";
import { apiGet } from "../services/upstoxClient.js";
import { toMcpError } from "../utils/errors.js";
import { withCache, cache } from "../utils/cache.js";
import type { Tool, ToolResult } from "./types.js";

export const profileTool: Tool = {
  definition: {
    name: "get_profile",
    description:
      "Fetch the authenticated Upstox user's profile, including name, email, and broker details.",
    inputSchema: {
      type: "object",
      properties: {},
      required: [],
    },
  },

  async execute(_args: Record<string, unknown>): Promise<ToolResult> {
    try {
      const profile = await withCache(cache.general, "profile", () =>
        apiGet<Record<string, unknown>>("/user/profile")
      );

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(profile, null, 2),
          },
        ],
      };
    } catch (err) {
      return toMcpError(err);
    }
  },
};

// Zod schema for input validation (no inputs needed, kept for consistency)
export const ProfileInputSchema = z.object({});
