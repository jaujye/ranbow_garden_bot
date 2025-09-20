import { RestaurantBotStateType } from '../state';
import { openaiService } from '../../services/openaiService';
import { redisService } from '../../services/redisService';
import { ToolMessage } from '@langchain/core/messages';
import { logger } from '../../utils/logger';

export async function llmNode(state: RestaurantBotStateType): Promise<Partial<RestaurantBotStateType>> {
  try {
    const {
      queryType,
      businessHoursData,
      menuData,
      conversationHistory,
      userName,
      targetDate,
      targetDateString,
      todayBusinessStatus,
      specialDays
    } = state;
    const lastMessage = state.messages[state.messages.length - 1];
    const userQuery = lastMessage.content as string;

    logger.info(`LLM node processing for ${queryType} query`);

    let response: string;

    switch (queryType) {
      case 'business_hours':
        response = await openaiService.generateBusinessHoursResponse(
          businessHoursData,
          userQuery,
          conversationHistory,
          targetDate,
          targetDateString,
          todayBusinessStatus,
          specialDays
        );
        break;

      case 'menu':
        response = await openaiService.generateMenuResponse(
          menuData,
          userQuery,
          conversationHistory
        );
        break;

      case 'general':
      default:
        response = await openaiService.generateGeneralResponse(
          userQuery,
          conversationHistory
        );
        break;
    }

    // Personalize response with user name if available
    if (userName && userName !== 'Customer') {
      response = personalizeResponse(response, userName);
    }

    // Update conversation history
    const updatedHistory = [
      ...conversationHistory,
      {
        role: 'assistant' as const,
        content: response,
        timestamp: new Date(),
      },
    ];

    // Save updated conversation to Redis
    await redisService.setUserConversation(state.userId, updatedHistory);

    logger.info('LLM response generated successfully');

    return {
      messages: [
        new ToolMessage({
          content: response,
          tool_call_id: 'assistant_response',
        }),
      ],
      responseText: response,
      conversationHistory: updatedHistory,
    };
  } catch (error) {
    logger.error('Error in LLM node:', error);

    const errorResponse = '非常抱歉，我在處理您的請求時遇到問題。請再試一次或直接聯絡餐廳尋求協助。';

    return {
      messages: [
        new ToolMessage({
          content: errorResponse,
          tool_call_id: 'assistant_response',
        }),
      ],
      responseText: errorResponse,
      error: 'Failed to generate response',
    };
  }
}

function personalizeResponse(response: string, userName: string): string {
  // Add personalization touches to the response
  const greetingPatterns = [
    /^(Hello|Hi|Hey)/i,
    /^(Good morning|Good afternoon|Good evening)/i,
  ];

  for (const pattern of greetingPatterns) {
    if (pattern.test(response)) {
      return response.replace(pattern, `$1 ${userName}`);
    }
  }

  // If no greeting pattern found, check if we should add the name
  const shouldAddName = Math.random() > 0.7; // 30% chance to add name
  if (shouldAddName && !response.includes(userName)) {
    // Add name at the beginning if appropriate
    if (response.startsWith('Thank you')) {
      return response.replace('Thank you', `Thank you, ${userName},`);
    }
    if (response.startsWith('I')) {
      return `${userName}, ${response.charAt(0).toLowerCase()}${response.slice(1)}`;
    }
  }

  return response;
}