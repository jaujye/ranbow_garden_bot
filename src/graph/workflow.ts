import { StateGraph, START, END, MemorySaver } from '@langchain/langgraph';
import { RestaurantBotState, RestaurantBotStateType } from './state';
import { entryNode } from './nodes/entryNode';
import { adminRouter } from './nodes/adminRouter';
import { adminManagement } from './nodes/adminManagement';
import { businessHoursNode } from './nodes/businessHoursNode';
import { menuNode } from './nodes/menuNode';
import { llmNode } from './nodes/llmNode';
import { logger } from '../utils/logger';

// Conditional routing function directly from entry node
function routeFromEntry(state: RestaurantBotStateType): string {
  logger.info(`Routing from entry, query type: ${state.queryType}`);

  switch (state.queryType) {
    case 'admin':
      return 'admin_router';
    case 'business_hours':
      return 'business_hours';
    case 'menu':
      return 'menu';
    case 'general':
    default:
      return 'llm';
  }
}

// Conditional routing function after adminRouter (only for admin queries)
function routeAfterAdminCheck(state: RestaurantBotStateType): string {
  logger.info(`Routing after admin check, query type: ${state.queryType}`);

  switch (state.queryType) {
    case 'admin':
      return 'admin_management';
    case 'business_hours':
      return 'business_hours';
    case 'menu':
      return 'menu';
    case 'general':
    default:
      return 'llm';
  }
}

// Create the workflow graph
export function createWorkflow() {
  logger.info('Creating LangGraph workflow');

  // Initialize the state graph
  const workflow = new StateGraph(RestaurantBotState)
    // Add nodes
    .addNode('entry', entryNode)
    .addNode('admin_router', adminRouter)
    .addNode('admin_management', adminManagement)
    .addNode('business_hours', businessHoursNode)
    .addNode('menu', menuNode)
    .addNode('llm', llmNode)

    // Define edges
    // Start -> Entry node -> Conditional routing
    .addEdge(START, 'entry')

    // Conditional routing directly from entry node
    .addConditionalEdges(
      'entry',
      routeFromEntry,
      {
        'admin_router': 'admin_router',
        'business_hours': 'business_hours',
        'menu': 'menu',
        'llm': 'llm',
      }
    )

    // Conditional routing from admin router (only for admin queries)
    .addConditionalEdges(
      'admin_router',
      routeAfterAdminCheck,
      {
        'admin_management': 'admin_management',
        'business_hours': 'business_hours',
        'menu': 'menu',
        'llm': 'llm',
      }
    )

    // Admin management goes directly to END (already has response)
    .addEdge('admin_management', END)

    // Business hours and menu nodes go to LLM for response generation
    .addEdge('business_hours', 'llm')
    .addEdge('menu', 'llm')

    // LLM node goes to END
    .addEdge('llm', END);

  // Create memory saver for conversation persistence
  const memorySaver = new MemorySaver();

  // Compile the workflow with memory
  const compiledWorkflow = workflow.compile({
    checkpointer: memorySaver,
  });

  logger.info('Workflow compiled successfully');

  return compiledWorkflow;
}

// Alternative workflow with Redis-based checkpointing
export function createWorkflowWithRedisCheckpointer() {
  logger.info('Creating LangGraph workflow with Redis checkpointer');

  // Custom Redis checkpointer implementation
  const redisCheckpointer = {
    async get(threadId: string) {
      const { redisService } = await import('../services/redisService');
      return await redisService.getCheckpoint(threadId);
    },

    async put(threadId: string, checkpoint: any) {
      const { redisService } = await import('../services/redisService');
      await redisService.setCheckpoint(threadId, checkpoint);
    },

    async list() {
      // Implementation for listing checkpoints if needed
      return [];
    },
  };

  // Initialize the state graph
  const workflow = new StateGraph(RestaurantBotState)
    // Add nodes
    .addNode('entry', entryNode)
    .addNode('admin_router', adminRouter)
    .addNode('admin_management', adminManagement)
    .addNode('business_hours', businessHoursNode)
    .addNode('menu', menuNode)
    .addNode('llm', llmNode)

    // Define edges
    .addEdge(START, 'entry')

    // Conditional routing directly from entry node
    .addConditionalEdges(
      'entry',
      routeFromEntry,
      {
        'admin_router': 'admin_router',
        'business_hours': 'business_hours',
        'menu': 'menu',
        'llm': 'llm',
      }
    )

    // Conditional routing from admin router (only for admin queries)
    .addConditionalEdges(
      'admin_router',
      routeAfterAdminCheck,
      {
        'admin_management': 'admin_management',
        'business_hours': 'business_hours',
        'menu': 'menu',
        'llm': 'llm',
      }
    )
    .addEdge('admin_management', END)
    .addEdge('business_hours', 'llm')
    .addEdge('menu', 'llm')
    .addEdge('llm', END);

  // Compile the workflow with Redis checkpointer
  const compiledWorkflow = workflow.compile({
    checkpointer: redisCheckpointer as any,
  });

  logger.info('Workflow with Redis checkpointer compiled successfully');

  return compiledWorkflow;
}

// Helper function to execute workflow for a user message
export async function processUserMessage(
  userId: string,
  userMessage: string,
  userName?: string
) {
  try {
    logger.info(`Processing message for user ${userId}: ${userMessage}`);

    const workflow = createWorkflow();
    const sessionId = `session_${userId}_${new Date().toDateString()}`;

    // Prepare initial state
    const initialState: Partial<RestaurantBotStateType> = {
      messages: [{ role: 'human', content: userMessage, id: Date.now().toString() }] as any,
      userId,
      sessionId,
      userName: userName || 'Customer',
      queryType: null as 'business_hours' | 'menu' | 'general' | 'admin' | null,
      businessHoursData: null as any,
      menuData: [] as any[],
      vectorSearchResults: [] as any[],
      conversationHistory: [] as any[],
      lastActivity: new Date(),
      responseText: '',
      error: null as string | null,
    };

    // Execute the workflow
    const config = {
      configurable: {
        thread_id: sessionId,
        userId,
      },
      streamMode: 'values' as const,
    };

    let finalState: RestaurantBotStateType | null = null;

    // Stream through the workflow
    for await (const state of await workflow.stream(initialState, config)) {
      finalState = state as RestaurantBotStateType;
      logger.debug('Workflow state update:', {
        queryType: state.queryType,
        hasBusinessHours: !!state.businessHoursData,
        hasMenuData: state.menuData?.length > 0,
        hasResponse: !!state.responseText,
      });
    }

    if (finalState) {
      logger.info('Workflow execution completed successfully');
      return {
        response: finalState.responseText,
        data: {
          queryType: finalState.queryType,
          businessHours: finalState.businessHoursData,
          menuItems: finalState.menuData,
        },
      };
    } else {
      throw new Error('Workflow did not produce a final state');
    }
  } catch (error) {
    logger.error('Error processing user message:', error);
    throw error;
  }
}