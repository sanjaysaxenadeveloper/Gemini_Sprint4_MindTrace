import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2, Compass, HelpCircle, X } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import type { SupportedLanguage } from '../lib/i18n.ts';

export interface GuidedTourStep {
  id: string;
  route: string;
  targetAttr: string;
  title: Record<SupportedLanguage, string>;
  body: Record<SupportedLanguage, string>;
  learningTip: Record<SupportedLanguage, string>;
}

export const STUDENT_TOUR_STEPS: GuidedTourStep[] = [
  {
    id: 'step-kpis',
    route: '/app/dashboard',
    targetAttr: 'tour-dashboard-kpis',
    title: {
      en: '01. Your Thinking & Mastery Snapshot',
      hi: '01. आपकी सोच और कॉन्सेप्ट मास्टरी का सारांश',
      hinglish: '01. Aapka Thinking & Concept Mastery Snapshot',
    },
    body: {
      en: 'Unlike traditional apps that only count test marks, MindTrace tracks your Concept Mastery %, Active Misconceptions, step analyses, and daily study streak.',
      hi: 'केवल टेस्ट अंक गिनने के बजाय, MindTrace आपकी कॉन्सेप्ट मास्टरी %, सक्रिय गलतफहमियों (Misconceptions) और दैनिक अभ्यास स्ट्रीक को ट्रैक करता है।',
      hinglish: 'Sirf final marks count karne ke bajay, MindTrace aapki Concept Mastery %, Active Misconceptions aur daily streak ko real-time mein track karta hai.',
    },
    learningTip: {
      en: 'Goal: Reduce Active Misconceptions to 0 by verifying each concept through step-by-step work.',
      hi: 'लक्ष्य: प्रत्येक कॉन्सेप्ट को चरण-दर-चरण हल करके सक्रिय गलतफहमियों को 0 तक लाएँ।',
      hinglish: 'Tip: Step-by-step solutions aur targeted practice se Active Misconceptions ko 0 par layein.',
    },
  },
  {
    id: 'step-actions',
    route: '/app/dashboard',
    targetAttr: 'tour-dashboard-actions',
    title: {
      en: '02. Eight Specialized Learning Tools',
      hi: '02. आठ विशेष एआई लर्निंग टूल्स',
      hinglish: '02. Eight Specialized Learning Tools',
    },
    body: {
      en: 'Jump directly to uploading a homework solution, chatting with the AI Tutor, practicing weak concepts, taking timed mock exams, or querying your own textbook.',
      hi: 'यहाँ से सीधे अपना हल अपलोड करें, एआई ट्यूटर से पूछें, कमजोर अध्यायों का अभ्यास करें, या अपनी पाठ्यपुस्तक से प्रश्न पूछें।',
      hinglish: 'Yahan se direct apna homework upload karein, AI Tutor se baat karein, weak topics practice karein, ya apni textbook upload karke doubts poochein.',
    },
    learningTip: {
      en: 'New here? You can also load the [Demo Sample] dataset on the dashboard to explore populated charts right away.',
      hi: 'नए उपयोगकर्ता डैशबोर्ड पर [Demo Sample] बटन दबाकर तुरंत उदाहरण डेटा देख सकते हैं।',
      hinglish: 'First time explore kar rahe hain toh [Demo Sample] button se instant sample data bhi dekh sakte hain.',
    },
  },
  {
    id: 'step-analyzer',
    route: '/app/analyzer',
    targetAttr: 'tour-analyzer-input',
    title: {
      en: '03. Step-by-Step Multimodal Solution Analyzer',
      hi: '03. चरण-दर-चरण सॉल्यूशन एनालाइज़र',
      hinglish: '03. Step-by-Step Multimodal Solution Analyzer',
    },
    body: {
      en: 'Upload a photo of your notebook, attach a PDF, record your voice explanation, or type equations. MindTrace combines mathjs symbolic checks with Gemini reasoning to pinpoint the exact first step where an error began.',
      hi: 'अपनी कॉपी की फोटो अपलोड करें, आवाज़ रिकॉर्ड करें या समीकरण टाइप करें। MindTrace ठीक उस पहले चरण को पकड़ता है जहाँ गलती शुरू हुई।',
      hinglish: 'Apni notebook ki photo upload karein, voice बोलकर samjhayein, ya steps type karein—MindTrace exact pehla incorrect step pakadta hai.',
    },
    learningTip: {
      en: 'Always write intermediate steps! Even when an answer is wrong, MindTrace credits every valid step before the mistake.',
      hi: 'हमेशा बीच के सभी चरण लिखें—गलती से पहले के हर सही चरण को MindTrace पहचानता है।',
      hinglish: 'Hamesha intermediate steps likhein taaki MindTrace careless slip aur conceptual gap mein farq bata sake.',
    },
  },
  {
    id: 'step-graph',
    route: '/app/knowledge-graph',
    targetAttr: 'tour-knowledge-graph',
    title: {
      en: '04. Prerequisite Knowledge Graph',
      hi: '04. पूर्व-आवश्यक (Prerequisite) नॉलेज ग्राफ़',
      hinglish: '04. Prerequisite Knowledge Graph',
    },
    body: {
      en: 'Struggling with Class 10 Quadratics or Ohm’s Law often traces back to an earlier chapter like Algebraic Identities or Fractions. Click any concept node to inspect upstream foundations.',
      hi: 'किसी कठिन अध्याय में अटकने का कारण अक्सर पिछली कक्षा का कोई आधारभूत कॉन्सेप्ट होता है। किसी भी नोड पर क्लिक करके उसकी नींव जांचें।',
      hinglish: 'Agar Quadratics ya Electricity mushkil lage, toh kisi bhi concept node par click karke dekhein kaunsa pichla foundation (<65%) weak hai.',
    },
    learningTip: {
      en: 'Repairing one amber prerequisite node (<65%) unlocks faster mastery across multiple advanced chapters.',
      hi: '65% से कम वाले आधारभूत कॉन्सेप्ट को सुधारने से आगे के कई अध्याय आसान हो जाते हैं।',
      hinglish: '65% se kam wale foundation topic ko pehle fix karne se aage ke chapters bahut fast samajh aate hain.',
    },
  },
  {
    id: 'step-tutor',
    route: '/app/tutor',
    targetAttr: 'tour-tutor-modes',
    title: {
      en: '05. 10-Mode Multilingual & Voice AI Tutor',
      hi: '05. 10-मोड बहुभाषी और वॉइस एआई ट्यूटर',
      hinglish: '05. 10-Mode Multilingual & Voice AI Tutor',
    },
    body: {
      en: 'Choose how you want to be taught: Socratic Mode asks guiding questions without spoiling answers, ELI10 simplifies tough ideas, Exam Prep focuses on board marking schemes, and Voice Mode speaks aloud.',
      hi: 'सुकराती (Socratic) मोड सीधे उत्तर बताने के बजाय संकेतों से सिखाता है, ELI10 सरल भाषा में समझाता है, और वॉइस मोड बोलकर मार्गदर्शन करता है।',
      hinglish: 'Socratic Mode bina answer spoil kiye hints deta hai, ELI10 simple examples deta hai, aur Voice Mode bolkar samjhata hai.',
    },
    learningTip: {
      en: 'Use Socratic Mode while solving homework so you build genuine exam intuition.',
      hi: 'होमवर्क करते समय Socratic Mode चुनें ताकि आपकी खुद हल करने की क्षमता बढ़े।',
      hinglish: 'Homework solve karte waqt Socratic Mode best hai kyunki yeh aapko khud sochne mein help karta hai.',
    },
  },
  {
    id: 'step-practice',
    route: '/app/practice',
    targetAttr: 'tour-practice-deck',
    title: {
      en: '06. Adaptive Practice & Misconception Verification',
      hi: '06. अनुकूली अभ्यास और सुधार सत्यापन',
      hinglish: '06. Adaptive Practice & Misconception Verification',
    },
    body: {
      en: 'Generate focused 4-question sets targeting a specific concept or misconception, rate your self-confidence, and use progressive hints only when stuck.',
      hi: 'किसी विशेष कॉन्सेप्ट या गलतफहमी पर केंद्रित अभ्यास सेट बनाएँ, अपना आत्मविश्वास दर्ज करें और आवश्यकता पड़ने पर ही संकेत (Hint) लें।',
      hinglish: 'Apne weak concept par 4-question set generate karein, confidence rate karein, aur zaroorat padne par hi progressive hint kholein.',
    },
    learningTip: {
      en: 'Scoring ≥75% on a targeted remedy set automatically verifies and marks that misconception as Resolved!',
      hi: 'लक्षित अभ्यास में ≥75% सटीकता प्राप्त करने पर वह गलतफहमी स्वचालित रूप से Resolved हो जाती है!',
      hinglish: 'Targeted practice mein ≥75% score karne par aapki tracked misconception automatically Verified Resolved ho jati hai!',
    },
  },
  {
    id: 'step-controls',
    route: '/app/dashboard',
    targetAttr: 'tour-header-controls',
    title: {
      en: '07. Language Switcher, Coachmarks & Replay',
      hi: '07. भाषा चयन, कोचमार्क्स और टूर रीप्ले',
      hinglish: '07. Language Switcher, Coachmarks & Replay',
    },
    body: {
      en: 'Switch between English, हिंदी, and Hinglish at any time from the top bar, toggle contextual "?" Coachmarks on any page, or click "Tour Guide" whenever you want a refresher.',
      hi: 'शीर्ष बार से कभी भी English, हिंदी या Hinglish चुनें, किसी भी पेज पर "?" कोचमार्क्स चालू करें, या दोबारा टूर चलाएँ।',
      hinglish: 'Top bar se kabhi bhi EN / हिंदी / Hinglish switch karein, "?" Coachmarks on karein, ya Tour Guide dubara chalayein.',
    },
    learningTip: {
      en: 'Keep Coachmarks ON during your first week—click any numbered "?" button on a card for instant tips.',
      hi: 'पहले सप्ताह कोचमार्क्स चालू रखें—किसी भी कार्ड पर "?" बटन दबाकर तुरंत सुझाव पाएँ।',
      hinglish: 'Shuruat mein Coachmarks ON rakhein—kisi bhi section ke "?" button par click karke instant help milegi.',
    },
  },
];

