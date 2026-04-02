import { describe, it, expect } from 'vitest';
import { evaluateCriticalReload, getCriticalReloadFlag } from '../../src/strategy/critical-reload.js';
import { defaultStrategyConfig } from '../../src/config/strategy.config.js';

describe('CriticalReload', () => {
  const config = defaultStrategyConfig;

  describe('evaluateCriticalReload', () => {
    it('should return null when PnL is above thresholds', () => {
      expect(evaluateCriticalReload(-0.30, false, false, config)).toBeNull();
      expect(evaluateCriticalReload(-0.10, false, false, config)).toBeNull();
      expect(evaluateCriticalReload(0.10, false, false, config)).toBeNull();
    });

    it('should trigger -40% reload', () => {
      const result = evaluateCriticalReload(-0.40, false, false, config);
      expect(result).not.toBeNull();
      expect(result!.extraBullets).toBe(3);
      expect(result!.marginInjectionUsdt).toBeCloseTo(3 * (100 / 30), 1);
    });

    it('should trigger -60% reload', () => {
      const result = evaluateCriticalReload(-0.60, false, false, config);
      expect(result).not.toBeNull();
      expect(result!.extraBullets).toBe(6);
      expect(result!.marginInjectionUsdt).toBeCloseTo(6 * (100 / 30), 1);
    });

    it('should not re-trigger -40% if already triggered', () => {
      const result = evaluateCriticalReload(-0.42, true, false, config);
      expect(result).toBeNull();
    });

    it('should not re-trigger -60% if already triggered', () => {
      const result = evaluateCriticalReload(-0.65, false, true, config);
      // -65% hits -60% first (sorted most severe first), but that's already triggered
      // Then it hits -40% which hasn't been triggered
      expect(result).not.toBeNull();
      expect(result!.extraBullets).toBe(3); // falls through to -40% rule
    });

    it('should return null if both thresholds already triggered', () => {
      const result = evaluateCriticalReload(-0.70, true, true, config);
      expect(result).toBeNull();
    });
  });

  describe('getCriticalReloadFlag', () => {
    it('should set flag40 at -40%', () => {
      const flags = getCriticalReloadFlag(-0.40);
      expect(flags.flag40).toBe(true);
      expect(flags.flag60).toBe(false);
    });

    it('should set both flags at -60%', () => {
      const flags = getCriticalReloadFlag(-0.60);
      expect(flags.flag40).toBe(true);
      expect(flags.flag60).toBe(true);
    });

    it('should set no flags above -40%', () => {
      const flags = getCriticalReloadFlag(-0.30);
      expect(flags.flag40).toBe(false);
      expect(flags.flag60).toBe(false);
    });
  });
});
