export default function LoginPage() {
  return (
    <main>
      <form>
        <label htmlFor="login-email">Email</label>
        <input id="login-email" name="email" type="email" required />
        <label htmlFor="login-password">Password</label>
        <input id="login-password" name="password" type="password" required minLength={8} />
        <button type="submit">Sign in</button>
      </form>
    </main>
  );
}
