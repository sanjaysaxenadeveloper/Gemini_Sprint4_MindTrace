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
import {
  Activity,
  AlertCircle,
  Building2,
  CheckCircle2,
  CreditCard,
  ShieldCheck,
  Sliders,
  Users,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import {
  logAuditEvent,
  type UserProfileDoc,
  type UserRole,
} from '../lib/firestoreRepo.ts';

interface InstitutionDoc {
  ownerUid: string;
  name: string;
  code: string;
  city: string;
  board: 'CBSE' | 'ICSE' | 'State' | 'IB';
  campusCount: number;
  teacherCount: number;
  studentCount: number;
  planTier: 'free' | 'premium' | 'institution';
}

interface PlatformConfigDoc {
  updatedByUid: string;
  defaultModel: string;
  tutorPromptVersion: string;
  analyzerPromptVersion: string;
  ragEnabled: boolean;
  voiceTutorEnabled: boolean;
  collaborativeEnabled: boolean;
  freeDailyAiLimit: number;
}

interface AuditLogItem {
  id: string;
  actorUid: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
}

export function InstitutionAndAdminPage({
  mode,
}: {
  mode: 'institution' | 'admin';
}) {
  const { firebaseUser, profile, isBootstrappedAdmin } = useApp();

  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Institution state
  const instId = profile?.institutionId || 'inst_mindtrace_academy';
  const [instExists, setInstExists] = useState(false);
  const [instForm, setInstForm] = useState<InstitutionDoc>({
    ownerUid: profile?.uid || '',
    name: 'Delhi Public Academy — MindTrace Partner Network',
    code: 'DPA-IN-01',
    city: 'New Delhi',
    board: 'CBSE',
    campusCount: 3,
    teacherCount: 24,
    studentCount: 640,
    planTier: 'institution',
  });
  const [instClassCount, setInstClassCount] = useState(0);
  const [instUserCount, setInstUserCount] = useState(0);
  const [instAttemptCount, setInstAttemptCount] = useState(0);

  // Super Admin state
  const [allUsers, setAllUsers] = useState<UserProfileDoc[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [configExists, setConfigExists] = useState(false);
  const [platformConfig, setPlatformConfig] = useState<PlatformConfigDoc>({
    updatedByUid: profile?.uid || '',
    defaultModel: 'gemini-helium',
    tutorPromptVersion: 'v2.4-socratic-multilingual',
    analyzerPromptVersion: 'v3.1-mathjs-hybrid',
    ragEnabled: true,
    voiceTutorEnabled: true,
    collaborativeEnabled: true,
    freeDailyAiLimit: 25,
  });
  const [apiHealth, setApiHealth] = useState<{ status: string; service?: string; version?: string } | null>(null);

  const canAccessInstitution =
    profile?.role === 'institution_admin' ||
    profile?.role === 'super_admin' ||
    isBootstrappedAdmin;

  const canAccessSuperAdmin =
    profile?.role === 'super_admin' || isBootstrappedAdmin;

  const loadInstitutionConsole = useCallback(async () => {
    if (!firebaseUser || !canAccessInstitution) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const [instSnap, clsSnap, usrSnap, attSnap] = await Promise.all([
        getDoc(doc(db, 'institutions', instId)).catch((e) =>
          handleFirestoreError(e, OperationType.GET, `institutions/${instId}`)
        ),
        getDocs(query(collection(db, 'classes'), where('institutionId', '==', instId), limit(30))).catch((e) =>
          handleFirestoreError(e, OperationType.LIST, 'classes')
        ),
        getDocs(query(collection(db, 'users'), where('institutionId', '==', instId), limit(50))).catch((e) =>
          handleFirestoreError(e, OperationType.LIST, 'users')
        ),
        getDocs(
          query(collection(db, 'assessment_attempts'), where('institutionId', '==', instId), limit(40))
        ).catch((e) => handleFirestoreError(e, OperationType.LIST, 'assessment_attempts')),
      ]);

      if (instSnap.exists()) {
        setInstExists(true);
        setInstForm(instSnap.data() as InstitutionDoc);
      } else {
        setInstExists(false);
      }

      setInstClassCount(clsSnap.size);
      setInstUserCount(usrSnap.size);
      setInstAttemptCount(attSnap.size);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load institution console.');
    } finally {
      setLoading(false);
    }
  }, [firebaseUser, canAccessInstitution, instId]);

  const loadSuperAdminConsole = useCallback(async () => {
    if (!firebaseUser || !canAccessSuperAdmin) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const [usersSnap, cfgSnap, logsSnap, healthRes] = await Promise.all([
        getDocs(query(collection(db, 'users'), limit(40))).catch((e) =>
          handleFirestoreError(e, OperationType.LIST, 'users')
        ),
        getDoc(doc(db, 'platform_configs', 'global')).catch((e) =>
          handleFirestoreError(e, OperationType.GET, 'platform_configs/global')
        ),
        getDocs(query(collection(db, 'audit_logs'), limit(25))).catch((e) =>
          handleFirestoreError(e, OperationType.LIST, 'audit_logs')
        ),
        fetch('/api/v1/health')
          .then((r) => (r.ok ? r.json() : { status: 'degraded' }))
          .catch(() => ({ status: 'unreachable' })),
      ]);

      setAllUsers(usersSnap.docs.map((d) => d.data() as UserProfileDoc));
      if (cfgSnap.exists()) {
        setConfigExists(true);
        setPlatformConfig(cfgSnap.data() as PlatformConfigDoc);
      } else {
        setConfigExists(false);
      }
      setAuditLogs(
        logsSnap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<AuditLogItem, 'id'>),
        }))
      );
      setApiHealth(healthRes);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load Super Admin console.');
    } finally {
      setLoading(false);
    }
  }, [firebaseUser, canAccessSuperAdmin]);

  useEffect(() => {
    if (mode === 'institution') {
      void loadInstitutionConsole();
    } else {
      void loadSuperAdminConsole();
    }
  }, [mode, loadInstitutionConsole, loadSuperAdminConsole]);

  const handleSaveInstitution = async () => {
    if (!firebaseUser || !profile) return;
    setErrorMsg(null);
    setNotice(null);
    const ref = doc(db, 'institutions', instId);
    try {
      if (!instExists) {
        await setDoc(ref, {
          ownerUid: firebaseUser.uid,
          name: instForm.name.trim().slice(0, 160),
          code: instForm.code.trim().slice(0, 32) || 'INST-01',
          city: instForm.city.trim().slice(0, 80),
          board: instForm.board,
          campusCount: Math.max(1, Number(instForm.campusCount) || 1),
          teacherCount: Math.max(0, Number(instForm.teacherCount) || 0),
          studentCount: Math.max(0, Number(instForm.studentCount) || 0),
          planTier: 'institution',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setInstExists(true);
      } else {
        await updateDoc(ref, {
          name: instForm.name.trim().slice(0, 160),
          city: instForm.city.trim().slice(0, 80),
          board: instForm.board,
          campusCount: Math.max(1, Number(instForm.campusCount) || 1),
          teacherCount: Math.max(0, Number(instForm.teacherCount) || 0),
          studentCount: Math.max(0, Number(instForm.studentCount) || 0),
          updatedAt: serverTimestamp(),
        });
      }

      await logAuditEvent({
        actorUid: firebaseUser.uid,
        actorRole: profile.role,
        action: 'institution_profile_saved',
        targetType: 'institutions',
        targetId: instId,
        summary: `Saved institution tenant configuration for ${instForm.name.trim()}`,
      });

      setNotice('Institution tenant profile saved and verified.');
      await loadInstitutionConsole();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `institutions/${instId}`);
    }
  };

  const handleAdminUpdateUser = async (
    targetUser: UserProfileDoc,
    nextRole: UserRole,
    nextTier: 'free' | 'premium' | 'institution'
  ) => {
    if (!firebaseUser || !profile) return;
    setErrorMsg(null);
    setNotice(null);
    try {
      await updateDoc(doc(db, 'users', targetUser.uid), {
        role: nextRole,
        planTier: nextTier,
        updatedAt: serverTimestamp(),
      });
      await logAuditEvent({
        actorUid: firebaseUser.uid,
        actorRole: profile.role,
        action: 'admin_user_privilege_update',
        targetType: 'users',
        targetId: targetUser.uid,
        summary: `Updated ${targetUser.displayName} to role=${nextRole}, planTier=${nextTier}`,
      });
      setNotice(`Updated ${targetUser.displayName} (${nextRole} · ${nextTier}).`);
      await loadSuperAdminConsole();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${targetUser.uid}`);
    }
  };

  const handleSavePlatformConfig = async () => {
    if (!firebaseUser || !profile) return;
    setErrorMsg(null);
    setNotice(null);
    const ref = doc(db, 'platform_configs', 'global');
    try {
      const payload = {
        updatedByUid: firebaseUser.uid,
        defaultModel: platformConfig.defaultModel.trim().slice(0, 80) || 'gemini-helium',
        tutorPromptVersion: platformConfig.tutorPromptVersion.trim().slice(0, 32) || 'v2.4',
        analyzerPromptVersion: platformConfig.analyzerPromptVersion.trim().slice(0, 32) || 'v3.1',
        ragEnabled: Boolean(platformConfig.ragEnabled),
        voiceTutorEnabled: Boolean(platformConfig.voiceTutorEnabled),
        collaborativeEnabled: Boolean(platformConfig.collaborativeEnabled),
        freeDailyAiLimit: Math.min(10000, Math.max(1, Number(platformConfig.freeDailyAiLimit) || 25)),
        updatedAt: serverTimestamp(),
      };

      if (!configExists) {
        await setDoc(ref, {
          ...payload,
          createdAt: serverTimestamp(),
        });
        setConfigExists(true);
      } else {
        await updateDoc(ref, payload);
      }

      await logAuditEvent({
        actorUid: firebaseUser.uid,
        actorRole: profile.role,
        action: 'platform_ai_config_updated',
        targetType: 'platform_configs',
        targetId: 'global',
        summary: `Updated AI Ops config (model=${payload.defaultModel}, limit=${payload.freeDailyAiLimit}/day)`,
      });

      setNotice('Global AI Operations & Feature Flag configuration saved.');
      await loadSuperAdminConsole();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'platform_configs/global');
    }
  };

  // =========================================================
  // MODE 1: INSTITUTION CONSOLE
  // =========================================================
  if (mode === 'institution') {
    if (!canAccessInstitution) {
      return (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <h1 className="text-xl font-bold text-slate-900 dark:text-white mb-2">
            Institution Console Restricted
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Only Institution Administrators and Super Administrators can manage multi-campus school settings.
          </p>
        </div>
      );
    }

    return (
      <div className="space-y-6">
        <div className="border-b border-slate-200 dark:border-slate-800 pb-5">
          <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400 mb-1">
            Multi-Tenant School Governance · Tenant ID: <span className="font-mono">{instId}</span>
          </p>
          <h1 className="text-2xl font-bold font-display text-slate-900 dark:text-white">
            Institution &amp; Multi-Campus Console
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
            Configure board alignment, campus capacity, educator directory counts, and strict tenant data isolation.
          </p>
        </div>

        {errorMsg && (
          <div className="flex items-center gap-2 text-xs text-red-600 dark:text-red-400">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
        {notice && (
          <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">Curriculum Board &amp; Plan</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
              {instForm.board} · {instForm.planTier.toUpperCase()}
            </div>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">Campuses &amp; Active Batches</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
              {instForm.campusCount} campuses · {instClassCount} batches
            </div>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">Provisioned Accounts</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
              {instUserCount} active · {instForm.studentCount} seats
            </div>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">Proctored Exam Attempts</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
              {instAttemptCount}
            </div>
          </div>
        </div>

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Building2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                Institution Registration &amp; Academic Board Profile
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {instExists
                  ? 'Verified tenant record persisted in Firestore'
                  : 'Initialize your school or coaching network tenant document'}
              </p>
            </div>
          </div>

          {loading ? (
            <p className="text-sm text-slate-500">Loading tenant configuration...</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Institution Name
                </label>
                <input
                  type="text"
                  value={instForm.name}
                  onChange={(e) => setInstForm((p) => ({ ...p, name: e.target.value }))}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Institution Code
                </label>
                <input
                  type="text"
                  disabled={instExists}
                  value={instForm.code}
                  onChange={(e) => setInstForm((p) => ({ ...p, code: e.target.value }))}
                  className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Primary City / Region
                </label>
                <input
                  type="text"
                  value={instForm.city}
                  onChange={(e) => setInstForm((p) => ({ ...p, city: e.target.value }))}
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Curriculum Board
                </label>
                <select
                  value={instForm.board}
                  onChange={(e) =>
                    setInstForm((p) => ({ ...p, board: e.target.value as InstitutionDoc['board'] }))
                  }
                  className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                >
                  <option value="CBSE">CBSE (NCERT Core)</option>
                  <option value="ICSE">ICSE / ISC</option>
                  <option value="State">State Board</option>
                  <option value="IB">IB / International</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Active Campuses
                </label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={instForm.campusCount}
                  onChange={(e) => setInstForm((p) => ({ ...p, campusCount: Number(e.target.value) }))}
                  className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Licensed Educators
                </label>
                <input
                  type="number"
                  min={0}
                  max={5000}
                  value={instForm.teacherCount}
                  onChange={(e) => setInstForm((p) => ({ ...p, teacherCount: Number(e.target.value) }))}
                  className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Licensed Student Seats
                </label>
                <input
                  type="number"
                  min={0}
                  max={100000}
                  value={instForm.studentCount}
                  onChange={(e) => setInstForm((p) => ({ ...p, studentCount: Number(e.target.value) }))}
                  className="w-full px-3 py-2 text-sm font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>
            </div>
          )}

          <div className="pt-2">
            <button
              type="button"
              onClick={() => void handleSaveInstitution()}
              className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors"
            >
              {instExists ? 'Update Institution Profile' : 'Initialize Institution Tenant'}
            </button>
          </div>
        </section>
      </div>
    );
  }

  // =========================================================
  // MODE 2: SUPER ADMIN & AI OPERATIONS CONSOLE
  // =========================================================
  if (!canAccessSuperAdmin) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
        <h1 className="text-xl font-bold text-slate-900 dark:text-white mb-2">
          Super Admin &amp; AI Operations Restricted
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Zero-trust Firestore rules enforce verified Super Administrator credentials for platform configuration, role assignment, and audit trail inspection.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400 mb-1">
            Platform Governance · AI Operations · Immutable Security Audit
          </p>
          <h1 className="text-2xl font-bold font-display text-slate-900 dark:text-white">
            Super Administrator &amp; AI Ops Console
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
            Manage RBAC user privileges, prompt versions, feature flags, quota ceilings, and DPDP-aligned audit trails.
          </p>
        </div>

        <div className="text-xs font-mono text-slate-600 dark:text-slate-300 flex items-center gap-2">
          <Activity className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          <span>
            API Health: {apiHealth?.status === 'ok' ? 'Operational' : apiHealth?.status || 'Checking...'} · OpenAPI{' '}
            <a href="/api/v1/openapi.json" target="_blank" rel="noreferrer" className="text-indigo-600 dark:text-indigo-400 underline">
              /api/v1/openapi.json
            </a>
          </span>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2 text-xs text-red-600 dark:text-red-400">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}
      {notice && (
        <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* AI Operations & Feature Flags */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="border-b border-slate-200 dark:border-slate-800 pb-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Sliders className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              AI Model Routing, Prompt Versions &amp; Feature Flags
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Persisted in <span className="font-mono">/platform_configs/global</span> (admin-write only)
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Primary Reasoning Model Alias
              </label>
              <input
                type="text"
                value={platformConfig.defaultModel}
                onChange={(e) => setPlatformConfig((p) => ({ ...p, defaultModel: e.target.value }))}
                className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Free Tier Daily AI Request Ceiling
              </label>
              <input
                type="number"
                min={1}
                max={10000}
                value={platformConfig.freeDailyAiLimit}
                onChange={(e) =>
                  setPlatformConfig((p) => ({ ...p, freeDailyAiLimit: Number(e.target.value) }))
                }
                className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Tutor Prompt Release Tag
              </label>
              <input
                type="text"
                value={platformConfig.tutorPromptVersion}
                onChange={(e) =>
                  setPlatformConfig((p) => ({ ...p, tutorPromptVersion: e.target.value }))
                }
                className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Solution Analyzer Release Tag
              </label>
              <input
                type="text"
                value={platformConfig.analyzerPromptVersion}
                onChange={(e) =>
                  setPlatformConfig((p) => ({ ...p, analyzerPromptVersion: e.target.value }))
                }
                className="w-full px-3 py-2 text-xs font-mono bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 pt-2 text-xs">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={platformConfig.ragEnabled}
                onChange={(e) => setPlatformConfig((p) => ({ ...p, ragEnabled: e.target.checked }))}
              />
              <span>Personal Textbook Vector RAG</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={platformConfig.voiceTutorEnabled}
                onChange={(e) =>
                  setPlatformConfig((p) => ({ ...p, voiceTutorEnabled: e.target.checked }))
                }
              />
              <span>Multilingual Voice STT / WAV TTS</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={platformConfig.collaborativeEnabled}
                onChange={(e) =>
                  setPlatformConfig((p) => ({ ...p, collaborativeEnabled: e.target.checked }))
                }
              />
              <span>Peer Collaborative Study Rooms</span>
            </label>
          </div>

          <button
            type="button"
            onClick={() => void handleSavePlatformConfig()}
            className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors"
          >
            Save AI Operations Configuration
          </button>
        </section>

        {/* Monetization & Payment Gateway Integration Boundary */}
        <section className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="border-b border-slate-200 dark:border-slate-800 pb-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              Subscription Tiers &amp; Billing Boundary
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Quota enforcement &amp; external payment gateway webhook contract
            </p>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
            <div className="py-2.5 first:pt-0">
              <div className="font-semibold text-slate-900 dark:text-white">
                Free Learner Tier ({allUsers.filter((u) => u.planTier === 'free').length} users)
              </div>
              <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                {platformConfig.freeDailyAiLimit} daily AI diagnostics · Core Knowledge Graph · Public Mock Exams
              </div>
            </div>
            <div className="py-2.5">
              <div className="font-semibold text-slate-900 dark:text-white">
                MindTrace Pro Student ({allUsers.filter((u) => u.planTier === 'premium').length} users)
              </div>
              <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                Unlimited Multimodal Solution Diagnostics · Voice WAV Tutor · Personal Textbook Vector RAG
              </div>
            </div>
            <div className="py-2.5 last:pb-0">
              <div className="font-semibold text-slate-900 dark:text-white">
                Institution Campus License ({allUsers.filter((u) => u.planTier === 'institution').length} users)
              </div>
              <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                Multi-Campus Cohort Heatmaps · Educator Score Overrides · Dedicated Tenant Isolation
              </div>
            </div>
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg p-3">
            Integration Boundary Note: Live card/UPI charge capture is intentionally isolated behind an external Razorpay / Stripe webhook adapter (<span className="font-mono">POST /api/v1/webhooks/billing</span>). Plan entitlements below are managed directly via Super Admin RBAC assignments without storing payment instruments.
          </p>
        </section>
      </div>

      {/* User Directory & RBAC Role Assignment */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="border-b border-slate-200 dark:border-slate-800 pb-3 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              RBAC User Directory &amp; Entitlement Control ({allUsers.length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Privilege changes are enforced immediately by Firestore rules and recorded in the immutable audit log
            </p>
          </div>
        </div>

        {loading ? (
          <p className="text-sm text-slate-500">Loading user directory...</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-4 font-medium">Name &amp; UID</th>
                  <th className="py-2 pr-4 font-medium">Grade &amp; Tenant</th>
                  <th className="py-2 pr-4 font-medium">XP</th>
                  <th className="py-2 pr-4 font-medium">Role</th>
                  <th className="py-2 pr-4 font-medium">Plan Tier</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {allUsers.map((u) => (
                  <tr key={u.uid}>
                    <td className="py-2.5 pr-4">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {u.displayName}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500">{u.uid}</div>
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-slate-600 dark:text-slate-300">
                      {u.grade} · {u.institutionId || 'public'}
                    </td>
                    <td className="py-2.5 pr-4 font-mono tabular-nums">{u.xp} XP</td>
                    <td className="py-2.5 pr-4">
                      <select
                        value={u.role}
                        onChange={(e) =>
                          void handleAdminUpdateUser(u, e.target.value as UserRole, u.planTier)
                        }
                        className="px-2 py-1 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                      >
                        <option value="student">student</option>
                        <option value="parent">parent</option>
                        <option value="teacher">teacher</option>
                        <option value="institution_admin">institution_admin</option>
                        <option value="super_admin">super_admin</option>
                      </select>
                    </td>
                    <td className="py-2.5 pr-4">
                      <select
                        value={u.planTier}
                        onChange={(e) =>
                          void handleAdminUpdateUser(
                            u,
                            u.role,
                            e.target.value as UserProfileDoc['planTier']
                          )
                        }
                        className="px-2 py-1 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
                      >
                        <option value="free">free</option>
                        <option value="premium">premium</option>
                        <option value="institution">institution</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Immutable Audit Logs */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
        <div className="border-b border-slate-200 dark:border-slate-800 pb-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            Immutable Governance &amp; Security Audit Trail
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Append-only records (<span className="font-mono">allow update, delete: if false</span> in <span className="font-mono">firestore.rules</span>)
          </p>
        </div>

        {auditLogs.length === 0 ? (
          <p className="text-xs text-slate-500">No privileged audit actions recorded yet.</p>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
            {auditLogs.map((log) => (
              <div key={log.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                <div>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white">
                    {log.action}
                  </span>
                  <span className="text-slate-600 dark:text-slate-300 ml-2">{log.summary}</span>
                </div>
                <div className="font-mono text-[11px] text-slate-500 shrink-0">
                  Actor: {log.actorUid.slice(0, 8)} ({log.actorRole}) · {log.targetType}/{log.targetId.slice(0, 12)}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
