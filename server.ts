import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { z } from 'zod';
import { requireAuth, rateLimit, type AuthenticatedRequest } from './server/authMiddleware.ts';
import {
  answerGroundedTextbookDoubt,
  evaluateAssessmentSubmission,
  generateAdaptiveQuestions,
  generateLearningDnaReport,
  generateStudioContent,
  indexPersonalTextbookDocument,
  orchestrateSolutionAnalysis,
  runPersonalizedTutorAgent,
  synthesizeTutorSpeech,
  transcribeStudentVoice,
} from './server/geminiAgents.ts';
import { CURRICULUM_CONCEPTS, MISCONCEPTION_TAXONOMY } from './src/shared/curriculum.ts';

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// Support base64 image/PDF/audio payloads up to 12MB safely
app.use(express.json({ limit: '12mb' }));

// Security headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

function handleApiError(res: Response, err: unknown, context: string): void {
  console.error(`[MindTrace API Error - ${context}]`, err);
  const msg = err instanceof Error ? err.message : 'Unexpected server error';

  if (msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID') || msg.includes('API key')) {
    res.status(403).json({
      error: 'Gemini API key permission issue. Please check or select a valid API key in Settings > Secrets.',
    });
    return;
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    res.status(429).json({
      error: 'Gemini API quota reached. Please retry shortly or upgrade to a billing-enabled key in Settings > Secrets.',
    });
    return;
  }
  res.status(500).json({ error: msg });
}

// =========================================================
// HEALTH, LIVENESS, READINESS & OPENAPI 3.1 DOCUMENTATION
// =========================================================

app.get('/api/v1/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    service: 'mindtrace-ai-api',
    version: '1.0.0',
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/v1/openapi.json', (_req: Request, res: Response) => {
  res.json({
    openapi: '3.1.0',
    info: {
      title: 'MindTrace AI Orchestrated Learning API',
      version: '1.0.0',
      description: 'Versioned REST APIs for Multimodal Solution Analysis, Misconception Intelligence, Knowledge Graph, Personalized Tutor, Adaptive Practice, Assessments, and Grounded Personal Textbook RAG.',
    },
    paths: {
      '/api/v1/health': { get: { summary: 'Liveness & readiness check' } },
      '/api/v1/knowledge-graph/curriculum': { get: { summary: 'Curriculum prerequisite DAG and misconception taxonomy' } },
      '/api/v1/solutions/analyze': { post: { summary: 'Multi-agent step-by-step solution analyzer & misconception detector' } },
      '/api/v1/tutor/respond': { post: { summary: '10-mode multilingual Socratic & visual AI tutor' } },
      '/api/v1/tutor/transcribe': { post: { summary: 'Speech-to-text transcription for voice doubts' } },
      '/api/v1/tutor/tts': { post: { summary: 'Text-to-speech WAV audio generation' } },
      '/api/v1/practice/generate': { post: { summary: 'Misconception-targeted adaptive practice generator' } },
      '/api/v1/assessments/evaluate': { post: { summary: 'Deterministic + rubric partial-mark exam evaluator' } },
      '/api/v1/content/generate': { post: { summary: 'Educational Content Studio generator' } },
      '/api/v1/content/textbook/index': { post: { summary: 'Document chunking & gemini-embedding-2 vector indexing' } },
      '/api/v1/content/textbook/ask': { post: { summary: 'Page-cited semantic RAG doubt solver' } },
      '/api/v1/analytics/learning-dna': { post: { summary: 'Evidence-based Learning DNA intelligence synthesis' } },
    },
  });
});

app.get('/api/v1/knowledge-graph/curriculum', (_req: Request, res: Response) => {
  res.json({
    concepts: CURRICULUM_CONCEPTS,
    misconceptionTaxonomy: MISCONCEPTION_TAXONOMY,
  });
});

// =========================================================
// PROTECTED AI AGENT ENDPOINTS (Firebase ID Token Verified)
// =========================================================

