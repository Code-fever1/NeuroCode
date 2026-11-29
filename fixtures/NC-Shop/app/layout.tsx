import { Nav } from '../src/components/Nav';

export default function RootLayout({ children }: { children: unknown }) {
  return (
    <html lang="en">
      <body>
        <Nav />
        {children}
      </body>
    </html>
  );
}
