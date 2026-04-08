/**
 * Standalone OAuth flow launcher.
 * Run: npm run auth
 * Opens the Upstox login URL, waits for the callback, and prints the access token.
 */
import "dotenv/config";
import http from "http";
import { URL } from "url";
import { buildAuthorizationUrl, exchangeCodeForToken } from "./oauth.js";
import { logger } from "../utils/logger.js";

const PORT = Number(process.env.PORT ?? 3001);
const STATE = Math.random().toString(36).slice(2);

const server = http.createServer(async (req, res) => {
  if (!req.url?.startsWith("/auth/callback")) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }

  const url = new URL(req.url, `http://localhost:${PORT}`);
  const code = url.searchParams.get("code");
  const returnedState = url.searchParams.get("state");

  if (returnedState !== STATE) {
    res.writeHead(400);
    res.end("Invalid state. Possible CSRF attack.");
    server.close();
    return;
  }

  if (!code) {
    res.writeHead(400);
    res.end("Missing authorization code.");
    server.close();
    return;
  }

  try {
    const token = await exchangeCodeForToken(code);
    res.writeHead(200, { "Content-Type": "text/html" });
    res.end(`
      <html><body style="font-family:monospace;padding:2em">
        <h2>Authentication successful!</h2>
        <p>Add this to your <code>.env</code> file:</p>
        <pre>UPSTOX_ACCESS_TOKEN=${token}</pre>
        <p>You can close this tab.</p>
      </body></html>
    `);
    logger.info("\n\n  ✅  Authentication successful!");
    logger.info(`\n  Set in .env:\n  UPSTOX_ACCESS_TOKEN=${token}\n`);
  } catch {
    res.writeHead(500);
    res.end("Token exchange failed. Check logs.");
  } finally {
    server.close();
    process.exit(0);
  }
});

server.listen(PORT, () => {
  const authUrl = buildAuthorizationUrl(STATE);
  logger.info(`OAuth callback server listening on port ${PORT}`);
  logger.info(`\n  Open this URL in your browser to authenticate:\n\n  ${authUrl}\n`);

  // Try to open the browser automatically
  const open = { darwin: "open", win32: "start", linux: "xdg-open" }[process.platform as string];
  if (open) {
    import("child_process").then(({ exec }) => exec(`${open} "${authUrl}"`)).catch(() => {});
  }
});
