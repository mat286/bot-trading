import type { BotState } from '../../core/state-manager.js';
import { getPool } from '../database.js';

export class StateRepository {
  async save(state: BotState): Promise<void> {
    const pool = getPool();

    // Upsert: update if cycle exists, insert if not
    await pool.query(
      `INSERT INTO bot_state (
        cycle_id, symbol, status, entry_date, current_day,
        pnl, pnl_percent, pnl_max, tp_active, tp_level,
        bullets_total, bullets_fired, debt_active, debt_amount,
        hedge_activated, critical_reload_40, critical_reload_60,
        position_size, average_entry_price, capital_deployed, last_updated
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,NOW())
      ON CONFLICT (id) DO UPDATE SET
        status = EXCLUDED.status,
        entry_date = EXCLUDED.entry_date,
        current_day = EXCLUDED.current_day,
        pnl = EXCLUDED.pnl,
        pnl_percent = EXCLUDED.pnl_percent,
        pnl_max = EXCLUDED.pnl_max,
        tp_active = EXCLUDED.tp_active,
        tp_level = EXCLUDED.tp_level,
        bullets_fired = EXCLUDED.bullets_fired,
        debt_active = EXCLUDED.debt_active,
        debt_amount = EXCLUDED.debt_amount,
        hedge_activated = EXCLUDED.hedge_activated,
        critical_reload_40 = EXCLUDED.critical_reload_40,
        critical_reload_60 = EXCLUDED.critical_reload_60,
        position_size = EXCLUDED.position_size,
        average_entry_price = EXCLUDED.average_entry_price,
        capital_deployed = EXCLUDED.capital_deployed,
        last_updated = NOW()`,
      [
        state.cycleId, state.symbol, state.status, state.entryDate,
        state.currentDay, state.pnl, state.pnlPercent, state.pnlMax,
        state.tpActive, state.tpLevel, state.bulletsTotal, state.bulletsFired,
        state.debtActive, state.debtAmount, state.hedgeActivated,
        state.criticalReload40, state.criticalReload60,
        state.positionSize, state.averageEntryPrice, state.capitalDeployed,
      ],
    );
  }

  async findLatestActive(): Promise<BotState | null> {
    const pool = getPool();
    const result = await pool.query(
      `SELECT * FROM bot_state WHERE status != 'IDLE' ORDER BY last_updated DESC LIMIT 1`,
    );

    if (result.rows.length === 0) return null;
    return this.mapRow(result.rows[0]);
  }

  async findByCycleId(cycleId: string): Promise<BotState | null> {
    const pool = getPool();
    const result = await pool.query(
      `SELECT * FROM bot_state WHERE cycle_id = $1 LIMIT 1`,
      [cycleId],
    );

    if (result.rows.length === 0) return null;
    return this.mapRow(result.rows[0]);
  }

  private mapRow(row: Record<string, unknown>): BotState {
    return {
      cycleId: row.cycle_id as string,
      symbol: row.symbol as string,
      status: row.status as BotState['status'],
      entryDate: row.entry_date ? new Date(row.entry_date as string) : null,
      currentDay: row.current_day as number,
      pnl: parseFloat(row.pnl as string),
      pnlPercent: parseFloat(row.pnl_percent as string),
      pnlMax: parseFloat(row.pnl_max as string),
      tpActive: row.tp_active as boolean,
      tpLevel: row.tp_level ? parseFloat(row.tp_level as string) : null,
      bulletsTotal: row.bullets_total as number,
      bulletsFired: row.bullets_fired as number,
      bulletsRemaining: (row.bullets_total as number) - (row.bullets_fired as number),
      debtActive: row.debt_active as boolean,
      debtAmount: parseFloat(row.debt_amount as string),
      hedgeActivated: row.hedge_activated as boolean,
      criticalReload40: row.critical_reload_40 as boolean,
      criticalReload60: row.critical_reload_60 as boolean,
      positionSize: parseFloat(row.position_size as string),
      averageEntryPrice: parseFloat(row.average_entry_price as string),
      capitalDeployed: parseFloat(row.capital_deployed as string),
      lastUpdated: new Date(row.last_updated as string),
    };
  }
}
