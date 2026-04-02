import type { StrategyConfig } from '../config/strategy.config.js';

export interface CriticalReloadResult {
  extraBullets: number;
  marginInjectionUsdt: number;
}

/**
 * Evaluate if a critical reload should be triggered based on PnL.
 *
 * Rules (from reglas.md):
 * - PnL ≤ -40% → 3 extra bullets + 3 bullet-sizes to margin
 * - PnL ≤ -60% → 6 extra bullets + 6 bullet-sizes to margin
 *
 * Each threshold triggers ONLY ONCE per cycle.
 * The -60% rule includes its own 6, not cumulative with -40%.
 */
export function evaluateCriticalReload(
  pnlPercent: number,
  alreadyTriggered40: boolean,
  alreadyTriggered60: boolean,
  config: StrategyConfig,
): CriticalReloadResult | null {
  const bulletSize = config.capitalStrategy / config.bulletsTotal;

  // Check from most severe to least severe
  // Rules are sorted by threshold ascending (most negative first)
  for (const rule of config.criticalReloadRules) {
    if (pnlPercent <= rule.pnlThreshold) {
      // Check if this specific threshold was already triggered
      if (rule.pnlThreshold === -0.60 && alreadyTriggered60) continue;
      if (rule.pnlThreshold === -0.40 && alreadyTriggered40) continue;

      return {
        extraBullets: rule.extraBullets,
        marginInjectionUsdt: rule.marginBullets * bulletSize,
      };
    }
  }

  return null;
}

/**
 * Determine which critical reload flags should be set after evaluation.
 */
export function getCriticalReloadFlag(pnlPercent: number): { flag40: boolean; flag60: boolean } {
  return {
    flag40: pnlPercent <= -0.40,
    flag60: pnlPercent <= -0.60,
  };
}
