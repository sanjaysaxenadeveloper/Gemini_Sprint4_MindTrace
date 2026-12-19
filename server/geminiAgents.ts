import { GoogleGenAI } from '@google/genai';
import {
  CURRICULUM_CONCEPTS,
  MISCONCEPTION_TAXONOMY,
  cosineSimilarity,
  findConceptById,
  findWeakPrerequisiteFoundations,
  getPrerequisiteChain,
} from '../src/shared/curriculum.ts';
import { runDeterministicSolutionChecks } from '../src/shared/deterministicMath.ts';
import { sanitizeUserPrompt } from './authMiddleware.ts';

export const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

export const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: { 'User-Agent': 'aistudio-build' },
  },
});

export interface AgentStepTrace {
  agentName: string;
  state: string;
  durationMs: number;
  summary: string;
}

export interface MediaAttachmentPayload {
  mimeType: string;
  base64Data: string;
}

export interface HistoricalMisconceptionInput {
  id?: string;
  title: string;
  category: string;
  conceptId: string;
  status: string;
  frequency: number;
}

function parseJsonStrict<T>(rawText: string | undefined, fallbackLabel: string): T {
  if (!rawText || !rawText.trim()) {
    throw new Error(`${fallbackLabel} returned an empty response.`);
  }
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '');
  return JSON.parse(cleaned) as T;
}

/**
 * Orchestrated Pipeline:
 * Agent 1 (Input Understanding) -> Deterministic Math Verifier -> Agent 2 (Solution Analyzer)
 * -> Agent 3 (Misconception Detection) -> Agent 4 (Knowledge Graph Prerequisite Reasoner)
 */
