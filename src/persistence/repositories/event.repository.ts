import { getPool } from '../database.js';

export interface EventRecord {
  id?: number;
  cycleId: string;
  eventType: string;
  payload: Record<string, unknown>;
  createdAt?: Date;
}

export class EventRepository {
  async insert(event: Omit<EventRecord, 'id' | 'createdAt'>): Promise<void> {
    const pool = getPool();
    await pool.query(
      `INSERT INTO events (cycle_id, event_type, payload) VALUES ($1, $2, $3)`,
      [event.cycleId, event.eventType, JSON.stringify(event.payload)],
    );
  }

  async findByCycle(cycleId: string, limit: number = 100): Promise<EventRecord[]> {
    const pool = getPool();
    const result = await pool.query(
      `SELECT * FROM events WHERE cycle_id = $1 ORDER BY created_at DESC LIMIT $2`,
      [cycleId, limit],
    );
    return result.rows.map(this.mapRow);
  }

  async findByType(eventType: string, limit: number = 100): Promise<EventRecord[]> {
    const pool = getPool();
    const result = await pool.query(
      `SELECT * FROM events WHERE event_type = $1 ORDER BY created_at DESC LIMIT $2`,
      [eventType, limit],
    );
    return result.rows.map(this.mapRow);
  }

  async findAll(limit: number = 100, offset: number = 0): Promise<EventRecord[]> {
    const pool = getPool();
    const result = await pool.query(
      `SELECT * FROM events ORDER BY created_at DESC LIMIT $1 OFFSET $2`,
      [limit, offset],
    );
    return result.rows.map(this.mapRow);
  }

  private mapRow(row: Record<string, unknown>): EventRecord {
    return {
      id: row.id as number,
      cycleId: row.cycle_id as string,
      eventType: row.event_type as string,
      payload: row.payload as Record<string, unknown>,
      createdAt: new Date(row.created_at as string),
    };
  }
}
