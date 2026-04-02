import { createLogger } from '../utils/logger.js';

const logger = createLogger('debt-tracker');

export type DebtStatus = 'NONE' | 'ACTIVE' | 'PENDING_REPAY';

export interface DebtState {
  status: DebtStatus;
  amount: number;
  activatedAt: Date | null;
}

export class DebtTracker {
  private state: DebtState = {
    status: 'NONE',
    amount: 0,
    activatedAt: null,
  };

  get current(): Readonly<DebtState> {
    return { ...this.state };
  }

  get isActive(): boolean {
    return this.state.status === 'ACTIVE';
  }

  activate(amount: number): void {
    if (this.state.status !== 'NONE') {
      logger.warn({ currentStatus: this.state.status }, 'Debt already active, ignoring activation');
      return;
    }
    this.state = {
      status: 'ACTIVE',
      amount,
      activatedAt: new Date(),
    };
    logger.info({ amount }, 'Debt activated');
  }

  markPendingRepay(): void {
    if (this.state.status !== 'ACTIVE') return;
    this.state.status = 'PENDING_REPAY';
    logger.info({ amount: this.state.amount }, 'Debt marked for repayment');
  }

  repay(): void {
    logger.info({ amount: this.state.amount }, 'Debt repaid');
    this.state = { status: 'NONE', amount: 0, activatedAt: null };
  }

  restore(status: DebtStatus, amount: number): void {
    this.state = {
      status,
      amount,
      activatedAt: status !== 'NONE' ? new Date() : null,
    };
  }
}
