import type { IExchange } from './exchange.interface.js';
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
import { BingxHttpClient } from './bingx/client.js';
import { BingxMarket } from './bingx/market.js';
import { BingxAccount } from './bingx/account.js';
import { BingxTrading } from './bingx/trading.js';
import { BingxWebSocket, type PriceUpdate } from './bingx/websocket.js';
import type { ExchangeConfig } from '../config/exchange.config.js';
import { createLogger } from '../utils/logger.js';

const logger = createLogger('bingx-adapter');

export class BingxAdapter implements IExchange {
  private readonly market: BingxMarket;
  private readonly account: BingxAccount;
  private readonly trading: BingxTrading;
  private readonly ws: BingxWebSocket;
  private latestPrices: Map<string, number> = new Map();

  constructor(config: ExchangeConfig) {
    const httpClient = new BingxHttpClient(config);
    this.market = new BingxMarket(httpClient);
    this.account = new BingxAccount(httpClient);
    this.trading = new BingxTrading(httpClient);
    this.ws = new BingxWebSocket(config.wsUrl);

    this.ws.on('price', (update: PriceUpdate) => {
      this.latestPrices.set(update.symbol, update.price);
    });
  }

  // ── Lifecycle ────────────────────────────────

  connectWebSocket(symbol: string): void {
    this.ws.connect();
    this.ws.subscribeTicker(symbol);
    logger.info({ symbol }, 'WebSocket connected and subscribed');
  }

  disconnectWebSocket(): void {
    this.ws.close();
  }

  onWebSocketDisconnected(cb: () => void): void {
    this.ws.on('disconnected', cb);
  }

  // ── Market Data ──────────────────────────────

  async getPrice(symbol: string): Promise<number> {
    // Try cached WS price first, fallback to REST
    const cached = this.latestPrices.get(symbol);
    if (cached !== undefined) return cached;
    return this.market.getPrice(symbol);
  }

  async getTicker(symbol: string): Promise<Ticker> {
    return this.market.getTicker(symbol);
  }

  async getKlines(
    symbol: string,
    interval: KlineInterval,
    limit?: number,
    startTime?: number,
    endTime?: number,
  ): Promise<Kline[]> {
    return this.market.getKlines(symbol, interval, limit, startTime, endTime);
  }

  // ── Account ──────────────────────────────────

  async getBalance(): Promise<Balance> {
    return this.account.getBalance();
  }

  async getPositions(symbol?: string): Promise<Position[]> {
    return this.account.getPositions(symbol);
  }

  // ── Trading ──────────────────────────────────

  async placeOrder(params: OrderParams): Promise<OrderResult> {
    return this.trading.placeOrder(params);
  }

  async closePosition(symbol: string, positionSide: 'LONG' | 'SHORT'): Promise<OrderResult> {
    return this.trading.closePosition(symbol, positionSide);
  }

  // ── Configuration ────────────────────────────

  async setLeverage(symbol: string, leverage: number): Promise<void> {
    return this.trading.setLeverage(symbol, leverage);
  }

  async setMarginMode(symbol: string, mode: MarginMode): Promise<void> {
    return this.trading.setMarginMode(symbol, mode);
  }

  async addMargin(symbol: string, amount: number, positionSide: 'LONG' | 'SHORT'): Promise<void> {
    return this.trading.addMargin(symbol, amount, positionSide);
  }
}
