/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { WorkspaceLayout } from './components/WorkspaceLayout.tsx';
import { AppProvider, useApp } from './context/AppContext.tsx';
import { PublicPages } from './pages/PublicPages.tsx';
import { StudentDashboard } from './pages/StudentDashboard.tsx';
import { SolutionAnalyzerPage } from './pages/SolutionAnalyzerPage.tsx';
import { AiTutorPage } from './pages/AiTutorPage.tsx';
import { AdaptivePracticePage } from './pages/AdaptivePracticePage.tsx';
import { KnowledgeGraphAndDnaPage } from './pages/KnowledgeGraphAndDnaPage.tsx';
import { AssessmentEnginePage } from './pages/AssessmentEnginePage.tsx';
import { ContentAndTextbookPage } from './pages/ContentAndTextbookPage.tsx';
import { ParentPortalPage } from './pages/ParentPortalPage.tsx';
import { TeacherPortalPage } from './pages/TeacherPortalPage.tsx';
import { InstitutionAndAdminPage } from './pages/InstitutionAndAdminPage.tsx';

function ProtectedWorkspace({ children }: { children: ReactNode }) {
  const { authReady, firebaseUser } = useApp();

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300 text-sm font-medium">
        Initializing MindTrace AI Workspace...
      </div>
    );
  }

  if (!firebaseUser) {
    return <Navigate to="/login" replace />;
  }

  return <WorkspaceLayout>{children}</WorkspaceLayout>;
}

function RoleDefaultRedirect() {
  const { profile } = useApp();
  const role = profile?.role ?? 'student';
  if (role === 'parent') return <Navigate to="/app/parent" replace />;
  if (role === 'teacher') return <Navigate to="/app/teacher" replace />;
  if (role === 'institution_admin') return <Navigate to="/app/institution" replace />;
  return <Navigate to="/app/dashboard" replace />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <BrowserRouter>
          <Routes>
            {/* Public Marketing, Trust, Legal & Auth Routes */}
            <Route path="/" element={<PublicPages />} />
            <Route path="/overview" element={<PublicPages />} />
            <Route path="/features" element={<PublicPages />} />
            <Route path="/pricing" element={<Navigate to="/features" replace />} />
            <Route path="/about" element={<PublicPages />} />
            <Route path="/contact" element={<PublicPages />} />
            <Route path="/login" element={<PublicPages />} />
            <Route path="/register" element={<PublicPages />} />
            <Route path="/privacy" element={<PublicPages />} />
            <Route path="/terms" element={<PublicPages />} />

            {/* Authenticated Multi-Role SaaS Workspace Routes */}
            <Route
              path="/app"
              element={
                <ProtectedWorkspace>
                  <RoleDefaultRedirect />
                </ProtectedWorkspace>
              }
            />
            <Route
              path="/app/dashboard"
              element={
                <ProtectedWorkspace>
                  <StudentDashboard viewMode="dashboard" />
                </ProtectedWorkspace>
              }
            />
            <Route
              path="/app/analytics"
              element={
                <ProtectedWorkspace>
                  <StudentDashboard viewMode="analytics" />
                </ProtectedWorkspace>
              }
            />
            <Route
              path="/app/profile"
              element={
                <ProtectedWorkspace>
                  <StudentDashboard viewMode="profile" />
                </ProtectedWorkspace>
              }
            />
            <Route
              path="/app/analyzer"
              element={
                <ProtectedWorkspace>
                  <SolutionAnalyzerPage />
                </ProtectedWorkspace>
              }
            />
            <Route
              path="/app/tutor"
              element={
                <ProtectedWorkspace>
                  <AiTutorPage />
                </ProtectedWorkspace>
              }
            />
            <Route
              path="/app/practice"
              element={
                <ProtectedWorkspace>
                  <AdaptivePracticePage />
                </ProtectedWorkspace>
              }
            />
            <Route
              path="/app/knowledge-graph"
              element={
                <ProtectedWorkspace>
                  <KnowledgeGraphAndDnaPage mode="graph" />
                </ProtectedWorkspace>
              }
            />
            <Route
              path="/app/learning-dna"
              element={
                <ProtectedWorkspace>
                  <KnowledgeGraphAndDnaPage mode="dna" />
                </ProtectedWorkspace>
              }
            />
            <Route
              path="/app/planner"
              element={
                <ProtectedWorkspace>
                  <KnowledgeGraphAndDnaPage mode="planner" />
                </ProtectedWorkspace>
              }
            />
            <Route
              path="/app/assessments"
              element={
                <ProtectedWorkspace>
                  <AssessmentEnginePage />
                </ProtectedWorkspace>
              }
            />
            <Route
              path="/app/studio"
              element={
                <ProtectedWorkspace>
                  <ContentAndTextbookPage mode="studio" />
                </ProtectedWorkspace>
              }
            />
            <Route
              path="/app/textbook"
              element={
                <ProtectedWorkspace>
                  <ContentAndTextbookPage mode="textbook" />
                </ProtectedWorkspace>
              }
            />
            <Route
              path="/app/collaborate"
              element={
                <ProtectedWorkspace>
                  <ContentAndTextbookPage mode="collaborate" />
                </ProtectedWorkspace>
              }
            />

            {/* Role-Specific Portals */}
            <Route
              path="/app/parent"
              element={
                <ProtectedWorkspace>
                  <ParentPortalPage />
                </ProtectedWorkspace>
              }
            />
            <Route
              path="/app/teacher"
              element={
                <ProtectedWorkspace>
                  <TeacherPortalPage />
                </ProtectedWorkspace>
              }
            />
            <Route
              path="/app/institution"
              element={
                <ProtectedWorkspace>
                  <InstitutionAndAdminPage mode="institution" />
                </ProtectedWorkspace>
              }
            />
            <Route
              path="/app/admin"
              element={
                <ProtectedWorkspace>
                  <InstitutionAndAdminPage mode="admin" />
                </ProtectedWorkspace>
              }
            />

            {/* Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AppProvider>
    </ErrorBoundary>
  );
}
