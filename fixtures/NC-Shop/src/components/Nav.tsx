import Link from 'next/link';

export function Nav() {
  return (
    <nav>
      <Link href="/products">Products</Link>
      <Link href="/login">Login</Link>
      <Link href="/register">Register</Link>
      <Link href="/checkout">Checkout</Link>
    </nav>
  );
}
