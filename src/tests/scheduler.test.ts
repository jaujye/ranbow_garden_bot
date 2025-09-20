import { SchedulerService } from '../utils/scheduler';
import { postgresService } from '../services/postgresService';
import { redisService } from '../services/redisService';
import { logger } from '../utils/logger';

// Mock the dependencies
jest.mock('../services/postgresService');
jest.mock('../services/redisService');
jest.mock('../utils/logger');

const mockedPostgresService = postgresService as jest.Mocked<typeof postgresService>;
const mockedRedisService = redisService as jest.Mocked<typeof redisService>;
const mockedLogger = logger as jest.Mocked<typeof logger>;

describe('SchedulerService', () => {
  let schedulerService: SchedulerService;

  beforeEach(() => {
    schedulerService = new SchedulerService();
    jest.clearAllMocks();
  });

  afterEach(() => {
    schedulerService.stop();
  });

  describe('Monthly Business Hours Reset', () => {
    it('should reset business hours to Tuesday-Saturday 11:00-19:30 schedule', async () => {
      // Mock the updateBusinessHours method
      mockedPostgresService.updateBusinessHours = jest.fn().mockResolvedValue({
        id: 1,
        day_of_week: '星期二',
        open_time: '11:00',
        close_time: '19:30',
        is_closed: false,
        created_at: new Date(),
        updated_at: new Date()
      });

      // Mock the delete method for cache clearing
      mockedRedisService.delete = jest.fn().mockResolvedValue(1);

      // Trigger the monthly business hours reset
      await schedulerService.triggerMonthlyBusinessHoursReset();

      // Verify that updateBusinessHours was called for each day
      expect(mockedPostgresService.updateBusinessHours).toHaveBeenCalledTimes(7);

      // Verify the specific calls for each day
      expect(mockedPostgresService.updateBusinessHours).toHaveBeenCalledWith('星期一', '11:00', '19:30', true);  // Monday closed
      expect(mockedPostgresService.updateBusinessHours).toHaveBeenCalledWith('星期二', '11:00', '19:30', false); // Tuesday open
      expect(mockedPostgresService.updateBusinessHours).toHaveBeenCalledWith('星期三', '11:00', '19:30', false); // Wednesday open
      expect(mockedPostgresService.updateBusinessHours).toHaveBeenCalledWith('星期四', '11:00', '19:30', false); // Thursday open
      expect(mockedPostgresService.updateBusinessHours).toHaveBeenCalledWith('星期五', '11:00', '19:30', false); // Friday open
      expect(mockedPostgresService.updateBusinessHours).toHaveBeenCalledWith('星期六', '11:00', '19:30', false); // Saturday open
      expect(mockedPostgresService.updateBusinessHours).toHaveBeenCalledWith('星期日', '11:00', '19:30', true);  // Sunday closed

      // Verify that cache was cleared
      expect(mockedRedisService.delete).toHaveBeenCalledWith('cache:business_hours');

      // Verify logging
      expect(mockedLogger.info).toHaveBeenCalledWith('Manually triggering monthly business hours reset');
      expect(mockedLogger.info).toHaveBeenCalledWith('Starting monthly business hours reset');
      expect(mockedLogger.info).toHaveBeenCalledWith('Cleared business hours cache after reset');
      expect(mockedLogger.info).toHaveBeenCalledWith('Monthly business hours reset completed successfully');
    });

    it('should handle errors gracefully during business hours reset', async () => {
      // Mock updateBusinessHours to throw an error
      const testError = new Error('Database connection failed');
      mockedPostgresService.updateBusinessHours = jest.fn().mockRejectedValue(testError);

      // Trigger the monthly business hours reset
      await schedulerService.triggerMonthlyBusinessHoursReset();

      // Verify error was logged
      expect(mockedLogger.error).toHaveBeenCalledWith('Error during monthly business hours reset:', testError);
    });

    it('should handle cache deletion errors gracefully', async () => {
      // Mock successful updateBusinessHours but failing cache deletion
      mockedPostgresService.updateBusinessHours = jest.fn().mockResolvedValue({
        id: 1,
        day_of_week: '星期二',
        open_time: '11:00',
        close_time: '19:30',
        is_closed: false,
        created_at: new Date(),
        updated_at: new Date()
      });

      const cacheError = new Error('Redis connection failed');
      mockedRedisService.delete = jest.fn().mockRejectedValue(cacheError);

      // Trigger the monthly business hours reset
      await schedulerService.triggerMonthlyBusinessHoursReset();

      // Verify that the operation continues despite cache error
      expect(mockedPostgresService.updateBusinessHours).toHaveBeenCalledTimes(7);
      expect(mockedLogger.error).toHaveBeenCalledWith('Error during monthly business hours reset:', cacheError);
    });
  });

  describe('Scheduler Initialization', () => {
    it('should initialize all scheduled tasks including monthly business hours', async () => {
      await schedulerService.initialize();

      expect(mockedLogger.info).toHaveBeenCalledWith('Daily cleanup task scheduled for midnight');
      expect(mockedLogger.info).toHaveBeenCalledWith('Hourly health check task scheduled');
      expect(mockedLogger.info).toHaveBeenCalledWith('Monthly business hours reset task scheduled for 1st of each month');
      expect(mockedLogger.info).toHaveBeenCalledWith('Scheduler service initialized');
    });

    it('should report running status correctly when all tasks are initialized', async () => {
      await schedulerService.initialize();
      expect(schedulerService.isRunning()).toBe(true);
    });

    it('should stop all tasks including monthly business hours task', async () => {
      // First initialize the scheduler to create the tasks
      await schedulerService.initialize();

      // Clear previous mock calls
      jest.clearAllMocks();

      // Now stop the scheduler
      schedulerService.stop();

      expect(mockedLogger.info).toHaveBeenCalledWith('Daily cleanup task stopped');
      expect(mockedLogger.info).toHaveBeenCalledWith('Hourly health check task stopped');
      expect(mockedLogger.info).toHaveBeenCalledWith('Monthly business hours task stopped');
    });
  });
});