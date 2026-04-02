import Fastify from 'fastify';
import type { TradingBot } from '../core/bot.js';
import { TradeRepository } from '../persistence/repositories/trade.repository.js';
import { EventRepository } from '../persistence/repositories/event.repository.js';
import { MetricRepository } from '../persistence/repositories/metric.repository.js';
import { createLogger } from '../utils/logger.js';
import { getEnv } from '../config/env.js';

const logger = createLogger('api');

export async function createApiServer(bot: TradingBot) {
  const env = getEnv();
  const app = Fastify({ logger: false });

  const tradeRepo = new TradeRepository();
  const eventRepo = new EventRepository();
  const metricRepo = new MetricRepository();

  // ── Auth middleware ────────────────────────
  app.addHook('onRequest', async (request, reply) => {
    // Skip auth for health endpoint
    if (request.url === '/health') return;

    const apiKey = request.headers['x-api-key'];
    if (apiKey !== env.API_KEY) {
      reply.code(401).send({ error: 'Unauthorized' });
    }
  });

  // ── Routes ─────────────────────────────────

  app.get('/health', async () => ({
    status: 'ok',
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  }));

  app.get('/status', async () => {
    const state = bot.state;
    return {
      running: bot.isRunning,
      ...state,
    };
  });

  app.get('/metrics', async () => {
    const state = bot.state;
    return {
      pnl: state.pnl,
      pnlPercent: state.pnlPercent,
      pnlMax: state.pnlMax,
      bulletsFired: state.bulletsFired,
      bulletsRemaining: state.bulletsRemaining,
      tpActive: state.tpActive,
      tpLevel: state.tpLevel,
      debtActive: state.debtActive,
      debtAmount: state.debtAmount,
      hedgeActivated: state.hedgeActivated,
      currentDay: state.currentDay,
      positionSize: state.positionSize,
      averageEntryPrice: state.averageEntryPrice,
      capitalDeployed: state.capitalDeployed,
    };
  });

  app.get<{ Querystring: { limit?: string } }>('/metrics/daily', async (request) => {
    const limit = parseInt(request.query.limit ?? '30', 10);
    return metricRepo.findLatest(limit);
  });

  app.get<{ Querystring: { limit?: string; offset?: string } }>('/trades', async (request) => {
    const limit = parseInt(request.query.limit ?? '100', 10);
    const offset = parseInt(request.query.offset ?? '0', 10);
    return tradeRepo.findAll(limit, offset);
  });

  app.get<{ Querystring: { limit?: string; offset?: string; type?: string } }>('/events', async (request) => {
    const limit = parseInt(request.query.limit ?? '100', 10);
    const offset = parseInt(request.query.offset ?? '0', 10);
    if (request.query.type) {
      return eventRepo.findByType(request.query.type, limit);
    }
    return eventRepo.findAll(limit, offset);
  });

  app.post('/bot/stop', async () => {
    await bot.stop('API request');
    return { success: true, message: 'Bot stopped' };
  });

  // ── Start server ───────────────────────────

  await app.listen({ port: env.API_PORT, host: '0.0.0.0' });
  logger.info({ port: env.API_PORT }, 'API server started');

  return app;
}