const SolutionAnalyzeSchema = z.object({
  questionText: z.string().max(2500).default(''),
  studentWorkText: z.string().max(5000).default(''),
  subject: z.enum(['Mathematics', 'Science']).default('Mathematics'),
  grade: z.string().max(24).default('Class 10'),
  language: z.enum(['en', 'hi', 'hinglish']).default('en'),
  inputModality: z.enum(['handwriting', 'text', 'equation', 'pdf', 'voice', 'diagram']).default('text'),
  attachment: z
    .object({
      mimeType: z.enum(['image/png', 'image/jpeg', 'image/webp', 'application/pdf']),
      base64Data: z.string().max(10_000_000),
    })
    .optional(),
  historicalMisconceptions: z
    .array(
      z.object({
        id: z.string().optional(),
        title: z.string(),
        category: z.string(),
        conceptId: z.string(),
        status: z.string(),
        frequency: z.number(),
      })
    )
    .max(25)
    .default([]),
  masteryMap: z.record(z.string(), z.number()).default({}),
});

app.post(
  '/api/v1/solutions/analyze',
  requireAuth,
  rateLimit(25, 60_000),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const parsed = SolutionAnalyzeSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid solution payload.' });
        return;
      }
      const result = await orchestrateSolutionAnalysis(parsed.data);
      res.json(result);
    } catch (err) {
      handleApiError(res, err, 'solutions/analyze');
    }
  }
);

const TutorRespondSchema = z.object({
  tutorMode: z.enum([
    'socratic',
    'eli10',
    'visual',
    'exam_prep',
    'revision',
    'doubt_solver',
    'challenge',
    'real_life',
    'voice',
    'multilingual',
  ]),
  subject: z.string().max(60),
  grade: z.string().max(24),
  language: z.enum(['en', 'hi', 'hinglish']),
  userMessage: z.string().min(1).max(3000),
  conversationHistory: z
    .array(
      z.object({
        sender: z.enum(['student', 'tutor']),
        content: z.string(),
      })
    )
    .max(20)
    .default([]),
  activeMisconceptions: z.array(z.string()).max(10).default([]),
  weakConcepts: z.array(z.string()).max(10).default([]),
});

app.post(
  '/api/v1/tutor/respond',
  requireAuth,
  rateLimit(35, 60_000),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const parsed = TutorRespondSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid tutor request.' });
        return;
      }
      const result = await runPersonalizedTutorAgent(parsed.data);
      res.json(result);
    } catch (err) {
      handleApiError(res, err, 'tutor/respond');
    }
  }
);

const TranscribeSchema = z.object({
  base64Audio: z.string().min(10).max(8_000_000),
  mimeType: z.string().max(64).default('audio/webm'),
});

app.post(
  '/api/v1/tutor/transcribe',
  requireAuth,
  rateLimit(20, 60_000),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const parsed = TranscribeSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid audio payload.' });
        return;
      }
      const transcript = await transcribeStudentVoice(parsed.data.base64Audio, parsed.data.mimeType);
      res.json({ transcript });
    } catch (err) {
      handleApiError(res, err, 'tutor/transcribe');
    }
  }
);

const TtsSchema = z.object({
  text: z.string().min(1).max(1200),
  language: z.enum(['en', 'hi', 'hinglish']).default('en'),
});

app.post(
  '/api/v1/tutor/tts',
  requireAuth,
  rateLimit(20, 60_000),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const parsed = TtsSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid TTS text payload.' });
        return;
      }
      const wavBase64 = await synthesizeTutorSpeech(parsed.data.text, parsed.data.language);
      res.json({ wavBase64, mimeType: 'audio/wav' });
    } catch (err) {
      handleApiError(res, err, 'tutor/tts');
    }
  }
);

const PracticeGenerateSchema = z.object({
  subject: z.enum(['Mathematics', 'Science']),
  topic: z.string().max(120),
  conceptId: z.string().max(80),
  grade: z.string().max(24),
  difficulty: z.enum(['beginner', 'easy', 'intermediate', 'advanced', 'expert']),
  questionType: z.enum(['mcq', 'numerical', 'short_answer', 'conceptual']),
  count: z.number().int().min(1).max(10).default(4),
  targetMisconception: z.string().max(240).optional(),
  language: z.enum(['en', 'hi', 'hinglish']).default('en'),
});

app.post(
  '/api/v1/practice/generate',
  requireAuth,
  rateLimit(25, 60_000),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const parsed = PracticeGenerateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid practice parameters.' });
        return;
      }
      const questions = await generateAdaptiveQuestions(parsed.data);
      res.json({ questions });
    } catch (err) {
      handleApiError(res, err, 'practice/generate');
    }
  }
);

