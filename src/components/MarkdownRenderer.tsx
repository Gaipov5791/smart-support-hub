'use client';

import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface Props {
  content: string;
}

export function MarkdownRenderer({ content }: Props) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        // Стилизация параграфов
        p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
        // Стилизация списков
        ul: ({ children }) => <ul className="list-disc pl-4 mb-2 space-y-1">{children}</ul>,
        ol: ({ children }) => <ol className="list-decimal pl-4 mb-2 space-y-1">{children}</ol>,
        // Стилизация заголовков
        h1: ({ children }) => <h1 className="text-base font-bold mb-2 text-indigo-300">{children}</h1>,
        h2: ({ children }) => <h2 className="text-sm font-bold mb-1.5 text-indigo-300">{children}</h2>,
        h3: ({ children }) => <h3 className="text-xs font-bold mb-1 text-indigo-300">{children}</h3>,
        // Стилизация таблиц
        table: ({ children }) => (
          <div className="overflow-x-auto my-2">
            <table className="min-w-full text-xs border border-slate-700 divide-y divide-slate-700">
              {children}
            </table>
          </div>
        ),
        th: ({ children }) => <th className="bg-slate-800 p-2 text-left font-semibold text-slate-300">{children}</th>,
        td: ({ children }) => <td className="p-2 border-t border-slate-700/50">{children}</td>,
        // Стилизация инлайн-кода
        code: ({ children, className }) => {
          const isBlock = className?.includes('language-');
          return isBlock ? (
            <pre className="bg-slate-950 p-3 rounded-xl overflow-x-auto text-xs font-mono border border-slate-800 my-2 text-indigo-200">
              <code>{children}</code>
            </pre>
          ) : (
            <code className="bg-slate-800/80 px-1.5 py-0.5 rounded text-[12px] font-mono text-indigo-300 border border-slate-700/50">
              {children}
            </code>
          );
        },
      }}
    >
      {content}
    </ReactMarkdown>
  );
}
