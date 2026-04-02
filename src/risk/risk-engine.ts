import type { Position, Balance } from '../exchange/types.js';
import type { StrategyConfig } from '../config/strategy.config.js';
import { evaluateLiquidationRisk, type LiquidationRisk } from './liquidation.js';
import { evaluateMarginRisk, type MarginRiskResult } from './margin-monitor.js';
import { evaluateGlobalStopLoss, evaluateCollateralRatio, type StopLossResult, type CollateralRiskResult } from './stop-loss.js';
import { createLogger } from '../utils/logger.js';

const logger = createLogger('risk-engine');

export type RiskLevel = 'OK' | 'WARNING' | 'CRITICAL';

export interface RiskAction {
  type: 'CLOSE_ALL' | 'ALERT' | 'ADD_MARGIN';
  reason: string;
}

export interface RiskAssessment {
  level: RiskLevel;
  actions: RiskAction[];
  liquidation: LiquidationRisk | null;
  margin: MarginRiskResult | null;
  stopLoss: StopLossResult;
  collateral: CollateralRiskResult;
}

export function assessRisk(
  position: Position | null,
  balance: Balance,
  currentPrice: number,
  equityPercent: number,
  collateralValueUsdt: number,
  debtUsdt: number,
  config: StrategyConfig,
): RiskAssessment {
  const liquidation = evaluateLiquidationRisk(position, currentPrice);
  const margin = evaluateMarginRisk(balance, position);
  const stopLoss = evaluateGlobalStopLoss(equityPercent, config.stopLossGlobal);
  const collateral = evaluateCollateralRatio(collateralValueUsdt, debtUsdt, config.collateralRatioMin);

  const actions: RiskAction[] = [];
  let level: RiskLevel = 'OK';

  // Global stop loss = immediate close
  if (stopLoss.shouldStop) {
    level = 'CRITICAL';
    actions.push({
      type: 'CLOSE_ALL',
      reason: `Global stop loss: equity ${(equityPercent * 100).toFixed(2)}% ≤ ${(config.stopLossGlobal * 100).toFixed(0)}%`,
    });
  }

  // Liquidation critical
  if (liquidation?.isCritical) {
    level = 'CRITICAL';
    actions.push({
      type: 'ALERT',
      reason: `Liquidation imminent: price at ${currentPrice}, liquidation at ${liquidation.liquidationPrice.toFixed(2)} (${(liquidation.distancePercent * 100).toFixed(2)}% away)`,
    });
  } else if (liquidation?.isWarning && level !== 'CRITICAL') {
    level = 'WARNING';
    actions.push({
      type: 'ALERT',
      reason: `Liquidation warning: ${(liquidation.distancePercent * 100).toFixed(2)}% from liquidation`,
    });
  }

  // Margin critical
  if (margin?.isCritical) {
    if (level !== 'CRITICAL') level = 'CRITICAL';
    actions.push({
      type: 'ALERT',
      reason: `Margin ratio critical: ${margin.marginRatio.toFixed(2)}`,
    });
  } else if (margin?.isWarning && level === 'OK') {
    level = 'WARNING';
    actions.push({
      type: 'ALERT',
      reason: `Margin ratio low: ${margin.marginRatio.toFixed(2)}`,
    });
  }

  // Collateral alert
  if (collateral.isAlert) {
    if (level === 'OK') level = 'WARNING';
    actions.push({
      type: 'ALERT',
      reason: `Collateral ratio ${collateral.ratio.toFixed(2)} below minimum ${config.collateralRatioMin}`,
    });
  }

  if (level !== 'OK') {
    logger.warn({ level, actionsCount: actions.length }, 'Risk assessment completed with issues');
  }

  return { level, actions, liquidation, margin, stopLoss, collateral };
}
