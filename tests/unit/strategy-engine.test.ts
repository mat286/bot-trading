import { describe, it, expect } from 'vitest';
import { evaluateStrategy, evaluateDailyBullets, type StrategyState } from '../../src/strategy/strategy-engine.js';
import { INITIAL_TP_STATE } from '../../src/strategy/take-profit.js';
import { defaultStrategyConfig } from '../../src/config/strategy.config.js';

describe('StrategyEngine', () => {
  const config = defaultStrategyConfig;

  function makeState(overrides: Partial<StrategyState> = {}): StrategyState {
    return {
      pnlPercent: 0,
      isFirstDay: false,
      bulletsFired: 0,
      bulletsTotal: 30,
      tpState: INITIAL_TP_STATE,
      hedgeActivated: false,
      criticalReload40: false,
      criticalReload60: false,
      hasOpenPosition: true,
      ...overrides,
    };
  }

  describe('evaluateStrategy (TP check)', () => {
    it('should HOLD when PnL is neutral', () => {
      const decision = evaluateStrategy(makeState({ pnlPercent: 0 }), config);
      expect(decision.action).toBe('HOLD');
    });

    it('should activate TP at 20% but not close', () => {
      const decision = evaluateStrategy(makeState({ pnlPercent: 0.20 }), config);
      expect(decision.action).toBe('HOLD'); // TP activates but doesn't trigger close yet
      expect(decision.params.tpState?.active).toBe(true);
    });

    it('should CLOSE when PnL drops to TP level', () => {
      const state = makeState({
        pnlPercent: 0.25,
        tpState: { active: true, pnlMax: 0.30, level: 0.25 },
      });
      const decision = evaluateStrategy(state, config);
      expect(decision.action).toBe('CLOSE_POSITION');
    });
  });

  describe('evaluateDailyBullets', () => {
    it('should fire 3 bullets on first day', () => {
      const state = makeState({ isFirstDay: true });
      const decision = evaluateDailyBullets(state, config);
      expect(decision.action).toBe('FIRE_BULLETS');
      expect(decision.params.bulletsToFire).toBe(3);
    });

    it('should fire 6 bullets when PnL < -15%', () => {
      const state = makeState({ pnlPercent: -0.20, bulletsFired: 3 });
      const decision = evaluateDailyBullets(state, config);
      expect(decision.action).toBe('FIRE_BULLETS');
      expect(decision.params.bulletsToFire).toBe(6);
    });

    it('should limit bullets to remaining count', () => {
      const state = makeState({ pnlPercent: -0.20, bulletsFired: 28, bulletsTotal: 30 });
      const decision = evaluateDailyBullets(state, config);
      expect(decision.action).toBe('FIRE_BULLETS');
      expect(decision.params.bulletsToFire).toBe(2); // only 2 remaining
    });

    it('should trigger ACTIVATE_HEDGE when no bullets and PnL < 0', () => {
      const state = makeState({ bulletsFired: 30, bulletsTotal: 30, pnlPercent: -0.10 });
      const decision = evaluateDailyBullets(state, config);
      expect(decision.action).toBe('ACTIVATE_HEDGE');
    });

    it('should trigger CRITICAL_RELOAD at -40%', () => {
      const state = makeState({ pnlPercent: -0.42, bulletsFired: 15 });
      const decision = evaluateDailyBullets(state, config);
      expect(decision.action).toBe('CRITICAL_RELOAD');
      expect(decision.params.bulletsToFire).toBe(3);
      expect(decision.params.marginInjectionUsdt).toBeGreaterThan(0);
    });

    it('should HOLD when no bullets and PnL >= 0', () => {
      const state = makeState({ bulletsFired: 30, bulletsTotal: 30, pnlPercent: 0.05 });
      const decision = evaluateDailyBullets(state, config);
      expect(decision.action).toBe('HOLD');
    });
  });
});
