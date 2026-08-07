// Binance public REST API — no key required for market data endpoints.
export const BINANCE_API_BASE = "https://api.binance.com/api/v3";

// Binance caps klines at 1000 candles per request. We paginate above this.
export const MAX_KLINES_PER_REQUEST = 1000;

// Guardrail so a single tool call can't return an unbounded blob to the model.
export const MAX_CANDLES_RETURNED = 2000;

// Default trading pair. BTC-focused per project scope, but symbol is a
// parameter so the server generalizes to other pairs without code changes.
export const DEFAULT_SYMBOL = "BTCUSDT";

export const SUPPORTED_INTERVALS = [
  "1d",
  "1w",
  "4h",
  "1h",
] as const;

export type SupportedInterval = (typeof SUPPORTED_INTERVALS)[number];

// Binance BTCUSDT trading pair went live 2017-08-17. Requests for data
// before this will simply return an empty/short series — surfaced to the
// caller as a note rather than silently failing.
export const EARLIEST_BTCUSDT_DATE = "2017-08-17";
