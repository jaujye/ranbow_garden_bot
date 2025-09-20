import { Request, Response } from 'express';
import { WebhookEvent, MessageEvent, TextEventMessage } from '@line/bot-sdk';
import { lineService } from '../services/lineService';
import { createWorkflow } from '../graph/workflow';
import { HumanMessage } from '@langchain/core/messages';
import { logger } from '../utils/logger';
import { redisService } from '../services/redisService';

export async function handleWebhook(req: Request, res: Response): Promise<void> {
  try {
    const events: WebhookEvent[] = req.body.events;

    if (!events || events.length === 0) {
      res.status(200).send('OK');
      return;
    }

    // Process all events in parallel
    await Promise.all(
      events.map(async (event) => {
        try {
          await processEvent(event);
        } catch (error) {
          logger.error(`Error processing event: ${event.type}`, error);
        }
      })
    );

    res.status(200).send('OK');
  } catch (error) {
    logger.error('Webhook handler error:', error);
    res.status(500).send('Internal Server Error');
  }
}

async function processEvent(event: WebhookEvent): Promise<void> {
  switch (event.type) {
    case 'message':
      await handleMessageEvent(event as MessageEvent);
      break;
    case 'follow':
      await handleFollowEvent(event);
      break;
    case 'unfollow':
      await handleUnfollowEvent(event);
      break;
    default:
      logger.debug(`Unhandled event type: ${event.type}`);
  }
}

async function handleMessageEvent(event: MessageEvent): Promise<void> {
  if (event.message.type !== 'text') {
    await lineService.replyText(
      event.replyToken,
      '抱歉，我目前只能處理文字訊息。請輸入您的問題。'
    );
    return;
  }

  const textMessage = event.message as TextEventMessage;
  const userId = event.source.userId!;
  const userMessage = textMessage.text;
  const replyToken = event.replyToken;

  logger.info(`Received message from user ${userId}: ${userMessage}`);

  try {
    // Create session ID for today
    const sessionId = `session_${userId}_${new Date().toDateString()}`;

    // Get user profile for personalization
    const userProfile = await lineService.getUserProfile(userId);
    const userName = userProfile?.displayName || 'Customer';

    // Create and execute workflow
    const workflow = createWorkflow();

    // Prepare initial state
    const initialState = {
      messages: [new HumanMessage(userMessage)],
      userId,
      sessionId,
      userName,
      queryType: null as 'business_hours' | 'menu' | 'general' | null,
      businessHoursData: null as any,
      menuData: null as any,
      vectorSearchResults: [] as any[],
      conversationHistory: [] as any[],
      lastActivity: new Date(),
    };

    // Execute the workflow
    const config = {
      configurable: {
        thread_id: sessionId,
        userId,
      },
      streamMode: 'values' as const,
    };

    let finalResponse = '';
    let responseData: any = null;

    // Stream through the workflow
    for await (const state of await workflow.stream(initialState, config)) {
      if (state.messages && state.messages.length > 0) {
        const lastMessage = state.messages[state.messages.length - 1];
        if (lastMessage.content) {
          finalResponse = lastMessage.content as string;
        }
      }

      // Capture any structured data for rich messages
      if (state.businessHoursData) {
        responseData = {
          type: 'business_hours',
          data: state.businessHoursData,
        };
      } else if (state.menuData && state.menuData.length > 0) {
        responseData = {
          type: 'menu',
          data: state.menuData,
        };
      }
    }

    // Send response back to LINE
    if (finalResponse || responseData) {
      await sendResponse(replyToken, finalResponse, responseData);
    } else {
      await lineService.replyText(
        replyToken,
        '非常抱歉，我無法處理您的請求。請再試一次。'
      );
    }

    // User session tracking handled by workflow state

  } catch (error) {
    logger.error('Error processing message:', error);
    await lineService.replyMessage(replyToken, lineService.createErrorMessage());
  }
}

async function sendResponse(
  replyToken: string,
  text: string,
  data?: { type: string; data: any }
): Promise<void> {
  const messages: any[] = [];

  // Add text message if available
  if (text) {
    messages.push(lineService.createTextMessage(text));
  }

  // Add rich message based on data type
  if (data) {
    switch (data.type) {
      case 'business_hours':
        if (data.data && Array.isArray(data.data)) {
          messages.push(lineService.createBusinessHoursMessage(data.data));
        }
        break;
      case 'menu':
        if (data.data && Array.isArray(data.data) && data.data.length > 0) {
          messages.push(lineService.createMenuItemsCarousel(data.data));
        }
        break;
    }
  }

  // Ensure we have at least one message
  if (messages.length === 0) {
    messages.push(lineService.createTextMessage('以下是我為您找到的資訊。'));
  }

  // LINE allows max 5 messages per reply
  await lineService.replyMessage(replyToken, messages.slice(0, 5));
}

async function handleFollowEvent(event: WebhookEvent): Promise<void> {
  if (event.source.userId) {
    logger.info(`New follower: ${event.source.userId}`);

    const welcomeMessage = `歡迎來到彩虹花園餐廳！🌈🍽️

我在這裡協助您：
• 📅 營業時間和時程表
• 🍜 菜單資訊和推薦
• ❓ 一般性詢問

今天我可以如何協助您？`;

    try {
      await lineService.pushText(event.source.userId, welcomeMessage);
    } catch (error) {
      logger.error('Error sending welcome message:', error);
    }
  }
}

async function handleUnfollowEvent(event: WebhookEvent): Promise<void> {
  if (event.source.userId) {
    logger.info(`User unfollowed: ${event.source.userId}`);

    // Clean up user data
    try {
      const sessionId = `session_${event.source.userId}_${new Date().toDateString()}`;
      await redisService.delete(sessionId);
      await redisService.delete(`conversation:${event.source.userId}:${new Date().toDateString()}`);
    } catch (error) {
      logger.error('Error cleaning up user data:', error);
    }
  }
}