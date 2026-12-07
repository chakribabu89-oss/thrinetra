import { randomUUID } from 'node:crypto';
import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  const requestId = randomUUID();
  res.setHeader('X-Request-Id', requestId);

  if (error instanceof ZodError) {
    return res.status(400).json({ error: 'Validation failed.', details: error.flatten(), requestId });
  }

  console.error(`[${requestId}]`, error);
  const includeStack = process.env.NODE_ENV !== 'production';
  return res.status(500).json({
    error: 'An unexpected server error occurred.',
    requestId,
    ...(includeStack ? { stack: error instanceof Error ? error.stack : String(error) } : {}),
  });
};
