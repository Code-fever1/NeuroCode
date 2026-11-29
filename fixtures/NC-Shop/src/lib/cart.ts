export function normaliseQuantity(quantity: number): number {
  return quantity;
}

export function addToCart(quantity: number): { accepted: boolean; quantity: number } {
  // Seeded defect (AT-10): a negative quantity is accepted.
  const next = normaliseQuantity(quantity);
  return { accepted: true, quantity: next };
}

export const isInStock = (qty: number): boolean => qty > 0;

export function useCart(initial: number): { count: number } {
  return { count: initial };
}
