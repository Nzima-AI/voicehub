import Link from 'next/link';
import type { Metadata } from 'next';
import { ArrowUpRight } from '@phosphor-icons/react/dist/ssr';
import { ARTICLES, GROUPS } from './content';
import DocsNav from './DocsNav';

export const metadata: Metadata = { title: 'Docs', description: 'Guides for building VoiceHub agents and running them on calls, WhatsApp and web chat.' };

export default function DocsHome() {
  return (
    <div className="vh-docs">
      <DocsNav />
      <div className="vh-docs-body">
        <header className="vh-page-heading mb-8"><div><h1>Docs</h1><p>Everything you need to build an agent, put it on your channels and run it with your team.</p></div></header>
        {GROUPS.map((group) => (
          <section key={group} className="mb-10">
            <h2 className="vh-docs-group">{group}</h2>
            <div className="vh-docs-cards">
              {ARTICLES.filter((a) => a.group === group).map((a) => (
                <Link key={a.slug} href={`/docs/${a.slug}`} className="vh-docs-card">
                  <strong>{a.title}</strong><span>{a.summary}</span>
                  <i aria-hidden="true"><ArrowUpRight size={18} /></i>
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
