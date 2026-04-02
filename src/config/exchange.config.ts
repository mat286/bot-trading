import { getEnv } from './env.js';

export interface ExchangeConfig {
  apiKey: string;
  apiSecret: string;
  baseUrl: string;
  wsUrl: string;
  /** Request timeout in ms */
  requestTimeout: number;
  /** Max retries for failed requests */
  maxRetries: number;
  /** Enable request/response logging */
  debug: boolean;
}

export function getExchangeConfig(): ExchangeConfig {
  const env = getEnv();

  return {
    apiKey: env.BINGX_API_KEY,
    apiSecret: env.BINGX_API_SECRET,
    baseUrl: env.BINGX_BASE_URL,
    wsUrl: env.BINGX_WS_URL,
    requestTimeout: 10_000,
    maxRetries: 3,
    debug: env.NODE_ENV === 'development',
  };
}
