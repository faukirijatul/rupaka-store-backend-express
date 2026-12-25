import { RequestHandler } from 'express';
import { ZodError, ZodSchema } from 'zod';

export function validate(schema: ZodSchema): RequestHandler {
  return (req, res, next) => {
    try {
      const parsed = schema.parse(req.body);
      req.body = parsed;
      (req as any).validatedBody = parsed;
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        const messages = error.issues.map((e) => e.message).join(', ');
        return res.status(400).json({ success: false, message: messages });
      }
      return res.status(500).json({ success: false, message: 'Validation error' });
    }
  };
}
