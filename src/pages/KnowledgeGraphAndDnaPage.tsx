import { useState } from 'react';
import { Link } from 'react-router-dom';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { CheckCircle2, Dna, GitBranch, Plus, Sparkles } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { apiFetch, db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import { makeSafeId } from '../lib/firestoreRepo.ts';
import {
  CURRICULUM_CONCEPTS,
  findWeakPrerequisiteFoundations,
  getPrerequisiteChain,
  type ConceptNode,
} from '../shared/curriculum.ts';
import { MathText } from '../components/MathText.tsx';
import { CoachmarkBeacon } from '../components/StudentTourGuide.tsx';

interface DnaReportResponse {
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
}

export function KnowledgeGraphAndDnaPage({
  mode,
}: {
  mode: 'graph' | 'dna' | 'planner';
}) {
  const {
    profile,
    mastery,
    misconceptions,
    practiceSessions,
    studyPlans,
    refreshBundle,
  } = useApp();

  const [graphSubject, setGraphSubject] = useState<'Mathematics' | 'Science'>('Mathematics');
  const [selectedConceptId, setSelectedConceptId] = useState<string>('math_algebraic_expr');

  // Learning DNA state
  const [dnaReport, setDnaReport] = useState<DnaReportResponse | null>(null);
  const [loadingDna, setLoadingDna] = useState(false);
  const [dnaError, setDnaError] = useState<string | null>(null);

  // Study Planner state
  const [planTitle, setPlanTitle] = useState('');
  const [planHorizon, setPlanHorizon] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [planConceptId, setPlanConceptId] = useState('math_algebraic_expr');
  const [planMinutes, setPlanMinutes] = useState(30);
  const [addingPlan, setAddingPlan] = useState(false);

  const masteryMap: Record<string, number> = {};
  mastery.forEach((m) => {
    masteryMap[m.conceptId] = m.masteryScore;
  });

  // =========================================================
  // VIEW 1: INTERACTIVE STUDENT KNOWLEDGE GRAPH
  // =========================================================
  if (mode === 'graph') {
    const filteredNodes = CURRICULUM_CONCEPTS.filter((c) => c.subject === graphSubject);
    const activeNode: ConceptNode =
      CURRICULUM_CONCEPTS.find((c) => c.conceptId === selectedConceptId) ?? filteredNodes[0];
    const activeMastery = mastery.find((m) => m.conceptId === activeNode.conceptId);
    const prereqChain = getPrerequisiteChain(activeNode.conceptId);
    const weakPrereqs = findWeakPrerequisiteFoundations(activeNode.conceptId, masteryMap, 65);

    const addConceptToRoadmap = async (node: ConceptNode) => {
      if (!profile) return;
      const planId = makeSafeId('plan');
      try {
        await setDoc(doc(db, 'study_plans', planId), {
          studentUid: profile.uid,
          title: `Master ${node.topic}: ${node.subtopic}`.slice(0, 160),
          horizon: 'daily',
          subject: node.subject,
          conceptId: node.conceptId,
          objective: node.description.slice(0, 500),
          prerequisiteConceptId: node.prerequisites[0] ?? '',
          durationMinutes: 30,
          difficulty: 'intermediate',
          activityType: 'practice',
          dueDateLabel: 'Today',
          status: 'pending',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await refreshBundle();
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `study_plans/${planId}`);
      }
    };

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              Interactive Prerequisite Knowledge Graph
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Click any concept node to inspect upstream prerequisite dependencies, stored mastery evidence, and missing foundations.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg self-start">
            {(['Mathematics', 'Science'] as const).map((subj) => (
              <button
                key={subj}
                type="button"
                onClick={() => {
                  setGraphSubject(subj);
                  const first = CURRICULUM_CONCEPTS.find((c) => c.subject === subj);
                  if (first) setSelectedConceptId(first.conceptId);
                }}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                  graphSubject === subj
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {subj}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Interactive Visual Graph Canvas */}
          <div
            data-tour="tour-knowledge-graph"
            className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5"
          >
            <div className="text-xs text-slate-500 dark:text-slate-400 mb-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-4">
                <span>● ≥70% Proficient/Mastered</span>
                <span>▲ 45–69% Learning</span>
                <span>◆ &lt;45% Foundation Needed / Unassessed</span>
              </div>
              <CoachmarkBeacon
                id="graph-prereqs"
                number={1}
                align="right"
                title="Tracing Upstream Foundations"
                explanation="Dashed lines connect earlier chapters to advanced topics. Click any chapter to inspect its required prerequisites on the right panel."
                tip="If an advanced topic feels difficult, practice any prerequisite below 65% first."
              />
            </div>

            <div className="space-y-3">
              {filteredNodes.map((node, index) => {
                const score = masteryMap[node.conceptId] ?? 0;
                const isSelected = node.conceptId === activeNode.conceptId;
                const stateLabel =
                  score >= 70 ? '● Proficient' : score >= 45 ? '▲ Learning' : score > 0 ? '◆ Needs Foundation' : '○ Unassessed';

                return (
                  <div key={node.conceptId} className="relative">
                    {index > 0 && (
                      <div className="h-3 ml-8 border-l-2 border-dashed border-slate-300 dark:border-slate-700" />
                    )}
                    <button
                      type="button"
                      onClick={() => setSelectedConceptId(node.conceptId)}
                      className={`w-full text-left p-4 rounded-xl border transition-colors flex items-center justify-between gap-4 ${
                        isSelected
                          ? 'border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/40'
                          : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {node.gradeRange} · {node.topic}
                        </p>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                          {node.subtopic}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-white">
                          {score}%
                        </p>
                        <p
                          className={`text-xs font-medium ${
                            score >= 70
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : score >= 45
                              ? 'text-indigo-600 dark:text-indigo-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {stateLabel}
                        </p>
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Concept Inspector Panel */}
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div>
              <p className="text-xs text-indigo-600 dark:text-indigo-400 font-medium">
                {activeNode.subject} · {activeNode.gradeRange}
              </p>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                {activeNode.subtopic}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-2">
                {activeNode.description}
              </p>
            </div>

            {activeNode.sampleFormula && (
              <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-sm">
                <span className="text-xs text-slate-500 block mb-1">Canonical Relation:</span>
                <MathText text={`$$${activeNode.sampleFormula}$$`} />
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg">
                <p className="text-xs text-slate-500">Estimated Mastery</p>
                <p className="text-xl font-bold font-mono tabular-nums mt-0.5">
                  {activeMastery?.masteryScore ?? 0}%
                </p>
              </div>
              <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg">
                <p className="text-xs text-slate-500">Assessment Evidence</p>
                <p className="text-xl font-bold font-mono tabular-nums mt-0.5">
                  {activeMastery?.evidenceCount ?? 0} records
                </p>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2 flex items-center gap-1.5">
                <GitBranch className="w-3.5 h-3.5" />
                Upstream Prerequisite Chain ({prereqChain.length})
              </h3>
              {prereqChain.length === 0 ? (
                <p className="text-xs text-slate-500">Root foundational concept (no upstream prerequisites).</p>
              ) : (
                <div className="space-y-1.5">
                  {prereqChain.map((p) => (
                    <div
                      key={p.conceptId}
                      className="flex items-center justify-between text-xs p-2 bg-slate-50 dark:bg-slate-950 rounded border border-slate-200 dark:border-slate-800"
                    >
                      <span>{p.topic}: {p.subtopic}</span>
                      <span className="font-mono tabular-nums font-semibold">
                        {masteryMap[p.conceptId] ?? 0}%
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {weakPrereqs.length > 0 && (
              <div className="p-3 text-xs bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-900 rounded-lg text-amber-900 dark:text-amber-200">
                Missing foundation alert: Strengthen{' '}
                <strong>{weakPrereqs.map((w) => w.subtopic).join(', ')}</strong> (&lt;65%) for faster progress here.
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-2">
              <Link
                to={`/app/practice?concept=${encodeURIComponent(activeNode.conceptId)}`}
                className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg"
              >
                Practice This Concept
              </Link>
              <button
                type="button"
                onClick={() => void addConceptToRoadmap(activeNode)}
                className="px-4 py-2 text-xs font-medium border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
              >
                + Add to Study Planner
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================
  // VIEW 2: LEARNING DNA (Observable Behavioral Profile)
  // =========================================================
  if (mode === 'dna') {
    const totalSess = practiceSessions.length;
    const avgAccuracy =
      totalSess > 0
        ? Math.round(
            (practiceSessions.reduce((s, p) => s + p.correctCount / Math.max(1, p.totalQuestions), 0) /
              totalSess) *
              100
          )
        : 0;
    const avgTime =
      totalSess > 0
        ? Math.round(practiceSessions.reduce((s, p) => s + p.avgTimeSeconds, 0) / totalSess)
        : 0;
    const totalHints = practiceSessions.reduce((s, p) => s + p.hintsUsed, 0);
    const avgConf =
      totalSess > 0
        ? Math.round((practiceSessions.reduce((s, p) => s + p.selfConfidence, 0) / totalSess) * 10) / 10
        : 3.0;

    const handleSynthesizeDna = async () => {
      if (!profile) return;
      setLoadingDna(true);
      setDnaError(null);
      try {
        const res = await apiFetch<DnaReportResponse>('/api/v1/analytics/learning-dna', {
          studentName: profile.displayName,
          grade: profile.grade,
          practiceStats: {
            totalSessions: totalSess,
            avgAccuracy,
            avgTimeSeconds: avgTime,
            totalHintsUsed: totalHints,
            avgSelfConfidence: avgConf,
          },
          misconceptionSummary: misconceptions.slice(0, 15).map((m) => ({
            title: m.title,
            status: m.status,
            category: m.category,
          })),
          masterySummary: mastery.slice(0, 15).map((m) => ({
            topic: m.subtopic,
            masteryScore: m.masteryScore,
          })),
        });
        setDnaReport(res);
      } catch (err) {
        setDnaError(err instanceof Error ? err.message : 'Failed to generate Learning DNA synthesis.');
      } finally {
        setLoadingDna(false);
      }
    };

    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              Learning DNA — Observable Problem-Solving Profile
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              Evidence-based behavioral patterns across accuracy, confidence calibration, hint dependency, and misconception recovery.
            </p>
          </div>
          <button
            type="button"
            disabled={loadingDna}
            onClick={() => void handleSynthesizeDna()}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg shrink-0"
          >
            <Dna className="w-4 h-4" />
            {loadingDna ? 'Synthesizing Evidence...' : 'Generate AI Learning DNA Report'}
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <p className="text-xs text-slate-500">Observed Practice Accuracy</p>
            <p className="text-2xl font-bold font-mono tabular-nums mt-1">{avgAccuracy}%</p>
            <p className="text-xs text-slate-500 mt-1 font-mono">{totalSess} completed sessions</p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <p className="text-xs text-slate-500">Self-Confidence Calibration</p>
            <p className="text-2xl font-bold font-mono tabular-nums mt-1">{avgConf} / 5.0</p>
            <p className="text-xs text-slate-500 mt-1">Pre-attempt confidence vs correctness</p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <p className="text-xs text-slate-500">Guided Hint Usage</p>
            <p className="text-2xl font-bold font-mono tabular-nums mt-1">{totalHints}</p>
            <p className="text-xs text-slate-500 mt-1">Total progressive hints requested</p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <p className="text-xs text-slate-500">Avg Problem Pace</p>
            <p className="text-2xl font-bold font-mono tabular-nums mt-1">{avgTime}s</p>
            <p className="text-xs text-slate-500 mt-1">Per adaptive practice question</p>
          </div>
        </div>

        {dnaError && (
          <div className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg">{dnaError}</div>
        )}

        {dnaReport ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
            <div>
              <p className="text-xs text-slate-500 mb-1">
                Tentative Evidence-Based Observation (Non-Diagnostic Academic Summary)
              </p>
              <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                {dnaReport.executiveSummary}
              </p>
              <p className="text-xs text-indigo-600 dark:text-indigo-400 mt-2">
                Calibration Note: {dnaReport.confidenceCalibrationNote}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-3 border-t border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-semibold text-emerald-700 dark:text-emerald-400 mb-2">
                  Observed Learning Strengths
                </h3>
                <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
                  {dnaReport.strengthPatterns.map((s, i) => (
                    <li key={i}>· {s}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h3 className="text-sm font-semibold text-amber-700 dark:text-amber-400 mb-2">
                  Actionable Growth Areas
                </h3>
                <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
                  {dnaReport.growthOpportunities.map((g, i) => (
                    <li key={i}>· {g}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
                Recommended Next Learning Activities
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {dnaReport.recommendedNextActivities.map((act, i) => (
                  <div
                    key={i}
                    className="p-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg flex flex-col justify-between"
                  >
                    <div>
                      <p className="text-xs text-slate-500">
                        {act.subject} · {act.durationMinutes} min
                      </p>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">{act.title}</p>
                      <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{act.reason}</p>
                    </div>
                    <Link
                      to={`/app/practice?concept=${encodeURIComponent(act.conceptId)}`}
                      className="mt-3 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      Launch Activity →
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center">
            <Sparkles className="w-6 h-6 text-indigo-600 mx-auto mb-2" />
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Click <strong>Generate AI Learning DNA Report</strong> above to synthesize your persisted solution steps, confidence vs correctness calibration, and misconception recovery trends.
            </p>
          </div>
        )}
      </div>
    );
  }

  // =========================================================
  // VIEW 3: PERSONALIZED LEARNING PATH & STUDY PLANNER
  // =========================================================
  const handleAddStudyPlan = async () => {
    if (!profile || !planTitle.trim()) return;
    setAddingPlan(true);
    const conceptObj = CURRICULUM_CONCEPTS.find((c) => c.conceptId === planConceptId) ?? CURRICULUM_CONCEPTS[0];
    const id = makeSafeId('plan');
    try {
      await setDoc(doc(db, 'study_plans', id), {
        studentUid: profile.uid,
        title: planTitle.trim().slice(0, 160),
        horizon: planHorizon,
        subject: conceptObj.subject,
        conceptId: conceptObj.conceptId,
        objective: conceptObj.description.slice(0, 500),
        prerequisiteConceptId: conceptObj.prerequisites[0] ?? '',
        durationMinutes: Math.max(5, Math.min(300, Number(planMinutes) || 30)),
        difficulty: 'intermediate',
        activityType: 'practice',
        dueDateLabel: planHorizon === 'daily' ? 'Today' : planHorizon === 'weekly' ? 'This Week' : 'This Month',
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setPlanTitle('');
      await refreshBundle();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `study_plans/${id}`);
    } finally {
      setAddingPlan(false);
    }
  };

  const togglePlanStatus = async (planId: string, current: 'pending' | 'in_progress' | 'completed') => {
    const next = current === 'pending' ? 'in_progress' : current === 'in_progress' ? 'completed' : 'pending';
    try {
      await updateDoc(doc(db, 'study_plans', planId), {
        status: next,
        updatedAt: serverTimestamp(),
      });
      await refreshBundle();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `study_plans/${planId}`);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
          Personalized Learning Path & Study Planner
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Organize daily, weekly, and monthly milestones grounded in your prerequisite gaps and upcoming exams.
        </p>
      </div>

      {/* Add Milestone Form */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
        <div className="sm:col-span-4">
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Learning Milestone Title
          </label>
          <input
            type="text"
            value={planTitle}
            onChange={(e) => setPlanTitle(e.target.value)}
            placeholder="e.g., Revise Ohm's Law Parallel Circuits"
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
          />
        </div>
        <div className="sm:col-span-3">
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Concept</label>
          <select
            value={planConceptId}
            onChange={(e) => setPlanConceptId(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
          >
            {CURRICULUM_CONCEPTS.map((c) => (
              <option key={c.conceptId} value={c.conceptId}>
                {c.topic} — {c.subtopic}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Horizon</label>
          <select
            value={planHorizon}
            onChange={(e) => setPlanHorizon(e.target.value as 'daily' | 'weekly' | 'monthly')}
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
          >
            <option value="daily">Daily Plan</option>
            <option value="weekly">Weekly Goal</option>
            <option value="monthly">Monthly Milestone</option>
          </select>
        </div>
        <div className="sm:col-span-1">
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Min</label>
          <input
            type="number"
            min={5}
            max={300}
            value={planMinutes}
            onChange={(e) => setPlanMinutes(Number(e.target.value))}
            className="w-full px-2.5 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
          />
        </div>
        <div className="sm:col-span-2">
          <button
            type="button"
            disabled={addingPlan || !planTitle.trim()}
            onClick={() => void handleAddStudyPlan()}
            className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded-lg"
          >
            <Plus className="w-4 h-4" /> Add Plan
          </button>
        </div>
      </div>

      {/* Study Plans List */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-200 dark:divide-slate-800">
        {studyPlans.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No study plan activities scheduled yet. Add a daily or weekly goal above, or click <strong>+ Add to Study Planner</strong> on any node in the Knowledge Graph.
          </div>
        ) : (
          studyPlans.map((plan) => (
            <div key={plan.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void togglePlanStatus(plan.id, plan.status)}
                    className={`text-xs font-semibold flex items-center gap-1 ${
                      plan.status === 'completed'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : plan.status === 'in_progress'
                        ? 'text-indigo-600 dark:text-indigo-400'
                        : 'text-slate-500'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    [{plan.status.replace('_', ' ')}]
                  </button>
                  <h3
                    className={`text-sm font-semibold ${
                      plan.status === 'completed'
                        ? 'line-through text-slate-400'
                        : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {plan.title}
                  </h3>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {plan.subject} · {plan.horizon} · {plan.durationMinutes} min · {plan.objective}
                </p>
              </div>
              <Link
                to={`/app/practice?concept=${encodeURIComponent(plan.conceptId)}`}
                className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline shrink-0"
              >
                Start Practice →
              </Link>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
