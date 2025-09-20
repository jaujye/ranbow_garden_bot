import { RestaurantBotStateType } from '../state';
import { parseEnhancedAdminCommand } from '../../utils/adminAuth';
import { postgresService } from '../../services/postgresService';
import { redisService } from '../../services/redisService';
import { logger } from '../../utils/logger';

/**
 * Admin Management Node - Handles admin commands for managing business hours
 */
export async function adminManagement(state: RestaurantBotStateType): Promise<Partial<RestaurantBotStateType>> {
  try {
    const lastMessage = state.messages[state.messages.length - 1];
    const userMessage = lastMessage.content as string;
    const userId = state.userId;

    logger.info(`Admin management processing command from ${userId}: ${userMessage}`);

    // Parse the admin command using enhanced natural language processing
    const command = await parseEnhancedAdminCommand(userMessage);
    logger.info(`Parsed admin command (${command.parsedBy}):`, command);

    let responseText = '';

    switch (command.action) {
      case 'set_hours':
        if (command.dayOfWeek && command.openTime && command.closeTime) {
          // Set specific hours for a day
          await postgresService.updateBusinessHours(
            command.dayOfWeek,
            command.openTime,
            command.closeTime,
            false
          );
          responseText = `✅ 已設定 ${command.dayOfWeek} 的營業時間為 ${command.openTime} - ${command.closeTime}`;
        } else if (command.dayOfWeek && command.isClosed) {
          // Set a day as closed
          await postgresService.setBusinessDayClosed(command.dayOfWeek, true);
          responseText = `✅ 已設定 ${command.dayOfWeek} 為休息日`;
        } else {
          responseText = '❌ 請提供正確的格式，例如：「設置營業時間 星期一 11:00-19:30」';
        }
        break;

      case 'resume':
        if (command.dayOfWeek) {
          await postgresService.setBusinessDayClosed(command.dayOfWeek, false);
          responseText = `✅ 已恢復 ${command.dayOfWeek} 的營業`;
        } else {
          responseText = '❌ 請提供要恢復營業的星期，例如：「恢復營業 星期三」';
        }
        break;

      case 'add_special_day':
        if (command.date) {
          try {
            // Validate date format and create date object
            const date = new Date(command.date);

            // Check if date is valid
            if (isNaN(date.getTime())) {
              responseText = '❌ 日期格式無效，請重新輸入。例如：「明天設為假日」或「10月15日特殊營業」';
              break;
            }

            // Check if date is in the past (except today)
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            if (date < today) {
              responseText = '❌ 無法設定過去的日期，請選擇今天或未來的日期';
              break;
            }

            const isHoliday = command.isHoliday !== undefined ? command.isHoliday : true;
            const reason = command.reason || (isHoliday ? '特殊假日' : '特殊營業日');

            await postgresService.addSpecialDay(
              date,
              isHoliday,
              reason,
              command.openTime,
              command.closeTime
            );

            const dateStr = date.toLocaleDateString('zh-TW');
            if (isHoliday) {
              responseText = `✅ 已設定 ${dateStr} 為特殊假日${reason ? ` (${reason})` : ''}`;
            } else {
              const hours = command.openTime && command.closeTime ? ` ${command.openTime}-${command.closeTime}` : '';
              responseText = `✅ 已設定 ${dateStr} 為特殊營業日${hours}${reason ? ` (${reason})` : ''}`;
            }

            logger.info(`Successfully added special day: ${command.date}, isHoliday: ${isHoliday}, reason: ${reason}`);
          } catch (error) {
            logger.error('Error adding special day:', error);
            responseText = '❌ 日期設定失敗，請檢查日期格式或重新嘗試';
          }
        } else {
          responseText = '❌ 請提供正確的日期，例如：「明天設為假日」、「10月15日設為假日」或「下個月5號特殊營業」';
        }
        break;

      case 'remove_special_day':
        if (command.date) {
          try {
            const date = new Date(command.date);
            const removed = await postgresService.removeSpecialDay(date);

            const dateStr = date.toLocaleDateString('zh-TW');
            if (removed) {
              responseText = `✅ 已移除 ${dateStr} 的特殊日期設定`;
            } else {
              responseText = `ℹ️ ${dateStr} 沒有特殊日期設定需要移除`;
            }
          } catch (error) {
            logger.error('Error removing special day:', error);
            responseText = '❌ 日期格式錯誤或移除失敗，請檢查日期格式（YYYY-MM-DD）';
          }
        } else {
          responseText = '❌ 請提供要移除的日期，例如：「移除10月15日的特殊設定」';
        }
        break;

      case 'holiday':
        // Legacy support for the old holiday command format
        if (command.date) {
          try {
            const date = new Date(command.date);
            await postgresService.addSpecialDay(date, true, '假日');

            const dateStr = date.toLocaleDateString('zh-TW');
            responseText = `✅ 已設定 ${dateStr} 為假日`;
          } catch (error) {
            logger.error('Error setting holiday:', error);
            responseText = '❌ 日期格式錯誤或設定失敗，請檢查日期格式（YYYY-MM-DD）';
          }
        } else {
          responseText = '❌ 請提供正確的日期格式，例如：「休假 2025-01-01」';
        }
        break;

      case 'view':
        // Get all business hours
        const businessHours = await postgresService.getAllBusinessHours();
        if (businessHours.length === 0) {
          responseText = '目前尚未設定營業時間。';
        } else {
          const hoursText = businessHours
            .map(hour => {
              if (hour.is_closed) {
                return `${hour.day_of_week}: 休息`;
              } else {
                return `${hour.day_of_week}: ${hour.open_time} - ${hour.close_time}`;
              }
            })
            .join('\n');

          // Also get special days for the current month
        const now = new Date();
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
        const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0);

        const specialDays = await postgresService.getSpecialDaysInRange(startOfMonth, endOfMonth);

        let specialDaysText = '';
        if (specialDays.length > 0) {
          const specialDaysInfo = specialDays
            .map(day => {
              const dateStr = new Date(day.date).toLocaleDateString('zh-TW');
              if (day.is_holiday) {
                return `${dateStr}: 假日${day.reason ? ` (${day.reason})` : ''}`;
              } else {
                const hours = day.open_time && day.close_time ? ` ${day.open_time}-${day.close_time}` : '';
                return `${dateStr}: 特殊營業${hours}${day.reason ? ` (${day.reason})` : ''}`;
              }
            })
            .join('\n');
          specialDaysText = `\n\n🗓️ **本月特殊日期**\n${specialDaysInfo}`;
        }

        responseText = `📅 **彩虹花園餐廳營業時間**\n\n${hoursText}${specialDaysText}\n\n管理員可使用自然語言命令：\n• 「10月15日設為假日」\n• 「下個月5號特殊營業到晚上10點」\n• 「移除12月25日的特殊設定」\n• 「設置營業時間 星期一 11:00-19:30」\n• 「恢復營業 星期三」`;
        }
        break;

      case 'unknown':
      default:
        responseText = `❌ 無法識別的管理命令。\n\n可用的管理命令範例：\n\n**特殊日期管理（支援自然語言）：**\n• 「10月15日設為假日」\n• 「下個月5號特殊營業」\n• 「移除12月25日的特殊設定」\n\n**營業時間管理：**\n• 「設置營業時間 星期一 11:00-19:30」\n• 「休假 星期三」\n• 「恢復營業 星期三」\n• 「查看營業設定」\n\n${command.parsedBy === 'natural_language' ? `(解析方式: ${command.parsedBy}, 信心度: ${command.confidence}%)` : ''}`;
        break;
    }

    // Clear the business hours cache after any updates
    if (['set_hours', 'resume', 'add_special_day', 'remove_special_day', 'holiday'].includes(command.action)) {
      await redisService.clearBusinessHoursCache();
      logger.info('Business hours cache cleared after admin update');
    }

    // Log admin action
    logger.info(`Admin action completed by ${userId}: ${command.action}`, {
      userId,
      action: command.action,
      command: command,
      response: responseText
    });

    // Add the response to conversation history
    const updatedHistory = [
      ...state.conversationHistory,
      {
        role: 'assistant' as const,
        content: responseText,
        timestamp: new Date(),
      },
    ];

    return {
      conversationHistory: updatedHistory,
      responseText,
      lastActivity: new Date()
    };

  } catch (error) {
    logger.error('Error in admin management:', error);
    const errorMessage = '❌ 系統錯誤，無法處理管理命令。請稍後再試或聯絡技術支援。';

    // Add error message to conversation history
    const updatedHistory = [
      ...state.conversationHistory,
      {
        role: 'assistant' as const,
        content: errorMessage,
        timestamp: new Date(),
      },
    ];

    return {
      conversationHistory: updatedHistory,
      responseText: errorMessage,
      error: 'Failed to process admin command'
    };
  }
}