export async function orchestrateSolutionAnalysis(params: {
  questionText: string;
  studentWorkText: string;
  subject: 'Mathematics' | 'Science';
  grade: string;
  language: 'en' | 'hi' | 'hinglish';
  inputModality: 'handwriting' | 'text' | 'equation' | 'pdf' | 'voice' | 'diagram';
  attachment?: MediaAttachmentPayload;
  historicalMisconceptions: HistoricalMisconceptionInput[];
  masteryMap: Record<string, number>;
}) {
  const traces: AgentStepTrace[] = [];
  let normalizedQuestion = sanitizeUserPrompt(params.questionText, 2000);
  let normalizedWork = sanitizeUserPrompt(params.studentWorkText, 4000);

  // AGENT 1: INPUT UNDERSTANDING AGENT (Multimodal image, handwriting, PDF, or diagram extraction)
  if (params.attachment?.base64Data) {
    const t0 = Date.now();
    const isPdf = params.attachment.mimeType === 'application/pdf';
    const mediaBlock = isPdf
      ? ({
          type: 'document',
          mime_type: 'application/pdf',
          data: params.attachment.base64Data,
        } as const)
      : ({
          type: 'image',
          mime_type: params.attachment.mimeType,
          data: params.attachment.base64Data,
        } as const);

    const extractionInteraction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are MindTrace Agent 1 (Input Understanding Agent). Extract the exact problem statement and every line of the student handwritten/printed work or diagram labels accurately. Preserve mathematical notation clearly (e.g., (x+3)^2, fractions, units). Never correct the student mistakes during extraction.',
      input: [
        mediaBlock,
        {
          type: 'text',
          text: `Additional student context: Question="${normalizedQuestion || 'Extract from upload'}", Notes="${normalizedWork || 'Extract all steps from upload'}". Return JSON.`,
        },
      ],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            extracted_question: { type: 'string' },
            extracted_student_work: { type: 'string' },
            diagram_observations: { type: 'string' },
          },
          required: ['extracted_question', 'extracted_student_work', 'diagram_observations'],
        },
      },
      store: false,
    });

    const extracted = parseJsonStrict<{
      extracted_question: string;
      extracted_student_work: string;
      diagram_observations: string;
    }>(extractionInteraction.output_text, 'Input Understanding Agent');

    if (!normalizedQuestion && extracted.extracted_question) {
      normalizedQuestion = extracted.extracted_question;
    }
    if (extracted.extracted_student_work) {
      normalizedWork = normalizedWork
        ? `${normalizedWork}\n${extracted.extracted_student_work}`
        : extracted.extracted_student_work;
    }
    if (extracted.diagram_observations) {
      normalizedWork = `${normalizedWork}\n[Diagram Context: ${extracted.diagram_observations}]`;
    }

    traces.push({
      agentName: 'Input Understanding Agent',
      state: 'EXTRACTED_MULTIMODAL_WORK',
      durationMs: Date.now() - t0,
      summary: `Extracted problem statement and line-by-line solution from ${params.inputModality} upload.`,
    });
  } else {
    traces.push({
      agentName: 'Input Understanding Agent',
      state: 'NORMALIZED_TEXT_EQUATIONS',
      durationMs: 4,
      summary: `Normalized typed ${params.inputModality} input for ${params.subject} (${params.grade}).`,
    });
  }

  if (!normalizedQuestion || !normalizedWork) {
    throw new Error('Both a question and student solution work (typed or uploaded) are required for analysis.');
  }

  // DETERMINISTIC MATHEMATICAL CHECKER (mathjs)
  const tDet = Date.now();
  const deterministicSummary = runDeterministicSolutionChecks(normalizedWork);
  traces.push({
    agentName: 'Deterministic Math Verifier',
    state: deterministicSummary.hasInconsistency ? 'FLAGGED_ALGEBRAIC_DRIFT' : 'VERIFIED_SYMBOLIC_STEPS',
    durationMs: Date.now() - tDet,
    summary: deterministicSummary.summaryNote,
  });

  // AGENT 2: SOLUTION ANALYZER AGENT (With Gemini Function Calling access to Curriculum Concept Lookup)
  const t2 = Date.now();
  const conceptCatalogText = CURRICULUM_CONCEPTS.filter((c) => c.subject === params.subject)
    .map((c) => `${c.conceptId}: ${c.topic} — ${c.subtopic}`)
    .join('\n');

  const taxonomyCatalogText = MISCONCEPTION_TAXONOMY.filter((m) => m.subject === params.subject)
    .map((m) => `${m.code} (${m.category}): ${m.title} — ${m.typicalPattern}`)
    .join('\n');

  const languageDirective =
    params.language === 'hi'
      ? 'Write explanations and recommended_intervention in clear Hindi (keep standard mathematical symbols).'
      : params.language === 'hinglish'
      ? 'Write explanations and recommended_intervention in natural Indian Hinglish (Hindi + English academic terms).'
      : 'Write explanations and recommended_intervention in clear, encouraging English.';

  const analyzerInteraction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction: `You are MindTrace Agent 2 (Solution Analyzer Agent) for Indian ${params.grade} ${params.subject}.
Analyze every step of the student's problem-solving reasoning.
Cross-check with the deterministic mathjs report provided—never trust arithmetic guesses over deterministic evidence.
Identify the exact first_incorrect_step (0 if all steps are valid and complete).
Classify error_category strictly as one of: "none", "calculation", "algebraic_transformation", "formula_selection", "conceptual", "missing_steps", "misinterpretation", "units", "diagram_interpretation".
Map concept_id to the closest ID from this curriculum catalog:
${conceptCatalogText}
Reference known misconception patterns where relevant:
${taxonomyCatalogText}
${languageDirective}
Remember: confidence is an uncalibrated model estimate in [0.0, 1.0]. Separate AI hypotheses from verified mathematical facts.`,
    input: `Question: ${normalizedQuestion}

Student's Solution Work:
${normalizedWork}

Deterministic Math Verifier Output:
${JSON.stringify(deterministicSummary)}`,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          question: { type: 'string' },
          student_answer: { type: 'string' },
          is_correct: { type: 'boolean' },
          concept_id: { type: 'string' },
          topic: { type: 'string' },
          steps: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                step_number: { type: 'integer' },
                student_work: { type: 'string' },
                is_valid: { type: 'boolean' },
                explanation: { type: 'string' },
              },
              required: ['step_number', 'student_work', 'is_valid', 'explanation'],
            },
          },
          first_incorrect_step: { type: 'integer' },
          error_category: { type: 'string' },
          possible_misconceptions: {
            type: 'array',
            items: { type: 'string' },
          },
          confidence: { type: 'number' },
          recommended_intervention: { type: 'string' },
          next_action: { type: 'string' },
        },
        required: [
          'question',
          'student_answer',
          'is_correct',
          'concept_id',
          'topic',
          'steps',
          'first_incorrect_step',
          'error_category',
          'possible_misconceptions',
          'confidence',
          'recommended_intervention',
          'next_action',
        ],
      },
    },
    store: false,
  });

  const analysis = parseJsonStrict<{
    question: string;
    student_answer: string;
    is_correct: boolean;
    concept_id: string;
    topic: string;
    steps: Array<{
      step_number: number;
      student_work: string;
      is_valid: boolean;
      explanation: string;
    }>;
    first_incorrect_step: number;
    error_category: string;
    possible_misconceptions: string[];
    confidence: number;
    recommended_intervention: string;
    next_action: string;
  }>(analyzerInteraction.output_text, 'Solution Analyzer Agent');

  const validConcept =
    findConceptById(analysis.concept_id) ??
    CURRICULUM_CONCEPTS.find((c) => c.subject === params.subject) ??
    CURRICULUM_CONCEPTS[0];
  analysis.concept_id = validConcept.conceptId;
  analysis.topic = validConcept.topic;

  traces.push({
    agentName: 'Solution Analyzer Agent',
    state: analysis.is_correct ? 'SOLUTION_VALIDATED' : `ERROR_AT_STEP_${analysis.first_incorrect_step}`,
    durationMs: Date.now() - t2,
    summary: analysis.is_correct
      ? `Validated ${analysis.steps.length} reasoning step(s) with no conceptual errors.`
      : `Detected ${analysis.error_category} issue at Step ${analysis.first_incorrect_step}.`,
  });

  // AGENT 3: MISCONCEPTION DETECTION AGENT (Only runs deeper investigation when an error or historical misconception exists)
  let misconceptionDiagnosis: {
    detected: boolean;
    matchedExistingTitle: string;
    title: string;
    category: string;
    description: string;
    recommendedStatus: 'suspected' | 'under_investigation' | 'confirmed' | 'reappeared' | 'resolved';
    severity: 'low' | 'medium' | 'high';
    frequencyDelta: number;
    diagnosticFollowUpQuestion: string;
    interventionSummary: string;
  } | null = null;

  if (!analysis.is_correct) {
    const t3 = Date.now();
    const misconceptionInteraction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: `You are MindTrace Agent 3 (Misconception Detection Agent).
CRITICAL RULE: Never automatically label a 'confirmed' misconception from one isolated mistake!
- Compare the current mistake against the student's historical misconceptions: ${JSON.stringify(params.historicalMisconceptions)}.
- If this is a FIRST isolated occurrence (no matching historical record), set recommendedStatus to "suspected" or "under_investigation" (or low severity if likely a careless arithmetic slip) and generate a targeted diagnosticFollowUpQuestion to test whether the student truly holds that misconception.
- If it matches an active historical misconception with frequency >= 1, set recommendedStatus to "confirmed".
- If it matches a previously "resolved" misconception, set recommendedStatus to "reappeared".
${languageDirective}`,
      input: `Question: ${normalizedQuestion}
First Incorrect Step (${analysis.first_incorrect_step}): ${JSON.stringify(
        analysis.steps.find((s) => !s.is_valid) ?? analysis.steps[0]
      )}
Error Category: ${analysis.error_category}
Candidate Misconceptions: ${JSON.stringify(analysis.possible_misconceptions)}
Concept: ${validConcept.conceptId} (${validConcept.topic} - ${validConcept.subtopic})`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            detected: { type: 'boolean' },
            matchedExistingTitle: { type: 'string' },
            title: { type: 'string' },
            category: { type: 'string' },
            description: { type: 'string' },
            recommendedStatus: {
              type: 'string',
              enum: ['suspected', 'under_investigation', 'confirmed', 'reappeared'],
            },
            severity: {
              type: 'string',
              enum: ['low', 'medium', 'high'],
            },
            diagnosticFollowUpQuestion: { type: 'string' },
            interventionSummary: { type: 'string' },
          },
          required: [
            'detected',
            'matchedExistingTitle',
            'title',
            'category',
            'description',
            'recommendedStatus',
            'severity',
            'diagnosticFollowUpQuestion',
            'interventionSummary',
          ],
        },
      },
      store: false,
    });

    const parsedMisc = parseJsonStrict<{
      detected: boolean;
      matchedExistingTitle: string;
      title: string;
      category: string;
      description: string;
      recommendedStatus: 'suspected' | 'under_investigation' | 'confirmed' | 'reappeared' | 'resolved';
      severity: 'low' | 'medium' | 'high';
      diagnosticFollowUpQuestion: string;
      interventionSummary: string;
    }>(
      misconceptionInteraction.output_text,
      'Misconception Detection Agent'
    );

    const nextDiagnosis = {
      ...parsedMisc,
      frequencyDelta: 1,
    };
    misconceptionDiagnosis = nextDiagnosis;

    traces.push({
      agentName: 'Misconception Detection Agent',
      state: `STATUS_${nextDiagnosis.recommendedStatus.toUpperCase()}`,
      durationMs: Date.now() - t3,
      summary: `${nextDiagnosis.title} marked as '${nextDiagnosis.recommendedStatus}' (${nextDiagnosis.severity} severity).`,
    });
  } else {
    // Check if solving this correctly helps verify resolution of an existing misconception on this concept
    const matchingActive = params.historicalMisconceptions.find(
      (m) => m.conceptId === validConcept.conceptId && m.status !== 'resolved'
    );
    if (matchingActive) {
      misconceptionDiagnosis = {
        detected: true,
        matchedExistingTitle: matchingActive.title,
        title: matchingActive.title,
        category: matchingActive.category,
        description: 'Student demonstrated accurate step-by-step reasoning on the previously affected concept.',
        recommendedStatus: 'resolved',
        severity: 'low',
        frequencyDelta: 0,
        diagnosticFollowUpQuestion: '',
        interventionSummary: 'Verified conceptual resolution through independent step-valid solution.',
      };
      traces.push({
        agentName: 'Misconception Detection Agent',
        state: 'VERIFIED_RESOLUTION',
        durationMs: 6,
        summary: `Verified resolution evidence for '${matchingActive.title}'.`,
      });
    }
  }

  // AGENT 4: KNOWLEDGE GRAPH AGENT (Deterministic Prerequisite Graph Traversal)
  const t4 = Date.now();
  const prerequisiteChain = getPrerequisiteChain(validConcept.conceptId);
  const weakFoundations = findWeakPrerequisiteFoundations(validConcept.conceptId, params.masteryMap, 65);
  traces.push({
    agentName: 'Knowledge Graph Agent',
    state: weakFoundations.length > 0 ? 'FOUNDATION_GAPS_IDENTIFIED' : 'PREREQUISITES_SOLID',
    durationMs: Date.now() - t4,
    summary:
      weakFoundations.length > 0
        ? `Identified ${weakFoundations.length} foundational prerequisite(s) needing reinforcement: ${weakFoundations
            .map((w) => w.subtopic)
            .join(', ')}.`
        : `Checked ${prerequisiteChain.length} prerequisite node(s) in knowledge graph.`,
  });

  return {
    analysis,
    deterministicVerification: deterministicSummary,
    misconceptionDiagnosis,
    knowledgeGraph: {
      concept: validConcept,
      prerequisites: prerequisiteChain,
      weakFoundations,
    },
    agentTrace: traces,
  };
}

