import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'VoiceHub — AI customer service agents',
  description: 'Build AI agents that answer calls, WhatsApp and web chat, and hand customers to your team.',
  icons: { icon: '/landing/favicon.svg' },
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
