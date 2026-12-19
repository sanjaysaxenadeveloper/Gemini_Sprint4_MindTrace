import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, signInWithGooglePopup, signOutUser } from '../lib/firebase.ts';
import {
  ensureUserAccountInitialized,
  fetchStudentLearningBundle,
  updateUserPrivatePrefs,
  updateUserProfileFields,
  type AssessmentAttemptDoc,
  type ConceptMasteryDoc,
  type MisconceptionDoc,
  type PracticeSessionDoc,
  type SolutionAnalysisDoc,
  type StudyPlanDoc,
  type UserPrivateInfoDoc,
  type UserProfileDoc,
  type UserRole,
} from '../lib/firestoreRepo.ts';
import type { SupportedLanguage } from '../lib/i18n.ts';

interface AppContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  profile: UserProfileDoc | null;
  privateInfo: UserPrivateInfoDoc | null;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  language: SupportedLanguage;
  setLanguage: (lang: SupportedLanguage) => Promise<void>;
  isBootstrappedAdmin: boolean;
  analyses: SolutionAnalysisDoc[];
  misconceptions: MisconceptionDoc[];
  mastery: ConceptMasteryDoc[];
  practiceSessions: PracticeSessionDoc[];
  studyPlans: StudyPlanDoc[];
  assessmentAttempts: AssessmentAttemptDoc[];
  loadingBundle: boolean;
  authError: string | null;
  signIn: () => Promise<void>;
  logOut: () => Promise<void>;
  refreshBundle: () => Promise<void>;
  updateProfile: (updates: Partial<UserProfileDoc>) => Promise<void>;
  updatePrivate: (updates: Partial<UserPrivateInfoDoc>) => Promise<void>;
  switchAdminRolePreview: (role: UserRole) => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfileDoc | null>(null);
  const [privateInfo, setPrivateInfo] = useState<UserPrivateInfoDoc | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [loadingBundle, setLoadingBundle] = useState(false);

  const [analyses, setAnalyses] = useState<SolutionAnalysisDoc[]>([]);
  const [misconceptions, setMisconceptions] = useState<MisconceptionDoc[]>([]);
  const [mastery, setMastery] = useState<ConceptMasteryDoc[]>([]);
  const [practiceSessions, setPracticeSessions] = useState<PracticeSessionDoc[]>([]);
  const [studyPlans, setStudyPlans] = useState<StudyPlanDoc[]>([]);
  const [assessmentAttempts, setAssessmentAttempts] = useState<AssessmentAttemptDoc[]>([]);

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('mindtrace_theme');
    return saved === 'dark' ? 'dark' : 'light';
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('mindtrace_theme', theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const loadStudentBundle = useCallback(async (uid: string) => {
    setLoadingBundle(true);
    try {
      const bundle = await fetchStudentLearningBundle(uid);
      setAnalyses(bundle.analyses);
      setMisconceptions(bundle.misconceptions);
      setMastery(bundle.mastery);
      setPracticeSessions(bundle.practiceSessions);
      setStudyPlans(bundle.studyPlans);
      setAssessmentAttempts(bundle.assessmentAttempts);
    } catch (err) {
      console.error('[MindTrace] Failed loading learning bundle:', err);
    } finally {
      setLoadingBundle(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setProfile(null);
        setPrivateInfo(null);
        setAnalyses([]);
        setMisconceptions([]);
        setMastery([]);
        setPracticeSessions([]);
        setStudyPlans([]);
        setAssessmentAttempts([]);
        setAuthReady(true);
        return;
      }

      try {
        setAuthError(null);
        const { profile: loadedProfile, privateInfo: loadedPrivate } =
          await ensureUserAccountInitialized({
            uid: user.uid,
            displayName: user.displayName || 'Student Learner',
            email: user.email || '',
          });
        setProfile(loadedProfile);
        setPrivateInfo(loadedPrivate);
        await loadStudentBundle(user.uid);
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Failed to initialize profile');
      } finally {
        setAuthReady(true);
      }
    });
    return unsubscribe;
  }, [loadStudentBundle]);

  const signIn = useCallback(async () => {
    try {
      setAuthError(null);
      await signInWithGooglePopup();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in was cancelled or failed.');
    }
  }, []);

  const logOut = useCallback(async () => {
    await signOutUser();
  }, []);

  const refreshBundle = useCallback(async () => {
    if (!firebaseUser) return;
    await loadStudentBundle(firebaseUser.uid);
  }, [firebaseUser, loadStudentBundle]);

  const updateProfile = useCallback(
    async (updates: Partial<UserProfileDoc>) => {
      if (!firebaseUser || !profile) return;
      await updateUserProfileFields(firebaseUser.uid, updates);
      setProfile((prev) => (prev ? { ...prev, ...updates } : prev));
    },
    [firebaseUser, profile]
  );

  const updatePrivate = useCallback(
    async (updates: Partial<UserPrivateInfoDoc>) => {
      if (!firebaseUser || !privateInfo) return;
      await updateUserPrivatePrefs(firebaseUser.uid, updates);
      setPrivateInfo((prev) => (prev ? { ...prev, ...updates } : prev));
    },
    [firebaseUser, privateInfo]
  );

  const setLanguage = useCallback(
    async (lang: SupportedLanguage) => {
      if (firebaseUser && profile) {
        await updateProfile({ preferredLanguage: lang });
      }
    },
    [firebaseUser, profile, updateProfile]
  );

  const isBootstrappedAdmin = Boolean(
    firebaseUser?.emailVerified &&
      (firebaseUser?.email === 'devstar4813@gcplab.me' || profile?.role === 'super_admin')
  );

  const switchAdminRolePreview = useCallback(
    async (role: UserRole) => {
      if (!firebaseUser || !profile) return;
      await updateUserProfileFields(firebaseUser.uid, { role });
      setProfile((prev) => (prev ? { ...prev, role } : prev));
    },
    [firebaseUser, profile]
  );

  const value = useMemo<AppContextValue>(
    () => ({
      authReady,
      firebaseUser,
      profile,
      privateInfo,
      theme,
      toggleTheme,
      language: profile?.preferredLanguage ?? 'en',
      setLanguage,
      isBootstrappedAdmin,
      analyses,
      misconceptions,
      mastery,
      practiceSessions,
      studyPlans,
      assessmentAttempts,
      loadingBundle,
      authError,
      signIn,
      logOut,
      refreshBundle,
      updateProfile,
      updatePrivate,
      switchAdminRolePreview,
    }),
    [
      authReady,
      firebaseUser,
      profile,
      privateInfo,
      theme,
      toggleTheme,
      setLanguage,
      isBootstrappedAdmin,
      analyses,
      misconceptions,
      mastery,
      practiceSessions,
      studyPlans,
      assessmentAttempts,
      loadingBundle,
      authError,
      signIn,
      logOut,
      refreshBundle,
      updateProfile,
      updatePrivate,
      switchAdminRolePreview,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
