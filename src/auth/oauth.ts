import axios from "axios";
import { logger } from "../utils/logger.js";
import { AuthError } from "../utils/errors.js";

const UPSTOX_AUTH_URL = "https://api.upstox.com/v2/login/authorization/dialog";
const UPSTOX_TOKEN_URL = "https://api.upstox.com/v2/login/authorization/token";

interface TokenStore {
  accessToken: string | null;
  expiresAt: number | null; // Unix ms
}

const store: TokenStore = {
  accessToken: process.env.UPSTOX_ACCESS_TOKEN ?? null,
  expiresAt: null, // Upstox tokens are valid until midnight IST — no explicit expiry returned
};

// ─── Public API ──────────────────────────────────────────────────────────────

/**
 * Return a valid access token or throw AuthError.
 * Call setAccessToken() if you exchange a code manually.
 */
export function getAccessToken(): string {
  if (!store.accessToken) {
    throw new AuthError(
      "No access token available. Run `npm run auth` to authenticate via Upstox OAuth."
    );
  }
  return store.accessToken;
}

export function setAccessToken(token: string): void {
  store.accessToken = token;
  // Upstox tokens expire at midnight IST — approximate 24 h
  store.expiresAt = Date.now() + 24 * 60 * 60 * 1000;
  logger.info("Access token updated.");
}

export function isTokenExpired(): boolean {
  if (!store.expiresAt) return false; // unknown, assume valid
  return Date.now() > store.expiresAt;
}

// ─── OAuth helpers ────────────────────────────────────────────────────────────

export function buildAuthorizationUrl(state: string): string {
  const params = new URLSearchParams({
    response_type: "code",
    client_id: process.env.UPSTOX_CLIENT_ID ?? "",
    redirect_uri: process.env.REDIRECT_URI ?? "",
    state,
  });
  return `${UPSTOX_AUTH_URL}?${params.toString()}`;
}

export async function exchangeCodeForToken(code: string): Promise<string> {
  const clientId = process.env.UPSTOX_CLIENT_ID;
  const clientSecret = process.env.UPSTOX_CLIENT_SECRET;
  const redirectUri = process.env.REDIRECT_URI;

  if (!clientId || !clientSecret || !redirectUri) {
    throw new AuthError(
      "Missing UPSTOX_CLIENT_ID, UPSTOX_CLIENT_SECRET, or REDIRECT_URI in environment."
    );
  }

  const params = new URLSearchParams({
    code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: redirectUri,
    grant_type: "authorization_code",
  });

  try {
    const response = await axios.post<{ access_token: string }>(
      UPSTOX_TOKEN_URL,
      params.toString(),
      {
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
      }
    );

    const token = response.data.access_token;
    setAccessToken(token);
    return token;
  } catch (err) {
    logger.error("Token exchange failed", err);
    throw new AuthError("Failed to exchange authorization code for token.");
  }
}
