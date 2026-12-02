import Link from 'next/link';
import { Logo } from './Icons';

export function TopBar() {
  return (
    <header className="wrap bar">
      <Link href="/" className="logo"><Logo /> Audio Twin Finder</Link>
      <nav aria-label="Main">
        <Link href="/me/">My card</Link>
        <Link href="/explore/">Explore</Link>
        <Link href="/privacy/">Privacy</Link>
      </nav>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="wrap foot">
      <nav aria-label="Footer">
        <Link href="/post/">Post my card</Link>
        <Link href="/me/">Manage or delete my card</Link>
        <Link href="/privacy/">Privacy</Link>
      </nav>
      <p>Audio Twin Finder is a fan-made project. It is not affiliated with, endorsed by or connected to Spotify. &ldquo;Spotify&rdquo; and &ldquo;Wrapped&rdquo; are trademarks of Spotify AB.</p>
    </footer>
  );
}
