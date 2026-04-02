import type { IExchange } from '../exchange/exchange.interface.js';
import type { StrategyConfig } from '../config/strategy.config.js';
import type { Position } from '../exchange/types.js';
import { StateManager } from './state-manager.js';
import { scheduleCron, scheduleInterval, type ScheduledTask } from './scheduler.js';
import { evaluateStrategy, evaluateDailyBullets, type StrategyState } from '../strategy/strategy-engine.js';
import { INITIAL_TP_STATE } from '../strategy/take-profit.js';
import { assessRisk } from '../risk/risk-engine.js';
import { calculatePositionPnl } from '../services/pnl-calculator.js';
import { calculateEthAccumulation } from '../services/eth-accumulator.js';
import { DebtTracker } from '../services/debt-tracker.js';
import { notificationService } from '../services/notification.js';
import { StateRepository } from '../persistence/repositories/state.repository.js';
import { TradeRepository } from '../persistence/repositories/trade.repository.js';
import { EventRepository } from '../persistence/repositories/event.repository.js';
import { MetricRepository } from '../persistence/repositories/metric.repository.js';
import { createLogger } from '../utils/logger.js';

const logger = createLogger('bot');

export class TradingBot {
  private readonly exchange: IExchange;
  private readonly config: StrategyConfig;
  private readonly symbol: string;
  private readonly stateManager: StateManager;
  private readonly debtTracker: DebtTracker;

  // Repositories
  private readonly stateRepo: StateRepository;
  private readonly tradeRepo: TradeRepository;
  private readonly eventRepo: EventRepository;
  private readonly metricRepo: MetricRepository;

  // Scheduled tasks
  private tasks: ScheduledTask[] = [];
  private running = false;

  constructor(
    exchange: IExchange,
    config: StrategyConfig,
    symbol: string,
  ) {
    this.exchange = exchange;
    this.config = config;
    this.symbol = symbol;
    this.stateManager = new StateManager(symbol, config.bulletsTotal);
    this.debtTracker = new DebtTracker();
    this.stateRepo = new StateRepository();
    this.tradeRepo = new TradeRepository();
    this.eventRepo = new EventRepository();
    this.metricRepo = new MetricRepository();
  }

  // ── Lifecycle ────────────────────────────────

  async start(): Promise<void> {
    logger.info({ symbol: this.symbol }, 'Starting trading bot...');

    // Try to restore state from DB
    await this.tryRestoreState();

    // Configure exchange
    try {
      await this.exchange.setLeverage(this.symbol, this.config.leverage);
      await this.exchange.setMarginMode(this.symbol, 'ISOLATED');
      logger.info({ leverage: this.config.leverage, marginMode: 'ISOLATED' }, 'Exchange configured');
    } catch (error) {
      logger.warn({ error: String(error) }, 'Failed to set exchange config (may already be set)');
    }

    // Start scheduled tasks
    this.tasks.push(
      scheduleInterval('monitor-loop', this.config.loopIntervalMs, () => this.monitorLoop()),
    );

    this.tasks.push(
      scheduleCron('daily-bullets', this.config.dailyBulletsCron, () => this.dailyBulletExecution()),
    );

    this.running = true;
    await notificationService.notifyBotStarted(this.symbol);
    await this.logEvent('BOT_STARTED', { symbol: this.symbol });

    logger.info('Trading bot started');
  }

  async stop(reason: string = 'Manual stop'): Promise<void> {
    logger.info({ reason }, 'Stopping trading bot...');
    this.running = false;

    for (const task of this.tasks) {
      task.stop();
    }
    this.tasks = [];

    await this.persistState();
    await notificationService.notifyBotStopped(reason);
    await this.logEvent('BOT_STOPPED', { reason });

    logger.info('Trading bot stopped');
  }

  // ── Main Monitor Loop (every 10s) ───────────

