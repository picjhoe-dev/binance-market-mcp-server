export interface Candle {
  open_time: string; // ISO 8601
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  close_time: string; // ISO 8601
  quote_volume: number;
  trade_count: number;
}

export interface CurrentPriceResult {
  symbol: string;
  price: number;
  price_change_24h: number;
  price_change_percent_24h: number;
  high_24h: number;
  low_24h: number;
  volume_24h_base: number;
  volume_24h_quote: number;
  as_of: string; // ISO 8601
}

export interface HistoricalOhlcResult {
  symbol: string;
  interval: string;
  requested_start: string;
  requested_end: string;
  candle_count: number;
  truncated: boolean;
  note?: string;
  candles: Candle[];
}

// Raw Binance kline tuple shape, per Binance API docs:
// [ openTime, open, high, low, close, volume, closeTime, quoteAssetVolume,
//   numberOfTrades, takerBuyBaseVol, takerBuyQuoteVol, ignore ]
export type BinanceKline = [
  number,
  string,
  string,
  string,
  string,
  string,
  number,
  string,
  number,
  string,
  string,
  string
];

export interface Binance24hrTicker {
  symbol: string;
  lastPrice: string;
  priceChange: string;
  priceChangePercent: string;
  highPrice: string;
  lowPrice: string;
  volume: string;
  quoteVolume: string;
  closeTime: number;
}
