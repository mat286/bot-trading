import { describe, it, expect } from 'vitest';
import { evaluateTP, shouldCloseOnTP, INITIAL_TP_STATE, type TPState } from '../../src/strategy/take-profit.js';
import { defaultStrategyConfig } from '../../src/config/strategy.config.js';

describe('TakeProfit', () => {
  const config = defaultStrategyConfig;

  describe('evaluateTP', () => {
    it('should not activate TP when PnL < 20%', () => {
      const result = evaluateTP(0.15, INITIAL_TP_STATE, config);
      expect(result.active).toBe(false);
    });

    it('should activate TP when PnL >= 20%', () => {
      const result = evaluateTP(0.20, INITIAL_TP_STATE, config);
      expect(result.active).toBe(true);
      expect(result.pnlMax).toBe(0.20);
      expect(result.level).toBeCloseTo(0.15, 10); // 20% - 5% = 15%
    });

    it('should set TP level with minimum protection', () => {
      // 20% - 5% = 15% which is the minimum
      const result = evaluateTP(0.20, INITIAL_TP_STATE, config);
      expect(result.level).toBeCloseTo(0.15, 10);
    });

    it('should update PNL_MAX when PnL increases', () => {
      const active: TPState = { active: true, pnlMax: 0.25, level: 0.20 };
      const result = evaluateTP(0.30, active, config);
      expect(result.pnlMax).toBe(0.30);
      expect(result.level).toBe(0.25); // 30% - 5% = 25%
    });

    it('should not reduce PNL_MAX when PnL decreases', () => {
      const active: TPState = { active: true, pnlMax: 0.30, level: 0.25 };
      const result = evaluateTP(0.27, active, config);
      expect(result.pnlMax).toBe(0.30); // unchanged
      expect(result.level).toBe(0.25); // unchanged
    });

    it('should enforce TP minimum of 15%', () => {
      // Edge case: if PNL_MAX were to set TP below 15%
      const active: TPState = { active: true, pnlMax: 0.18, level: 0.15 };
      const result = evaluateTP(0.18, active, config);
      expect(result.level).toBe(0.15); // max(18%-5%, 15%) = 15%
    });

    it('should trail correctly through ascending PnL sequence', () => {
      let state = INITIAL_TP_STATE;

      // PnL goes up: 10%, 20%, 25%, 30%, 28%, 26%
      state = evaluateTP(0.10, state, config);
      expect(state.active).toBe(false);

      state = evaluateTP(0.20, state, config);
      expect(state.active).toBe(true);
      expect(state.level).toBeCloseTo(0.15, 10);

      state = evaluateTP(0.25, state, config);
      expect(state.level).toBe(0.20);

      state = evaluateTP(0.30, state, config);
      expect(state.level).toBe(0.25);

      // PnL drops, TP should not move
      state = evaluateTP(0.28, state, config);
      expect(state.level).toBe(0.25); // still trailing from 30%

      state = evaluateTP(0.26, state, config);
      expect(state.level).toBe(0.25); // still trailing from 30%
    });
  });

  describe('shouldCloseOnTP', () => {
    it('should not close when TP inactive', () => {
      expect(shouldCloseOnTP(0.15, INITIAL_TP_STATE)).toBe(false);
    });

    it('should close when PnL drops to TP level', () => {
      const state: TPState = { active: true, pnlMax: 0.30, level: 0.25 };
      expect(shouldCloseOnTP(0.25, state)).toBe(true);
    });

    it('should close when PnL drops below TP level', () => {
      const state: TPState = { active: true, pnlMax: 0.30, level: 0.25 };
      expect(shouldCloseOnTP(0.22, state)).toBe(true);
    });

    it('should not close when PnL is above TP level', () => {
      const state: TPState = { active: true, pnlMax: 0.30, level: 0.25 };
      expect(shouldCloseOnTP(0.28, state)).toBe(false);
    });
  });
});
