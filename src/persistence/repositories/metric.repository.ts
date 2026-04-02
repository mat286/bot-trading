import { getPool } from '../database.js';

export interface DailyMetricRecord {
  cycleId: string;
  dayNumber: number;
  date: string;
  pnlPercent: number;
  bulletsFired: number;
  capitalDeployed: number;
  positionSize: number;
  tpActive: boolean;
  debtActive: boolean;
}

export class MetricRepository {
  async insert(metric: DailyMetricRecord): Promise<void> {
    const pool = getPool();
    await pool.query(
      `INSERT INTO daily_metrics (cycle_id, day_number, date, pnl_percent, bullets_fired, capital_deployed, position_size, tp_active, debt_active)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [
        metric.cycleId, metric.dayNumber, metric.date,
        metric.pnlPercent, metric.bulletsFired, metric.capitalDeployed,
        metric.positionSize, metric.tpActive, metric.debtActive,
      ],
    );
  }

  async findByCycle(cycleId: string): Promise<DailyMetricRecord[]> {
    const pool = getPool();
    const result = await pool.query(
      `SELECT * FROM daily_metrics WHERE cycle_id = $1 ORDER BY day_number ASC`,
      [cycleId],
    );
    return result.rows.map(this.mapRow);
  }

  async findLatest(limit: number = 30): Promise<DailyMetricRecord[]> {
    const pool = getPool();
    const result = await pool.query(
      `SELECT * FROM daily_metrics ORDER BY created_at DESC LIMIT $1`,
      [limit],
    );
    return result.rows.map(this.mapRow);
  }

  private mapRow(row: Record<string, unknown>): DailyMetricRecord {
    return {
      cycleId: row.cycle_id as string,
      dayNumber: row.day_number as number,
      date: row.date as string,
      pnlPercent: parseFloat(row.pnl_percent as string),
      bulletsFired: row.bullets_fired as number,
      capitalDeployed: parseFloat(row.capital_deployed as string),
      positionSize: parseFloat(row.position_size as string),
      tpActive: row.tp_active as boolean,
      debtActive: row.debt_active as boolean,
    };
  }
}
