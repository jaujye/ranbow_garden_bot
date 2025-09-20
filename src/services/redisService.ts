import { createClient, RedisClientType } from 'redis';
import { env } from '../config/env';
import { logger } from '../utils/logger';

export interface UserConversation {
  userId: string;
  messages: Array<{
    role: 'user' | 'assistant';
    content: string;
    timestamp: Date;
  }>;
  lastActivity: Date;
}

class RedisService {
  private client: RedisClientType;
  private isConnected: boolean = false;

  constructor() {
    this.client = createClient({
      socket: {
        host: env.REDIS_HOST,
        port: env.REDIS_PORT,
      },
      password: env.REDIS_PASSWORD || undefined,
    });

    this.client.on('error', (err) => {
      logger.error('Redis Client Error:', err);
    });

    this.client.on('connect', () => {
      logger.info('Redis Client Connected');
      this.isConnected = true;
    });

    this.client.on('disconnect', () => {
      logger.info('Redis Client Disconnected');
      this.isConnected = false;
    });
  }

  async connect(): Promise<void> {
    if (!this.isConnected) {
      await this.client.connect();
    }
  }

  async disconnect(): Promise<void> {
    if (this.isConnected) {
      await this.client.disconnect();
    }
  }

  // Cache operations
  async get(key: string): Promise<string | null> {
    try {
      await this.connect();
      return await this.client.get(key);
    } catch (error) {
      logger.error(`Error getting key ${key}:`, error);
      return null;
    }
  }

  async set(key: string, value: string): Promise<void> {
    try {
      await this.connect();
      await this.client.set(key, value);
    } catch (error) {
      logger.error(`Error setting key ${key}:`, error);
      throw error;
    }
  }

  async setWithExpiry(key: string, value: string, expirySeconds: number): Promise<void> {
    try {
      await this.connect();
      await this.client.setEx(key, expirySeconds, value);
    } catch (error) {
      logger.error(`Error setting key ${key} with expiry:`, error);
      throw error;
    }
  }

  async delete(key: string): Promise<void> {
    try {
      await this.connect();
      await this.client.del(key);
    } catch (error) {
      logger.error(`Error deleting key ${key}:`, error);
      throw error;
    }
  }

  // User conversation memory operations
  async getUserConversation(userId: string): Promise<UserConversation['messages']> {
    try {
      await this.connect();
      const key = `conversation:${userId}:${new Date().toDateString()}`;
      const data = await this.client.get(key);

      if (!data) {
        return [];
      }

      const conversation: UserConversation = JSON.parse(data);
      return conversation.messages || [];
    } catch (error) {
      logger.error(`Error getting conversation for user ${userId}:`, error);
      return [];
    }
  }

  async setUserConversation(userId: string, messages: UserConversation['messages']): Promise<void> {
    try {
      await this.connect();
      const key = `conversation:${userId}:${new Date().toDateString()}`;
      const conversation: UserConversation = {
        userId,
        messages,
        lastActivity: new Date(),
      };

      // Set with expiry of 25 hours (to ensure it lasts the full day)
      await this.client.setEx(key, 90000, JSON.stringify(conversation));
    } catch (error) {
      logger.error(`Error setting conversation for user ${userId}:`, error);
      throw error;
    }
  }

  // Cleanup operations
  async cleanupOldConversations(beforeDate: Date): Promise<void> {
    try {
      await this.connect();
      const pattern = 'conversation:*';
      const keys = await this.client.keys(pattern);

      for (const key of keys) {
        const data = await this.client.get(key);
        if (data) {
          try {
            const conversation: UserConversation = JSON.parse(data);
            if (new Date(conversation.lastActivity) < beforeDate) {
              await this.client.del(key);
              logger.info(`Cleaned up old conversation: ${key}`);
            }
          } catch (parseError) {
            logger.error(`Error parsing conversation data for ${key}:`, parseError);
          }
        }
      }
    } catch (error) {
      logger.error('Error cleaning up old conversations:', error);
      throw error;
    }
  }

  // LangGraph checkpointer operations
  async getCheckpoint(threadId: string): Promise<any> {
    try {
      await this.connect();
      const key = `checkpoint:${threadId}`;
      const data = await this.client.get(key);
      return data ? JSON.parse(data) : null;
    } catch (error) {
      logger.error(`Error getting checkpoint for thread ${threadId}:`, error);
      return null;
    }
  }

  async setCheckpoint(threadId: string, checkpoint: any): Promise<void> {
    try {
      await this.connect();
      const key = `checkpoint:${threadId}`;
      // Set checkpoint with 24-hour expiry
      await this.client.setEx(key, 86400, JSON.stringify(checkpoint));
    } catch (error) {
      logger.error(`Error setting checkpoint for thread ${threadId}:`, error);
      throw error;
    }
  }

  async cleanupOldCheckpoints(beforeDate: Date): Promise<void> {
    try {
      await this.connect();
      const pattern = 'checkpoint:*';
      const keys = await this.client.keys(pattern);

      for (const key of keys) {
        const data = await this.client.get(key);
        if (data) {
          try {
            const checkpoint = JSON.parse(data);
            // Assuming checkpoint has a timestamp field
            if (checkpoint.timestamp && new Date(checkpoint.timestamp) < beforeDate) {
              await this.client.del(key);
              logger.info(`Cleaned up old checkpoint: ${key}`);
            }
          } catch (parseError) {
            // If no timestamp, check TTL
            const ttl = await this.client.ttl(key);
            if (ttl < 0) {
              await this.client.del(key);
            }
          }
        }
      }
    } catch (error) {
      logger.error('Error cleaning up old checkpoints:', error);
      throw error;
    }
  }

  // Cached data operations
  async getCachedBusinessHours(): Promise<any> {
    try {
      const data = await this.get('cache:business_hours');
      return data ? JSON.parse(data) : null;
    } catch (error) {
      logger.error('Error getting cached business hours:', error);
      return null;
    }
  }

  async setCachedBusinessHours(hours: any): Promise<void> {
    try {
      // Cache for 1 hour
      await this.setWithExpiry('cache:business_hours', JSON.stringify(hours), 3600);
    } catch (error) {
      logger.error('Error setting cached business hours:', error);
      throw error;
    }
  }

  async clearBusinessHoursCache(): Promise<void> {
    try {
      await this.delete('cache:business_hours');
      logger.info('Business hours cache cleared');
    } catch (error) {
      logger.error('Error clearing business hours cache:', error);
      throw error;
    }
  }

  // User session management
  async getUserSession(userId: string): Promise<any> {
    try {
      const sessionId = `session:${userId}:${new Date().toDateString()}`;
      const data = await this.get(sessionId);
      return data ? JSON.parse(data) : null;
    } catch (error) {
      logger.error(`Error getting session for user ${userId}:`, error);
      return null;
    }
  }

  async setUserSession(userId: string, sessionData: any): Promise<void> {
    try {
      const sessionId = `session:${userId}:${new Date().toDateString()}`;
      // Set with expiry of 25 hours
      await this.setWithExpiry(sessionId, JSON.stringify(sessionData), 90000);
    } catch (error) {
      logger.error(`Error setting session for user ${userId}:`, error);
      throw error;
    }
  }
}

export const redisService = new RedisService();