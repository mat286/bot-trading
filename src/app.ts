import { loadEnv, getEnv } from './config/env.js';
import { defaultStrategyConfig } from './config/strategy.config.js';
import { getExchangeConfig } from './config/exchange.config.js';
import { BingxAdapter } from './exchange/bingx.adapter.js';
import { TradingBot } from './core/bot.js';
import { initDatabase, closeDatabase } from './persistence/database.js';
import { createApiServer } from './api/server.js';
import { notificationService } from './services/notification.js';
import { createLogger } from './utils/logger.js';

const logger = createLogger('app');

async function main() {
  // 1. Load and validate environment
  const env = loadEnv();
  logger.info({ env: env.NODE_ENV, symbol: env.TRADING_SYMBOL }, 'Environment loaded');

  // 2. Initialize database
  await initDatabase();

  // 3. Initialize Telegram
  notificationService.initialize();

  // 4. Initialize exchange adapter
  const exchangeConfig = getExchangeConfig();
  const exchange = new BingxAdapter(exchangeConfig);

  // Connect WebSocket for real-time price
  exchange.connectWebSocket(env.TRADING_SYMBOL);

  // 5. Create and start bot
  const bot = new TradingBot(exchange, defaultStrategyConfig, env.TRADING_SYMBOL);
  await bot.start();

  // 6. Start API server
  const api = await createApiServer(bot);

  // 7. Graceful shutdown
  const shutdown = async (signal: string) => {
    logger.info({ signal }, 'Shutting down...');
    await bot.stop(`Signal: ${signal}`);
    exchange.disconnectWebSocket();
    await api.close();
    await closeDatabase();
    notificationService.close();
    logger.info('Shutdown complete');
    process.exit(0);
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('uncaughtException', async (error) => {
    logger.fatal({ error: error.message, stack: error.stack }, 'Uncaught exception');
    await notificationService.notifyError(`FATAL: ${error.message}`);
    await shutdown('uncaughtException');
  });
  process.on('unhandledRejection', async (reason) => {
    logger.fatal({ reason: String(reason) }, 'Unhandled rejection');
    await notificationService.notifyError(`FATAL: Unhandled rejection: ${String(reason)}`);
  });

  logger.info('Application started successfully');
}

main().catch((error) => {
  console.error('Failed to start:', error);
  process.exit(1);
});
