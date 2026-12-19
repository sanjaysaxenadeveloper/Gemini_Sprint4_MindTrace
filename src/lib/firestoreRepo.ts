import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase.ts';
import type { SupportedLanguage } from './i18n.ts';

export type UserRole = 'student' | 'parent' | 'teacher' | 'institution_admin' | 'super_admin';

export interface UserProfileDoc {
  uid: string;
  displayName: string;
  role: UserRole;
  grade: string;
  schoolName: string;
  institutionId: string;
  subjects: string[];
  preferredLanguage: SupportedLanguage;
  academicGoal: string;
  xp: number;
  streakDays: number;
  dailyGoalMinutes: number;
  weeklyGoalMinutes: number;
  planTier: 'free' | 'premium' | 'institution';
  onboardingCompleted: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface UserPrivateInfoDoc {
  uid: string;
  email: string;
  guardianLinkCode: string;
  consentGranted: boolean;
  highContrast: boolean;
  fontScale: 'normal' | 'large' | 'xlarge';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SolutionStepItem {
  step_number: number;
  student_work: string;
  is_valid: boolean;
  explanation: string;
}

export interface SolutionAnalysisDoc {
  id: string;
  studentUid: string;
  institutionId: string;
  subject: string;
  topic: string;
  conceptId: string;
  questionText: string;
  studentWorkText: string;
  inputModality: 'handwriting' | 'text' | 'equation' | 'pdf' | 'voice' | 'diagram';
  isCorrect: boolean;
  firstIncorrectStep: number;
  errorCategory: string;
  confidence: number;
  steps: SolutionStepItem[];
  possibleMisconceptions: string[];
  recommendedIntervention: string;
  nextAction: string;
  deterministicCheckNote: string;
  teacherOverrideScore: number;
  teacherFeedback: string;
  status: 'evaluated' | 'reviewed';
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface MisconceptionDoc {
  id: string;
  studentUid: string;
  institutionId: string;
  subject: string;
  category: string;
  conceptId: string;
  title: string;
  description: string;
  status: 'suspected' | 'under_investigation' | 'confirmed' | 'intervention_in_progress' | 'resolved' | 'reappeared';
  severity: 'low' | 'medium' | 'high';
  frequency: number;
  confidence: number;
  lastObservedQuestion: string;
  diagnosticPrompt: string;
  interventionSummary: string;
  verificationPassed: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ConceptMasteryDoc {
  id: string;
  studentUid: string;
  institutionId: string;
  conceptId: string;
  subject: string;
  topic: string;
  subtopic: string;
  masteryScore: number;
  evidenceCount: number;
  status: 'locked' | 'needs_foundation' | 'learning' | 'proficient' | 'mastered';
  revisionRecommended: boolean;
  lastPracticedLabel: string;
}

export interface PracticeSessionDoc {
  id: string;
  studentUid: string;
  institutionId: string;
  subject: string;
  topic: string;
  conceptId: string;
  difficulty: 'beginner' | 'easy' | 'intermediate' | 'advanced' | 'expert';
  questionType: 'mcq' | 'numerical' | 'short_answer' | 'conceptual';
  targetMisconceptionId: string;
  totalQuestions: number;
  correctCount: number;
  hintsUsed: number;
  avgTimeSeconds: number;
  selfConfidence: number;
  xpEarned: number;
  status: 'in_progress' | 'completed';
  createdAt?: Timestamp;
}

export interface StudyPlanDoc {
  id: string;
  studentUid: string;
  title: string;
  horizon: 'daily' | 'weekly' | 'monthly';
  subject: string;
  conceptId: string;
  objective: string;
  prerequisiteConceptId: string;
  durationMinutes: number;
  difficulty: 'beginner' | 'easy' | 'intermediate' | 'advanced' | 'expert';
  activityType: 'lesson' | 'practice' | 'revision' | 'assessment';
  dueDateLabel: string;
  status: 'pending' | 'in_progress' | 'completed';
}

export interface AssessmentDoc {
  id: string;
  creatorUid: string;
  institutionId: string;
  title: string;
  subject: string;
  grade: string;
  durationMinutes: number;
  maxMarks: number;
  questionCount: number;
  negativeMarking: boolean;
  passingPercent: number;
  questions: Array<{
    id: string;
    prompt: string;
    questionType: string;
    options: string[];
    correctAnswer: string;
    hint: string;
    explanation: string;
    marks: number;
  }>;
  visibility: 'public' | 'institution';
}

export interface AssessmentAttemptDoc {
  id: string;
  assessmentId: string;
  studentUid: string;
  studentName: string;
  institutionId: string;
  subject: string;
  title: string;
  score: number;
  maxMarks: number;
  accuracyPercent: number;
  timeTakenSeconds: number;
  readinessEstimate: number;
  answersSummary: Array<{
    questionId: string;
    prompt: string;
    studentResponse: string;
    correctAnswer: string;
    awardedMarks: number;
    maxMarks: number;
    feedback: string;
    needsTeacherReview: boolean;
  }>;
  teacherReviewed: boolean;
  teacherComment: string;
  status: 'submitted' | 'graded';
}

export function makeSafeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export async function ensureUserAccountInitialized(params: {
  uid: string;
  displayName: string;
  email: string;
}): Promise<{ profile: UserProfileDoc; privateInfo: UserPrivateInfoDoc }> {
  const userRef = doc(db, 'users', params.uid);
  const privRef = doc(db, 'users', params.uid, 'private', 'info');

  let profileSnap;
  try {
    profileSnap = await getDoc(userRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${params.uid}`);
  }

  let profile: UserProfileDoc;
  if (!profileSnap.exists()) {
    const initialProfile: Omit<UserProfileDoc, 'createdAt' | 'updatedAt'> = {
      uid: params.uid,
      displayName: (params.displayName || 'MindTrace Learner').slice(0, 100),
      role: 'student',
      grade: 'Class 10',
      schoolName: 'Delhi Public Academy',
      institutionId: 'inst_mindtrace_academy',
      subjects: ['Mathematics', 'Science'],
      preferredLanguage: 'en',
      academicGoal: 'Master Class 10 Algebra, Quadratics & Electricity with zero conceptual gaps',
      xp: 120,
      streakDays: 1,
      dailyGoalMinutes: 45,
      weeklyGoalMinutes: 270,
      planTier: 'free',
      onboardingCompleted: false,
    };
    try {
      await setDoc(userRef, {
        ...initialProfile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${params.uid}`);
    }
    profile = initialProfile;
  } else {
    profile = profileSnap.data() as UserProfileDoc;
  }

  let privSnap;
  try {
    privSnap = await getDoc(privRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${params.uid}/private/info`);
  }

  let privateInfo: UserPrivateInfoDoc;
  if (!privSnap.exists()) {
    const code = `MT-${params.uid.slice(0, 6).toUpperCase()}`;
    const initialPriv: Omit<UserPrivateInfoDoc, 'createdAt' | 'updatedAt'> = {
      uid: params.uid,
      email: (params.email || '').slice(0, 254),
      guardianLinkCode: code,
      consentGranted: true,
      highContrast: false,
      fontScale: 'normal',
    };
    try {
      await setDoc(privRef, {
        ...initialPriv,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${params.uid}/private/info`);
    }
    privateInfo = initialPriv;
  } else {
    privateInfo = privSnap.data() as UserPrivateInfoDoc;
  }

  return { profile, privateInfo };
}

export async function updateUserProfileFields(
  uid: string,
  updates: Partial<
    Pick<
      UserProfileDoc,
      | 'displayName'
      | 'grade'
      | 'schoolName'
      | 'institutionId'
      | 'subjects'
      | 'preferredLanguage'
      | 'academicGoal'
      | 'xp'
      | 'streakDays'
      | 'dailyGoalMinutes'
      | 'weeklyGoalMinutes'
      | 'onboardingCompleted'
      | 'role'
      | 'planTier'
    >
  >
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function updateUserPrivatePrefs(
  uid: string,
  updates: Partial<Pick<UserPrivateInfoDoc, 'consentGranted' | 'highContrast' | 'fontScale'>>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid, 'private', 'info'), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}/private/info`);
  }
}

export async function fetchStudentLearningBundle(studentUid: string) {
  const [analysesSnap, misconceptionsSnap, masterySnap, practiceSnap, plansSnap, attemptsSnap] =
    await Promise.all([
      getDocs(query(collection(db, 'solution_analyses'), where('studentUid', '==', studentUid), limit(25))).catch(
        (e) => handleFirestoreError(e, OperationType.LIST, 'solution_analyses')
      ),
      getDocs(query(collection(db, 'misconceptions'), where('studentUid', '==', studentUid), limit(25))).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, 'misconceptions')
      ),
      getDocs(query(collection(db, 'concept_mastery'), where('studentUid', '==', studentUid), limit(30))).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, 'concept_mastery')
      ),
      getDocs(query(collection(db, 'practice_sessions'), where('studentUid', '==', studentUid), limit(25))).catch(
        (e) => handleFirestoreError(e, OperationType.LIST, 'practice_sessions')
      ),
      getDocs(query(collection(db, 'study_plans'), where('studentUid', '==', studentUid), limit(25))).catch((e) =>
        handleFirestoreError(e, OperationType.LIST, 'study_plans')
      ),
      getDocs(query(collection(db, 'assessment_attempts'), where('studentUid', '==', studentUid), limit(20))).catch(
        (e) => handleFirestoreError(e, OperationType.LIST, 'assessment_attempts')
      ),
    ]);

  return {
    analyses: analysesSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SolutionAnalysisDoc, 'id'>) })),
    misconceptions: misconceptionsSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<MisconceptionDoc, 'id'>),
    })),
    mastery: masterySnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ConceptMasteryDoc, 'id'>) })),
    practiceSessions: practiceSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<PracticeSessionDoc, 'id'>),
    })),
    studyPlans: plansSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StudyPlanDoc, 'id'>) })),
    assessmentAttempts: attemptsSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<AssessmentAttemptDoc, 'id'>),
    })),
  };
}

export async function logAuditEvent(params: {
  actorUid: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
}): Promise<void> {
  const id = makeSafeId('audit');
  try {
    await setDoc(doc(db, 'audit_logs', id), {
      actorUid: params.actorUid,
      actorRole: params.actorRole.slice(0, 40),
      action: params.action.slice(0, 120),
      targetType: params.targetType.slice(0, 60),
      targetId: params.targetId.slice(0, 128),
      summary: params.summary.slice(0, 500),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `audit_logs/${id}`);
  }
}

/**
 * Explicit user-triggered demonstration dataset seeder (<= 8 compact docs, never auto-triggered on mount).
 * Clearly marked with [Demo Sample] to distinguish sample records from user submissions.
 */
export async function seedDemonstrationWorkspace(profile: UserProfileDoc): Promise<void> {
  const uid = profile.uid;
  const instId = profile.institutionId || 'inst_mindtrace_academy';

  // 1. Seed 3 Concept Mastery nodes showing a missing foundational prerequisite
  const masteryNodes: Array<Omit<ConceptMasteryDoc, 'id'>> = [
    {
      studentUid: uid,
      institutionId: instId,
      conceptId: 'math_fractions_ratios',
      subject: 'Mathematics',
      topic: 'Fractions & Ratios',
      subtopic: 'Common Denominators & Proportional Scaling',
      masteryScore: 84,
      evidenceCount: 5,
      status: 'proficient',
      revisionRecommended: false,
      lastPracticedLabel: '2 days ago',
    },
    {
      studentUid: uid,
      institutionId: instId,
      conceptId: 'math_algebraic_expr',
      subject: 'Mathematics',
      topic: 'Algebra',
      subtopic: 'Algebraic Expressions & Identities',
      masteryScore: 42,
      evidenceCount: 3,
      status: 'needs_foundation',
      revisionRecommended: true,
      lastPracticedLabel: 'Yesterday',
    },
    {
      studentUid: uid,
      institutionId: instId,
      conceptId: 'sci_electricity_ohm',
      subject: 'Science',
      topic: 'Electricity',
      subtopic: "Ohm's Law & Series/Parallel Circuits",
      masteryScore: 68,
      evidenceCount: 4,
      status: 'learning',
      revisionRecommended: false,
      lastPracticedLabel: 'Today',
    },
  ];

  for (const m of masteryNodes) {
    const docId = `${uid}_${m.conceptId}`;
    try {
      await setDoc(doc(db, 'concept_mastery', docId), {
        ...m,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (e) {
      handleFirestoreError(e, OperationType.WRITE, `concept_mastery/${docId}`);
    }
  }

  // 2. Seed 1 Tracked Misconception ([Demo Sample])
  const miscId = `${uid}_demo_binomial`;
  try {
    await setDoc(doc(db, 'misconceptions', miscId), {
      studentUid: uid,
      institutionId: instId,
      subject: 'Mathematics',
      category: 'Algebra',
      conceptId: 'math_algebraic_expr',
      title: "[Demo Sample] Freshman's Dream Binomial Expansion",
      description: 'Omitted the middle 2ab cross-term when expanding (x + 4)^2, writing x^2 + 16.',
      status: 'under_investigation',
      severity: 'medium',
      frequency: 1,
      confidence: 0.89,
      lastObservedQuestion: 'Expand and simplify (x + 4)^2 = 25',
      diagnosticPrompt: 'If a = 3 and b = 4, compare (3 + 4)^2 with 3^2 + 4^2. Why do they differ by 24?',
      interventionSummary: 'Visual area-model breakdown of a square of side (a + b).',
      verificationPassed: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (e) {
    handleFirestoreError(e, OperationType.WRITE, `misconceptions/${miscId}`);
  }

  // 3. Seed 2 Study Plan items
  const plan1Id = `${uid}_plan_alg`;
  try {
    await setDoc(doc(db, 'study_plans', plan1Id), {
      studentUid: uid,
      title: '[Demo Sample] Area Model for (a + b)^2 Binomial Identities',
      horizon: 'daily',
      subject: 'Mathematics',
      conceptId: 'math_algebraic_expr',
      objective: 'Eliminate missing 2ab cross-term errors before advancing to Quadratic Equations.',
      prerequisiteConceptId: 'math_fractions_ratios',
      durationMinutes: 25,
      difficulty: 'intermediate',
      activityType: 'practice',
      dueDateLabel: 'Today · 6:00 PM',
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (e) {
    handleFirestoreError(e, OperationType.WRITE, `study_plans/${plan1Id}`);
  }

  // 4. Seed 1 Practice Session for analytics chart
  const pracId = `${uid}_prac_demo1`;
  try {
    await setDoc(doc(db, 'practice_sessions', pracId), {
      studentUid: uid,
      institutionId: instId,
      subject: 'Science',
      topic: 'Electricity',
      conceptId: 'sci_electricity_ohm',
      difficulty: 'intermediate',
      questionType: 'numerical',
      targetMisconceptionId: '',
      totalQuestions: 5,
      correctCount: 4,
      hintsUsed: 1,
      avgTimeSeconds: 48,
      selfConfidence: 4,
      xpEarned: 60,
      status: 'completed',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (e) {
    handleFirestoreError(e, OperationType.WRITE, `practice_sessions/${pracId}`);
  }

  // 5. Seed 1 Public Mock Assessment
  const examId = `exam_cbse10_foundation`;
  try {
    await setDoc(doc(db, 'assessments', examId), {
      creatorUid: uid,
      institutionId: instId,
      title: '[Demo Sample] Class 10 Algebra & Electricity Diagnostic Mock',
      subject: 'Mathematics',
      grade: 'Class 10',
      durationMinutes: 15,
      maxMarks: 12,
      questionCount: 3,
      negativeMarking: false,
      passingPercent: 60,
      visibility: 'public',
      questions: [
        {
          id: 'dq1',
          prompt: 'Expand $(x + 5)^2$ completely.',
          questionType: 'mcq',
          options: ['x^2 + 25', 'x^2 + 10x + 25', 'x^2 + 5x + 25', '2x + 10'],
          correctAnswer: 'x^2 + 10x + 25',
          hint: 'Use (a + b)^2 = a^2 + 2ab + b^2.',
          explanation: '(x + 5)^2 = x^2 + 2(x)(5) + 5^2 = x^2 + 10x + 25.',
          marks: 4,
        },
        {
          id: 'dq2',
          prompt: 'Solve for x: 3x - 7 = 14',
          questionType: 'numerical',
          options: [],
          correctAnswer: '7',
          hint: 'Transpose -7 to the right-hand side by adding 7 to both sides.',
          explanation: '3x = 14 + 7 = 21, therefore x = 7.',
          marks: 4,
        },
        {
          id: 'dq3',
          prompt: 'Explain why $(a + b)^2$ is generally not equal to $a^2 + b^2$ for non-zero numbers.',
          questionType: 'short_answer',
          options: [],
          correctAnswer: 'Multiplying (a+b)(a+b) by distributive law yields a^2 + ab + ba + b^2 = a^2 + 2ab + b^2; the 2ab cross-term is non-zero whenever both a and b are non-zero.',
          hint: 'Apply the distributive property (a + b)(a + b).',
          explanation: 'By distribution, two cross-product rectangles of area ab each are formed alongside a^2 and b^2.',
          marks: 4,
        },
      ],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (e) {
    handleFirestoreError(e, OperationType.WRITE, `assessments/${examId}`);
  }
}
