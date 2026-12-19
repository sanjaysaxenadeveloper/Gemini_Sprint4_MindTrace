import { useEffect, useState, type ChangeEvent } from 'react';
import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { BookOpen, FileText, Flag, Plus, Sparkles, Users, Volume2 } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { apiFetch, db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import { makeSafeId } from '../lib/firestoreRepo.ts';
import { MathText } from '../components/MathText.tsx';

type ArtifactType =
  | 'lesson'
  | 'notes'
  | 'flashcards'
  | 'mind_map'
  | 'worksheet'
  | 'summary'
  | 'formula_sheet'
  | 'diagram';

interface StudioArtifactItem {
  id: string;
  artifactType: ArtifactType;
  subject: string;
  topic: string;
  title: string;
  contentMarkdown: string;
  structuredItems: Array<{ label: string; detail: string }>;
}

interface TextbookDocItem {
  id: string;
  title: string;
  subject: string;
  grade: string;
  sourceType: 'pdf' | 'text' | 'image';
  chunkCount: number;
  chapterSummary: string;
}

interface TextbookChunkItem {
  chunkIndex: number;
  pageNumber: number;
  content: string;
  embedding: number[];
}

interface StudyGroupItem {
  id: string;
  creatorUid: string;
  institutionId: string;
  name: string;
  subject: string;
  grade: string;
  topic: string;
  challengePrompt: string;
  sharedNote: string;
  memberCount: number;
  moderationStatus: 'active' | 'flagged';
}

export function ContentAndTextbookPage({
  mode,
}: {
  mode: 'studio' | 'textbook' | 'collaborate';
}) {
  const { profile, language } = useApp();

  // Studio states
  const [artifactType, setArtifactType] = useState<ArtifactType>('notes');
  const [studioSubject, setStudioSubject] = useState<'Mathematics' | 'Science'>('Mathematics');
  const [studioTopic, setStudioTopic] = useState('Quadratic Equations & Discriminant Nature');
  const [generatingStudio, setGeneratingStudio] = useState(false);
  const [savedArtifacts, setSavedArtifacts] = useState<StudioArtifactItem[]>([]);
  const [activeArtifact, setActiveArtifact] = useState<StudioArtifactItem | null>(null);
  const [flippedCardIdx, setFlippedCardIdx] = useState<number | null>(null);
  const [playingAudio, setPlayingAudio] = useState(false);

  // Personal Textbook RAG states
  const [documents, setDocuments] = useState<TextbookDocItem[]>([]);
  const [selectedDoc, setSelectedDoc] = useState<TextbookDocItem | null>(null);
  const [docChunks, setDocChunks] = useState<TextbookChunkItem[]>([]);
  const [docTitle, setDocTitle] = useState('');
  const [docText, setDocText] = useState('');
  const [docAttachment, setDocAttachment] = useState<{
    mimeType: 'application/pdf' | 'image/png' | 'image/jpeg' | 'image/webp';
    base64Data: string;
    name: string;
  } | null>(null);
  const [indexingDoc, setIndexingDoc] = useState(false);
  const [ragQuestion, setRagQuestion] = useState('');
  const [askingRag, setAskingRag] = useState(false);
  const [ragAnswer, setRagAnswer] = useState<{
    answer: string;
    citedPages: number[];
    groundedInDocument: boolean;
    retrievedChunks: Array<{ pageNumber: number; chunkIndex: number; similarity: number; excerpt: string }>;
  } | null>(null);

  // Collaborative Study Groups states
  const [groups, setGroups] = useState<StudyGroupItem[]>([]);
  const [groupName, setGroupName] = useState('');
  const [groupTopic, setGroupTopic] = useState('');
  const [groupChallenge, setGroupChallenge] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Load Studio Artifacts
  useEffect(() => {
    if (mode !== 'studio' || !profile) return;
    const load = async () => {
      try {
        const snap = await getDocs(
          query(collection(db, 'studio_artifacts'), where('ownerUid', '==', profile.uid), limit(20))
        );
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<StudioArtifactItem, 'id'>),
        }));
        setSavedArtifacts(list);
        if (list.length > 0 && !activeArtifact) setActiveArtifact(list[0]);
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'studio_artifacts');
      }
    };
    void load();
  }, [mode, profile, activeArtifact]);

  // Load Personal Textbook Documents
  useEffect(() => {
    if (mode !== 'textbook' || !profile) return;
    const loadDocs = async () => {
      try {
        const snap = await getDocs(
          query(collection(db, 'textbook_documents'), where('ownerUid', '==', profile.uid), limit(15))
        );
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<TextbookDocItem, 'id'>),
        }));
        setDocuments(list);
        if (list.length > 0 && !selectedDoc) {
          setSelectedDoc(list[0]);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'textbook_documents');
      }
    };
    void loadDocs();
  }, [mode, profile, selectedDoc]);

  // Load Chunks for selected textbook doc
  useEffect(() => {
    if (mode !== 'textbook' || !selectedDoc) return;
    const loadChunks = async () => {
      try {
        const snap = await getDocs(
          query(collection(db, 'textbook_documents', selectedDoc.id, 'chunks'), limit(20))
        );
        setDocChunks(snap.docs.map((d) => d.data() as TextbookChunkItem));
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, `textbook_documents/${selectedDoc.id}/chunks`);
      }
    };
    void loadChunks();
  }, [mode, selectedDoc]);

  // Load Collaborative Study Groups
  useEffect(() => {
    if (mode !== 'collaborate' || !profile) return;
    const loadGroups = async () => {
      try {
        const snap = await getDocs(
          query(
            collection(db, 'study_groups'),
            where('moderationStatus', '==', 'active'),
            where('institutionId', '==', 'public'),
            limit(20)
          )
        );
        setGroups(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<StudyGroupItem, 'id'>),
          }))
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'study_groups');
      }
    };
    void loadGroups();
  }, [mode, profile]);

  // =========================================================
  // VIEW 1: CONTENT GENERATION STUDIO
  // =========================================================
  if (mode === 'studio') {
    const handleGenerateArtifact = async () => {
      if (!profile || !studioTopic.trim()) return;
      setGeneratingStudio(true);
      setErrorMsg(null);
      try {
        const generated = await apiFetch<{
          title: string;
          contentMarkdown: string;
          structuredItems: Array<{ label: string; detail: string }>;
        }>('/api/v1/content/generate', {
          artifactType,
          subject: studioSubject,
          topic: studioTopic.trim(),
          grade: profile.grade || 'Class 10',
          language,
        });

        const id = makeSafeId('art');
        const record: StudioArtifactItem = {
          id,
          artifactType,
          subject: studioSubject,
          topic: studioTopic.trim().slice(0, 120),
          title: generated.title.slice(0, 160),
          contentMarkdown: generated.contentMarkdown.slice(0, 8000),
          structuredItems: generated.structuredItems.slice(0, 20),
        };

        await setDoc(doc(db, 'studio_artifacts', id), {
          ownerUid: profile.uid,
          ...record,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }).catch((e) => handleFirestoreError(e, OperationType.CREATE, `studio_artifacts/${id}`));

        setSavedArtifacts((prev) => [record, ...prev]);
        setActiveArtifact(record);
        setFlippedCardIdx(null);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Studio generation failed.');
      } finally {
        setGeneratingStudio(false);
      }
    };

    const handlePlayAudioLesson = async () => {
      if (!activeArtifact || playingAudio) return;
      setPlayingAudio(true);
      setErrorMsg(null);
      try {
        const { wavBase64 } = await apiFetch<{ wavBase64: string }>('/api/v1/tutor/tts', {
          text: `${activeArtifact.title}. ${activeArtifact.contentMarkdown.slice(0, 800)}`,
          language,
        });
        const audio = new Audio(`data:audio/wav;base64,${wavBase64}`);
        audio.onended = () => setPlayingAudio(false);
        await audio.play();
      } catch (err) {
        setPlayingAudio(false);
        setErrorMsg(err instanceof Error ? err.message : 'Audio lesson synthesis failed.');
      }
    };

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            AI Educational Content Generation Studio
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Generate lessons, revision notes, interactive flashcards, mind maps, formula sheets, worksheets, concept diagrams, and WAV audio lessons.
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-3">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Tool Type</label>
            <select
              value={artifactType}
              onChange={(e) => setArtifactType(e.target.value as ArtifactType)}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
            >
              <option value="notes">AI Revision Notes</option>
              <option value="flashcards">Interactive Flashcards</option>
              <option value="mind_map">Visual Mind Map</option>
              <option value="formula_sheet">Formula & Identity Sheet</option>
              <option value="worksheet">Practice Worksheet</option>
              <option value="lesson">Structured Lesson</option>
              <option value="summary">Quick Chapter Summary</option>
              <option value="diagram">Concept Diagram Nodes</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Subject</label>
            <select
              value={studioSubject}
              onChange={(e) => setStudioSubject(e.target.value as 'Mathematics' | 'Science')}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
            >
              <option value="Mathematics">Mathematics</option>
              <option value="Science">Science</option>
            </select>
          </div>
          <div className="sm:col-span-5">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Topic / Chapter</label>
            <input
              type="text"
              value={studioTopic}
              onChange={(e) => setStudioTopic(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="button"
              disabled={generatingStudio}
              onClick={() => void handleGenerateArtifact()}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg"
            >
              <Sparkles className="w-4 h-4" />
              {generatingStudio ? 'Creating...' : 'Generate'}
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg">{errorMsg}</div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <h2 className="text-xs font-semibold text-slate-500 mb-2">Saved Studio Library ({savedArtifacts.length})</h2>
            {savedArtifacts.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">Generated notes, flashcards, and mind maps persist here.</p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-96 overflow-y-auto">
                {savedArtifacts.map((art) => (
                  <button
                    key={art.id}
                    type="button"
                    onClick={() => setActiveArtifact(art)}
                    className={`w-full text-left py-2.5 px-2 rounded-md ${
                      activeArtifact?.id === art.id
                        ? 'bg-indigo-50 dark:bg-indigo-950/50'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{art.title}</p>
                    <p className="text-[11px] text-slate-500">{art.subject} · {art.artifactType}</p>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
            {!activeArtifact ? (
              <p className="text-sm text-slate-500 py-12 text-center">
                Select a tool above and click <strong>Generate</strong> to create syllabus-aligned study material.
              </p>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <p className="text-xs text-indigo-600 dark:text-indigo-400">
                      {activeArtifact.subject} · {activeArtifact.artifactType.replace('_', ' ')}
                    </p>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">{activeArtifact.title}</h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handlePlayAudioLesson()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-indigo-600" />
                    {playingAudio ? 'Playing Audio Lesson...' : 'Play Audio Lesson (WAV)'}
                  </button>
                </div>

                {/* Flashcards interactive flip deck */}
                {activeArtifact.artifactType === 'flashcards' && activeArtifact.structuredItems.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {activeArtifact.structuredItems.map((card, idx) => {
                      const flipped = flippedCardIdx === idx;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setFlippedCardIdx(flipped ? null : idx)}
                          className="p-4 text-left bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 hover:border-indigo-500 rounded-xl min-h-28 flex flex-col justify-between"
                        >
                          <span className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400">
                            Card {idx + 1} · {flipped ? 'Answer (Click to flip)' : 'Prompt (Click to reveal)'}
                          </span>
                          <p className="text-sm text-slate-900 dark:text-white mt-2">
                            <MathText text={flipped ? card.detail : card.label} />
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Visual Mind Map / Concept Diagram SVG Renderer */}
                {(activeArtifact.artifactType === 'mind_map' || activeArtifact.artifactType === 'diagram') &&
                  activeArtifact.structuredItems.length > 0 && (
                    <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl">
                      <svg viewBox="0 0 640 240" className="w-full h-56" role="img" aria-label="Concept Mind Map">
                        <rect x="230" y="95" width="180" height="46" rx="10" className="fill-indigo-600" />
                        <text x="320" y="122" textAnchor="middle" className="fill-white text-xs font-semibold">
                          {activeArtifact.topic.slice(0, 24)}
                        </text>
                        {activeArtifact.structuredItems.slice(0, 4).map((node, idx) => {
                          const positions = [
                            { x: 20, y: 20, lx: 180, ly: 42 },
                            { x: 440, y: 20, lx: 440, ly: 42 },
                            { x: 20, y: 174, lx: 180, ly: 196 },
                            { x: 440, y: 174, lx: 440, ly: 196 },
                          ];
                          const pos = positions[idx];
                          return (
                            <g key={idx}>
                              <line
                                x1="320"
                                y1="118"
                                x2={pos.lx}
                                y2={pos.ly}
                                className="stroke-slate-400"
                                strokeWidth="1.5"
                              />
                              <rect
                                x={pos.x}
                                y={pos.y}
                                width="180"
                                height="46"
                                rx="8"
                                className="fill-white dark:fill-slate-900 stroke-slate-300 dark:stroke-slate-700"
                              />
                              <text
                                x={pos.x + 90}
                                y={pos.y + 27}
                                textAnchor="middle"
                                className="fill-slate-800 dark:fill-slate-200 text-[11px] font-medium"
                              >
                                {node.label.slice(0, 24)}
                              </text>
                            </g>
                          );
                        })}
                      </svg>
                    </div>
                  )}

                <div className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed space-y-2">
                  <MathText text={activeArtifact.contentMarkdown} />
                </div>

                {activeArtifact.artifactType !== 'flashcards' && activeArtifact.structuredItems.length > 0 && (
                  <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                    {activeArtifact.structuredItems.map((item, i) => (
                      <div key={i} className="p-3 text-xs">
                        <p className="font-semibold text-slate-900 dark:text-white">
                          <MathText text={item.label} />
                        </p>
                        <p className="text-slate-600 dark:text-slate-300 mt-1">
                          <MathText text={item.detail} />
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  // =========================================================
  // VIEW 2: PERSONAL TEXTBOOK (Document-Grounded Vector RAG)
  // =========================================================
  if (mode === 'textbook') {
    const handleTextbookFile = (e: ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (file.size > 7 * 1024 * 1024) {
        setErrorMsg('File exceeds 7 MB upload limit.');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const base64 = String(reader.result || '').split(',')[1] || '';
        setDocAttachment({
          mimeType: file.type as 'application/pdf' | 'image/png' | 'image/jpeg' | 'image/webp',
          base64Data: base64,
          name: file.name,
        });
        if (!docTitle) setDocTitle(file.name.replace(/\.[^.]+$/, ''));
      };
      reader.readAsDataURL(file);
    };

    const handleIndexTextbook = async () => {
      if (!profile || !docTitle.trim()) return;
      setIndexingDoc(true);
      setErrorMsg(null);
      try {
        const indexed = await apiFetch<{
          chapterSummary: string;
          chunks: TextbookChunkItem[];
        }>('/api/v1/content/textbook/index', {
          title: docTitle.trim(),
          subject: 'Science',
          grade: profile.grade || 'Class 10',
          rawText: docText.trim() || undefined,
          attachment: docAttachment
            ? { mimeType: docAttachment.mimeType, base64Data: docAttachment.base64Data }
            : undefined,
        });

        const docId = makeSafeId('tb');
        const sourceType: 'pdf' | 'text' | 'image' = docAttachment
          ? docAttachment.mimeType === 'application/pdf'
            ? 'pdf'
            : 'image'
          : 'text';

        const newDoc: TextbookDocItem = {
          id: docId,
          title: docTitle.trim().slice(0, 160),
          subject: 'Science',
          grade: profile.grade || 'Class 10',
          sourceType,
          chunkCount: indexed.chunks.length,
          chapterSummary: indexed.chapterSummary,
        };

        await setDoc(doc(db, 'textbook_documents', docId), {
          ownerUid: profile.uid,
          ...newDoc,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }).catch((e) => handleFirestoreError(e, OperationType.CREATE, `textbook_documents/${docId}`));

        for (const ch of indexed.chunks) {
          const chId = `chunk_${ch.chunkIndex}`;
          await setDoc(doc(db, 'textbook_documents', docId, 'chunks', chId), {
            docId,
            ownerUid: profile.uid,
            chunkIndex: ch.chunkIndex,
            pageNumber: ch.pageNumber,
            content: ch.content,
            embedding: ch.embedding,
            createdAt: serverTimestamp(),
          }).catch((e) =>
            handleFirestoreError(e, OperationType.CREATE, `textbook_documents/${docId}/chunks/${chId}`)
          );
        }

        setDocuments((prev) => [newDoc, ...prev]);
        setSelectedDoc(newDoc);
        setDocChunks(indexed.chunks);
        setDocTitle('');
        setDocText('');
        setDocAttachment(null);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to parse and embed textbook chapter.');
      } finally {
        setIndexingDoc(false);
      }
    };

    const handleAskTextbook = async () => {
      if (!selectedDoc || !ragQuestion.trim() || docChunks.length === 0) return;
      setAskingRag(true);
      setErrorMsg(null);
      try {
        const res = await apiFetch<NonNullable<typeof ragAnswer>>('/api/v1/content/textbook/ask', {
          question: ragQuestion.trim(),
          documentTitle: selectedDoc.title,
          language,
          chunks: docChunks,
        });
        setRagAnswer(res);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Grounded retrieval failed.');
      } finally {
        setAskingRag(false);
      }
    };

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            Personal Textbook — Semantic Vector RAG & Page Citations
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Upload PDF chapters, textbook page photos, or study notes. MindTrace chunks and embeds every section with <code>gemini-embedding-2</code> so answers cite verified pages without hallucinating references.
          </p>
        </div>

        {errorMsg && (
          <div className="p-3 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg">{errorMsg}</div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Upload & Index Column */}
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Index New Chapter or Study Material
            </h2>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Chapter / Document Title
              </label>
              <input
                type="text"
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                placeholder="e.g., NCERT Class 10 Ch 12 — Electricity"
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
              />
            </div>

            <label className="flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-medium bg-slate-50 dark:bg-slate-950 border border-dashed border-slate-300 dark:border-slate-700 hover:border-indigo-500 rounded-lg cursor-pointer">
              <FileText className="w-4 h-4 text-indigo-600" />
              <span>{docAttachment ? docAttachment.name : 'Upload PDF or Textbook Image (<=7MB)'}</span>
              <input
                type="file"
                accept="application/pdf,image/png,image/jpeg,image/webp"
                onChange={handleTextbookFile}
                className="hidden"
              />
            </label>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Or Paste Textbook Excerpt
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setDocTitle('NCERT Class 10 Electricity — Ohm Law & Joule Heating');
                    setDocText(
                      "Ohm's Law states that the potential difference V across the ends of a given metallic wire in an electric circuit is directly proportional to the current I flowing through it, provided its temperature remains the same. That is, V = IR, where R is resistance measured in Ohms.\n\nWhen resistors R1, R2, and R3 are connected in parallel, the reciprocal of the equivalent resistance R_p is equal to the sum of the reciprocals of individual resistances: 1/R_p = 1/R1 + 1/R2 + 1/R3.\n\nJoule's Law of Heating states that heat H produced in a resistor is directly proportional to the square of current I^2, resistance R, and time t: H = I^2 R t. Electric fuses use alloys of appropriate melting point in series to protect appliances."
                    );
                  }}
                  className="text-[11px] text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  Insert Sample NCERT Chapter
                </button>
              </div>
              <textarea
                rows={4}
                value={docText}
                onChange={(e) => setDocText(e.target.value)}
                placeholder="Paste chapter paragraphs to chunk and embed..."
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
              />
            </div>

            <button
              type="button"
              disabled={indexingDoc || !docTitle.trim()}
              onClick={() => void handleIndexTextbook()}
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg"
            >
              {indexingDoc ? 'Chunking & Generating Vector Embeddings...' : 'Embed & Save to Personal Textbook'}
            </button>

            {documents.length > 0 && (
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                <p className="text-xs font-semibold text-slate-500">Your Indexed Documents ({documents.length})</p>
                {documents.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => {
                      setSelectedDoc(d);
                      setRagAnswer(null);
                    }}
                    className={`w-full text-left p-2.5 rounded-lg text-xs ${
                      selectedDoc?.id === d.id
                        ? 'bg-indigo-50 dark:bg-indigo-950/50 font-semibold'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="truncate">{d.title}</div>
                    <div className="text-[11px] text-slate-500 font-mono">
                      {d.sourceType.toUpperCase()} · {d.chunkCount} embedded chunks
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Grounded QA Column */}
          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
            {!selectedDoc ? (
              <div className="py-14 text-center">
                <BookOpen className="w-7 h-7 text-indigo-600 mx-auto mb-2" />
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  Index a PDF, image, or sample chapter on the left to unlock page-cited semantic doubt solving.
                </p>
              </div>
            ) : (
              <>
                <div>
                  <p className="text-xs text-indigo-600 dark:text-indigo-400 font-mono">
                    Active Grounded Document · {docChunks.length} vector chunks loaded
                  </p>
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                    {selectedDoc.title}
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-2 bg-slate-50 dark:bg-slate-950 p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                    <strong>Chapter Summary: </strong>
                    {selectedDoc.chapterSummary}
                  </p>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={ragQuestion}
                    onChange={(e) => setRagQuestion(e.target.value)}
                    placeholder="Ask a question grounded strictly in this document..."
                    className="flex-1 px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                  <button
                    type="button"
                    disabled={askingRag || !ragQuestion.trim()}
                    onClick={() => void handleAskTextbook()}
                    className="px-4 py-2 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg"
                  >
                    {askingRag ? 'Retrieving...' : 'Ask Textbook'}
                  </button>
                </div>

                {ragAnswer && (
                  <div className="space-y-3 p-4 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                        {ragAnswer.groundedInDocument
                          ? `Verified Grounded Answer · Cited Page(s): ${ragAnswer.citedPages.join(', ') || '1'}`
                          : 'Not found in uploaded pages (External curriculum note shown)'}
                      </span>
                    </div>
                    <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                      <MathText text={ragAnswer.answer} />
                    </p>
                    <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
                      <p className="text-[11px] font-semibold text-slate-500">
                        Retrieved Vector Chunks (Cosine Similarity):
                      </p>
                      {ragAnswer.retrievedChunks.map((rc, i) => (
                        <div key={i} className="text-[11px] text-slate-600 dark:text-slate-400 font-mono">
                          [Page {rc.pageNumber} · sim={rc.similarity}] &ldquo;{rc.excerpt}...&rdquo;
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  // =========================================================
  // VIEW 3: COLLABORATIVE LEARNING HUB
  // =========================================================
  const handleCreateStudyGroup = async () => {
    if (!profile || !groupName.trim() || !groupTopic.trim()) return;
    const id = makeSafeId('grp');
    const newGroup: StudyGroupItem = {
      id,
      creatorUid: profile.uid,
      institutionId: 'public',
      name: groupName.trim().slice(0, 120),
      subject: 'Mathematics',
      grade: profile.grade || 'Class 10',
      topic: groupTopic.trim().slice(0, 120),
      challengePrompt: (groupChallenge.trim() || 'Share your clearest step-by-step derivation!').slice(0, 1000),
      sharedNote: ` Peer study board initialized by ${profile.displayName}.`,
      memberCount: 1,
      moderationStatus: 'active',
    };

    try {
      await setDoc(doc(db, 'study_groups', id), {
        ...newGroup,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setGroups((prev) => [newGroup, ...prev]);
      setGroupName('');
      setGroupTopic('');
      setGroupChallenge('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `study_groups/${id}`);
    }
  };

  const handleSaveSharedNote = async (grp: StudyGroupItem) => {
    try {
      await updateDoc(doc(db, 'study_groups', grp.id), {
        sharedNote: noteDraft.slice(0, 3000),
        memberCount: grp.memberCount + 1,
        updatedAt: serverTimestamp(),
      });
      setGroups((prev) =>
        prev.map((g) =>
          g.id === grp.id ? { ...g, sharedNote: noteDraft.slice(0, 3000), memberCount: g.memberCount + 1 } : g
        )
      );
      setEditingNoteId(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `study_groups/${grp.id}`);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
          Moderated Collaborative Study Groups & Peer Challenges
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Co-author shared revision notes, tackle group conceptual challenges, and study safely with educator moderation controls.
        </p>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
        <div className="sm:col-span-3">
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Group Name</label>
          <input
            type="text"
            value={groupName}
            onChange={(e) => setGroupName(e.target.value)}
            placeholder="Class 10 Quadratics Circle"
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
          />
        </div>
        <div className="sm:col-span-3">
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Topic Focus</label>
          <input
            type="text"
            value={groupTopic}
            onChange={(e) => setGroupTopic(e.target.value)}
            placeholder="Discriminant & Real Roots"
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
          />
        </div>
        <div className="sm:col-span-4">
          <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Group Challenge Prompt</label>
          <input
            type="text"
            value={groupChallenge}
            onChange={(e) => setGroupChallenge(e.target.value)}
            placeholder="For what values of k does kx^2 + 6x + 1 = 0 have equal roots?"
            className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
          />
        </div>
        <div className="sm:col-span-2">
          <button
            type="button"
            disabled={!groupName.trim() || !groupTopic.trim()}
            onClick={() => void handleCreateStudyGroup()}
            className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded-lg"
          >
            <Plus className="w-4 h-4" /> Create
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {groups.length === 0 ? (
          <div className="md:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-500">
            <Users className="w-6 h-6 text-indigo-600 mx-auto mb-2" />
            Create the first moderated peer study circle above to collaborate on shared notes and conceptual challenges.
          </div>
        ) : (
          groups.map((grp) => (
            <div
              key={grp.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">{grp.name}</h2>
                  <p className="text-xs text-slate-500">
                    {grp.grade} · {grp.topic} · <span className="font-mono">{grp.memberCount} contributors</span>
                  </p>
                </div>
                <span className="text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
                  <Flag className="w-3 h-3" /> Moderated
                </span>
              </div>

              <div className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-xs">
                <span className="font-semibold text-indigo-600 dark:text-indigo-400">Team Challenge: </span>
                <MathText text={grp.challengePrompt} />
              </div>

              {editingNoteId === grp.id ? (
                <div className="space-y-2">
                  <textarea
                    rows={3}
                    value={noteDraft}
                    onChange={(e) => setNoteDraft(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void handleSaveSharedNote(grp)}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 rounded-md"
                    >
                      Save Shared Note
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingNoteId(null)}
                      className="px-3 py-1.5 text-xs text-slate-500"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div className="text-xs text-slate-700 dark:text-slate-300">
                  <p className="mb-2">
                    <strong>Shared Note: </strong>
                    <MathText text={grp.sharedNote} />
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingNoteId(grp.id);
                      setNoteDraft(grp.sharedNote);
                    }}
                    className="text-indigo-600 dark:text-indigo-400 font-medium hover:underline"
                  >
                    Contribute to Shared Note →
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