const AssessmentEvaluateSchema = z.object({
  title: z.string().max(160),
  subject: z.string().max(60),
  negativeMarking: z.boolean().default(false),
  questions: z
    .array(
      z.object({
        id: z.string(),
        prompt: z.string(),
        questionType: z.string(),
        correctAnswer: z.string(),
        marks: z.number(),
      })
    )
    .min(1)
    .max(25),
  studentResponses: z.record(z.string(), z.string()),
});

app.post(
  '/api/v1/assessments/evaluate',
  requireAuth,
  rateLimit(20, 60_000),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const parsed = AssessmentEvaluateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid assessment submission.' });
        return;
      }
      const evaluation = await evaluateAssessmentSubmission(parsed.data);
      res.json(evaluation);
    } catch (err) {
      handleApiError(res, err, 'assessments/evaluate');
    }
  }
);

const StudioGenerateSchema = z.object({
  artifactType: z.enum([
    'lesson',
    'notes',
    'flashcards',
    'mind_map',
    'worksheet',
    'summary',
    'formula_sheet',
    'diagram',
  ]),
  subject: z.string().max(60),
  topic: z.string().min(2).max(160),
  grade: z.string().max(24),
  language: z.enum(['en', 'hi', 'hinglish']).default('en'),
});

app.post(
  '/api/v1/content/generate',
  requireAuth,
  rateLimit(25, 60_000),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const parsed = StudioGenerateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid studio request.' });
        return;
      }
      const artifact = await generateStudioContent(parsed.data);
      res.json(artifact);
    } catch (err) {
      handleApiError(res, err, 'content/generate');
    }
  }
);

const TextbookIndexSchema = z.object({
  title: z.string().min(1).max(160),
  subject: z.string().max(60),
  grade: z.string().max(24),
  rawText: z.string().max(20000).optional(),
  attachment: z
    .object({
      mimeType: z.enum(['application/pdf', 'image/png', 'image/jpeg', 'image/webp']),
      base64Data: z.string().max(10_000_000),
    })
    .optional(),
});

app.post(
  '/api/v1/content/textbook/index',
  requireAuth,
  rateLimit(15, 60_000),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const parsed = TextbookIndexSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid document payload.' });
        return;
      }
      const indexed = await indexPersonalTextbookDocument(parsed.data);
      res.json(indexed);
    } catch (err) {
      handleApiError(res, err, 'content/textbook/index');
    }
  }
);

const TextbookAskSchema = z.object({
  question: z.string().min(2).max(1000),
  documentTitle: z.string().max(160),
  language: z.enum(['en', 'hi', 'hinglish']).default('en'),
  chunks: z
    .array(
      z.object({
        chunkIndex: z.number(),
        pageNumber: z.number(),
        content: z.string(),
        embedding: z.array(z.number()),
      })
    )
    .min(1)
    .max(50),
});

app.post(
  '/api/v1/content/textbook/ask',
  requireAuth,
  rateLimit(25, 60_000),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const parsed = TextbookAskSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid textbook query.' });
        return;
      }
      const grounded = await answerGroundedTextbookDoubt(parsed.data);
      res.json(grounded);
    } catch (err) {
      handleApiError(res, err, 'content/textbook/ask');
    }
  }
);

const LearningDnaSchema = z.object({
  studentName: z.string().max(100),
  grade: z.string().max(24),
  practiceStats: z.object({
    totalSessions: z.number(),
    avgAccuracy: z.number(),
    avgTimeSeconds: z.number(),
    totalHintsUsed: z.number(),
    avgSelfConfidence: z.number(),
  }),
  misconceptionSummary: z
    .array(
      z.object({
        title: z.string(),
        status: z.string(),
        category: z.string(),
      })
    )
    .max(25),
  masterySummary: z
    .array(
      z.object({
        topic: z.string(),
        masteryScore: z.number(),
      })
    )
    .max(25),
});

app.post(
  '/api/v1/analytics/learning-dna',
  requireAuth,
  rateLimit(15, 60_000),
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const parsed = LearningDnaSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid Learning DNA telemetry.' });
        return;
      }
      const report = await generateLearningDnaReport(parsed.data);
      res.json(report);
    } catch (err) {
      handleApiError(res, err, 'analytics/learning-dna');
    }
  }
);

// =========================================================
// VITE DEV MIDDLEWARE / PRODUCTION STATIC BUNDLE SERVING
// =========================================================

async function startServer() {
  const distPath = path.resolve(process.cwd(), 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distPath);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[MindTrace AI] Full-stack server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[MindTrace AI] Failed to boot server:', err);
  process.exit(1);
});