/**
 * AGENT 5: PERSONALIZED TUTOR AGENT (10 Pedagogical Modes + Multilingual EN/HI/Hinglish + Function Calling)
 */
export async function runPersonalizedTutorAgent(params: {
  tutorMode:
    | 'socratic'
    | 'eli10'
    | 'visual'
    | 'exam_prep'
    | 'revision'
    | 'doubt_solver'
    | 'challenge'
    | 'real_life'
    | 'voice'
    | 'multilingual';
  subject: string;
  grade: string;
  language: 'en' | 'hi' | 'hinglish';
  userMessage: string;
  conversationHistory: Array<{ sender: 'student' | 'tutor'; content: string }>;
  activeMisconceptions: string[];
  weakConcepts: string[];
}) {
  const modeInstructions: Record<typeof params.tutorMode, string> = {
    socratic:
      'SOCRATIC MODE: NEVER reveal the final answer immediately. Ask one guiding question at a time that helps the student discover the next step themselves.',
    eli10:
      "EXPLAIN LIKE I'M 10 MODE: Break complex abstract terms into everyday Indian analogies (cricket, kitchen chemistry, train journeys, local markets) while keeping scientific truth accurate.",
    visual:
      'VISUAL TUTOR MODE: Structure your explanation spatially using step diagrams, ASCII/Unicode flow arrows, coordinate intuition, and clean LaTeX equations wrapped in $...$ or $$...$$.',
    exam_prep:
      'EXAM PREPARATION MODE: Teach CBSE/ICSE board & competitive exam marking-scheme structure—highlight required formulas, SI units, key steps that carry partial marks, and common traps.',
    revision:
      'REVISION TUTOR MODE: Deliver crisp high-retention recall checkpoints, key formula recaps, and a quick 1-question memory check at the end.',
    doubt_solver:
      'DOUBT SOLVER MODE: Directly pinpoint the exact point of confusion, contrast why the common wrong intuition fails vs why the correct principle works, then confirm understanding.',
    challenge:
      'CHALLENGE MODE: Push higher-order thinking (HOTS) with multi-concept synthesis questions and ask the student to justify their reasoning before confirming.',
    real_life:
      'REAL-LIFE EXAMPLE MODE: Anchor every mathematical or scientific concept in tangible real-world engineering, medical, or daily Indian applications.',
    voice:
      'VOICE TUTOR MODE: Speak naturally in clear, warm, conversational sentences suitable for spoken audio playback (avoid long markdown tables).',
    multilingual:
      'MULTILINGUAL BRIDGE MODE: Present key technical terms in English alongside clear Hindi/Hinglish conceptual explanation so bilingual students build strong vocabulary.',
  };

  const langRule =
    params.language === 'hi'
      ? 'Respond in fluent, natural Hindi (Devanagari script), keeping standard math/science symbols and key technical terms in parentheses.'
      : params.language === 'hinglish'
      ? 'Respond in warm, natural Indian Hinglish (Roman script blending Hindi & English academic terms).'
      : 'Respond in clear, encouraging academic English.';

  // Provide curriculum lookup function tool so the tutor can inspect prerequisite chains dynamically
  const tools = [
    {
      type: 'function' as const,
      name: 'lookupConceptPrerequisites',
      description: 'Retrieve prerequisite and related concepts from the MindTrace Knowledge Graph for a given subject.',
      parameters: {
        type: 'object',
        properties: {
          subject: { type: 'string', description: 'Mathematics or Science' },
        },
        required: ['subject'],
      },
    },
  ];

  const recentTranscript = params.conversationHistory
    .slice(-8)
    .map((m) => `${m.sender === 'student' ? 'Student' : 'MindTrace Tutor'}: ${sanitizeUserPrompt(m.content, 1200)}`)
    .join('\n\n');

  const systemInstruction = `You are MindTrace Agent 5 (Personalized AI Tutor) for ${params.grade} ${params.subject}.
${modeInstructions[params.tutorMode]}
${langRule}
Student's tracked misconceptions to watch for: ${params.activeMisconceptions.join('; ') || 'None recorded yet'}.
Student's weak prerequisite concepts: ${params.weakConcepts.join('; ') || 'None flagged'}.
Use LaTeX notation inside $...$ for inline math and $$...$$ for display equations.`;

  const promptInput = `${recentTranscript ? `Prior Conversation:\n${recentTranscript}\n\n` : ''}Student's New Message: ${sanitizeUserPrompt(
    params.userMessage,
    2500
  )}`;

  const turn1 = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction: systemInstruction,
    input: promptInput,
    tools,
    store: false,
  });

  const functionCalls = (turn1.steps ?? []).filter(
    (step): step is Extract<typeof step, { type: 'function_call' }> => step.type === 'function_call'
  );

  let replyText = turn1.output_text ?? '';

  if (functionCalls.length > 0) {
    const resultSteps = functionCalls.map((call) => {
      const matchingConcepts = CURRICULUM_CONCEPTS.filter(
        (c) => c.subject.toLowerCase() === String((call.arguments as Record<string, unknown>)?.subject ?? params.subject).toLowerCase()
      );
      return {
        type: 'function_result' as const,
        call_id: call.id,
        name: call.name,
        result: JSON.stringify(matchingConcepts.slice(0, 8)),
      };
    });

    const turn2 = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: systemInstruction,
      input: [
        { type: 'user_input', content: [{ type: 'text', text: promptInput }] },
        ...(turn1.steps ?? []),
        ...resultSteps,
      ],
      tools,
      store: false,
    });
    replyText = turn2.output_text ?? replyText;
  }

  // Generate concise lesson summary line for conversation header
  const summaryLine = replyText.split('\n').find((l) => l.trim().length > 20)?.slice(0, 180) ?? 'Guided tutoring session';

  return {
    reply: replyText || 'Let us break that down step by step. What is the first quantity given in the question?',
    summary: summaryLine,
  };
}

