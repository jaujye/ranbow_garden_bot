import { RestaurantBotStateType } from '../state';
import { postgresService } from '../../services/postgresService';
import { redisService } from '../../services/redisService';
import { logger } from '../../utils/logger';

/**
 * Get current date in Taiwan timezone (UTC+8)
 */
function getTaiwanDate(): Date {
  const now = new Date();
  // Convert to Taiwan time (UTC+8)
  const taiwanTime = new Date(now.getTime() + (8 * 60 * 60 * 1000));
  // Use the Taiwan date string to create a proper date
  const taiwanDateStr = taiwanTime.toISOString().split('T')[0];
  return new Date(taiwanDateStr + 'T00:00:00.000Z');
}

/**
 * Parse date from user query
 */
function parseDateFromQuery(query: string): Date {
  // Use Taiwan local time to avoid timezone issues
  const today = getTaiwanDate();
  const lowerQuery = query.toLowerCase();

  // Handle relative dates
  if (lowerQuery.includes('明天') || lowerQuery.includes('tomorrow')) {
    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);
    return tomorrow;
  }

  if (lowerQuery.includes('後天') || lowerQuery.includes('day after tomorrow')) {
    const dayAfterTomorrow = new Date(today);
    dayAfterTomorrow.setDate(today.getDate() + 2);
    return dayAfterTomorrow;
  }

  if (lowerQuery.includes('今天') || lowerQuery.includes('today')) {
    return today;
  }

  // Handle "下週" (next week) with weekdays - must be processed before date patterns
  if (lowerQuery.includes('下週') || lowerQuery.includes('下周')) {
    // Map for converting Chinese/Arabic numerals to weekday numbers
    const nextWeekMappings = {
      '一': 1, '1': 1, 'monday': 1,
      '二': 2, '2': 2, 'tuesday': 2,
      '三': 3, '3': 3, 'wednesday': 3,
      '四': 4, '4': 4, 'thursday': 4,
      '五': 5, '5': 5, 'friday': 5,
      '六': 6, '6': 6, 'saturday': 6,
      '日': 0, '天': 0, '0': 0, '7': 0, 'sunday': 0
    };

    for (const [weekdayKey, targetDay] of Object.entries(nextWeekMappings)) {
      if (lowerQuery.includes('下週' + weekdayKey) || lowerQuery.includes('下周' + weekdayKey)) {
        const currentDay = today.getDay();
        const targetDate = new Date(today);

        // In Taiwan, "next week" typically means the week starting from next Monday
        // Calculate days to next Monday first
        const daysToMonday = currentDay === 0 ? 1 : 8 - currentDay;

        // Then calculate days from Monday to target day
        let daysFromMonday;
        if (targetDay === 0) {
          daysFromMonday = 6; // Sunday is 6 days after Monday
        } else {
          daysFromMonday = targetDay - 1; // Tuesday is 1, Wednesday is 2, etc.
        }

        targetDate.setDate(today.getDate() + daysToMonday + daysFromMonday);
        return targetDate;
      }
    }
  }

  // Handle specific dates like "9/20", "09/20", "2025/9/20"
  const datePatterns = [
    /(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/, // 2025/9/20 or 2025-9-20
    /(\d{1,2})[\/\-](\d{1,2})(?![\/\-])/ // 9/20 or 9-20 (not followed by another slash)
  ];

  for (const pattern of datePatterns) {
    const match = query.match(pattern);
    if (match) {
      if (match.length === 4) {
        // Full date with year
        const year = parseInt(match[1]);
        const month = parseInt(match[2]) - 1; // JS months are 0-indexed
        const day = parseInt(match[3]);
        return new Date(year, month, day);
      } else if (match.length === 3) {
        // Month/day without year, assume current year
        const month = parseInt(match[1]) - 1; // JS months are 0-indexed
        const day = parseInt(match[2]);
        const targetDate = new Date(today.getFullYear(), month, day);

        // If the date has already passed this year, assume next year
        if (targetDate < today) {
          targetDate.setFullYear(today.getFullYear() + 1);
        }

        return targetDate;
      }
    }
  }

  // Handle weekdays (current week)
  const weekdays = {
    '星期一': 1, '星期二': 2, '星期三': 3, '星期四': 4, '星期五': 5, '星期六': 6, '星期日': 0,
    '週一': 1, '週二': 2, '週三': 3, '週四': 4, '週五': 5, '週六': 6, '週日': 0,
    'monday': 1, 'tuesday': 2, 'wednesday': 3, 'thursday': 4, 'friday': 5, 'saturday': 6, 'sunday': 0
  };

  for (const [weekday, targetDay] of Object.entries(weekdays)) {
    if (lowerQuery.includes(weekday)) {
      const currentDay = today.getDay();
      const daysUntilTarget = (targetDay - currentDay + 7) % 7;
      const targetDate = new Date(today);
      targetDate.setDate(today.getDate() + (daysUntilTarget === 0 ? 7 : daysUntilTarget));
      return targetDate;
    }
  }

  // Default to today if no specific date found
  return today;
}

