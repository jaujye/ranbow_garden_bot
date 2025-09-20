import { openaiService } from '../src/services/openaiService';

async function testTomorrowRestDayParsing() {
  console.log('Testing "明天設為休息日" parsing...');

  try {
    // Test the natural language parsing
    const result = await openaiService.parseNaturalLanguageAdminCommand('明天設為休息日');

    console.log('Parsing result:', JSON.stringify(result, null, 2));

    // Expected output validation
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const expectedDate = tomorrow.toISOString().split('T')[0];

    console.log('Expected date for tomorrow:', expectedDate);
    console.log('Parsed date:', result.date);

    if (result.action === 'add_special_day') {
      console.log('✅ Action correctly identified as add_special_day');
    } else {
      console.log('❌ Action incorrect:', result.action);
    }

    if (result.isHoliday === true) {
      console.log('✅ Holiday flag correctly set to true');
    } else {
      console.log('❌ Holiday flag incorrect:', result.isHoliday);
    }

    if (result.date === expectedDate) {
      console.log('✅ Date correctly calculated for tomorrow');
    } else {
      console.log('❌ Date calculation failed. Expected:', expectedDate, 'Got:', result.date);
    }

    if (result.confidence && result.confidence >= 70) {
      console.log('✅ Confidence level acceptable:', result.confidence);
    } else {
      console.log('⚠️ Low confidence or missing:', result.confidence);
    }

  } catch (error) {
    console.error('Error during test:', error);
  }
}

// Run the test
testTomorrowRestDayParsing().catch(console.error);