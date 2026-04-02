import { EventEmitter } from 'node:events';
import { v4 as uuidv4 } from 'uuid';
import type { TPState } from '../strategy/take-profit.js';
import { INITIAL_TP_STATE } from '../strategy/take-profit.js';
import { createLogger } from '../utils/logger.js';

const logger = createLogger('state-manager');

// ── Types ──────────────────────────────────────

export type BotStatus = 'IDLE' | 'ACTIVE' | 'CLOSING' | 'STOPPED';

export interface BotState {
  cycleId: string;
  symbol: string;
  status: BotStatus;
  entryDate: Date | null;
  currentDay: number;
  pnl: number;          // Unrealized PnL in USDT
  pnlPercent: number;   // PnL as percentage
  pnlMax: number;       // Highest PnL % reached
  tpActive: boolean;
  tpLevel: number | null;
  bulletsTotal: number;
  bulletsFired: number;
  bulletsRemaining: number;
  debtActive: boolean;
  debtAmount: number;
  hedgeActivated: boolean;
  criticalReload40: boolean;
  criticalReload60: boolean;
  positionSize: number;       // Current position size in contracts/units
  averageEntryPrice: number;
  capitalDeployed: number;    // Total USDT deployed so far
  lastUpdated: Date;
}

export type BotStateUpdate = Partial<Omit<BotState, 'cycleId' | 'lastUpdated'>>;

// ── State Manager ──────────────────────────────

export class StateManager extends EventEmitter {
  private state: BotState;

  constructor(symbol: string, bulletsTotal: number) {
    super();
    this.state = this.createInitialState(symbol, bulletsTotal);
  }

  private createInitialState(symbol: string, bulletsTotal: number): BotState {
    return {
      cycleId: uuidv4(),
      symbol,
      status: 'IDLE',
      entryDate: null,
      currentDay: 0,
      pnl: 0,
      pnlPercent: 0,
      pnlMax: 0,
      tpActive: false,
      tpLevel: null,
      bulletsTotal,
      bulletsFired: 0,
      bulletsRemaining: bulletsTotal,
      debtActive: false,
      debtAmount: 0,
      hedgeActivated: false,
      criticalReload40: false,
      criticalReload60: false,
      positionSize: 0,
      averageEntryPrice: 0,
      capitalDeployed: 0,
      lastUpdated: new Date(),
    };
  }

  get current(): Readonly<BotState> {
    return { ...this.state };
  }

  update(changes: BotStateUpdate): void {
    const previous = { ...this.state };
    Object.assign(this.state, changes, { lastUpdated: new Date() });

    // Update computed fields
    this.state.bulletsRemaining = this.state.bulletsTotal - this.state.bulletsFired;

    logger.debug({ changes }, 'State updated');
    this.emit('stateChange', this.state, previous);
  }

  updateTP(tpState: TPState): void {
    this.update({
      tpActive: tpState.active,
      tpLevel: tpState.level,
      pnlMax: tpState.pnlMax,
    });
  }

  updatePnl(pnlUsdt: number, pnlPercent: number): void {
    this.update({ pnl: pnlUsdt, pnlPercent });
  }

  fireBullets(count: number, capitalUsdt: number): void {
    this.update({
      bulletsFired: this.state.bulletsFired + count,
      capitalDeployed: this.state.capitalDeployed + capitalUsdt,
      status: 'ACTIVE',
    });
  }

  activateDebt(amount: number): void {
    this.update({
      debtActive: true,
      debtAmount: amount,
    });
  }

  deactivateDebt(): void {
    this.update({
      debtActive: false,
      debtAmount: 0,
    });
  }

  activateHedge(): void {
    this.update({ hedgeActivated: true });
  }

  setCriticalFlags(flag40: boolean, flag60: boolean): void {
    this.update({
      criticalReload40: this.state.criticalReload40 || flag40,
      criticalReload60: this.state.criticalReload60 || flag60,
    });
  }

  incrementDay(): void {
    this.update({ currentDay: this.state.currentDay + 1 });
  }

  setEntryDate(date: Date): void {
    if (!this.state.entryDate) {
      this.update({ entryDate: date });
    }
  }

  reset(symbol?: string): void {
    logger.info({ previousCycleId: this.state.cycleId }, 'Resetting state for new cycle');
    this.state = this.createInitialState(
      symbol ?? this.state.symbol,
      this.state.bulletsTotal,
    );
    this.emit('reset', this.state);
  }

  /**
   * Return a serializable snapshot for persistence.
   */
  snapshot(): BotState {
    return { ...this.state };
  }

  /**
   * Restore state from a persisted snapshot (e.g., after crash recovery).
   */
  restore(saved: BotState): void {
    this.state = {
      ...saved,
      entryDate: saved.entryDate ? new Date(saved.entryDate) : null,
      lastUpdated: new Date(saved.lastUpdated),
    };
    logger.info({ cycleId: this.state.cycleId, status: this.state.status }, 'State restored');
    this.emit('restored', this.state);
  }
}
