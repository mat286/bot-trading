import type { IExchange } from '../exchange/exchange.interface.js';
import type {
  Ticker, Balance, Position, OrderParams, OrderResult, Kline, KlineInterval, MarginMode,
} from '../exchange/types.js';

interface MockPosition {
  symbol: string;
  side: 'SHORT';
  size: number;
  entryPrice: number;
  margin: number;
  leverage: number;
}

/**
 * Simulated exchange for backtesting.
 * Implements IExchange with in-memory state.
 */
export class MockExchange implements IExchange {
  private currentPrice: number = 0;
  private balance: number;
  private position: MockPosition | null = null;
  private leverage: number = 5;
  private marginMode: MarginMode = 'ISOLATED';
  private fills: OrderResult[] = [];
  private readonly feeRate: number;
  private orderIdCounter: number = 0;
  private klines: Kline[] = [];

  constructor(initialBalance: number, feeRate: number = 0.0004) {
    this.balance = initialBalance;
    this.feeRate = feeRate;
  }

  // ── Price feed ─────────────────────────────

  setCurrentPrice(price: number): void {
    this.currentPrice = price;
  }

  setKlines(klines: Kline[]): void {
    this.klines = klines;
  }

  // ── IExchange Implementation ───────────────

  async getPrice(): Promise<number> {
    return this.currentPrice;
  }

  async getTicker(symbol: string): Promise<Ticker> {
    return {
      symbol,
      lastPrice: this.currentPrice,
      bidPrice: this.currentPrice * 0.9999,
      askPrice: this.currentPrice * 1.0001,
      volume24h: 0,
      priceChangePercent24h: 0,
      timestamp: Date.now(),
    };
  }

  async getKlines(
    _symbol: string,
    _interval: KlineInterval,
    limit?: number,
    startTime?: number,
    endTime?: number,
  ): Promise<Kline[]> {
    let filtered = this.klines;
    if (startTime) filtered = filtered.filter((k) => k.openTime >= startTime);
    if (endTime) filtered = filtered.filter((k) => k.openTime <= endTime);
    if (limit) filtered = filtered.slice(0, limit);
    return filtered;
  }

  async getBalance(): Promise<Balance> {
    const unrealizedPnl = this.getUnrealizedPnl();
    return {
      asset: 'USDT',
      available: this.balance,
      frozen: this.position ? this.position.margin : 0,
      total: this.balance + (this.position?.margin ?? 0),
      unrealizedPnl,
    };
  }

  async getPositions(symbol?: string): Promise<Position[]> {
    if (!this.position) return [];

    const unrealizedPnl = this.getUnrealizedPnl();
    const liqPrice = this.estimateLiqPrice();

    return [{
      symbol: this.position.symbol,
      side: this.position.side,
      size: this.position.size,
      entryPrice: this.position.entryPrice,
      markPrice: this.currentPrice,
      unrealizedPnl,
      leverage: this.position.leverage,
      marginMode: this.marginMode,
      liquidationPrice: liqPrice,
      margin: this.position.margin,
    }];
  }

  async placeOrder(params: OrderParams): Promise<OrderResult> {
    const orderId = `mock-${++this.orderIdCounter}`;
    const price = this.currentPrice;
    const fee = params.quantity * price * this.feeRate;

    if (params.side === 'SELL' && params.positionSide === 'SHORT') {
      // Opening or adding to SHORT
      const notionalValue = params.quantity * price;
      const requiredMargin = notionalValue / this.leverage;

      if (requiredMargin > this.balance) {
        throw new Error(`Insufficient balance: need ${requiredMargin}, have ${this.balance}`);
      }

      if (this.position) {
        // Add to existing position: recalculate average entry
        const totalSize = this.position.size + params.quantity;
        const totalNotional = this.position.entryPrice * this.position.size + price * params.quantity;
        this.position.entryPrice = totalNotional / totalSize;
        this.position.size = totalSize;
        this.position.margin += requiredMargin;
      } else {
        this.position = {
          symbol: params.symbol,
          side: 'SHORT',
          size: params.quantity,
          entryPrice: price,
          margin: requiredMargin,
          leverage: this.leverage,
        };
      }

      this.balance -= requiredMargin + fee;
    }

    const result: OrderResult = {
      orderId,
      symbol: params.symbol,
      side: params.side,
      positionSide: params.positionSide,
      type: params.type,
      status: 'FILLED',
      quantity: params.quantity,
      executedQuantity: params.quantity,
      price,
      averagePrice: price,
      fee,
      timestamp: Date.now(),
    };

    this.fills.push(result);
    return result;
  }

  async closePosition(symbol: string): Promise<OrderResult> {
    if (!this.position) {
      throw new Error('No position to close');
    }

    const pnl = this.getUnrealizedPnl();
    const fee = this.position.size * this.currentPrice * this.feeRate;

    // Return margin + PnL - fee to balance
    this.balance += this.position.margin + pnl - fee;

    const result: OrderResult = {
      orderId: `mock-close-${++this.orderIdCounter}`,
      symbol,
      side: 'BUY',
      positionSide: 'SHORT',
      type: 'MARKET',
      status: 'FILLED',
      quantity: this.position.size,
      executedQuantity: this.position.size,
      price: this.currentPrice,
      averagePrice: this.currentPrice,
      fee,
      timestamp: Date.now(),
    };

    this.position = null;
    this.fills.push(result);
    return result;
  }

  async setLeverage(_symbol: string, leverage: number): Promise<void> {
    this.leverage = leverage;
  }

  async setMarginMode(_symbol: string, mode: MarginMode): Promise<void> {
    this.marginMode = mode;
  }

  async addMargin(_symbol: string, amount: number): Promise<void> {
    if (!this.position) return;
    if (amount > this.balance) throw new Error('Insufficient balance for margin');
    this.position.margin += amount;
    this.balance -= amount;
  }

  // ── Simulation helpers ─────────────────────

  getUnrealizedPnl(): number {
    if (!this.position) return 0;
    // SHORT PnL = (entry - current) * size
    return (this.position.entryPrice - this.currentPrice) * this.position.size;
  }

  isLiquidated(): boolean {
    if (!this.position) return false;
    const liqPrice = this.estimateLiqPrice();
    return this.currentPrice >= liqPrice;
  }

  private estimateLiqPrice(): number {
    if (!this.position) return Infinity;
    // Simplified: entry * (1 + margin / (size * entry))
    return this.position.entryPrice * (1 + this.position.margin / (this.position.size * this.position.entryPrice));
  }

  getFills(): OrderResult[] {
    return [...this.fills];
  }

  getCurrentBalance(): number {
    return this.balance;
  }

  getTotalEquity(): number {
    return this.balance + (this.position?.margin ?? 0) + this.getUnrealizedPnl();
  }
}
