import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, BookOpen, Compass, GitBranch, Brain, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { MathText } from '../components/MathText.tsx';

const STUDENT_LOOP_STAGES = [
  {
    step: '01',
    title: 'Capture Handwritten, Typed, or Spoken Work',
    summary:
      'Snap a photo of your notebook, record a voice explanation in English, Hindi, or Hinglish, or type equations step-by-step.',
    mechanism:
      'Multimodal OCR + Speech-to-Text + deterministic mathjs symbolic checks inspect every line rather than just the final answer.',
    outcome: 'Pinpoints the exact first step where reasoning drifted and separates careless slips from conceptual gaps.',
  },
  {
    step: '02',
    title: 'Trace Root Causes on Your Knowledge Graph',
    summary:
      'See whether a struggle in Class 10 Quadratics or Electricity actually comes from an earlier Class 7–8 foundation.',
    mechanism:
      'Traverses upstream prerequisite dependencies across Mathematics and Science and tracks misconception hypotheses over time.',
    outcome: 'Prevents frustration by repairing missing foundations before pushing harder problems.',
  },
  {
    step: '03',
    title: 'Learn with Socratic Hints & Interactive Coachmarks',
    summary:
      'Switch across 10 AI Tutor modes—Socratic, Explain Like I’m 10, Visual Analogy, Exam Prep, or spoken WAV audio.',
    mechanism:
      'Guided workspace coachmarks explain every tool while Socratic prompts nudge you to discover the next step yourself.',
    outcome: 'Builds independent problem-solving confidence without spoiling homework answers.',
  },
  {
    step: '04',
    title: 'Verify Mastery & Close Misconceptions',
    summary:
      'Complete short, targeted adaptive practice sets and rubric-graded mock exams calibrated to your confidence.',
    mechanism:
      'Requires verified independent accuracy on follow-up problems before marking a tracked misconception as Resolved.',
    outcome: 'Delivers lasting conceptual retention visible on your dashboard and optional parent/teacher summaries.',
  },
] as const;

const ContactFormSchema = z.object({
  fullName: z.string().min(2, 'Please enter your full name (at least 2 characters).').max(100),
  email: z.string().email('Please enter a valid work or school email address.'),
  organization: z.string().min(2, 'Please enter your school, institute, or role.').max(120),
  studentCount: z.string().min(1, 'Please select learner scale.'),
  message: z.string().min(10, 'Please describe your academic goals (at least 10 characters).').max(1000),
});

type ContactFormValues = z.infer<typeof ContactFormSchema>;

