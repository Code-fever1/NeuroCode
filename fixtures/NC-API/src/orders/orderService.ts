export interface OrderRequest {
  sku: string;
  quantity: number;
}

export interface Order {
  id: string;
  sku: string;
  quantity: number;
}

export function placeOrder(input: OrderRequest): Order {
  if (!input.sku) {
    throw new Error('sku is required');
  }
  // Seeded defect (AT-11): quantity below 1 is not rejected here.
  return { id: 'ord-1', sku: input.sku, quantity: input.quantity };
}
