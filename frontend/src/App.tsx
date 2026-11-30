import React, { lazy, Suspense, type ReactNode } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LanguageProvider } from './context/LanguageContext';
import { ThemeProvider } from './context/ThemeContext';
import Navbar from './components/Navbar';
import LandingPage from './pages/LandingPage';
import PracticePage from './pages/PracticePage';

const AuthPage = lazy(() => import('./pages/AuthPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const DictionaryPage = lazy(() => import('./pages/DictionaryPage'));
const SlotMachineModal = lazy(() => import('./components/SlotMachineModal'));

function PageSpinner() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center">
      <div className="h-8 w-8 rounded-full border-2 border-[#CFC9BC] dark:border-white/[0.12] border-t-[#C96A4B] dark:border-t-[#FF6363] animate-spin" />
    </div>
  );
}

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();

  if (loading) {
    return <PageSpinner />;
  }

  if (!user) {
    return <Navigate to="/auth?mode=login" replace />;
  }

  return <>{children}</>;
}

function AppShell() {
  const { user, loading, isSlotModalOpen, closeSlotModal } = useAuth();

  return (
    <div
      data-testid="app-shell"
      className="min-h-screen overflow-x-hidden bg-[#EFECE6] dark:bg-[#07080A] text-[#1F1E1C] dark:text-[#F4F5F7] flex flex-col"
    >
      <Navbar />
      <main className="flex-1">
        <Suspense fallback={<PageSpinner />}>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route
              path="/auth"
              element={
                !loading && user ? <Navigate to="/practice" replace /> : <AuthPage />
              }
            />
            <Route
              path="/practice"
              element={
                <ProtectedRoute>
                  <PracticePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <DashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dictionary"
              element={
                <ProtectedRoute>
                  <DictionaryPage />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </main>
      {isSlotModalOpen && (
        <Suspense fallback={null}>
          <SlotMachineModal isOpen={isSlotModalOpen} onClose={closeSlotModal} />
        </Suspense>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <AuthProvider>
          <AppShell />
        </AuthProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}
