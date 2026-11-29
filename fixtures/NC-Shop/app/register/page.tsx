export default function RegisterPage() {
  return (
    <main>
      <form>
        <label htmlFor="username">Username</label>
        <input id="username" name="username" type="text" required maxLength={20} />
        <label htmlFor="email">Email</label>
        <input id="email" name="email" type="email" required />
        <label>
          Password
          <input name="password" type="password" required minLength={8} />
        </label>
        <button type="submit">Create account</button>
      </form>
    </main>
  );
}
