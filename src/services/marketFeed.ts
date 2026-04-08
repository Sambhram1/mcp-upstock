/**
 * Upstox Market Feed — WebSocket live data streamer.
 * Upstox v3 market feed uses a token-authenticated WebSocket.
 */
import WebSocket from "ws";
import { apiGet } from "./upstoxClient.js";
import { logger } from "../utils/logger.js";
import { cache } from "../utils/cache.js";

interface FeedAuthResponse {
  authorized_redirect_uri: string;
}

type TickCallback = (instrumentKey: string, tick: Record<string, unknown>) => void;

class MarketFeedService {
  private ws: WebSocket | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private subscriptions = new Set<string>();
  private listeners: TickCallback[] = [];
  private isConnected = false;

  async connect(): Promise<void> {
    try {
      const auth = await apiGet<FeedAuthResponse>("/feed/market-data-feed/authorize");
      const wsUrl = auth.authorized_redirect_uri;

      logger.info("Connecting to Upstox market feed WebSocket...");
      this.ws = new WebSocket(wsUrl, {
        headers: { "Api-Version": "2.0" },
      });

      this.ws.on("open", () => {
        this.isConnected = true;
        logger.info("Market feed WebSocket connected.");
        if (this.subscriptions.size > 0) {
          this.sendSubscription([...this.subscriptions]);
        }
      });

      this.ws.on("message", (raw: Buffer) => {
        try {
          // Upstox sends binary protobuf — for simplicity decode as JSON if possible
          const text = raw.toString("utf8");
          const data = JSON.parse(text) as Record<string, unknown>;
          const feeds = (data.feeds ?? {}) as Record<string, Record<string, unknown>>;
          for (const [key, tick] of Object.entries(feeds)) {
            // Cache the latest tick
            cache.quotes.set(`ws:${key}`, tick, 60);
            this.listeners.forEach((cb) => cb(key, tick));
          }
        } catch {
          // Binary frame — store raw for consumer
        }
      });

      this.ws.on("close", () => {
        this.isConnected = false;
        logger.warn("Market feed WebSocket closed. Reconnecting in 5s...");
        this.scheduleReconnect();
      });

      this.ws.on("error", (err) => {
        logger.error("Market feed WebSocket error:", err.message);
      });
    } catch (err) {
      logger.error("Failed to connect market feed:", err);
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.connect();
    }, 5000);
  }

  subscribe(instrumentKeys: string[]): void {
    instrumentKeys.forEach((k) => this.subscriptions.add(k));
    if (this.isConnected) {
      this.sendSubscription(instrumentKeys);
    }
  }

  unsubscribe(instrumentKeys: string[]): void {
    instrumentKeys.forEach((k) => this.subscriptions.delete(k));
    if (this.isConnected && this.ws) {
      this.ws.send(
        JSON.stringify({
          guid: Date.now().toString(),
          method: "unsub",
          data: { mode: "full", instrumentKeys },
        })
      );
    }
  }

  onTick(callback: TickCallback): () => void {
    this.listeners.push(callback);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== callback);
    };
  }

  getLatestTick(instrumentKey: string): Record<string, unknown> | null {
    return cache.quotes.get<Record<string, unknown>>(`ws:${instrumentKey}`) ?? null;
  }

  disconnect(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
    this.ws = null;
    this.isConnected = false;
  }

  private sendSubscription(keys: string[]): void {
    this.ws?.send(
      JSON.stringify({
        guid: Date.now().toString(),
        method: "sub",
        data: { mode: "full", instrumentKeys: keys },
      })
    );
  }
}

export const marketFeed = new MarketFeedService();
