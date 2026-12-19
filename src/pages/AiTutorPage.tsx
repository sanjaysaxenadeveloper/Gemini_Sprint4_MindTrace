import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { Mic, Plus, Send, Square, Volume2 } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { apiFetch, db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import { makeSafeId } from '../lib/firestoreRepo.ts';
import { MathText } from '../components/MathText.tsx';
import { CoachmarkBeacon } from '../components/StudentTourGuide.tsx';

type TutorMode =
  | 'socratic'
  | 'eli10'
  | 'visual'
  | 'exam_prep'
  | 'revision'
  | 'doubt_solver'
  | 'challenge'
  | 'real_life'
  | 'voice'
  | 'multilingual';

const TUTOR_MODES: Array<{ id: TutorMode; label: string; desc: string }> = [
  { id: 'socratic', label: 'Socratic Tutor', desc: 'Guides with questions without spoiling answers' },
  { id: 'eli10', label: "Explain Like I'm 10", desc: 'Everyday Indian analogies & intuitive stories' },
  { id: 'visual', label: 'Visual Tutor', desc: 'Spatial diagrams & step flows' },
  { id: 'exam_prep', label: 'Exam Preparation', desc: 'CBSE/ICSE marking scheme & unit precision' },
  { id: 'revision', label: 'Revision Tutor', desc: 'Rapid formula recap & recall check' },
  { id: 'doubt_solver', label: 'Doubt Solver', desc: 'Pinpoints & clears exact confusion fast' },
  { id: 'challenge', label: 'Challenge Mode', desc: 'Higher-order multi-concept synthesis' },
  { id: 'real_life', label: 'Real-Life Examples', desc: 'Engineering, sports & daily life applications' },
  { id: 'voice', label: 'Voice Tutor', desc: 'Conversational spoken replies with WAV audio' },
  { id: 'multilingual', label: 'Multilingual Bridge', desc: 'Bilingual English + Hindi/Hinglish terms' },
];

interface ConversationItem {
  id: string;
  title: string;
  tutorMode: TutorMode;
  subject: string;
  summary: string;
  messageCount: number;
}

interface ChatMessage {
  id: string;
  sender: 'student' | 'tutor';
  content: string;
}

export function AiTutorPage() {
  const { profile, language, misconceptions, mastery } = useApp();
  const [searchParams] = useSearchParams();

  const [tutorMode, setTutorMode] = useState<TutorMode>('socratic');
  const [subject, setSubject] = useState<'Mathematics' | 'Science'>('Mathematics');
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputMsg, setInputMsg] = useState(searchParams.get('prompt') ?? '');
  const [sending, setSending] = useState(false);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);

  // Load user's saved tutor conversations
  useEffect(() => {
    if (!profile) return;
    const loadConvs = async () => {
      try {
        const snap = await getDocs(
          query(
            collection(db, 'tutor_conversations'),
            where('studentUid', '==', profile.uid),
            limit(15)
          )
        );
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ConversationItem, 'id'>),
        }));
        setConversations(list);
        if (list.length > 0 && !activeConvId && !searchParams.get('prompt')) {
          setActiveConvId(list[0].id);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'tutor_conversations');
      }
    };
    void loadConvs();
  }, [profile, activeConvId, searchParams]);

  // Load messages for selected conversation subcollection
  useEffect(() => {
    if (!activeConvId) {
      setMessages([]);
      return;
    }
    const loadMsgs = async () => {
      try {
        const snap = await getDocs(
          query(
            collection(db, 'tutor_conversations', activeConvId, 'messages'),
            orderBy('createdAt', 'asc'),
            limit(40)
          )
        );
        setMessages(
          snap.docs.map((d) => ({
            id: d.id,
            sender: d.data().sender as 'student' | 'tutor',
            content: String(d.data().content || ''),
          }))
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, `tutor_conversations/${activeConvId}/messages`);
      }
    };
    void loadMsgs();
  }, [activeConvId]);

  const handleNewSession = () => {
    setActiveConvId(null);
    setMessages([]);
    setInputMsg('');
    setErrorMsg(null);
  };

  const playTutorSpeech = async (msgId: string, text: string) => {
    setSpeakingId(msgId);
    setErrorMsg(null);
    try {
      const { wavBase64 } = await apiFetch<{ wavBase64: string }>('/api/v1/tutor/tts', {
        text,
        language,
      });
      if (audioPlayerRef.current) {
        audioPlayerRef.current.pause();
      }
      const audio = new Audio(`data:audio/wav;base64,${wavBase64}`);
      audioPlayerRef.current = audio;
      audio.onended = () => setSpeakingId(null);
      await audio.play();
    } catch (err) {
      setSpeakingId(null);
      setErrorMsg(err instanceof Error ? err.message : 'Audio synthesis failed.');
    }
  };

  const toggleVoiceInput = async () => {
    if (recording) {
      recorderRef.current?.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      recorder.onstop = () => {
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
            if (transcript) setInputMsg(transcript);
          } catch (err) {
            setErrorMsg(err instanceof Error ? err.message : 'Voice transcription failed.');
          }
        };
        reader.readAsDataURL(blob);
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setErrorMsg('Microphone permission unavailable.');
    }
  };

  const handleSendMessage = async () => {
    if (!profile || !inputMsg.trim() || sending) return;
    const text = inputMsg.trim();
    setInputMsg('');
    setSending(true);
    setErrorMsg(null);

    let convId = activeConvId;
    try {
      if (!convId) {
        convId = makeSafeId('conv');
        const newConv: ConversationItem = {
          id: convId,
          title: text.slice(0, 70),
          tutorMode,
          subject,
          summary: 'Guided session started',
          messageCount: 0,
        };
        await setDoc(doc(db, 'tutor_conversations', convId), {
          studentUid: profile.uid,
          title: newConv.title,
          tutorMode,
          subject,
          language,
          summary: newConv.summary,
          messageCount: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }).catch((e) => handleFirestoreError(e, OperationType.CREATE, `tutor_conversations/${convId}`));

        setActiveConvId(convId);
        setConversations((prev) => [newConv, ...prev]);
      }

      const studentMsgId = makeSafeId('msg');
      const nextHistory: ChatMessage[] = [...messages, { id: studentMsgId, sender: 'student', content: text }];
      setMessages(nextHistory);

      await setDoc(doc(db, 'tutor_conversations', convId, 'messages', studentMsgId), {
        conversationId: convId,
        studentUid: profile.uid,
        sender: 'student',
        content: text.slice(0, 5000),
        hintLevel: 0,
        createdAt: serverTimestamp(),
      }).catch((e) =>
        handleFirestoreError(e, OperationType.CREATE, `tutor_conversations/${convId}/messages/${studentMsgId}`)
      );

      const activeMiscTitles = misconceptions
        .filter((m) => m.status !== 'resolved')
        .map((m) => m.title)
        .slice(0, 6);
      const weakConceptNames = mastery
        .filter((m) => m.masteryScore < 65)
        .map((m) => `${m.topic}: ${m.subtopic}`)
        .slice(0, 6);

      const aiRes = await apiFetch<{ reply: string; summary: string }>('/api/v1/tutor/respond', {
        tutorMode,
        subject,
        grade: profile.grade || 'Class 10',
        language,
        userMessage: text,
        conversationHistory: messages.map((m) => ({ sender: m.sender, content: m.content })),
        activeMisconceptions: activeMiscTitles,
        weakConcepts: weakConceptNames,
      });

      const tutorMsgId = makeSafeId('msg');
      const updatedMsgs: ChatMessage[] = [
        ...nextHistory,
        { id: tutorMsgId, sender: 'tutor', content: aiRes.reply },
      ];
      setMessages(updatedMsgs);

      await setDoc(doc(db, 'tutor_conversations', convId, 'messages', tutorMsgId), {
        conversationId: convId,
        studentUid: profile.uid,
        sender: 'tutor',
        content: aiRes.reply.slice(0, 5000),
        hintLevel: 1,
        createdAt: serverTimestamp(),
      }).catch((e) =>
        handleFirestoreError(e, OperationType.CREATE, `tutor_conversations/${convId}/messages/${tutorMsgId}`)
      );

      await updateDoc(doc(db, 'tutor_conversations', convId), {
        tutorMode,
        language,
        summary: aiRes.summary.slice(0, 1200),
        messageCount: updatedMsgs.length,
        updatedAt: serverTimestamp(),
      }).catch((e) => handleFirestoreError(e, OperationType.UPDATE, `tutor_conversations/${convId}`));

      if (tutorMode === 'voice') {
        void playTutorSpeech(tutorMsgId, aiRes.reply);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Tutor response failed.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left Column: 10 Pedagogical Modes & History */}
      <div className="lg:col-span-4 space-y-4">
        <div
          data-tour="tour-tutor-modes"
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Pedagogical Mode (10 Modes)</h2>
              <CoachmarkBeacon
                id="tutor-modes-tip"
                number={1}
                align="left"
                title="Picking the Right Teaching Style"
                explanation="Socratic Tutor asks guiding questions so you solve problems yourself. Switch to ELI10 for everyday analogies, Exam Prep for CBSE/ICSE step-marking tips, or Voice Mode for spoken audio."
              />
            </div>
            <button
              type="button"
              onClick={handleNewSession}
              className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" /> New Chat
            </button>
          </div>

          <select
            value={tutorMode}
            onChange={(e) => setTutorMode(e.target.value as TutorMode)}
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
          >
            {TUTOR_MODES.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {TUTOR_MODES.find((m) => m.id === tutorMode)?.desc}
          </p>

          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            {(['Mathematics', 'Science'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSubject(s)}
                className={`flex-1 py-1.5 text-xs font-medium rounded-md ${
                  subject === s
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
            Saved Learning Sessions
          </h3>
          {conversations.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
              Your tutoring threads and automatic lesson summaries appear here.
            </p>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-72 overflow-y-auto">
              {conversations.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setActiveConvId(c.id)}
                  className={`w-full text-left py-2.5 px-2 rounded-md transition-colors ${
                    activeConvId === c.id
                      ? 'bg-indigo-50 dark:bg-indigo-950/50'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{c.title}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {c.subject} · {c.tutorMode}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Right Column: Conversational Tutor Workspace */}
      <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col h-[72vh] min-h-[520px]">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h1 className="text-base font-bold text-slate-900 dark:text-white">
              MindTrace Personalized AI Tutor ({TUTOR_MODES.find((m) => m.id === tutorMode)?.label})
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Aware of {misconceptions.filter((m) => m.status !== 'resolved').length} active misconception(s) · Language:{' '}
              {language === 'hi' ? 'हिंदी' : language === 'hinglish' ? 'Hinglish' : 'English'}
            </p>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto">
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200 mb-2">
                Ask any doubt or request guided step-by-step teaching
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                In Socratic Mode, MindTrace asks targeted guiding questions so you build real conceptual intuition rather than memorizing answers.
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                {[
                  'Why does (a + b)^2 have a 2ab term geometrically?',
                  'Explain parallel resistance 1/R1 + 1/R2 in Hinglish with a water-pipe analogy',
                  'Why is acceleration non-zero at the highest point of a ball thrown upward?',
                ].map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => setInputMsg(sample)}
                    className="px-3 py-1.5 text-xs bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 rounded-lg text-left"
                  >
                    {sample}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.sender === 'student' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                    m.sender === 'student'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                  }`}
                >
                  <MathText text={m.content} />
                </div>
                {m.sender === 'tutor' && (
                  <button
                    type="button"
                    onClick={() => void playTutorSpeech(m.id, m.content)}
                    className="mt-1 inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    {speakingId === m.id ? 'Playing WAV Audio...' : 'Listen Aloud'}
                  </button>
                )}
              </div>
            ))
          )}
          {sending && (
            <div className="text-xs text-slate-500 dark:text-slate-400">
              MindTrace Tutor is formulating a pedagogical response...
            </div>
          )}
        </div>

        {errorMsg && (
          <div className="mx-5 mb-2 p-2.5 text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg">
            {errorMsg}
          </div>
        )}

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2">
          <button
            type="button"
            onClick={() => void toggleVoiceInput()}
            className={`p-2.5 rounded-lg border transition-colors ${
              recording
                ? 'bg-red-50 border-red-400 text-red-600'
                : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
            aria-label="Speak your question"
          >
            {recording ? <Square className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>

          <input
            type="text"
            value={inputMsg}
            onChange={(e) => setInputMsg(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void handleSendMessage();
              }
            }}
            placeholder="Ask a doubt in English, हिंदी, or Hinglish..."
            className="flex-1 px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
          />

          <button
            type="button"
            disabled={sending || !inputMsg.trim()}
            onClick={() => void handleSendMessage()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg transition-colors"
          >
            <Send className="w-4 h-4" />
            Send
          </button>
        </div>
      </div>
    </div>
  );
}