export async function businessHoursNode(state: RestaurantBotStateType): Promise<Partial<RestaurantBotStateType>> {
  try {
    logger.info('Business hours node processing');

    // Get user's query message to parse the target date
    const lastMessage = state.messages[state.messages.length - 1];
    const userQuery = lastMessage.content as string;

    // Parse the target date from user's query
    const targetDate = parseDateFromQuery(userQuery);
    logger.info(`Parsed target date from query "${userQuery}": ${targetDate.toISOString().split('T')[0]}`);

    // Check Redis cache first
    let businessHours = await redisService.getCachedBusinessHours();

    if (!businessHours) {
      logger.info('Cache miss, fetching from database');

      // Query PostgreSQL database
      businessHours = await postgresService.getBusinessHours();

      // If no business hours in database, use default hours
      if (!businessHours || businessHours.length === 0) {
        logger.warn('No business hours found in database, using defaults');
        businessHours = getDefaultBusinessHours();
      }

      // Cache for 1 hour
      await redisService.setCachedBusinessHours(businessHours);
      logger.info('Business hours cached');
    } else {
      logger.info('Business hours retrieved from cache');
    }

    // Get business status for the target date (not just today)
    const targetBusinessStatus = await postgresService.isBusinessDayForDate(targetDate);

    // Get special days for the current month for context
    const currentDate = getTaiwanDate();
    const startOfMonth = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
    const endOfMonth = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0);
    const specialDays = await postgresService.getSpecialDaysInRange(startOfMonth, endOfMonth);

    // Format special days to avoid timezone issues
    const formattedSpecialDays = specialDays.map(day => {
      let formattedDate: string;
      if (typeof day.date === 'string') {
        formattedDate = day.date;
      } else {
        // Handle timezone offset: PostgreSQL returns dates as local midnight
        // but JavaScript converts to UTC, causing date shift
        const date = day.date as Date;
        const localYear = date.getFullYear();
        const localMonth = (date.getMonth() + 1).toString().padStart(2, '0');
        const localDate = date.getDate().toString().padStart(2, '0');
        formattedDate = `${localYear}-${localMonth}-${localDate}`;
      }

      return {
        ...day,
        date: formattedDate,
        created_at: undefined, // Remove to reduce noise in LLM context
        updated_at: undefined  // Remove to reduce noise in LLM context
      };
    });

    logger.info(`Target date (${targetDate.toISOString().split('T')[0]}) business status: ${JSON.stringify(targetBusinessStatus)}`);

    return {
      businessHoursData: businessHours,
      todayBusinessStatus: targetBusinessStatus, // This will be the status for the target date
      specialDays: formattedSpecialDays,
      currentDate: currentDate.toISOString().split('T')[0],
      targetDate: targetDate.toISOString().split('T')[0], // Add target date for LLM context
      targetDateString: formatDateString(targetDate)
    };
  } catch (error) {
    logger.error('Error in business hours node:', error);
    return {
      businessHoursData: getDefaultBusinessHours(),
      todayBusinessStatus: { isBusinessDay: false, reason: '系統錯誤' },
      error: 'Failed to fetch business hours',
    };
  }
}

/**
 * Format date to readable Chinese string
 */
function formatDateString(date: Date): string {
  const today = getTaiwanDate();

  // Compare dates by their date strings to avoid timezone/time issues
  const todayDateStr = today.toISOString().split('T')[0];
  const targetDateStr = date.toISOString().split('T')[0];

  if (targetDateStr === todayDateStr) {
    return '今天';
  }

  // Calculate difference in days using date objects without time
  const todayDate = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const targetDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffTime = targetDate.getTime() - todayDate.getTime();
  const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));

  if (diffDays === 1) {
    return '明天';
  } else if (diffDays === 2) {
    return '後天';
  } else if (diffDays === -1) {
    return '昨天';
  } else {
    const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
    const weekday = weekdays[date.getDay()];
    const month = date.getMonth() + 1;
    const day = date.getDate();
    return `${month}月${day}日 (${weekday})`;
  }
}

