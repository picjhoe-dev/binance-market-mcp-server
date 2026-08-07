import { z } from "zod";
import { DEFAULT_SYMBOL, SUPPORTED_INTERVALS } from "../constants.js";

export const GetCurrentPriceInputSchema = z
  .object({
    symbol: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9]{5,20}$/, "Symbol must be a Binance trading pair like BTCUSDT")
      .default(DEFAULT_SYMBOL)
      .describe(
        `Trading pair symbol in Binance format, e.g. "BTCUSDT", "ETHUSDT". Defaults to "${DEFAULT_SYMBOL}".`
      ),
  })
  .strict();

export type GetCurrentPriceInput = z.infer<typeof GetCurrentPriceInputSchema>;

// Note: kept as a plain ZodObject (no .refine()) so `.shape` stays available
// for registerTool's inputSchema, which requires a ZodRawShape rather than a
// ZodEffects. Cross-field validation (start_date < end_date) is done in the
// tool handler instead — see src/tools/market.ts.
export const GetHistoricalOhlcInputSchema = z
  .object({
    symbol: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9]{5,20}$/, "Symbol must be a Binance trading pair like BTCUSDT")
      .default(DEFAULT_SYMBOL)
      .describe(
        `Trading pair symbol in Binance format, e.g. "BTCUSDT". Defaults to "${DEFAULT_SYMBOL}".`
      ),
    interval: z
      .enum(SUPPORTED_INTERVALS)
      .default("1d")
      .describe(
        `Candle interval. One of: ${SUPPORTED_INTERVALS.join(", ")}. Defaults to "1d" (daily), which is what most momentum/volatility backtesting needs.`
      ),
    start_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format")
      .describe(
        'Start date (inclusive), format YYYY-MM-DD, e.g. "2020-01-01". Binance BTCUSDT history begins 2017-08-17; earlier dates return no data.'
      ),
    end_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format")
      .describe(
        'End date (inclusive), format YYYY-MM-DD, e.g. "2024-12-31".'
      ),
  })
  .strict();

export type GetHistoricalOhlcInput = z.infer<typeof GetHistoricalOhlcInputSchema>;
