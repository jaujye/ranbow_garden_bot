import { Pool, QueryResult } from 'pg';
import { env } from '../config/env';
import { logger } from '../utils/logger';

export interface BusinessHours {
  id: number;
  day_of_week: string;
  open_time: string | null;
  close_time: string | null;
  open_time_2?: string | null;
  close_time_2?: string | null;
  is_closed: boolean;
  special_note?: string;
}

export interface SpecialDay {
  id: number;
  date: string;
  is_holiday: boolean;
  reason?: string;
  open_time?: string;
  close_time?: string;
  created_at: Date;
  updated_at: Date;
}

export interface MenuItem {
  id: number;
  name: string;
  description: string;
  price: number;
  category: string;
  is_available: boolean;
  allergens?: string[];
  image_url?: string;
  embedding_id?: string;
}

class PostgresService {
  private pool: Pool;

  constructor() {
    this.pool = new Pool({
      host: env.DB_HOST,
      port: env.DB_PORT,
      database: env.DB_NAME,
      user: env.DB_USER,
      password: env.DB_PASSWORD,
      max: 20,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 2000,
    });

    this.pool.on('error', (err) => {
      logger.error('Unexpected PostgreSQL pool error:', err);
    });
  }

  async initialize(): Promise<void> {
    try {
      await this.createTables();
      logger.info('PostgreSQL tables initialized');
    } catch (error) {
      logger.error('Failed to initialize PostgreSQL tables:', error);
      throw error;
    }
  }

  private async createTables(): Promise<void> {
    const businessHoursTable = `
      CREATE TABLE IF NOT EXISTS business_hours (
        id SERIAL PRIMARY KEY,
        day_of_week VARCHAR(20) NOT NULL UNIQUE,
        open_time TIME,
        close_time TIME,
        is_closed BOOLEAN DEFAULT false,
        special_note TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `;

    const specialDaysTable = `
      CREATE TABLE IF NOT EXISTS special_days (
        id SERIAL PRIMARY KEY,
        date DATE NOT NULL UNIQUE,
        is_holiday BOOLEAN DEFAULT true,
        reason TEXT,
        open_time TIME,
        close_time TIME,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `;

    const menuItemsTable = `
      CREATE TABLE IF NOT EXISTS menu_items (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        description TEXT,
        price DECIMAL(10, 2),
        category VARCHAR(100),
        is_available BOOLEAN DEFAULT true,
        allergens TEXT[],
        image_url TEXT,
        embedding_id VARCHAR(255),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `;

    await this.pool.query(businessHoursTable);
    await this.pool.query(specialDaysTable);
    await this.pool.query(menuItemsTable);

    // Add unique constraint to existing business_hours table if it doesn't exist
    try {
      await this.pool.query(`
        ALTER TABLE business_hours
        ADD CONSTRAINT business_hours_day_of_week_unique
        UNIQUE (day_of_week)
      `);
      logger.info('Added unique constraint to business_hours.day_of_week');
    } catch (error: any) {
      // Constraint might already exist, which is fine
      if (error.code !== '42P07') { // 42P07 = relation already exists
        logger.debug('Unique constraint already exists or other error:', error.message);
      }
    }
  }

  async getBusinessHours(): Promise<BusinessHours[]> {
    try {
      const query = `
        SELECT * FROM business_hours
        ORDER BY
          CASE day_of_week
            WHEN '星期一' THEN 1
            WHEN '星期二' THEN 2
            WHEN '星期三' THEN 3
            WHEN '星期四' THEN 4
            WHEN '星期五' THEN 5
            WHEN '星期六' THEN 6
            WHEN '星期日' THEN 7
          END
      `;
      const result: QueryResult<BusinessHours> = await this.pool.query(query);
      return result.rows;
    } catch (error) {
      logger.error('Error fetching business hours:', error);
      throw error;
    }
  }

  async getTodayBusinessHours(): Promise<BusinessHours | null> {
    try {
      const days = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
      const today = days[new Date().getDay()];

      const query = `
        SELECT * FROM business_hours
        WHERE day_of_week = $1
        LIMIT 1
      `;
      const result: QueryResult<BusinessHours> = await this.pool.query(query, [today]);
      return result.rows[0] || null;
    } catch (error) {
      logger.error('Error fetching today\'s business hours:', error);
      throw error;
    }
  }

  async getMenuItems(category?: string): Promise<MenuItem[]> {
    try {
      let query = `
        SELECT * FROM menu_items
        WHERE is_available = true
      `;
      const params: any[] = [];

      if (category) {
        query += ` AND category = $1`;
        params.push(category);
      }

      query += ` ORDER BY category, name`;

      const result: QueryResult<MenuItem> = await this.pool.query(query, params);
      return result.rows;
    } catch (error) {
      logger.error('Error fetching menu items:', error);
      throw error;
    }
  }