  private async monitorLoop(): Promise<void> {
    if (!this.running) return;

    try {
      const [price, positions, balance] = await Promise.all([
        this.exchange.getPrice(this.symbol),
        this.exchange.getPositions(this.symbol),
        this.exchange.getBalance(),
      ]);

      const shortPosition = positions.find((p) => p.side === 'SHORT') ?? null;

      // Calculate PnL
      const pnl = calculatePositionPnl(shortPosition, this.config.leverage);
      this.stateManager.updatePnl(pnl.pnlUsdt, pnl.pnlPercent);

      // Update position info
      if (shortPosition) {
        this.stateManager.update({
          positionSize: shortPosition.size,
          averageEntryPrice: shortPosition.entryPrice,
        });
      }

      // Build strategy state
      const state = this.stateManager.current;
      const strategyState: StrategyState = {
        pnlPercent: state.pnlPercent,
        isFirstDay: state.currentDay === 0,
        bulletsFired: state.bulletsFired,
        bulletsTotal: state.bulletsTotal,
        tpState: {
          active: state.tpActive,
          pnlMax: state.pnlMax,
          level: state.tpLevel,
        },
        hedgeActivated: state.hedgeActivated,
        criticalReload40: state.criticalReload40,
        criticalReload60: state.criticalReload60,
        hasOpenPosition: shortPosition !== null && shortPosition.size > 0,
      };

      // Evaluate strategy (TP check)
      const decision = evaluateStrategy(strategyState, this.config);

      // Update TP state
      if (decision.params.tpState) {
        const prevTpActive = state.tpActive;
        const prevTpLevel = state.tpLevel;
        this.stateManager.updateTP(decision.params.tpState);

        // Notify on TP activation or update
        if (!prevTpActive && decision.params.tpState.active) {
          await notificationService.notifyTPActivated(state.pnlPercent, decision.params.tpState.level!);
          await this.logEvent('TP_ACTIVATED', { pnl: state.pnlPercent, level: decision.params.tpState.level });
        } else if (prevTpLevel !== null && decision.params.tpState.level !== null && decision.params.tpState.level > prevTpLevel) {
          await notificationService.notifyTPUpdated(decision.params.tpState.pnlMax, decision.params.tpState.level);
        }
      }

      // Execute decision
      if (decision.action === 'CLOSE_POSITION') {
        await this.executeClosePosition(shortPosition, decision.reason);
      }

      // Risk assessment
      const equityPercent = balance.total > 0 ? (balance.total + balance.unrealizedPnl - balance.total) / balance.total : 0;
      const riskResult = assessRisk(
        shortPosition,
        balance,
        price,
        pnl.pnlPercent,
        this.config.collateralEthUsd, // Simplified: would need actual ETH value
        this.debtTracker.current.amount,
        this.config,
      );

      // Handle risk actions
      for (const action of riskResult.actions) {
        if (action.type === 'CLOSE_ALL') {
          logger.error({ reason: action.reason }, 'RISK: Executing emergency close');
          await this.executeClosePosition(shortPosition, action.reason);
          await this.stop('Risk: ' + action.reason);
          return;
        }
        await notificationService.notifyRiskAlert(riskResult.level, action.reason);
      }

    } catch (error) {
      logger.error({ error: String(error) }, 'Monitor loop error');
      await notificationService.notifyError(`Monitor loop: ${String(error)}`);
    }
  }

  // ── Daily Bullet Execution ───────────────────

