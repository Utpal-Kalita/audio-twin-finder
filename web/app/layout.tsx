import type { Metadata, Viewport } from 'next';
import './globals.css';
import { MatchBanner } from '@/components/MatchBanner';

const SITE = 'https://audio-twin-web.roadsense-demo.workers.dev';
const OG_TITLE = 'Audio Twin Finder: meet your Wrapped Audio Twin';
const OG_DESC = 'An opt-in way to find your Spotify Wrapped Audio Twin: post what your twin card says, and if your twin posts theirs too, you both get told.';

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: OG_TITLE,
  description: 'An opt-in way to find your Audio Twin. Post what your twin card says; if your twin posts too, you both get told. Nothing is public. Not affiliated with Spotify.',
  openGraph: {
    type: 'website',
    url: SITE,
    title: OG_TITLE,
    description: OG_DESC,
    images: [{ url: '/share-card.png', width: 1200, height: 630, alt: 'My Audio Twin is still searching - Audio Twin Finder' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: OG_TITLE,
    description: OG_DESC,
    images: ['/share-card.png'],
  },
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
