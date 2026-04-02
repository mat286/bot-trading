import fs from 'node:fs';
import path from 'node:path';
import { createLogger } from '../utils/logger.js';
import type { Kline, KlineInterval } from '../exchange/types.js';
import type { IExchange } from '../exchange/exchange.interface.js';

const logger = createLogger('data-loader');

const DATA_DIR = path.resolve(process.cwd(), 'data');

/**
 * Download kline data from the exchange and save to CSV.
 */
export async function downloadKlines(
  exchange: IExchange,
  symbol: string,
  interval: KlineInterval,
  startTime: number,
  endTime: number,
): Promise<Kline[]> {
  const allKlines: Kline[] = [];
  let cursor = startTime;
  const batchSize = 1000;

  logger.info({ symbol, interval, startTime: new Date(startTime).toISOString(), endTime: new Date(endTime).toISOString() }, 'Downloading klines...');

  while (cursor < endTime) {
    const batch = await exchange.getKlines(symbol, interval, batchSize, cursor, endTime);
    if (batch.length === 0) break;

    allKlines.push(...batch);
    cursor = batch[batch.length - 1].closeTime + 1;

    logger.debug({ fetched: batch.length, total: allKlines.length }, 'Batch downloaded');

    // Rate limit pause
    await new Promise((r) => setTimeout(r, 200));
  }

  logger.info({ total: allKlines.length }, 'Download complete');
  return allKlines;
}

/**
 * Save klines to a CSV file.
 */
export function saveKlinesToCsv(klines: Kline[], filename: string): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  const header = 'openTime,open,high,low,close,volume,closeTime';
  const rows = klines.map(
    (k) => `${k.openTime},${k.open},${k.high},${k.low},${k.close},${k.volume},${k.closeTime}`,
  );

  const filePath = path.join(DATA_DIR, filename);
  fs.writeFileSync(filePath, [header, ...rows].join('\n'), 'utf-8');
  logger.info({ filePath, rows: klines.length }, 'Klines saved to CSV');
}

/**
 * Load klines from a CSV file.
 */
export function loadKlinesFromCsv(filename: string): Kline[] {
  const filePath = path.join(DATA_DIR, filename);
  if (!fs.existsSync(filePath)) {
    throw new Error(`Data file not found: ${filePath}`);
  }

  const content = fs.readFileSync(filePath, 'utf-8');
  const lines = content.trim().split('\n');

  // Skip header
  return lines.slice(1).map((line) => {
    const [openTime, open, high, low, close, volume, closeTime] = line.split(',');
    return {
      openTime: parseInt(openTime, 10),
      open: parseFloat(open),
      high: parseFloat(high),
      low: parseFloat(low),
      close: parseFloat(close),
      volume: parseFloat(volume),
      closeTime: parseInt(closeTime, 10),
    };
  });
}
