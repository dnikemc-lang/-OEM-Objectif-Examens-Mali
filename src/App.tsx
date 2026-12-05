import React, { Component, ErrorInfo, ReactNode, useCallback, useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { BrandProvider } from './context/BrandContext';
import { LandingPage } from './components/LandingPage';
import { LoginPortal } from './components/LoginPortal';
import { StudentExamPortal } from './components/StudentExamPortal';
import { TeacherDashboard } from './components/TeacherDashboard';
import { AdminDashboard } from './components/AdminDashboard';
import { AdminAccessPortal } from './components/AdminAccessPortal';
import { OfflineIndicator } from './components/pwa/OfflineIndicator';

interface ErrorBoundaryState {
  hasError: boolean;
}

class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('OEM UI error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FAF9FC] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl bg-white border border-[#E5E0F0] p-8 text-center space-y-4">
            <h1 className="font-display font-bold text-xl text-[#130724]">
              Objectif Examens Mali
            </h1>
            <p className="text-sm text-[#5C5470]">
              Une erreur d’affichage est survenue. Rechargez la page pour reprendre votre navigation.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-lg bg-[#3B0F70] text-white text-sm font-medium cursor-pointer"
            >
              Recharger la page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const KNOWN_PREFIXES = ['/exam/', '/examens', '/resultats', '/espace', '/enseignant', '/admin'];

function readCurrentRoute(): string {
  const hash = window.location.hash;
  if (hash && hash.startsWith('#/')) {
    return hash.slice(1);
  }
  const pathname = window.location.pathname || '/';
  const search = window.location.search || '';
  for (const prefix of KNOWN_PREFIXES) {
    const idx = pathname.indexOf(prefix);
    if (idx !== -1) {
      return pathname.slice(idx) + search;
    }
  }
  return '/';
}

function shouldUseHashRouting(): boolean {
  const host = window.location.hostname;
  if (host.endsWith('github.io') || window.location.protocol === 'file:') {
    return true;
  }
  const pathname = window.location.pathname || '/';
  if (pathname === '/') return false;
  const isRootAppPath = KNOWN_PREFIXES.some((prefix) => pathname.startsWith(prefix));
  return !isRootAppPath;
}

const AppRouter: React.FC = () => {
  const [route, setRoute] = useState<string>(() => readCurrentRoute());
  const { user } = useAuth();

  useEffect(() => {
    const syncRoute = () => setRoute(readCurrentRoute());
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, []);

  const navigate = useCallback((nextRoute: string) => {
    const normalized = nextRoute.startsWith('/') ? nextRoute : `/${nextRoute}`;
    if (shouldUseHashRouting()) {
      window.location.hash = `#${normalized}`;
    } else if (normalized !== window.location.pathname + window.location.search) {
      window.history.pushState({}, '', normalized);
    }
    setRoute(normalized);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const key = e.key?.toLowerCase();
      if (key !== 'a') return;
      const isCtrlOrCmdShortcut = (e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey;
      const isAltShiftShortcut = e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey;
      if (isCtrlOrCmdShortcut || isAltShiftShortcut) {
        e.preventDefault();
        navigate('/admin');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [navigate]);

  const [pathOnly, queryString = ''] = route.split('?');
  const searchParams = new URLSearchParams(queryString);

  if (pathOnly.startsWith('/exam/')) {
    const shareCode = decodeURIComponent(pathOnly.slice('/exam/'.length));
    return <StudentExamPortal mode="exam" initialShareCode={shareCode} onNavigate={navigate} />;
  }

  if (pathOnly === '/examens') {
    return <StudentExamPortal mode="catalog" onNavigate={navigate} />;
  }

  if (pathOnly.startsWith('/resultats/')) {
    const trackingCode = decodeURIComponent(pathOnly.slice('/resultats/'.length));
    return <StudentExamPortal mode="results" initialTrackingCode={trackingCode} onNavigate={navigate} />;
  }

  if (pathOnly === '/resultats') {
    return <StudentExamPortal mode="results" onNavigate={navigate} />;
  }

  if (pathOnly === '/espace') {
    const initialMode = searchParams.get('mode') === 'register' ? 'register' : 'login';
    return <LoginPortal initialMode={initialMode} onNavigate={navigate} />;
  }

  if (pathOnly === '/enseignant') {
    if (!user) {
      return <LoginPortal initialMode="login" onNavigate={navigate} />;
    }
    return <TeacherDashboard onNavigate={navigate} />;
  }

  if (pathOnly === '/admin') {
    if (!user || user.role !== 'admin') {
      return <AdminAccessPortal onNavigate={navigate} />;
    }
    return <AdminDashboard onNavigate={navigate} />;
  }

  return <LandingPage onNavigate={navigate} />;
};

export default function App() {
  return (
    <ErrorBoundary>
      <BrandProvider>
        <AuthProvider>
          <AppRouter />
          <OfflineIndicator />
        </AuthProvider>
      </BrandProvider>
    </ErrorBoundary>
  );
}
