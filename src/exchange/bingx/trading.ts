import type { BingxHttpClient } from './client.js';
import type { OrderParams, OrderResult, OrderStatus, MarginMode } from '../types.js';

export class BingxTrading {
  constructor(private readonly client: BingxHttpClient) {}

  async placeOrder(params: OrderParams): Promise<OrderResult> {
    const apiParams: Record<string, string | number> = {
      symbol: params.symbol,
      side: params.side,
      positionSide: params.positionSide,
      type: params.type,
      quantity: params.quantity,
    };

    if (params.price !== undefined) apiParams.price = params.price;
    if (params.stopPrice !== undefined) apiParams.stopPrice = params.stopPrice;
    if (params.clientOrderId) apiParams.clientOrderId = params.clientOrderId;

    const data = await this.client.post<{
      order: {
        orderId: string;
        clientOrderId?: string;
        symbol: string;
        side: string;
        positionSide: string;
        type: string;
        status: string;
        quantity: string;
        executedQty: string;
        price: string;
        avgPrice: string;
        commission: string;
        createTime: number;
      };
    }>('/openApi/swap/v2/trade/order', apiParams);

    const o = data.order;
    return {
      orderId: o.orderId,
      clientOrderId: o.clientOrderId,
      symbol: o.symbol,
      side: params.side,
      positionSide: params.positionSide,
      type: params.type,
      status: o.status as OrderStatus,
      quantity: parseFloat(o.quantity),
      executedQuantity: parseFloat(o.executedQty),
      price: parseFloat(o.price),
      averagePrice: parseFloat(o.avgPrice),
      fee: parseFloat(o.commission || '0'),
      timestamp: o.createTime,
    };
  }

  async closePosition(symbol: string, positionSide: 'LONG' | 'SHORT'): Promise<OrderResult> {
    // Close by placing a market order in the opposite direction
    const closeSide = positionSide === 'SHORT' ? 'BUY' : 'SELL';

    const data = await this.client.post<{
      order: {
        orderId: string;
        clientOrderId?: string;
        symbol: string;
        status: string;
        quantity: string;
        executedQty: string;
        price: string;
        avgPrice: string;
        commission: string;
        createTime: number;
      };
    }>('/openApi/swap/v2/trade/closeAllPositions', { symbol });

    const o = data.order;
    return {
      orderId: o.orderId,
      clientOrderId: o.clientOrderId,
      symbol,
      side: closeSide,
      positionSide,
      type: 'MARKET',
      status: o.status as OrderStatus,
      quantity: parseFloat(o.quantity || '0'),
      executedQuantity: parseFloat(o.executedQty || '0'),
      price: parseFloat(o.price || '0'),
      averagePrice: parseFloat(o.avgPrice || '0'),
      fee: parseFloat(o.commission || '0'),
      timestamp: o.createTime || Date.now(),
    };
  }

  async setLeverage(symbol: string, leverage: number): Promise<void> {
    await this.client.post('/openApi/swap/v2/trade/leverage', {
      symbol,
      side: 'SHORT',
      leverage,
    });
  }

  async setMarginMode(symbol: string, mode: MarginMode): Promise<void> {
    await this.client.post('/openApi/swap/v2/trade/marginType', {
      symbol,
      marginType: mode,
    });
  }

  async addMargin(symbol: string, amount: number, positionSide: 'LONG' | 'SHORT'): Promise<void> {
    await this.client.post('/openApi/swap/v1/trade/positionMargin', {
      symbol,
      amount,
      positionSide,
      type: 1, // 1 = add margin, 2 = reduce margin
    });
  }
}
