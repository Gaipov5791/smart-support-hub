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
  organizationId: string;
  onDocumentDeleted?: () => void;
  refreshTrigger: number;
}

export function DocumentList({ organizationId, onDocumentDeleted, refreshTrigger }: Props) {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const fetchDocuments = async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/documents?organizationId=${organizationId}`);
      const data = await res.json();
      if (data.documents) {
        setDocuments(data.documents);
      }
    } catch (err) {
      console.error('Ошибка загрузки списка документов:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDocuments();
  }, [organizationId, refreshTrigger]);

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