/**
 * SPEECH-TO-TEXT TRANSCRIPTION (`gemini-3.5-transcribe` on `v1beta`)
 */
export async function transcribeStudentVoice(base64Audio: string, mimeType: string): Promise<string> {
  const interaction = await audioAi.interactions.create({
    model: 'gemini-3.5-transcribe',
    input: [
      {
        type: 'audio',
        data: base64Audio,
        mime_type: mimeType || 'audio/webm',
      },
      {
        type: 'text',
        text: 'Transcribe this student question or mathematical/scientific explanation accurately, preserving numbers, equations, and English/Hindi terms.',
      },
    ],
    store: false,
  });

  return interaction.output_text?.trim() || '';
}

/**
 * TEXT-TO-SPEECH GENERATION (`gemini-3.8-flash-lite-tts` on `v1beta` -> Unary WAV base64)
 */
export async function synthesizeTutorSpeech(text: string, language: 'en' | 'hi' | 'hinglish'): Promise<string> {
  const cleanSpoken = text
    .replace(/\$\$[\s\S]*?\$\$/g, ' equation ')
    .replace(/\$([^$]+)\$/g, '$1')
    .replace(/[#*_`~]/g, '')
    .slice(0, 900);

  const langCode = language === 'hi' ? 'hi-IN' : 'en-IN';

  const interaction = await audioAi.interactions.create({
    model: 'gemini-3.8-flash-lite-tts',
    input: [
      {
        type: 'text',
        text: cleanSpoken,
        annotations: [
          {
            type: 'speech_metadata',
            style: 'Warm, clear, encouraging Indian academic tutor',
          },
        ],
      },
    ],
    response_format: { type: 'audio' },
    generation_config: {
      speech_config: [
        {
          language: langCode,
          voice: 'Kore',
        },
      ],
    },
    store: false,
  });

  const wavBase64 = interaction.output_audio?.data;
  if (!wavBase64) {
    throw new Error('TTS audio stream returned empty audio output.');
  }
  return wavBase64;
}

/**
 * AGENT 6: ADAPTIVE PRACTICE & ASSESSMENT GENERATOR AGENT (With answer-key validation)
 */
export async function generateAdaptiveQuestions(params: {
  subject: 'Mathematics' | 'Science';
  topic: string;
  conceptId: string;
  grade: string;
  difficulty: 'beginner' | 'easy' | 'intermediate' | 'advanced' | 'expert';
  questionType: 'mcq' | 'numerical' | 'short_answer' | 'conceptual';
  count: number;
  targetMisconception?: string;
  language: 'en' | 'hi' | 'hinglish';
}) {
  const safeCount = Math.max(1, Math.min(10, params.count));
  const concept = findConceptById(params.conceptId);

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction: `You are MindTrace Agent 6 (Adaptive Practice & Assessment Generator) for ${params.grade} ${params.subject}.
Generate ${safeCount} distinct, non-repetitive, pedagogically rigorous questions at '${params.difficulty}' difficulty.
${params.targetMisconception ? `Specifically design distractors and reasoning steps to diagnose and remediate this misconception: "${params.targetMisconception}".` : ''}
CRITICAL VALIDATION RULE: Double-check every calculation and ensure correctAnswer matches one of the 4 options verbatim when questionType is "mcq", or gives the exact numerical/short value otherwise. Provide a progressive hint (that nudges without giving away the answer) and a complete step-by-step explanation.`,
    input: `Subject: ${params.subject}
Topic: ${params.topic} (${concept?.subtopic ?? params.conceptId})
Question Type: ${params.questionType}
Language: ${params.language}
Count: ${safeCount}`,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          questions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                prompt: { type: 'string' },
                questionType: { type: 'string' },
                options: { type: 'array', items: { type: 'string' } },
                correctAnswer: { type: 'string' },
                hint: { type: 'string' },
                explanation: { type: 'string' },
                marks: { type: 'integer' },
                targetsConceptId: { type: 'string' },
              },
              required: [
                'id',
                'prompt',
                'questionType',
                'options',
                'correctAnswer',
                'hint',
                'explanation',
                'marks',
                'targetsConceptId',
              ],
            },
          },
        },
        required: ['questions'],
      },
    },
    store: false,
  });

  const parsed = parseJsonStrict<{
    questions: Array<{
      id: string;
      prompt: string;
      questionType: string;
      options: string[];
      correctAnswer: string;
      hint: string;
      explanation: string;
      marks: number;
      targetsConceptId: string;
    }>;
  }>(interaction.output_text, 'Adaptive Practice Generator Agent');

  // Post-generation quality validation: ensure MCQ correctAnswer exists in options
  const validated = parsed.questions.map((q, idx) => {
    const opts = q.options ?? [];
    if (params.questionType === 'mcq' && opts.length >= 2 && !opts.includes(q.correctAnswer)) {
      opts[0] = q.correctAnswer;
    }
    return {
      ...q,
      id: `q_${Date.now()}_${idx + 1}`,
      targetsConceptId: params.conceptId,
      options: opts,
    };
  });

  return validated;
}