  async getMenuItemById(id: number): Promise<MenuItem | null> {
    try {
      const query = `
        SELECT * FROM menu_items
        WHERE id = $1 AND is_available = true
        LIMIT 1
      `;
      const result: QueryResult<MenuItem> = await this.pool.query(query, [id]);
      return result.rows[0] || null;
    } catch (error) {
      logger.error('Error fetching menu item by ID:', error);
      throw error;
    }
  }

  async insertMenuItem(menuItem: Omit<MenuItem, 'id'>): Promise<MenuItem> {
    try {
      const query = `
        INSERT INTO menu_items (
          name, description, price, category, is_available,
          allergens, image_url, embedding_id
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        RETURNING *
      `;

      const values = [
        menuItem.name,
        menuItem.description,
        menuItem.price,
        menuItem.category,
        menuItem.is_available,
        menuItem.allergens || [],
        menuItem.image_url || null,
        menuItem.embedding_id || null,
      ];

      const result: QueryResult<MenuItem> = await this.pool.query(query, values);

      if (result.rows.length === 0) {
        throw new Error('Failed to insert menu item');
      }

      logger.info(`Inserted menu item: ${menuItem.name}`);
      return result.rows[0];
    } catch (error) {
      logger.error('Error inserting menu item:', error);
      throw error;
    }
  }

  async updateBusinessHours(dayOfWeek: string, openTime: string, closeTime: string, isClosed: boolean = false): Promise<BusinessHours> {
    try {
      const query = `
        INSERT INTO business_hours (day_of_week, open_time, close_time, is_closed)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (day_of_week)
        DO UPDATE SET
          open_time = EXCLUDED.open_time,
          close_time = EXCLUDED.close_time,
          is_closed = EXCLUDED.is_closed,
          updated_at = CURRENT_TIMESTAMP
        RETURNING *
      `;

      const values = [dayOfWeek, openTime, closeTime, isClosed];
      const result: QueryResult<BusinessHours> = await this.pool.query(query, values);

      if (result.rows.length === 0) {
        throw new Error('Failed to update business hours');
      }

      logger.info(`Updated business hours for ${dayOfWeek}: ${isClosed ? 'Closed' : `${openTime}-${closeTime}`}`);
      return result.rows[0];
    } catch (error) {
      logger.error('Error updating business hours:', error);
      throw error;
    }
  }

  async setBusinessDayClosed(dayOfWeek: string, isClosed: boolean): Promise<BusinessHours> {
    try {
      const query = `
        INSERT INTO business_hours (day_of_week, open_time, close_time, is_closed)
        VALUES ($1, '11:00', '19:30', $2)
        ON CONFLICT (day_of_week)
        DO UPDATE SET
          is_closed = EXCLUDED.is_closed,
          updated_at = CURRENT_TIMESTAMP
        RETURNING *
      `;

      const values = [dayOfWeek, isClosed];
      const result: QueryResult<BusinessHours> = await this.pool.query(query, values);

      if (result.rows.length === 0) {
        throw new Error('Failed to update business day status');
      }

      logger.info(`Set ${dayOfWeek} as ${isClosed ? 'closed' : 'open'}`);
      return result.rows[0];
    } catch (error) {
      logger.error('Error setting business day status:', error);
      throw error;
    }
  }

  async getAllBusinessHours(): Promise<BusinessHours[]> {
    try {
      const query = `
        SELECT * FROM business_hours
        ORDER BY
          CASE day_of_week
            WHEN '星期一' THEN 1
            WHEN '星期二' THEN 2
            WHEN '星期三' THEN 3
            WHEN '星期四' THEN 4
            WHEN '星期五' THEN 5
            WHEN '星期六' THEN 6
            WHEN '星期日' THEN 7
            ELSE 8
          END
      `;

      const result: QueryResult<BusinessHours> = await this.pool.query(query);
      return result.rows;
    } catch (error) {
      logger.error('Error fetching all business hours:', error);
      throw error;
    }
  }

  async initializeDefaultBusinessHours(): Promise<void> {
    try {
      // Check if business hours already exist
      const existing = await this.getBusinessHours();
      if (existing.length > 0) {
        logger.info('Business hours already exist, skipping initialization');
        return;
      }

      // Insert default business hours (Tuesday to Saturday 11:00-19:30)
      const defaultHours = [
        { day: '星期一', open: '11:00', close: '19:30', closed: true },  // Monday closed
        { day: '星期二', open: '11:00', close: '19:30', closed: false }, // Tuesday open
        { day: '星期三', open: '11:00', close: '19:30', closed: false }, // Wednesday open
        { day: '星期四', open: '11:00', close: '19:30', closed: false }, // Thursday open
        { day: '星期五', open: '11:00', close: '19:30', closed: false }, // Friday open
        { day: '星期六', open: '11:00', close: '19:30', closed: false }, // Saturday open
        { day: '星期日', open: '11:00', close: '19:30', closed: true },  // Sunday closed
      ];

      for (const hours of defaultHours) {
        await this.updateBusinessHours(hours.day, hours.open, hours.close, hours.closed);
      }

      logger.info('Default business hours initialized');
    } catch (error) {
      logger.error('Error initializing default business hours:', error);
      throw error;
    }
  }

