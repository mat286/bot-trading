import WebSocket from 'ws';
import { EventEmitter } from 'node:events';
import { createLogger } from '../../utils/logger.js';

const logger = createLogger('bingx-ws');

export interface PriceUpdate {
  symbol: string;
  price: number;
  timestamp: number;
}

export class BingxWebSocket extends EventEmitter {
  private ws: WebSocket | null = null;
  private readonly url: string;
  private subscriptions: string[] = [];
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 10;
  private reconnectDelay = 1000;
  private pingInterval: ReturnType<typeof setInterval> | null = null;
  private isClosing = false;

  constructor(url: string) {
    super();
    this.url = url;
  }

  connect(): void {
    if (this.ws?.readyState === WebSocket.OPEN) return;

    logger.info({ url: this.url }, 'Connecting WebSocket...');
    this.ws = new WebSocket(this.url);

    this.ws.on('open', () => {
      logger.info('WebSocket connected');
      this.reconnectAttempts = 0;
      this.startPing();
      // Re-subscribe after reconnect
      for (const sub of this.subscriptions) {
        this.sendSubscription(sub);
      }
    });

    this.ws.on('message', (rawData: WebSocket.RawData) => {
      try {
        const data = JSON.parse(rawData.toString());
        if (data.ping) {
          this.ws?.send(JSON.stringify({ pong: data.ping }));
          return;
        }
        if (data.dataType?.endsWith('@ticker') && data.data) {
          const update: PriceUpdate = {
            symbol: data.data.s,
            price: parseFloat(data.data.c),
            timestamp: data.data.E || Date.now(),
          };
          this.emit('price', update);
        }
      } catch {
        // Ignore non-JSON messages (e.g. pong)
      }
    });

    this.ws.on('close', () => {
      logger.warn('WebSocket disconnected');
      this.stopPing();
      if (!this.isClosing) {
        this.tryReconnect();
      }
    });

    this.ws.on('error', (err) => {
      logger.error({ error: err.message }, 'WebSocket error');
    });
  }

  subscribeTicker(symbol: string): void {
    const channel = `${symbol}@ticker`;
    if (!this.subscriptions.includes(channel)) {
      this.subscriptions.push(channel);
    }
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.sendSubscription(channel);
    }
  }

  private sendSubscription(channel: string): void {
    const msg = JSON.stringify({
      id: Date.now().toString(),
      reqType: 'sub',
      dataType: channel,
    });
    this.ws?.send(msg);
    logger.debug({ channel }, 'Subscribed to channel');
  }

  private startPing(): void {
    this.stopPing();
    this.pingInterval = setInterval(() => {
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ ping: Date.now() }));
      }
    }, 20_000);
  }

  private stopPing(): void {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
  }

  private tryReconnect(): void {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      logger.error('Max reconnect attempts reached. Giving up.');
      this.emit('disconnected');
      return;
    }

    this.reconnectAttempts++;
    const delay = this.reconnectDelay * Math.pow(2, this.reconnectAttempts - 1);
    logger.info({ attempt: this.reconnectAttempts, delayMs: delay }, 'Reconnecting...');

    setTimeout(() => this.connect(), delay);
  }

  close(): void {
    this.isClosing = true;
    this.stopPing();
    this.ws?.close();
    this.ws = null;
  }

  get connected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }
}