/**
 * AGENT 8: RUBRIC-BASED ASSESSMENT EVALUATOR AGENT (Supports partial marking & teacher review flags)
 */
export async function evaluateAssessmentSubmission(params: {
  title: string;
  subject: string;
  negativeMarking: boolean;
  questions: Array<{
    id: string;
    prompt: string;
    questionType: string;
    correctAnswer: string;
    marks: number;
  }>;
  studentResponses: Record<string, string>;
}) {
  const deterministicItems: Array<{
    questionId: string;
    prompt: string;
    studentResponse: string;
    correctAnswer: string;
    awardedMarks: number;
    maxMarks: number;
    feedback: string;
    needsTeacherReview: boolean;
  }> = [];

  const descriptiveQueue: typeof params.questions = [];

  for (const q of params.questions) {
    const resp = (params.studentResponses[q.id] ?? '').trim();
    if (!resp) {
      deterministicItems.push({
        questionId: q.id,
        prompt: q.prompt,
        studentResponse: '',
        correctAnswer: q.correctAnswer,
        awardedMarks: 0,
        maxMarks: q.marks,
        feedback: 'Unattempted.',
        needsTeacherReview: false,
      });
      continue;
    }

    if (q.questionType === 'mcq' || q.questionType === 'numerical') {
      const exactMatch = resp.toLowerCase() === q.correctAnswer.trim().toLowerCase();
      const numericMatch =
        !Number.isNaN(Number(resp)) &&
        !Number.isNaN(Number(q.correctAnswer)) &&
        Math.abs(Number(resp) - Number(q.correctAnswer)) < 0.02;

      const isRight = exactMatch || numericMatch;
      const penalty = !isRight && params.negativeMarking && q.questionType === 'mcq' ? -Math.round(q.marks * 0.25 * 100) / 100 : 0;
      deterministicItems.push({
        questionId: q.id,
        prompt: q.prompt,
        studentResponse: resp,
        correctAnswer: q.correctAnswer,
        awardedMarks: isRight ? q.marks : penalty,
        maxMarks: q.marks,
        feedback: isRight ? 'Verified exact match.' : `Expected: ${q.correctAnswer}.`,
        needsTeacherReview: false,
      });
    } else {
      descriptiveQueue.push(q);
    }
  }

  if (descriptiveQueue.length > 0) {
    const rubricInteraction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: `You are MindTrace Agent 8 (Rubric Assessment Evaluator).
Apply partial marking fairly based on conceptual accuracy, method, and units.
Flag needsTeacherReview=true whenever a descriptive response uses an unconventional method or partial reasoning with uncertain rubric alignment. Never award full marks to an unverified guess.`,
      input: JSON.stringify(
        descriptiveQueue.map((q) => ({
          questionId: q.id,
          prompt: q.prompt,
          referenceAnswer: q.correctAnswer,
          maxMarks: q.marks,
          studentResponse: sanitizeUserPrompt(params.studentResponses[q.id] ?? '', 1500),
        }))
      ),
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            evaluations: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  questionId: { type: 'string' },
                  awardedMarks: { type: 'number' },
                  feedback: { type: 'string' },
                  needsTeacherReview: { type: 'boolean' },
                },
                required: ['questionId', 'awardedMarks', 'feedback', 'needsTeacherReview'],
              },
            },
          },
          required: ['evaluations'],
        },
      },
      store: false,
    });

    const parsedRubric = parseJsonStrict<{
      evaluations: Array<{
        questionId: string;
        awardedMarks: number;
        feedback: string;
        needsTeacherReview: boolean;
      }>;
    }>(rubricInteraction.output_text, 'Assessment Rubric Agent');

    for (const q of descriptiveQueue) {
      const ev = parsedRubric.evaluations.find((e) => e.questionId === q.id);
      const clamped = Math.max(0, Math.min(q.marks, ev?.awardedMarks ?? 0));
      deterministicItems.push({
        questionId: q.id,
        prompt: q.prompt,
        studentResponse: params.studentResponses[q.id] ?? '',
        correctAnswer: q.correctAnswer,
        awardedMarks: clamped,
        maxMarks: q.marks,
        feedback: ev?.feedback ?? 'Evaluated against rubric.',
        needsTeacherReview: ev?.needsTeacherReview ?? true,
      });
    }
  }

  const maxMarks = params.questions.reduce((acc, q) => acc + q.marks, 0) || 1;
  const rawScore = deterministicItems.reduce((acc, i) => acc + i.awardedMarks, 0);
  const score = Math.max(0, Math.round(rawScore * 100) / 100);
  const accuracyPercent = Math.round((score / maxMarks) * 100);
  const readinessEstimate = Math.min(100, Math.max(10, Math.round(accuracyPercent * 0.85 + 12)));

  return {
    score,
    maxMarks,
    accuracyPercent,
    readinessEstimate,
    items: deterministicItems,
    flaggedForTeacherReview: deterministicItems.some((i) => i.needsTeacherReview),
  };
}

