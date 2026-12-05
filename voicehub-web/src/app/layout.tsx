import type { Metadata } from 'next';
import './globals.css';

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? 'https://voicehub-nu.vercel.app';

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  title: { default: 'VoiceHub — AI customer service agents', template: '%s · VoiceHub' },
  description: 'Build AI agents that answer calls, WhatsApp and web chat, and hand customers to your team.',
  icons: { icon: '/landing/favicon.svg' },
  openGraph: { type: 'website', siteName: 'VoiceHub', images: ['/landing/share.jpg'] },
};

// Fonts load from Google's stylesheet, the same faces as the landing page.
// (next/font's build-time Google fetch crashed the Vercel build on these faces.)
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Schibsted+Grotesk:wght@400..700&family=Outfit:wght@300..600&family=JetBrains+Mono:wght@400..500&display=swap"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
