import type { Position, Balance } from '../exchange/types.js';
import { createLogger } from '../utils/logger.js';

const logger = createLogger('risk-margin');

export interface MarginRiskResult {
  marginRatio: number;
  isWarning: boolean;
  isCritical: boolean;
}

/**
 * Evaluate margin ratio risk.
 * marginRatio = (balance + unrealizedPnL) / positionMargin
 */
export function evaluateMarginRisk(
  balance: Balance,
  position: Position | null,
  warningThreshold: number = 2.0,
  criticalThreshold: number = 1.2,
): MarginRiskResult | null {
  if (!position || position.size === 0 || position.margin === 0) return null;

  const equity = balance.total + balance.unrealizedPnl;
  const marginRatio = equity / position.margin;

  const result: MarginRiskResult = {
    marginRatio,
    isWarning: marginRatio <= warningThreshold,
    isCritical: marginRatio <= criticalThreshold,
  };

  if (result.isCritical) {
    logger.error(result, 'CRITICAL: Margin ratio dangerously low!');
  } else if (result.isWarning) {
    logger.warn(result, 'WARNING: Margin ratio low');
  }

  return result;
}
