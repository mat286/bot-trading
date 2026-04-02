import { loadEnv } from '../config/env.js';
import { defaultStrategyConfig } from '../config/strategy.config.js';
import { getExchangeConfig } from '../config/exchange.config.js';
import { BingxAdapter } from '../exchange/bingx.adapter.js';
import { loadKlinesFromCsv, downloadKlines, saveKlinesToCsv } from './data-loader.js';
import { runBacktest, type BacktestConfig } from './backtest-engine.js';
import { formatBacktestReport, toJson } from './report.js';
import type { KlineInterval } from '../exchange/types.js';
import fs from 'node:fs';
import path from 'node:path';

async function main() {
  const args = process.argv.slice(2);
  const symbol = args[0] ?? 'ETH-USDT';
  const interval: KlineInterval = (args[1] as KlineInterval) ?? '15m';
  const csvFile = args[2]; // optional: path to existing CSV

  console.log(`\n🔧 Backtest Configuration`);
  console.log(`  Symbol:    ${symbol}`);
  console.log(`  Interval:  ${interval}`);
  console.log(`  CSV:       ${csvFile ?? '(download from exchange)'}\n`);

  let klines;

  if (csvFile) {
    console.log(`📂 Loading data from ${csvFile}...`);
    klines = loadKlinesFromCsv(csvFile);
  } else {
    console.log(`📡 Downloading data from BingX...`);
    loadEnv();
    const exchangeConfig = getExchangeConfig();
    const exchange = new BingxAdapter(exchangeConfig);

    // Download last 90 days
    const endTime = Date.now();
    const startTime = endTime - 90 * 24 * 60 * 60 * 1000;

    klines = await downloadKlines(exchange, symbol, interval, startTime, endTime);

    const filename = `${symbol}_${interval}_backtest.csv`;
    saveKlinesToCsv(klines, filename);
    console.log(`💾 Data saved to data/${filename}`);
  }

  console.log(`📊 Running backtest with ${klines.length} candles...\n`);

  // Calculate candles per day based on interval
  const intervalMinutes: Record<string, number> = {
    '1m': 1, '3m': 3, '5m': 5, '15m': 15, '30m': 30,
    '1h': 60, '4h': 240, '1d': 1440, '1w': 10080,
  };
  const candlesPerDay = 1440 / (intervalMinutes[interval] ?? 15);

  const config: BacktestConfig = {
    symbol,
    strategyConfig: defaultStrategyConfig,
    initialBalance: defaultStrategyConfig.capitalStrategy,
    feeRate: 0.0004, // BingX taker fee ~0.04%
    candlesPerDay,
  };

  const result = await runBacktest(klines, config);

  console.log(formatBacktestReport(result));

  // Save JSON report
  const dataDir = path.resolve(process.cwd(), 'data');
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
  const reportPath = path.join(dataDir, `backtest_report_${Date.now()}.json`);
  fs.writeFileSync(reportPath, toJson(result), 'utf-8');
  console.log(`\n💾 Report saved to ${reportPath}`);
}

main().catch((err) => {
  console.error('Backtest failed:', err);
  process.exit(1);
});
