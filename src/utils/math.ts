/**
 * Round a number to a specific number of decimal places.
 */
export function round(value: number, decimals: number = 2): number {
  const factor = Math.pow(10, decimals);
  return Math.round(value * factor) / factor;
}

/**
 * Calculate PnL percentage for a SHORT position.
 * PnL% = (entryPrice - currentPrice) / entryPrice * leverage
 */
export function calculateShortPnlPercent(
  entryPrice: number,
  currentPrice: number,
  leverage: number,
): number {
  if (entryPrice <= 0) return 0;
  return ((entryPrice - currentPrice) / entryPrice) * leverage;
}

/**
 * Calculate unrealized PnL in USDT for a SHORT position.
 * PnL = (entryPrice - currentPrice) * quantity
 */
export function calculateShortPnlUsdt(
  entryPrice: number,
  currentPrice: number,
  quantity: number,
): number {
  return (entryPrice - currentPrice) * quantity;
}

/**
 * Estimate liquidation price for an isolated SHORT position.
 * Simplified formula: liqPrice = entryPrice * (1 + 1/leverage) * (1 - maintenanceMarginRate)
 * Note: actual liquidation depends on exchange-specific formula.
 */
export function estimateShortLiquidationPrice(
  entryPrice: number,
  leverage: number,
  maintenanceMarginRate: number = 0.004,
): number {
  return entryPrice * (1 + 1 / leverage) * (1 - maintenanceMarginRate);
}

/**
 * Clamp a value between min and max.
 */
export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Check if a value is within a range (inclusive on min, exclusive on max).
 */
export function inRange(value: number, min: number, max: number): boolean {
  return value >= min && value < max;
}
