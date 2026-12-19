import { useCallback, useEffect, useMemo, useState } from 'react';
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
import {
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  Download,
  GraduationCap,
  Plus,
  ShieldAlert,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import {
  logAuditEvent,
  makeSafeId,
  type AssessmentAttemptDoc,
  type ConceptMasteryDoc,
  type MisconceptionDoc,
  type SolutionAnalysisDoc,
} from '../lib/firestoreRepo.ts';
import { CURRICULUM_CONCEPTS } from '../shared/curriculum.ts';

interface ClassroomDoc {
  id: string;
  institutionId: string;
  teacherUid: string;
  teacherName: string;
  name: string;
  grade: string;
  subject: string;
  batchCode: string;
  studentCount: number;
  weakConcepts: string[];
  avgMastery: number;
}

interface AssignmentDoc {
  id: string;
  classId: string;
  institutionId: string;
  teacherUid: string;
  title: string;
  subject: string;
  grade: string;
  conceptId: string;
  dueDateLabel: string;
  maxMarks: number;
  status: 'active' | 'closed';
}

interface StudyGroupModDoc {
  id: string;
  creatorUid: string;
  institutionId: string;
  name: string;
  subject: string;
  grade: string;
  topic: string;
  moderationStatus: 'active' | 'flagged';
  memberCount: number;
}

export function TeacherPortalPage() {
  const { firebaseUser, profile, isBootstrappedAdmin } = useApp();

  const [activeTab, setActiveTab] = useState<'intelligence' | 'classes' | 'grading' | 'moderation'>('intelligence');
  const [classes, setClasses] = useState<ClassroomDoc[]>([]);
  const [assignments, setAssignments] = useState<AssignmentDoc[]>([]);
  const [cohortAnalyses, setCohortAnalyses] = useState<SolutionAnalysisDoc[]>([]);
  const [cohortAttempts, setCohortAttempts] = useState<AssessmentAttemptDoc[]>([]);
  const [cohortMisconceptions, setCohortMisconceptions] = useState<MisconceptionDoc[]>([]);
  const [cohortMastery, setCohortMastery] = useState<ConceptMasteryDoc[]>([]);
  const [studyGroups, setStudyGroups] = useState<StudyGroupModDoc[]>([]);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Class Creation Form
  const [className, setClassName] = useState('Class 10 Section A — Board Core');
  const [classGrade, setClassGrade] = useState('Class 10');
  const [classSubject, setClassSubject] = useState('Mathematics');
  const [batchCode, setBatchCode] = useState('CBSE10-A');
  const [studentCount, setStudentCount] = useState(32);

  // Assignment Creation Form
  const [selectedClassId, setSelectedClassId] = useState('');
  const [assignTitle, setAssignTitle] = useState('Quadratic Discriminant & Root Nature Practice');
  const [assignConceptId, setAssignConceptId] = useState('math_quadratic_eq');
  const [assignDueLabel, setAssignDueLabel] = useState('Friday · 5:00 PM');
  const [assignMaxMarks, setAssignMaxMarks] = useState(20);

  // Teacher Grade Override Inputs
  const [overrideScoreById, setOverrideScoreById] = useState<Record<string, string>>({});
  const [overrideFeedbackById, setOverrideFeedbackById] = useState<Record<string, string>>({});
  const [attemptScoreById, setAttemptScoreById] = useState<Record<string, string>>({});
  const [attemptCommentById, setAttemptCommentById] = useState<Record<string, string>>({});

  const canAccessTeacher =
    profile?.role === 'teacher' ||
    profile?.role === 'institution_admin' ||
    profile?.role === 'super_admin' ||
    isBootstrappedAdmin;

  const instId = profile?.institutionId || 'inst_mindtrace_academy';

  const loadTeacherData = useCallback(async () => {
    if (!firebaseUser || !canAccessTeacher) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const groupQuery = isBootstrappedAdmin
        ? query(collection(db, 'study_groups'), where('institutionId', '==', instId), limit(25))
        : query(
            collection(db, 'study_groups'),
            where('institutionId', '==', instId),
            where('moderationStatus', '==', 'active'),
            limit(25)
          );

      const [clsSnap, asgSnap, anaSnap, attSnap, miscSnap, mastSnap, grpSnap] = await Promise.all([
        getDocs(query(collection(db, 'classes'), where('institutionId', '==', instId), limit(25))).catch((e) =>
          handleFirestoreError(e, OperationType.LIST, 'classes')
        ),
        getDocs(query(collection(db, 'assignments'), where('institutionId', '==', instId), limit(25))).catch((e) =>
          handleFirestoreError(e, OperationType.LIST, 'assignments')
        ),
        getDocs(query(collection(db, 'solution_analyses'), where('institutionId', '==', instId), limit(30))).catch(
          (e) => handleFirestoreError(e, OperationType.LIST, 'solution_analyses')
        ),
        getDocs(query(collection(db, 'assessment_attempts'), where('institutionId', '==', instId), limit(30))).catch(
          (e) => handleFirestoreError(e, OperationType.LIST, 'assessment_attempts')
        ),
        getDocs(query(collection(db, 'misconceptions'), where('institutionId', '==', instId), limit(40))).catch((e) =>
          handleFirestoreError(e, OperationType.LIST, 'misconceptions')
        ),
        getDocs(query(collection(db, 'concept_mastery'), where('institutionId', '==', instId), limit(50))).catch(
          (e) => handleFirestoreError(e, OperationType.LIST, 'concept_mastery')
        ),
        getDocs(groupQuery).catch((e) => handleFirestoreError(e, OperationType.LIST, 'study_groups')),
      ]);

      const loadedClasses = clsSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ClassroomDoc, 'id'>),
      }));
      setClasses(loadedClasses);
      if (loadedClasses.length > 0 && !selectedClassId) {
        setSelectedClassId(loadedClasses[0].id);
      }

      setAssignments(
        asgSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AssignmentDoc, 'id'>) }))
      );
      setCohortAnalyses(
        anaSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SolutionAnalysisDoc, 'id'>) }))
      );
      setCohortAttempts(
        attSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AssessmentAttemptDoc, 'id'>) }))
      );
      setCohortMisconceptions(
        miscSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MisconceptionDoc, 'id'>) }))
      );
      setCohortMastery(
        mastSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ConceptMasteryDoc, 'id'>) }))
      );
      setStudyGroups(
        grpSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StudyGroupModDoc, 'id'>) }))
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load educator cohort analytics.');
    } finally {
      setLoading(false);
    }
  }, [firebaseUser, canAccessTeacher, instId, isBootstrappedAdmin, selectedClassId]);

  useEffect(() => {
    void loadTeacherData();
  }, [loadTeacherData]);

  const conceptClusters = useMemo(() => {
    const map = new Map<
      string,
      { conceptId: string; topic: string; subject: string; totalScore: number; count: number; misconceptionHits: number }
    >();

    for (const m of cohortMastery) {
      const curr = map.get(m.conceptId) ?? {
        conceptId: m.conceptId,
        topic: m.subtopic || m.topic,
        subject: m.subject,
        totalScore: 0,
        count: 0,
        misconceptionHits: 0,
      };
      curr.totalScore += m.masteryScore;
      curr.count += 1;
      map.set(m.conceptId, curr);
    }

    for (const misc of cohortMisconceptions) {
      if (misc.status === 'resolved') continue;
      const conceptMeta = CURRICULUM_CONCEPTS.find((c) => c.conceptId === misc.conceptId);
      const curr = map.get(misc.conceptId) ?? {
        conceptId: misc.conceptId,
        topic: conceptMeta?.subtopic || misc.title,
        subject: misc.subject,
        totalScore: 50,
        count: 1,
        misconceptionHits: 0,
      };
      curr.misconceptionHits += misc.frequency;
      map.set(misc.conceptId, curr);
    }

    return Array.from(map.values())
      .map((item) => ({
        ...item,
        avgMastery: Math.round(item.totalScore / Math.max(1, item.count)),
      }))
      .sort((a, b) => a.avgMastery - b.avgMastery || b.misconceptionHits - a.misconceptionHits);
  }, [cohortMastery, cohortMisconceptions]);

  const handleCreateClass = async () => {
    if (!firebaseUser || !profile || !className.trim()) return;
    setErrorMsg(null);
    setNotice(null);
    const classId = makeSafeId('cls');
    const weakList = conceptClusters.slice(0, 3).map((c) => c.conceptId);
    const avgCohort =
      conceptClusters.length > 0
        ? Math.round(
            conceptClusters.reduce((acc, c) => acc + c.avgMastery, 0) / conceptClusters.length
          )
        : 68;

    try {
      await setDoc(doc(db, 'classes', classId), {
        institutionId: instId,
        teacherUid: firebaseUser.uid,
        teacherName: profile.displayName.slice(0, 100),
        name: className.trim().slice(0, 120),
        grade: classGrade,
        subject: classSubject,
        batchCode: batchCode.trim().slice(0, 32) || 'BATCH-1',
        studentCount: Math.max(1, Number(studentCount) || 25),
        weakConcepts: weakList,
        avgMastery: avgCohort,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await logAuditEvent({
        actorUid: firebaseUser.uid,
        actorRole: profile.role,
        action: 'classroom_created',
        targetType: 'classes',
        targetId: classId,
        summary: `Created classroom ${className.trim()} (${batchCode})`,
      });
      setSelectedClassId(classId);
      setNotice(`Classroom "${className.trim()}" created.`);
      await loadTeacherData();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `classes/${classId}`);
    }
  };

  const handleCreateAssignment = async () => {
    if (!firebaseUser || !profile) return;
    if (!selectedClassId) {
      setErrorMsg('Create or select a classroom batch first before publishing an assignment.');
      return;
    }
    setErrorMsg(null);
    setNotice(null);
    const assignmentId = makeSafeId('asg');
    const targetCls = classes.find((c) => c.id === selectedClassId);
    const conceptMeta = CURRICULUM_CONCEPTS.find((c) => c.conceptId === assignConceptId);

    try {
      await setDoc(doc(db, 'assignments', assignmentId), {
        classId: selectedClassId,
        institutionId: instId,
        teacherUid: firebaseUser.uid,
        title: assignTitle.trim().slice(0, 160),
        subject: conceptMeta?.subject || targetCls?.subject || 'Mathematics',
        grade: targetCls?.grade || 'Class 10',
        conceptId: assignConceptId,
        dueDateLabel: assignDueLabel.trim().slice(0, 64) || 'This Week',
        maxMarks: Math.min(500, Math.max(1, Number(assignMaxMarks) || 20)),
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setNotice(`Assignment "${assignTitle.trim()}" published to ${targetCls?.name || 'classroom'}.`);
      await loadTeacherData();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `assignments/${assignmentId}`);
    }
  };

  const handleCloseAssignment = async (asg: AssignmentDoc) => {
    if (asg.status === 'closed') return;
    try {
      await updateDoc(doc(db, 'assignments', asg.id), {
        status: 'closed',
        updatedAt: serverTimestamp(),
      });
      setNotice(`Assignment "${asg.title}" marked closed.`);
      await loadTeacherData();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `assignments/${asg.id}`);
    }
  };

  const handleSaveAnalysisOverride = async (analysis: SolutionAnalysisDoc) => {
    if (!firebaseUser || !profile) return;
    const rawScore = overrideScoreById[analysis.id] ?? String(analysis.teacherOverrideScore >= 0 ? analysis.teacherOverrideScore : 85);
    const parsedScore = Math.min(100, Math.max(0, Math.round(Number(rawScore) || 0)));
    const feedback = (overrideFeedbackById[analysis.id] ?? analysis.teacherFeedback ?? '').trim();

    try {
      await updateDoc(doc(db, 'solution_analyses', analysis.id), {
        teacherOverrideScore: parsedScore,
        teacherFeedback: (feedback || 'Reviewed step-by-step reasoning; partial credit verified.').slice(0, 1000),
        status: 'reviewed',
        updatedAt: serverTimestamp(),
      });
      await logAuditEvent({
        actorUid: firebaseUser.uid,
        actorRole: profile.role,
        action: 'teacher_override_solution_analysis',
        targetType: 'solution_analyses',
        targetId: analysis.id,
        summary: `Overrode AI evaluation score to ${parsedScore}% with educator feedback`,
      });
      setNotice('Educator score override and feedback saved.');
      await loadTeacherData();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `solution_analyses/${analysis.id}`);
    }
  };

  const handleSaveAttemptReview = async (attempt: AssessmentAttemptDoc) => {
    if (!firebaseUser || !profile) return;
    const rawScore = attemptScoreById[attempt.id] ?? String(attempt.score);
    const parsedScore = Math.min(attempt.maxMarks, Math.max(0, Number(rawScore) || 0));
    const accuracyPercent = Math.min(100, Math.max(0, Math.round((parsedScore / Math.max(1, attempt.maxMarks)) * 100)));
    const comment = (attemptCommentById[attempt.id] ?? attempt.teacherComment ?? '').trim();

    try {
      await updateDoc(doc(db, 'assessment_attempts', attempt.id), {
        score: parsedScore,
        accuracyPercent,
        teacherReviewed: true,
        teacherComment: (comment || 'Educator rubric review completed.').slice(0, 1000),
        status: 'graded',
        updatedAt: serverTimestamp(),
      });
      await logAuditEvent({
        actorUid: firebaseUser.uid,
        actorRole: profile.role,
        action: 'teacher_override_assessment_attempt',
        targetType: 'assessment_attempts',
        targetId: attempt.id,
        summary: `Verified assessment attempt ${attempt.title} with ${parsedScore}/${attempt.maxMarks} marks`,
      });
      setNotice(`Saved educator grade override (${parsedScore}/${attempt.maxMarks}) for ${attempt.studentName}.`);
      await loadTeacherData();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `assessment_attempts/${attempt.id}`);
    }
  };

  const handleModerateStudyGroup = async (group: StudyGroupModDoc, nextStatus: 'active' | 'flagged') => {
    if (!firebaseUser || !profile) return;
    try {
      await updateDoc(doc(db, 'study_groups', group.id), {
        moderationStatus: nextStatus,
        updatedAt: serverTimestamp(),
      });
      await logAuditEvent({
        actorUid: firebaseUser.uid,
        actorRole: profile.role,
        action: `study_group_${nextStatus}`,
        targetType: 'study_groups',
        targetId: group.id,
        summary: `Set study group "${group.name}" moderation status to ${nextStatus}`,
      });
      setNotice(`Study group "${group.name}" marked ${nextStatus}.`);
      await loadTeacherData();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `study_groups/${group.id}`);
    }
  };

  const handleExportCsvReport = () => {
    const header = 'Category,Identifier,Subject,TopicOrTitle,Metric,Status\n';
    const rows: string[] = [];
    for (const c of conceptClusters) {
      rows.push(
        `ConceptMastery,${c.conceptId},${c.subject},"${c.topic.replace(/"/g, '""')}",${c.avgMastery}%,${c.misconceptionHits} active misconceptions`
      );
    }
    for (const att of cohortAttempts) {
      rows.push(
        `AssessmentAttempt,${att.id},${att.subject},"${att.title.replace(/"/g, '""')}",${att.score}/${att.maxMarks},${att.teacherReviewed ? 'Teacher Reviewed' : 'AI Graded'}`
      );
    }
    const blob = new Blob([header + rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mindtrace-cohort-report-${instId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!canAccessTeacher) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
        <h1 className="text-xl font-bold text-slate-900 dark:text-white mb-2">
          Educator &amp; Grading Portal Restricted
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Your current profile role is <span className="font-mono">{profile?.role}</span>. Only verified teachers, institution administrators, and super administrators can access cohort intelligence and grade overrides.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400 mb-1">
            Educator Command Center · Institution ID: <span className="font-mono">{instId}</span>
          </p>
          <h1 className="text-2xl font-bold font-display text-slate-900 dark:text-white">
            Teacher &amp; Classroom Intelligence Portal
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
            Inspect cohort misconception clusters, manage batches &amp; assignments, and review or override AI rubric evaluations.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCsvReport}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors self-start sm:self-auto"
        >
          <Download className="w-4 h-4" />
          Export Cohort CSV Report
        </button>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Active Classrooms &amp; Assignments</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {classes.length} classes · {assignments.filter((a) => a.status === 'active').length} due
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">AI Solution Analyses Logged</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {cohortAnalyses.length}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {cohortAnalyses.filter((a) => a.status === 'reviewed').length} educator-reviewed
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Cohort Active Misconceptions</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {cohortMisconceptions.filter((m) => m.status !== 'resolved').length}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Clustered across {conceptClusters.length} concepts
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Assessment Submissions</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {cohortAttempts.length}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {cohortAttempts.filter((a) => !a.teacherReviewed).length} awaiting manual sign-off
          </div>
        </div>
      </div>

      {/* Notices */}
      {errorMsg && (
        <div className="flex items-center gap-2 text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 rounded-lg px-4 py-2.5">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {notice && (
        <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 rounded-lg px-4 py-2.5">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 dark:border-slate-800">
        {[
          { id: 'intelligence', label: 'Classroom Misconception Heatmap' },
          { id: 'grading', label: `AI Grading & Score Overrides (${cohortAnalyses.length + cohortAttempts.length})` },
          { id: 'classes', label: `Classes & Assignments (${classes.length})` },
          { id: 'moderation', label: `Study Group Moderation (${studyGroups.length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id as typeof activeTab)}
            className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
              activeTab === tab.id
                ? 'border-indigo-600 dark:border-indigo-400 text-indigo-600 dark:text-indigo-400'
                : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 text-sm text-slate-500">
          Loading institution cohort records...
        </div>
      ) : activeTab === 'intelligence' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="border-b border-slate-200 dark:border-slate-800 pb-3">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Difficult Concepts &amp; Cohort Mastery Ranking
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Sorted from lowest cohort mastery to highest so you can target tomorrow&apos;s classroom warm-up
              </p>
            </div>

            {conceptClusters.length === 0 ? (
              <p className="text-sm text-slate-500 py-4">
                No cohort mastery or misconception data logged for <span className="font-mono">{instId}</span> yet. Load the Demo Sample on the Student Dashboard or submit a solution in the Analyzer to populate live cohort diagnostics.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {conceptClusters.map((cluster) => (
                  <div key={cluster.conceptId} className="py-3 first:pt-0 last:pb-0 space-y-1.5">
                    <div className="flex items-center justify-between text-sm">
                      <div>
                        <span className="font-medium text-slate-900 dark:text-white">
                          {cluster.topic}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400 ml-2">
                          {cluster.subject} · {cluster.misconceptionHits} misconception occurrences
                        </span>
                      </div>
                      <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                        {cluster.avgMastery}%
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-sm overflow-hidden">
                      <div
                        className={`h-full ${
                          cluster.avgMastery < 55
                            ? 'bg-red-500'
                            : cluster.avgMastery < 75
                            ? 'bg-amber-500'
                            : 'bg-emerald-600'
                        }`}
                        style={{ width: `${Math.max(5, cluster.avgMastery)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="border-b border-slate-200 dark:border-slate-800 pb-3">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Recommended Remedial Group Interventions
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Auto-grouped small-batch activities derived from recurring root-cause errors
              </p>
            </div>

            {cohortMisconceptions.filter((m) => m.status !== 'resolved').length === 0 ? (
              <p className="text-sm text-slate-500">
                No active unresolved misconceptions across your institution cohort.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {cohortMisconceptions
                  .filter((m) => m.status !== 'resolved')
                  .slice(0, 5)
                  .map((m) => (
                    <div key={m.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                      <div className="text-sm font-medium text-slate-900 dark:text-white">
                        {m.title}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                        {m.subject} · Frequency: {m.frequency}x · Confidence: {Math.round(m.confidence * 100)}%
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        Classroom warm-up prompt: {m.diagnosticPrompt || m.interventionSummary}
                      </p>
                    </div>
                  ))}
              </div>
            )}
          </section>
        </div>
      ) : activeTab === 'grading' ? (
        <div className="space-y-6">
          {/* Solution Analyses Human-in-the-Loop Override */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="border-b border-slate-200 dark:border-slate-800 pb-3">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Step-by-Step Solution Analyses — Educator Review &amp; Score Override
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Human-in-the-loop authority: override AI evaluation scores (0–100%) and attach direct teacher feedback visible to students and linked guardians.
              </p>
            </div>

            {cohortAnalyses.length === 0 ? (
              <p className="text-sm text-slate-500">No student solution analyses submitted yet.</p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {cohortAnalyses.map((ana) => (
                  <div key={ana.id} className="py-4 first:pt-0 last:pb-0 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-white">
                          {ana.subject} · {ana.topic}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                          Student: {ana.studentUid.slice(0, 10)} · Modality: {ana.inputModality} · AI Verdict:{' '}
                          {ana.isCorrect ? 'Valid Reasoning' : `Error at Step ${ana.firstIncorrectStep} (${ana.errorCategory})`} · Status: {ana.status}
                        </div>
                      </div>
                      {ana.teacherOverrideScore >= 0 && (
                        <span className="text-xs font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                          Teacher Score: {ana.teacherOverrideScore}%
                        </span>
                      )}
                    </div>

                    <div className="text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-3 space-y-1">
                      <div>
                        <span className="font-semibold">Problem:</span> {ana.questionText}
                      </div>
                      <div>
                        <span className="font-semibold">Student Steps:</span> {ana.studentWorkText}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        placeholder="Score %"
                        value={
                          overrideScoreById[ana.id] ??
                          (ana.teacherOverrideScore >= 0 ? String(ana.teacherOverrideScore) : '')
                        }
                        onChange={(e) =>
                          setOverrideScoreById((prev) => ({ ...prev, [ana.id]: e.target.value }))
                        }
                        className="sm:col-span-2 px-3 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                      />
                      <input
                        type="text"
                        placeholder="Add constructive educator feedback..."
                        value={overrideFeedbackById[ana.id] ?? ana.teacherFeedback}
                        onChange={(e) =>
                          setOverrideFeedbackById((prev) => ({ ...prev, [ana.id]: e.target.value }))
                        }
                        className="sm:col-span-8 px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() => void handleSaveAnalysisOverride(ana)}
                        className="sm:col-span-2 px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors"
                      >
                        Save Review
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Assessment Attempts Rubric Override */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="border-b border-slate-200 dark:border-slate-800 pb-3">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Exam &amp; Rubric Attempts — Manual Grade Adjustment
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Verify partial-credit subjective evaluations and finalize official marks
              </p>
            </div>

            {cohortAttempts.length === 0 ? (
              <p className="text-sm text-slate-500">No exam attempts submitted yet.</p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {cohortAttempts.map((att) => (
                  <div key={att.id} className="py-4 first:pt-0 last:pb-0 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-sm font-semibold text-slate-900 dark:text-white">
                          {att.title}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400 ml-2 font-mono">
                          {att.studentName} · Current: {att.score}/{att.maxMarks} ({att.accuracyPercent}%) ·{' '}
                          {att.teacherReviewed ? 'Reviewed' : 'Pending Educator Sign-Off'}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                      <input
                        type="number"
                        min={0}
                        max={att.maxMarks}
                        value={attemptScoreById[att.id] ?? String(att.score)}
                        onChange={(e) =>
                          setAttemptScoreById((prev) => ({ ...prev, [att.id]: e.target.value }))
                        }
                        className="sm:col-span-2 px-3 py-1.5 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                      />
                      <input
                        type="text"
                        placeholder="Educator remark on subjective steps..."
                        value={attemptCommentById[att.id] ?? att.teacherComment}
                        onChange={(e) =>
                          setAttemptCommentById((prev) => ({ ...prev, [att.id]: e.target.value }))
                        }
                        className="sm:col-span-8 px-3 py-1.5 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() => void handleSaveAttemptReview(att)}
                        className="sm:col-span-2 px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors"
                      >
                        Finalize Grade
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : activeTab === 'classes' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Create Classroom */}
          <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <GraduationCap className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              Create Classroom Batch
            </h2>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Classroom Name
                </label>
                <input
                  type="text"
                  value={className}
                  onChange={(e) => setClassName(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Grade
                  </label>
                  <select
                    value={classGrade}
                    onChange={(e) => setClassGrade(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                  >
                    {['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10', 'Class 11', 'Class 12'].map((g) => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Subject
                  </label>
                  <select
                    value={classSubject}
                    onChange={(e) => setClassSubject(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                  >
                    <option value="Mathematics">Mathematics</option>
                    <option value="Science">Science</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Batch Code
                  </label>
                  <input
                    type="text"
                    value={batchCode}
                    onChange={(e) => setBatchCode(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Enrolled Students
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={studentCount}
                    onChange={(e) => setStudentCount(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleCreateClass()}
                className="w-full inline-flex items-center justify-center gap-2 py-2 px-4 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors"
              >
                <Plus className="w-4 h-4" />
                Create Classroom
              </button>
            </div>

            {classes.length > 0 && (
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800">
                {classes.map((cls) => (
                  <div key={cls.id} className="py-2.5 text-xs">
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {cls.name}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                      {cls.batchCode} · {cls.grade} · {cls.subject} · {cls.studentCount} learners · Avg Mastery {cls.avgMastery}%
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Publish Targeted Assignment */}
          <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              Publish Concept-Targeted Assignment
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Target Classroom
                </label>
                <select
                  value={selectedClassId}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                >
                  <option value="">Select classroom batch...</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.batchCode})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Target Curriculum Concept
                </label>
                <select
                  value={assignConceptId}
                  onChange={(e) => setAssignConceptId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                >
                  {CURRICULUM_CONCEPTS.map((c) => (
                    <option key={c.conceptId} value={c.conceptId}>
                      {c.gradeRange} · {c.subtopic}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Assignment Title
                </label>
                <input
                  type="text"
                  value={assignTitle}
                  onChange={(e) => setAssignTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Due Schedule
                </label>
                <input
                  type="text"
                  value={assignDueLabel}
                  onChange={(e) => setAssignDueLabel(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Maximum Marks
                </label>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={assignMaxMarks}
                  onChange={(e) => setAssignMaxMarks(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>
            </div>

            <button
              type="button"
              disabled={!selectedClassId}
              onClick={() => void handleCreateAssignment()}
              className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded-lg transition-colors"
            >
              Publish Assignment
            </button>

            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Published Assignments ({assignments.length})
              </h3>
              {assignments.length === 0 ? (
                <p className="text-xs text-slate-500">No assignments published yet.</p>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {assignments.map((asg) => (
                    <div key={asg.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white">{asg.title}</div>
                        <div className="text-slate-500 dark:text-slate-400 font-mono">
                          {asg.grade} · {asg.subject} · Due: {asg.dueDateLabel} · {asg.maxMarks} marks · Status: {asg.status}
                        </div>
                      </div>
                      {asg.status === 'active' && (
                        <button
                          type="button"
                          onClick={() => void handleCloseAssignment(asg)}
                          className="px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md"
                        >
                          Close
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      ) : (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="border-b border-slate-200 dark:border-slate-800 pb-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              Collaborative Study Group Safety &amp; Moderation
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Flag off-topic or unsafe peer study rooms to immediately hide them from student listings
            </p>
          </div>

          {studyGroups.length === 0 ? (
            <p className="text-sm text-slate-500">No collaborative study groups active in this institution.</p>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {studyGroups.map((g) => (
                <div key={g.id} className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">{g.name}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                      {g.grade} · {g.subject} · Topic: {g.topic} · {g.memberCount} members · Status: {g.moderationStatus}
                    </div>
                  </div>
                  {g.moderationStatus === 'active' ? (
                    <button
                      type="button"
                      onClick={() => void handleModerateStudyGroup(g, 'flagged')}
                      className="px-3 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg"
                    >
                      Flag &amp; Hide
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleModerateStudyGroup(g, 'active')}
                      className="px-3 py-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900 rounded-lg"
                    >
                      Restore Active
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
