import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  fetchCurrentPrice,
  fetchHistoricalKlines,
  BinanceApiError,
} from "../services/binance-client.js";
import {
  GetCurrentPriceInputSchema,
  GetHistoricalOhlcInputSchema,
  type GetCurrentPriceInput,
  type GetHistoricalOhlcInput,
} from "../schemas/market.js";
import { EARLIEST_BTCUSDT_DATE, MAX_CANDLES_RETURNED } from "../constants.js";
import type { CurrentPriceResult, HistoricalOhlcResult } from "../types.js";

function errorContent(message: string) {
  return {
    content: [{ type: "text" as const, text: `Error: ${message}` }],
    isError: true,
  };
}

export function registerMarketTools(server: McpServer): void {
  server.registerTool(
    "binance_get_current_price",
    {
      title: "Get Current Crypto Price",
      description: `Get the current price and 24-hour trading stats for a crypto trading pair from Binance.

This tool fetches a live snapshot: last traded price, 24h price change (absolute and %), 24h high/low, and 24h volume. It does NOT return historical data — use binance_get_historical_ohlc for that.

Args:
  - symbol (string, optional): Trading pair, e.g. "BTCUSDT". Defaults to "BTCUSDT".

Returns:
  {
    "symbol": string,
    "price": number,                    // last traded price
    "price_change_24h": number,         // absolute change over 24h
    "price_change_percent_24h": number, // % change over 24h
    "high_24h": number,
    "low_24h": number,
    "volume_24h_base": number,          // volume in base asset (e.g. BTC)
    "volume_24h_quote": number,         // volume in quote asset (e.g. USDT)
    "as_of": string                     // ISO 8601 timestamp of this snapshot
  }

Examples:
  - Use when: "what's the current BTC price" -> symbol="BTCUSDT" (or omit, it's the default)
  - Use when: "check ETH price" -> symbol="ETHUSDT"
  - Don't use when: you need price history over time (use binance_get_historical_ohlc)

Error Handling:
  - Returns "Error: ..." text if the symbol is invalid or Binance is rate-limiting.`,
      inputSchema: GetCurrentPriceInputSchema.shape,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: false, // price changes between calls
        openWorldHint: true,
      },
    },
    async (params: GetCurrentPriceInput) => {
      try {
        const ticker = await fetchCurrentPrice(params.symbol);

        const output: CurrentPriceResult = {
          symbol: ticker.symbol,
          price: parseFloat(ticker.lastPrice),
          price_change_24h: parseFloat(ticker.priceChange),
          price_change_percent_24h: parseFloat(ticker.priceChangePercent),
          high_24h: parseFloat(ticker.highPrice),
          low_24h: parseFloat(ticker.lowPrice),
          volume_24h_base: parseFloat(ticker.volume),
          volume_24h_quote: parseFloat(ticker.quoteVolume),
          as_of: new Date(ticker.closeTime).toISOString(),
        };

        return {
          content: [{ type: "text" as const, text: JSON.stringify(output, null, 2) }],
          structuredContent: output as unknown as Record<string, unknown>,
        };
      } catch (err) {
        if (err instanceof BinanceApiError) {
          return errorContent(
            `${err.message}${
              err.status === 400
                ? ` Check that "${params.symbol}" is a valid Binance trading pair.`
                : ""
            }`
          );
        }
        return errorContent(err instanceof Error ? err.message : String(err));
      }
    }
  );

  server.registerTool(
    "binance_get_historical_ohlc",
    {
      title: "Get Historical OHLC Candles",
      description: `Get historical OHLC (open/high/low/close) candles for a crypto trading pair from Binance, for a given date range and interval.

Use this to build price series for indicator calculation (momentum, moving averages, volatility models like EGARCH) or backtesting. Automatically paginates past Binance's 1000-candle-per-request limit. Caps total candles returned at ${MAX_CANDLES_RETURNED} per call — if your range would exceed that, the response is truncated and "truncated": true is set; split the request into smaller date ranges if you hit this.

Args:
  - symbol (string, optional): Trading pair, e.g. "BTCUSDT". Defaults to "BTCUSDT".
  - interval (string, optional): Candle size — "1h", "4h", "1d", or "1w". Defaults to "1d".
  - start_date (string, required): Start date, format YYYY-MM-DD. BTCUSDT data begins ${EARLIEST_BTCUSDT_DATE}.
  - end_date (string, required): End date, format YYYY-MM-DD.

Returns:
  {
    "symbol": string,
    "interval": string,
    "requested_start": string,
    "requested_end": string,
    "candle_count": number,
    "truncated": boolean,          // true if more candles existed than were returned
    "note": string (optional),     // present if truncated or range predates available data
    "candles": [
      {
        "open_time": string,       // ISO 8601
        "open": number,
        "high": number,
        "low": number,
        "close": number,
        "volume": number,
        "close_time": string,      // ISO 8601
        "quote_volume": number,
        "trade_count": number
      }
    ]
  }

Examples:
  - Use when: "get me 5 years of daily BTC prices" -> symbol="BTCUSDT", interval="1d", start_date="2020-01-01", end_date="2025-01-01"
  - Use when: "weekly BTC candles for the last 2 years" -> interval="1w" with an appropriate date range
  - Don't use when: you just need the current price (use binance_get_current_price)

Error Handling:
  - Returns "Error: ..." text if dates are malformed, start is after end, or Binance is rate-limiting.
  - If start_date predates ${EARLIEST_BTCUSDT_DATE}, the response will include a "note" explaining the series starts later than requested.`,
      inputSchema: GetHistoricalOhlcInputSchema.shape,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async (params: GetHistoricalOhlcInput) => {
      try {
        const startMs = new Date(`${params.start_date}T00:00:00Z`).getTime();
        const endMs = new Date(`${params.end_date}T23:59:59Z`).getTime();

        if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
          return errorContent(
            `Could not parse start_date/end_date. Use YYYY-MM-DD format (got start_date="${params.start_date}", end_date="${params.end_date}").`
          );
        }
        if (startMs >= endMs) {
          return errorContent(
            `start_date (${params.start_date}) must be before end_date (${params.end_date}).`
          );
        }

        const { candles, truncated } = await fetchHistoricalKlines(
          params.symbol,
          params.interval,
          startMs,
          endMs
        );

        let note: string | undefined;
        if (truncated) {
          note = `Response truncated at ${MAX_CANDLES_RETURNED} candles. Narrow the date range or request a coarser interval to get the rest.`;
        } else if (
          candles.length > 0 &&
          new Date(candles[0].open_time).getTime() > startMs + 24 * 60 * 60 * 1000
        ) {
          note = `Data for "${params.symbol}" starts later than requested start_date (earliest available candle: ${candles[0].open_time}).`;
        } else if (candles.length === 0) {
          note = `No candles returned. Check that "${params.symbol}" is valid and the date range is after ${EARLIEST_BTCUSDT_DATE} (for BTCUSDT).`;
        }

        const output: HistoricalOhlcResult = {
          symbol: params.symbol,
          interval: params.interval,
          requested_start: params.start_date,
          requested_end: params.end_date,
          candle_count: candles.length,
          truncated,
          ...(note ? { note } : {}),
          candles,
        };

        return {
          content: [{ type: "text" as const, text: JSON.stringify(output, null, 2) }],
          structuredContent: output as unknown as Record<string, unknown>,
        };
      } catch (err) {
        if (err instanceof BinanceApiError) {
          return errorContent(
            `${err.message}${
              err.status === 400
                ? ` Check that "${params.symbol}" is a valid Binance trading pair and the date range is sane.`
                : ""
            }`
          );
        }
        return errorContent(err instanceof Error ? err.message : String(err));
      }
    }
  );
}
