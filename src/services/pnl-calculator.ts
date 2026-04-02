import type { Position } from '../exchange/types.js';
import { calculateShortPnlPercent, calculateShortPnlUsdt } from '../utils/math.js';

export interface PnlResult {
  pnlUsdt: number;
  pnlPercent: number;
  entryPrice: number;
  markPrice: number;
}

/**
 * Calculate PnL for the current SHORT position.
 */
export function calculatePositionPnl(
  position: Position | null,
  leverage: number,
): PnlResult {
  if (!position || position.size === 0) {
    return { pnlUsdt: 0, pnlPercent: 0, entryPrice: 0, markPrice: 0 };
  }

  const pnlUsdt = calculateShortPnlUsdt(
    position.entryPrice,
    position.markPrice,
    position.size,
  );

  const pnlPercent = calculateShortPnlPercent(
    position.entryPrice,
    position.markPrice,
    leverage,
  );

  return {
    pnlUsdt,
    pnlPercent,
    entryPrice: position.entryPrice,
    markPrice: position.markPrice,
  };
}
