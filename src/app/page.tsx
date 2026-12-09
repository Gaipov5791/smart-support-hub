'use client';

import { useEffect, useMemo, useState } from 'react';

import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport } from 'ai';
import type { ChatMessage } from '@/lib/ai/types';
import { DEMO_ACCOUNTS } from '@/lib/demo-accounts';
import type { SessionUser } from '@/lib/session-user';
import { DocumentList } from '@/components/DocumentList';
import { MarkdownRenderer } from '@/components/MarkdownRenderer';

function getChatErrorMessage(error: Error) {
  const raw = error.message.trim();
  try {
    const parsed = JSON.parse(raw) as { error?: string };
    if (parsed?.error) return parsed.error;
  } catch {
    // ответ мог прийти обычным текстом
  }
  return raw || 'Не удалось получить ответ';
}

export default function HomePage() {
  const [session, setSession] = useState<SessionUser | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [loggingInEmail, setLoggingInEmail] = useState<string | null>(null);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [uploadResult, setUploadResult] = useState<{ documentId?: string; chunksCount?: number; error?: string } | null>(null);
  const [input, setInput] = useState('');

  const chatTransport = useMemo(
    () =>
      new DefaultChatTransport({
        api: '/api/chat',
      }),
    []
  );
  const { messages, sendMessage, setMessages, status, error } = useChat<ChatMessage>({
    transport: chatTransport,
  });
  const isLoading = status === 'submitted' || status === 'streaming';

  useEffect(() => {
    let cancelled = false;
    fetch('/api/auth/me')
      .then(async (res) => {
        if (!res.ok) return null;
        const data = (await res.json()) as { user?: SessionUser };
        return data.user ?? null;
      })
      .then((user) => {
        if (!cancelled) setSession(user);
      })
      .catch(() => {
        if (!cancelled) setSession(null);
      })
      .finally(() => {
        if (!cancelled) setSessionReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleLogin = async (email: string, password: string) => {
    setLoggingInEmail(email);
    setLoginError(null);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = (await res.json()) as { user?: SessionUser; error?: string };
      if (!res.ok || !data.user) {
        throw new Error(data.error || 'Не удалось войти');
      }
      setSession(data.user);
      setMessages([]);
      setUploadResult(null);
      setFile(null);
      setInput('');
    } catch (err: unknown) {
      setLoginError(err instanceof Error ? err.message : 'Не удалось войти');
    } finally {
      setLoggingInEmail(null);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    setSession(null);
    setMessages([]);
    setUploadResult(null);
    setFile(null);
    setInput('');
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInput(e.target.value);
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || isLoading) return;

    setInput('');
    await sendMessage({ text });
  };

  const handleFileUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !session) return;

    setUploading(true);
    setUploadResult(null);

    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await fetch('/api/documents/upload', {
        method: 'POST',
        body: formData,
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Ошибка при загрузке');
      }

      setUploadResult(data);
      setFile(null);
      setRefreshTrigger((prev) => prev + 1);
    } catch (err: unknown) {
      setUploadResult({
        error: err instanceof Error ? err.message : 'Ошибка при загрузке документа',
      });
    } finally {
      setUploading(false);
    }
  };

  if (!sessionReady) {
    return (
      <main className="min-h-screen bg-slate-900 text-slate-400 grid place-items-center">
        <p className="text-sm">Загрузка сессии...</p>
      </main>
    );
  }

  if (!session) {
    return (
      <main className="min-h-screen bg-slate-900 text-slate-100 grid place-items-center p-4">
        <section className="w-full max-w-md bg-slate-800 p-6 rounded-2xl border border-slate-700 shadow-xl space-y-4">
          <h1 className="text-xl font-bold text-white">Smart Support Hub</h1>
          <p className="text-sm text-slate-400 leading-relaxed">
            Войдите под демо-пользователем. Организация берётся из учётной записи, а не из запроса.
          </p>
          <div className="space-y-2">
            {DEMO_ACCOUNTS.map((account) => (
              <button
                key={account.email}
                type="button"
                disabled={loggingInEmail !== null}
                onClick={() => handleLogin(account.email, account.password)}
                className="w-full text-left px-4 py-3 rounded-xl border border-slate-700 bg-slate-900/60 hover:border-indigo-500 disabled:opacity-60 cursor-pointer"
              >
                <span className="block text-sm font-semibold text-white">
                  {loggingInEmail === account.email ? 'Вход...' : `Войти как ${account.organizationName}`}
                </span>
                <span className="block text-[11px] text-slate-500 mt-1">
                  {account.email} · {account.password}
                </span>
              </button>
            ))}
          </div>
          {loginError && (
            <p className="text-xs text-red-300 bg-red-900/40 border border-red-800 rounded-lg px-3 py-2">
              {loginError}
            </p>
          )}
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-900 text-slate-100 p-4 md:p-8">
      <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-6">
        <section className="md:col-span-1 bg-slate-800 p-6 rounded-2xl border border-slate-700 h-fit space-y-4 shadow-xl">
          <h2 className="text-xl font-bold text-indigo-400">База знаний</h2>
          <p className="text-slate-400 text-xs leading-relaxed">
            Загрузите PDF или DOCX инструкцию / регламент. Система нарежет текст на чанки, сгенерирует векторы через Gemini и сохранит их в Supabase pgvector.
          </p>

          <div className="space-y-1">
            <p className="text-sm font-medium text-slate-300">Организация</p>
            <p className="text-xs text-slate-400">
              {session.organizationName}
              <span className="text-slate-500"> · {session.email}</span>
            </p>
          </div>

          <form onSubmit={handleFileUpload} className="space-y-4 pt-2">
            <div>
              <label className="block text-sm font-medium mb-2 text-slate-300">
                Выбрать PDF или DOCX
              </label>
              <input
                key={session.id}
                type="file"
                accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                className="w-full text-xs text-slate-400 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-indigo-600 file:text-white hover:file:bg-indigo-500 cursor-pointer"
              />
            </div>

            <DocumentList refreshTrigger={refreshTrigger} />

            <button
              type="submit"
              disabled={!file || uploading}
              className="w-full py-2 px-4 bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-700 rounded-lg text-sm font-medium transition-colors cursor-pointer"
            >
              {uploading ? 'Индексация...' : 'Индексировать документ'}
            </button>
          </form>

          {uploadResult && (
            <div className={`p-3 rounded-lg text-xs ${uploadResult.error ? 'bg-red-900/40 text-red-300 border border-red-800' : 'bg-green-900/40 text-green-300 border border-green-800'}`}>
              {uploadResult.error ? (
                <p>❌ {uploadResult.error}</p>
              ) : (
                <div>
                  <p className="font-semibold">✅ Документ проиндексирован!</p>
                  <p className="mt-0.5 opacity-80">Чанков: {uploadResult.chunksCount}</p>
                </div>
              )}
            </div>
          )}
        </section>

        <section className="md:col-span-2 bg-slate-800 rounded-2xl border border-slate-700 flex flex-col h-[750px] shadow-xl overflow-hidden">
          <header className="p-4 border-b border-slate-700 bg-slate-800/80 backdrop-blur flex justify-between items-center gap-3">
            <div>
              <h1 className="text-lg font-bold text-white">Smart Support Hub</h1>
              <p className="text-xs text-slate-400">RAG с поддержкой Citations & Sources</p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="px-3 py-1.5 text-xs font-semibold text-slate-300 border border-slate-600 rounded-full hover:text-white hover:border-slate-400 cursor-pointer"
            >
              Выйти
            </button>
          </header>

          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-500">
                <div className="w-12 h-12 mb-3 rounded-full bg-slate-700/50 flex items-center justify-center text-slate-400 text-xl">
                  💬
                </div>
                <p className="text-sm font-medium text-slate-400">Задайте вопрос по загруженному документу</p>
                <p className="text-xs text-slate-500 max-w-xs mt-1">
                  Ассистент найдёт выдержки из базы знаний и покажет источники.
                </p>
              </div>
            ) : (
              messages.map((m) => {
                const sources = m.role === 'assistant' ? m.metadata?.sources ?? [] : [];

                return (
                  <div
                    key={m.id}
                    className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                        m.role === 'user'
                          ? 'bg-indigo-600 text-white rounded-br-none'
                          : 'bg-slate-700/70 text-slate-100 rounded-bl-none border border-slate-600/50'
                      }`}
                    >
                      <p className="text-[10px] font-semibold mb-1 opacity-60 uppercase tracking-wider">
                        {m.role === 'user' ? 'Вы' : 'AI Support'}
                      </p>
                      <div className="whitespace-pre-wrap">
                        {m.parts
                          .filter((part) => part.type === 'text')
                          .map((part, index) => (
                            <MarkdownRenderer key={index} content={part.text} />
                          ))}
                      </div>
                    </div>

                    {m.role === 'assistant' && sources.length > 0 && (
                      <div className="mt-2 max-w-[85%] w-full bg-slate-900/60 border border-slate-700/60 rounded-xl p-3 text-xs space-y-2">
                        <p className="text-[11px] font-semibold text-indigo-400 flex items-center gap-1">
                          📚 Источники из базы знаний ({sources.length}):
                        </p>
                        <div className="space-y-1.5">
                          {sources.map((src, idx) => (
                            <details key={src.id || idx} className="group cursor-pointer">
                              <summary className="text-slate-400 hover:text-slate-200 transition-colors list-none flex justify-between items-center bg-slate-800/50 p-1.5 rounded-lg border border-slate-700/40">
                                <span>Фрагмент #{idx + 1}</span>
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-300 font-mono">
                                  Сходство: {src.similarity}%
                                </span>
                              </summary>
                              <div className="mt-1.5 p-2 bg-slate-950/80 rounded border border-slate-800 text-slate-300 font-mono text-[11px] whitespace-pre-wrap leading-normal">
                                {src.content}
                              </div>
                            </details>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
            {status === 'submitted' && (
              <div className="flex justify-start">
                <div className="bg-slate-700/50 border border-slate-600/40 rounded-2xl rounded-bl-none px-4 py-3 text-xs text-slate-400 animate-pulse">
                  Поиск контекста и генерация ответа...
                </div>
              </div>
            )}
            {error && (
              <div className="bg-red-900/40 text-red-300 border border-red-800 rounded-xl px-4 py-3 text-xs">
                {getChatErrorMessage(error)}
              </div>
            )}
          </div>

          <form onSubmit={handleSubmit} className="p-4 border-t border-slate-700 bg-slate-800">
            <div className="flex gap-2">
              <input
                value={input}
                onChange={handleInputChange}
                placeholder="Задайте вопрос по регламенту..."
                className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500 transition-colors placeholder:text-slate-500"
              />
              <button
                type="submit"
                disabled={!input.trim() || isLoading}
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-700 text-white rounded-xl text-sm font-medium transition-colors cursor-pointer"
              >
                Отправить
              </button>
            </div>
          </form>
        </section>
      </div>
    </main>
  );
}
