import {
  BINANCE_API_BASE,
  MAX_KLINES_PER_REQUEST,
  MAX_CANDLES_RETURNED,
} from "../constants.js";
import type { Binance24hrTicker, BinanceKline, Candle } from "../types.js";

export class BinanceApiError extends Error {
  constructor(
    message: string,
    public readonly status?: number,
    public readonly binanceCode?: number
  ) {
    super(message);
    this.name = "BinanceApiError";
  }
}

async function binanceGet<T>(
  path: string,
  params: Record<string, string | number>
): Promise<T> {
  const url = new URL(`${BINANCE_API_BASE}${path}`);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, String(value));
  }

  let response: Response;
  try {
    response = await fetch(url.toString(), {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(10_000),
    });
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    throw new BinanceApiError(
      `Network error reaching Binance API: ${reason}. Check connectivity and try again.`
    );
  }

  if (!response.ok) {
    let binanceCode: number | undefined;
    let binanceMsg = "";
    try {
      const body = (await response.json()) as { code?: number; msg?: string };
      binanceCode = body.code;
      binanceMsg = body.msg ?? "";
    } catch {
      // response body wasn't JSON — fall through with generic message
    }

    if (response.status === 429 || response.status === 418) {
      throw new BinanceApiError(
        "Rate limit exceeded on Binance public API. Wait a moment before retrying, or reduce request frequency.",
        response.status,
        binanceCode
      );
    }

    throw new BinanceApiError(
      `Binance API error (HTTP ${response.status}): ${binanceMsg || response.statusText}`,
      response.status,
      binanceCode
    );
  }

  return (await response.json()) as T;
}

/** Fetch current 24hr ticker stats for a symbol (e.g. "BTCUSDT"). */
export async function fetchCurrentPrice(
  symbol: string
): Promise<Binance24hrTicker> {
  return binanceGet<Binance24hrTicker>("/ticker/24hr", { symbol });
}

function klineToCandle(k: BinanceKline): Candle {
  return {
    open_time: new Date(k[0]).toISOString(),
    open: parseFloat(k[1]),
    high: parseFloat(k[2]),
    low: parseFloat(k[3]),
    close: parseFloat(k[4]),
    volume: parseFloat(k[5]),
    close_time: new Date(k[6]).toISOString(),
    quote_volume: parseFloat(k[7]),
    trade_count: k[8],
  };
}

/**
 * Fetch historical klines (candles) between startMs and endMs, paginating
 * transparently past Binance's 1000-candle-per-request cap. Stops early
 * and marks `truncated: true` if MAX_CANDLES_RETURNED would be exceeded,
 * so a single tool call can never return an unbounded response.
 */
export async function fetchHistoricalKlines(
  symbol: string,
  interval: string,
  startMs: number,
  endMs: number
): Promise<{ candles: Candle[]; truncated: boolean }> {
  const allCandles: Candle[] = [];
  let cursor = startMs;
  let truncated = false;

  while (cursor < endMs) {
    if (allCandles.length >= MAX_CANDLES_RETURNED) {
      truncated = true;
      break;
    }

    const remaining = MAX_CANDLES_RETURNED - allCandles.length;
    const limit = Math.min(MAX_KLINES_PER_REQUEST, remaining);

    const batch = await binanceGet<BinanceKline[]>("/klines", {
      symbol,
      interval,
      startTime: cursor,
      endTime: endMs,
      limit,
    });

    if (batch.length === 0) break;

    allCandles.push(...batch.map(klineToCandle));

    const lastOpenTime = batch[batch.length - 1][0];
    // Advance cursor past the last candle's open time to avoid re-fetching it.
    const nextCursor = lastOpenTime + 1;
    if (nextCursor <= cursor) break; // safety: prevent infinite loop
    cursor = nextCursor;

    if (batch.length < limit) break; // fewer than requested = reached the end
  }

  return { candles: allCandles, truncated };
}
