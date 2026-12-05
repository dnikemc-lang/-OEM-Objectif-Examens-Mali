import React, { useCallback, useEffect, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { BrandProvider } from './context/BrandContext';
import { LandingPage } from './components/LandingPage';
import { LoginPortal } from './components/LoginPortal';
import { StudentExamPortal } from './components/StudentExamPortal';
import { TeacherDashboard } from './components/TeacherDashboard';
import { AdminDashboard } from './components/AdminDashboard';
import { OfflineIndicator } from './components/pwa/OfflineIndicator';

const AppRouter: React.FC = () => {
  const [path, setPath] = useState<string>(() => window.location.pathname || '/');
  const { user } = useAuth();

  useEffect(() => {
    const onPopState = () => {
      setPath(window.location.pathname || '/');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((nextPath: string) => {
    if (nextPath !== window.location.pathname) {
      window.history.pushState({}, '', nextPath);
    }
    setPath(nextPath);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Route matching
  if (path.startsWith('/exam/')) {
    const shareCode = decodeURIComponent(path.slice('/exam/'.length));
    return <StudentExamPortal mode="exam" initialShareCode={shareCode} onNavigate={navigate} />;
  }

  if (path === '/examens') {
    return <StudentExamPortal mode="catalog" onNavigate={navigate} />;
  }

  if (path.startsWith('/resultats/')) {
    const trackingCode = decodeURIComponent(path.slice('/resultats/'.length));
    return <StudentExamPortal mode="results" initialTrackingCode={trackingCode} onNavigate={navigate} />;
  }

  if (path === '/resultats') {
    return <StudentExamPortal mode="results" onNavigate={navigate} />;
  }

  if (path === '/espace') {
    return <LoginPortal onNavigate={navigate} />;
  }

  if (path === '/enseignant') {
    if (!user) {
      return <LoginPortal onNavigate={navigate} />;
    }
    return <TeacherDashboard onNavigate={navigate} />;
  }

  if (path === '/admin') {
    if (!user || user.role !== 'admin') {
      return <LoginPortal onNavigate={navigate} />;
    }
    return <AdminDashboard onNavigate={navigate} />;
  }

  return <LandingPage onNavigate={navigate} />;
};

export default function App() {
  return (
    <BrandProvider>
      <AuthProvider>
        <AppRouter />
        <OfflineIndicator />
      </AuthProvider>
    </BrandProvider>
  );
}
