import express, { Request, Response } from 'express';
import { lineService } from './services/lineService';
import { handleWebhook } from './controllers/webhookController';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { setupDailyCleanup, stopScheduler } from './utils/scheduler';
import { postgresService } from './services/postgresService';
import { redisService } from './services/redisService';
import { qdrantService } from './services/qdrantService';
import { logger } from './utils/logger';
import { env } from './config/env';

// Create Express app
const app = express();

// Health check endpoint (should be before LINE middleware)
app.get('/health', async (_req: Request, res: Response) => {
  try {
    // Check Redis connection
    await redisService.set('health:check', new Date().toISOString());
    const redisOk = await redisService.get('health:check');

    const health = {
      status: 'ok',
      timestamp: new Date().toISOString(),
      services: {
        redis: !!redisOk,
        line: lineService.isConfigured(),
      },
      environment: env.NODE_ENV,
    };

    res.json(health);
  } catch (error) {
    logger.error('Health check failed:', error);
    res.status(503).json({
      status: 'error',
      timestamp: new Date().toISOString(),
      error: 'Service unavailable',
    });
  }
});

// Welcome endpoint
app.get('/', (_req: Request, res: Response) => {
  res.json({
    service: 'Rainbow Garden Restaurant LINE Bot',
    version: '1.0.0',
    status: 'running',
    endpoints: {
      webhook: '/webhook',
      health: '/health',
    },
  });
});

// LINE webhook endpoint with middleware
// The LINE middleware will handle signature validation and body parsing
if (lineService.isConfigured()) {
  app.post('/webhook', lineService.getMiddleware(), handleWebhook);
  logger.info('LINE webhook endpoint configured at /webhook');
} else {
  logger.warn('LINE Bot not configured. Please set LINE_CHANNEL_SECRET and LINE_CHANNEL_ACCESS_TOKEN');
  app.post('/webhook', (_req: Request, res: Response) => {
    res.status(503).json({
      error: 'Service not configured',
      message: 'LINE Bot credentials not configured',
    });
  });
}

// 404 handler (must be after all routes)
app.use(notFoundHandler);

// Global error handler (must be last)
app.use(errorHandler);

// Initialize services
async function initializeServices(): Promise<void> {
  try {
    logger.info('Initializing services...');

    // Connect to Redis
    await redisService.connect();
    logger.info('Redis connected');

    // Initialize PostgreSQL tables
    await postgresService.initialize();
    logger.info('PostgreSQL initialized');

    // Initialize Qdrant collections
    await qdrantService.initialize();
    logger.info('Qdrant initialized');

    // Setup scheduled tasks
    await setupDailyCleanup();
    logger.info('Scheduler initialized');

    logger.info('All services initialized successfully');
  } catch (error) {
    logger.error('Failed to initialize services:', error);
    throw error;
  }
}

// Graceful shutdown
async function gracefulShutdown(signal: string): Promise<void> {
  logger.info(`${signal} received, starting graceful shutdown...`);

  try {
    // Stop accepting new requests
    server.close(() => {
      logger.info('HTTP server closed');
    });

    // Stop scheduler
    stopScheduler();
    logger.info('Scheduler stopped');

    // Disconnect from databases
    await redisService.disconnect();
    logger.info('Redis disconnected');

    await postgresService.close();
    logger.info('PostgreSQL disconnected');

    logger.info('Graceful shutdown completed');
    process.exit(0);
  } catch (error) {
    logger.error('Error during graceful shutdown:', error);
    process.exit(1);
  }
}

// Handle process termination signals
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
  logger.error('Uncaught Exception:', error);
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled Rejection at:', promise, 'reason:', reason);
  process.exit(1);
});

// Start server
// Parse command line arguments for port
const args = process.argv.slice(2);
const portArg = args.find(arg => arg.startsWith('--port'));
const cliPort = portArg ? parseInt(portArg.split('=')[1] || args[args.indexOf(portArg) + 1]) : null;

const PORT = cliPort || env.PORT || 3000;
let server: any;

async function startServer(): Promise<void> {
  try {
    // Initialize services first
    await initializeServices();

    // Start Express server
    server = app.listen(PORT, () => {
      logger.info(`Rainbow Garden LINE Bot server running on port ${PORT}`);
      logger.info(`Environment: ${env.NODE_ENV}`);
      logger.info(`Webhook URL: http://localhost:${PORT}/webhook`);

      if (!lineService.isConfigured()) {
        logger.warn('⚠️  LINE Bot credentials not configured. Please set environment variables.');
      } else {
        logger.info('✅ LINE Bot configured and ready');
      }
    });
  } catch (error) {
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
}

// Start the application
if (require.main === module) {
  startServer();
}

export { app, startServer };
