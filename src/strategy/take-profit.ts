import type { StrategyConfig } from '../config/strategy.config.js';

export interface TPState {
  active: boolean;
  pnlMax: number;
  level: number | null;
}

export const INITIAL_TP_STATE: TPState = {
  active: false,
  pnlMax: 0,
  level: null,
};

/**
 * Evaluate and update the Take Profit dynamic trailing state.
 *
 * Logic (from reglas.md):
 * 1. Activation: PnL ≥ 20% → TP active, PNL_MAX = PnL
 * 2. Update: if PnL > PNL_MAX → PNL_MAX = PnL; TP = PNL_MAX - 5%
 * 3. Protection: TP never < 15%
 */
export function evaluateTP(
  pnlPercent: number,
  currentState: TPState,
  config: StrategyConfig,
): TPState {
  // Not yet activated
  if (!currentState.active) {
    if (pnlPercent >= config.tpActivation) {
      // Activate TP
      const tpLevel = Math.max(pnlPercent - config.tpTrailingDistance, config.tpMinimum);
      return {
        active: true,
        pnlMax: pnlPercent,
        level: tpLevel,
      };
    }
    return currentState;
  }

  // TP is active — update tracking
  let newPnlMax = currentState.pnlMax;
  if (pnlPercent > newPnlMax) {
    newPnlMax = pnlPercent;
  }

  // Calculate trailing TP level, enforcing minimum
  const tpLevel = Math.max(newPnlMax - config.tpTrailingDistance, config.tpMinimum);

  return {
    active: true,
    pnlMax: newPnlMax,
    level: tpLevel,
  };
}

/**
 * Check if the position should be closed based on TP.
 */
export function shouldCloseOnTP(pnlPercent: number, tpState: TPState): boolean {
  if (!tpState.active || tpState.level === null) return false;
  return pnlPercent <= tpState.level;
}
