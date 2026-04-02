import { describe, it, expect } from 'vitest';
import { calculateDailyBullets, getBulletSize, getRemainingBullets } from '../../src/strategy/bullet-calculator.js';
import { defaultStrategyConfig } from '../../src/config/strategy.config.js';

describe('BulletCalculator', () => {
  const config = defaultStrategyConfig;

  describe('calculateDailyBullets', () => {
    it('should return 3 bullets on first day', () => {
      expect(calculateDailyBullets(0, true, config)).toBe(3);
    });

    it('should return 3 bullets on first day regardless of PnL', () => {
      expect(calculateDailyBullets(0.30, true, config)).toBe(3);
      expect(calculateDailyBullets(-0.20, true, config)).toBe(3);
    });

    it('should return 1 bullet when PnL > +5%', () => {
      expect(calculateDailyBullets(0.06, false, config)).toBe(1);
      expect(calculateDailyBullets(0.10, false, config)).toBe(1);
      expect(calculateDailyBullets(0.50, false, config)).toBe(1);
    });

    it('should return 2 bullets when PnL is 0% to +5%', () => {
      expect(calculateDailyBullets(0.00, false, config)).toBe(2);
      expect(calculateDailyBullets(0.01, false, config)).toBe(2);
      expect(calculateDailyBullets(0.04, false, config)).toBe(2);
    });

    it('should return 3 bullets when PnL is 0% to -5%', () => {
      expect(calculateDailyBullets(-0.01, false, config)).toBe(3);
      expect(calculateDailyBullets(-0.04, false, config)).toBe(3);
    });

    it('should return 4 bullets when PnL is -5% to -10%', () => {
      expect(calculateDailyBullets(-0.051, false, config)).toBe(4);
      expect(calculateDailyBullets(-0.07, false, config)).toBe(4);
      expect(calculateDailyBullets(-0.09, false, config)).toBe(4);
    });

    it('should put -5% boundary in [-0.05, 0) range (3 bullets)', () => {
      expect(calculateDailyBullets(-0.05, false, config)).toBe(3);
    });

    it('should return 5 bullets when PnL is -10% to -15%', () => {
      expect(calculateDailyBullets(-0.101, false, config)).toBe(5);
      expect(calculateDailyBullets(-0.12, false, config)).toBe(5);
      expect(calculateDailyBullets(-0.14, false, config)).toBe(5);
    });

    it('should put -10% boundary in [-0.10, -0.05) range (4 bullets)', () => {
      expect(calculateDailyBullets(-0.10, false, config)).toBe(4);
    });

    it('should return 6 bullets when PnL < -15%', () => {
      expect(calculateDailyBullets(-0.151, false, config)).toBe(6);
      expect(calculateDailyBullets(-0.20, false, config)).toBe(6);
      expect(calculateDailyBullets(-0.50, false, config)).toBe(6);
    });

    it('should put -15% boundary in [-0.15, -0.10) range (5 bullets)', () => {
      expect(calculateDailyBullets(-0.15, false, config)).toBe(5);
    });
  });

  describe('getBulletSize', () => {
    it('should calculate correct bullet size', () => {
      expect(getBulletSize(100, 30)).toBeCloseTo(3.333, 2);
    });

    it('should return 0 for 0 bullets', () => {
      expect(getBulletSize(100, 0)).toBe(0);
    });
  });

  describe('getRemainingBullets', () => {
    it('should return correct remaining', () => {
      expect(getRemainingBullets(30, 10)).toBe(20);
      expect(getRemainingBullets(30, 30)).toBe(0);
      expect(getRemainingBullets(30, 35)).toBe(0);
    });
  });
});
