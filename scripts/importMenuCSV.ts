import * as fs from 'fs';
import * as path from 'path';
import { parse } from 'csv-parse/sync';
import { googleAIService } from '../src/services/googleAIService';
import { qdrantService } from '../src/services/qdrantService';
import { postgresService } from '../src/services/postgresService';
import { logger } from '../src/utils/logger';

interface CSVMenuItem {
  name: string;
  description: string;
  price: string;
  category?: string;
  allergens?: string;
  is_available?: string;
}

interface ProcessedMenuItem {
  id?: number;
  name: string;
  description: string;
  price: number;
  category: string;
  allergens: string[];
  is_available: boolean;
  customer_question: string;
  embedding: number[];
  embedding_id: string;
}

class MenuImporter {
  private readonly BATCH_SIZE = 10; // Process in batches to avoid rate limits

  constructor(private csvFilePath: string) {
    if (!fs.existsSync(csvFilePath)) {
      throw new Error(`CSV file not found: ${csvFilePath}`);
    }
  }

  /**
   * Parse CSV file and return menu items
   */
  private parseCSV(): CSVMenuItem[] {
    try {
      logger.info(`Reading CSV file: ${this.csvFilePath}`);
      const fileContent = fs.readFileSync(this.csvFilePath, 'utf-8');

      const records = parse(fileContent, {
        columns: true,
        skip_empty_lines: true,
        trim: true,
      }) as CSVMenuItem[];

      logger.info(`Parsed ${records.length} menu items from CSV`);
      return records;
    } catch (error) {
      logger.error('Error parsing CSV file:', error);
      throw error;
    }
  }

  /**
   * Validate and normalize menu item data
   */
  private validateMenuItem(item: CSVMenuItem, index: number): ProcessedMenuItem | null {
    try {
      if (!item.name || !item.description || !item.price) {
        logger.warn(`Skipping row ${index + 1}: Missing required fields (name, description, price)`);
        return null;
      }

      const price = parseFloat(item.price.toString().replace(/[^\d.-]/g, ''));
      if (isNaN(price) || price < 0) {
        logger.warn(`Skipping row ${index + 1}: Invalid price: ${item.price}`);
        return null;
      }

      const allergens = item.allergens
        ? item.allergens.split(',').map(a => a.trim()).filter(a => a.length > 0)
        : [];

      const is_available = item.is_available
        ? ['true', '1', 'yes', 'available'].includes(item.is_available.toLowerCase())
        : true;

      return {
        name: item.name.trim(),
        description: item.description.trim(),
        price: price,
        category: item.category?.trim() || 'General',
        allergens: allergens,
        is_available: is_available,
        customer_question: '',
        embedding: [],
        embedding_id: '',
      };
    } catch (error) {
      logger.error(`Error validating menu item at row ${index + 1}:`, error);
      return null;
    }
  }

  /**
   * Process menu items in batches
   */
  private async processBatch(items: ProcessedMenuItem[]): Promise<ProcessedMenuItem[]> {
    logger.info(`Processing batch of ${items.length} items`);

    // Generate customer questions
    const questionsPromises = items.map(item =>
      googleAIService.generateCustomerQuestion(
        item.name,
        item.description,
        item.price,
        item.category
      )
    );

    try {
      const questions = await Promise.all(questionsPromises);

      // Assign questions to items
      items.forEach((item, index) => {
        item.customer_question = questions[index];
      });

      // Generate embeddings for customer questions
      const questionsForEmbedding = items.map(item => item.customer_question);
      const embeddings = await googleAIService.generateBatchEmbeddings(questionsForEmbedding);

      // Assign embeddings and generate IDs
      items.forEach((item, index) => {
        item.embedding = embeddings[index];
        item.embedding_id = this.generateEmbeddingId(item.name);
      });

      logger.info(`Successfully processed batch with questions and embeddings`);
      return items;
    } catch (error) {
      logger.error('Error processing batch:', error);
      throw error;
    }
  }

  /**
   * Generate unique embedding ID for Qdrant
   */
  private generateEmbeddingId(itemName: string): string {
    const timestamp = Date.now();
    const randomSuffix = Math.random().toString(36).substring(7);
    const cleanName = itemName.toLowerCase().replace(/[^a-z0-9]/g, '_');
    return `menu_${cleanName}_${timestamp}_${randomSuffix}`;
  }

