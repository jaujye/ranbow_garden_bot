import { Annotation, MessagesAnnotation } from '@langchain/langgraph';

// Define the state for our restaurant bot workflow
export const RestaurantBotState = Annotation.Root({
  ...MessagesAnnotation.spec,
  userId: Annotation<string>(),
  sessionId: Annotation<string>(),
  userName: Annotation<string>(),
  queryType: Annotation<'business_hours' | 'menu' | 'general' | 'admin' | null>({
    value: (x, y) => y ?? x,
    default: () => null,
  }),
  businessHoursData: Annotation<any>({
    value: (x, y) => y ?? x,
    default: () => null,
  }),
  menuData: Annotation<any[]>({
    value: (x, y) => y ?? x,
    default: () => [],
  }),
  vectorSearchResults: Annotation<any[]>({
    value: (x, y) => y ?? x,
    default: () => [],
  }),
  conversationHistory: Annotation<Array<{
    role: 'user' | 'assistant';
    content: string;
    timestamp: Date;
  }>>({
    value: (x, y) => y ?? x,
    default: () => [],
  }),
  lastActivity: Annotation<Date>({
    value: (x, y) => y ?? x,
    default: () => new Date(),
  }),
  responseText: Annotation<string>({
    value: (x, y) => y ?? x,
    default: () => '',
  }),
  error: Annotation<string | null>({
    value: (x, y) => y ?? x,
    default: () => null,
  }),
  todayBusinessStatus: Annotation<any>({
    value: (x, y) => y ?? x,
    default: () => null,
  }),
  specialDays: Annotation<any[]>({
    value: (x, y) => y ?? x,
    default: () => [],
  }),
  currentDate: Annotation<string>({
    value: (x, y) => y ?? x,
    default: () => '',
  }),
  targetDate: Annotation<string>({
    value: (x, y) => y ?? x,
    default: () => '',
  }),
  targetDateString: Annotation<string>({
    value: (x, y) => y ?? x,
    default: () => '',
  }),
});

export type RestaurantBotStateType = typeof RestaurantBotState.State;