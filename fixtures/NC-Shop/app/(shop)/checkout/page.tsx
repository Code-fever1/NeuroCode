export default function CheckoutPage() {
  return (
    <main>
      <form>
        <label htmlFor="quantity">Quantity</label>
        <input id="quantity" name="quantity" type="number" required min={1} max={99} />
        <input name="coupon" type="text" />
        <button type="submit">Place order</button>
      </form>
    </main>
  );
}
