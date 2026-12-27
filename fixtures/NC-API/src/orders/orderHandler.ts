import type { Request, Response } from 'express';
import { placeOrder } from './orderService';

export function createOrder(req: Request, res: Response): void {
  try {
    const order = placeOrder(req.body as { sku?: string; quantity?: number });
    res.status(201).json(order);
  } catch {
    // Seeded defect (AT-11): a negative quantity becomes HTTP 500 instead of 400.
    res.status(500).json({ error: 'failed' });
  }
}
