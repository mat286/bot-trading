import pino from 'pino';
import path from 'node:path';
import fs from 'node:fs';

const LOG_DIR = path.resolve(process.cwd(), 'logs');

function ensureLogDir(): void {
  if (!fs.existsSync(LOG_DIR)) {
    fs.mkdirSync(LOG_DIR, { recursive: true });
  }
}

export function createLogger(name: string, level?: string): pino.Logger {
  const logLevel = level ?? process.env.LOG_LEVEL ?? 'info';
  const isDev = process.env.NODE_ENV !== 'production';

  if (isDev) {
    return pino({
      name,
      level: logLevel,
      transport: {
        target: 'pino-pretty',
        options: {
          colorize: true,
          translateTime: 'SYS:yyyy-mm-dd HH:MM:ss.l',
          ignore: 'pid,hostname',
        },
      },
    });
  }

  ensureLogDir();

  const streams: pino.StreamEntry[] = [
    { level: logLevel as pino.Level, stream: process.stdout },
    {
      level: logLevel as pino.Level,
      stream: fs.createWriteStream(path.join(LOG_DIR, `${name}.log`), {
        flags: 'a',
      }),
    },
    {
      level: 'error',
      stream: fs.createWriteStream(path.join(LOG_DIR, `${name}.error.log`), {
        flags: 'a',
      }),
    },
  ];

  return pino(
    {
      name,
      level: logLevel,
      timestamp: pino.stdTimeFunctions.isoTime,
    },
    pino.multistream(streams),
  );
}

export const logger = createLogger('bot');
