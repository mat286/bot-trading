export interface BulletRule {
  minPnl: number;
  maxPnl: number;
  bullets: number;
}

export interface CriticalReloadRule {
  pnlThreshold: number;
  extraBullets: number;
  marginBullets: number;
}

export interface StrategyConfig {
  /** Capital dedicado a la estrategia SHORT (USDT) */
  capitalStrategy: number;
  /** Capital en ETH como colateral (USD equivalente) */
  collateralEthUsd: number;
  /** Apalancamiento del SHORT */
  leverage: number;
  /** Número total de balas disponibles */
  bulletsTotal: number;
  /** Deuda máxima permitida (USDT) */
  debtMax: number;

  // Take Profit
  /** PnL% mínimo para activar TP dinámico */
  tpActivation: number;
  /** Distancia de trailing desde PNL_MAX */
  tpTrailingDistance: number;
  /** TP mínimo absoluto (nunca cerrar por debajo de esto) */
  tpMinimum: number;

  // Stop Loss
  /** Stop loss global sobre equity total */
  stopLossGlobal: number;
  /** Ratio mínimo de colateral (alerta si cae debajo) */
  collateralRatioMin: number;

  // Balas por PnL
  bulletsFirstDay: number;
  bulletRules: BulletRule[];

  // Recargas críticas
  criticalReloadRules: CriticalReloadRule[];

  // Timing
  /** Intervalo del loop principal en ms */
  loopIntervalMs: number;
  /** Hora UTC para el disparo diario de balas (formato cron) */
  dailyBulletsCron: string;
  /** Duración máxima de un ciclo en días */
  maxCycleDays: number;
}

export const defaultStrategyConfig: StrategyConfig = {
  capitalStrategy: 100,
  collateralEthUsd: 100,
  leverage: 5,
  bulletsTotal: 30,
  debtMax: 100,

  tpActivation: 0.20,
  tpTrailingDistance: 0.05,
  tpMinimum: 0.15,

  stopLossGlobal: -0.50,
  collateralRatioMin: 1.5,

  bulletsFirstDay: 3,
  bulletRules: [
    { minPnl: 0.05, maxPnl: Infinity, bullets: 1 },
    { minPnl: 0.00, maxPnl: 0.05, bullets: 2 },
    { minPnl: -0.05, maxPnl: 0.00, bullets: 3 },
    { minPnl: -0.10, maxPnl: -0.05, bullets: 4 },
    { minPnl: -0.15, maxPnl: -0.10, bullets: 5 },
    { minPnl: -Infinity, maxPnl: -0.15, bullets: 6 },
  ],

  criticalReloadRules: [
    { pnlThreshold: -0.60, extraBullets: 6, marginBullets: 6 },
    { pnlThreshold: -0.40, extraBullets: 3, marginBullets: 3 },
  ],

  loopIntervalMs: 10_000,
  dailyBulletsCron: '0 0 * * *', // 00:00 UTC
  maxCycleDays: 45,
};
