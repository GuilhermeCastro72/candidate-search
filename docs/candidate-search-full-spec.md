# Candidate Search: Full Spec

Date: 2026-12-08

This file has everything needed to build the project, in one place:

- **Part 1: Before you start.** What to install and which accounts you'll need.
- **Part 2: Design.** What the app is, why it exists, the goals and limits, and the decisions behind it.
- **Part 3: Implementation plan.** 18 tasks, each with its files, interfaces, tests, and commit.

---

# Part 1: Before you start

**Already installed:** Node 26, npm 11, Git 2.56.

**Still needed: Docker Desktop.** Tests and local development run Postgres with pgvector in Docker (`pgvector/pgvector:pg16`).
1. Turn on virtualization in your BIOS/UEFI. It's usually called Intel VT-x or AMD SVM.
2. Install WSL 2 by running `wsl --install` in an admin terminal, then restart.
3. Install Docker Desktop (free for personal use) and choose the WSL 2 backend.
4. Check it works: `docker run --rm hello-world`.

**Accounts for deploying (all free, needed only at Task 14):** GitHub, Render, Vercel, Neon, and Google AI Studio (for a free Gemini API key). Optional: Ollama, for running the AI fully locally at no cost.

**How the build runs:** each task goes to a fresh helper agent, and a separate reviewer checks it before the next task starts. Tasks 1–14 are the must-haves; deploy after Task 14. Tasks 15–18 come after.

---

# Part 2: Design


Date: 2026-12-08
Status: Approved to build (developer handed remaining calls to the builder)

### Intent and why

This is a portfolio project. Its job is to make a recruiter who opens the GitHub profile think "this person can build and ship a real full stack app."

The product is a **resume search tool for recruiters**. A recruiter uploads a batch of resumes, asks questions in plain English ("who has 3+ years of React and has led a team?"), and gets back matching candidates. Every claim is backed by a quoted line from the resume and a link that opens it at that spot.

We picked this audience because the people judging the portfolio are also the users. They understand it right away and are likely to try it.

The developer knows React and Node and has done AI inference work. Time budget: **2 to 3 weeks**, with no fixed deadline.

### Goals

- A **live, deployed demo** that a recruiter can try in under 30 seconds without signing up ("Try as guest" with seeded sample resumes).
- Show real full stack skills: a React frontend, a separate Node API, auth, file uploads, background jobs, a relational database with migrations, tests, CI, and deployment.
- Answers are **grounded and cited**: each candidate in an answer comes with a quoted line and a link to where it appears in the resume (page, for PDFs).
- A README that sells the project: screenshots or a GIF, a live link, an architecture diagram, design decisions (hybrid search, swappable AI provider, the no-ranking stance), and how to run it locally.

### Non-goals

- Applicant tracking features (pipelines, interview stages, emails to candidates).
- Team or multi-user workspaces and sharing. One recruiter account owns its own data.
- Job board or LinkedIn integrations.
- Mobile app. The web UI should be usable on a phone, but it is not designed for it.

### Anti-goals (would make this a failure even if it works)

- **Scoring, ranking, or rejecting candidates.** The tool finds and cites; the recruiter decides. Results are listed by relevance to the question, but there is no "fit score" and no "top candidate." The README states this choice and the reason (bias in automated screening).
- **Made-up answers.** If the resumes don't support an answer, the bot says so. Claims about a candidate without a citation count as a bug.
- **A demo that's slow, broken, or asks for a credit card or sign-up before showing anything.**
- **A demo that costs real money if someone hammers it.** It must be rate-limited and have a spending cap.
- **Real people's resumes in the demo.** All seed resumes are fictional and clearly labeled as such.

### Constraints

