import TelegramBot from 'node-telegram-bot-api';
import { createLogger } from '../utils/logger.js';
import { getEnv } from '../config/env.js';

const logger = createLogger('telegram');

export class NotificationService {
  private bot: TelegramBot | null = null;
  private chatId: string = '';
  private queue: string[] = [];
  private processing = false;
  private readonly minInterval = 1000; // 1 msg/sec to avoid rate limits

  initialize(): void {
    const env = getEnv();
    this.chatId = env.TELEGRAM_CHAT_ID;
    this.bot = new TelegramBot(env.TELEGRAM_BOT_TOKEN);
    logger.info('Telegram notification service initialized');
  }

  // ── Typed notification methods ─────────────

  async notifyBulletsFired(count: number, pnlPercent: number, bulletsRemaining: number): Promise<void> {
    await this.send(
      `🔫 *Balas disparadas: ${count}*\n` +
      `PnL: ${(pnlPercent * 100).toFixed(2)}%\n` +
      `Restantes: ${bulletsRemaining}`,
    );
  }

  async notifyTPActivated(pnlPercent: number, tpLevel: number): Promise<void> {
    await this.send(
      `🎯 *Take Profit ACTIVADO*\n` +
      `PnL actual: ${(pnlPercent * 100).toFixed(2)}%\n` +
      `TP level: ${(tpLevel * 100).toFixed(2)}%`,
    );
  }

  async notifyTPUpdated(pnlMax: number, tpLevel: number): Promise<void> {
    await this.send(
      `📈 *TP actualizado*\n` +
      `PnL máximo: ${(pnlMax * 100).toFixed(2)}%\n` +
      `Nuevo TP: ${(tpLevel * 100).toFixed(2)}%`,
    );
  }

  async notifyPositionClosed(pnlPercent: number, profitUsdt: number, reason: string): Promise<void> {
    const emoji = profitUsdt >= 0 ? '✅' : '❌';
    await this.send(
      `${emoji} *Posición CERRADA*\n` +
      `PnL: ${(pnlPercent * 100).toFixed(2)}%\n` +
      `Profit: ${profitUsdt.toFixed(2)} USDT\n` +
      `Razón: ${reason}`,
    );
  }

  async notifyHedgeRequired(): Promise<void> {
    await this.send(
      `⚡ *ACCIÓN REQUERIDA: Activar Cargador ETH*\n\n` +
      `Se agotaron las balas y el PnL es negativo.\n` +
      `Usar ETH como colateral para pedir 100 USDT prestados.\n` +
      `Inyectar en la posición manualmente.`,
    );
  }

  async notifyDebtActivated(amount: number): Promise<void> {
    await this.send(
      `💰 *Deuda activada*\nMonto: ${amount.toFixed(2)} USDT`,
    );
  }

  async notifyDebtRepaid(amount: number): Promise<void> {
    await this.send(
      `✅ *Deuda pagada*\nMonto: ${amount.toFixed(2)} USDT`,
    );
  }

  async notifyCriticalReload(pnlPercent: number, extraBullets: number, marginUsdt: number): Promise<void> {
    await this.send(
      `🚨 *RECARGA CRÍTICA*\n` +
      `PnL: ${(pnlPercent * 100).toFixed(2)}%\n` +
      `Balas extra: ${extraBullets}\n` +
      `Margen inyectado: ${marginUsdt.toFixed(2)} USDT`,
    );
  }

  async notifyRiskAlert(level: string, details: string): Promise<void> {
    const emoji = level === 'CRITICAL' ? '🛑' : '⚠️';
    await this.send(
      `${emoji} *Alerta de riesgo: ${level}*\n${details}`,
    );
  }

  async notifyDailySummary(summary: {
    day: number;
    pnlPercent: number;
    bulletsFired: number;
    bulletsRemaining: number;
    tpActive: boolean;
    debtActive: boolean;
  }): Promise<void> {
    await this.send(
      `📊 *Resumen diario (Día ${summary.day})*\n` +
      `PnL: ${(summary.pnlPercent * 100).toFixed(2)}%\n` +
      `Balas disparadas: ${summary.bulletsFired}\n` +
      `Balas restantes: ${summary.bulletsRemaining}\n` +
      `TP activo: ${summary.tpActive ? 'Sí' : 'No'}\n` +
      `Deuda activa: ${summary.debtActive ? 'Sí' : 'No'}`,
    );
  }

  async notifyError(error: string): Promise<void> {
    await this.send(`❌ *Error*\n\`\`\`\n${error.slice(0, 500)}\n\`\`\``);
  }

  async notifyBotStarted(symbol: string): Promise<void> {
    await this.send(`🚀 *Bot iniciado*\nPar: ${symbol}\nModo: ${getEnv().NODE_ENV}`);
  }

  async notifyBotStopped(reason: string): Promise<void> {
    await this.send(`🛑 *Bot detenido*\nRazón: ${reason}`);
  }

  // ── Core send with queue ───────────────────

  async send(text: string): Promise<void> {
    this.queue.push(text);
    if (!this.processing) {
      this.processQueue();
    }
  }

  private async processQueue(): Promise<void> {
    this.processing = true;
    while (this.queue.length > 0) {
      const message = this.queue.shift()!;
      try {
        if (this.bot && this.chatId) {
          await this.bot.sendMessage(this.chatId, message, { parse_mode: 'Markdown' });
        }
      } catch (error) {
        logger.error({ error: String(error), message: message.slice(0, 100) }, 'Failed to send Telegram message');
      }
      // Rate limit: wait between messages
      if (this.queue.length > 0) {
        await new Promise((r) => setTimeout(r, this.minInterval));
      }
    }
    this.processing = false;
  }

  close(): void {
    this.bot = null;
  }
}

// Singleton
export const notificationService = new NotificationService();
