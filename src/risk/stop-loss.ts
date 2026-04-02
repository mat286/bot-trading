import { createLogger } from '../utils/logger.js';

const logger = createLogger('risk-stoploss');

export interface StopLossResult {
  shouldStop: boolean;
  equityPercent: number;
}

/**
 * Evaluate global stop loss.
 * From reglas.md: IF equity_total < -50% → cerrar_todo()
 */
export function evaluateGlobalStopLoss(
  equityPercent: number,
  threshold: number = -0.50,
): StopLossResult {
  const shouldStop = equityPercent <= threshold;

  if (shouldStop) {
    logger.error(
      { equityPercent, threshold },
      'GLOBAL STOP LOSS triggered! Closing all positions.',
    );
  }

  return { shouldStop, equityPercent };
}

export interface CollateralRiskResult {
  ratio: number;
  isAlert: boolean;
}

/**
 * Evaluate collateral protection.
 * From reglas.md: COLLATERAL_RATIO = valor_colateral / deuda; if < 1.5 → ALERTA
 */
export function evaluateCollateralRatio(
  collateralValueUsdt: number,
  debtUsdt: number,
  minRatio: number = 1.5,
): CollateralRiskResult {
  if (debtUsdt <= 0) {
    return { ratio: Infinity, isAlert: false };
  }

  const ratio = collateralValueUsdt / debtUsdt;
  const isAlert = ratio < minRatio;

  if (isAlert) {
    logger.warn({ ratio, minRatio, collateralValueUsdt, debtUsdt }, 'Collateral ratio below minimum!');
  }

  return { ratio, isAlert };
}