  private async dailyBulletExecution(): Promise<void> {
    if (!this.running) return;

    logger.info('Executing daily bullet evaluation');

    try {
      this.stateManager.incrementDay();
      const state = this.stateManager.current;

      if (state.currentDay === 1) {
        this.stateManager.setEntryDate(new Date());
      }

      const strategyState: StrategyState = {
        pnlPercent: state.pnlPercent,
        isFirstDay: state.currentDay === 1,
        bulletsFired: state.bulletsFired,
        bulletsTotal: state.bulletsTotal,
        tpState: {
          active: state.tpActive,
          pnlMax: state.pnlMax,
          level: state.tpLevel,
        },
        hedgeActivated: state.hedgeActivated,
        criticalReload40: state.criticalReload40,
        criticalReload60: state.criticalReload60,
        hasOpenPosition: state.positionSize > 0,
      };

      const decision = evaluateDailyBullets(strategyState, this.config);
      logger.info({ action: decision.action, reason: decision.reason }, 'Daily bullet decision');

      switch (decision.action) {
        case 'FIRE_BULLETS':
          await this.executeBullets(
            decision.params.bulletsToFire!,
            decision.params.bulletSizeUsdt!,
          );
          break;

        case 'CRITICAL_RELOAD':
          await this.executeCriticalReload(
            decision.params.bulletsToFire!,
            decision.params.bulletSizeUsdt!,
            decision.params.marginInjectionUsdt!,
          );
          if (decision.params.criticalFlags) {
            this.stateManager.setCriticalFlags(
              decision.params.criticalFlags.flag40,
              decision.params.criticalFlags.flag60,
            );
          }
          break;

        case 'ACTIVATE_HEDGE':
          this.stateManager.activateHedge();
          await notificationService.notifyHedgeRequired();
          await this.logEvent('HEDGE_ACTIVATION_REQUIRED', { pnl: state.pnlPercent });
          break;
      }

      // Persist state and record daily metrics
      await this.persistState();
      await this.recordDailyMetrics();

      // Send daily summary
      const updated = this.stateManager.current;
      await notificationService.notifyDailySummary({
        day: updated.currentDay,
        pnlPercent: updated.pnlPercent,
        bulletsFired: updated.bulletsFired,
        bulletsRemaining: updated.bulletsRemaining,
        tpActive: updated.tpActive,
        debtActive: updated.debtActive,
      });

      // Check max cycle duration
      if (updated.currentDay >= this.config.maxCycleDays) {
        logger.warn({ day: updated.currentDay, maxDays: this.config.maxCycleDays }, 'Max cycle duration reached');
        await notificationService.notifyRiskAlert('WARNING', `Max cycle duration reached: ${updated.currentDay} days`);
      }

    } catch (error) {
      logger.error({ error: String(error) }, 'Daily bullet execution failed');
      await notificationService.notifyError(`Daily bullets: ${String(error)}`);
    }
  }

  // ── Execution Methods ────────────────────────

  private async executeBullets(count: number, bulletSizeUsdt: number): Promise<void> {
    const price = await this.exchange.getPrice(this.symbol);
    // Calculate quantity in contracts based on USDT amount
    const totalUsdt = count * bulletSizeUsdt;
    const quantity = (totalUsdt * this.config.leverage) / price;

    logger.info({ count, bulletSizeUsdt, totalUsdt, quantity, price }, 'Firing bullets');

    const result = await this.exchange.placeOrder({
      symbol: this.symbol,
      side: 'SELL',
      positionSide: 'SHORT',
      type: 'MARKET',
      quantity,
    });

    this.stateManager.fireBullets(count, totalUsdt);

    await this.tradeRepo.insert({
      cycleId: this.stateManager.current.cycleId,
      symbol: this.symbol,
      side: 'SELL',
      type: 'MARKET',
      quantity: result.executedQuantity,
      price: result.averagePrice,
      fee: result.fee,
      orderId: result.orderId,
      reason: `Bullets: ${count} x ${bulletSizeUsdt.toFixed(2)} USDT`,
      pnlAtTrade: this.stateManager.current.pnlPercent,
    });

    await notificationService.notifyBulletsFired(
      count,
      this.stateManager.current.pnlPercent,
      this.stateManager.current.bulletsRemaining,
    );

    await this.logEvent('BULLETS_FIRED', { count, totalUsdt, price: result.averagePrice });
  }

  private async executeCriticalReload(
    extraBullets: number,
    bulletSizeUsdt: number,
    marginInjectionUsdt: number,
  ): Promise<void> {
    // Fire extra bullets (increase position)
    await this.executeBullets(extraBullets, bulletSizeUsdt);

    // Add margin to position (reduce liquidation risk)
    await this.exchange.addMargin(this.symbol, marginInjectionUsdt, 'SHORT');

    await notificationService.notifyCriticalReload(
      this.stateManager.current.pnlPercent,
      extraBullets,
      marginInjectionUsdt,
    );

    await this.logEvent('CRITICAL_RELOAD', {
      extraBullets,
      marginInjectionUsdt,
      pnl: this.stateManager.current.pnlPercent,
    });
  }

