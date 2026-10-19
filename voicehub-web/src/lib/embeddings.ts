const EMBEDDINGS_URL = 'https://api.openai.com/v1/embeddings';
const MODEL = 'text-embedding-3-small'; // 1536 dimensions — matches KnowledgeChunk.embedding's declared size in schema.prisma

/**
 * The one new external provider this feature needs — Groq (used for chat)
 * doesn't offer an embeddings endpoint. Requires OPENAI_API_KEY. If it's
 * not set, callers should catch the thrown error and fall back to
 * keyword-based retrieval (see knowledgeBase.ts) rather than let this take
 * down knowledge base indexing/search entirely.
 */
export async function embedTexts(texts: string[]): Promise<number[][]> {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error('OPENAI_API_KEY is not set — cannot generate embeddings.');
  }
  if (texts.length === 0) return [];

  const res = await fetch(EMBEDDINGS_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ model: MODEL, input: texts }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`OpenAI embeddings request failed: ${res.status} ${text}`);
  }

  const data = await res.json();
  // OpenAI guarantees results are returned in the same order as the input.
  return data.data.map((d: { embedding: number[] }) => d.embedding);
}

export async function embedText(text: string): Promise<number[]> {
  const [embedding] = await embedTexts([text]);
  return embedding;
}

/** Formats a JS number array as the string literal pgvector expects: "[0.1,0.2,...]" */
export function toVectorLiteral(embedding: number[]): string {
  return `[${embedding.join(',')}]`;
}
