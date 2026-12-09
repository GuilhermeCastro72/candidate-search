# Candidate Search: Design

Date: 2026-12-08
Status: Approved to build (developer handed remaining calls to the builder)

## Intent and why

This is a portfolio project. Its job is to make a recruiter who opens the GitHub profile think "this person can build and ship a real full stack app."

The product is a **resume search tool for recruiters**. A recruiter uploads a batch of resumes, asks questions in plain English ("who has 3+ years of React and has led a team?"), and gets back matching candidates. Every claim is backed by a quoted line from the resume and a link that opens it at that spot.

We picked this audience because the people judging the portfolio are also the users. They understand it right away and are likely to try it.

The developer knows React and Node and has done AI inference work. Time budget: **2 to 3 weeks**, with no fixed deadline.

## Goals

- A **live, deployed demo** that a recruiter can try in under 30 seconds without signing up ("Try as guest" with seeded sample resumes).
- Show real full stack skills: a React frontend, a separate Node API, auth, file uploads, background jobs, a relational database with migrations, tests, CI, and deployment.
- Answers are **grounded and cited**: each candidate in an answer comes with a quoted line and a link to where it appears in the resume (page, for PDFs).
- A README that sells the project: screenshots or a GIF, a live link, an architecture diagram, design decisions (hybrid search, swappable AI provider, the no-ranking stance), and how to run it locally.

## Non-goals

- Applicant tracking features (pipelines, interview stages, emails to candidates).
- Team or multi-user workspaces and sharing. One recruiter account owns its own data.
- Job board or LinkedIn integrations.
- Mobile app. The web UI should be usable on a phone, but it is not designed for it.

## Anti-goals (would make this a failure even if it works)

- **Scoring, ranking, or rejecting candidates.** The tool finds and cites; the recruiter decides. Results are listed by relevance to the question, but there is no "fit score" and no "top candidate." The README states this choice and the reason (bias in automated screening).
- **Made-up answers.** If the resumes don't support an answer, the bot says so. Claims about a candidate without a citation count as a bug.
- **A demo that's slow, broken, or asks for a credit card or sign-up before showing anything.**
- **A demo that costs real money if someone hammers it.** It must be rate-limited and have a spending cap.
- **Real people's resumes in the demo.** All seed resumes are fictional and clearly labeled as such.

## Constraints

- Stack the developer knows: React and Node. TypeScript throughout (my call: it's what full stack job listings expect).
- **$0 a month.** The developer doesn't want to spend money on hosting or AI. Every hosted piece must run on a free tier, and the AI provider must have a free tier (see "Running for $0" below).
- **Showcase only.** This is not meant for real recruiters with real candidate data. The guest demo is the main experience. Sign-up exists to show auth skills, but there is no email verification, no password reset, and no privacy policy. The sign-up page and README say plainly: "Demo project. Don't upload real resumes."
- Must be finishable in 2 to 3 weeks, so features are split into tiers below.

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **A (chosen)** | React (Vite) frontend + separate Node/Express API + background worker + Postgres/pgvector | Shows a real backend (API design, auth, job queue, migrations). Uploads stay fast because parsing runs in the background. Costs: three deploy targets, a few more setup days. |
| B | Next.js all-in-one | Fastest to build, one deploy. But the backend is less visible to recruiters, and long parsing jobs fit poorly on serverless. |
| C | A, plus a self-hosted open model | Shows inference skills directly. But a GPU for a public demo is expensive or slow, and a slow demo hurts more than it helps. |

**Picked: A**, because the point is to show full stack ability, and a visible, well-structured backend does that best. Two additions keep what was good about C:

1. **Swappable AI provider.** One internal interface for "embed text" and "generate answer." The live demo uses a cheap hosted provider; locally it can run against Ollama. The README has a section on this.
2. **Hybrid search.** Keyword search (Postgres full-text) combined with vector search (pgvector). Recruiters search for exact terms like "Kubernetes" or "AWS," which vector-only search can miss.

## What the user can do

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

## How it works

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

## Decisions (my calls, open to change)

- **Language:** TypeScript on both sides.
- **Job queue:** a Postgres-based queue (e.g. pg-boss) so there's no Redis to host.
- **Auth:** email + password, sessions in HTTP-only cookies. No social login.
## Running for $0

The code keeps the A structure (separate `api` and `worker` modules, each runnable as its own process, with a `docker-compose` setup for local dev). In production they are **deployed as one service** to fit free tiers:

- **Frontend:** Vercel free tier.
- **API + worker:** one Node service on a free tier (e.g. Render free). The worker starts inside the API process and pulls jobs from the Postgres queue. The README explains that in a paid setup they'd be split into separate services, and why.
- **Database:** Neon free tier (Postgres with pgvector).
- **Files:** stored in a free tier that needs no credit card. If none fits, store PDFs in Postgres (5 MB cap per file and 50 per account keep this inside the free database limit). Builder's call.
- **Cold starts:** free services sleep when idle. To keep the "try in 30 seconds" goal: the frontend is static and loads instantly; the landing page pings the API as soon as it loads, and the guest button shows a "Waking up the server…" state; a scheduled GitHub Actions workflow (free for public repos) pings the API every ~10 minutes during the day to keep it warm.
- **Demo resumes are processed once** by a seed script and stored. Guests never trigger parsing or embedding, so the demo costs nothing beyond answering questions.
- **AI:** a hosted provider with a **free tier** for both embeddings and answers (they may be different providers). When the free quota or rate limit is hit, the app shows a friendly message: "The demo has hit its free AI limit for now. Try again later, or run it locally with Ollama (instructions in the README)." It never fails silently or with a raw error.
- **Local mode:** Ollama runs everything locally for free. This is the fallback and a README section.

## Decisions (my calls, continued)

- **Demo cost control:** per-IP and per-session rate limits (e.g. 20 questions per hour for guests), a cap on resumes per account (e.g. 50) and file size (e.g. 5 MB). Signed-up users get the same question limit. These protect the free AI quota.
- **Guests:** each "Try as guest" click creates its own temporary guest session. The demo resumes are shared and read-only, but each guest's questions and chat history are private to that guest, so no visitor sees another's questions. Rate limits are keyed per guest session and per IP. A daily cleanup job deletes guest sessions and their chat history after 24 hours. *(My call, from the review.)*
- **Streaming (should-have):** stream results one candidate at a time. Each candidate's block appears only after its citations pass the check, so nothing the user has seen ever disappears. The answer format is built as a list of candidate blocks from week 1 to allow this. *(My call, from the review.)*
- **Seed resumes:** written or generated as clearly fictional people, with varied skills, so the demo questions have interesting answers. Kept in the repo with a script that loads them.
- **Repo layout:** one repo with `apps/web`, `apps/api`, `apps/worker`, and a shared package for types.
- **Testing:** unit tests for chunking, search merging, and citation checks; API integration tests against a real Postgres (in Docker); one end-to-end test of upload → ask → cited answer.
- **CI:** GitHub Actions runs lint, type check, and tests on every push.

## Left to the builder

- The specific AI provider and models for embeddings and answers. Pick a cheap, fast option that supports both, or split them across providers. Keep it behind the provider interface.
- PDF libraries for text extraction and in-browser viewing, chunk size, and how search results are merged.
- UI component library and styling approach.
- Exact database schema and API routes.
- How to order and size the work within the 2 to 3 weeks, as long as the must-haves ship and are deployed before should-haves start.
