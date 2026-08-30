import { google } from '@ai-sdk/google';
import { embed, embedMany } from 'ai';

const embeddingModel = google.embeddingModel('gemini-embedding-001');
const embeddingProviderOptions = {
  google: {
    outputDimensionality: 768,
  },
};

const EMBEDDING_BATCH_SIZE = 100;

/**
 * Генерация эмбеддинга для одного фрагмента текста
 */
export async function generateEmbedding(text: string): Promise<number[]> {
  const cleanedText = text.replace(/\n/g, ' ').trim();
  if (!cleanedText) {
    throw new Error('Нельзя создать эмбеддинг для пустого текста');
  }

  const { embedding } = await embed({
    model: embeddingModel,
    value: cleanedText,
    providerOptions: embeddingProviderOptions,
  });

  return embedding;
}

/**
 * Батч-генерация эмбеддингов для массива чанков (оптимизирует запросы)
 */
export async function generateEmbeddings(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) {
    return [];
  }

  const cleanedTexts = texts.map((text) => text.replace(/\n/g, ' ').trim());
  if (cleanedTexts.some((text) => !text)) {
    throw new Error('Нельзя создать эмбеддинг для пустого текста');
  }

  const embeddings: number[][] = [];
  for (let i = 0; i < cleanedTexts.length; i += EMBEDDING_BATCH_SIZE) {
    const batch = cleanedTexts.slice(i, i + EMBEDDING_BATCH_SIZE);
    const { embeddings: batchEmbeddings } = await embedMany({
      model: embeddingModel,
      values: batch,
      providerOptions: embeddingProviderOptions,
    });
    embeddings.push(...batchEmbeddings);
  }

  return embeddings;
}