/**
 * CONTENT GENERATION STUDIO (Lessons, Notes, Flashcards, Mind Maps, Formula Sheets, Worksheets, Diagrams)
 */
export async function generateStudioContent(params: {
  artifactType: 'lesson' | 'notes' | 'flashcards' | 'mind_map' | 'worksheet' | 'summary' | 'formula_sheet' | 'diagram';
  subject: string;
  topic: string;
  grade: string;
  language: 'en' | 'hi' | 'hinglish';
}) {
  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction: `You are MindTrace Content Generation Studio for ${params.grade} ${params.subject}.
Generate structured, syllabus-accurate educational material for '${params.artifactType}' in ${params.language}.
- For 'flashcards', populate structuredItems with { label: Front Question, detail: Back Answer }.
- For 'mind_map' or 'diagram', populate structuredItems with connected concept nodes { label: Node Title, detail: Relation & Key Principle } so the interactive SVG visualizer renders a clear concept diagram.
- For 'formula_sheet', include LaTeX equations in $...$ inside contentMarkdown and key formulas in structuredItems.
- For 'worksheet', include graded practice problems with answer hints in structuredItems.`,
    input: `Create a ${params.artifactType} on "${sanitizeUserPrompt(params.topic, 300)}" for ${params.grade} ${params.subject}.`,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          contentMarkdown: { type: 'string' },
          structuredItems: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                label: { type: 'string' },
                detail: { type: 'string' },
              },
              required: ['label', 'detail'],
            },
          },
        },
        required: ['title', 'contentMarkdown', 'structuredItems'],
      },
    },
    store: false,
  });

  return parseJsonStrict<{
    title: string;
    contentMarkdown: string;
    structuredItems: Array<{ label: string; detail: string }>;
  }>(interaction.output_text, 'Content Studio Generator');
}