  private async executeClosePosition(position: Position | null, reason: string): Promise<void> {
    if (!position || position.size === 0) return;

    logger.info({ reason, size: position.size, pnl: this.stateManager.current.pnlPercent }, 'Closing position');

    this.stateManager.update({ status: 'CLOSING' });

    const result = await this.exchange.closePosition(this.symbol, 'SHORT');

    const state = this.stateManager.current;
    const profitUsdt = state.pnl;

    await this.tradeRepo.insert({
      cycleId: state.cycleId,
      symbol: this.symbol,
      side: 'BUY',
      type: 'MARKET',
      quantity: result.executedQuantity,
      price: result.averagePrice,
      fee: result.fee,
      orderId: result.orderId,
      reason,
      pnlAtTrade: state.pnlPercent,
    });

    await notificationService.notifyPositionClosed(state.pnlPercent, profitUsdt, reason);

    // Post-close: handle debt and ETH accumulation
    await this.handlePostClose(profitUsdt);

    await this.logEvent('POSITION_CLOSED', { reason, pnl: state.pnlPercent, profit: profitUsdt });

    // Reset for next cycle
    this.stateManager.reset();
  }

  private async handlePostClose(profitUsdt: number): Promise<void> {
    const debt = this.debtTracker.current;

    if (profitUsdt > 0) {
      // Winning trade
      if (debt.status === 'ACTIVE') {
        this.debtTracker.markPendingRepay();
        await notificationService.notifyDebtRepaid(debt.amount);
        await notificationService.notifyRiskAlert('WARNING',
          `Pagar deuda manualmente: ${debt.amount} USDT + intereses`);
      }

      // Calculate ETH accumulation
      const currentPrice = await this.exchange.getPrice(this.symbol);
      const ethCalc = calculateEthAccumulation(
        profitUsdt,
        debt.amount,
        profitUsdt * 0.001, // Estimated fees ~0.1%
        currentPrice,
      );

      await notificationService.send(
        `🪙 *ETH Acumulación*\n` +
        `Profit bruto: ${ethCalc.grossProfit.toFixed(2)} USDT\n` +
        `Deuda: ${ethCalc.debtRepayment.toFixed(2)} USDT\n` +
        `Neto para ETH: ${ethCalc.netForEth.toFixed(2)} USDT\n` +
        `~${ethCalc.estimatedEthAmount.toFixed(6)} ETH`,
      );
    } else {
      // Losing trade / liquidation
      if (debt.status === 'ACTIVE') {
        await notificationService.notifyRiskAlert('WARNING',
          `Posición cerrada con pérdida. Deuda pendiente: ${debt.amount} USDT. Decidir: pagar con ETH o esperar.`);
      }
    }

    this.debtTracker.repay();
  }

  // ── Helpers ──────────────────────────────────

  private async persistState(): Promise<void> {
    try {
      await this.stateRepo.save(this.stateManager.snapshot());
    } catch (error) {
      logger.error({ error: String(error) }, 'Failed to persist state');
    }
  }

  private async tryRestoreState(): Promise<void> {
    try {
      const saved = await this.stateRepo.findLatestActive();
      if (saved) {
        this.stateManager.restore(saved);
        if (saved.debtActive) {
          this.debtTracker.restore('ACTIVE', saved.debtAmount);
        }
        logger.info({ cycleId: saved.cycleId, status: saved.status }, 'State restored from DB');
      }
    } catch (error) {
      logger.warn({ error: String(error) }, 'Could not restore state from DB, starting fresh');
    }
  }

  private async logEvent(type: string, payload: Record<string, unknown>): Promise<void> {
    try {
      await this.eventRepo.insert({
        cycleId: this.stateManager.current.cycleId,
        eventType: type,
        payload,
      });
    } catch (error) {
      logger.error({ error: String(error), type }, 'Failed to log event');
    }
  }

  private async recordDailyMetrics(): Promise<void> {
    try {
      const state = this.stateManager.current;
      await this.metricRepo.insert({
        cycleId: state.cycleId,
        dayNumber: state.currentDay,
        date: new Date().toISOString().split('T')[0],
        pnlPercent: state.pnlPercent,
        bulletsFired: state.bulletsFired,
        capitalDeployed: state.capitalDeployed,
        positionSize: state.positionSize,
        tpActive: state.tpActive,
        debtActive: state.debtActive,
      });
    } catch (error) {
      logger.error({ error: String(error) }, 'Failed to record daily metrics');
    }
  }

  // ── Getters ──────────────────────────────────

  get state() {
    return this.stateManager.current;
  }

  get isRunning() {
    return this.running;
  }
}
