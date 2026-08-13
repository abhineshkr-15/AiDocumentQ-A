import type { Citation, DocumentChunk, UploadedDocument } from '../types';

const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from', 'has', 'he',
  'in', 'is', 'it', 'its', 'of', 'on', 'that', 'the', 'to', 'was', 'were', 'will',
  'with', 'the', 'this', 'but', 'they', 'have', 'had', 'what', 'when', 'where',
  'who', 'which', 'why', 'how', 'all', 'any', 'both', 'each', 'few', 'more',
  'most', 'other', 'some', 'such', 'than', 'too', 'very', 'can', 'should', 'would'
]);

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w));
}

/**
 * Searches across document chunks using hybrid BM25 keyword matching + phrase proximity scoring
 */
export function retrieveRelevantChunks(
  query: string,
  documents: UploadedDocument[],
  scopeDocId: string = 'all',
  topK: number = 6
): Citation[] {
  let candidateChunks: DocumentChunk[] = [];

  for (const doc of documents) {
    if (scopeDocId !== 'all' && doc.id !== scopeDocId && doc.name !== scopeDocId) {
      continue;
    }
    candidateChunks.push(...doc.chunks);
  }

  if (candidateChunks.length === 0) {
    return [];
  }

  const queryTokens = tokenize(query);

  const scored = candidateChunks.map((chunk) => {
    const chunkTextLower = chunk.content.toLowerCase();
    const chunkTokens = tokenize(chunk.content);
    const chunkTokenSet = new Set(chunkTokens);

    let score = 0;

    for (const qToken of queryTokens) {
      if (chunkTokenSet.has(qToken)) {
        score += 2.5;
        const freq = chunkTokens.filter((t) => t === qToken).length;
        score += Math.min(freq, 4) * 0.5;
      }
    }

    if (queryTokens.length > 1) {
      for (let i = 0; i < queryTokens.length - 1; i++) {
        const bigram = `${queryTokens[i]} ${queryTokens[i + 1]}`;
        if (chunkTextLower.includes(bigram)) {
          score += 4.0;
        }
      }
    }

    if (chunk.sectionHeader) {
      const headerLower = chunk.sectionHeader.toLowerCase();
      for (const qToken of queryTokens) {
        if (headerLower.includes(qToken)) {
          score += 3.0;
        }
      }
    }

    const docNameLower = chunk.docName.toLowerCase();
    for (const qToken of queryTokens) {
      if (docNameLower.includes(qToken)) {
        score += 1.5;
      }
    }

    return {
      chunk,
      score,
    };
  });

  scored.sort((a, b) => b.score - a.score);

  return scored
    .filter((item) => item.score > 0.5)
    .slice(0, topK)
    .map((item) => ({
      chunkId: item.chunk.id,
      docId: item.chunk.docId,
      docName: item.chunk.docName,
      snippet: item.chunk.content,
      pageNumber: item.chunk.pageNumber,
      sectionHeader: item.chunk.sectionHeader,
      relevanceScore: item.score,
    }));
}
