import axios, { AxiosError } from "axios";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";

export class UpstoxError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly statusCode?: number
  ) {
    super(message);
    this.name = "UpstoxError";
  }
}

export class AuthError extends UpstoxError {
  constructor(message: string) {
    super(message, "AUTH_ERROR", 401);
    this.name = "AuthError";
  }
}

export class RateLimitError extends UpstoxError {
  constructor(retryAfter?: number) {
    super(
      `Rate limit exceeded${retryAfter ? `. Retry after ${retryAfter}s` : ""}`,
      "RATE_LIMIT",
      429
    );
    this.name = "RateLimitError";
  }
}

export class ValidationError extends UpstoxError {
  constructor(message: string) {
    super(message, "VALIDATION_ERROR", 400);
    this.name = "ValidationError";
  }
}

/**
 * Converts an Axios error (or any error) into a structured MCP-friendly error response.
 */
export function toMcpError(err: unknown): CallToolResult & { isError: true } {
  let message: string;
  let code: string = "UNKNOWN_ERROR";

  if (err instanceof UpstoxError) {
    message = `[${err.code}] ${err.message}`;
    code = err.code;
  } else if (axios.isAxiosError(err)) {
    const axiosErr = err as AxiosError<{ message?: string; errors?: string[] }>;
    const status = axiosErr.response?.status;
    const upstoxMsg = axiosErr.response?.data?.message;
    const upstoxErrors = axiosErr.response?.data?.errors?.join(", ");

    if (status === 401) {
      message = "Authentication failed. Run `npm run auth` to refresh your access token.";
      code = "AUTH_ERROR";
    } else if (status === 429) {
      const retryAfter = axiosErr.response?.headers?.["retry-after"] as string | undefined;
      message = `Rate limit exceeded${retryAfter ? `. Retry after ${retryAfter}s` : ""}`;
      code = "RATE_LIMIT";
    } else if (status === 400) {
      message = `Bad request: ${upstoxMsg ?? upstoxErrors ?? axiosErr.message}`;
      code = "VALIDATION_ERROR";
    } else if (status === 403) {
      message = "Forbidden. Check your API key permissions.";
      code = "FORBIDDEN";
    } else {
      message = `Upstox API error (HTTP ${status ?? "unknown"}): ${upstoxMsg ?? upstoxErrors ?? axiosErr.message}`;
      code = `HTTP_${status ?? "ERR"}`;
    }
  } else if (err instanceof Error) {
    message = err.message;
  } else {
    message = String(err);
  }

  return {
    isError: true,
    content: [{ type: "text", text: `Error [${code}]: ${message}` }],
  };
}
