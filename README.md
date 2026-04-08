# upstox-mcp-server

A production-ready **Model Context Protocol (MCP)** server for the [Upstox Trading API](https://developer.upstox.com/). Exposes Upstox trading, portfolio, and market-data functionality as tools that AI assistants (Claude, Cursor, ChatGPT with plugins) can call in real time.

---

## Features

| Tool | Description |
|---|---|
| `get_profile` | Fetch user profile |
| `get_funds` | Margin & fund balance |
| `get_positions` | Open intraday/delivery positions |
| `get_holdings` | Long-term demat holdings |
| `place_order` | Place MARKET / LIMIT / SL / SL-M orders |
| `get_orders` | Today's order book |
| `get_market_quote` | Real-time LTP + OHLC |
| `get_ltp` | Fast LTP-only lookup |
| `get_historical_data` | OHLCV candles + RSI & MACD indicators |

**Bonus capabilities:**
- In-memory caching with configurable TTLs (no redundant API calls)
- RSI-14 and MACD(12,26,9) computed from historical data
- WebSocket market feed service (`src/services/marketFeed.ts`)
- Safe logger — tokens and secrets are never logged

---

## Prerequisites

- Node.js ≥ 18
- An Upstox trading account
- An Upstox developer app (free, takes ~2 min)

---

## Step 1 — Create an Upstox App & Get API Keys

1. Visit [developer.upstox.com](https://developer.upstox.com/) and sign in with your Upstox account.
2. Click **Create App**.
3. Fill in:
   - **App Name:** any name (e.g. `my-mcp-bot`)
   - **Redirect URL:** `http://localhost:3001/auth/callback`
4. Click **Save**. You'll see your **Client ID** and **Client Secret**.

---

## Step 2 — Project Setup

```bash
git clone <this-repo>
cd upstox-mcp-server

npm install

cp .env.example .env
```

Edit `.env` and fill in your credentials:

```env
UPSTOX_CLIENT_ID=your_client_id
UPSTOX_CLIENT_SECRET=your_client_secret
REDIRECT_URI=http://localhost:3001/auth/callback
```

---

## Step 3 — Authenticate (Get Access Token)

Upstox uses OAuth 2.0. Run the auth helper to get a token:

```bash
npm run auth
```

This:
1. Starts a local HTTP server on port 3001
2. Prints (or opens) the Upstox login URL
3. After you log in, exchanges the code for an access token
4. Prints the token — copy it into your `.env`:

```env
UPSTOX_ACCESS_TOKEN=your_token_here
```

> **Note:** Upstox tokens expire at midnight IST each day. Re-run `npm run auth` to refresh.

---

## Step 4 — Run the MCP Server

**Development (hot-reload):**
```bash
npm run dev
```

**Production:**
```bash
npm run build
npm start
```

The server communicates over **stdio** — it won't show a UI. You connect it via your MCP client.

---

## Step 5 — Connect to Claude Desktop

1. Open Claude Desktop → **Settings** → **Developer** → **Edit Config**
2. Add to `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "upstox": {
      "command": "node",
      "args": ["/absolute/path/to/upstox-mcp-server/dist/server.js"],
      "env": {
        "UPSTOX_CLIENT_ID": "your_client_id",
        "UPSTOX_CLIENT_SECRET": "your_client_secret",
        "REDIRECT_URI": "http://localhost:3001/auth/callback",
        "UPSTOX_ACCESS_TOKEN": "your_access_token"
      }
    }
  }
}
```

3. Restart Claude Desktop. The Upstox tools will appear in the tool picker.

---

## Step 6 — Connect to Cursor

1. Open Cursor → **Settings** → **MCP** (or `.cursor/mcp.json`)
2. Add:

```json
{
  "mcpServers": {
    "upstox": {
      "command": "node",
      "args": ["/absolute/path/to/upstox-mcp-server/dist/server.js"]
    }
  }
}
```

3. Set environment variables in your shell profile or pass them via the `env` key.

---

## Step 7 — Connect to Claude Code (CLI)

Add to `~/.claude/settings.json`:

```json
{
  "mcpServers": {
    "upstox": {
      "command": "node",
      "args": ["/absolute/path/to/upstox-mcp-server/dist/server.js"]
    }
  }
}
```

Or run inline:

```bash
claude --mcp-server "node /path/to/upstox-mcp-server/dist/server.js"
```

---

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `UPSTOX_CLIENT_ID` | Yes | OAuth app client ID |
| `UPSTOX_CLIENT_SECRET` | Yes | OAuth app client secret |
| `REDIRECT_URI` | Yes | Must match your app's redirect URL |
| `UPSTOX_ACCESS_TOKEN` | Yes (after auth) | Bearer token for API calls |
| `PORT` | No | Auth callback server port (default: 3001) |
| `LOG_LEVEL` | No | `debug`, `info`, `warn`, `error` (default: `info`) |
| `CACHE_TTL_QUOTES` | No | Quote cache TTL in seconds (default: 5) |
| `CACHE_TTL_HOLDINGS` | No | Holdings cache TTL in seconds (default: 30) |
| `CACHE_TTL_POSITIONS` | No | Positions cache TTL in seconds (default: 10) |

---

## Example Prompts (with Claude)

```
What is the current price of Infosys?
→ uses get_market_quote with instrument_key="NSE_EQ|INE009A01021"

Show me my portfolio holdings and total P&L.
→ uses get_holdings

Place a limit buy order for 10 shares of Reliance at ₹2800.
→ uses place_order

Get me the last 3 months of daily candles for TCS and compute RSI.
→ uses get_historical_data with include_indicators=true
```

---

## Project Structure

```
upstox-mcp-server/
├── src/
│   ├── server.ts              # MCP server entry point (stdio)
│   ├── auth/
│   │   ├── oauth.ts           # Token management + OAuth helpers
│   │   └── start-auth.ts      # Standalone OAuth flow launcher
│   ├── services/
│   │   ├── upstoxClient.ts    # Axios wrapper + auth interceptor
│   │   └── marketFeed.ts      # WebSocket live market feed
│   ├── tools/
│   │   ├── types.ts           # Tool interface definitions
│   │   ├── index.ts           # Tool registry
│   │   ├── profile.ts
│   │   ├── funds.ts
│   │   ├── positions.ts
│   │   ├── holdings.ts
│   │   ├── orders.ts
│   │   ├── marketData.ts
│   │   └── historicalData.ts
│   └── utils/
│       ├── logger.ts          # Safe logger (redacts tokens)
│       ├── errors.ts          # Error types + MCP error formatter
│       ├── cache.ts           # In-memory cache (node-cache)
│       └── indicators.ts      # RSI-14, MACD(12,26,9)
├── .env.example
├── package.json
├── tsconfig.json
└── README.md
```

---

## Security Notes

- Access tokens are **never logged** — the logger redacts `Bearer ...` patterns automatically.
- All secrets come from environment variables — never hardcoded.
- Input is validated with **Zod** before any API call.
- Rate-limit errors (HTTP 429) surface as structured MCP errors with retry-after info.
