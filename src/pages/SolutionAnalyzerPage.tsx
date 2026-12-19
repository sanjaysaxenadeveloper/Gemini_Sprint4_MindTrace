import { useRef, useState, type ChangeEvent } from 'react';
import { Link } from 'react-router-dom';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  Mic,
  Square,
  Upload,
  ArrowRight,
  GitBranch,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { apiFetch, db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import { makeSafeId } from '../lib/firestoreRepo.ts';
import { computeUpdatedMastery, findConceptById } from '../shared/curriculum.ts';
import { MathText } from '../components/MathText.tsx';
import { CoachmarkBeacon } from '../components/StudentTourGuide.tsx';

interface OrchestratedResponse {
  analysis: {
    question: string;
    student_answer: string;
    is_correct: boolean;
    concept_id: string;
    topic: string;
    steps: Array<{
      step_number: number;
      student_work: string;
      is_valid: boolean;
      explanation: string;
    }>;
    first_incorrect_step: number;
    error_category: string;
    possible_misconceptions: string[];
    confidence: number;
    recommended_intervention: string;
    next_action: string;
  };
  deterministicVerification: {
    performed: boolean;
    hasInconsistency: boolean;
    firstInconsistentLine: number | null;
    summaryNote: string;
  };
  misconceptionDiagnosis: {
    detected: boolean;
    matchedExistingTitle: string;
    title: string;
    category: string;
    description: string;
    recommendedStatus: 'suspected' | 'under_investigation' | 'confirmed' | 'reappeared' | 'resolved';
    severity: 'low' | 'medium' | 'high';
    frequencyDelta: number;
    diagnosticFollowUpQuestion: string;
    interventionSummary: string;
  } | null;
  knowledgeGraph: {
    concept: {
      conceptId: string;
      subject: string;
      topic: string;
      subtopic: string;
    };
    prerequisites: Array<{ conceptId: string; topic: string; subtopic: string }>;
    weakFoundations: Array<{ conceptId: string; topic: string; subtopic: string }>;
  };
  agentTrace: Array<{
    agentName: string;
    state: string;
    durationMs: number;
    summary: string;
  }>;
}

const DIAGNOSTIC_PRESETS = [
  {
    label: 'Class 10 Algebra (Binomial Error)',
    subject: 'Mathematics' as const,
    question: 'Expand and solve for x > 0: (x + 4)^2 = 25',
    work: 'Step 1: (x + 4)^2 = 25\nStep 2: x^2 + 16 = 25\nStep 3: x^2 = 9\nStep 4: x = 3',
  },
  {
    label: 'Class 8 Linear Equation (Sign Error)',
    subject: 'Mathematics' as const,
    question: 'Solve for x: 5x - 12 = 2x + 9',
    work: 'Step 1: 5x - 12 = 2x + 9\nStep 2: 5x + 2x = 9 - 12\nStep 3: 7x = -3\nStep 4: x = -3/7',
  },
  {
    label: 'Class 10 Electricity (Parallel Circuit)',
    subject: 'Science' as const,
    question: 'Two resistors R1 = 6 Ω and R2 = 3 Ω are connected in parallel across a 12 V battery. Find equivalent resistance R_eq and total current I.',
    work: 'Step 1: 1/R_eq = 1/6 + 1/3 = 1/6 + 2/6 = 3/6 = 0.5 Ω\nStep 2: So R_eq = 0.5 Ω\nStep 3: I = V / R_eq = 12 / 0.5 = 24 A',
  },
];

export function SolutionAnalyzerPage() {
  const {
    profile,
    language,
    misconceptions,
    mastery,
    refreshBundle,
    updateProfile,
  } = useApp();

  const [subject, setSubject] = useState<'Mathematics' | 'Science'>('Mathematics');
  const [modality, setModality] = useState<'handwriting' | 'text' | 'equation' | 'pdf' | 'voice' | 'diagram'>('text');
  const [questionText, setQuestionText] = useState('');
  const [studentWorkText, setStudentWorkText] = useState('');
  const [attachment, setAttachment] = useState<{
    mimeType: 'image/png' | 'image/jpeg' | 'image/webp' | 'application/pdf';
    base64Data: string;
    fileName: string;
    previewUrl?: string;
  } | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [recording, setRecording] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);

  const [analyzing, setAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<OrchestratedResponse | null>(null);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);

    const allowed = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'];
    if (!allowed.includes(file.type)) {
      setErrorMsg('Unsupported file format. Upload a PNG, JPG, WEBP image, or PDF document.');
      return;
    }
    if (file.size > 7 * 1024 * 1024) {
      setErrorMsg('File exceeds the 7 MB maximum upload size.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const base64 = dataUrl.split(',')[1] || '';
      setAttachment({
        mimeType: file.type as 'image/png' | 'image/jpeg' | 'image/webp' | 'application/pdf',
        base64Data: base64,
        fileName: file.name,
        previewUrl: file.type.startsWith('image/') ? dataUrl : undefined,
      });
      setModality(file.type === 'application/pdf' ? 'pdf' : 'handwriting');
    };
    reader.readAsDataURL(file);
  };

  const startCamera = async () => {
    setErrorMsg(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 60);
    } catch {
      setErrorMsg('Camera permission unavailable in this browser frame. Please use Image Upload instead.');
    }
  };

  const captureCameraFrame = () => {
    if (!videoRef.current) return;
    const canvas = document.createElement('canvas');
    canvas.width = videoRef.current.videoWidth || 960;
    canvas.height = videoRef.current.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    const base64 = dataUrl.split(',')[1] || '';
    setAttachment({
      mimeType: 'image/jpeg',
      base64Data: base64,
      fileName: 'camera_notebook_capture.jpg',
      previewUrl: dataUrl,
    });
    setModality('handwriting');
    stopCamera();
  };

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraActive(false);
  };

  const toggleVoiceRecording = async () => {
    if (recording) {
      mediaRecorderRef.current?.stop();
      setRecording(false);
      return;
    }

    setErrorMsg(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onload = async () => {
          const base64Audio = String(reader.result || '').split(',')[1] || '';
          try {
            const { transcript } = await apiFetch<{ transcript: string }>('/api/v1/tutor/transcribe', {
              base64Audio,
              mimeType: blob.type || 'audio/webm',
            });
            if (transcript) {
              setStudentWorkText((prev) => (prev ? `${prev}\n${transcript}` : transcript));
              setModality('voice');
            }
          } catch (err) {
            setErrorMsg(err instanceof Error ? err.message : 'Voice transcription failed.');
          }
        };
        reader.readAsDataURL(blob);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setErrorMsg('Microphone permission unavailable. Please type or upload your solution.');
    }
  };

  const insertMathSymbol = (snippet: string) => {
    setStudentWorkText((prev) => `${prev}${snippet}`);
    setModality('equation');
  };

  const handleAnalyzeSubmit = async () => {
    if (!profile) return;
    if (!attachment && (!questionText.trim() || !studentWorkText.trim())) {
      setErrorMsg('Please enter both the problem statement and your step-by-step solution, or upload an image/PDF of your notebook.');
      return;
    }

    setAnalyzing(true);
    setErrorMsg(null);

    try {
      const masteryMap: Record<string, number> = {};
      mastery.forEach((m) => {
        masteryMap[m.conceptId] = m.masteryScore;
      });

      const response = await apiFetch<OrchestratedResponse>('/api/v1/solutions/analyze', {
        questionText,
        studentWorkText,
        subject,
        grade: profile.grade || 'Class 10',
        language,
        inputModality: modality,
        attachment: attachment
          ? { mimeType: attachment.mimeType, base64Data: attachment.base64Data }
          : undefined,
        historicalMisconceptions: misconceptions.map((m) => ({
          id: m.id,
          title: m.title,
          category: m.category,
          conceptId: m.conceptId,
          status: m.status,
          frequency: m.frequency,
        })),
        masteryMap,
      });

      setResult(response);

      // 1. Persist Solution Analysis to Firestore
      const analysisId = makeSafeId('sol');
      const a = response.analysis;
      try {
        await setDoc(doc(db, 'solution_analyses', analysisId), {
          studentUid: profile.uid,
          institutionId: profile.institutionId || 'inst_mindtrace_academy',
          subject,
          topic: a.topic.slice(0, 120),
          conceptId: a.concept_id.slice(0, 80),
          questionText: a.question.slice(0, 2000),
          studentWorkText: a.student_answer.slice(0, 4000),
          inputModality: modality,
          isCorrect: a.is_correct,
          firstIncorrectStep: Math.max(0, a.first_incorrect_step || 0),
          errorCategory: (a.error_category || 'none').slice(0, 60),
          confidence: Math.max(0, Math.min(1, a.confidence || 0.85)),
          steps: a.steps.slice(0, 15),
          possibleMisconceptions: a.possible_misconceptions.slice(0, 8).map((s) => s.slice(0, 160)),
          recommendedIntervention: (a.recommended_intervention || '').slice(0, 1500),
          nextAction: (a.next_action || 'practice').slice(0, 60),
          deterministicCheckNote: response.deterministicVerification.summaryNote.slice(0, 500),
          teacherOverrideScore: -1,
          teacherFeedback: '',
          status: 'evaluated',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `solution_analyses/${analysisId}`);
      }

      // 2. Persist or Update Misconception Evidence
      const diag = response.misconceptionDiagnosis;
      if (diag && diag.detected) {
        const existingMatch = misconceptions.find(
          (m) =>
            m.title.toLowerCase() === diag.matchedExistingTitle?.toLowerCase() ||
            (m.conceptId === a.concept_id && m.category.toLowerCase() === diag.category.toLowerCase())
        );

        if (existingMatch) {
          try {
            await updateDoc(doc(db, 'misconceptions', existingMatch.id), {
              status: diag.recommendedStatus,
              severity: diag.severity,
              frequency: existingMatch.frequency + diag.frequencyDelta,
              confidence: Math.max(0, Math.min(1, a.confidence || 0.85)),
              lastObservedQuestion: a.question.slice(0, 1000),
              diagnosticPrompt: (diag.diagnosticFollowUpQuestion || existingMatch.diagnosticPrompt).slice(0, 1000),
              interventionSummary: (diag.interventionSummary || existingMatch.interventionSummary).slice(0, 1000),
              verificationPassed: diag.recommendedStatus === 'resolved',
              updatedAt: serverTimestamp(),
            });
          } catch (err) {
            handleFirestoreError(err, OperationType.UPDATE, `misconceptions/${existingMatch.id}`);
          }
        } else if (diag.recommendedStatus !== 'resolved') {
          const miscId = makeSafeId('misc');
          try {
            await setDoc(doc(db, 'misconceptions', miscId), {
              studentUid: profile.uid,
              institutionId: profile.institutionId || 'inst_mindtrace_academy',
              subject,
              category: (diag.category || a.error_category || 'Conceptual').slice(0, 80),
              conceptId: a.concept_id.slice(0, 80),
              title: diag.title.slice(0, 160),
              description: diag.description.slice(0, 1200),
              status: diag.recommendedStatus,
              severity: diag.severity,
              frequency: 1,
              confidence: Math.max(0, Math.min(1, a.confidence || 0.85)),
              lastObservedQuestion: a.question.slice(0, 1000),
              diagnosticPrompt: (diag.diagnosticFollowUpQuestion || '').slice(0, 1000),
              interventionSummary: (diag.interventionSummary || a.recommended_intervention).slice(0, 1000),
              verificationPassed: false,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } catch (err) {
            handleFirestoreError(err, OperationType.CREATE, `misconceptions/${miscId}`);
          }
        }
      }

      // 3. Update Knowledge Graph Concept Mastery
      const conceptMeta = findConceptById(a.concept_id) ?? response.knowledgeGraph.concept;
      const existingMastery = mastery.find((m) => m.conceptId === conceptMeta.conceptId);
      const validStepsCount = a.steps.filter((s) => s.is_valid).length;
      const stepAccuracy = a.is_correct ? 1 : validStepsCount / Math.max(1, a.steps.length);

      const updatedNode = computeUpdatedMastery({
        previousScore: existingMastery?.masteryScore ?? 45,
        evidenceCount: existingMastery?.evidenceCount ?? 0,
        accuracyRatio: stepAccuracy,
      });

      const masteryDocId = existingMastery?.id ?? `${profile.uid}_${conceptMeta.conceptId}`;
      if (existingMastery) {
        try {
          await updateDoc(doc(db, 'concept_mastery', masteryDocId), {
            masteryScore: updatedNode.masteryScore,
            evidenceCount: existingMastery.evidenceCount + 1,
            status: updatedNode.status,
            revisionRecommended: updatedNode.revisionRecommended,
            lastPracticedLabel: 'Just now',
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `concept_mastery/${masteryDocId}`);
        }
      } else {
        try {
          await setDoc(doc(db, 'concept_mastery', masteryDocId), {
            studentUid: profile.uid,
            institutionId: profile.institutionId || 'inst_mindtrace_academy',
            conceptId: conceptMeta.conceptId,
            subject,
            topic: conceptMeta.topic.slice(0, 120),
            subtopic: conceptMeta.subtopic.slice(0, 120),
            masteryScore: updatedNode.masteryScore,
            evidenceCount: 1,
            status: updatedNode.status,
            revisionRecommended: updatedNode.revisionRecommended,
            lastPracticedLabel: 'Just now',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `concept_mastery/${masteryDocId}`);
        }
      }

      // 4. Award Learning Progress XP
      await updateProfile({
        xp: (profile.xp ?? 0) + (a.is_correct ? 35 : 20),
      });
      await refreshBundle();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Solution analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
              Multimodal Solution Analyzer & Misconception Inspector
            </h1>
            <CoachmarkBeacon
              id="analyzer-guide"
              number={1}
              align="left"
              title="How Step-by-Step Verification Works"
              explanation="Write every intermediate line of your solution (or upload a clear notebook photo). MindTrace checks both mathematical equivalence (mathjs) and conceptual reasoning to highlight the exact first step where an error occurred."
              tip="Not sure what to test first? Click one of the Diagnostic Examples below!"
            />
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Upload handwritten notebook work, capture via camera, speak your reasoning, or type mathematical steps. MindTrace verifies every step and tracks underlying conceptual gaps.
          </p>
        </div>
      </div>

      {/* Diagnostic Presets for Quick Testing */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-slate-500 dark:text-slate-400 mr-1">Try Diagnostic Example:</span>
        {DIAGNOSTIC_PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            onClick={() => {
              setSubject(preset.subject);
              setQuestionText(preset.question);
              setStudentWorkText(preset.work);
              setModality('equation');
              setAttachment(null);
            }}
            className="px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-500 rounded-lg transition-colors"
          >
            {preset.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Zone: Multimodal Input Engine */}
        <div
          data-tour="tour-analyzer-input"
          className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {(['Mathematics', 'Science'] as const).map((subj) => (
                <button
                  key={subj}
                  type="button"
                  onClick={() => setSubject(subj)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                    subject === subj
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {subj}
                </button>
              ))}
            </div>

            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
              Mode: {modality}
            </span>
          </div>

          {/* Multimodal Capture Toolbar */}
          <div className="grid grid-cols-3 gap-2">
            <label className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 hover:border-indigo-500 rounded-lg cursor-pointer transition-colors">
              <Upload className="w-3.5 h-3.5 text-indigo-600" />
              <span>Image / PDF</span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,application/pdf"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>

            <button
              type="button"
              onClick={() => (cameraActive ? stopCamera() : void startCamera())}
              className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 hover:border-indigo-500 rounded-lg transition-colors"
            >
              <Camera className="w-3.5 h-3.5 text-indigo-600" />
              <span>{cameraActive ? 'Close Cam' : 'Camera'}</span>
            </button>

            <button
              type="button"
              onClick={() => void toggleVoiceRecording()}
              className={`flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium border rounded-lg transition-colors ${
                recording
                  ? 'bg-red-50 dark:bg-red-950/50 border-red-400 text-red-700 dark:text-red-300'
                  : 'bg-slate-50 dark:bg-slate-950 border-slate-300 dark:border-slate-700 hover:border-indigo-500'
              }`}
            >
              {recording ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5 text-indigo-600" />}
              <span>{recording ? 'Stop Mic' : 'Voice Input'}</span>
            </button>
          </div>

          {cameraActive && (
            <div className="space-y-2 border border-slate-200 dark:border-slate-800 rounded-lg p-2 bg-slate-950">
              <video ref={videoRef} autoPlay playsInline className="w-full rounded-md max-h-56 object-cover" />
              <button
                type="button"
                onClick={captureCameraFrame}
                className="w-full py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-md"
              >
                Capture Handwritten Page
              </button>
            </div>
          )}

          {attachment && (
            <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 font-medium truncate">
                  {attachment.mimeType === 'application/pdf' ? (
                    <FileText className="w-4 h-4 text-indigo-600 shrink-0" />
                  ) : (
                    <ImageIcon className="w-4 h-4 text-indigo-600 shrink-0" />
                  )}
                  {attachment.fileName}
                </span>
                <button
                  type="button"
                  onClick={() => setAttachment(null)}
                  className="text-red-600 hover:underline ml-2"
                >
                  Remove
                </button>
              </div>
              {attachment.previewUrl && (
                <img
                  src={attachment.previewUrl}
                  alt="Uploaded handwritten student solution preview"
                  referrerPolicy="no-referrer"
                  className="max-h-48 w-full object-contain rounded border border-slate-200 dark:border-slate-800 bg-white"
                />
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Question / Problem Statement {attachment ? '(Optional if visible in upload)' : ''}
            </label>
            <textarea
              rows={2}
              value={questionText}
              onChange={(e) => setQuestionText(e.target.value)}
              placeholder="e.g., Expand and solve (x + 4)^2 = 25 for x > 0"
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Your Step-by-Step Solution Work
              </label>
              <div className="flex items-center gap-1">
                {['^2', 'sqrt()', 'pi', '>=', '->'].map((sym) => (
                  <button
                    key={sym}
                    type="button"
                    onClick={() => insertMathSymbol(sym)}
                    className="px-1.5 py-0.5 text-[11px] font-mono bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded"
                  >
                    {sym}
                  </button>
                ))}
              </div>
            </div>
            <textarea
              rows={6}
              value={studentWorkText}
              onChange={(e) => setStudentWorkText(e.target.value)}
              placeholder={"Step 1: (x + 4)^2 = 25\nStep 2: ..."}
              className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
            />
          </div>

          {errorMsg && (
            <div className="p-3 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg">
              {errorMsg}
            </div>
          )}

          <button
            type="button"
            disabled={analyzing}
            onClick={() => void handleAnalyzeSubmit()}
            className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg transition-colors"
          >
            {analyzing ? 'Running 4-Agent Reasoning Pipeline...' : 'Analyze My Thinking & Steps'}
          </button>
        </div>

        {/* Right Zone: Step-Level Diagnostic Output */}
        <div className="lg:col-span-7 space-y-5">
          {!result && !analyzing && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white mb-2">
                Ready to inspect your problem-solving process
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Submit any Mathematics or Science solution on the left (or pick one of the diagnostic examples above) to run Input Extraction, Deterministic Math Verification, Misconception Detection, and Prerequisite Graph Reasoning.
              </p>
            </div>
          )}

          {analyzing && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
              <div className="h-5 w-56 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
              <div className="h-20 bg-slate-100 dark:bg-slate-800/70 rounded-lg animate-pulse" />
              <div className="h-28 bg-slate-100 dark:bg-slate-800/70 rounded-lg animate-pulse" />
            </div>
          )}

          {result && (
            <>
              {/* Verdict & Deterministic Verification Header */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {result.analysis.is_correct ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                    )}
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                      {result.analysis.is_correct
                        ? 'Every reasoning step is mathematically & conceptually sound'
                        : `Reasoning breakdown detected at Step ${result.analysis.first_incorrect_step}`}
                    </h2>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    Category: {result.analysis.error_category} · Est. confidence{' '}
                    {Math.round(result.analysis.confidence * 100)}%
                  </span>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-300 font-mono bg-slate-50 dark:bg-slate-950 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800">
                  {result.deterministicVerification.summaryNote}
                </p>

                {/* Step-by-Step Evaluation List */}
                <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                  {result.analysis.steps.map((step) => {
                    const isFirstError =
                      !result.analysis.is_correct && step.step_number === result.analysis.first_incorrect_step;
                    return (
                      <div
                        key={step.step_number}
                        className={`p-3.5 ${
                          isFirstError
                            ? 'bg-red-50/60 dark:bg-red-950/25'
                            : !step.is_valid
                            ? 'bg-amber-50/40 dark:bg-amber-950/15'
                            : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="font-mono text-sm text-slate-900 dark:text-white">
                            <span className="text-xs text-slate-500 mr-2">Step {step.step_number}:</span>
                            <MathText text={step.student_work} />
                          </div>
                          <span
                            className={`text-xs font-semibold whitespace-nowrap ${
                              step.is_valid
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-red-700 dark:text-red-400'
                            }`}
                          >
                            {step.is_valid ? '✓ Valid' : isFirstError ? '✕ First Incorrect Step' : '✕ Propagated Error'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
                          <MathText text={step.explanation} />
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Misconception Diagnosis & Follow-Up Diagnostic Card */}
              {result.misconceptionDiagnosis && result.misconceptionDiagnosis.detected && (
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                      Misconception Intelligence: {result.misconceptionDiagnosis.title}
                    </h3>
                    <span className="text-xs font-mono text-amber-700 dark:text-amber-400">
                      Status: {result.misconceptionDiagnosis.recommendedStatus.replace(/_/g, ' ')} ·{' '}
                      {result.misconceptionDiagnosis.severity} severity
                    </span>
                  </div>
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    {result.misconceptionDiagnosis.description}
                  </p>
                  {result.misconceptionDiagnosis.diagnosticFollowUpQuestion && (
                    <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg">
                      <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 mb-1">
                        Diagnostic Verification Question (To confirm vs careless slip):
                      </p>
                      <p className="text-sm text-slate-800 dark:text-slate-200">
                        <MathText text={result.misconceptionDiagnosis.diagnosticFollowUpQuestion} />
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Knowledge Graph Prerequisite Check & Recommended Intervention */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                <div>
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    Personalized Intervention & Prerequisite Path
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                    <MathText text={result.analysis.recommended_intervention} />
                  </p>
                </div>

                {result.knowledgeGraph.weakFoundations.length > 0 && (
                  <div className="p-3 bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900 rounded-lg text-xs">
                    <span className="font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1.5 mb-1">
                      <GitBranch className="w-3.5 h-3.5" />
                      Foundational Prerequisites Recommended for Quick Revision:
                    </span>
                    <p className="text-slate-700 dark:text-slate-300">
                      {result.knowledgeGraph.weakFoundations.map((w) => `${w.topic} (${w.subtopic})`).join(' → ')}
                    </p>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Link
                    to={`/app/tutor?topic=${encodeURIComponent(result.analysis.topic)}&prompt=${encodeURIComponent(
                      `Help me understand my Step ${result.analysis.first_incorrect_step} error on: ${result.analysis.question}`
                    )}`}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors"
                  >
                    Open Guided Socratic Tutor
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>

                  <Link
                    to={`/app/practice?concept=${encodeURIComponent(
                      result.analysis.concept_id
                    )}&misconception=${encodeURIComponent(
                      result.misconceptionDiagnosis?.title ?? result.analysis.error_category
                    )}`}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
                  >
                    Generate Targeted Practice Questions
                  </Link>
                </div>

                {/* Orchestrator Trace Disclosure */}
                <details className="text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <summary className="cursor-pointer font-medium hover:text-slate-800 dark:hover:text-slate-200">
                    View Agent Orchestration Trace ({result.agentTrace.length} stages)
                  </summary>
                  <div className="mt-2 space-y-1.5 font-mono">
                    {result.agentTrace.map((tr, i) => (
                      <div key={i} className="flex items-start justify-between gap-2">
                        <span>
                          {i + 1}. {tr.agentName}: {tr.summary}
                        </span>
                        <span className="tabular-nums shrink-0">{tr.durationMs}ms</span>
                      </div>
                    ))}
                  </div>
                </details>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