/**
 * Get business status for a specific date (exported for use in other modules)
 */
export async function getBusinessStatusForDate(date: Date): Promise<{
  isBusinessDay: boolean;
  hours?: {
    openTime: string;
    closeTime: string;
    openTime2?: string;
    closeTime2?: string;
  };
  reason?: string;
  isSpecialDay?: boolean;
}> {
  try {
    const businessStatus = await postgresService.isBusinessDayForDate(date);

    // Check if this date has a special day override
    const specialDay = await postgresService.getSpecialDay(date);

    return {
      ...businessStatus,
      isSpecialDay: !!specialDay
    };
  } catch (error) {
    logger.error('Error getting business status for date:', error);
    return {
      isBusinessDay: false,
      reason: '系統錯誤'
    };
  }
}

/**
 * Check if restaurant is currently open
 */
export async function isCurrentlyOpen(): Promise<{
  isOpen: boolean;
  status: string;
  nextChange?: string;
}> {
  try {
    const now = new Date();
    const businessStatus = await getBusinessStatusForDate(now);

    if (!businessStatus.isBusinessDay) {
      return {
        isOpen: false,
        status: `今日休息${businessStatus.reason ? ` (${businessStatus.reason})` : ''}`
      };
    }

    if (!businessStatus.hours) {
      return {
        isOpen: false,
        status: '營業時間未設定'
      };
    }

    const currentTime = now.toTimeString().slice(0, 5); // HH:MM format
    const { openTime, closeTime, openTime2, closeTime2 } = businessStatus.hours;

    // Check first time period
    if (openTime && closeTime && currentTime >= openTime && currentTime <= closeTime) {
      return {
        isOpen: true,
        status: `營業中 (${openTime}-${closeTime}${openTime2 && closeTime2 ? `, ${openTime2}-${closeTime2}` : ''})`,
        nextChange: `${closeTime} 結束營業`
      };
    }

    // Check second time period (if exists)
    if (openTime2 && closeTime2 && currentTime >= openTime2 && currentTime <= closeTime2) {
      return {
        isOpen: true,
        status: `營業中 (${openTime}-${closeTime}, ${openTime2}-${closeTime2})`,
        nextChange: `${closeTime2} 結束營業`
      };
    }

    // Check if we're before opening time
    if (openTime && currentTime < openTime) {
      return {
        isOpen: false,
        status: `尚未營業 (${openTime} 開始營業)`,
        nextChange: `${openTime} 開始營業`
      };
    }

    // Check if we're between the two time periods
    if (openTime && closeTime && openTime2 && currentTime > closeTime && currentTime < openTime2) {
      return {
        isOpen: false,
        status: `休息時間 (${openTime2} 恢復營業)`,
        nextChange: `${openTime2} 恢復營業`
      };
    }

    // We're after all business hours
    const timeDisplay = openTime2 && closeTime2
      ? `${openTime}-${closeTime}, ${openTime2}-${closeTime2}`
      : `${openTime}-${closeTime}`;

    return {
      isOpen: false,
      status: `已結束營業 (營業時間 ${timeDisplay})`
    };
  } catch (error) {
    logger.error('Error checking if currently open:', error);
    return {
      isOpen: false,
      status: '無法確認營業狀態'
    };
  }
}

function getDefaultBusinessHours() {
  return [
    { day_of_week: '星期一', open_time: null, close_time: null, open_time_2: null, close_time_2: null, is_closed: true },
    { day_of_week: '星期二', open_time: '11:00', close_time: '14:00', open_time_2: '17:00', close_time_2: '19:30', is_closed: false },
    { day_of_week: '星期三', open_time: '11:00', close_time: '14:00', open_time_2: '17:00', close_time_2: '19:30', is_closed: false },
    { day_of_week: '星期四', open_time: '11:00', close_time: '14:00', open_time_2: '17:00', close_time_2: '19:30', is_closed: false },
    { day_of_week: '星期五', open_time: '11:00', close_time: '14:00', open_time_2: '17:00', close_time_2: '19:30', is_closed: false },
    { day_of_week: '星期六', open_time: '11:00', close_time: '14:00', open_time_2: '17:00', close_time_2: '19:30', is_closed: false },
    { day_of_week: '星期日', open_time: null, close_time: null, open_time_2: null, close_time_2: null, is_closed: true },
  ];
}