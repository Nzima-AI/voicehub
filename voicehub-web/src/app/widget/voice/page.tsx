import { notFound } from 'next/navigation';
import VoicePreview from '@/components/VoicePreview';
import { loadWidgetVoice } from '@/lib/widgetVoice';

export const metadata = { title: 'Voice assistant', robots: { index: false, follow: false }, referrer: 'no-referrer' };

export default async function WidgetVoicePage({ searchParams }: { searchParams: { token?: string } }) {
  const token = searchParams.token;
  if (typeof token !== 'string' || !/^[a-z0-9-]{1,100}$/i.test(token)) notFound();

  const agent = await loadWidgetVoice(token);
  if (!agent) notFound();

  return (
    <main className="mx-auto max-w-xl p-4 sm:p-8">
      <h1 className="page-title mb-4">Talk to {agent.name}</h1>
      <VoicePreview publicToken={token} />
    </main>
  );
}
