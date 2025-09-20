import { RestaurantBotStateType } from '../state';
import { openaiService } from '../../services/openaiService';
import { redisService } from '../../services/redisService';
import { logger } from '../../utils/logger';

export async function entryNode(state: RestaurantBotStateType): Promise<Partial<RestaurantBotStateType>> {
  try {
    // Get the last message from the user
    const lastMessage = state.messages[state.messages.length - 1];
    const userMessage = lastMessage.content as string;

    logger.info(`Entry node processing: ${userMessage}`);

    // Load conversation history from Redis
    const conversationHistory = await redisService.getUserConversation(state.userId);

    // Classify the user's intent
    const classificationPrompt = `
分析以下餐廳聊天機器人的客戶訊息並進行分類。

訊息：「${userMessage}」

分類規則：
- "admin"：僅限管理員的資料修改命令，包含動作詞的設定、修改、管理指令
  範例：「設置營業時間 星期一 10:00-21:00」、「修改營業時間」、「設為假日」、「恢復營業」、「移除特殊日期」
  ❌ 不包括查詢：「明天有營業嗎？」、「什麼時候營業？」、「查看營業時間」

- "business_hours"：關於營業時間、打烊時間、假日、營業時程的查詢問題
  範例：「你們什麼時候營業？」、「幾點關門？」、「星期天有營業嗎？」、「明天有營業嗎？」、「今天有開嗎？」、「查看營業時間」
  ✅ 重點：包含時間相關的疑問詞或查詢語氣

- "menu"：關於食物項目、菜餚、價格、食材、推薦、飲食選項的問題
  範例：「菜單有什麼？」、「有素食選項嗎？」、「義大利麵多少錢？」、「你推薦什麼？」

- "general"：問候、訂位、地點、聯絡資訊、抱怨或其他一般性詢問
  範例：「你好」、「可以訂位嗎？」、「你們在哪裡？」、「謝謝」

關鍵判斷：
- 如果包含疑問詞（什麼、幾點、有沒有、嗎、呢）→ 通常是查詢，不是admin
- 如果包含動作詞（設置、修改、設為、改成）→ 可能是admin
- 如果只是詢問時間相關資訊 → business_hours

只返回分類名稱。`;

    const classification = await openaiService.classifyIntent(classificationPrompt);

    logger.info(`Message classified as: ${classification}`);

    // Update conversation history
    const updatedHistory = [
      ...conversationHistory,
      {
        role: 'user' as const,
        content: userMessage,
        timestamp: new Date(),
      },
    ];

    // Save updated conversation to Redis
    await redisService.setUserConversation(state.userId, updatedHistory);

    return {
      queryType: classification as 'business_hours' | 'menu' | 'general' | 'admin',
      conversationHistory: updatedHistory,
      lastActivity: new Date(),
    };
  } catch (error) {
    logger.error('Error in entry node:', error);
    return {
      queryType: 'general',
      error: 'Failed to classify message',
    };
  }
}