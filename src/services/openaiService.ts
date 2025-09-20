import { ChatOpenAI } from '@langchain/openai';
import { OpenAIEmbeddings } from '@langchain/openai';
import { env } from '../config/env';
import { logger } from '../utils/logger';
import { HumanMessage, SystemMessage, AIMessage } from '@langchain/core/messages';

export interface ChatOptions {
  systemPrompt: string;
  userMessage: string;
  contextData?: string;
  conversationHistory?: Array<{
    role: 'user' | 'assistant';
    content: string;
  }>;
  temperature?: number;
  maxTokens?: number;
}

class OpenAIService {
  private chatModel: ChatOpenAI;
  private embeddings: OpenAIEmbeddings;
  private modelName: string = 'gpt-4.1-nano'; // Using gpt-4o-mini as gpt-4.1-nano doesn't exist

  constructor() {
    this.chatModel = new ChatOpenAI({
      openAIApiKey: env.OPENAI_API_KEY,
      modelName: this.modelName,
      temperature: 0.7,
      maxTokens: 500,
    });

    this.embeddings = new OpenAIEmbeddings({
      openAIApiKey: env.OPENAI_API_KEY,
      modelName: 'text-embedding-ada-002',
    });
  }

  async generateResponse(options: ChatOptions): Promise<string> {
    try {
      const messages = [];

      // Add system message
      messages.push(new SystemMessage(options.systemPrompt));

      // Add context data if provided
      if (options.contextData) {
        messages.push(new SystemMessage(`上下文資料：${options.contextData}`));
      }

      // Add conversation history if provided
      if (options.conversationHistory && options.conversationHistory.length > 0) {
        for (const msg of options.conversationHistory) {
          if (msg.role === 'user') {
            messages.push(new HumanMessage(msg.content));
          } else {
            messages.push(new AIMessage(msg.content));
          }
        }
      }

      // Add current user message
      messages.push(new HumanMessage(options.userMessage));

      // Create a new model instance with custom parameters if provided
      const model = new ChatOpenAI({
        openAIApiKey: env.OPENAI_API_KEY,
        modelName: this.modelName,
        temperature: options.temperature ?? 0.7,
        maxTokens: options.maxTokens ?? 500,
      });

      // Generate response
      const response = await model.invoke(messages);

      return response.content as string;
    } catch (error) {
      logger.error('Error generating OpenAI response:', error);
      throw error;
    }
  }

  async classifyIntent(prompt: string): Promise<string> {
    try {
      const response = await this.chatModel.invoke([
        new SystemMessage(
          '你是餐廳聊天機器人的分類器。' +
          '將用戶訊息分類為以下類別之一：' +
          '"admin"、"business_hours"、"menu" 或 "general"。' +
          '只回應分類名稱，不要其他內容。'
        ),
        new HumanMessage(prompt),
      ]);

      const classification = (response.content as string).trim().toLowerCase();

      // Validate the classification
      if (!['admin', 'business_hours', 'menu', 'general'].includes(classification)) {
        logger.warn(`Invalid classification: ${classification}, defaulting to 'general'`);
        return 'general';
      }

      return classification;
    } catch (error) {
      logger.error('Error classifying intent:', error);
      return 'general'; // Default to general if classification fails
    }
  }

  async generateEmbedding(text: string): Promise<number[]> {
    try {
      const embedding = await this.embeddings.embedQuery(text);
      return embedding;
    } catch (error) {
      logger.error('Error generating embedding:', error);
      throw error;
    }
  }

  async generateBatchEmbeddings(texts: string[]): Promise<number[][]> {
    try {
      const embeddings = await this.embeddings.embedDocuments(texts);
      return embeddings;
    } catch (error) {
      logger.error('Error generating batch embeddings:', error);
      throw error;
    }
  }

  /**
   * Get current date/time in Taiwan timezone for display
   */
  private getTaiwanDateTime(): string {
    const now = new Date();
    const taiwanTime = new Date(now.getTime() + (8 * 60 * 60 * 1000));
    const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
    const weekday = weekdays[taiwanTime.getDay()];

    return `${taiwanTime.getFullYear()}/${(taiwanTime.getMonth() + 1).toString().padStart(2, '0')}/${taiwanTime.getDate().toString().padStart(2, '0')} ${weekday} ${taiwanTime.toTimeString().split(' ')[0]}`;
  }

