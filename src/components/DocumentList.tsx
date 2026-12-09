'use client';

import { useState, useEffect } from 'react';

interface Document {
  id: string;
  title: string;
  createdAt: string;
  _count: {
    chunks: number;
  };
}

interface Props {
  onDocumentDeleted?: () => void;
  refreshTrigger: number;
}

export function DocumentList({ onDocumentDeleted, refreshTrigger }: Props) {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const fetchDocuments = () => {
    setLoading(true);
    return fetch('/api/documents')
      .then(async (res) => {
        if (res.status === 401) return [];
        const data = await res.json();
        return Array.isArray(data.documents) ? data.documents : [];
      })
      .then((nextDocuments: Document[]) => {
        setDocuments(nextDocuments);
      })
      .catch((err: unknown) => {
        console.error('Ошибка загрузки списка документов:', err);
      })
      .finally(() => {
        setLoading(false);
      });
  };

  useEffect(() => {
    let cancelled = false;
    fetch('/api/documents')
      .then(async (res) => {
        if (cancelled) return;
        if (res.status === 401) {
          setDocuments([]);
          return;
        }
        const data = await res.json();
        if (cancelled) return;
        setDocuments(Array.isArray(data.documents) ? data.documents : []);
      })
      .catch((err: unknown) => {
        if (!cancelled) console.error('Ошибка загрузки списка документов:', err);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [refreshTrigger]);

  const handleDelete = async (id: string) => {
    if (!confirm('Удалить этот документ и все его векторные чанки из базы знаний?')) return;

    setDeletingId(id);
    try {
      const res = await fetch(`/api/documents?id=${id}`, { method: 'DELETE' });
      if (res.ok) {
        setDocuments((prev) => prev.filter((d) => d.id !== id));
        if (onDocumentDeleted) onDocumentDeleted();
      }
    } catch (err) {
      console.error('Ошибка при удалении:', err);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-3 pt-4 border-t border-slate-700/60">
      <div className="flex justify-between items-center">
        <h3 className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
          Загруженные документы ({documents.length})
        </h3>
        <button
          type="button"
          onClick={fetchDocuments}
          className="text-[10px] text-slate-400 hover:text-indigo-400 transition-colors"
        >
          🔄 Обновить
        </button>
      </div>

      {loading ? (
        <p className="text-xs text-slate-500 animate-pulse">Загрузка файлов...</p>
      ) : documents.length === 0 ? (
        <p className="text-xs text-slate-500 italic">База знаний пуста</p>
      ) : (
        <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
          {documents.map((doc) => (
            <div
              key={doc.id}
              className="flex items-center justify-between p-2.5 rounded-xl bg-slate-900/50 border border-slate-700/40 hover:border-slate-600 transition-colors"
            >
              <div className="min-w-0 flex-1 mr-2">
                <p className="text-xs font-medium text-slate-200 truncate">{doc.title}</p>
                <p className="text-[10px] text-slate-400">
                  {doc._count.chunks} чанков • {new Date(doc.createdAt).toLocaleDateString()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleDelete(doc.id)}
                disabled={deletingId === doc.id}
                className="p-1 text-slate-400 hover:text-red-400 disabled:opacity-50 transition-colors cursor-pointer"
                title="Удалить документ"
              >
                {deletingId === doc.id ? '⌛' : '🗑️'}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
