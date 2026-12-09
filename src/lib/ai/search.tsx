import { generateEmbedding } from './embedding';
import { withOrg } from '@/lib/with-org';

export interface SearchResult {
  id: string;
  documentId: string;
  content: string;
  similarity: number;
}

export async function findSimilarChunks(
  query: string,
  organizationId: string,
  limit: number = 4,
  threshold: number = 0.3
): Promise<SearchResult[]> {
  const safeLimit = Number.isInteger(limit) && limit > 0 ? Math.min(limit, 20) : 4;
  const safeThreshold = Number.isFinite(threshold) ? threshold : 0.3;

  const queryVector = await generateEmbedding(query);
  if (queryVector.length === 0 || queryVector.some((value) => !Number.isFinite(value))) {
    throw new Error('Получен некорректный эмбеддинг запроса');
  }
  const vectorString = `[${queryVector.join(',')}]`;
  const fetchLimit = Math.min(safeLimit * 3, 20);

  return withOrg(organizationId, async (tx) => {
    const results = await tx.$queryRaw<SearchResult[]>`
      SELECT
        id,
        "documentId",
        content,
        similarity
      FROM match_document_chunks_hybrid(
        ${vectorString}::vector,
        ${query},
        ${organizationId},
        ${fetchLimit}::int,
        ${safeThreshold}::float
      )
    `;

    const seen = new Set<string>();
    const uniqueResults: SearchResult[] = [];
    for (const result of results) {
      const fingerprint = result.content.replace(/\s+/g, ' ').slice(0, 120);
      if (seen.has(fingerprint)) continue;
      seen.add(fingerprint);
      uniqueResults.push(result);
      if (uniqueResults.length >= safeLimit) break;
    }

    return uniqueResults;
  });
}
