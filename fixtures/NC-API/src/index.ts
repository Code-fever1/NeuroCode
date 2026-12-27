import express from 'express';
import { createOrder } from './orders/orderHandler';

const app = express();
app.use(express.json());

app.get('/health', (_req, res) => {
  res.status(200).json({ ok: true });
});

app.post('/orders', createOrder);

export default app;