  /**
   * Store menu items in PostgreSQL
   */
  private async storeInPostgreSQL(items: ProcessedMenuItem[]): Promise<void> {
    try {
      logger.info(`Storing ${items.length} items in PostgreSQL`);

      for (const item of items) {
        await postgresService.insertMenuItem({
          name: item.name,
          description: item.description,
          price: item.price,
          category: item.category,
          is_available: item.is_available,
          allergens: item.allergens,
          embedding_id: item.embedding_id,
        });
      }

      logger.info('Successfully stored items in PostgreSQL');
    } catch (error) {
      logger.error('Error storing items in PostgreSQL:', error);
      throw error;
    }
  }

  /**
   * Store menu items in Qdrant
   */
  private async storeInQdrant(items: ProcessedMenuItem[]): Promise<void> {
    try {
      logger.info(`Storing ${items.length} items in Qdrant`);

      const qdrantPoints = items.map(item => ({
        id: item.embedding_id,
        vector: item.embedding,
        payload: {
          name: item.name,
          description: item.description,
          price: item.price,
          category: item.category,
          allergens: item.allergens,
          is_available: item.is_available,
          customer_question: item.customer_question,
        },
      }));

      await qdrantService.upsertMenuItems(qdrantPoints);
      logger.info('Successfully stored items in Qdrant');
    } catch (error) {
      logger.error('Error storing items in Qdrant:', error);
      throw error;
    }
  }

  /**
   * Clear existing data (optional)
   */
  async clearExistingData(): Promise<void> {
    try {
      logger.info('Clearing existing menu data...');

      // Clear Qdrant collection
      await qdrantService.clearCollection();
      logger.info('Cleared Qdrant collection');

      // Clear PostgreSQL table
      await postgresService.clearMenuItems();
      logger.info('Cleared PostgreSQL menu items');
    } catch (error) {
      logger.error('Error clearing existing data:', error);
      throw error;
    }
  }

  /**
   * Main import process
   */
  async import(clearExisting: boolean = false): Promise<void> {
    try {
      logger.info('Starting menu import process...');

      // Initialize services
      await postgresService.initialize();
      await qdrantService.initialize();

      // Clear existing data if requested
      if (clearExisting) {
        await this.clearExistingData();
      }

      // Parse CSV
      const csvItems = this.parseCSV();

      // Validate and normalize items
      const validItems = csvItems
        .map((item, index) => this.validateMenuItem(item, index))
        .filter((item): item is ProcessedMenuItem => item !== null);

      if (validItems.length === 0) {
        throw new Error('No valid menu items found in CSV');
      }

      logger.info(`Processing ${validItems.length} valid menu items`);

      // Process items in batches
      const processedItems: ProcessedMenuItem[] = [];
      for (let i = 0; i < validItems.length; i += this.BATCH_SIZE) {
        const batch = validItems.slice(i, i + this.BATCH_SIZE);
        const processedBatch = await this.processBatch(batch);
        processedItems.push(...processedBatch);

        // Add delay between batches to respect rate limits
        if (i + this.BATCH_SIZE < validItems.length) {
          logger.info('Waiting before next batch...');
          await new Promise(resolve => setTimeout(resolve, 2000));
        }
      }

      // Store in databases
      await this.storeInPostgreSQL(processedItems);
      await this.storeInQdrant(processedItems);

      logger.info(`Successfully imported ${processedItems.length} menu items`);

      // Log sample data
      const sampleItem = processedItems[0];
      logger.info('Sample imported item:', {
        name: sampleItem.name,
        customer_question: sampleItem.customer_question,
        embedding_dimensions: sampleItem.embedding.length,
      });

    } catch (error) {
      logger.error('Menu import failed:', error);
      throw error;
    }
  }
}

// CLI interface
async function main() {
  try {
    const args = process.argv.slice(2);

    if (args.length === 0) {
      console.log('Usage: npm run import-menu <csv-file-path> [--clear]');
      console.log('Example: npm run import-menu ./data/menu.csv --clear');
      process.exit(1);
    }

    const csvFilePath = path.resolve(args[0]);
    const clearExisting = args.includes('--clear');

    logger.info(`Starting menu import from: ${csvFilePath}`);

    if (clearExisting) {
      logger.info('Will clear existing data before import');
    }

    const importer = new MenuImporter(csvFilePath);
    await importer.import(clearExisting);

    logger.info('Menu import completed successfully!');
    process.exit(0);
  } catch (error) {
    logger.error('Menu import failed:', error);
    process.exit(1);
  }
}

// Run if called directly
if (require.main === module) {
  main();
}

export { MenuImporter };