import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  BookOpen,
  CalendarCheck,
  ClipboardCheck,
  Database,
  FileSearch,
  GitBranch,
  MessageSquare,
  Sparkles,
  Target,
  AlertCircle,
  CheckCircle2,
  Compass,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { seedDemonstrationWorkspace } from '../lib/firestoreRepo.ts';
import { UI_COPY } from '../lib/i18n.ts';
import { CURRICULUM_CONCEPTS } from '../shared/curriculum.ts';
import { CoachmarkBeacon, useTour } from '../components/StudentTourGuide.tsx';

export function StudentDashboard({ viewMode = 'dashboard' }: { viewMode?: 'dashboard' | 'analytics' | 'profile' }) {
  const {
    profile,
    privateInfo,
    language,
    analyses,
    misconceptions,
    mastery,
    practiceSessions,
    studyPlans,
    assessmentAttempts,
    loadingBundle,
    refreshBundle,
    updateProfile,
    updatePrivate,
  } = useApp();
  const {
    startTour,
    coachmarksEnabled,
    toggleCoachmarks,
    tourCompleted,
    welcomeDismissed,
    dismissWelcome,
  } = useTour();

  const [seeding, setSeeding] = useState(false);
  const [profileSavedMsg, setProfileSavedMsg] = useState('');
  const [editName, setEditName] = useState(profile?.displayName ?? '');
  const [editSchool, setEditSchool] = useState(profile?.schoolName ?? '');
  const [editGrade, setEditGrade] = useState(profile?.grade ?? 'Class 10');
  const [editGoal, setEditGoal] = useState(profile?.academicGoal ?? '');
  const [editDaily, setEditDaily] = useState(profile?.dailyGoalMinutes ?? 45);
  const [editInst, setEditInst] = useState(profile?.institutionId ?? 'inst_mindtrace_academy');

  const copy = UI_COPY[language];

  const avgMastery =
    mastery.length > 0
      ? Math.round(mastery.reduce((acc, m) => acc + m.masteryScore, 0) / mastery.length)
      : 0;

  const unresolvedMisconceptions = misconceptions.filter((m) => m.status !== 'resolved');
  const resolvedMisconceptions = misconceptions.filter((m) => m.status === 'resolved');

  const mathMasteryNodes = mastery.filter((m) => m.subject === 'Mathematics');
  const sciMasteryNodes = mastery.filter((m) => m.subject === 'Science');
  const mathAvg =
    mathMasteryNodes.length > 0
      ? Math.round(mathMasteryNodes.reduce((s, n) => s + n.masteryScore, 0) / mathMasteryNodes.length)
      : 0;
  const sciAvg =
    sciMasteryNodes.length > 0
      ? Math.round(sciMasteryNodes.reduce((s, n) => s + n.masteryScore, 0) / sciMasteryNodes.length)
      : 0;

  const chartTopicData = CURRICULUM_CONCEPTS.slice(0, 8).map((c) => {
    const found = mastery.find((m) => m.conceptId === c.conceptId);
    return {
      name: c.topic.slice(0, 12),
      mastery: found?.masteryScore ?? 0,
      subject: c.subject,
    };
  });

  const practiceTrendData = practiceSessions
    .slice()
    .reverse()
    .map((p, idx) => ({
      session: `S${idx + 1}`,
      accuracy: Math.round((p.correctCount / Math.max(1, p.totalQuestions)) * 100),
      xp: p.xpEarned,
    }));

  const handleSeedDemo = async () => {
    if (!profile) return;
    setSeeding(true);
    try {
      await seedDemonstrationWorkspace(profile);
      await refreshBundle();
    } finally {
      setSeeding(false);
    }
  };

  const handleSaveProfile = async () => {
    await updateProfile({
      displayName: editName.trim().slice(0, 100) || 'Learner',
      schoolName: editSchool.trim().slice(0, 120),
      grade: editGrade,
      academicGoal: editGoal.trim().slice(0, 240),
      dailyGoalMinutes: Math.max(5, Math.min(600, Number(editDaily) || 45)),
      institutionId: editInst.trim().slice(0, 128),
    });
    setProfileSavedMsg('Profile and academic preferences saved.');
    setTimeout(() => setProfileSavedMsg(''), 3000);
  };

  if (viewMode === 'profile') {
    return (
      <div className="max-w-3xl space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Learner Profile, Privacy & Accessibility</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Manage academic preferences, guardian authorization codes, and accessibility typography controls.
          </p>
        </div>

        {profileSavedMsg && (
          <div className="p-3 text-sm text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-lg">
            {profileSavedMsg}
          </div>
        )}

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">Academic Identity</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Full Name</label>
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Grade / Class</label>
              <select
                value={editGrade}
                onChange={(e) => setEditGrade(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
              >
                {['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12'].map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">School / Coaching Name</label>
              <input
                type="text"
                value={editSchool}
                onChange={(e) => setEditSchool(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Institution Tenant ID</label>
              <input
                type="text"
                value={editInst}
                onChange={(e) => setEditInst(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Academic Goal</label>
              <input
                type="text"
                value={editGoal}
                onChange={(e) => setEditGoal(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">Daily Goal (Minutes)</label>
              <input
                type="number"
                min={5}
                max={600}
                value={editDaily}
                onChange={(e) => setEditDaily(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleSaveProfile()}
            className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors"
          >
            Save Profile Changes
          </button>
        </div>

        {/* Isolated PII & Accessibility Controls */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Isolated Privacy Record & Guardian Link
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Stored in your owner-isolated <code>/users/{profile?.uid}/private/info</code> subcollection. Share your Student UID with a parent account to authorize guardian progress reports.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg">
              <div className="text-xs text-slate-500">Your Student UID (For Guardian Link)</div>
              <div className="font-mono text-xs mt-1 break-all">{profile?.uid}</div>
            </div>
            <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg">
              <div className="text-xs text-slate-500">Guardian Authorization Code</div>
              <div className="font-mono text-sm font-semibold mt-1">{privateInfo?.guardianLinkCode}</div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Typography Scale (Accessibility)
              </label>
              <select
                value={privateInfo?.fontScale ?? 'normal'}
                onChange={(e) =>
                  void updatePrivate({ fontScale: e.target.value as 'normal' | 'large' | 'xlarge' })
                }
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
              >
                <option value="normal">Standard (15px)</option>
                <option value="large">Large (16px)</option>
                <option value="xlarge">Extra Large (17px)</option>
              </select>
            </div>

            <label className="flex items-center gap-2.5 text-sm cursor-pointer mt-4 sm:mt-0">
              <input
                type="checkbox"
                checked={Boolean(privateInfo?.highContrast)}
                onChange={(e) => void updatePrivate({ highContrast: e.target.checked })}
                className="w-4 h-4 rounded border-slate-300 text-indigo-600"
              />
              <span>Enable High-Contrast Readability Mode</span>
            </label>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Non-blocking Guided Tour & Coachmarks Welcome Strip for Students */}
      {viewMode === 'dashboard' && !welcomeDismissed && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Compass className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {tourCompleted
                  ? 'Replay the Interactive Student Tour or Toggle Coachmarks Anytime'
                  : 'New to MindTrace AI? Take the 60-Second Interactive Student Tour'}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                Discover how step-by-step solution checks, prerequisite concept graphs, and Socratic hints work together—or click any <span className="font-mono font-semibold text-indigo-600 dark:text-indigo-400">Tip</span> button on a card.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => startTour(0)}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap"
            >
              Start Guided Tour
            </button>
            <button
              type="button"
              onClick={toggleCoachmarks}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
            >
              {coachmarksEnabled ? 'Hide Tip Beacons' : 'Show Tip Beacons'}
            </button>
            <button
              type="button"
              onClick={dismissWelcome}
              className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-md"
              aria-label="Dismiss tour banner"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {profile?.grade} · {profile?.schoolName}
          </p>
          <div className="flex flex-wrap items-center gap-2.5 mt-0.5">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              {viewMode === 'analytics'
                ? 'Comprehensive Learning & Mastery Analytics'
                : `${copy.welcomeBack}, ${profile?.displayName}`}
            </h1>
            <CoachmarkBeacon
              id="dash-kpis"
              number={1}
              align="left"
              title="Mastery vs. Exam Marks"
              explanation="Concept Mastery (%) updates from your step-by-step reasoning and hint independence—not just lucky guesses on MCQs."
              tip="Aim for ≥70% Mastery to unlock Proficient status on your Knowledge Graph."
            />
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
            Goal: {profile?.academicGoal}
          </p>
        </div>

        {mastery.length === 0 && analyses.length === 0 && !loadingBundle && (
          <button
            type="button"
            disabled={seeding}
            onClick={() => void handleSeedDemo()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Database className="w-4 h-4 text-indigo-600" />
            {seeding ? 'Loading Sample Data...' : 'Load Demonstration Dataset ([Demo Sample])'}
          </button>
        )}
      </div>

      {/* Primary KPI Grid (Single-Elevation, Tabular Numerals) */}
      <div data-tour="tour-dashboard-kpis" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">{copy.masteryLabel}</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {avgMastery}%
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
            Math {mathAvg}% · Science {sciAvg}%
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">{copy.activeMisconceptions}</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-1">
            {unresolvedMisconceptions.length}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
            {resolvedMisconceptions.length} verified resolved
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">Solutions & Practice</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {analyses.length + practiceSessions.length}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
            {analyses.length} step analyses · {assessmentAttempts.length} exams
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">{copy.streakLabel} & XP</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-indigo-600 dark:text-indigo-400 mt-1">
            {profile?.streakDays ?? 1}d · {profile?.xp ?? 0} XP
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
            Target {profile?.dailyGoalMinutes ?? 45} min/day
          </p>
        </div>
      </div>

      {/* Quick Actions Strip */}
      {viewMode === 'dashboard' && (
        <div data-tour="tour-dashboard-actions" className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Quick Launch Learning Tools
            </span>
            <CoachmarkBeacon
              id="dash-tools"
              number={2}
              align="right"
              title="Where to Start Your Study Session"
              explanation="Start with 'Upload Solution' when checking homework steps, 'Ask AI Tutor' when stuck on a concept, or 'My Textbook' to ask page-cited questions from your own PDF/notes."
            />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5">
          {[
            { to: '/app/analyzer', label: 'Upload Solution', icon: FileSearch },
            { to: '/app/tutor', label: 'Ask AI Tutor', icon: MessageSquare },
            { to: '/app/practice', label: 'Start Practice', icon: Target },
            { to: '/app/assessments', label: 'Take Exam', icon: ClipboardCheck },
            { to: '/app/knowledge-graph', label: 'Concept Graph', icon: GitBranch },
            { to: '/app/planner', label: 'Study Planner', icon: CalendarCheck },
            { to: '/app/studio', label: 'Generate Notes', icon: Sparkles },
            { to: '/app/textbook', label: 'My Textbook', icon: BookOpen },
          ].map((act) => {
            const Icon = act.icon;
            return (
              <Link
                key={act.to}
                to={act.to}
                className="flex flex-col items-start gap-2 p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-500 dark:hover:border-indigo-500 rounded-xl transition-colors"
              >
                <Icon className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span className="text-xs font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap">
                  {act.label}
                </span>
              </Link>
            );
          })}
          </div>
        </div>
      )}

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Topic-Wise Concept Mastery (%)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Computed from persisted solution analyses and adaptive practice evidence
              </p>
            </div>
            <Link to="/app/knowledge-graph" className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline">
              Explore Graph
            </Link>
          </div>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartTopicData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="mastery" fill="#4f46e5" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Practice Accuracy Trajectory
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Session-by-session accuracy (%) across completed sets
              </p>
            </div>
            <Link to="/app/practice" className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline">
              New Set
            </Link>
          </div>
          {practiceTrendData.length === 0 ? (
            <div className="h-60 flex flex-col items-center justify-center text-center px-4">
              <p className="text-sm text-slate-500 dark:text-slate-400 mb-3">
                Complete your first adaptive practice session to visualize accuracy trends.
              </p>
              <Link
                to="/app/practice"
                className="px-3.5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg"
              >
                Start Adaptive Practice
              </Link>
            </div>
          ) : (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={practiceTrendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                  <XAxis dataKey="session" tick={{ fontSize: 11 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="accuracy" stroke="#0d9488" strokeWidth={2.5} dot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Misconception Intelligence & Personalized Study Roadmap */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4 gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Misconception Detection Ledger
              </h2>
              <CoachmarkBeacon
                id="dash-misconceptions"
                number={3}
                align="left"
                title="Longitudinal Misconception Lifecycle"
                explanation="One isolated mistake is only marked 'Suspected' or 'Under Investigation'. Repeated patterns confirm a misconception, and scoring ≥75% in Adaptive Practice flips it to 'Resolved'."
              />
            </div>
            <Link to="/app/analyzer" className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline">
              Submit Work
            </Link>
          </div>

          {misconceptions.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400 mb-3">
                No misconceptions logged yet. Upload a handwritten or typed math/science solution so MindTrace can inspect your reasoning steps.
              </p>
              <Link
                to="/app/analyzer"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg"
              >
                Analyze First Solution
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {misconceptions.slice(0, 5).map((m) => (
                <div key={m.id} className="py-3.5 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">{m.title}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {m.subject} · {m.category} · Observed {m.frequency}× · Est. confidence{' '}
                        <span className="font-mono tabular-nums">{Math.round(m.confidence * 100)}%</span>
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-medium shrink-0">
                      {m.status === 'resolved' ? (
                        <span className="text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Resolved
                        </span>
                      ) : (
                        <span className="text-amber-700 dark:text-amber-400 flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5" /> {m.status.replace(/_/g, ' ')}
                        </span>
                      )}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5">{m.description}</p>
                  {m.status !== 'resolved' && (
                    <div className="mt-2 flex items-center gap-4 text-xs">
                      <Link
                        to={`/app/practice?concept=${encodeURIComponent(m.conceptId)}&misconception=${encodeURIComponent(m.title)}`}
                        className="font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                      >
                        Practice Targeted Remedy →
                      </Link>
                      <Link
                        to={`/app/tutor?topic=${encodeURIComponent(m.title)}`}
                        className="font-medium text-teal-600 dark:text-teal-400 hover:underline"
                      >
                        Ask Socratic Tutor →
                      </Link>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Recommended Study Roadmap & Recent Analyses
            </h2>
            <Link to="/app/planner" className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline">
              Open Planner
            </Link>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {studyPlans.slice(0, 3).map((plan) => (
              <div key={plan.id} className="py-3 first:pt-0">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium text-slate-900 dark:text-white">{plan.title}</p>
                  <span className="text-xs font-mono tabular-nums text-slate-500">
                    {plan.durationMinutes} min · {plan.status}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {plan.subject} · {plan.horizon} · {plan.dueDateLabel}
                </p>
              </div>
            ))}

            {analyses.slice(0, 3).map((a) => (
              <div key={a.id} className="py-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                    {a.questionText}
                  </p>
                  <span
                    className={`text-xs font-medium whitespace-nowrap ${
                      a.isCorrect
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {a.isCorrect ? '✓ All steps valid' : `Step ${a.firstIncorrectStep} error`}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {a.subject} · {a.topic} · Modality: {a.inputModality}
                  {a.teacherOverrideScore >= 0 ? ` · Teacher score: ${a.teacherOverrideScore}%` : ''}
                </p>
              </div>
            ))}

            {studyPlans.length === 0 && analyses.length === 0 && (
              <p className="py-8 text-sm text-center text-slate-500 dark:text-slate-400">
                Your personalized roadmap populates automatically as you analyze solutions or add goals in the Study Planner.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
