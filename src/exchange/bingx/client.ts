import crypto from 'node:crypto';
import axios, { type AxiosInstance, type AxiosRequestConfig } from 'axios';
import type { ExchangeConfig } from '../../config/exchange.config.js';
import { withRetry } from '../../utils/retry.js';
import { createLogger } from '../../utils/logger.js';

const logger = createLogger('bingx-client');

export class BingxHttpClient {
  private readonly client: AxiosInstance;
  private readonly apiKey: string;
  private readonly apiSecret: string;
  private readonly maxRetries: number;

  constructor(config: ExchangeConfig) {
    this.apiKey = config.apiKey;
    this.apiSecret = config.apiSecret;
    this.maxRetries = config.maxRetries;

    this.client = axios.create({
      baseURL: config.baseUrl,
      timeout: config.requestTimeout,
      headers: {
        'X-BX-APIKEY': config.apiKey,
        'Content-Type': 'application/json',
      },
    });

    if (config.debug) {
      this.client.interceptors.request.use((req) => {
        logger.debug({ method: req.method, url: req.url, params: req.params }, 'Request');
        return req;
      });
      this.client.interceptors.response.use(
        (res) => {
          logger.debug({ status: res.status, url: res.config.url, data: res.data }, 'Response');
          return res;
        },
        (err) => {
          logger.error({ url: err.config?.url, status: err.response?.status, data: err.response?.data }, 'Response Error');
          return Promise.reject(err);
        },
      );
    }
  }

  /**
   * Sign request parameters with HMAC-SHA256.
   */
  private sign(params: Record<string, string | number>): string {
    const queryString = Object.entries(params)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, val]) => `${key}=${val}`)
      .join('&');

    return crypto
      .createHmac('sha256', this.apiSecret)
      .update(queryString)
      .digest('hex');
  }

  /**
   * Build signed query string with timestamp and signature.
   */
  private buildSignedParams(params: Record<string, string | number> = {}): Record<string, string | number> {
    const timestamp = Date.now();
    const allParams = { ...params, timestamp };
    const signature = this.sign(allParams);
    return { ...allParams, signature };
  }

  /**
   * Execute a signed GET request.
   */
  async get<T>(path: string, params: Record<string, string | number> = {}): Promise<T> {
    const signedParams = this.buildSignedParams(params);

    return withRetry(
      async () => {
        const response = await this.client.get(path, { params: signedParams });
        return this.handleResponse<T>(response.data);
      },
      {
        maxAttempts: this.maxRetries,
        label: `GET ${path}`,
        isRetryable: isRetryableError,
      },
    );
  }

  /**
   * Execute a signed POST request.
   */
  async post<T>(path: string, params: Record<string, string | number> = {}): Promise<T> {
    const signedParams = this.buildSignedParams(params);

    // BingX expects POST params as query string
    const queryString = Object.entries(signedParams)
      .map(([key, val]) => `${encodeURIComponent(key)}=${encodeURIComponent(val)}`)
      .join('&');

    return withRetry(
      async () => {
        const response = await this.client.post(`${path}?${queryString}`);
        return this.handleResponse<T>(response.data);
      },
      {
        maxAttempts: this.maxRetries,
        label: `POST ${path}`,
        isRetryable: isRetryableError,
      },
    );
  }

  /**
   * Execute an unsigned GET request (public endpoints).
   */
  async publicGet<T>(path: string, params: Record<string, string | number> = {}): Promise<T> {
    return withRetry(
      async () => {
        const response = await this.client.get(path, { params });
        return this.handleResponse<T>(response.data);
      },
      {
        maxAttempts: this.maxRetries,
        label: `PUBLIC GET ${path}`,
        isRetryable: isRetryableError,
      },
    );
  }

  /**
   * Handle BingX API response format: { code: 0, data: ... }
   */
  private handleResponse<T>(body: { code: number; msg?: string; data?: T }): T {
    if (body.code !== 0) {
      throw new BingxApiError(body.code, body.msg ?? 'Unknown error');
    }
    return body.data as T;
  }
}

export class BingxApiError extends Error {
  constructor(
    public readonly code: number,
    message: string,
  ) {
    super(`BingX API Error [${code}]: ${message}`);
    this.name = 'BingxApiError';
  }
}

function isRetryableError(error: unknown): boolean {
  if (axios.isAxiosError(error)) {
    const status = error.response?.status;
    // Retry on network errors, timeouts, 429, 5xx
    if (!status) return true;
    if (status === 429) return true;
    if (status >= 500) return true;
    return false;
  }
  // Retry on BingX rate limit codes
  if (error instanceof BingxApiError) {
    return error.code === 100400 || error.code === 100429;
  }
  return false;
}
