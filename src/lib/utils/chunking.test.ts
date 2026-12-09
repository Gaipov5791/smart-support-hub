import { describe, expect, it } from 'vitest';
import { splitTextIntoChunks } from './chunking';

describe('splitTextIntoChunks', () => {
  it('returns an empty list for blank text', () => {
    expect(splitTextIntoChunks('  \n\t ')).toEqual([]);
  });

  it('keeps a short document as one chunk', () => {
    expect(splitTextIntoChunks('Регламент возврата.', { maxChunkSize: 800, overlap: 100 })).toEqual([
      'Регламент возврата.',
    ]);
  });

  it('advances the window when the text has no sentence break', () => {
    const chunks = splitTextIntoChunks('abcdefghijklmnopqrstuvwxyz', {
      maxChunkSize: 10,
      overlap: 2,
    });

    expect(chunks).toEqual(['abcdefghij', 'ijklmnopqr', 'qrstuvwxyz']);
  });

  it('rejects an overlap that is not smaller than the chunk size', () => {
    expect(() => splitTextIntoChunks('text', { maxChunkSize: 4, overlap: 4 })).toThrow(
      /overlap/
    );
  });
});
