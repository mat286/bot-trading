import { describe, it, expect } from 'vitest';
import { evaluateGlobalStopLoss, evaluateCollateralRatio } from '../../src/risk/stop-loss.js';
import { evaluateLiquidationRisk } from '../../src/risk/liquidation.js';
import type { Position } from '../../src/exchange/types.js';

describe('Risk Engine', () => {
  describe('evaluateGlobalStopLoss', () => {
    it('should trigger at -50%', () => {
      expect(evaluateGlobalStopLoss(-0.50).shouldStop).toBe(true);
    });

    it('should trigger below -50%', () => {
      expect(evaluateGlobalStopLoss(-0.60).shouldStop).toBe(true);
    });

    it('should not trigger above -50%', () => {
      expect(evaluateGlobalStopLoss(-0.40).shouldStop).toBe(false);
    });
  });

  describe('evaluateCollateralRatio', () => {
    it('should alert when ratio < 1.5', () => {
      const result = evaluateCollateralRatio(120, 100);
      expect(result.isAlert).toBe(true);
      expect(result.ratio).toBe(1.2);
    });

    it('should not alert when ratio >= 1.5', () => {
      const result = evaluateCollateralRatio(200, 100);
      expect(result.isAlert).toBe(false);
      expect(result.ratio).toBe(2.0);
    });

    it('should handle zero debt', () => {
      const result = evaluateCollateralRatio(100, 0);
      expect(result.isAlert).toBe(false);
      expect(result.ratio).toBe(Infinity);
    });
  });

  describe('evaluateLiquidationRisk', () => {
    const mockPosition: Position = {
      symbol: 'ETH-USDT',
      side: 'SHORT',
      size: 0.5,
      entryPrice: 2000,
      markPrice: 2300,
      unrealizedPnl: -150,
      leverage: 5,
      marginMode: 'ISOLATED',
      liquidationPrice: 2400,
      margin: 200,
    };

    it('should detect warning when close to liquidation', () => {
      const result = evaluateLiquidationRisk(mockPosition, 2300);
      expect(result).not.toBeNull();
      // liqPrice=2400, currentPrice=2300, distance = (2400-2300)/2300 ≈ 4.3%
      expect(result!.isCritical).toBe(true); // < 5%
    });

    it('should return null for no position', () => {
      expect(evaluateLiquidationRisk(null, 2000)).toBeNull();
    });
  });
});
