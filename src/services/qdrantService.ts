import { QdrantClient } from '@qdrant/js-client-rest';
import { env } from '../config/env';
import { logger } from '../utils/logger';

export interface VectorSearchOptions {
  collection_name: string;
  limit?: number;
  score_threshold?: number;
  filter?: any;
}

export interface VectorSearchResult {
  id: string | number;
  score: number;
  payload: any;
}

class QdrantService {
  private client: QdrantClient;
  private readonly MENU_COLLECTION = 'menu_items';
  private readonly EMBEDDING_SIZE = 1536; // OpenAI text-embedding-ada-002 dimension

  constructor() {
    this.client = new QdrantClient({
      url: env.QDRANT_URL,
    });
  }

  async initialize(): Promise<void> {
    try {
      await this.ensureCollection();
      logger.info('Qdrant collections initialized');
    } catch (error) {
      logger.error('Failed to initialize Qdrant collections:', error);
      throw error;
    }
  }

  private async ensureCollection(): Promise<void> {
    try {
      // Check if collection exists
      const collections = await this.client.getCollections();
      const collectionExists = collections.collections.some(
        (col) => col.name === this.MENU_COLLECTION
      );

      if (!collectionExists) {
        // Create collection for menu items
        await this.client.createCollection(this.MENU_COLLECTION, {
          vectors: {
            size: this.EMBEDDING_SIZE,
            distance: 'Cosine',
          },
          optimizers_config: {
            default_segment_number: 2,
          },
          replication_factor: 1,
        });
        logger.info(`Created Qdrant collection: ${this.MENU_COLLECTION}`);
      }
    } catch (error) {
      logger.error('Error ensuring Qdrant collection:', error);
      throw error;
    }
  }

  async upsertMenuItems(items: Array<{
    id: string | number;
    embedding: number[];
    payload: any;
  }>): Promise<void> {
    try {
      const points = items.map(item => ({
        id: item.id,
        vector: item.embedding,
        payload: item.payload,
      }));

      await this.client.upsert(this.MENU_COLLECTION, {
        points,
        wait: true,
      });

      logger.info(`Upserted ${items.length} menu items to Qdrant`);
    } catch (error) {
      logger.error('Error upserting menu items:', error);
      throw error;
    }
  }

  async searchSimilar(
    queryEmbedding: number[],
    options: VectorSearchOptions
  ): Promise<VectorSearchResult[]> {
    try {
      const searchParams = {
        vector: queryEmbedding,
        limit: options.limit || 5,
        score_threshold: options.score_threshold || 0.7,
        with_payload: true,
        filter: options.filter,
      };

      const searchResult = await this.client.search(
        options.collection_name || this.MENU_COLLECTION,
        searchParams
      );

      return searchResult.map(result => ({
        id: result.id,
        score: result.score,
        payload: result.payload,
      }));
    } catch (error) {
      logger.error('Error searching similar vectors:', error);
      throw error;
    }
  }

  async searchMenuItems(
    queryEmbedding: number[],
    limit: number = 5,
    scoreThreshold: number = 0.7,
    category?: string
  ): Promise<VectorSearchResult[]> {
    try {
      const filter = category
        ? {
            must: [
              {
                key: 'category',
                match: {
                  value: category,
                },
              },
            ],
          }
        : undefined;

      return await this.searchSimilar(queryEmbedding, {
        collection_name: this.MENU_COLLECTION,
        limit,
        score_threshold: scoreThreshold,
        filter,
      });
    } catch (error) {
      logger.error('Error searching menu items:', error);
      throw error;
    }
  }

  async getMenuItemById(id: string | number): Promise<any> {
    try {
      const result = await this.client.retrieve(this.MENU_COLLECTION, {
        ids: [id],
        with_payload: true,
      });

      if (result.length > 0) {
        return result[0].payload;
      }
      return null;
    } catch (error) {
      logger.error(`Error retrieving menu item ${id}:`, error);
      return null;
    }
  }

  async deleteMenuItem(id: string | number): Promise<void> {
    try {
      await this.client.delete(this.MENU_COLLECTION, {
        points: [id],
        wait: true,
      });
      logger.info(`Deleted menu item ${id} from Qdrant`);
    } catch (error) {
      logger.error(`Error deleting menu item ${id}:`, error);
      throw error;
    }
  }

  async getCollectionInfo(): Promise<any> {
    try {
      return await this.client.getCollection(this.MENU_COLLECTION);
    } catch (error) {
      logger.error('Error getting collection info:', error);
      throw error;
    }
  }

  async clearCollection(): Promise<void> {
    try {
      await this.client.delete(this.MENU_COLLECTION, {
        filter: {},
        wait: true,
      });
      logger.info(`Cleared all points from ${this.MENU_COLLECTION}`);
    } catch (error) {
      logger.error('Error clearing collection:', error);
      throw error;
    }
  }
}

export const qdrantService = new QdrantService();