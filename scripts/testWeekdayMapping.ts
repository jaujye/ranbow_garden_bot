#!/usr/bin/env ts-node

import { postgresService } from '../src/services/postgresService';
import { logger } from '../src/utils/logger';

async function testWeekdayMapping() {
  try {
    logger.info('🗓️ 測試星期映射邏輯...\n');

    // 測試這週的每一天
    const dates = [
      { date: '2025-09-15', expected: '星期一' }, // Monday
      { date: '2025-09-16', expected: '星期二' }, // Tuesday
      { date: '2025-09-17', expected: '星期三' }, // Wednesday
      { date: '2025-09-18', expected: '星期四' }, // Thursday
      { date: '2025-09-19', expected: '星期五' }, // Friday
      { date: '2025-09-20', expected: '星期六' }, // Saturday
      { date: '2025-09-21', expected: '星期日' }, // Sunday
    ];

    for (const testCase of dates) {
      const date = new Date(testCase.date);
      const days = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
      const calculated = days[date.getDay()];

      const isCorrect = calculated === testCase.expected;
      const status = isCorrect ? '✅' : '❌';

      logger.info(`${status} ${testCase.date} (${date.toLocaleDateString('zh-TW')}): 期望=${testCase.expected}, 計算=${calculated}, getDay()=${date.getDay()}`);

      // 測試資料庫查詢
      try {
        const businessStatus = await postgresService.isBusinessDayForDate(date);
        logger.info(`    → 營業狀態: ${businessStatus.isBusinessDay ? '營業' : '休息'} ${businessStatus.reason ? `(${businessStatus.reason})` : ''}`);
      } catch (error) {
        logger.error(`    → 查詢失敗: ${error}`);
      }
    }

    logger.info('\n📊 JavaScript Date.getDay() 對照表:');
    logger.info('0 = 星期日, 1 = 星期一, 2 = 星期二, 3 = 星期三, 4 = 星期四, 5 = 星期五, 6 = 星期六');

  } catch (error) {
    logger.error('❌ 測試失敗:', error);
    process.exit(1);
  }
}

// 執行測試
if (require.main === module) {
  testWeekdayMapping()
    .then(() => {
      logger.info('\n✅ 星期映射測試完成');
      process.exit(0);
    })
    .catch((error) => {
      logger.error('測試腳本執行失敗:', error);
      process.exit(1);
    });
}

export { testWeekdayMapping };