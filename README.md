# Rainbow Garden Restaurant LINE Bot

A sophisticated LINE chatbot for restaurant customer service using TypeScript, LangGraph workflow orchestration, and multiple database integrations.

## Features

- 🤖 **Intelligent Chat Routing**: LangGraph-powered workflow to route queries to appropriate handlers
- 📅 **Business Hours Inquiry**: PostgreSQL integration with Redis caching
- 🍽️ **Menu Information**: Qdrant vector search for semantic menu queries
- 💬 **Conversation Memory**: Redis-based user session management with daily cleanup
- 🔄 **Daily Reset**: Automatic memory cleanup at midnight
- 📱 **LINE Integration**: Full LINE Bot SDK integration with rich messages
- 🎯 **OpenAI Integration**: GPT-4o-mini for natural language processing

## Architecture

```
├── LINE Webhook → Express Server
├── LangGraph Workflow Engine
│   ├── Entry Node (Intent Classification)
│   ├── Business Hours Node (PostgreSQL + Redis Cache)
│   ├── Menu Node (Qdrant Vector Search)
│   └── LLM Node (OpenAI Response Generation)
├── Database Layer
│   ├── PostgreSQL (Business Data)
│   ├── Qdrant (Vector Search)
│   └── Redis (Caching & Memory)
└── Scheduler (Daily Cleanup)
```

## Setup Instructions

### 1. Prerequisites

- Node.js 18+
- PostgreSQL (running at your configured host:port)
- Redis (running at your configured host:port)
- Qdrant (running at your configured host:port)
- LINE Developer Account
- OpenAI API Account

### 2. Install Dependencies

```bash
npm install
```

### 3. Environment Configuration

Your `.env` file should already contain the database configurations. Add the missing LINE Bot credentials:

```env
# LINE Bot Configuration (REQUIRED)
LINE_CHANNEL_SECRET=your_line_channel_secret
LINE_CHANNEL_ACCESS_TOKEN=your_line_channel_access_token

# Server Configuration
PORT=3000
NODE_ENV=development
```

### 4. LINE Bot Setup

1. Create a LINE Bot in [LINE Developers Console](https://developers.line.biz/)
2. Get your Channel Secret and Channel Access Token
3. Set the webhook URL to: `https://your-domain.com/webhook`
4. Enable "Use webhook" in the LINE Bot settings

### 5. Database Setup

The application will automatically:
- Create PostgreSQL tables for business hours and menu items
- Initialize Qdrant collections for vector search
- Connect to Redis for caching

To populate with sample data, you can insert into PostgreSQL:

```sql
-- Business Hours
INSERT INTO business_hours (day_of_week, open_time, close_time, is_closed) VALUES
('Monday', '11:00', '22:00', false),
('Tuesday', '11:00', '22:00', false),
('Wednesday', '11:00', '22:00', false),
('Thursday', '11:00', '22:00', false),
('Friday', '11:00', '23:00', false),
('Saturday', '10:00', '23:00', false),
('Sunday', '10:00', '21:00', false);

-- Menu Items
INSERT INTO menu_items (name, description, price, category, is_available) VALUES
('Rainbow Garden Salad', 'Fresh mixed greens with colorful vegetables', 12.99, 'Salads', true),
('Grilled Salmon', 'Atlantic salmon with herbs and lemon butter', 24.99, 'Main Courses', true),
('Vegetarian Pasta', 'Penne with roasted vegetables in tomato basil sauce', 16.99, 'Main Courses', true);
```

### 6. Build and Run

```bash
# Development mode
npm run dev

# Production build
npm run build
npm start
```

### 7. Testing

Test the webhook endpoint:
```bash
curl http://localhost:3000/health
```

## Project Structure

```
src/
├── types/           # TypeScript interfaces
├── config/          # Configuration modules
├── services/        # Database & API services
│   ├── lineService.ts      # LINE Bot integration
│   ├── postgresService.ts  # PostgreSQL operations
│   ├── redisService.ts     # Redis caching & memory
│   ├── qdrantService.ts    # Vector database
│   └── openaiService.ts    # LLM operations
├── graph/           # LangGraph workflow
│   ├── nodes/       # Workflow nodes
│   ├── state.ts     # State definition
│   └── workflow.ts  # Main orchestration
├── utils/           # Utilities
│   ├── logger.ts    # Winston logging
│   └── scheduler.ts # Daily cleanup
├── controllers/     # Express controllers
└── middleware/      # Express middleware
```

## Key Components

### LangGraph Workflow

The bot uses LangGraph to route user messages through different processing nodes:

1. **Entry Node**: Classifies user intent (business hours, menu, general)
2. **Business Hours Node**: Queries PostgreSQL, caches in Redis
3. **Menu Node**: Performs vector search in Qdrant
4. **LLM Node**: Generates contextual responses using OpenAI

### Memory Management

- User conversations stored in Redis with daily keys
- Automatic cleanup at midnight
- Session management per user
- Conversation history for context

### Caching Strategy

- Business hours cached in Redis for 1 hour
- Conversation history cached per day
- Health checks every hour

## API Endpoints

- `POST /webhook` - LINE webhook (configured in LINE console)
- `GET /health` - Health check endpoint
- `GET /` - Service information

## Deployment

For production deployment:

1. Set `NODE_ENV=production`
2. Configure proper database URLs
3. Set up SSL/TLS for webhook endpoint
4. Configure domain for LINE webhook URL
5. Set up process management (PM2, Docker, etc.)

## Troubleshooting

### Common Issues

1. **LINE webhook not working**: Check webhook URL and SSL certificate
2. **Database connection failed**: Verify database credentials and network access
3. **OpenAI API errors**: Check API key and rate limits
4. **Redis connection issues**: Verify Redis server is running

### Debug Mode

Set environment variable for detailed logging:
```bash
NODE_ENV=development
```

### Health Check

Monitor service health:
```bash
curl http://localhost:3000/health
```

## Contributing

1. Follow TypeScript best practices
2. Use the existing error handling patterns
3. Add proper logging for new features
4. Update tests for new functionality

## License

ISC License