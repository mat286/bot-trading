import type { BingxHttpClient } from './client.js';
import type { Balance, Position, PositionSide, MarginMode } from '../types.js';

export class BingxAccount {
  constructor(private readonly client: BingxHttpClient) {}

  async getBalance(): Promise<Balance> {
    const data = await this.client.get<{
      balance: Array<{
        asset: string;
        balance: string;
        availableMargin: string;
        frozenMargin: string;
        unrealizedProfit: string;
      }>;
    }>('/openApi/swap/v3/user/balance');

    // Find USDT balance (primary trading asset)
    const usdt = data.balance.find((b) => b.asset === 'USDT');
    if (!usdt) {
      return { asset: 'USDT', available: 0, frozen: 0, total: 0, unrealizedPnl: 0 };
    }

    const available = parseFloat(usdt.availableMargin);
    const frozen = parseFloat(usdt.frozenMargin);
    return {
      asset: 'USDT',
      available,
      frozen,
      total: parseFloat(usdt.balance),
      unrealizedPnl: parseFloat(usdt.unrealizedProfit),
    };
  }

  async getPositions(symbol?: string): Promise<Position[]> {
    const params: Record<string, string | number> = {};
    if (symbol) params.symbol = symbol;

    const data = await this.client.get<
      Array<{
        symbol: string;
        positionSide: string;
        positionAmt: string;
        avgPrice: string;
        markPrice: string;
        unrealizedProfit: string;
        leverage: string;
        marginType: string;
        liquidationPrice: string;
        margin: string;
        positionId?: string;
      }>
    >('/openApi/swap/v2/user/positions', params);

    return data
      .filter((p) => parseFloat(p.positionAmt) !== 0)
      .map((p) => ({
        symbol: p.symbol,
        side: p.positionSide as PositionSide,
        size: Math.abs(parseFloat(p.positionAmt)),
        entryPrice: parseFloat(p.avgPrice),
        markPrice: parseFloat(p.markPrice),
        unrealizedPnl: parseFloat(p.unrealizedProfit),
        leverage: parseInt(p.leverage, 10),
        marginMode: p.marginType.toUpperCase() as MarginMode,
        liquidationPrice: parseFloat(p.liquidationPrice),
        margin: parseFloat(p.margin),
        positionId: p.positionId,
      }));
  }
}
