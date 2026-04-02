import type { Position } from '../exchange/types.js';
import { estimateShortLiquidationPrice } from '../utils/math.js';
import { createLogger } from '../utils/logger.js';

const logger = createLogger('risk-liquidation');

export interface LiquidationRisk {
  liquidationPrice: number;
  currentPrice: number;
  distancePercent: number;
  isWarning: boolean;
  isCritical: boolean;
}

/**
 * Evaluate liquidation risk for a SHORT position.
 */
export function evaluateLiquidationRisk(
  position: Position | null,
  currentPrice: number,
  warningThreshold: number = 0.10,  // 10% distance
  criticalThreshold: number = 0.05, // 5% distance
): LiquidationRisk | null {
  if (!position || position.size === 0) return null;

  // Use exchange-reported liquidation price if available, otherwise estimate
  const liqPrice = position.liquidationPrice > 0
    ? position.liquidationPrice
    : estimateShortLiquidationPrice(position.entryPrice, position.leverage);

  // For SHORT, liquidation happens when price goes UP to liqPrice
  const distancePercent = (liqPrice - currentPrice) / currentPrice;

  const result: LiquidationRisk = {
    liquidationPrice: liqPrice,
    currentPrice,
    distancePercent,
    isWarning: distancePercent <= warningThreshold,
    isCritical: distancePercent <= criticalThreshold,
  };

  if (result.isCritical) {
    logger.error(result, 'CRITICAL: Price approaching liquidation!');
  } else if (result.isWarning) {
    logger.warn(result, 'WARNING: Price nearing liquidation');
  }

  return result;
}
