import { randomInt } from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';

export const asyncHandler = (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };

export function makeKey() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const part = (length: number) => Array.from({ length }, () => alphabet[randomInt(alphabet.length)]).join('');
  return `THRIN-${part(4)}-${part(3)}`;
}
