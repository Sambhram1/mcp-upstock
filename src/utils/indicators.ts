/**
 * Technical indicators — RSI and MACD computed from OHLC price arrays.
 */

export interface OhlcBar {
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  timestamp: string;
}

// ─── RSI ────────────────────────────────────────────────────────────────────

/**
 * Compute Relative Strength Index (RSI-14 by default).
 * Returns NaN for bars that don't have enough history.
 */
export function rsi(closes: number[], period = 14): number[] {
  const result: number[] = new Array(closes.length).fill(NaN);
  if (closes.length < period + 1) return result;

  let avgGain = 0;
  let avgLoss = 0;

  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff > 0) avgGain += diff;
    else avgLoss -= diff;
  }

  avgGain /= period;
  avgLoss /= period;

  const rs = avgLoss === 0 ? Infinity : avgGain / avgLoss;
  result[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + rs);

  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;

    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;

    const r = avgLoss === 0 ? Infinity : avgGain / avgLoss;
    result[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + r);
  }

  return result;
}

// ─── EMA helper ─────────────────────────────────────────────────────────────

function ema(data: number[], period: number): number[] {
  const k = 2 / (period + 1);
  const result: number[] = new Array(data.length).fill(NaN);
  let seed = data.slice(0, period).reduce((s, v) => s + v, 0) / period;
  result[period - 1] = seed;
  for (let i = period; i < data.length; i++) {
    seed = data[i] * k + seed * (1 - k);
    result[i] = seed;
  }
  return result;
}

// ─── MACD ────────────────────────────────────────────────────────────────────

export interface MacdResult {
  macd: number[];
  signal: number[];
  histogram: number[];
}

/**
 * Compute MACD (12, 26, 9 by default).
 */
export function macd(
  closes: number[],
  fastPeriod = 12,
  slowPeriod = 26,
  signalPeriod = 9
): MacdResult {
  const fast = ema(closes, fastPeriod);
  const slow = ema(closes, slowPeriod);

  const macdLine = closes.map((_, i) =>
    isNaN(fast[i]) || isNaN(slow[i]) ? NaN : fast[i] - slow[i]
  );

  const validMacd = macdLine.filter((v) => !isNaN(v));
  const signalRaw = ema(validMacd, signalPeriod);

  // Re-align signal to original indices
  const firstValid = macdLine.findIndex((v) => !isNaN(v));
  const signalLine: number[] = new Array(closes.length).fill(NaN);
  signalRaw.forEach((v, idx) => {
    signalLine[firstValid + idx] = v;
  });

  const histogram = closes.map((_, i) =>
    isNaN(macdLine[i]) || isNaN(signalLine[i]) ? NaN : macdLine[i] - signalLine[i]
  );

  return { macd: macdLine, signal: signalLine, histogram };
}

/**
 * Summarise indicator output for the last N bars.
 */
export function summariseIndicators(
  bars: OhlcBar[],
  tailSize = 10
): Record<string, unknown> {
  const closes = bars.map((b) => b.close);
  const rsiValues = rsi(closes);
  const macdValues = macd(closes);

  const tail = (arr: number[]) =>
    arr.slice(-tailSize).map((v) => (isNaN(v) ? null : +v.toFixed(4)));

  return {
    rsi: {
      period: 14,
      values: tail(rsiValues),
      latest: rsiValues.filter((v) => !isNaN(v)).at(-1)?.toFixed(2) ?? null,
    },
    macd: {
      fast: 12,
      slow: 26,
      signalPeriod: 9,
      macdLine: tail(macdValues.macd),
      signalLine: tail(macdValues.signal),
      histogram: tail(macdValues.histogram),
      latest: {
        macdLine: macdValues.macd.filter((v) => !isNaN(v)).at(-1)?.toFixed(4) ?? null,
        signalLine: macdValues.signal.filter((v) => !isNaN(v)).at(-1)?.toFixed(4) ?? null,
        histogram: macdValues.histogram.filter((v) => !isNaN(v)).at(-1)?.toFixed(4) ?? null,
      },
    },
  };
}
