import { describe, it, expect } from 'vitest';
import { calculateShortPnlPercent, calculateShortPnlUsdt, estimateShortLiquidationPrice, round, clamp, inRange } from '../../src/utils/math.js';

describe('Math Utils', () => {
  describe('calculateShortPnlPercent', () => {
    it('should calculate positive PnL when price drops (SHORT wins)', () => {
      // Entry 2000, current 1800, 5x leverage
      // PnL% = (2000-1800)/2000 * 5 = 0.50 (50%)
      expect(calculateShortPnlPercent(2000, 1800, 5)).toBeCloseTo(0.50);
    });

    it('should calculate negative PnL when price rises (SHORT loses)', () => {
      // Entry 2000, current 2200, 5x leverage
      // PnL% = (2000-2200)/2000 * 5 = -0.50 (-50%)
      expect(calculateShortPnlPercent(2000, 2200, 5)).toBeCloseTo(-0.50);
    });

    it('should return 0 when entry is 0', () => {
      expect(calculateShortPnlPercent(0, 2000, 5)).toBe(0);
    });

    it('should return 0 when price unchanged', () => {
      expect(calculateShortPnlPercent(2000, 2000, 5)).toBe(0);
    });
  });

  describe('calculateShortPnlUsdt', () => {
    it('should calculate correct USDT PnL', () => {
      // Entry 2000, current 1900, size 0.5 ETH
      expect(calculateShortPnlUsdt(2000, 1900, 0.5)).toBe(50);
    });

    it('should be negative when price rises', () => {
      expect(calculateShortPnlUsdt(2000, 2100, 0.5)).toBe(-50);
    });
  });

  describe('estimateShortLiquidationPrice', () => {
    it('should be above entry price for shorts', () => {
      const liq = estimateShortLiquidationPrice(2000, 5);
      expect(liq).toBeGreaterThan(2000);
    });
  });

  describe('round', () => {
    it('should round to 2 decimals by default', () => {
      expect(round(3.14159)).toBe(3.14);
    });

    it('should round to specified decimals', () => {
      expect(round(3.14159, 4)).toBe(3.1416);
    });
  });

  describe('clamp', () => {
    it('should clamp to range', () => {
      expect(clamp(5, 0, 10)).toBe(5);
      expect(clamp(-1, 0, 10)).toBe(0);
      expect(clamp(15, 0, 10)).toBe(10);
    });
  });

  describe('inRange', () => {
    it('should check range [min, max)', () => {
      expect(inRange(5, 0, 10)).toBe(true);
      expect(inRange(0, 0, 10)).toBe(true);
      expect(inRange(10, 0, 10)).toBe(false); // exclusive max
    });
  });
});
