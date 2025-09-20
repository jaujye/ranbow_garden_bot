#!/usr/bin/env ts-node

import { postgresService } from '../src/services/postgresService';
import { logger } from '../src/utils/logger';

async function verifyBusinessHours() {
  try {
    logger.info('🔍 驗證資料庫中的營業時間設定...');

    // 1. 檢查營業時間
    logger.info('\n📅 檢查每日營業時間:');
    const businessHours = await postgresService.getAllBusinessHours();

    if (businessHours.length === 0) {
      logger.error('❌ 未找到任何營業時間設定！');
      return;
    }

    businessHours.forEach(hour => {
      if (hour.is_closed) {
        logger.info(`${hour.day_of_week}: 休息`);
      } else {
        logger.info(`${hour.day_of_week}: ${hour.open_time} - ${hour.close_time}`);
      }
    });

    // 2. 檢查特殊日期設定
    logger.info('\n🗓️ 檢查九月份特殊日期:');
    const startOfSeptember = new Date('2025-09-01');
    const endOfSeptember = new Date('2025-09-30');
    const specialDays = await postgresService.getSpecialDaysInRange(startOfSeptember, endOfSeptember);

    if (specialDays.length === 0) {
      logger.info('無特殊日期設定');
    } else {
      specialDays.forEach(day => {
        const dateStr = new Date(day.date).toLocaleDateString('zh-TW');
        const type = day.is_holiday ? '假日' : '特殊營業';
        const hours = day.open_time && day.close_time ? ` ${day.open_time}-${day.close_time}` : '';
        logger.info(`${dateStr}: ${type}${hours} (${day.reason})`);
      });
    }

    // 3. 測試今天的營業狀態
    logger.info('\n📊 測試今天的營業狀態:');
    const today = new Date();
    const todayStatus = await postgresService.isBusinessDayForDate(today);

    logger.info(`今天 (${today.toLocaleDateString('zh-TW')}): ${todayStatus.isBusinessDay ? '營業中' : '休息'}`);
    if (todayStatus.reason) {
      logger.info(`原因: ${todayStatus.reason}`);
    }
    if (todayStatus.hours) {
      logger.info(`營業時間: ${todayStatus.hours.openTime} - ${todayStatus.hours.closeTime}`);
    }

    // 4. 測試特殊日期的營業狀態
    logger.info('\n🎯 測試特殊日期營業狀態:');
    const midAutumnFestival = new Date('2025-09-17');
    const festivalStatus = await postgresService.isBusinessDayForDate(midAutumnFestival);

    logger.info(`中秋節 (${midAutumnFestival.toLocaleDateString('zh-TW')}): ${festivalStatus.isBusinessDay ? '營業中' : '休息'}`);
    if (festivalStatus.reason) {
      logger.info(`原因: ${festivalStatus.reason}`);
    }

    // 5. 統計資訊
    logger.info('\n📈 統計資訊:');
    logger.info(`營業時間設定總數: ${businessHours.length}`);
    logger.info(`九月份特殊日期總數: ${specialDays.length}`);
    logger.info(`營業日數: ${businessHours.filter(h => !h.is_closed).length}`);
    logger.info(`休息日數: ${businessHours.filter(h => h.is_closed).length}`);

    logger.info('\n✅ 資料庫驗證完成！');

  } catch (error) {
    logger.error('❌ 驗證失敗:', error);
    process.exit(1);
  }
}

// 執行驗證
if (require.main === module) {
  verifyBusinessHours()
    .then(() => {
      logger.info('驗證腳本執行完成');
      process.exit(0);
    })
    .catch((error) => {
      logger.error('驗證腳本執行失敗:', error);
      process.exit(1);
    });
}

export { verifyBusinessHours };