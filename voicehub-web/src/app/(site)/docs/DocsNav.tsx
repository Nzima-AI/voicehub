import Link from 'next/link';
import { ARTICLES, GROUPS } from './content';

/** The docs sidebar: every article, grouped, with the current one marked. */
export default function DocsNav({ current }: { current?: string }) {
  return (
    <nav className="vh-docs-nav" aria-label="Documentation">
      <Link href="/docs" className="vh-docs-home" aria-current={current ? undefined : 'page'}>All guides</Link>
      {GROUPS.map((group) => (
        <div key={group}>
          <p>{group}</p>
          <ul>
            {ARTICLES.filter((a) => a.group === group).map((a) => (
              <li key={a.slug}><Link href={`/docs/${a.slug}`} aria-current={a.slug === current ? 'page' : undefined}>{a.title}</Link></li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}