  async clearMenuItems(): Promise<void> {
    try {
      const query = `DELETE FROM menu_items`;
      const result = await this.pool.query(query);
      logger.info(`Cleared ${result.rowCount || 0} menu items from database`);
    } catch (error) {
      logger.error('Error clearing menu items:', error);
      throw error;
    }
  }

  async addSpecialDay(date: Date, isHoliday: boolean, reason?: string, openTime?: string, closeTime?: string): Promise<SpecialDay> {
    try {
      const query = `
        INSERT INTO special_days (date, is_holiday, reason, open_time, close_time)
        VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT (date)
        DO UPDATE SET
          is_holiday = EXCLUDED.is_holiday,
          reason = EXCLUDED.reason,
          open_time = EXCLUDED.open_time,
          close_time = EXCLUDED.close_time,
          updated_at = CURRENT_TIMESTAMP
        RETURNING *
      `;

      const values = [
        date.toISOString().split('T')[0], // Format as YYYY-MM-DD
        isHoliday,
        reason || null,
        openTime || null,
        closeTime || null
      ];

      const result: QueryResult<SpecialDay> = await this.pool.query(query, values);

      if (result.rows.length === 0) {
        throw new Error('Failed to add special day');
      }

      logger.info(`Added special day: ${date.toISOString().split('T')[0]} - ${isHoliday ? 'Holiday' : 'Business day'} ${reason ? `(${reason})` : ''}`);
      return result.rows[0];
    } catch (error) {
      logger.error('Error adding special day:', error);
      throw error;
    }
  }

  async removeSpecialDay(date: Date): Promise<boolean> {
    try {
      const query = `
        DELETE FROM special_days
        WHERE date = $1
      `;

      const result = await this.pool.query(query, [date.toISOString().split('T')[0]]);
      const deleted = (result.rowCount || 0) > 0;

      if (deleted) {
        logger.info(`Removed special day: ${date.toISOString().split('T')[0]}`);
      }

      return deleted;
    } catch (error) {
      logger.error('Error removing special day:', error);
      throw error;
    }
  }

  async getSpecialDay(date: Date): Promise<SpecialDay | null> {
    try {
      const query = `
        SELECT * FROM special_days
        WHERE date = $1
        LIMIT 1
      `;

      const result: QueryResult<SpecialDay> = await this.pool.query(query, [date.toISOString().split('T')[0]]);
      return result.rows[0] || null;
    } catch (error) {
      logger.error('Error fetching special day:', error);
      throw error;
    }
  }

  async getSpecialDaysInRange(startDate: Date, endDate: Date): Promise<SpecialDay[]> {
    try {
      const query = `
        SELECT * FROM special_days
        WHERE date >= $1 AND date <= $2
        ORDER BY date
      `;

      const result: QueryResult<SpecialDay> = await this.pool.query(query, [
        startDate.toISOString().split('T')[0],
        endDate.toISOString().split('T')[0]
      ]);

      return result.rows;
    } catch (error) {
      logger.error('Error fetching special days in range:', error);
      throw error;
    }
  }

  async isBusinessDayForDate(date: Date): Promise<{
    isBusinessDay: boolean;
    hours?: {
      openTime: string;
      closeTime: string;
      openTime2?: string;
      closeTime2?: string;
    };
    reason?: string
  }> {
    try {
      // First check for special day override
      const specialDay = await this.getSpecialDay(date);
      if (specialDay) {
        if (specialDay.is_holiday) {
          return { isBusinessDay: false, reason: specialDay.reason || '特殊假日' };
        } else {
          return {
            isBusinessDay: true,
            hours: {
              openTime: specialDay.open_time || '11:00',
              closeTime: specialDay.close_time || '19:30'
            },
            reason: specialDay.reason || '特殊營業日'
          };
        }
      }

      // Fall back to regular weekly schedule
      const days = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
      const dayOfWeek = days[date.getDay()];

      const businessHours = await this.pool.query(
        'SELECT * FROM business_hours WHERE day_of_week = $1 LIMIT 1',
        [dayOfWeek]
      );

      if (businessHours.rows.length === 0) {
        return { isBusinessDay: false, reason: '未設定營業時間' };
      }

      const hours = businessHours.rows[0];
      if (hours.is_closed) {
        return { isBusinessDay: false, reason: '固定休息日' };
      }

      const result: any = {
        isBusinessDay: true,
        hours: {
          openTime: hours.open_time,
          closeTime: hours.close_time
        }
      };

      // Add second time period if it exists
      if (hours.open_time_2 && hours.close_time_2) {
        result.hours.openTime2 = hours.open_time_2;
        result.hours.closeTime2 = hours.close_time_2;
      }

      return result;
    } catch (error) {
      logger.error('Error checking business day for date:', error);
      throw error;
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

export const postgresService = new PostgresService();