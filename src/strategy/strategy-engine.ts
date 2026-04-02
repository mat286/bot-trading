import type { StrategyConfig } from '../config/strategy.config.js';
import { calculateDailyBullets, getBulletSize, getRemainingBullets } from './bullet-calculator.js';
import { evaluateCriticalReload, getCriticalReloadFlag } from './critical-reload.js';
import { evaluateTP, shouldCloseOnTP, type TPState } from './take-profit.js';
import { shouldActivateHedge } from './hedge-manager.js';

// ── Types ──────────────────────────────────────

export type StrategyAction =
  | 'FIRE_BULLETS'
  | 'CLOSE_POSITION'
  | 'ACTIVATE_HEDGE'
  | 'CRITICAL_RELOAD'
  | 'HOLD';

export interface StrategyDecision {
  action: StrategyAction;
  params: {
    bulletsToFire?: number;
    bulletSizeUsdt?: number;
    marginInjectionUsdt?: number;
    tpState?: TPState;
    criticalFlags?: { flag40: boolean; flag60: boolean };
  };
  reason: string;
}

export interface StrategyState {
  pnlPercent: number;
  isFirstDay: boolean;
  bulletsFired: number;
  bulletsTotal: number;
  tpState: TPState;
  hedgeActivated: boolean;
  criticalReload40: boolean;
  criticalReload60: boolean;
  hasOpenPosition: boolean;
}

// ── Engine ─────────────────────────────────────

/**
 * Evaluate the current state and return a decision.
 * This is the main strategy orchestrator called on each loop iteration.
 */
export function evaluateStrategy(
  state: StrategyState,
  config: StrategyConfig,
): StrategyDecision {
  // 1. Update TP state
  const newTpState = evaluateTP(state.pnlPercent, state.tpState, config);

  // 2. Check if we should close on TP
  if (state.hasOpenPosition && shouldCloseOnTP(state.pnlPercent, newTpState)) {
    return {
      action: 'CLOSE_POSITION',
      params: { tpState: newTpState },
      reason: `TP triggered: PnL ${(state.pnlPercent * 100).toFixed(2)}% ≤ TP ${((newTpState.level ?? 0) * 100).toFixed(2)}%`,
    };
  }

  // 3. Return updated TP state (HOLD with TP update)
  return {
    action: 'HOLD',
    params: { tpState: newTpState },
    reason: 'Monitoring position',
  };
}

/**
 * Evaluate daily bullet firing.
 * Called once per day by the scheduler.
 */
export function evaluateDailyBullets(
  state: StrategyState,
  config: StrategyConfig,
): StrategyDecision {
  const remaining = getRemainingBullets(state.bulletsTotal, state.bulletsFired);
  const bulletSize = getBulletSize(config.capitalStrategy, config.bulletsTotal);

  // Check critical reload first
  const criticalReload = evaluateCriticalReload(
    state.pnlPercent,
    state.criticalReload40,
    state.criticalReload60,
    config,
  );

  if (criticalReload) {
    const flags = getCriticalReloadFlag(state.pnlPercent);
    return {
      action: 'CRITICAL_RELOAD',
      params: {
        bulletsToFire: criticalReload.extraBullets,
        bulletSizeUsdt: bulletSize,
        marginInjectionUsdt: criticalReload.marginInjectionUsdt,
        criticalFlags: flags,
      },
      reason: `Critical reload at PnL ${(state.pnlPercent * 100).toFixed(2)}%: ${criticalReload.extraBullets} extra bullets + ${criticalReload.marginInjectionUsdt.toFixed(2)} USDT margin`,
    };
  }

  // Check hedge activation
  if (shouldActivateHedge(remaining, state.pnlPercent, state.hedgeActivated)) {
    return {
      action: 'ACTIVATE_HEDGE',
      params: {},
      reason: `No bullets remaining and PnL is negative (${(state.pnlPercent * 100).toFixed(2)}%). Activate ETH hedge.`,
    };
  }

  // Normal daily bullets
  if (remaining <= 0) {
    return {
      action: 'HOLD',
      params: {},
      reason: 'No bullets remaining',
    };
  }

  const dailyBullets = calculateDailyBullets(state.pnlPercent, state.isFirstDay, config);
  const bulletsToFire = Math.min(dailyBullets, remaining);

  if (bulletsToFire <= 0) {
    return {
      action: 'HOLD',
      params: {},
      reason: 'No bullets to fire today',
    };
  }

  return {
    action: 'FIRE_BULLETS',
    params: {
      bulletsToFire,
      bulletSizeUsdt: bulletSize,
    },
    reason: `Firing ${bulletsToFire} bullets (${bulletSize.toFixed(2)} USDT each). PnL: ${(state.pnlPercent * 100).toFixed(2)}%`,
  };
}