interface TourContextValue {
  isTourOpen: boolean;
  currentStepIndex: number;
  coachmarksEnabled: boolean;
  activeBeaconId: string | null;
  tourCompleted: boolean;
  welcomeDismissed: boolean;
  startTour: (startStep?: number) => void;
  closeTour: () => void;
  nextStep: () => void;
  prevStep: () => void;
  toggleCoachmarks: () => void;
  setActiveBeaconId: (id: string | null) => void;
  dismissWelcome: () => void;
}

const TourContext = createContext<TourContextValue | null>(null);

export function TourProvider({ children }: { children: ReactNode }) {
  const { profile, language } = useApp();
  const navigate = useNavigate();
  const location = useLocation();

  const uidKey = profile?.uid || 'guest';
  const [isTourOpen, setIsTourOpen] = useState(false);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);

  const [coachmarksEnabled, setCoachmarksEnabled] = useState<boolean>(() => {
    const saved = localStorage.getItem(`mindtrace_coachmarks_${uidKey}`);
    return saved === null ? true : saved === 'true';
  });

  const [tourCompleted, setTourCompleted] = useState<boolean>(() => {
    return localStorage.getItem(`mindtrace_tour_done_${uidKey}`) === 'true';
  });

  const [welcomeDismissed, setWelcomeDismissed] = useState<boolean>(() => {
    return localStorage.getItem(`mindtrace_welcome_dismissed_${uidKey}`) === 'true';
  });

  const [activeBeaconId, setActiveBeaconId] = useState<string | null>(null);

  useEffect(() => {
    const savedCoach = localStorage.getItem(`mindtrace_coachmarks_${uidKey}`);
    setCoachmarksEnabled(savedCoach === null ? true : savedCoach === 'true');
    setTourCompleted(localStorage.getItem(`mindtrace_tour_done_${uidKey}`) === 'true');
    setWelcomeDismissed(localStorage.getItem(`mindtrace_welcome_dismissed_${uidKey}`) === 'true');
  }, [uidKey]);

  // Close open beacon popover when changing routes
  useEffect(() => {
    setActiveBeaconId(null);
  }, [location.pathname]);

  const startTour = useCallback(
    (startStep = 0) => {
      const idx = Math.max(0, Math.min(STUDENT_TOUR_STEPS.length - 1, startStep));
      setActiveBeaconId(null);
      setCurrentStepIndex(idx);
      setIsTourOpen(true);
      const targetRoute = STUDENT_TOUR_STEPS[idx].route;
      if (location.pathname !== targetRoute) {
        navigate(targetRoute);
      }
    },
    [location.pathname, navigate]
  );

  const closeTour = useCallback(() => {
    setIsTourOpen(false);
  }, []);

  const finishTour = useCallback(() => {
    setIsTourOpen(false);
    setTourCompleted(true);
    localStorage.setItem(`mindtrace_tour_done_${uidKey}`, 'true');
  }, [uidKey]);

  const nextStep = useCallback(() => {
    if (currentStepIndex >= STUDENT_TOUR_STEPS.length - 1) {
      finishTour();
      return;
    }
    const nextIdx = currentStepIndex + 1;
    setCurrentStepIndex(nextIdx);
    const nextRoute = STUDENT_TOUR_STEPS[nextIdx].route;
    if (location.pathname !== nextRoute) {
      navigate(nextRoute);
    }
  }, [currentStepIndex, finishTour, location.pathname, navigate]);

  const prevStep = useCallback(() => {
    if (currentStepIndex <= 0) return;
    const prevIdx = currentStepIndex - 1;
    setCurrentStepIndex(prevIdx);
    const prevRoute = STUDENT_TOUR_STEPS[prevIdx].route;
    if (location.pathname !== prevRoute) {
      navigate(prevRoute);
    }
  }, [currentStepIndex, location.pathname, navigate]);

  const toggleCoachmarks = useCallback(() => {
    setCoachmarksEnabled((prev) => {
      const next = !prev;
      localStorage.setItem(`mindtrace_coachmarks_${uidKey}`, String(next));
      if (!next) setActiveBeaconId(null);
      return next;
    });
  }, [uidKey]);

  const dismissWelcome = useCallback(() => {
    setWelcomeDismissed(true);
    localStorage.setItem(`mindtrace_welcome_dismissed_${uidKey}`, 'true');
  }, [uidKey]);

  // Keyboard shortcuts while tour is active
  useEffect(() => {
    if (!isTourOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeTour();
      } else if (e.key === 'ArrowRight') {
        nextStep();
      } else if (e.key === 'ArrowLeft') {
        prevStep();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isTourOpen, closeTour, nextStep, prevStep]);

  const value = useMemo<TourContextValue>(
    () => ({
      isTourOpen,
      currentStepIndex,
      coachmarksEnabled,
      activeBeaconId,
      tourCompleted,
      welcomeDismissed,
      startTour,
      closeTour,
      nextStep,
      prevStep,
      toggleCoachmarks,
      setActiveBeaconId,
      dismissWelcome,
    }),
    [
      isTourOpen,
      currentStepIndex,
      coachmarksEnabled,
      activeBeaconId,
      tourCompleted,
      welcomeDismissed,
      startTour,
      closeTour,
      nextStep,
      prevStep,
      toggleCoachmarks,
      dismissWelcome,
    ]
  );

  return (
    <TourContext.Provider value={value}>
      {children}
      {isTourOpen && (
        <StudentTourSpotlightOverlay
          step={STUDENT_TOUR_STEPS[currentStepIndex]}
          stepIndex={currentStepIndex}
          totalSteps={STUDENT_TOUR_STEPS.length}
          language={language}
          onClose={closeTour}
          onNext={nextStep}
          onPrev={prevStep}
        />
      )}
    </TourContext.Provider>
  );
}

