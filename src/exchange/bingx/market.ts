import type { BingxHttpClient } from './client.js';
import type { Ticker, Kline, KlineInterval } from '../types.js';

export class BingxMarket {
  constructor(private readonly client: BingxHttpClient) {}

  async getPrice(symbol: string): Promise<number> {
    const data = await this.client.publicGet<{ symbol: string; price: string }>(
      '/openApi/swap/v2/quote/ticker',
      { symbol },
    );
    return parseFloat(data.price);
  }

  async getTicker(symbol: string): Promise<Ticker> {
    const data = await this.client.publicGet<{
      symbol: string;
      lastPrice: string;
      bidPrice: string;
      askPrice: string;
      volume: string;
      priceChangePercent: string;
      time: number;
    }>('/openApi/swap/v2/quote/ticker', { symbol });

    return {
      symbol: data.symbol,
      lastPrice: parseFloat(data.lastPrice),
      bidPrice: parseFloat(data.bidPrice),
      askPrice: parseFloat(data.askPrice),
      volume24h: parseFloat(data.volume),
      priceChangePercent24h: parseFloat(data.priceChangePercent),
      timestamp: data.time,
    };
  }

  async getKlines(
    symbol: string,
    interval: KlineInterval,
    limit: number = 500,
    startTime?: number,
    endTime?: number,
  ): Promise<Kline[]> {
    const params: Record<string, string | number> = {
      symbol,
      interval,
      limit,
    };
    if (startTime) params.startTime = startTime;
    if (endTime) params.endTime = endTime;

    const data = await this.client.publicGet<
      Array<{
        open: string;
        high: string;
        low: string;
        close: string;
        volume: string;
        time: number;
      }>
    >('/openApi/swap/v2/quote/klines', params);

    return data.map((k) => ({
      openTime: k.time,
      open: parseFloat(k.open),
      high: parseFloat(k.high),
      low: parseFloat(k.low),
      close: parseFloat(k.close),
      volume: parseFloat(k.volume),
      closeTime: k.time,
    }));
  }
}