export function PublicPages() {
  const { pathname } = useLocation();
  const { signIn, authError, firebaseUser } = useApp();
  const [contactSubmitted, setContactSubmitted] = useState(false);
  const [activeStageIdx, setActiveStageIdx] = useState(0);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ContactFormValues>({
    resolver: zodResolver(ContactFormSchema),
    defaultValues: {
      fullName: '',
      email: '',
      organization: '',
      studentCount: '1-50 learners',
      message: '',
    },
  });

  const onContactSubmit = async (_values: ContactFormValues) => {
    await new Promise((r) => setTimeout(r, 250));
    setContactSubmitted(true);
    reset();
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-950/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-8 px-6 py-4">
          <Link
            to="/"
            className="text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 font-display"
          >
            MindTrace AI
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <Link
              to="/overview"
              className="hover:text-indigo-600 dark:hover:text-indigo-400 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Overview
            </Link>
            <Link
              to="/features"
              className="hover:text-indigo-600 dark:hover:text-indigo-400 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Capabilities
            </Link>
            <Link
              to="/about"
              className="hover:text-indigo-600 dark:hover:text-indigo-400 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              About
            </Link>
            <Link
              to="/contact"
              className="hover:text-indigo-600 dark:hover:text-indigo-400 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Contact
            </Link>
          </nav>

          <div className="flex items-center shrink-0">
            {firebaseUser ? (
              <Link
                to="/app/dashboard"
                className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Open Workspace
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => void signIn()}
                className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Sign In with Google
              </button>
            )}
          </div>
        </div>
      </header>

      {authError && (
        <div className="max-w-7xl mx-auto w-full px-6 pt-4">
          <div className="p-3 text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-lg">
            {authError}
          </div>
        </div>
      )}

      {/* Legal Subpages */}
      {pathname === '/privacy' || pathname === '/terms' ? (
        <main className="flex-1 max-w-4xl mx-auto w-full px-6 py-16">
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
            Data Governance · DPDP Act India Aligned · Updated December 2026
          </p>
          <h1 className="text-3xl font-bold text-slate-900 dark:text-white mb-6">
            {pathname === '/privacy' ? 'Privacy Policy & Minor Data Protection' : 'Terms and Conditions of Use'}
          </h1>
          <div className="space-y-6 text-base leading-relaxed text-slate-700 dark:text-slate-300">
            {pathname === '/privacy' ? (
              <>
                <p>
                  MindTrace AI separates personal identifiable information (PII) from academic reasoning telemetry using a strict split-collection architecture. Email addresses, guardian authorization codes, and consent flags reside in owner-isolated records inaccessible to unauthorized peers or external tenants.
                </p>
                <h2 className="text-xl font-semibold text-slate-900 dark:text-white">Guardian Consent & Student Safety</h2>
                <p>
                  For learners in Classes 6–12, parents and guardians may only view student progress when explicitly linked via an active guardian authorization code. Student uploaded notebooks and textbook PDFs are isolated to the authenticated account and processed server-side with stateless inference settings (<code>store: false</code>).
                </p>
                <h2 className="text-xl font-semibold text-slate-900 dark:text-white">Tenant Isolation & Retention</h2>
                <p>
                  Institutional cohorts enforce organization-level boundaries so teachers only review records belonging to their verified school or coaching institute. Learners can modify consent preferences or delete stored learning records from Account Settings.
                </p>
              </>
            ) : (
              <>
                <p>
                  MindTrace AI provides AI-assisted diagnostic reasoning, personalized tutoring, and rubric grading support. Model-estimated confidence values represent heuristic estimates rather than calibrated probabilities, and final academic grades remain subject to educator review and override.
                </p>
                <h2 className="text-xl font-semibold text-slate-900 dark:text-white">Ethical Learning Intelligence</h2>
                <p>
                  Learning DNA profiles summarize observable problem-solving behaviors (step accuracy, hint usage, revision retention) and never claim medical, psychological, or clinical cognitive diagnoses.
                </p>
                <h2 className="text-xl font-semibold text-slate-900 dark:text-white">Fair Use & Academic Integrity</h2>
                <p>
                  Socratic tutoring modes intentionally withhold complete solutions during active assignments to cultivate genuine conceptual mastery rather than answer copying.
                </p>
              </>
            )}
          </div>
        </main>
      ) : pathname === '/login' || pathname === '/register' ? (
        <main className="flex-1 flex items-center justify-center px-6 py-16">
          <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8">
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">
              Classes 6–12 · Mathematics & Science · English / हिंदी / Hinglish
            </p>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">
              {pathname === '/register' ? 'Create your MindTrace AI account' : 'Sign in to MindTrace AI'}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 mb-6">
              Authenticate securely with Google to synchronize your personal knowledge graph, misconception evidence, and study roadmap across sessions.
            </p>
            <button
              type="button"
              onClick={() => void signIn()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors"
            >
              Continue with Google Account
              <ArrowRight className="w-4 h-4" />
            </button>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-5">
              Supports Student, Parent/Guardian, Teacher, and Institution workspaces with zero-trust access control.
            </p>
          </div>
        </main>
      ) : (
        <main className="flex-1">
          {/* 1. HERO SECTION */}
          <section className="max-w-7xl mx-auto px-6 pt-14 pb-16 lg:pt-20 lg:pb-20">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-center">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-4">
                  Classes 6–12 · CBSE, ICSE & Foundation · English, हिंदी & Hinglish
                </p>
                <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight mb-5 max-w-2xl">
                  From answer checking to understanding how students think.
                </h1>
                <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed mb-8 max-w-xl">
                  MindTrace AI inspects every handwritten or typed reasoning step, distinguishes careless slips from recurring conceptual misconceptions, maps missing prerequisites, and verifies genuine mastery improvement.
                </p>
                <div className="flex flex-wrap items-center gap-4">
                  {firebaseUser ? (
                    <Link
                      to="/app/dashboard"
                      className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap"
                    >
                      Launch Learning Workspace
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void signIn()}
                      className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap"
                    >
                      Start Diagnostic Workspace
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  )}
                  <a
                    href="#student-journey"
                    className="px-4 py-3 text-sm font-medium text-slate-700 dark:text-slate-200 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors whitespace-nowrap"
                  >
                    Explore Student Tour & Workflow
                  </a>
                </div>
              </div>

              {/* Interactive Diagnostic Reasoning Trace Blueprint Card */}
              <div className="lg:col-span-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 pb-4 border-b border-slate-200 dark:border-slate-800">
                    <span>Live Reasoning Trace · Class 10 Algebra</span>
                    <span className="font-mono tabular-nums">Deterministic + Multimodal Check</span>
                  </div>

                  <div className="py-4 space-y-3">
                    <div className="text-sm text-slate-700 dark:text-slate-300">
                      <span className="font-semibold text-slate-900 dark:text-white">Problem: </span>
                      <MathText text="Solve $(x + 4)^2 = 25$ for $x > 0$." />
                    </div>

                    <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                      <div className="p-3 flex items-start justify-between gap-4">
                        <div className="text-sm">
                          <span className="font-mono text-xs text-slate-500 mr-2">Step 1</span>
                          <MathText text="$(x + 4)^2 = 25$" />
                        </div>
                        <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                          ✓ Valid setup
                        </span>
                      </div>

                      <div className="p-3 bg-red-50/60 dark:bg-red-950/25 flex items-start justify-between gap-4">
                        <div className="text-sm">
                          <span className="font-mono text-xs text-red-600 dark:text-red-400 mr-2">Step 2</span>
                          <MathText text="$x^2 + 16 = 25$" />
                          <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                            Omitted middle cross-term <MathText text="$2ab = 8x$" /> during binomial expansion.
                          </p>
                        </div>
                        <span className="text-xs font-semibold text-red-700 dark:text-red-400 whitespace-nowrap">
                          ✕ First Error
                        </span>
                      </div>

                      <div className="p-3 flex items-start justify-between gap-4">
                        <div className="text-sm">
                          <span className="font-mono text-xs text-slate-500 mr-2">Graph</span>
                          <span className="text-slate-700 dark:text-slate-200">
                            Prerequisite flagged: Algebraic Identities <MathText text="$(a+b)^2 = a^2 + 2ab + b^2$" />
                          </span>
                        </div>
                        <span className="text-xs font-mono tabular-nums text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
                          Action: Visual Area Remedy
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Inline SVG Prerequisite Chain Mini-Diagram */}
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
                  <svg viewBox="0 0 520 68" className="w-full h-16" role="img" aria-label="Prerequisite Knowledge Graph Flow">
                    <rect x="4" y="14" width="140" height="40" rx="8" className="fill-slate-100 dark:fill-slate-800 stroke-slate-300 dark:stroke-slate-700" strokeWidth="1" />
                    <text x="74" y="32" textAnchor="middle" className="fill-slate-800 dark:fill-slate-200 text-[11px] font-semibold">Fractions & Ratios</text>
                    <text x="74" y="46" textAnchor="middle" className="fill-emerald-600 dark:fill-emerald-400 text-[10px] font-mono">84% Proficient</text>

                    <line x1="144" y1="34" x2="186" y2="34" className="stroke-slate-400" strokeWidth="1.5" />

                    <rect x="186" y="14" width="148" height="40" rx="8" className="fill-amber-50 dark:fill-amber-950/40 stroke-amber-500" strokeWidth="1.5" />
                    <text x="260" y="32" textAnchor="middle" className="fill-slate-900 dark:fill-white text-[11px] font-semibold">Algebraic Identities</text>
                    <text x="260" y="46" textAnchor="middle" className="fill-amber-700 dark:fill-amber-400 text-[10px] font-mono">42% Gap Detected</text>

                    <line x1="334" y1="34" x2="376" y2="34" className="stroke-slate-400" strokeWidth="1.5" />

                    <rect x="376" y="14" width="140" height="40" rx="8" className="fill-slate-100 dark:fill-slate-800 stroke-slate-300 dark:stroke-slate-700" strokeWidth="1" />
                    <text x="446" y="32" textAnchor="middle" className="fill-slate-800 dark:fill-slate-200 text-[11px] font-semibold">Quadratic Equations</text>
                    <text x="446" y="46" textAnchor="middle" className="fill-indigo-600 dark:fill-indigo-400 text-[10px] font-mono">Target Milestone</text>
                  </svg>
                </div>
              </div>
            </div>

            {/* Full-Width Quantitative KPI Strip below Hero Split */}
            <div className="mt-12 grid grid-cols-2 lg:grid-cols-4 gap-6 pt-8 border-t border-slate-200 dark:border-slate-800">
              <div>
                <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">8 Specialized Agents</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">State-machine orchestrated reasoning pipeline</p>
              </div>
              <div>
                <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">Classes 6–12</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Mathematics & Science prerequisite DAG</p>
              </div>
              <div>
                <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">10 Tutor Modes</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Socratic, Visual, Exam Prep & Voice in EN/HI/Hinglish</p>
              </div>
              <div>
                <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white">5 Role Portals</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Student, Guardian, Educator, Institution & Super Admin</p>
              </div>
            </div>
          </section>

          {/* 2. ASYMMETRIC BENTO CAPABILITIES */}
          <section id="capabilities" className="bg-white dark:bg-slate-900/60 border-y border-slate-200 dark:border-slate-800 py-16">
            <div className="max-w-7xl mx-auto px-6">
              <div className="max-w-2xl mb-10">
                <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400 mb-2">
                  Core Diagnostic Architecture
                </p>
                <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
                  Built to diagnose why mistakes happen—and verify they never return.
                </h2>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
                  <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 mb-3">
                    <Brain className="w-5 h-5" />
                    <span className="text-xs font-medium">01. Multimodal Step-by-Step Solution Analyzer</span>
                  </div>
                  <h3 className="text-xl font-semibold text-slate-900 dark:text-white mb-2">
                    Handwriting, camera photos, typed equations, diagrams, PDFs, and spoken doubts
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    Instead of marking final answers right or wrong, MindTrace combines Gemini multimodal extraction with a deterministic symbolic <code>mathjs</code> verifier to isolate the exact first invalid step and classify algebraic, unit, diagram, or conceptual errors.
                  </p>
                </div>

                <div className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
                  <div className="flex items-center gap-2 text-teal-600 dark:text-teal-400 mb-3">
                    <ShieldCheck className="w-5 h-5" />
                    <span className="text-xs font-medium">02. Misconception Evidence</span>
                  </div>
                  <h3 className="text-xl font-semibold text-slate-900 dark:text-white mb-2">
                    Longitudinal hypothesis testing
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    Never labels a misconception from a single careless slip. Tracks status from <em>Suspected</em> and <em>Under Investigation</em> to <em>Confirmed</em> and <em>Verified Resolved</em>.
                  </p>
                </div>

                <div className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
                  <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 mb-3">
                    <GitBranch className="w-5 h-5" />
                    <span className="text-xs font-medium">03. Prerequisite Knowledge Graph</span>
                  </div>
                  <h3 className="text-xl font-semibold text-slate-900 dark:text-white mb-2">
                    Root-cause foundation mapping
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    Traverses upstream dependencies across Arithmetic, Fractions, Algebra, Trigonometry, Kinematics, and Electricity to repair weak foundations first.
                  </p>
                </div>

                <div className="lg:col-span-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
                  <div className="flex items-center gap-2 text-teal-600 dark:text-teal-400 mb-3">
                    <BookOpen className="w-5 h-5" />
                    <span className="text-xs font-medium">04. Grounded Personal Textbook (RAG) & Classroom Intelligence</span>
                  </div>
                  <h3 className="text-xl font-semibold text-slate-900 dark:text-white mb-2">
                    Page-cited answers from student uploads and educator override controls
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    Students upload their own NCERT or school chapters for vector-embedded retrieval with verified page citations. Teachers view classroom-wide concept heatmaps, assign targeted remedial work, and override any automated score.
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* 3. INTERACTIVE STUDENT LEARNING LOOP */}
          <section id="student-journey" className="max-w-7xl mx-auto px-6 py-16">
            <div className="max-w-2xl mb-10">
              <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400 mb-2">
                Guided Student Experience · Built-In Coachmarks & Interactive Tour
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
                How students go from confusion to verified mastery in four guided stages.
              </h2>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
              <div className="lg:col-span-5 flex flex-col gap-2.5">
                {STUDENT_LOOP_STAGES.map((stage, idx) => {
                  const isActive = idx === activeStageIdx;
                  return (
                    <button
                      key={stage.step}
                      type="button"
                      onClick={() => setActiveStageIdx(idx)}
                      className={`text-left p-4 rounded-xl border transition-colors ${
                        isActive
                          ? 'bg-white dark:bg-slate-900 border-indigo-600 dark:border-indigo-400'
                          : 'bg-white/60 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 hover:bg-white dark:hover:bg-slate-900'
                      }`}
                    >
                      <div className="text-xs font-mono tabular-nums text-indigo-600 dark:text-indigo-400">
                        Stage {stage.step}
                      </div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                        {stage.title}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 flex flex-col justify-between">
                <div className="space-y-5">
                  <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
                    <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 text-xs font-medium">
                      <Compass className="w-4 h-4" />
                      <span>Stage {STUDENT_LOOP_STAGES[activeStageIdx].step} of 04 · Interactive Walkthrough</span>
                    </div>
                    <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                      Coachmarks Included Inside Workspace
                    </span>
                  </div>

                  <div>
                    <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                      {STUDENT_LOOP_STAGES[activeStageIdx].title}
                    </h3>
                    <p className="text-sm text-slate-600 dark:text-slate-300 mt-2 leading-relaxed">
                      {STUDENT_LOOP_STAGES[activeStageIdx].summary}
                    </p>
                  </div>

                  <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-b border-slate-200 dark:border-slate-800 text-sm">
                    <div className="py-3.5">
                      <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        How MindTrace Works Under the Hood
                      </div>
                      <p className="text-slate-800 dark:text-slate-200 mt-1">
                        {STUDENT_LOOP_STAGES[activeStageIdx].mechanism}
                      </p>
                    </div>
                    <div className="py-3.5">
                      <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        Measurable Student Benefit
                      </div>
                      <p className="text-slate-800 dark:text-slate-200 mt-1">
                        {STUDENT_LOOP_STAGES[activeStageIdx].outcome}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="pt-6 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={activeStageIdx === 0}
                      onClick={() => setActiveStageIdx((i) => Math.max(0, i - 1))}
                      className="px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    >
                      Previous Stage
                    </button>
                    <button
                      type="button"
                      disabled={activeStageIdx === STUDENT_LOOP_STAGES.length - 1}
                      onClick={() =>
                        setActiveStageIdx((i) => Math.min(STUDENT_LOOP_STAGES.length - 1, i + 1))
                      }
                      className="px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    >
                      Next Stage
                    </button>
                  </div>

                  {firebaseUser ? (
                    <Link
                      to="/app/dashboard"
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors"
                    >
                      Open Workspace & Guided Tour
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void signIn()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors"
                    >
                      Sign In for Interactive Tour
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* 4. ABOUT & CONTACT LEAD FORM */}
          <section id="contact" className="bg-white dark:bg-slate-900/60 border-t border-slate-200 dark:border-slate-800 py-16">
            <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-12">
              <div className="lg:col-span-5">
                <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400 mb-2">
                  About MindTrace AI & Institutional Onboarding
                </p>
                <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-4">
                  Partner with us for school or coaching batch rollouts.
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-6">
                  Designed for Indian classrooms across CBSE, ICSE, State Boards, and Olympiad/JEE/NEET foundation programs. Every deployment includes tenant-isolated student records, teacher grade-override workflows, and bilingual Hindi/English support.
                </p>
                <div className="space-y-2 text-xs text-slate-500 dark:text-slate-400">
                  <p>Academic Partnerships · Bengaluru & New Delhi, India</p>
                  <p>Security Compliance · Split-PII Zero-Trust Firestore Architecture</p>
                </div>
              </div>

              <div className="lg:col-span-7">
                <form
                  onSubmit={handleSubmit(onContactSubmit)}
                  className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
                  noValidate
                >
                  {contactSubmitted && (
                    <div className="p-3 text-sm text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-lg">
                      Thank you—your institutional inquiry has been recorded. Our academic onboarding team will respond within 1 business day.
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Full Name
                      </label>
                      <input
                        type="text"
                        {...register('fullName')}
                        placeholder="Dr. Meera Krishnan"
                        className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
                      />
                      {errors.fullName && (
                        <p className="text-xs text-red-600 dark:text-red-400 mt-1">{errors.fullName.message}</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        School or Work Email
                      </label>
                      <input
                        type="email"
                        {...register('email')}
                        placeholder="principal@school.edu.in"
                        className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
                      />
                      {errors.email && (
                        <p className="text-xs text-red-600 dark:text-red-400 mt-1">{errors.email.message}</p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Institution / Coaching Name
                      </label>
                      <input
                        type="text"
                        {...register('organization')}
                        placeholder="Vidya Mandir Senior Secondary"
                        className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
                      />
                      {errors.organization && (
                        <p className="text-xs text-red-600 dark:text-red-400 mt-1">{errors.organization.message}</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Cohort Size
                      </label>
                      <select
                        {...register('studentCount')}
                        className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
                      >
                        <option value="1-50 learners">1–50 learners</option>
                        <option value="51-300 learners">51–300 learners</option>
                        <option value="301-1500 learners">301–1,500 learners</option>
                        <option value="1500+ multi-campus">1,500+ multi-campus</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Curriculum & Deployment Goals
                    </label>
                    <textarea
                      rows={3}
                      {...register('message')}
                      placeholder="Share your target classes (e.g., Class 9–12 CBSE Mathematics & Physics) and assessment workflows..."
                      className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
                    />
                    {errors.message && (
                      <p className="text-xs text-red-600 dark:text-red-400 mt-1">{errors.message.message}</p>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-5 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg transition-colors"
                  >
                    Submit Institutional Inquiry
                  </button>
                </form>
              </div>
            </div>
          </section>
        </main>
      )}

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 py-8">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <div>
            <span className="font-semibold text-slate-900 dark:text-white">MindTrace AI</span> · Understand the Thinking. Transform the Learning.
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <Link to="/overview" className="hover:text-slate-900 dark:hover:text-white">Overview</Link>
            <Link to="/features" className="hover:text-slate-900 dark:hover:text-white">Capabilities</Link>
            <Link to="/privacy" className="hover:text-slate-900 dark:hover:text-white">Privacy Policy</Link>
            <Link to="/terms" className="hover:text-slate-900 dark:hover:text-white">Terms & Conditions</Link>
            <a href="/api/v1/openapi.json" target="_blank" rel="noreferrer" className="hover:text-slate-900 dark:hover:text-white">
              OpenAPI Spec
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
