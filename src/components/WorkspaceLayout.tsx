import { useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  BookOpen,
  Brain,
  Building2,
  CalendarCheck,
  FileSearch,
  GraduationCap,
  GitBranch,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Settings,
  Shield,
  Sparkles,
  Sun,
  Target,
  Users,
  X,
  ClipboardCheck,
  Compass,
  Dna,
  HelpCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { UI_COPY, type SupportedLanguage } from '../lib/i18n.ts';
import type { UserRole } from '../lib/firestoreRepo.ts';
import { TourProvider, useTour } from './StudentTourGuide.tsx';

interface NavItem {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  roles: UserRole[];
}

export function WorkspaceLayout({ children }: { children: ReactNode }) {
  return (
    <TourProvider>
      <WorkspaceLayoutInner>{children}</WorkspaceLayoutInner>
    </TourProvider>
  );
}

function WorkspaceLayoutInner({ children }: { children: ReactNode }) {
  const {
    profile,
    privateInfo,
    theme,
    toggleTheme,
    language,
    setLanguage,
    isBootstrappedAdmin,
    switchAdminRolePreview,
    updateProfile,
    logOut,
  } = useApp();
  const { startTour, coachmarksEnabled, toggleCoachmarks } = useTour();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [onboardingGrade, setOnboardingGrade] = useState(profile?.grade || 'Class 10');
  const [onboardingGoal, setOnboardingGoal] = useState(
    profile?.academicGoal || 'Master Algebra, Quadratics & Electricity with zero conceptual gaps'
  );
  const [onboardingLang, setOnboardingLang] = useState<SupportedLanguage>(profile?.preferredLanguage || 'en');
  const [savingOnboarding, setSavingOnboarding] = useState(false);

  const location = useLocation();
  const navigate = useNavigate();
  const copy = UI_COPY[language];
  const activeRole: UserRole = profile?.role ?? 'student';

  const navItems: NavItem[] = [
    // STUDENT WORKSPACE
    { to: '/app/dashboard', label: 'Student Dashboard', icon: LayoutDashboard, roles: ['student', 'super_admin'] },
    { to: '/app/analyzer', label: copy.analyzeSolution, icon: FileSearch, roles: ['student', 'super_admin'] },
    { to: '/app/tutor', label: copy.aiTutor, icon: MessageSquare, roles: ['student', 'super_admin'] },
    { to: '/app/practice', label: copy.adaptivePractice, icon: Target, roles: ['student', 'super_admin'] },
    { to: '/app/knowledge-graph', label: copy.knowledgeGraph, icon: GitBranch, roles: ['student', 'super_admin'] },
    { to: '/app/learning-dna', label: copy.learningDna, icon: Dna, roles: ['student', 'super_admin'] },
    { to: '/app/assessments', label: copy.assessments, icon: ClipboardCheck, roles: ['student', 'super_admin'] },
    { to: '/app/planner', label: copy.studyPlanner, icon: CalendarCheck, roles: ['student', 'super_admin'] },
    { to: '/app/studio', label: copy.contentStudio, icon: Sparkles, roles: ['student', 'super_admin'] },
    { to: '/app/textbook', label: copy.personalTextbook, icon: BookOpen, roles: ['student', 'super_admin'] },
    { to: '/app/collaborate', label: copy.collaborativeHub, icon: Users, roles: ['student', 'super_admin'] },
    { to: '/app/analytics', label: 'Progress Analytics', icon: BarChart3, roles: ['student', 'super_admin'] },

    // PARENT / GUARDIAN PORTAL
    { to: '/app/parent', label: 'Parent Portal', icon: Users, roles: ['parent', 'super_admin'] },

    // TEACHER PORTAL
    { to: '/app/teacher', label: 'Teacher & Grading Portal', icon: GraduationCap, roles: ['teacher', 'institution_admin', 'super_admin'] },

    // INSTITUTION PORTAL
    { to: '/app/institution', label: 'Institution Console', icon: Building2, roles: ['institution_admin', 'super_admin'] },

    // SUPER ADMIN CONSOLE
    { to: '/app/admin', label: 'Super Admin & AI Ops', icon: Shield, roles: ['super_admin'] },

    // PROFILE & SETTINGS
    { to: '/app/profile', label: 'Profile & Settings', icon: Settings, roles: ['student', 'parent', 'teacher', 'institution_admin', 'super_admin'] },
  ];

  const visibleNav = navItems.filter((item) => item.roles.includes(activeRole));

  const currentNavLabel =
    navItems.find((i) => location.pathname.startsWith(i.to))?.label ?? 'Workspace';

  const fontScaleClass =
    privateInfo?.fontScale === 'xlarge'
      ? 'text-[17px]'
      : privateInfo?.fontScale === 'large'
      ? 'text-[16px]'
      : 'text-[15px]';

  const handleCompleteOnboarding = async () => {
    setSavingOnboarding(true);
    try {
      await updateProfile({
        grade: onboardingGrade,
        academicGoal: onboardingGoal.slice(0, 240),
        preferredLanguage: onboardingLang,
        onboardingCompleted: true,
      });
    } finally {
      setSavingOnboarding(false);
    }
  };

  const handleRoleSwitch = async (nextRole: UserRole) => {
    await switchAdminRolePreview(nextRole);
    if (nextRole === 'parent') navigate('/app/parent');
    else if (nextRole === 'teacher') navigate('/app/teacher');
    else if (nextRole === 'institution_admin') navigate('/app/institution');
    else if (nextRole === 'super_admin') navigate('/app/admin');
    else navigate('/app/dashboard');
  };

  return (
    <div
      className={`min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 ${fontScaleClass} ${
        privateInfo?.highContrast ? 'contrast-125' : ''
      }`}
    >
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2 font-display font-bold text-lg text-slate-900 dark:text-white">
            <Brain className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <span>MindTrace AI</span>
          </Link>
        </div>

        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
          <div className="font-medium text-slate-800 dark:text-slate-200 truncate">
            {profile?.displayName}
          </div>
          <div className="mt-0.5 font-mono tabular-nums">
            {profile?.grade} · {profile?.xp ?? 0} XP · {profile?.streakDays ?? 1}d streak
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5" aria-label="Workspace Navigation">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
          {isBootstrappedAdmin && (
            <div>
              <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                Active Role View (Admin)
              </label>
              <select
                value={activeRole}
                onChange={(e) => void handleRoleSwitch(e.target.value as UserRole)}
                className="w-full px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
              >
                <option value="student">Student Portal</option>
                <option value="parent">Parent / Guardian Portal</option>
                <option value="teacher">Teacher Portal</option>
                <option value="institution_admin">Institution Admin</option>
                <option value="super_admin">Super Admin (All Views)</option>
              </select>
            </div>
          )}

          <button
            type="button"
            onClick={() => void logOut()}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <div className="relative w-72 max-w-[85vw] bg-white dark:bg-slate-900 h-full flex flex-col z-10 border-r border-slate-200 dark:border-slate-800">
            <div className="px-4 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="font-display font-bold text-base">MindTrace AI</span>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close navigation"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              {visibleNav.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium ${
                        isActive
                          ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
                          : 'text-slate-600 dark:text-slate-300'
                      }`
                    }
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* SaaS Workspace Header: Breadcrumb left, compact controls right */}
        <header className="sticky top-0 z-20 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-slate-500 dark:text-slate-400 truncate">
              <span>MindTrace</span>
              <span className="mx-2">/</span>
              <span className="font-medium text-slate-900 dark:text-white">{currentNavLabel}</span>
            </div>
          </div>

          <div data-tour="tour-header-controls" className="flex items-center gap-2 shrink-0">
            {(activeRole === 'student' || activeRole === 'super_admin') && (
              <>
                <button
                  type="button"
                  onClick={toggleCoachmarks}
                  className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                    coachmarksEnabled
                      ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800'
                      : 'text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                  title="Toggle contextual page coachmarks"
                >
                  <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{coachmarksEnabled ? 'Coachmarks: On' : 'Coachmarks: Off'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => startTour(0)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <Compass className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  <span>Tour Guide</span>
                </button>
              </>
            )}

            <div className="hidden sm:flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {(['en', 'hi', 'hinglish'] as SupportedLanguage[]).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => void setLanguage(lang)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    language === lang
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {lang === 'en' ? 'EN' : lang === 'hi' ? 'हिंदी' : 'Hinglish'}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              aria-label="Toggle color theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <Link
              to="/app/analyzer"
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Analyze Work
            </Link>
          </div>
        </header>

        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
          {children}
        </main>
      </div>

      {/* Step 1 & 2 Critical User Journey: Initial Grade, Subject & Goal Setup Modal */}
      {profile && !profile.onboardingCompleted && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="max-w-lg w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <p className="text-xs text-indigo-600 dark:text-indigo-400 font-medium mb-1">
              Step 1 of 1 · Personalize Your Learning Profile
            </p>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-2">
              Configure your class, language, and academic goal
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mb-5">
              MindTrace calibrates its prerequisite knowledge graph, Socratic hints, and deterministic math checks to your grade level.
            </p>

            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Current Class / Grade
                  </label>
                  <select
                    value={onboardingGrade}
                    onChange={(e) => setOnboardingGrade(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                  >
                    {['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12'].map((g) => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Preferred Explanation Language
                  </label>
                  <select
                    value={onboardingLang}
                    onChange={(e) => setOnboardingLang(e.target.value as SupportedLanguage)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                  >
                    <option value="en">English</option>
                    <option value="hi">हिंदी (Hindi)</option>
                    <option value="hinglish">Hinglish (Hindi + English)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Primary Learning Goal
                </label>
                <input
                  type="text"
                  value={onboardingGoal}
                  onChange={(e) => setOnboardingGoal(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>

              <button
                type="button"
                disabled={savingOnboarding}
                onClick={() => void handleCompleteOnboarding()}
                className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg transition-colors"
              >
                {savingOnboarding ? 'Saving Profile...' : 'Enter MindTrace AI Workspace'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