- Stack the developer knows: React and Node. TypeScript throughout (my call: it's what full stack job listings expect).
- **$0 a month.** The developer doesn't want to spend money on hosting or AI. Every hosted piece must run on a free tier, and the AI provider must have a free tier (see "Running for $0" below).
- **Showcase only.** This is not meant for real recruiters with real candidate data. The guest demo is the main experience. Sign-up exists to show auth skills, but there is no email verification, no password reset, and no privacy policy. The sign-up page and README say plainly: "Demo project. Don't upload real resumes."
- Must be finishable in 2 to 3 weeks, so features are split into tiers below.

### Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | React (Vite) frontend + separate Node/Express API + background worker + Postgres/pgvector | Shows a real backend (API design, auth, job queue, migrations). Uploads stay fast because parsing runs in the background. Costs: three deploy targets, a few more setup days. |
| B | Next.js all-in-one | Fastest to build, one deploy. But the backend is less visible to recruiters, and long parsing jobs fit poorly on serverless. |
| C | A, plus a self-hosted open model | Shows inference skills directly. But a GPU for a public demo is expensive or slow, and a slow demo hurts more than it helps. |

**Picked: A**, because the point is to show full stack ability, and a visible, well-structured backend does that best. Two additions keep what was good about C:

1. **Swappable AI provider.** One internal interface for "embed text" and "generate answer." The live demo uses a cheap hosted provider; locally it can run against Ollama. The README has a section on this.
2. **Hybrid search.** Keyword search (Postgres full-text) combined with vector search (pgvector). Recruiters search for exact terms like "Kubernetes" or "AWS," which vector-only search can miss.

### What the user can do

### Must have (weeks 1 to 2)

1. **Sign up / log in** with email and password.
2. **Try as guest**: one click opens a demo workspace with a "Senior Frontend Engineer" role and 20 to 30 fictional resumes already loaded. Guests can search and chat, but cannot upload (keeps cost and abuse down).
3. **Create a role** (e.g. "Backend Engineer"). A role is a folder holding a batch of resumes.
4. **Upload resumes** (PDF, multiple at once) to a role. Each file shows its status: queued, processing, ready, or failed (with a reason).
5. **Ask a question across a role.** The answer lists matching candidates. For each: name, a short reason, one or more quoted lines, and a link that opens the resume viewer at the right page with the quote highlighted.
6. **Ask about one candidate** ("summarize Maria's backend experience"), with the same citation rules.
7. **Resume viewer**: shows the PDF and scrolls to and highlights the cited passage.
8. **Delete** a resume or a role. Deleting removes the file, its text, and its search data.

### Should have (week 3)

- DOCX upload. Citations point to a paragraph instead of a page.
- Answers stream in word by word.
- Chat history per role, so a recruiter can come back to earlier questions.
- A small **answer quality test set**: about 15 questions over the seed resumes, each with the full list of candidates who should match. It reports recall (did it find everyone who should match) and precision (did it avoid listing people who shouldn't), plus whether every listed candidate has a valid citation. Runs in CI on demand, since it calls the AI provider.

### Stretch (only if time remains)

- OCR for scanned PDFs.
- Filters next to chat (e.g. "has a degree," "located in…") pulled out as structured fields.
- Local-model mode documented end to end with Ollama.

### How it works

```
React app (Vite)  ──HTTP──▶  Node API (Express)  ──▶  Postgres + pgvector
                                   │                       ▲
                                   ▼                       │
                             Job queue (in Postgres) ──▶ Worker
                                                       (parse, split, embed)
Files: object storage (S3-compatible)
AI: provider interface → hosted provider (demo) | Ollama (local)
```

**Upload path:** the API stores the file in object storage, creates a resume record with status "queued," and adds a job. The worker extracts text per page, splits it into chunks (keeping page number and character position for each), embeds each chunk, and stores chunks with both a full-text index and a vector. Status then moves to "ready."

**Question path (role-wide):** answers must aim to list *every* matching candidate, not just a few good ones. Missing a qualified person is the worst failure for a recruiter, and top-k retrieval over the whole role would drop people (e.g. when 40 of 50 resumes mention React, or "3+ years" needs adding up date ranges). So the API checks each candidate separately:
1. For each resume in the role, run hybrid search (keyword + vector) over that resume's chunks and take its most relevant chunks.
2. Send each candidate's chunks to the LLM in its own call (run in parallel), asking: does this candidate match, why, and which chunk IDs prove it. Candidates with no relevant chunks at all can be skipped without an LLM call.
3. The API checks that every cited chunk ID was among the ones sent for that candidate. Claims with no valid citation are dropped, and a "match" with no valid citation is treated as no match.
4. Matching candidates are listed by relevance. The frontend turns chunk IDs into "open resume at page N" links.

This costs about one LLM call per resume per question. That's affordable because roles are capped at 50 resumes and the demo role has 20 to 30, but it's why the provider must be cheap and fast and why guest rate limits exist. *(My call, from the review.)*

**Question path (one candidate):** a single LLM call over that resume's most relevant chunks, with the same citation check.

**Candidate names:** taken from the resume by the LLM during processing. If none is found, fall back to the file name.

### Decisions (my calls, open to change)

- **Language:** TypeScript on both sides.
- **Job queue:** a Postgres-based queue (e.g. pg-boss) so there's no Redis to host.
- **Auth:** email + password, sessions in HTTP-only cookies. No social login.
### Running for $0

The code keeps the A structure (separate `api` and `worker` modules, each runnable as its own process, with a `docker-compose` setup for local dev). In production they are **deployed as one service** to fit free tiers:

- **Frontend:** Vercel free tier.
- **API + worker:** one Node service on a free tier (e.g. Render free). The worker starts inside the API process and pulls jobs from the Postgres queue. The README explains that in a paid setup they'd be split into separate services, and why.
- **Database:** Neon free tier (Postgres with pgvector).
- **Files:** stored in a free tier that needs no credit card. If none fits, store PDFs in Postgres (5 MB cap per file and 50 per account keep this inside the free database limit). Builder's call.
- **Cold starts:** free services sleep when idle. To keep the "try in 30 seconds" goal: the frontend is static and loads instantly; the landing page pings the API as soon as it loads, and the guest button shows a "Waking up the server…" state; a scheduled GitHub Actions workflow (free for public repos) pings the API every ~10 minutes during the day to keep it warm.
- **Demo resumes are processed once** by a seed script and stored. Guests never trigger parsing or embedding, so the demo costs nothing beyond answering questions.
- **AI:** a hosted provider with a **free tier** for both embeddings and answers (they may be different providers). When the free quota or rate limit is hit, the app shows a friendly message: "The demo has hit its free AI limit for now. Try again later, or run it locally with Ollama (instructions in the README)." It never fails silently or with a raw error.
- **Local mode:** Ollama runs everything locally for free. This is the fallback and a README section.

### Decisions (my calls, continued)

- **Demo cost control:** per-IP and per-session rate limits (e.g. 20 questions per hour for guests), a cap on resumes per account (e.g. 50) and file size (e.g. 5 MB). Signed-up users get the same question limit. These protect the free AI quota.
- **Guests:** each "Try as guest" click creates its own temporary guest session. The demo resumes are shared and read-only, but each guest's questions and chat history are private to that guest, so no visitor sees another's questions. Rate limits are keyed per guest session and per IP. A daily cleanup job deletes guest sessions and their chat history after 24 hours. *(My call, from the review.)*
- **Streaming (should-have):** stream results one candidate at a time. Each candidate's block appears only after its citations pass the check, so nothing the user has seen ever disappears. The answer format is built as a list of candidate blocks from week 1 to allow this. *(My call, from the review.)*
- **Seed resumes:** written or generated as clearly fictional people, with varied skills, so the demo questions have interesting answers. Kept in the repo with a script that loads them.
- **Repo layout:** one repo with `apps/web`, `apps/api`, `apps/worker`, and a shared package for types.
- **Testing:** unit tests for chunking, search merging, and citation checks; API integration tests against a real Postgres (in Docker); one end-to-end test of upload → ask → cited answer.
- **CI:** GitHub Actions runs lint, type check, and tests on every push.

### Left to the builder

- The specific AI provider and models for embeddings and answers. Pick a cheap, fast option that supports both, or split them across providers. Keep it behind the provider interface.
- PDF libraries for text extraction and in-browser viewing, chunk size, and how search results are merged.
- UI component library and styling approach.
- Exact database schema and API routes.
- How to order and size the work within the 2 to 3 weeks, as long as the must-haves ship and are deployed before should-haves start.

---

# Part 3: Implementation plan


> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A deployed, $0-hosted portfolio app where recruiters upload resumes, ask questions in plain English, and get every matching candidate back with verified quotes linking to the exact spot in the resume.

**Architecture:** npm-workspaces monorepo. `apps/web` (React + Vite) talks to `apps/api` (Express) through a same-origin `/api` proxy. `apps/worker` is a library of job handlers that the API starts in-process in production (separate process locally if wanted). Postgres + pgvector holds everything, including PDF bytes and the pg-boss job queue. AI goes through one `AiProvider` interface with `fake`, `ollama` and `gemini` implementations.

**Tech Stack:** Node 20+, TypeScript (strict), Express 4, Drizzle ORM + drizzle-kit, Postgres 16 + pgvector, pg-boss, express-session + connect-pg-simple, bcryptjs, zod, pdfjs-dist, mammoth, Vitest, Supertest, Playwright, React 18, Vite, React Router, TanStack Query, Tailwind CSS, react-pdf, pdfkit (seed only).

**Spec:** `docs/superpowers/specs/2026-12-08-candidate-search-design.md`

### Global Constraints

- TypeScript strict on every package; `npm run typecheck`, `npm run lint`, `npm test` all pass at the end of every task.
- $0 hosting: one Render free web service (API + in-process worker), Vercel free frontend, Neon free Postgres. PDFs stored in Postgres (`bytea`).
- Limits: PDF max **5 MB**; max **50 resumes per account**; **20 questions per hour** per guest session and per signed-in user, and per IP.
- Embedding dimension is **768** (`EMBEDDING_DIM`, matches Ollama `nomic-embed-text` and the Gemini embedding model at 768 output dims).
- No scoring, ranking, or rejecting. Results are a list ordered by relevance; no numeric score is ever sent to the client or shown.
- Every candidate claim shown carries ≥1 validated citation. A "match" with zero valid citations is not shown.
- Exact copy:
  - Sign-up page and README: `Demo project. Don't upload real resumes.`
  - AI quota message: `The demo has hit its free AI limit for now. Try again later, or run it locally with Ollama (instructions in the README).`
  - Wake state on guest button: `Waking up the server…`
- Seed resumes are fictional; each seed PDF footer reads `Fictional resume for demo purposes`.
- Guest sessions and their chat history are deleted after **24 hours**.
- Tests never call a real AI provider: test env uses `AI_PROVIDER=fake`.

### Review Focus

1. **Scanned / image-only or encrypted PDF** → resume status `failed` with reason `No text found. Scanned PDFs aren't supported yet.` (encrypted: `This PDF is password-protected.`), never stuck in `processing`. Test in Task 5.
2. **Bad uploads**: a non-PDF renamed `.pdf`, a 6 MB file, or the 51st resume → rejected with a 400/413/409 and a readable message; the other files in the same batch still upload. Test in Task 7.
3. **Asking while resumes are still processing, or with none ready** → answer covers ready resumes only and includes `pendingCount`; with zero ready, 409 `Upload resumes and wait for them to finish processing first.` Test in Task 8.
4. **AI quota hit partway through a role-wide question** → whole request returns 503 `AI_QUOTA` with the exact quota copy; no partial list that silently omits candidates. Test in Task 8.
5. **Model returns malformed JSON or a quote that isn't in the chunk** → one retry for malformed JSON, then that candidate counts in `uncheckedCount`; invented quotes are dropped by validation. Test in Task 8.

---

### File Structure

```
package.json                    workspaces, root scripts
tsconfig.base.json  eslint.config.js  docker-compose.yml  .env.example
.github/workflows/ci.yml  keep-warm.yml  eval.yml
render.yaml
packages/shared/src/
  types.ts                      API DTOs shared by api + web
  limits.ts                     numeric limits + copy strings
packages/core/src/              @cs/core, shared by api + worker
  db/schema.ts  db/client.ts  db/migrations/   (drizzle-kit output)
  ai/provider.ts  ai/fake.ts  ai/ollama.ts  ai/gemini.ts  ai/index.ts  ai/errors.ts
  test/testDb.ts
apps/api/src/
  auth/routes.ts  auth/session.ts  auth/password.ts  auth/requireUser.ts
  roles/routes.ts  resumes/routes.ts  resumes/upload.ts
  search/hybrid.ts  search/judge.ts  search/citations.ts  search/answer.ts  search/routes.ts
  chats/routes.ts               (Task 15)
  rateLimit.ts  errors.ts  app.ts  server.ts  config.ts
  test/fixtures/
apps/worker/src/
  extract/pdf.ts  extract/docx.ts  chunk.ts  processResume.ts  cleanup.ts  queue.ts  index.ts
apps/web/src/
  api/client.ts  api/hooks.ts
  pages/Landing.tsx Login.tsx Signup.tsx Roles.tsx Role.tsx ResumeViewer.tsx
  components/UploadPanel.tsx ResumeList.tsx AskBox.tsx CandidateResults.tsx CandidateChat.tsx QuotaNotice.tsx
  App.tsx main.tsx
apps/web/vercel.json
seed/resumes.json  seed/makePdfs.ts  seed/seed.ts
eval/questions.json  eval/run.ts
e2e/upload-ask.spec.ts  playwright.config.ts
README.md
```

---

#### Task 1: Monorepo, tooling, local Postgres, CI

**Files:**
- Create: `package.json`, `tsconfig.base.json`, `eslint.config.js`, `docker-compose.yml`, `.env.example`, `.gitignore`, `.github/workflows/ci.yml`
- Create: `packages/shared/{package.json,tsconfig.json,src/index.ts,src/limits.ts,src/types.ts}`, plus a skeleton `packages/core` (`@cs/core`)
- Create: skeleton `package.json` + `tsconfig.json` + `src/index.ts` for `apps/api`, `apps/worker`, `apps/web` (Vite React TS template)
- Test: `packages/shared/src/limits.test.ts`

**Interfaces:**
- Produces: `@cs/shared` exporting
  ```ts
  export const LIMITS = { maxFileBytes: 5 * 1024 * 1024, maxResumesPerAccount: 50, questionsPerHour: 20, guestTtlHours: 24, embeddingDim: 768 } as const;
  export const COPY = { demoWarning: "Demo project. Don't upload real resumes.", aiQuota: "The demo has hit its free AI limit for now. Try again later, or run it locally with Ollama (instructions in the README).", waking: "Waking up the server…", noReadyResumes: "Upload resumes and wait for them to finish processing first.", noText: "No text found. Scanned PDFs aren't supported yet.", encrypted: "This PDF is password-protected." } as const;
  ```
- Root scripts: `dev`, `build`, `typecheck`, `lint`, `test`, `db:up` (`docker compose up -d db`), `db:migrate`, `seed`, `eval`, `e2e`.

- [ ] **Step 1:** `git init`, write root `package.json` with `"workspaces": ["apps/*", "packages/*"]`, base tsconfig (`strict: true`, `module: NodeNext` for node packages), ESLint flat config with typescript-eslint.
- [ ] **Step 2:** `docker-compose.yml` service `db` using image `pgvector/pgvector:pg16`, port `5432`, creates databases `candidate_search` and `candidate_search_test` (init SQL mounted). `.env.example` lists `DATABASE_URL`, `DATABASE_URL_TEST`, `SESSION_SECRET`, `AI_PROVIDER` (`fake|ollama|gemini`), `GEMINI_API_KEY`, `GEMINI_CHAT_MODEL`, `GEMINI_EMBED_MODEL`, `OLLAMA_URL`, `OLLAMA_CHAT_MODEL`, `OLLAMA_EMBED_MODEL` (default `nomic-embed-text`), `RUN_WORKER_IN_PROCESS`, `WEB_ORIGIN`.
- [ ] **Step 3: Write failing test** `limits.test.ts`: `expect(LIMITS.maxFileBytes).toBe(5242880)`, `expect(LIMITS.embeddingDim).toBe(768)`, `expect(COPY.demoWarning).toBe("Demo project. Don't upload real resumes.")`.
- [ ] **Step 4:** Run `npm test -w @cs/shared` → FAIL (module missing). Implement `limits.ts` as above; re-run → PASS.
- [ ] **Step 5:** `ci.yml`: on push/PR, Node 20, service container `pgvector/pgvector:pg16`, steps `npm ci`, `npm run lint`, `npm run typecheck`, `npm run db:migrate`, `npm test`. Env `AI_PROVIDER=fake`.
- [ ] **Step 6:** Run `npm run typecheck && npm run lint && npm test` → all pass.
- [ ] **Step 7: Commit** `chore: scaffold monorepo, shared limits, CI`

---

#### Task 2: Database schema and migrations

**Files:**
- Create: `packages/core/src/db/schema.ts`, `packages/core/src/db/client.ts`, `packages/core/drizzle.config.ts`, `packages/core/src/db/migrations/*` (generated), `packages/core/src/test/testDb.ts`
- Test: `packages/core/src/db/schema.test.ts`

**Interfaces:**
- Produces tables (Drizzle names in camelCase, SQL snake_case):
  - `users(id uuid pk, email text unique null, passwordHash text null, isGuest bool default false, isSystem bool default false, createdAt timestamptz)`
  - `sessions` (connect-pg-simple's table: `sid`, `sess`, `expire`)
  - `roles(id uuid pk, ownerId uuid fk users on delete cascade, title text, isDemo bool default false, createdAt)`
  - `resumes(id uuid pk, roleId uuid fk roles cascade, ownerId uuid fk users cascade, fileName text, mimeType text, candidateName text null, status text check in ('queued','processing','ready','failed'), failureReason text null, pageCount int null, createdAt)`
  - `resumeFiles(resumeId uuid pk fk resumes cascade, bytes bytea)`
  - `chunks(id uuid pk, resumeId uuid fk resumes cascade, ordinal int, page int null, paragraph int null, charStart int, charEnd int, text text, tsv tsvector generated always as (to_tsvector('english', text)) stored, embedding vector(768))` with GIN index on `tsv` and HNSW index `vector_cosine_ops` on `embedding`
  - `chats(id uuid pk, userId uuid fk users cascade, roleId uuid fk roles cascade, resumeId uuid null fk resumes cascade, createdAt)`
  - `messages(id uuid pk, chatId uuid fk chats cascade, kind text check in ('question','answer'), body jsonb, createdAt)`
- `db/client.ts`: `export const createDb = (url: string) => ({ db, pool })`.
- `test/testDb.ts`: `export const resetTestDb = async (): Promise<Db>` truncates all tables on `DATABASE_URL_TEST`.

- [ ] **Step 1:** Write `schema.ts`. Migration 0000 begins with `CREATE EXTENSION IF NOT EXISTS vector;`. Use a Drizzle `customType` for `vector(768)` and for the generated `tsvector` column (hand-edit the generated SQL if drizzle-kit can't express `GENERATED ALWAYS`).
- [ ] **Step 2: Write failing test** `schema.test.ts`: after `resetTestDb()`, insert user → role → resume → chunk with a 768-length embedding; `select tsv @@ websearch_to_tsquery('english','kubernetes')` on a chunk with text `"Ran Kubernetes in production"` returns true; deleting the role removes the chunk (cascade).
- [ ] **Step 3:** `npm run db:up && npm run db:migrate` (against both DBs) then `npm test -w @cs/core -- schema` → PASS.
- [ ] **Step 4: Commit** `feat(db): schema with pgvector chunks and full-text index`

---

#### Task 3: AI provider interface and implementations

**Files:**
- Create: `packages/core/src/ai/{provider.ts,errors.ts,fake.ts,ollama.ts,gemini.ts,index.ts}`
- Test: `packages/core/src/ai/fake.test.ts`, `packages/core/src/ai/gemini.test.ts` (HTTP mocked with `msw` or a stub `fetch`)

**Interfaces:**
- Produces:
  ```ts
  export type JsonTask = 'judge' | 'name' | 'candidateAnswer';
  export type AiProvider = {
    embed(texts: string[]): Promise<number[][]>;          // each length LIMITS.embeddingDim
    generateJson<T>(req: { task: JsonTask; system: string; user: string; schema: z.ZodType<T> }): Promise<T>;
  };
  export class AiQuotaError extends Error {}               // provider 429 / quota exhausted
  export class AiFormatError extends Error {}              // output failed schema after 1 retry
  export const getAiProvider = (env: NodeJS.ProcessEnv): AiProvider;
  ```
- `generateJson` parses the model output as JSON and validates with `schema`; on failure retries once with the same prompt, then throws `AiFormatError`.
- `fake` (deterministic, used by all tests and e2e): `embed` = 768-dim vector from hashing lowercase word tokens into buckets, L2-normalized. `generateJson` reads the `user` prompt, which always ends with a JSON block `{"question": string, "chunks": [{"id","text"}]}`:
  - `judge`: extracts question keywords (lowercased words ≥4 chars minus a stopword list); `match = true` if any chunk text contains any keyword; citations = for each such chunk `{chunkId, quote}` where quote is the sentence containing the keyword; `reason = "Mentions <keyword>"`.
  - `name`: first non-empty line of the first chunk's text.
  - `candidateAnswer`: `{ answer: "Summary based on N passages", citations: [first chunk, first 80 chars] }`.
  - If env `FAKE_AI_QUOTA=1`, every call throws `AiQuotaError` (used by Review Focus 4).
- `ollama`: `/api/embed` and `/api/chat` with `format: "json"`.
- `gemini`: REST `embedContent`/`batchEmbedContents` with `outputDimensionality: 768`, and `generateContent` with `responseMimeType: "application/json"`; HTTP 429 or `RESOURCE_EXHAUSTED` → `AiQuotaError`. Model names come from env; check the current Gemini API docs for free-tier model names at implementation time.

- [ ] **Step 1: Write failing tests** `fake.test.ts`: `embed(["React developer"])[0].length === 768` and is unit-length within 1e-6; same input → identical vector; `judge` over chunks `[{id:'c1',text:'Led a team of 5. Built React apps.'}]` for question `"Who knows React?"` returns `{match:true, citations:[{chunkId:'c1', quote:'Built React apps.'}]}`; with `FAKE_AI_QUOTA=1` `embed` rejects with `AiQuotaError`. `gemini.test.ts`: stubbed 429 → `AiQuotaError`; stubbed invalid JSON twice → `AiFormatError`; invalid then valid → resolves (retry works).
- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS.
- [ ] **Step 3: Commit** `feat(ai): provider interface with fake, ollama, gemini`

---

#### Task 4: PDF text extraction and chunking

**Files:**
- Create: `apps/worker/src/extract/pdf.ts`, `apps/worker/src/chunk.ts`, `apps/worker/test/fixtures/{two-page.pdf,image-only.pdf,encrypted.pdf}` (generate the first two with pdfkit in a fixture script `test/fixtures/make.ts`; encrypted with pdfkit `userPassword`)
- Test: `apps/worker/src/extract/pdf.test.ts`, `apps/worker/src/chunk.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type PageText = { page: number; text: string };                    // page is 1-based
  export class NoTextError extends Error {}  export class EncryptedPdfError extends Error {}
  export const extractPdf = (bytes: Uint8Array): Promise<PageText[]>;        // throws the two errors above
  export type ChunkDraft = { ordinal: number; page: number | null; paragraph: number | null; charStart: number; charEnd: number; text: string };
  export const chunkPages = (pages: PageText[], opts?: { size?: number; overlap?: number }): ChunkDraft[];  // defaults size 800, overlap 100
  ```
- `extractPdf` uses `pdfjs-dist` legacy build, joins text items per page (newline when an item's y changes), collapses runs of spaces. Total trimmed text < 20 chars → `NoTextError`. pdfjs `PasswordException` → `EncryptedPdfError`.
- `chunkPages` never crosses a page; breaks on the last whitespace before `size`; `charStart/charEnd` are offsets into that page's text so `page.text.slice(charStart, charEnd) === chunk.text`.

- [ ] **Step 1: Write failing tests:** two-page fixture → 2 `PageText`, page 2 text contains `"Kubernetes"`; image-only → `NoTextError`; encrypted → `EncryptedPdfError`; `chunkPages` on a 2000-char page gives 3 chunks, each ≤800 chars, consecutive chunks overlap by ≤100, and the slice identity holds for every chunk; a short page gives exactly 1 chunk.
- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS.
- [ ] **Step 3: Commit** `feat(worker): pdf extraction and page-aware chunking`

---

#### Task 5: Processing job, queue, in-process worker

**Files:**
- Create: `apps/worker/src/{queue.ts,processResume.ts,index.ts}`
- Test: `apps/worker/src/processResume.test.ts`

**Interfaces:**
- Consumes: `extractPdf`, `chunkPages` (Task 4); `AiProvider`, `AiQuotaError` (Task 3); `Db` schema (Task 2). Both apps import DB and AI from `@cs/core` (Tasks 2–3), never from each other.
- Produces:
  ```ts
  export const QUEUE = { processResume: 'process-resume', cleanupGuests: 'cleanup-guests' } as const;
  export const createQueue = (databaseUrl: string): PgBoss;
  export const processResume = (deps: { db: Db; ai: AiProvider }, resumeId: string): Promise<void>;
  export const startWorker = (deps: { db: Db; ai: AiProvider; boss: PgBoss }): Promise<void>;  // registers handlers, schedules cleanup daily
  ```
- `processResume`: set `processing` → load bytes → extract (by `mimeType`; DOCX added in Task 17) → chunk → embed in batches of 32 → insert chunks → `ai.generateJson({task:'name'})` on first 1500 chars, schema `{ name: string | null }`; fallback `fileName` without extension → `ready` with `pageCount`. `NoTextError` → `failed` + `COPY.noText`; `EncryptedPdfError` → `failed` + `COPY.encrypted`; `AiQuotaError` → rethrow so pg-boss retries (job options `retryLimit: 3, retryDelay: 600`); after final failure set `failed` + `"Processing failed. Try uploading again later."`; any other error → `failed` + same message. Re-running deletes existing chunks for the resume first (idempotent).

- [ ] **Step 1: Write failing tests** (fake AI, test DB): two-page fixture → status `ready`, chunks > 0, every chunk has `page` 1 or 2 and a 768-dim embedding, `candidateName` equals first line of page 1; image-only → `failed` with `COPY.noText`; encrypted → `failed` with `COPY.encrypted`; running twice leaves the same chunk count.
- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS.
- [ ] **Step 3: Commit** `feat(worker): resume processing job with pg-boss`

---

#### Task 6: Auth, sessions, guests, cleanup

**Files:**
- Create: `apps/api/src/{config.ts,app.ts,server.ts,errors.ts}`, `apps/api/src/auth/{routes.ts,session.ts,password.ts,requireUser.ts}`, `apps/worker/src/cleanup.ts`
- Test: `apps/api/src/auth/auth.test.ts`, `apps/worker/src/cleanup.test.ts`

**Interfaces:**
- Produces:
  - `createApp(deps: { db: Db; ai: AiProvider; boss: PgBoss; config: Config }): Express` — mounts everything under `/api`; JSON errors `{ error: { code: string; message: string } }` via `HttpError(status, code, message)` in `errors.ts`.
  - `server.ts`: builds deps, runs `startWorker` when `RUN_WORKER_IN_PROCESS=true`, listens on `PORT`.
  - Routes: `POST /api/auth/signup {email,password}` (password ≥8, email lowercased, 409 on duplicate), `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me → { user: { id, email, isGuest } | null }`, `POST /api/auth/guest` (creates `users` row `isGuest=true`, logs in), `GET /api/health → { ok: true }`.
  - `requireUser: RequestHandler` sets `req.user: { id: string; isGuest: boolean }`, else 401 `UNAUTHENTICATED`.
  - Session cookie: `httpOnly`, `sameSite: 'lax'`, `secure` in production, store `connect-pg-simple`, 7-day max age (guest user rows are removed by cleanup anyway).
  - `cleanupGuests(db: Db, now: Date): Promise<number>` deletes guest users with `createdAt < now - 24h` (cascades chats/messages) and their sessions; returns count.
- `app.set('trust proxy', 1)` (Render).

- [ ] **Step 1: Write failing tests** (Supertest agent): signup → `me` returns email; duplicate signup → 409; wrong password → 401; logout → `me` null; `guest` → `me.isGuest === true`; protected dummy route without session → 401. Cleanup: guest created 25h ago removed, guest 1h ago kept, normal user 25h ago kept.
- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS.
- [ ] **Step 3: Commit** `feat(api): auth, guest sessions, guest cleanup`

---

#### Task 7: Roles and resumes API (upload, status, file, delete)

**Files:**
- Create: `apps/api/src/roles/routes.ts`, `apps/api/src/resumes/{routes.ts,upload.ts}`, `apps/api/src/access.ts`
- Test: `apps/api/src/roles/roles.test.ts`, `apps/api/src/resumes/resumes.test.ts`

**Interfaces:**
- Consumes: `requireUser`, `QUEUE.processResume`, `LIMITS`.
- Produces (DTOs in `@cs/shared/types.ts`):
  ```ts
  export type RoleDto = { id: string; title: string; isDemo: boolean; resumeCount: number; readOnly: boolean };
  export type ResumeDto = { id: string; roleId: string; fileName: string; candidateName: string | null; status: 'queued'|'processing'|'ready'|'failed'; failureReason: string | null; pageCount: number | null };
  export type UploadResult = { uploaded: ResumeDto[]; rejected: { fileName: string; message: string }[] };
  ```
  - `GET /api/roles` → own roles + demo roles. `POST /api/roles {title}` (guests: 403). `DELETE /api/roles/:id` (owner only).
  - `GET /api/roles/:id/resumes → ResumeDto[]`. `POST /api/roles/:id/resumes` multipart field `files` (multer memory storage, per-file limit 5 MB) → `UploadResult`, status 207-free: 200 with per-file rejections. Rejections: not starting with `%PDF-` (or DOCX after Task 17) → `"Only PDF files are supported."`; > 5 MB → `"File is larger than 5 MB."`; over account cap → `"You've reached the 50-resume limit."`. All rejected → 400.
  - `GET /api/resumes/:id → ResumeDto`, `GET /api/resumes/:id/file` streams bytes with stored `mimeType`, `DELETE /api/resumes/:id`.
  - `access.ts`: `canRead(user, role)` = owner or `role.isDemo`; `canWrite(user, role)` = owner and not demo. Read failures → 404 (don't leak existence); write failures on a readable role → 403 `READ_ONLY`.
- Multer's own `LIMIT_FILE_SIZE` aborts the whole request, so set multer's limit to 6 MB × count and enforce 5 MB per file yourself to keep per-file rejections.

- [ ] **Step 1: Write failing tests:** create role → upload 2 fixture PDFs → both `queued`, a `process-resume` job exists for each; upload batch with one `.pdf`-named text file + one real PDF → 1 uploaded, 1 rejected with `"Only PDF files are supported."`; 6 MB PDF → rejected `"File is larger than 5 MB."`; with 50 resumes existing, next upload rejected with the cap message; guest `POST /api/roles` → 403; guest upload to demo role → 403 `READ_ONLY`; user B reading user A's role → 404; delete role → its resumes, files, chunks gone; `GET file` returns bytes starting `%PDF-`.
- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS.
- [ ] **Step 3: Commit** `feat(api): roles and resume upload with limits`

---

#### Task 8: Hybrid search, candidate judging, citations, answer endpoints, rate limits

**Files:**
- Create: `apps/api/src/search/{hybrid.ts,judge.ts,citations.ts,answer.ts,routes.ts,prompts.ts}`, `apps/api/src/rateLimit.ts`
- Test: `apps/api/src/search/citations.test.ts`, `apps/api/src/search/hybrid.test.ts`, `apps/api/src/search/answer.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type RetrievedChunk = { id: string; resumeId: string; page: number | null; paragraph: number | null; text: string; keywordHit: boolean; similarity: number };
  export const searchResume = (db: Db, resumeId: string, question: string, qEmbedding: number[], k?: number): Promise<RetrievedChunk[]>; // k default 6
  export const rrfMerge = (keyword: string[], vector: string[], k?: number): string[];  // reciprocal rank fusion, k=60, returns ids best-first
  export type Citation = { chunkId: string; page: number | null; paragraph: number | null; quote: string };
  export const validateCitations = (raw: { chunkId: string; quote: string }[], sent: RetrievedChunk[]): Citation[];
  export type CandidateResult = { resumeId: string; candidateName: string; reason: string; citations: Citation[] };
  export type RoleAnswer = { candidates: CandidateResult[]; checkedCount: number; pendingCount: number; uncheckedCount: number };
  export const answerRoleQuestion = (deps, roleId: string, question: string): Promise<RoleAnswer>;
  export type CandidateAnswer = { answer: string; citations: Citation[] };
  export const answerCandidateQuestion = (deps, resumeId: string, question: string): Promise<CandidateAnswer>;
  ```
  (`RoleAnswer`, `CandidateResult`, `Citation`, `CandidateAnswer` also exported from `@cs/shared/types.ts`.)
- `searchResume`: keyword list = top `k` by `ts_rank(tsv, websearch_to_tsquery('english', q))` where it matches; vector list = top `k` by `embedding <=> qEmbedding`; merge with `rrfMerge`; return top `k`.
- `answerRoleQuestion`: embed the question once; for each `ready` resume run `searchResume`; skip the LLM call when no chunk has `keywordHit` and max `similarity < MIN_SIMILARITY` (env, default `0.25`; counts as checked, not a match); else `generateJson({task:'judge'})` with schema `{ match: boolean; reason: string; citations: {chunkId: string; quote: string}[] }`. Run with concurrency 4 (`p-limit`). Any `AiQuotaError` aborts the whole call (rethrow). `AiFormatError` on one candidate → `uncheckedCount++`. Keep a candidate only if `match && validateCitations(...).length > 0`. Order kept candidates by: has keyword hit first, then best similarity. Zero ready resumes → `HttpError(409, 'NO_READY_RESUMES', COPY.noReadyResumes)`.
- `validateCitations`: keep a citation iff `chunkId` is in `sent` and the quote, after collapsing whitespace and lowercasing, is a substring of that chunk's normalized text and is ≥ 12 chars; dedupe by chunkId; attach `page`/`paragraph` from the chunk.
- `prompts.ts`: the judge system prompt says: use only the given passages; never infer beyond them; answer "match" only if a passage directly supports the question; quote exact text; don't rate or rank the candidate. User prompt ends with the JSON block described in Task 3.
- Routes: `POST /api/roles/:id/ask {question}` → `RoleAnswer`; `POST /api/resumes/:id/ask {question}` → `CandidateAnswer`. `question` 3–500 chars (zod). `AiQuotaError` → 503 `{code:'AI_QUOTA', message: COPY.aiQuota}` (mapped in the error middleware so every route gets it).
- `rateLimit.ts`: `express-rate-limit`, window 1 h, limit `LIMITS.questionsPerHour`, two limiters on the ask routes: keyed by `req.user.id` and by IP. 429 message `"You've asked 20 questions this hour. Try again later."`

- [ ] **Step 1: Write failing tests** `citations.test.ts`: quote present (different whitespace/case) → kept with chunk's page; quote absent → dropped; unknown chunkId → dropped; 5-char quote → dropped. `hybrid.test.ts`: `rrfMerge(['a','b'],['b','c'])[0] === 'b'`; on seeded chunks, a resume containing `"Kubernetes"` returns that chunk first with `keywordHit: true`.
- [ ] **Step 2: Write failing tests** `answer.test.ts` (fake AI, 3 processed fixture resumes, only 2 mention React, 1 more still `processing`): ask `"Who knows React?"` → exactly the 2 React candidates, each with ≥1 citation whose quote appears in their chunk; `pendingCount === 1`; no numeric score field anywhere in the JSON (`JSON.stringify(body)` has no `"score"`). Role with zero ready → 409 `NO_READY_RESUMES`. With `FAKE_AI_QUOTA=1` (set after processing) → 503 `AI_QUOTA` with exact copy. A judge stub returning invalid JSON for one resume → that resume excluded and `uncheckedCount === 1`. 21st question within an hour → 429. Guest asking in the demo role → 200.
- [ ] **Step 3:** Run → FAIL. Implement. Run → PASS.
- [ ] **Step 4: Commit** `feat(api): hybrid search with per-candidate judging and verified citations`

---

#### Task 9: Seed data and demo role

**Files:**
- Create: `seed/resumes.json`, `seed/makePdfs.ts`, `seed/seed.ts`, `seed/pdfs/*.pdf` (generated, committed)
- Test: `seed/seed.test.ts`

**Interfaces:**
- Consumes: `processResume` (Task 5), schema.
- Produces: `npm run seed` → idempotently creates system user (`isSystem=true`, no login), demo role `"Senior Frontend Engineer"` with `isDemo=true`, and processes all seed PDFs synchronously (calls `processResume` directly, not via the queue).
- `resumes.json`: **24** fictional people with varied, overlapping skills designed so the eval questions (Task 18) have 0, 1, few, and many matches: e.g. 8 with React 3+ years, 3 who led teams, 2 with Kubernetes in production, 1 with no frontend at all, 2 with two-page resumes where the key fact is on page 2. Fields: `name, title, location, summary, experience[{company, role, start, end, bullets[]}], skills[], education`. Clearly made-up companies.
- `makePdfs.ts` renders each with pdfkit; footer on every page: `Fictional resume for demo purposes`.

- [ ] **Step 1: Write failing test:** run seed twice against test DB with fake AI → exactly one demo role, 24 resumes all `ready`, every resume has chunks.
- [ ] **Step 2:** Run → FAIL. Write data, generator, seed. Run → PASS.
- [ ] **Step 3: Commit** `feat(seed): 24 fictional resumes and demo role`

---

#### Task 10: Frontend shell, auth pages, landing with guest + wake

**Files:**
- Create: `apps/web/src/{main.tsx,App.tsx,api/client.ts,api/hooks.ts}`, `apps/web/src/pages/{Landing,Login,Signup}.tsx`, `apps/web/src/components/QuotaNotice.tsx`, `apps/web/vite.config.ts` (dev proxy `/api` → `http://localhost:3000`), Tailwind config
- Test: `apps/web/src/pages/Landing.test.tsx` (Vitest + Testing Library + msw)

**Interfaces:**
- Consumes: auth routes (Task 6), `COPY`.
- Produces: `api/client.ts` `apiFetch<T>(path: string, init?: RequestInit): Promise<T>` (always `credentials: 'include'`, throws `ApiError { status; code; message }`); hooks `useMe()`, `useGuestLogin()`, `useLogin()`, `useSignup()`, `useLogout()`. `<QuotaNotice />` renders `COPY.aiQuota` and is shown by any component that catches `code === 'AI_QUOTA'`.
- Landing: headline, one-paragraph pitch, primary button "Try as guest", links to log in / sign up, GitHub link. On mount fires `GET /api/health` (ignore result). Clicking "Try as guest" while health hasn't answered shows `COPY.waking` on the button until it does, then calls guest login and routes to the demo role.
- Signup page shows `COPY.demoWarning` above the form.

- [ ] **Step 1: Write failing tests:** with health delayed 2 s, clicking "Try as guest" shows `Waking up the server…`; after health resolves and guest succeeds, navigation goes to `/roles/<demoRoleId>`; signup page contains `Demo project. Don't upload real resumes.`
- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS.
- [ ] **Step 3: Commit** `feat(web): app shell, auth pages, guest landing`

---

#### Task 11: Roles list and role page with uploads

**Files:**
- Create: `apps/web/src/pages/{Roles,Role}.tsx`, `apps/web/src/components/{UploadPanel,ResumeList}.tsx`
- Test: `apps/web/src/components/UploadPanel.test.tsx`, `ResumeList.test.tsx`

**Interfaces:**
- Consumes: roles/resumes routes and DTOs (Task 7).
- Produces: hooks `useRoles()`, `useCreateRole()`, `useResumes(roleId)` (polls every 2 s while any resume is `queued`/`processing`), `useUpload(roleId)`, `useDeleteResume()`, `useDeleteRole()`.
- `UploadPanel`: drag-and-drop + file picker, multiple files, client-side pre-check of type and 5 MB with the same messages as the server, shows server `rejected[]` per file. Hidden when `role.readOnly`.
- `ResumeList`: candidate name (or file name), status chip, failure reason for failed, delete button (hidden when read-only).
- Role page layout: left column resumes, main column `AskBox` + results (Task 12). Banner on demo role: "Sample data: all 24 resumes are fictional."

- [ ] **Step 1: Write failing tests:** UploadPanel rejects a 6 MB file before upload with `"File is larger than 5 MB."`; shows server rejection messages; not rendered when `readOnly`. ResumeList shows `failureReason` for a failed resume and stops polling once all are `ready`/`failed`.
- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS.
- [ ] **Step 3: Commit** `feat(web): roles and uploads`

---

#### Task 12: Ask box, results, resume viewer, candidate chat

**Files:**
- Create: `apps/web/src/components/{AskBox,CandidateResults,CandidateChat}.tsx`, `apps/web/src/pages/ResumeViewer.tsx`, `apps/web/src/pdf/highlight.ts`
- Test: `CandidateResults.test.tsx`, `apps/web/src/pdf/highlight.test.ts`

**Interfaces:**
- Consumes: `RoleAnswer`, `CandidateAnswer`, `Citation` (Task 8); `/api/resumes/:id/file`.
- Produces: route `/resumes/:id?page=<n>&q=<quote>`; `findQuoteSpans(textItems: string[], quote: string): { itemIndex: number; start: number; end: number }[]` in `highlight.ts` (whitespace/case-insensitive match across item boundaries).
- `CandidateResults`: header "N candidates match" plus, when nonzero, "M resumes still processing" and "K couldn't be checked, try again"; each candidate: name, reason, each citation as a quote with a link "Open resume, p. N" → viewer route. Empty: "No candidates in this role match that question." No numbers other than counts and page numbers.
- `ResumeViewer`: react-pdf `Document`/`Page` with text layer; scrolls to `page`; highlights spans from `findQuoteSpans` using `customTextRenderer` wrapping matches in `<mark>`. Side panel `CandidateChat` posts to `/api/resumes/:id/ask`, shows answer with citation links that jump within the viewer.
- `AskBox`: textarea, 3–500 chars, submit disabled while pending, placeholder `Who has led a team and used React for 3+ years?`; shows `QuotaNotice` on `AI_QUOTA`, the 429 message on rate limit.

- [ ] **Step 1: Write failing tests:** `findQuoteSpans(['Led a team ', 'of 5 building React'], 'team of 5')` returns spans in both items; CandidateResults renders the link `/resumes/r1?page=2&q=<encoded quote>` for a citation on page 2, shows "1 resume still processing" when `pendingCount: 1`, and the empty-state copy when no candidates.
- [ ] **Step 2:** Run → FAIL. Implement. Run → PASS.
- [ ] **Step 3: Manual check:** `npm run db:up && npm run seed && npm run dev`, try as guest, ask "Who has used Kubernetes in production?", open a citation, confirm the passage is highlighted.
- [ ] **Step 4: Commit** `feat(web): ask, cited results, resume viewer with highlights`

---

#### Task 13: End-to-end test

**Files:**
- Create: `playwright.config.ts`, `e2e/upload-ask.spec.ts`
- Modify: `.github/workflows/ci.yml` (add e2e job: migrate, seed, build, start API with `AI_PROVIDER=fake RUN_WORKER_IN_PROCESS=true`, start `vite preview` with proxy, run Playwright Chromium)

- [ ] **Step 1: Write test:** sign up → create role "Backend" → upload two seed PDFs → wait until both show `ready` → ask `"Who knows Kubernetes?"` → result shows the Kubernetes candidate with a quote → click "Open resume" → viewer shows a `<mark>` containing `Kubernetes`. Second test: guest → demo role → no upload panel visible → ask returns ≥1 candidate.
- [ ] **Step 2:** Run `npm run e2e` → PASS (fix anything it surfaces in the owning code).
- [ ] **Step 3: Commit** `test: e2e upload, ask, cited answer`

---

#### Task 14: Deployment config, keep-warm, README

**Files:**
- Create: `render.yaml`, `apps/web/vercel.json`, `.github/workflows/keep-warm.yml`, `README.md`, `docs/architecture.md` (mermaid diagram)

**Interfaces:**
- `render.yaml`: one free web service, build `npm ci && npm run build -w @cs/core -w api -w worker`, start `npm run db:migrate && node apps/api/dist/server.js`, env `RUN_WORKER_IN_PROCESS=true`, `NODE_ENV=production`, health check `/api/health`. Secrets (`DATABASE_URL`, `SESSION_SECRET`, `GEMINI_API_KEY`) marked `sync: false`.
- `vercel.json`: rewrite `/api/:path*` → `https://<render-service>.onrender.com/api/:path*` and SPA fallback `/(.*)` → `/index.html`. Same-origin through the rewrite means the session cookie is first-party (avoids third-party-cookie blocking); keep `sameSite: 'lax'`.
- `keep-warm.yml`: `schedule: cron '*/10 7-23 * * *'` + `workflow_dispatch`, `curl -fsS $KEEP_WARM_URL/api/health` (URL from repo variable).
- README sections: one-line pitch, live demo link + "Try as guest", GIF/screenshots, features, **Why it doesn't rank candidates**, architecture diagram, **Hybrid search** and **Per-candidate checking** decisions, **Swappable AI provider / run fully local with Ollama** (step-by-step: install Ollama, pull a chat model and `nomic-embed-text`, set env, `npm run db:up && npm run db:migrate && npm run seed && npm run dev`), **Running for $0** (and how it would split API/worker on paid hosting), testing, `COPY.demoWarning`.
- Deploying needs the developer's own Render, Vercel, Neon and Google AI Studio accounts. Write the steps in `README.md#deploy`; don't create accounts.

- [ ] **Step 1:** Write the files. Validate `render.yaml` and workflows with `npx --yes @action-validator/cli .github/workflows/*.yml` (or `actionlint` if available).
- [ ] **Step 2:** Run full `npm run build && npm test && npm run e2e` → PASS.
- [ ] **Step 3: Commit** `docs: deploy config, keep-warm, README`

**Must-haves are complete here. Deploy before starting Task 15.**

---

#### Task 15 (should): Chat history

**Files:** Create `apps/api/src/chats/routes.ts`; modify `search/routes.ts`, `Role.tsx`, `ResumeViewer.tsx`; add `ChatHistory.tsx`. Test `chats.test.ts`.

**Interfaces:**
- Ask routes accept optional `chatId`; when absent create a chat `(userId, roleId, resumeId|null)`. Store the question and the answer JSON as `messages`. Response gains `chatId`.
- `GET /api/roles/:id/chats → { id; firstQuestion; createdAt }[]` (own only), `GET /api/chats/:id → { messages }`.

- [ ] **Step 1: Failing tests:** two guests ask in the demo role; each `GET /api/roles/<demo>/chats` returns only their own; `GET /api/chats/<other guest's>` → 404; after `cleanupGuests` at +25 h, the guest's chats are gone.
- [ ] **Step 2:** Implement → PASS. UI: list of past questions in the role page sidebar; clicking one reloads its answer.
- [ ] **Step 3: Commit** `feat: per-user chat history`

#### Task 16 (should): Stream results one candidate at a time

**Files:** Modify `search/answer.ts`, `search/routes.ts`, `AskBox.tsx`, `CandidateResults.tsx`. Test `stream.test.ts`.

**Interfaces:**
- `answerRoleQuestion` gains `onCandidate?: (c: CandidateResult) => void`, called only after a candidate passes validation.
- `POST /api/roles/:id/ask?stream=1` responds `text/event-stream` with events `candidate` (CandidateResult), `done` (`{checkedCount, pendingCount, uncheckedCount, chatId}`), `error` (`{code, message}`). Client reads with `fetch` + `ReadableStream` (POST, so not `EventSource`).
- On `AI_QUOTA` mid-stream: send `error`; client clears shown candidates and shows `QuotaNotice` (keeps Review Focus 4: no silently partial list).

- [ ] **Step 1: Failing test:** parse the SSE body; every `candidate` event has ≥1 citation; last event is `done`; with quota error → last event is `error` with `AI_QUOTA`.
- [ ] **Step 2:** Implement → PASS. **Commit** `feat: stream candidates as they're verified`

#### Task 17 (should): DOCX uploads

**Files:** Create `apps/worker/src/extract/docx.ts`; modify `processResume.ts`, `resumes/upload.ts`, `UploadPanel.tsx`, `CandidateResults.tsx`, `ResumeViewer.tsx`. Fixture `sample.docx` (generate with the `docx` npm package).

**Interfaces:**
- `extractDocx(bytes: Uint8Array): Promise<{ paragraph: number; text: string }[]>` via `mammoth.extractRawText`, split on blank lines, 1-based. `chunkPages` input becomes `{ page: number|null; paragraph: number|null; text }[]` (one entry per paragraph for DOCX; adjust Task 4 type with a union-free shape and update its tests).
- Accept DOCX by zip magic `PK\x03\x04` + `.docx` extension; MIME `application/vnd.openxmlformats-officedocument.wordprocessingml.document`.
- Citation link label `Open resume, paragraph N`; viewer for DOCX renders paragraphs as HTML list with the cited paragraph scrolled to and quote marked.

- [ ] **Step 1: Failing tests:** DOCX fixture processes to `ready` with chunks having `paragraph` set and `page` null; upload accepts `.docx`, still rejects other zips.
- [ ] **Step 2:** Implement → PASS. **Commit** `feat: docx support with paragraph citations`

#### Task 18 (should): Answer quality eval

**Files:** Create `eval/questions.json`, `eval/run.ts`, `.github/workflows/eval.yml`.

**Interfaces:**
- `questions.json`: **15** `{ question: string; expected: string[] }` (candidate names from `seed/resumes.json`), including ones with 0 matches, 1 match, many matches, a fact only on page 2, and one needing date arithmetic ("3+ years of React").
- `npm run eval` (uses the configured real provider against a seeded DB): per question prints found/expected, then totals: recall, precision, and citation validity (% of listed candidates with ≥1 citation that passes `validateCitations`). Exits non-zero if citation validity < 100%.
- `eval.yml`: `workflow_dispatch` only, uses `GEMINI_API_KEY` secret.

- [ ] **Step 1:** Write questions (verify each `expected` list by hand against `resumes.json`). Unit-test the metric function: `metrics([{expected:['A','B'], found:['A','C']}])` → recall 0.5, precision 0.5.
- [ ] **Step 2:** Implement → PASS. Run once with Ollama or Gemini locally, paste the summary into the README "Answer quality" section. **Commit** `feat: answer quality eval`

---

**Out of plan (stretch, from the spec):** OCR for scanned PDFs, structured filters, extra local-mode polish. Re-plan them only after Tasks 1–18 ship.
