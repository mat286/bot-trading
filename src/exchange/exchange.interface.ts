import type {
  Ticker,
  Balance,
  Position,
  OrderParams,
  OrderResult,
  Kline,
  KlineInterval,
  MarginMode,
} from './types.js';

/**
 * Abstract exchange interface.
 * Implemented by BingX adapter for production and MockExchange for backtesting.
 */
export interface IExchange {
  // ── Market Data ──────────────────────────────
  getPrice(symbol: string): Promise<number>;
  getTicker(symbol: string): Promise<Ticker>;
  getKlines(symbol: string, interval: KlineInterval, limit?: number, startTime?: number, endTime?: number): Promise<Kline[]>;

  // ── Account ──────────────────────────────────
  getBalance(): Promise<Balance>;
  getPositions(symbol?: string): Promise<Position[]>;

  // ── Trading ──────────────────────────────────
  placeOrder(params: OrderParams): Promise<OrderResult>;
  closePosition(symbol: string, positionSide: 'LONG' | 'SHORT'): Promise<OrderResult>;

  // ── Configuration ────────────────────────────
  setLeverage(symbol: string, leverage: number): Promise<void>;
  setMarginMode(symbol: string, mode: MarginMode): Promise<void>;
  addMargin(symbol: string, amount: number, positionSide: 'LONG' | 'SHORT'): Promise<void>;
}
