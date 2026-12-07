import { load } from 'cheerio';
import { requestPublicHttps } from './publicHttps';

export async function importKnowledgeSource(url: string) {
  const { status, contentType, body } = await requestPublicHttps(url, {
    headers: { Accept: 'text/html, text/plain, text/markdown' },
    maxBytes: 1_000_000,
  });
  if (status < 200 || status >= 300) throw new Error('The page could not be read. Paste the final public URL.');
  let title = '';
  let text: string;
  if (/^text\/html\b/i.test(contentType)) {
    const $ = load(body);
    title = $('title').first().text().trim().slice(0, 200);
    $('script, style, noscript, nav, header, footer, aside, form, svg, iframe, template, [hidden]').remove();
    const content = $('main').first().length ? $('main').first()
      : $('article').first().length ? $('article').first() : $('body');
    content.find('h1,h2,h3,h4,p,li,dt,dd,br,tr,blockquote').append('\n');
    text = content.text();
  } else if (/^text\/(plain|markdown)\b/i.test(contentType)) {
    text = body;
  } else {
    throw new Error('Use an HTML, plain-text or Markdown page.');
  }
  const cleaned = text.split(/\r?\n/).map((line) => line.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n\n').slice(0, 30_000);
  if (cleaned.length < 20) throw new Error('The page did not contain readable text.');
  return { title, text: cleaned, url };
}
