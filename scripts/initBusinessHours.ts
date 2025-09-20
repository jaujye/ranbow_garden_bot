#!/usr/bin/env ts-node

import { postgresService } from '../src/services/postgresService';
import { logger } from '../src/utils/logger';

async function initializeBusinessHours() {
  try {
    logger.info('開始初始化營業時間數據...');

    // 預設營業時間（星期一到星期日）
    const defaultBusinessHours = [
      { day_of_week: '星期一', open_time: '11:00', close_time: '19:30', is_closed: false },
      { day_of_week: '星期二', open_time: '11:00', close_time: '19:30', is_closed: false },
      { day_of_week: '星期三', open_time: '11:00', close_time: '19:30', is_closed: false },
      { day_of_week: '星期四', open_time: '11:00', close_time: '19:30', is_closed: false },
      { day_of_week: '星期五', open_time: '11:00', close_time: '19:30', is_closed: false },
      { day_of_week: '星期六', open_time: '11:00', close_time: '19:30', is_closed: false },
      { day_of_week: '星期日', open_time: '11:00', close_time: '19:30', is_closed: false },
    ];

    // 檢查是否已有營業時間設定
    const existingHours = await postgresService.getAllBusinessHours();

    if (existingHours.length === 0) {
      logger.info('未發現現有營業時間設定，開始寫入預設值...');

      // 逐一寫入營業時間
      for (const hours of defaultBusinessHours) {
        await postgresService.updateBusinessHours(
          hours.day_of_week,
          hours.open_time,
          hours.close_time,
          hours.is_closed
        );
        logger.info(`✅ 已設定 ${hours.day_of_week}: ${hours.open_time}-${hours.close_time}`);
      }
    } else {
      logger.info('已存在營業時間設定，更新為預設值...');

      // 更新現有的營業時間
      for (const hours of defaultBusinessHours) {
        await postgresService.updateBusinessHours(
          hours.day_of_week,
          hours.open_time,
          hours.close_time,
          hours.is_closed
        );
        logger.info(`🔄 已更新 ${hours.day_of_week}: ${hours.open_time}-${hours.close_time}`);
      }
    }

    // 設置九月份的特殊假日（範例）
    const september2025SpecialDays = [
      // 中秋節假期 (假設在9月17日)
      { date: '2025-09-17', isHoliday: true, reason: '中秋節' },
      // 範例：月底員工聚餐
      { date: '2025-09-28', isHoliday: true, reason: '員工聚餐日' },
    ];

    logger.info('開始設定九月份特殊日期...');

    for (const specialDay of september2025SpecialDays) {
      try {
        const date = new Date(specialDay.date);
        await postgresService.addSpecialDay(
          date,
          specialDay.isHoliday,
          specialDay.reason
        );
        logger.info(`✅ 已設定特殊日期: ${specialDay.date} - ${specialDay.reason}`);
      } catch (error) {
        // 如果日期已存在，跳過
        if (error instanceof Error && error.message.includes('unique constraint')) {
          logger.info(`ℹ️ 特殊日期已存在: ${specialDay.date}`);
        } else {
          logger.error(`❌ 設定特殊日期失敗: ${specialDay.date}`, error);
        }
      }
    }

    // 驗證設定結果
    logger.info('\n📋 驗證營業時間設定...');
    const updatedHours = await postgresService.getAllBusinessHours();

    updatedHours.forEach(hour => {
      if (hour.is_closed) {
        logger.info(`${hour.day_of_week}: 休息`);
      } else {
        logger.info(`${hour.day_of_week}: ${hour.open_time} - ${hour.close_time}`);
      }
    });

    // 驗證九月份特殊日期
    const startOfSeptember = new Date('2025-09-01');
    const endOfSeptember = new Date('2025-09-30');
    const specialDays = await postgresService.getSpecialDaysInRange(startOfSeptember, endOfSeptember);

    if (specialDays.length > 0) {
      logger.info('\n🗓️ 九月份特殊日期:');
      specialDays.forEach(day => {
        const dateStr = new Date(day.date).toLocaleDateString('zh-TW');
        const type = day.is_holiday ? '假日' : '特殊營業';
        logger.info(`${dateStr}: ${type} (${day.reason})`);
      });
    } else {
      logger.info('\n🗓️ 九月份無特殊日期設定');
    }

    logger.info('\n✅ 營業時間初始化完成！');

  } catch (error) {
    logger.error('❌ 營業時間初始化失敗:', error);
    process.exit(1);
  }
}

// 執行初始化
if (require.main === module) {
  initializeBusinessHours()
    .then(() => {
      logger.info('腳本執行完成');
      process.exit(0);
    })
    .catch((error) => {
      logger.error('腳本執行失敗:', error);
      process.exit(1);
    });
}

export { initializeBusinessHours };