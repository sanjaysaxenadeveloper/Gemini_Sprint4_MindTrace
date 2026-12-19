import { useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { CheckCircle2, HelpCircle, Target, XCircle, ArrowRight } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { apiFetch, db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import { makeSafeId } from '../lib/firestoreRepo.ts';
import {
  CURRICULUM_CONCEPTS,
  computeUpdatedMastery,
  findConceptById,
} from '../shared/curriculum.ts';
import { MathText } from '../components/MathText.tsx';
import { CoachmarkBeacon } from '../components/StudentTourGuide.tsx';

type Difficulty = 'beginner' | 'easy' | 'intermediate' | 'advanced' | 'expert';
type QuestionType = 'mcq' | 'numerical' | 'short_answer' | 'conceptual';

interface GeneratedQuestion {
  id: string;
  prompt: string;
  questionType: string;
  options: string[];
  correctAnswer: string;
  hint: string;
  explanation: string;
  marks: number;
  targetsConceptId: string;
}

const DIFFICULTY_LADDER: Difficulty[] = ['beginner', 'easy', 'intermediate', 'advanced', 'expert'];

export function AdaptivePracticePage() {
  const { profile, language, misconceptions, mastery, refreshBundle, updateProfile } = useApp();
  const [searchParams] = useSearchParams();

  const initialConcept = searchParams.get('concept') || 'math_algebraic_expr';
  const initialMisconception = searchParams.get('misconception') || '';

  const matchedConcept = findConceptById(initialConcept) ?? CURRICULUM_CONCEPTS[2];

  const [subject, setSubject] = useState<'Mathematics' | 'Science'>(matchedConcept.subject);
  const [conceptId, setConceptId] = useState<string>(matchedConcept.conceptId);
  const [difficulty, setDifficulty] = useState<Difficulty>('intermediate');
  const [questionType, setQuestionType] = useState<QuestionType>('mcq');
  const [targetMisconception, setTargetMisconception] = useState(initialMisconception);
  const [selfConfidence, setSelfConfidence] = useState<number>(3);

  const [questions, setQuestions] = useState<GeneratedQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [userAnswer, setUserAnswer] = useState('');
  const [revealedHint, setRevealedHint] = useState(false);
  const [hintsUsedCount, setHintsUsedCount] = useState(0);
  const [checkedState, setCheckedState] = useState<{ correct: boolean; explanation: string } | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [sessionDone, setSessionDone] = useState(false);
  const [adaptiveNote, setAdaptiveNote] = useState('');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const startTimeRef = useRef<number>(Date.now());

  const subjectConcepts = CURRICULUM_CONCEPTS.filter((c) => c.subject === subject);

  const handleGenerateSet = async (overrideDifficulty?: Difficulty) => {
    const activeDiff = overrideDifficulty ?? difficulty;
    const conceptObj = findConceptById(conceptId) ?? subjectConcepts[0];

    setLoading(true);
    setErrorMsg(null);
    setSessionDone(false);
    setAdaptiveNote('');

    try {
      const res = await apiFetch<{ questions: GeneratedQuestion[] }>('/api/v1/practice/generate', {
        subject,
        topic: conceptObj.topic,
        conceptId: conceptObj.conceptId,
        grade: profile?.grade || 'Class 10',
        difficulty: activeDiff,
        questionType,
        count: 4,
        targetMisconception: targetMisconception || undefined,
        language,
      });

      setQuestions(res.questions);
      setCurrentIdx(0);
      setUserAnswer('');
      setRevealedHint(false);
      setHintsUsedCount(0);
      setCheckedState(null);
      setCorrectCount(0);
      startTimeRef.current = Date.now();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to generate adaptive practice questions.');
    } finally {
      setLoading(false);
    }
  };

  const handleRevealHint = () => {
    if (!revealedHint) {
      setRevealedHint(true);
      setHintsUsedCount((c) => c + 1);
    }
  };

  const handleCheckAnswer = () => {
    const q = questions[currentIdx];
    if (!q || !userAnswer.trim() || checkedState) return;

    const cleanResp = userAnswer.trim().toLowerCase();
    const cleanExpected = q.correctAnswer.trim().toLowerCase();

    const numericMatch =
      !Number.isNaN(Number(cleanResp)) &&
      !Number.isNaN(Number(cleanExpected)) &&
      Math.abs(Number(cleanResp) - Number(cleanExpected)) < 0.02;

    const substringConceptual =
      questionType !== 'mcq' &&
      cleanResp.length >= 4 &&
      (cleanExpected.includes(cleanResp) || cleanResp.includes(cleanExpected));

    const isRight = cleanResp === cleanExpected || numericMatch || substringConceptual;
    if (isRight) {
      setCorrectCount((c) => c + 1);
    }
    setCheckedState({
      correct: isRight,
      explanation: q.explanation,
    });
  };

  const handleNextOrFinish = async () => {
    if (currentIdx + 1 < questions.length) {
      setCurrentIdx((i) => i + 1);
      setUserAnswer('');
      setRevealedHint(false);
      setCheckedState(null);
      return;
    }

    // Complete session & persist evidence
    setSessionDone(true);
    if (!profile) return;

    const total = questions.length;
    const elapsedSec = Math.max(5, Math.round((Date.now() - startTimeRef.current) / 1000 / Math.max(1, total)));
    const accuracyRatio = correctCount / Math.max(1, total);
    const xpEarned = correctCount * 20 + (accuracyRatio >= 0.75 ? 25 : 10);

    // Adaptive difficulty transition
    const currDiffIdx = DIFFICULTY_LADDER.indexOf(difficulty);
    if (accuracyRatio >= 0.75 && currDiffIdx < DIFFICULTY_LADDER.length - 1) {
      const nextDiff = DIFFICULTY_LADDER[currDiffIdx + 1];
      setDifficulty(nextDiff);
      setAdaptiveNote(
        `High accuracy (${Math.round(accuracyRatio * 100)}%) verified! Difficulty automatically stepped up to '${nextDiff}' for your next round.`
      );
    } else if (accuracyRatio < 0.5 && currDiffIdx > 0) {
      const prevDiff = DIFFICULTY_LADDER[currDiffIdx - 1];
      setDifficulty(prevDiff);
      setAdaptiveNote(
        `Accuracy was ${Math.round(accuracyRatio * 100)}%. Difficulty calibrated to '${prevDiff}' with foundational scaffolding.`
      );
    } else {
      setAdaptiveNote(`Mastery evidence recorded at '${difficulty}' level.`);
    }

    const sessionId = makeSafeId('prac');
    const matchedMiscDoc = misconceptions.find(
      (m) =>
        targetMisconception &&
        m.title.toLowerCase().includes(targetMisconception.toLowerCase()) &&
        m.status !== 'resolved'
    );

    try {
      await setDoc(doc(db, 'practice_sessions', sessionId), {
        studentUid: profile.uid,
        institutionId: profile.institutionId || 'inst_mindtrace_academy',
        subject,
        topic: (findConceptById(conceptId)?.topic || subject).slice(0, 120),
        conceptId,
        difficulty,
        questionType,
        targetMisconceptionId: matchedMiscDoc?.id ?? '',
        totalQuestions: total,
        correctCount,
        hintsUsed: hintsUsedCount,
        avgTimeSeconds: elapsedSec,
        selfConfidence,
        xpEarned,
        status: 'completed',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `practice_sessions/${sessionId}`);
    }

    // Update Concept Mastery
    const conceptMeta = findConceptById(conceptId) ?? subjectConcepts[0];
    const existingMastery = mastery.find((m) => m.conceptId === conceptMeta.conceptId);
    const diffWeights: Record<Difficulty, number> = {
      beginner: 0.85,
      easy: 0.92,
      intermediate: 1.0,
      advanced: 1.12,
      expert: 1.22,
    };
    const nextMastery = computeUpdatedMastery({
      previousScore: existingMastery?.masteryScore ?? 45,
      evidenceCount: existingMastery?.evidenceCount ?? 0,
      accuracyRatio,
      difficultyWeight: diffWeights[difficulty],
      hintsUsed: hintsUsedCount,
    });

    const masteryDocId = existingMastery?.id ?? `${profile.uid}_${conceptMeta.conceptId}`;
    if (existingMastery) {
      await updateDoc(doc(db, 'concept_mastery', masteryDocId), {
        masteryScore: nextMastery.masteryScore,
        evidenceCount: existingMastery.evidenceCount + 1,
        status: nextMastery.status,
        revisionRecommended: nextMastery.revisionRecommended,
        lastPracticedLabel: 'Just now',
        updatedAt: serverTimestamp(),
      }).catch((e) => handleFirestoreError(e, OperationType.UPDATE, `concept_mastery/${masteryDocId}`));
    } else {
      await setDoc(doc(db, 'concept_mastery', masteryDocId), {
        studentUid: profile.uid,
        institutionId: profile.institutionId || 'inst_mindtrace_academy',
        conceptId: conceptMeta.conceptId,
        subject,
        topic: conceptMeta.topic,
        subtopic: conceptMeta.subtopic,
        masteryScore: nextMastery.masteryScore,
        evidenceCount: 1,
        status: nextMastery.status,
        revisionRecommended: nextMastery.revisionRecommended,
        lastPracticedLabel: 'Just now',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((e) => handleFirestoreError(e, OperationType.CREATE, `concept_mastery/${masteryDocId}`));
    }

    // Verify misconception resolution if student achieved >= 75% on targeted remedy!
    if (matchedMiscDoc && accuracyRatio >= 0.75) {
      await updateDoc(doc(db, 'misconceptions', matchedMiscDoc.id), {
        status: 'resolved',
        verificationPassed: true,
        interventionSummary: `Verified resolved via ${correctCount}/${total} adaptive practice accuracy.`,
        updatedAt: serverTimestamp(),
      }).catch((e) => handleFirestoreError(e, OperationType.UPDATE, `misconceptions/${matchedMiscDoc.id}`));
    }

    await updateProfile({ xp: (profile.xp ?? 0) + xpEarned });
    await refreshBundle();
  };

  const activeQuestion = questions[currentIdx];

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Adaptive Practice & Misconception Verification Engine
          </h1>
          <CoachmarkBeacon
            id="practice-verify-tip"
            number={1}
            align="left"
            title="How Misconceptions Become Verified Resolved"
            explanation="Select a target concept (or click 'Practice Targeted Remedy' from your Dashboard), rate your self-confidence honestly, and complete the 4-question set."
            tip="Achieving ≥75% accuracy with minimal hints automatically updates your Concept Mastery and marks targeted misconceptions as Resolved."
          />
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Generates non-repetitive, validated questions calibrated to your concept mastery and detected misconceptions.
        </p>
      </div>

      {/* Configuration Deck */}
      <div
        data-tour="tour-practice-deck"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Subject</label>
            <select
              value={subject}
              onChange={(e) => {
                const nextSubj = e.target.value as 'Mathematics' | 'Science';
                setSubject(nextSubj);
                const first = CURRICULUM_CONCEPTS.find((c) => c.subject === nextSubj);
                if (first) setConceptId(first.conceptId);
              }}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
            >
              <option value="Mathematics">Mathematics</option>
              <option value="Science">Science</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Target Concept
            </label>
            <select
              value={conceptId}
              onChange={(e) => setConceptId(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
            >
              {subjectConcepts.map((c) => (
                <option key={c.conceptId} value={c.conceptId}>
                  {c.topic} — {c.subtopic}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Difficulty Tier
            </label>
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as Difficulty)}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
            >
              {DIFFICULTY_LADDER.map((d) => (
                <option key={d} value={d}>
                  {d.charAt(0).toUpperCase() + d.slice(1)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Question Format
            </label>
            <select
              value={questionType}
              onChange={(e) => setQuestionType(e.target.value as QuestionType)}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
            >
              <option value="mcq">Multiple Choice (MCQ)</option>
              <option value="numerical">Numerical Value</option>
              <option value="short_answer">Short Reasoning</option>
              <option value="conceptual">Conceptual Application</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
          <div className="sm:col-span-6">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Target Misconception Remedy (Optional)
            </label>
            <input
              type="text"
              value={targetMisconception}
              onChange={(e) => setTargetMisconception(e.target.value)}
              placeholder="e.g., Freshman's Dream Binomial Expansion"
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
            />
          </div>

          <div className="sm:col-span-3">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Pre-Practice Confidence: <span className="font-mono">{selfConfidence}/5</span>
            </label>
            <input
              type="range"
              min={1}
              max={5}
              value={selfConfidence}
              onChange={(e) => setSelfConfidence(Number(e.target.value))}
              className="w-full accent-indigo-600"
            />
          </div>

          <div className="sm:col-span-3">
            <button
              type="button"
              disabled={loading}
              onClick={() => void handleGenerateSet()}
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg transition-colors"
            >
              {loading ? 'Generating Set...' : 'Generate Adaptive Set'}
            </button>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg">
          {errorMsg}
        </div>
      )}

      {/* Active Question Stage */}
      {activeQuestion && !sessionDone && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono tabular-nums">
              Question {currentIdx + 1} of {questions.length} · Difficulty: {difficulty}
            </span>
            <span className="font-mono tabular-nums">
              Score so far: {correctCount} / {currentIdx + (checkedState ? 1 : 0)}
            </span>
          </div>

          <div className="text-base font-medium text-slate-900 dark:text-white leading-relaxed">
            <MathText text={activeQuestion.prompt} />
          </div>

          {activeQuestion.options && activeQuestion.options.length > 0 && questionType === 'mcq' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {activeQuestion.options.map((opt, idx) => (
                <button
                  key={idx}
                  type="button"
                  disabled={Boolean(checkedState)}
                  onClick={() => setUserAnswer(opt)}
                  className={`p-3.5 text-left text-sm rounded-lg border transition-colors ${
                    userAnswer === opt
                      ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-900 dark:text-indigo-200 font-medium'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <MathText text={opt} />
                </button>
              ))}
            </div>
          ) : (
            <input
              type="text"
              disabled={Boolean(checkedState)}
              value={userAnswer}
              onChange={(e) => setUserAnswer(e.target.value)}
              placeholder="Enter your numerical or conceptual answer..."
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
            />
          )}

          {revealedHint && (
            <div className="p-3.5 text-xs bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-900 rounded-lg text-slate-800 dark:text-slate-200">
              <span className="font-semibold text-amber-800 dark:text-amber-300">Guided Hint: </span>
              <MathText text={activeQuestion.hint} />
            </div>
          )}

          {checkedState && (
            <div
              className={`p-4 rounded-lg border text-sm ${
                checkedState.correct
                  ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-900'
                  : 'bg-red-50/70 dark:bg-red-950/25 border-red-200 dark:border-red-900'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold mb-1">
                {checkedState.correct ? (
                  <span className="text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" /> Correct Reasoning!
                  </span>
                ) : (
                  <span className="text-red-700 dark:text-red-400 flex items-center gap-1.5">
                    <XCircle className="w-4 h-4" /> Expected: <MathText text={activeQuestion.correctAnswer} />
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                <MathText text={checkedState.explanation} />
              </p>
            </div>
          )}

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={handleRevealHint}
              disabled={revealedHint || Boolean(checkedState)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              Request Progressive Hint
            </button>

            {!checkedState ? (
              <button
                type="button"
                disabled={!userAnswer.trim()}
                onClick={handleCheckAnswer}
                className="px-5 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded-lg"
              >
                Verify Answer
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleNextOrFinish()}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg"
              >
                {currentIdx + 1 < questions.length ? 'Next Question' : 'Complete & Update Mastery'}
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Session Summary Card */}
      {sessionDone && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
            <Target className="w-5 h-5" />
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Practice Evidence Persisted — {correctCount} / {questions.length} Correct
            </h2>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300">{adaptiveNote}</p>
          <button
            type="button"
            onClick={() => void handleGenerateSet(difficulty)}
            className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg"
          >
            Continue Next Adaptive Round ({difficulty})
          </button>
        </div>
      )}
    </div>
  );
}
