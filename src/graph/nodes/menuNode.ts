import { RestaurantBotStateType } from '../state';
import { qdrantService } from '../../services/qdrantService';
import { openaiService } from '../../services/openaiService';
import { postgresService } from '../../services/postgresService';
import { logger } from '../../utils/logger';

export async function menuNode(state: RestaurantBotStateType): Promise<Partial<RestaurantBotStateType>> {
  try {
    const lastMessage = state.messages[state.messages.length - 1];
    const query = lastMessage.content as string;

    logger.info(`Menu node processing query: ${query}`);

    // First, try to get menu items from PostgreSQL
    const dbMenuItems = await postgresService.getMenuItems();

    if (dbMenuItems && dbMenuItems.length > 0) {
      // If we have items in the database, use them directly
      logger.info(`Found ${dbMenuItems.length} menu items in database`);

      // Filter or sort based on the query if needed
      const relevantItems = filterMenuItemsByQuery(dbMenuItems, query);

      return {
        menuData: relevantItems.slice(0, 10), // Limit to 10 items
        vectorSearchResults: [],
      };
    }

    // If no items in database, try vector search
    logger.info('Attempting vector search for menu items');

    try {
      // Generate embedding for the user query
      const queryEmbedding = await openaiService.generateEmbedding(query);

      // Search similar menu items in Qdrant
      const searchResults = await qdrantService.searchMenuItems(
        queryEmbedding,
        5, // limit
        0.5 // lower threshold for broader results
      );

      if (searchResults && searchResults.length > 0) {
        logger.info(`Found ${searchResults.length} items via vector search`);

        return {
          vectorSearchResults: searchResults,
          menuData: searchResults.map(result => result.payload),
        };
      }
    } catch (vectorError) {
      logger.error('Vector search failed:', vectorError);
    }

    // If both database and vector search fail, provide sample menu
    logger.info('Using sample menu data');
    const sampleMenu = getSampleMenuItems();

    return {
      menuData: sampleMenu,
      vectorSearchResults: [],
    };
  } catch (error) {
    logger.error('Error in menu node:', error);
    return {
      menuData: getSampleMenuItems(),
      error: 'Failed to fetch menu items',
    };
  }
}

function filterMenuItemsByQuery(items: any[], query: string): any[] {
  const lowerQuery = query.toLowerCase();

  // Keywords to look for
  const vegetarianKeywords = ['素食', '素', '蔬食', '植物', '沙拉', 'vegetarian', 'veg', 'veggie', 'plant', 'salad'];
  const priceKeywords = ['價格', '價錢', '費用', '便宜', '昆貴', '合理', 'price', 'cost', 'cheap', 'expensive', 'affordable'];
  const recommendKeywords = ['推薦', '建議', '熱門', '最好', '喜愛', '人氣', 'recommend', 'suggest', 'popular', 'best', 'favorite'];

  // Check for specific filtering needs
  if (vegetarianKeywords.some(keyword => lowerQuery.includes(keyword))) {
    return items.filter(item =>
      item.category?.toLowerCase().includes('vegetarian') ||
      item.name?.toLowerCase().includes('vegetarian') ||
      item.description?.toLowerCase().includes('vegetarian') ||
      !item.allergens?.includes('meat')
    );
  }

  if (priceKeywords.some(keyword => lowerQuery.includes(keyword))) {
    // Sort by price
    return [...items].sort((a, b) => a.price - b.price);
  }

  if (recommendKeywords.some(keyword => lowerQuery.includes(keyword))) {
    // Return top items (assuming first items are popular)
    return items.slice(0, 5);
  }

  // Check for category mentions
  const categories = ['開胃菜', '主餐', '甜點', '飲料', '湯', '沙拉', 'appetizer', 'main', 'dessert', 'beverage', 'soup', 'salad'];
  for (const category of categories) {
    if (lowerQuery.includes(category)) {
      return items.filter(item =>
        item.category?.toLowerCase().includes(category)
      );
    }
  }

  // If no specific filter, return all items
  return items;
}

function getSampleMenuItems() {
  return [
    {
      id: 1,
      name: '彩虹花園沙拉',
      description: '新鮮綜葉推配彩色蔑菜和特調醬汁',
      price: 12.99,
      category: '沙拉',
      is_available: true,
      allergens: [],
    },
    {
      id: 2,
      name: '烤鮭魚',
      description: '大西洋鮭魚搭配香草和檸檬奶油醬汁',
      price: 24.99,
      category: '主餐',
      is_available: true,
      allergens: ['fish'],
    },
    {
      id: 3,
      name: '素食義大利麺',
      description: '筆管麺搭配烤蔑菜和番茄羅勒醬汁',
      price: 16.99,
      category: '主餐',
      is_available: true,
      allergens: ['gluten'],
    },
    {
      id: 4,
      name: '照燒雞肉',
      description: '烤雞肉搭配照燒醬汁和蒸米飯',
      price: 18.99,
      category: '主餐',
      is_available: true,
      allergens: ['soy'],
    },
    {
      id: 5,
      name: '巧克力熱岩蛋糕',
      description: '溫熱巧克力蛋糕伴流心巧克力和香草冰淇淋',
      price: 8.99,
      category: '甜點',
      is_available: true,
      allergens: ['dairy', 'eggs', 'gluten'],
    },
  ];
}