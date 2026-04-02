import { describe, it, expect } from 'vitest';
import { shouldActivateHedge } from '../../src/strategy/hedge-manager.js';

describe('HedgeManager', () => {
  describe('shouldActivateHedge', () => {
    it('should activate when bullets=0 and PnL<0', () => {
      expect(shouldActivateHedge(0, -0.10, false)).toBe(true);
    });

    it('should not activate if bullets remain', () => {
      expect(shouldActivateHedge(5, -0.10, false)).toBe(false);
    });

    it('should not activate if PnL >= 0', () => {
      expect(shouldActivateHedge(0, 0.05, false)).toBe(false);
      expect(shouldActivateHedge(0, 0, false)).toBe(false);
    });

    it('should not activate if already activated', () => {
      expect(shouldActivateHedge(0, -0.10, true)).toBe(false);
    });
  });
});
