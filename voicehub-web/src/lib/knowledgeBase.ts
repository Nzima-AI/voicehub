/**
 * Two retrieval strategies live here:
 *
 * 1. `selectRelevantContext` — keyword-overlap over raw paragraphs, no
 *    external dependency. Used whenever real embeddings aren't available
 *    (OPENAI_API_KEY unset, or a KB hasn't been indexed yet).
 * 2. `retrieveRelevantChunks` — real semantic search: chunk the KB's text,
 *    embed each chunk (OpenAI, since Groq doesn't offer an embeddings
 *    endpoint), store in pgvector, and at query time embed the question
 *    and pull the nearest chunks by cosine distance. This is the actual
 *    fix for the class of mistake keyword overlap can't catch — a query
 *    and its answer sharing no vocabulary at all.
 *
 * Callers should try #2 first and fall back to #1 on any failure (missing
 * key, KB not indexed, embeddings API down) — see resolve/route.ts and
 * textChatEngine.ts for exactly that fallback chain.
 */
import crypto from 'crypto';
import { db } from './db';
import { embedText, embedTexts, toVectorLiteral } from './embeddings';

const STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'is', 'are', 'was', 'were', 'be', 'been',
  'to', 'of', 'in', 'on', 'for', 'with', 'as', 'at', 'by', 'from', 'this', 'that',
  'it', 'its', 'i', 'you', 'we', 'they', 'do', 'does', 'did', 'can', 'will',
  'what', 'how', 'when', 'where', 'why', 'my', 'your', 'our',
]);

function tokenize(text: string): Set<string> {
  return new Set(
    text.toLowerCase().match(/[a-z0-9]+/g)?.filter((w) => w.length > 2 && !STOPWORDS.has(w)) ?? []
  );
}

/**
 * Returns the subset of `rawText`'s paragraphs most relevant to `query`,
 * concatenated, capped at `maxChars`. If the whole document already fits
 * under the cap, returns it unchanged (no point scoring/discarding
 * anything for a genuinely small KB).
 */
export function selectRelevantContext(rawText: string, query: string, maxChars = 4000): string {
  if (!rawText) return '';
  if (rawText.length <= maxChars) return rawText;

  const paragraphs = rawText.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const queryTokens = tokenize(query);

  const scored = paragraphs.map((p) => {
    const pTokens = tokenize(p);
    let overlap = 0;
    for (const t of queryTokens) if (pTokens.has(t)) overlap++;
    return { paragraph: p, score: overlap };
  });

  scored.sort((a, b) => b.score - a.score);

  const selected: string[] = [];
  let usedChars = 0;
  for (const { paragraph, score } of scored) {
    if (score === 0 && selected.length > 0) break; // once relevance drops to zero, stop — don't pad with irrelevant filler
    if (usedChars + paragraph.length > maxChars) continue;
    selected.push(paragraph);
    usedChars += paragraph.length;
  }

  // Nothing scored above zero (query shares no vocabulary with the doc at
  // all) — fall back to the first N characters rather than sending nothing.
  if (selected.length === 0) return rawText.slice(0, maxChars);

  return selected.join('\n\n');
}

const MAX_CHUNK_CHARS = 1500; // roughly 250-300 words — small enough for precise retrieval, large enough to keep context coherent

/** Paragraph-aware chunking: merges small paragraphs up to the size budget, splits an oversized one by sentence. */
export function chunkText(rawText: string): string[] {
  const paragraphs = rawText.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const chunks: string[] = [];
  let current = '';

  for (const paragraph of paragraphs) {
    const candidate = current ? `${current}\n\n${paragraph}` : paragraph;

    if (candidate.length <= MAX_CHUNK_CHARS) {
      current = candidate;
      continue;
    }

    if (current) chunks.push(current);

    if (paragraph.length <= MAX_CHUNK_CHARS) {
      current = paragraph;
    } else {
      // A single paragraph bigger than the budget — split by sentence instead.
      const sentences = paragraph.match(/[^.!?]+[.!?]+(\s+|$)/g) ?? [paragraph];
      let sentenceChunk = '';
      for (const sentence of sentences) {
        if ((sentenceChunk + sentence).length > MAX_CHUNK_CHARS && sentenceChunk) {
          chunks.push(sentenceChunk.trim());
          sentenceChunk = sentence;
        } else {
          sentenceChunk += sentence;
        }
      }
      current = sentenceChunk.trim();
    }
  }
  if (current) chunks.push(current);

  return chunks;
}

/**
 * Chunks and embeds a knowledge base's current rawContext, replacing any
 * previously stored chunks. Runs inline (not a background job) — fine for
 * the FAQ-page-sized documents this is built for; a genuinely large upload
 * would want this moved to a queue instead of blocking the save request.
 */
export async function indexKnowledgeBase(knowledgeBaseId: string): Promise<{ chunkCount: number }> {
  const kb = await db.knowledgeBase.findUnique({ where: { id: knowledgeBaseId } });
  if (!kb) throw new Error('Knowledge base not found');

  const chunks = chunkText(kb.rawContext);
  if (chunks.length === 0) {
    await db.knowledgeChunk.deleteMany({ where: { knowledgeBaseId } });
    await db.knowledgeBase.update({ where: { id: knowledgeBaseId }, data: { indexedAt: new Date() } });
    return { chunkCount: 0 };
  }

  const embeddings = await embedTexts(chunks);

  await db.knowledgeChunk.deleteMany({ where: { knowledgeBaseId } });

  for (let i = 0; i < chunks.length; i++) {
    const id = crypto.randomUUID();
    const vectorLiteral = toVectorLiteral(embeddings[i]);
    await db.$executeRaw`
      INSERT INTO "KnowledgeChunk" (id, "knowledgeBaseId", content, embedding, "chunkIndex", "createdAt")
      VALUES (${id}, ${knowledgeBaseId}, ${chunks[i]}, ${vectorLiteral}::vector, ${i}, now())
    `;
  }

  await db.knowledgeBase.update({ where: { id: knowledgeBaseId }, data: { indexedAt: new Date() } });
  return { chunkCount: chunks.length };
}

/**
 * Real semantic search: embeds `query` and returns the `topK` nearest
 * chunks by cosine distance, concatenated. Throws if the KB has no
 * embedded chunks yet or OPENAI_API_KEY isn't set — callers should catch
 * and fall back to `selectRelevantContext` over the raw text instead.
 */
export async function retrieveRelevantChunks(knowledgeBaseId: string, query: string, topK = 4): Promise<string> {
  const queryVector = toVectorLiteral(await embedText(query));

  const rows = await db.$queryRaw<{ content: string }[]>`
    SELECT content
    FROM "KnowledgeChunk" AS chunk
    JOIN "KnowledgeBase" AS kb ON kb.id = chunk."knowledgeBaseId"
    WHERE chunk."knowledgeBaseId" = ${knowledgeBaseId} AND kb."indexedAt" IS NOT NULL
    ORDER BY embedding <=> ${queryVector}::vector
    LIMIT ${topK}
  `;

  if (rows.length === 0) throw new Error('No indexed chunks for this knowledge base yet.');
  return rows.map((r) => r.content).join('\n\n');
}
