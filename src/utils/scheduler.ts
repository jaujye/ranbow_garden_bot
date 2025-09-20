import * as cron from 'node-cron';
import { redisService } from '../services/redisService';
import { postgresService } from '../services/postgresService';
import { logger } from './logger';

export class SchedulerService {
  private dailyCleanupTask: cron.ScheduledTask | null = null;
  private hourlyHealthCheckTask: cron.ScheduledTask | null = null;
  private monthlyBusinessHoursTask: cron.ScheduledTask | null = null;

  /**
   * Initialize all scheduled tasks
   */
  async initialize(): Promise<void> {
    this.setupDailyCleanup();
    this.setupHourlyHealthCheck();
    this.setupMonthlyBusinessHours();
    logger.info('Scheduler service initialized');
  }

  /**
   * Setup daily cleanup task at midnight
   */
  private setupDailyCleanup(): void {
    // Run every day at midnight (00:00)
    this.dailyCleanupTask = cron.schedule(
      '0 0 * * *',
      async () => {
        await this.performDailyCleanup();
      },
      {
        scheduled: true,
        timezone: 'Asia/Taipei', // Adjust to your restaurant's timezone
      }
    );

    logger.info('Daily cleanup task scheduled for midnight');
  }

  /**
   * Setup hourly health check
   */
  private setupHourlyHealthCheck(): void {
    // Run every hour at the 30-minute mark
    this.hourlyHealthCheckTask = cron.schedule(
      '30 * * * *',
      async () => {
        await this.performHealthCheck();
      },
      {
        scheduled: true,
      }
    );

    logger.info('Hourly health check task scheduled');
  }

  /**
   * Setup monthly business hours reset on the 1st day of each month
   */
  private setupMonthlyBusinessHours(): void {
    // Run on the 1st day of every month at 00:00
    this.monthlyBusinessHoursTask = cron.schedule(
      '0 0 1 * *',
      async () => {
        await this.performMonthlyBusinessHoursReset();
      },
      {
        scheduled: true,
        timezone: 'Asia/Taipei',
      }
    );

    logger.info('Monthly business hours reset task scheduled for 1st of each month');
  }

  /**
   * Perform daily cleanup of old conversations and sessions
   */
  private async performDailyCleanup(): Promise<void> {
    try {
      logger.info('Starting daily cleanup task');

      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      yesterday.setHours(23, 59, 59, 999);

      // Clean up old conversation histories
      await redisService.cleanupOldConversations(yesterday);
      logger.info('Cleaned up old conversation histories');

      // Clean up old checkpoints
      await redisService.cleanupOldCheckpoints(yesterday);
      logger.info('Cleaned up old checkpoints');

      // Clear cached business hours to force refresh
      await redisService.delete('cache:business_hours');
      logger.info('Cleared business hours cache');

      // Log cleanup statistics
      const stats = await this.getCleanupStatistics();
      logger.info('Daily cleanup completed', stats);

    } catch (error) {
      logger.error('Error during daily cleanup:', error);
    }
  }

  /**
   * Perform health check on all services
   */
  private async performHealthCheck(): Promise<void> {
    try {
      logger.debug('Performing health check');

      const healthStatus = {
        redis: false,
        timestamp: new Date(),
      };

      // Check Redis connection
      try {
        await redisService.set('health:check', new Date().toISOString());
        const value = await redisService.get('health:check');
        healthStatus.redis = !!value;
      } catch (error) {
        logger.error('Redis health check failed:', error);
      }

      if (!healthStatus.redis) {
        logger.warn('Health check detected issues:', healthStatus);
      } else {
        logger.debug('Health check passed');
      }

    } catch (error) {
      logger.error('Error during health check:', error);
    }
  }

  /**
   * Perform monthly business hours reset to Tuesday-Saturday 11:00-19:30
   */
  private async performMonthlyBusinessHoursReset(): Promise<void> {
    try {
      logger.info('Starting monthly business hours reset');

      // Define standard business hours (Tuesday to Saturday 11:00-19:30)
      const standardHours = [
        { day: '星期一', open: '11:00', close: '19:30', closed: true },  // Monday closed
        { day: '星期二', open: '11:00', close: '19:30', closed: false }, // Tuesday open
        { day: '星期三', open: '11:00', close: '19:30', closed: false }, // Wednesday open
        { day: '星期四', open: '11:00', close: '19:30', closed: false }, // Thursday open
        { day: '星期五', open: '11:00', close: '19:30', closed: false }, // Friday open
        { day: '星期六', open: '11:00', close: '19:30', closed: false }, // Saturday open
        { day: '星期日', open: '11:00', close: '19:30', closed: true },  // Sunday closed
      ];

      // Update each day's business hours
      for (const hours of standardHours) {
        await postgresService.updateBusinessHours(hours.day, hours.open, hours.close, hours.closed);
        logger.debug(`Updated business hours for ${hours.day}: ${hours.closed ? 'Closed' : `${hours.open}-${hours.close}`}`);
      }

      // Clear cached business hours to force refresh
      await redisService.delete('cache:business_hours');
      logger.info('Cleared business hours cache after reset');

      logger.info('Monthly business hours reset completed successfully');

    } catch (error) {
      logger.error('Error during monthly business hours reset:', error);
    }
  }

  /**
   * Get cleanup statistics
   */
  private async getCleanupStatistics(): Promise<any> {
    // This would typically query Redis for statistics
    // For now, return a simple object
    return {
      timestamp: new Date(),
      conversationsCleaned: 0,
      checkpointsCleaned: 0,
    };
  }

  /**
   * Stop all scheduled tasks
   */
  stop(): void {
    if (this.dailyCleanupTask) {
      this.dailyCleanupTask.stop();
      logger.info('Daily cleanup task stopped');
    }

    if (this.hourlyHealthCheckTask) {
      this.hourlyHealthCheckTask.stop();
      logger.info('Hourly health check task stopped');
    }

    if (this.monthlyBusinessHoursTask) {
      this.monthlyBusinessHoursTask.stop();
      logger.info('Monthly business hours task stopped');
    }
  }

  /**
   * Manually trigger daily cleanup (for testing)
   */
  async triggerDailyCleanup(): Promise<void> {
    logger.info('Manually triggering daily cleanup');
    await this.performDailyCleanup();
  }

  /**
   * Manually trigger monthly business hours reset (for testing)
   */
  async triggerMonthlyBusinessHoursReset(): Promise<void> {
    logger.info('Manually triggering monthly business hours reset');
    await this.performMonthlyBusinessHoursReset();
  }

  /**
   * Check if scheduler is running
   */
  isRunning(): boolean {
    return !!(this.dailyCleanupTask && this.hourlyHealthCheckTask && this.monthlyBusinessHoursTask);
  }
}

// Export singleton instance
export const schedulerService = new SchedulerService();

// Export setup function for easier integration
export async function setupDailyCleanup(): Promise<void> {
  await schedulerService.initialize();
}

// Cleanup function for graceful shutdown
export function stopScheduler(): void {
  schedulerService.stop();
}