  async generateBusinessHoursResponse(
    businessHours: any,
    userQuery: string,
    conversationHistory?: any[],
    targetDate?: string,
    targetDateString?: string,
    businessStatus?: any,
    specialDays?: any[]
  ): Promise<string> {
    // Get target date weekday for clarity
    let targetWeekday = '';
    if (targetDate) {
      const date = new Date(targetDate + 'T00:00:00.000Z');
      const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
      targetWeekday = weekdays[date.getDay()];
    }

    const systemPrompt = `你是一位樂於助人的餐廳助理，負責提供營業時間資訊。
回應請簡潔友善。
當前台灣時間：${this.getTaiwanDateTime()}

${targetDate && targetDateString ? `
詢問的目標日期：${targetDate} (${targetDateString}, ${targetWeekday})
目標日期營業狀態：${businessStatus ? JSON.stringify(businessStatus) : '未知'}
` : ''}

${specialDays && specialDays.length > 0 ? `特殊日期設定：${JSON.stringify(specialDays)}` : ''}

重要提醒：請根據「目標日期營業狀態」和「特殊日期設定」來回答，而不是僅看營業時間表。如果目標日期有特殊設定（如休息日），請以特殊設定為準。`;

    const contextData = JSON.stringify(businessHours);

    return await this.generateResponse({
      systemPrompt,
      userMessage: userQuery,
      contextData,
      conversationHistory,
      temperature: 0.5, // Lower temperature for factual information
    });
  }

  async generateMenuResponse(
    menuItems: any[],
    userQuery: string,
    conversationHistory?: any[]
  ): Promise<string> {
    const systemPrompt = `你是一位專業的餐廳助理，協助客戶處理菜單相關詢問。
根據可用的菜單項目提供有用的推薦。
對食物保持熱忱，並在被詢問時提供相關詳細資訊，如食材、過敏原或烹調方法。
如果被問及價格，請務必包含價格資訊。`;

    const contextData = JSON.stringify(
      menuItems.map((item) => ({
        name: item.name,
        description: item.description,
        price: item.price,
        category: item.category,
        allergens: item.allergens,
      }))
    );

    return await this.generateResponse({
      systemPrompt,
      userMessage: userQuery,
      contextData,
      conversationHistory,
      temperature: 0.7,
    });
  }

  async generateGeneralResponse(
    userQuery: string,
    conversationHistory?: any[]
  ): Promise<string> {
    const systemPrompt = `你是彩虹花園餐廳友善且樂於助人的客戶服務助理。
你可以協助處理：
- 餐廳的一般性詢問
- 訂位資訊（建議客戶致電訂位）
- 飲食限制和特殊需求
- 活動主辦和外燴服務
- 地點和聯絡資訊

請保持溫暖、專業和樂於助人的態度。如果你不清楚具體資訊，請禮貌地建議客戶直接聯絡餐廳。`;

    return await this.generateResponse({
      systemPrompt,
      userMessage: userQuery,
      conversationHistory,
      temperature: 0.8,
    });
  }

