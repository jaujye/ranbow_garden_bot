import { env } from '../config/env';
import { logger } from './logger';
import { openaiService } from '../services/openaiService';

/**
 * Check if a user ID is an admin
 */
export function isAdmin(userId: string): boolean {
  if (!env.ADMIN_USER_IDS) {
    logger.warn('No admin user IDs configured');
    return false;
  }

  const adminIds = env.ADMIN_USER_IDS.split(',').map(id => id.trim());
  const isAdminUser = adminIds.includes(userId);

  logger.debug(`Admin check for user ${userId}: ${isAdminUser}`);
  return isAdminUser;
}

/**
 * Check if a message contains admin commands
 * Only returns true for actual modification commands, not queries
 */
export function isAdminCommand(message: string): boolean {
  const adminKeywords = [
    '設置營業時間',
    '修改營業時間',
    '設定營業時間',
    '更改營業時間',
    '營業時間管理',
    '暫停營業',
    '恢復營業',
    '查看營業設定',
    '營業設定',
    '管理營業時間',
    '營業時間設定',
    '移除特殊日期',
    '取消特殊設定',
    '設為假日',
    '改成假日',
    '設為特殊日',
    '改成特殊日',
    '特殊營業到'
  ];

  // Check for action verbs that indicate modification commands
  const actionPatterns = [
    /設(置|定|為).*(營業時間|假日|特殊日)/,
    /修改.*(營業時間|假日|特殊日)/,
    /更改.*(營業時間|假日|特殊日)/,
    /移除.*(特殊日期|特殊設定)/,
    /取消.*(特殊日期|特殊設定)/,
    /恢復營業/,
    /暫停營業/,
    /(營業時間|特殊日).*(設定|管理)/
  ];

  const lowerMessage = message.toLowerCase();

  // Check for explicit admin keywords
  const hasKeyword = adminKeywords.some(keyword =>
    message.includes(keyword) || lowerMessage.includes(keyword.toLowerCase())
  );

  // Check for action patterns
  const hasActionPattern = actionPatterns.some(pattern => pattern.test(message));

  return hasKeyword || hasActionPattern;
}

/**
 * Parse admin command and extract action and parameters
 */
export function parseAdminCommand(message: string): {
  action: 'set_hours' | 'holiday' | 'resume' | 'view' | 'unknown';
  dayOfWeek?: string;
  openTime?: string;
  closeTime?: string;
  date?: string;
  isClosed?: boolean;
} {
  const msg = message.trim();

  // 設置營業時間 星期一 11:00-19:30
  if (msg.includes('設置營業時間') || msg.includes('設定營業時間') || msg.includes('修改營業時間')) {
    const timePattern = /([星期週][一二三四五六日天])[\s]*(\d{1,2}:\d{2})[\s]*[-~到至]\s*(\d{1,2}:\d{2})/;
    const match = msg.match(timePattern);

    if (match) {
      return {
        action: 'set_hours',
        dayOfWeek: match[1],
        openTime: match[2],
        closeTime: match[3]
      };
    }
  }

  // 休假 2025-01-01 或 休假 星期三
  if (msg.includes('休假') || msg.includes('暫停營業')) {
    const datePattern = /(\d{4}-\d{1,2}-\d{1,2})/;
    const dayPattern = /([星期週][一二三四五六日天])/;

    const dateMatch = msg.match(datePattern);
    const dayMatch = msg.match(dayPattern);

    if (dateMatch) {
      return {
        action: 'holiday',
        date: dateMatch[1]
      };
    } else if (dayMatch) {
      return {
        action: 'set_hours',
        dayOfWeek: dayMatch[1],
        isClosed: true
      };
    }
  }

  // 恢復營業 星期三
  if (msg.includes('恢復營業')) {
    const dayPattern = /([星期週][一二三四五六日天])/;
    const match = msg.match(dayPattern);

    if (match) {
      return {
        action: 'resume',
        dayOfWeek: match[1]
      };
    }
  }

  // 查看營業設定
  if (msg.includes('查看營業設定') || msg.includes('營業設定') || msg.includes('查看營業時間')) {
    return {
      action: 'view'
    };
  }

  return { action: 'unknown' };
}

/**
 * Enhanced admin command parser that uses natural language processing
 */
export async function parseEnhancedAdminCommand(message: string): Promise<{
  action: 'add_special_day' | 'remove_special_day' | 'set_hours' | 'holiday' | 'resume' | 'view' | 'unknown';
  date?: string;
  isHoliday?: boolean;
  reason?: string;
  dayOfWeek?: string;
  openTime?: string;
  closeTime?: string;
  isClosed?: boolean;
  confidence?: number;
  parsedBy?: 'natural_language' | 'regex' | 'fallback';
}> {
  try {
    // First try natural language parsing with OpenAI
    const nlpResult = await openaiService.parseNaturalLanguageAdminCommand(message);

    if (nlpResult.action !== 'unknown' && (nlpResult.confidence || 0) >= 70) {
      logger.info(`Using natural language parsing for admin command: ${message}`);
      return {
        ...nlpResult,
        parsedBy: 'natural_language'
      };
    }

    // Fall back to regex-based parsing
    logger.info(`Falling back to regex parsing for admin command: ${message}`);
    const regexResult = parseAdminCommand(message);

    if (regexResult.action !== 'unknown') {
      return {
        ...regexResult,
        parsedBy: 'regex'
      };
    }

    // If both fail, return unknown with the original NLP attempt if it had some confidence
    if (nlpResult.action !== 'unknown') {
      logger.warn(`Low confidence NLP parsing for: ${message}, confidence: ${nlpResult.confidence}`);
      return {
        ...nlpResult,
        parsedBy: 'fallback'
      };
    }

    return {
      action: 'unknown',
      parsedBy: 'fallback'
    };

  } catch (error) {
    logger.error('Error in enhanced admin command parsing:', error);

    // Fall back to regex parsing on error
    const regexResult = parseAdminCommand(message);
    return {
      ...regexResult,
      parsedBy: 'regex'
    };
  }
}