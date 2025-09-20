import { RestaurantBotStateType } from '../state';
import { isAdmin, isAdminCommand } from '../../utils/adminAuth';
import { logger } from '../../utils/logger';

/**
 * Admin Router Node - Routes messages to admin management if user is admin and message is admin command
 */
export async function adminRouter(state: RestaurantBotStateType): Promise<Partial<RestaurantBotStateType>> {
  try {
    const lastMessage = state.messages[state.messages.length - 1];
    const userMessage = lastMessage.content as string;
    const userId = state.userId;

    logger.info(`Admin router checking user: ${userId}, message: ${userMessage}`);

    // Check if user is admin
    const userIsAdmin = isAdmin(userId);

    // Check if message contains admin commands
    const messageIsAdminCommand = isAdminCommand(userMessage);

    logger.info(`User ${userId} admin status: ${userIsAdmin}, admin command: ${messageIsAdminCommand}`);

    if (userIsAdmin && messageIsAdminCommand) {
      logger.info(`Routing to admin management for user: ${userId}`);
      return {
        queryType: 'admin' as any, // We'll update the state type to include 'admin'
        lastActivity: new Date()
      };
    }

    // Not an admin command, continue with normal flow
    logger.info(`Continuing with normal routing for user: ${userId}, queryType: ${state.queryType}`);
    return {
      lastActivity: new Date()
    };
  } catch (error) {
    logger.error('Error in admin router:', error);
    return {
      error: 'Failed to route admin command'
    };
  }
}