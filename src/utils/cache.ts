import NodeCache from "node-cache";

/**
 * Namespaced in-memory cache with configurable TTLs.
 */

const quotesCache = new NodeCache({
  stdTTL: Number(process.env.CACHE_TTL_QUOTES ?? 5),
  checkperiod: 10,
});

const holdingsCache = new NodeCache({
  stdTTL: Number(process.env.CACHE_TTL_HOLDINGS ?? 30),
  checkperiod: 60,
});

const positionsCache = new NodeCache({
  stdTTL: Number(process.env.CACHE_TTL_POSITIONS ?? 10),
  checkperiod: 30,
});

const generalCache = new NodeCache({ stdTTL: 60, checkperiod: 120 });

export const cache = {
  quotes: quotesCache,
  holdings: holdingsCache,
  positions: positionsCache,
  general: generalCache,
};

/**
 * Wrap an async function with cache-aside logic.
 */
export async function withCache<T>(
  store: NodeCache,
  key: string,
  fn: () => Promise<T>
): Promise<T> {
  const cached = store.get<T>(key);
  if (cached !== undefined) return cached;
  const value = await fn();
  store.set(key, value);
  return value;
}
