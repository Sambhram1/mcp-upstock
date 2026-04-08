/**
 * Safe logger that redacts sensitive values (tokens, secrets) from output.
 */

const REDACT_KEYS = /access_token|secret|password|authorization/i;
const REDACT_PATTERN = /Bearer\s+[A-Za-z0-9\-._~+/]+=*/g;

function redact(input: unknown): unknown {
  if (typeof input === "string") {
    return input.replace(REDACT_PATTERN, "Bearer [REDACTED]");
  }
  if (typeof input === "object" && input !== null) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      out[k] = REDACT_KEYS.test(k) ? "[REDACTED]" : redact(v);
    }
    return out;
  }
  return input;
}

const level = (process.env.LOG_LEVEL ?? "info").toLowerCase();
const LEVELS: Record<string, number> = { debug: 0, info: 1, warn: 2, error: 3 };
const currentLevel = LEVELS[level] ?? 1;

function log(severity: string, lvl: number, ...args: unknown[]): void {
  if (lvl < currentLevel) return;
  const ts = new Date().toISOString();
  const safe = args.map(redact);
  // Write to stderr so MCP stdio transport is not polluted
  process.stderr.write(`[${ts}] [${severity}] ${safe.map((a) => (typeof a === "string" ? a : JSON.stringify(a))).join(" ")}\n`);
}

export const logger = {
  debug: (...args: unknown[]) => log("DEBUG", LEVELS.debug, ...args),
  info: (...args: unknown[]) => log("INFO", LEVELS.info, ...args),
  warn: (...args: unknown[]) => log("WARN", LEVELS.warn, ...args),
  error: (...args: unknown[]) => log("ERROR", LEVELS.error, ...args),
};
