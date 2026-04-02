import { createLogger } from '../utils/logger.js';

const logger = createLogger('eth-accumulator');

export interface EthAccumulationResult {
  grossProfit: number;
  debtRepayment: number;
  estimatedFees: number;
  netForEth: number;
  estimatedEthAmount: number;
}

/**
 * Calculate how much ETH can be accumulated after closing a winning position.
 *
 * Formula from reglas.md:
 *   profit = ganancias
 *   restante = profit - deuda - fees
 *   comprar_ETH(restante)
 */
export function calculateEthAccumulation(
  grossProfitUsdt: number,
  debtAmount: number,
  estimatedFeesUsdt: number,
  ethPriceUsdt: number,
): EthAccumulationResult {
  const netForEth = Math.max(0, grossProfitUsdt - debtAmount - estimatedFeesUsdt);
  const estimatedEthAmount = ethPriceUsdt > 0 ? netForEth / ethPriceUsdt : 0;

  const result: EthAccumulationResult = {
    grossProfit: grossProfitUsdt,
    debtRepayment: debtAmount,
    estimatedFees: estimatedFeesUsdt,
    netForEth,
    estimatedEthAmount,
  };

  logger.info(result, 'ETH accumulation calculated');
  return result;
}
