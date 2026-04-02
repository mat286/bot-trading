import pg from 'pg';
import { createLogger } from '../utils/logger.js';
import { getEnv } from '../config/env.js';

const logger = createLogger('database');

let pool: pg.Pool | null = null;

export function getPool(): pg.Pool {
  if (!pool) {
    const env = getEnv();
    pool = new pg.Pool({
      connectionString: env.DATABASE_URL,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    });

    pool.on('error', (err) => {
      logger.error({ error: err.message }, 'Unexpected pool error');
    });
  }
  return pool;
}

export async function initDatabase(): Promise<void> {
  const client = await getPool().connect();
  try {
    await client.query('SELECT 1');
    logger.info('Database connected');
    await runMigrations(client);
  } finally {
    client.release();
  }
}

async function runMigrations(client: pg.PoolClient): Promise<void> {
  await client.query(`
    CREATE TABLE IF NOT EXISTS bot_state (
      id SERIAL PRIMARY KEY,
      cycle_id UUID NOT NULL,
      symbol VARCHAR(20) NOT NULL,
      status VARCHAR(20) NOT NULL DEFAULT 'IDLE',
      entry_date TIMESTAMPTZ,
      current_day INTEGER DEFAULT 0,
      pnl NUMERIC(18, 8) DEFAULT 0,
      pnl_percent NUMERIC(10, 6) DEFAULT 0,
      pnl_max NUMERIC(10, 6) DEFAULT 0,
      tp_active BOOLEAN DEFAULT FALSE,
      tp_level NUMERIC(10, 6),
      bullets_total INTEGER NOT NULL,
      bullets_fired INTEGER DEFAULT 0,
      debt_active BOOLEAN DEFAULT FALSE,
      debt_amount NUMERIC(18, 8) DEFAULT 0,
      hedge_activated BOOLEAN DEFAULT FALSE,
      critical_reload_40 BOOLEAN DEFAULT FALSE,
      critical_reload_60 BOOLEAN DEFAULT FALSE,
      position_size NUMERIC(18, 8) DEFAULT 0,
      average_entry_price NUMERIC(18, 8) DEFAULT 0,
      capital_deployed NUMERIC(18, 8) DEFAULT 0,
      last_updated TIMESTAMPTZ DEFAULT NOW(),
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  await client.query(`
    CREATE TABLE IF NOT EXISTS trades (
      id SERIAL PRIMARY KEY,
      cycle_id UUID NOT NULL,
      symbol VARCHAR(20) NOT NULL,
      side VARCHAR(10) NOT NULL,
      type VARCHAR(20) NOT NULL,
      quantity NUMERIC(18, 8) NOT NULL,
      price NUMERIC(18, 8) NOT NULL,
      fee NUMERIC(18, 8) DEFAULT 0,
      order_id VARCHAR(100),
      reason VARCHAR(200),
      pnl_at_trade NUMERIC(10, 6),
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  await client.query(`
    CREATE TABLE IF NOT EXISTS events (
      id SERIAL PRIMARY KEY,
      cycle_id UUID NOT NULL,
      event_type VARCHAR(50) NOT NULL,
      payload JSONB,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  await client.query(`
    CREATE TABLE IF NOT EXISTS daily_metrics (
      id SERIAL PRIMARY KEY,
      cycle_id UUID NOT NULL,
      day_number INTEGER NOT NULL,
      date DATE NOT NULL,
      pnl_percent NUMERIC(10, 6),
      bullets_fired INTEGER DEFAULT 0,
      capital_deployed NUMERIC(18, 8) DEFAULT 0,
      position_size NUMERIC(18, 8) DEFAULT 0,
      tp_active BOOLEAN DEFAULT FALSE,
      debt_active BOOLEAN DEFAULT FALSE,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  // Indexes
  await client.query(`CREATE INDEX IF NOT EXISTS idx_trades_cycle ON trades(cycle_id);`);
  await client.query(`CREATE INDEX IF NOT EXISTS idx_events_cycle ON events(cycle_id);`);
  await client.query(`CREATE INDEX IF NOT EXISTS idx_events_type ON events(event_type);`);
  await client.query(`CREATE INDEX IF NOT EXISTS idx_daily_metrics_cycle ON daily_metrics(cycle_id);`);

  logger.info('Database migrations completed');
}

export async function closeDatabase(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
    logger.info('Database pool closed');
  }
}
