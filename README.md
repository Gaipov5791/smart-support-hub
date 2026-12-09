# Smart Support Hub

AI RAG-хаб поддержки: загрузите PDF или DOCX регламент, система найдёт релевантные фрагменты и ответит со ссылками на источники.

[Русский](#русский) · [English](#english)

---

## Русский

Демонстрационное веб-приложение на **Next.js 16** (App Router). Пользователь входит под учётной записью организации, загружает PDF или DOCX в её базу знаний, текст режется на чанки, для каждого чанка строится эмбеддинг **Gemini**, векторы хранятся в **Supabase (PostgreSQL + pgvector)**. Вопрос в чате идёт через гибридный поиск (семантика + полнотекст) и стримится моделью `gemini-3.6-flash`.

Публичный URL демо в этот репозиторий не включён: предыдущий хост отвечал 500 на `/api/documents`, потому что база была недоступна. В сопроводительном письме достаточно ссылки на репозиторий. Ссылку на деплой имеет смысл добавлять только после того, как `GET /api/documents` с сессией отвечает 200.

### Возможности

- Вход под демо-пользователем. Организация читается из строки `User`, а не из query, formData или JSON
- Загрузка PDF и DOCX (до 10 МБ): извлечение текста, чанки ~800 символов с перекрытием 100
- Эмбеддинги `gemini-embedding-001` (768 измерений)
- Гибридный RAG: cosine similarity + полнотекст (русский) + Reciprocal Rank Fusion
- Изоляция базы знаний политиками RLS и проверкой `organizationId` в запросе на удаление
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
| БД | Prisma 5, Supabase Postgres, pgvector, RLS |
| Поиск | `match_document_chunks_hybrid` + HNSW-индекс |

### Как это работает

```
PDF или DOCX → текст → чанки → Gemini embeddings → Supabase / pgvector
Вопрос → эмбеддинг запроса → hybrid search (орг. из сессии) → Gemini + источники
```

Сессия — httpOnly cookie с подписью `SESSION_SECRET`. В cookie только id пользователя. Перед чтением и записью документов транзакция выполняет `set_config('app.organization_id', ..., true)`, и политики RLS пропускают строки только этой организации. Роль `postgres` на Supabase обходит RLS, поэтому runtime-подключение (`DATABASE_URL`) должно идти от `app_user`.

### Требования

- Node.js 20+
- Аккаунт [Supabase](https://supabase.com) с расширением `vector`. Если бесплатный проект на паузе, его нужно возобновить в дашборде
- API-ключ [Google AI Studio](https://aistudio.google.com/apikey) (`GOOGLE_GENERATIVE_AI_API_KEY`)

### Быстрый старт

```bash
git clone https://github.com/Gaipov5791/smart-support-hub.git
cd smart-support-hub
npm install
```

Создайте файл `.env` в корне:

```env
DATABASE_URL="postgresql://app_user:PASSWORD@HOST:5432/postgres?pgbouncer=true"
DIRECT_URL="postgresql://postgres:PASSWORD@HOST:5432/postgres"
GOOGLE_GENERATIVE_AI_API_KEY="your-gemini-api-key"
SESSION_SECRET="random-string-at-least-16-chars"
```

`DATABASE_URL` — pooled-строка роли `app_user` (Transaction / PgBouncer). `DIRECT_URL` — прямое подключение владельца схемы, им пользуются `prisma db push` и SQL-скрипты. `SESSION_SECRET` подписывает cookie, минимум 16 символов.

Дальше, в SQL Editor Supabase или через `psql` по `DIRECT_URL`:

```bash
# 1. Включить pgvector:
#    CREATE EXTENSION IF NOT EXISTS vector;

# 2. Применить схему
npx prisma db push

# 3. SQL-функции, индекс и RLS (именно в этом порядке)
#    prisma/sql/add_vector_index.sql
#    prisma/sql/match_document_chunks_hybrid.sql
#    prisma/sql/rls.sql

# 4. Пароль роли приложения — только в DATABASE_URL, не в репозитории:
#    ALTER ROLE app_user WITH PASSWORD 'choose-a-password';

# 5. Демо-пользователи
npx prisma db seed

npm run dev
```

Если в `DocumentChunk` уже есть строки со старой схемы без `organizationId`, сначала выполните блок `ALTER` / `UPDATE` в начале [prisma/sql/rls.sql](prisma/sql/rls.sql), и только потом `npx prisma db push`.

Откройте [http://localhost:3000](http://localhost:3000) и войдите одним из демо-аккаунтов:

| Организация | Email | Пароль |
| --- | --- | --- |
| Компания А | `company-a@demo.local` | `company-a-demo` |
| Компания Б | `company-b@demo.local` | `company-b-demo` |

### Скрипты

| Команда | Назначение |
| --- | --- |
| `npm run dev` | dev-сервер |
| `npm run build` | production-сборка |
| `npm start` | запуск собранного приложения |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest |

`postinstall` запускает `prisma generate`.

### API

| Метод | Путь | Описание |
| --- | --- | --- |
| `POST` | `/api/auth/login` | вход, httpOnly cookie |
| `POST` | `/api/auth/logout` | выход |
| `GET` | `/api/auth/me` | текущий пользователь и его организация |
| `POST` | `/api/documents/upload` | PDF или DOCX → чанки + эмбеддинги |
| `GET` | `/api/documents` | список документов организации из сессии |
| `DELETE` | `/api/documents?id=` | удаление документа своей организации и его чанков |
| `POST` | `/api/chat` | RAG-чат (SSE) по организации из сессии |

Без cookie эти маршруты отвечают 401. `organizationId` в query, formData или теле чата не используется. `DELETE` удаляет строку только если её `id` и `organizationId` совпадают с организацией сессии, иначе 404.

### Доступ

Демо-пароли выше годятся только для локального прогона и ревью. Чужую организацию нельзя выбрать параметром запроса: id организации загружается из `User` после проверки пароля.

Политики в [prisma/sql/rls.sql](prisma/sql/rls.sql) включают `FORCE ROW LEVEL SECURITY` на `Document` и `DocumentChunk`. Они сравнивают `organizationId` с `current_setting('app.organization_id', true)`. Настройка выставляется внутри транзакции (`SET LOCAL`) и не остаётся на соединении пула. Роль `app_user` создаётся без `BYPASSRLS` и без владения таблицами. Пока `DATABASE_URL` указывает на `postgres`, политики не действуют: эта роль на Supabase их обходит.

In-memory rate limit на serverless не глобальный. Перед продом его стоит заменить лимитом на хостинге или Redis.

### Деплой

Проект готов к [Vercel](https://vercel.com). Перед тем как публиковать адрес:

1. Возобновите проект Supabase, если он на паузе, либо создайте новый.
2. Проверьте `DATABASE_URL` (роль `app_user`), `DIRECT_URL` (владелец схемы), `GOOGLE_GENERATIVE_AI_API_KEY` и `SESSION_SECRET`.
3. Убедитесь, что на этой базе выполнены SQL-файлы из `prisma/sql/` и `npx prisma db seed`.
4. Сделайте redeploy и проверьте `GET /api/documents` с сессией: нужен статус 200, не 500.

Загрузка PDF или DOCX может занимать до 120 с — на бесплатном тарифе Vercel таймаут короче.

---

## English

A demo support knowledge hub built with **Next.js 16** (App Router). Sign in as an organization user, upload a PDF or DOCX, and the app splits it into chunks, embeds them with **Gemini**, and stores vectors in **Supabase (PostgreSQL + pgvector)**. Chat questions go through hybrid retrieval (semantic + full-text) and stream back from `gemini-3.6-flash` with citations.

This repository does not advertise a live demo URL. The previous deployment returned 500 from `/api/documents` because the database was unreachable. A cover letter should link to the repository. Add a deployment URL only after an authenticated `GET /api/documents` returns 200.

### Features

- Demo-user login. The organization is loaded from the `User` row, not from the query string, form data, or JSON
- PDF and DOCX upload (up to 10 MB): text extraction, ~800-character chunks with 100-character overlap
- `gemini-embedding-001` embeddings (768 dimensions)
- Hybrid RAG: cosine similarity + Russian full-text search + Reciprocal Rank Fusion
- Knowledge isolation with RLS policies and an `organizationId` check on delete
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
| Database | Prisma 5, Supabase Postgres, pgvector, RLS |
| Search | `match_document_chunks_hybrid` + HNSW index |

### How it works

```
PDF or DOCX → text → chunks → Gemini embeddings → Supabase / pgvector
Question → query embedding → hybrid search (session org) → Gemini + sources
```

The session is an httpOnly cookie signed with `SESSION_SECRET`. The cookie stores only the user id. Before reading or writing documents, a transaction runs `set_config('app.organization_id', ..., true)`, and RLS policies allow rows for that organization only. On Supabase the `postgres` role bypasses RLS, so the runtime connection (`DATABASE_URL`) must use `app_user`.

### Requirements

- Node.js 20+
- A [Supabase](https://supabase.com) project with the `vector` extension. Resume the project in the dashboard if the free tier has paused it
- A [Google AI Studio](https://aistudio.google.com/apikey) key (`GOOGLE_GENERATIVE_AI_API_KEY`)

### Quick start

```bash
git clone https://github.com/Gaipov5791/smart-support-hub.git
cd smart-support-hub
npm install
```

Create a `.env` file in the project root:

```env
DATABASE_URL="postgresql://app_user:PASSWORD@HOST:5432/postgres?pgbouncer=true"
DIRECT_URL="postgresql://postgres:PASSWORD@HOST:5432/postgres"
GOOGLE_GENERATIVE_AI_API_KEY="your-gemini-api-key"
SESSION_SECRET="random-string-at-least-16-chars"
```

Use the pooled (Transaction / PgBouncer) URL of `app_user` for `DATABASE_URL` and the schema owner's direct URL for `DIRECT_URL`. `prisma db push` and the SQL scripts use the direct URL. `SESSION_SECRET` signs the cookie and must be at least 16 characters.

Then, in the Supabase SQL Editor or through `psql` with `DIRECT_URL`:

```bash
# 1. Enable pgvector:
#    CREATE EXTENSION IF NOT EXISTS vector;

# 2. Push the Prisma schema
npx prisma db push

# 3. Run the SQL helpers, in this order
#    prisma/sql/add_vector_index.sql
#    prisma/sql/match_document_chunks_hybrid.sql
#    prisma/sql/rls.sql

# 4. Set the application role password outside the repo and put it in DATABASE_URL:
#    ALTER ROLE app_user WITH PASSWORD 'choose-a-password';

# 5. Seed the demo users
npx prisma db seed

npm run dev
```

If `DocumentChunk` already has rows from the previous schema, run the `ALTER` / `UPDATE` block at the top of [prisma/sql/rls.sql](prisma/sql/rls.sql) before `npx prisma db push`.

Open [http://localhost:3000](http://localhost:3000) and sign in with one of the demo accounts:

| Organization | Email | Password |
| --- | --- | --- |
| Company A | `company-a@demo.local` | `company-a-demo` |
| Company B | `company-b@demo.local` | `company-b-demo` |

### Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | development server |
| `npm run build` | production build |
| `npm start` | run the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest |

`postinstall` runs `prisma generate`.

### API

| Method | Path | Description |
| --- | --- | --- |
| `POST` | `/api/auth/login` | sign in, sets an httpOnly cookie |
| `POST` | `/api/auth/logout` | sign out |
| `GET` | `/api/auth/me` | current user and organization |
| `POST` | `/api/documents/upload` | PDF or DOCX → chunks + embeddings |
| `GET` | `/api/documents` | list documents for the session organization |
| `DELETE` | `/api/documents?id=` | delete one document in that organization, with its chunks |
| `POST` | `/api/chat` | RAG chat (SSE) scoped to the session organization |

These routes return 401 without a cookie. An `organizationId` in the query, form data, or chat body is ignored. `DELETE` removes a row only when both `id` and `organizationId` match the session organization; otherwise it returns 404.

### Access control

The demo passwords above are for local runs and review only. A caller cannot pick another organization with a request parameter: the organization id is loaded from `User` after the password check.

The policies in [prisma/sql/rls.sql](prisma/sql/rls.sql) enable `FORCE ROW LEVEL SECURITY` on `Document` and `DocumentChunk`. They compare `organizationId` with `current_setting('app.organization_id', true)`. The setting is applied inside the transaction (`SET LOCAL`) and does not stick to a pooled connection. `app_user` is created without `BYPASSRLS` and does not own the tables. Policies do nothing while `DATABASE_URL` still uses `postgres`, because that Supabase role bypasses RLS.

The in-memory rate limiter is per serverless instance, not global. Replace it with a host-level or Redis limiter before production.

### Deploy

Ready for [Vercel](https://vercel.com). Before sharing a URL:

1. Resume the Supabase project if it is paused, or create a new one.
2. Check `DATABASE_URL` (`app_user`), `DIRECT_URL` (schema owner), `GOOGLE_GENERATIVE_AI_API_KEY`, and `SESSION_SECRET`.
3. Apply the SQL files in `prisma/sql/` and run `npx prisma db seed` on that database.
4. Redeploy and confirm an authenticated `GET /api/documents` returns 200 rather than 500.

PDF or DOCX upload may take up to 120 seconds — the Hobby plan timeout is shorter.
