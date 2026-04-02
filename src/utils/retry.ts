import { logger } from './logger.js';

export interface RetryOptions {
  /** Max number of attempts (including the first one) */
  maxAttempts: number;
  /** Initial delay in ms before first retry */
  baseDelay: number;
  /** Maximum delay in ms */
  maxDelay: number;
  /** Multiplier for exponential backoff */
  backoffFactor: number;
  /** Optional function to determine if the error is retryable */
  isRetryable?: (error: unknown) => boolean;
  /** Label for logging */
  label?: string;
}

const DEFAULT_OPTIONS: RetryOptions = {
  maxAttempts: 3,
  baseDelay: 1000,
  maxDelay: 30_000,
  backoffFactor: 2,
};

export async function withRetry<T>(
  fn: () => Promise<T>,
  options?: Partial<RetryOptions>,
): Promise<T> {
  const opts = { ...DEFAULT_OPTIONS, ...options };
  const label = opts.label ?? 'operation';

  let lastError: unknown;

  for (let attempt = 1; attempt <= opts.maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;

      if (opts.isRetryable && !opts.isRetryable(error)) {
        throw error;
      }

      if (attempt === opts.maxAttempts) {
        break;
      }

      const delay = Math.min(
        opts.baseDelay * Math.pow(opts.backoffFactor, attempt - 1),
        opts.maxDelay,
      );

      const jitter = delay * (0.5 + Math.random() * 0.5);

      logger.warn(
        { attempt, maxAttempts: opts.maxAttempts, delay: Math.round(jitter), error: String(error) },
        `[${label}] Attempt ${attempt} failed, retrying in ${Math.round(jitter)}ms...`,
      );

      await sleep(jitter);
    }
  }

  logger.error(
    { maxAttempts: opts.maxAttempts, error: String(lastError) },
    `[${label}] All ${opts.maxAttempts} attempts failed`,
  );

  throw lastError;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