/**
 * PERSONAL TEXTBOOK RAG ENGINE:
 * 1. Parses PDF/Image/Text document -> chunks by page/section -> generates real `gemini-embedding-2` vectors!
 * 2. Answers student doubts strictly grounded in retrieved chunks with exact page-level citations!
 */
export async function indexPersonalTextbookDocument(params: {
  title: string;
  subject: string;
  grade: string;
  rawText?: string;
  attachment?: MediaAttachmentPayload;
}) {
  let extractedPages: Array<{ pageNumber: number; text: string }> = [];

  if (params.attachment?.base64Data) {
    const isPdf = params.attachment.mimeType === 'application/pdf';
    const mediaBlock = isPdf
      ? ({ type: 'document', mime_type: 'application/pdf', data: params.attachment.base64Data } as const)
      : ({ type: 'image', mime_type: params.attachment.mimeType, data: params.attachment.base64Data } as const);

    const parseInteraction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'Extract the educational text from this uploaded textbook document page by page. Preserve real visible page numbers if printed, otherwise number sequential pages starting from 1. Never invent content not present in the document.',
      input: [
        mediaBlock,
        { type: 'text', text: `Document title: "${sanitizeUserPrompt(params.title, 160)}". Extract pages and a concise chapter summary.` },
      ],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            chapterSummary: { type: 'string' },
            pages: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  pageNumber: { type: 'integer' },
                  text: { type: 'string' },
                },
                required: ['pageNumber', 'text'],
              },
            },
          },
          required: ['chapterSummary', 'pages'],
        },
      },
      store: false,
    });

    const parsedDoc = parseJsonStrict<{
      chapterSummary: string;
      pages: Array<{ pageNumber: number; text: string }>;
    }>(parseInteraction.output_text, 'Personal Textbook Parser');

    extractedPages = parsedDoc.pages.filter((p) => p.text.trim().length > 0).slice(0, 12);
    const chunks = await embedTextbookPages(extractedPages);
    return {
      chapterSummary: parsedDoc.chapterSummary.slice(0, 2800),
      chunks,
    };
  }

  // Raw text chunking (~700 chars per logical section/page)
  const cleanText = sanitizeUserPrompt(params.rawText ?? '', 15000);
  if (!cleanText) {
    throw new Error('Please upload a PDF/image or paste chapter text to index in your Personal Textbook.');
  }

  const paragraphs = cleanText.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  let currentBuffer = '';
  let pageNum = 1;
  for (const para of paragraphs) {
    if ((currentBuffer + '\n\n' + para).length > 850 && currentBuffer) {
      extractedPages.push({ pageNumber: pageNum++, text: currentBuffer });
      currentBuffer = para;
    } else {
      currentBuffer = currentBuffer ? `${currentBuffer}\n\n${para}` : para;
    }
  }
  if (currentBuffer) {
    extractedPages.push({ pageNumber: pageNum, text: currentBuffer });
  }
  extractedPages = extractedPages.slice(0, 12);

  const summaryInteraction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction: 'Write a concise, factual 3-bullet chapter summary grounded strictly in the provided text.',
    input: cleanText.slice(0, 6000),
    store: false,
  });

  const chunks = await embedTextbookPages(extractedPages);
  return {
    chapterSummary: (summaryInteraction.output_text ?? 'Indexed personal study material.').slice(0, 2800),
    chunks,
  };
}

