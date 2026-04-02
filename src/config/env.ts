import { z } from 'zod';
import dotenv from 'dotenv';

dotenv.config();

const envSchema = z.object({
  // BingX API
  BINGX_API_KEY: z.string().min(1, 'BINGX_API_KEY is required'),
  BINGX_API_SECRET: z.string().min(1, 'BINGX_API_SECRET is required'),
  BINGX_BASE_URL: z.string().url().default('https://open-api.bingx.com'),
  BINGX_WS_URL: z.string().default('wss://open-api-ws.bingx.com/market'),

  // Telegram
  TELEGRAM_BOT_TOKEN: z.string().min(1, 'TELEGRAM_BOT_TOKEN is required'),
  TELEGRAM_CHAT_ID: z.string().min(1, 'TELEGRAM_CHAT_ID is required'),

  // Database
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),

  // Environment
  NODE_ENV: z.enum(['development', 'production', 'backtest']).default('development'),

  // Trading
  TRADING_SYMBOL: z.string().default('ETH-USDT'),

  // API Server
  API_PORT: z.coerce.number().int().positive().default(3000),
  API_KEY: z.string().min(1).default('change-me-in-production'),

  // Logging
  LOG_LEVEL: z.enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal']).default('info'),
});

export type Env = z.infer<typeof envSchema>;

let _env: Env | null = null;

export function loadEnv(): Env {
  if (_env) return _env;

  const result = envSchema.safeParse(process.env);

  if (!result.success) {
    const formatted = result.error.format();
    const errors = Object.entries(formatted)
      .filter(([key]) => key !== '_errors')
      .map(([key, value]) => {
        const errs = (value as { _errors: string[] })._errors;
        return `  ${key}: ${errs.join(', ')}`;
      })
      .join('\n');

    throw new Error(`Environment validation failed:\n${errors}`);
  }

  _env = result.data;
  return _env;
}

export function getEnv(): Env {
  if (!_env) {
    throw new Error('Environment not loaded. Call loadEnv() first.');
  }
  return _env;
}
