export interface ChunkOptions {
  maxChunkSize?: number; // Максимальное количество символов в чанке
  overlap?: number;      // Перекрытие между чанками
}

export function splitTextIntoChunks(
  text: string,
  options: ChunkOptions = {}
): string[] {
  const { maxChunkSize = 800, overlap = 100 } = options;

  if (!Number.isInteger(maxChunkSize) || maxChunkSize <= 0) {
    throw new Error('maxChunkSize должен быть положительным целым числом');
  }

  if (!Number.isInteger(overlap) || overlap < 0 || overlap >= maxChunkSize) {
    throw new Error('overlap должен быть целым числом от 0 до maxChunkSize - 1');
  }

  const chunks: string[] = [];

  // Нормализуем переносы строк
  const cleanText = text.replace(/\r\n/g, '\n').trim();
  if (!cleanText) return [];

  let startIndex = 0;

  while (startIndex < cleanText.length) {
    let endIndex = startIndex + maxChunkSize;

    if (endIndex < cleanText.length) {
      // Ищем ближайший конец предложения или абзаца, чтобы не рвать фразу
      const lastPeriod = cleanText.lastIndexOf('.', endIndex);
      const lastNewline = cleanText.lastIndexOf('\n', endIndex);
      const breakPoint = Math.max(lastPeriod, lastNewline);

      if (breakPoint > startIndex + maxChunkSize / 2) {
        endIndex = breakPoint + 1;
      }
    } else {
      endIndex = cleanText.length;
    }

    const chunk = cleanText.slice(startIndex, endIndex).trim();
    if (chunk.length > 0) {
      chunks.push(chunk);
    }

    // Сдвигаем окно с учетом overlap
    startIndex = endIndex - overlap;
    if (startIndex >= cleanText.length || endIndex === cleanText.length) {
      break;
    }
  }

  return chunks;
}