import { profileTool } from "./profile.js";
import { fundsTool } from "./funds.js";
import { positionsTool } from "./positions.js";
import { holdingsTool } from "./holdings.js";
import { placeOrderTool, getOrdersTool } from "./orders.js";
import { marketQuoteTool, ltpTool } from "./marketData.js";
import { historicalDataTool } from "./historicalData.js";
import type { Tool } from "./types.js";

export const ALL_TOOLS: Tool[] = [
  profileTool,
  fundsTool,
  positionsTool,
  holdingsTool,
  placeOrderTool,
  getOrdersTool,
  marketQuoteTool,
  ltpTool,
  historicalDataTool,
];

export const TOOL_MAP = new Map<string, Tool>(
  ALL_TOOLS.map((t) => [t.definition.name, t])
);

export type { Tool } from "./types.js";