  async parseNaturalLanguageAdminCommand(message: string): Promise<{
    action: 'add_special_day' | 'remove_special_day' | 'set_hours' | 'view' | 'unknown';
    date?: string;
    isHoliday?: boolean;
    reason?: string;
    dayOfWeek?: string;
    openTime?: string;
    closeTime?: string;
    confidence?: number;
  }> {
    try {
      // Get current date context
      const now = new Date();
      const currentDate = now.toISOString().split('T')[0]; // YYYY-MM-DD
      const currentYear = now.getFullYear();
      const currentMonth = now.getMonth() + 1;
      const currentDay = now.getDate();

      const systemPrompt = `你是一個專門解析管理員營業時間命令的AI助理。
分析用戶的自然語言輸入，並提取結構化的命令資訊。

當前日期上下文：
- 今天日期：${currentDate}
- 當前年份：${currentYear}
- 當前月份：${currentMonth}月
- 當前日期：${currentDay}號

支援的命令類型：
1. add_special_day - 添加特殊日期（假日或特殊營業日）
2. remove_special_day - 移除特殊日期設定
3. set_hours - 設置常規營業時間
4. view - 查看營業設定

請分析以下訊息並以JSON格式回覆，只回應JSON，不要其他內容：

{
  "action": "命令類型",
  "date": "YYYY-MM-DD格式的日期（如果適用）",
  "isHoliday": true/false（true表示假日，false表示營業日），
  "reason": "原因說明（如果有提到）",
  "dayOfWeek": "星期幾（如果適用）",
  "openTime": "開始時間（HH:MM格式，如果適用）",
  "closeTime": "結束時間（HH:MM格式，如果適用）",
  "confidence": 0-100的信心度
}

月份和日期解析範例（基於當前日期 ${currentDate}）：
- "明天" → "${this.calculateRelativeDate(now, 1)}"
- "後天" → "${this.calculateRelativeDate(now, 2)}"
- "今天" → "${currentDate}"
- "10月15日" → "${currentYear}-10-15"（當前年份）
- "這個月的20號" → "${currentYear}-${currentMonth.toString().padStart(2, '0')}-20"
- "下個月5號" → "${this.calculateNextMonthDate(now, 5)}"

特殊日期類型判斷：
- 包含"假日"、"休息"、"關閉"、"不營業" → isHoliday: true
- 包含"營業"、"開放"、"特殊營業" → isHoliday: false`;

      const response = await this.chatModel.invoke([
        new SystemMessage(systemPrompt),
        new HumanMessage(`請解析這個管理員命令：${message}`)
      ]);

      const responseText = (response.content as string).trim();

      // Extract JSON from response (remove any markdown formatting)
      const jsonMatch = responseText.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        logger.warn('No JSON found in OpenAI response');
        return { action: 'unknown' };
      }

      const parsedCommand = JSON.parse(jsonMatch[0]);

      // Validate and sanitize the response
      const validActions = ['add_special_day', 'remove_special_day', 'set_hours', 'view', 'unknown'];
      if (!validActions.includes(parsedCommand.action)) {
        parsedCommand.action = 'unknown';
      }

      // Ensure confidence is between 0-100
      if (parsedCommand.confidence && (parsedCommand.confidence < 0 || parsedCommand.confidence > 100)) {
        parsedCommand.confidence = 50;
      }

      // Post-process and validate date if present
      if (parsedCommand.date) {
        parsedCommand.date = this.validateAndFormatDate(parsedCommand.date);
      }

      logger.info(`Parsed admin command: ${JSON.stringify(parsedCommand)}`);
      return parsedCommand;

    } catch (error) {
      logger.error('Error parsing natural language admin command:', error);
      return { action: 'unknown' };
    }
  }

  /**
   * Calculate relative date (tomorrow, day after tomorrow, etc.)
   */
  private calculateRelativeDate(baseDate: Date, daysToAdd: number): string {
    const targetDate = new Date(baseDate);
    targetDate.setDate(targetDate.getDate() + daysToAdd);
    return targetDate.toISOString().split('T')[0];
  }

  /**
   * Calculate next month date
   */
  private calculateNextMonthDate(baseDate: Date, day: number): string {
    const targetDate = new Date(baseDate);
    targetDate.setMonth(targetDate.getMonth() + 1);
    targetDate.setDate(day);
    return targetDate.toISOString().split('T')[0];
  }

  /**
   * Validate and format date string
   */
  private validateAndFormatDate(dateStr: string): string {
    try {
      // Try to parse the date
      const date = new Date(dateStr);

      // Check if it's a valid date
      if (isNaN(date.getTime())) {
        logger.warn(`Invalid date format: ${dateStr}`);
        return '';
      }

      // Return in YYYY-MM-DD format
      return date.toISOString().split('T')[0];
    } catch (error) {
      logger.error(`Error validating date: ${dateStr}`, error);
      return '';
    }
  }

  async summarizeConversation(messages: any[]): Promise<string> {
    try {
      const conversationText = messages
        .map((msg) => `${msg.role}: ${msg.content}`)
        .join('\n');

      const response = await this.chatModel.invoke([
        new SystemMessage(
          '用2-3句簡潔的話總結以下對話。' +
          '專注於討論的主要話題和分享的重要資訊。'
        ),
        new HumanMessage(conversationText),
      ]);

      return response.content as string;
    } catch (error) {
      logger.error('Error summarizing conversation:', error);
      return '對話摘要無法取得';
    }
  }
}

export const openaiService = new OpenAIService();