import { notFound } from 'next/navigation';
import Script from 'next/script';
import { db } from '@/lib/db';
import { getWorkspace } from '@/lib/workspace';

export const metadata = { title: 'Test website chat', robots: { index: false, follow: false } };

export default async function WidgetTest({ searchParams }: { searchParams: { token?: string; color?: string } }) {
  const { accountId } = await getWorkspace();
  const token = searchParams.token;
  if (typeof token !== 'string') notFound();
  const agent = await db.agent.findFirst({
    where: { accountId, widgetToken: token, isActive: true, channels: { has: 'WEBCHAT' } },
    select: { name: true },
  });
  if (!agent) notFound();

  const color = typeof searchParams.color === 'string' && /^#[0-9a-f]{6}$/i.test(searchParams.color)
    ? searchParams.color : '#0b3b3c';
  return (
    <main className="mx-auto max-w-xl p-8">
      <h1 className="page-title mb-3">Test {agent.name}</h1>
      <p className="text-sm text-ink-muted">Open the chat bubble to try the live widget. Test messages can appear in your workspace inbox and trigger this agent’s configured actions.</p>
      <Script src="/widget.js" data-agent-token={token} data-api-base="" data-color={color} />
    </main>
  );
}
