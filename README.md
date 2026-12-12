# Candidate Search

> 🚧 **Work in progress.** Only the project foundation exists so far. The features below are what's being built.

Resume search for recruiters. Upload a batch of resumes, ask a question in plain English, and get back **every** matching candidate, each one backed by a quote from their resume and a link to the exact spot it came from.

> *"Who has led a team and used React for 3+ years?"*
> → 3 candidates match, each with the line that proves it

## What it will do

- **Cited answers.** Every claim about a candidate links to the passage that supports it. Claims without a valid quote are dropped instead of shown.
- **Checks every resume.** The app checks each candidate against the question, so nobody qualified gets missed. It doesn't just return the closest few results.
- **Hybrid search.** Keyword search catches exact terms like "Kubernetes", and vector search catches meaning, like "led a team" matching "managed five engineers".
- **No ranking or scoring.** The tool finds and cites. The recruiter decides. Automated candidate scoring has well-known bias problems, so this app doesn't do it.
- **Swappable AI.** It runs on a hosted model with a free tier, or fully on your own machine with Ollama.
- **Try it without signing up.** The guest demo uses fictional sample resumes.

## Stack

TypeScript · React + Vite · Node + Express · PostgreSQL + pgvector · pg-boss · Vitest · Playwright · GitHub Actions

```
apps/web       React frontend
apps/api       REST API
apps/worker    background jobs: read PDFs, split, embed
packages/core  database + AI provider
packages/shared  limits and types shared by API and frontend
```

## Running locally

Requires Node 22+ and Docker.

```sh
npm install
cp .env.example .env
npm run db:up      # Postgres + pgvector in Docker
npm test
npm run start -w api   # API on http://localhost:3000
npm run dev -w web     # web app on http://localhost:5173 (proxies /api to the API)
```

## Status

- [x] Project setup, local database, CI
- [x] Database schema
- [x] AI provider (hosted + local)
- [x] PDF reading and background processing
- [x] Accounts and guest demo
- [ ] Uploads
- [ ] Search with cited answers
- [ ] Frontend
- [ ] Live demo
