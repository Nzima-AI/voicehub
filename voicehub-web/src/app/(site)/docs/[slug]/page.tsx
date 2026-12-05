import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ArrowLeft, ArrowRight } from '@phosphor-icons/react/dist/ssr';
import { ARTICLES, findArticle } from '../content';
import DocsNav from '../DocsNav';

export function generateStaticParams() {
  return ARTICLES.map((a) => ({ slug: a.slug }));
}

export function generateMetadata({ params }: { params: { slug: string } }): Metadata {
  const article = findArticle(params.slug);
  return article ? { title: article.title, description: article.summary } : {};
}

export default function DocArticle({ params }: { params: { slug: string } }) {
  const article = findArticle(params.slug);
  if (!article) notFound();
  const i = ARTICLES.indexOf(article);
  const prev = ARTICLES[i - 1];
  const next = ARTICLES[i + 1];
  return (
    <div className="vh-docs">
      <DocsNav current={article.slug} />
      <article className="vh-docs-body">
        <p className="vh-docs-kicker">{article.group}</p>
        <h1 className="vh-docs-title">{article.title}</h1>
        <p className="vh-docs-lead">{article.summary}</p>
        <div className="vh-prose">{article.body}</div>
        <nav className="vh-docs-pager" aria-label="More guides">
          {prev ? <Link href={`/docs/${prev.slug}`}><ArrowLeft size={16} /><span><small>Previous</small>{prev.title}</span></Link> : <span />}
          {next && <Link href={`/docs/${next.slug}`} className="text-right"><span><small>Next</small>{next.title}</span><ArrowRight size={16} /></Link>}
        </nav>
      </article>
    </div>
  );
}