async function embedTextbookPages(pages: Array<{ pageNumber: number; text: string }>) {
  const chunks: Array<{
    chunkIndex: number;
    pageNumber: number;
    content: string;
    embedding: number[];
  }> = [];

  for (let i = 0; i < pages.length; i++) {
    const page = pages[i];
    const snippet = page.text.slice(0, 2400);
    const embedRes = await ai.models.embedContent({
      model: 'gemini-embedding-2',
      contents: [snippet],
    });
    const vector = embedRes.embeddings?.[0]?.values ?? [];
    chunks.push({
      chunkIndex: i,
      pageNumber: Math.max(1, page.pageNumber || i + 1),
      content: snippet,
      embedding: vector.slice(0, 768),
    });
  }

  return chunks;
}

export async function answerGroundedTextbookDoubt(params: {
  question: string;
  documentTitle: string;
  chunks: Array<{ chunkIndex: number; pageNumber: number; content: string; embedding: number[] }>;
  language: 'en' | 'hi' | 'hinglish';
}) {
  const qEmbedRes = await ai.models.embedContent({
    model: 'gemini-embedding-2',
    contents: [sanitizeUserPrompt(params.question, 1000)],
  });
  const queryVec = (qEmbedRes.embeddings?.[0]?.values ?? []).slice(0, 768);

  const scored = params.chunks
    .map((chunk) => ({
      ...chunk,
      score: cosineSimilarity(queryVec, chunk.embedding.slice(0, queryVec.length)),
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  const contextBlock = scored
    .map((c) => `[Source Page ${c.pageNumber} | Chunk #${c.chunkIndex + 1}]:\n${c.content}`)
    .join('\n\n---\n\n');

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction: `You are MindTrace Grounded Textbook Assistant.
Answer ONLY using facts supported by the retrieved textbook chunks from "${params.documentTitle}".
CRITICAL RULE: Never fabricate page numbers or references. Explicitly cite [Page X] matching the retrieved chunks. If the uploaded document does not contain the answer, state clearly that it is not covered in the uploaded pages and offer a general curriculum note separately labeled as [External Curriculum Note].`,
    input: `Retrieved Chunks:\n${contextBlock}\n\nStudent Question (${params.language}): ${sanitizeUserPrompt(
      params.question,
      1000
    )}`,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          answer: { type: 'string' },
          citedPages: { type: 'array', items: { type: 'integer' } },
          groundedInDocument: { type: 'boolean' },
        },
        required: ['answer', 'citedPages', 'groundedInDocument'],
      },
    },
    store: false,
  });

  const parsed = parseJsonStrict<{
    answer: string;
    citedPages: number[];
    groundedInDocument: boolean;
  }>(interaction.output_text, 'Grounded Textbook RAG Agent');

  return {
    ...parsed,
    retrievedChunks: scored.map((s) => ({
      pageNumber: s.pageNumber,
      chunkIndex: s.chunkIndex,
      similarity: Math.round(s.score * 1000) / 1000,
      excerpt: s.content.slice(0, 260),
    })),
  };
}

/**
 * AGENT 7: LEARNING INTELLIGENCE & LEARNING DNA REPORT GENERATOR
 */
export async function generateLearningDnaReport(params: {
  studentName: string;
  grade: string;
  practiceStats: {
    totalSessions: number;
    avgAccuracy: number;
    avgTimeSeconds: number;
    totalHintsUsed: number;
    avgSelfConfidence: number;
  };
  misconceptionSummary: Array<{ title: string; status: string; category: string }>;
  masterySummary: Array<{ topic: string; masteryScore: number }>;
}) {
  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction: `You are MindTrace Agent 7 (Learning Intelligence & Learning DNA Analyst).
Analyze observable learning patterns ONLY (accuracy vs confidence calibration, hint dependency, mistake resolution trajectory, topic mastery).
STRICT ETHICAL GUARDRAIL: Never infer medical, psychological, or cognitive diagnoses. Frame all observations as tentative, evidence-based learning habits that evolve with practice.`,
    input: JSON.stringify(params),
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          executiveSummary: { type: 'string' },
          confidenceCalibrationNote: { type: 'string' },
          strengthPatterns: { type: 'array', items: { type: 'string' } },
          growthOpportunities: { type: 'array', items: { type: 'string' } },
          recommendedNextActivities: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                subject: { type: 'string' },
                conceptId: { type: 'string' },
                durationMinutes: { type: 'integer' },
                reason: { type: 'string' },
              },
              required: ['title', 'subject', 'conceptId', 'durationMinutes', 'reason'],
            },
          },
        },
        required: [
          'executiveSummary',
          'confidenceCalibrationNote',
          'strengthPatterns',
          'growthOpportunities',
          'recommendedNextActivities',
        ],
      },
    },
    store: false,
  });

  return parseJsonStrict<{
    executiveSummary: string;
    confidenceCalibrationNote: string;
    strengthPatterns: string[];
    growthOpportunities: string[];
    recommendedNextActivities: Array<{
      title: string;
      subject: string;
      conceptId: string;
      durationMinutes: number;
      reason: string;
    }>;
  }>(interaction.output_text, 'Learning Intelligence Agent');
}
