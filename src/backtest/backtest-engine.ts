import type { Kline } from '../exchange/types.js';
import type { StrategyConfig } from '../config/strategy.config.js';
import { MockExchange } from './mock-exchange.js';
import { StateManager } from '../core/state-manager.js';
import { evaluateStrategy, evaluateDailyBullets, type StrategyState } from '../strategy/strategy-engine.js';
import { calculatePositionPnl } from '../services/pnl-calculator.js';
import { createLogger } from '../utils/logger.js';

const logger = createLogger('backtest');

export interface BacktestConfig {
  symbol: string;
  strategyConfig: StrategyConfig;
  initialBalance: number;
  feeRate: number;
  /** Number of kline candles per "day" (e.g., 1440 for 1m candles) */
  candlesPerDay: number;
}

export interface BacktestResult {
  totalPnlUsdt: number;
  totalPnlPercent: number;
  maxDrawdownPercent: number;
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  winRate: number;
  sharpeRatio: number;
  totalCycles: number;
  finalBalance: number;
  initialBalance: number;
  totalDays: number;
  dailyReturns: number[];
}

export async function runBacktest(
  klines: Kline[],
  config: BacktestConfig,
): Promise<BacktestResult> {
  const exchange = new MockExchange(config.initialBalance, config.feeRate);
  const stateManager = new StateManager(config.symbol, config.strategyConfig.bulletsTotal);

  let highWaterMark = config.initialBalance;
  let maxDrawdown = 0;
  const dailyReturns: number[] = [];
  const tradeResults: number[] = [];
  let currentDayCandle = 0;
  let previousEquity = config.initialBalance;
  let totalCycles = 0;

  logger.info({ totalCandles: klines.length, candlesPerDay: config.candlesPerDay }, 'Starting backtest');

  for (let i = 0; i < klines.length; i++) {
    const candle = klines[i];
    exchange.setCurrentPrice(candle.close);

    // Check liquidation
    if (exchange.isLiquidated()) {
      logger.info({ candle: i, price: candle.close }, 'Position liquidated');
      const loss = -(stateManager.current.capitalDeployed);
      tradeResults.push(loss);
      stateManager.reset();
      totalCycles++;
      continue;
    }

    // Get position and calculate PnL
    const positions = await exchange.getPositions(config.symbol);
    const shortPos = positions.find((p) => p.side === 'SHORT') ?? null;
    const pnl = calculatePositionPnl(shortPos, config.strategyConfig.leverage);

    stateManager.updatePnl(pnl.pnlUsdt, pnl.pnlPercent);
    if (shortPos) {
      stateManager.update({
        positionSize: shortPos.size,
        averageEntryPrice: shortPos.entryPrice,
      });
    }

    // Build strategy state
    const state = stateManager.current;
    const stratState: StrategyState = {
      pnlPercent: state.pnlPercent,
      isFirstDay: state.currentDay === 0,
      bulletsFired: state.bulletsFired,
      bulletsTotal: state.bulletsTotal,
      tpState: { active: state.tpActive, pnlMax: state.pnlMax, level: state.tpLevel },
      hedgeActivated: state.hedgeActivated,
      criticalReload40: state.criticalReload40,
      criticalReload60: state.criticalReload60,
      hasOpenPosition: shortPos !== null && shortPos.size > 0,
    };

    // Evaluate TP on every candle
    const decision = evaluateStrategy(stratState, config.strategyConfig);
    if (decision.params.tpState) {
      stateManager.updateTP(decision.params.tpState);
    }

    // Close on TP
    if (decision.action === 'CLOSE_POSITION' && shortPos) {
      const closePnl = exchange.getUnrealizedPnl();
      await exchange.closePosition(config.symbol);
      tradeResults.push(closePnl);
      stateManager.reset();
      totalCycles++;
    }

    // Daily execution: fire bullets once per "day"
    currentDayCandle++;
    if (currentDayCandle >= config.candlesPerDay) {
      currentDayCandle = 0;
      stateManager.incrementDay();

      const dState: StrategyState = {
        pnlPercent: stateManager.current.pnlPercent,
        isFirstDay: stateManager.current.currentDay === 1,
        bulletsFired: stateManager.current.bulletsFired,
        bulletsTotal: stateManager.current.bulletsTotal,
        tpState: { active: stateManager.current.tpActive, pnlMax: stateManager.current.pnlMax, level: stateManager.current.tpLevel },
        hedgeActivated: stateManager.current.hedgeActivated,
        criticalReload40: stateManager.current.criticalReload40,
        criticalReload60: stateManager.current.criticalReload60,
        hasOpenPosition: stateManager.current.positionSize > 0,
      };

      const dailyDecision = evaluateDailyBullets(dState, config.strategyConfig);

      if (dailyDecision.action === 'FIRE_BULLETS' && dailyDecision.params.bulletsToFire && dailyDecision.params.bulletSizeUsdt) {
        const count = dailyDecision.params.bulletsToFire;
        const bulletSize = dailyDecision.params.bulletSizeUsdt;
        const totalUsdt = count * bulletSize;
        const quantity = (totalUsdt * config.strategyConfig.leverage) / candle.close;

        try {
          await exchange.placeOrder({
            symbol: config.symbol,
            side: 'SELL',
            positionSide: 'SHORT',
            type: 'MARKET',
            quantity,
          });
          stateManager.fireBullets(count, totalUsdt);
          if (stateManager.current.currentDay === 1) {
            stateManager.setEntryDate(new Date(candle.openTime));
          }
        } catch {
          // Insufficient balance — skip
        }
      }

      if (dailyDecision.action === 'CRITICAL_RELOAD' && dailyDecision.params.bulletsToFire && dailyDecision.params.bulletSizeUsdt) {
        const count = dailyDecision.params.bulletsToFire;
        const bulletSize = dailyDecision.params.bulletSizeUsdt;
        const totalUsdt = count * bulletSize;
        const quantity = (totalUsdt * config.strategyConfig.leverage) / candle.close;

        try {
          await exchange.placeOrder({
            symbol: config.symbol,
            side: 'SELL',
            positionSide: 'SHORT',
            type: 'MARKET',
            quantity,
          });
          stateManager.fireBullets(count, totalUsdt);

          if (dailyDecision.params.marginInjectionUsdt) {
            await exchange.addMargin(config.symbol, dailyDecision.params.marginInjectionUsdt);
          }
          if (dailyDecision.params.criticalFlags) {
            stateManager.setCriticalFlags(
              dailyDecision.params.criticalFlags.flag40,
              dailyDecision.params.criticalFlags.flag60,
            );
          }
        } catch {
          // Insufficient balance
        }
      }

      // Track daily return
      const equity = exchange.getTotalEquity();
      const dailyReturn = previousEquity > 0 ? (equity - previousEquity) / previousEquity : 0;
      dailyReturns.push(dailyReturn);
      previousEquity = equity;

      // Track drawdown
      if (equity > highWaterMark) highWaterMark = equity;
      const drawdown = (highWaterMark - equity) / highWaterMark;
      if (drawdown > maxDrawdown) maxDrawdown = drawdown;

      // Max cycle duration check
      if (stateManager.current.currentDay >= config.strategyConfig.maxCycleDays && stateManager.current.positionSize > 0) {
        const closePnl = exchange.getUnrealizedPnl();
        await exchange.closePosition(config.symbol);
        tradeResults.push(closePnl);
        stateManager.reset();
        totalCycles++;
      }
    }
  }

  // Close any remaining position
  if (stateManager.current.positionSize > 0) {
    const closePnl = exchange.getUnrealizedPnl();
    await exchange.closePosition(config.symbol);
    tradeResults.push(closePnl);
    totalCycles++;
  }

  const finalBalance = exchange.getTotalEquity();
  const totalPnlUsdt = finalBalance - config.initialBalance;
  const totalPnlPercent = totalPnlUsdt / config.initialBalance;
  const winning = tradeResults.filter((r) => r > 0).length;
  const losing = tradeResults.filter((r) => r <= 0).length;
  const winRate = tradeResults.length > 0 ? winning / tradeResults.length : 0;

  // Sharpe ratio (annualized, assuming daily returns)
  const avgReturn = dailyReturns.length > 0 ? dailyReturns.reduce((a, b) => a + b, 0) / dailyReturns.length : 0;
  const stdDev = dailyReturns.length > 1
    ? Math.sqrt(dailyReturns.reduce((sum, r) => sum + Math.pow(r - avgReturn, 2), 0) / (dailyReturns.length - 1))
    : 0;
  const sharpeRatio = stdDev > 0 ? (avgReturn / stdDev) * Math.sqrt(365) : 0;

  return {
    totalPnlUsdt,
    totalPnlPercent,
    maxDrawdownPercent: maxDrawdown,
    totalTrades: tradeResults.length,
    winningTrades: winning,
    losingTrades: losing,
    winRate,
    sharpeRatio,
    totalCycles,
    finalBalance,
    initialBalance: config.initialBalance,
    totalDays: Math.floor(klines.length / config.candlesPerDay),
    dailyReturns,
  };
}
