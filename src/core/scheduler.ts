import cron from 'node-cron';
import { createLogger } from '../utils/logger.js';

const logger = createLogger('scheduler');

export interface ScheduledTask {
  name: string;
  stop: () => void;
}

/**
 * Schedule a recurring task using cron syntax.
 */
export function scheduleCron(
  name: string,
  cronExpression: string,
  fn: () => Promise<void>,
): ScheduledTask {
  const task = cron.schedule(cronExpression, async () => {
    logger.info({ task: name }, `Executing scheduled task`);
    try {
      await fn();
    } catch (error) {
      logger.error({ task: name, error: String(error) }, 'Scheduled task failed');
    }
  });

  logger.info({ task: name, cron: cronExpression }, 'Task scheduled');

  return {
    name,
    stop: () => {
      task.stop();
      logger.info({ task: name }, 'Task stopped');
    },
  };
}

/**
 * Schedule a recurring task at a fixed interval.
 */
export function scheduleInterval(
  name: string,
  intervalMs: number,
  fn: () => Promise<void>,
): ScheduledTask {
  let running = true;

  const loop = async () => {
    while (running) {
      try {
        await fn();
      } catch (error) {
        logger.error({ task: name, error: String(error) }, 'Interval task failed');
      }
      if (running) {
        await new Promise((r) => setTimeout(r, intervalMs));
      }
    }
  };

  loop(); // start immediately

  logger.info({ task: name, intervalMs }, 'Interval task started');

  return {
    name,
    stop: () => {
      running = false;
      logger.info({ task: name }, 'Interval task stopped');
    },
  };
}
