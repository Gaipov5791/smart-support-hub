import type { UIMessage } from 'ai';

export type CitationSource = {
  id: string;
  content: string;
  similarity: number;
};

export type ChatMessage = UIMessage<{
  sources?: CitationSource[];
}>;
