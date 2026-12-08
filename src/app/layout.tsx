import type { Metadata, Viewport } from 'next';
import './globals.css';
const TITLE = 'Halaverga — Return to Earth';
const DESCRIPTION = 'Drop into the ash. Clear the rogue patrol over the flooded canal. A playable browser 3D flight experience.';
const OG_IMAGE = 'https://halaverga.com/og-image.png';

export const metadata: Metadata = {
  metadataBase: new URL('https://halaverga.com'),
  title: TITLE,
  description: DESCRIPTION,
  robots: { index: false, follow: false },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: 'https://halaverga.com',
    siteName: 'Halaverga',
    type: 'website',
    images: [{ url: OG_IMAGE, width: 1200, height: 630, alt: 'Halaverga — Return to Earth: lone explorer overlooking flooded city ruins under ash clouds' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: TITLE,
    description: DESCRIPTION,
    images: [OG_IMAGE],
  },
  // Add to Home Screen opens full screen (no Safari bars to swipe into). Next 16 emits only mobile-web-app-capable, so the
  // older Apple name is added through `other` for iOS versions that still read it.
  appleWebApp: { capable: true, title: 'Halaverga', statusBarStyle: 'black-translucent' },
  other: { 'apple-mobile-web-app-capable': 'yes' },
};
// Page zoom stays allowed (no maximumScale/userScalable): play blocks pinch itself and pausing gives it back.
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#111210' };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
