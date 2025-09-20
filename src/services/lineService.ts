import { messagingApi, middleware, MiddlewareConfig } from '@line/bot-sdk';
import { env } from '../config/env';
import { logger } from '../utils/logger';

const { MessagingApiClient } = messagingApi;

export type TextMessage = messagingApi.TextMessage;
export type FlexMessage = messagingApi.FlexMessage;
export type Message = messagingApi.Message;

class LineService {
  private client: messagingApi.MessagingApiClient;
  private channelSecret: string;
  private channelAccessToken: string;

  constructor() {
    this.channelSecret = env.LINE_CHANNEL_SECRET || '';
    this.channelAccessToken = env.LINE_CHANNEL_ACCESS_TOKEN || '';

    if (!this.channelSecret || !this.channelAccessToken) {
      logger.warn('LINE Bot credentials not configured. Please set LINE_CHANNEL_SECRET and LINE_CHANNEL_ACCESS_TOKEN in .env file');
    }

    this.client = new MessagingApiClient({
      channelAccessToken: this.channelAccessToken,
    });
  }

  getMiddleware(): ReturnType<typeof middleware> {
    const config: MiddlewareConfig = {
      channelSecret: this.channelSecret,
    };
    return middleware(config);
  }

  async replyMessage(replyToken: string, messages: Message | Message[]): Promise<void> {
    try {
      const messageArray = Array.isArray(messages) ? messages : [messages];

      await this.client.replyMessage({
        replyToken,
        messages: messageArray,
      });

      logger.info('Reply sent successfully');
    } catch (error) {
      logger.error('Error sending reply message:', error);
      throw error;
    }
  }

  async replyText(replyToken: string, text: string): Promise<void> {
    const message: TextMessage = {
      type: 'text',
      text,
    };

    await this.replyMessage(replyToken, message);
  }

  async pushMessage(to: string, messages: Message | Message[]): Promise<void> {
    try {
      const messageArray = Array.isArray(messages) ? messages : [messages];

      await this.client.pushMessage({
        to,
        messages: messageArray,
      });

      logger.info('Push message sent successfully');
    } catch (error) {
      logger.error('Error sending push message:', error);
      throw error;
    }
  }

  async pushText(to: string, text: string): Promise<void> {
    const message: TextMessage = {
      type: 'text',
      text,
    };

    await this.pushMessage(to, message);
  }

  async getUserProfile(userId: string): Promise<messagingApi.UserProfileResponse | null> {
    try {
      const profile = await this.client.getProfile(userId);
      return profile;
    } catch (error) {
      logger.error(`Error getting user profile for ${userId}:`, error);
      return null;
    }
  }

  createTextMessage(text: string): TextMessage {
    return {
      type: 'text',
      text,
    };
  }

  createQuickReply(text: string, items: messagingApi.QuickReplyItem[]): TextMessage {
    return {
      type: 'text',
      text,
      quickReply: {
        items,
      },
    };
  }

  createBusinessHoursMessage(hours: any[]): FlexMessage {
    const contents: any[] = hours.map((hour) => ({
      type: 'box',
      layout: 'horizontal',
      contents: [
        {
          type: 'text',
          text: hour.day_of_week,
          size: 'sm',
          color: '#555555',
          flex: 2,
        },
        {
          type: 'text',
          text: hour.is_closed
            ? '休息'
            : hour.open_time_2 && hour.close_time_2
              ? `${hour.open_time} - ${hour.close_time}\n${hour.open_time_2} - ${hour.close_time_2}`
              : `${hour.open_time} - ${hour.close_time}`,
          size: 'sm',
          color: hour.is_closed ? '#FF0000' : '#111111',
          align: 'end',
          flex: 3,
          wrap: true,
        },
      ],
      margin: 'sm',
    }));

    return {
      type: 'flex',
      altText: '營業時間',
      contents: {
        type: 'bubble',
        header: {
          type: 'box',
          layout: 'vertical',
          contents: [
            {
              type: 'text',
              text: '🕐 一般正常營業時間',
              weight: 'bold',
              size: 'lg',
              color: '#1DB446',
            },
          ],
        },
        body: {
          type: 'box',
          layout: 'vertical',
          contents,
          spacing: 'sm',
        },
      },
    };
  }

  createMenuItemsCarousel(items: any[]): FlexMessage {
    const bubbles = items.map((item) => ({
      type: 'bubble' as const,
      hero: item.image_url
        ? {
            type: 'image' as const,
            url: item.image_url,
            size: 'full',
            aspectRatio: '20:13',
            aspectMode: 'cover' as const,
          }
        : undefined,
      body: {
        type: 'box' as const,
        layout: 'vertical' as const,
        contents: [
          {
            type: 'text' as const,
            text: item.name,
            weight: 'bold' as const,
            size: 'lg' as const,
            wrap: true,
          },
          {
            type: 'text' as const,
            text: item.description || '',
            size: 'sm' as const,
            color: '#999999',
            wrap: true,
            maxLines: 3,
          },
          {
            type: 'separator' as const,
            margin: 'md' as const,
          },
          {
            type: 'box' as const,
            layout: 'horizontal' as const,
            contents: [
              {
                type: 'text' as const,
                text: '價格',
                size: 'sm' as const,
                color: '#555555',
                flex: 1,
              },
              {
                type: 'text' as const,
                text: `$${item.price}`,
                size: 'sm' as const,
                color: '#1DB446',
                weight: 'bold' as const,
                align: 'end' as const,
                flex: 1,
              },
            ],
            margin: 'md' as const,
          },
        ],
      },
    }));

    return {
      type: 'flex',
      altText: '菜單項目',
      contents: {
        type: 'carousel',
        contents: bubbles.slice(0, 10), // LINE has a limit of 10 bubbles in a carousel
      },
    };
  }

  createErrorMessage(): TextMessage {
    return {
      type: 'text',
      text: '抱歉，發生了錯誤。請稍後再試。',
    };
  }

  isConfigured(): boolean {
    return !!(this.channelSecret && this.channelAccessToken);
  }
}

export const lineService = new LineService();