/**
 * Evaluate if the hedge (ETH collateral loader) should be activated.
 *
 * Condition (from reglas.md):
 * - Bullets remaining == 0 AND PnL < 0
 *
 * When this returns true, the bot sends a Telegram alert
 * for the user to manually borrow 100 USDT against ETH collateral.
 */
export function shouldActivateHedge(
  bulletsRemaining: number,
  pnlPercent: number,
  hedgeAlreadyActivated: boolean,
): boolean {
  if (hedgeAlreadyActivated) return false;
  return bulletsRemaining === 0 && pnlPercent < 0;
}