export function useTour() {
  const ctx = useContext(TourContext);
  if (!ctx) {
    throw new Error('useTour must be used within TourProvider');
  }
  return ctx;
}

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

function StudentTourSpotlightOverlay({
  step,
  stepIndex,
  totalSteps,
  language,
  onClose,
  onNext,
  onPrev,
}: {
  step: GuidedTourStep;
  stepIndex: number;
  totalSteps: number;
  language: SupportedLanguage;
  onClose: () => void;
  onNext: () => void;
  onPrev: () => void;
}) {
  const [targetRect, setTargetRect] = useState<SpotlightRect | null>(null);
  const [viewport, setViewport] = useState<{ w: number; h: number }>({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 800,
  });

  useEffect(() => {
    let rafId = 0;
    let attempts = 0;

    const measure = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
      const el = document.querySelector(`[data-tour="${step.targetAttr}"]`) as HTMLElement | null;
      if (el) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          setTargetRect({
            top: r.top,
            left: r.left,
            width: r.width,
            height: r.height,
          });
          return;
        }
      }
      setTargetRect(null);
      if (attempts < 15) {
        attempts += 1;
        rafId = window.setTimeout(measure, 80);
      }
    };

    const scrollTargetIntoView = () => {
      const el = document.querySelector(`[data-tour="${step.targetAttr}"]`) as HTMLElement | null;
      if (el) {
        const r = el.getBoundingClientRect();
        const outOfView = r.top < 72 || r.bottom > window.innerHeight - 72;
        if (outOfView) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }
      measure();
    };

    const initTimer = window.setTimeout(scrollTargetIntoView, 60);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);

    return () => {
      window.clearTimeout(initTimer);
      window.clearTimeout(rafId);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [step.targetAttr, step.route]);

  const pad = 8;
  const cutout = targetRect
    ? {
        x: Math.max(4, targetRect.left - pad),
        y: Math.max(4, targetRect.top - pad),
        w: Math.min(viewport.w - 8, targetRect.width + pad * 2),
        h: Math.min(viewport.h - 8, targetRect.height + pad * 2),
      }
    : null;

  // Compute clamped floating card coordinates so it never overflows the screen
  const cardWidth = Math.min(392, viewport.w - 32);
  let cardTop = Math.max(24, viewport.h / 2 - 140);
  let cardLeft = Math.max(16, viewport.w / 2 - cardWidth / 2);

  if (cutout) {
    const spaceBelow = viewport.h - (cutout.y + cutout.h);
    const spaceAbove = cutout.y;
    if (spaceBelow >= 250) {
      cardTop = cutout.y + cutout.h + 14;
    } else if (spaceAbove >= 250) {
      cardTop = Math.max(16, cutout.y - 248);
    } else {
      cardTop = Math.max(16, Math.min(viewport.h - 270, cutout.y + 16));
    }
    cardLeft = Math.max(16, Math.min(viewport.w - cardWidth - 16, cutout.x));
  }

  const isLastStep = stepIndex === totalSteps - 1;

  return (
    <div
      className="fixed inset-0 z-50"
      role="dialog"
      aria-modal="true"
      aria-label="MindTrace Student Tour Guide"
    >
      {/* SVG Spotlight Backdrop with Cutout */}
      <svg
        className="fixed inset-0 w-full h-full pointer-events-auto"
        onClick={onClose}
        aria-hidden="true"
      >
        <defs>
          <mask id="mindtrace-tour-spotlight-mask">
            <rect x="0" y="0" width="100%" height="100%" fill="white" />
            {cutout && (
              <rect
                x={cutout.x}
                y={cutout.y}
                width={cutout.w}
                height={cutout.h}
                rx="12"
                fill="black"
              />
            )}
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          fill="rgba(15, 23, 42, 0.62)"
          mask="url(#mindtrace-tour-spotlight-mask)"
        />
        {cutout && (
          <rect
            x={cutout.x}
            y={cutout.y}
            width={cutout.w}
            height={cutout.h}
            rx="12"
            fill="none"
            stroke="#6366f1"
            strokeWidth="2"
          />
        )}
      </svg>

      {/* Floating Coachmark Popover Card */}
      <div
        style={{
          top: `${Math.round(cardTop)}px`,
          left: `${Math.round(cardLeft)}px`,
          width: `${Math.round(cardWidth)}px`,
        }}
        className="fixed z-10 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl p-5 space-y-3.5"
      >
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2.5">
          <div className="flex items-center gap-2 text-xs font-medium text-indigo-600 dark:text-indigo-400">
            <Compass className="w-4 h-4 shrink-0" />
            <span className="font-mono tabular-nums">
              Step {stepIndex + 1} of {totalSteps} · Student Tour
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Close tour guide"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            {step.title[language]}
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
            {step.body[language]}
          </p>
        </div>

        <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs text-slate-700 dark:text-slate-300">
          {step.learningTip[language]}
        </div>

        {/* Step Progress Bar & Navigation Controls */}
        <div className="pt-1 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1" aria-hidden="true">
            {STUDENT_TOUR_STEPS.map((s, idx) => (
              <span
                key={s.id}
                className={`h-1.5 rounded-xs transition-opacity ${
                  idx === stepIndex
                    ? 'w-5 bg-indigo-600 dark:bg-indigo-400'
                    : idx < stepIndex
                    ? 'w-2.5 bg-indigo-300 dark:bg-indigo-800'
                    : 'w-2.5 bg-slate-200 dark:bg-slate-800'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            {stepIndex > 0 && (
              <button
                type="button"
                onClick={onPrev}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back
              </button>
            )}
            <button
              type="button"
              onClick={onNext}
              className="inline-flex items-center gap-1 px-3.5 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors"
            >
              {isLastStep ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Finish Tour
                </>
              ) : (
                <>
                  Next
                  <ArrowRight className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Contextual inline Coachmark Beacon button + anchored tip popover.
 * Appears on key student panels whenever `coachmarksEnabled` is true.
 */
export function CoachmarkBeacon({
  id,
  number,
  title,
  explanation,
  tip,
  align = 'right',
}: {
  id: string;
  number: number;
  title: string;
  explanation: string;
  tip?: string;
  align?: 'left' | 'right';
}) {
  const { coachmarksEnabled, activeBeaconId, setActiveBeaconId, startTour } = useTour();
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const isOpen = activeBeaconId === id;

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setActiveBeaconId(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isOpen, setActiveBeaconId]);

  if (!coachmarksEnabled) return null;

  return (
    <div ref={wrapperRef} className="relative inline-flex items-center">
      <button
        type="button"
        onClick={() => setActiveBeaconId(isOpen ? null : id)}
        aria-expanded={isOpen}
        aria-label={`Coachmark ${number}: ${title}`}
        className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-mono tabular-nums font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
          isOpen
            ? 'bg-indigo-600 text-white border-indigo-600'
            : 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/70'
        }`}
      >
        <HelpCircle className="w-3 h-3 shrink-0" />
        <span>Tip {number}</span>
      </button>

      {isOpen && (
        <div
          className={`absolute top-full mt-2 z-30 w-72 sm:w-80 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-lg p-4 text-left space-y-2.5 ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
          role="region"
          aria-label={title}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="text-xs font-semibold text-slate-900 dark:text-white">
              Coachmark {number} · {title}
            </div>
            <button
              type="button"
              onClick={() => setActiveBeaconId(null)}
              className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              aria-label="Close tip"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {explanation}
          </p>

          {tip && (
            <p className="text-[11px] text-indigo-700 dark:text-indigo-300 bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/60 rounded-lg px-2.5 py-2">
              {tip}
            </p>
          )}

          <div className="pt-1 flex items-center justify-between border-t border-slate-100 dark:border-slate-800 text-[11px]">
            <button
              type="button"
              onClick={() => {
                setActiveBeaconId(null);
                startTour(0);
              }}
              className="font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              Launch Full 7-Step Tour →
            </button>
            <button
              type="button"
              onClick={() => setActiveBeaconId(null)}
              className="text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
