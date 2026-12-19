import { useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { Clock, Plus, Award, AlertCircle } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { apiFetch, db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import { makeSafeId, type AssessmentDoc } from '../lib/firestoreRepo.ts';
import { CURRICULUM_CONCEPTS } from '../shared/curriculum.ts';
import { MathText } from '../components/MathText.tsx';

export function AssessmentEnginePage() {
  const { profile, language, assessmentAttempts, refreshBundle, updateProfile } = useApp();

  const [assessments, setAssessments] = useState<AssessmentDoc[]>([]);
  const [activeExam, setActiveExam] = useState<AssessmentDoc | null>(null);
  const [responses, setResponses] = useState<Record<string, string>>({});
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [examStartedAt, setExamStartedAt] = useState<number>(0);

  const [creating, setCreating] = useState(false);
  const [newTitle, setNewTitle] = useState('Class 10 Board Readiness Mock Test');
  const [newSubject, setNewSubject] = useState<'Mathematics' | 'Science'>('Mathematics');
  const [newDuration, setNewDuration] = useState(15);
  const [newNegative, setNewNegative] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [latestEvaluation, setLatestEvaluation] = useState<{
    score: number;
    maxMarks: number;
    accuracyPercent: number;
    readinessEstimate: number;
    flaggedForTeacherReview: boolean;
    items: Array<{
      questionId: string;
      prompt: string;
      studentResponse: string;
      correctAnswer: string;
      awardedMarks: number;
      maxMarks: number;
      feedback: string;
      needsTeacherReview: boolean;
    }>;
  } | null>(null);

  useEffect(() => {
    const loadExams = async () => {
      try {
        const snap = await getDocs(
          query(collection(db, 'assessments'), where('visibility', '==', 'public'), limit(20))
        );
        setAssessments(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<AssessmentDoc, 'id'>),
          }))
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'assessments');
      }
    };
    void loadExams();
  }, []);

  // Countdown timer for active timed examination
  useEffect(() => {
    if (!activeExam || secondsLeft <= 0) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [activeExam, secondsLeft]);

  const handleCreateAiExam = async () => {
    if (!profile || !newTitle.trim()) return;
    setCreating(true);
    setErrorMsg(null);
    try {
      const concept = CURRICULUM_CONCEPTS.find((c) => c.subject === newSubject) ?? CURRICULUM_CONCEPTS[0];
      const [mcqRes, descRes] = await Promise.all([
        apiFetch<{ questions: AssessmentDoc['questions'] }>('/api/v1/practice/generate', {
          subject: newSubject,
          topic: concept.topic,
          conceptId: concept.conceptId,
          grade: profile.grade || 'Class 10',
          difficulty: 'intermediate',
          questionType: 'mcq',
          count: 3,
          language,
        }),
        apiFetch<{ questions: AssessmentDoc['questions'] }>('/api/v1/practice/generate', {
          subject: newSubject,
          topic: concept.topic,
          conceptId: concept.conceptId,
          grade: profile.grade || 'Class 10',
          difficulty: 'advanced',
          questionType: 'short_answer',
          count: 2,
          language,
        }),
      ]);

      const combined = [...mcqRes.questions, ...descRes.questions];
      const maxMarks = combined.reduce((s, q) => s + (q.marks || 4), 0);
      const examId = makeSafeId('exam');
      const examPayload: Omit<AssessmentDoc, 'id'> = {
        creatorUid: profile.uid,
        institutionId: profile.institutionId || 'inst_mindtrace_academy',
        title: newTitle.trim().slice(0, 160),
        subject: newSubject,
        grade: profile.grade || 'Class 10',
        durationMinutes: Math.max(5, Math.min(180, Number(newDuration) || 15)),
        maxMarks,
        questionCount: combined.length,
        negativeMarking: newNegative,
        passingPercent: 60,
        questions: combined,
        visibility: 'public',
      };

      await setDoc(doc(db, 'assessments', examId), {
        ...examPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((e) => handleFirestoreError(e, OperationType.CREATE, `assessments/${examId}`));

      const createdExam: AssessmentDoc = { id: examId, ...examPayload };
      setAssessments((prev) => [createdExam, ...prev]);
      startExamination(createdExam);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to build AI examination.');
    } finally {
      setCreating(false);
    }
  };

  const startExamination = (exam: AssessmentDoc) => {
    setActiveExam(exam);
    setResponses({});
    setLatestEvaluation(null);
    setSecondsLeft(exam.durationMinutes * 60);
    setExamStartedAt(Date.now());
  };

  const handleSubmitExamination = async () => {
    if (!activeExam || !profile || submitting) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const evalRes = await apiFetch<NonNullable<typeof latestEvaluation>>('/api/v1/assessments/evaluate', {
        title: activeExam.title,
        subject: activeExam.subject,
        negativeMarking: activeExam.negativeMarking,
        questions: activeExam.questions.map((q) => ({
          id: q.id,
          prompt: q.prompt,
          questionType: q.questionType,
          correctAnswer: q.correctAnswer,
          marks: q.marks || 4,
        })),
        studentResponses: responses,
      });

      const attemptId = makeSafeId('att');
      const timeTaken = Math.max(10, Math.round((Date.now() - examStartedAt) / 1000));

      await setDoc(doc(db, 'assessment_attempts', attemptId), {
        assessmentId: activeExam.id,
        studentUid: profile.uid,
        studentName: profile.displayName.slice(0, 100),
        institutionId: profile.institutionId || 'inst_mindtrace_academy',
        subject: activeExam.subject,
        title: activeExam.title,
        score: evalRes.score,
        maxMarks: evalRes.maxMarks,
        accuracyPercent: evalRes.accuracyPercent,
        timeTakenSeconds: timeTaken,
        readinessEstimate: evalRes.readinessEstimate,
        answersSummary: evalRes.items.slice(0, 25),
        teacherReviewed: !evalRes.flaggedForTeacherReview,
        teacherComment: evalRes.flaggedForTeacherReview
          ? 'Flagged for educator partial-mark rubric review'
          : 'Verified against rubric',
        status: evalRes.flaggedForTeacherReview ? 'submitted' : 'graded',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((e) => handleFirestoreError(e, OperationType.CREATE, `assessment_attempts/${attemptId}`));

      setLatestEvaluation(evalRes);
      setActiveExam(null);
      await updateProfile({ xp: (profile.xp ?? 0) + 45 });
      await refreshBundle();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to evaluate examination.');
    } finally {
      setSubmitting(false);
    }
  };

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
          Online Assessment & Rubric Examination Engine
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Timed MCQ, numerical, and descriptive tests with partial-mark rubric evaluation, negative-marking options, and exam readiness estimation.
        </p>
      </div>

      {errorMsg && (
        <div className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg">{errorMsg}</div>
      )}

      {/* Active Timed Exam Runner */}
      {activeExam ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">{activeExam.title}</h2>
              <p className="text-xs text-slate-500">
                {activeExam.subject} · Max Marks: {activeExam.maxMarks} · Negative Marking:{' '}
                {activeExam.negativeMarking ? 'Yes (-25% MCQ)' : 'No'}
              </p>
            </div>
            <div className="flex items-center gap-2 font-mono tabular-nums text-base font-bold text-indigo-600 dark:text-indigo-400">
              <Clock className="w-4 h-4" />
              {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
            </div>
          </div>

          <div className="space-y-6">
            {activeExam.questions.map((q, idx) => (
              <div key={q.id} className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl space-y-3">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Question {idx + 1} ({q.questionType})</span>
                  <span className="font-mono">{q.marks || 4} marks</span>
                </div>
                <p className="text-sm font-medium text-slate-900 dark:text-white">
                  <MathText text={q.prompt} />
                </p>

                {q.questionType === 'mcq' && q.options?.length > 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {q.options.map((opt, oi) => (
                      <button
                        key={oi}
                        type="button"
                        onClick={() => setResponses((prev) => ({ ...prev, [q.id]: opt }))}
                        className={`p-2.5 text-left text-xs rounded-lg border ${
                          responses[q.id] === opt
                            ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/50 font-semibold'
                            : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900'
                        }`}
                      >
                        <MathText text={opt} />
                      </button>
                    ))}
                  </div>
                ) : (
                  <textarea
                    rows={q.questionType === 'numerical' ? 1 : 3}
                    value={responses[q.id] ?? ''}
                    onChange={(e) => setResponses((prev) => ({ ...prev, [q.id]: e.target.value }))}
                    placeholder={
                      q.questionType === 'numerical'
                        ? 'Enter exact numerical answer...'
                        : 'Write your step-by-step descriptive answer for partial-mark rubric grading...'
                    }
                    className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                )}
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => setActiveExam(null)}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:underline"
            >
              Cancel Attempt
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleSubmitExamination()}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg"
            >
              {submitting ? 'Grading with Rubric Agent...' : 'Submit Examination'}
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Result Dashboard if just completed */}
          {latestEvaluation && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <Award className="w-5 h-5 text-indigo-600" />
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                    Examination Result: {latestEvaluation.score} / {latestEvaluation.maxMarks} Marks ({latestEvaluation.accuracyPercent}%)
                  </h2>
                </div>
                <span className="text-xs font-mono tabular-nums text-teal-700 dark:text-teal-400">
                  Estimated Board Readiness: {latestEvaluation.readinessEstimate}%
                </span>
              </div>

              {latestEvaluation.flaggedForTeacherReview && (
                <p className="text-xs text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5" />
                  Descriptive response(s) queued in Teacher Portal for human educator verification & override.
                </p>
              )}

              <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                {latestEvaluation.items.map((item, i) => (
                  <div key={i} className="p-3.5 text-xs space-y-1">
                    <div className="flex items-center justify-between font-semibold">
                      <span>Q{i + 1}: <MathText text={item.prompt} /></span>
                      <span className="font-mono tabular-nums">{item.awardedMarks} / {item.maxMarks}</span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">
                      Your answer: {item.studentResponse || '(Unattempted)'} · Feedback: {item.feedback}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Custom AI Mock Exam Builder */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Generate Custom Timed Mock Examination (MCQ + Descriptive Rubric)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-4">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Exam Title</label>
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Subject</label>
                <select
                  value={newSubject}
                  onChange={(e) => setNewSubject(e.target.value as 'Mathematics' | 'Science')}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                >
                  <option value="Mathematics">Mathematics</option>
                  <option value="Science">Science</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Duration (min)</label>
                <input
                  type="number"
                  min={5}
                  max={180}
                  value={newDuration}
                  onChange={(e) => setNewDuration(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="sm:col-span-3">
                <button
                  type="button"
                  disabled={creating}
                  onClick={() => void handleCreateAiExam()}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-4 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg"
                >
                  <Plus className="w-4 h-4" />
                  {creating ? 'Building Paper...' : 'Build & Start Exam'}
                </button>
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={newNegative}
                onChange={(e) => setNewNegative(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600"
              />
              Enable competitive negative marking (-25% on wrong MCQs)
            </label>
          </div>

          {/* Available Assessments & Past Attempt History */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-3">
                Available Examinations ({assessments.length})
              </h2>
              {assessments.length === 0 ? (
                <p className="text-sm text-slate-500 py-6">
                  Generate a custom mock examination above or load the demonstration dataset on the Dashboard.
                </p>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {assessments.map((ex) => (
                    <div key={ex.id} className="py-3 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">{ex.title}</p>
                        <p className="text-xs text-slate-500">
                          {ex.subject} · {ex.grade} · {ex.durationMinutes} min · {ex.maxMarks} marks
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => startExamination(ex)}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shrink-0"
                      >
                        Take Test
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-3">
                Your Examination History ({assessmentAttempts.length})
              </h2>
              {assessmentAttempts.length === 0 ? (
                <p className="text-sm text-slate-500 py-6">
                  Completed examination scores and readiness estimates persist here.
                </p>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {assessmentAttempts.map((att) => (
                    <div key={att.id} className="py-3 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">{att.title}</p>
                        <p className="text-xs text-slate-500">
                          {att.subject} · Status: {att.status} · Readiness {att.readinessEstimate}%
                          {att.teacherComment ? ` · ${att.teacherComment}` : ''}
                        </p>
                      </div>
                      <span className="text-sm font-bold font-mono tabular-nums text-indigo-600 dark:text-indigo-400 shrink-0">
                        {att.score}/{att.maxMarks}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
