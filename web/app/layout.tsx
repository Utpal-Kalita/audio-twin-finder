import type { Metadata, Viewport } from 'next';
import './globals.css';
import { MatchBanner } from '@/components/MatchBanner';

export const metadata: Metadata = {
  title: 'Audio Twin Finder: meet your Wrapped Audio Twin',
  description: 'An opt-in way to find your Audio Twin. Post what your twin card says; if your twin posts too, you both get told. Nothing is public. Not affiliated with Spotify.',
};
export const viewport: Viewport = { themeColor: '#140f24', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head><link rel="preload" href="/fonts/figtree-latin.woff2" as="font" type="font/woff2" crossOrigin="" /></head>
      <body><MatchBanner />{children}</body>
    </html>
  );
}
