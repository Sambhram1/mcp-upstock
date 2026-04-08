import axios, { type AxiosInstance, type AxiosResponse, type InternalAxiosRequestConfig } from "axios";
import { getAccessToken } from "../auth/oauth.js";
import { logger } from "../utils/logger.js";
import { AuthError, RateLimitError } from "../utils/errors.js";

const BASE_URL = "https://api.upstox.com/v2";
const API_VERSION = "2.0";

// ─── Client factory ──────────────────────────────────────────────────────────

function createClient(): AxiosInstance {
  const client = axios.create({
    baseURL: BASE_URL,
    timeout: 15_000,
    headers: {
      "Api-Version": API_VERSION,
      Accept: "application/json",
    },
  });

  // Attach bearer token on every request
  client.interceptors.request.use((config: InternalAxiosRequestConfig) => {
    const token = getAccessToken();
    config.headers["Authorization"] = `Bearer ${token}`;
    logger.debug(`→ ${config.method?.toUpperCase()} ${config.url}`);
    return config;
  });

  // Response logging + error normalisation
  client.interceptors.response.use(
    (res: AxiosResponse) => {
      logger.debug(`← ${res.status} ${res.config.url}`);
      return res;
    },
    (err: unknown) => {
      if (!axios.isAxiosError(err)) throw err;
      const status = err.response?.status;
      logger.warn(`← ${status ?? "ERR"} ${err.config?.url ?? ""}`);

      if (status === 401) throw new AuthError("Access token invalid or expired.");
      if (status === 429) {
        const retryAfter = Number((err.response?.headers?.["retry-after"] as string | undefined) ?? 0);
        throw new RateLimitError(retryAfter || undefined);
      }
      throw err;
    }
  );

  return client;
}

export const upstox = createClient();

// ─── Typed response helpers ──────────────────────────────────────────────────

export interface UpstoxApiResponse<T> {
  status: string;
  data: T;
}

export async function apiGet<T>(path: string, params?: Record<string, string | number>): Promise<T> {
  const res = await upstox.get<UpstoxApiResponse<T>>(path, { params });
  return res.data.data;
}

export async function apiPost<T>(path: string, body: unknown): Promise<T> {
  const res = await upstox.post<UpstoxApiResponse<T>>(path, body, {
    headers: { "Content-Type": "application/json" },
  });
  return res.data.data;
}
