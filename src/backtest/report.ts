import type { BacktestResult } from './backtest-engine.js';

export function formatBacktestReport(result: BacktestResult): string {
  const lines: string[] = [];

  lines.push('═══════════════════════════════════════════');
  lines.push('         BACKTEST REPORT');
  lines.push('═══════════════════════════════════════════');
  lines.push('');
  lines.push('📊 Performance');
  lines.push(`  Initial Balance:     ${result.initialBalance.toFixed(2)} USDT`);
  lines.push(`  Final Balance:       ${result.finalBalance.toFixed(2)} USDT`);
  lines.push(`  Total PnL:           ${result.totalPnlUsdt >= 0 ? '+' : ''}${result.totalPnlUsdt.toFixed(2)} USDT`);
  lines.push(`  Total PnL %:         ${result.totalPnlPercent >= 0 ? '+' : ''}${(result.totalPnlPercent * 100).toFixed(2)}%`);
  lines.push(`  Max Drawdown:        ${(result.maxDrawdownPercent * 100).toFixed(2)}%`);
  lines.push(`  Sharpe Ratio:        ${result.sharpeRatio.toFixed(3)}`);
  lines.push('');
  lines.push('📈 Trades');
  lines.push(`  Total Cycles:        ${result.totalCycles}`);
  lines.push(`  Total Trades:        ${result.totalTrades}`);
  lines.push(`  Winning:             ${result.winningTrades}`);
  lines.push(`  Losing:              ${result.losingTrades}`);
  lines.push(`  Win Rate:            ${(result.winRate * 100).toFixed(1)}%`);
  lines.push('');
  lines.push('⏱ Duration');
  lines.push(`  Total Days:          ${result.totalDays}`);
  lines.push('');
  lines.push('═══════════════════════════════════════════');

  return lines.join('\n');
}

export function toJson(result: BacktestResult): string {
  const { dailyReturns, ...rest } = result;
  return JSON.stringify(rest, null, 2);
}
