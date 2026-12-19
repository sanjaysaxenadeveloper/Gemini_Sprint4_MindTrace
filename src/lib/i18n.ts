export type SupportedLanguage = 'en' | 'hi' | 'hinglish';

export const UI_COPY: Record<
  SupportedLanguage,
  {
    tagline: string;
    welcomeBack: string;
    analyzeSolution: string;
    aiTutor: string;
    adaptivePractice: string;
    knowledgeGraph: string;
    learningDna: string;
    assessments: string;
    contentStudio: string;
    personalTextbook: string;
    studyPlanner: string;
    collaborativeHub: string;
    streakLabel: string;
    masteryLabel: string;
    activeMisconceptions: string;
  }
> = {
  en: {
    tagline: 'Understand the Thinking. Transform the Learning.',
    welcomeBack: 'Welcome back',
    analyzeSolution: 'Solution Analyzer',
    aiTutor: 'AI Tutor',
    adaptivePractice: 'Adaptive Practice',
    knowledgeGraph: 'Knowledge Graph',
    learningDna: 'Learning DNA',
    assessments: 'Assessments & Exams',
    contentStudio: 'Content Studio',
    personalTextbook: 'Personal Textbook',
    studyPlanner: 'Learning Path & Planner',
    collaborativeHub: 'Collaborative Groups',
    streakLabel: 'Day Streak',
    masteryLabel: 'Concept Mastery',
    activeMisconceptions: 'Tracked Misconceptions',
  },
  hi: {
    tagline: 'सोच को समझें। सीखने को बदलें।',
    welcomeBack: 'वापसी पर स्वागत है',
    analyzeSolution: 'समाधान विश्लेषक',
    aiTutor: 'एआई ट्यूटर',
    adaptivePractice: 'अनुकूली अभ्यास',
    knowledgeGraph: 'ज्ञान ग्राफ',
    learningDna: 'लर्निंग डीएनए',
    assessments: 'परीक्षा और मूल्यांकन',
    contentStudio: 'कंटेंट स्टूडियो',
    personalTextbook: 'व्यक्तिगत पाठ्यपुस्तक',
    studyPlanner: 'अध्ययन योजना',
    collaborativeHub: 'सहयोगी समूह',
    streakLabel: 'दिन की निरंतरता',
    masteryLabel: 'अवधारणा दक्षता',
    activeMisconceptions: 'पहचानी गई भ्रांतियाँ',
  },
  hinglish: {
    tagline: 'Soch ko Samjho. Learning ko Transform Karo.',
    welcomeBack: 'Welcome back',
    analyzeSolution: 'Solution Analyzer',
    aiTutor: 'AI Doubt & Socratic Tutor',
    adaptivePractice: 'Smart Practice',
    knowledgeGraph: 'Concept Graph',
    learningDna: 'Learning DNA',
    assessments: 'Mock Tests & Exams',
    contentStudio: 'Notes & Flashcard Studio',
    personalTextbook: 'My Textbook (RAG)',
    studyPlanner: 'Study Roadmap',
    collaborativeHub: 'Peer Study Groups',
    streakLabel: 'Day Streak',
    masteryLabel: 'Overall Mastery',
    activeMisconceptions: 'Active Misconceptions',
  },
};
