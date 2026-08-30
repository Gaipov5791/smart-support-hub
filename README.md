# Smart Support Hub

AI RAG-хаб поддержки: загрузите PDF-регламент, система найдёт релевантные фрагменты и ответит со ссылками на источники.

**Live demo:** [smart-support-hub-two.vercel.app](https://smart-support-hub-two.vercel.app)

[Русский](#русский) · [English](#english)

---

## Русский

Демонстрационное веб-приложение на **Next.js 16** (App Router). Пользователь загружает PDF в базу знаний организации, текст режется на чанки, для каждого чанка строится эмбеддинг **Gemini**, векторы хранятся в **Supabase (PostgreSQL + pgvector)**. Вопрос в чате идёт через гибридный поиск (семантика + полнотекст) и стримится моделью `gemini-3.6-flash`.

### Возможности

- Загрузка PDF (до 10 МБ): извлечение текста, чанки ~800 символов с перекрытием 100
- Эмбеддинги `gemini-embedding-001` (768 измерений)
- Гибридный RAG: cosine similarity + полнотекст (русский) + Reciprocal Rank Fusion
- Изоляция базы знаний по организации (`demo-org-123` / `company-b`)
- Стриминг ответа, Markdown, цитаты с процентом сходства
- Защита промпта от инъекций и изоляция блоков `<context>` / `<user_query>`
- Rate limiting в памяти (`lru-cache`): 10 сообщений/мин и 5 загрузок/мин на IP
- В ответах 500 клиенту не отдаются внутренние детали ошибок

### Стек

| Слой | Технологии |
| --- | --- |
| Frontend | Next.js 16, React 19, Tailwind CSS 4, AI SDK (`useChat`) |
| API | Next.js Route Handlers |
| LLM | Google Gemini (`@ai-sdk/google`) |
| БД | Prisma 5, Supabase Postgres, pgvector |
| Поиск | `match_document_chunks_hybrid` + HNSW-индекс |

### Как это работает

```
PDF → текст → чанки → Gemini embeddings → Supabase / pgvector
Вопрос → эмбеддинг запроса → hybrid search (орг-изоляция) → Gemini + источники
```

### Требования

- Node.js 20+
- Аккаунт [Supabase](https://supabase.com) с расширением `vector`
- API-ключ [Google AI Studio](https://aistudio.google.com/apikey) (`GOOGLE_GENERATIVE_AI_API_KEY`)

### Быстрый старт

```bash
git clone https://github.com/Gaipov5791/smart-support-hub.git
cd smart-support-hub
npm install
```

Создайте файл `.env` в корне:

```env
DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/postgres?pgbouncer=true"
DIRECT_URL="postgresql://USER:PASSWORD@HOST:5432/postgres"
GOOGLE_GENERATIVE_AI_API_KEY="your-gemini-api-key"
```

`DATABASE_URL` — pooled-строка (Transaction / PgBouncer). `DIRECT_URL` — прямое подключение для Prisma.

Дальше:

```bash
# 1. Включить pgvector в Supabase SQL Editor:
#    CREATE EXTENSION IF NOT EXISTS vector;

# 2. Применить схему
npx prisma db push

# 3. SQL-функции и индексы
#    prisma/sql/add_vector_index.sql
#    prisma/sql/match_document_chunks_hybrid.sql

npm run dev
```

Откройте [http://localhost:3000](http://localhost:3000).

### Скрипты

| Команда | Назначение |
| --- | --- |
| `npm run dev` | dev-сервер |
| `npm run build` | production-сборка |
| `npm start` | запуск собранного приложения |
| `npm run lint` | ESLint |

`postinstall` запускает `prisma generate`.

### API

| Метод | Путь | Описание |
| --- | --- | --- |
| `POST` | `/api/documents/upload` | PDF → чанки + эмбеддинги |
| `GET` | `/api/documents?organizationId=` | список документов |
| `DELETE` | `/api/documents?id=` | удаление документа и чанков |
| `POST` | `/api/chat` | RAG-чат (SSE) |

### Безопасность (демо)

Это демо **без авторизации**: `organizationId` приходит с клиента. Публичный URL позволяет читать/загружать/удалять данные выбранной организации.

Перед продом: логин, allowlist организаций, лимит на хостинге или Redis. In-memory rate limit на serverless не глобальный.

### Деплой

Демо: [https://smart-support-hub-two.vercel.app](https://smart-support-hub-two.vercel.app)

Проект готов к [Vercel](https://vercel.com). Добавьте те же переменные окружения и убедитесь, что SQL-функции есть на продовой БД. Загрузка PDF может занимать до 120 с — на бесплатном тарифе таймаут короче.

---

## English

A demo support knowledge hub built with **Next.js 16** (App Router). Upload a PDF, the app splits it into chunks, embeds them with **Gemini**, and stores vectors in **Supabase (PostgreSQL + pgvector)**. Chat questions go through hybrid retrieval (semantic + full-text) and stream back from `gemini-3.6-flash` with citations.

### Features

- PDF upload (up to 10 MB): text extraction, ~800-character chunks with 100-character overlap
- `gemini-embedding-001` embeddings (768 dimensions)
- Hybrid RAG: cosine similarity + Russian full-text search + Reciprocal Rank Fusion
- Per-organization knowledge isolation (`demo-org-123` / `company-b`)
- Streaming answers, Markdown, source snippets with similarity scores
- Prompt-injection guards and `<context>` / `<user_query>` isolation
- In-memory rate limiting (`lru-cache`): 10 chat requests/min and 5 uploads/min per IP
- Generic 500 responses — no raw internal error messages to the client

### Stack

| Layer | Technologies |
| --- | --- |
| Frontend | Next.js 16, React 19, Tailwind CSS 4, AI SDK (`useChat`) |
| API | Next.js Route Handlers |
| LLM | Google Gemini (`@ai-sdk/google`) |
| Database | Prisma 5, Supabase Postgres, pgvector |
| Search | `match_document_chunks_hybrid` + HNSW index |

### How it works

```
PDF → text → chunks → Gemini embeddings → Supabase / pgvector
Question → query embedding → hybrid search (org-scoped) → Gemini + sources
```

### Requirements

- Node.js 20+
- A [Supabase](https://supabase.com) project with the `vector` extension
- A [Google AI Studio](https://aistudio.google.com/apikey) key (`GOOGLE_GENERATIVE_AI_API_KEY`)

### Quick start

```bash
git clone https://github.com/Gaipov5791/smart-support-hub.git
cd smart-support-hub
npm install
```

Create a `.env` file in the project root:

```env
DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/postgres?pgbouncer=true"
DIRECT_URL="postgresql://USER:PASSWORD@HOST:5432/postgres"
GOOGLE_GENERATIVE_AI_API_KEY="your-gemini-api-key"
```

Use the pooled (Transaction / PgBouncer) URL for `DATABASE_URL` and the direct URL for `DIRECT_URL`.

Then:

```bash
# 1. Enable pgvector in the Supabase SQL Editor:
#    CREATE EXTENSION IF NOT EXISTS vector;

# 2. Push the Prisma schema
npx prisma db push

# 3. Run the SQL helpers
#    prisma/sql/add_vector_index.sql
#    prisma/sql/match_document_chunks_hybrid.sql

npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | development server |
| `npm run build` | production build |
| `npm start` | run the production build |
| `npm run lint` | ESLint |

`postinstall` runs `prisma generate`.

### API

| Method | Path | Description |
| --- | --- | --- |
| `POST` | `/api/documents/upload` | PDF → chunks + embeddings |
| `GET` | `/api/documents?organizationId=` | list documents |
| `DELETE` | `/api/documents?id=` | delete a document and its chunks |
| `POST` | `/api/chat` | RAG chat (SSE) |

### Security (demo)

This is a **demo without auth**: `organizationId` is sent by the client. A public URL can list, upload, and delete documents for a known org.

Before production: add login, an organization allowlist, and host-level or Redis rate limits. The in-memory limiter is per serverless instance, not global.

### Deploy

Demo: [https://smart-support-hub-two.vercel.app](https://smart-support-hub-two.vercel.app)

Ready for [Vercel](https://vercel.com). Set the same environment variables and apply the SQL functions on the production database. PDF upload may take up to 120 seconds — the Hobby plan timeout is shorter.
