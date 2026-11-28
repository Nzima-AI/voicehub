import type { Metadata } from 'next';
import { Schibsted_Grotesk, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const text = Schibsted_Grotesk({ subsets: ['latin'], variable: '--font-text', display: 'swap' });
const mono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-mono', display: 'swap', weight: ['400', '500'] });

export const metadata: Metadata = {
  title: 'VoiceHub — AI customer service agents',
  description: 'Build AI agents that answer calls, WhatsApp and web chat, and hand customers to your team.',
  icons: { icon: '/landing/favicon.svg' },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${text.variable} ${mono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
