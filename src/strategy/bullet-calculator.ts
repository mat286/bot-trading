import type { StrategyConfig, BulletRule } from '../config/strategy.config.js';

/**
 * Calculate how many bullets to fire today based on current PnL.
 */
export function calculateDailyBullets(
  pnlPercent: number,
  isFirstDay: boolean,
  config: StrategyConfig,
): number {
  if (isFirstDay) {
    return config.bulletsFirstDay;
  }

  // Rules are ordered from most specific to least specific
  // Find the first matching rule
  for (const rule of config.bulletRules) {
    if (matchesBulletRule(pnlPercent, rule)) {
      return rule.bullets;
    }
  }

  // Fallback: default to 3 (same as 0% to -5% range)
  return 3;
}

function matchesBulletRule(pnlPercent: number, rule: BulletRule): boolean {
  return pnlPercent >= rule.minPnl && pnlPercent < rule.maxPnl;
}

/**
 * Calculate the USDT size of a single bullet.
 */
export function getBulletSize(totalCapital: number, totalBullets: number): number {
  if (totalBullets <= 0) return 0;
  return totalCapital / totalBullets;
}

/**
 * Calculate how many bullets can still be fired this cycle.
 */
export function getRemainingBullets(totalBullets: number, bulletsFired: number): number {
  return Math.max(0, totalBullets - bulletsFired);
}
