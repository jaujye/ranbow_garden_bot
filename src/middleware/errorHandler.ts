import { Request, Response, NextFunction } from 'express';
import { SignatureValidationFailed, JSONParseError } from '@line/bot-sdk';
import { logger } from '../utils/logger';

export interface CustomError extends Error {
  status?: number;
  code?: string;
  details?: any;
}

/**
 * Global error handling middleware
 */
export function errorHandler(
  err: CustomError,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  // Log the error
  logger.error('Error occurred:', {
    message: err.message,
    status: err.status,
    code: err.code,
    stack: err.stack,
    url: req.url,
    method: req.method,
    ip: req.ip,
  });

  // Handle LINE SDK specific errors
  if (err instanceof SignatureValidationFailed) {
    logger.warn('LINE signature validation failed');
    res.status(401).json({
      error: 'Signature validation failed',
      message: 'Invalid LINE webhook signature',
    });
    return;
  }

  if (err instanceof JSONParseError) {
    logger.warn('LINE JSON parse error');
    res.status(400).json({
      error: 'JSON parse error',
      message: 'Invalid JSON in request body',
    });
    return;
  }

  // Handle database connection errors
  if (err.code === 'ECONNREFUSED') {
    res.status(503).json({
      error: 'Service unavailable',
      message: 'Database connection failed. Please try again later.',
    });
    return;
  }

  // Handle validation errors
  if (err.name === 'ValidationError' || err.status === 422) {
    res.status(422).json({
      error: 'Validation error',
      message: err.message,
      details: err.details,
    });
    return;
  }

  // Handle not found errors
  if (err.status === 404) {
    res.status(404).json({
      error: 'Not found',
      message: err.message || 'Resource not found',
    });
    return;
  }

  // Handle unauthorized errors
  if (err.status === 401) {
    res.status(401).json({
      error: 'Unauthorized',
      message: err.message || 'Authentication required',
    });
    return;
  }

  // Handle forbidden errors
  if (err.status === 403) {
    res.status(403).json({
      error: 'Forbidden',
      message: err.message || 'Access denied',
    });
    return;
  }

  // Handle rate limit errors
  if (err.status === 429) {
    res.status(429).json({
      error: 'Too many requests',
      message: 'Rate limit exceeded. Please try again later.',
    });
    return;
  }

  // Default error response
  const statusCode = err.status || 500;
  const message = err.message || 'Internal server error';

  res.status(statusCode).json({
    error: 'Error',
    message: statusCode === 500 ? 'An unexpected error occurred' : message,
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
}

/**
 * 404 Not Found middleware
 */
export function notFoundHandler(req: Request, res: Response): void {
  logger.warn(`404 - Not Found: ${req.method} ${req.url}`);
  res.status(404).json({
    error: 'Not found',
    message: `Cannot ${req.method} ${req.url}`,
  });
}

/**
 * Async error wrapper for route handlers
 */
export function asyncHandler(fn: Function) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}