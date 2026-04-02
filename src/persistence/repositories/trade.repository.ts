import { getPool } from '../database.js';

export interface TradeRecord {
  cycleId: string;
  symbol: string;
  side: string;
  type: string;
  quantity: number;
  price: number;
  fee: number;
  orderId?: string;
  reason?: string;
  pnlAtTrade?: number;
}

export class TradeRepository {
  async insert(trade: TradeRecord): Promise<void> {
    const pool = getPool();
    await pool.query(
      `INSERT INTO trades (cycle_id, symbol, side, type, quantity, price, fee, order_id, reason, pnl_at_trade)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [
        trade.cycleId, trade.symbol, trade.side, trade.type,
        trade.quantity, trade.price, trade.fee,
        trade.orderId, trade.reason, trade.pnlAtTrade,
      ],
    );
  }

  async findByCycle(cycleId: string): Promise<TradeRecord[]> {
    const pool = getPool();
    const result = await pool.query(
      `SELECT * FROM trades WHERE cycle_id = $1 ORDER BY created_at ASC`,
      [cycleId],
    );
    return result.rows.map(this.mapRow);
  }

  async findAll(limit: number = 100, offset: number = 0): Promise<TradeRecord[]> {
    const pool = getPool();
    const result = await pool.query(
      `SELECT * FROM trades ORDER BY created_at DESC LIMIT $1 OFFSET $2`,
      [limit, offset],
    );
    return result.rows.map(this.mapRow);
  }

  private mapRow(row: Record<string, unknown>): TradeRecord {
    return {
      cycleId: row.cycle_id as string,
      symbol: row.symbol as string,
      side: row.side as string,
      type: row.type as string,
      quantity: parseFloat(row.quantity as string),
      price: parseFloat(row.price as string),
      fee: parseFloat(row.fee as string),
      orderId: row.order_id as string | undefined,
      reason: row.reason as string | undefined,
      pnlAtTrade: row.pnl_at_trade ? parseFloat(row.pnl_at_trade as string) : undefined,
    };
  }
}
