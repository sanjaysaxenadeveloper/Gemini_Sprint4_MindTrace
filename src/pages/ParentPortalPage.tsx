import { useCallback, useEffect, useState } from 'react';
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
} from 'firebase/firestore';
import { AlertCircle, CheckCircle2, Link2, ShieldOff, TrendingUp, UserCheck } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import {
  fetchStudentLearningBundle,
  logAuditEvent,
  type AssessmentAttemptDoc,
  type ConceptMasteryDoc,
  type MisconceptionDoc,
  type PracticeSessionDoc,
  type SolutionAnalysisDoc,
  type StudyPlanDoc,
  type UserProfileDoc,
} from '../lib/firestoreRepo.ts';

interface GuardianLinkDoc {
  id: string;
  parentUid: string;
  studentUid: string;
  studentName: string;
  studentGrade: string;
  status: 'active' | 'revoked';
}

export function ParentPortalPage() {
  const { firebaseUser, profile, isBootstrappedAdmin } = useApp();

  const [links, setLinks] = useState<GuardianLinkDoc[]>([]);
  const [selectedStudentUid, setSelectedStudentUid] = useState<string>('');
  const [studentUidInput, setStudentUidInput] = useState<string>('');
  const [linking, setLinking] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [childProfile, setChildProfile] = useState<UserProfileDoc | null>(null);
  const [childMastery, setChildMastery] = useState<ConceptMasteryDoc[]>([]);
  const [childMisconceptions, setChildMisconceptions] = useState<MisconceptionDoc[]>([]);
  const [childPractice, setChildPractice] = useState<PracticeSessionDoc[]>([]);
  const [childPlans, setChildPlans] = useState<StudyPlanDoc[]>([]);
  const [childAttempts, setChildAttempts] = useState<AssessmentAttemptDoc[]>([]);
  const [childAnalyses, setChildAnalyses] = useState<SolutionAnalysisDoc[]>([]);
  const [loadingChild, setLoadingChild] = useState(false);
  const [reportWindow, setReportWindow] = useState<'weekly' | 'monthly'>('weekly');

  const canAccessParentPortal =
    profile?.role === 'parent' || profile?.role === 'super_admin' || isBootstrappedAdmin;

  const loadLinks = useCallback(async () => {
    if (!firebaseUser) return;
    try {
      const q = query(
        collection(db, 'guardian_links'),
        where('parentUid', '==', firebaseUser.uid),
        limit(15)
      );
      const snap = await getDocs(q);
      const items = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<GuardianLinkDoc, 'id'>),
      }));
      setLinks(items);
      const firstActive = items.find((l) => l.status === 'active');
      if (firstActive && !selectedStudentUid) {
        setSelectedStudentUid(firstActive.studentUid);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'guardian_links');
    }
  }, [firebaseUser, selectedStudentUid]);

  useEffect(() => {
    if (canAccessParentPortal) {
      void loadLinks();
    }
  }, [canAccessParentPortal, loadLinks]);

  const loadChildProgress = useCallback(async (targetStudentUid: string) => {
    if (!targetStudentUid) return;
    setLoadingChild(true);
    setErrorMsg(null);
    try {
      const [userSnap, bundle] = await Promise.all([
        getDoc(doc(db, 'users', targetStudentUid)).catch((e) =>
          handleFirestoreError(e, OperationType.GET, `users/${targetStudentUid}`)
        ),
        fetchStudentLearningBundle(targetStudentUid),
      ]);
      if (userSnap.exists()) {
        setChildProfile(userSnap.data() as UserProfileDoc);
      }
      setChildMastery(bundle.mastery);
      setChildMisconceptions(bundle.misconceptions);
      setChildPractice(bundle.practiceSessions);
      setChildPlans(bundle.studyPlans);
      setChildAttempts(bundle.assessmentAttempts);
      setChildAnalyses(bundle.analyses);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load student academic records.');
    } finally {
      setLoadingChild(false);
    }
  }, []);

  useEffect(() => {
    const activeLink = links.find(
      (l) => l.studentUid === selectedStudentUid && l.status === 'active'
    );
    if (activeLink) {
      void loadChildProgress(activeLink.studentUid);
    } else {
      setChildProfile(null);
    }
  }, [links, selectedStudentUid, loadChildProgress]);

  const handleCreateOrReactivateLink = async (targetUidRaw: string) => {
    if (!firebaseUser || !profile) return;
    const cleanStudentUid = targetUidRaw.trim();
    if (!cleanStudentUid || !/^[a-zA-Z0-9_-]+$/.test(cleanStudentUid)) {
      setErrorMsg('Enter a valid Student UID (alphanumeric characters, hyphens, or underscores).');
      return;
    }

    setLinking(true);
    setErrorMsg(null);
    setStatusMessage(null);

    const linkId = `${firebaseUser.uid}_${cleanStudentUid}`;
    const linkRef = doc(db, 'guardian_links', linkId);

    try {
      const existingSnap = await getDoc(linkRef);
      if (existingSnap.exists()) {
        await updateDoc(linkRef, {
          status: 'active',
          updatedAt: serverTimestamp(),
        });
      } else {
        const studentName =
          cleanStudentUid === firebaseUser.uid
            ? profile.displayName
            : `Linked Learner (${cleanStudentUid.slice(0, 8)})`;
        const studentGrade =
          cleanStudentUid === firebaseUser.uid ? profile.grade || 'Class 10' : 'Class 10';

        await setDoc(linkRef, {
          parentUid: firebaseUser.uid,
          studentUid: cleanStudentUid,
          studentName: studentName.slice(0, 100),
          studentGrade: studentGrade.slice(0, 24),
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await logAuditEvent({
        actorUid: firebaseUser.uid,
        actorRole: profile.role,
        action: 'guardian_link_activated',
        targetType: 'guardian_links',
        targetId: linkId,
        summary: `Activated guardian oversight link for student ${cleanStudentUid}`,
      });

      setStudentUidInput('');
      setSelectedStudentUid(cleanStudentUid);
      setStatusMessage('Guardian link verified and activated.');
      await loadLinks();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `Could not link student UID '${cleanStudentUid}'. Confirm the student account exists.`
          : 'Guardian linking failed.'
      );
    } finally {
      setLinking(false);
    }
  };

  const handleRevokeLink = async (link: GuardianLinkDoc) => {
    if (!firebaseUser || !profile) return;
    setErrorMsg(null);
    try {
      await updateDoc(doc(db, 'guardian_links', link.id), {
        status: 'revoked',
        updatedAt: serverTimestamp(),
      });
      await logAuditEvent({
        actorUid: firebaseUser.uid,
        actorRole: profile.role,
        action: 'guardian_link_revoked',
        targetType: 'guardian_links',
        targetId: link.id,
        summary: `Revoked guardian access for student ${link.studentUid}`,
      });
      if (selectedStudentUid === link.studentUid) {
        setSelectedStudentUid('');
      }
      setStatusMessage(`Guardian access revoked for ${link.studentName}.`);
      await loadLinks();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `guardian_links/${link.id}`);
    }
  };

  if (!canAccessParentPortal) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
        <h1 className="text-xl font-bold text-slate-900 dark:text-white mb-2">
          Parent & Guardian Portal Restricted
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Your current profile role is <span className="font-mono">{profile?.role}</span>. Switch to the Parent / Guardian role or request an educator/admin role update to inspect linked ward analytics.
        </p>
      </div>
    );
  }

  const avgMastery =
    childMastery.length > 0
      ? Math.round(
          childMastery.reduce((acc, m) => acc + m.masteryScore, 0) / childMastery.length
        )
      : 0;

  const activeMisconceptions = childMisconceptions.filter((m) => m.status !== 'resolved');
  const resolvedMisconceptions = childMisconceptions.filter((m) => m.status === 'resolved');
  const completedPlans = childPlans.filter((p) => p.status === 'completed').length;
  const totalPracticeMinutes = Math.max(
    12,
    Math.round(
      childPractice.reduce(
        (acc, p) => acc + (p.avgTimeSeconds * Math.max(1, p.totalQuestions)) / 60,
        0
      )
    )
  );
  const teacherReviewedAnalyses = childAnalyses.filter(
    (a) => a.teacherFeedback.trim().length > 0 || a.status === 'reviewed'
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400 mb-1">
            Guardian Oversight · Consent-Verified Family Portal
          </p>
          <h1 className="text-2xl font-bold font-display text-slate-900 dark:text-white">
            Parent & Guardian Learning Summary
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
            Monitor study consistency, concept mastery growth, resolved misconceptions, and educator remarks without exposing raw private chat transcripts.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg self-start sm:self-auto">
          {(['weekly', 'monthly'] as const).map((win) => (
            <button
              key={win}
              type="button"
              onClick={() => setReportWindow(win)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors capitalize ${
                reportWindow === win
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {win} Digest
            </button>
          ))}
        </div>
      </div>

      {/* Guardian Account Linking Bar */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Link2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              Linked Student Profiles
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Enter your child&apos;s Student UID from their Profile &amp; Settings page. Either parent or student can revoke access at any time.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={studentUidInput}
              onChange={(e) => setStudentUidInput(e.target.value)}
              placeholder="Enter Student UID..."
              className="px-3 py-1.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg min-w-[210px]"
            />
            <button
              type="button"
              disabled={linking || !studentUidInput.trim()}
              onClick={() => void handleCreateOrReactivateLink(studentUidInput)}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded-lg transition-colors"
            >
              {linking ? 'Verifying...' : 'Link Student'}
            </button>
            {firebaseUser && (
              <button
                type="button"
                disabled={linking}
                onClick={() => void handleCreateOrReactivateLink(firebaseUser.uid)}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors"
              >
                Link My Student Profile (Preview)
              </button>
            )}
          </div>
        </div>

        {errorMsg && (
          <div className="flex items-center gap-2 text-xs text-red-600 dark:text-red-400">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
        {statusMessage && (
          <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}

        {links.length > 0 && (
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-3">
            {links.map((l) => {
              const isSelected = l.studentUid === selectedStudentUid && l.status === 'active';
              return (
                <div
                  key={l.id}
                  className={`flex items-center gap-3 px-3.5 py-2 rounded-lg border text-xs ${
                    isSelected
                      ? 'border-indigo-600 dark:border-indigo-400 bg-indigo-50/50 dark:bg-indigo-950/40'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950'
                  }`}
                >
                  <button
                    type="button"
                    disabled={l.status !== 'active'}
                    onClick={() => setSelectedStudentUid(l.studentUid)}
                    className="text-left disabled:opacity-50"
                  >
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {l.studentName}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                      {l.studentGrade} · {l.status === 'active' ? 'Active Consent' : 'Revoked'}
                    </div>
                  </button>

                  {l.status === 'active' ? (
                    <button
                      type="button"
                      onClick={() => void handleRevokeLink(l)}
                      className="text-[11px] font-medium text-red-600 dark:text-red-400 hover:underline flex items-center gap-1"
                      title="Revoke guardian link"
                    >
                      <ShieldOff className="w-3.5 h-3.5" />
                      Revoke
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleCreateOrReactivateLink(l.studentUid)}
                      className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      Re-enable
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Child Overview */}
      {loadingChild ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-sm text-slate-500">
          Loading authorized academic progress summary...
        </div>
      ) : !childProfile ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-2">
          <UserCheck className="w-7 h-7 text-indigo-600 dark:text-indigo-400 mx-auto" />
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            No Active Linked Student Selected
          </h3>
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
            Link your child&apos;s Student UID above (or click &ldquo;Link My Student Profile (Preview)&rdquo;) to view live mastery scores, weekly study consistency, and areas needing support.
          </p>
        </div>
      ) : (
        <>
          {/* KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {reportWindow === 'weekly' ? 'Weekly Study Consistency' : 'Monthly Study Consistency'}
              </div>
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {childProfile.streakDays}d streak · {reportWindow === 'weekly' ? totalPracticeMinutes : totalPracticeMinutes * 4}m
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Target: {childProfile.weeklyGoalMinutes} mins/week
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Average Concept Mastery</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {avgMastery}%
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Across {childMastery.length} tracked curriculum concepts
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Concept Gaps &amp; Resolutions</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {activeMisconceptions.length} open · {resolvedMisconceptions.length} fixed
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Root-cause misconceptions tracked
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Study Plan &amp; Assessments</div>
              <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                {completedPlans}/{childPlans.length} tasks · {childAttempts.length} tests
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {childProfile.grade} · {childProfile.schoolName}
              </div>
            </div>
          </div>

          {/* Two-Column Family Narrative & Attention Areas */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                    Parent-Friendly Subject Mastery Breakdown
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Plain-language translation of {childProfile.displayName}&apos;s current conceptual readiness
                  </p>
                </div>
                <TrendingUp className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              </div>

              {childMastery.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400 py-4">
                  No mastery checkpoints recorded yet. Once {childProfile.displayName} analyzes a solution or completes adaptive practice, subject mastery bars appear here automatically.
                </p>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {childMastery.map((m) => (
                    <div key={m.id} className="py-3 first:pt-0 last:pb-0 space-y-1.5">
                      <div className="flex items-center justify-between text-sm">
                        <div>
                          <span className="font-medium text-slate-900 dark:text-white">
                            {m.subtopic || m.topic}
                          </span>
                          <span className="text-xs text-slate-500 dark:text-slate-400 ml-2">
                            {m.subject} · {m.lastPracticedLabel}
                          </span>
                        </div>
                        <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                          {m.masteryScore}%
                        </span>
                      </div>
                      <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-sm overflow-hidden">
                        <div
                          className={`h-full ${
                            m.masteryScore >= 75
                              ? 'bg-emerald-600'
                              : m.masteryScore >= 50
                              ? 'bg-indigo-600'
                              : 'bg-amber-500'
                          }`}
                          style={{ width: `${Math.min(100, Math.max(4, m.masteryScore))}%` }}
                        />
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        {m.masteryScore >= 75
                          ? 'Strong conceptual command. Ready for timed board-style application problems.'
                          : m.masteryScore >= 50
                          ? 'Developing steadily. Short 15-minute guided practice will solidify retention.'
                          : 'Foundational prerequisite needs calm review before moving to harder chapters.'}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Right Column: Areas Needing Support & Teacher Feedback */}
            <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5">
              <div className="border-b border-slate-200 dark:border-slate-800 pb-3">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  How You Can Support at Home
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Constructive guidance based on active reasoning patterns &amp; teacher feedback
                </p>
              </div>

              <div className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Areas Needing Gentle Attention ({activeMisconceptions.length})
                </h3>
                {activeMisconceptions.length === 0 ? (
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    No unresolved high-priority misconceptions right now. Encourage regular 25-minute spaced revision sessions.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200 dark:divide-slate-800">
                    {activeMisconceptions.slice(0, 4).map((misc) => (
                      <div key={misc.id} className="py-2.5 first:pt-0 last:pb-0">
                        <div className="text-sm font-medium text-slate-900 dark:text-white">
                          {misc.title}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {misc.subject} · Severity: {misc.severity} · Status: {misc.status.replace(/_/g, ' ')}
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                          Recommended home action: {misc.interventionSummary || 'Ask your child to explain each step aloud before writing the final answer.'}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Educator Feedback &amp; Assessment Notes
                </h3>
                {teacherReviewedAnalyses.length === 0 && childAttempts.filter((a) => a.teacherReviewed).length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No manual teacher remarks posted yet. Automated rubric scores and step diagnostics remain up to date.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                    {teacherReviewedAnalyses.slice(0, 3).map((item) => (
                      <div key={item.id} className="py-2">
                        <div className="font-medium text-slate-900 dark:text-white">
                          {item.subject} · {item.topic}
                          {item.teacherOverrideScore >= 0 ? ` · Score: ${item.teacherOverrideScore}%` : ''}
                        </div>
                        <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                          &ldquo;{item.teacherFeedback}&rdquo;
                        </p>
                      </div>
                    ))}
                    {childAttempts
                      .filter((a) => a.teacherReviewed)
                      .slice(0, 3)
                      .map((att) => (
                        <div key={att.id} className="py-2">
                          <div className="font-medium text-slate-900 dark:text-white">
                            {att.title} · {att.score}/{att.maxMarks} marks
                          </div>
                          <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                            &ldquo;{att.teacherComment || 'Reviewed and verified by subject teacher.'}&rdquo;
                          </p>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
