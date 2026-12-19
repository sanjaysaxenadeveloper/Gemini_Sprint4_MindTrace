# MindTrace AI — Understand the Thinking. Transform the Learning.

MindTrace AI is a full-stack, multi-role agentic AI personalized learning SaaS platform designed for Classes 6–12 (Mathematics and Science priority, supporting English, Hindi, and Hinglish). Rather than checking only final answers, MindTrace AI combines **deterministic symbolic/arithmetic verification (`mathjs`)** with **8 orchestrated server-side Gemini AI agents** to trace student reasoning step-by-step, diagnose longitudinal misconceptions, map prerequisite gaps on a curriculum Knowledge Graph, and verify mastery across 5 role-isolated portals.

---

## 1. System Architecture & 8-Agent Orchestration

- **Frontend SPA (`src/`)**: React 19 + TypeScript + Tailwind CSS v4 + KaTeX (`MathText`) + Recharts + React Hook Form + Zod.
- **Backend API (`server.ts`, `server/`)**: Express HTTP server listening on `0.0.0.0:3000` serving `/api/v1/*` routes and Vite middleware/static assets.
  - **Authentication & Abuse Protection (`server/authMiddleware.ts`)**: Verifies Firebase ID tokens (`Authorization: Bearer <idToken>`) via `firebase-admin`, enforces sliding-window rate limits per UID/endpoint, validates payloads with strict Zod schemas, and sanitizes user prompts against prompt-injection framing.
  - **Hybrid Deterministic + Agentic Pipeline (`src/shared/deterministicMath.ts` + `server/geminiAgents.ts`)**:
    1. **Multimodal Solution Analysis Agent** (`POST /api/v1/solutions/analyze`): Evaluates handwritten photos, PDFs, typed equations, and voice transcripts step-by-step alongside deterministic `mathjs` root-preservation checks.
    2. **Longitudinal Misconception Agent**: Classifies recurring errors (`suspected`, `under_investigation`, `confirmed`, `intervention_in_progress`, `resolved`, `reappeared`) and generates Socratic diagnostic prompts.
    3. **Prerequisite Knowledge Graph Agent** (`src/shared/curriculum.ts`): Traverses the Classes 6–12 Mathematics & Science DAG to detect unmastered foundational prerequisites.
    4. **Multilingual Personalized AI Tutor Agent** (`POST /api/v1/tutor/respond`): Supports 10 pedagogical modes (`socratic`, `eli10`, `visual`, `exam_prep`, `revision`, `doubt_solver`, `challenge`, `real_life`, `voice`, `multilingual`) across English, Hindi, and Hinglish.
    5. **Adaptive Practice & Hint Calibration Agent** (`POST /api/v1/practice/generate`): Generates targeted misconception-remediation problem sets with progressive hints.
    6. **Exam Paper & Partial-Credit Rubric Grading Agent** (`POST /api/v1/assessments/generate`, `POST /api/v1/assessments/grade`): Generates timed assessments and awards step-wise rubric credit with human-in-the-loop educator override hooks.
    7. **Content Studio & Personal Textbook Vector RAG Agent** (`POST /api/v1/studio/generate`, `POST /api/v1/textbook/embed`, `POST /api/v1/textbook/ask`): Generates structured notes, flashcards, mind maps, and `gemini-embedding-2` grounded answers with textbook page citations.
    8. **Voice Speech-to-Text & WAV Tutor Synthesis Agent** (`POST /api/v1/audio/transcribe`, `POST /api/v1/audio/tts`): Transcribes spoken reasoning (`gemini-3.5-transcribe`) and synthesizes natural spoken guidance (`gemini-3.8-flash-lite-tts` wrapped in PCM16 WAV headers).
- **OpenAPI Specification**: Available live at `GET /api/v1/openapi.json` and health probe at `GET /api/v1/health`.

---

## 2. Database Schema & Zero-Trust Security (`firebase-blueprint.json` & `firestore.rules`)

Persisted in Google Cloud Firestore (`firebase-applet-config.json`) across **22 hardened collections & subcollections**:

- **Identity & DPDP Privacy Split**: `/admins/{uid}`, `/users/{uid}`, `/users/{uid}/private/info` (PII & accessibility settings isolated from cohort listings), `/guardian_links/{parentUid}_{studentUid}` (O(1) consent-verified revocable family links).
- **Core Learning Intelligence**: `/solution_analyses/{id}`, `/misconceptions/{id}`, `/concept_mastery/{uid}_{conceptId}`, `/tutor_conversations/{id}` + `/messages/{msgId}`, `/practice_sessions/{id}`, `/study_plans/{id}`.
- **Assessments, Studio & RAG**: `/assessments/{id}`, `/assessment_attempts/{id}`, `/studio_artifacts/{id}`, `/textbook_documents/{id}` + `/chunks/{chunkId}`, `/study_groups/{id}`.
- **Institutional Multi-Tenancy & Governance**: `/institutions/{id}`, `/classes/{id}`, `/assignments/{id}`, `/platform_configs/global`, `/audit_logs/{id}` (append-only immutable audit trail).

Every collection enforces strict schema allowlists (`keys().hasAll` + `keys().hasOnly`), anti-escalation role locks, immutable ownership fields, server-timestamp verification (`request.time`), and tenant/guardian authorization gates.

---

## 3. Five Role-Based Portals

1. **Student Workspace (`/app/dashboard`, `/app/analyzer`, `/app/tutor`, `/app/practice`, `/app/knowledge-graph`, `/app/learning-dna`, `/app/assessments`, `/app/planner`, `/app/studio`, `/app/textbook`, `/app/collaborate`, `/app/analytics`)**
2. **Parent / Guardian Portal (`/app/parent`)**: Consent-linked ward mastery summaries, weekly/monthly consistency digests, constructive home support tips, educator feedback, and 1-click access revocation.
3. **Teacher & Grading Portal (`/app/teacher`)**: Cohort misconception heatmaps, classroom batch & concept assignment publishing, human-in-the-loop AI score overrides, peer study group moderation, and CSV cohort report exports.
4. **Institution Console (`/app/institution`)**: Multi-campus school board configuration (CBSE, ICSE, State, IB), seat/batch governance, and tenant-isolated metrics.
5. **Super Admin & AI Ops Console (`/app/admin`)**: RBAC role & plan tier entitlements, prompt version & model routing flags, subscription tier quota boundaries, API health monitoring, and immutable audit log inspection.

---

## 4. Local Setup, Testing & Verification

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env
# Set GEMINI_API_KEY in .env

# 3. Validate Firestore security rules (ESLint) & run unit + security rule test suites
npx eslint DRAFT_firestore.rules firestore.rules
npm test

# 4. Type-check and build production bundle
npm run lint
npm run build

# 5. Start full-stack server on port 3000
npm run dev
```

---

## 5. Deploying to Google Cloud Run

MindTrace AI runs as a single stateless container serving both the Express `/api/v1/*` backend and compiled Vite frontend (`dist/`) on `$PORT` (default `3000`):

```bash
# Build production frontend assets
npm run build

# Deploy directly to Google Cloud Run from source
gcloud run deploy mindtrace-ai \
  --source . \
  --region asia-south1 \
  --allow-unauthenticated \
  --port 3000 \
  --set-env-vars="NODE_ENV=production" \
  --set-secrets="GEMINI_API_KEY=GEMINI_API_KEY:latest"
```

> **Security Review Note**: Before opening production traffic to external schools or public learners, review and audit `firestore.rules` alongside your institution's data protection officer to confirm role bootstrap emails, quota limits, and guardian consent workflows match your deployment policy.
