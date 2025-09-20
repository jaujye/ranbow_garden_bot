import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env';
import { logger } from '../utils/logger';

export interface EmbeddingOptions {
  model?: string;
  outputDimensionality?: number;
}

class GoogleAIService {
  private client: GoogleGenAI;
  private defaultEmbeddingModel: string = 'text-embedding-004';

  constructor() {
    if (!env.GOOGLE_AI_API_KEY) {
      throw new Error('GOOGLE_AI_API_KEY is required for Google AI service');
    }

    this.client = new GoogleGenAI({
      apiKey: env.GOOGLE_AI_API_KEY,
    });
  }

  /**
   * Generate embedding for a single text
   */
  async generateEmbedding(text: string, options?: EmbeddingOptions): Promise<number[]> {
    try {
      const response = await this.client.models.embedContent({
        model: options?.model || this.defaultEmbeddingModel,
        contents: text,
        config: options?.outputDimensionality ? {
          outputDimensionality: options.outputDimensionality
        } : undefined,
      });

      if (!response.embeddings || response.embeddings.length === 0) {
        throw new Error('No embeddings returned from Google AI');
      }

      return response.embeddings[0].values || [];
    } catch (error) {
      logger.error('Error generating Google AI embedding:', error);
      throw error;
    }
  }

  /**
   * Generate embeddings for multiple texts
   */
  async generateBatchEmbeddings(texts: string[], options?: EmbeddingOptions): Promise<number[][]> {
    try {
      const response = await this.client.models.embedContent({
        model: options?.model || this.defaultEmbeddingModel,
        contents: texts,
        config: options?.outputDimensionality ? {
          outputDimensionality: options.outputDimensionality
        } : undefined,
      });

      if (!response.embeddings || response.embeddings.length === 0) {
        throw new Error('No embeddings returned from Google AI');
      }

      return response.embeddings.map(embedding => embedding.values || []);
    } catch (error) {
      logger.error('Error generating Google AI batch embeddings:', error);
      throw error;
    }
  }

  /**
   * Generate a customer question based on menu item information
   */
  async generateCustomerQuestion(
    itemName: string,
    description: string,
    price: number,
    category?: string
  ): Promise<string> {
    try {
      const prompt = `根據以下菜單項目資訊，生成一個客戶可能會詢問這道菜的自然問題。問題應該要真實且有助於客戶更好地了解這道菜。

菜單項目：
- 名稱：${itemName}
- 描述：${description}
- 價格：$${price}${category ? `\n- 分類：${category}` : ''}

生成一個有助於語意搜尋的客戶問題。專注於食材、製作方式、口味或飲食相關問題。請不要在問題中包含價格。

範例問題：
- "彩虹沙拉裡有什麼食材？"
- "烤鮭魚不含乳製品嗎？"
- "宮保雞丁有多辣？"

只生成問題，不要其他額外文字：`;

      const response = await this.client.models.generateContent({
        model: 'gemini-2.0-flash',
        contents: prompt,
      });

      if (!response.text) {
        throw new Error('No response text from Google AI');
      }

      return response.text.trim().replace(/['"]/g, '');
    } catch (error) {
      logger.error('Error generating customer question:', error);
      throw error;
    }
  }

  /**
   * Check if the service is properly configured
   */
  isConfigured(): boolean {
    return !!env.GOOGLE_AI_API_KEY;
  }
}

export const googleAIService = new GoogleAIService();