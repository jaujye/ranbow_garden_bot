import { WebhookEvent, MessageEvent, TextEventMessage } from '@line/bot-sdk';

export interface UserMessage {
  userId: string;
  text: string;
  timestamp: Date;
  replyToken: string;
}

export interface BotResponse {
  text: string;
  type: 'text' | 'flex' | 'template';
  data?: any;
}

export interface ConversationContext {
  userId: string;
  sessionId: string;
  messages: Array<{
    role: 'user' | 'assistant' | 'system';
    content: string;
    timestamp: Date;
  }>;
  queryType?: 'business_hours' | 'menu' | 'general';
  metadata?: Record<string, any>;
}

export interface MenuSearchResult {
  items: Array<{
    id: string | number;
    name: string;
    description: string;
    price: number;
    category: string;
    score: number;
  }>;
  query: string;
  timestamp: Date;
}

export interface BusinessHoursInfo {
  today: {
    day: string;
    open_time: string | null;
    close_time: string | null;
    open_time_2?: string | null;
    close_time_2?: string | null;
    is_closed: boolean;
    special_note?: string;
  };
  week: Array<{
    day_of_week: string;
    open_time: string | null;
    close_time: string | null;
    open_time_2?: string | null;
    close_time_2?: string | null;
    is_closed: boolean;
    special_note?: string;
  }>;
}

export type LineWebhookEvent = WebhookEvent;
export type LineMessageEvent = MessageEvent;
export type LineTextMessage = TextEventMessage;

export interface DatabaseConfig {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
}

export interface RedisConfig {
  host: string;
  port: number;
  password?: string;
}

export interface QdrantConfig {
  url: string;
  apiKey?: string;
}

export interface OpenAIConfig {
  apiKey: string;
  model?: string;
  temperature?: number;
  maxTokens?: number;
}

export interface AppConfig {
  port: number;
  env: 'development' | 'production' | 'test';
  line: {
    channelSecret: string;
    channelAccessToken: string;
  };
  database: DatabaseConfig;
  redis: RedisConfig;
  qdrant: QdrantConfig;
  openai: OpenAIConfig;
}